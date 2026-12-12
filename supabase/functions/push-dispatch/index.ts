import { createClient } from 'npm:@supabase/supabase-js@2.116.0';
import { sendPushToUser } from '../_shared/fcm.ts';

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

async function isBlocked(db: any, a: string, b: string): Promise<boolean> {
  const { data, error } = await db.from('user_blocks').select('id')
    .or(`and(blocker_id.eq.${a},blocked_user_id.eq.${b}),and(blocker_id.eq.${b},blocked_user_id.eq.${a})`)
    .limit(1);
  if (error) throw new Error('push_block_check_failed');
  return !!data?.length;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) return json({ error: 'Push dispatch is not configured.' }, 503);
  const tokenMatch = (req.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) return json({ error: 'Sign in is required.' }, 401);

  let body: Body;
  try {
    if (Number(req.headers.get('content-length') || 0) > 4000) return json({ error: 'Request too large.' }, 413);
    body = asBody(await req.json());
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(tokenMatch[1].trim());
  const user = authData?.user;
  if (authError || !user) return json({ error: 'Invalid session.' }, 401);
  if (user.is_anonymous) return json({ error: 'Guest sessions cannot dispatch personal push notifications.' }, 403);

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const kind = String(body.kind || '');
  const eventId = String(body.eventId || '').trim();
  if (!['direct_message', 'market_message', 'friend_request'].includes(kind)) {
    return json({ error: 'Unsupported push event.' }, 400);
  }
  if (!eventId || eventId.length > 64) return json({ error: 'Invalid event identifier.' }, 400);
  if (kind === 'market_message' && !uuid.test(eventId)) return json({ error: 'Invalid market message identifier.' }, 400);
  if (kind !== 'market_message' && !/^\d{1,20}$/.test(eventId)) return json({ error: 'Invalid event identifier.' }, 400);

  try {
    let recipientId = '';
    let title = 'Alwaha-Pro';
    let message = 'لديك إشعار جديد.';
    let route = 'notifications';

    if (kind === 'direct_message') {
      const { data, error } = await db.from('messages')
        .select('id,sender_id,receiver_id')
        .eq('id', eventId)
        .maybeSingle();
      if (error || !data || data.sender_id !== user.id) return json({ error: 'Event not found or not owned by sender.' }, 404);
      recipientId = String(data.receiver_id);
      message = 'لديك رسالة جديدة.';
      route = 'chat';
    } else if (kind === 'market_message') {
      const { data: row, error } = await db.from('market_messages')
        .select('id,conversation_id,sender_id')
        .eq('id', eventId)
        .maybeSingle();
      if (error || !row || row.sender_id !== user.id) return json({ error: 'Event not found or not owned by sender.' }, 404);
      const { data: conversation, error: conversationError } = await db.from('market_conversations')
        .select('id,buyer_id,seller_id,archived_at')
        .eq('id', row.conversation_id)
        .maybeSingle();
      if (conversationError || !conversation || conversation.archived_at) return json({ error: 'Market conversation is not active.' }, 404);
      if (conversation.buyer_id === user.id) recipientId = String(conversation.seller_id || '');
      else if (conversation.seller_id === user.id) recipientId = String(conversation.buyer_id || '');
      else return json({ error: 'Sender is not a conversation participant.' }, 403);
      message = 'لديك رسالة جديدة في محادثات السوق.';
      route = 'market';
    } else {
      const { data, error } = await db.from('friend_requests')
        .select('id,requester_id,target_id,status')
        .eq('id', eventId)
        .maybeSingle();
      if (error || !data || data.requester_id !== user.id || data.status !== 'pending') {
        return json({ error: 'Pending friend request not found or not owned by sender.' }, 404);
      }
      recipientId = String(data.target_id);
      title = 'طلب صداقة جديد';
      message = 'وصلك طلب صداقة جديد.';
      route = 'notifications';
    }

    if (!uuid.test(recipientId) || recipientId === user.id) return json({ ok: true, sent: 0, skipped: 'no_recipient' });
    if (await isBlocked(db, user.id, recipientId)) return json({ ok: true, sent: 0, skipped: 'blocked' });

    if (Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON')) {
      const receiptCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      await db.from('push_delivery_receipts').delete().lt('created_at', receiptCutoff);
      const { error: receiptError } = await db.from('push_delivery_receipts').insert({
        recipient_id: recipientId, event_type: kind, event_id: eventId
      });
      if (receiptError?.code === '23505') return json({ ok: true, sent: 0, skipped: 'duplicate_event' });
      if (receiptError) throw new Error('push_delivery_receipt_failed');
    }

    const result = await sendPushToUser(db, recipientId, {
      title,
      body: message,
      type: kind,
      eventId,
      route,
    });
    return json({ ok: true, ...result });
  } catch (error) {
    console.error('[push-dispatch] operation failed:', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'تعذر إرسال إشعار الجهاز الآن.' }, 503);
  }
});
