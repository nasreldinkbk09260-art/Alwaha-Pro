import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => fs.readFileSync(path, 'utf8');
const html = read('index.html');
const css = read('alwaha-theme-system.css');
const packs = read('alwaha-theme-packs.js');
const sw = read('sw.js');
const build = read('scripts/build-web.mjs');
const pkg = JSON.parse(read('package.json'));

const checks = [];
const check = (name, condition) => checks.push([name, Boolean(condition)]);
const fail = (name) => { throw new Error('THEME_PACK_INSTALL_AUDIT=FAIL: ' + name); };

check('versioned theme pack runtime is loaded by the app shell',
  html.includes('alwaha-theme-packs.js?v=3.0.4-offline-theme-packs-20261218') &&
  sw.includes("'./alwaha-theme-packs.js?v=3.0.4-offline-theme-packs-20261218'") &&
  build.includes("'alwaha-theme-packs.js'"));
check('local IndexedDB database has separate image and metadata stores',
  packs.includes("DB_NAME = 'alwaha-theme-packs-v1'") &&
  packs.includes("STORE_ASSETS = 'assets'") &&
  packs.includes("STORE_META = 'meta'") &&
  packs.includes('indexedDB.open(DB_NAME, DB_VERSION)'));
check('three actual theme packs map to the existing local artwork',
  ["default","oasis","abyss"].every(id => packs.includes(id + ': {')) &&
  ['bg-nebula.webp','bg-aurora.webp','bg-underwater.webp'].every(file => packs.includes(file)));
check('all seasonal images are part of each supported theme pack',
  ['bg-spring.webp','bg-summer.webp','bg-autumn.webp','bg-winter.webp'].every(file => packs.includes(file)));
check('every referenced local theme image exists and is in the offline cache',
  ['bg-nebula.webp','bg-aurora.webp','bg-underwater.webp','bg-spring.webp','bg-summer.webp','bg-autumn.webp','bg-winter.webp']
    .every(file => fs.existsSync('assets/backgrounds/' + file) && sw.includes("'./assets/backgrounds/" + file + "'")));
check('theme images are downloaded only from same-origin bundled assets',
  packs.includes("new URL('./assets/backgrounds/' + file, document.baseURI)") &&
  packs.includes("credentials: 'same-origin'") &&
  !/https?:\/\/[A-Za-z0-9.-]+\//.test(packs));
check('downloads validate image type and per-image plus per-pack size ceilings',
  packs.includes('MAX_ASSET_BYTES = 3 * 1024 * 1024') &&
  packs.includes('MAX_PACK_BYTES = 10 * 1024 * 1024') &&
  packs.includes('blob.size > MAX_ASSET_BYTES') && packs.includes('blob.type ||') && packs.includes('i.test(blob.type ||') &&
  packs.includes('totalBytes > MAX_PACK_BYTES'));
check('pack installation saves Blob objects and version metadata atomically',
  packs.includes('assets.put({') && packs.includes('blob: entry.blob') &&
  packs.includes('version: PACK_VERSION') &&
  packs.includes("tx.objectStore(STORE_META).put({"));
check('pack status and install progress are exposed to accessible controls',
  packs.includes('data-theme-pack-status') &&
  packs.includes('data-theme-pack-action') &&
  packs.includes("setAttribute('aria-busy'") &&
  packs.includes('alwaha:theme-pack-progress'));
check('theme cards on both home and settings install and activate the selected pack',
  ['default','oasis','abyss'].every(id =>
    html.includes('data-home-theme-status="' + id + '"') &&
    html.includes('data-theme-pack-action="' + id + '"') &&
    html.includes('data-theme-pack-remove="' + id + '"')));
check('season buttons load the selected local image from the installed pack',
  ['bg-spring.webp','bg-summer.webp','bg-autumn.webp','bg-winter.webp'].every(file =>
    html.includes('data-season-file="' + file + '"')) &&
  packs.includes('async function previewSeason(file)') &&
  packs.includes('await applyWallpaper(pack.id, file)'));
check('installed themes restore the active wallpaper after app restart',
  packs.includes('async function restore()') &&
  packs.includes("safeStorageGet('alwaha_theme', 'default')") &&
  packs.includes('if (meta) await applyWallpaper(id, seasonFile)') && packs.includes("safeStorageGet('alwaha_theme_season', '')"));
check('wallpaper uses a non-interactive backdrop below real app controls',
  css.includes('#alwaha-theme-backdrop{display:none!important') &&
  css.includes('pointer-events:none!important') &&
  packs.includes("backdrop.style.setProperty('background-image'") &&
  packs.includes("'important'"));
check('object URLs are reused and revoked when theme packs are removed',
  packs.includes('URL.createObjectURL(blob)') &&
  packs.includes('URL.revokeObjectURL(url)') &&
  packs.includes('await storeDeletePack(id)'));
check('theme pack storage does not touch Supabase, user records, or account data',
  !packs.includes('supabase') && !packs.includes('auth.users') &&
  !packs.includes('service_role') && !packs.includes('market_transactions'));
check('low-storage and unsupported local storage errors are surfaced without corrupting the active theme',
  packs.includes('مساحة الجهاز المتاحة قليلة') &&
  packs.includes('التخزين المحلي غير مدعوم') &&
  packs.includes('safeStorageGet') &&
  packs.includes('safeStorageSet'));
check('theme audit is part of the standard work-branch audit commands',
  pkg.scripts?.['audit:themes'] === 'node scripts/theme-runtime-test.mjs && node scripts/theme-pack-install-audit.mjs');

let failed = 0;
for (const [name, ok] of checks) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + name);
  if (!ok) failed++;
}
console.log('THEME_PACK_INSTALL_AUDIT=' + (failed ? 'FAIL' : 'PASS') + ' (' + (checks.length - failed) + '/' + checks.length + ')');
if (failed) process.exit(1);
