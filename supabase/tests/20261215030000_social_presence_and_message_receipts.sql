BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='messages' AND column_name='delivered_at'
  ) THEN RAISE EXCEPTION 'messages.delivered_at missing'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='market_messages' AND column_name='delivered_at'
  ) THEN RAISE EXCEPTION 'market_messages.delivered_at missing'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='user_presence' AND c.relrowsecurity
  ) THEN RAISE EXCEPTION 'user_presence RLS is not enabled'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='user_presence'
      AND policyname='user_presence_select_self_or_friend'
  ) THEN RAISE EXCEPTION 'friend-only presence read policy missing'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='user_presence'
      AND policyname='user_presence_update_self'
  ) THEN RAISE EXCEPTION 'self-only presence update policy missing'; END IF;
  IF has_table_privilege('anon','public.user_presence','SELECT')
    OR has_table_privilege('anon','public.user_presence','INSERT')
    OR has_table_privilege('anon','public.user_presence','UPDATE') THEN
    RAISE EXCEPTION 'anon must not access user_presence';
  END IF;
  IF has_table_privilege('authenticated','public.user_presence','DELETE') THEN
    RAISE EXCEPTION 'authenticated must not delete user_presence';
  END IF;
  IF NOT has_function_privilege('authenticated','public.get_social_counts(uuid)','EXECUTE')
    OR has_function_privilege('anon','public.get_social_counts(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'social count RPC grants are incorrect';
  END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid='public.get_social_counts(uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'social count RPC must not run as SECURITY DEFINER';
  END IF;
  IF NOT has_column_privilege('authenticated','public.messages','delivered_at','UPDATE')
    OR NOT has_column_privilege('authenticated','public.market_messages','delivered_at','UPDATE') THEN
    RAISE EXCEPTION 'recipient delivery receipt update grants are missing';
  END IF;
END $$;

ROLLBACK;
