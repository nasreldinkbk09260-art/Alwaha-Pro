BEGIN;
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES ('97000000-0000-4000-8000-000000000001','promotion-pause-owner@example.invalid','{"username":"promotion_pause_owner","alwaha_terms_version":"2026-11-15","alwaha_privacy_version":"2026-11-15"}'::jsonb) ON CONFLICT(id) DO NOTHING;
INSERT INTO public.products(id,seller_id,title,price,category,description,location_label,status,promoted_until) VALUES (970001,'97000000-0000-4000-8000-000000000001','Promotion pause CI listing','100','CI','Disposable test listing','CI','active',NULL) ON CONFLICT(id) DO NOTHING;
GRANT SELECT ON public.products TO authenticated;
GRANT UPDATE (title,promoted_until,status,archived_at) ON public.products TO authenticated;
CREATE POLICY promotion_pause_ci_owner_update ON public.products FOR UPDATE TO authenticated USING ((SELECT auth.uid())=seller_id) WITH CHECK ((SELECT auth.uid())=seller_id);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','97000000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"97000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
DO $promotion_denied$
DECLARE v_seller uuid:='97000000-0000-4000-8000-000000000001'; v_count integer;
BEGIN
 IF current_user<>'authenticated' THEN RAISE EXCEPTION 'Promotion test must run as authenticated role, got %',current_user; END IF;
 IF auth.uid() IS DISTINCT FROM v_seller THEN RAISE EXCEPTION 'Promotion test JWT identity is missing or incorrect'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.products'::regclass AND tgname='products_guard_client_lifecycle' AND NOT tgisinternal) THEN RAISE EXCEPTION 'Product lifecycle guard trigger is missing'; END IF;
 IF (SELECT prosecdef FROM pg_proc WHERE oid='public.guard_marketplace_product_client_writes()'::regprocedure) THEN RAISE EXCEPTION 'Product write guard must remain SECURITY INVOKER'; END IF;
 SELECT count(*) INTO v_count FROM public.products WHERE id=970001 AND seller_id=v_seller;
 IF v_count<>1 THEN RAISE EXCEPTION 'Promotion test fixture is not visible to its owner'; END IF;
 UPDATE public.products SET title=title WHERE id=970001 AND seller_id=v_seller;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 IF v_count<>1 THEN RAISE EXCEPTION 'CI owner-scoped product update path did not affect exactly one row'; END IF;
 BEGIN
  UPDATE public.products SET promoted_until=now()+interval '1 day' WHERE id=970001 AND seller_id=v_seller;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  IF v_count<>0 THEN RAISE EXCEPTION 'A normal seller was able to enable paid promotion'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 SELECT count(*) INTO v_count FROM public.products WHERE id=970001 AND seller_id=v_seller AND promoted_until IS NULL;
 IF v_count<>1 THEN RAISE EXCEPTION 'A normal seller modified the promotion state'; END IF;
 UPDATE public.products SET status='archived',archived_at=now() WHERE id=970001 AND seller_id=v_seller;
 IF NOT FOUND THEN RAISE EXCEPTION 'Free listing archive action was broken by promotion pause'; END IF;
END $promotion_denied$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $trusted_backend$
BEGIN
 UPDATE public.products SET promoted_until=now()+interval '1 day' WHERE id=970001;
 IF NOT FOUND THEN RAISE EXCEPTION 'Trusted backend could not set promotion state for a future verified billing flow'; END IF;
END $trusted_backend$;
RESET ROLE;
ROLLBACK;
SELECT 'MARKETPLACE_PROMOTION_PAUSE=PASS' AS result;
