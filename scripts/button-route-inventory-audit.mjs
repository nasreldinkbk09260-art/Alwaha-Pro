import fs from 'node:fs';

const read=(file)=>{if(!fs.existsSync(file))throw new Error('Missing UI source: '+file);return fs.readFileSync(file,'utf8');};
const sourceFiles=[
  'index.html','production-polish.js','compatibility.js','games.js',
  'alwaha-experience.js','alwaha-modal-shell.js','alwaha-kids-room.js',
  'alwaha-local-vault.js','alwaha-smart-assistant.js','alwaha-profile-editor.js','alwaha-theme-packs.js','alwaha-theme-reference-layouts.js',
  'scripts/native-back-handler.mjs'
];
const sources=new Map(sourceFiles.map(file=>[file,read(file)]));
const all=[...sources.values()].join('\n');
const html=sources.get('index.html');
const definitions=new Set();
for(const m of all.matchAll(/\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g))definitions.add(m[1]);
for(const m of all.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=/g))definitions.add(m[1]);
for(const m of all.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\s*;/g)){definitions.add(m[1]);definitions.add(m[2]);}
if(sources.get('alwaha-theme-packs.js').includes('cycleTheme: async () =>'))definitions.add('cycleTheme');
for(const m of all.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^\n]*?\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g))definitions.add(m[1]);

const ignored=new Set([
  'event','this','if','for','while','switch','catch','function','return',
  'setTimeout','setInterval','clearTimeout','clearInterval','confirm','alert','prompt',
  'parseInt','parseFloat','Number','String','Boolean','Math','JSON','Date','Array',
  'Object','Promise','console','encodeURIComponent','decodeURIComponent',
  'stopPropagation','preventDefault','closest','remove','slice','trim','map','filter',
  'forEach','find','includes','join','push','setItem','getItem','removeItem','focus',
  'click','getElementById','querySelector','querySelectorAll','addEventListener',
  'dispatchEvent','classList','getAttribute','setAttribute','scrollIntoView',
  'toLocaleString','toLocaleTimeString','toLocaleDateString','toISOString',
  'replace','split','match','test','format','toString'
]);
const buttons=[...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button\s*>/gi)].map((m,index)=>{
  const full=m[0],open=full.match(/^<button\b[^>]*>/i)?.[0]||'';
  const attr=(name)=>{
    const lower=open.toLowerCase(),needle=name.toLowerCase();
    let at=lower.indexOf(needle);
    while(at>=0){
      const before=at===0?' ':open[at-1],after=open[at+needle.length]||' ';
      if(!/[a-z0-9_:-]/i.test(before)&&!/[a-z0-9_:-]/i.test(after)){
        let i=at+needle.length;
        while(/\s/.test(open[i]||''))i++;
        if(open[i++]!=='='){at=lower.indexOf(needle,at+needle.length);continue;}
        while(/\s/.test(open[i]||''))i++;
        const quote=open[i++];if(quote!==String.fromCharCode(34)&&quote!==String.fromCharCode(39))return '';
        const end=open.indexOf(quote,i);return end<0?'':open.slice(i,end);
      }
      at=lower.indexOf(needle,at+needle.length);
    }
    return '';
  };
  const onclick=attr('onclick'),explicitType=attr('type'),type=explicitType||'button';
  const label=attr('aria-label')||attr('title')||full
    .replace(/<script[\s\S]*?<\/script>/gi,' ')
    .replace(/<style[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]+>/g,' ').replace(/\$\{[^}]*\}/g,' dynamic action ')
    .replace(/&nbsp;|&#160;/gi,' ').replace(/&times;/gi,'×')
    .replace(/\s+/g,' ').trim();
  const line=html.slice(0,m.index).split('\n').length;
  return {index:index+1,full,open,id:attr('id'),type,explicitType,onclick,label,line};
});
const failures=[];
let inlineCount=0,formCount=0,boundCount=0,disabledCount=0;
const need=(condition,message)=>{if(!condition)failures.push(message);};

for(const b of buttons){
  need(['button','submit'].includes(String(b.explicitType||'').toLowerCase()),'Button #'+b.index+' at line '+b.line+' must declare an explicit type="button" or type="submit".');
  need(!!b.label,'Button #'+b.index+' at line '+b.line+' has no accessible name (id='+b.id+').');
  // Disabled controls are intentionally presentation-only (for example, theme previews).
  // They still require an explicit type and accessible name, but have no action to route.
  if(/\sdisabled(?:\s|>)/i.test(b.open)){disabledCount++;continue;}
  if(b.onclick){
    inlineCount++;
    const calls=[...b.onclick.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]).filter(name=>!ignored.has(name));
    const forwardsToFileInput=b.onclick.includes('document.getElementById(')&&b.onclick.includes('.click()');
    const forwardsToNativePushModule=b.id==='profile-push-toggle'
      && b.onclick.includes('AlwahaPushNotifications')
      && b.onclick.includes('toggleFromProfile')
      && html.includes('src="./alwaha-push-notifications.js"');
    need(calls.length>0||forwardsToFileInput||forwardsToNativePushModule,'Button #'+b.index+' at line '+b.line+' has an onclick but no recognized action or file-input route.');
    for(const name of calls)need(definitions.has(name),'Button #'+b.index+' at line '+b.line+' calls undefined handler '+name+'.');
    continue;
  }
  if(b.type==='submit'){
    formCount++;
    if(b.id==='verification-submit-button')
      need(html.includes('<form id="verification-request-form" onsubmit="submitAccountVerificationRequest(event)"'),'Verification submit button must submit through submitAccountVerificationRequest.');
    else if(b.id==='home-post-edit-save-btn')
      need(html.includes('<form id="home-post-edit-form"')&&html.includes('onsubmit="saveEditedHomePost(event)"'),'Home edit save button must submit through saveEditedHomePost.');
    else if(b.id==='market-action-submit')
      need(html.includes("modal.querySelector('#market-action-form')?.addEventListener('submit',submitMarketActionForm)")&&html.includes('async function submitMarketActionForm(event)'),'Marketplace action submit button must route through submitMarketActionForm.');
    else need(false,'Unclassified submit button #'+b.index+' at line '+b.line+' has no explicit form route.');
    continue;
  }
  boundCount++;
  if(b.id==='alwaha-smart-assistant-action'){
    need(sources.get('alwaha-smart-assistant.js').includes("action?.addEventListener('click', () => runAction(action.dataset.action || ''))"),'Smart assistant action must bind its click listener.');
  }else if(['startCallBtn','acceptCallBtn','declineCallBtn','muteBtn','endCallBtn'].includes(b.id)){
    const binding={
      startCallBtn:"startBtn.onclick = () => initiateVoiceCall('online')",
      acceptCallBtn:'acceptBtn.onclick = () => acceptIncomingCall()',
      declineCallBtn:'declineBtn.onclick = () => rejectIncomingCall()',
      muteBtn:'muteBtn.onclick = () => {',
      endCallBtn:'endBtn.onclick = () => terminateVoiceCall()'
    }[b.id];
    need(html.includes('function bindCallControls()')&&html.includes(binding),'Call button '+b.id+' must be bound by bindCallControls.');
  }else{
    const text=b.full;
    if(text.includes('data-mesh-consent="yes"'))need(html.includes("overlay.querySelector('[data-mesh-consent=\"yes\"]').addEventListener('click'"),'Mesh consent accept button must be bound.');
    else if(text.includes('data-mesh-consent="no"'))need(html.includes("overlay.querySelector('[data-mesh-consent=\"no\"]').addEventListener('click'"),'Mesh consent decline button must be bound.');
    else if(text.includes('data-mesh-consent="later"'))need(html.includes("overlay.querySelector('[data-mesh-consent=\"later\"]').addEventListener('click'"),'Mesh consent defer button must be bound.');
    else if(text.includes('data-enable-bt'))need(html.includes("overlay.querySelector('[data-enable-bt]')?.addEventListener('click'"),'Bluetooth enable action must be bound.');
    else if(text.includes('data-enable-wifi'))need(html.includes("overlay.querySelector('[data-enable-wifi]')?.addEventListener('click'"),'Wi-Fi panel action must be bound.');
    else if(text.includes('data-radio-retry'))need(html.includes("overlay.querySelector('[data-radio-retry]').addEventListener('click'"),'Radio retry action must be bound.');
    else if(text.includes('data-radio-cancel'))need(html.includes("overlay.querySelector('[data-radio-cancel]').addEventListener('click'"),'Radio cancel action must be bound.');
    else if(text.includes('data-video-call-mode="normal"'))need(html.includes("overlay.querySelector('[data-video-call-mode=\"normal\"]').addEventListener('click'"),'Normal video mode action must be bound.');
    else if(text.includes('data-video-call-mode="kids"'))need(html.includes("overlay.querySelector('[data-video-call-mode=\"kids\"]').addEventListener('click'"),'Kids video mode action must be bound.');
    else if(text.includes('data-video-call-cancel'))need(html.includes("overlay.querySelector('[data-video-call-cancel]').addEventListener('click', finish)"),'Video chooser cancel action must be bound.');
    else if(text.includes('data-market-action-close'))need(html.includes("modal.querySelector('[data-market-action-close]')?.addEventListener('click',()=>closeMarketActionForm())"),'Marketplace modal close action must be bound.');
    else if(text.includes('id="market-guest-consent-accept"'))need(html.includes("accept?.addEventListener('click',()=>finish(!!terms?.checked && !!privacy?.checked))")&&html.includes('accept.disabled = !ready')&&html.includes("terms?.addEventListener('change',update)")&&html.includes("privacy?.addEventListener('change',update)"),'Marketplace guest consent accept must require both terms and privacy checkboxes.');
    else if(text.includes('id="market-guest-consent-cancel"'))need(html.includes("modal.querySelector('#market-guest-consent-cancel')?.addEventListener('click',()=>finish(false))"),'Marketplace guest consent cancel must close without creating a guest session.');
    else if(b.id==='alwaha-free-network-close'||text.includes('data-free-network-close'))need(html.includes("byId('alwaha-free-network-close').addEventListener('click',close)"),'Free network manager close action must be explicitly bound.');
    else if(b.id==='alwaha-free-network-toggle')need(html.includes("byId('alwaha-free-network-toggle').addEventListener('click',async()=>")&&html.includes('await toggleAlwahaLocalChatMode()'),'Free network manager start/stop action must route through the existing lifecycle handler.');
    else if(b.id==='alwaha-free-network-refresh')need(html.includes("byId('alwaha-free-network-refresh').addEventListener('click',()=>{void refresh();})"),'Free network manager refresh action must be bound.');
    else if(b.id==='alwaha-free-network-consent')need(html.includes("byId('alwaha-free-network-consent').addEventListener('click',async()=>")&&html.includes('await openAlwahaMeshBridgeConsentSettings()'),'Free network manager consent action must route through the existing consent flow.');
    else if(text.includes('data-theme-pack-action=')||text.includes('data-theme-pack-download='))need(
      sources.get('alwaha-theme-packs.js').includes("closest?.('[data-theme-pack-action], [data-theme-pack-download]')") &&
      sources.get('alwaha-theme-packs.js').includes('void activateFromPicker(action.dataset.themePackAction || action.dataset.themePackDownload)') &&
      html.includes('alwaha-theme-packs.js?v=3.0.4-four-theme-library-20261218-v5'),
      'Theme preview/download button must route through the bundled local theme-pack manager.');
    else if(text.includes('data-theme-pack-remove='))need(
      sources.get('alwaha-theme-packs.js').includes("closest?.('[data-theme-pack-remove]')") &&
      sources.get('alwaha-theme-packs.js').includes('void removePack(remove.dataset.themePackRemove)'),
      'Theme removal button must route through the local pack deletion handler.');
    else if(text.includes('data-season-file='))need(
      sources.get('alwaha-theme-packs.js').includes("closest?.('[data-season-file]')") &&
      sources.get('alwaha-theme-packs.js').includes('void previewSeason(season.dataset.seasonFile)'),
      'Season card must route through the locally stored wallpaper preview handler.');
    else need(false,'Unclassified button without inline handler: #'+b.index+' at line '+b.line+' id='+b.id+'.');
  }
}
const eventAttributes=[...html.matchAll(/\bon(?:click|change|input|submit|keydown|keyup|touchstart|touchend|load|error)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)];
for(const m of eventAttributes){
  const expr=m[1]??m[2]??'';
  for(const call of expr.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)){
    const name=call[1];
    if(!ignored.has(name))need(definitions.has(name),'Inline event refers to undefined handler '+name+': '+expr.slice(0,120));
  }
}

const profileMenuRoutes=['sub-prof-register','sub-prof-login','sub-prof-recovery','sub-prof-password-change','sub-prof-privacy','sub-prof-verify','sub-prof-settings'];
const mainButtonTags=[...html.matchAll(/<button\b[^>]*>/gi)].map(m=>m[0]);
for(const view of profileMenuRoutes){
  const action='onclick="openSubProfileView(\''+view+'\')"';
  const nativeButton=mainButtonTags.some(tag=>tag.includes(action)&&/\btype="button"/i.test(tag));
  const legacyDiv=[...html.matchAll(/<div\b[^>]*>/gi)].some(m=>m[0].includes(action));
  need(nativeButton,'Profile navigation '+view+' must use a native button.');
  need(!legacyDiv,'Profile navigation '+view+' must not remain a clickable div.');
}
need(html.includes('role="button" tabindex="0"')&&html.includes('onkeydown="activateDirectConversationRow(event)"')&&html.includes('function activateDirectConversationRow(event)')&&html.includes("if(key!=='Enter'&&key!==' ')")&&html.includes('event.currentTarget?.click()'),
  'Online direct-conversation rows must support Enter and Space keyboard activation through a named handler.');

const adminHtml=read('admin-app/index.html');
const adminButtons=[...adminHtml.matchAll(/<button\b[^>]*>/gi)].map(m=>m[0]);
const invalidAdminTypes=adminButtons.filter(tag=>{
  const match=tag.match(/\btype\s*=\s*["']([^"']+)["']/i);
  return !match||!['button','submit'].includes(match[1].toLowerCase());
});
need(adminButtons.length>=40,'Admin button inventory unexpectedly shrank; review its parser.');
need(invalidAdminTypes.length===0,'Every admin dashboard button must explicitly declare type="button" or type="submit".');
const adminDirectIds=['logout','refreshRequests','refreshReports','loadMoreReports','refreshSupport','loadMoreSupport','refreshUsers','refreshDevelopment','exportAuditCsv','refreshAudit','loadMoreAudit','purgeTestMedia','downloadManagementBackup','reloadManagementConfig','saveManagementVisualConfig','formatManagementConfig','saveManagementConfig','saveStaffRole'];
for(const id of adminDirectIds)
  need(adminHtml.includes("$('"+id+"').addEventListener('click'"),'Admin button #'+id+' must have an explicit click listener.');
need(adminHtml.includes("$('loginForm').addEventListener('submit'")&&adminHtml.includes("$('developmentTaskForm').addEventListener('submit'"),
  'Admin login and development forms must retain explicit submit handlers.');
need(adminHtml.includes("document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click'"),
  'Admin navigation tabs must use a delegated tab route.');
for(const [host,selector] of [['supportList','data-ticket-action'],['developmentTaskList','data-task-status'],['usersList','data-user-execute'],['reportsList','data-report-id'],['requestsList','data-id']]){
  need(adminHtml.includes("$('"+host+"').addEventListener('click'")&&adminHtml.includes(selector),
    'Admin dynamic action '+selector+' must have a delegated handler on '+host+'.');
}

need(buttons.length>=200,'Static button inventory unexpectedly shrank below 200; review parser or source changes.');
need(inlineCount+formCount+boundCount+disabledCount===buttons.length,'Button route categories do not sum to the complete inventory.');
if(failures.length){
  for(const failure of failures)console.error('FAIL:',failure);
  console.error('BUTTON_ROUTE_INVENTORY=FAIL ('+failures.length+' failures; '+buttons.length+' buttons)');
  process.exit(1);
}
console.log('PASS: every static button has an accessible name and explicit type.');
console.log('PASS: profile navigation and conversation rows are keyboard-accessible.');
console.log('PASS: admin buttons have explicit types and direct/delegated routes ('+adminButtons.length+' controls).');
console.log('PASS: every inline button handler resolves to a declared function.');
console.log('PASS: every form submit button maps to its owning form submit handler.');
console.log('PASS: all non-inline call, assistant, consent, radio, video and marketplace controls have explicit event bindings.');
console.log('BUTTON_ROUTE_INVENTORY=PASS ('+buttons.length+' buttons; '+inlineCount+' inline; '+formCount+' form-submit; '+boundCount+' bound; '+disabledCount+' disabled previews/controls)');
