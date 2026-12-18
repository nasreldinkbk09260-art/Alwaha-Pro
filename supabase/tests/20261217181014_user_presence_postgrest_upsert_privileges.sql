BEGIN;

DO $fixture$
BEGIN
  -- Model already-registered test accounts with the current mandatory consent versions.
  INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001','presence-owner-ci@example.invalid',
      '{"username":"presence_owner_ci","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a002','presence-friend-ci@example.invalid',
      '{"username":"presence_friend_ci","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a003','presence-stranger-ci@example.invalid',
      '{"username":"presence_stranger_ci","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a004','presence-outsider-ci@example.invalid',
      '{"username":"presence_outsider_ci","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.users(id,first_name,last_name)
  VALUES
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001','Presence','Owner'),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a002','Presence','Friend'),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a003','Presence','Stranger'),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a004','Presence','Outsider')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.friend_requests(id,requester_id,target_id,status)
  VALUES (987654321,'d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001','d8f7c8b6-480f-4a8b-91e6-2d4a03d8a002','accepted')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_presence(user_id,last_seen_at,activity_status,updated_at)
  VALUES
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001',now(),'active',now()),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a002',now(),'active',now()),
    ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a003',now(),'active',now())
  ON CONFLICT (user_id) DO UPDATE
    SET last_seen_at=EXCLUDED.last_seen_at,
        activity_status=EXCLUDED.activity_status,
        updated_at=EXCLUDED.updated_at;
END
$fixture$;

DO $grants$
BEGIN
  IF NOT has_table_privilege('authenticated','public.user_presence','SELECT')
    OR NOT has_table_privilege('authenticated','public.user_presence','INSERT')
    OR NOT has_table_privilege('authenticated','public.user_presence','UPDATE') THEN
    RAISE EXCEPTION 'authenticated needs table-level SELECT/INSERT/UPDATE for PostgREST upsert';
  END IF;
  IF has_table_privilege('authenticated','public.user_presence','DELETE')
    OR has_table_privilege('anon','public.user_presence','SELECT')
    OR has_table_privilege('anon','public.user_presence','INSERT')
    OR has_table_privilege('anon','public.user_presence','UPDATE') THEN
    RAISE EXCEPTION 'presence grant must not expose anon or authenticated DELETE';
  END IF;
END
$grants$;

SELECT set_config('request.jwt.claim.sub','d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001',true);
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001"}',true);
SET LOCAL ROLE authenticated;

-- Exercise the exact conflict-resolution shape used by the Android client.
INSERT INTO public.user_presence(user_id,last_seen_at,activity_status,updated_at)
VALUES ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001',now(),'away',now())
ON CONFLICT (user_id) DO UPDATE
  SET last_seen_at=EXCLUDED.last_seen_at,
      activity_status=EXCLUDED.activity_status,
      updated_at=EXCLUDED.updated_at;

DO $owner_policy$
DECLARE v_visible_count integer; v_changed integer;
BEGIN
  SELECT count(*) INTO v_visible_count FROM public.user_presence;
  IF v_visible_count <> 2 THEN
    RAISE EXCEPTION 'presence SELECT must expose self and accepted friends only; expected 2, got %',v_visible_count;
  END IF;

  UPDATE public.user_presence SET activity_status='away'
    WHERE user_id='d8f7c8b6-480f-4a8b-91e6-2d4a03d8a003';
  GET DIAGNOSTICS v_changed=ROW_COUNT;
  IF v_changed <> 0 THEN RAISE EXCEPTION 'authenticated user updated a stranger presence row'; END IF;

  BEGIN
    INSERT INTO public.user_presence(user_id,last_seen_at,activity_status,updated_at)
    VALUES ('d8f7c8b6-480f-4a8b-91e6-2d4a03d8a004',now(),'active',now());
    RAISE EXCEPTION 'authenticated user inserted another account presence row';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE public.user_presence SET user_id='d8f7c8b6-480f-4a8b-91e6-2d4a03d8a004'
      WHERE user_id='d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001';
    RAISE EXCEPTION 'authenticated user reassigned own presence row';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$owner_policy$;

RESET ROLE;

DO $post_check$
DECLARE v_owner text; v_friend text; v_stranger text; v_outsider_count integer;
BEGIN
  SELECT activity_status INTO v_owner FROM public.user_presence WHERE user_id='d8f7c8b6-480f-4a8b-91e6-2d4a03d8a001';
  SELECT activity_status INTO v_friend FROM public.user_presence WHERE user_id='d8f7c8b6-480f-4a8b-91e6-2d4a03d8a002';
  SELECT activity_status INTO v_stranger FROM public.user_presence WHERE user_id='d8f7c8b6-480f-4a8b-91e6-2d4a03d8a003';
  SELECT count(*) INTO v_outsider_count FROM public.user_presence WHERE user_id='d8f7c8b6-480f-4a8b-91e6-2d4a03d8a004';
  IF v_owner <> 'away' OR v_friend <> 'active' OR v_stranger <> 'active' OR v_outsider_count <> 0 THEN
    RAISE EXCEPTION 'presence ownership, friend read scope, or cross-account write protection failed';
  END IF;
END
$post_check$;

ROLLBACK;
