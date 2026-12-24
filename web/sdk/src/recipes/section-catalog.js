// section-catalog.js: WHAT EVERY SECTION'S CATALOGUE SHARES. Plain functions over entries { id, name, type, words: [..], <facet>: id }; no word tables of its own. Pure JS: the galleries, the Library and Node read it. wordsOf(text) lower-case words searchEntries(entries, q) every word of q must start one of an entry's words (plurals, "Japanese" for japan) filterEntries(entries, f, keys) f: { [key]: id, q }; keys: the facets it reads (type first) countsBy(entries, keys) { [key]: { [id]: n } } distinctBy(entries, rules) no two cards share a name: rules are asked in order, (entry) -> a word that tells it apart, or '' heroPose(box, { aspect, fov, big }) the calm three-quarter view a thing is shown and photographed from
export const wordsOf = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
const variants = (w) => { const v = [w]; if (w.length > 3) { if (/ies$/.test(w)) v.push(w.replace(/ies$/, 'y')); if (/es$/.test(w)) v.push(w.slice(0, -2)); if (/s$/.test(w)) v.push(w.slice(0, -1)); if (/ese$/.test(w)) v.push(w.slice(0, -3)); if (/an$/.test(w)) v.push(w.slice(0, -2), w.slice(0, -1)); } return v; };
/** every word of the query must start one of the entry's words (a plural, "Japanese" for japan, "Egyptian" for egypt) */
export function searchEntries(entries, q) {
  const qs = wordsOf(q); if (!qs.length) return entries;
  return entries.filter((e) => qs.every((w) => variants(w).some((v) => e.words.some((x) => x.startsWith(v)))));
}
export function filterEntries(entries, f = {}, keys = ['type']) {
  const out = entries.filter((e) => keys.every((k) => !f[k] || e[k] === f[k])); return f.q ? searchEntries(out, f.q) : out;
}
export function countsBy(entries, keys = ['type']) {
  const c = Object.fromEntries(keys.map((k) => [k, {}])); for (const e of entries) for (const k of keys) if (e[k] != null) c[k][e[k]] = (c[k][e[k]] ?? 0) + 1; return c;
}
export function distinctBy(entries, rules = []) {
  for (const rule of rules) { const by = new Map(); for (const e of entries) { const k = String(e.name).toLowerCase(); (by.get(k) ?? by.set(k, []).get(k)).push(e); }
    for (const g of by.values()) if (g.length > 1) for (const e of g) { const w = rule(e); if (w) e.name = `${e.name}, ${w}`; } }
  return entries;
}
/*
 * THE HERO VIEW: a three-quarter view from the front left, a little above the eaves, the whole building in frame with a calm margin;
 * a town is seen from higher. box: { min: [x, y, z], max: [x, y, z] }. Returns { target: [x, y, z], position: [x, y, z], distance, yaw, pitch } (radians; yaw 0 looks along -z at the front).
 */
export function heroPose(box, { aspect = 16 / 9, fov = 40, big = false, least = 1 } = {}) {   /* least: the smallest radius framed, metres (a primrose fills the picture as a tower does) */
  const [x0, y0, z0] = box.min, [x1, y1, z1] = box.max, w = x1 - x0, h = y1 - y0, d = z1 - z0, r = Math.max(least, 0.5 * Math.hypot(w, h, d));
  const vf = (fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * Math.max(0.3, aspect)), fit = Math.min(vf, hf), distance = (r / Math.sin(fit / 2)) * (big ? 0.95 : 1.12);
  const yaw = big ? 0.62 : 0.68, pitch = big ? 0.5 : Math.min(0.42, Math.max(0.16, 0.18 + Math.atan2(h, Math.max(w, d)) * 0.25));
  const target = [(x0 + x1) / 2, y0 + h * (big ? 0.2 : 0.42), (z0 + z1) / 2];
  const position = [target[0] + Math.sin(yaw) * Math.cos(pitch) * distance, target[1] + Math.sin(pitch) * distance, target[2] + Math.cos(yaw) * Math.cos(pitch) * distance];
  return { target, position, distance, yaw, pitch };
}
