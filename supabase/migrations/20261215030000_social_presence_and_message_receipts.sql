-- Social presence, privacy-scoped friend activity, and message delivery receipts.
-- Source-only until reviewed and explicitly applied to the Supabase project.
BEGIN;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE public.market_messages
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

REVOKE UPDATE ON TABLE public.messages FROM PUBLIC, anon, authenticated;
GRANT UPDATE (read_at, delivered_at) ON TABLE public.messages TO authenticated;
DROP POLICY IF EXISTS messages_update_recipient_receipt ON public.messages;
CREATE POLICY messages_update_recipient_receipt ON public.messages
  FOR UPDATE TO authenticated
  USING (receiver_id = (SELECT auth.uid()))
  WITH CHECK (receiver_id = (SELECT auth.uid()));

REVOKE UPDATE ON TABLE public.market_messages FROM PUBLIC, anon, authenticated;
GRANT UPDATE (read_at, delivered_at) ON TABLE public.market_messages TO authenticated;
DROP POLICY IF EXISTS market_messages_update_recipient_receipt ON public.market_messages;
CREATE POLICY market_messages_update_recipient_receipt ON public.market_messages
  FOR UPDATE TO authenticated
  USING (
    sender_id <> (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.market_conversations c
      WHERE c.id = market_messages.conversation_id
        AND (c.buyer_id = (SELECT auth.uid()) OR c.seller_id = (SELECT auth.uid()))
    )
  )
  WITH CHECK (
    sender_id <> (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.market_conversations c
      WHERE c.id = market_messages.conversation_id
        AND (c.buyer_id = (SELECT auth.uid()) OR c.seller_id = (SELECT auth.uid()))
    )
  );

CREATE TABLE IF NOT EXISTS public.user_presence (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  activity_status text NOT NULL DEFAULT 'active'
    CHECK (activity_status IN ('active','away')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_presence_last_seen_idx
  ON public.user_presence (last_seen_at DESC);
ALTER TABLE public.user_presence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_presence FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_presence TO authenticated;
GRANT INSERT (user_id,last_seen_at,activity_status,updated_at)
  ON TABLE public.user_presence TO authenticated;
GRANT UPDATE (last_seen_at,activity_status,updated_at)
  ON TABLE public.user_presence TO authenticated;

DROP POLICY IF EXISTS user_presence_select_self_or_friend ON public.user_presence;
CREATE POLICY user_presence_select_self_or_friend ON public.user_presence
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (
      EXISTS (
        SELECT 1 FROM public.friend_requests fr
        WHERE fr.status = 'accepted'
          AND (
            (fr.requester_id = (SELECT auth.uid()) AND fr.target_id = user_presence.user_id)
            OR
            (fr.target_id = (SELECT auth.uid()) AND fr.requester_id = user_presence.user_id)
          )
      )
      AND NOT app_private.is_user_blocked((SELECT auth.uid()), user_id)
    )
  );

DROP POLICY IF EXISTS user_presence_insert_self ON public.user_presence;
CREATE POLICY user_presence_insert_self ON public.user_presence
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS user_presence_update_self ON public.user_presence;
CREATE POLICY user_presence_update_self ON public.user_presence
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.get_social_counts(p_user_id uuid)
RETURNS TABLE(friend_count bigint, follower_count bigint, following_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    (SELECT count(DISTINCT CASE
      WHEN fr.requester_id = p_user_id THEN fr.target_id
      ELSE fr.requester_id END)
     FROM public.friend_requests fr
     WHERE fr.status = 'accepted'
       AND (fr.requester_id = p_user_id OR fr.target_id = p_user_id)),
    (SELECT count(*) FROM public.follows f WHERE f.following_id = p_user_id),
    (SELECT count(*) FROM public.follows f WHERE f.follower_id = p_user_id)
  WHERE auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id);
$function$;
REVOKE ALL ON FUNCTION public.get_social_counts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_social_counts(uuid) TO authenticated;

COMMIT;
