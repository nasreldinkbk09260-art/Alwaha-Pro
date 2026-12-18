import fs from 'node:fs';
import path from 'node:path';
import { build, transform } from 'esbuild';

const root = process.cwd();
const dist = path.join(root, 'dist');
const required = ['index.html', 'manifest.json', 'robots.txt', 'sitemap.xml', '_headers', 'googlea030f7063a8ee9f9.html', 'sw.js', 'icon.png', 'games.js', 'alwaha-update-checker.mjs', 'production-polish.js', 'alwaha-profile-editor.js', 'alwaha-call-feedback.js', 'compatibility.js', 'alwaha-local-vault.js', 'alwaha-local-mesh.js', 'alwaha-experience.js', 'alwaha-modal-shell.js', 'alwaha-runtime-guard.js', 'alwaha-kids-room.js', 'alwaha-smart-assistant.js', 'alwaha-theme-system.css', 'alwaha-theme-reference-layouts.css', 'alwaha-theme-reference-layouts.js', 'alwaha-theme-packs.js'];

for (const file of required) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`Missing required web file: ${file}`);
  }
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const file of required) {
  fs.copyFileSync(path.join(root, file), path.join(dist, file));
}

const officialSite = path.join(root, 'official-site');
const officialIndex = path.join(officialSite, 'index.html');
if (!fs.existsSync(officialIndex)) throw new Error('Missing official-site/index.html.');
fs.cpSync(officialSite, path.join(dist, 'official'), { recursive: true });

for (const folder of ['assets', 'images', 'img', 'media', 'fonts']) {
  const source = path.join(root, folder);
  if (fs.existsSync(source)) {
    fs.cpSync(source, path.join(dist, folder), { recursive: true });
  }
}

const wellKnownDir = path.join(root, '.well-known');
if (fs.existsSync(wellKnownDir)) {
  fs.cpSync(wellKnownDir, path.join(dist, '.well-known'), { recursive: true });
}

const qrVendorDir = path.join(root, 'scripts', 'vendor', 'qr');
const qrOutputDir = path.join(dist, 'assets', 'qr');
const qrVendors = [
  { source: 'jsQR.js', output: 'jsQR.min.js', license: 'LICENSE-jsQR-Apache-2.0.txt' },
  { source: 'qrcode-generator.js', output: 'qrcode-generator.min.js', license: 'LICENSE-qrcode-generator-MIT.txt' }
];
fs.mkdirSync(qrOutputDir, { recursive: true });
for (const vendor of qrVendors) {
  const source = path.join(qrVendorDir, vendor.source);
  const license = path.join(qrVendorDir, vendor.license);
  if (!fs.existsSync(source) || !fs.existsSync(license)) {
    throw new Error('Missing pinned offline QR vendor source or license: ' + vendor.source);
  }
  let sourceCode = fs.readFileSync(source, 'utf8');
  if (vendor.output === 'qrcode-generator.min.js') {
    sourceCode += '\n; if (typeof window !== \'undefined\') window.qrcode = qrcode;\n';
  }
  const result = await transform(sourceCode, {
    loader: 'js',
    minify: true,
    target: ['es2018'],
    legalComments: 'none'
  });
  fs.writeFileSync(path.join(qrOutputDir, vendor.output), result.code + '\n', 'utf8');
  fs.copyFileSync(license, path.join(qrOutputDir, vendor.license));
}
for (const output of ['jsQR.min.js', 'qrcode-generator.min.js']) {
  const target = path.join(qrOutputDir, output);
  if (!fs.existsSync(target) || fs.statSync(target).size < 1000) {
    throw new Error('Offline QR runtime asset was not generated: ' + output);
  }
}

const updateCheckerEntry = path.join(root, 'scripts', 'alwaha-update-checker-entry.mjs');
if (!fs.existsSync(updateCheckerEntry)) throw new Error('Missing Android beta update checker entry point.');

const nativeBackEntry = path.join(root, 'scripts', 'native-back-handler.mjs');
if (!fs.existsSync(nativeBackEntry)) {
  throw new Error('Missing Android native back handler entry point.');
}
await build({
  entryPoints: [nativeBackEntry],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  outfile: path.join(dist, 'alwaha-native-back-handler.js'),
  legalComments: 'none',
  logLevel: 'warning'
});
if (!fs.existsSync(path.join(dist, 'alwaha-native-back-handler.js'))) {
  throw new Error('Android native back handler bundle was not generated.');
}
await build({
  entryPoints: [path.join(root, 'scripts', 'alwaha-update-checker-entry.mjs')],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  outfile: path.join(dist, 'alwaha-update-checker.js'),
  legalComments: 'none',
  logLevel: 'warning'
});
if (!fs.existsSync(path.join(dist, 'alwaha-update-checker.js'))) throw new Error('Alwaha update checker bundle was not generated.');
const pushEntry = path.join(root, 'scripts', 'push-notifications-entry.mjs');
if (!fs.existsSync(pushEntry)) throw new Error('Missing native push notification entry point.');
await build({
  entryPoints: [pushEntry],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  outfile: path.join(dist, 'alwaha-push-notifications.js'),
  legalComments: 'none',
  logLevel: 'warning'
});
if (!fs.existsSync(path.join(dist, 'alwaha-push-notifications.js'))) throw new Error('Native push notification bundle was not generated.');
const pushConfigured = process.env.ALWAHA_FCM_CONFIGURED === 'true' && process.env.ALWAHA_PUSH_BACKEND_READY === 'true';
fs.writeFileSync(path.join(dist, 'alwaha-push-config.js'), `window.__ALWAHA_PUSH_READY__ = ${pushConfigured ? 'true' : 'false'};\n`, 'utf8');

console.log('Offline QR decoder and encoder minified into dist/assets/qr/.');
console.log(`Web build complete: ${required.join(', ')}, QR runtime and alwaha-native-back-handler.js -> dist/`);
