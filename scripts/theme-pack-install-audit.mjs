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
const themeAtlases = [
  'theme-wallpaper-atlas.webp',
  'theme-hero-atlas.webp',
  'theme-gallery-atlas.webp'
];
const legacyScenery = [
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
  optionalThemes.every(id => html.includes('data-theme-pack-action="' + id + '"')));

check('default pack selection returns to original UI without downloading',
  packs.includes("if (id === 'default')") &&
  packs.includes("window.changeAppTheme('default', false)") &&
  packs.includes("await applyWallpaper('default')"));

check('all optional packs include local wallpaper, hero and story-gallery atlas',
  themeAtlases.every(file => packs.includes(file)) &&
  themeAtlases.every(file => fs.existsSync('assets/themes/' + file)));

check('downloaded theme atlases are not part of the automatic service-worker precache',
  themeAtlases.every(file => !serviceWorker.includes(file)) &&
  serviceWorker.includes("url.pathname.startsWith('/assets/themes/theme-')") &&
  serviceWorker.includes('event.respondWith(fetch(request))'));

check('download manager fetches both atlas assets and bundled scenery from same origin',
  packs.includes("file.startsWith('theme-') ? './assets/themes/' : './assets/backgrounds/'") &&
  packs.includes("credentials: 'same-origin'") &&
  packs.includes('await response.blob()') &&
  !/https?:\/\/[A-Za-z0-9.-]+\//.test(packs));

check('local pack storage uses IndexedDB with separate binary and metadata stores',
  packs.includes("DB_NAME = 'alwaha-theme-packs-v1'") &&
  packs.includes("STORE_ASSETS = 'assets'") &&
  packs.includes("STORE_META = 'meta'") &&
  packs.includes('indexedDB.open(DB_NAME, DB_VERSION)') &&
  packs.includes('blob: entry.blob') &&
  packs.includes('version: PACK_VERSION'));

check('downloads validate type and bounded file and pack sizes',
  packs.includes('MAX_ASSET_BYTES = 3 * 1024 * 1024') &&
  packs.includes('MAX_PACK_BYTES = 10 * 1024 * 1024') &&
  packs.includes('blob.size > MAX_ASSET_BYTES') &&
  packs.includes("!/^image\\//i.test(blob.type || '')") &&
  packs.includes('totalBytes > MAX_PACK_BYTES'));

check('all scenery references exist in the app bundle and remain available offline',
  legacyScenery.every(file =>
    fs.existsSync('assets/backgrounds/' + file) &&
    serviceWorker.includes("'./assets/backgrounds/" + file + "'")));

check('each add-on pack has its own full-screen wallpaper, hero and gallery rendering',
  refCss.includes('body[data-alwaha-theme="glow"]') &&
  refCss.includes('body[data-alwaha-theme="oasis"]') &&
  refCss.includes('body[data-alwaha-theme="abyss"]') &&
  refCss.includes('--wa-theme-hero-image') &&
  refCss.includes('--wa-theme-gallery-image') &&
  refCss.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));

check('reference layout script connects search, composer and live dashboard controls',
  refJs.includes('openAlwahaHomeSearch') &&
  refJs.includes('focusHomePostComposer') &&
  refJs.includes('notification-badge-nav') &&
  refJs.includes('navigator.onLine'));

check('theme controls include accessible install progress and current-state labels',
  packs.includes('data-theme-pack-status') &&
  packs.includes('data-theme-pack-action') &&
  packs.includes("setAttribute('aria-busy'") &&
  packs.includes('alwaha:theme-pack-progress') &&
  packs.includes('مثبّت — جاهز للتطبيق'));

check('theme selection and preference restore only after verifying local installation',
  packs.includes('async function restore()') &&
  packs.includes('getInstalled(id)') &&
  packs.includes('if (meta)') &&
  packs.includes("window.changeAppTheme?.('default', false)") &&
  packs.includes('حزمة الثيم السابق غير موجودة'));

check('deleting an active add-on returns to default before deleting local files',
  packs.includes('if (active === id)') &&
  packs.includes("window.changeAppTheme?.('default', false)") &&
  packs.includes("await applyWallpaper('default')") &&
  packs.includes('await storeDeletePack(id)'));

check('default wallpaper reset removes only visual state and leaves application data alone',
  /if \(id === 'default'\)[\s\S]{0,1000}removeProperty\('background-image'\)/.test(packs) &&
  !packs.includes('supabase') &&
  !packs.includes('auth.users') &&
  !packs.includes('service_role') &&
  !packs.includes('market_transactions'));

check('theme library and local layout files are loaded and required by web build',
  html.includes('alwaha-theme-reference-layouts.css?v=3.0.4-four-world-layouts-20261218') &&
  html.includes('alwaha-theme-reference-layouts.js?v=3.0.4-four-world-layouts-20261218') &&
  serviceWorker.includes("'./alwaha-theme-reference-layouts.css?v=3.0.4-four-world-layouts-20261218'") &&
  serviceWorker.includes("'./alwaha-theme-reference-layouts.js?v=3.0.4-four-world-layouts-20261218'") &&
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
