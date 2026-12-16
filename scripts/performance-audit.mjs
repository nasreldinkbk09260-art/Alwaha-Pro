import fs from "node:fs";
import process from "node:process";

const fail = (message) => {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
};
const pass = (message) => console.log(`PASS: ${message}`);
const read = (p) => {
  if (!fs.existsSync(p)) {
    fail(`Missing file: ${p}`);
    return "";
  }
  return fs.readFileSync(p, "utf8");
};
const json = (p) => {
  try { return JSON.parse(read(p)); }
  catch (e) { fail(`Invalid JSON ${p}: ${e.message}`); return {}; }
};

const pkg = json("package.json");
const lock = json("package-lock.json");
const manifest = json("manifest.json");
const html = read("index.html");
const sw = read("sw.js");
const buildWeb = read("scripts/build-web.mjs");
const nativeBack = read("scripts/native-back-handler.mjs");
const workflow = read(".github/workflows/build-apk-aab-release.yml");

if (pkg.version === "3.0.4") pass("package version is 3.0.4");
else fail(`package version is ${pkg.version}`);

if (lock.version === "3.0.4" && lock.packages?.[""]?.version === "3.0.4")
  pass("package-lock root versions match 3.0.4");
else fail("package-lock version mismatch");

if (manifest.version === "3.0.4") pass("manifest version is 3.0.4");
else fail("manifest version mismatch");

if (/<title>Alwaha-Pro 3\.0\.4<\/title>/i.test(html) &&
    /currentAppVersion\s*=\s*["']3\.0\.4["']/.test(html))
  pass("HTML title and currentAppVersion match 3.0.4");
else fail("HTML release version mismatch");

if (sw.includes("const CACHE_NAME = 'alwaha-pro-v3.0.4-"))
  pass("service worker uses an approved 3.0.4 release or private-test cache namespace");
else fail("service worker cache namespace mismatch");

if (html.includes("3.0.4 mobile performance guard") &&
    /pointer:\s*coarse/.test(html) && /max-width:\s*768px/.test(html))
  pass("mobile performance CSS guard is present");
else fail("mobile performance CSS guard missing or incomplete");

if (/APP_VERSION:\s*['"]3\.0\.4['"]/.test(workflow) &&
    /VERSION_NAME:\s*['"]3\.0\.4['"]/.test(workflow))
  pass("workflow version variables match 3.0.4");
else fail("workflow version variables mismatch");

if (workflow.includes("Alwaha-Pro-3.0.4.apk") &&
    workflow.includes("Alwaha-Pro-3.0.4.aab"))
  pass("workflow output names match 3.0.4");
else fail("workflow APK/AAB output names mismatch");

const pushBranchBlock = workflow.slice(workflow.indexOf("  push:"), workflow.indexOf("  workflow_dispatch:"));
const branchListBlock = pushBranchBlock.slice(pushBranchBlock.indexOf("branches:"), pushBranchBlock.indexOf("paths-ignore:") >= 0 ? pushBranchBlock.indexOf("paths-ignore:") : pushBranchBlock.length);
const watchedBranches = branchListBlock.split("\n").map(line => line.trim()).filter(line => line.startsWith("- ")).map(line => line.slice(2).trim());
const exactlyThreeBranches = watchedBranches.length === 3 && ["main","release","work"].every(branch => watchedBranches.includes(branch));
const publicReleaseJobs = workflow.match(/^\s*if:\s*github\.ref == 'refs\/heads\/main' && needs\.detect-release-changes\.outputs\.publish == 'true' && github\.event_name == 'push' && contains\(github\.event\.head_commit\.message, '\[publish-beta\]'\)\s*$/gm) || [];
const cloudflareBuildSection = workflow.slice(workflow.indexOf('  verify-web-build:'));
const privateCloudflareBuild = workflow.includes('verify-web-build:') &&
  cloudflareBuildSection.includes('Build final web application') &&
  cloudflareBuildSection.includes('test -s dist/index.html') &&
  !cloudflareBuildSection.includes('uses: actions/upload-artifact@') &&
  !workflow.includes('uses: actions/deploy-pages@v4') && !workflow.includes('pages: write');
if (exactlyThreeBranches && publicReleaseJobs.length === 1 && privateCloudflareBuild &&
    !workflow.includes('ALWAHA_PUBLIC_RELEASE_ENABLED') && workflow.includes('--prerelease') && workflow.includes('[publish-beta]'))
  pass("only main/release/work are watched; public APK publication is main-only and requires the explicit [publish-beta] marker while web output is privately built for Cloudflare");
else fail("CI must watch main/release/work; public APK publication must be main-only and explicitly marked [publish-beta], while web build must not deploy GitHub Pages");

if (workflow.includes("npm run audit:performance"))
  pass("workflow invokes performance audit");
else fail("workflow does not invoke performance audit");

if (pkg.scripts?.["audit:performance"] === "node scripts/performance-audit.mjs")
  pass("performance audit npm script is registered");
else fail("performance audit npm script missing");


// Guard against deleting caches owned by unrelated applications.
if (
  /const\s+appCacheNames\s*=\s*names\.filter\s*\(\s*name\s*=>\s*name\.startsWith\(['"]alwaha-pro-['"]\)\s*\)/s.test(html) &&
  /appCacheNames\.map\s*\(\s*name\s*=>\s*caches\.delete\(name\)\s*\)/s.test(html) &&
  !/Promise\.all\s*\(\s*names\.map\s*\(\s*name\s*=>\s*caches\.delete\(name\)\s*\)\s*\)/s.test(html)
) {
  pass("cache cleanup is restricted to the alwaha-pro- namespace");
} else {
  fail("cache cleanup must delete only alwaha-pro- caches");
}


// Guard against updating service workers owned by unrelated applications.
if (
  /const\s+appWorkerUrl\s*=\s*new URL\(['"]\.\/sw\.js['"],\s*window\.location\.href\)\.href/.test(html) &&
  /const\s+appRegs\s*=\s*regs\.filter/.test(html) &&
  /appRegs\.map\s*\(\s*async\s*\(reg\)/s.test(html) &&
  !/Promise\.all\s*\(\s*regs\.map\s*\(\s*async\s*\(reg\)/s.test(html)
) {
  pass("service-worker cleanup is restricted to the app's ./sw.js registration");
} else {
  fail("service-worker cleanup must target only the app's ./sw.js registration");
}

if (
  pkg.dependencies?.["@capacitor/app"] &&
  pkg.devDependencies?.["esbuild"] &&
  html.includes("./alwaha-native-back-handler.js") &&
  sw.includes("'./alwaha-native-back-handler.js'") &&
  buildWeb.includes("alwaha-native-back-handler.js") &&
  nativeBack.includes("App.addListener('backButton'")
) pass("Android back handler is bundled and precached");
else fail("Android back handler integration is incomplete");

console.log("\n===== STORAGE USAGE INVENTORY (read-only) =====");
const files = ["index.html", "sw.js"];
for (const file of files) {
  const content = read(file);
  for (const [label, regex] of [
    ["localStorage", /\blocalStorage\b/g],
    ["sessionStorage", /\bsessionStorage\b/g],
    ["IndexedDB", /\bindexedDB\b/g],
    ["Cache API", /\bcaches\.(?:open|match|keys|delete)\b/g],
    ["service worker registration", /serviceWorker\.register/g],
  ]) {
    const count = [...content.matchAll(regex)].length;
    if (count) console.log(`${file}: ${label} references = ${count}`);
  }
}
console.log("Inventory is a text scan only; it does not prove runtime data safety.");
if (process.exitCode) process.exit(process.exitCode);
