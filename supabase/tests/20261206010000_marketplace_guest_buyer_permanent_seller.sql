-- Guest marketplace acceptance: public listing reads and buyer-side market chat only.
-- No guest is allowed to publish listings or write to the social/account portions of the app.
BEGIN;

INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('96000000-0000-4000-8000-000000000001','guest-buyer-rls@example.invalid','{"username":"guest_buyer_rls","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb),
 ('96000000-0000-4000-8000-000000000002','permanent-seller-rls@example.invalid','{"username":"permanent_seller_rls","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb),
 ('96000000-0000-4000-8000-000000000003','third-party-rls@example.invalid','{"username":"third_party_rls","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Pre-create a guest-owned Storage object so UPDATE/DELETE denials are tested against
-- otherwise-permitted owner-scoped policies, not merely missing rows.
INSERT INTO storage.objects(bucket_id,name,owner)
VALUES (
  'avatars',
  '96000000-0000-4000-8000-000000000001/profile/guest-owned.jpg',
  '96000000-0000-4000-8000-000000000001'
)
ON CONFLICT DO NOTHING;

INSERT INTO public.products(
 id,seller_id,title,price,category,description,location_label,status
) VALUES (
 960001,'96000000-0000-4000-8000-000000000002',
 'Guest buyer test listing','250','اختبار','Disposable guest access fixture','CI','active'
) ON CONFLICT (id) DO NOTHING;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','96000000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}',true);

DO $guest_public_read$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.products WHERE id=960001 AND status='active';
  IF v_count<>1 THEN RAISE EXCEPTION 'Anonymous buyer cannot read a public active listing'; END IF;
END
$guest_public_read$;

-- The client cannot supply row IDs; the database creates them.
INSERT INTO public.market_conversations(product_id,buyer_id,seller_id)
VALUES (
 960001,
 '96000000-0000-4000-8000-000000000001',
 '96000000-0000-4000-8000-000000000002'
)
RETURNING id AS guest_conversation_id \gset
SELECT set_config('app.guest_conversation_id', :'guest_conversation_id', true);

INSERT INTO public.market_messages(conversation_id,sender_id,message)
VALUES (
 current_setting('app.guest_conversation_id')::uuid,
 '96000000-0000-4000-8000-000000000001',
 'Is this item available?'
);

DO $guest_write_denials$
DECLARE
  affected integer;
BEGIN
  BEGIN
    INSERT INTO storage.objects(bucket_id,name,owner)
    VALUES ('avatars','96000000-0000-4000-8000-000000000001/profile/direct-upload.jpg','96000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Anonymous buyer was able to upload a Storage object';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  UPDATE storage.objects
  SET name='96000000-0000-4000-8000-000000000001/profile/guest-owned-updated.jpg'
  WHERE bucket_id='avatars'
    AND name='96000000-0000-4000-8000-000000000001/profile/guest-owned.jpg';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Anonymous buyer was able to update a Storage object'; END IF;

  DELETE FROM storage.objects
  WHERE bucket_id='avatars'
    AND name='96000000-0000-4000-8000-000000000001/profile/guest-owned.jpg';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Anonymous buyer was able to delete a Storage object'; END IF;

  BEGIN
    INSERT INTO public.products(seller_id,title,price,category,description,location_label)
    VALUES ('96000000-0000-4000-8000-000000000001','Guest must not sell','1','CI','not allowed','CI');
    RAISE EXCEPTION 'Anonymous buyer was able to publish a product';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.posts(author_id,content)
    VALUES ('96000000-0000-4000-8000-000000000001','guest must not publish');
    RAISE EXCEPTION 'Anonymous buyer was able to publish a post';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.comments(target_id,target_type,user_id,content)
    VALUES ('960001','post','96000000-0000-4000-8000-000000000001','guest must not comment');
    RAISE EXCEPTION 'Anonymous buyer was able to publish a comment';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$guest_write_denials$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','96000000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);

-- A permanent seller retains the normal owner-scoped upload capability.
INSERT INTO storage.objects(bucket_id,name,owner)
VALUES (
  'avatars',
  '96000000-0000-4000-8000-000000000002/profile/seller-avatar.jpg',
  '96000000-0000-4000-8000-000000000002'
);

DO $seller_can_reply$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.market_conversations
  WHERE id=current_setting('app.guest_conversation_id')::uuid;
  IF v_count<>1 THEN RAISE EXCEPTION 'Permanent seller cannot read guest buyer conversation'; END IF;

  SELECT count(*) INTO v_count FROM public.market_messages
  WHERE conversation_id=current_setting('app.guest_conversation_id')::uuid;
  IF v_count<>1 THEN RAISE EXCEPTION 'Permanent seller cannot read guest buyer message'; END IF;
END
$seller_can_reply$;

INSERT INTO public.market_messages(conversation_id,sender_id,message)
VALUES (
 current_setting('app.guest_conversation_id')::uuid,
 '96000000-0000-4000-8000-000000000002',
 'Yes, it is still available.'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','96000000-0000-4000-8000-000000000003',true);
SELECT set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);

DO $third_party_isolated$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.market_conversations
  WHERE id=current_setting('app.guest_conversation_id')::uuid;
  IF v_count<>0 THEN RAISE EXCEPTION 'Unrelated user can read guest marketplace conversation'; END IF;

  SELECT count(*) INTO v_count FROM public.market_messages
  WHERE conversation_id=current_setting('app.guest_conversation_id')::uuid;
  IF v_count<>0 THEN RAISE EXCEPTION 'Unrelated user can read guest marketplace messages'; END IF;
END
$third_party_isolated$;

RESET ROLE;
ROLLBACK;
SELECT 'MARKETPLACE_GUEST_BUYER_RLS=PASS' AS result;
