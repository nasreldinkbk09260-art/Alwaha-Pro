import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html=fs.readFileSync('index.html','utf8');
const start=html.indexOf('class CallSignalingManager {');
const marker='\n        let pendingKidsRoomAfterConnect = false;';
const close=html.indexOf(marker,start);
assert.ok(start>=0&&close>start,'CallSignalingManager source block is found before the Kids Room chooser helpers');
const classSource=html.slice(start,close).trim();
const sent=[],topics=[],removed=[],tones=[],ui=[];
const context={
  supabaseClient:{},
  sanitizeChannelPart:value=>String(value).replace(/[^A-Za-z0-9_-]/g,'_'),
  console,
  currentChatUser:'المتصل المتوقع',
  window:{addEventListener(){},AlwahaCallFeedback:{play(kind){tones.push(kind);}}},
  updateCallUi:(state,meta)=>ui.push({state,meta}),
  setCallModal:open=>ui.push({modal:open}),
  cancelPendingKidsRoomAfterConnect(){},
  stopAlwahaCallRingtone(){},
  stopCallTimer(){},
  resetAlwahaCallAudioRoute(){return Promise.resolve();},
  triggerToastNotification(){}
};
vm.createContext(context);
vm.runInContext(classSource+'\nthis.CallSignalingManager=CallSignalingManager;',context,{filename:'index.html:CallSignalingManager'});
const manager=new context.CallSignalingManager();
manager.myId='recipient-1';manager.peerId='peer-2';manager.sessionId='session-1';
manager.client={
  channel(topic,options){topics.push({topic,options});return {send:async payload=>{sent.push(payload);return 'ok';}};},
  removeChannel:async channel=>{removed.push(channel);}
};
manager.subscribeChannel=async()=>{};

await manager.sendCallResult('peer-2','market-session','busy','market');
assert.equal(topics[0].topic,'market-call-inbox-peer-2','market result uses the market inbox topic');
assert.equal(sent[0].event,'webrtc-market-call-result','market result uses its own broadcast event');
assert.equal(sent[0].payload.mode,'market','market mode is preserved in payload');
assert.equal(sent[0].payload.status,'busy','market busy outcome is preserved');

await manager.sendCallResult('peer-2','friend-session','declined');
assert.equal(topics[1].topic,'call-inbox-peer-2','friend result stays on friend inbox');
assert.equal(sent[1].event,'webrtc-call-result','friend result uses friend broadcast event');
assert.equal(sent[1].payload.mode,'online','friend result mode is explicit');
assert.equal(removed.length,2,'temporary result channels are always removed');

let ended=0;
manager.end=async notify=>{ended++;assert.equal(notify,false);};
await manager.handleIncomingCallResult({to:'someone-else',from:'peer-2',sessionId:'session-1',status:'busy'});
await manager.handleIncomingCallResult({to:'recipient-1',from:'spoofed-peer',sessionId:'session-1',status:'busy'});
await manager.handleIncomingCallResult({to:'recipient-1',from:'peer-2',sessionId:'stale-session',status:'busy'});
assert.equal(ended,0,'wrong recipient, peer and stale session results are ignored');
await manager.handleIncomingCallResult({to:'recipient-1',from:'peer-2',sessionId:'session-1',status:'busy',mode:'market'});
assert.equal(ended,1,'valid expected peer result ends the pending outgoing call');
assert.equal(ui.filter(x=>x.state==='idle').length,1,'valid result displays the terminal state');
assert.ok(ui.some(x=>x.meta?.text==='الطرف مشغول حالياً.'),'busy state displays the correct Arabic message');
assert.equal(tones.at(-1),'busy','busy state plays its distinct tone');

console.log('CALL_SIGNALING_RUNTIME_AUDIT=PASS (market/friend routing, payload mode, cleanup, recipient/peer/session validation and busy UI state)');

const stalledContext={
  supabaseClient:{},
  sanitizeChannelPart:value=>String(value).replace(/[^A-Za-z0-9_-]/g,'_'),
  console,
  currentChatUser:'الطرف الآخر',
  window:{__alwahaCallTerminationRequested:false,addEventListener(){},closeAlwahaKidsMode(){},AlwahaCallFeedback:{stop(){},play(kind){tones.push(kind);}}},
  updateCallUi:(state,meta)=>ui.push({state,meta}),
  setCallModal:open=>ui.push({modal:open}),
  cancelPendingKidsRoomAfterConnect(){},
  stopAlwahaCallRingtone(){},
  stopCallTimer(){},
  resetAlwahaCallAudioRoute(){return new Promise(()=>{});},
  triggerToastNotification(){},
  setTimeout,
  clearTimeout,
  document:{getElementById(){return null;}}
};
vm.createContext(stalledContext);
vm.runInContext(classSource+'\nthis.CallSignalingManager=CallSignalingManager;',stalledContext,{filename:'index.html:CallSignalingManager:stalled-cleanup'});
const stalled=new stalledContext.CallSignalingManager();
stalled.cleanupTimeoutMs=20;
stalled.myId='recipient';stalled.peerId='peer';stalled.sessionId='session';stalled.mode='online';
stalled.call={endCall(notify){assert.equal(notify,false);}};
stalled.roomChannel={topic:'call-room'};
stalled.client={removeChannel:()=>new Promise(()=>{})};
const cleanupStartedAt=Date.now();
await stalled.handleCallState('remote-ended');
assert.ok(ui.some(item=>item.state==='idle'&&item.meta?.text==='أنهى الطرف الآخر المكالمة.'),'remote-ended must show the idle/close state before async cleanup finishes');
assert.ok(ui.some(item=>item.modal===true),'remote-ended must reopen the call result view immediately');
assert.equal(stalled.call,null,'the media session is detached synchronously');
assert.equal(stalled.roomChannel,null,'the room channel reference is detached synchronously');
await stalled.endCleanupPromise;
assert.ok(Date.now()-cleanupStartedAt>=10,'the cleanup probe must actually wait for its short timeout');
assert.ok(Date.now()-cleanupStartedAt<250,'hung native audio and Realtime cleanup must be bounded');
assert.ok(ui.some(item=>item.state==='idle'),'the call close action remains available after remote termination');

console.log('CALL_TERMINAL_UI_AUDIT=PASS (remote end reveals close state immediately; media/channel teardown is synchronous and asynchronous cleanup is deadline-bounded)');

const uuidHelperStart=html.indexOf('function createAlwahaCallSessionId() {');
const uuidHelperEnd=html.indexOf('\nclass VoiceCall {',uuidHelperStart);
assert.ok(uuidHelperStart>=0&&uuidHelperEnd>uuidHelperStart,'call session UUID helper is placed before VoiceCall');
const uuidHelperSource=html.slice(uuidHelperStart,uuidHelperEnd);
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const nativeUuidContext={crypto:{randomUUID:()=> 'a1234567-b123-4cde-8f01-123456789abc'}};
vm.createContext(nativeUuidContext);
vm.runInContext(uuidHelperSource+'\nthis.createAlwahaCallSessionId=createAlwahaCallSessionId;',nativeUuidContext);
assert.equal(nativeUuidContext.createAlwahaCallSessionId(),'a1234567-b123-4cde-8f01-123456789abc');
const fallbackUuidContext={crypto:{getRandomValues(bytes){for(let i=0;i<bytes.length;i++)bytes[i]=i;return bytes;}}};
vm.createContext(fallbackUuidContext);
vm.runInContext(uuidHelperSource+'\nthis.createAlwahaCallSessionId=createAlwahaCallSessionId;',fallbackUuidContext);
const fallbackUuid=fallbackUuidContext.createAlwahaCallSessionId();
assert.match(fallbackUuid,uuidPattern,'WebView fallback must satisfy the call-invites UUID contract');
assert.equal(fallbackUuid[14],'4');
assert.ok('89ab'.includes(fallbackUuid[19].toLowerCase()));

const throwingCryptoContext={crypto:{randomUUID(){throw new Error('randomUUID unavailable');},getRandomValues(bytes){for(let i=0;i<bytes.length;i++)bytes[i]=i+1;return bytes;}}};
vm.createContext(throwingCryptoContext);
vm.runInContext(uuidHelperSource+'\nthis.createAlwahaCallSessionId=createAlwahaCallSessionId;',throwingCryptoContext);
assert.match(throwingCryptoContext.createAlwahaCallSessionId(),uuidPattern,'throwing randomUUID falls back to getRandomValues');
const legacyUuidContext={Math:{random:()=>0.25,floor:Math.floor}};
vm.createContext(legacyUuidContext);
vm.runInContext(uuidHelperSource+'\nthis.createAlwahaCallSessionId=createAlwahaCallSessionId;',legacyUuidContext);
assert.match(legacyUuidContext.createAlwahaCallSessionId(),uuidPattern,'no-WebCrypto fallback still creates UUID v4');
assert.equal((html.match(/const sessionId=createAlwahaCallSessionId\(\);/g)||[]).length,2);
console.log('CALL_SESSION_UUID_RUNTIME=PASS (native crypto, old-WebView fallback, legacy fallback, and server UUID contract)');
