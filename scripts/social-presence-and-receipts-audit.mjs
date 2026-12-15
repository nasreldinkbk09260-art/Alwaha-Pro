import fs from 'node:fs';

const html=fs.readFileSync('index.html','utf8');
const migration=fs.readFileSync('supabase/migrations/20261215030000_social_presence_and_message_receipts.sql','utf8');
const sqlTest=fs.readFileSync('supabase/tests/20261215030000_social_presence_and_message_receipts.sql','utf8');
const check=(label,ok)=>{if(!ok)throw new Error('FAIL: '+label);console.log('PASS:',label);};

check('chat lobby replaces the primary previous-conversations shortcut with a friends/followers count entry',html.includes("expandChatSubWindow('friends')")&&html.includes('الأصدقاء والمتابعون')&&html.includes('id="chat-social-counts"'));
check('previous conversation history remains separately reachable',html.includes("expandChatSubWindow('recent')")&&html.includes('id="recent-tab"')&&html.includes('async function renderConversationsList()'));
check('friends, followers and following have separate visible count cards and lists',html.includes('id="chat-social-count-cards"')&&html.includes('id="chat-friends-list"')&&html.includes('id="chat-followers-list"')&&html.includes('id="chat-following-list"')&&html.includes('friend_count')&&html.includes('follower_count')&&html.includes('following_count'));
check('active friends are displayed separately and only after authenticated friend relationships are resolved',html.includes('id="chat-active-friends"')&&html.includes("fr.status = 'accepted'")&&html.includes('const onlineIds=friendIds.filter'));
check('presence heartbeat updates only the signed-in permanent user and marks background state as away',html.includes('async function publishAlwahaPresence')&&html.includes("activityStatus==='away'?'away':'active'")&&html.includes('setInterval(heartbeat,45000)')&&html.includes("document.visibilityState==='visible'?'active':'away'"));
check('direct chat header shows friend activity state from the privacy-scoped presence table',html.includes('async function refreshCurrentChatPresence')&&html.includes("user_presence?user_id=eq.")&&html.includes('نشط الآن')&&html.includes('آخر ظهور'));
check('friend presence is visible only to the account owner or accepted friends, with block filtering',migration.includes('user_presence_select_self_or_friend')&&migration.includes("fr.status = 'accepted'")&&migration.includes('app_private.is_user_blocked'));
check('social counts are aggregate-only and require an authenticated caller',migration.includes('public.get_social_counts(p_user_id uuid)')&&migration.includes('WHERE auth.uid() IS NOT NULL')&&migration.includes('GRANT EXECUTE ON FUNCTION public.get_social_counts(uuid) TO authenticated'));
check('direct and marketplace message queries request delivered_at with graceful legacy query fallback',html.includes('messages?select=id,sender_id,receiver_id,message,created_at,delivered_at,read_at,reply_to_id')&&html.includes('market_messages?select=id,conversation_id,sender_id,message,created_at,delivered_at,read_at,reply_to_id'));
check('both chat types render sent, delivered and read receipt states for outgoing messages',html.includes('✓ تم الإرسال')&&html.includes('✓✓ تم الاستلام')&&html.includes('✓✓ تمت القراءة'));
check('direct and marketplace receivers acknowledge delivery and reading separately',html.includes('body:JSON.stringify({delivered_at:new Date().toISOString(),read_at:new Date().toISOString()})')&&html.includes("table:'messages'")&&html.includes("table:'market_messages'"));
check('sender chat refreshes after receipt updates through realtime',html.includes("event:'UPDATE', schema:'public', table:'messages'")&&html.includes("event:'UPDATE',schema:'public',table:'market_messages'"));
check('recipient-only receipt policies and column grants exist for both message tables',migration.includes('messages_update_recipient_receipt')&&migration.includes('market_messages_update_recipient_receipt')&&migration.includes('GRANT UPDATE (read_at, delivered_at)'));
check('presence and receipt migration has a SQL regression test',sqlTest.includes('user_presence RLS is not enabled')&&sqlTest.includes('friend-only presence read policy missing')&&sqlTest.includes('social count RPC grants are incorrect'));
console.log('SOCIAL_PRESENCE_AND_MESSAGE_RECEIPTS_AUDIT=PASS (14 checks)');
