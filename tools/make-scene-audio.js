// Records Lena's lines for a scripted scene once, with Gemini TTS, into labs/scene-audio/<scene>/<line>.wav.
// After that the scene plays with no AI calls. Re-run any time: it only records lines that are new or changed.
//
//   PowerShell:  $env:GEMINI_API_KEY = "<your key>"; node tools/make-scene-audio.js hallo
//
// Free TTS limits are small; if it stops on a limit, run it again later and it continues where it stopped.
const fs = require('fs'), path = require('path');
const sceneId = process.argv[2] || 'hallo';
const key = process.env.GEMINI_API_KEY;
if (!key) { console.error('Set GEMINI_API_KEY first (see the top of this file).'); process.exit(1); }

global.window = {};
require(path.join(__dirname, '..', 'labs', 'scenes', sceneId + '.js'));
const SC = window.LENA_SCENES[sceneId];
if (!SC) { console.error('No scene "' + sceneId + '" in labs/scenes/' + sceneId + '.js'); process.exit(1); }

// Must match hash()/lineHash() in labs/scene.html
function hash(s){ let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
const lineHash = id => hash(SC.voice + '|' + SC.style + '|' + SC.lines[id].say);

const dir = path.join(__dirname, '..', 'labs', 'scene-audio', sceneId);
fs.mkdirSync(dir, { recursive: true });
const manPath = path.join(dir, 'manifest.json');
const manifest = fs.existsSync(manPath) ? JSON.parse(fs.readFileSync(manPath, 'utf8')) : {};

function wav(pcm, rate){
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
async function ttsModel(){
  const j = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`).then(r => r.json());
  const names = (j.models || []).filter(x => /tts/i.test(x.name) && (x.supportedGenerationMethods || ['generateContent']).includes('generateContent')).map(x => x.name.replace(/^models\//, ''));
  return names.find(n => /flash/i.test(n) && !/preview/i.test(n)) || names.find(n => /flash/i.test(n)) || names[0] || 'gemini-2.5-flash-preview-tts';
}

(async () => {
  const model = await ttsModel();
  const ids = Object.keys(SC.lines), todo = ids.filter(id => manifest[id] !== lineHash(id) || !fs.existsSync(path.join(dir, id + '.wav')));
  // drop clips for lines that no longer exist
  for (const id of Object.keys(manifest)) if (!SC.lines[id]) { delete manifest[id]; try { fs.unlinkSync(path.join(dir, id + '.wav')); } catch {} }
  console.log(`${SC.title}: ${ids.length} lines, ${todo.length} to record with ${model}`);
  let made = 0;
  for (const id of todo) {
    process.stdout.write(`  ${id} … `);
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: SC.style + SC.lines[id].say }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: SC.voice } } } } }),
    });
    const j = await r.json().catch(() => ({}));
    const part = (j.candidates?.[0]?.content?.parts || []).find(x => x.inlineData && x.inlineData.data);
    if (!r.ok || !part) {
      console.log('stopped');
      console.log(`  ${(j.error && j.error.message) || 'HTTP ' + r.status + (part ? '' : ', no audio')}`.slice(0, 300));
      break;
    }
    const rate = +(((part.inlineData.mimeType || '').match(/rate=(\d+)/) || [])[1] || 24000);
    const out = wav(Buffer.from(part.inlineData.data, 'base64'), rate);
    fs.writeFileSync(path.join(dir, id + '.wav'), out);
    manifest[id] = lineHash(id); made++;
    fs.writeFileSync(manPath, JSON.stringify(manifest, null, 1));
    console.log(`${(out.length / 1024).toFixed(0)} KB`);
    await new Promise(r => setTimeout(r, 1500)); // stay under per-minute limits
  }
  fs.writeFileSync(manPath, JSON.stringify(manifest, null, 1));
  const left = ids.filter(id => manifest[id] !== lineHash(id)).length;
  console.log(`Recorded ${made}. ${left ? left + ' still to record; run again later.' : 'All lines recorded.'}`);
})();
