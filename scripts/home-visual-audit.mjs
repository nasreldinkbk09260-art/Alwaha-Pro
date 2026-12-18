import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html','utf8');
const css = fs.readFileSync('alwaha-theme-system.css','utf8');
const experience = fs.readFileSync('alwaha-experience.js','utf8');
const referenceCss = fs.readFileSync('alwaha-theme-reference-layouts.css','utf8');
const themeLayoutJs = fs.readFileSync('alwaha-theme-reference-layouts.js','utf8');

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
check('three optional theme downloads are shown while default remains a separate always-available choice',
  ['glow','oasis','abyss'].every(id => home.includes('data-home-theme-status="' + id + '"') &&
    home.includes("activateFromPicker('" + id + "')")) &&
  html.includes('data-theme-choice="default"') &&
  html.includes('data-theme-reset-default') &&
  !html.includes('data-theme-pack-action="default"'));
check('six local scene cards use actual bundled artwork',
  ['underwater','aurora','spring','summer','autumn','winter'].every(scene => home.includes('data-season-file="bg-' + scene + '.webp"') &&
    fs.existsSync('assets/backgrounds/bg-' + scene + '.webp')));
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
check('three add-on themes have separate reference-inspired full-app layout systems',
  ['glow','oasis','abyss'].every(id => referenceCss.includes('body[data-alwaha-theme="' + id + '"]')) &&
  referenceCss.includes('.alwaha-home-feature') &&
  referenceCss.includes('#alwaha-home-composer') &&
  referenceCss.includes('.bottom-nav-bar') &&
  referenceCss.includes('.market-center') &&
  referenceCss.includes('#voice-call-modal') &&
  referenceCss.includes('grid-template-columns:repeat(3,minmax(0,1fr))') &&
  themeLayoutJs.includes('openAlwahaHomeSearch') &&
  themeLayoutJs.includes('focusHomePostComposer'));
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
