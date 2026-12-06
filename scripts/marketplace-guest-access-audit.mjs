import fs from 'node:fs';

const read=(path)=>fs.readFileSync(path,'utf8');
const html=read('index.html');
const migration=read('supabase/migrations/20261206010000_marketplace_guest_buyer_permanent_seller.sql');
const test=read('supabase/tests/20261206010000_marketplace_guest_buyer_permanent_seller.sql');
const runner=read('scripts/ci-validate-supabase-sql.sh');
const pkg=JSON.parse(read('package.json'));
const check=(label,ok)=>{if(!ok)throw new Error('FAIL: '+label);console.log('PASS:',label);};
const slice=(start,end)=>{const a=html.indexOf(start),b=html.indexOf(end,a+start.length);return a>=0&&b>a?html.slice(a,b):'';};
const guestStart=slice('async function getCurrentMarketActor','async function requireAuthenticatedUser');
const sellerStart=slice('async function startMarketSellerChatInternal','async function renderCachedDirectConversationList');
const loader=slice('async function loadMarketMessages','async function sendMarketMessage');
const sender=slice('async function sendMarketMessage','async function subscribeToMarketConversation');
const inbox=slice('async function renderMarketConversationsList','async function hasMarketDeliverySchema');
const details=slice('async function openMarketProductDetails','function closeMarketProductDetails');
const switchMarket=slice('async function switchMarketSubView','async function detectMarketLifecycleSchema');

check('market visitor Auth is isolated from the primary app session',html.includes("storageKey: 'alwaha-pro-auth'")&&html.includes("storageKey: 'alwaha-market-guest-auth'")&&html.includes('const marketGuestClient'));
check('guest sessions are only created explicitly by the buyer contact path',guestStart.includes('marketGuestClient.auth.signInAnonymously({')&&sellerStart.includes("requireMarketActor('سجّل الدخول للتواصل مع البائع.',true)"));
check('market requests use the selected market actor token while preserving primary Auth for all other requests',html.includes('__alwahaAuthClient')&&html.includes('requestAuthClient?.auth.getSession()')&&html.includes('requestAuthClient.auth.refreshSession()')&&html.includes('function marketFetch(actor, endpoint, options = {})'));
check('anonymous visitors can browse listings and open buyer-side conversations',html.includes('تصفّح الإعلانات وتواصل مع البائع للشراء كزائر')&&html.includes('تواصل للشراء')&&sellerStart.includes('buyer_id:me.id')&&sellerStart.includes('fetchMarket'));
check('guest messages use the temporary Auth token and stay conversation-scoped',loader.includes('marketFetch(me,')&&loader.includes('conversation_id=eq.')&&sender.includes("marketFetch(me,'market_messages'")&&sender.includes('بقي النص في خانة الكتابة'));
check('guest chat hides account-only call, Mesh, media and voice-note controls',html.includes("callButton.style.display=guestMode?'none'")&&html.includes("meshButton.style.display=guestMode?'none'")&&html.includes("mediaButton.style.display=guestMode?'none'")&&html.includes("voiceButton.style.display=guestMode?'none'"));
check('guest inbox uses the guest token and does not disclose seller profile details',inbox.includes('getCurrentMarketActor()')&&inbox.includes('marketFetch')&&inbox.includes("me.is_anonymous?'البائع'"));
check('sell and my-items tabs remain blocked for non-permanent users',switchMarket.includes("view==='sell'||view==='my-items'")&&switchMarket.includes('getCurrentAuthUser()')&&switchMarket.includes("openSubProfileView('sub-prof-login')"));
check('product details offer buyer contact while keeping account-only actions hidden',details.includes('getCurrentMarketActor()')&&details.includes('تواصل للشراء مع البائع')&&details.includes('const canCall=!!me&&!me.is_anonymous')&&details.includes('(canCall?')&&details.includes('openPublicUserProfile'));
check('database migration restricts non-market writes to permanent accounts',migration.includes('permanent_account_insert_only')&&migration.includes('permanent_account_update_only')&&migration.includes('permanent_account_delete_only')&&migration.includes("auth.jwt()->>''is_anonymous''"));
check('database limits guests to buyer-owned conversations, messages and transactions',migration.includes('market_guest_buyer_select_only')&&migration.includes('market_guest_buyer_message_insert_only')&&migration.includes('market_guest_buyer_transaction_select_only'));
check('anonymous market buyers cannot upload, update or delete Storage objects while permanent sellers retain owner-scoped upload',migration.includes('storage_guest_permanent_account_insert_only')&&migration.includes('storage_guest_permanent_account_update_only')&&migration.includes('storage_guest_permanent_account_delete_only')&&test.includes('Anonymous buyer was able to upload a Storage object')&&test.includes('Anonymous buyer was able to update a Storage object')&&test.includes('Anonymous buyer was able to delete a Storage object')&&test.includes('seller-avatar.jpg'));
check('SQL regression verifies browsing, seller reply, isolation and denial of sell/social writes',test.includes('Anonymous buyer cannot read a public active listing')&&test.includes('Anonymous buyer was able to publish a product')&&test.includes('Anonymous buyer was able to publish a post')&&test.includes('Anonymous buyer was able to publish a comment')&&test.includes('Permanent seller cannot read guest buyer conversation')&&test.includes('Unrelated user can read guest marketplace conversation'));
check('guest SQL regression is included in the mandatory PostgreSQL CI runner',runner.includes('20261206010000_marketplace_guest_buyer_permanent_seller.sql')&&runner.includes('MARKETPLACE_GUEST_BUYER_RLS=PASS'));
check('guest marketplace audit is chained into the existing marketplace UI audit',pkg.scripts?.['audit:marketplace-guest']==='node scripts/marketplace-guest-access-audit.mjs'&&pkg.scripts?.['audit:marketplace-ui']?.includes('audit:marketplace-guest'));

check('guest Auth requires an explicit two-part terms/privacy acceptance before account creation',html.includes('requestMarketGuestConsent()')&&html.includes('market-guest-terms-consent')&&html.includes('market-guest-privacy-consent')&&html.includes('if (!consentAccepted) return null'));
check('guest Auth sends the exact server-required terms and privacy versions as user metadata',html.includes("alwaha_terms_version: '2026-11-15'")&&html.includes("alwaha_privacy_version: '2026-11-15'")&&html.includes('marketGuestClient.auth.signInAnonymously({'));
console.log('MARKETPLACE_GUEST_ACCESS_AUDIT=PASS');
