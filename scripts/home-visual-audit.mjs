import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html','utf8');
const css = fs.readFileSync('alwaha-theme-system.css','utf8');
const experience = fs.readFileSync('alwaha-experience.js','utf8');

const start = html.indexOf('<section id="home-section"');
const end = html.indexOf('<section id="market-section"', start);
assert.ok(start >= 0 && end > start, 'Home section bounds must exist.');
const home = html.slice(start,end);
const names = new Set([...html.matchAll(/\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(match => match[1]));
let failures = 0;
const check = (label, condition) => {
  console.log((condition ? 'PASS: ' : 'FAIL: ') + label);
  if (!condition) failures++;
};

check('reference-led premium home shell is present', home.includes('id="alwaha-home-premium"'));
check('brand header uses the actual app logo and RTL layout', home.includes('src="./icon.png"') && home.includes('class="alwaha-home-header"') && html.includes('dir="rtl"'));
check('hero contains real call-to-action and live navigation handler',
  home.includes('class="alwaha-home-hero"') &&
  home.includes('onclick="openAlwahaHeroDiscovery()"') &&
  names.has('openAlwahaHeroDiscovery') &&
  html.includes('function openAlwahaHeroDiscovery()') &&
  html.includes("search.focus({ preventScroll: true })"));
check('three installable theme cards are rendered on the home screen',
  ['default','oasis','abyss'].every(id => home.includes('data-home-theme-status="' + id + '"') &&
    home.includes("activateFromPicker('" + id + "')")));
check('four seasonal image cards use actual bundled assets',
  ['spring','summer','autumn','winter'].every(season => home.includes('data-season-file="bg-' + season + '.webp"') &&
    fs.existsSync('assets/backgrounds/bg-' + season + '.webp')));
check('five feature shortcuts route to existing app sections',
  ['games-section','profile-section','reels-section','chat-section','market-section'].every(id => home.includes("'" + id + "'")) &&
  ['.games-nav','.profile-me','.reels','.chat','.market-center'].every(selector => home.includes("document.querySelector('" + selector + "')")));
check('composer keeps the real post editor, image picker and publish flow',
  home.includes('id="alwaha-home-composer"') &&
  home.includes('id="home-post-textarea"') &&
  home.includes('previewHomePostImage()') &&
  home.includes('publishNewHomePost()') &&
  names.has('publishNewHomePost') && names.has('previewHomePostImage'));
check('real notification center and theme settings actions remain reachable',
  html.includes('class="nav-item notification-nav-item"') && html.includes('function toggleInternalNotificationCenter()') &&
  home.includes("openSubProfileView('sub-prof-settings')") &&
  names.has('toggleInternalNotificationCenter') && names.has('openSubProfileView') && home.includes('class="alwaha-home-header-indicator"'));
check('smart assistant remains intact below the new home features',
  home.includes('id="alwaha-smart-assistant"') && home.includes('alwaha-smart-assistant-action'));
check('home theme design has responsive layouts for narrow and wide Android screens',
  css.includes('@media(min-width:620px)') &&
  css.includes('@media(max-width:380px)') &&
  css.includes('grid-template-columns:repeat(5,minmax(0,1fr))'));
check('theme design applies real visual language to cards, inputs, controls and navigation',
  css.includes('body[data-alwaha-theme] .app-section') &&
  css.includes('body:not([data-alwaha-theme]) .app-section') &&
  css.includes('body:not([data-alwaha-theme]) .bottom-nav-bar') &&
  css.includes('body:not([data-alwaha-theme]) input:not([type=checkbox])') &&
  css.includes('body:not([data-alwaha-theme]) .market-center') &&
  css.includes('body:not([data-alwaha-theme]) #voice-call-modal') &&
  css.includes('.bottom-nav-bar:not(.alwaha-nav-floating)') &&
  css.includes('body[data-alwaha-theme] input:not([type=checkbox])') &&
  css.includes('.alwaha-home-feature') && css.includes('#alwaha-home-composer'));
check('theme interactions support reduced-motion and data-saver preferences',
  css.includes('prefers-reduced-motion:reduce') &&
  css.includes('body.alwaha-reduced-motion') &&
  css.includes('body.alwaha-data-saver'));
check('new home controls use explicit button types and do not replace the feed',
  [...home.matchAll(/<button\b(?![^>]*\btype=)/g)].length === 0 &&
  home.includes('id="home-posts-feed-container"'));
check('legacy app navigation remains present and unchanged',
  html.includes('class="bottom-nav-bar"') &&
  ['الرئيسية','السوق','المحادثات','الريلز','الألعاب الجماعية','حسابي','التنبيهات'].every(label => html.includes('aria-label="' + label + '"')));
check('visuals are rendered from real controls and local backgrounds, not a static screenshot',
  !/data:image\/(?:png|jpeg|webp);base64,/.test(home) &&
  !home.includes('background-image:url("./reference-home.png")') &&
  css.includes("url('./assets/backgrounds/bg-"));

console.log('HOME_VISUAL_AUDIT=' + (failures ? 'FAIL' : 'PASS') + ' (' + (14 - failures) + '/14)');
if (failures) process.exit(1);
