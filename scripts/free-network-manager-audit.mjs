import fs from 'node:fs';
import assert from 'node:assert/strict';

const html=fs.readFileSync('index.html','utf8');
const indexFileText=html;
const mesh=fs.readFileSync('alwaha-local-mesh.js','utf8');
const native=fs.readFileSync('scripts/android/AlwahaLocalNetworkPlugin.java','utf8');
const start=html.indexOf('function openAlwahaFreeNetworkManager(){');
const end=html.indexOf('\n        window.openAlwahaFreeNetworkManager=openAlwahaFreeNetworkManager;',start);
assert.ok(start>=0&&end>start,'Free Network management screen must be defined and exported.');
const manager=html.slice(start,end);
const checks=[
 ['profile menu keeps a quick start/stop control and exposes a separate manager screen',html.includes('id="profile-free-network-toggle"')&&html.includes('onclick="toggleAlwahaLocalChatMode()"')&&html.includes('id="profile-free-network-manager"')&&html.includes('onclick="openAlwahaFreeNetworkManager()"')],
 ['manager is a proper accessible modal with a labelled title and explicit close control',manager.includes("setAttribute('role','dialog')")&&manager.includes('aria-modal')&&manager.includes('aria-labelledby')&&manager.includes('data-free-network-close')],
 ['manager opens without calling Supabase, fetch or any remote API',!/\b(?:fetch|supabaseFetch|marketFetch|alwahaInvokeEdgeFunction)\s*\(/.test(manager)],
 ['manager reads native capabilities using the Android plugin rather than guessing',manager.includes('plugin()?.getCapabilities')&&native.includes('public void getCapabilities(PluginCall call)')],
 ['manager distinguishes online and offline state without changing cloud authentication',manager.includes('navigator.onLine!==false')&&manager.includes('لا يوجد اتصال بالإنترنت')&&manager.includes('لا يتحول إلى وضع محلي')],
 ['manager distinguishes not supported, stopped, searching and verified connected states',manager.includes('متصلة بجسر محلي موثّق')&&manager.includes('قيد البحث عن جهاز قريب')&&manager.includes('غير مدعومة على هذا الجهاز')&&manager.includes('متوقفة')],
 ['manager renders actual Wi-Fi, Bluetooth, Nearby, permission and notification capability flags',[
  'nearbyConnectionsSupported','wifiDirectSupported','wifiEnabled','bluetoothClassicSupported','bluetoothEnabled','permissionsGranted','notificationsGranted'
 ].every(key=>manager.includes(key))],
 ['manager reports only the count of encrypted identity-verified Mesh peers and never falls back to raw Android radio counts or device IDs',manager.includes('getConnectedPeerCount')&&mesh.includes('function getConnectedPeerCount(){return transportEndpoints.size;}')&&mesh.includes('isBridgeActive,getConnectedPeerCount')&&manager.includes("typeof verifiedCount==='number'&&Number.isFinite(verifiedCount)?Math.max(0,verifiedCount):0")&&!manager.includes('nearbyConnectedPeers')&&!manager.includes('state.connectedPeers')&&manager.includes('getTransportType')&&!/endpointId|fingerprint|deviceAddress|getRemoteDevice|peer\.name/.test(manager)],
 ['manager displays call media as explicitly unavailable for the current Mesh route',manager.includes("caps.callMediaReady===false?'غير مدعومة حالياً'")&&manager.includes('المكالمات الحية عبر التمرير المتعدد غير مفعّلة')],
 ['manager shows consent and explicit user-disabled states from local preferences',manager.includes('alwaha_mesh_bridge_consent_v1')&&manager.includes('alwaha_mesh_user_disabled_v1')&&manager.includes('أوقفت الجسر يدوياً')&&manager.includes('رفضت المشاركة')],
 ['start/stop action routes through the existing permission and lifecycle handler',manager.includes('await toggleAlwahaLocalChatMode()')],
 ['consent management routes to the existing accept/decline/defer consent flow',manager.includes('await openAlwahaMeshBridgeConsentSettings()')],
 ['manager subscribes to local mode, transport, online and offline events',manager.includes("addEventListener('alwaha:mesh-mode'")&&manager.includes("addEventListener('alwaha:mesh-transport'")&&manager.includes("addEventListener('online'")&&manager.includes("addEventListener('offline'")],
 ['manager removes its event listeners when closed',manager.includes("removeEventListener('alwaha:mesh-mode'")&&manager.includes("removeEventListener('alwaha:mesh-transport'")&&manager.includes("removeEventListener('online'")&&manager.includes("removeEventListener('offline'")],
 ['manager handles capability failures and exposes a manual refresh action',manager.includes('تعذر تحديث القدرات')&&manager.includes('alwaha-free-network-refresh')&&manager.includes('finally{state.refreshing=false;render();}')],
 ['manager binds start/stop, refresh, consent and close controls to real DOM elements',manager.includes('id="alwaha-free-network-close"')&&manager.includes("byId('alwaha-free-network-toggle').addEventListener('click'")&&manager.includes("byId('alwaha-free-network-refresh').addEventListener('click'")&&manager.includes("byId('alwaha-free-network-consent').addEventListener('click'")&&manager.includes("byId('alwaha-free-network-close').addEventListener('click'")],
 ['manager protects against duplicate operations and disables actions while busy',manager.includes('if(state.busy)return')&&manager.includes('state.busy=true')&&manager.includes('toggle.disabled=state.busy')],
 ['manager is registered with and closed by the shared Android Back/Escape navigation stack',manager.includes('window.closeAlwahaFreeNetworkManager=close')&&manager.includes('delete window.closeAlwahaFreeNetworkManager')&&indexFileText.includes("const freeNetworkManager = document.getElementById('alwaha-free-network-manager');")&&indexFileText.includes('window.closeAlwahaFreeNetworkManager(); return;')&&indexFileText.includes("const meshConsent = document.getElementById('alwaha-mesh-bridge-consent');")&&indexFileText.includes("meshConsent.querySelector('[data-mesh-consent=\"later\"]')")],
 ['manager supports Escape, backdrop close, focus return and Tab focus containment',manager.includes("event.key==='Escape'")&&manager.includes('event.shiftKey&&document.activeElement===first')&&manager.includes('previousFocus.focus()')&&manager.includes('if(event.target===overlay)close()')],
 ['manager does not create fake battery or data usage estimates',manager.includes('لا توجد حالياً أداة قياس دقيقة لاستهلاك البيانات أو البطارية')&&!/estimatedBattery|estimatedDataUsage|batteryPercent\s*=|dataUsedMb\s*=/.test(manager)],
 ['native capabilities report call media as unsupported for this transport',native.includes('result.put("callMediaReady", false)')],
 ['radio setup verifies every radio that was missing rather than accepting one unrelated enabled radio',indexFileText.includes('const wifiReady=!missingWifi||next?.wifiEnabled===true;const bluetoothReady=!missingBluetooth||next?.bluetoothEnabled===true;if(wifiReady&&bluetoothReady)')&&indexFileText.includes("if(!wifiReady)pending.push('Wi‑Fi');if(!bluetoothReady)pending.push('Bluetooth');")],
 ['existing mesh API keeps its local bridge status and transport query available',mesh.includes('function isBridgeActive()')&&mesh.includes('function getTransportType()')&&mesh.includes('isBridgeActive,getConnectedPeerCount')&&mesh.includes('getTransportType')],
 ['public manager action is included in the static button-to-handler inventory',html.includes('onclick="openAlwahaFreeNetworkManager()"')&&html.includes('window.openAlwahaFreeNetworkManager=openAlwahaFreeNetworkManager;')]
];
let failed=0;
for(const [label,ok] of checks){console.log((ok?'PASS: ':'FAIL: ')+label);if(!ok)failed++;}
console.log('FREE_NETWORK_MANAGER_AUDIT='+(failed?'FAIL':'PASS')+' ('+(checks.length-failed)+'/'+checks.length+')');
if(failed)process.exit(1);
