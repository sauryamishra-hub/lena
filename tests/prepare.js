// Builds the two copies of the app the suite opens (tests/.build/app and tests/.build/app-fb).
//   app    = sign-in off (FIREBASE_CONFIG = null): everything stays on the phone
//   app-fb = sign-in on; Firebase itself is faked by mock.js
// In both, the admin address is swapped for the made-up one the tests sign in with.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, '.build');
const FILES = ['index.html', 'vocab.js', 'dict.js', 'stories.js', 'sw.js', 'manifest.webmanifest', 'app-version.json', 'icon-192.png', 'icon-512.png', 'lena-home.jpg', 'lena-blink.webp'];
const TEST_ADMIN = 'admin@example.com';

const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const withAdmin = src.replace(/const ADMIN_EMAIL = "[^"]*";/, `const ADMIN_EMAIL = "${TEST_ADMIN}";`);
const noFb = withAdmin.replace(/const FIREBASE_CONFIG = \{[\s\S]*?\};/, 'const FIREBASE_CONFIG = null;');
if (withAdmin === src) throw new Error('ADMIN_EMAIL line not found in index.html');
if (noFb === withAdmin) throw new Error('FIREBASE_CONFIG block not found in index.html');

for (const [dir, html] of [['app', noFb], ['app-fb', withAdmin]]) {
  const d = path.join(OUT, dir);
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
  for (const f of FILES) if (f !== 'index.html') fs.copyFileSync(path.join(ROOT, f), path.join(d, f));
  fs.writeFileSync(path.join(d, 'index.html'), html);
}
console.log('Test copies ready in ' + OUT);
