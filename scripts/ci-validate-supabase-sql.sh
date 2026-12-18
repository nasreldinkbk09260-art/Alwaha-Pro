#!/usr/bin/env bash
set -euo pipefail

: "${PGHOST:=127.0.0.1}"
: "${PGPORT:=5432}"
: "${PGUSER:=postgres}"
: "${PGPASSWORD:=postgres}"
: "${PGDATABASE:=alwaha_test}"
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql -v ON_ERROR_STOP=1 -c 'SELECT version();'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/ci-bootstrap.sql"

for migration in \
  20261029035135_marketplace_lifecycle_reviews.sql \
  20261029035414_marketplace_review_privacy_rpc.sql \
  20261029121330_add_marketplace_foreign_key_indexes.sql \
  20261101022015_marketplace_conversation_messaging.sql \
  20261101022031_marketplace_conversation_policy_owner_fix.sql \
  20261101210000_marketplace_transaction_archive_and_call_auth.sql \
  20261102010000_legacy_client_privileges_hardening.sql \
  20261102150000_products_seller_email_privacy.sql \
  20261013235236_multiplayer_game_rooms_v283.sql \
  20261014195018_game_room_join_game_validation.sql \
  20261014195108_game_room_join_rpc_compatibility.sql \
  20261108100000_server_authoritative_game_actions.sql; do
  echo "APPLY TEST MIGRATION: $migration"
  psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/$migration"
done

# The hosted Postgres fixture lacks the Supabase pg_cron extension. Its cron schema
# is a tiny test double, so remove CREATE EXTENSION only from the final migration,
# which schedules cleanup after the two-party consent guard is installed.
python3 - "$ROOT/supabase/migrations/20261108110000_marketplace_retention_two_party_consent.sql" "$RUNNER_TEMP/retention-consent-with-cron-test-double.sql" <<'PY'
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
line='CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;'
if source.count(line)!=1:
    raise SystemExit('Expected one pg_cron extension line in retention migration.')
Path(sys.argv[2]).write_text(source.replace(line,'-- pg_cron extension line omitted in CI fixture; cron API is mocked.'),encoding='utf-8')
PY
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261102100000_marketplace_retention_policy_and_cleanup.sql"
psql -v ON_ERROR_STOP=1 -c "DO \$guard\$ BEGIN IF EXISTS (SELECT 1 FROM cron.job WHERE jobname='alwaha-marketplace-retention-daily' AND active) OR has_function_privilege('service_role','public.purge_expired_marketplace_archives(integer)','EXECUTE') THEN RAISE EXCEPTION 'Retention purge must stay disabled until two-party consent is installed'; END IF; END \$guard\$;"
echo 'APPLY TEST MIGRATION: 20261108110000_marketplace_retention_two_party_consent.sql (final consent + schedule)'
psql -v ON_ERROR_STOP=1 -f "$RUNNER_TEMP/retention-consent-with-cron-test-double.sql"

psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261102010000_legacy_client_privileges_hardening.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261102100000_marketplace_retention_policy_and_cleanup.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261102100000_marketplace_retention_behavior.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261102150000_products_seller_email_privacy.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261102160000_marketplace_snapshot_column_privileges.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261102170000_marketplace_nonfriend_conversation.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/chat-replies-ci-bootstrap.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/user-safety-ci-bootstrap.sql"
echo 'APPLY BASELINE MIGRATION: 20261014195445_friend_request_column_privileges.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261014195445_friend_request_column_privileges.sql"
echo 'APPLY BASELINE MIGRATION: 20261014195540_friend_request_policy_consolidation.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261014195540_friend_request_policy_consolidation.sql"
echo 'APPLY TEST MIGRATION: 20261108120000_real_chat_message_replies.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261108120000_real_chat_message_replies.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261108120000_message_reply_scope.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261108100000_game_actions_security.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261108110000_marketplace_retention_two_party_consent.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261108130000_friend_request_acceptance_notification.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261108130000_friend_request_acceptance_notification.sql"

# Isolated profile fixture: model current production grants, then apply the hardening migration.
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/profile-security-ci-bootstrap.sql"
echo 'APPLY TEST MIGRATION: 20261110001000_profile_account_security_hardening.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261110001000_profile_account_security_hardening.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261110001000_profile_account_security_hardening.sql"

echo 'APPLY TEST MIGRATION: 20261113010000_marketplace_and_message_write_privileges.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261113010000_marketplace_and_message_write_privileges.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261113010000_marketplace_and_message_write_privileges.sql"

echo 'APPLY TEST MIGRATION: 20261113020000_profile_verification_submission_privileges.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261113020000_profile_verification_submission_privileges.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261113020000_profile_verification_submission_privileges.sql"
echo 'APPLY TEST MIGRATION: 20261113030000_marketplace_chat_notification_column_privileges.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261113030000_marketplace_chat_notification_column_privileges.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261113030000_marketplace_chat_notification_column_privileges.sql"
echo 'APPLY TEST MIGRATION: 20261113040000_security_definer_api_isolation.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261113040000_security_definer_api_isolation.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261113040000_security_definer_api_isolation.sql"
echo 'APPLY TEST MIGRATION: 20261113050000_trigger_definer_empty_search_path.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261113050000_trigger_definer_empty_search_path.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261113050000_trigger_definer_empty_search_path.sql"

# Restore the separately maintained admin audit-log schema in the CI fixture.
psql -v ON_ERROR_STOP=1 -f "$ROOT/admin-app/supabase/migrations/20261102130000_admin_action_logs_source_recovery.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261102130000_admin_action_logs_source_recovery.sql"
echo 'SUPABASE_SQL_REGRESSION=PASS (PostgreSQL fixture; pg_cron API mocked, not a Supabase project test)'
echo 'APPLY TEST MIGRATION: 20261114230000_user_safety_reports_and_blocks.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261114230000_user_safety_reports_and_blocks.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261114230000_user_safety_reports_and_blocks.sql"
echo 'APPLY TEST MIGRATION: 20261118180810_split_anon_public_content_policies.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261118180810_split_anon_public_content_policies.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261118180810_split_anon_public_content_policies.sql"
echo 'PUBLIC_CONTENT_ANON_POLICY_SQL_REGRESSION=PASS'
echo 'APPLY TEST MIGRATION: 20261114235000_marketplace_account_deletion_retention.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261114235000_marketplace_account_deletion_retention.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261114235000_marketplace_account_deletion_retention.sql"
echo 'APPLY TEST MIGRATION: 20261115193000_exclude_admin_public_profiles.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261115193000_exclude_admin_public_profiles.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261115193000_exclude_admin_public_profiles.sql"
echo 'APPLY TEST MIGRATION: 20261115200000_user_consent_policy_acceptance.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261115200000_user_consent_policy_acceptance.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261115200000_user_consent_policy_acceptance.sql"
echo 'APPLY TEST MIGRATION: 20261115201000_content_reports_fk_indexes.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261115201000_content_reports_fk_indexes.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261115201000_content_reports_fk_indexes.sql"

echo 'APPLY TEST MIGRATION: 20261117010000_storage_upload_ownership.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/storage-upload-ci-bootstrap.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261117010000_storage_upload_ownership.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261117010000_storage_upload_ownership.sql"
echo 'APPLY TEST MIGRATION: 20261121013606_chat_private_media_and_permissions.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261121013606_chat_private_media_and_permissions.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261121013606_chat_private_media_and_permissions.sql"
echo 'APPLY TEST MIGRATION: 20261117170000_child_safety_urgent_reports.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261117170000_child_safety_urgent_reports.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261117170000_child_safety_urgent_reports.sql"
echo 'APPLY TEST MIGRATION: 20261117140000_profile_gender_optional.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261117140000_profile_gender_optional.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261117140000_profile_gender_optional.sql"

echo 'APPLY TEST MIGRATION: 20261121015302_admin_initial_email_requires_verification.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261121015302_admin_initial_email_requires_verification.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261121015302_admin_initial_email_requires_verification.sql"




echo 'APPLY TEST MIGRATION: 20261117180000_support_tickets_private_intake.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261117180000_support_tickets_private_intake.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261117180000_support_tickets_private_intake.sql"
echo 'APPLY TEST MIGRATION: 20261118050000_support_tickets_assigned_to_index.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261118050000_support_tickets_assigned_to_index.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261118050000_support_tickets_assigned_to_index.sql"
echo 'SUPPORT_TICKETS_SQL_REGRESSION=PASS'

echo 'APPLY TEST MIGRATION: 20261117190000_admin_action_logs_report_and_support_actions.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261117190000_admin_action_logs_report_and_support_actions.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261117190000_admin_action_logs_report_and_support_actions.sql"
echo 'ADMIN_ACTION_ALLOWLIST_REGRESSION=PASS'

echo 'APPLY TEST MIGRATION: 20261120010000_post_comment_counts_view.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/post-comment-counts-ci-bootstrap.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261120010000_post_comment_counts_view.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261120010000_post_comment_counts_view.sql"

echo 'APPLY TEST MIGRATION: 20261120210000_marketplace_delivery_workflow.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261120210000_marketplace_delivery_workflow.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261120210000_marketplace_delivery_workflow.sql"
echo 'MARKETPLACE_DELIVERY_WORKFLOW=PASS'

echo 'APPLY TEST MIGRATION: 20261121013913_reel_view_metrics.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/reel-views-ci-bootstrap.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261121013913_reel_view_metrics.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261121013913_reel_view_metrics.sql"
echo 'REEL_METRICS_RLS_REGRESSION=PASS'

echo 'APPLY TEST MIGRATION: 20261121013915_cloud_chat_quotas.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/chat-quota-ci-bootstrap.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261121013915_cloud_chat_quotas.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261121013915_cloud_chat_quotas.sql"
echo 'CHAT_QUOTA_SQL_REGRESSION=PASS'

echo 'APPLY TEST MIGRATION: 20261121042759_alwaha_mesh_public_keys.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261121042759_alwaha_mesh_public_keys.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261121042759_alwaha_mesh_public_keys.sql"
echo 'ALWAHA_MESH_PUBLIC_KEYS_RLS=PASS'

# CI-only shim for Supabase's built-in auth.jwt() helper. Production already provides auth.jwt().
psql -v ON_ERROR_STOP=1 <<'SQL'
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $jwt$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$jwt$;
SQL

echo 'APPLY TEST MIGRATION: 20261206010000_marketplace_guest_buyer_permanent_seller.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261206010000_marketplace_guest_buyer_permanent_seller.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261206010000_marketplace_guest_buyer_permanent_seller.sql"
echo 'MARKETPLACE_GUEST_BUYER_RLS=PASS'






echo 'APPLY TEST MIGRATION: 20261207165300_admin_development_and_moderation_control.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261207165300_admin_development_and_moderation_control.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261207165300_admin_development_and_moderation_control.sql"
echo 'ADMIN_DEVELOPMENT_MODERATION_SQL_REGRESSION=PASS'


echo 'APPLY TEST MIGRATION: 20261207202500_admin_and_reel_foreign_key_indexes.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261207202500_admin_and_reel_foreign_key_indexes.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261207202500_admin_and_reel_foreign_key_indexes.sql"
echo 'ADMIN_AND_REEL_FK_INDEXES=PASS'

echo 'APPLY TEST MIGRATION: 20261212010000_push_devices_and_call_invites.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261212010000_push_devices_and_call_invites.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261212010000_push_devices_and_call_invites.sql"
echo 'PUSH_DEVICES_AND_CALL_INVITES_RLS=PASS'


echo 'APPLY TEST MIGRATION: 20261215030000_social_presence_and_message_receipts.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261215030000_social_presence_and_message_receipts.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261215030000_social_presence_and_message_receipts.sql"
echo 'SOCIAL_PRESENCE_AND_MESSAGE_RECEIPTS_SQL_REGRESSION=PASS'
echo 'APPLY TEST MIGRATION: 20261217181014_user_presence_postgrest_upsert_privileges.sql'
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/migrations/20261217181014_user_presence_postgrest_upsert_privileges.sql"
psql -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/20261217181014_user_presence_postgrest_upsert_privileges.sql"
echo 'USER_PRESENCE_POSTGREST_UPSERT_SQL_REGRESSION=PASS'
