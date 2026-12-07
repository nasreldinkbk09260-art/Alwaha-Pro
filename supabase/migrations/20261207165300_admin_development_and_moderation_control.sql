BEGIN;

-- A single bootstrap owner is taken from existing, already-approved admin accounts.
-- Future employees receive narrower explicit roles through the protected admin API.
CREATE TABLE IF NOT EXISTS public.admin_staff_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','developer','support','moderator')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_staff_roles_role_status_idx
  ON public.admin_staff_roles(role,status);

INSERT INTO public.admin_staff_roles(user_id,role,status,assigned_by)
SELECT u.id,'owner','active',u.id
FROM public.users u
WHERE u.is_admin IS TRUE
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.admin_user_moderation_state (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','banned')),
  warnings_count integer NOT NULL DEFAULT 0 CHECK (warnings_count >= 0),
  banned_until timestamptz,
  last_reason text CHECK (last_reason IS NULL OR char_length(last_reason) <= 1000),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_user_moderation_state_status_idx
  ON public.admin_user_moderation_state(status,updated_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_user_moderation_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('warning','ban','unban')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 1000),
  ban_duration text CHECK (ban_duration IS NULL OR ban_duration IN ('24h','168h','720h')),
  banned_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_user_moderation_history_target_idx
  ON public.admin_user_moderation_history(target_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS admin_user_moderation_history_actor_idx
  ON public.admin_user_moderation_history(actor_user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_development_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_ticket_id uuid REFERENCES public.support_tickets(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 4 AND 160),
  description text NOT NULL CHECK (char_length(description) BETWEEN 12 AND 5000),
  category text NOT NULL CHECK (category IN ('bug','security','feature','ui','performance','other')),
  priority smallint NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100),
  status text NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed','approved','in_progress','ready_for_review','completed','rejected')),
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  owner_note text CHECK (owner_note IS NULL OR char_length(owner_note) <= 1200),
  target_branch text NOT NULL DEFAULT 'work' CHECK (target_branch = 'work'),
  integration_branch text NOT NULL DEFAULT 'release' CHECK (integration_branch = 'release'),
  main_release_authorized boolean NOT NULL DEFAULT false CHECK (main_release_authorized = false),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_development_tasks_approval_check
    CHECK ((status NOT IN ('approved','in_progress','ready_for_review','completed')) OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS admin_development_tasks_status_priority_idx
  ON public.admin_development_tasks(status,priority DESC,created_at ASC);
CREATE INDEX IF NOT EXISTS admin_development_tasks_assignee_idx
  ON public.admin_development_tasks(assigned_to,status,updated_at DESC);
CREATE INDEX IF NOT EXISTS admin_development_tasks_source_ticket_idx
  ON public.admin_development_tasks(source_ticket_id);
CREATE UNIQUE INDEX IF NOT EXISTS admin_development_tasks_one_active_ticket_idx
  ON public.admin_development_tasks(source_ticket_id)
  WHERE source_ticket_id IS NOT NULL AND status NOT IN ('completed','rejected');

ALTER TABLE public.admin_staff_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_moderation_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_moderation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_development_tasks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.admin_staff_roles FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.admin_user_moderation_state FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.admin_user_moderation_history FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE public.admin_development_tasks FROM PUBLIC,anon,authenticated;
GRANT ALL ON TABLE public.admin_staff_roles TO service_role;
GRANT ALL ON TABLE public.admin_user_moderation_state TO service_role;
GRANT ALL ON TABLE public.admin_user_moderation_history TO service_role;
GRANT ALL ON TABLE public.admin_development_tasks TO service_role;

ALTER TABLE public.admin_action_logs
  DROP CONSTRAINT IF EXISTS admin_action_logs_action_check;
ALTER TABLE public.admin_action_logs
  ADD CONSTRAINT admin_action_logs_action_check CHECK (action IN (
    'summary',
    'list_users',
    'list_verification_requests',
    'review_verification',
    'list_content_reports',
    'review_content_report',
    'list_support_tickets',
    'review_support_ticket',
    'list_audit_logs',
    'purge_test_media',
    'get_management_config',
    'save_management_config',
    'list_user_moderation',
    'warn_user',
    'ban_user',
    'unban_user',
    'list_development_tasks',
    'create_development_task',
    'update_development_task',
    'set_admin_staff_role'
  ));

COMMENT ON TABLE public.admin_staff_roles IS
  'Private role directory for owner, developer, support and moderator capabilities. Read/write only through the authenticated admin Edge Function.';
COMMENT ON TABLE public.admin_user_moderation_state IS
  'Private effective warning/ban state. Auth bans are enforced by Supabase Auth; this table is an auditable application mirror.';
COMMENT ON TABLE public.admin_user_moderation_history IS
  'Append-only administrative warning, ban and unban history. Read/write only through the admin Edge Function.';
COMMENT ON TABLE public.admin_development_tasks IS
  'Owner-approved engineering/security task queue. Tasks are confined to work then release; main is never an allowed target.';

COMMIT;
