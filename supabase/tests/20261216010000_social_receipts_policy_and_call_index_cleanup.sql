BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='messages'
      AND policyname='messages_update_recipient_receipt'
  ) THEN
    RAISE EXCEPTION 'Duplicate direct-message receipt policy remains';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='market_messages'
      AND policyname='market_messages_update_recipient_receipt'
  ) THEN
    RAISE EXCEPTION 'Duplicate market-message receipt policy remains';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='messages'
      AND policyname='messages_update_receiver'
  ) THEN
    RAISE EXCEPTION 'Original direct-message recipient policy is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='market_messages'
      AND policyname='market_messages_update_recipient_read_state'
  ) THEN
    RAISE EXCEPTION 'Original market-message recipient policy is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public' AND tablename='call_invites'
      AND indexname='call_invites_conversation_id_idx'
  ) THEN
    RAISE EXCEPTION 'call_invites conversation_id index is missing';
  END IF;
END $$;

ROLLBACK;
