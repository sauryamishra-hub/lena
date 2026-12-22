// Plays the whole "hallo" scene in labs/scene.html with fake speech recognition and fake recorded clips.
// The page is served from a fake site (https://lena.test/) so fetch, caches and audio files work like on GitHub Pages.
// Run: node tests/scene-lab.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = {}; require(path.join(ROOT, 'labs', 'scenes', 'hallo.js')); const SC = window.LENA_SCENES.hallo;
function hash(s){ let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
const manifest = Object.fromEntries(Object.keys(SC.lines).map(id => [id, hash(SC.voice + '|' + SC.style + '|' + SC.lines[id].say)]));
function silentWav(ms){ const n = Math.round(24000 * ms / 1000) * 2, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wav': 'audio/wav' };

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 } });
  let aiRequests = 0, wavServed = 0;
  await ctx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (/generativelanguage\.googleapis\.com/.test(u.host)) { aiRequests++; return r.abort(); }
    if (u.host !== 'lena.test') return r.abort();
    if (u.pathname === '/labs/scene-audio/hallo/manifest.json') return r.fulfill({ json: manifest });
    if (u.pathname.startsWith('/labs/scene-audio/hallo/')) { wavServed++; return r.fulfill({ body: silentWav(120), contentType: 'audio/wav' }); }
    const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.addInitScript(() => {
    // Fake speech recognition: each Talk hears the next queued answer (array of alternatives)
    window.__answers = [];
    window.SpeechRecognition = class { start(){ const alts = window.__answers.shift() || []; setTimeout(() => {
        if (alts.length) { const res = Object.assign(alts.map(t => ({ transcript: t, confidence: .9 })), { isFinal: true }); this.onresult && this.onresult({ results: [res] }); }
        this.onend && this.onend(); }, 30); }
      stop(){} abort(){} };
    window.webkitSpeechRecognition = window.SpeechRecognition;
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept('Sam'));
  await p.goto('https://lena.test/labs/scene.html');
  await p.waitForTimeout(400);
  const voiceState = await p.textContent('#voiceState');
  const turn = async () => { await p.waitForFunction(() => document.getElementById('status').textContent === 'Your turn' || document.getElementById('status').textContent === 'Finished', null, { timeout: 15000 }); };
  const talk = async alts => { await turn(); await p.evaluate(a => window.__answers.push(a), alts); await p.click('#mic'); await p.waitForTimeout(150); };
  const cap = () => p.textContent('#capDe');

  await p.click('#start');
  await talk(['Hello']); await turn(); const afterEnglish = await cap();          // English → Lena gives the German, stays
  await talk(['Hallo']); await turn(); const step2 = await p.textContent('#progress');
  await talk(['Sam']); await turn(); const afterName = await cap();               // just a name → "now the whole sentence"
  await talk(['ich heiße Sam', 'ich heiße sam']); await turn(); const step3 = await p.textContent('#progress');
  await talk(['nicht so gut']); await turn(); const howCap = await p.evaluate(() => [...document.querySelectorAll('#capDe')].map(e => e.textContent).join());
  await talk(['Banane']); await turn(); const hintCap = await cap();              // miss 1 → hint
  await talk(['Auto']); await turn(); const step5 = await p.textContent('#progress'); // miss 2 → Lena shows it, moves on
  await turn(); await p.click('#chips button >> nth=0');                         // "Danke!" button
  await talk(['Tschüs']);                                                         // fuzzy: tschüs ≈ tschüss
  await p.waitForFunction(() => document.getElementById('status').textContent === 'Finished', null, { timeout: 15000 });
  const summary = await p.textContent('#summary'), counter = await p.textContent('#counter');
  const words = await p.evaluate(() => JSON.parse(localStorage.getItem('voicetest:words') || '{}'));
  await p.screenshot({ path: path.join(__dirname, '.build', 'shots', 'scene-lab.png'), fullPage: true });

  const checks = [
    ['Finds the stored recordings for every line', /stored with the app/.test(voiceState) && /0 missing|Ready, no AI needed/.test(voiceState)],
    ['English answer: Lena gives the German and asks again', afterEnglish === SC.lines.hi_en.de],
    ['"Hallo" moves on to step 2', step2.startsWith('2 /')],
    ['Just a name: Lena asks for the whole sentence', afterName === SC.lines.name_part.de],
    ['"ich heiße Sam" moves on to step 3', step3.startsWith('3 /')],
    ['"nicht so gut" takes the sad branch, not "gut"', /Oh nein|Ich trinke Kaffee/.test(howCap)],
    ['First miss → hint', hintCap === SC.lines.drink_hint.de],
    ['Second miss → Lena shows it and moves on', step5.startsWith('5 /')],
    ['Summary marks right away / after a hint / Lena showed it, and the button answer', /Lena showed it|·/.test(summary) && /Danke! \(button\)/.test(summary) && /½/.test(summary) && /✓/.test(summary)],
    ['No AI requests while playing; lines came from stored clips', aiRequests === 0 && /AI requests while playing: 0/.test(counter) && wavServed > 5],
    ['Your words counted from answers (heißen, gut, danke, tschüss)', words.heißen && words.heißen.n >= 1 && words.gut && words.gut.n >= 1 && words.danke && words.danke.n >= 1 && words.tschüss && words.tschüss.n >= 1],
    ['Names are not counted as German words (Sam ≠ Samen)', !words.samen],
    ['No JS errors', !errs.length],
  ];
  for (const [n, ok] of checks) console.log((ok ? 'PASS ' : 'FAIL ') + n);
  if (errs.length) console.log(errs.join('\n'));
  console.log(counter);
  console.log(`\n${checks.filter(c => c[1]).length}/${checks.length} passed`);
  await b.close();
})();
