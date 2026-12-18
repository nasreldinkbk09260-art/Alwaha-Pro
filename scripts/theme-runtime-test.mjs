import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync('index.html','utf8');
const baseThemeCss = fs.readFileSync('alwaha-theme-system.css','utf8');
const referenceCss = fs.readFileSync('alwaha-theme-reference-layouts.css','utf8');
const layoutJs = fs.readFileSync('alwaha-theme-reference-layouts.js','utf8');
const packs = fs.readFileSync('alwaha-theme-packs.js','utf8');
const sw = fs.readFileSync('sw.js','utf8');
const experience = fs.readFileSync('alwaha-experience.js','utf8');

const match = html.match(/^        function changeAppTheme\(themeName, showToast = true\) \{[\s\S]*?^        \}/m);
if (!match) throw new Error('Could not locate the actual application theme function.');

const stored = new Map();
const classes = new Set();
let classMutations = 0;
const themeIds = ['default','glow','oasis','abyss'];
const themeButtons = themeIds.map(id => ({
  dataset: { themeChoice: id },
  attrs: { 'aria-pressed': 'false' },
  state: { textContent: 'يتطلب التنزيل أولاً' },
  setAttribute(key,value) { this.attrs[key]=value; },
  getAttribute(key) { return this.attrs[key] || null; },
  querySelector(selector) { return selector === '.theme-choice-state' ? this.state : null; }
}));
const meta = { content:'#0b0f19', setAttribute(key,value) { if(key==='content') this.content=value; } };
let backdrop = null;
const body = {
  dataset:{},
  classList:{
    remove(...names){classMutations++;names.forEach(name=>classes.delete(name));},
    add(name){classMutations++;classes.add(name);},
    contains(name){return classes.has(name);}
  },
  firstChild:null,
  insertBefore(node){backdrop=node;}
};
const document = {
  body,
  getElementById(id){return id==='alwaha-theme-backdrop'?backdrop:null;},
  createElement(tag){return {tagName:tag.toUpperCase(),dataset:{},attrs:{},setAttribute(key,value){this.attrs[key]=value;}};},
  querySelector(selector){return selector==='meta[name="theme-color"]'?meta:null;},
  querySelectorAll(selector){return selector==='[data-theme-choice]'?themeButtons:[];}
};
const events=[];
class FakeCustomEvent { constructor(type,options){this.type=type;this.detail=options?.detail;} }
const registry = Object.fromEntries(themeIds.map(id=>[id,{id,name:id==='default'?'الافتراضي':id}]));
registry['winter-preview']={id:'winter-preview',name:'شتاء تجريبي'};
const context = {
  document,
  window:{AlwahaThemeRegistry:registry,dispatchEvent(event){events.push(event);}},
  localStorage:{
    setItem(key,value){stored.set(key,String(value));},
    getItem(key){return stored.get(key)||null;}
  },
  CustomEvent:FakeCustomEvent,
  console,Set,String,Object
};
vm.createContext(context);
vm.runInContext(match[0]+'\nthis.changeAppTheme=changeAppTheme;',context);

const fixedChromeColor='#0b0f19';
if (!html.includes('<meta name="theme-color" content="#0b0f19">')) throw new Error('Browser/host chrome colour must stay fixed.');
if (!html.includes('data-theme-choice="default"') || !html.includes('data-theme-reset-default')) throw new Error('Built-in default theme and its return button must remain available.');
if (html.includes('data-theme-pack-action="default"')) throw new Error('The built-in default must never be downloadable.');

for (const id of ['glow','oasis','abyss']) {
  if (!referenceCss.includes('body[data-alwaha-theme="' + id + '"]')) throw new Error('Missing complete reference layout for ' + id);
  if (!referenceCss.includes('body[data-alwaha-theme="' + id + '"] .alwaha-home-feature-grid')) throw new Error('Missing theme-specific feature layout for ' + id);
  if (!packs.includes(id + ': {')) throw new Error('Missing local pack ' + id);
}
for (const wallpaper of ['theme-glow.webp','theme-oasis.webp','theme-abyss.webp']) {
  const source = fs.readFileSync('assets/themes/' + wallpaper);
  if (source.length < 1000 || source.subarray(0,4).toString('ascii') !== 'RIFF' ||
      source.subarray(8,12).toString('ascii') !== 'WEBP') {
    throw new Error('Invalid local WebP theme wallpaper: ' + wallpaper);
  }
  if (!packs.includes(wallpaper)) throw new Error('Theme wallpaper missing from downloadable pack: ' + wallpaper);
  if (sw.includes(wallpaper)) throw new Error('Optional wallpaper must not be automatically precached: ' + wallpaper);
}

for (const hero of ['theme-glow-hero.webp','theme-oasis-hero.webp','theme-abyss-hero.webp']) {
  const source = fs.readFileSync('assets/themes/' + hero);
  if (source.length < 1000 || source.subarray(0,4).toString('ascii') !== 'RIFF' ||
      source.subarray(8,12).toString('ascii') !== 'WEBP') {
    throw new Error('Invalid local WebP theme hero: ' + hero);
  }
  if (!packs.includes(hero)) throw new Error('Theme hero missing from downloadable pack: ' + hero);
  if (sw.includes(hero)) throw new Error('Optional hero must not be automatically precached: ' + hero);
}
for (const file of ['bg-nebula.webp','bg-aurora.webp','bg-underwater.webp','bg-spring.webp','bg-summer.webp','bg-autumn.webp','bg-winter.webp']) {
  if (!fs.existsSync('assets/backgrounds/' + file)) throw new Error('Missing bundled scenery asset: ' + file);
  if (!sw.includes("'./assets/backgrounds/" + file + "'")) throw new Error('Existing scenery asset must remain available offline: ' + file);
}
if (!referenceCss.includes('prefers-reduced-motion:reduce')) throw new Error('Reduced-motion support is missing.');
if (!referenceCss.includes('body.alwaha-data-saver')) throw new Error('Data saver support is missing.');
if (!referenceCss.includes('pointer-events:none') && !baseThemeCss.includes('pointer-events:none!important')) throw new Error('Wallpaper backdrop could intercept interactions.');
if (!layoutJs.includes('openAlwahaHomeSearch') || !layoutJs.includes('focusHomePostComposer')) throw new Error('Reference controls are missing real application handlers.');
if (!layoutJs.includes('navigator.onLine')) throw new Error('Dashboard network status is not connected to actual network state.');
if (!experience.includes('window.AlwahaThemeRegistry') || !experience.includes('getAvailableThemes()')) throw new Error('Theme registry is not connected to the application theme engine.');
if (packs.includes('supabase') || packs.includes('auth.users') || packs.includes('service_role')) throw new Error('Theme packs must not access user records or Supabase.');
if (!packs.includes("new URL(assetRoot + file, document.baseURI)") || !packs.includes("credentials: 'same-origin'")) throw new Error('Theme assets must download only from same-origin bundled paths.');

const first=context.changeAppTheme('default',false);
if (first!=='default' || Object.prototype.hasOwnProperty.call(body.dataset,'alwahaTheme') || stored.get('alwaha_theme')!=='default') {
  throw new Error('Default theme must restore without a downloaded pack or wallpaper.');
}
for (const id of ['glow','oasis','abyss']) {
  const result=context.changeAppTheme(id,false);
  if (result!==id || body.dataset.alwahaTheme!==id || stored.get('alwaha_theme')!==id) throw new Error('Failed apply/persist: ' + id);
  if (meta.content!==fixedChromeColor) throw new Error('Theme changed Android/browser host chrome colour.');
  if (backdrop?.dataset.theme!==id || !classes.has('theme-'+id)) throw new Error('Missing backdrop/theme class: ' + id);
  if (themeButtons.filter(button=>button.attrs['aria-pressed']==='true').length!==1) throw new Error('Theme selection state inconsistent.');
  if (themeButtons.find(button=>button.dataset.themeChoice===id).state.textContent!=='المظهر النشط') throw new Error('Active theme state not shown.');
}
const eventsBeforeNoop=events.length;
const mutationsBeforeNoop=classMutations;
context.changeAppTheme('abyss',false);
if (events.length!==eventsBeforeNoop || classMutations!==mutationsBeforeNoop) throw new Error('Selecting an already active theme should be a no-op.');

for (const [legacy,expected] of [
  ['nature','oasis'],['spring','oasis'],['summer','oasis'],['autumn','oasis'],
  ['tech','abyss'],['winter','abyss'],['soft','default'],['nebula','glow'],['cosmic','glow']
]) {
  if (context.changeAppTheme(legacy,false)!==expected || stored.get('alwaha_theme')!==expected) {
    throw new Error('Legacy theme migration failed: ' + legacy);
  }
}
const custom=context.changeAppTheme('winter-preview',false);
if (custom!=='winter-preview' || body.dataset.alwahaTheme!=='winter-preview' || stored.get('alwaha_theme')!=='winter-preview') {
  throw new Error('Extensible registered themes must remain selectable.');
}
if (context.changeAppTheme('default',false)!=='default' || Object.prototype.hasOwnProperty.call(body.dataset,'alwahaTheme') || classes.has('theme-winter-preview')) {
  throw new Error('Switching to default must clean up optional theme classes.');
}
if (context.changeAppTheme('not-installed',false)!=='default' || stored.get('alwaha_theme')!=='default') {
  throw new Error('Invalid theme fallback to built-in default failed.');
}
console.log('THEME_RUNTIME_AUDIT=PASS (built-in default, 3 optional themes, registry, local WebP wallpaper and hero isolation, local previews, layout handlers, persistence, legacy migration, fixed host chrome)');
