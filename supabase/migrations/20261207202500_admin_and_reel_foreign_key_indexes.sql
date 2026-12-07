-- Cover foreign keys currently reported by the Supabase performance advisor.
-- These indexes do not broaden access; they only improve joins and parent-row updates/deletes.

CREATE INDEX IF NOT EXISTS admin_staff_roles_assigned_by_idx
  ON public.admin_staff_roles(assigned_by)
  WHERE assigned_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS admin_user_moderation_state_updated_by_idx
  ON public.admin_user_moderation_state(updated_by)
  WHERE updated_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS admin_development_tasks_created_by_idx
  ON public.admin_development_tasks(created_by);

CREATE INDEX IF NOT EXISTS admin_development_tasks_approved_by_idx
  ON public.admin_development_tasks(approved_by)
  WHERE approved_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS reel_views_user_id_idx
  ON public.reel_views(user_id);
