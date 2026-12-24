// Palettes: a palette is a Library item: wall colours with weights and trim colours (doors, shutters, window frames) with weights. One plaster material (the role plaster:coloured, sdk/src/shading/library.js) is painted from it, wall and trim on the same material, the colour arriving as a per-instance `tint` attribute. palettes() / palette('cycladic') the four we have: cycladic, burano, notting-hill, mediterranean-earth (ids are 'palette-<name>' in the Library; the page's palette; listeners hear (pal, o), the city facade repaints from it. o.at = [x, z]: the facade repaints in a ripple spreading from there (o.radius m, o.ms long); without it the swap is at once (stills, reduced motion) onPalette((pal) =>...) returns the function that stops listening activePalette() the palette now in force (default Cycladic) Growth roles: a palette also names the greenery (grass, leaf, flower, bract; English summer, Tuscan, Cycladic, Secret Garden, and the photo's own), see "growth roles" below. setPalette(id, { keepGrowth: true }) repaints the houses and leaves the greenery as it is. Slots. A palette fills 16 wall slots and 8 trim slots in proportion to its weights (a colour of weight 9 in 16 slots takes about nine of them). A building stores a SLOT, not a colour, so swapping the palette recolours every building at once and nothing is regenerated. The facade numbers them 8..31 (slotStyle): its info byte's style field, 0..7 being its own palettes. slotColours(pal) -> { walls: [[r, g, b] x 16], trims: [[r, g, b] x 8] } sRGB 0..1 slotTable(pal) -> Float32Array(24 * 4) linear rgb (w = 1), walls then trims: what the facade's uniform array holds (look.setPalette) swatches(pal) -> { walls: [{ hex, name, slot }], trims: [...] } each distinct colour once, with the first slot that holds it Grouped by street. A street or cluster has ONE theme seed. It picks a small subset of the slots (two or three walls, one or two trims) and each house takes one of them by its own seed, then drifts gently from it (the palette's spread, small by default). Structure never varies: the palette changes colour only. streetTheme(themeSeed) -> { walls: [slot,...], trims: [slot,...] } pure and palette-free (the grammar runs it in a worker) housePick(theme, houseSeed) -> { wall: slot, trim: slot } the house's own pick inside the street's theme housePaint(themeSeed, houseSeed, o) -> { wall: [r, g, b], trim: [r, g, b], age, care,... } linear colours with the house's drift, ready for paintGeometry paintGeometry(THREE, geometry, paint, part) writes the per-instance attributes aTint (vec3), aAge and aCare that plaster:coloured reads; part is 'wall' or 'trim' (two meshes, one material: a wall's geometry and a trim's geometry differ only in these three constant attributes)
import { PALETTE_DATA } from './palettes-data.js';
import { runLayers, arrayDomain } from '../attrs/layers.js';
import { HASHES, noise2, fractal } from '../attrs/noise.js';

/* the facade's own palettes are 0..7 and the slots 8..31 */
export const COLOURED = 99;
export const WALL_SLOTS = 16, TRIM_SLOTS = 8, SLOT0 = 8, DEFAULT_PALETTE = 'palette-cycladic';
/** the number the facade's info byte carries for a slot (walls 0..15, trims 16..23): its style field's 8..31 */
export const slotStyle = (slot) => SLOT0 + slot;
export const trimSlot = (i) => WALL_SLOTS + i;
const SPREAD = 0.04;

export const palettes = () => PALETTE_DATA;
export const palette = (id) => PALETTE_DATA[id] ?? PALETTE_DATA['palette-' + id] ?? null;
export const paletteIds = () => Object.keys(PALETTE_DATA);

// ---------------------------------------------------------------- the page's palette
const state = (globalThis.__palette ??= { id: DEFAULT_PALETTE, listeners: new Set() });
state.gl ??= new Set(); state.chosen ??= false; state.over ??= null;
export const activePalette = () => (typeof state.id === 'object' ? state.id : palette(state.id) ?? palette(DEFAULT_PALETTE));
/* a palette id (cycladic, burano, notting-hill, mediterranean-earth), or a palette object { walls: [{ hex, weight }], trims: [...], spread? a few glowing colours) */
export function setPalette(p, o = {}) {
  const pal = typeof p === 'string' ? palette(p) : p; if (!pal || !pal.walls?.length || !pal.trims?.length) throw new Error('palette: no palette ' + (typeof p === 'string' ? p : JSON.stringify(p).slice(0, 40)));
  state.id = typeof p === 'string' ? pal.id : pal; state.chosen = true; for (const fn of state.listeners) fn(pal, o);
  if (pal.growth && !o.keepGrowth) { state.over = null; sayGrowth(o); }
  return pal;
}
export function onPalette(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); }

// ---------------------------------------------------------------- growth roles A palette may carry `growth`, the greenery named by role, each role a small set with weights: grass [{ id, name, base, mid, tip, dry, weight }] a kind of grass, root to tip, and the tone it dries to leaf [{ id, name, young, mature, autumn, weight }] a kind of tree or shrub leaf flower [{ id, name, hex, weight }] bract [{... }] one hue each (a bract is the papery colour of a bougainvillea) amount { leaf, flower, bract, lift } 0..1: how far a role recolours what a recipe grows (0 keeps the species' own colours); lift: how far the set's own lightness replaces the leaf's (a pale palette); spread: a plant's drift from its mass (default 0.05) Every growth recipe asks for these by role and none holds a hex of its own once a palette is in force; "make all the trees pink") writes roles over the palette's own: setGrowth({ leaf: [...], amount: { leaf: 0.85 } }); setGrowth(null) hands them back onGrowth((growth, o) =>...) a recipe listens and repaints from uniforms; returns the function that stops listening growthPick(role, { theme, seed, spread, at, age, stage, height, wet, pick, sets, growth }) the set of a mass (theme seed, by weights; pick: a set by id; sets: your own list, a species' own colour) with this plant's place on the set's ramp and its own drift (seed), the ground patch at `at` ([x, z]) and the attributes (0..1): { index, id, t, warm, ramp,...hex colours } (gradients below) growthTable(role, n) the first n sets as rows for a shader's uniform array: [{ set, cum }], cum the running share (2 beyond the last set so a step() never lands on a padded row) growthStyle(growth, seed) the scene planner's class palette (sdk/src/recipes/scene-map.js planScene) made from the roles: the grass classes, the tendrils, the carpets and the leaf colour of strand trees
export const growthOf = (pal) => pal?.growth ?? null;
export function activeGrowth() {
  const base = state.chosen ? growthOf(activePalette()) : null, o = state.over; if (!base && !o) return null;
  return { spread: 0.05, ...(base ?? {}), ...(o ?? {}), amount: { leaf: 0, flower: 0, bract: 0, lift: 0, ...(base?.amount ?? {}), ...(o?.amount ?? {}) } };
}
function sayGrowth(o = {}) { const g = activeGrowth(); for (const fn of state.gl) fn(g, o); }
export function setGrowth(patch, o = {}) {
  if (!patch) state.over = null;
  else { const over = { ...(state.over ?? {}), ...patch, amount: { ...(state.over?.amount ?? {}), ...(patch.amount ?? {}) } }; for (const k of Object.keys(patch)) if (patch[k] === null) { delete over[k]; delete over.amount[k]; } state.over = Object.keys(over).length > 1 || Object.keys(over.amount).length ? over : null; }
  sayGrowth(o); return activeGrowth();
}
export function onGrowth(fn) { state.gl.add(fn); return () => state.gl.delete(fn); }
const sRGB = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const COLOUR_KEYS = ['hex', 'base', 'mid', 'tip', 'dry', 'young', 'mature', 'autumn'];
/** the index of a set by weights, from a number in 0..1 */
export function pickBy(sets, u) { const tot = sets.reduce((a, c) => a + c.weight, 0); let acc = 0; for (let i = 0; i < sets.length; i++) { acc += sets[i].weight / tot; if (u < acc) return i; } return sets.length - 1; }
export function growthPick(role, o = {}) {
  const g = o.growth === undefined ? activeGrowth() : o.growth, sets = o.sets ?? g?.[role]; if (!Array.isArray(sets) || !sets.length) return null;
  const seed = o.seed ?? 0, index = o.pick != null ? Math.max(0, sets.findIndex((s) => s.id === o.pick)) : pickBy(sets, rnd(o.theme ?? seed, 41)), set = sets[index];
  const V = varyOf(role, g, set, o.spread != null ? { spread: o.spread } : null), P = o.at ? patchAt(o.at[0], o.at[o.at.length - 1], V) : { ramp: 0, warm: 0 };
  let t = V.ramp[0] + (V.ramp[1] - V.ramp[0]) * rnd(seed, 44) + P.ramp; for (const k of BY) if (o[k] != null) t += V.by[k] * (o[k] - 0.5); t = Math.max(0, Math.min(1, t));
  const j = [rnd(seed, 42) * 2 - 1, rnd(seed, 43) * 2 - 1, rnd(seed, 45) * 2 - 1], paint = (lin) => sRGB(fromLinear(jitter(lin, j, V, P.warm))), out = { index, id: set.id, name: set.name, t, warm: P.warm };
  for (const k of COLOUR_KEYS) if (set[k]) out[k] = paint(toLinear(hex(set[k])));
  if (RAMP_ROLES.has(role) || set.ramp) { const R = rampOf(set); out.ramp = R; out.hex = paint(rampAt(R.map((h) => toLinear(hex(h))), t)); }
  return out;
}
export function growthTable(role, n = 3, g = activeGrowth()) {
  const sets = (g?.[role] ?? []).slice(0, n); if (!sets.length) return [];
  const tot = sets.reduce((a, c) => a + c.weight, 0); let acc = 0;
  const rows = sets.map((set, i) => { acc += set.weight / tot; return { set, cum: i === sets.length - 1 ? 2 : acc }; });
  while (rows.length < n) rows.push({ set: sets[sets.length - 1], cum: 2 });
  return rows;
}
const mixHex = (a, b, k) => { const x = hex(a), y = hex(b); return sRGB(x.map((v, i) => v + (y[i] - v) * k)); }, dim = (h, k) => sRGB(hex(h).map((v) => v * k));
export function growthStyle(g = activeGrowth(), seed = 1) {
  if (!g?.grass?.length) return {};
  const out = {}, G = g.grass, one = (i) => G[pickBy(G, rnd(seed, 51 + i))] ?? G[0];
  for (let i = 0; i < 4; i++) { const s = one(i); out['tuft-' + i] = { base: s.base, mid: mixHex(s.mid, s.dry, 0.12 * i), top: mixHex(s.tip, s.dry, 0.2 * i) }; }
  out.tendril = G.slice(0, 2).map((s) => ({ base: dim(s.base, 0.8), mid: s.mid, top: s.tip, glow: s.tip }));
  const s0 = G[0]; out.carpet = { base: dim(s0.base, 0.55), mid: s0.base, top: dim(s0.mid, 0.9), glow: s0.tip }; out.clump = { base: dim(s0.base, 0.5), mid: s0.base, top: s0.mid, glow: s0.tip };
  const L = g.leaf?.[0]; if (L && (g.amount?.leaf ?? 0) > 0) { out.tree = { leaf: L.mature }; out['tree-far'] = { leaf: dim(L.mature, 0.9) }; out.crown = { base: dim(L.mature, 0.2), mid: dim(L.mature, 0.5), top: L.mature, glow: L.young }; }
  return out;
}

// the data half lives here, the shaders read growthRamps or the per-instance attributes of growthLayers. set.ramp a flower or bract set may carry 2 to 4 sRGB stops from deep (t = 0: the heart, a bud, a shaded bed) to pale (t = 1: an old or sun-bleached petal), its hex in between. Without one, rampOf derives it from the hex (deeper and warmer one way, paler and cooler the other), so every palette and every species varies by itself. growth.vary how plants of one set differ; vary.flower (or any role) and set.vary override it. A palette without one gets these from its spread s: hue, sat, val a plant's own drift: turns of hue, a share of saturation, a share of value (0.4 s, 2 s, 1.5 s: the old single spread split in three) ramp [lo, hi] where a plant sits on its set's ramp, by its own seed ([0.35, 0.65]) patch { size, ramp, warm, seed } beds: a noise of wavelength `size` m slides the ramp (+- ramp) and the warmth (+- warm, a red-blue tilt), so one bed reads paler and warmer than the next by { age, stage, height, wet } how far each attribute (0..1, 0.5 neutral) slides the ramp: older, more open and taller read paler, wet deeper rampOf(set) -> [deep, mid, pale] three sRGB hex stops varyOf(role, growth, set) -> the vary in force, every field filled patchAt(x, z, vary) -> { ramp, warm } the bed's slides at a ground point (the same numbers as growthLayers' noise layers, attrs/noise.js flavour 'attr') growthRamps(role, n, growth, { pick, sets }) -> { count, ids, sets: Float32Array(n * 12), vary: Float32Array(16) } the uniform arrays for a shader (linear rgb): sets, per set i: [deep.rgb, cum] [mid.rgb, share] [pale.rgb, 0] (cum the running share by weight, 2 from the last set on so a step() never lands on a padded row) vary: [hue, sat, val, amount] [rampLo, rampHi, patchRamp, patchWarm] [patchSize, patchSeed, lift, count] [byAge, byStage, byHeight, byWet] growthLayers(role, growth, { attrs, seed }) -> attrlayers/1 spec writing aRamp (0..1), aWarm (+-) and aHsv (vec3, -1..1) on the instance domain: a far ring, a climber or a flower field placed on the CPU stores these, NOT a baked colour, and its shader colours from growthRamps, so a palette swap repaints it live. attrs names the 0..1 attributes the domain holds (age, stage, height, wet). speciesSet(id, bloom) -> a set from a botany species (botany/blooms.js: head.color, head.ramp): the species' own colour takes the same ramp and drift as a palette's (pass it as sets: [..])
const BY = ['age', 'stage', 'height', 'wet'], RAMP_ROLES = new Set(['flower', 'bract']);
const VARY0 = { ramp: [0.35, 0.65], patch: { size: 7, ramp: 0.38, warm: 0.05, seed: 7 }, by: { age: 0.25, stage: 0.3, height: 0.15, wet: -0.3 } };
export function varyOf(role, g, set = null, over = null) {
  const s = over?.spread ?? g?.spread ?? 0.05, layers = [g?.vary, g?.vary?.[role], set?.vary, over], V = { hue: s * 0.4, sat: s * 2, val: s * 1.5, ramp: [...VARY0.ramp], patch: { ...VARY0.patch }, by: { ...VARY0.by } };
  for (const L of layers) if (L) for (const k of ['hue', 'sat', 'val', 'ramp', 'patch', 'by']) if (L[k] != null) V[k] = k === 'patch' || k === 'by' ? { ...V[k], ...L[k] } : L[k];
  return V;
}
const HCACHE = new Map(), hashOf = (seed) => { let h = HCACHE.get(seed); if (!h) HCACHE.set(seed, (h = HASHES.attr(seed))); return h; };
export function patchAt(x, z, V) {
  const P = V.patch, f = (seed) => fractal((a, b, c) => noise2(a, c, hashOf(seed), 0), x / P.size, 0, z / P.size, { type: 'fbm', octaves: 2 });
  return { ramp: (f(P.seed | 0) * 2 - 1) * P.ramp, warm: (f((P.seed | 0) + 1) * 2 - 1) * P.warm };
}
const rgb2hsv = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d > 1e-9) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, mx > 0 ? d / mx : 0, mx]; };
const hsv2rgb = ([h, s, v]) => { h = ((h % 1) + 1) % 1; s = Math.max(0, Math.min(1, s)); const k = h * 6, i = Math.floor(k) % 6, f = k - Math.floor(k), p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f)); return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i]; };
/** move a hue toward the warm pole (orange red, 0.04) by d turns; a negative d moves it away (cooler) */
const warmTo = (h, d) => { const delta = ((0.04 - h + 1.5) % 1) - 0.5; return h + (d >= 0 ? Math.sign(delta) * Math.min(Math.abs(delta), d) : -Math.sign(delta || 1) * -d); };
/** a plant's colour from a linear one: the bed's warm tilt, then its own hue, saturation and value drift (j: three numbers in -1..1) */
function jitter(lin, j, V, warm = 0) { const [h, s, v] = rgb2hsv([lin[0] * (1 + warm), lin[1], lin[2] * (1 - warm)]); return hsv2rgb([h + j[0] * V.hue, s + j[1] * V.sat, Math.max(0, v * (1 + j[2] * V.val))]); }
const rampAt = (stops, t) => { const n = stops.length - 1, x = Math.max(0, Math.min(1, t)) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i; return stops[i].map((c, k) => c + (stops[i + 1][k] - c) * f); };
export function rampOf(set) {
  if (Array.isArray(set?.ramp) && set.ramp.length >= 2) { const L = set.ramp.map((h) => toLinear(hex(h))); return [0, 0.5, 1].map((t) => sRGB(fromLinear(rampAt(L, t)))); }
  const base = set?.hex ?? set?.mature ?? set?.mid; if (!base) return null;
  const [h, s, v] = rgb2hsv(hex(base));
  return [sRGB(hsv2rgb([warmTo(h, 0.025), Math.min(1, s * 1.18 + 0.06), v * 0.8])), base.toLowerCase(), sRGB(hsv2rgb([warmTo(h, -0.02), s * 0.5, Math.min(1, v * 1.06 + 0.05)]))];
}
/** a set from a botany species (blooms.js): its own head colour, and its ramp when the table names one (the colour forms of the wild plant) */
export const speciesSet = (id, bloom) => ({ id, name: bloom?.label ?? id, hex: bloom?.head?.color ?? '#ffffff', ...(bloom?.head?.ramp ? { ramp: bloom.head.ramp } : {}), weight: 1 });
export function growthRamps(role, n = 8, g = activeGrowth(), o = {}) {
  let sets = o.sets ?? g?.[role]; if (!Array.isArray(sets) || !sets.length) return null;
  if (o.pick) { const named = sets.find((s) => s.id === o.pick); if (named) sets = [named, ...sets.filter((s) => s !== named)]; }
  const use = sets.slice(0, n), tot = use.reduce((a, c) => a + c.weight, 0), S = new Float32Array(n * 12), V = varyOf(role, g); let acc = 0;
  use.forEach((set, i) => { acc += set.weight / tot; const R = rampOf(set).map((h) => toLinear(hex(h))); S.set([...R[0], i === use.length - 1 ? 2 : acc, ...R[1], set.weight / tot, ...R[2], 0], i * 12); });
  for (let i = use.length; i < n; i++) S.set(S.subarray((use.length - 1) * 12, use.length * 12), i * 12);
  const vary = new Float32Array([V.hue, V.sat, V.val, g?.amount?.[role] ?? (o.sets ? 1 : 0), V.ramp[0], V.ramp[1], V.patch.ramp, V.patch.warm, V.patch.size, V.patch.seed, g?.amount?.lift ?? 0, use.length, V.by.age, V.by.stage, V.by.height, V.by.wet]);
  return { count: use.length, ids: use.map((s) => s.id), sets: S, vary };
}
export function growthLayers(role, g = activeGrowth(), o = {}) {
  const V = varyOf(role, g), seed = o.seed ?? 1, P = V.patch, noise = (sd, amp) => ({ op: 'noise', blend: 'add', noise: { type: 'fbm', size: P.size, seed: sd, octaves: 2, axes: 'xz' }, out: [-amp, amp] });
  const by = (o.attrs ?? []).filter((k) => V.by[k]).map((k) => ({ op: 'expr', blend: 'add', expr: `(${k} - 0.5) * ${V.by[k]}` }));
  return { format: 'attrlayers/1', lists: [
    { attr: 'aRamp', domain: 'instance', clamp: [0, 1], layers: [{ op: 'randomize', min: V.ramp[0], max: V.ramp[1], seed: seed + 44 }, noise(P.seed | 0, P.ramp), ...by] },
    { attr: 'aWarm', domain: 'instance', layers: [{ op: 'set', value: 0 }, noise((P.seed | 0) + 1, P.warm)] },
    { attr: 'aHsv', domain: 'instance', width: 3, layers: [{ op: 'randomize', min: [-1, -1, -1], max: [1, 1, 1], seed: seed + 42 }] },
  ] };
}

// ---------------------------------------------------------------- colours
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const toLinear = (rgb) => rgb.map(lin);
const unlin = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);
export const fromLinear = (rgb) => rgb.map(unlin);
/** n slots in proportion to the weights (largest remainder), as indices into the list */
function expand(list, n) {
  const tot = list.reduce((s, c) => s + c.weight, 0), q = list.map((c) => (c.weight / tot) * n), take = q.map((v) => Math.floor(v));
  let left = n - take.reduce((a, b) => a + b, 0); const order = q.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k++, left--) take[order[k % order.length][1]]++;
  const out = []; take.forEach((t, i) => { for (let k = 0; k < t; k++) out.push(i); });
  return out;
}
/** the colours of the 16 wall slots and 8 trim slots (sRGB) */
export function slotColours(pal = activePalette()) {
  return { walls: expand(pal.walls, WALL_SLOTS).map((i) => hex(pal.walls[i].hex)), trims: expand(pal.trims, TRIM_SLOTS).map((i) => hex(pal.trims[i].hex)) };
}
export function slotTable(pal = activePalette()) {
  const { walls, trims } = slotColours(pal), t = new Float32Array((WALL_SLOTS + TRIM_SLOTS) * 4);
  [...walls, ...trims].forEach((c, i) => { const l = toLinear(c); t.set([l[0], l[1], l[2], 1], i * 4); });
  return t;
}
export const spreadOf = (pal = activePalette()) => pal.spread ?? SPREAD;
/** each distinct wall and trim colour once, with its name and the first slot that holds it (trims numbered 16..23, like trimSlot) */
export function swatches(pal = activePalette()) {
  const one = (list, n, off) => { const out = [], seen = new Set(); expand(list, n).forEach((ci, slot) => { if (seen.has(ci)) return; seen.add(ci); out.push({ hex: list[ci].hex, name: list[ci].name ?? '', slot: slot + off }); }); return out; };
  return { walls: one(pal.walls, WALL_SLOTS, 0), trims: one(pal.trims, TRIM_SLOTS, WALL_SLOTS) };
}

// ---------------------------------------------------------------- seeds
function mix32(a, b = 0, c = 0) { let h = (a | 0) ^ Math.imul((b | 0) + 0x9e3779b9, 0x85ebca6b) ^ Math.imul((c | 0) + 0x7f4a7c15, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); return (h ^ (h >>> 16)) >>> 0; }
const rnd = (a, b = 0, c = 0) => mix32(a, b, c) / 4294967296;

/** a street's theme from its seed: a small subset of the slots. Pure and palette-free, so the grammar can run it anywhere. o: { walls: [min, max], trims: [min, max] } */
export function streetTheme(themeSeed, o = {}) {
  const wr = o.walls ?? [2, 3], tr = o.trims ?? [1, 2], nW = wr[0] + Math.floor(rnd(themeSeed, 1) * (wr[1] - wr[0] + 1)), nT = tr[0] + Math.floor(rnd(themeSeed, 2) * (tr[1] - tr[0] + 1));
  const draw = (n, size, salt) => { const pool = Array.from({ length: size }, (_, i) => i), out = []; for (let k = 0; k < Math.min(n, size); k++) { const j = k + Math.floor(rnd(themeSeed, salt, k) * (size - k)); [pool[k], pool[j]] = [pool[j], pool[k]]; out.push(pool[k]); } return out; };
  return { walls: draw(nW, WALL_SLOTS, 3), trims: draw(nT, TRIM_SLOTS, 4).map(trimSlot) };
}
/** a house's own pick inside the street's theme: one of its slots, evenly (the palette's weights already live in how many slots a colour fills, so a whitewash-heavy palette gives whitewash streets) */
export function housePick(theme, houseSeed) {
  const pick = (list, salt) => list[Math.floor(rnd(houseSeed, salt) * list.length)];
  return { wall: pick(theme.walls, 11), trim: pick(theme.trims, 12) };
}

/**
 * The paint of one house: its wall and trim colours (linear rgb, the house's gentle drift applied) and its age and care (0..1). The drift is a small share of value and hue picked
 * from the house's seed; the palette's own `spread` sets the size (o.spread overrides it; 0 gives the palette's colour exactly).
 * o: { palette = the page's, spread, age: [lo, hi], care: [lo, hi] }
 */
export function housePaint(themeSeed, houseSeed, o = {}) {
  const pal = o.palette ?? activePalette(), theme = streetTheme(themeSeed, pal.theme), pick = housePick(theme, houseSeed), { walls, trims } = slotColours(pal), sp = o.spread ?? spreadOf(pal);
  const drift = (c, salt) => { const l = toLinear(c), t = (rnd(houseSeed, salt) * 2 - 1) * sp, v = 1 + (rnd(houseSeed, salt, 1) * 2 - 1) * sp * 1.5; return [l[0] * (1 + t) * v, l[1] * v, l[2] * (1 - t) * v]; };
  const ar = o.age ?? [0.1, 0.55], cr = o.care ?? [0.45, 0.95];
  return { slotWall: pick.wall, slotTrim: pick.trim, wall: drift(walls[pick.wall], 21), trim: drift(trims[pick.trim - WALL_SLOTS], 22),
    age: ar[0] + (ar[1] - ar[0]) * rnd(houseSeed, 31), care: cr[0] + (cr[1] - cr[0]) * rnd(houseSeed, 32) };
}

/** write the per-instance attributes plaster:coloured reads onto a geometry: aTint (vec3, linear), aAge and aCare (0..1), the same value on every vertex (an instanced mesh sets them per instance) */
export function paintGeometry(THREE, geometry, paint, part = 'wall') {
  const D = arrayDomain({ n: geometry.attributes.position.count });
  runLayers({ lists: [{ attr: 'aTint', width: 3, layers: [{ op: 'set', value: paint[part] ?? paint.wall }] }, { attr: 'aAge', layers: [{ op: 'set', value: paint.age ?? 0.3 }] }, { attr: 'aCare', layers: [{ op: 'set', value: paint.care ?? 0.7 }] }] }, D);   // three layer lists (attrlayers/1): the same value on every vertex
  geometry.setAttribute('aTint', new THREE.BufferAttribute(D.data('aTint'), 3)); geometry.setAttribute('aAge', new THREE.BufferAttribute(D.data('aAge'), 1)); geometry.setAttribute('aCare', new THREE.BufferAttribute(D.data('aCare'), 1));
  return geometry;
}
