// Lena's look as code: one set of parts for every pose, expression and mouth shape.
// The model sheet, the layered SVG for the Rive rig and the animation all come from here, so they never drift apart.
//   node tools/lena-art.js        → art/lena/lena-front.svg, lena-turn.svg, model-sheet.svg (+ .png with --png)
// Frame: 300 × 320, face centre (150, 160). t = turn (0 front, 1 slight turn to her left).
const fs = require('fs'), path = require('path');

const C = {
  bg: '#2F4A3A', bgDk: '#263D30', bgMid: '#2A4334', light: '#E9D27A',
  skin: '#F6D4BA', skinSh: '#E9B998', ear: '#F4CDB2', nose: '#D29A7E',
  hair: '#E3B259', hairBack: '#C9933D', braid: '#D9A54A', hairLine: '#B9852F', hairShine: '#F0CB7A',
  band: '#B8322A', bandDot: '#F2C94C',
  cloak: '#4E6B3A', cloakDk: '#41592F', fur: '#9A7656', furDk: '#7E5F44', furLt: '#B08C6B',
  brooch: '#E2B54A', broochDk: '#9C7420',
  iris: '#4C7FB0', irisDk: '#33618F', line: '#2A2320', pupil: '#1A1412', white: '#FFFFFF', sclera: '#FBF7F2',
  brow: '#A8772E', blush: '#F08A8A', freckle: '#C47A55',
  mouth: '#7A2E2A', lip: '#B8524C', tongue: '#E07B74', teeth: '#FFFDF8',
};

// ---------- parts ----------
const bg = () => `<g id="background">
<rect x="0" y="0" width="300" height="320" rx="12" fill="${C.bg}"/>
<rect x="18" y="0" width="22" height="320" fill="${C.bgDk}"/><rect x="250" y="0" width="30" height="320" fill="${C.bgDk}"/><rect x="62" y="0" width="12" height="320" fill="${C.bgMid}"/>
<g id="light-spots" fill="${C.light}"><circle cx="230" cy="50" r="18" opacity=".25"/><circle cx="60" cy="90" r="10" opacity=".2"/><circle cx="250" cy="120" r="7" opacity=".3"/><circle cx="110" cy="40" r="5" opacity=".2"/></g>
</g>`;

const hairBack = t => `<g id="hair-back"><ellipse cx="${150 + 3 * t}" cy="158" rx="72" ry="74" fill="${C.hairBack}"/></g>`;

function braid(side, t){
  const x0 = side < 0 ? 86 + 2 * t : 214 + 4 * t, s = side;
  const links = [[0, 205, 12, 14], [-2, 228, 11, 13], [-2, 250, 10, 12], [-1, 270, 9, 11]];
  const el = links.map(([dx, y, rx, ry]) => `<ellipse cx="${x0 + s * dx}" cy="${y}" rx="${rx}" ry="${ry}"/>`).join('');
  const strands = links.map(([dx, y, rx]) => `<path d="M${x0 + s * dx - rx * .6} ${y - 4} Q${x0 + s * dx} ${y + 3} ${x0 + s * dx + rx * .6} ${y - 4}"/>`).join('');
  const tx = x0 + s * -1;
  return `<g id="braid-${side < 0 ? 'left' : 'right'}">
<g fill="${C.braid}" stroke="${C.hairLine}" stroke-width="1.5">${el}</g>
<g fill="none" stroke="${C.hairLine}" stroke-width="1.2" opacity=".7">${strands}</g>
<rect x="${tx - 6}" y="282" width="12" height="7" rx="2" fill="${C.band}"/>
<path d="M${tx - 2} 289 L${tx - 6} 304 M${tx} 289 L${tx} 306 M${tx + 2} 289 L${tx + 6} 304" stroke="${C.braid}" stroke-width="3" stroke-linecap="round"/>
</g>`;
}

const body = () => `<g id="body">
<path id="cloak" d="M30 320 Q50 248 150 242 Q250 248 270 320 Z" fill="${C.cloak}"/>
<path id="cloak-folds" d="M78 320 Q84 290 96 272 M222 320 Q216 290 204 272 M150 320 L150 290" stroke="${C.cloakDk}" stroke-width="4" fill="none" stroke-linecap="round"/>
<g id="fur-collar"><g fill="${C.fur}"><circle cx="92" cy="252" r="16"/><circle cx="114" cy="246" r="16"/><circle cx="136" cy="244" r="15"/><circle cx="164" cy="244" r="15"/><circle cx="186" cy="246" r="16"/><circle cx="208" cy="252" r="16"/></g>
<g fill="${C.furDk}"><circle cx="100" cy="262" r="6"/><circle cx="126" cy="256" r="5"/><circle cx="174" cy="256" r="5"/><circle cx="200" cy="262" r="6"/></g>
<g fill="${C.furLt}"><circle cx="108" cy="240" r="4"/><circle cx="146" cy="236" r="3.5"/><circle cx="192" cy="240" r="4"/></g></g>
<g id="brooch"><circle cx="150" cy="270" r="11" fill="${C.brooch}" stroke="${C.broochDk}" stroke-width="2"/><circle cx="150" cy="270" r="6" fill="none" stroke="${C.broochDk}" stroke-width="1.2"/><circle cx="150" cy="270" r="3.5" fill="${C.band}"/></g>
</g>`;

const neck = () => `<g id="neck"><rect x="134" y="205" width="32" height="42" fill="${C.skinSh}"/></g>`;
const ears = t => `<g id="ears"><ellipse cx="${88 + 2 * t}" cy="172" rx="10" ry="14" fill="${C.ear}"/>${t < .5 ? `<ellipse cx="212" cy="172" rx="10" ry="14" fill="${C.ear}"/>` : ''}</g>`;
const head = t => `<g id="head"><ellipse cx="${150 + 4 * t}" cy="160" rx="62" ry="66" fill="${C.skin}"/></g>`;

function bangs(t){
  const d = 6 * t;
  return `<g id="bangs"><path d="M${86 + d} 162 Q${86 + d} 92 ${150 + d} 90 Q${214 + d} 92 ${214 + d * .3} 162 Q${200 + d} 128 ${172 + d} 118 Q${160 + d} 138 ${132 + d} 126 Q${104 + d} 134 ${86 + d} 162 Z" fill="${C.hair}"/>
<path d="M${104 + d} 108 Q${120 + d} 100 ${136 + d} 99 M${166 + d} 99 Q${184 + d} 101 ${198 + d} 112" stroke="${C.hairShine}" stroke-width="3" fill="none" stroke-linecap="round"/>
<path d="M${132 + d} 126 Q${138 + d} 112 ${146 + d} 100 M${172 + d} 118 Q${170 + d} 106 ${164 + d} 98" stroke="${C.hairLine}" stroke-width="1.4" fill="none" opacity=".6"/></g>`;
}
function headband(t){
  const d = 6 * t;
  const dots = [110, 130, 150, 170, 190].map((x, i) => `<circle cx="${x + d}" cy="${[131, 124, 122, 124, 131][i]}" r="2.5"/>`).join('');
  return `<g id="headband"><path d="M${90 + d} 140 Q${150 + d} 112 ${210 + d * .5} 140" stroke="${C.band}" stroke-width="7" fill="none" stroke-linecap="round"/><g fill="${C.bandDot}">${dots}</g></g>`;
}

const cheeks = (t, k = .45) => `<g id="cheeks" fill="${C.blush}" opacity="${k}"><ellipse cx="${112 + 8 * t}" cy="193" rx="${13 - 2 * t}" ry="8"/><ellipse cx="${188 + 10 * t}" cy="193" rx="${13 - 4 * t}" ry="8"/></g>`;
function freckles(t){
  const d = 10 * t;
  const pts = [[133, 186, 1.7], [139, 191, 1.5], [127, 191, 1.6], [142, 184, 1.4], [167, 186, 1.7], [161, 191, 1.5], [173, 191, 1.6], [158, 184, 1.4], [150, 178, 1.3]];
  return `<g id="freckles" fill="${C.freckle}">${pts.map(([x, y, r]) => `<circle cx="${x + d}" cy="${y}" r="${r}"/>`).join('')}</g>`;
}
const nose = t => `<g id="nose"><path d="M${147 + 12 * t} 184 Q${151 + 12 * t} 190 ${155 + 12 * t} 186" stroke="${C.nose}" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>`;

// eyes: kind normal | wide | happy | closed | soft; open 0..1; look [dx, dy]
function eye(cx, cy, e, far){
  const sx = far ? .86 : 1, [lx, ly] = e.look || [0, 0];
  const lash = (open) => `<path d="M${cx - 14 * sx} ${cy - 8 + (1 - open) * 9} Q${cx} ${cy - 18 + (1 - open) * 16} ${cx + 14 * sx} ${cy - 9 + (1 - open) * 9}" stroke="${C.line}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  if (e.kind === 'happy') return `<path d="M${cx - 12 * sx} ${cy + 3} Q${cx} ${cy - 11} ${cx + 12 * sx} ${cy + 3}" stroke="${C.line}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  if (e.kind === 'closed' || (e.open !== undefined && e.open <= .05)) return `<path d="M${cx - 13 * sx} ${cy} Q${cx} ${cy + 8} ${cx + 13 * sx} ${cy}" stroke="${C.line}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M${cx + 12 * sx} ${cy} l4 -2" stroke="${C.line}" stroke-width="2.5" stroke-linecap="round"/>`;
  const open = e.kind === 'soft' ? .72 : (e.open ?? 1);
  const wide = e.kind === 'wide';
  const ball = wide
    ? `<ellipse cx="${cx}" cy="${cy}" rx="${12 * sx}" ry="15" fill="${C.sclera}" stroke="${C.line}" stroke-width="2"/><ellipse cx="${cx + lx}" cy="${cy + 2 + ly}" rx="${7 * sx}" ry="9" fill="${C.iris}"/><circle cx="${cx + lx}" cy="${cy + 3 + ly}" r="3.5" fill="${C.pupil}"/><circle cx="${cx + lx + 3}" cy="${cy - 2 + ly}" r="2.8" fill="${C.white}"/>`
    : `<ellipse cx="${cx}" cy="${cy}" rx="${11 * sx}" ry="14" fill="${C.line}"/><ellipse cx="${cx + lx * .8}" cy="${cy + 2 + ly * .8}" rx="${8 * sx}" ry="10" fill="${C.iris}"/><ellipse cx="${cx + lx * .8}" cy="${cy + 6 + ly * .8}" rx="${6 * sx}" ry="4" fill="${C.irisDk}" opacity=".5"/><circle cx="${cx + lx}" cy="${cy + 3 + ly}" r="4.5" fill="${C.pupil}"/><circle cx="${cx + 4 * sx + lx * .5}" cy="${cy - 4 + ly * .5}" r="3.5" fill="${C.white}"/><circle cx="${cx - 4 * sx + lx * .5}" cy="${cy + 7 + ly * .5}" r="1.6" fill="${C.white}"/>`;
  if (open >= .99) return ball + lash(1);
  // partly closed: clip the eyeball under a lid of skin, then the lash line at the lid edge
  const id = 'lid' + Math.round(cx) + Math.round(open * 100);
  const lidY = cy - 15 + (1 - open) * 26;
  return `<clipPath id="${id}"><rect x="${cx - 16}" y="${lidY}" width="32" height="40"/></clipPath><g clip-path="url(#${id})">${ball}</g>
<path d="M${cx - 13 * sx} ${lidY + 2} Q${cx} ${lidY - 3} ${cx + 13 * sx} ${lidY + 2}" stroke="${C.line}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
}
const eyes = (e, t) => `<g id="eyes"><g id="eye-left">${eye(126 + 10 * t, 170, e, false)}</g><g id="eye-right">${eye(174 + 12 * t, 170, e, t > .5)}</g></g>`;

// brows: [dy, angle] per side; inner ends are towards the nose
function brows(b, t){
  const [ly, la] = b.l || [0, 0], [ry, ra] = b.r || [0, 0], d = 10 * t;
  return `<g id="brows" stroke="${C.brow}" stroke-width="3" fill="none" stroke-linecap="round">
<path transform="rotate(${la} ${126 + d} ${143 + ly})" d="M${114 + d} ${146 + ly} Q${126 + d} ${140 + ly} ${138 + d} ${145 + ly}"/>
<path transform="rotate(${ra} ${174 + d} ${143 + ry})" d="M${162 + d} ${145 + ry} Q${174 + d} ${140 + ry} ${186 + d} ${146 + ry}"/></g>`;
}

// ---------- mouths (centre 0,0; drawn at 150, 203) ----------
const teethTop = (w, y = -3, h = 3.5) => `<path d="M${-w} ${y} Q0 ${y - 2} ${w} ${y} L${w * .9} ${y + h} Q0 ${y + h - 1} ${-w * .9} ${y + h} Z" fill="${C.teeth}"/>`;
const shape = (d, extra = '') => `<path d="${d}" fill="${C.mouth}" stroke="${C.lip}" stroke-width="1.5" stroke-linejoin="round"/>${extra}`;
const lineM = (d, w = 3) => `<path d="${d}" stroke="${C.mouth}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
const MOUTHS = {
  // the 12 speech shapes (mouth input 0–11 in the rig; see the lena-lipsync skill)
  rest: lineM('M-12 -2 Q0 9 12 -2'),
  mbp: lineM('M-11 0 Q0 2.5 11 0', 4) + `<path d="M-6 2.5 Q0 4.5 6 2.5" stroke="${C.lip}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  fv: shape('M-10 -2 Q0 -5 10 -2 Q8 6 0 6 Q-8 6 -10 -2 Z', teethTop(8, -3, 4)) + `<path d="M-8 5 Q0 8 8 5" stroke="${C.lip}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  a: shape('M-11 -4 Q0 -7 11 -4 Q10 14 0 15 Q-10 14 -11 -4 Z', teethTop(8, -4.5, 3.5) + `<ellipse cx="0" cy="10" rx="6" ry="3.5" fill="${C.tongue}"/>`),
  e: shape('M-13 -3 Q0 -6 13 -3 Q9 8 0 8 Q-9 8 -13 -3 Z', teethTop(10, -4, 3.5) + `<ellipse cx="0" cy="5" rx="5" ry="2.2" fill="${C.tongue}"/>`),
  i: shape('M-13 -2 Q0 -4 13 -2 Q8 4.5 0 4.5 Q-8 4.5 -13 -2 Z', teethTop(10, -3, 4)),
  o: shape('M0 -9 Q8 -9 8 0 Q8 9 0 9 Q-8 9 -8 0 Q-8 -9 0 -9 Z', `<ellipse cx="0" cy="5" rx="4" ry="2.4" fill="${C.tongue}"/>`),
  u: `<ellipse cx="0" cy="0" rx="4.5" ry="5.5" fill="${C.mouth}" stroke="${C.lip}" stroke-width="2.5"/>`,
  ue: `<ellipse cx="0" cy="0" rx="5.5" ry="5" fill="${C.mouth}" stroke="${C.lip}" stroke-width="3.5"/><path d="M-3 -6 Q0 -7.5 3 -6" stroke="#E58F86" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  sch: `<rect x="-7" y="-5.5" width="14" height="11" rx="5" fill="${C.mouth}" stroke="${C.lip}" stroke-width="3"/><rect x="-5" y="-4" width="10" height="2.6" rx="1" fill="${C.teeth}"/><rect x="-5" y="1.4" width="10" height="2.4" rx="1" fill="${C.teeth}"/>`,
  tdn: shape('M-10 -2 Q0 -4 10 -2 Q7 6 0 6 Q-7 6 -10 -2 Z', teethTop(8, -3, 3) + `<ellipse cx="0" cy="1.5" rx="4" ry="2" fill="${C.tongue}"/>`),
  kg: shape('M-10 -3 Q0 -5 10 -3 Q8 9 0 10 Q-8 9 -10 -3 Z', `<ellipse cx="0" cy="7" rx="5" ry="3" fill="${C.tongue}"/>`),
  // expression mouths
  grin: shape('M-15 -5 Q0 -2 15 -5 Q11 14 0 15 Q-11 14 -15 -5 Z', teethTop(11, -4.5, 3.5) + `<ellipse cx="0" cy="10" rx="6.5" ry="3.5" fill="${C.tongue}"/>`),
  smile: lineM('M-13 -3 Q0 10 13 -3'),
  side: lineM('M-6 1 Q2 3.5 10 -2'),
  wavy: lineM('M-10 1 Q-5 -2.5 0 1 Q5 4 10 0'),
  soft: lineM('M-9 0 Q0 5 9 0'),
  ooh: shape('M0 -7 Q6 -7 6 0 Q6 7 0 7 Q-6 7 -6 0 Q-6 -7 0 -7 Z'),
  gasp: shape('M0 -10 Q7.5 -10 7.5 0 Q7.5 10 0 10 Q-7.5 10 -7.5 0 Q-7.5 -10 0 -10 Z', `<ellipse cx="0" cy="6" rx="4" ry="2.4" fill="${C.tongue}"/>`),
};
const VISEMES = [
  ['rest', 'rest / pause'], ['mbp', 'm b p'], ['fv', 'f v w pf'], ['a', 'a'], ['e', 'e ä'], ['i', 'i ie j'],
  ['o', 'o'], ['u', 'u'], ['ue', 'ü ö'], ['sch', 'sch ch'], ['tdn', 't d n l s z'], ['kg', 'k g ch r'],
];
const mouth = (name, t) => `<g id="mouth" transform="translate(${150 + 11 * t} 203)">${MOUTHS[name]}</g>`;

// ---------- expressions (map to the rig's mood input; listening/thinking are states) ----------
const EXPR = {
  neutral:     { eyes: { kind: 'normal' }, brows: {}, mouth: 'rest', blush: .45 },
  listening:   { eyes: { kind: 'normal', look: [0, -1] }, brows: { l: [-3, 0], r: [-3, 0] }, mouth: 'smile', tilt: 4, blush: .45 },
  thinking:    { eyes: { kind: 'normal', look: [-4, -5] }, brows: { l: [-5, -6], r: [1, 3] }, mouth: 'side', tilt: -3, blush: .4 },
  amused:      { eyes: { kind: 'happy' }, brows: { l: [-2, 0], r: [-2, 0] }, mouth: 'grin', blush: .7 },
  impressed:   { eyes: { kind: 'wide' }, brows: { l: [-6, 0], r: [-6, 0] }, mouth: 'ooh', blush: .55 },
  puzzled:     { eyes: { kind: 'normal', look: [2, 0] }, brows: { l: [1, 8], r: [-7, -6] }, mouth: 'wavy', tilt: 6, blush: .45 },
  sympathetic: { eyes: { kind: 'soft' }, brows: { l: [-1, -12], r: [-1, 12] }, mouth: 'soft', blush: .5 },
  surprised:   { eyes: { kind: 'wide' }, brows: { l: [-10, 0], r: [-10, 0] }, mouth: 'gasp', blush: .5 },
};

// ---------- whole figure ----------
function lena({ t = 0, expr = 'neutral', mouthName, eyesOverride, withBg = true } = {}){
  const x = EXPR[expr], m = mouthName || x.mouth, e = eyesOverride || x.eyes, tilt = x.tilt || 0;
  return `${withBg ? bg() : ''}
<g id="lena">
${hairBack(t)}${braid(-1, t)}${t < .5 ? braid(1, t) : ''}${body()}${neck()}
<g id="head-group" transform="rotate(${tilt} 150 200)">
${ears(t)}${head(t)}${bangs(t)}${headband(t)}${cheeks(t, x.blush)}${freckles(t)}${eyes(e, t)}${brows(x.brows, t)}${nose(t)}${mouth(m, t)}
</g>
${t >= .5 ? braid(1, t) : ''}
</g>`;
}

// ---------- rig parts (one-time source for rig/lena/scene.rml via `rive svg`) ----------
// Every movable piece is its own group. A pivot is two nested groups: translate(p) then translate(-p), which `rive svg`
// turns into a Node at p holding a Node at -p, so rotating or scaling the outer Node turns the piece about p.
// Groups named *-solo become Rive Solos (one child shown at a time). Front view only.
function rigSvg(){
  const piv = (id, x, y, inner) => `<g id="${id}" transform="translate(${x} ${y})"><g id="${id}-art" transform="translate(${-x} ${-y})">${inner}</g></g>`;
  const eyeSide = (side, cx) => piv(`eye-${side}`, cx, 170, `<g id="eye-${side}-blink-solo">
<g id="eye-${side}-open"><g id="eye-${side}-mood-solo">${['normal', 'wide', 'happy', 'soft'].map(k => `<g id="eye-${side}-${k}">${eye(cx, 170, { kind: k }, false)}</g>`).join('')}</g></g>
<g id="eye-${side}-half">${eye(cx, 170, { kind: 'normal', open: .45 }, false)}</g>
<g id="eye-${side}-closed">${eye(cx, 170, { kind: 'closed' }, false)}</g></g>`);
  const brow = (side, cx, d) => piv(`brow-${side}`, cx, 143, `<path d="${d}" stroke="${C.brow}" stroke-width="3" fill="none" stroke-linecap="round"/>`);
  const EXPR_MOUTHS = ['rest', 'smile', 'grin', 'side', 'wavy', 'soft', 'ooh', 'gasp'];
  const mouths = `<g id="mouth" transform="translate(150 203)">
<g id="mouth-speech"><g id="mouth-speech-solo">${VISEMES.map(([k], i) => `<g id="viseme-${i}-${k}">${MOUTHS[k]}</g>`).join('')}</g></g>
<g id="mouth-expr"><g id="mouth-expr-solo">${EXPR_MOUTHS.map(k => `<g id="expr-mouth-${k}">${MOUTHS[k]}</g>`).join('')}</g></g></g>`;
  const braidP = side => piv(`braid-${side < 0 ? 'left' : 'right'}-swing`, side < 0 ? 86 : 214, 195, braid(side, 0));
  const head = piv('head-bob', 150, 205, piv('head-tilt', 150, 205,
    ears(0) + `<g id="face"><ellipse cx="150" cy="160" rx="62" ry="66" fill="${C.skin}"/></g>` + bangs(0) + headband(0) + cheeks(0, 1)
    + freckles(0) + nose(0) + eyeSide('left', 126) + eyeSide('right', 174)
    + brow('left', 126, 'M114 146 Q126 140 138 145') + brow('right', 174, 'M162 145 Q174 140 186 146') + mouths));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 320" width="300" height="320">${bg()}
<g id="lena">${hairBack(0)}${braidP(-1)}${braidP(1)}${piv('breath', 150, 320, body())}${neck()}${head}</g></svg>\n`;
}
if (process.argv.includes('--rig-svg')) {
  const out = path.join(__dirname, '..', 'art', 'lena', 'rig-parts.svg');
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, rigSvg());
  console.log('wrote art/lena/rig-parts.svg (convert with: rive svg)'); return;
}

// ---------- files ----------
const OUT = path.join(__dirname, '..', 'art', 'lena');
fs.mkdirSync(OUT, { recursive: true });
const svg =(w, h, body, vb) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb || `0 0 ${w} ${h}`}" width="${w}" height="${h}">${body}</svg>\n`;
fs.writeFileSync(path.join(OUT, 'lena-front.svg'), svg(300, 320, `<title>Lena, front, neutral (layers named for the rig)</title>` + lena()));
fs.writeFileSync(path.join(OUT, 'lena-turn.svg'), svg(300, 320, `<title>Lena, slight turn</title>` + lena({ t: 1, expr: 'listening' })));

// model sheet, 680 wide (also used as the inline preview)
const FONT = `<style>.th{font:500 14px system-ui,sans-serif;fill:#2A2320}.ts{font:400 12px system-ui,sans-serif;fill:#6B625A}.hd{font:500 16px system-ui,sans-serif;fill:#2A2320}</style>`;
let y = 20, parts = [];
const cell = (x, y, w, h, vb, content) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}">${content}</svg>`;
const label = (x, y, a, b) => `<text class="th" x="${x}" y="${y}" text-anchor="middle">${a}</text>` + (b ? `<text class="ts" x="${x}" y="${y + 16}" text-anchor="middle">${b}</text>` : '');
// row 1: front, turn, palette
parts.push(cell(20, y, 240, 256, '0 0 300 320', lena()), cell(272, y, 240, 256, '0 0 300 320', lena({ t: 1, expr: 'listening' })));
parts.push(label(140, y + 274, 'Front'), label(392, y + 274, 'Slight turn'));
const sw = [['skin', C.skin], ['hair', C.hair], ['braids', C.braid], ['eyes', C.iris], ['band', C.band], ['cloak', C.cloak], ['fur', C.fur], ['brooch', C.brooch], ['freckles', C.freckle], ['forest', C.bg]];
sw.forEach(([n, c], i) => parts.push(`<rect x="530" y="${y + 6 + i * 25}" width="20" height="20" rx="4" fill="${c}" stroke="#00000022"/><text class="ts" x="558" y="${y + 20 + i * 25}">${n} ${c}</text>`));
y += 300;
// expressions: head crops 4 × 2
parts.push(`<text class="hd" x="20" y="${y}">Expressions</text>`); y += 12;
Object.keys(EXPR).forEach((k, i) => { const cx = 20 + (i % 4) * 162, cy = y + Math.floor(i / 4) * 176;
  parts.push(cell(cx, cy, 152, 152, '64 82 172 172', lena({ expr: k, withBg: false }).replace('<g id="lena">', `<rect x="64" y="82" width="172" height="172" rx="14" fill="#EEF2EC"/><g id="lena">`)), label(cx + 76, cy + 168, k)); });
y += 2 * 176 + 22;
// blink
parts.push(`<text class="hd" x="20" y="${y}">Blink</text>`); y += 12;
[['open', { kind: 'normal' }], ['half', { kind: 'normal', open: .5 }], ['closed', { kind: 'closed' }]].forEach(([n, e], i) => { const cx = 20 + i * 112;
  parts.push(cell(cx, y, 104, 60, '104 146 92 52', `<rect x="104" y="146" width="92" height="52" fill="${C.skin}"/>` + eyes(e, 0) + brows({}, 0)), label(cx + 52, y + 76, n)); });
y += 100;
// mouth chart 6 × 2
parts.push(`<text class="hd" x="20" y="${y}">Mouth shapes (rig input 0–11)</text>`); y += 12;
VISEMES.forEach(([k, snd], i) => { const cx = 20 + (i % 6) * 108, cy = y + Math.floor(i / 6) * 112;
  parts.push(cell(cx, cy, 100, 70, '118 184 64 45', `<rect x="118" y="184" width="64" height="45" rx="6" fill="${C.skin}"/>` + freckles(0).replace('id="freckles"', '') + mouth(k, 0)), label(cx + 50, cy + 86, `${i} · ${snd}`)); });
y += 2 * 112 + 10;
const sheet = svg(680, y, FONT + parts.join('\n'));
fs.writeFileSync(path.join(OUT, 'model-sheet.svg'), sheet);
console.log('wrote art/lena: lena-front.svg, lena-turn.svg, model-sheet.svg (' + (sheet.length / 1024).toFixed(0) + ' KB, 680 × ' + y + ')');

if (process.argv.includes('--png')) {
  const { chromium } = require('playwright');
  (async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 680, height: y }, deviceScaleFactor: 2 });
    await p.setContent(`<body style="margin:0;background:#FAF8F4">${sheet}</body>`); await p.screenshot({ path: path.join(OUT, 'model-sheet.png'), fullPage: true });
    await p.setContent(`<body style="margin:0">${fs.readFileSync(path.join(OUT, 'lena-front.svg'), 'utf8')}</body>`); await p.setViewportSize({ width: 300, height: 320 });
    await p.screenshot({ path: path.join(OUT, 'lena-front.png') }); await b.close(); console.log('wrote model-sheet.png, lena-front.png'); })();
}
module.exports = { C, EXPR, MOUTHS, VISEMES, lena };
