// Shared by the lab pages: counts the German words you say, by base form (gingen → gehen), offline.
// Needs ../vocab.js (word bank with levels) and ../dict.js (offline dictionary) loaded first.
// Same lemma rules as lemmaCandidates() in index.html. Stored on this phone under "voicetest:words".
(function(){
  const ARTS = { r: "der", e: "die", s: "das" }, BANK = new Map(), DICTW = new Map(), IRREGW = new Map();
  String(window.LENA_VOCAB || "").split("\n").forEach(l => { const [w, en, g, lv, tag] = l.split("|"); if (w && en && !BANK.has(w.toLowerCase())) BANK.set(w.toLowerCase(), { w, en, art: ARTS[g] || "", lv: +lv || 0, tag }); });
  String(window.LENA_DICT || "").split("\n").forEach(l => {
    if (l[0] === "~") { const [f, lem] = l.slice(1).split(">"); if (f && lem) IRREGW.set(f.toLowerCase(), lem); return; }
    const [w, en, g] = l.split("|"); if (w && en && !DICTW.has(w.toLowerCase())) DICTW.set(w.toLowerCase(), { w, en, art: ARTS[g] || "", lv: 0 });
  });
  function candidates(w){
    const c = [w]; const add = x => { if (x && x.length > 1 && !c.includes(x)) c.push(x); };
    add(w + "en"); add(w + "n");
    const um = x => x.replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u");
    for (const suf of ["test", "tet", "ten", "te", "sten", "ster", "stes", "stem", "ste", "eren", "erer", "eres", "erem", "ere", "est", "en", "em", "er", "es", "et", "st", "e", "n", "s", "t"])
      if (w.endsWith(suf) && w.length - suf.length >= 2) { const s = w.slice(0, -suf.length); add(s); add(s + "en"); add(s + "n"); add(s + "e"); add(um(s)); add(um(s) + "en"); }
    if (/^ge.+(t|en)$/.test(w)) { const s = w.replace(/^ge/, "").replace(/(et|t|en)$/, ""); add(s + "en"); add(s + "n"); }
    const m = w.match(/^(ab|an|auf|aus|bei|ein|mit|nach|vor|weg|zu|zurück|los|fest|her|hin)ge(.+)(t|en)$/);
    if (m) { add(m[1] + m[2].replace(/e$/, "") + "en"); add(m[1] + m[2] + "en"); }
    return c;
  }
  // → { w, en, art, lv } or null when it isn't a German word we know
  function baseWord(token){
    const lw = String(token).toLowerCase(), hit = k => BANK.get(k) || DICTW.get(k);
    if (hit(lw)) return hit(lw);
    if (IRREGW.has(lw)) return hit(IRREGW.get(lw).toLowerCase());
    for (const c of candidates(lw).slice(1)) if (hit(c)) return hit(c);
    return null;
  }
  // Every meaning, also when two words are spelled alike (essen / das Essen). A capital inside a sentence means a noun.
  const ALL = new Map();
  for (const src of [window.LENA_VOCAB, window.LENA_DICT]) String(src || "").split("\n").forEach(l => { if (l[0] === "~" || l[0] === "/") return; const [w, en, g] = l.split("|"); if (!w || !en) return; const k = w.toLowerCase(); if (!ALL.has(k)) ALL.set(k, []); ALL.get(k).push({ w, en, art: ARTS[g] || "" }); });
  // → { w, en, art } for a word as it stands in a sentence, or null. first: it begins the sentence, so its capital says nothing.
  function meaning(token, first){
    const lw = String(token).toLowerCase(), cap = /^[A-ZÄÖÜ]/.test(token), isCap = x => /^[A-ZÄÖÜ]/.test(x.w);
    const get = k => { const l = ALL.get(k); return !l ? null : first ? l[0] : l.find(x => isCap(x) === cap) || null; }, any = k => (ALL.get(k) || [])[0] || null;
    const irr = IRREGW.has(lw) ? IRREGW.get(lw).toLowerCase() : "", forms = candidates(lw).slice(1);
    return get(lw) || irr && any(irr) || forms.map(get).find(Boolean) || any(lw) || forms.map(any).find(Boolean) || null;
  }
  const KEY = "voicetest:words";
  let words = JSON.parse(localStorage.getItem(KEY) || "{}"); // base → { w, en, art, lv, n (you said or typed), first, last }
  // Only the learner's words count. Drop what older versions counted from Lena.
  for (const [k, e] of Object.entries(words)) { delete e.h; if (!(e.n > 0)) delete words[k]; }
  localStorage.setItem(KEY, JSON.stringify(words));
  const listeners = [];
  // Counts the learner's own words (said or typed). Returns the base forms counted.
  function count(text){ const field = "n";
    const now = Date.now(), seen = [];
    for (const tok of String(text || "").match(/[A-Za-zÄÖÜäöüß]+/g) || []) {
      const b = baseWord(tok); if (!b) continue;
      const k = b.w.toLowerCase(), e = words[k] || (words[k] = { w: b.w, en: b.en, art: b.art, lv: b.lv, n: 0, h: 0, first: now, last: 0 });
      e[field]++; if (field === "n") e.last = now; seen.push(k);
    }
    localStorage.setItem(KEY, JSON.stringify(words)); listeners.forEach(f => f());
    return seen;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function render(el, sort){
    const list = Object.values(words).filter(e => e.n > 0);
    list.sort(sort === "az" ? (a, b) => a.w.localeCompare(b.w, "de") : sort === "last" ? (a, b) => b.last - a.last : (a, b) => b.n - a.n || b.last - a.last);
    const lvName = ["", "A1", "A2", "B1"], dayAgo = Date.now() - 864e5;
    el.innerHTML = list.length ? `<div class="note">${list.length} words said · ${list.reduce((s, e) => s + e.n, 0)} times in all</div>` + list.slice(0, 200).map(e =>
      `<div class="wrow"><span class="n">${e.n}×</span><b>${esc((e.art ? e.art + " " : "") + e.w)}</b><span class="en">${esc(e.en)}</span>${e.first > dayAgo ? '<span class="tag new">new</span>' : ""}${e.lv ? `<span class="tag">${lvName[e.lv]}</span>` : ""}</div>`).join("")
      : '<div class="note">No words yet. They appear after your first answer.</div>';
  }
  // Wires a "Your words" box: list element, sort <select>, clear button.
  function mount(listEl, sortEl, clearEl){
    const draw = () => render(listEl, sortEl.value);
    sortEl.onchange = draw; listeners.push(draw);
    clearEl.onclick = () => { if (confirm("Clear all counted words on this phone?")) { words = {}; localStorage.removeItem(KEY); draw(); } };
    draw();
  }
  const isWord = x => { const k = String(x).toLowerCase(); return BANK.has(k) || DICTW.has(k) || IRREGW.has(k); };
  // Every base form a word could have (esse → esse, essen), for checking it against a word list.
  const bases = x => { const k = String(x).toLowerCase(), lem = IRREGW.get(k); return [...(lem ? [lem.toLowerCase()] : []), ...candidates(k)]; };
  window.LabWords = { baseWord, meaning, exact: w => BANK.get(w.toLowerCase()) || DICTW.get(w.toLowerCase()) || null, bases, isWord, bank: () => [...BANK.values()], count, mount, get all(){ return words; } };
})();
