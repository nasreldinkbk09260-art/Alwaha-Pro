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
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;
type Body = Record<string, unknown>;
const asBody = (value: unknown): Body => value && typeof value === 'object' && !Array.isArray(value) ? value as Body : {};

async function isBlocked(db: any, a: string, b: string): Promise<boolean> {
  const { data, error } = await db.from('user_blocks').select('id')
    .or(`and(blocker_id.eq.${a},blocked_user_id.eq.${b}),and(blocker_id.eq.${b},blocked_user_id.eq.${a})`)
    .limit(1);
  if (error) throw new Error('call_invite_block_check_failed');
  return !!data?.length;
}

async function canCallOnline(db: any, callerId: string, receiverId: string): Promise<boolean> {
  const { data, error } = await db.from('friend_requests').select('id')
    .or(`and(requester_id.eq.${callerId},target_id.eq.${receiverId}),and(requester_id.eq.${receiverId},target_id.eq.${callerId})`)
    .eq('status', 'accepted').limit(1);
  if (error) throw new Error('call_invite_friendship_check_failed');
  return !!data?.length;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) return json({ error: 'Call invitation service is not configured.' }, 503);
  const tokenMatch = (req.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) return json({ error: 'Sign in is required.' }, 401);

  let body: Body;
  try {
    if (Number(req.headers.get('content-length') || 0) > 28_000) return json({ error: 'Request too large.' }, 413);
    body = asBody(await req.json());
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(tokenMatch[1].trim());
  const user = authData?.user;
  if (authError || !user) return json({ error: 'Invalid session.' }, 401);
  if (user.is_anonymous) return json({ error: 'Guest sessions cannot place calls.' }, 403);

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const action = String(body.action || '');

  try {
    if (action === 'create') {
      const receiverId = String(body.to || '');
      const sessionId = String(body.sessionId || '');
      const roomId = String(body.roomId || '');
      const mode = String(body.mode || 'online');
      const mediaType = String(body.mediaType || 'audio');
      const conversationId = body.conversationId ? String(body.conversationId) : null;
      const { data: callerProfile } = await db.from('users')
        .select('first_name,last_name')
        .eq('id', user.id)
        .maybeSingle();
      const displayName = [callerProfile?.first_name, callerProfile?.last_name]
        .map(value => String(value || '').trim())
        .filter(Boolean)
        .join(' ')
        .slice(0, 80) || 'مستخدم Alwaha-Pro';
      const offer = asBody(body.offer);
      const sdp = String(offer.sdp || '');
      if (!uuid.test(receiverId) || receiverId === user.id || !uuid.test(sessionId)
        || !roomId || roomId.length > 128 || !['online', 'market'].includes(mode)
        || !['audio', 'video'].includes(mediaType) || offer.type !== 'offer'
        || sdp.length < 16 || sdp.length > 20_000
        || (mode === 'market' && (!conversationId || !uuid.test(conversationId)))
        || (mode === 'online' && conversationId)) {
        return json({ error: 'Invalid call invitation.' }, 400);
      }

      if (await isBlocked(db, user.id, receiverId)) return json({ error: 'المكالمة غير متاحة بين هذين الحسابين.' }, 403);

      if (mode === 'online') {
        if (!(await canCallOnline(db, user.id, receiverId))) return json({ error: 'يجب قبول طلب الصداقة أولاً قبل الاتصال.' }, 403);
      } else {
        const { data: conversation, error } = await db.from('market_conversations')
          .select('id,buyer_id,seller_id,archived_at')
          .eq('id', conversationId)
          .maybeSingle();
        if (error || !conversation || conversation.archived_at
          || !((conversation.buyer_id === user.id && conversation.seller_id === receiverId)
            || (conversation.seller_id === user.id && conversation.buyer_id === receiverId))) {
          return json({ error: 'محادثة السوق غير نشطة أو لا تخص طرفَي الاتصال.' }, 403);
        }
      }

      const now = new Date().toISOString();
      await db.from('call_invites').update({ status: 'expired', updated_at: now })
        .eq('receiver_id', receiverId).eq('status', 'pending').lt('expires_at', now);

      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { count: recentCount, error: rateError } = await db.from('call_invites')
        .select('id', { count: 'exact', head: true })
        .eq('caller_id', user.id)
        .gte('created_at', since);
      if (rateError) throw new Error('call_invite_rate_check_failed');
      if ((recentCount || 0) >= 20) return json({ error: 'وصلت إلى الحد اليومي للمكالمات الصادرة. حاول لاحقاً.' }, 429);

      const retentionCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      await db.from('call_invites').delete().lt('expires_at', retentionCutoff);
      await db.from('push_delivery_receipts').delete().lt('created_at', retentionCutoff);
      const { data: active, error: activeError } = await db.from('call_invites').select('id')
        .eq('receiver_id', receiverId).eq('status', 'pending').gt('expires_at', now).limit(1);
      if (activeError) throw new Error('call_invite_busy_check_failed');
      if (active?.length) return json({ error: 'الطرف الآخر لديه مكالمة واردة بالفعل.' }, 409);

      const { data: invite, error } = await db.from('call_invites').insert({
        session_id: sessionId,
        caller_id: user.id,
        receiver_id: receiverId,
        mode,
        conversation_id: conversationId,
        media_type: mediaType,
        room_id: roomId,
        display_name: displayName,
        offer: { type: 'offer', sdp },
        status: 'pending',
        expires_at: new Date(Date.now() + 45_000).toISOString(),
      }).select('id,session_id,expires_at').single();
      if (error || !invite) throw new Error('call_invite_create_failed');

      if (Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON')) {
        const { error: receiptError } = await db.from('push_delivery_receipts').insert({
          recipient_id: receiverId, event_type: 'incoming_call', event_id: String(invite.id)
        });
        if (receiptError?.code && receiptError.code !== '23505') throw new Error('call_push_receipt_failed');
      }
      const push = await sendPushToUser(db, receiverId, {
        title: 'مكالمة واردة',
        body: mediaType === 'video' ? 'لديك مكالمة فيديو واردة.' : 'لديك مكالمة صوتية واردة.',
        type: 'incoming_call',
        eventId: String(invite.id),
        route: 'call',
        call: true,
      });
      return json({ ok: true, inviteId: invite.id, expiresAt: invite.expires_at, push });
    }

    if (action === 'pending') {
      const now = new Date().toISOString();
      const { data, error } = await db.from('call_invites')
        .select('id,session_id,caller_id,receiver_id,mode,conversation_id,media_type,room_id,display_name,offer,expires_at')
        .eq('receiver_id', user.id).eq('status', 'pending').gt('expires_at', now)
        .order('created_at', { ascending: false }).limit(3);
      if (error) throw new Error('call_invite_pending_lookup_failed');
      const safeInvites = [];
      for (const row of data || []) {
        if (await isBlocked(db, row.caller_id, row.receiver_id)) {
          await db.from('call_invites').update({ status: 'unavailable', updated_at: now }).eq('id', row.id).eq('status', 'pending');
          continue;
        }
        if (row.mode === 'online' && !(await canCallOnline(db, row.caller_id, row.receiver_id))) {
          await db.from('call_invites').update({ status: 'unavailable', updated_at: now }).eq('id', row.id).eq('status', 'pending');
          continue;
        }
        if (row.mode === 'market') {
          const { data: conversation, error: conversationError } = await db.from('market_conversations')
            .select('id,buyer_id,seller_id,archived_at')
            .eq('id', row.conversation_id).maybeSingle();
          if (conversationError || !conversation || conversation.archived_at
            || !((conversation.buyer_id === row.caller_id && conversation.seller_id === row.receiver_id)
              || (conversation.seller_id === row.caller_id && conversation.buyer_id === row.receiver_id))) {
            await db.from('call_invites').update({ status: 'unavailable', updated_at: now }).eq('id', row.id).eq('status', 'pending');
            continue;
          }
        }
        safeInvites.push(row);
      }
      const invites = safeInvites.map((row: any) => ({
        inviteId: row.id,
        type: 'offer',
        mode: row.mode,
        conversationId: row.conversation_id || undefined,
        to: row.receiver_id,
        from: row.caller_id,
        displayName: row.display_name,
        roomId: row.room_id,
        sessionId: row.session_id,
        mediaType: row.media_type,
        offer: row.offer,
        expiresAt: row.expires_at,
      }));
      return json({ ok: true, invites });
    }

    if (action === 'respond') {
      const inviteId = String(body.inviteId || '');
      const status = String(body.status || '');
      if (!uuid.test(inviteId) || !['accepted', 'declined', 'busy', 'no-answer', 'cancelled', 'unavailable', 'ended'].includes(status)) {
        return json({ error: 'Invalid call response.' }, 400);
      }
      const { data: invite, error: lookupError } = await db.from('call_invites')
        .select('id,caller_id,receiver_id,status,expires_at,mode,conversation_id')
        .eq('id', inviteId).maybeSingle();
      if (lookupError || !invite) return json({ error: 'Call invitation was not found.' }, 404);

      const isCaller = invite.caller_id === user.id;
      const isReceiver = invite.receiver_id === user.id;
      if (!isCaller && !isReceiver) return json({ error: 'Not a call participant.' }, 403);
      if (['accepted', 'declined', 'busy'].includes(status) && !isReceiver) return json({ error: 'Only the recipient may respond to this call.' }, 403);
      if (status === 'cancelled' && !isCaller) return json({ error: 'Only the caller may cancel a pending invitation.' }, 403);
      if (status === 'unavailable' && !isReceiver) return json({ error: 'Only the recipient may mark the invitation unavailable.' }, 403);
      if (status === 'accepted') {
        if (await isBlocked(db, invite.caller_id, invite.receiver_id)) {
          await db.from('call_invites').update({ status: 'unavailable', updated_at: new Date().toISOString() }).eq('id', inviteId).eq('status', 'pending');
          return json({ error: 'المكالمة لم تعد متاحة بعد تحديث الحظر.' }, 403);
        }
        if (invite.mode === 'online' && !(await canCallOnline(db, invite.caller_id, invite.receiver_id))) {
          await db.from('call_invites').update({ status: 'unavailable', updated_at: new Date().toISOString() }).eq('id', inviteId).eq('status', 'pending');
          return json({ error: 'الصداقة لم تعد مقبولة؛ تم رفض دعوة المكالمة.' }, 403);
        }
        if (invite.mode === 'market') {
          const { data: conversation, error: conversationError } = await db.from('market_conversations')
            .select('id,buyer_id,seller_id,archived_at')
            .eq('id', invite.conversation_id).maybeSingle();
          if (conversationError || !conversation || conversation.archived_at
            || !((conversation.buyer_id === invite.caller_id && conversation.seller_id === invite.receiver_id)
              || (conversation.seller_id === invite.caller_id && conversation.buyer_id === invite.receiver_id))) {
            await db.from('call_invites').update({ status: 'unavailable', updated_at: new Date().toISOString() }).eq('id', inviteId).eq('status', 'pending');
            return json({ error: 'محادثة السوق لم تعد متاحة؛ تم رفض دعوة المكالمة.' }, 403);
          }
        }
      }
      if (status === 'no-answer' && !isCaller && !isReceiver) return json({ error: 'Not allowed.' }, 403);
      if (invite.status !== 'pending' && !(status === 'ended' && invite.status === 'accepted')) {
        return json({ ok: true, unchanged: true, status: invite.status });
      }
      if (status === 'ended' && invite.status !== 'accepted') return json({ error: 'Only an accepted call can be ended.' }, 409);
      if (invite.status === 'pending' && new Date(invite.expires_at).getTime() <= Date.now() && status !== 'no-answer') {
        await db.from('call_invites').update({ status: 'expired', updated_at: new Date().toISOString() }).eq('id', inviteId).eq('status', 'pending');
        return json({ error: 'انتهت صلاحية دعوة المكالمة.' }, 410);
      }
      const now = new Date().toISOString();
      const patch: Record<string, unknown> = { status, updated_at: now };
      if (status === 'accepted') patch.answered_at = now;
      if (status !== 'accepted') patch.ended_at = now;
      const { data: updated, error } = await db.from('call_invites')
        .update(patch).eq('id', inviteId).eq('status', invite.status)
        .select('id,status').maybeSingle();
      if (error) throw new Error('call_invite_response_failed');
      return json({ ok: true, updated: !!updated, status: updated?.status || invite.status });
    }

    return json({ error: 'Unsupported call invitation action.' }, 400);
  } catch (error) {
    console.error('[call-invites] operation failed:', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'تعذر تحديث دعوة المكالمة الآن.' }, 503);
  }
});
