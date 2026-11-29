import assert from 'node:assert/strict';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const admin = JSON.parse(fs.readFileSync('admin-app/package.json', 'utf8'));
const license = fs.readFileSync('LICENSE', 'utf8');
const thirdParty = fs.readFileSync('THIRD-PARTY-NOTICES.md', 'utf8');

assert.equal(pkg.license, 'UNLICENSED', 'Root project metadata must not declare an open-source license.');
assert.equal(lock.packages?.['']?.license, 'UNLICENSED', 'Lockfile root metadata must match proprietary project status.');
assert.equal(admin.license, 'UNLICENSED', 'Admin app metadata must also remain proprietary.');
assert.match(license, /All rights reserved/i, 'Proprietary notice must reserve project rights.');
assert.match(license, /THIRD-PARTY MATERIALS ARE EXCLUDED/i, 'Third-party license carve-out is required.');
assert.match(thirdParty, /package-lock\.json/);
assert.ok(fs.existsSync('scripts/vendor/qr/LICENSE-jsQR-Apache-2.0.txt'));
assert.ok(fs.existsSync('scripts/vendor/qr/LICENSE-qrcode-generator-MIT.txt'));
assert.match(fs.readFileSync('scripts/vendor/qr/LICENSE-qrcode-generator-MIT.txt', 'utf8'), /MIT License/);
assert.match(fs.readFileSync('scripts/vendor/qr/LICENSE-jsQR-Apache-2.0.txt', 'utf8'), /Apache License/i);
assert.equal(lock.packages?.['node_modules/@capacitor/core']?.license, 'MIT',
  'A third-party dependency license must not be overwritten with the project license.');
console.log('PROPRIETARY_LICENSE_AUDIT=PASS');
