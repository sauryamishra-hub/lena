// Step 1 of 2: text of a saved duome.eu "vocabulary by skill" PDF → out.txt (needs pdfjs-dist). Run: node duome-pdf-text.mjs <file.pdf>
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'fs';
const data = new Uint8Array(fs.readFileSync(process.argv[2]));
const doc = await pdfjs.getDocument({ data }).promise;
let out = [];
for (let i = 1; i <= doc.numPages; i++) {
  const pg = await doc.getPage(i); const tc = await pg.getTextContent();
  let last = null, line = '';
  for (const it of tc.items) { const y = Math.round(it.transform[5]); if (last !== null && Math.abs(y - last) > 2) { out.push(line); line = ''; } line += (line && it.str ? '§' : '') + it.str; last = y; }
  out.push(line); out.push('=== page ' + i);
}
fs.writeFileSync('out.txt', out.join('\n'));
console.log(doc.numPages, out.length);
