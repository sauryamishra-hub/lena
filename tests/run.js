const { chromium } = require('playwright');
const { setup, open, overflow, vis } = require('./mock');
const SHOTS = require('path').join(__dirname, '.build/shots/');
const USER = { key: 'x', onboarded: true, coachSeen: 3, sessions: 2 };
const results = [];
function check(id, name, ok, note = ''){ results.push({ id, name, ok: !!ok, note }); }

// Opens the call page with a pretend Gemini, microphone and sound.
const CALL_OPEN = b => async (query, st, o = {}) => {
      const ctx = await b.newContext({ viewport: { width: o.w || 412, height: o.h || 915 }, permissions: ['microphone'] });
      await ctx.addInitScript(({ st, o }) => { for (const [k, v] of Object.entries(st)) if (!localStorage.getItem('lena:' + k)) localStorage.setItem('lena:' + k, JSON.stringify(v)); window.__sent = []; window.__socks = [];
        window.WebSocket = class { constructor(){ window.__socks.push(this); window.__ws = this; this.readyState = 1; setTimeout(() => this.onopen && this.onopen(), 5); } send(x){ const m = JSON.parse(x); window.__sent.push(m); if (m.setup && !o.refuse) setTimeout(() => this.onmessage({ data: '{"setupComplete":{}}' }), 5); } close(){ this.readyState = 3; } };
        const node = () => ({ connect(){}, disconnect(){}, port: {} }); window.AudioContext = class { constructor(){ this.audioWorklet = { addModule: async () => {} }; this.currentTime = 0; } resume(){ return Promise.resolve(); } createAnalyser(){ return { ...node(), fftSize: 512, frequencyBinCount: 256, getByteTimeDomainData(){}, getFloatFrequencyData(){} }; } createMediaStreamSource(){ return node(); } }; window.AudioWorkletNode = function(){ return node(); };
        navigator.mediaDevices.getUserMedia = async () => { if (o.nomic) throw new DOMException('no', 'NotAllowedError'); return { getTracks(){ return []; } }; };
        window.__msg = m => window.__ws.onmessage({ data: JSON.stringify(m) });
        window.__lena = t => { __msg({ serverContent: { outputTranscription: { text: t }, turnComplete: true } }); };
        window.__mic = (loud, ms) => { for (let i = 0; i < ms / 100; i++) onChunk(Int16Array.from({ length: 1600 }, (_, k) => (loud ? 6000 : 30) * (k % 2 ? 1 : -1)).buffer); }; }, { st, o });
      const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
      await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'labs', 'voice-test.html')).href + query); await p.waitForTimeout(450); return { p, ctx, errs };
    };

const tests = {
  async T01_new_user_onboarding_never(b){
    const { p, log, ctx } = await setup(b, { state: { key: 'x' } });
    check('T01a', 'New user lands on first meeting', await vis(p, 'onboard'));
    await p.screenshot({ path: SHOTS + 'onboard1.png' });
    await p.click('[data-ans="never"]');
    check('T01b', '"Never" shows the zero-start result', (await p.textContent('#ob3')).includes("Los geht"));
    await p.click('#obChat'); await p.waitForTimeout(700);
    check('T01c', 'Start my first chat opens a chat with Lena\'s opening', await vis(p, 'chat') && (await p.locator('.msg.t .de-text').count()) === 1);
    const sys = log.calls.at(-1).systemInstruction.parts[0].text;
    check('T01d', 'Intro chat uses beginner prompt + support rule', sys.includes('COMPLETE BEGINNER') && sys.includes('BEGINNER SUPPORT'));
    check('T01e', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T02_placement(b){
    const { p, ctx, log } = await setup(b, { state: { key: 'x' } });
    await p.click('[data-ans="few"]');
    for (let i = 0; i < 24; i++) {
      const w = await p.textContent('#obWord');
      const fake = ["Brummelkiste","flarten","Wöschel","Kalumpe","gristig","verlunden","Pfanzel","spöckeln","Gehnis","Trautsche","malfern","Knolpe"].includes(w);
      await p.click(fake ? '#obNo' : '#obYes');
    }
    const t = await p.textContent('#ob3');
    const st = await p.evaluate(() => ({ level: JSON.parse(localStorage['lena:level']), added: JSON.parse(localStorage['lena:added'] || '[]').length }));
    check('T02a', 'Knowing every real word & no fakes → A2 with words added', t.includes('Elementary (A2)') && st.added >= 15, `level ${st.level}, added ${st.added}`);
    await p.screenshot({ path: SHOTS + 'onboard3.png' });
    await p.click('#obHome'); await p.waitForTimeout(300);
    check('T02b', 'Go to home leaves onboarding', await vis(p, 'simple'));
    check('T02c', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T03_guesser(b){
    const { p, ctx } = await setup(b, { state: { key: 'x' } });
    await p.click('[data-ans="chat"]');
    for (let i = 0; i < 24; i++) await p.click('#obYes');
    const t = await p.textContent('#ob3');
    const added = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]').length);
    check('T03', 'Saying yes to everything (incl. fake words) is not trusted', added === 0 && /made-up/.test(t), `added ${added}`);
    await ctx.close();
  },
  async T04_bottom_bar(b){
    const { p, ctx, log } = await setup(b, { state: { key: 'x', onboarded: true } });
    const on = () => p.evaluate(() => [...document.querySelectorAll('#tabs [aria-current=page]')].map(e => e.textContent.trim()).join());
    check('T04a', 'Opens on Lena, with three named places in the bottom bar', await vis(p, 'simple') && await on() === 'Lena' && (await p.locator('#tabs button').count()) === 3 && /Lena\s*Words\s*You/.test(await p.innerText('#tabs')));
    await p.click('#tabWords'); const a = await vis(p, 'words') && await on() === 'Words';
    await p.click('#tabYou'); const c = await vis(p, 'you') && await on() === 'You';
    await p.click('#tabLena'); check('T04b', 'Each place opens and is marked', a && c && await vis(p, 'simple'));
    await open(p, 'settings'); const s1 = await vis(p, 'settings') && await p.isHidden('#tabs'); await p.click('#backBtn');
    const s2 = await vis(p, 'you'); await open(p, 'vocab'); await p.waitForTimeout(300); await p.click('#backBtn');
    check('T04c', 'Back leads to where you came from: Settings → You, practice → Words', s1 && s2 && await vis(p, 'words'));
    await p.evaluate(() => scrollTo(0, 0)); await p.click('#tabLena'); await p.waitForTimeout(800);
    check('T04d', 'No swipe hint, no Advanced switch', (await p.locator('.coach, #advBtn, #toAdv').count()) === 0 && !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T05_topics(b){
    const { p, ctx, log } = await setup(b, { state: USER });
    await open(p, 'topics');
    check('T05a', 'Talk about something else opens a panel with five ways and your own topic', (await p.locator('#sheet .trow').count()) === 5 && await p.isVisible('#topicInput') && await p.evaluate(() => document.querySelector('#sheet').contains(document.activeElement)));
    await p.keyboard.press('Escape'); const esc = await p.isHidden('#sheet'); await p.click('#moreBtn'); await p.mouse.click(200, 30);
    check('T05b', 'Escape or a tap outside closes it', esc && await p.isHidden('#sheet'));
    await p.click('#moreBtn'); await p.click('[data-do="scenes"]'); const six = await p.locator('#sheet [data-scene]').count(); await p.click('[data-scene="0"]');
    check('T05c', 'Six situations; choosing one closes the panel and shows it above the Call button', six === 6 && await p.isHidden('#sheet') && /at the café/.test(await p.textContent('#helloSub')));
    await p.click('#moreBtn'); await p.click('[data-do="day"]');
    check('T05d', 'My day goes back to everyday talk', /your day/.test(await p.textContent('#helloSub')));
    await open(p, 'tales'); const tales = await p.locator('#sheet [data-tale]').count(); await p.click('#storyBtn'); await p.waitForTimeout(700);
    check('T05e', 'Surprise me → a tale starts', tales === 15 && await vis(p, 'chat') && /\?$/.test((await p.textContent('.msg.t .de-text')).trim()));
    check('T05f', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T06_chat_advanced(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(500);
    check('T06a', 'Advanced free chat opens with Lena\'s greeting', (await p.locator('.msg.t').count()) === 1);
    await p.fill('#input', 'Ich trinke Tee'); await p.click('#sendBtn'); await p.waitForTimeout(500);
    check('T06b', 'Correct sentence gets "✓ Gut"', (await p.locator('.okmark').count()) === 1);
    await p.fill('#input', 'Ich habe ein fehler gemacht'); await p.press('#input', 'Enter'); await p.waitForTimeout(500);
    check('T06c', 'Mistake shows a "Better" correction', (await p.locator('.fix').count()) === 1);
    await p.locator('.msg.t').last().locator('[data-a="en"]').click();
    check('T06d', 'English button reveals translation', await p.locator('.msg.t').last().locator('.en-text').isVisible());
    await p.locator('.msg.t').last().locator('.wd').nth(4).click(); await p.waitForTimeout(200);
    check('T06e', 'Tapping a word shows its meaning', (await p.textContent('#pop')).includes('coffee') && await p.isVisible('#pop'));
    await p.locator('.msg.t').last().locator('.wd').nth(0).click(); await p.waitForTimeout(100);
    await p.click('#hintBtn'); await p.waitForTimeout(500);
    check('T06f', 'Help me answer suggests a reply', (await p.textContent('.hintbox')).includes('Ich trinke Tee'));
    await p.click('.hintbox [data-a="use"]');
    check('T06g', '"Use this" fills the input', (await p.inputValue('#input')) === 'Ich trinke Tee');
    const stats = await p.evaluate(() => JSON.parse(localStorage['lena:stats']));
    check('T06h', 'Only the learner\'s words are tracked (ich said; Kaffee from Lena not counted)', stats.ich && stats.ich.s >= 2 && !(stats.kaffee && stats.kaffee.l));
    const added = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]'));
    check('T06i', 'New word the learner used (Banane) joins their list', added.includes('Banane'));
    await p.screenshot({ path: SHOTS + 'chat_adv.png' });
    await p.click('#endBtn'); await p.waitForTimeout(300);
    check('T06j', 'Finish goes straight to the main page with a short saved note', await vis(p, 'simple') && /2 messages · 1 correction/.test(await p.textContent('#toast')), await p.textContent('#toast'));
    const added2 = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]'));
    check('T06k', "Lena's new words (der Apfel) are added to your list on Finish", added2.includes('Apfel'));
    await open(p, 'chat'); await p.waitForTimeout(500);
    check('T06l', 'After Finish, the talk button starts a fresh chat', (await p.locator('.msg').count()) === 1);
    check('T06m', 'No horizontal overflow', (await overflow(p)) <= 0);
    check('T06n', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T07_chat_errors(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(500);
    p.mode = 'fail';
    await p.fill('#input', 'Hallo Lena'); await p.click('#sendBtn'); await p.waitForTimeout(800);
    check('T07a', 'Server busy → friendly error shown', (await p.textContent('#msgs')).includes('busy'));
    check('T07b', 'Your message is put back in the box to resend', (await p.inputValue('#input')) === 'Hallo Lena' && (await p.locator('.msg.u').count()) === 0);
    p.mode = 'ok'; await p.click('#sendBtn'); await p.waitForTimeout(500);
    check('T07c', 'Resend works after error', (await p.locator('.msg.u').count()) === 1);
    p.mode = 'badkey';
    await p.fill('#input', 'Noch mal'); await p.click('#sendBtn'); await p.waitForTimeout(500);
    check('T07d', 'Bad key → clear "key isn\'t valid" message', (await p.textContent('#msgs')).includes("key isn't valid"));
    await ctx.close();
  },
  async T08_quick_switch_race(b){
    const { p, ctx } = await setup(b, { state: USER, ai: 'slow' });
    await open(p, 'chat'); await p.waitForTimeout(200);
    await p.click('#backBtn'); await p.waitForTimeout(100);
    await open(p, 'chat'); await p.waitForTimeout(300);
    const ph = await p.textContent('#msgs');
    check('T08', 'Leaving a chat and starting another keeps "Lena denkt nach…"', ph.includes('denkt') && await p.isDisabled('#sendBtn'), ph.trim());
    await ctx.close();
  },
  async T09_simple_chat_failed_opening(b){
    const { p, ctx } = await setup(b, { state: USER, ai: 'fail' });
    await open(p, 'chat'); await p.waitForTimeout(800);
    p.mode = 'ok'; const n = await p.evaluate(() => 0);
    await p.click('[data-again]'); await p.waitForTimeout(600);
    check('T09', 'After a failed opening, Try again asks Lena once more', (await p.locator('.msg.t .de-text').count()) === 1, 'msgs: ' + (await p.textContent('#msgs')).slice(0, 80));
    await ctx.close();
  },
  async T10_news(b){
    const { p, ctx, log } = await setup(b, { state: USER });
    await open(p, 'news'); await p.waitForTimeout(1200);
    check('T10a', 'News shows rewritten items in Welt and Indien', (await p.locator('.nitem').count()) >= 5 && (await p.textContent('#newsBody')).includes('Indien'));
    await p.screenshot({ path: SHOTS + 'news.png' });
    await p.locator('.nitem .wd', { hasText: 'froh' }).first().click();
    check('T10b', 'Tap a word in the news → meaning', (await p.textContent('#wSheet')).includes('glad'));
    await p.locator('.nitem [data-a="en"]').first().click();
    check('T10c', 'English toggle on a news item', await p.locator('.nitem .en-text').first().isVisible());
    const calls = log.calls.length;
    await p.click('#backBtn'); await open(p, 'news'); await p.waitForTimeout(500);
    check('T10d', 'Reopening the same day uses the saved copy (no new AI call)', log.calls.length === calls);
    await p.click('#newsRefresh'); await p.waitForTimeout(1000);
    check('T10e', 'Refresh fetches again', log.calls.length === calls + 1);
    const ov = await overflow(p); check('T10f', 'No horizontal overflow on news', ov <= 0, 'overflow ' + ov);
    await ctx.close();
  },
  async T11_news_failures(b){
    let r = await setup(b, { state: USER, ai: 'fail' });
    await open(r.p, 'news'); await r.p.waitForTimeout(1500);
    check('T11a', 'AI down → original headlines with explanation', (await r.p.locator('.nitem.raw').count()) >= 5 && (await r.p.textContent('#newsBody')).includes("couldn't simplify"));
    await r.ctx.close();
    r = await setup(b, { state: USER, noFeeds: true });
    await open(r.p, 'news'); await r.p.waitForTimeout(1500);
    check('T11b', 'No internet for feeds → clear message', (await r.p.textContent('#newsBody')).includes("Couldn't reach the news sources"));
    await r.ctx.close();
  },
  async T12_news_storage(b){
    const old = {}; for (let i = 1; i <= 40; i++) old['news:2026-09-' + String(i % 30 + 1).padStart(2, '0') + ':A' + (i % 2 ? '1' : '2')] = { items: [], at: 1 };
    const { p, ctx } = await setup(b, { state: { ...USER, ...old } });
    await open(p, 'news'); await p.waitForTimeout(1200);
    const n = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('lena:news:')).length);
    check('T12', 'Old days\' news are cleaned from phone storage', n <= 2, n + ' news entries kept');
    await ctx.close();
  },
  async T13_vocab(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true, newPerRound: 0 } });
    await open(p, 'vocab'); await p.waitForTimeout(800);
    check('T13a', 'Drill starts with 10 cards', (await p.textContent('#vProg')).includes('/ 10'));
    const en = await p.textContent('#vEn');
    const ans = await p.evaluate(en => { const all = JSON.parse(localStorage['lena:en'] || '{}'); return null; }, en);
    await p.click('#vShow');
    const word = await p.locator('#vRes b').textContent();
    check('T13b', 'Show answer reveals the German', !!word);
    await p.click('#vNext');
    // type the correct answer for card 2 by peeking via show → next isn't possible, so use internal answer via typing wrong then right
    await p.fill('#vType', 'zzz'); await p.click('#vCheck');
    const t1 = await p.textContent('#vRes');
    check('T13c1', 'A first wrong answer is not revealed: "4 tries left"', /4 tries left/.test(t1) && !(await p.getAttribute('#vRes', 'class')).includes('no'), t1);
    for (let i = 0; i < 4; i++) { await p.fill('#vType', 'zzz'); await p.click('#vCheck'); }
    check('T13c', 'After 5 wrong tries the answer is shown', (await p.getAttribute('#vRes', 'class')).includes('no'));
    for (let i = 0; i < 8; i++) { await p.click('#vNext'); await p.click('#vShow'); }
    await p.click('#vNext');
    check('T13d', 'Round ends with a score summary', (await p.textContent('#vDone')).includes('richtig'));
    await p.screenshot({ path: SHOTS + 'vocab_done.png' });
    check('T13e', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T14_vocab_typing_correct(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true, newPerRound: 0 } });
    const R = {"hello":"Hallo","bye":"TSCHUESS","thank you":"danke!","please":"bitte","yes":"ja","no":"nein","I":"ich","you (one friend)":"du","we":"wir","is":"ist","am":"bin","are (you)":"bist","and":"und","or":"oder","good":"gut","very":"sehr","not":"nicht","what":"was","where":"wo","how":"wie","today":"heute","water":"das Wasser","coffee":"der kaffee","tea":"tee","to eat":"essen","to drink":"trinken","to go":"gehen","to have":"haben","name":"der Name","excuse me":"entschuldigung"};
    await open(p, 'vocab'); await p.waitForTimeout(800);
    let right = 0, tried = 0, bad = [];
    for (let i = 0; i < 10; i++) {
      const en = (await p.textContent('#vEn')).trim();
      if (R[en]) { tried++; await p.fill('#vType', R[en]); await p.click('#vCheck'); const ok = (await p.getAttribute('#vRes', 'class')).includes('ok'); if (ok) right++; else { bad.push(en); await p.click('#vShow'); } await p.waitForTimeout(1700); if (!ok) await p.click('#vNext'); }
      else { await p.click('#vShow'); await p.click('#vNext'); }
    }
    check('T14', 'Typed answers count as right despite case, umlaut spelling (ue), articles, "!"', tried > 0 && right === tried, `${right}/${tried} wrong: ${bad.join(', ')}`);
    await ctx.close();
  },
  async T15_words_page(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'words'); await p.waitForTimeout(300);
    check('T15a', 'Words lists your words by warmth', (await p.locator('#wordList .w').count()) >= 30);
    await p.fill('#addInput', 'Apfel, morgen'); await p.click('#addBtn');
    check('T15b', 'Adding words works', (await p.locator('#wordList .w', { hasText: 'Apfel' }).count()) === 1);
    const first = await p.locator('#bankList .bw span').first().textContent();
    await p.locator('#bankList .bw').first().click();
    check('T15c', 'Tapping a useful next word adds it', (await p.textContent('#wordList')).includes(first.replace(/^(der|die|das) /, '')));
    await p.locator('#wordList .w').first().click();
    check('T15d', 'Tapping a word shows its record', (await p.textContent('#pop')).includes('importance'));
    await p.screenshot({ path: SHOTS + 'words.png', fullPage: false });
    check('T15e', 'No horizontal overflow', (await overflow(p)) <= 0);
    check('T15f', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T16_settings(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'settings');
    await p.click('[data-theme="dark"]');
    check('T16a', 'Dark theme applies (page + status bar colour)', (await p.evaluate(() => document.documentElement.dataset.theme)) === 'dark' && (await p.getAttribute('meta[name="theme-color"]', 'content')) === '#101A14');
    await p.waitForTimeout(400); await p.screenshot({ path: SHOTS + 'settings_dark.png' });
    await p.click('[data-theme="system"]');
    check('T16b', 'Auto theme removes override', (await p.evaluate(() => document.documentElement.dataset.theme)) === undefined);
    await p.click('#testBtn'); await p.waitForTimeout(400);
    check('T16c', 'Save & test with a working key → "Works ✓"', (await p.textContent('#testOut')).includes('Works'));
    p.mode = 'badkey'; await p.click('#testBtn'); await p.waitForTimeout(400);
    check('T16d', 'Save & test with a bad key → clear message', (await p.textContent('#testOut')).includes("isn't valid"));
    await p.selectOption('#level', 'A2'); await p.uncheck('#autoSpeak', { force: true });
    await p.reload(); await p.waitForTimeout(400);
    const st = await p.evaluate(() => [JSON.parse(localStorage['lena:level']), JSON.parse(localStorage['lena:autoSpeak'])]);
    check('T16e', 'Level and toggles are remembered after reopening', st[0] === 'A2' && st[1] === false);
    check('T16f', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T17_no_key(b){
    const { p, ctx } = await setup(b, { state: { onboarded: true, coachSeen: 3 } });
    check('T17a', 'Without a key, home shows "Set up Lena\'s key first"', await p.isVisible('#setupBtn') && await p.isHidden('#goBtn'));
    await open(p, 'chat');
    check('T17b', 'Tapping talk without a key opens Settings', await vis(p, 'settings'));
    await ctx.close();
  },
  async T19_empty_finish(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(400); await p.click('#endBtn'); await p.waitForTimeout(200);
    check('T19', 'Finishing without saying anything doesn\'t count as a chat', (await p.evaluate(() => JSON.parse(localStorage['lena:sessions']))) === 2);
    await ctx.close();
  },
  async T20_simple_retry_after_reply_fail(b){
    const { p, ctx } = await setup(b, { state: USER });
    await open(p, 'chat'); await p.waitForTimeout(500);
    await p.evaluate(() => { document.getElementById('input').value = 'Ich trinke Tee'; });
    p.mode = 'fail'; await p.evaluate(() => document.getElementById('sendBtn').click()); await p.waitForTimeout(800);
    p.mode = 'ok'; await p.click('#sendBtn'); await p.waitForTimeout(600);
    check('T20', 'After a failed reply your words are back in the box and Send sends them again', (await p.locator('.msg.u').count()) === 1 && (await p.locator('.msg.t .de-text').count()) === 2 && !(await p.textContent('#msgs')).includes('busy'));
    await ctx.close();
  },
  async T21_fallback_on_hang(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true, model: 'gemini-3.8-flash' } });
    p.hang = 'gemini-flash-lite-latest';
    await open(p, 'chat'); await p.waitForTimeout(17000);
    const urls = (log.urls || []).map(u => u.match(/models\/([^:]+)/)[1]);
    check('T21a', 'A hanging model is abandoned after 15 s and the next one answers', (await p.locator('.msg.t .de-text').count()) === 1, urls.join(' > '));
    check('T21b', 'Always starts with the fast model, even if a slow one answered last time', urls[0] === 'gemini-flash-lite-latest' && urls[1] === 'gemini-3.1-flash-lite');
    await ctx.close();
  },
  async T22_brackets_and_local_meanings(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(500);
    check('T22a', 'English help in [brackets] is shown quietly and not tappable', (await p.locator('.msg.t .hint-en').count()) === 1 && (await p.locator('.msg.t .hint-en .wd').count()) === 0);
    const said = await p.evaluate(() => window.__said.join(' | '));
    check('T22b', 'Lena does not read the English [brackets] aloud', said.includes('Kaffee') && !said.includes('coffee'), said);
    await p.click('#backBtn'); await open(p, 'news'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const ws = [...document.querySelectorAll('.nitem')][0].querySelectorAll('.wd'); return [[...ws].filter(w => w.dataset.en).length, ws.length]; });
    check('T22c', 'Common words get meanings from the phone\'s word bank even when the AI glossary skips them', r[0] > 2, r.join('/'));
    await ctx.close();
  },
  async T23_resume(b){
    const { p, ctx, log } = await setup(b, { state: USER });
    await open(p, 'chat'); await p.waitForTimeout(500);
    await p.evaluate(() => { document.getElementById('input').value = 'Ich trinke Tee'; document.getElementById('sendBtn').click(); }); await p.waitForTimeout(500);
    await p.click('#backBtn'); await p.waitForTimeout(200); await open(p, 'topics');
    check('T23a', 'The topics panel offers to carry on the open text chat', (await p.textContent('#chatBtn1')).includes('Carry on')); await p.click('#sheet [data-close]');
    const calls = log.calls.length;
    await open(p, 'chat'); await p.waitForTimeout(400);
    check('T23b', 'Tapping the button again continues the same chat (no new AI call)', (await p.locator('.msg').count()) === 3 && log.calls.length === calls);
    await p.reload(); await p.waitForTimeout(600); await open(p, 'chat'); await p.waitForTimeout(400);
    check('T23c', 'Chat is still there after closing and reopening the app', (await p.locator('.msg').count()) === 3 && (await p.textContent('#status')).includes('Welcome back'));
    await p.evaluate(() => { document.getElementById('input').value = 'Ja, gern'; document.getElementById('sendBtn').click(); }); await p.waitForTimeout(500);
    const hist = log.calls.at(-1).contents.length;
    check('T23d', 'Lena remembers the earlier conversation after resuming', hist >= 5, 'history ' + hist);
    await p.click('#endBtn'); await p.waitForTimeout(300);
    const fin = await vis(p, 'simple'); await open(p, 'topics');
    check('T23e', 'Finish → main page; the next chat starts afresh', fin && (await p.textContent('#chatBtn1')).includes('Type instead')); await p.click('#sheet [data-close]');
    await open(p, 'chat'); await p.waitForTimeout(500);
    check('T23f', 'New chat has only Lena\'s opening', (await p.locator('.msg').count()) === 1);
    await ctx.close();
  },
  async T24_defaults(b){
    let r = await setup(b, { state: { key: 'x', onboarded: true, coachSeen: 3 } });
    const st = await r.p.evaluate(() => [document.documentElement.dataset.theme, JSON.parse(localStorage['lena:autoSend'])]);
    check('T24a', 'New users: light theme and no auto-send by default', st[0] === 'light' && st[1] === false, st.join(','));
    await r.ctx.close();
    r = await setup(b, { state: { ...USER, theme: 'system', autoSend: true } });
    const st2 = await r.p.evaluate(() => [document.documentElement.dataset.theme, JSON.parse(localStorage['lena:autoSend'])]);
    check('T24b', 'Existing users switched once to light + no auto-send', st2[0] === 'light' && st2[1] === false, st2.join(','));
    await open(r.p, 'settings'); await r.p.click('[data-theme="dark"]'); await r.p.reload(); await r.p.waitForTimeout(500);
    check('T24c', 'A theme you choose afterwards is kept', (await r.p.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
    await r.ctx.close();
  },
  async T25_tap_speaks(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(500);
    await p.locator('.msg.t .wd', { hasText: 'Kaffee' }).click(); await p.waitForTimeout(200);
    const said = await p.evaluate(() => window.__said.at(-1));
    check('T25a', 'Tapping a word says it aloud and shows the meaning', said === 'Kaffee' && (await p.textContent('#pop')).includes('coffee'), said);
    await p.click('#backBtn'); await open(p, 'words'); await p.locator('#wordList .w').first().click(); await p.waitForTimeout(100);
    check('T25b', 'Tapping a word in My words also says it', (await p.evaluate(() => window.__said.length)) >= 3);
    await ctx.close();
  },
  async T26_voice_ai(b){
    const { p, ctx, log } = await setup(b, { state: USER });
    await open(p, 'chat'); await p.waitForTimeout(500);
    await p.click('#micBtn'); await p.waitForTimeout(3500);
    check('T26a', 'Mic keeps listening through a long pause until you tap', /Recording 0:0/.test(await p.textContent('#status')) && await p.evaluate(() => document.querySelector('#micBtn').classList.contains('live')));
    await p.click('#micBtn'); await p.waitForTimeout(800);
    const u = (log.urls || []).at(-1);
    check('T26b', 'Voice goes to Gemini as audio, 3.1 Flash-Lite first', /gemini-3\.1-flash-lite/.test(u) && log.calls.at(-1).contents.at(-1).parts[0].inlineData?.mimeType === 'audio/webm');
    check('T26c', 'Your words appear as heard, English words in a different colour', (await p.textContent('.msg.u .de-text')) === 'Ich habe yesterday Kaffee getrunken' && (await p.textContent('.msg.u .enw')) === 'yesterday');
    check('T26d', 'German version shown under "In German"', (await p.textContent('.msg.u .fix .k')) === 'In German' && (await p.textContent('.msg.u .fix .c')).includes('gestern'));
    p.mode = 'ok';
    await p.click('#micBtn'); await p.waitForTimeout(1000); await p.click('#micBtn'); await p.waitForTimeout(600);
    const prev = log.calls.at(-1).contents; const audioTurns = prev.filter(c => c.parts.some(x => x.inlineData)).length;
    check('T26e', 'Only the newest message is sent as audio (earlier ones as text)', audioTurns === 1 && prev.some(c => c.parts[0].text === 'Ich habe yesterday Kaffee getrunken'));
    await p.click('#micBtn'); await p.waitForTimeout(300); await p.click('#micBtn'); await p.waitForTimeout(400);
    check('T26f', 'A very short tap without speaking isn\'t sent', (await p.textContent('#status')).includes("didn't hear"));
    await ctx.close();
  },
  async T27_learned_words(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(400);
    await p.fill('#input', 'Ich habe heute Banane und Zug gelernt'); await p.click('#sendBtn'); await p.waitForTimeout(500);
    const added = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]'));
    check('T27a', 'Telling Lena "I learned X, Y" adds them (without der/die/das)', added.includes('Banane') && added.includes('Zug') && (await p.textContent('#toast')).includes('Added 2'));
    await p.click('#backBtn'); await open(p, 'words'); await p.waitForTimeout(400);
    await p.fill('#addInput', 'Fenster\nTisch, Stuhl'); await p.click('#addBtn'); await p.waitForTimeout(300);
    const a2 = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]'));
    check('T27b', 'Pasting a list (new lines or commas) adds every word', ['Fenster', 'Tisch', 'Stuhl'].every(w => a2.includes(w)));
    await p.setInputFiles('#shotFile', __dirname + '/.build/app/icon-192.png'); await p.waitForTimeout(800);
    check('T27c', 'A screenshot is read into a tick-list of words', (await p.locator('#shotOut input[type=checkbox]').count()) === 3);
    await p.click('#shotAdd'); await p.waitForTimeout(200);
    const a3 = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]'));
    check('T27d', 'Adding from the screenshot works and skips words you have', a3.includes('Katze') && a3.includes('laufen') && (await p.textContent('#shotOut')).includes('1 already'));
    const st = await p.evaluate(() => JSON.parse(localStorage['lena:stats']).katze);
    check('T27e', 'Words learned elsewhere start as "recognised"', st && st.vo >= 1);
    await ctx.close();
  },
  async T28_prompt_rules(b){
    const { p, ctx, log } = await setup(b, { state: USER });
    await open(p, 'chat'); await p.waitForTimeout(400);
    const sys = log.calls.at(-1).systemInstruction.parts[0].text;
    check('T28', 'Lena is told to answer "how do I say…", mark English words and accept learned words', ['HOW DO I SAY', 'english_words', 'learned_words', 'learner_heard'].every(k => sys.includes(k)));
    await ctx.close();
  },
  async T29_account_sync(b){
    // 1. Reinstall: phone is empty, account has progress → progress comes back
    let r = await setup(b, { fb: true, server: { added: ['Apfel', 'Zug'], sessions: 7, prefsV2: true, theme: 'light', onboarded: true, key: 'x', updatedAt: 100 }, uid: 'u1' });
    await r.p.waitForTimeout(800);
    const st = await r.p.evaluate(() => [JSON.parse(localStorage['lena:sessions']), JSON.parse(localStorage['lena:added'])]);
    check('T29a', 'After reinstalling, progress comes back from the account', st[0] === 7 && st[1].includes('Zug'), JSON.stringify(st));
    // 2. A chat is saved to the account, including the open conversation
    await r.p.evaluate(() => localStorage.setItem('lena:coachSeen', '3'));
    await open(r.p, 'chat'); await r.p.waitForTimeout(500);
    await r.p.evaluate(() => { document.getElementById('input').value = 'Ich trinke Tee'; document.getElementById('sendBtn').click(); }); await r.p.waitForTimeout(1800);
    const srv = await r.p.evaluate(() => JSON.parse(localStorage.getItem('__server_u1')));
    check('T29b', 'Open chat and word stats are saved to the account', srv.chat && srv.chat.log.length === 3 && srv.stats && srv.stats.tee);
    // 3. Reinstall again (wipe phone storage, keep account) → open chat continues
    await r.p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('lena:')).forEach(k => localStorage.removeItem(k))); await r.p.reload(); await r.p.waitForTimeout(900);
    await r.p.evaluate(() => localStorage.setItem('lena:coachSeen', '3'));
    await open(r.p, 'chat'); await r.p.waitForTimeout(400);
    check('T29c', 'Even an unfinished chat survives a reinstall', (await r.p.locator('.msg').count()) === 3);
    // 4. Someone else signs in on this phone → they don't get this person's progress
    await r.p.evaluate(() => { localStorage.setItem('__uid', 'u2'); }); await r.p.reload(); await r.p.waitForTimeout(900);
    const st4 = await r.p.evaluate(() => [JSON.parse(localStorage['lena:added'] || '[]').length, JSON.parse(localStorage['lena:sessions'] || '0'), JSON.parse(localStorage.getItem('__server_u2') || '{}').sessions, JSON.parse(localStorage.getItem('__server_u1') || '{}').sessions]);
    check('T29d', "A friend signing in on the same phone starts fresh (and doesn't receive your data)", st4[0] === 0 && st4[1] === 0 && !st4[2] && st4[3] === 7, JSON.stringify(st4));
    check('T29e', 'No JS errors', !r.log.errs.length, r.log.errs.join(' | '));
    await r.ctx.close();
  },
  async T30_topic_steering(b){
    global.window = global.window || {}; require(__dirname + '/.build/app/vocab.js');
    const tagOf = {}; window.LENA_VOCAB.split('\n').forEach(l => { const x = l.split('|'); tagOf[x[0]] = x[4]; });
    const travelTopics = ['travel and cities you know (Paris, London, Tokio, Berlin)', 'going home by taxi or U-Bahn', 'a trip by train or plane'];
    const { p, ctx, log } = await setup(b, { state: { ...USER, interests: { t: 5000 } } });
    let travel = 0, newTravel = 0, newTotal = 0;
    for (let i = 0; i < 6; i++) {
      await open(p, 'chat'); await p.waitForTimeout(350);
      const sys = log.calls.at(-1).systemInstruction.parts[0].text;
      const isTravel = travelTopics.some(t => sys.includes(t)); if (isTravel) travel++;
      if (isTravel) { const line = sys.split('\n').find(l => l.startsWith('GOOD NEXT NEW WORDS')); const ws = line.split(': ').slice(1).join(': ').split('; ').map(x => x.split(' = ')[0].replace(/^(der|die|das) /, '')); ws.forEach(w => { newTotal++; if (tagOf[w] === 't') newTravel++; }); }
      await p.click('#endBtn'); await p.waitForTimeout(150);
    }
    check('T30a', 'A learner who talks a lot about travel gets travel topics more often', travel >= 2, travel + '/6 travel');
    check('T30b', "In a travel chat, Lena's suggested new words are mostly travel words", newTotal > 0 && newTravel / newTotal >= 0.5, newTravel + '/' + newTotal);
    await open(p, 'chat'); await p.waitForTimeout(350);
    await p.evaluate(() => { document.getElementById('input').value = 'Ich trinke Tee'; document.getElementById('sendBtn').click(); }); await p.waitForTimeout(400);
    const ints = await p.evaluate(() => JSON.parse(localStorage['lena:interests']));
    check('T30c', 'Words you use count toward your interests (Tee → food)', (ints.f || 0) >= 1, JSON.stringify(ints).slice(0, 60));
    await ctx.close();
  },
  async T31_usage_counter(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(400);
    await p.fill('#input', 'Hallo'); await p.click('#sendBtn'); await p.waitForTimeout(400);
    await p.click('#backBtn'); await open(p, 'settings');
    const t = await p.textContent('#usageOut');
    check('T31', 'Settings shows how many AI requests were made today', /^2 today — 3\.5 Flash-Lite 2/.test(t), t.slice(0, 60));
    await ctx.close();
  },
  async T32_offline_dictionary(b){
    const { p, ctx, log } = await setup(b, { state: USER });
    await open(p, 'news'); await p.waitForTimeout(1200);
    const calls = log.calls.length;
    const tap = async w => { await p.locator('.nitem .nbody .wd', { hasText: new RegExp('^' + w + '$') }).first().click(); await p.waitForTimeout(150); return (await p.textContent('#wSheet')).replace(/\s+/g, ' '); };
    const g1 = await tap('gingen'), g2 = await tap('gegessen'), g3 = await tap('Regierung'), g4 = await tap('ins');
    check('T32a', 'Irregular forms are found offline (gingen → gehen, gegessen → essen)', /gehen/.test(g1) && /go/.test(g1) && /essen/.test(g2) && /eat/.test(g2), g1 + ' | ' + g2);
    check('T32b', 'Dictionary words and contractions have meanings (Regierung, ins)', /government/i.test(g3) && /into the/.test(g4), g3 + ' | ' + g4);
    check('T32c', 'None of these taps needed an AI call', log.calls.length === calls);
    const sys = (await (async () => { await p.click('#backBtn'); await open(p, 'chat'); await p.waitForTimeout(400); return log.calls.at(-1).systemInstruction.parts[0].text; })());
    check('T32d', 'Lena is asked for only a few unusual-word meanings now', sys.includes('List ONLY words in reply_de that are unusual') && !sys.includes('for EVERY word'));
    await ctx.close();
  },
  async T33_prewritten_stories(b){
    global.window = global.window || {}; require(__dirname + '/.build/app/stories.js');
    const ST = window.LENA_STORIES['Rotkäppchen'];
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    const calls0 = log.calls.length;
    await open(p, 'tales'); await p.locator('#sheet .trow', { hasText: 'Rotkäppchen' }).click(); await p.waitForTimeout(400);
    check('T33a', 'A story starts instantly from the stored text, with no AI call', (await p.textContent('.msg.t .de-text')) === ST.A1[0][0] && log.calls.length === calls0);
    await p.fill('#input', 'Rot'); await p.click('#sendBtn'); await p.waitForTimeout(500);
    const sys = log.calls.at(-1).systemInstruction.parts[0].text;
    const last = await p.locator('.msg.t .de-text').last().textContent();
    check('T33b', "Lena reacts to the answer, then the next stored part follows in the same bubble", sys.includes('do NOT continue the story') && last.includes(ST.A1[1][0]) && last.startsWith('Hallo!'));
    for (let i = 2; i <= 6; i++) { await p.fill('#input', 'Ja'); await p.click('#sendBtn'); await p.waitForTimeout(400); }
    const end = await p.locator('.msg.t .de-text').last().textContent();
    check('T33c', 'After the last part, the story ends with a closing line', end.includes('Ende'));
    await p.fill('#input', 'Ja, sehr'); await p.click('#sendBtn'); await p.waitForTimeout(400);
    check('T33d', 'Then Lena chats freely about the story', log.calls.at(-1).systemInstruction.parts[0].text.includes('STORY TIME is over'));
    check('T33e', 'Story used one AI call per answer (7), none for the story text', log.calls.length - calls0 === 7, String(log.calls.length - calls0));
    await ctx.close();
    const r = await setup(b, { state: { ...USER, adv: true, level: 'A2' } });
    await open(r.p, 'tales'); await r.p.locator('#sheet .trow', { hasText: 'Rotkäppchen' }).click(); await r.p.waitForTimeout(400);
    check('T33f', 'A2 learners get the fuller A2 version', (await r.p.textContent('.msg.t .de-text')) === ST.A2[0][0]);
    await r.ctx.close();
  },
  async T34_shared_news(b){
    let r = await setup(b, { fb: true, server: { onboarded: true, key: 'x', prefsV2: true, updatedAt: 100 }, uid: 'u1' });
    await r.p.evaluate(() => localStorage.setItem('lena:coachSeen', '3')); await r.p.waitForTimeout(600);
    await open(r.p, 'news'); await r.p.waitForTimeout(1500);
    const n1 = r.log.calls.filter(c => (c.systemInstruction?.parts?.[0]?.text || '').startsWith('You rewrite news')).length;
    const shared = await r.p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('__fs_news_')));
    check('T34a', 'First person of the day rewrites the news and shares it', n1 === 1 && shared.length === 1, shared.join(','));
    const snapshot = await r.p.evaluate(k => localStorage.getItem(k), shared[0]);
    await r.ctx.close();
    r = await setup(b, { fb: true, server: { onboarded: true, key: 'x', prefsV2: true, updatedAt: 100 }, uid: 'u2' });
    await r.p.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('lena:coachSeen', '3'); }, [shared[0], snapshot]); await r.p.waitForTimeout(400);
    await open(r.p, 'news'); await r.p.waitForTimeout(1500);
    const n2 = r.log.calls.filter(c => (c.systemInstruction?.parts?.[0]?.text || '').startsWith('You rewrite news')).length;
    check('T34b', 'A friend opening the news later reuses it (no AI call)', n2 === 0 && (await r.p.locator('.nitem:not(.raw)').count()) >= 5);
    await r.ctx.close();
  },
  async T35_stable_prompt(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'chat'); await p.waitForTimeout(400);
    for (const t of ['Ich trinke Tee', 'Ja', 'Gut']) { await p.fill('#input', t); await p.click('#sendBtn'); await p.waitForTimeout(400); }
    const sys = log.calls.slice(-4).map(c => c.systemInstruction.parts[0].text);
    check('T35a', 'Lena\'s instructions stay identical from turn to turn (cacheable)', sys.every(x => x === sys[0]));
    check('T35b', 'Fixed rules come first, chat details last', sys[0].startsWith('You are Lena') && sys[0].lastIndexOf('THIS CHAT') > sys[0].indexOf('Reply with ONLY JSON'));
    await ctx.close();
  },
  async T36_widget_feed(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true, days: ['2026-01-01'] } });
    const got = await p.evaluate(() => new Promise(res => {
      const ch = new MessageChannel(), msgs = [];
      ch.port1.onmessage = e => msgs.push(JSON.parse(e.data));
      window.postMessage('hello', '*', []);
      window.postMessage('lena-widget', '*', [ch.port2]);
      setTimeout(() => res(msgs), 500);
    }));
    const m = got[0] || {};
    check('T36a', 'Widget channel: Lena sends hot/warm/cool/cold word counts and 20 words for the day', got.length === 1 && m.words && m.words.length === 20 && m.level && m.words.every(w => w.de && w.en) && typeof m.warm === 'number' && m.heat && ['hot','warm','cool','cold'].every(k => typeof m.heat[k] === 'number'), JSON.stringify(m).slice(0, 160));
    await open(p, 'chat'); await p.waitForTimeout(400);
    await p.fill('#input', 'Hallo'); await p.click('#sendBtn'); await p.waitForTimeout(2200);
    const all = await p.evaluate(() => new Promise(r => setTimeout(() => r(null), 10)));
    const got2 = await p.evaluate(() => JSON.parse(localStorage.getItem('lena:widgetWords')));
    check('T36b', 'Words of the day stay the same all day', got2 && JSON.stringify(got2.list) === JSON.stringify(m.words));
    await ctx.close();
  },
  async T37_widget_update(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true } });
    const n = await p.evaluate(async () => {
      const ch = new MessageChannel(), msgs = [];
      ch.port1.onmessage = e => msgs.push(JSON.parse(e.data));
      window.postMessage('lena-widget', '*', [ch.port2]);
      await new Promise(r => setTimeout(r, 300));
      document.getElementById('moreBtn').click(); document.getElementById('chatBtn1').click();
      await new Promise(r => setTimeout(r, 400));
      document.getElementById('input').value = 'Hallo'; document.getElementById('sendBtn').click();
      await new Promise(r => setTimeout(r, 2500));
      return msgs;
    });
    const last = n[n.length - 1] || {};
    check('T37', 'After practising, the widget gets an updated word count', n.length >= 2 && last.heat && last.day, n.length + ' msgs');
    await ctx.close();
  },
  async T38_widget_link_backup(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true }, query: '?app=android' });
    const seen = [];
    p.on('request', r => { if (!r.url().startsWith('http')) seen.push(r.url()); });
    p.on('requestfailed', r => { if (!r.url().startsWith('http')) seen.push(r.url()); });
    p.on('framenavigated', f => { if (!f.url().startsWith('http')) seen.push(f.url()); });
    await open(p, 'chat'); await p.waitForTimeout(400);
    await p.fill('#input', 'Hallo'); await p.click('#sendBtn'); await p.waitForTimeout(800);
    await p.click('#endBtn'); await p.waitForTimeout(800);
    const url = seen.find(u => u.startsWith('intent://sync?d=')) || '';
    let ok = false;
    if (url) { const d = url.split('d=')[1].split('#')[0].replace(/-/g, '+').replace(/_/g, '/'); const j = JSON.parse(Buffer.from(d, 'base64').toString('utf8')); ok = !!(j.heat && j.words.length === 20); }
    check('T38', 'Inside the Android app with no message channel, Finish hands widget data to the app by link', ok, (url || seen.join(',')).slice(0, 120));
    await ctx.close();
  },
  async T39_app_update(b){
    const V = JSON.stringify({ versionCode: 4, versionName: '1.3', url: 'https://example.test/lena-1.3.apk', notes: 'New things.' });
    const run = async (query, extra) => { const r = await setup(b, { state: { ...USER }, query }); await r.p.evaluate(v => localStorage.setItem('__appver', v), V); if (extra) await r.p.evaluate(extra); await r.p.reload(); await r.p.waitForTimeout(3200); return r; };
    let r = await run('?app=android');
    const card = await r.p.locator('.appupd').count();
    let href = '', steps = '';
    if (card) { await r.p.click('.appupd a'); await r.p.waitForTimeout(300); href = await r.p.getAttribute('#gDl', 'href'); steps = await r.p.textContent('.guide'); await r.p.click('#gClose'); }
    check('T39a', 'Android app 1.2 (no version passed) is offered the 1.3 update; Update opens a step-by-step guide with the download', card === 1 && href.endsWith('lena-1.3.apk') && /Download/.test(steps) && /Widgets/.test(steps), href + ' | ' + steps.replace(/\s+/g, ' ').slice(0, 100));
    const gone = await r.p.locator('.appupd').count();
    await r.p.reload(); await r.p.waitForTimeout(3200);
    check('T39b', '"Later" in the guide hides it and it stays hidden on the next open', gone === 0 && await r.p.locator('.appupd').count() === 0);
    await r.ctx.close();
    r = await run('?app=android&av=4');
    check('T39c', 'An up-to-date app is not asked', await r.p.locator('.appupd').count() === 0);
    await r.ctx.close();
    r = await run('');
    check('T39d', 'The website in a browser never shows the app update card', await r.p.locator('.appupd').count() === 0);
    await r.ctx.close();
  },
  async T40_version_shown(b){
    let r = await setup(b, { state: { ...USER }, query: '?app=android&av=4' });
    const home = await r.p.textContent('#ver1');
    await open(r.p, 'settings'); await r.p.waitForTimeout(300);
    const web = await r.p.textContent('#verWeb'), app = await r.p.textContent('#verApp'), btn = await r.p.isVisible('#appUpdBtn');
    check('T40a', 'Version shown on You and at the top of Settings, with the Android app version', /^v2\.\d+\.\d+ · app 1\.3$/.test(home) && /^Lena 2\./.test(web) && app === 'Android app 1.3' && btn, home + ' | ' + web + ' | ' + app);
    await r.p.evaluate(() => localStorage.setItem('__appver', JSON.stringify({ versionCode: 4, versionName: '1.3', url: 'x.apk' })));
    await r.p.click('#appUpdBtn'); await r.p.waitForTimeout(400);
    check('T40b', '"Check for app update" says when the app is up to date', /latest Lena app/.test(await r.p.textContent('#toast')));
    await r.ctx.close();
    r = await setup(b, { state: { ...USER } });
    check('T40c', 'In a browser only the web version shows', /^v2\.\d+\.\d+$/.test(await r.p.textContent('#ver1')));
    await r.ctx.close();
  },
  async T41_vocab_correction(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true, newPerRound: 0 } });
    await open(p, 'vocab'); await p.waitForTimeout(800);
    const w = await p.evaluate(() => document.querySelector('#vEn') && null);
    // wrong typed answer first, then the right one typed
    for (let i = 0; i < 5; i++) { await p.fill('#vType', 'Quatschwort'); await p.press('#vType', 'Enter'); await p.waitForTimeout(150); }
    const wasNo = (await p.getAttribute('#vRes', 'class')).includes('no');
    const target = (await p.textContent('#vRes b')).trim();
    const before = await p.evaluate(t => JSON.parse(localStorage.getItem('lena:stats') || '{}')[t.toLowerCase()] || {}, target);
    await p.fill('#vType', target); await p.click('#vCheck'); await p.waitForTimeout(300);
    const cls = await p.getAttribute('#vRes', 'class'), txt = await p.textContent('#vRes');
    const after = await p.evaluate(t => JSON.parse(localStorage.getItem('lena:stats') || '{}')[t.toLowerCase()] || {}, target);
    check('T41a', 'A wrong answer, then the right one typed, shows "Corrected"', wasNo && cls.includes('fixed') && /Corrected/.test(txt), cls + ' | ' + txt.slice(0, 40));
    check('T41b', 'The correction does not warm the word (no right-first-time count, last-used time unchanged)', (after.vo || 0) === (before.vo || 0) && after.vm === 1 && after.vf === 1 && after.t === before.t, JSON.stringify(after));
    await p.waitForTimeout(2400);
    const moved = (await p.textContent('#vProg')).startsWith('2');
    check('T41c', 'After the correction it moves on to the next word by itself', moved);
    // finish the round and check the summary
    for (let i = 0; i < 12; i++) { if (!(await p.isVisible('#vPlay'))) break; if (await p.isVisible('#vShow')) await p.click('#vShow'); if (await p.isVisible('#vNext')) await p.click('#vNext'); await p.waitForTimeout(100); }
    const sum = await p.textContent('#vDone');
    check('T41d', 'Round summary shows the corrected word separately', /1 corrected/.test(sum) && /corrected ✓/.test(sum), sum.slice(0, 80));
    await ctx.close();
  },
  async T42_vocab_warms(b){
    const { p, ctx } = await setup(b, { state: { ...USER, adv: true, newPerRound: 0 } });
    const r = await p.evaluate(() => { const k = 'zzztest'; const st = JSON.parse(localStorage.getItem('lena:stats') || '{}'); return null; });
    await open(p, 'vocab'); await p.waitForTimeout(800);
    await p.click('#vShow'); const target = (await p.textContent('#vRes b')).trim(); await p.click('#vNext');
    // find the same word later? simpler: answer the current word right first time and check its heat
    await p.click('#vShow'); const w2 = (await p.textContent('#vRes b')).trim(); await p.click('#vNext');
    const en = (await p.textContent('#vEn')).trim();
    const word = await p.evaluate(e => { const v = window.LENA_VOCAB.split('\n').map(l => l.split('|')).find(x => x[1] === e); return v ? v[0] : null; }, en);
    let level = null;
    if (word) { await p.fill('#vType', word); await p.click('#vCheck'); await p.waitForTimeout(200);
      level = await p.evaluate(w => { const st = JSON.parse(localStorage.getItem('lena:stats'))[w.toLowerCase()]; const pts = 8 * (st.vo || 0) - 5 * (st.vm || 0) + 12 * (st.c || 0) - 6 * (st.x || 0) - 3 * (st.k || 0); return Math.round(100 * (1 - Math.exp(-Math.max(0, pts) / 45))); }, word); }
    check('T42', 'One right-first-time drill answer warms a cold word up a step (to cool)', word === null || level >= 15, word + ' → ' + level);
    await ctx.close();
  },
  async T43_goal_ladder(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'words'); const g = await p.textContent('#goalBox2');
    check('T43a', 'Words shows the A1 goal with learned / started counts and the A1 → A2 → B1 steps', /Ziel A1/.test(g) && /of 5\d\d learned/.test(g) && /A2 · 1,1\d\d/.test(g) && /B1 · 2,400/.test(g), g.replace(/\s+/g, ' ').slice(0, 160));
    const before = await p.evaluate(() => JSON.parse(localStorage.getItem('lena:added') || '[]').length);
    await open(p, 'vocab'); await p.waitForTimeout(800);
    const prog = await p.textContent('#vProg');
    const first = { label: await p.textContent('#vLabel'), word: await p.textContent('#vWord'), mic: await p.isVisible('#vMic') };
    check('T43b', 'With 3 new words a round has 13 cards and starts by introducing a new word (no mic, "Got it")', prog === '1 / 13' && /Neues Wort/.test(first.label) && first.word.length > 1 && !first.mic && (await p.textContent('#vNext')) === 'Got it', prog + ' ' + JSON.stringify(first));
    const introW = first.word.replace(/^(der|die|das)/, '').trim();
    let asked = false, seen = 0;
    for (let i = 0; i < 13; i++) {
      if (!(await p.isVisible('#vPlay'))) break;
      const lbl = await p.textContent('#vLabel');
      if (/Neues Wort/.test(lbl)) { seen++; await p.click('#vNext'); await p.waitForTimeout(80); continue; }
      const en = (await p.textContent('#vEn')).trim();
      await p.click('#vShow'); const ans = (await p.textContent('#vRes b')).trim(); if (ans === introW) asked = true;
      await p.click('#vNext'); await p.waitForTimeout(80);
    }
    const after = await p.evaluate(() => JSON.parse(localStorage.getItem('lena:added') || '[]').length);
    const sum = await p.textContent('#vDone');
    check('T43c', 'Each new word is asked again later in the round', seen === 3 && asked);
    check('T43d', 'New words join My words, and the summary scores only the 10 questions and shows the goal', after - before === 3 && /of 10 richtig/.test(sum) && /3 new words added/.test(sum) && /Ziel A1/.test(sum), (after - before) + ' | ' + sum.slice(0, 120));
    await p.click('#vHome'); await open(p, 'settings'); await p.selectOption('#newPerRound', '0');
    await p.click('#backBtn'); await open(p, 'vocab'); await p.waitForTimeout(800);
    check('T43e', 'Setting new words to "None" gives a plain 10-word review', (await p.textContent('#vProg')) === '1 / 10' && !/Neues Wort/.test(await p.textContent('#vLabel')));
    check('T43f', 'No JS errors', log.errs.length === 0, log.errs.join(' | '));
    await ctx.close();
  },
  async T44_invites(b){
    const { p, ctx, log } = await setup(b, { fb: true, state: { ...USER, adv: true }, uid: 'adm1', email: 'admin@example.com' });
    await p.waitForTimeout(900);
    await open(p, 'settings'); await p.waitForTimeout(400);
    const boxShown = await p.isVisible('#inviteBox');
    await p.fill('#inviteInput', 'Friend.One@gmail.com'); await p.click('#inviteBtn'); await p.waitForTimeout(500);
    const row = await p.textContent('#inviteList'), toastT = await p.textContent('#toast');
    check('T44a', 'Admin can invite: the address is saved (lower-case) and listed with Email / Share / Remove and "message not sent yet"', boxShown && /friend\.one@gmail\.com/.test(row) && /message not sent yet/.test(row) && await p.locator('#inviteList [data-mail]').count() === 1 && /Tap Email/.test(toastT), row.replace(/\s+/g, ' ').slice(0, 140));
    const msg = await p.evaluate(() => { let url = ''; const o = Object.getOwnPropertyDescriptor(window, 'location'); return null; });
    // Share falls back to copying when there's no share sheet; both mark the invite as sent
    await p.evaluate(() => { navigator.share = async d => { window.__shared = d; }; });
    await p.click('#inviteList [data-share]'); await p.waitForTimeout(500);
    const shared = await p.evaluate(() => window.__shared);
    const row2 = await p.textContent('#inviteList');
    check('T44b', 'Share sends a ready-made invite (app link, Android app, sign in with that address, free key) and marks it sent', shared && /sauryamishra-hub\.github\.io\/lena\//.test(shared.text) && /lena\.apk/.test(shared.text) && /friend\.one@gmail\.com/.test(shared.text) && /aistudio/.test(shared.text) && /message sent/.test(row2), (shared ? shared.text.slice(0, 80) : 'none') + ' | ' + row2.replace(/\s+/g, ' ').slice(0, 100));
    check('T44c', 'No JS errors', log.errs.length === 0, log.errs.join(' | '));
    await ctx.close();
  },
  async T45_ach_backfill(b){
    const dk = o => { const d = new Date(); d.setDate(d.getDate() + o); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const { p, ctx, log } = await setup(b, { realAch: true, state: { ...USER, days: [dk(-3), dk(-2), dk(-1)], stats: { haus: { s: 3, c: 2, t: Date.now() }, 'entschuldigung': { s: 1, c: 1, t: Date.now() } } } });
    await p.waitForTimeout(1200);
    const ach = await p.evaluate(() => JSON.parse(localStorage['lena:ach'] || '{}'));
    const toastT = await p.textContent('#toast');
    check('T45a', 'First run unlocks earned achievements quietly (toast, no pop-up): Hallo, Erste Worte, 3-day streak', ach.hallo && ach.worte && ach.s3 && !ach.s3.broken && /unlocked/.test(toastT) && await p.locator('#achPop').isHidden(), Object.keys(ach).join(',') + ' | ' + toastT);
    await open(p, 'you'); check('T45b', 'You shows how many achievements you have', /^3 of 23$/.test(await p.textContent('#achN')), await p.textContent('#achN'));
    await open(p, 'ach'); await p.waitForTimeout(400);
    const on = await p.locator('#achList .acard.on').count(), lock = await p.locator('#achList .acard.lock').count();
    check('T45c', 'Erfolge page: 23 cards, 3 unlocked with "Achieved by", the rest locked with progress', await vis(p, 'ach') && on === 3 && on + lock === 23 && /Achieved by/.test(await p.textContent('#achList .acard.on')) && await p.locator('#achList .acard.lock .aprog').count() === 20, `on ${on} lock ${lock}`);
    await p.screenshot({ path: SHOTS + 'ach_page.png', fullPage: false });
    check('T45d', 'No sideways scrolling and no JS errors', (await overflow(p)) <= 0 && !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T46_ach_popup(b){
    const dk = o => { const d = new Date(); d.setDate(d.getDate() + o); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const { p, ctx, log } = await setup(b, { realAch: true, state: { ...USER, achInit: true, ach: { hallo: { at: 1 } }, counts: { voice: 0, stories: 0, newsDays: [-12, -11, -10, -9, -8, -7, -6, -5, -4].map(dk), vRounds: 0, perfect: 0 } } });
    await p.waitForTimeout(900);
    check('T46a', 'Nothing new earned → no pop-up on home', await p.locator('#achPop').isHidden());
    await open(p, 'news'); await p.waitForTimeout(1200);
    const shown = await p.locator('#achPop').isVisible();
    const txt = shown ? await p.textContent('#achPop') : '';
    await p.waitForTimeout(1500); await p.screenshot({ path: SHOTS + 'ach_pop.png' });
    check('T46b', 'Reading the news on a 10th day pops up the spinning Zeitungsleser card', shown && /Erfolg freigeschaltet/.test(txt) && /Zeitungsleser/.test(txt) && /Achieved by/.test(txt), txt.replace(/\s+/g, ' ').slice(0, 120));
    await p.click('#achGo'); await p.waitForTimeout(400);
    const ach = await p.evaluate(() => JSON.parse(localStorage['lena:ach'] || '{}'));
    check('T46c', 'Weiter closes it and you carry on in the news; the unlock is saved', await p.locator('#achPop').isHidden() && await vis(p, 'news') && ach.zeitung && ach.zeitung.at > 1000);
    await p.click('#backBtn'); await open(p, 'news'); await p.waitForTimeout(900);
    check('T46d', 'It only pops up once', await p.locator('#achPop').isHidden());
    check('T46e', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T47_ach_streak_broken_restored(b){
    const dk = o => { const d = new Date(); d.setDate(d.getDate() + o); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    let r = await setup(b, { realAch: true, state: { ...USER, achInit: true, ach: { hallo: { at: 1 }, s3: { at: Date.now() - 20 * 864e5 } }, days: [dk(-12), dk(-11), dk(-10)] } });
    await r.p.waitForTimeout(900);
    const ach = await r.p.evaluate(() => JSON.parse(localStorage['lena:ach'] || '{}'));
    await open(r.p, 'ach'); await r.p.waitForTimeout(400);
    const card = r.p.locator('#achList .acard[data-id="s3"]');
    check('T47a', 'A broken streak keeps its card, greyed out with crack lines and how to restore it', ach.s3 && ach.s3.broken && /broken/.test(await card.getAttribute('class')) && await card.locator('svg.crack').count() === 1 && /Broken — practise 3 more days/.test(await card.textContent()), await card.textContent());
    await card.scrollIntoViewIfNeeded(); await r.p.screenshot({ path: SHOTS + 'ach_broken.png' });
    check('T47b', 'No pop-up for a break', await r.p.locator('#achPop').isHidden());
    await r.ctx.close();
    // Practised the day before yesterday and yesterday; today's chat makes 3 again → restored.
    r = await setup(b, { realAch: true, state: { ...USER, achInit: true, ach: { hallo: { at: 1 }, s3: { at: 5, broken: 6 } }, days: [dk(-2), dk(-1)] } });
    await r.p.waitForTimeout(900);
    await open(r.p, 'chat'); await r.p.waitForTimeout(1500);
    const txt = await r.p.locator('#achPop').isVisible() ? await r.p.textContent('#achPop') : '';
    check('T47c', 'Reaching the streak again restores the same card with a "Wieder da!" pop-up during the chat', /Wieder da/.test(txt) && /Dranbleiben/.test(txt) && await vis(r.p, 'chat'), txt.replace(/\s+/g, ' ').slice(0, 100));
    await r.p.click('#achGo'); await r.p.waitForTimeout(300);
    const a2 = await r.p.evaluate(() => JSON.parse(localStorage['lena:ach'] || '{}'));
    check('T47d', 'Restored card keeps its first date and is no longer broken', a2.s3.at === 5 && !a2.s3.broken && await vis(r.p, 'chat'), JSON.stringify(a2.s3));
    check('T47e', 'No JS errors', !r.log.errs.length, r.log.errs.join(' | '));
    await r.ctx.close();
  },
  async T48_streak_freeze(b){
    const dk = o => { const d = new Date(); d.setDate(d.getDate() + o); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const run = async (days) => { const { p, ctx } = await setup(b, { state: { ...USER, adv: true, days: days.map(dk) } }); await p.waitForTimeout(500); await open(p, 'you'); const n = ((await p.textContent('#yStreak')).match(/(\d+) days? in a row/) || [0, '0'])[1]; await open(p, 'ach'); await p.waitForTimeout(300); const lead = await p.textContent('#achLead'); await ctx.close(); return { n, lead }; };
    const a = await run([-4, -3, -2]);
    check('T48a', 'One missed day (yesterday) is a freeze day: the streak stays at 3 and Erfolge says so', a.n === '3' && /freeze day, so practise today/.test(a.lead), a.n + ' | ' + a.lead);
    const c = await run([-5, -4, -3]);
    check('T48b', 'Two missed days in a row end the streak', c.n === '0', c.n);
    const d = await run([-6, -5, -3, -2, -1, 0]);
    check('T48c', 'A single gap in the middle is bridged (6 practice days count)', d.n === '6', d.n);
  },
  async T49_vocab_tries(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true, newPerRound: 0, days: [] } });
    await open(p, 'vocab'); await p.waitForTimeout(800);
    const days = await p.evaluate(() => JSON.parse(localStorage['lena:days'] || '[]'));
    const td = await p.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    check('T49a', 'Starting a Vokabeln round counts today for the streak', days.includes(td), days.join(','));
    // find the German for the first card from the app's own data
    const target = await p.evaluate(() => { const en = document.querySelector('#vEn').textContent.trim(); const all = JSON.parse(localStorage['lena:en'] || '{}'); const v = (window.LENA_VOCAB || '').split('\n').map(l => l.split('|')).find(x => x[1] === en); return v ? v[0] : Object.keys(all).find(k => all[k] === en) || null; });
    if (!target || target.length < 4) { check('T49b', 'Close answer feedback (skipped: short word)', true); await ctx.close(); return; }
    const near = target.slice(0, -2) + 'xq';
    await p.fill('#vType', near); await p.click('#vCheck'); await p.waitForTimeout(200);
    const t1 = await p.textContent('#vRes'), c1 = await p.getAttribute('#vRes', 'class');
    check('T49b', 'An answer that is nearly right says it is close, keeps the answer hidden and counts tries', /close/i.test(t1) && /4 tries left/.test(t1) && !t1.includes(target) && c1.includes('near'), t1);
    for (let i = 0; i < 2; i++) { await p.fill('#vType', 'qqqqq'); await p.click('#vCheck'); }
    const t3 = await p.textContent('#vRes .vhint').catch(() => '');
    check('T49c', 'After the 3rd miss a letter hint appears (first letter, then blanks)', t3.startsWith(target[0]) && t3.includes('_'), t3);
    await p.fill('#vType', target); await p.click('#vCheck'); await p.waitForTimeout(200);
    const t4 = await p.textContent('#vRes'), st = await p.evaluate(w => JSON.parse(localStorage['lena:stats'])[w.toLowerCase()], target);
    check('T49d', 'Right on the 4th try: "Richtig! On the 4th try", warms a little (vo 0.4, no miss)', /Richtig/.test(t4) && /4th try/.test(t4) && Math.abs((st.vo || 0) - 0.4) < 1e-9 && !st.vm, t4 + ' ' + JSON.stringify(st));
    check('T49e', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T50_time_and_mic(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true, newPerRound: 0, time: { total: 3600, days: {} } } });
    await p.keyboard.press('Shift'); await p.waitForTimeout(5300); await p.keyboard.press('Shift'); await p.waitForTimeout(5300);
    await open(p, 'you'); await p.waitForTimeout(300);
    const line = await p.innerText('#you .wk'), t = await p.evaluate(() => JSON.parse(localStorage['lena:time']));
    check('T50a', 'Time on the app is counted (10 s steps while active) and shown: today, last 7 days, total', t.total >= 3610 && Object.values(t.days)[0] >= 10 && /in the last 7 days/.test(line) && /today, 1 h in all/.test(line), line + ' ' + JSON.stringify(t));
    check('T50b', 'You shows a bar for each of the last 7 days', (await p.locator('#yBars div').count()) === 7);
    await open(p, 'vocab'); await p.waitForTimeout(800);
    await p.click('#vMic'); await p.waitForTimeout(100);
    const live = await p.evaluate(() => ({ orb: document.querySelector('#vMic').classList.contains('listening'), ph: document.querySelector('#vPhase').classList.contains('live'), bg: getComputedStyle(document.querySelector('#vMic')).backgroundColor }));
    await p.screenshot({ path: SHOTS + 'mic_on.png' });
    check('T50c', 'Mic on is unmistakable: red button with ring and a red "Ich höre zu…" label with a dot', live.orb && live.ph && /216, 52, 60|229, 72, 77/.test(live.bg), JSON.stringify(live));
    check('T50d', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T51_vocab_native_audio(b){
    const R = {"hello":"hallo","bye":"tschüss","thank you":"danke","please":"bitte","yes":"ja","no":"nein","I":"ich","you (one friend)":"du","we":"wir","is":"ist","am":"bin","are (you)":"bist","and":"und","or":"oder","good":"gut","very":"sehr","not":"nicht","what":"was","where":"wo","how":"wie","today":"heute","water":"Wasser","coffee":"Kaffee","tea":"Tee","to eat":"essen","to drink":"trinken","to go":"gehen","to have":"haben","name":"Name","excuse me":"Entschuldigung"};
    const native = Object.fromEntries(Object.values(R).map(w => ['De-' + w + '.ogg', w]).map(([f, w]) => [w, f]));
    const { p, ctx, log } = await setup(b, { native, state: { ...USER, adv: true, newPerRound: 0 } });
    await p.evaluate(() => { window.__played = []; window.Audio = class { constructor(s){ this.src = s; } play(){ window.__played.push(this.src); setTimeout(() => this.onended && this.onended(), 300); return Promise.resolve(); } pause(){} }; });
    await open(p, 'vocab'); await p.waitForTimeout(900);
    const off = await p.evaluate(() => ({ dis: document.querySelector('#vSay').disabled, vis: !!document.querySelector('#vSay').offsetParent }));
    check('T51a', 'Speaker button is shown but greyed out before you answer', off.vis && off.dis, JSON.stringify(off));
    let en = (await p.textContent('#vEn')).trim(), n = 0;
    while (!R[en] && n++ < 9) { await p.click('#vShow'); await p.waitForTimeout(300); await p.click('#vNext'); await p.waitForTimeout(300); en = (await p.textContent('#vEn')).trim(); }
    const w = R[en];
    await p.fill('#vType', 'zzzz'); await p.click('#vCheck'); await p.waitForTimeout(200);
    check('T51b', 'Still greyed out after a wrong try (answer not shown yet)', await p.evaluate(() => document.querySelector('#vSay').disabled));
    await p.evaluate(() => window.__played = []);
    await p.fill('#vType', w); await p.click('#vCheck'); await p.waitForTimeout(500);
    const st = await p.evaluate(() => ({ dis: document.querySelector('#vSay').disabled, label: document.querySelector('#vSayT').textContent, played: window.__played.slice() }));
    check('T51c', 'Right answer: button turns on, says "Native speaker · Wiktionary" and the native recording plays', !st.dis && /Native speaker/.test(st.label) && st.played.some(u => u.includes('De-' + w + '.ogg')), JSON.stringify(st));
    await p.click('#vSay'); await p.waitForTimeout(2500);
    const stay = await p.evaluate(() => ({ prog: document.querySelector('#vProg').textContent, next: !document.querySelector('#vNext').hidden, n: window.__played.length }));
    check('T51d', 'Tapping it plays again and keeps you on the word (Next to move on)', stay.n >= 2 && stay.next && /^\d+ \//.test(stay.prog) && await p.evaluate(() => /Richtig/.test(document.querySelector('#vRes').textContent)), JSON.stringify(stay));
    await p.screenshot({ path: SHOTS + 'vocab_native.png' });
    check('T51e', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T52_vocab_no_recording(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true, newPerRound: 0 } });
    await open(p, 'vocab'); await p.waitForTimeout(900);
    await p.click('#vShow'); await p.waitForTimeout(600);
    const st = await p.evaluate(() => ({ dis: document.querySelector('#vSay').disabled, label: document.querySelector('#vSayT').textContent }));
    check('T52', 'Answer revealed with no recording available: button on, falls back to the phone voice', !st.dis && /phone voice/.test(st.label) && !log.errs.length, JSON.stringify(st) + log.errs.join('|'));
    await ctx.close();
  },
  async T53_news_word_sheet(b){
    const { p, ctx, log } = await setup(b, { native: { gingen: null, gehen: 'De-gehen.ogg' }, state: { key: 'x', onboarded: true, coachSeen: 3, sessions: 2 } });
    await p.evaluate(() => { window.__said = []; speechSynthesis.speak = u => { window.__said.push(u.text); }; window.__played = []; window.Audio = class { constructor(s){ this.src = s; } play(){ window.__played.push(this.src); setTimeout(() => this.onended && this.onended(), 200); return Promise.resolve(); } pause(){} }; });
    await open(p, 'news'); await p.waitForTimeout(2500);
    const w = p.locator('#newsBody .nbody .wd', { hasText: 'gingen' }).first();
    await w.click(); await p.waitForTimeout(900);
    const st = await p.evaluate(() => ({ open: !document.querySelector('#wSheet').hidden, txt: document.querySelector('#wSheet').textContent, said: window.__said.slice(), played: window.__played.slice() }));
    check('T53a', 'Tapping a news word opens a word card with the word, its base form and meaning', st.open && /gingen/.test(st.txt) && /from gehen/.test(st.txt) && /to go/.test(st.txt), st.txt.replace(/\s+/g, ' ').slice(0, 120));
    check('T53b', 'The word is said aloud straight away (phone voice when there is no recording)', st.said.includes('gingen'), JSON.stringify(st.said));
    await p.screenshot({ path: SHOTS + 'news_sheet.png' });
    await p.click('#wsSayBase'); await p.waitForTimeout(600);
    check('T53c', '"Say gehen" plays the native recording of the base form', (await p.evaluate(() => window.__played)).some(u => /De-gehen\.ogg/.test(u)));
    await p.locator('#newsBody .nbody .wd', { hasText: 'Regierung' }).first().click(); await p.waitForTimeout(500);
    const hasAdd = await p.locator('#wsAdd').count();
    if (hasAdd) await p.click('#wsAdd'); await p.waitForTimeout(200);
    const added = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]'));
    check('T53d', '"+ My words" adds the word (Regierung) with its meaning', hasAdd && added.includes('Regierung') && /Added to My words/.test(await p.textContent('#wSheet')), added.slice(-3).join(','));
    await p.click('#newsBody .nsec'); await p.waitForTimeout(200);
    check('T53e', 'Tapping elsewhere closes the card; no JS errors', await p.locator('#wSheet').isHidden() && !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T54_voice_recovers(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER } });
    await p.evaluate(() => { window.__ttsStuck = 1; });   // the phone's speech drops the first line silently
    await open(p, 'chat'); await p.waitForTimeout(3500);
    const said = await p.evaluate(() => window.__said.filter(t => t.trim()));
    const ph = await p.isEnabled('#sendBtn');
    check('T54a', 'If the phone drops Lena\'s line, it is retried and spoken, and the chat carries on', said.length >= 2 && said[0] === said[1] && ph, JSON.stringify(said).slice(0, 120) + ' | ' + ph);
    await p.locator('.msg.t [data-a="play"]').first().click(); await p.waitForTimeout(400);
    const said2 = await p.evaluate(() => window.__said.filter(t => t.trim()).length);
    check('T54b', 'Play speaks the line again normally', said2 === said.length + 1, said.length + ' → ' + said2);
    check('T54c', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T55_widget_after_signin(b){
    const { p, ctx, log } = await setup(b, { fb: true, query: '?app=android&av=4', uid: 'u1', email: 'x@gmail.com', state: { key: 'x', onboarded: true, coachSeen: 3 }, server: { key: 'x', onboarded: true, coachSeen: 3, added: ['Apfel', 'Banane', 'Haus'], stats: { apfel: { c: 3, s: 3, t: Date.now() } }, updatedAt: Date.now() + 1e6 } });
    await p.waitForTimeout(400);
    // the Android app opens its channel; then check what the widget is sent after the account loads
    const got = await p.evaluate(async () => { const msgs = []; const ch = new MessageChannel(); ch.port2.onmessage = e => msgs.push(JSON.parse(e.data)); window.postMessage('lena-widget', '*', [ch.port1]); await new Promise(r => setTimeout(r, 2500)); return msgs; });
    const last = got[got.length - 1] || {};
    await open(p, 'words'); const shown = await p.evaluate(() => [...document.querySelectorAll('#wordList .w.warm, #wordList .w.hot')].length);
    check('T55', 'The widget is sent the signed-in account\'s word counts (same as the app shows)', got.length >= 1 && last.total >= 3 && last.warm === (last.heat.warm + last.heat.hot) && last.warm === shown, JSON.stringify({ n: got.length, total: last.total, warm: last.warm, shown }));
    await ctx.close();
  },
  async T56_voice_fallback_ai(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER } });
    await p.evaluate(() => { window.__ttsStuck = 999; });   // the phone's speech never speaks
    await open(p, 'chat'); await p.waitForTimeout(7000);
    const st1 = { phase: await p.isEnabled('#sendBtn') };
    check('T56a', 'Phone speech failing: Lena tries the chosen voice, then no set voice, then speaks with her AI voice — and the chat carries on', (log.tts || 0) >= 1 && st1.phase, `tts ${log.tts} | ${st1.phase}`);
    const t1 = log.tts;
    await p.locator('.msg.t [data-a="play"]').first().click(); await p.waitForTimeout(1500);
    check('T56b', 'Play again reuses the saved AI clip (no new request)', log.tts === t1, `${t1} → ${log.tts}`);
    check('T56c', 'A toast says the AI voice took over', /AI voice/.test(await p.textContent('#toast')));
    check('T56d', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T57_voice_check(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'settings'); await p.waitForTimeout(300);
    await p.click('#voiceCheck'); await p.waitForTimeout(9000);
    const out = await p.textContent('#voiceCheckOut');
    check('T57a', 'Voice check lists the voices and runs tests A–D with their results', /Voices: \d+ in total, \d+ German/.test(out) && /Test A/.test(out) && /Test B/.test(out) && /Test C/.test(out) && /Test D \(Lena's AI voice.*played/.test(out), out.replace(/\n/g, ' | ').slice(0, 300));
    await p.selectOption('#voiceOut', 'ai'); await p.waitForTimeout(100);
    const t0 = log.tts || 0; await p.click('#voiceTest'); await p.waitForTimeout(2500);
    check('T57b', 'Choosing "Lena\'s AI voice" makes Test voice use it', (log.tts || 0) > t0, `${t0} → ${log.tts}`);
    await p.screenshot({ path: SHOTS + 'voice_check.png', fullPage: false });
    check('T57c', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T58_widget_cloud(b){
    const WT = 'abcdefghijklmnopqrstuvwx12';
    const { p, ctx, log } = await setup(b, { fb: true, query: '?app=android&av=5&wt=' + WT, uid: 'u1', email: 'x@gmail.com', state: { key: 'x', onboarded: true, coachSeen: 3, achInit: true }, server: { key: 'x', onboarded: true, coachSeen: 3, adv: true, added: ['Apfel', 'Banane', 'Haus'], stats: { apfel: { c: 3, s: 3, t: Date.now() } }, updatedAt: Date.now() + 1e6, widgetTokens: ['OTHERPHONEtoken1234567890'] } });
    await p.waitForTimeout(4500);
    const st = await p.evaluate(wt => ({ w: JSON.parse(localStorage.getItem('__fs_widgets_' + wt) || 'null'), other: JSON.parse(localStorage.getItem('__fs_widgets_OTHERPHONEtoken1234567890') || 'null'), acct: JSON.parse(localStorage.getItem('__server_u1') || '{}').widgetTokens }), WT);
    const j = st.w && JSON.parse(st.w.json);
    check('T58a', 'With a widget code from the app, Lena saves the widget data (counts + 20 words) under that code, for this phone and the account\'s other phones', j && j.heat && j.words.length === 20 && j.total >= 3 && st.w.uid === 'u1' && st.other && (st.acct || []).includes(WT) && (st.acct || []).includes('OTHERPHONEtoken1234567890'), JSON.stringify({ total: j && j.total, acct: st.acct }));
    const at1 = st.w && st.w.at;
    for (let i = 0; i < 6 && await p.locator('#achPop').isVisible(); i++) { await p.click('#achGo'); await p.waitForTimeout(400); }
    await open(p, 'words'); await p.waitForTimeout(300); await p.fill('#addInput', 'Kartoffel, Zwiebel'); await p.click('#addBtn'); await p.waitForTimeout(5000);
    const j2 = await p.evaluate(wt => JSON.parse(JSON.parse(localStorage.getItem('__fs_widgets_' + wt)).json), WT);
    check('T58b', 'New progress updates the widget data by itself (no Finish needed)', j2.total === j.total + 2, `${j && j.total} → ${j2.total}`);
    check('T58c', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T59_get_app_guide(b){
    const UA = 'Mozilla/5.0 (Linux; Android 15; CPH2691) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';
    let r = await setup(b, { ua: UA, state: { ...USER } });
    await r.p.waitForTimeout(3200);
    const card = await r.p.locator('.appupd').count();
    if (card) { await r.p.click('.appupd a'); await r.p.waitForTimeout(300); }
    const g = card ? await r.p.textContent('.guide') : '', href = card ? await r.p.getAttribute('#gDl', 'href') : '';
    await r.p.screenshot({ path: SHOTS + 'get_app_guide.png' });
    check('T59a', 'Lena in Chrome on an Android phone offers the app, with a guide (download, install, open, widgets, remove the Chrome shortcut)', card === 1 && /Get the Lena app/.test(g) && /remove the old Lena shortcut/.test(g) && href.endsWith('lena.apk'), g.replace(/\s+/g, ' ').slice(0, 120));
    if (card) await r.p.click('#gNever');
    await r.p.reload(); await r.p.waitForTimeout(3200);
    check('T59b', '"I already have the app" stops the offer', await r.p.locator('.appupd').count() === 0);
    await r.ctx.close();
  },
  async T60_labs(b){
    // Admin: Settings has Labs (beta) with the scene and the voice call test, opening inside Lena
    let r = await setup(b, { fb: true, state: { ...USER, adv: true }, uid: 'adm1', email: 'admin@example.com' });
    await r.p.waitForTimeout(900); await open(r.p, 'settings'); await r.p.waitForTimeout(400);
    const shown = await r.p.isVisible('#labsBox'), hrefs = [await r.p.getAttribute('#labScene', 'href'), await r.p.getAttribute('#labVoice', 'href'), await r.p.getAttribute('#labRig', 'href'), await r.p.getAttribute('#labCompare', 'href')];
    const targets = await r.p.evaluate(() => [...document.querySelectorAll('#labsBox a')].map(a => a.target || ''));
    await r.p.locator('#labsBox').scrollIntoViewIfNeeded(); await r.p.screenshot({ path: SHOTS + 'labs.png' });
    check('T60a', 'Admin sees Labs (beta) in Settings with the scene, the voice call test, the rig test and the compare page', shown && hrefs[0] === 'labs/scene.html' && hrefs[1] === 'labs/voice-test.html' && hrefs[2] === 'labs/rig-preview.html' && hrefs[3] === 'labs/rig-compare.html', JSON.stringify(hrefs));
    check('T60b', 'Labs open inside Lena (same tab, so the Android app keeps them in the app)', targets.every(t => t === ''));
    check('T60c', 'No sideways scrolling with Labs shown', await overflow(r.p) <= 0);
    check('T60d', 'No JS errors', r.log.errs.length === 0, r.log.errs.join(' | '));
    await r.ctx.close();
    // Anyone else: no Labs
    r = await setup(b, { fb: true, state: { ...USER, adv: true }, uid: 'u7', email: 'friend@example.com' });
    await r.p.waitForTimeout(900); await open(r.p, 'settings'); await r.p.waitForTimeout(400);
    check('T60e', 'Friends (not admin) do not see Labs', !(await r.p.isVisible('#labsBox')));
    await r.ctx.close();
  },
  async T61_duolingo_words(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true } });
    await open(p, 'words'); await p.waitForTimeout(400);
    // Duolingo's Words list shows the newest first: pasting it keeps the learning order oldest → newest
    await p.click('#duoFix summary'); await p.fill('#duoIn', 'Brot - bread\nder Käse, cheese\nWasser\tw ater'); await p.click('#duoAdd'); await p.waitForTimeout(300);
    let duo = await p.evaluate(() => JSON.parse(localStorage['lena:duo']));
    check('T61a', 'Pasted Duolingo words are kept in learning order (newest-first list reversed, articles dropped)', duo.list.map(x => x.w).join(',') === 'Wasser,Käse,Brot', JSON.stringify(duo.list.map(x => x.w)));
    await p.fill('#duoIn', 'Milch\nBrot'); await p.click('#duoAdd'); await p.waitForTimeout(300);
    duo = await p.evaluate(() => JSON.parse(localStorage['lena:duo']));
    const added = await p.evaluate(() => JSON.parse(localStorage['lena:added'] || '[]'));
    check('T61b', 'A later import adds only new words, at the end; words join My words with their meaning', duo.list.map(x => x.w).join(',') === 'Wasser,Käse,Brot,Milch' && ['Brot', 'Käse', 'Milch'].every(w => added.includes(w)));
    check('T61c', 'Without the course list, the Words screen shows the imported Duolingo words, newest first', /4 Duolingo words/.test(await p.textContent('#duoSum')) && /Milch, Brot/.test(await p.textContent('#duoSum')) && await p.isVisible('#duoLoad'));
    // Main input: section + unit, using the course list loaded from a file
    await p.setInputFiles('#duoCourseFile', __dirname + '/fixtures/duo-course.json'); await p.waitForTimeout(300);
    await p.fill('#duoSec', '1'); await p.fill('#duoUnitN', '3'); await p.click('#duoSet'); await p.waitForTimeout(300);
    let ad = await p.evaluate(() => JSON.parse(localStorage['lena:added']));
    check('T61k', 'Section 1, Unit 3 → the words of course units 1–3 join your words (names left out), with the unit title shown', ['Wort1', 'Ding2', 'Wort3'].every(w => ad.includes(w)) && !ad.includes('Wort4') && !ad.includes('Anna') && /Fake unit 3/.test(await p.textContent('#duoSum')) && !(await p.isVisible('#duoLoad')));
    await p.fill('#duoSec', '2'); await p.fill('#duoUnitN', '2'); await p.click('#duoSet'); await p.waitForTimeout(300);
    check('T61l', 'Section 2 starts at course unit 10 by default (Section 2, Unit 2 → unit 11)', /Fake unit 11/.test(await p.textContent('#duoSum')));
    await p.selectOption('#duoPick', '8'); await p.waitForTimeout(300);
    ad = await p.evaluate(() => JSON.parse(localStorage['lena:added']));
    let dd = await p.evaluate(() => JSON.parse(localStorage['lena:duo']));
    check('T61m', 'Picking the right title moves the section start; words beyond it come off again', dd.starts['2'] === 7 && dd.at === 8 && ad.includes('Wort8') && !ad.includes('Wort9') && !ad.includes('Wort11'), JSON.stringify(dd.starts));
    await p.fill('#duoSec', '1'); await p.fill('#duoUnitN', '3'); await p.click('#duoSet'); await p.waitForTimeout(300);
    await p.setInputFiles('#duoFile', [__dirname + '/.build/app/icon-192.png', __dirname + '/.build/app/icon-192.png']); await p.waitForTimeout(1200);
    check('T61d', 'Several Duolingo screenshots are read into one tick-list (duplicates once)', (await p.locator('#duoOut input[type=checkbox]').count()) === 3);
    await p.click('#duoShotAdd'); await p.waitForTimeout(200);
    duo = await p.evaluate(() => JSON.parse(localStorage['lena:duo']));
    check('T61e', 'Screenshot words join the Duolingo sequence', duo.list.length === 7);
    // The chat gets the word brief
    await open(p, 'chat'); await p.waitForTimeout(400);
    await p.fill('#input', 'Ich bin tired'); await p.click('#sendBtn'); await p.waitForTimeout(600);
    const sys = log.calls.at(-1).systemInstruction.parts[0].text;
    check('T61f', 'Lena\'s chat instructions have the word rules, Duolingo unit, fresh Duolingo words (newest first), weak words and next words', ['WORD CHOICE', 'FRESH FROM DUOLINGO', 'WEAK WORDS', 'GOOD NEXT NEW WORDS', 'Section 1, Unit 3: Fake unit 3', 'taught_words'].every(k => sys.includes(k)) && /FRESH FROM DUOLINGO \(newest first\): [^\n]*Ding3/.test(sys), sys.split('\n').filter(l => /DUOLINGO/.test(l)).join(' / '));
    const st = await p.evaluate(() => [JSON.parse(localStorage['lena:added']).includes('müde'), JSON.parse(localStorage['lena:stats'])['müde']]);
    check('T61g', 'A German word Lena gives for your English word is saved as a new, weak word', st[0] && st[1] && st[1].c === 0 && st[1].k >= 1 && /müde/.test(await p.textContent('#toast')));
    // The call reads the brief; words said in a call are counted when the app opens again
    const brief = await p.evaluate(() => JSON.parse(localStorage['lena:brief']));
    check('T61h', 'The app saves the word brief for the video call', brief.duo > 0 && /Fake unit 3/.test(brief.unit) && brief.duoKnown.length > 0 && brief.duoKnown.every(w => brief.known.some(k => k.toLowerCase() === w.toLowerCase())) && /FRESH FROM DUOLINGO/.test(brief.text) && /WORD CHOICE/.test(brief.rules));
    await p.evaluate(() => localStorage.setItem('lena:callWords', JSON.stringify([{ text: 'Ich trinke Milch und esse Brot', wrong: ['Brot'], taught: [{ de: 'Löffel', en: 'spoon' }] }])));
    await p.reload(); await p.waitForTimeout(900);
    const after = await p.evaluate(() => [JSON.parse(localStorage['lena:stats']), JSON.parse(localStorage['lena:callWords']), JSON.parse(localStorage['lena:added'])]);
    check('T61i', 'Words from a call count for you (right and wrong), taught words are saved, the queue is emptied', after[0].milch.s === 1 && after[0].milch.c === 1 && after[0].brot.x === 1 && after[0].trinken && after[0].trinken.s >= 1 && after[2].includes('Löffel') && after[1].length === 0, JSON.stringify([after[0].milch, after[0].brot, after[0].trinken]));
    check('T61j', 'No JS errors', log.errs.length === 0, log.errs.join(' | '));
    await ctx.close();
  },
  async T62_call_in_app(b){
    const { p, ctx, log } = await setup(b, { state: { ...USER, adv: true, level: 'A2' } });
    await p.route('**/labs/voice-test.html*', r => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>call</title><p>call page</p>' }));
    await p.waitForTimeout(300);
    await open(p, 'chat'); await p.waitForTimeout(200); await p.click('#backBtn'); await p.waitForTimeout(200);
    const [nav] = await Promise.all([p.waitForURL(/voice-test\.html/, { timeout: 4000 }).then(() => p.url()).catch(() => ''), p.click('#goBtn')]);
    check('T62a', 'The Call button opens the video call', /labs\/voice-test\.html\?call=1$/.test(nav), nav);
    await p.goBack(); await p.waitForTimeout(700);
    const [nav2] = await Promise.all([p.waitForURL(/voice-test\.html/, { timeout: 4000 }).then(() => p.url()).catch(() => ''), (async () => { await open(p, 'topics'); await p.fill('#topicInput', 'Cricket'); await p.click('#topicBtn'); await p.click('#goBtn'); })()]);
    check('T62g', 'Naming a topic starts the video call on that topic', /voice-test\.html\?call=1&topic=Cricket$/.test(nav2), nav2);
    await p.goBack(); await p.waitForTimeout(700);
    const before = await p.evaluate(() => [JSON.parse(localStorage['lena:sessions']), JSON.parse(localStorage['lena:days'] || '[]').length, JSON.parse(localStorage['lena:time'] || '{"total":0}').total]);
    await p.evaluate(() => localStorage.setItem('lena:callWords', JSON.stringify([{ text: 'Ich trinke Tee', fixes: [{ you: 'Ich habe gegangen', better: 'Ich bin gegangen.', why: 'gehen takes sein' }] }, { call: { sec: 300, turns: 4 }, at: Date.now() }])));
    await p.reload(); await p.waitForTimeout(900);
    const after = await p.evaluate(() => [JSON.parse(localStorage['lena:sessions']), JSON.parse(localStorage['lena:days']), JSON.parse(localStorage['lena:time']).total, JSON.parse(localStorage['lena:mistakes'])[0]]);
    const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    check('T62b', 'A call counts as a chat, a practice day and time with Lena', after[0] === before[0] + 1 && after[1].includes(day) && after[2] >= before[2] + 300, JSON.stringify([before, after.slice(0, 3)]));
    check('T62c', 'Mistakes Lena noticed in the call join your mistakes list', after[3] && after[3].better === 'Ich bin gegangen.');
    await p.evaluate(() => { localStorage.setItem('lena:adv', 'false'); }); await p.reload(); await p.waitForTimeout(700);
    const [nav3] = await Promise.all([p.waitForURL(/voice-test\.html/, { timeout: 4000 }).then(() => p.url()).catch(() => ''), p.click('#goBtn')]);
    check('T62d', 'Someone who never used Advanced gets the same home: the button opens the video call, with no topic left over', /voice-test\.html\?call=1$/.test(nav3), nav3);
    await p.goBack(); await p.waitForTimeout(700);
        await open(p, 'words'); await p.waitForTimeout(300);
    check('T62i', 'Words opens your words', await p.isVisible('#words'));
    check('T62e', 'No sideways scrolling on the simple home', await overflow(p) <= 0);
    check('T62f', 'No JS errors', log.errs.length === 0, log.errs.join(' | '));
    await ctx.close();
  },
  async T63_two_devices(b){
    const now = Date.now(), server = { ...USER, prefsV2: true, theme: 'light', added: ['Apfel', 'Tee'], sessions: 7, days: ['2026-01-05'], mistakes: [], stats: { tee: { s: 3, c: 3, x: 0, l: 0, vo: 0, vm: 0, k: 0, t: now - 9e6 } }, updatedAt: now - 9e6 };
    const { p, ctx, log } = await setup(b, { fb: true, uid: 'u1', state: { ...server, uid: 'u1' }, server });
    await p.waitForTimeout(1500);
    const srv = () => p.evaluate(() => JSON.parse(localStorage.__server_u1)), loc = k => p.evaluate(k => JSON.parse(localStorage['lena:' + k] || 'null'), k);
    // Another device practises while this one stays open
    const other = fn => p.evaluate(f => { const d = JSON.parse(localStorage.__server_u1); new Function('d', f)(d); d.updatedAt = Date.now(); localStorage.__server_u1 = JSON.stringify(d); }, fn);
    await other(`d.added.push('Zug', 'Bahnhof'); d.sessions += 2; d.days.push('2026-01-07'); d.mistakes = [{ you: 'a', better: 'b', why: '', at: '2026-01-07' }]; d.stats.tee.c += 2; d.stats.tee.s += 2; d.level = 'A2';`);
    await open(p, 'settings'); await p.click('#themeSeg [data-theme="dark"]'); await p.waitForTimeout(1700);
    let d = await srv();
    check('T63a', 'A device left open changes only its theme: the other device\'s words, chats, days and mistakes stay', d.theme === 'dark' && d.added.includes('Zug') && d.added.includes('Bahnhof') && d.sessions === 9 && d.days.includes('2026-01-07') && d.mistakes.length === 1 && d.stats.tee.c === 5 && d.level === 'A2', JSON.stringify([d.theme, d.added, d.sessions, d.days, d.mistakes.length, d.stats.tee, d.level]));
    check('T63b', '…and this device picks them up too', (await loc('sessions')) === 9 && (await loc('added')).includes('Zug') && (await loc('level')) === 'A2');
    // Both practise at the same time: everything counts, once
    await p.click('#backBtn'); await other(`d.sessions += 1; d.stats.tee.c += 1; d.stats.tee.s += 1; d.added.push('Brot');`);
    await open(p, 'chat'); await p.waitForTimeout(500);
    await p.evaluate(() => { document.getElementById('input').value = 'Ich trinke Tee'; document.getElementById('sendBtn').click(); }); await p.waitForTimeout(600);
    await p.click('#endBtn'); await p.waitForTimeout(1900); d = await srv();
    check('T63c', 'Both devices practise at once: chats and correct uses add up, no word is lost', d.sessions === 11 && d.stats.tee.c === 7 && d.added.includes('Brot') && d.added.includes('Banane'), JSON.stringify([d.sessions, d.stats.tee, d.added]));
    // Saved, but Lena is closed before she hears back: not counted twice next time
    await p.evaluate(() => { window.__dieAfterCommit = true; }); await open(p, 'chat'); await p.waitForTimeout(500);
    await p.evaluate(() => { document.getElementById('input').value = 'Ich trinke Tee'; document.getElementById('sendBtn').click(); }); await p.waitForTimeout(500);
    await p.click('#endBtn'); await p.waitForTimeout(1700); const mid = (await srv()).stats.tee.c;
    await other(`d.sessions += 1;`); await p.reload(); await p.waitForTimeout(2200); d = await srv();
    check('T63d', 'Closed before the "saved" answer arrives: nothing lost, nothing counted twice', mid === 8 && d.stats.tee.c === 8 && d.sessions === 13, JSON.stringify([mid, d.stats.tee.c, d.sessions]));
    // No internet: kept here, saved when it is back
    await p.evaluate(() => { window.__offline = true; }); await open(p, 'settings'); await p.click('#themeSeg [data-theme="light"]'); await p.waitForTimeout(1600);
    const off = (await srv()).theme; await p.evaluate(() => { window.__offline = false; dispatchEvent(new Event('online')); }); await p.waitForTimeout(400);
    check('T63e', 'Without internet nothing is lost; it is saved when the connection is back', off === 'dark' && (await srv()).theme === 'light');
    const at = (await srv()).updatedAt; await p.reload(); await p.waitForTimeout(2000);
    check('T63f', 'Opening Lena with nothing new writes nothing to the account', (await srv()).updatedAt === at);
    // An older Lena on another device still writes its whole old copy: this device puts back what it knew
    await other(`d.sessions = 7; d.added = ['Apfel', 'Tee']; d.days = ['2026-01-05']; d.stats.tee.c = 3; delete d.syncIds;`);
    await open(p, 'settings'); await p.click('#themeSeg [data-theme="dark"]'); await p.waitForTimeout(1700); d = await srv();
    check('T63g', 'Progress overwritten by an older Lena version is put back', d.sessions === 13 && d.added.includes('Zug') && d.stats.tee.c === 8, JSON.stringify([d.sessions, d.added, d.stats.tee.c]));
    check('T63h', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T64_second_person_same_phone(b){
    const { p, ctx, log } = await setup(b, { fb: true, uid: 'u1', state: { ...USER, prefsV2: true, key: 'KEY-ONE', uid: 'u1', added: ['Tee'] }, server: { ...USER, prefsV2: true, key: 'KEY-ONE', added: ['Tee'], updatedAt: 100 } });
    await p.waitForTimeout(1500);
    // u1 made a call that isn't counted yet, and typed a key on the call page; then u2 signs in on the same phone
    // On a busy computer the browser can lose what was stored just before a reload: go on only when the switch has arrived.
    const switchTo = async (uid, before) => { for (let i = 0; i < 5; i++) { await p.evaluate(before); await p.evaluate(u => { localStorage.__uid = u; }, uid); await p.waitForTimeout(300); await p.reload(); if (await p.evaluate(() => localStorage.__uid) === uid) break; } await p.waitForFunction(u => localStorage['lena:uid'] === JSON.stringify(u), uid, { timeout: 15000 }); await p.waitForTimeout(2200); };
    await switchTo('u2', () => { localStorage['lena:callWords'] = JSON.stringify([{ at: Date.now(), text: 'Ich trinke Tee', wrong: [], taught: [] }]); localStorage['voicetest:cfg'] = JSON.stringify({ key: 'KEY-ONE' }); });
    const r = await p.evaluate(() => ({ phone: JSON.parse(localStorage['lena:key'] || '""'), acct: JSON.parse(localStorage.__server_u2 || '{}'), call: localStorage['voicetest:cfg'] || null, u1: JSON.parse(localStorage.__server_u1).key }));
    check('T64a', "The second person doesn't get the first person's key, on the phone or in their account", !r.phone && !r.acct.key && !r.call && r.u1 === 'KEY-ONE', JSON.stringify([r.phone, r.acct.key, r.call, r.u1]));
    check('T64b', "The first person's call words don't count for the second person", !(r.acct.stats || {}).tee, JSON.stringify(r.acct.stats));
    await switchTo('u1', () => {});
    const back = await p.evaluate(() => ({ key: JSON.parse(localStorage['lena:key']), tee: JSON.parse(localStorage.__server_u1).stats.tee }));
    check('T64c', 'Back to the first person: their key returns from their account and their call words are counted once', back.key === 'KEY-ONE' && back.tee && back.tee.c === 1, JSON.stringify(back));
    check('T64d', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
  },
  async T65_keys_go_to_their_own_company(b){
    let r = await setup(b, { state: { ...USER, provider: 'claude', key: 'sk-ant-test' } });
    await r.p.click('#goBtn'); await r.p.waitForTimeout(500);
    check('T65a', 'Claude chosen: the call button explains that calls need Gemini', await vis(r.p, 'settings') && /Gemini key/.test(await r.p.textContent('#toast')) && !/voice-test/.test(r.p.url()));
    await r.ctx.close();
    r = await setup(b, { state: { ...USER, provider: 'gemini', key: 'sk-ant-test' } });
    await open(r.p, 'chat'); await r.p.waitForTimeout(700);
    check('T65b', 'A Claude key with Gemini chosen is never sent to Google, and the chat says why', !r.log.calls.length && !r.log.tts && /This is a Claude key/.test(await r.p.textContent('#msgs')), r.log.calls.length + ' calls');
    await r.ctx.close();
    for (const [id, st, ok] of [['T65c', { key: 'sk-ant-test', provider: 'claude' }, false], ['T65d', { key: 'sk-ant-test', provider: 'gemini' }, false], ['T65e', { key: 'gem-key', provider: 'gemini' }, true]]) {
      const ctx = await b.newContext({ permissions: ['microphone'] });
      await ctx.addInitScript(st => { for (const [k, v] of Object.entries(st)) localStorage.setItem('lena:' + k, JSON.stringify(v)); window.__urls = []; window.WebSocket = class { constructor(u){ window.__urls.push(u); } send(){} close(){} };
        const node = () => ({ connect(){}, disconnect(){}, port: {} }); window.AudioContext = class { constructor(){ this.audioWorklet = { addModule: async () => {} }; } resume(){ return Promise.resolve(); } createAnalyser(){ return { ...node(), fftSize: 512, getByteTimeDomainData(){} }; } createMediaStreamSource(){ return node(); } }; window.AudioWorkletNode = function(){ return node(); };
        navigator.mediaDevices.getUserMedia = async () => ({ getTracks(){ return []; } }); }, st);
      const p = await ctx.newPage(); p.on('dialog', d => d.dismiss());
      await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'labs', 'voice-test.html')).href); await p.waitForTimeout(300);
      await p.evaluate(() => document.getElementById('call').click()); await p.waitForTimeout(400);
      const urls = await p.evaluate(() => window.__urls);
      check(id, ok ? 'Call page: a Gemini key still starts a call' : `Call page: a Claude key (${st.provider} chosen) is never sent to Google`, ok ? urls.length === 1 && urls[0].includes('gem-key') : urls.length === 0, urls.length + ' connections');
      await ctx.close();
    }
  },
  async T66_call_feels_natural(b){
    const open = CALL_OPEN(b);
    const ST = { key: 'gem-key', provider: 'gemini' }, kinds = p => p.evaluate(() => window.__sent.map(m => Object.keys(m.realtimeInput || m)[0]));
    let r = await open('?call=1&topic=Cricket', ST); let p = r.p;
    check('T66a', 'Opened from the home button, the call starts by itself (a reload does not call again)', (await kinds(p)).join() === 'setup,text' && !/call=1/.test(p.url()) && /Cricket/.test(JSON.stringify(await p.evaluate(() => window.__sent[0]))));
    const box = await p.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), c = document.getElementById('lenaCv').getBoundingClientRect(); return [s.width, s.height, c.width, c.height]; });
    check('T66b', 'Lena fills the whole screen', box.join() === '412,915,412,915', box.join());
    await p.evaluate(() => __lena('Hallo! Wie geht es dir?')); await p.waitForTimeout(400);
    await p.evaluate(() => { __mic(false, 1000); }); const quiet = await kinds(p);
    await p.evaluate(() => { __mic(true, 900); __mic(false, 900); __mic(true, 500); }); const talking = await kinds(p), st1 = await p.textContent('#status');
    check('T66c', 'You just talk: silence sends nothing, and a short pause to think does not cut you off', !quiet.includes('activityStart') && talking.includes('activityStart') && !talking.includes('activityEnd') && /Listening/.test(st1), st1);
    await p.evaluate(() => { __mic(false, 2600); }); const done = await kinds(p);
    check('T66d', 'When you have finished, Lena answers without a tap', done.filter(x => x === 'activityEnd').length === 1 && /thinking/.test(await p.textContent('#status')));
    await p.evaluate(() => { __msg({ serverContent: { inputTranscription: { text: 'Ich habe müde.' } } }); __msg({ toolCall: { functionCalls: [{ id: '1', name: 'set_mood', args: { mood: 'amused', fix: { you: 'Ich habe müde.', better: 'Ich bin müde.', why: 'use sein' } } }] } }); __lena('Ach, du bist müde?'); }); await p.waitForTimeout(400);
    // Google ends the connection after about ten minutes
    await p.evaluate(() => { __msg({ sessionResumptionUpdate: { resumable: true, newHandle: 'H1' } }); __msg({ goAway: { timeLeft: '10s' } }); }); await p.waitForTimeout(200);
    const re = await p.evaluate(() => ({ socks: window.__socks.length, handle: window.__sent.filter(m => m.setup).at(-1).setup.sessionResumption.handle, greeted: window.__sent.filter(m => m.realtimeInput && m.realtimeInput.text).length, status: document.getElementById('status').textContent }));
    check('T66e', 'Google changes the line after ten minutes: the same call carries on by itself', re.socks === 2 && re.handle === 'H1' && re.greeted === 1 && /Your turn/.test(re.status), JSON.stringify(re));
    await p.evaluate(() => window.__ws.onclose({ code: 1006, reason: '' })); await p.waitForTimeout(200);
    check('T66f', 'A dropped line reconnects too', (await p.evaluate(() => window.__socks.length)) === 3 && /Your turn/.test(await p.textContent('#status')));
    await p.click('#help'); await p.click('#helpBox [data-ask=simpler]'); check('T66g', 'Help asks Lena to say it more simply', /learner is stuck/.test(JSON.stringify(await p.evaluate(() => window.__sent.at(-1)))));
    await p.evaluate(() => __lena('Müde = tired.')); await p.waitForTimeout(400); await p.evaluate(() => { __mic(true, 600); __mic(false, 2600); __msg({ serverContent: { inputTranscription: { text: 'Ja, ich bin müde.' } } }); });
    await p.click('#call'); await p.waitForTimeout(150); const card = await p.innerText('#card'), q = await p.evaluate(() => JSON.parse(localStorage['lena:callWords']));
    check('T66h', 'After the call you see what to say better, and every answer counts, even the one before hanging up', /Ich bin müde\./.test(card) && /2 answers/.test(card) && q.filter(x => x.text).length === 2 && q.at(-1).call.turns === 2, card);
    await p.click('#call'); await p.waitForTimeout(200);
    check('T66i', 'Next time Lena knows how the last call ended', /LAST TIME you two talked[^\n]*Ich habe müde/.test(await p.evaluate(() => window.__sent.filter(m => m.setup).at(-1).setup.systemInstruction.parts[0].text)));
    check('T66j', 'No JS errors or browser pop-ups', !r.errs.length, r.errs.join(' | ')); await r.ctx.close();
    r = await open('?call=1', ST, { nomic: true }); check('T66k', 'Microphone blocked: plain words on the screen', /can't hear you/.test(await r.p.innerText('#card')) && !r.errs.length); await r.ctx.close();
    r = await open('?call=1', ST, { refuse: true }); await r.p.evaluate(() => window.__ws.onclose({ code: 1011, reason: 'You exceeded your current quota' })); await r.p.waitForTimeout(100);
    check('T66l', 'Limit reached: plain words, and no endless reconnecting', /reached its limit/.test(await r.p.innerText('#card')) && (await r.p.evaluate(() => window.__socks.length)) === 1); await r.ctx.close();
    r = await open('', ST, { w: 1366, h: 700 }); const wide = await r.p.evaluate(() => document.getElementById('stage').getBoundingClientRect().width); check('T66m', 'On a computer the call fills the window too', wide === 1366); await r.ctx.close();
  },
  async T67_call_words_speed_lessons(b){
    const open = CALL_OPEN(b), known = ['gehen', 'essen', 'trinken', 'müde', 'heute', 'Wald', 'Kaffee', 'Brot', 'Apfel', 'aufstehen', 'Kinder', 'spielen', 'machen'];
    const ST = { key: 'gem-key', provider: 'gemini', brief: { at: 1, level: 'A2', words: 300, duo: 250, known, weak: ['trinken', 'essen', 'gehen'], rules: 'R', text: 'WORDS THE LEARNER KNOWS: ' + known.join(', ') + '\nGOOD NEXT NEW WORDS (very common): klingen = to sound' } };
    const { p, ctx, errs } = await open('?call=1', ST), last = () => p.evaluate(() => JSON.stringify(window.__sent.at(-1)));
    const conf = await p.evaluate(() => window.__sent[0].setup), sys = conf.systemInstruction.parts[0].text;
    check('T67a', 'Lena starts slowly and uses no new words', /^MOST IMPORTANT RULE/.test(sys) && /DIFFICULTY 0 of 5/.test(sys) && /No new words at all/.test(sys) && /PACE: speak slowly/.test(sys) && !/GOOD NEXT NEW WORDS/.test(sys));
    check('T67b', 'She is told how to translate, teach and quiz, and can ask the app for words', /TRANSLATE:/.test(sys) && /TEACH:/.test(sys) && /QUIZ:/.test(sys) && conf.tools[0].functionDeclarations.map(x => x.name).join() === 'get_words,set_mood');
    const w = await p.evaluate(() => { const f = t => unknownWords(t).map(x => x.w).join(); return [f('Bist du ein Morgenmuffel?'), f('Das ist redlich.'), f('Das hat mich umgehauen.'), f('Wann stehst du heute auf?'), f('Das Kind spielt.') + f('Ich esse, du gehst, er macht.'), f('Anna ist in Berlin.'), f('Ich bin müde, that means tired.'), f('Der Regenschirm, an umbrella.'), checkWords('Ich gehe heute.').total]; });
    check('T67c', 'The word check catches words missing from the dictionary, not names, English or forms of known words', w.join('|') === 'Morgenmuffel|redlich|umgehauen|||||Regenschirm|3', w.join('|'));
    const note = async (line) => { const n = await p.evaluate(() => window.__sent.length); await p.evaluate(l => __lena(l), line); await p.waitForTimeout(350); return p.evaluate(n => window.__sent.slice(n).filter(m => m.clientContent).map(m => m.clientContent.turns[0].parts[0].text).join(), n); };
    const n0 = await note('Ich gehe heute.'), n1 = await note('Das ist herrlich.');
    check('T67d', 'One word off the list is enough for a reminder; known words cause none', !n0 && /herrlich/.test(n1) && /No new words at all/.test(n1), n1);
    await p.evaluate(() => { __mic(true, 900); __mic(false, 2600); __msg({ serverContent: { inputTranscription: { text: 'Ich gehe heute in den Wald und esse Brot' } } }); }); await note('Gut!');
    await p.evaluate(() => { __mic(true, 900); __mic(false, 2600); __msg({ serverContent: { inputTranscription: { text: 'Ich trinke heute Kaffee und esse einen Apfel' } } }); }); await note('Gut!');
    check('T67e', 'Quick answers no longer make her speed up', (await p.evaluate(() => pace)) === 2);
    await p.click('#slower'); check('T67f', 'Slower: she says it again more slowly, and stays slow next time', /more slowly/.test(await last()) && (await p.evaluate(() => pace)) === 1 && (await p.evaluate(() => JSON.parse(localStorage['voicetest:cfg']).pace)) === 1);
    const st = await p.evaluate(() => { const s = makeStretch(), N = 48000, out = []; for (let i = 0; i < N; i += 1600) out.push(...s.push(Float32Array.from({ length: 1600 }, (_, k) => Math.sin((i + k) * 2 * Math.PI * 200 / 24000)), .76)); out.push(...s.end()); let z = 0, jump = 0; for (let i = 1; i < out.length; i++) { if (out[i - 1] < 0 && out[i] >= 0) z++; jump = Math.max(jump, Math.abs(out[i] - out[i - 1])); } return { len: out.length / N, hz: z / (out.length / 24000), jump }; });
    check('T67g', 'Her voice is stretched without getting deeper or clicking', Math.abs(st.len - 1 / .76) < .04 && Math.abs(st.hz - 200) < 4 && st.jump < .08, JSON.stringify(st));
    await note('Ich gehe.');
    await p.click('#help'); await p.screenshot({ path: SHOTS + 'call_help.png' }); await p.click('#helpBox [data-ask=verbs]');
    await p.evaluate(() => __msg({ toolCall: { functionCalls: [{ id: 'g1', name: 'get_words', args: { area: 'verbs', count: 3 } }] } }));
    const res = JSON.parse(await last()).toolResponse.functionResponses[0].response;
    check('T67h', 'Practise verbs: she gets your own verbs, weakest first, and new ones at your level', res.learner_knows[0].de === 'trinken' && res.learner_knows.length === 3 && res.new_words.length === 3 && [...res.learner_knows, ...res.new_words].every(x => x.en) && !res.new_words.some(x => known.includes(x.de)), JSON.stringify(res));
    const area = await p.evaluate(() => lessonWords('food', 4)); check('T67i', 'Words on a topic: food', area.learner_knows.map(x => x.de).sort().join() === 'der Apfel,das Brot,der Kaffee,essen'.split(',').sort().join() || area.learner_knows.length === 4 && area.new_words.length === 4, JSON.stringify(area));
    await p.evaluate(() => __msg({ toolCall: { functionCalls: [{ id: 'm', name: 'set_mood', args: { mood: 'neutral', doing: 'teach', taught: [{ de: 'klingen', en: 'to sound' }] } }] } })); const t1 = await note('Klingen, to sound. Das klingt gut.');
    check('T67j', 'Words she teaches you bring no reminder and count as yours afterwards', !t1 && (await p.evaluate(() => unknownWords('Das klingt gut.').length)) === 0, t1);
    const say = async (text, a) => { await p.evaluate(({ text, a }) => { __mic(true, 600); __mic(false, 3000); __msg({ serverContent: { inputTranscription: { text } } }); __msg({ toolCall: { functionCalls: [{ id: 'q', name: 'set_mood', args: { mood: 'neutral', doing: 'quiz', quiz: a } }] } }); }, { text, a }); await note('Gut.'); };
    await say('to drink', { word: 'trinken', right: true }); await say('to sleep', { word: 'gehen', right: false }); await note('Ich gehe heute in den Wald und ich esse Brot und du trinkst Kaffee und wir machen heute was.');
    await p.click('#call'); await p.waitForTimeout(150); const card = await p.innerText('#card'); await p.screenshot({ path: SHOTS + 'call_after.png' });
    check('T67k', 'After the call: how many of her words were on your list, which were not, and your quiz', /9\d% of Lena's words were on your list/.test(card) && /herrlich = gorgeous/.test(card) && /1 of 2 right/.test(card) && /Coming back soon: gehen/.test(card), card);
    const q = await p.evaluate(() => JSON.parse(localStorage['lena:callWords']));
    check('T67l', 'Quiz answers and taught words go back to the app', q.some(x => (x.right || []).includes('trinken')) && q.some(x => (x.wrong || []).includes('gehen')) && q.some(x => (x.taught || []).some(y => y.de === 'klingen')), JSON.stringify(q).slice(0, 400));
    check('T67m', 'No JS errors', !errs.length, errs.join(' | ')); await ctx.close();
    const h = await setup(b, { state: { ...USER, adv: true, added: ['trinken', 'gehen'] } }); await h.p.evaluate(q => { localStorage['lena:stats'] = '{}'; localStorage['lena:callWords'] = JSON.stringify(q.filter(x => !x.call).map(x => ({ ...x, text: '' }))); }, q); await h.p.reload(); await h.p.waitForTimeout(900);
    const a = await h.p.evaluate(() => { const g = k => JSON.parse(localStorage['lena:' + k]), s = g('stats'); return { right: (s.trinken || {}).c || 0, wrong: (s.gehen || {}).x || 0, saved: g('added').includes('klingen') && g('brief').weak.length > 0 }; }); await h.ctx.close(); check('T67n', 'The app counts quiz answers and saves the taught word', a.right >= 1 && a.wrong >= 1 && a.saved, JSON.stringify(a));
  },
  async T68_difficulty_bar(b){
    const open = CALL_OPEN(b), duoKnown = ['gehen', 'essen', 'müde', 'heute', 'Wald'], known = [...duoKnown, 'Brücke', 'Fluss'];
    const ST = { key: 'gem-key', provider: 'gemini', brief: { at: 1, level: 'B1', words: 300, duo: 5, known, duoKnown, weak: [], rules: 'WORD CHOICE\n- About 95% of your words should be known.\n- other', text: 'WORDS THE LEARNER KNOWS: ' + known.join(', ') + '\nSTRONG WORDS (known well): Fluss\nGOOD NEXT NEW WORDS (very common): klingen = to sound' } };
    const { p, ctx, errs } = await open('?call=1', ST), sysOf = () => p.evaluate(() => window.__sent.filter(m => m.setup).at(-1).setup.systemInstruction.parts[0].text);
    const s0 = await sysOf(), unk = x => p.evaluate(x => unknownWords(x).map(y => y.w).join(), x), name = () => p.textContent('#diffName');
    check('T68a', 'The bar starts at zero: only Duolingo words, listed apart from the other words', await p.inputValue('#diff') === '0' && /Only my Duolingo words/.test(await name()) && /Use ONLY words from LIST A/.test(s0) && /LIST A \(from Duolingo\): gehen, essen, müde, heute, Wald\n/.test(s0) && /LIST B \(learned elsewhere\): Brücke, Fluss/.test(s0) && !/About 95%/.test(s0) && !/The learner is at B1/.test(s0));
    check('T68b', 'At zero a word from outside Duolingo is noticed, even if Lena taught it before', await unk('Heute gehe ich in den Wald.') === '' && await unk('Die Brücke ist gut.') === 'Brücke');
    const move = async v => { const n = await p.evaluate(() => window.__sent.length); await p.evaluate(v => { const d = document.getElementById('diff'); d.value = v; d.dispatchEvent(new Event('input')); d.dispatchEvent(new Event('change')); }, v); return p.evaluate(n => window.__sent.slice(n).map(m => JSON.stringify(m)).join(), n); };
    await p.evaluate(() => __lena('Hallo!')); await p.waitForTimeout(350);
    const m1 = await move(1); check('T68c', 'Moved up one during a call: Lena is told at once, and your other words count too', /DIFFICULTY 1 of 5/.test(m1) && /replaces every earlier rule/.test(m1) && /"turnComplete":false/.test(m1) && await unk('Die Brücke ist gut.') === '');
    const reply = async l => { const n = await p.evaluate(() => window.__sent.length); await p.evaluate(l => __lena(l), l); await p.waitForTimeout(330); return p.evaluate(n => window.__sent.slice(n).some(m => m.clientContent), n); };
    const seen = [await reply('Das ist herrlich.'), await reply('Das klingt gut.'), await reply('Ich gehe.'), await reply('Du gehst.'), await reply('Ich esse.'), await reply('Der Regenschirm.')];
    check('T68d', 'One new word in three turns is fine at step 1; a second one too soon brings a reminder', seen.join() === 'false,true,false,false,false,false', seen.join());
    const p1 = await p.evaluate(() => pace); await p.click('#slower'); await p.evaluate(() => __lena('Gut.')); await p.waitForTimeout(330); const m5 = await move(5), hi = await p.evaluate(() => [pace]); await p.evaluate(() => setPace(5, 'x', true));
    check('T68e', 'At the top she speaks like a native and new words bring no reminder; the speed stays as set', p1 === 2 && /Like a native/.test(await name()) && /exactly as you would with a German friend/.test(m5) && hi.join() === '1' && !(await reply('Das ist halt redlich umgehauen und herrlich spazieren.')), hi.join());
    await p.click('#call'); await p.waitForTimeout(100); await p.click('#call'); await p.waitForTimeout(250); const s5 = await sysOf();
    check('T68f', 'The bar stays where you left it; the beginner rules are gone at the top', await p.inputValue('#diff') === '5' && /DIFFICULTY 5 of 5/.test(s5) && !/known words only/.test(s5) && !/The learner is at/.test(s5) && /PACE: speak at full natural speed/.test(s5));
    await move(0); check('T68g', 'Back to zero: Duolingo words only',  await unk('Die Brücke ist gut.') === 'Brücke');
    const hit = await p.evaluate(() => { const o = [...document.querySelectorAll('#dial, #controls button, #caps .cap')].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map(e => e.getBoundingClientRect()).filter(x => x.height); const d = document.getElementById('dial').getBoundingClientRect(); return o.slice(0).filter(x => !(x.top === d.top && x.left === d.left) && x.left < d.right && x.right > d.left && x.top < d.bottom - 1 && x.bottom > d.top + 1).length; });
    check('T68h', 'The bar does not cover buttons or captions', hit === 0, String(hit)); await p.screenshot({ path: SHOTS + 'call_dial.png' });
    check('T68i', 'No JS errors', !errs.length, errs.join(' | ')); await ctx.close();
    const o = await open('?call=1', { ...ST, brief: { ...ST.brief, duoKnown: undefined } }); check('T68j', 'Without a Duolingo list, zero means the words you know', /Only words I know/.test(await o.p.textContent('#diffName')) && await o.p.evaluate(() => unknownWords('Die Brücke ist gut.').length) === 0 && !o.errs.length); await o.ctx.close();
  },
  async T69_bars_behind_header(b){
    const open = CALL_OPEN(b), { p, ctx, errs } = await open('?call=1', { key: 'gem-key', provider: 'gemini' }); await p.evaluate(() => __lena('Hallo!')); await p.waitForTimeout(350);
    const h = () => p.evaluate(() => document.getElementById('dial').getBoundingClientRect().height), shut = await h(), name = () => p.textContent('#tuneName');
    check('T69a', 'Both bars are hidden behind a small header that says what is set', !(await p.isVisible('#diff')) && !(await p.isVisible('#speed')) && shut <= 44 && /Only words I know · Slow/.test(await name()), shut + ' ' + await name());
    await p.click('#tune'); const box = await p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return { top: r('dial').top, gap: r('mic').top - r('dial').bottom, h: innerHeight }; });
    check('T69b', 'A tap opens both bars, below her face and clear of the buttons', await p.isVisible('#diff') && await p.isVisible('#speed') && box.top > box.h * .6 && box.gap >= 0 && await p.getAttribute('#tune', 'aria-expanded') === 'true', JSON.stringify(box));
    await p.focus('#speed'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
    check('T69c', 'The speed bar changes her speed, tells her, and is remembered', (await p.evaluate(() => [pace, JSON.parse(localStorage['voicetest:cfg']).pace].join())) === '4,4' && /Normal/.test(await name()) && /changed your speed.*natural everyday pace/.test(JSON.stringify(await p.evaluate(() => window.__sent.at(-1)))));
    await p.click('#slower'); check('T69d', 'Slower moves the speed bar down', await p.inputValue('#speed') === '3'); await p.evaluate(() => __lena('Gut.')); await p.waitForTimeout(350);
    await p.click('#help'); const one = !(await p.isVisible('#diff')) && await p.isVisible('#helpBox'); await p.click('#tune'); check('T69e', 'Only one box is open at a time', one && await p.isVisible('#diff') && !(await p.isVisible('#helpBox')));
    await p.mouse.click(200, 300); check('T69f', 'A tap on Lena closes the bars', !(await p.isVisible('#diff')));
    // sound: a pretend player with its own clock
    const s = await p.evaluate(() => { let made = []; ac = { currentTime: 0, createBuffer: (c, n, rate) => ({ duration: n / rate, getChannelData: () => new Float32Array(n) }), createBufferSource: () => { const o = { connect(){}, start(at){ this.at = at; made.push(this); }, stop(){ this.off = 1; } }; return o; } };
      stopPlayback(); setPace(4, ''); const bytes = new Uint8Array(24000 * 2 * 4); let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(i % 2 ? 1 : i % 251); setState('speaking'); playPcm(btoa(bin), 24000); waiting.push(null); const first = playHead, run = to => { while (ac.currentTime < to) { ac.currentTime += .05; const done = playing.filter(x => x.at + x.buffer.duration <= ac.currentTime); done.forEach(x => x.onended()); pump(); } };
      run(1); setPace(1, ''); const left = waiting.length, head = playHead; run(2); const mid = state; run(9); return { first, left, head, mid, end: state, total: playHead, quiet: quiet() }; });
    check('T69g', 'A new speed is heard within half a second, even in the middle of a reply', s.first < .75 && s.head < 1.75 && s.left > 20 && s.mid === 'speaking' && s.total > 4.5 && s.total < 5.2, JSON.stringify(s));
    check('T69h', 'The turn passes to you only when her voice has really ended', s.end === 'waiting' && s.quiet); await p.evaluate(() => { stopPlayback(); });
    await p.evaluate(() => { setState('speaking'); playPcm(btoa(String.fromCharCode(...new Uint8Array(48000))), 24000); talk(); }); check('T69i', 'Interrupting her stops everything still waiting to be spoken', await p.evaluate(() => waiting.length === 0 && playing.length === 0 && state === 'listening'));
    await p.evaluate(() => { const c = JSON.parse(localStorage['voicetest:cfg']); c.pace = 5; c.diff = 3; localStorage['voicetest:cfg'] = JSON.stringify(c); }); await p.reload(); await p.waitForTimeout(400);
    check('T69k', 'Both settings are back after the page is opened again', /Everyday German · Like a native/.test(await name()) && await p.inputValue('#speed') === '5');
    check('T69j', 'No JS errors', !errs.length, errs.join(' | ')); await ctx.close();
    for (const [w, h2] of [[915, 412], [1366, 700], [360, 640]]) { const o = await open('?call=1', { key: 'gem-key', provider: 'gemini' }, { w, h: h2 }); let ok = true; try { await o.p.click('#tune', { timeout: 2000 }); await o.p.click('#speed', { timeout: 2000, position: { x: 5, y: 15 } }); ok = await o.p.inputValue('#speed') === '1' && await o.p.evaluate(() => { const a = document.getElementById('dial').getBoundingClientRect(); return a.top >= 0 && a.left >= 0 && ![...document.querySelectorAll('#controls button')].some(b => { const x = b.getBoundingClientRect(); return x.width && x.left < a.right && x.right > a.left && x.top < a.bottom && x.bottom > a.top; }); }); } catch { ok = false; } check('T69l', 'The bars can be opened and moved on a ' + w + ' × ' + h2 + ' screen', ok); await o.ctx.close(); }
  },
  async T70_new_look(b){
    const mist = i => ({ you: 'Fehler ' + i, better: 'Richtig ' + i, why: '', at: '2026-01-01' });
    const seen = p => p.evaluate(() => { const m = document.querySelector('main:not([hidden])'), t = [m, document.querySelector('#tabs')].flatMap(r => [...r.querySelectorAll('button,a,input:not([type=file]):not([type=checkbox]),select,textarea')]).filter(e => e.getClientRects().length); const small = t.filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map(e => e.id || e.textContent.trim().slice(0, 20));
      const tiny = [...m.querySelectorAll('*')].filter(e => e.getClientRects().length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).length; return { n: t.length, small, tiny }; });
    const { p, ctx, log } = await setup(b, { state: { ...USER, mistakes: [1, 2, 3, 4, 5].map(mist) } });
    const h = await seen(p); check('T70a', 'Home has five things to tap, all big enough', h.n === 5 && !h.small.length, JSON.stringify(h));
    check('T70b', 'Lena fills the home screen and her picture loads', await p.evaluate(() => { const i = document.querySelector('#face img'), r = i.getBoundingClientRect(); return i.naturalWidth > 600 && document.querySelector('#face .eyes').naturalWidth === i.naturalWidth && r.width >= innerWidth && r.height > innerHeight * .8; }));
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    check('T70c', 'She blinks', await p.evaluate(() => new Promise(r => { const f = document.querySelector('#face'); new MutationObserver(() => f.classList.contains('shut') && r(true)).observe(f, { attributes: true }); setTimeout(() => r(false), 9000); })));
    check('T70d', 'Greets in German by time of day', /^Guten (Morgen|Tag|Abend)!$/.test(await p.textContent('#hello')));
    await open(p, 'you'); const three = await p.locator('#mistList .mist').count(); await p.click('#mistMore'); const five = await p.locator('#mistList .mist').count(); const y = await seen(p);
    check('T70e', 'You shows three mistakes first, all of them on a tap', three === 3 && five === 5 && !y.small.length, three + ' ' + five + ' ' + y.small);
    const rest = {}; for (const w of ['words', 'news', 'chat']) { await open(p, w); await p.waitForTimeout(700); const s = await seen(p); rest[w] = [s.small.join(','), s.tiny]; }
    check('T70f', 'No text under 13px and nothing small to tap on Words, news and the chat', Object.values(rest).every(x => !x[0] && !x[1]), JSON.stringify(rest));
    check('T70g', 'The chat has a text box and Help for everyone', await p.isVisible('#input') && await p.isVisible('#hintBtn'));
    check('T70h', 'No JS errors', !log.errs.length, log.errs.join(' | '));
    await ctx.close();
    for (const [w, h2] of [[844, 390], [360, 640], [1280, 800], [1920, 1080], [768, 1024]]) { const { p, ctx } = await setup(b, { state: USER, w, h: h2 }); const ok = await p.evaluate(() => ['goBtn', 'moreBtn', 'tabYou', 'hello'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.width > 0; }) && document.getElementById('face').getBoundingClientRect().width >= innerWidth * (innerWidth > innerHeight ? .5 : .9) && document.documentElement.scrollWidth <= innerWidth);
      await p.screenshot({ path: SHOTS + `home_${w}.png` }); check('T70i-' + w, `Everything on the home screen fits at ${w} × ${h2}`, ok); await ctx.close(); }
  },
  async T71_tap_a_word_in_the_call(b){
    const open = CALL_OPEN(b), { p, ctx, errs } = await open('?call=1', { key: 'gem-key', provider: 'gemini' });
    let ai = [], fail = false; await ctx.route('**/v1beta/models/**', r => { ai.push(r.request().postDataJSON().contents[0].parts[0].text); return fail ? r.fulfill({ status: 503, body: '{}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"base":"Morgenmuffel","en":"someone who is grumpy in the morning"}' }] } }] }) }); });
    const say = (text, done) => p.evaluate(([text, done]) => __msg({ serverContent: { outputTranscription: { text }, ...(done ? { turnComplete: true } : {}) } }), [text, done]);
    const tap = w => p.locator('#capText .wd', { hasText: new RegExp('^' + w + '$') }).first().click(), card = () => p.isVisible('#word').then(v => v ? p.innerText('#word') : ''), queue = () => p.evaluate(() => JSON.parse(localStorage['lena:callWords'] || '[]').flatMap(x => x.looked || []).join());
    await say('Wir gehen über die alte Brücke in die St'); await tap('Brücke');
    check('T71a', 'Tapping a word in her caption shows its English at once, with no AI call', /die Brücke/.test(await card()) && /bridge/.test(await card()) && !ai.length, await card());
    const n = await p.evaluate(() => __sent.length); await say('adt. Ich rufe dich morgen an, a bridge.', true); await p.waitForTimeout(200);
    check('T71b', 'Her line can grow while the meaning stays open', /bridge/.test(await card()) && /Stadt/.test(await p.textContent('#capLena')) && await p.evaluate(() => document.querySelector('.wd.sel').textContent) === 'Brücke');
    const pos = await p.evaluate(() => { const a = document.getElementById('word').getBoundingClientRect(), c = document.getElementById('capLena').getBoundingClientRect(); return a.left >= 0 && a.right <= innerWidth && a.top >= 0 && a.bottom <= c.top; }); check('T71c', 'The card sits above her line and covers none of it', pos);
    await tap('rufe'); const r1 = await card(); await tap('an'); const r2 = await card(); check('T71d', 'Both halves of a split verb give the whole verb', /anrufen/.test(r1) && /to call/.test(r1) && /anrufen/.test(r2), r1 + ' | ' + r2);
    check('T71e', 'Her English words are not tappable', !(await p.locator('#capText .wd', { hasText: /^bridge$/ }).count()));
    await tap('an'); const shut = !(await card()); await tap('Stadt'); await p.mouse.click(200, 250); check('T71f', 'A second tap, or a tap anywhere else, closes it', shut && !(await card()));
    check('T71g', 'Tapping never interrupts the call or sends her anything', await p.evaluate(n => __sent.slice(n).every(m => !JSON.stringify(m).includes('learner tapped')) && state === 'waiting', n));
    check('T71h', 'Looked-up words are kept for the app, each once', await queue() === 'Brücke,anrufen,Stadt', await queue());
    await say('Haben Sie das Essen? Mein Bruder ist ein Morgenmuffel.', true); await p.waitForTimeout(100); await tap('Essen'); const e1 = await card(); await tap('Sie'); const e2 = await card();
    check('T71i', 'The sentence decides: das Essen is food, Sie inside a sentence is the formal you', /das Essen/.test(e1) && /food/.test(e1) && /you \(formal\)/.test(e2), e1 + ' | ' + e2);
    await tap('Morgenmuffel'); await p.waitForTimeout(400); const m1 = await card(); await tap('Bruder'); await tap('Morgenmuffel');
    check('T71j', 'A word the dictionary lacks is looked up with its sentence, once', /grumpy/.test(m1) && /grumpy/.test(await card()) && ai.length === 1 && /Mein Bruder/.test(ai[0]), m1 + ' ' + ai.length);
    fail = true; await say('Das ist ein Quatschkopfding.', true); await p.waitForTimeout(100); check('T71k', 'A new line closes the old meaning', !(await card()));
    await tap('Quatschkopfding'); await p.waitForTimeout(500); check('T71l', 'If the lookup fails it says so', /Couldn't look this up/.test(await card()), await card());
    await p.click('#help'); check('T71m', 'Help closes the card and mentions the tap', !(await card()) && /Tap any word she says/.test(await p.textContent('#helpBox'))); await p.click('#help');
    await tap('ist'); await p.click('#call'); await p.waitForTimeout(200); check('T71n', 'Ending the call closes it; no JS errors', !(await card()) && !errs.length, errs.join(' | ')); await ctx.close();
    for (const [w, h] of [[360, 640], [915, 412], [1366, 700]]) { const o = await open('?call=1', { key: 'gem-key', provider: 'gemini' }, { w, h }); await o.p.evaluate(() => __lena('Entschuldigung, wir müssen heute noch einkaufen und danach zusammen kochen. Hast du Hunger?')); await o.p.waitForTimeout(100); let ok = true;
      for (const x of ['Entschuldigung', 'danach', 'Hunger']) { await o.p.locator('#capText .wd', { hasText: new RegExp('^' + x + '$') }).click({ timeout: 2000 }).catch(() => { ok = false; }); ok = ok && await o.p.evaluate(() => { const a = document.getElementById('word').getBoundingClientRect(); return a.width > 0 && a.left >= 0 && a.right <= innerWidth && a.top >= 0 && a.bottom <= innerHeight; }); }
      check('T71o-' + w, `Every word can be tapped and the card fits at ${w} × ${h}`, ok); await o.ctx.close(); }
    const { p: q, ctx: c2 } = await setup(b, { state: { ...USER, added: ['Brücke'], stats: { brücke: { c: 6, s: 6, t: Date.now() } }, callWords: [{ at: Date.now(), text: '', looked: ['Brücke'] }] } });
    check('T71p', 'The app counts a word looked up in a call as one to practise more', await q.evaluate(() => JSON.parse(localStorage['lena:stats'])['brücke'].k) === 1); await c2.close();
  },
  async T72_widget_calls_lena(b){
    const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, days = [day(3), day(2), day(1)];
    const go = async (state, q = '&go=call') => { const { p, ctx, log } = await setup(b, { fb: true, query: '?app=android&av=6&avn=1.5&wt=abcdefghijklmnopqrstuvwx12', uid: 'u1', email: 'x@gmail.com', state: { onboarded: true, coachSeen: 3, achInit: true, days, ...state }, server: { onboarded: true, coachSeen: 3, days, ...state, updatedAt: Date.now() + 1e6 } });
      await p.route('**/labs/voice-test.html*', r => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>call</title><p>call page</p>' }));
      if (q) await p.goto(p.url() + q); await p.waitForTimeout(2000); return { p, ctx, log }; };
    const G = { key: 'gem-key', provider: 'gemini' };
    let r = await go(G); check('T72a', "Call Lena on the widget opens the call, once you're signed in", /voice-test\.html/.test(r.p.url()), r.p.url());
    await r.p.goBack(); await r.p.waitForTimeout(2000); check('T72b', "Coming back from that call shows Lena's home and does not call again", !/voice-test/.test(r.p.url()) && !/go=call/.test(r.p.url()) && /app=android/.test(r.p.url()), r.p.url()); await r.ctx.close();
    r = await go({ key: '', provider: 'gemini' }); check('T72c', 'Without a key it opens Settings instead of a broken call', !/voice-test/.test(r.p.url()) && await vis(r.p, 'settings'), r.p.url()); await r.ctx.close();
    r = await go(G, ''); await r.p.waitForTimeout(2000); const w = await r.p.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('__fs_widgets_abcdefghijklmnopqrstuvwx12')).json));
    check('T72d', 'Opening Lena normally does not call; the widget is told the days in a row and the last practice day', !/voice-test/.test(r.p.url()) && w.streak === 3 && w.last === days[2], JSON.stringify([w.streak, w.last]));
    check('T72e', "The app's own version name is shown, no JS errors", /app 1\.5/.test(await r.p.textContent('#ver1')) && !r.log.errs.length, r.log.errs.join(' | '));
    await r.ctx.close(); const fs = require('fs'), root = require('path').join(__dirname, '..'), icons = JSON.parse(fs.readFileSync(root + '/manifest.webmanifest')).icons, sizes = icons.map(i => { const f = fs.readFileSync(root + '/' + i.src); return f.readUInt32BE(16) + 'x' + f.readUInt32BE(20) === i.sizes; });
    check('T72f', 'Every icon the app names exists in its size, with separate versions for phones that crop icons', sizes.length === 4 && sizes.every(Boolean) && icons.map(i => i.purpose).join() === 'any,maskable,any,maskable', sizes.join());
  },
  async T18_visual_all(b){
    for (const scheme of ['light', 'dark']) for (const w of [360, 412]) {
      const { p, ctx } = await setup(b, { state: { ...USER, theme: scheme }, scheme, w, h: w === 360 ? 740 : 915 });
      const tag = scheme + w;
      await p.screenshot({ path: SHOTS + `home_${tag}.png` });
      const o1 = await overflow(p);
      await open(p, 'chat'); await p.waitForTimeout(600); await p.screenshot({ path: SHOTS + `chat_${tag}.png` });
      await p.click('#backBtn'); await open(p, 'news'); await p.waitForTimeout(1200); await p.screenshot({ path: SHOTS + `news_${tag}.png` });
      const o2 = await overflow(p);
      await open(p, 'you'); await p.waitForTimeout(400); await p.screenshot({ path: SHOTS + `you_${tag}.png` });
      const o3 = await overflow(p);
      check('T18-' + tag, `No sideways scrolling at ${w}px (${scheme})`, Math.max(o1, o2, o3) <= 0, [o1, o2, o3].join(','));
      await ctx.close();
    }
  },
};

(async () => {
  require('fs').mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch();
  const only = process.argv[2];
  for (const [name, fn] of Object.entries(tests)) {
    if (only && !name.startsWith(only)) continue;
    try { await fn(b); } catch (e) { check(name, 'CRASHED', false, e.message.split('\n')[0]); }
  }
  await b.close();
  for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.id.padEnd(12) + r.name + (r.note && !r.ok ? '  — ' + r.note : ''));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
  require('fs').writeFileSync(require('path').join(__dirname, '.build/results.json'), JSON.stringify(results, null, 1));
})();
