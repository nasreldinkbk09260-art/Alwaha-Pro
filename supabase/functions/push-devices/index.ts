import { createClient } from 'npm:@supabase/supabase-js@2.116.0';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Body = Record<string, unknown>;
const asBody = (value: unknown): Body => value && typeof value === 'object' && !Array.isArray(value) ? value as Body : {};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) return json({ error: 'Push device service is not configured.' }, 503);

  const tokenMatch = (req.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) return json({ error: 'Sign in is required.' }, 401);

  let body: Body;
  try {
    if (Number(req.headers.get('content-length') || 0) > 8000) return json({ error: 'Request too large.' }, 413);
    body = asBody(await req.json());
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(tokenMatch[1].trim());
  const user = authData?.user;
  if (authError || !user) return json({ error: 'Invalid session.' }, 401);
  if (user.is_anonymous) return json({ error: 'Guest sessions cannot register push devices.' }, 403);

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const action = String(body.action || '');

  try {
    if (action === 'register') {
      const deviceId = String(body.deviceId || '');
      const platform = String(body.platform || '');
      const token = String(body.token || '').trim();
      const appVersion = /^[A-Za-z0-9.+_-]{1,32}$/.test(String(body.appVersion || ''))
        ? String(body.appVersion) : 'unknown';

      if (!uuid.test(deviceId) || platform !== 'android' || token.length < 40 || token.length > 4096) {
        return json({ error: 'Invalid Android push registration.' }, 400);
      }

      const { count, error: countError } = await db.from('push_devices')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .is('revoked_at', null);
      if (countError) throw new Error('push_device_count_failed');

      const { data: current, error: currentError } = await db.from('push_devices')
        .select('id')
        .eq('user_id', user.id)
        .eq('device_id', deviceId)
        .maybeSingle();
      if (currentError) throw new Error('push_device_lookup_failed');
      if (!current && (count || 0) >= 8) return json({ error: 'وصل الحساب إلى حد الأجهزة المسجلة للإشعارات.' }, 409);

      const now = new Date().toISOString();
      const { error } = await db.from('push_devices').upsert({
        user_id: user.id,
        device_id: deviceId,
        platform,
        token,
        app_version: appVersion,
        updated_at: now,
        last_seen_at: now,
        revoked_at: null,
      }, { onConflict: 'user_id,device_id' });
      if (error) {
        if (error.code === '23505') return json({ error: 'هذا الرمز مسجل على جهاز آخر. أعد تسجيل الجهاز بعد تسجيل الخروج منه.' }, 409);
        throw new Error('push_device_upsert_failed');
      }
      // Never return the FCM token to the caller and never write it to logs.
      return json({ ok: true, registered: true, platform, deviceId });
    }

    if (action === 'revoke') {
      const deviceId = String(body.deviceId || '');
      if (!uuid.test(deviceId)) return json({ error: 'Invalid device identifier.' }, 400);
      const { error } = await db.from('push_devices')
        .update({ revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .eq('device_id', deviceId)
        .is('revoked_at', null);
      if (error) throw new Error('push_device_revoke_failed');
      return json({ ok: true, revoked: true, deviceId });
    }

    if (action === 'revoke_all') {
      const { error } = await db.from('push_devices')
        .update({ revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .is('revoked_at', null);
      if (error) throw new Error('push_device_revoke_all_failed');
      return json({ ok: true, revoked: true });
    }

    return json({ error: 'Unsupported action.' }, 400);
  } catch (error) {
    console.error('[push-devices] operation failed:', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'تعذر تحديث تسجيل الإشعارات الآن.' }, 503);
  }
});
