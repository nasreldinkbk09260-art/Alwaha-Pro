-- Marketplace guests are buyer-only. All other client writes require a permanent Auth identity.
-- Supabase anonymous users use the authenticated Postgres role; use the JWT is_anonymous claim.
BEGIN;

DO $guest_write_policies$
DECLARE
  rule record;
  permanent_only text := 'NOT COALESCE((SELECT (auth.jwt()->>''is_anonymous'')::boolean), false)';
  statement text;
BEGIN
  FOR rule IN
    SELECT * FROM (VALUES
      ('alwaha_mesh_public_keys','INSERT','permanent_account_insert_only'),
      ('alwaha_mesh_public_keys','UPDATE','permanent_account_update_only'),
      ('comments','INSERT','permanent_account_insert_only'),
      ('comments','UPDATE','permanent_account_update_only'),
      ('comments','DELETE','permanent_account_delete_only'),
      ('follows','INSERT','permanent_account_insert_only'),
      ('follows','DELETE','permanent_account_delete_only'),
      ('friend_requests','INSERT','permanent_account_insert_only'),
      ('friend_requests','UPDATE','permanent_account_update_only'),
      ('friend_requests','DELETE','permanent_account_delete_only'),
      ('game_rooms','INSERT','permanent_account_insert_only'),
      ('game_scores','INSERT','permanent_account_insert_only'),
      ('game_scores','UPDATE','permanent_account_update_only'),
      ('game_scores','DELETE','permanent_account_delete_only'),
      ('likes','INSERT','permanent_account_insert_only'),
      ('likes','DELETE','permanent_account_delete_only'),
      ('marketplace_reports','INSERT','permanent_account_insert_only'),
      ('marketplace_reports','UPDATE','permanent_account_update_only'),
      ('marketplace_reviews','INSERT','permanent_account_insert_only'),
      ('marketplace_reviews','DELETE','permanent_account_delete_only'),
      ('messages','INSERT','permanent_account_insert_only'),
      ('messages','UPDATE','permanent_account_update_only'),
      ('messages','DELETE','permanent_account_delete_only'),
      ('notifications','UPDATE','permanent_account_update_only'),
      ('post_likes','INSERT','permanent_account_insert_only'),
      ('post_likes','DELETE','permanent_account_delete_only'),
      ('posts','INSERT','permanent_account_insert_only'),
      ('posts','UPDATE','permanent_account_update_only'),
      ('posts','DELETE','permanent_account_delete_only'),
      ('products','INSERT','permanent_account_insert_only'),
      ('products','UPDATE','permanent_account_update_only'),
      ('profiles','INSERT','permanent_account_insert_only'),
      ('profiles','UPDATE','permanent_account_update_only'),
      ('ratings','INSERT','permanent_account_insert_only'),
      ('reel_likes','INSERT','permanent_account_insert_only'),
      ('reel_likes','DELETE','permanent_account_delete_only'),
      ('reel_views','INSERT','permanent_account_insert_only'),
      ('reels','INSERT','permanent_account_insert_only'),
      ('reels','UPDATE','permanent_account_update_only'),
      ('reels','DELETE','permanent_account_delete_only'),
      ('users','UPDATE','permanent_account_update_only'),
      ('verification_requests','INSERT','permanent_account_insert_only'),
      ('verification_requests','UPDATE','permanent_account_update_only')
    ) AS policies(table_name, command_name, policy_name)
  LOOP
    -- Some CI fixtures intentionally omit optional app modules (for example game_scores).
    -- Production tables are present, so the same restrictive policy is installed there.
    IF to_regclass(format('public.%I', rule.table_name)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', rule.policy_name, rule.table_name);

      IF rule.command_name = 'INSERT' THEN
        statement := format(
          'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (%s)',
          rule.policy_name, rule.table_name, permanent_only
        );
      ELSIF rule.command_name = 'DELETE' THEN
        statement := format(
          'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (%s)',
          rule.policy_name, rule.table_name, permanent_only
        );
      ELSE
        statement := format(
          'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)',
          rule.policy_name, rule.table_name, permanent_only, permanent_only
        );
      END IF;

      EXECUTE statement;
    END IF;
  END LOOP;
END;
$guest_write_policies$;

-- Guests can create and read only conversations where they are the buyer.
DROP POLICY IF EXISTS market_guest_buyer_select_only ON public.market_conversations;
CREATE POLICY market_guest_buyer_select_only ON public.market_conversations
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR buyer_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS market_guest_buyer_insert_only ON public.market_conversations;
CREATE POLICY market_guest_buyer_insert_only ON public.market_conversations
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR buyer_id = (SELECT auth.uid())
  );

-- A guest can read and send messages only inside their own buyer-side conversations.
DROP POLICY IF EXISTS market_guest_buyer_message_select_only ON public.market_messages;
CREATE POLICY market_guest_buyer_message_select_only ON public.market_messages
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR EXISTS (
      SELECT 1 FROM public.market_conversations c
      WHERE c.id = market_messages.conversation_id
        AND c.buyer_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS market_guest_buyer_message_insert_only ON public.market_messages;
CREATE POLICY market_guest_buyer_message_insert_only ON public.market_messages
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR EXISTS (
      SELECT 1 FROM public.market_conversations c
      WHERE c.id = market_messages.conversation_id
        AND c.buyer_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS market_guest_buyer_message_update_only ON public.market_messages;
CREATE POLICY market_guest_buyer_message_update_only ON public.market_messages
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR EXISTS (
      SELECT 1 FROM public.market_conversations c
      WHERE c.id = market_messages.conversation_id
        AND c.buyer_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR EXISTS (
      SELECT 1 FROM public.market_conversations c
      WHERE c.id = market_messages.conversation_id
        AND c.buyer_id = (SELECT auth.uid())
    )
  );

-- Guests may read/confirm only buyer-side transactions; seller-side delivery updates remain permanent-account-only.
DROP POLICY IF EXISTS market_guest_buyer_transaction_select_only ON public.market_transactions;
CREATE POLICY market_guest_buyer_transaction_select_only ON public.market_transactions
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR buyer_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS market_guest_buyer_transaction_update_only ON public.market_transactions;
CREATE POLICY market_guest_buyer_transaction_update_only ON public.market_transactions
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR buyer_id = (SELECT auth.uid())
  )
  WITH CHECK (
    NOT COALESCE((SELECT (auth.jwt()->>'is_anonymous')::boolean), false)
    OR buyer_id = (SELECT auth.uid())
  );

-- Anonymous market buyers are text-only: block direct Storage uploads and mutations as well.
-- Existing public SELECT policies remain untouched so visitors can still view public media.
DO $guest_storage_write_policies$
DECLARE
  permanent_only text := 'NOT COALESCE((SELECT (auth.jwt()->>''is_anonymous'')::boolean), false)';
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    DROP POLICY IF EXISTS storage_guest_permanent_account_insert_only ON storage.objects;
    EXECUTE format(
      'CREATE POLICY storage_guest_permanent_account_insert_only ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (%s)',
      permanent_only
    );

    DROP POLICY IF EXISTS storage_guest_permanent_account_update_only ON storage.objects;
    EXECUTE format(
      'CREATE POLICY storage_guest_permanent_account_update_only ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)',
      permanent_only, permanent_only
    );

    DROP POLICY IF EXISTS storage_guest_permanent_account_delete_only ON storage.objects;
    EXECUTE format(
      'CREATE POLICY storage_guest_permanent_account_delete_only ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING (%s)',
      permanent_only
    );
  END IF;
END
$guest_storage_write_policies$;

COMMIT;
