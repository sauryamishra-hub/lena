// Plumbing check for labs/voice-test.html with a fake Gemini Live socket and a fake microphone.
// Run: node tests/voice-lab.js
const { chromium } = require('playwright');
const path = require('path');
const URL_ = require('url').pathToFileURL(path.join(__dirname, '..', 'labs', 'voice-test.html')).href;
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 820 } });
  await ctx.addInitScript(() => {
    try { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('lena:brief', JSON.stringify({ at: Date.now(), level: 'A1', words: 80, duo: 12, rules: 'WORD CHOICE\n- test rules', text: 'WORDS THE LEARNER KNOWS: gut, gehen\nFRESH FROM DUOLINGO (newest first): Brot', known: ['gut', 'gehen', 'Brot', 'Wie geht es dir'] })); } } catch {}
    window.__sent = []; window.__n = 0;
    const pcm = () => { const b = new Uint8Array(4800); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
    window.WebSocket = class { constructor(u){ this.url = u; this.readyState = 0; window.__ws = this; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 20); }
      send(d){ const m = JSON.parse(d); window.__sent.push(m); const say = o => setTimeout(() => this.onmessage({ data: JSON.stringify(o) }), 30);
        if (m.setup) say({ setupComplete: {} });
        const reply = () => { say({ toolCall: { functionCalls: [{ id: 'f1', name: 'set_mood', args: { mood: 'amused', fix: { better: 'Mir geht es gut.', why: 'test' }, wrong: ['gehen'], taught: [{ de: 'müde', en: 'tired' }] } }] } });
          say({ serverContent: { outputTranscription: { text: window.__n++ ? 'Hallo! Die Brücke über dem Fluss ist schön.' : 'Hallo! Wie geht es dir?' }, modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm() } }] } } });
          setTimeout(() => this.onmessage({ data: JSON.stringify({ serverContent: { turnComplete: true } }) }), 120); };
        if (m.realtimeInput && m.realtimeInput.text) reply();
        if (m.realtimeInput && m.realtimeInput.activityEnd) { say({ serverContent: { inputTranscription: { text: window.__said2 ? 'Was? Langsamer bitte.' : 'Mir geht es gut.' } } }); reply(); } }
      close(c){ this.readyState = 3; this.onclose && this.onclose({ code: c || 1000, reason: '' }); } };
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss(); }); p.on('console', m => m.type() === 'error' && !/URL scheme "file" is not supported|Failed to fetch/.test(m.text()) && errs.push(m.text())); // the Rive file can't load from file://
  await p.goto(URL_);
  const levelSel = await p.inputValue('#level'); await p.fill('#key', 'test-key'); await p.selectOption('#level', 'preA1'); await p.selectOption('#turns', 'tap'); await p.click('#closePanel'); await p.waitForTimeout(300); await p.click('#call'); await p.waitForTimeout(600);
  const setup = await p.evaluate(() => window.__sent[0].setup);
  const greet = await p.textContent('#capLena');
  await p.click('#mic'); await p.waitForTimeout(500);
  const listening = await p.textContent('#status');
  const audioChunks = await p.evaluate(() => window.__sent.filter(m => m.realtimeInput && m.realtimeInput.audio).length);
  await p.click('#mic'); await p.waitForTimeout(600);
  const you = await p.textContent('#capYou'), mood = await p.textContent('#mood'), stats = await p.textContent('#stats');
  const sent = await p.evaluate(() => window.__sent.map(m => Object.keys(m.realtimeInput || m)[0]));
  const words = await p.evaluate(() => JSON.parse(localStorage.getItem('voicetest:words') || '{}'));
  const wordsShown = await p.textContent('#words');
  const queue = await p.evaluate(() => JSON.parse(localStorage.getItem('lena:callWords') || '[]')), briefNote = await p.textContent('#briefNote');
  await p.screenshot({ path: path.join(__dirname, '.build', 'shots', 'voice-lab.png') });
  await p.click('#call'); await p.waitForTimeout(200);
  await p.evaluate(() => window.__said2 = 1); await p.click('#gear'); await p.selectOption('#level', 'A2'); await p.click('#closePanel'); await p.waitForTimeout(300); await p.click('#call'); await p.waitForTimeout(700); await p.click('#mic'); await p.waitForTimeout(300); await p.click('#mic'); await p.waitForTimeout(700);
  const notes = await p.evaluate(() => window.__sent.filter(m => m.clientContent).map(m => m.clientContent.turns[0].parts[0].text)), gloss = await p.textContent('#capGloss'), setup2 = await p.evaluate(() => window.__sent.filter(m => m.setup).at(-1).setup);
  await p.click('#call'); await p.waitForTimeout(200);
  const queue2 = await p.evaluate(() => JSON.parse(localStorage.getItem('lena:callWords') || '[]'));
  const checks = [
    ['setup asks for audio, German, voice, transcripts, manual turns, mood tool', setup.model === 'models/gemini-live-1' && setup.generationConfig.responseModalities[0] === 'AUDIO' && setup.generationConfig.speechConfig.languageCode === 'de-DE' && setup.inputAudioTranscription && setup.outputAudioTranscription && setup.realtimeInputConfig.automaticActivityDetection.disabled === true && setup.tools[0].functionDeclarations[0].name === 'set_mood'],
    ['Lena greets on pick-up (caption shown)', /Wie geht es dir/.test(greet)],
    ['Talk → listening, mic audio streamed as 16 kHz PCM', /Listening/.test(listening) && audioChunks > 0],
    ['Send → activityStart … activityEnd, your line + Lena reply shown', sent.includes('activityStart') && sent.includes('activityEnd') && /Mir geht es gut/.test(you)],
    ['Mood tool answered and shown', /amused/.test(mood) && sent.includes('toolResponse')],
    ['Stats count turns and latency', /turns 2/.test(stats) && /median \d/.test(stats)],
    ['Pre-A1 level gives the complete-beginner instructions', /COMPLETE BEGINNER/.test(setup.systemInstruction.parts[0].text)],
    ['Your words: "Mir geht es gut" counted by base form (geht → gehen); Lena\'s words not counted', words.gut && words.gut.n === 1 && words.gehen && words.gehen.n === 1 && words.mir && !words.wie],
    ['Lena gets the app\'s word brief (rules + fresh Duolingo words) and the mood tool asks for wrong/taught words', /WORD CHOICE/.test(setup.systemInstruction.parts[0].text) && /FRESH FROM DUOLINGO/.test(setup.systemInstruction.parts[0].text) && setup.tools[0].functionDeclarations[0].parameters.properties.taught && setup.tools[0].functionDeclarations[0].parameters.properties.wrong],
    ['Your line goes back to the app with wrong and taught words', queue.some(q => /Mir geht es gut/.test(q.text) && q.wrong.includes('gehen') && q.taught.some(t => t.de === 'müde'))],
    ['The call is recorded for the app (length, turns) and a noticed mistake goes back too', queue2.some(q => q.call && q.call.turns >= 1 && q.call.sec >= 0) && queue.some(q => q.fixes && q.fixes[0] && q.fixes[0].better === 'Mir geht es gut.')],
    ['Level follows the app (brief says A1) until changed by hand', levelSel === 'A1'],
    ['Known-words rule comes first and last in Lena\'s instructions, with a pace', /^MOST IMPORTANT RULE/.test(setup.systemInstruction.parts[0].text) && /REMEMBER: known words only/.test(setup.systemInstruction.parts[0].text) && /PACE: speak/.test(setup.systemInstruction.parts[0].text)],
    ['Unknown words Lena used are shown with their meaning and she gets a note', /Brücke = /.test(gloss) && /Fluss/.test(gloss) && notes.some(n => /not on the learner's list: .*Brücke/.test(n)), gloss + ' | ' + notes.join(' / ')],
    ['"Was? Langsamer bitte" makes Lena slow down (note sent)', notes.some(n => /did not understand\. From now on speak very slowly/.test(n) || /did not understand\. From now on speak/.test(n))],
    ['The panel says Lena uses your word list', /80 words, 12 from Duolingo/.test(briefNote)],
    ['Your words list shows the counts', /gehen/.test(wordsShown) && /1×/.test(wordsShown)],
    ['No JS errors', !errs.length],
  ];
  for (const [n, ok, why] of checks) console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || !why ? '' : '  — ' + why));
  if (errs.length) console.log(errs.join('\n'));
  console.log(stats);
  await b.close();
})();
