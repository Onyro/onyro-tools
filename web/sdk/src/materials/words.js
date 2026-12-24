// Words -> materials. Pure JS, no three.js: runs in a page, in Node, in a Worker. materialFromWords('a mirrored ball in a white room') -> { items: [ { role: 'ball', text: 'a mirrored ball', id: 'chrome', preset, overrides: {}, score, why }, { role: 'room', text: 'a white room', id: 'white-plaster',... } ], best } findMaterials('silver', 3) -> [{ id, name, cls, score, preset, why }] ranked by meaning (names, synonyms, tags), offline materialsForPackage(pkg) -> { building: 'brushed steel', ground: { id: 'terrazzo', overrides }... in each clause the head noun names the ROLE (ball, room, lamp, table, pot) and the other words choose the material (every preset lists what people call it). Nothing is trained: it is a table, and a hosted ranker can be added through `opts.rank`.
import { PRESETS, byId, SURFACE_PRESETS, surfaceById } from './presets.js';

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['a', 'an', 'the', 'of', 'some', 'my', 'our', 'this', 'that', 'very', 'really', 'big', 'small', 'large', 'little', 'tiny', 'old-fashioned', 'modern', 'single']);

/** head nouns and the material they usually have (when the words name none) */
export const NOUN_DEFAULTS = {
  room: 'white-plaster', wall: 'white-plaster', walls: 'white-plaster', ceiling: 'white-plaster', gallery: 'white-plaster', studio: 'white-plaster', hall: 'white-plaster', house: 'white-plaster', kitchen: 'white-plaster', bedroom: 'white-plaster', bathroom: 'porcelain',
  floor: 'oak', floorboards: 'oak', parquet: 'oak', deck: 'oak', table: 'oak', desk: 'oak', shelf: 'oak', shelves: 'oak', bench: 'oak', chair: 'oak', stool: 'oak', cabinet: 'painted-wood', door: 'painted-wood', frame: 'oak', stair: 'oak', stairs: 'oak',
  ball: 'chrome', sphere: 'chrome', orb: 'chrome', globe: 'chrome', mirror: 'chrome', lamp: 'brushed-steel', lantern: 'brushed-steel', candlestick: 'polished-gold', trophy: 'polished-gold', pipe: 'brushed-steel', handle: 'brushed-steel', knob: 'polished-gold', tap: 'chrome', faucet: 'chrome', kettle: 'brushed-steel',
  pot: 'terracotta', planter: 'terracotta', flowerpot: 'terracotta', vase: 'ceramic-glaze', bowl: 'ceramic-glaze', mug: 'ceramic-glaze', cup: 'porcelain', plate: 'porcelain', teapot: 'porcelain', jug: 'ceramic-glaze', sculpture: 'carrara-marble', statue: 'carrara-marble', bust: 'carrara-marble', column: 'carrara-marble', pillar: 'concrete',
  window: 'glass-clear', glass: 'glass-clear', water: 'glass-tinted', sea: 'glass-tinted', lake: 'glass-tinted', pool: 'glass-tinted', river: 'glass-tinted', pond: 'glass-tinted', pane: 'glass-clear', bottle: 'glass-tinted', jar: 'glass-clear', lightbulb: 'glass-frosted', shade: 'linen', lampshade: 'linen', curtain: 'linen', curtains: 'linen', sheet: 'linen', cloth: 'linen', napkin: 'linen', tablecloth: 'linen',
  sofa: 'velvet', couch: 'velvet', armchair: 'velvet', cushion: 'velvet', pillow: 'linen', bed: 'linen', rug: 'wool', carpet: 'wool', blanket: 'wool', ottoman: 'leather', bag: 'leather', shoe: 'leather', wallet: 'leather',
  pavement: 'concrete', street: 'concrete', road: 'concrete', pillarbox: 'plastic-gloss', toy: 'plastic-gloss', robot: 'plastic-gloss', car: 'plastic-gloss', tyre: 'rubber', tire: 'rubber', wheel: 'rubber',
  roof: 'terracotta', tile: 'terracotta', tiles: 'terracotta', fireplace: 'blackened-steel', stove: 'blackened-steel', gate: 'blackened-steel', railing: 'blackened-steel', fence: 'blackened-steel',
};
/** colour words -> an sRGB colour for a surface (albedo, not a light: never pure white or black) */
export const COLOUR_WORDS = {
  red: '#a8262a', crimson: '#8f1d2c', scarlet: '#c0322b', orange: '#c8662a', amber: '#c98a2b', yellow: '#d8b32e', mustard: '#c4a02a', lime: '#8fb43a', green: '#3f7a46', olive: '#6b7035', sage: '#8a9b7c', emerald: '#1f7a55', mint: '#8fc9ad',
  teal: '#2f7a86', turquoise: '#3aa0a6', cyan: '#3aa3b8', blue: '#2f5fa8', navy: '#1c2f5c', cobalt: '#2442a0', indigo: '#38358a', purple: '#6a3f8f', violet: '#7a4aa8', lavender: '#a898c8', lilac: '#b49ac4', magenta: '#a8307a', pink: '#d27a96', rose: '#c0607a', blush: '#dba7a6', salmon: '#d6806a', coral: '#d4705c',
  brown: '#6b4a34', tan: '#b08a62', beige: '#cdbf9f', cream: '#e7dfc9', ivory: '#ebe4d2', khaki: '#a69a70', sand: '#c8b48a', chocolate: '#4a2f22', burgundy: '#6c1f34', maroon: '#5c1a26', rust: '#9a4a2a', terracotta: '#b9633f',
  white: '#e8e5de', offwhite: '#e3dfd3', grey: '#8a8b8c', gray: '#8a8b8c', charcoal: '#3a3b3e', black: '#1b1b1d', silver: '#c9cacc', slate: '#585f68',
};
/** finish words -> changes to the dials (applied after the preset is chosen) */
export const FINISH_WORDS = {
  matte: (p) => ({ rough: Math.min(1, p.rough + 0.3), ...(p.clearcoat ? { clearcoat: p.clearcoat * 0.3 } : {}) }),
  flat: (p) => ({ rough: Math.min(1, p.rough + 0.25) }), dull: (p) => ({ rough: Math.min(1, p.rough + 0.25) }), satin: (p) => ({ rough: Math.max(p.rough, 0.4) }),
  glossy: (p) => ({ rough: Math.max(0.04, p.rough * 0.45), ...(p.cls === 'coated' ? { clearcoat: 1, ccRough: 0.04 } : {}) }), gloss: (p) => ({ rough: Math.max(0.04, p.rough * 0.45) }), shiny: (p) => ({ rough: Math.max(0.04, p.rough * 0.5) }), polished: (p) => ({ rough: Math.max(0.03, p.rough * 0.4) }), glassy: (p) => ({ rough: Math.max(0.03, p.rough * 0.4) }),
  rough: (p) => ({ rough: Math.min(1, p.rough + 0.3), bump: (p.bump || 0.2) * 1.8 }), coarse: (p) => ({ rough: Math.min(1, p.rough + 0.25), bump: (p.bump || 0.2) * 1.8 }), smooth: (p) => ({ rough: Math.max(0.03, p.rough * 0.6), bump: p.bump * 0.4 }),
  worn: (p) => ({ amount: Math.min(1, p.amount + 0.2), rough: Math.min(1, p.rough + 0.1) }), weathered: (p) => ({ amount: Math.min(1, p.amount + 0.3), rough: Math.min(1, p.rough + 0.15) }), aged: (p) => ({ amount: Math.min(1, p.amount + 0.25) }), antique: (p) => ({ amount: Math.min(1, p.amount + 0.25) }),
  new: (p) => ({ amount: Math.max(0, p.amount - 0.25) }), clean: (p) => ({ amount: Math.max(0, p.amount - 0.2) }), pristine: (p) => ({ amount: Math.max(0, p.amount - 0.3) }),
  wet: (p) => ({ rough: Math.max(0.1, p.rough * 0.4), __light: -0.1 }), damp: (p) => ({ rough: Math.max(0.2, p.rough * 0.7), __light: -0.06 }),
  dark: (p) => ({ __light: -0.18 }), light: (p) => ({ __light: 0.16 }), pale: (p) => ({ __light: 0.18 }), bright: (p) => ({ __light: 0.1 }), deep: (p) => ({ __light: -0.12 }),
  large: (p) => ({ scale: p.scale * 0.6 }), fine: (p) => ({ scale: p.scale * 1.7 }),
};
const PREPOSITIONS = /\b(?:in|inside|on|onto|with|beside|next to|by|under|over|above|near|against|behind|within|at|holding|containing|made of|from)\b|,|;|\band\b/;

// ------------------------------------------------------------------------------------------ the index
const INDEX = PRESETS.map((p) => {
  const phrases = new Set([...(p.words ?? []), p.name.toLowerCase(), p.id.replace(/-/g, ' ')].map(norm).filter(Boolean));
  return { p, phrases: [...phrases] };
});

const hasPhrase = (text, ph) => new RegExp('(?:^|\\s)' + ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es)?(?=\\s|$)').test(' ' + text + ' ');
/** score of a preset for a clause: the longest matched phrases count most; the id itself most of all */
function scoreOf(entry, text, role) {
  let s = 0, why = [];
  for (const ph of entry.phrases) if (hasPhrase(text, ph)) { const w = ph.split(' ').length, v = (ph === entry.p.id.replace(/-/g, ' ') ? 3.5 : 1) * (1 + 0.9 * (w - 1)) * (w > 1 ? 1.2 : 1) * (ph === role ? 0.55 : 1); s += v; why.push(ph); }
  return { s, why };
}

/** the presets that best answer a phrase, ranked: [{ id, name, cls, score, preset, why }] (opts.cls limits the class; opts.rank(query, presets) -> Promise<number[]> blends in a hosted ranker, see findMaterialsAsync) */
export function findMaterials(query, k = 5, opts = {}) {
  const text = norm(query), out = [];
  for (const e of INDEX) { if (opts.cls && e.p.cls !== opts.cls) continue; const { s, why } = scoreOf(e, text, opts.role); if (s > 0) out.push({ id: e.p.id, name: e.p.name, cls: e.p.cls, score: +s.toFixed(2), preset: e.p, why }); }
  out.sort((a, b) => b.score - a.score);
  if (!out.length) { // fall back on single-word fuzzy: a shared stem or a shared tag letter run
    const toks = text.split(' ').filter((t) => t.length > 3 && !STOP.has(t));
    for (const e of INDEX) { let s = 0; for (const t of toks) for (const ph of e.phrases) if (ph.includes(t.slice(0, Math.max(5, t.length - 2))) || t.includes(ph.slice(0, Math.max(5, ph.length - 2)))) { s += 0.4; break; } if (s) out.push({ id: e.p.id, name: e.p.name, cls: e.p.cls, score: +s.toFixed(2), preset: e.p, why: ['stem'] }); }
    out.sort((a, b) => b.score - a.score);
  }
  return out.slice(0, k);
}
/** the same with a hosted ranker mixed in: rank(query, presets) resolves to one similarity per preset (the app's SigLIP text search). Offline, the table decides alone. */
export async function findMaterialsAsync(query, k = 5, opts = {}) {
  const base = findMaterials(query, 40, opts); if (!opts.rank) return base.slice(0, k);
  try { const sims = await opts.rank(query, PRESETS), byIx = new Map(PRESETS.map((p, i) => [p.id, sims[i] ?? 0])); const all = PRESETS.filter((p) => !opts.cls || p.cls === opts.cls).map((p) => { const t = base.find((b) => b.id === p.id); return { id: p.id, name: p.name, cls: p.cls, preset: p, score: +((t?.score ?? 0) + 3 * (byIx.get(p.id) ?? 0)).toFixed(2), why: [...(t?.why ?? []), 'meaning'] }; }); return all.sort((a, b) => b.score - a.score).slice(0, k); } catch (e) { return base.slice(0, k); }
}

// ------------------------------------------------------------------------------------------ a sentence
function headNoun(tokens) { for (let i = tokens.length - 1; i >= 0; i--) { const t = tokens[i]; if (STOP.has(t)) continue; const s = t.endsWith('s') && NOUN_DEFAULTS[t.slice(0, -1)] ? t.slice(0, -1) : t; if (NOUN_DEFAULTS[s] || NOUN_DEFAULTS[t]) return NOUN_DEFAULTS[s] ? s : t; } return tokens.filter((t) => !STOP.has(t)).pop() ?? ''; }
function colourOf(tokens) { for (let i = 0; i < tokens.length; i++) { const t = tokens[i]; if (COLOUR_WORDS[t]) return { word: t, hex: COLOUR_WORDS[t] }; } return null; }

function lightness(hex, d) { const r = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(...r), mn = Math.min(...r); let l = (mx + mn) / 2; const f = (v) => Math.min(1, Math.max(0, v + d * (d > 0 ? 1 - v : v))); return '#' + r.map((v) => Math.round(f(v) * 255).toString(16).padStart(2, '0')).join(''); void l; }

/** one clause -> { role, text, id, preset, overrides, score, why } (null when there is nothing to say about it) */
function readClause(clause) {
  const text = norm(clause), tokens = text.split(' ').filter(Boolean); if (!tokens.length) return null;
  const role = headNoun(tokens), ranked = findMaterials(text, 3, { role }), colour = colourOf(tokens);
  let pick = ranked[0] ?? null, why = pick ? pick.why.slice() : [];
  // the head noun speaks when the other words name no material, and when a material word is only the noun itself ("pot" -> terracotta is the same as the noun's default)
  const nounId = NOUN_DEFAULTS[role] ?? null;
  if ((!pick || pick.score < 0.5 || pick.why[0] === 'stem') && nounId) { pick = { id: nounId, preset: byId[nounId], score: 0.8, why: ['usual ' + role] }; why = pick.why; }
  if (pick && pick.why[0] === 'stem' && !nounId) pick = null;      // a fuzzy stem alone is not a reading ("plant" is not "plank")
  if (!pick) return null;
  const p = pick.preset, ov = {};
  // finish words
  for (const t of tokens) { const f = FINISH_WORDS[t]; if (f) { const r = f({ ...p, ...ov }); for (const [k, v] of Object.entries(r)) ov[k] = v; why.push(t); } }
  // colour words recolour what has a colour of its own (not metals: gold is a material, a "red metal" is paint -> the coated class)
  let id = pick.id;
  if (colour && !why.includes(colour.word)) {
    const own = p.words?.some((w) => norm(w).split(' ').includes(colour.word)) || p.id.split('-').includes(colour.word);
    if (!own) {
      if (p.cls === 'metal') { /* a red metal is paint: the glossy plastic, recoloured */ if (colour.word !== 'silver') { id = 'plastic-gloss'; } }
      if (id === pick.id && p.cls === 'glass') { id = 'glass-tinted'; ov.attColor = colour.hex; }
      else { ov.color = colour.hex; const q = byId[id]; if (q.color2) ov.color2 = lightness(colour.hex, -0.28); if (q.color3) ov.color3 = lightness(colour.hex, 0.22); }
      why.push(colour.word);
    }
  }
  if (ov.__light !== undefined) { const base = ov.color ?? byId[id].color; ov.color = lightness(base, ov.__light); if (!ov.color2) ov.color2 = lightness(byId[id].color2, ov.__light); delete ov.__light; }
  return { role: role || id, text: text.replace(/^(a|an|the)\s+/, ''), id, preset: byId[id], overrides: ov, score: +pick.score.toFixed(2), why };
}

/* `best` is the highest-scoring one. */
export function materialFromWords(sentence) {
  const parts = norm(sentence.replace(/\bmade of\b/g, ' of ')).split(PREPOSITIONS).map((s) => s && s.trim()).filter(Boolean), items = [];
  for (const part of parts) { const it = readClause(part); if (it) items.push(it); }
  if (!items.length) { const it = readClause(norm(sentence)); if (it) items.push(it); }
  const best = items.slice().sort((a, b) => b.score - a.score)[0] ?? null;
  return { text: sentence, items, best, get(role) { return items.find((i) => i.role === role) ?? null; } };
}

/** surface kinds the package schema already has (lens/materials.js surfaceMaterial) -> library materials, so an older package speaks to the new library */
export const SURFACE_TO_MATERIAL = { clay: 'plastic-matte', asphalt: 'concrete', paving: 'terrazzo', stone: 'concrete', lawn: null, moss: null, sand: null, snow: null, dirt: 'terracotta', water: 'glass-clear', neon: 'lacquer-black' };
/**
 * What a package says about materials, per role: `pkg.materials = { building: 'brushed concrete', pole: 'blackened steel', 'ground.road': 'wet black asphalt' }` (words or { id, ...dials }),
 * and `rules[role].material` (the same) or `rules[role].surface.kind` (the older names). Returns { role: spec } where spec is { id, preset, overrides } already resolved.
 */
export function materialsForPackage(pkg = {}) {
  const out = {}, put = (role, v, why) => {
    if (!v) return; let r = null;
    if (typeof v === 'string') { const m = materialFromWords(v); r = m.best ? { id: m.best.id, preset: m.best.preset, overrides: m.best.overrides, why: m.best.why, from: why } : null; }
    else if (v.id && byId[v.id]) { const { id, ...ov } = v; r = { id, preset: byId[id], overrides: ov, why: ['id'], from: why }; }
    if (r) out[role] = r;
  };
  for (const [role, rule] of Object.entries(pkg.rules ?? {})) { if (rule?.material) put(role, rule.material, 'rule'); else if (rule?.surface?.kind && SURFACE_TO_MATERIAL[rule.surface.kind]) put(role, { id: SURFACE_TO_MATERIAL[rule.surface.kind], ...(rule.surface.color ? { color: rule.surface.color } : {}), ...(rule.surface.rough != null ? { rough: rule.surface.rough } : {}) }, 'surface'); }
  for (const [role, v] of Object.entries(pkg.materials ?? {})) put(role, v, 'materials');
  return out;
}
/** the roles found in a scene that have a material in the map (role or 'role.sub') */
export function rolesIn(roleItems, map) {
  const items = roleItems.items ?? roleItems, hits = [];
  for (const it of items) { const spec = map[it.sub ? `${it.role}.${it.sub}` : it.role] ?? map[it.role]; if (spec) hits.push({ item: it, spec }); }
  return hits;
}
/**
 * Dress the meshes of a scene's roles. `lib` = createMaterialLibrary(); `roleItems` = findRoles(...) result (or its items); `map` = materialsForPackage(pkg).
 * Items that share a mesh share its material (a piece is part of a mesh); an item with a variant seed gets a deterministic sibling so a street of lamp posts is not a row of clones.
 */
export function applyRoleMaterials(lib, roleItems, map, opts = {}) {
  const done = new Set(), out = [];
  for (const { item, spec } of rolesIn(roleItems, map)) {
    const mesh = item.mesh; if (!mesh || done.has(mesh)) continue; done.add(mesh);
    const base = opts.variants ? lib.variant(spec.preset, item.seed ?? 1, opts.variants) : spec.preset;
    out.push(...lib.apply(mesh, base, spec.overrides));
  }
  return out;
}

// ------------------------------------------------------------------------------------------ textured surfaces A separate index, asked only when the page has the surface classes (the library has a renderer), so a page without them reads words exactly as before.
const SINDEX = SURFACE_PRESETS.map((p) => ({ p, phrases: [...new Set([...(p.words ?? []), p.name.toLowerCase(), p.id.replace(/-/g, ' ')].map(norm).filter(Boolean))] }));
/** words that move a surface's knobs (surface-schema.js): its own weather, its age, a colour as its tint */
const SURFACE_FINISH = {
  wet: { wet: 0.8 }, damp: { wet: 0.45 }, soaked: { wet: 1 }, rainy: { wet: 0.8 }, mossy: { moss: 0.7 }, overgrown: { moss: 0.8 }, lichen: { moss: 0.5 }, dusty: { dust: 0.6 }, dry: { dust: 0.3 },
  snowy: { snow: 0.6 }, frosted: { snow: 0.3 }, old: { age: 0.7, wear: 0.4 }, aged: { age: 0.7 }, ancient: { age: 1, wear: 0.6, moss: 0.4 }, weathered: { age: 0.6, wear: 0.5, streaks: 0.3 }, worn: { wear: 0.6 },
  streaked: { streaks: 0.6 }, new: { age: 0, wear: 0 }, clean: { moss: 0, dust: 0, streaks: 0 },
};
/** the surface presets that best answer a phrase: [{ id, name, cls, score, preset, why, surface: true }] */
export function findSurfaceMaterials(query, k = 5, opts = {}) {
  const text = norm(query), out = [];
  for (const e of SINDEX) { if (opts.cls && e.p.cls !== opts.cls) continue; const { s, why } = scoreOf(e, text, opts.role); if (s > 0) out.push({ id: e.p.id, name: e.p.name, cls: e.p.cls, score: +s.toFixed(2), preset: e.p, why, surface: true }); }
  return out.sort((a, b) => b.score - a.score).slice(0, k);
}
/** a phrase -> the best surface preset with knobs from its other words ("a wet mossy stone wall" -> a rubble wall with its own wet and moss), or null */
export function surfaceFromWords(phrase) {
  const text = norm(phrase), tokens = text.split(' ').filter(Boolean), best = findSurfaceMaterials(text, 1)[0]; if (!best) return null;
  const ov = {}, why = best.why.slice(), said = new Set(best.why.flatMap((w) => w.split(' ')));
  for (const t of tokens) { const f = SURFACE_FINISH[t]; if (f && !said.has(t)) { Object.assign(ov, f); why.push(t); } }
  const c = colourOf(tokens); if (c && !said.has(c.word)) { ov.tint = c.hex; why.push(c.word); }
  return { id: best.id, preset: best.preset, overrides: ov, score: best.score, why, surface: true };
}
export const SURFACE_KIND_TO_SURFACE = { lawn: 'ground-meadow', grass: 'ground-meadow', moss: 'stone-mossy', sand: 'ground-shore', snow: 'ground-snowfield', dirt: 'ground-bare-soil', soil: 'ground-bare-soil', stone: 'stone-granite', rock: 'stone-granite' };
export { surfaceById };
