// End-to-end check of how phones get a new version: a local server acts like GitHub Pages
// (Cache-Control: max-age=600), Lena is opened, the server switches to a "new version", Lena comes back
// to the front, and must move to the new version by itself: at once on Home, after the chat when in a chat.
// Run: node tests/update-lab.js   (after node tests/prepare.js)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '.build', 'app');
let version = null; // null = serve as built; otherwise rewrite VERSION and CACHE
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(SRC, p); if (!f.startsWith(SRC) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  let body = fs.readFileSync(f);
  if (version && (p === '/index.html' || p === '/sw.js')) body = Buffer.from(body.toString().replace(/const VERSION = "[^"]*"/, `const VERSION = "${version}"`).replace(/const CACHE = "[^"]*"/, `const CACHE = "lena-v${version}"`));
  const type = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[path.extname(p)] || 'application/octet-stream';
  s.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=600' }); s.end(body);
});
const results = []; const check = (n, ok, note = '') => results.push([n, !!ok, note]);
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL_ = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 820 }, serviceWorkers: 'allow' });
  await ctx.addInitScript(() => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries({ key: 'x', onboarded: true, coachSeen: 3, sessions: 2, achInit: true })) localStorage.setItem('lena:' + k, JSON.stringify(v)); });
  await ctx.route('**/generativelanguage.googleapis.com/**', r => r.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ reply_de: 'Hallo!', reply_en: 'Hello!', glossary: [], new_words: [], learner_used: [], lena_used: [], learner_new: [], learned_words: [], english_words: [] }) }] } }] }, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('**/fonts.*/**', r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ver = () => p.evaluate(() => document.getElementById('verFoot').textContent);
  const comeBack = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.goto(URL_); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  const v1 = await ver();
  // 1. New version on Home: Lena switches by herself after coming back to the front
  version = '9.9.1'; await comeBack();
  await p.waitForFunction(() => /9\.9\.1/.test(document.getElementById('verFoot').textContent), null, { timeout: 20000 }).catch(() => {});
  check('Opened on the built version', /^Lena v\d+\.\d+\.\d+$/.test(v1) && !/v9\.9/.test(v1), v1);
  check('New version on the server + Lena back in front → on Home she reloads into it by herself (despite max-age=600)', /9\.9\.1/.test(await ver()), await ver());
  // 2. New version while in a chat: no reload until you go home
  await p.click('#moreBtn'); await p.click('#chatBtn1'); await p.waitForTimeout(800);
  const inChat = await p.evaluate(() => !document.getElementById('chat').hidden);
  version = '9.9.2'; await comeBack(); await p.waitForTimeout(4000);
  const stillChat = await p.evaluate(() => !document.getElementById('chat').hidden), midVer = await ver();
  await p.click('#backBtn').catch(() => {});
  await p.waitForFunction(() => /9\.9\.2/.test(document.getElementById('verFoot').textContent), null, { timeout: 20000 }).catch(() => {});
  check('In a chat the new version waits: the chat is not reloaded', inChat && stillChat && /9\.9\.1/.test(midVer), midVer);
  check('Going home after the chat switches to the new version', /9\.9\.2/.test(await ver()), await ver());
  check('No JS errors', !errs.length, errs.join(' | '));
  for (const [n, ok, note] of results) console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  — ' + note));
  console.log(`\n${results.filter(r => r[1]).length}/${results.length} passed`);
  await b.close(); server.close();
})();
