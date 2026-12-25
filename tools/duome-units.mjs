// Step 2 of 2: out.txt → units.json [{t: unit title, w: [[German, English]]}] in course order. The result is personal data: keep it out of this public repo (Lena loads it from a file).
import fs from 'fs';
const lines = fs.readFileSync('out.txt','utf8').split('\n').filter(l => !/^=== page|German Vocabulary @ duome\.eu|^https:\/\/duome|^German from English$|^a-z|^search words/.test(l));
const units = []; let cur = null, entry = null, titleOpen = false;
for (const l of lines) {
  const p = l.split('§').map(x => x.trim()).filter(Boolean);
  if (!p.length) continue;
  if (/^\d{1,3}$/.test(p[0]) && (!cur || +p[0] === cur.n + 1) && !p.some(x => x.startsWith('- '))) {
    cur = { n: +p[0], t: p[1] || '', tag: p[2] || '', w: [], hl: p[1] && !p[2] ? [p[1]] : [] }; units.push(cur); entry = null; titleOpen = !p[2]; continue;
  }
  if (titleOpen && cur && !p.some(x => x.startsWith('- ')) ) { if (p[1]) { cur.hl.push(p[0]); cur.t = cur.hl.join(' '); cur.tag = p[1]; titleOpen = false; } else cur.hl.push(p[0]); continue; }
  if (titleOpen && cur) { if (cur.hl.length > 1) { cur.tag = cur.hl.pop(); } cur.t = cur.hl.join(' '); }
  titleOpen = false;
  for (let i = 0; i < p.length; i++) {
    if (p[i + 1] && p[i + 1].startsWith('-') && !p[i].startsWith('-')) { entry = { de: p[i], en: p[i + 1].replace(/^-\s*/, '') }; cur.w.push(entry); i++; }
    else if (p[i].startsWith('- ') && entry === null) {}
    else if (entry) entry.en += ' ' + p[i];
  }
}
const clean = en => { const out = []; for (let x of en.replace(/\s+/g,' ').split(/,\s*/)) { x = x.trim(); if (!x || /'s$|s'$|’s$/.test(x) || x.length > 28) continue; if (!out.some(o => o.toLowerCase() === x.toLowerCase())) out.push(x); if (out.length >= 3) break; } return out.join(', '); };
const data = units.map(u => ({ t: u.t, w: u.w.map(e => [e.de, clean(e.en)]) }));
console.log(units.length, data.reduce((s,u)=>s+u.w.length,0));
data.slice(0,4).forEach((u,i)=>console.log(i+1, u.t, '|', units[i].tag, '|', u.w.slice(0,5).map(x=>x.join('=')).join('; ')));
console.log(data.filter(u=>!u.t).length, 'untitled'); [133,134,309].forEach(i=>console.log(i+1, data[i].t,'|',units[i].tag, data[i].w.length));
const all = data.flatMap(u=>u.w.map(x=>x[0])); console.log('unique', new Set(all.map(x=>x.toLowerCase())).size);
fs.writeFileSync('units.json', JSON.stringify(data));
