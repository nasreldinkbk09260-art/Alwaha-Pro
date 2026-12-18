import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(path, 'utf8');
const html = read('index.html');
const packs = read('alwaha-theme-packs.js');
const serviceWorker = read('sw.js');
const build = read('scripts/build-web.mjs');
const refCss = read('alwaha-theme-reference-layouts.css');
const refJs = read('alwaha-theme-reference-layouts.js');
const pkg = JSON.parse(read('package.json'));

const checks = [];
const check = (name, condition) => checks.push([name, Boolean(condition)]);

const optionalThemes = ['glow', 'oasis', 'abyss'];
const wallpaperFiles = ['theme-glow.webp','theme-oasis.webp','theme-abyss.webp'];
const heroFiles = ['theme-glow-hero.webp','theme-oasis-hero.webp','theme-abyss-hero.webp'];
const sceneryFiles = [
  'bg-nebula.webp','bg-aurora.webp','bg-underwater.webp',
  'bg-spring.webp','bg-summer.webp','bg-autumn.webp','bg-winter.webp'
];

check('built-in default is always selectable and has a return button',
  html.includes('data-theme-choice="default"') &&
  html.includes('data-theme-reset-default') &&
  html.includes('العودة إلى الافتراضي') &&
  !html.includes('data-theme-pack-action="default"'));

check('only the three optional themes are downloadable packs',
  optionalThemes.every(id => packs.includes(id + ': {')) &&
  !/\bdefault\s*:\s*\{/.test(packs) &&
  optionalThemes.every(id => html.includes('data-theme-pack-download="' + id + '"')));

check('default selection returns to original UI without downloading',
  packs.includes("if (id === 'default')") &&
  packs.includes("window.changeAppTheme('default', false)") &&
  packs.includes("await applyWallpaper('default')"));

check('each optional theme has a valid local WebP wallpaper and all three are registered',
  wallpaperFiles.every(file => {
    const bytes = fs.readFileSync('assets/themes/' + file);
    return bytes.length > 1000 && bytes.subarray(0,4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8,12).toString('ascii') === 'WEBP';
  }) &&
  optionalThemes.every(id => packs.includes("primary: 'theme-" + id + ".webp'")));

check('each optional theme includes its matching local hero banner and visual preview slot',
  heroFiles.every(file => {
    const bytes = fs.readFileSync('assets/themes/' + file);
    return bytes.length > 1000 && bytes.subarray(0,4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8,12).toString('ascii') === 'WEBP' && packs.includes(file);
  }) &&
  optionalThemes.every(id => packs.includes("hero: 'theme-" + id + "-hero.webp'") &&
    html.includes('data-theme-preview="' + id + '"')));

check('optional WebP wallpapers and hero banners are excluded from automatic install precache',
  wallpaperFiles.concat(heroFiles).every(file => !serviceWorker.includes(file)) &&
  serviceWorker.includes("url.pathname.startsWith('/assets/themes/theme-')") &&
  serviceWorker.includes('event.respondWith(fetch(request))'));

check('download manager fetches wallpaper and scenery from same-origin bundled paths',
  packs.includes("file.startsWith('theme-') ? './assets/themes/' : './assets/backgrounds/'") &&
  packs.includes("new URL(assetRoot + file, document.baseURI)") &&
  packs.includes("credentials: 'same-origin'") &&
  !/https?:\/\/[A-Za-z0-9.-]+\//.test(packs));

check('theme packs are stored locally in IndexedDB with atomic metadata',
  packs.includes("DB_NAME = 'alwaha-theme-packs-v1'") &&
  packs.includes("STORE_ASSETS = 'assets'") &&
  packs.includes("STORE_META = 'meta'") &&
  packs.includes('indexedDB.open(DB_NAME, DB_VERSION)') &&
  packs.includes('blob: entry.blob') &&
  packs.includes('version: PACK_VERSION') &&
  packs.includes('tx.oncomplete = () => resolve(true)'));

check('downloads validate MIME type and bounded file and pack size',
  packs.includes('MAX_ASSET_BYTES = 3 * 1024 * 1024') &&
  packs.includes('MAX_PACK_BYTES = 10 * 1024 * 1024') &&
  packs.includes('blob.size > MAX_ASSET_BYTES') &&
  packs.includes("!/^image\\//i.test(blob.type || '')") &&
  packs.includes('totalBytes > MAX_PACK_BYTES'));

check('all seasonal and scenery images exist and remain offline-capable',
  sceneryFiles.every(file => fs.existsSync('assets/backgrounds/' + file) &&
    serviceWorker.includes("'./assets/backgrounds/" + file + "'")));

check('each theme has a distinct full-app layout with matching locally downloaded hero and story styling',
  optionalThemes.every(id => refCss.includes('body[data-alwaha-theme="' + id + '"]')) &&
  refCss.includes('--wa-theme-hero-image') &&
  refCss.includes('season-waterfall') &&
  refCss.includes('season-spring') &&
  refCss.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));

check('reference script connects search, composer and live dashboard controls',
  refJs.includes('openAlwahaHomeSearch') &&
  refJs.includes('focusHomePostComposer') &&
  refJs.includes('notification-badge-nav') &&
  refJs.includes('navigator.onLine'));

check('theme card previews remain separate from dedicated download controls',
  optionalThemes.every(id => html.includes('data-theme-preview="' + id + '"') &&
    html.includes('data-theme-pack-download="' + id + '"')) &&
  packs.includes("closest?.('[data-theme-pack-action], [data-theme-pack-download]')") &&
  packs.includes("document.querySelector('[data-theme-pack-download=\"' + id + '\"]')") &&
  packs.includes("getPackBlob(id, PACKS[id].primary)"));

check('theme controls expose install progress and current state accessibly',
  packs.includes('data-theme-pack-status') &&
  packs.includes('data-theme-pack-action') &&
  packs.includes("setAttribute('aria-busy'") &&
  packs.includes('alwaha:theme-pack-progress') &&
  packs.includes('مثبّت — جاهز للتطبيق'));

check('restore verifies local pack before activating a previously selected optional theme',
  packs.includes('async function restore()') &&
  packs.includes('getInstalled(id)') &&
  packs.includes('if (meta)') &&
  packs.includes("window.changeAppTheme?.('default', false)") &&
  packs.includes('ملفات الثيم السابق غير موجودة'));

check('deleting an active add-on returns to default before deleting local files',
  packs.includes('if (active === id)') &&
  packs.includes("window.changeAppTheme?.('default', false)") &&
  packs.includes("await applyWallpaper('default')") &&
  packs.includes('await storeDeletePack(id)'));

check('theme manager never touches Supabase or user records',
  !packs.includes('supabase') &&
  !packs.includes('auth.users') &&
  !packs.includes('service_role') &&
  !packs.includes('market_transactions'));

check('the built-in default retains its original five home shortcuts and hides only optional dashboard extras',
  !refCss.includes('body:not([data-alwaha-theme]) .bottom-nav-bar') &&
  !refCss.includes('body:not([data-alwaha-theme]) .alwaha-home-header') &&
  !refCss.includes('body:not([data-alwaha-theme]) #home-section .alwaha-home-feature-grid') &&
  refCss.includes('body:not([data-alwaha-theme="glow"]):not([data-alwaha-theme="oasis"]):not([data-alwaha-theme="abyss"]) .alwaha-home-feature.feature-assistant') &&
  refCss.includes('body:not([data-alwaha-theme="glow"]):not([data-alwaha-theme="oasis"]):not([data-alwaha-theme="abyss"]) #alwaha-home-reference-dashboard') &&
  refCss.includes('body:not([data-alwaha-theme="glow"]):not([data-alwaha-theme="oasis"]):not([data-alwaha-theme="abyss"]) #alwaha-home-theme-promo'));

check('reference layouts and pack manager are required by app and web build',
  html.includes('alwaha-theme-reference-layouts.css?v=3.0.4-four-world-layouts-20261218-v5') &&
  html.includes('alwaha-theme-reference-layouts.js?v=3.0.4-four-world-layouts-20261218-v2') &&
  serviceWorker.includes("'./alwaha-theme-reference-layouts.css?v=3.0.4-four-world-layouts-20261218-v5'") &&
  serviceWorker.includes("'./alwaha-theme-reference-layouts.js?v=3.0.4-four-world-layouts-20261218-v2'") &&
  build.includes("'alwaha-theme-reference-layouts.css'") &&
  build.includes("'alwaha-theme-reference-layouts.js'"));

check('theme audit remains part of standard verification',
  pkg.scripts?.['audit:themes'] === 'node scripts/theme-runtime-test.mjs && node scripts/theme-pack-install-audit.mjs');

let failed = 0;
for (const [name, ok] of checks) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + name);
  if (!ok) failed++;
}
console.log('THEME_PACK_INSTALL_AUDIT=' + (failed ? 'FAIL' : 'PASS') + ' (' + (checks.length - failed) + '/' + checks.length + ')');
if (failed) process.exit(1);
