DO $test$
DECLARE
  required_names text[] := ARRAY[
    'admin_staff_roles_assigned_by_idx',
    'admin_user_moderation_state_updated_by_idx',
    'admin_development_tasks_created_by_idx',
    'admin_development_tasks_approved_by_idx',
    'reel_views_user_id_idx'
  ];
  missing text[];
BEGIN
  SELECT array_agg(name)
  INTO missing
  FROM unnest(required_names) AS name
  WHERE NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public' AND indexname=name
  );

  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Missing foreign-key indexes: %', array_to_string(missing, ', ');
  END IF;

  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_staff_roles'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_user_moderation_state'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_development_tasks'::regclass) THEN
    RAISE EXCEPTION 'Admin RLS unexpectedly disabled while adding indexes';
  END IF;

  IF has_table_privilege('anon','public.admin_staff_roles','SELECT')
     OR has_table_privilege('authenticated','public.admin_staff_roles','SELECT')
     OR has_table_privilege('anon','public.admin_development_tasks','SELECT')
     OR has_table_privilege('authenticated','public.admin_development_tasks','SELECT') THEN
    RAISE EXCEPTION 'Admin tables unexpectedly gained client read grants';
  END IF;
END;
$test$;
