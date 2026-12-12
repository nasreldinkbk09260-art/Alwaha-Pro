type PushPayload = {
  title: string;
  body: string;
  type: string;
  eventId: string;
  route: string;
  call?: boolean;
};

type PushResult = {
  configured: boolean;
  sent: number;
  failed: number;
  skipped?: string;
};

type FirebaseServiceAccount = {
  type?: string;
  project_id?: string;
  client_email?: string;
  private_key?: string;
};

let cachedAccessToken = '';
let cachedAccessTokenExpiresAt = 0;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function textToBase64Url(value: string): string {
  return bytesToBase64Url(new TextEncoder().encode(value));
}

function pemToBytes(pem: string): Uint8Array {
  const normalized = pem.replace(/\\n/g, '\n').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

async function getFirebaseAccessToken(account: FirebaseServiceAccount): Promise<string> {
  if (cachedAccessToken && cachedAccessTokenExpiresAt > Date.now() + 60_000) return cachedAccessToken;
  if (!account.client_email || !account.private_key) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is incomplete');

  const issuedAt = Math.floor(Date.now() / 1000);
  const header = textToBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = textToBase64Url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: issuedAt,
    exp: issuedAt + 3600,
  }));
  const unsigned = header + '.' + claims;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    toArrayBuffer(pemToBytes(account.private_key)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    toArrayBuffer(new TextEncoder().encode(unsigned)),
  ));
  const assertion = unsigned + '.' + bytesToBase64Url(signature);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new Error('Firebase OAuth token exchange failed');
  cachedAccessToken = String(payload.access_token);
  cachedAccessTokenExpiresAt = Date.now() + Math.max(60, Number(payload.expires_in || 3600)) * 1000;
  return cachedAccessToken;
}

export async function sendPushToUser(
  serviceDb: any,
  receiverId: string,
  payload: PushPayload,
): Promise<PushResult> {
  const rawAccount = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON') || '';
  if (!rawAccount) return { configured: false, sent: 0, failed: 0, skipped: 'firebase_not_configured' };

  let account: FirebaseServiceAccount;
  try {
    account = JSON.parse(rawAccount) as FirebaseServiceAccount;
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON');
  }
  if (account.type !== 'service_account' || !account.project_id || !account.client_email || !account.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing required service-account fields');
  }

  const { data: devices, error } = await serviceDb
    .from('push_devices')
    .select('id,token')
    .eq('user_id', receiverId)
    .eq('platform', 'android')
    .is('revoked_at', null)
    .order('last_seen_at', { ascending: false })
    .limit(8);
  if (error) throw new Error('push_device_lookup_failed');
  if (!devices?.length) return { configured: true, sent: 0, failed: 0, skipped: 'no_active_devices' };

  const accessToken = await getFirebaseAccessToken(account);
  const channelId = payload.call ? 'alwaha-calls' : 'alwaha-messages';
  const data = {
    type: payload.type.slice(0, 40),
    event_id: payload.eventId.slice(0, 80),
    route: payload.route.slice(0, 80),
  };

  let sent = 0;
  let failed = 0;
  await Promise.all(devices.map(async (device: { id: string; token: string }) => {
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id!)}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: device.token,
            notification: { title: payload.title, body: payload.body },
            data,
            android: {
              priority: payload.call ? 'HIGH' : 'NORMAL',
              ...(payload.call ? { ttl: '45s' } : {}),
              notification: {
                channel_id: channelId,
                sound: payload.call ? 'alwaha_notification_chime' : 'alwaha_message_chime',
                visibility: 'PRIVATE',
              },
            },
          },
        }),
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (response.ok) {
      sent++;
      return;
    }
    failed++;
    const errorText = await response.text().catch(() => '');
    if (/UNREGISTERED|registration-token-not-registered/i.test(errorText)) {
      await serviceDb.from('push_devices')
        .update({ revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', device.id);
    }
    console.warn('[FCM] Delivery failed:', response.status, errorText.slice(0, 300));
  }));

  return { configured: true, sent, failed };
}
