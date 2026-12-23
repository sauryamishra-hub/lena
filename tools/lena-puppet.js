// Builds a Rive cut-out puppet of Lena from AI-made parts sheets (cut with tools/cut-parts.js).
//   node tools/lena-puppet.js <set> preview [pose]   → art/rig-shots/<set>/preview-<pose>.png (+ the hero beside it)
//   node tools/lena-puppet.js <set> build            → rig/lena-<set>/ (img/*.webp, scene.rml, rive.yaml)
// <set> is chatgpt or gemini. The layout (where each part sits) is rig/lena-<set>/layout.json; it is the source.
// The rig logic (view model, layers, moods, blinks, mouths, gestures) matches rig/lena (see the lena-rig skill).
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [set, mode = 'preview', poseArg = 'neutral'] = process.argv.slice(2);
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'rig', 'lena-' + set);
const L = JSON.parse(fs.readFileSync(path.join(DIR, 'layout.json'), 'utf8'));
const ART = 'G:/My Drive/German/lena-art';
const W = L.artboard[0], H = L.artboard[1];

// ---------- poses (what the preview and the rig show for each mood/state) ----------
const MOODS = [
  ['neutral', { brow: [[0, 0], [0, 0]], eye: 'normal', mouth: 'rest', blush: .55 }],
  ['amused', { brow: [[-3, 0], [-3, 0]], eye: 'normal', mouth: 'grin', blush: .9 }],
  ['impressed', { brow: [[-9, 0], [-9, 0]], eye: 'wide', mouth: 'ooh', blush: .6 }],
  ['puzzled', { brow: [[2, -8], [-10, 6]], eye: 'normal', mouth: 'wavy', blush: .5, tilt: 5 }],
  ['sympathetic', { brow: [[-2, 12], [-2, -12]], eye: 'soft', mouth: 'soft', blush: .65 }],
  ['surprised', { brow: [[-15, 0], [-15, 0]], eye: 'wide', mouth: 'gasp', blush: .6 }]];
const STATES = [['listening', 2, { brow: [[-4, 0], [-4, 0]], eye: 'normal', mouth: 'smile', blush: .55, tilt: 3.5 }],
                ['thinking', 3, { brow: [[-8, 6], [2, -3]], eye: 'normal', mouth: 'side', blush: .5, tilt: -3 }]];
const POSES = Object.fromEntries([...MOODS, ...STATES.map(([n, , o]) => [n, o])]);
const EXPR = L.exprMouths; // expression mouth → { m: viseme index, r: rotation°, dx, sx }

// ---------- image work in a headless browser ----------
async function withPage(fn){ const b = await chromium.launch(); const p = await b.newPage(); try { return await fn(p); } finally { await b.close(); } }
const dataUrl = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const PARTS_PAGE = async p => p.evaluate(() => {
  window.IMG = {}; window.PC = {}; window.load = async u => { if (IMG[u]) return IMG[u]; const i = new Image(); i.src = u; await i.decode(); return IMG[u] = i; };
  window.loadFile = async (key, u) => { if (u) IMG[key] = await load(u); return IMG[key]; };
  window.scaled = async (u, s, flip, blend, fadeTop) => { const i = await load(u); const w = Math.max(1, Math.round(i.width * s)), h = Math.max(1, Math.round(i.height * s));
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (flip) { x.translate(0, h); x.scale(1, -1); } x.drawImage(i, 0, 0, w, h);
    if (blend) { const d = x.getImageData(0, 0, w, h), D = d.data, [sk, fe, tol] = blend;
      // the part's own skin: the commonest opaque light colour
      const hist = {}; for (let q = 0; q < D.length; q += 16) if (D[q + 3] > 230 && D[q] > 150) { const k = (D[q] >> 3) + ',' + (D[q + 1] >> 3) + ',' + (D[q + 2] >> 3); hist[k] = (hist[k] || 0) + 1; }
      const own = Object.entries(hist).sort((a, b) => b[1] - a[1])[0][0].split(',').map(v => +v * 8 + 4);
      // distance of each pixel to the transparent outside (chamfer)
      const dist = new Float32Array(w * h); for (let p = 0; p < w * h; p++) dist[p] = D[p * 4 + 3] < 128 ? 0 : 1e9;
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const p = y * w + xx; if (xx) dist[p] = Math.min(dist[p], dist[p - 1] + 1); if (y) dist[p] = Math.min(dist[p], dist[p - w] + 1); if (xx === 0 || y === 0 || xx === w - 1 || y === h - 1) dist[p] = Math.min(dist[p], 1); }
      for (let y = h - 1; y >= 0; y--) for (let xx = w - 1; xx >= 0; xx--) { const p = y * w + xx; if (xx < w - 1) dist[p] = Math.min(dist[p], dist[p + 1] + 1); if (y < h - 1) dist[p] = Math.min(dist[p], dist[p + w] + 1); }
      for (let p = 0; p < w * h; p++) { const q = p * 4, dd = Math.hypot(D[q] - own[0], D[q + 1] - own[1], D[q + 2] - own[2]), sim = Math.max(0, 1 - dd / tol);
        for (let j = 0; j < 3; j++) D[q + j] = Math.max(0, Math.min(255, D[q + j] + (sk[j] - own[j]) * sim));
        D[q + 3] = Math.round(D[q + 3] * (1 - sim * Math.max(0, 1 - dist[p] / fe))); }
      x.putImageData(d, 0, 0); }
    if (fadeTop) { const d = x.getImageData(0, 0, w, Math.min(h, fadeTop)), D = d.data; for (let y = 0; y < Math.min(h, fadeTop); y++) for (let xx = 0; xx < w; xx++) D[(y * w + xx) * 4 + 3] *= Math.pow(y / fadeTop, 1.5); x.putImageData(d, 0, 0); }
    return c; };
  window.out = async (c, type) => { const b = await c.convertToBlob(type === 'webp' ? { type: 'image/webp', quality: .9 } : {}); return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(b); }); };
  // one mouth cell: find the lips, keep a soft oval around them, shift its skin to the head's skin
  window.mouth = async (sheet, grid, k, band, skin, s, join) => {
    const i = await load(sheet), [gc, gr] = grid; if (Array.isArray(band[0])) band = band[(k / gc) | 0]; const cw = i.width / gc, ch = i.height / gr, X0 = Math.round((k % gc) * cw) + 4, Y0 = Math.round(((k / gc) | 0) * ch) + 4, w = Math.round(cw) - 8, h = Math.round(ch) - 8;
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(i, X0, Y0, w, h, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), D = d.data;
    const sk = [0, 1, 2].map(j => { const v = []; for (let y = 4; y < h * .25; y += 3) for (let xx = 4; xx < w - 4; xx += 3) v.push(D[(y * w + xx) * 4 + j]); v.sort((a, b) => a - b); return v[v.length >> 1]; });
    // the cell's skin: sample the cheeks beside the mouth row
    const sk2 = [0, 1, 2].map(j => { const v = []; const y0 = Math.round(h * (band[0] + band[1]) / 2); for (let y = y0 - 10; y < y0 + 10; y += 2) for (const xx of [6, 10, 14, w - 15, w - 11, w - 7]) v.push(D[(y * w + xx) * 4 + j]); v.sort((a, b) => a - b); return v[v.length >> 1]; });
    // lip pixels anywhere in the band; then keep only what is joined to the middle of the cell
    // (the band's x limits only say where the mouth's middle may be, not how wide it is)
    const red0 = sk2[0] - sk2[1], yA = Math.round(h * band[0]), yB = Math.round(h * band[1]), M = new Uint8Array(w * h);
    for (let y = yA; y < yB; y++) for (let xx = 2; xx < w - 2; xx++) { const q = (y * w + xx) * 4, r = D[q] - D[q + 1], dk = (sk2[0] + sk2[1] + sk2[2]) - (D[q] + D[q + 1] + D[q + 2]);
      if (r - red0 > (band[7] || 26) || dk > (band[8] || 170)) M[y * w + xx] = 1; }
    // close small gaps (teeth between lips, thin corners) so one mouth is one shape
    const G = new Uint8Array(w * h); for (let y = yA; y < yB; y++) for (let xx = 3; xx < w - 3; xx++) { let on = 0; for (let dy = -3; dy <= 3 && !on; dy++) for (let dx = -3; dx <= 3; dx++) if (M[(y + dy) * w + xx + dx]) { on = 1; break; } G[y * w + xx] = on; }
    const xL = Math.round(w * (band[5] || .12)), xR = Math.round(w * (band[6] || .88)), seen = new Uint8Array(w * h), stack = [];
    for (let y = yA; y < yB; y++) for (let xx = Math.max(xL, Math.round(w * .4)); xx < Math.min(xR, Math.round(w * .6)); xx++) if (G[y * w + xx]) { seen[y * w + xx] = 1; stack.push(y * w + xx); }
    let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
    if (!join) { stack.length = 0; for (let y = yA; y < yB; y++) for (let xx = xL; xx < xR; xx++) if (M[y * w + xx]) { bx0 = Math.min(bx0, xx); by0 = Math.min(by0, y); bx1 = Math.max(bx1, xx); by1 = Math.max(by1, y); } }
    while (stack.length) { const p = stack.pop(), y = (p / w) | 0, xx = p % w;
      if (M[p]) { bx0 = Math.min(bx0, xx); by0 = Math.min(by0, y); bx1 = Math.max(bx1, xx); by1 = Math.max(by1, y); }
      for (const n of [p - 1, p + 1, p - w, p + w]) { const ny = (n / w) | 0; if (n >= 0 && n < w * h && ny >= yA && ny < yB && !seen[n] && G[n]) { seen[n] = 1; stack.push(n); } } }
    if (bx1 < 0) return null;
    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, rx = (bx1 - bx0) / 2 * (band[2] || 1.22) + 10, ry = (by1 - by0) / 2 * (band[3] || 1.25) + 8;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const q = (y * w + xx) * 4, e = Math.hypot((xx - cx) / rx, (y - cy) / ry);
      for (let j = 0; j < 3; j++) D[q + j] = Math.max(0, Math.min(255, D[q + j] + (skin[j] - sk2[j])));
      const f0 = band[4] || .55; if (e > f0) { const t = Math.min(1, (e - f0) / (1 - f0)); for (let j = 0; j < 3; j++) D[q + j] = Math.round(D[q + j] * (1 - t) + skin[j] * t); } D[q + 3] = e < f0 ? 255 : e > 1 ? 0 : Math.round(255 * Math.pow(1 - (e - f0) / (1 - f0), 1.6)); }
    x.putImageData(d, 0, 0);
    const ox = Math.max(0, Math.floor(cx - rx)), oy = Math.max(0, Math.floor(cy - ry)), ow = Math.min(w, Math.ceil(cx + rx)) - ox, oh = Math.min(h, Math.ceil(cy + ry)) - oy;
    const sw = Math.round(ow * s), sh = Math.round(oh * s), o = new OffscreenCanvas(sw, sh), ox2 = o.getContext('2d'); ox2.imageSmoothingQuality = 'high'; ox2.drawImage(c, ox, oy, ow, oh, 0, 0, sw, sh);
    // anchor: centre of the lips horizontally, top of the upper lip
    return { c: o, ax: (cx - ox) * s, ay: (by0 - oy) * s, lipW: (bx1 - bx0) * s };
  };
  window.skinAt = async (u, fx, fy) => { const i = await load(u); const c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(Math.round(i.width * fx) - 6, Math.round(i.height * fy) - 6, 12, 12).data; const s = [0, 0, 0]; for (let q = 0; q < d.length; q += 4) for (let j = 0; j < 3; j++) s[j] += d[q + j]; return s.map(v => Math.round(v / (d.length / 4))); };
});

// prepare every part at its final pixel size; returns { name: { url, w, h, ax, ay } } (ax/ay: where x/y in the layout sits)
async function prepare(p){
  await PARTS_PAGE(p);
  const parts = {};
  const skin = L.skin || await p.evaluate(([u, f]) => skinAt(u, f[0], f[1]), [dataUrl(path.join(ART, L.parts.head.src)), L.skinSample || [.5, .6]]);
  for (const [name, d] of Object.entries(L.parts)) {
    const src = path.join(ART, d.src);
    const R = Math.max(1, Math.min(L.res || 1, 1 / d.s));
    const [w, h] = await p.evaluate(async ([n, u, s, f, bl, ft]) => { const c = await scaled(u, s, f, bl, ft); PC[n] = c; return [c.width, c.height]; }, [name, dataUrl(src), d.s * R, !!d.flipY, d.blend ? [skin, d.blend[0] * R, d.blend[1]] : null, (d.fadeTop || 0) * R]);
    parts[name] = { w, h, r: R, ax: w * (d.ox ?? .5), ay: h * (d.oy ?? .5) };
  }
  const M = L.mouths, MR = Math.max(1, Math.min(L.res || 1, 1 / M.s)); const sheetUrl = dataUrl(path.join(ART, M.src)); await p.evaluate(u => load(u).then(i => { IMG.mouthSheet = i; }), sheetUrl);
  for (let k = 0; k < 12; k++) {
    const r = await p.evaluate(async ([g, k, b, sk, s, j]) => { IMG.__m = IMG.__m || IMG.mouthSheet; const m = await mouth('__m', g, k, b, sk, s, j); if (!m) return null; PC['mouth-' + k] = m.c; return { w: m.c.width, h: m.c.height, ax: m.ax, ay: m.ay, lipW: m.lipW }; },
      [M.grid, k, M.band, skin, M.s * MR, !!M.join]);
    if (!r) throw new Error('no lips found in mouth ' + k);
    r.r = MR; r.ax0 = r.ax; parts['mouth-' + k] = r;
  }
  return { parts, skin };
}

// ---------- preview: draw one pose with canvas, beside the hero ----------
async function preview(poseNames){
  await withPage(async p => {
    const { parts } = await prepare(p);
    for (const poseName of poseNames) {
    const pose = POSES[poseName] || POSES.neutral; const blink = poseName === 'blink' ? 'closed' : poseName === 'half' ? 'half' : null;
    const viseme = /^mouth-(\d+)$/.test(poseName) ? +poseName.split('-')[1] : null;
    const items = [];
    for (const n of L.order) {
      const add = (part, d, extra = {}) => items.push({ part, x: d.x + (extra.dx || 0), y: d.y + (extra.dy || 0), r: (d.r || 0) + (extra.r || 0), sx: extra.sx || 1, sy: extra.sy || 1, a: extra.a ?? 1, mode: d.mode });
      if (n === 'eyes') for (const side of ['L', 'R']) {
        const kind = blink || ({ normal: 'open', wide: 'open', happy: 'happy', soft: 'half' })[pose.eye]; const name = kind === 'happy' ? 'eyeClosed' + side : 'eye' + kind[0].toUpperCase() + kind.slice(1) + side;
        add(name, L.parts[name.replace('happy', 'Closed')] || L.parts[name], { sx: pose.eye === 'wide' && !blink ? 1.1 : 1, sy: pose.eye === 'wide' && !blink ? 1.1 : 1 }); }
      else if (n === 'brows') ['L', 'R'].forEach((side, i) => add('brow' + side, L.parts['brow' + side], { dy: pose.brow[i][0], r: pose.brow[i][1] }));
      else if (n === 'mouth') { const e = viseme !== null ? { m: viseme } : EXPR[pose.mouth]; const m = parts['mouth-' + e.m];
        items.push({ part: 'mouth-' + e.m, x: L.mouthAt[0] + (e.dx || 0), y: L.mouthAt[1], r: e.r || 0, sx: e.sx || 1, sy: 1, a: 1, anchor: [m.ax, m.ay] }); }
      else if (n === 'blushL' || n === 'blushR') add(n, L.parts[n], { a: pose.blush / .55 * (L.parts[n].a ?? 1) });
      else add(n, L.parts[n]);
    }
    const hero = dataUrl(path.join(ART, L.hero));
    const png = await p.evaluate(async ({ items, parts, W, H, hero, tilt, pivot }) => {
      const c = new OffscreenCanvas(W * 2 + 10, H), x = c.getContext('2d'); x.fillStyle = '#333'; x.fillRect(0, 0, c.width, H);
      const headParts = new Set(['hairBack', 'head', 'blushL', 'blushR', 'freckles', 'nose', 'eyes', 'brows', 'bangs', 'headband']);
      for (const it of items) {
        const pr = parts[it.part], bm = PC[it.part];
        x.save(); x.globalAlpha = it.a; if (it.mode === 'multiply') x.globalCompositeOperation = 'multiply';
        if (tilt && (headParts.has(it.part) || /^(eye|brow|mouth)/.test(it.part))) { x.translate(pivot[0], pivot[1]); x.rotate(tilt * Math.PI / 180); x.translate(-pivot[0], -pivot[1]); }
        x.translate(it.x, it.y); x.rotate(it.r * Math.PI / 180); x.scale(it.sx / (pr.r || 1), it.sy / (pr.r || 1));
        const [ax, ay] = it.anchor || [pr.ax, pr.ay]; x.drawImage(bm, -ax, -ay); x.restore();
      }
      const hi = await load(hero); const hs = Math.min(W / hi.width, H / hi.height); x.drawImage(hi, W + 10 + (W - hi.width * hs) / 2, (H - hi.height * hs) / 2, hi.width * hs, hi.height * hs);
      return out(c);
    }, { items, parts, W, H, hero, tilt: pose.tilt || 0, pivot: L.headPivot });
    const o = path.join(ROOT, 'art', 'rig-shots', set); fs.mkdirSync(o, { recursive: true });
    fs.writeFileSync(path.join(o, `preview-${poseName}.png`), Buffer.from(png, 'base64')); console.log('wrote art/rig-shots/' + set + '/preview-' + poseName + '.png');
    }
  });
}

// ---------- build: images + scene.rml ----------
async function build(){
  await withPage(async p => {
    const { parts } = await prepare(p);
    const img = path.join(DIR, 'img'); fs.rmSync(img, { recursive: true, force: true }); fs.mkdirSync(img, { recursive: true });
    for (const [n, pr] of Object.entries(parts)) {
      const webp = await p.evaluate(n => out(PC[n], 'webp'), n);
      fs.writeFileSync(path.join(img, n + '.webp'), Buffer.from(webp, 'base64'));
    }
    fs.writeFileSync(path.join(DIR, 'scene.rml'), sceneRml(parts));
    fs.writeFileSync(path.join(DIR, 'rive.yaml'), `name: lena-${set}\n`);
    fs.writeFileSync(path.join(DIR, '.gitignore'), 'build/\n');
    console.log('wrote rig/lena-' + set + '/scene.rml and ' + Object.keys(parts).length + ' images');
  });
}

function sceneRml(parts){
  let nid = 0, aid = 0; const id = () => `1:${++nid}`, assets = [], A = {};
  const asset = n => { if (!A[n]) { A[n] = `2:${++aid}`; assets.push(`<ImageAsset file="img/${n}.webp" name="${n}" id="${A[n]}"/>`); } return A[n]; };
  const I = {}; // named node ids
  const rad = d => +(d * Math.PI / 180).toFixed(4);
  // an image placed so that its anchor sits at (x, y); wrapped in a Node at (x, y) that moves/rotates it
  const windVerts = []; // { id, x, y, dx(t) } for the Wind layer
  const varuint = a => { const b = []; for (let v of a) { do { let c = v & 127; v >>>= 7; if (v) c |= 128; b.push(c); } while (v); } return Buffer.from(b).toString('base64'); };
  const meshFor = (n, pr, ox, oy, wd) => { const C = wd.cols || 4, R = wd.rows || 8, verts = [], tris = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const u = c / (C - 1), v = r / (R - 1); verts.push({ u, v, x: +((u - ox) * pr.w).toFixed(2), y: +((v - oy) * pr.h).toFixed(2), id: id() }); }
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = r * C + c, b = a + 1, d = a + C, e = d + 1;
      if ((r + c) % 2) tris.push(a, b, e, a, e, d); else tris.push(a, b, d, b, e, d); }
    const root = wd.root ?? .12, pow = wd.pow ?? 1.6, A = (wd.amp ?? 6) * (pr.r || 1), k = wd.wave ?? 2.4, ph = wd.phase ?? 0, side = wd.sides || 0;
    for (const p of verts) { let w = Math.pow(Math.max(0, (p.v - root) / (1 - root)), pow); if (side) w *= (1 - side) + side * Math.abs(2 * p.u - 1);
      if (w > .001) windVerts.push({ id: p.id, x: p.x, y: p.y, f: t => { const a = 2 * Math.PI * t, dx = A * w * (.72 * Math.sin(a - k * p.v + ph) + .28 * Math.sin(2 * a - 1.7 * k * p.v + 1.3 + ph)); return [dx, -Math.abs(dx) * .12 * (wd.lift ?? 1)]; } }); }
    return `<Mesh triangleIndexBytes="${varuint(tris)}" name="${n}-mesh" id="${id()}">${verts.map((p, i) => `<${(p.u === 0 || p.u === 1 || p.v === 0 || p.v === 1) ? 'ContourMeshVertex' : 'MeshVertex'} x="${p.x}" y="${p.y}" u="${+p.u.toFixed(4)}" v="${+p.v.toFixed(4)}" name="v${i}" id="${p.id}"/>`).join('')}</Mesh>`; };
  const image = (name, n, x, y, o = {}) => { const pr = parts[n]; const nodeId = I[name] = id();
    const ox = +(pr.ax / pr.w).toFixed(4), oy = +(pr.ay / pr.h).toFixed(4), wd = L.parts[n] && L.parts[n].wind;
    const img = `<Image originX="${ox}" originY="${oy}"${pr.r && pr.r !== 1 ? ` scaleX="${+(1 / pr.r).toFixed(5)}" scaleY="${+(1 / pr.r).toFixed(5)}"` : ''}${L.parts[n] && L.parts[n].mode ? ` blendModeValue="${L.parts[n].mode}"` : ''} assetId="${asset(n)}" name="${n}"`;
    return `<Node x="${x}" y="${y}"${o.r ? ` rotation="${rad(o.r)}"` : ''}${o.sx ? ` scaleX="${o.sx}"` : ''}${o.sy ? ` scaleY="${o.sy}"` : ''}${o.a !== undefined ? ` opacity="${o.a}"` : ''} name="${name}" id="${nodeId}">${wd ? img + '>' + meshFor(n, pr, ox, oy, wd) + '</Image>' : img + '/>'}</Node>`; };
  const P = L.parts, at = n => [P[n].x, P[n].y];
  // eye: blink Solo (open → mood Solo [normal, wide, happy, soft]; half; closed)
  const eye = side => { const [x, y] = at('eyeOpen' + side), key = 'eye' + side;
    const solo = (nm, kids, def) => { const sid = I[nm] = id(); return `<Solo name="${nm}" id="${sid}" activeComponentId="@${def}">${kids}</Solo>`; };
    const mood = solo(key + '-mood', [image(key + '-normal', 'eyeOpen' + side, 0, 0), image(key + '-wide', 'eyeOpen' + side, 0, 0, { sx: 1.1, sy: 1.1 }),
      image(key + '-happy', 'eyeClosed' + side, 0, 0), image(key + '-soft', 'eyeHalf' + side, 0, 0)].join(''), key + '-normal');
    const openId = I[key + '-open'] = id();
    const blink = solo(key + '-blink', `<Node name="${key}-open" id="${openId}">${mood}</Node>` + image(key + '-half', 'eyeHalf' + side, 0, 0) + image(key + '-closed', 'eyeClosed' + side, 0, 0), key + '-open');
    return `<Node x="${x}" y="${y}" name="${key}" id="${I[key] = id()}">${blink}</Node>`; };
  const mouth = () => { const [mx, my] = L.mouthAt;
    const vis = [...Array(12)].map((_, k) => image('viseme-' + k, 'mouth-' + k, 0, 0)).join('');
    const ex = Object.entries(EXPR).map(([n, e]) => image('expr-' + n, 'mouth-' + e.m, e.dx || 0, 0, { r: e.r, sx: e.sx })).join('');
    const vs = I['mouth-speech-solo'] = id(), es = I['mouth-expr-solo'] = id(), sp = I['mouth-speech'] = id(), xp = I['mouth-expr'] = id();
    return `<Node x="${mx}" y="${my}" name="mouth" id="${id()}"><Node opacity="0" name="mouth-speech" id="${sp}"><Solo name="mouth-speech-solo" id="${vs}" activeComponentId="@viseme-0">${vis}</Solo></Node>`
      + `<Node name="mouth-expr" id="${xp}"><Solo name="mouth-expr-solo" id="${es}" activeComponentId="@expr-rest">${ex}</Solo></Node></Node>`; };
  // draw order: Rive paints the FIRST child on top, so each group lists its layout order reversed
  const headSet = new Set(L.headGroup), bodySet = new Set(L.bodyGroup);
  const piece = n => n === 'eyes' ? eye('L') + eye('R') : n === 'brows' ? `<Node name="brows-talk" id="${I['brows-talk'] = id()}">` + image('browL', 'browL', ...at('browL'), { r: P.browL.r }) + image('browR', 'browR', ...at('browR'), { r: P.browR.r }) + '</Node>'
    : n === 'mouth' ? mouth() : n === 'braidL' || n === 'braidR' ? image(n, n, ...at(n), { r: P[n].r })
    : image(n, n, ...at(n), { r: P[n].r, a: P[n].a });
  const [hx, hy] = L.headPivot, [bx, by] = L.bodyPivot;
  const FACE = new Set(['blushL', 'blushR', 'freckles', 'nose', 'mouth', 'eyes', 'brows']);
  let headKids = '', inFace = false; for (const n of L.order.filter(n => headSet.has(n)).reverse()) { const f = FACE.has(n);
    if (f && !inFace) headKids += `<Node name="face" id="${I.face = id()}">`; if (!f && inFace) headKids += '</Node>'; inFace = f; headKids += piece(n) + '\n'; }
  if (inFace) headKids += '</Node>';
  const bodyKids = L.order.filter(n => bodySet.has(n)).reverse().map(piece).join('\n');
  const headBob = I['head-bob'] = id(), headTilt = I['head-tilt'] = id(), breath = I['breath'] = id();
  const headG = `<Node x="${hx}" y="${hy}" name="head-bob" id="${headBob}"><Node x="0" y="0" name="head-tilt" id="${headTilt}"><Node name="head-talk" id="${I['head-talk'] = id()}"><Node x="${-hx}" y="${-hy}" name="head-art" id="${id()}">${headKids}</Node></Node></Node></Node>`;
  const bodyG = `<Node x="${bx}" y="${by}" name="breath" id="${breath}"><Node x="${-bx}" y="${-by}" name="body-art" id="${id()}">${bodyKids}</Node></Node>`;
  // whole order: groups placed where their first member sits in L.order; background last (bottom)
  const groups = []; for (const n of L.order) { const g = headSet.has(n) ? 'head' : bodySet.has(n) ? 'body' : n; if (!groups.includes(g)) groups.push(g); }
  const rnd = (() => { let z = 7; return () => (z = (z * 16807) % 2147483647) / 2147483647; })();
  const pollen = [...Array(L.pollen ?? 18)].map((_, k) => ({ k, id: id(), x: rnd() * W, y: H * (.15 + rnd() * .8), r: 1.6 + rnd() * 2.4, per: [300, 400, 600, 1200][k % 4], off: rnd(), vx: (rnd() - .3) * 40, vy: -20 - rnd() * 50 }));
  const leaves = [...Array(L.leaves ?? 3)].map((_, k) => ({ k, id: id(), start: k * 400 + 60, x0: 40 + rnd() * 200, col: ['FFB8962E', 'FF8FA33A', 'FFC9782C'][k % 3] }));
  const sceneFx = `<Node name="scene-fx" id="${id()}">`
    + leaves.map(l => `<Shape x="${l.x0}" y="-30" opacity="0" name="leaf${l.k}" id="${l.id}"><Ellipse width="15" height="6" name="Path"/><Fill name="Fill"><SolidColor colorValue="${l.col}" name="C"/></Fill></Shape>`).join('')
    + pollen.map(p => `<Shape x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" opacity="0" name="pollen${p.k}" id="${p.id}"><Ellipse width="${(p.r * 2).toFixed(1)}" height="${(p.r * 2).toFixed(1)}" name="Path"/><Fill fillRule="clockwise" name="Fill"><SolidColor colorValue="FFFFF3C4" name="C"/><Feather strength="${(p.r * .9).toFixed(1)}" name="F"/></Fill></Shape>`).join('')
    + `<Shape x="${W * .18}" y="${H * .08}" opacity="0.35" name="sun-glow" id="${I.sun = id()}"><Ellipse width="${W * .9}" height="${W * .7}" name="Path"/><Fill name="Fill"><RadialGradient startX="0" startY="0" endX="${W * .45}" endY="0" name="G"><GradientStop colorValue="AAFFF1C8" position="0"/><GradientStop colorValue="00FFF1C8" position="1"/></RadialGradient></Fill></Shape></Node>`;
  const top = groups.reverse().map(g => g === 'head' ? headG : g === 'body' ? bodyG : g === 'background' ? sceneFx + `<Node x="${W / 2}" y="${H / 2}" name="bg-drift" id="${I['bg-drift'] = id()}">` + image('background', 'background', 0, 0) + '</Node>' : piece(g)).join('\n');
  let art = `<Node name="lena" id="${id()}">${top}</Node>`;
  art = art.replace(/@([\w-]+)/g, (_, k) => I[k]);
  // braids swing about their tops: re-centre the pivot (origin at the top of the image)
  return `<Rive version="1" kind="fragment">
<Artboard viewModelId="0:40" viewModelInstanceId="0:51" defaultStateMachineId="0:60" styleId="0:9" width="${W}" height="${H}" name="Lena" id="0:1">
<LayoutComponentStyle name="Artboard Style" id="0:9"/>
${logic()}
${art}
</Artboard>
${assets.join('\n')}
${viewModel()}
</Rive>
`;
  // ---------- rig logic ----------
  function logic(){
    const ease = `<CubicEaseInterpolator x1="0.42" y1="0" x2="0.58" y2="1"/>`;
    const kd = (v, f, t = 'hold') => t === 'cubic' ? `<KeyFrameDouble value="${v}" frame="${f}" interpolationType="cubic">${ease}</KeyFrameDouble>` : `<KeyFrameDouble value="${v}" frame="${f}" interpolationType="${t}"/>`;
    const prop = (pp, keys) => `<KeyedProperty property="${pp}">${keys}</KeyedProperty>`;
    const obj = (oid, ...ps) => `<KeyedObject objectId="${oid}">${ps.join('')}</KeyedObject>`;
    const solo = (oid, ...fv) => obj(oid, `<KeyedProperty propertyKey="296">${fv.map(([f, v]) => `<KeyFrameId value="${v}" frame="${f}"/>`).join('')}</KeyedProperty>`);
    const VM = { vm: '0:40', state: '0:41', mouth: '0:42', mouthOpen: '0:43', mood: '0:44', micLevel: '0:45', nod: '0:46', headShake: '0:47', laugh: '0:48' };
    const num = (pp, v, op = 'equal') => `<TransitionViewModelCondition opValue="${op}"><TransitionPropertyViewModelComparator><BindablePropertyNumber><DataBindContext sourcePathIds="${VM.vm}-${VM[pp]}" propertyKey="636"/></BindablePropertyNumber></TransitionPropertyViewModelComparator><TransitionValueNumberComparator value="${v}"/></TransitionViewModelCondition>`;
    const trig = pp => `<TransitionViewModelCondition><TransitionPropertyViewModelComparator><BindablePropertyTrigger><DataBindContext sourcePathIds="${VM.vm}-${VM[pp]}" propertyKey="686"/></BindablePropertyTrigger></TransitionPropertyViewModelComparator><TransitionValueTriggerComparator/></TransitionViewModelCondition>`;
    let a = 100; const anims = []; const AN = (name, dur, body, loop) => { const i = `0:${a++}`; anims.push(`<LinearAnimation ${loop ? 'loopValue="loop" ' : ''}duration="${dur}" name="${name}" id="${i}">${body}</LinearAnimation>`); return i; };
    let s = 300; const S = () => `0:${s++}`;
    const pose = o => [
      ...['L', 'R'].map((side, k) => obj(I['brow' + side], prop('y', kd(P['brow' + side].y + o.brow[k][0], 0)), prop('rotation', kd(rad((P['brow' + side].r || 0) + o.brow[k][1]), 0)))),
      solo(I['eyeL-mood'], [0, I['eyeL-' + o.eye]]), solo(I['eyeR-mood'], [0, I['eyeR-' + o.eye]]), solo(I['mouth-expr-solo'], [0, I['expr-' + o.mouth]]),
      obj(I.blushL, prop('opacity', kd(+(o.blush / .55 * (P.blushL.a ?? 1)).toFixed(3), 0))), obj(I.blushR, prop('opacity', kd(+(o.blush / .55 * (P.blushR.a ?? 1)).toFixed(3), 0))),
      obj(I['head-tilt'], prop('rotation', kd(rad(o.tilt || 0), 0)))].join('');
    const [hx2, hy2] = L.headPivot, sw = L.sway || 1;
    const idle = AN('idle', 240, [
      obj(I.breath, prop('scaleY', kd(1, 0, 'cubic') + kd(1.008, 120, 'cubic') + kd(1, 240))),
      obj(I['head-bob'], prop('y', kd(hy2, 0, 'cubic') + kd(hy2 - 2.2, 120, 'cubic') + kd(hy2, 240)), prop('rotation', kd(0, 0, 'cubic') + kd(0.012, 80, 'cubic') + kd(-0.008, 180, 'cubic') + kd(0, 240))),
      obj(I.braidL, prop('rotation', kd(rad(P.braidL.r || 0), 0, 'cubic') + kd(rad((P.braidL.r || 0) + 1.6 * sw), 130, 'cubic') + kd(rad(P.braidL.r || 0), 240))),
      obj(I.braidR, prop('rotation', kd(rad(P.braidR.r || 0), 0, 'cubic') + kd(rad((P.braidR.r || 0) - 1.3 * sw), 110, 'cubic') + kd(rad(P.braidR.r || 0), 240)))].join(''), true);
    const bl = [[0, 'open'], [150, 'half'], [152, 'closed'], [157, 'half'], [159, 'open'], [330, 'half'], [332, 'closed'], [336, 'half'], [338, 'open'], [350, 'half'], [352, 'closed'], [356, 'half'], [358, 'open']];
    const blink = AN('blink', 420, solo(I['eyeL-blink'], ...bl.map(([f, k]) => [f, I['eyeL-' + k]])) + solo(I['eyeR-blink'], ...bl.map(([f, k]) => [f, I['eyeR-' + k]])), true);
    const moodA = MOODS.map(([n, o]) => AN('mood-' + n, 1, pose(o))), stateA = STATES.map(([n, , o]) => AN('state-' + n, 1, pose(o))), none = AN('none', 1, '');
    const exprM = AN('mouth-expression', 1, obj(I['mouth-speech'], prop('opacity', kd(0, 0))) + obj(I['mouth-expr'], prop('opacity', kd(1, 0))));
    const visA = [...Array(12)].map((_, k) => AN('mouth-' + k, 1, obj(I['mouth-speech'], prop('opacity', kd(1, 0))) + obj(I['mouth-expr'], prop('opacity', kd(0, 0))) + solo(I['mouth-speech-solo'], [0, I['viseme-' + k]])));
    const g = L.gesture || 1;
    const nod = AN('gesture-nod', 42, obj(I['head-tilt'], prop('y', kd(0, 0, 'cubic') + kd(7 * g, 10, 'cubic') + kd(-1.5 * g, 22, 'cubic') + kd(3 * g, 32, 'cubic') + kd(0, 42))));
    const shake = AN('gesture-headShake', 54, obj(I['head-tilt'], prop('x', kd(0, 0, 'cubic') + kd(-6 * g, 10, 'cubic') + kd(5.5 * g, 22, 'cubic') + kd(-4.5 * g, 34, 'cubic') + kd(2.5 * g, 44, 'cubic') + kd(0, 54))));
    const laugh = AN('gesture-laugh', 60, obj(I['head-tilt'], prop('y', kd(0, 0, 'cubic') + kd(-4 * g, 8, 'cubic') + kd(0, 16, 'cubic') + kd(-4 * g, 24, 'cubic') + kd(0, 32, 'cubic') + kd(-2.5 * g, 42, 'cubic') + kd(0, 60)))
      + solo(I['eyeL-mood'], [0, I['eyeL-happy']]) + solo(I['eyeR-mood'], [0, I['eyeR-happy']]) + solo(I['mouth-expr-solo'], [0, I['expr-grin']]));
    // wind: every mesh vertex on one 6 s loop
    const WD = L.windLoop || 360, WS = 12;
    const wind = AN('wind', WD, windVerts.map(v => { const kx = [], ky = []; for (let i = 0; i <= WS; i++) { const [dx, dy] = v.f(i / WS); kx.push(kd(+(v.x + dx).toFixed(2), Math.round(i * WD / WS), 'cubic')); ky.push(kd(+(v.y + dy).toFixed(2), Math.round(i * WD / WS), 'cubic')); }
      return obj(v.id, prop('x', kx.join('')), prop('y', ky.join(''))); }).join(''), true);
    // look: a slow turn right and left; the face moves more than the hair behind it (fake depth)
    const lk = L.look || 1, LD = 720, lkKeys = (base, amt) => [[0, 0], [120, amt], [260, amt], [360, 0], [470, -amt * .8], [600, -amt * .8], [720, 0]].map(([fr, v]) => kd(+(base + v * lk).toFixed(2), fr, 'cubic')).join('');
    const look = AN('look', LD, obj(I.face, prop('x', lkKeys(0, 5))) + obj(I.hairBack, prop('x', lkKeys(P.hairBack.x, -2.5))) + obj(I.bangs, prop('x', lkKeys(P.bangs.x, 3))) + obj(I.headband, prop('x', lkKeys(P.headband.x, 2.5)))
      + obj(I['head-talk'], prop('rotation', [[0, 0], [120, .025], [260, .02], [360, 0], [470, -.02], [600, -.018], [720, 0]].map(([fr, v]) => kd(v * lk, fr, 'cubic')).join(''))), true);
    // talk: head bobs and brows lift while she speaks
    const talk = AN('talk', 150, obj(I['head-talk'], prop('y', [[0, 0], [18, -2.5], [36, .8], [60, -1.8], [84, .4], [108, -2.8], [130, .6], [150, 0]].map(([fr, v]) => kd(v, fr, 'cubic')).join('')))
      + obj(I['brows-talk'], prop('y', [[0, 0], [40, 0], [52, -3.5], [70, 0], [112, 0], [120, -2.5], [134, 0], [150, 0]].map(([fr, v]) => kd(v, fr, 'cubic')).join(''))), true);
    // scene: background drift, sun glow, pollen, leaves; one 20 s loop
    const SD = 1200, sceneBody = [obj(I['bg-drift'], prop('scaleX', kd(1.02, 0, 'cubic') + kd(1.06, 600, 'cubic') + kd(1.02, 1200)), prop('scaleY', kd(1.02, 0, 'cubic') + kd(1.06, 600, 'cubic') + kd(1.02, 1200)), prop('x', kd(W / 2, 0, 'cubic') + kd(W / 2 - 8, 600, 'cubic') + kd(W / 2, 1200))),
      obj(I.sun, prop('opacity', kd(.3, 0, 'cubic') + kd(.5, 300, 'cubic') + kd(.28, 700, 'cubic') + kd(.45, 950, 'cubic') + kd(.3, 1200)))];
    for (const p of pollen) { const xs = [], ys = [], os = [], st = 25; let prev = null;
      for (let fr = 0; fr <= SD; fr += st) { const ph = ((fr / p.per + p.off) % 1), x = p.x + p.vx * ph + 8 * Math.sin(ph * 2 * Math.PI * 2), y = p.y + p.vy * ph, o = Math.pow(Math.sin(Math.PI * ph), 1.4) * .85;
        if (prev !== null && ph < prev) { const fe = fr - 1; xs.push(kd(+x.toFixed(1), fe, 'hold')); ys.push(kd(+y.toFixed(1), fe, 'hold')); os.push(kd(0, fe, 'hold')); }
        prev = ph; xs.push(kd(+x.toFixed(1), fr, 'linear')); ys.push(kd(+y.toFixed(1), fr, 'linear')); os.push(kd(+o.toFixed(3), fr, 'linear')); }
      sceneBody.push(obj(p.id, prop('x', xs.join('')), prop('y', ys.join('')), prop('opacity', os.join('')))); }
    for (const l of leaves) { const xs = [kd(l.x0, 0, 'hold')], ys = [kd(-30, 0, 'hold')], rs = [kd(0, 0, 'hold')], os = [kd(0, 0, 'hold')], dur = 330;
      for (let i = 0; i <= 11; i++) { const t = i / 11, fr = l.start + Math.round(t * dur); xs.push(kd(+(l.x0 + 260 * t + 35 * Math.sin(t * 9)).toFixed(1), fr, 'linear')); ys.push(kd(+(-30 + (H + 60) * t).toFixed(1), fr, 'linear')); rs.push(kd(+(Math.sin(t * 9) * 1.2 + t * 3).toFixed(3), fr, 'linear')); os.push(kd(i === 0 || i === 11 ? 0 : .95, fr, 'linear')); }
      sceneBody.push(obj(l.id, prop('x', xs.join('')), prop('y', ys.join('')), prop('rotation', rs.join('')), prop('opacity', os.join('')))); }
    const scene = AN('scene', SD, sceneBody.join(''), true);
    const mk = (pts, base = 0) => pts.map(([fr, v]) => kd(+(base + v).toFixed(3), fr, 'cubic')).join('');
    const micro = AN('micro', 1080, obj(I['brows-talk'], prop('y', mk([[0, 0], [190, 0], [205, -3], [245, -3], [262, 0], [640, 0], [652, -2], [668, 0], [900, 0], [915, -2.5], [960, -2.5], [978, 0], [1080, 0]])))
      + obj(I['mouth-expr'], prop('scaleX', mk([[0, 1], [380, 1], [400, 1.07], [520, 1.07], [545, 1], [800, 1], [815, 1.04], [880, 1.04], [900, 1], [1080, 1]])), prop('y', mk([[0, 0], [380, 0], [400, -.8], [520, -.8], [545, 0], [1080, 0]]))), true);
    const layer = (name, entry, any, states) => `<StateMachineLayer name="${name}" id="${S()}"><AnyState x="0" y="-120">${any}</AnyState><ExitState x="0" y="300"/><EntryState x="0" y="0"><StateTransition stateToId="${entry}"/></EntryState>${states}</StateMachineLayer>`;
    const st = (sid, an, x, y, inner = '', extra = '') => `<AnimationState x="${x}" y="${y}" animationId="${an}" id="${sid}"${extra}>${inner}</AnimationState>`;
    const sMicro = S(), sWind = S(), sLook = S(), sScene = S(), sTalkOff = S(), sTalk = S(), sIdle = S(), sBlink = S(), sMood = moodA.map(() => S()), sState = stateA.map(() => S()), sNone = S(), sExpr = S(), sVis = visA.map(() => S()), sG = S(), sGs = [S(), S(), S()];
    const back = `<StateTransition stateToId="${sG}" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>`;
    return `<StateMachine name="Lena" id="0:60">
${layer('Idle', sIdle, '', st(sIdle, idle, 160, 0))}
${layer('Micro', sMicro, '', st(sMicro, micro, 160, 0))}
${layer('Wind', sWind, '', st(sWind, wind, 160, 0))}
${layer('Look', sLook, '', st(sLook, look, 160, 0))}
${layer('Scene', sScene, '', st(sScene, scene, 160, 0))}
${layer('Talk', sTalkOff, `<StateTransition stateToId="${sTalk}" duration="250">${num('state', 4)}</StateTransition><StateTransition stateToId="${sTalkOff}" duration="300">${num('state', 4, 'notEqual')}</StateTransition>`, st(sTalkOff, none, 160, 0) + st(sTalk, talk, 300, 0))}
${layer('Blink', sBlink, '', st(sBlink, blink, 160, 0))}
${layer('Mood', sMood[0], MOODS.map((m, k) => `<StateTransition stateToId="${sMood[k]}" duration="180">${num('mood', k)}</StateTransition>`).join(''), moodA.map((an, k) => st(sMood[k], an, 160 + k * 140, 0)).join(''))}
${layer('State', sNone, `<StateTransition stateToId="${sNone}" duration="200">${num('state', 2, 'notEqual')}${num('state', 3, 'notEqual')}</StateTransition>` + STATES.map(([, v], k) => `<StateTransition stateToId="${sState[k]}" duration="200">${num('state', v)}</StateTransition>`).join(''), st(sNone, none, 160, 0) + stateA.map((an, k) => st(sState[k], an, 300 + k * 140, 0)).join(''))}
${layer('Gesture', sG, ['nod', 'headShake', 'laugh'].map((t, k) => `<StateTransition stateToId="${sGs[k]}">${trig(t)}</StateTransition>`).join(''), st(sG, none, 160, 0) + [nod, shake, laugh].map((an, k) => st(sGs[k], an, 300 + k * 140, 0, back, ' reset="true"')).join(''))}
${layer('Mouth', sExpr, `<StateTransition stateToId="${sExpr}">${num('state', 4, 'notEqual')}</StateTransition>` + visA.map((an, k) => `<StateTransition stateToId="${sVis[k]}">${num('state', 4)}${num('mouth', k)}</StateTransition>`).join(''), st(sExpr, exprM, 160, 0) + visA.map((an, k) => st(sVis[k], an, 300 + (k % 6) * 140, 120 * (1 + Math.floor(k / 6)))).join(''))}
</StateMachine>
${anims.join('\n')}`;
  }
  function viewModel(){
    const nums = [['state', '0:41'], ['mouth', '0:42'], ['mouthOpen', '0:43'], ['mood', '0:44'], ['micLevel', '0:45']], trigs = [['nod', '0:46'], ['headShake', '0:47'], ['laugh', '0:48'], ['sip', '0:49'], ['lookAway', '0:50']];
    return `<ViewModel defaultInstanceId="0:51" name="Lena" id="0:40">
${nums.map(([n, i]) => `<ViewModelPropertyNumber name="${n}" id="${i}"/>`).join('\n')}
${trigs.map(([n, i]) => `<ViewModelPropertyTrigger name="${n}" id="${i}"/>`).join('\n')}
<ViewModelInstance exports="true" name="Default" id="0:51">
${nums.map(([, i]) => `<ViewModelInstanceNumber propertyValue="0" viewModelPropertyId="${i}"/>`).join('\n')}
${trigs.map(([, i]) => `<ViewModelInstanceTrigger viewModelPropertyId="${i}"/>`).join('\n')}
</ViewModelInstance></ViewModel>`;
  }
}

(mode === 'build' ? build() : preview(poseArg.split(','))).catch(e => { console.error(e); process.exit(1); });
