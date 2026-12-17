-- PostgREST upsert requires table-level INSERT and UPDATE privileges.
-- RLS still binds every inserted/updated row to auth.uid(); clients receive no DELETE rights.
BEGIN;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.user_presence FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE
  ON TABLE public.user_presence TO authenticated;
COMMIT;
