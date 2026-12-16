-- Remove duplicate receipt UPDATE policies and index the market-call conversation FK.
-- The original recipient policies already enforce the same participant boundary.
BEGIN;

DROP POLICY IF EXISTS messages_update_recipient_receipt ON public.messages;
DROP POLICY IF EXISTS market_messages_update_recipient_receipt ON public.market_messages;

CREATE INDEX IF NOT EXISTS call_invites_conversation_id_idx
  ON public.call_invites (conversation_id);

COMMIT;
