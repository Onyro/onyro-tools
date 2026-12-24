// knob-labels.js: SHORT KNOB NAMES. One to three words on the row, the longer sentence behind the row's (i). One rule for every recipe the playground opens (7600 knobs, 207 recipes), no table per page: 1. a knob that declares `label` keeps it; 2. its plain name when that is already short ("Light radius", "Tip colour"); 3. else the knob's key as words ("leafDensity" -> "Leaf density") when the key reads as words; 4. else the plain name trimmed to its noun phrase, three words at most. CRYPTIC: keys that are not words (ac, ssr, dw...); they take step 4, their plain name says what they are. shortLabel(key, s) -> { label, about } about = the long sentence for the (i), '' when the label already says it shorten(schema) -> schema sets plain to the label and about to the explanation, in place (idempotent)
const CRYPTIC = new Set(['ac', 'cfl', 'pom', 'ssr', 'sss', 'ao', 'lod', 'dw', 'dd', 'bw', 'h', 'w', 'd', 'r', 't', 'a', 'b', 'len']);
const TOKEN = { lod: 'detail', ao: 'AO', ssr: 'reflections', sss: 'glow-through', tp: '', fx: 'effect', dir: 'direction' };
const LEAD = /^(how (many|much|far|deeply|tall|wide|long|thick|big|high|bright|fast|often|old|strongly|dense|light|heavy)?|whether|what|which|when|where|the|a|an|at most|between|from|of|screen-space|1 =)\s+/i;
const words = (t) => String(t ?? '').trim().split(/\s+/).filter(Boolean);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const fromKey = (k) => String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([a-z])([0-9])/g, '$1 $2').replace(/[_:.-]+/g, ' ').trim().toLowerCase().split(/[ ]+/).filter(Boolean).map((t) => TOKEN[t] ?? t).filter(Boolean);
export function trim(plain, key = '') {
  let t = String(plain ?? '').split(/[:(;,.=]/)[0].trim(); for (let i = 0; i < 3; i++) t = t.replace(LEAD, '').trim();
  t = t.replace(/\s+(is|are|grows?|grow together|on|off|per|at|in|of|for|to|the|a|an|and|or)$/i, '').trim();
  let w = words(t); if (w.length > 3) w = w.slice(0, 3); while (w.length > 1 && /^(of|the|a|an|to|and|or|in|on|per|at|for|is|are)$/i.test(w[w.length - 1])) w.pop();
  return w.join(' ').toLowerCase() || fromKey(key).join(' ');
}
export function shortLabel(key, s = {}) {
  const long = String(s.words ?? s.desc ?? ''), plain = String(s.plain ?? ''); let label = '';
  if (s.label) label = String(s.label);
  else if (plain && words(plain).length <= 3 && !LEAD.test(plain) && !/[:(,]/.test(plain)) label = plain;
  else { const kw = fromKey(key); label = !CRYPTIC.has(String(key)) && key.length > 2 && kw.length <= 3 && kw.length >= 1 ? kw.join(' ') : trim(plain || long, key); }
  label = cap(label.trim()); if (!label) label = cap(fromKey(key).slice(0, 3).join(' '));
  const sentence = [plain, long].filter((x, i, a) => x && a.indexOf(x) === i && x.toLowerCase() !== label.toLowerCase()).map((x) => cap(x.replace(/[.\s]+$/, '')));
  return { label, about: sentence.join('. ') };
}
export function shorten(schema) {
  for (const [k, s] of Object.entries(schema ?? {})) { if (!s || typeof s !== 'object' || s._short) continue; const { label, about } = shortLabel(k, s); s.about = about; s.plain = label; Object.defineProperty(s, '_short', { value: true, enumerable: false }); }
  return schema;
}
