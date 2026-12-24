// save-name.js: Pure, no imports, no page code. its id); null when it is free freeName(name, list, self, words) the name itself when free; else with the first word that says the difference ("Olive grove, evening"); a number ("Olive grove 2") only when no word is left; max: the ones Save writes over knobWords(from, now) what differs between two sets of knobs whose stage has no words of its own: ['more leaf size', 'olive'] carpetWords(from, now) what differs between two carpets' params in plain words: ['denser', 'taller', 'with oak'] carpetSuggest({ base, from, now, nameOf }) "Olive grove, denser"; from nothing: "Olive and grass carpet"
export const cleanName = (t) => String(t ?? '').replace(/[<>\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
/* commas and dashes apart too: the small things are kept under a name of letters and numbers only, and "Blue, dusk" would write over "Blue dusk" */
const key = (t) => { const c = cleanName(t).normalize('NFC').toLowerCase(); return c.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || c; };
export const takenBy = (name, list = [], self = null) => { const k = key(name); return (k && list.find((x) => (self == null || x.id !== self) && key(x.name) === k)) || null; };
export function freeName(name, list = [], self = null, words = [], max = 79) {
  const n0 = cleanName(name); if (!takenBy(n0, list, self)) return n0;
  const n1 = n0.replace(/, (my mix|another one)$/, ''); for (const base of new Set([n1, n1.replace(/, [^,]*$/, '')])) for (const w of words) { const n = cleanName(base + ', ' + w);   /* too long or all used: another word in place of its last one */
    if (w && !(' ' + key(n0) + ' ').includes(' ' + key(w).replace(/^with /, '') + ' ') && n.length <= max && !takenBy(n, list, self)) return n; }
  const have = new Set(list.filter((x) => self == null || x.id !== self).map((x) => key(x.name))), stem = n0.replace(/ \d{1,3}$/, '').slice(0, max - 4).trim();
  for (let n = 2; ; n++) if (!have.has(key(stem + ' ' + n))) return stem + ' ' + n;
}
/* a playground's address after a save: What pointed at the thing before (a preset, its source, a knob in the address) goes; the rest stays */
export function playAddress(search, id, read = []) { const u = new URLSearchParams(search); if (!u.has('play') || !id) return null; u.set('play', id); for (const k of ['preset', 'from', 'variation', ...read]) if (k !== 'play' && k !== 'save') u.delete(k); return '?' + u; }   /* read: the words the stage itself took from the address as it opened (LIBPLAY.fromAddress); never by a knob's name: size, kind, section, type and light are the Library's own filters */
export const isHis = (a) => !!a && !(a.tags ?? []).includes('starter') && (/^(playground|Recipe lab|Builder)/.test(String(a.createdBy?.experiment ?? '')) || /made in the Builder/.test(String(a.lineage?.request ?? '')));
export function knobWords(from = {}, now = {}, max = 2) {
  const out = [], say = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').toLowerCase();
  for (const [k, v] of Object.entries(now)) { const o = from[k]; if (k === 'seed' || v == null || o === v) continue;
    if (typeof v === 'number' && typeof o === 'number') { const d = Math.abs(v - o) / Math.max(1e-6, Math.abs(v), Math.abs(o)); if (d > 0.06) out.push([d, (v > o ? 'more ' : 'less ') + say(k)]); }
    else if (typeof v === 'string' && v.length < 24 && !/^(#|\d|https?:|\/)/.test(v)) out.push([0.9, say(v)]); else if (typeof v === 'boolean') out.push([0.5, (v ? 'with ' : 'no ') + say(k)]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max).map((x) => x[1]);
}
/** the part of the day by the clock, and the day itself: what a thing with nothing to say is called ("22 December, morning") */
export const dayPart = (d = new Date()) => { const h = d.getHours(); return h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'night'; };
export const dayName = (d = new Date()) => d.getDate() + ' ' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getMonth()];
/** A SCENE'S NAME: the scene it came from, else what is in it (carpets and towns first, then what there is most of), with its light; an empty one takes the day.
 *  { from: title | null, items: [{ name, big, r }], light: 'Dusk' | null, now } -> { name, words: [what may tell it apart] } */
export function sceneSuggest({ from = null, items = [], light = null, now = new Date() } = {}) {
  const day = light && !/^(day|as built)$/i.test(light) ? light.toLowerCase() : null, n = new Map(); for (const it of items) { const k = cleanName(it?.name).replace(/, .*$/, '').replace(/ \d+$/, ''); if (!k || /^(new carpet|untitled|my )/i.test(k)) continue; const h = n.get(key(k)) ?? { name: k, w: 0 }; h.w += it.big ? 1000 + (it.r ?? 0) : 1; n.set(key(k), h); }
  const top = [...n.values()].sort((a, b) => b.w - a.w).map((x) => x.name), words = [day, ...top.slice(0, 3).map((t) => 'with ' + t.toLowerCase()), dayPart(now), dayName(now)].filter(Boolean); if (from) return { name: cleanName(from), words };
  if (top.length) return { name: cleanName([top.slice(0, 2).map((t, i) => (i ? t.toLowerCase() : t)).join(' and '), day].filter(Boolean).join(', ')).replace(/^./, (c) => c.toUpperCase()), words };
  return { name: dayName(now) + ', ' + (day ?? dayPart(now)), words };
}
const list3 = (a) => (a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
const membersOf = (P) => (P?.layers ?? []).flatMap((L) => (Array.isArray(L.members) ? L.members : Array.isArray(L.mix) ? L.mix : []).map((m) => ({ id: String(m.id), name: m.name ?? null, w: (m.ratio ?? 1) * (L.density ?? 1) * ({ canopy: 3, emergent: 3, understorey: 2, ground: 0.5 }[L.role] ?? 1) })));
const plain = (id) => String(id).replace(/^r:/, '').replace(/^(preset|component|botany|garden|mine)-/, '').replace(/^(tree|flower|grass|plant)-(?=.)/, '').replace(/[-_]/g, ' ').trim();
/** how much is laid in all: the carpet's own density times its layers' */
const amount = (P) => (P?.density ?? 1) * (P?.layers ?? []).reduce((s, L) => s + (L.density ?? 1), 0);
export function carpetWords(from, now, nameOf = () => null) {
  if (!from || !now) return []; const out = [], a = amount(from), b = amount(now), A = membersOf(from), B = membersOf(now), nm = (m) => String(nameOf(m.id) ?? m.name ?? plain(m.id)).toLowerCase(), ids = (l) => new Set(l.map((m) => m.id)), IA = ids(A), IB = ids(B), uniq = (l) => [...new Set(l)];
  if (a > 0 && b / a > 1.12) out.push('denser'); else if (a > 0 && b / a < 0.88) out.push('sparser');
  const h = (now.height ?? 1) / (from.height ?? 1); if (h > 1.08) out.push('taller'); else if (h < 0.92) out.push('shorter');
  const plus = uniq(B.filter((m) => !IA.has(m.id)).sort((x, y) => y.w - x.w).map(nm)), minus = uniq(A.filter((m) => !IB.has(m.id)).sort((x, y) => y.w - x.w).map(nm)); if (plus.length) out.push('with ' + list3(plus.slice(0, 2))); if (minus.length && out.length < 3) out.push('no ' + minus[0]);
  const paint = (P) => new Map([['all', P.colours], ...(P.layers ?? []).flatMap((L, i) => [[i + (L.role ?? ''), L.colours], ...(Array.isArray(L.members) ? L.members : []).map((m) => [m.id, m.colours])])].map(([k, c]) => [k, JSON.stringify(c ?? null)])), pa = paint(from), pb = paint(now);
  if (out.length < 3 && [...pa].some(([k, c]) => pb.has(k) && pb.get(k) !== c)) out.push('new colours');
  return out.slice(0, 3);
}
export function carpetSuggest({ base = '', from = null, now = null, nameOf = () => null } = {}) {
  if (base && from) { const w = carpetWords(from, now, nameOf); return cleanName(base.replace(/, (denser|sparser|taller|shorter|with |no |new colours|my mix).*$/, '') + ', ' + (w.length ? w.join(', ') : 'my mix')); }
  const top = [...new Set(membersOf(now).sort((x, y) => y.w - x.w).map((m) => String(nameOf(m.id) ?? m.name ?? plain(m.id)).toLowerCase()))].slice(0, 2);
  return (top.length ? top.join(' and ') + ' carpet' : 'new carpet').replace(/^./, (c) => c.toUpperCase());
}
