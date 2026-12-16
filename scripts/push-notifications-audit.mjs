import fs from 'node:fs';

const read = (file) => fs.readFileSync(file, 'utf8');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const capacitor = JSON.parse(read('capacitor.config.json'));
const html = read('index.html');
const entry = read('scripts/push-notifications-entry.mjs');
const build = read('scripts/build-web.mjs');
const workflow = read('.github/workflows/build-apk-aab-release.yml');
const fcm = read('supabase/functions/_shared/fcm.ts');
const devices = read('supabase/functions/push-devices/index.ts');
const dispatch = read('supabase/functions/push-dispatch/index.ts');
const calls = read('supabase/functions/call-invites/index.ts');
const migration = read('supabase/migrations/20261212010000_push_devices_and_call_invites.sql');
const sqlTest = read('supabase/tests/20261212010000_push_devices_and_call_invites.sql');
const config = read('supabase/config.toml');
const sw = read('sw.js');
const failures = [];
const checks = [
  ['Capacitor Push Notifications is pinned to the Capacitor 8 release line', pkg.dependencies?.['@capacitor/push-notifications'] === '8.1.3' && lock.packages?.['node_modules/@capacitor/push-notifications']?.version === '8.1.3'],
  ['Push plugin peer dependency requires Capacitor 8+', lock.packages?.['node_modules/@capacitor/push-notifications']?.peerDependencies?.['@capacitor/core'] === '>=8.0.0'],
  ['application identity and web directory remain unchanged', capacitor.appId === 'pro.alwaha.app' && capacitor.appName === 'Alwaha-Pro' && capacitor.webDir === 'dist'],
  ['native push config and bundle are loaded after the page is parsed', html.includes('src="./alwaha-push-config.js"') && html.includes('src="./alwaha-push-notifications.js"')],
  ['the native push module is bundled by the web build and produces a fail-closed readiness flag', build.includes('push-notifications-entry.mjs') && build.includes('alwaha-push-notifications.js') && build.includes('ALWAHA_FCM_CONFIGURED') && build.includes('ALWAHA_PUSH_BACKEND_READY')],
  ['Android requests notification permission once on first launch and enables push by default only after OS consent', entry.includes("FIRST_LAUNCH_PROMPT_KEY = 'alwaha_push_permission_prompted_v1'") && entry.includes("localStorage.setItem(FIRST_LAUNCH_PROMPT_KEY, 'true')") && entry.includes('const requested = await PushNotifications.requestPermissions()') && entry.includes("localStorage.setItem(OPT_IN_KEY, 'true')") && entry.includes('if (permission?.receive === \'granted\')') && html.includes('onclick="window.AlwahaPushNotifications?.toggleFromProfile?.()"')],
  ['push registration is limited to authenticated permanent Android accounts', entry.includes('Capacitor.getPlatform() === \'android\'') && entry.includes('user.is_anonymous') && devices.includes('user.is_anonymous') && devices.includes("platform !== 'android'")],
  ['FCM registration token is never returned to the UI', devices.includes('// Never return the FCM token to the caller') && !devices.includes("return json({ ok: true, token")],
  ['push tokens and call SDP offers have no direct client grants or RLS policies', ['push_devices','call_invites','push_delivery_receipts'].every(t => migration.includes(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY`) && migration.includes(`REVOKE ALL ON TABLE public.${t} FROM PUBLIC, anon, authenticated`)) && sqlTest.includes('client table privileges are too broad')],
  ['new Edge Functions require JWT verification', ['push-devices', 'push-dispatch', 'call-invites'].every(name => { const section = config.split('[functions.' + name + ']')[1] || ''; return section.split('\n').slice(0, 2).some(line => line.trim() === 'verify_jwt = true'); })],
  ['message push events are re-read and authorized server-side before delivery', dispatch.includes("row.sender_id !== user.id") && dispatch.includes("conversation.buyer_id === user.id") && dispatch.includes("data.requester_id !== user.id")],
  ['blocked users do not receive personal push notifications', dispatch.includes('async function isBlocked') && dispatch.includes('if (await isBlocked(db, user.id, recipientId))')],
  ['push delivery is idempotent and rate-limited at the call invitation endpoint', dispatch.includes('push_delivery_receipts') && calls.includes('recentCount') && calls.includes('24 * 60 * 60 * 1000')],
  ['FCM content excludes message text, email, phone and SDP', fcm.includes('event_id: payload.eventId') && !fcm.includes('messageText') && !fcm.includes('sdp') && !fcm.includes('email:') && !fcm.includes('phone:')],
  ['incoming call pushes expire with the same 45-second invitation window', fcm.includes("...(payload.call ? { ttl: '45s' } : {})")],
  ['incoming calls are persisted and can be fetched only by the authenticated recipient', calls.includes("action === 'pending'") && calls.includes(".eq('receiver_id', user.id)") && calls.includes("action === 'create'")],
  ['the user revokes current device push registration during app sign-out', html.includes('AlwahaPushNotifications?.beforeSignOut?.()') && entry.includes('async function beforeSignOut()') && entry.includes("action: 'revoke'")],
  ['opt-out and sign-out remove previously delivered private notifications from the device tray', entry.split('removeAllDeliveredNotifications()').length - 1 >= 2],
  ['a manual push opt-out persists across startup even when Android permission remains granted', entry.includes("const OPT_OUT_KEY = 'alwaha_push_user_disabled_v1'") && entry.includes("localStorage.setItem(OPT_OUT_KEY, 'true')") && entry.includes('if (!isConfigured() || !isAndroid() || optedOut) return;') && entry.includes('localStorage.removeItem(OPT_OUT_KEY)')],
  ['a later authenticated sign-in restores default push registration only when the user has not opted out', entry.includes('if (isOptedOut()) return;') && entry.includes("else if (!isOptedIn() && isConfigured() && isAndroid())") && entry.includes('void initializeOptIn().catch')],
  ['the client and workflow keep Firebase credentials out of the Git tree', !fs.existsSync('google-services.json') && !fs.existsSync('android/app/google-services.json') && workflow.includes('secrets.GOOGLE_SERVICES_JSON') && workflow.includes('FIREBASE_SERVICE_ACCOUNT_JSON') === false],
  ['the service worker precaches generated push scripts without claiming web-push support', sw.includes("'./alwaha-push-notifications.js'") && sw.includes("'./alwaha-push-config.js'") && !sw.includes("addEventListener('push'")],
  ['opted-in app startup waits for token registration and links it to the restored account', entry.includes('const tokenPromise = waitForRegistration(15000)') && entry.includes('if (token) await registerTokenForUser(token, user.id)')],
  ['account switching revokes the previous device association before registering the next account', entry.includes('void revokeCurrentDevice().finally') && entry.includes('registerTokenForUser(currentToken, nextUserId)')],
  ['incoming call restore revalidates block, accepted friendship and market conversation participation', calls.includes('async function canCallOnline') && calls.includes('if (await isBlocked(db, row.caller_id, row.receiver_id))') && calls.includes('conversation.archived_at')],
  ['call acceptance revalidates block, current friendship and market conversation membership at response time', calls.includes("if (status === 'accepted')") && calls.includes('if (await isBlocked(db, invite.caller_id, invite.receiver_id))') && calls.includes('invite.mode === \'market\'')],
  ['call display name is derived from authenticated profile, not caller-supplied text', calls.includes("select('first_name,last_name')") && calls.includes("eq('id', user.id)")],
  ['market conversation deletion cascades private short-lived call invitations', migration.includes('REFERENCES public.market_conversations(id) ON DELETE CASCADE')],
  ['Firebase setup remains external and no google-services.json is committed', workflow.includes('secrets.GOOGLE_SERVICES_JSON') && !fs.existsSync('google-services.json') && !fs.existsSync('android/app/google-services.json')]
];

for (const [label, ok] of checks) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (!ok) failures.push(label);
}
if (failures.length) {
  console.error(`Push notification audit failed with ${failures.length} finding(s).`);
  process.exit(1);
}
console.log('PUSH_NOTIFICATION_ARCHITECTURE_AUDIT=PASS');
