DO $test$
DECLARE
  v_admin_count integer;
  v_owner_count integer;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_staff_roles'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_user_moderation_state'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_user_moderation_history'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_development_tasks'::regclass) THEN
    RAISE EXCEPTION 'All admin-control tables must have RLS enabled';
  END IF;

  IF has_table_privilege('anon','public.admin_staff_roles','SELECT')
     OR has_table_privilege('authenticated','public.admin_staff_roles','INSERT')
     OR has_table_privilege('authenticated','public.admin_user_moderation_state','SELECT')
     OR has_table_privilege('authenticated','public.admin_user_moderation_history','INSERT')
     OR has_table_privilege('authenticated','public.admin_development_tasks','SELECT')
     OR NOT (has_table_privilege('service_role','public.admin_staff_roles','SELECT') AND has_table_privilege('service_role','public.admin_staff_roles','INSERT') AND has_table_privilege('service_role','public.admin_staff_roles','UPDATE') AND has_table_privilege('service_role','public.admin_staff_roles','DELETE'))
     OR NOT (has_table_privilege('service_role','public.admin_user_moderation_state','SELECT') AND has_table_privilege('service_role','public.admin_user_moderation_state','INSERT') AND has_table_privilege('service_role','public.admin_user_moderation_state','UPDATE') AND has_table_privilege('service_role','public.admin_user_moderation_state','DELETE'))
     OR NOT (has_table_privilege('service_role','public.admin_user_moderation_history','SELECT') AND has_table_privilege('service_role','public.admin_user_moderation_history','INSERT') AND has_table_privilege('service_role','public.admin_user_moderation_history','UPDATE') AND has_table_privilege('service_role','public.admin_user_moderation_history','DELETE'))
     OR NOT (has_table_privilege('service_role','public.admin_development_tasks','SELECT') AND has_table_privilege('service_role','public.admin_development_tasks','INSERT') AND has_table_privilege('service_role','public.admin_development_tasks','UPDATE') AND has_table_privilege('service_role','public.admin_development_tasks','DELETE')) THEN
    RAISE EXCEPTION 'Admin-control tables must be service-role-only';
  END IF;

  SELECT count(*) INTO v_admin_count FROM public.users WHERE is_admin IS TRUE;
  SELECT count(*) INTO v_owner_count
  FROM public.admin_staff_roles r
  JOIN public.users u ON u.id=r.user_id
  WHERE u.is_admin IS TRUE AND r.role='owner' AND r.status='active';
  IF v_admin_count <> v_owner_count THEN
    RAISE EXCEPTION 'Every existing admin must be bootstrapped as an active owner (admins %, owners %)',v_admin_count,v_owner_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.admin_development_tasks'::regclass
      AND conname='admin_development_tasks_approval_check'
  ) THEN
    RAISE EXCEPTION 'Development task approvals must be owner-stamped';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public' AND indexname='admin_development_tasks_one_active_ticket_idx'
  ) THEN
    RAISE EXCEPTION 'Each support ticket must have at most one active development task';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.admin_action_logs'::regclass
      AND conname='admin_action_logs_action_check'
      AND pg_get_constraintdef(oid) ILIKE '%save_management_config%'
      AND pg_get_constraintdef(oid) ILIKE '%create_development_task%'
      AND pg_get_constraintdef(oid) ILIKE '%ban_user%'
  ) THEN
    RAISE EXCEPTION 'Admin audit allowlist is missing the new management/security/development actions';
  END IF;

  IF has_table_privilege('anon','public.admin_action_logs','SELECT')
     OR has_table_privilege('authenticated','public.admin_action_logs','INSERT') THEN
    RAISE EXCEPTION 'Admin audit logs must remain private';
  END IF;
END;
$test$;
