// Cuts a parts sheet (from an image AI) into one transparent PNG per part, using a headless browser canvas.
//   node tools/cut-parts.js <sheet.png> <outDir> [--key] [--grid=6x2] [--merge=8] [--min=400]
// --key        background is a flat colour (white or skin): remove it by flood fill from the edges, soft edge
// --grid=CxR   cut into a grid of cells instead of finding parts (mouth charts); each cell's border colour is keyed out
// --keyall     also remove enclosed near-white areas (hair with a face hole; never for eyes or teeth)
// --merge=N    pixels closer than ~N px join one part (hair strands, freckles)
// --min=A      ignore parts smaller than A pixels (specks, the Gemini sparkle mark)
// Writes <outDir>/<stem>-<n>.png, <stem>.json (boxes) and <stem>-index.png (numbered preview).
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [src, outDir] = process.argv.slice(2);
const opt = k => { const a = process.argv.find(x => x.startsWith('--' + k)); return a ? (a.split('=')[1] ?? true) : undefined; };
if (!src || !outDir) { console.log('usage: node tools/cut-parts.js <sheet.png> <outDir> [--key] [--grid=6x2] [--merge=8] [--min=400]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const stem = path.basename(src, '.png');

(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  const res = await pg.evaluate(async ({ url, key, keyall, grid, merge, min }) => {
    const img = new Image(); img.src = url; await img.decode();
    const W = img.width, H = img.height, cv = new OffscreenCanvas(W, H), cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0); const id = cx.getImageData(0, 0, W, H), D = id.data;
    const dist = (i, c) => Math.hypot(D[i] - c[0], D[i + 1] - c[1], D[i + 2] - c[2]);
    // remove a flat background connected to the edges of a region, with a soft edge
    function keyOut(x0, y0, x1, y1, tol = 20, soft = 40){
      const bg = []; for (let x = x0; x < x1; x += 3) bg.push((y0 * W + x) * 4, ((y1 - 1) * W + x) * 4);
      for (let y = y0; y < y1; y += 3) bg.push((y * W + x0) * 4, (y * W + x1 - 1) * 4);
      const med = [0, 1, 2].map(k => bg.map(i => D[i + k]).sort((a, b) => a - b)[bg.length >> 1]);
      const seen = new Uint8Array(W * H), q = [];
      const push = (x, y) => { if (x < x0 || y < y0 || x >= x1 || y >= y1) return; const p = y * W + x; if (seen[p]) return; seen[p] = 1; if (dist(p * 4, med) < tol + soft) q.push(p); };
      for (let x = x0; x < x1; x++) { push(x, y0); push(x, y1 - 1); } for (let y = y0; y < y1; y++) { push(x0, y); push(x1 - 1, y); }
      while (q.length) { const p = q.pop(), i = p * 4, d = dist(i, med);
        const al = Math.min(D[i + 3], d < tol ? 0 : Math.round(255 * (d - tol) / soft)); D[i + 3] = al;
        if (al > 0 && al < 255) { const a = al / 255; for (let j = 0; j < 3; j++) D[i + j] = Math.max(0, Math.min(255, Math.round((D[i + j] - med[j] * (1 - a)) / a))); }
        if (d < tol) { const x = p % W, y = (p / W) | 0; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); } }
      return med;
    }
    const parts = [];
    if (grid) {
      const [gc, gr] = grid.split('x').map(Number), cw = W / gc, ch = H / gr;
      for (let r = 0; r < gr; r++) for (let c = 0; c < gc; c++) {
        const x0 = Math.round(c * cw) + 3, y0 = Math.round(r * ch) + 3, x1 = Math.round((c + 1) * cw) - 3, y1 = Math.round((r + 1) * ch) - 3;
        keyOut(x0, y0, x1, y1, 18, 30); parts.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      }
      cx.putImageData(id, 0, 0);
    } else {
      if (key) keyOut(0, 0, W, H);
      if (keyall) { const c = [D[0], D[1], D[2]]; for (let i = 0; i < D.length; i += 4) { const d = Math.hypot(D[i] - 255, D[i + 1] - 255, D[i + 2] - 255); if (d < 48) { const al = Math.min(D[i + 3], d < 26 ? 0 : Math.round(255 * (d - 26) / 22)); D[i + 3] = al; if (al > 0) { const a = al / 255; for (let j = 0; j < 3; j++) D[i + j] = Math.max(0, Math.min(255, Math.round((D[i + j] - 255 * (1 - a)) / a))); } } } }
      cx.putImageData(id, 0, 0);
      // components on a coarse mask, so nearby bits merge
      const s = Math.max(2, Math.round(merge / 2)), gw = Math.ceil(W / s), gh = Math.ceil(H / s), m = new Uint8Array(gw * gh);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (D[(y * W + x) * 4 + 3] > 40) m[((y / s) | 0) * gw + ((x / s) | 0)] = 1;
      const lab = new Int32Array(gw * gh).fill(-1); let n = 0; const boxes = [];
      for (let p = 0; p < gw * gh; p++) if (m[p] && lab[p] < 0) {
        const st = [p]; lab[p] = n; const bx = { x0: 1e9, y0: 1e9, x1: -1, y1: -1, px: 0 };
        while (st.length) { const q = st.pop(), x = q % gw, y = (q / gw) | 0; bx.px++;
          bx.x0 = Math.min(bx.x0, x); bx.y0 = Math.min(bx.y0, y); bx.x1 = Math.max(bx.x1, x); bx.y1 = Math.max(bx.y1, y);
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const r = yy * gw + xx; if (m[r] && lab[r] < 0) { lab[r] = n; st.push(r); } } }
        boxes.push(bx); n++;
      }
      boxes.forEach((bx, k) => { if (bx.px * s * s < min) return;
        const pad = 6, x0 = Math.max(0, bx.x0 * s - pad), y0 = Math.max(0, bx.y0 * s - pad), x1 = Math.min(W, (bx.x1 + 1) * s + pad), y1 = Math.min(H, (bx.y1 + 1) * s + pad);
        parts.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, label: k, s, gw }); });
      // keep only this part's own pixels inside its box
      parts.forEach(p => { p.mask = []; });
      var labels = lab, gW = gw, S = s;
    }
    const out = parts.map((p, i) => {
      const c = new OffscreenCanvas(p.w, p.h), x = c.getContext('2d'); x.drawImage(cv, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h);
      if (p.label !== undefined) { const d = x.getImageData(0, 0, p.w, p.h);
        for (let yy = 0; yy < p.h; yy++) for (let xx = 0; xx < p.w; xx++) { const gx = ((p.x + xx) / S) | 0, gy = ((p.y + yy) / S) | 0; if (labels[gy * gW + gx] !== p.label) d.data[(yy * p.w + xx) * 4 + 3] = 0; }
        x.putImageData(d, 0, 0); }
      return c.convertToBlob().then(bl => bl.arrayBuffer()).then(ab => ({ i, box: { x: p.x, y: p.y, w: p.w, h: p.h }, png: Array.from(new Uint8Array(ab)) }));
    });
    // numbered preview
    const pv = new OffscreenCanvas(W, H), px = pv.getContext('2d');
    for (let y = 0; y < H; y += 24) for (let x = 0; x < W; x += 24) { px.fillStyle = ((x + y) / 24) % 2 ? '#bbb' : '#eee'; px.fillRect(x, y, 24, 24); }
    px.drawImage(cv, 0, 0); px.font = `bold ${Math.round(W / 40)}px sans-serif`;
    parts.forEach((p, i) => { px.strokeStyle = '#e00'; px.lineWidth = 3; px.strokeRect(p.x, p.y, p.w, p.h); px.fillStyle = '#e00'; px.fillText(String(i), p.x + 6, p.y + W / 40 + 4); });
    const pvb = await pv.convertToBlob(); const pva = Array.from(new Uint8Array(await pvb.arrayBuffer()));
    return { W, H, parts: await Promise.all(out), preview: pva };
  }, { url: 'data:image/png;base64,' + fs.readFileSync(src).toString('base64'), key: !!opt('key'), keyall: !!opt('keyall'), grid: opt('grid'), merge: +(opt('merge') || 8), min: +(opt('min') || 400) });
  res.parts.forEach(p => fs.writeFileSync(path.join(outDir, `${stem}-${p.i}.png`), Buffer.from(p.png)));
  fs.writeFileSync(path.join(outDir, `${stem}-index.png`), Buffer.from(res.preview));
  fs.writeFileSync(path.join(outDir, `${stem}.json`), JSON.stringify({ src: path.basename(src), W: res.W, H: res.H, parts: res.parts.map(p => p.box) }, null, 1));
  console.log(`${stem}: ${res.parts.length} parts → ${outDir}`);
  await b.close();
})();
