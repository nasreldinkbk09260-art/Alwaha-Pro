-- Private native push registration and short-lived incoming-call invitations.
-- Client roles intentionally receive no table privileges or policies; only server-side
-- Edge Functions using the service role may read/write device tokens or SDP offers.

BEGIN;

CREATE TABLE IF NOT EXISTS public.push_devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    device_id uuid NOT NULL,
    platform text NOT NULL CHECK (platform IN ('android', 'ios')),
    token text NOT NULL CHECK (length(token) BETWEEN 40 AND 4096),
    app_version text NOT NULL DEFAULT 'unknown' CHECK (length(app_version) <= 32),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz,
    CONSTRAINT push_devices_user_device_unique UNIQUE (user_id, device_id)
);

ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_devices FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_devices TO service_role;

CREATE TABLE IF NOT EXISTS public.push_delivery_receipts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    event_type text NOT NULL CHECK (event_type IN ('direct_message', 'market_message', 'friend_request', 'incoming_call')),
    event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 80),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT push_delivery_receipts_unique_event UNIQUE (recipient_id, event_type, event_id)
);

ALTER TABLE public.push_delivery_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_delivery_receipts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_delivery_receipts TO service_role;

CREATE INDEX IF NOT EXISTS push_delivery_receipts_created_idx
    ON public.push_delivery_receipts (created_at);

COMMENT ON TABLE public.push_delivery_receipts IS
    'Server-only idempotency receipts preventing a client from replaying the same Push event repeatedly.';

CREATE INDEX IF NOT EXISTS push_devices_active_user_idx
    ON public.push_devices (user_id, last_seen_at DESC)
    WHERE revoked_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS push_devices_active_token_unique
    ON public.push_devices (token)
    WHERE revoked_at IS NULL;

COMMENT ON TABLE public.push_devices IS
    'Private FCM/APNs registration tokens. No client grants or RLS policies; Edge Functions only. Tokens must never be returned to clients or logged.';

CREATE TABLE IF NOT EXISTS public.call_invites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL UNIQUE,
    caller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    receiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    mode text NOT NULL CHECK (mode IN ('online', 'market')),
    conversation_id uuid REFERENCES public.market_conversations(id) ON DELETE CASCADE,
    media_type text NOT NULL CHECK (media_type IN ('audio', 'video')),
    room_id text NOT NULL CHECK (length(room_id) BETWEEN 1 AND 128),
    display_name text NOT NULL DEFAULT 'مستخدم Alwaha-Pro' CHECK (length(display_name) BETWEEN 1 AND 80),
    offer jsonb NOT NULL CHECK (
        jsonb_typeof(offer) = 'object'
        AND offer->>'type' = 'offer'
        AND length(coalesce(offer->>'sdp', '')) BETWEEN 16 AND 20000
    ),
    status text NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'accepted', 'declined', 'busy', 'no-answer', 'cancelled', 'expired', 'unavailable', 'ended')
    ),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '45 seconds'),
    answered_at timestamptz,
    ended_at timestamptz,
    CONSTRAINT call_invites_not_self CHECK (caller_id <> receiver_id),
    CONSTRAINT call_invites_mode_conversation CHECK (
        (mode = 'online' AND conversation_id IS NULL)
        OR (mode = 'market' AND conversation_id IS NOT NULL)
    ),
    CONSTRAINT call_invites_expiry_bound CHECK (expires_at <= created_at + interval '2 minutes')
);

ALTER TABLE public.call_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.call_invites FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.call_invites TO service_role;

CREATE INDEX IF NOT EXISTS call_invites_receiver_pending_idx
    ON public.call_invites (receiver_id, expires_at DESC)
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS call_invites_caller_recent_idx
    ON public.call_invites (caller_id, created_at DESC);

COMMENT ON TABLE public.call_invites IS
    'Server-only, short-lived incoming WebRTC call invitations. The offer SDP can contain network/ICE metadata, so it is never exposed through direct client table grants or push payloads.';

COMMIT;
