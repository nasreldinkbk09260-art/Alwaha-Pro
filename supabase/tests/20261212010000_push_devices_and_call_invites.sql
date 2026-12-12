BEGIN;

DO $$
DECLARE
  v_table text;
  v_rls boolean;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['push_devices','call_invites','push_delivery_receipts'] LOOP
    SELECT relrowsecurity INTO v_rls
      FROM pg_class
      WHERE oid = format('public.%I', v_table)::regclass;

    IF NOT coalesce(v_rls, false) THEN
      RAISE EXCEPTION '% RLS is disabled', v_table;
    END IF;

    IF EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_table
    ) THEN
      RAISE EXCEPTION '% must not expose direct client policies', v_table;
    END IF;

    IF has_table_privilege('anon', format('public.%I', v_table), 'SELECT')
      OR has_table_privilege('anon', format('public.%I', v_table), 'INSERT')
      OR has_table_privilege('anon', format('public.%I', v_table), 'UPDATE')
      OR has_table_privilege('anon', format('public.%I', v_table), 'DELETE')
      OR has_table_privilege('authenticated', format('public.%I', v_table), 'SELECT')
      OR has_table_privilege('authenticated', format('public.%I', v_table), 'INSERT')
      OR has_table_privilege('authenticated', format('public.%I', v_table), 'UPDATE')
      OR has_table_privilege('authenticated', format('public.%I', v_table), 'DELETE') THEN
      RAISE EXCEPTION '% client table privileges are too broad', v_table;
    END IF;

    IF NOT has_table_privilege('service_role', format('public.%I', v_table), 'SELECT')
      OR NOT has_table_privilege('service_role', format('public.%I', v_table), 'INSERT')
      OR NOT has_table_privilege('service_role', format('public.%I', v_table), 'UPDATE')
      OR NOT has_table_privilege('service_role', format('public.%I', v_table), 'DELETE') THEN
      RAISE EXCEPTION '% service-role grants are missing', v_table;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'push_devices_active_user_idx'
  ) THEN RAISE EXCEPTION 'push device index missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'push_devices_active_token_unique'
  ) THEN RAISE EXCEPTION 'active push-token uniqueness index missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'call_invites_receiver_pending_idx'
  ) THEN RAISE EXCEPTION 'pending call lookup index missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.call_invites'::regclass AND conname = 'call_invites_expiry_bound'
  ) THEN RAISE EXCEPTION 'call invitation expiry bound missing'; END IF;
END $$;

ROLLBACK;
