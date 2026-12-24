// play-sections.js: THE PLAYGROUND'S LEFT BAR IN SECTIONS. One map from a knob's `part` to the section it sits in, the same for every mesh item: Shape, Body, Crown / Tentacles, Branching, Surface / Detail, Colour, Motion, in that order. `tier: 'essential'` is shown open; the rest waits behind More. A schema with no known part keeps the old bar. sectionOf(d) -> id | null a knob's section: its own `group`, else its part's section isSectioned(schema) does any knob name a part this map knows sectionsOf(ids) -> [[id, Name]] the sections in bar order (ids this map does not know follow, in the order met) tier 'fine': an expert knob, folded under "Fine tuning" inside its own section; every other knob of a sectioned item is open, so the bar has no More tagParts(schema, table) (on copies of the entries: BREAKUP_SCHEMA and BRANCH_SCHEMA entries are shared) sets part and tier on a schema from { part: { keys: 'a b c', ess: 'a b', fine: 'c' } } tagColours(schema, table) sets sub (Body, Crown, Tips, Glow, Tone) on the colour knobs from { Body: 'a b',... }; a colour-section slider left over is Tone
export const SECTIONS = [['shape', 'Shape'], ['body', 'Body'], ['stalk', 'Stalk'], ['roots', 'Roots'], ['crown', 'Crown / Tentacles'], ['branching', 'Branching'], ['surface', 'Surface / Detail'], ['colour', 'Colour'], ['motion', 'Motion']];
export const SUBS = ['Body', 'Crown', 'Tips', 'Glow', 'Tone', 'Weathering'];
export const PART_SECTION = {
  shape: 'shape', disc: 'shape',
  body: 'body', column: 'body', rim: 'body', trunk: 'body', feet: 'body',
  crown: 'crown', tentacles: 'crown', ribbons: 'crown', dome: 'crown', micro: 'crown',
  branch: 'branching', branching: 'branching',
  stalk: 'stalk',
  surface: 'surface', detail: 'surface', roots: 'roots', look: 'surface', life: 'surface',
  colour: 'colour', color: 'colour',
  motion: 'motion',
};
const IDS = SECTIONS.map((s) => s[0]);
export const sectionOf = (d) => d?.group ?? PART_SECTION[d?.part] ?? null;
export const isSectioned = (schema) => Object.values(schema ?? {}).some((d) => PART_SECTION[d?.part] || (d?.group && IDS.includes(d.group) && d.tier));
export function sectionsOf(ids) {
  const have = new Set(ids), out = SECTIONS.filter(([g]) => have.has(g));
  for (const g of ids) if (!IDS.includes(g) && !out.some((x) => x[0] === g)) out.push([g, g[0].toUpperCase() + g.slice(1)]);
  return out;
}
export const tierFine = (schema, keys) => { for (const k of words(keys)) { if (!schema[k]) throw new Error('tierFine: no knob ' + k); schema[k] = { ...schema[k], tier: 'fine' }; } return schema; };
const words = (s) => String(s ?? '').split(/\s+/).filter(Boolean);
export function tagParts(schema, table) {
  for (const [part, { keys, ess, fine }] of Object.entries(table)) { const E = new Set(words(ess)), F = new Set(words(fine));
    for (const k of words(keys)) { if (!schema[k]) throw new Error('tagParts: no knob ' + k); schema[k] = { ...schema[k], part, tier: E.has(k) ? 'essential' : F.has(k) ? 'fine' : 'more' }; } }
  return schema;
}
export function tagColours(schema, table) {
  const seen = new Set();
  for (const [sub, keys] of Object.entries(table)) for (const k of words(keys)) { if (!schema[k]) throw new Error('tagColours: no knob ' + k); schema[k] = { ...schema[k], sub, subAt: SUBS.indexOf(sub) }; seen.add(k); }
  for (const [k, d] of Object.entries(schema)) if (!seen.has(k) && sectionOf(d) === 'colour') schema[k] = { ...d, sub: 'Tone', subAt: SUBS.indexOf('Tone') };
  return schema;
}
