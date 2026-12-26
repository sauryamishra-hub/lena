// Shared test helpers: a fake Gemini, fake news feeds, page setup.
const path = require('path');
const APP = require('url').pathToFileURL(path.join(__dirname, '.build/app/index.html')).href;
const APP_FB = require('url').pathToFileURL(path.join(__dirname, '.build/app-fb/index.html')).href; // same app with sign-in on, Firebase faked

function geminiReply(body){
  const sys = body.systemInstruction?.parts?.[0]?.text || '';
  const msgs = body.contents || [];
  const lastParts = msgs[msgs.length - 1]?.parts || [];
  const last = lastParts.find(x => x.text)?.text || '';
  const media = lastParts.find(x => x.inlineData)?.inlineData;
  let out;
  if (sys.includes('{"ok": true}')) out = { ok: true };
  else if (media && /^image/.test(media.mimeType)) out = { words: [{ w: 'die Katze', en: 'cat' }, { w: 'laufen', en: 'to run' }, { w: 'hallo', en: 'hello' }] };
  else if (media && /^audio/.test(media.mimeType)) out = { correction: { corrected: 'Ich habe gestern Kaffee getrunken.', note: 'In German: yesterday = gestern' }, reply_de: 'Super! Was hast du noch gemacht?', reply_en: 'Great! What else did you do?', new_words: [], glossary: [{ w: 'Super', en: 'great', base: 'super' }], learner_used: [{ w: 'ich', ok: true }], lena_used: [], learner_new: [], english_words: ['yesterday'], learned_words: [], learner_heard: 'Ich habe yesterday Kaffee getrunken' };
  else if (sys.startsWith('You rewrite news')) {
    const items = JSON.parse(last);
    out = { items: items.map(i => ({ id: i.id, title_de: 'Neue Nachricht ' + i.id, brief_de: 'Die Leute gingen gestern ins Kino und haben Kuchen gegessen. Die Regierung ist froh.', en: 'This is a short text. People are happy.', glossary: [{ w: 'Nachricht', en: 'news item', base: 'die Nachricht' }, { w: 'froh', en: 'glad', base: 'froh' }] })) };
  }
  else if (sys.includes('translate one German word')) out = { en: 'looked-up meaning' };
  else if (sys.includes('Give a short English meaning')) { const ws = JSON.parse(last); out = Object.fromEntries(ws.map(w => [w, 'meaning of ' + w])); }
  else if (last.includes('Help me answer')) out = { de: 'Ich trinke Tee', en: 'I drink tea', glossary: [{ w: 'Ich', en: 'I' }, { w: 'trinke', en: 'drink' }, { w: 'Tee', en: 'tea' }] };
  else {
    const wrong = /fehler/i.test(last);
    const learned = /gelernt/i.test(last) ? [{ w: 'Banane', en: 'banana' }, { w: 'der Zug', en: 'train' }] : [];
    out = { correction: wrong ? { corrected: 'Ich habe einen Fehler gemacht.', note: 'Use haben here.' } : null,
      reply_de: 'Hallo! Trinkst du gern Kaffee [coffee = Kaffee]?', reply_en: 'Hello! Do you like drinking coffee?',
      new_words: [{ de: 'der Apfel', en: 'apple' }],
      glossary: [{ w: 'Hallo', en: 'hello', base: 'hallo' }, { w: 'Trinkst', en: 'drink', base: 'trinken' }, { w: 'du', en: 'you', base: 'du' }, { w: 'gern', en: 'gladly', base: 'gern' }, { w: 'Kaffee', en: 'coffee', base: 'der Kaffee' }],
      learner_used: wrong ? [{ w: 'ich', ok: false }] : [{ w: 'ich', ok: true }, { w: 'Tee', ok: true }], lena_used: ['Kaffee', 'du'], learner_new: /gelernt/i.test(last) ? [] : [{ w: 'Banane', en: 'banana' }], learned_words: learned, english_words: /tired/i.test(last) ? ['tired'] : [], taught_words: /tired/i.test(last) ? [{ de: 'müde', en: 'tired' }] : [] };
  }
  return { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] };
}

async function setup(browser, opts = {}){
  const ctx = await browser.newContext({ viewport: { width: opts.w || 390, height: opts.h || 820 }, hasTouch: true, isMobile: true, colorScheme: opts.scheme || 'light', deviceScaleFactor: 1, ...(opts.ua ? { userAgent: opts.ua } : {}) });
  await ctx.addInitScript(() => {
    // Fake speech so flows don't hang
    const fake = { said: [], speak(u){ fake.said.push(u.text); if (window.__ttsStuck > 0 && String(u.text).trim()) { window.__ttsStuck--; return; } setTimeout(() => u.onstart && u.onstart(), 5); setTimeout(() => u.onend && u.onend(), 30); }, speaking: false, pending: false, paused: false, resume(){}, cancel(){}, getVoices(){ return [{ name: 'Test Deutsch', lang: 'de-DE', voiceURI: 'de1' }]; }, onvoiceschanged: null };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); window.__said = fake.said;
    window.SpeechSynthesisUtterance = function(t){ this.text = t; };
    // Fake microphone + recorder
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks(){ return []; } });
    window.MediaRecorder = class { constructor(){ this.mimeType = 'audio/webm;codecs=opus'; this.state = 'inactive'; } static isTypeSupported(){ return true; }
      start(){ this.state = 'recording'; } stop(){ this.state = 'inactive'; setTimeout(() => { this.ondataavailable && this.ondataavailable({ data: new Blob(['x'.repeat(3000)]) }); this.onstop && this.onstop(); }, 20); } };
    // Fake Firebase (used only by the sign-in build): the "account" lives in localStorage under __server
    window.__fakeFirebase = true;
    // Fake app-version.json (file:// pages can't fetch); tests put the reply in localStorage.__appver
    const realFetch = window.fetch.bind(window);
    window.fetch = (u, o) => { if (String(u).includes('app-version.json')) { const v = localStorage.getItem('__appver'); return Promise.resolve(v ? new Response(v, { status: 200 }) : new Response('', { status: 404 })); } return realFetch(u, o); };
  });
  await ctx.route('**/firebasejs/**', r => {
    const name = r.request().url();
    if (name.includes('firebase-app-compat')) return r.fulfill({ contentType: 'text/javascript', body: `
      const sk = () => '__server_' + (localStorage.getItem('__uid') || 'u1'); const srv = () => JSON.parse(localStorage.getItem(sk()) || 'null');
      window.firebase = { initializeApp(){}, auth: Object.assign(() => ({ getRedirectResult: () => Promise.resolve(), onAuthStateChanged(cb){ setTimeout(() => cb({ uid: localStorage.getItem('__uid') || 'u1', email: localStorage.getItem('__email') || ((localStorage.getItem('__uid') || 'u1') + '@test.com') }), 10); }, signOut: async () => {} }), { GoogleAuthProvider: function(){ this.setCustomParameters = () => {}; } }),
        firestore: () => ({ runTransaction: async fn => { if (window.__offline) throw new Error('offline'); const sets = []; const r = await fn({ get: ref => ref.get(), set: (ref, d) => sets.push([ref, d]) }); for (const [ref, d] of sets) await ref.set(d); if (window.__dieAfterCommit) await new Promise(() => {}); return r; }, collection: (name) => ({ doc: (id) => { const k = name === 'users' ? '__server_' + id : '__fs_' + name + '_' + id; const cur = () => JSON.parse(localStorage.getItem(k) || 'null'); return { get: async () => ({ exists: !!cur(), data: () => cur() }), set: async d => { localStorage.setItem(k, JSON.stringify({ ...(cur() || {}), ...d })); window.__syncs = (window.__syncs || 0) + 1; }, delete: async () => localStorage.removeItem(k) }; }, get: async () => ({ docs: Object.keys(localStorage).filter(x => x.startsWith('__fs_' + name + '_')).map(x => ({ id: x.slice(('__fs_' + name + '_').length), data: () => JSON.parse(localStorage.getItem(x)) })) }) }) }) };` });
    return r.fulfill({ contentType: 'text/javascript', body: '' });
  });
  const p = await ctx.newPage();
  const log = { errs: [], calls: [], console: [] };
  p.on('pageerror', e => log.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') log.console.push(m.text()); });
  p.mode = opts.ai || 'ok';
  await p.route('**/generativelanguage.googleapis.com/**', async r => {
    if (/tts/i.test(r.request().url())) { log.tts = (log.tts || 0) + 1; return r.fulfill({ json: p.ttsFail ? { error: { message: 'quota' } } : { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: Buffer.alloc(4800).toString('base64') } }] } }] }, status: p.ttsFail ? 429 : 200, headers: { 'access-control-allow-origin': '*' } }); }
    if (r.request().method() === 'GET') return r.fulfill({ json: { models: [{ name: 'models/gemini-2.5-flash-preview-tts', supportedGenerationMethods: ['generateContent'] }] }, headers: { 'access-control-allow-origin': '*' } });
    const body = JSON.parse(r.request().postData() || '{}'); log.calls.push(body); log.urls = log.urls || []; log.urls.push(r.request().url());
    if (p.hang && r.request().url().includes('/' + p.hang + ':')) { await new Promise(x => setTimeout(x, 30000)); try { await r.abort(); } catch {} return; }
    const mode = typeof p.mode === 'function' ? p.mode(body) : p.mode;
    if (mode === 'fail') return r.fulfill({ status: 503, json: { error: { message: 'busy' } }, headers: { 'access-control-allow-origin': '*' } });
    if (mode === 'badkey') return r.fulfill({ status: 400, json: { error: { message: 'API key not valid' } }, headers: { 'access-control-allow-origin': '*' } });
    if (mode === 'slow') await new Promise(x => setTimeout(x, 1500));
    r.fulfill({ json: geminiReply(body), headers: { 'access-control-allow-origin': '*' } });
  });
  await p.route('**/www.tagesschau.de/**', r => opts.noFeeds ? r.abort() : r.fulfill({ json: { news: [1,2,3,4,5].map(i => ({ title: 'Weltnachricht ' + i, firstSentence: 'Satz ' + i + '.', shareURL: 'https://www.tagesschau.de/' + i })) }, headers: { 'access-control-allow-origin': '*' } }));
  await p.route('**/rss.dw.com/**', r => opts.noFeeds ? r.abort() : r.fulfill({ body: '<?xml version="1.0"?><rss><channel><item><title>Indien wählt</title><description>Wahl in Indien.</description><link>https://dw.com/a</link></item><item><title>India: Delhi smog</title><description>Air.</description><link>https://dw.com/b</link></item></channel></rss>', contentType: 'text/xml', headers: { 'access-control-allow-origin': '*' } }));
  await p.route('**/fonts.*/**', r => r.abort());
  // Native recordings: off unless a test supplies opts.native ({ word: fileName })
  await p.route('**/de.wiktionary.org/**', r => { if (!opts.native) return r.abort(); const t = decodeURIComponent(new URL(r.request().url()).searchParams.get('titles') || ''); const f = opts.native[t]; r.fulfill({ json: { query: { pages: { '1': { title: t, images: f ? [{ title: 'Datei:' + f }, { title: 'Datei:De-ein ' + t + '.ogg' }] : [] } } } }, headers: { 'access-control-allow-origin': '*' } }); });
  await p.route('**/commons.wikimedia.org/**', r => { const t = decodeURIComponent(new URL(r.request().url()).searchParams.get('titles') || '').replace('File:', ''); r.fulfill({ json: { query: { pages: { '9': { videoinfo: [{ url: 'https://upload.wikimedia.org/x/' + t, derivatives: [{ type: 'audio/mpeg', src: 'https://upload.wikimedia.org/x/' + t + '.mp3' }] }] } } } }, headers: { 'access-control-allow-origin': '*' } }); });
  // Other tests start with every achievement unlocked so pop-ups don't cover the screen; achievement tests pass realAch.
  const ALLACH = Object.fromEntries('hallo worte mutig karten keim wurzeln baum a1 a2 b1 riese heiss essen reise gefuehl treffer zaeh s3 s7 s30 chats100 maerchen zeitung'.split(' ').map(k => [k, { at: 1700000000000 }]));
  if (!opts.realAch) opts = { ...opts, state: { achInit: true, ach: ALLACH, ...(opts.state || {}) } };
  // Seed storage before the app's first load (once per tab, so later reloads keep what the app saved).
  // Seeding after a first load raced with that load's own sign-in writes (uid, updatedAt) on fast machines.
  if (opts.state || opts.server) await p.addInitScript(({ st, srv, uid, email }) => {
    if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1');
    localStorage.clear(); for (const [k, v] of Object.entries(st || {})) localStorage.setItem('lena:' + k, JSON.stringify(v)); if (srv) localStorage.setItem('__server_' + (uid || 'u1'), JSON.stringify(srv)); if (uid) localStorage.setItem('__uid', uid); if (email) localStorage.setItem('__email', email);
  }, { st: opts.state, srv: opts.server, uid: opts.uid, email: opts.email });
  await p.goto((opts.fb ? APP_FB : APP) + (opts.query || ''));
  await p.waitForTimeout(500);
  return { ctx, p, log };
}
async function swipe(p, sel, dx, dy){
  const box = await p.locator(sel).boundingBox(); const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await p.evaluate(({ sel, x, y, dx, dy }) => {
    const el = document.querySelector(sel);
    const mk = (cx, cy) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(x, y)], changedTouches: [mk(x, y)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(x + dx, y + dy)], bubbles: true }));
  }, { sel, x, y, dx, dy });
}
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const vis = (p, id) => p.evaluate(id => !document.getElementById(id).hidden, id);
// Goes to a place the way a person does: through the bottom bar, the topics panel or the Settings icon.
async function open(p, where){
  if (await p.isVisible('#backBtn')) await p.click('#backBtn');
  const tap = async (...sel) => { for (const s of sel) await p.click(s); };
  const ways = { home: ['#tabLena'], words: ['#tabWords'], you: ['#tabYou'], settings: ['#tabYou', '#barSet'], ach: ['#tabYou', '#achBtn'], vocab: ['#tabWords', '#drillCold'],
    topics: ['#tabLena', '#moreBtn'], chat: ['#tabLena', '#moreBtn', '#chatBtn1'], news: ['#tabLena', '#moreBtn', '#toNews'], tales: ['#tabLena', '#moreBtn', '[data-do="tales"]'] };
  await tap(...ways[where]);
}
module.exports = { setup, open, swipe, overflow, vis, APP, APP_FB };
