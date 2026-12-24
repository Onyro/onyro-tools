// member-knobs.js: THE ONE MAPPING FROM A CARPET MEMBER'S SLIDERS TO WHAT IT DRAWS. Pure data and arithmetic (Node and the page, no three.js), so a test can move every slider and read what it does. COLOUR ROLES (C18, one name each): petal, centre, stem, leaf (a flower); leaf and tip (grass); tone and tip (a mesh member: coral, Onyro elements); the forest's own main, accent, tip, bark stay for trees. A member's colours record is the forest one ({ from, palette, swatches: { main, accent, tip, bark, petal, centre, stem, leaf } }). A role swatch set by hand wins; else a palette or the forest's swatches give it: petal <- main, leaf <- accent, centre <- tip, stem <- bark (or the accent); so a carpet-wide palette change reaches every role of every member. roleColours(record, R) -> { petal, centre, stem, leaf } (a role missing = the member keeps its own) R: resolveForestColours(record) slotsFor(kind, params?) -> the colour sliders a member of that kind shows: [{ k, name, def }] (the label says what it colours) kindOfMember(id, { blooms, coral, onyro }) -> 'flower' | 'grass' | 'coral' | 'recipe' | 'tree' SIZE: a member's Smallest and Largest (sizeRange) reach every instance of every kind: sizeScaleHook(entries) is the carpet's `vary` hook for ground members (rows' height and width x a stateless hash in the range), rangeKey/colourKey are the parts of a shared carpet's key that these sliders change.
const HEX = /^#[0-9a-f]{6}$/i;
export const okHex = (h) => HEX.test(String(h ?? ''));
export const ROLE_KEYS = ['petal', 'centre', 'stem', 'leaf'];
/** which forest slot gives a role when no role swatch is set */
export const ROLE_FROM = { petal: 'main', leaf: 'accent', centre: 'tip', stem: 'bark' };
export const ROLE_NAMES = { petal: 'Petals', centre: 'Centre', stem: 'Stem', leaf: 'Leaves', tone: 'Colour', tip: 'Tips', main: 'Main', accent: 'Accent', bark: 'Bark' };
const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const toHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
export const darker = (h, k = 0.62) => (okHex(h) ? toHex(toRgb(h).map((v) => v * k)) : h);
export const lighter = (h, k = 0.25) => (okHex(h) ? toHex(toRgb(h).map((v) => v + (1 - v) * k)) : h);

/** the forest slots and role swatches a record sets by hand, lower-cased (a hex only) */
const swatchesOf = (rec, R) => {
  const own = {}, raw = rec?.swatches ?? {};
  for (const k of [...ROLE_KEYS, 'main', 'accent', 'tip', 'bark']) if (okHex(raw[k])) own[k] = raw[k].toLowerCase();
  const sw = R?.swatches ?? {};
  for (const k of ['main', 'accent', 'tip', 'bark']) if (okHex(sw[k])) own[k] ??= sw[k].toLowerCase();
  return own;
};
/**
 * The colour each role takes from a colours record. `R` is the engine's resolved record (forest-colours.js resolveForestColours) or null. A role with nothing behind it is left out (the member keeps its own colour);
 * natural colours with nothing edited give {} (nothing moves).
 */
export function roleColours(rec, R = null, o = {}) {
  const sw = swatchesOf(rec, R), out = {}, hand = {};
  for (const k of [...ROLE_KEYS, 'main', 'accent', 'tip', 'bark']) if (okHex(rec?.swatches?.[k])) hand[k] = rec.swatches[k].toLowerCase();
  if (!Object.keys(hand).length && !R?.swatches) return out;
  for (const r of ROLE_KEYS) {
    /* a swatch set by hand (the role's own, else the forest slot behind it) always wins; a palette (scene, Library) gives only the leaf and the stem: the flower role of the palette (growth.flower) dresses petals and centres */
    let v = hand[r] ?? hand[ROLE_FROM[r]];
    if (!v && (r === 'leaf' || r === 'stem')) v = sw[r] ?? sw[ROLE_FROM[r]] ?? (r === 'stem' && o.stemFromAccent ? sw.accent : undefined);
    if (v) out[r] = v;
  }
  return out;
}
/** the colour sliders (swatches) a member of a kind shows, and what each colours */
export function slotsFor(kind, roles = null) {
  if (kind === 'flower') return [['petal', 'Petals', '#e0301e'], ['centre', 'Centre', '#2a1a10'], ['stem', 'Stem', '#6a8a4a'], ['leaf', 'Leaves', '#4f8a38']].map(([k, name, def]) => ({ k, name, def }));
  if (kind === 'grass') return [['main', 'Blades', '#4d7a2e'], ['tip', 'Tips', '#8fae4a']].map(([k, name, def]) => ({ k, name, def }));
  if (kind === 'coral') return [['main', 'Body', '#e08a70'], ['tip', 'Tips', '#f6dccb']].map(([k, name, def]) => ({ k, name, def }));
  if (kind === 'recipe') return [['main', 'Petals and main colour', '#4d7a2e'], ['accent', 'Leaves and second colour', '#5f8a34'], ['tip', 'Centre and tips', '#8fae4a'], ['bark', 'Stem and bark', '#5b4a3c']].map(([k, name, def]) => ({ k, name, def }));
  return [['main', 'Main', '#4d7a2e'], ['accent', 'Accent', '#5f8a34'], ['tip', 'Tip', '#8fae4a'], ['bark', 'Bark', '#5b4a3c']].map(([k, name, def]) => ({ k, name, def }));
}

/* a hex knob's role from its name: the same words across the recipe families (blossom limbA, gaps colourStem, components flowerColour...) */
const ROLE_RE = [
  ['centre', /(eye|cent(er|re)|disc|stamen|pollen|core|throat|heart|pistil)/i],
  ['petal', /(petal|blossom|bloom|flower|corolla|tepal|\bray|ball|pom|bract)/i],
  ['stem', /(stem|stalk|trunk|bark|limb|branch|stipe|twig)/i],
  ['leaf', /(leaf|leaves|foliage|blade|frond|needle)/i],
];
export function roleOfKnob(key) { const k = String(key); for (const [r, re] of ROLE_RE) if (re.test(k)) return r; return null; }
/** the roles a preset's colour knobs speak, in order, and the knobs of each: { petal: ['blossomA', ...], ... } */
export function rolesOfParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params ?? {})) if (typeof v === 'string' && HEX.test(v)) { const r = roleOfKnob(k); if (r) (out[r] ??= []).push(k); }
  return out;
}

/** the kind of a ground or layer member (what its colour and size sliders mean) */
export function kindOfMember(id, o = {}) {
  if (typeof id === 'string' && id.startsWith('r:')) return 'recipe';
  if (o.coral && o.coral[id]) return 'coral';
  if (o.blooms && o.blooms[id]) return 'flower';
  if (o.tree && o.tree(id)) return 'tree';
  return 'grass';
}

// ------------------------------------------------------------------------------------------------ size
/** a member's size range as [lo, hi] (1, 1 when none) */
export const rangeOf = (m, own = 0, layerScale = 1) => {
  if (own > 0) { const h = heightRangeOf(m); if (h) { const k = own * (layerScale > 0 ? layerScale : 1); return [h[0] / k, h[1] / k]; } }   /* a Height member's range, as the scale range that lands its true height */
  const r = m?.sizeRange; return Array.isArray(r) && r.length >= 2 && r[0] > 0 && r[1] > 0 ? [Math.min(r[0], r[1]), Math.max(r[0], r[1])] : [1, 1];
};
export const rangeMean = (m) => { const [a, b] = rangeOf(m); return (a + b) / 2; };
const hash1 = (x) => { x = Math.imul((((x * 4294967.296) | 0) ^ 0x9e3779b9), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
/**
 * The carpet's `vary` hook for ground members: after a cell's rows are made each row of an entry's member is scaled (height and width) by a number in the member's range, drawn from the row's own seed (stateless: the
 * same plant keeps its size when its cell is remade). entries: [{ member, range: [lo, hi] }]; a range of 1..1 is skipped. Returns null when nothing moves.
 */
export function sizeScaleHook(entries) {
  const act = (entries ?? []).filter((e) => e.member && e.range && (e.range[0] !== 1 || e.range[1] !== 1));
  if (!act.length) return null;
  return ({ n, shp, memberAt }) => {
    for (let i = 0; i < n; i++) {
      const mm = memberAt(i), e = act.find((x) => x.member === mm); if (!e) continue;
      const q = i * 4, u = hash1(shp[q + 2] + 17.31), s = e.range[0] + (e.range[1] - e.range[0]) * u;
      shp[q] *= s; shp[q + 1] *= s;
    }
  };
}
/** the part of a shared carpet's key these sliders change (so two woods with different sizes or colours never share one carpet) */
export const rangeKey = (m, own = 0, layerScale = 1) => rangeOf(m, own, layerScale).map((v) => v.toFixed(3)).join('-');
export const colourKey = (rc) => ROLE_KEYS.map((r) => rc?.[r] ?? '').join(',');
/** a growth object (palette.js shape) that makes a flower role's ramps from one or two hexes: how a mesh or coral member wears a petal / tip colour */
export function growthFromRoles(id, rc) {
  if (!rc?.petal) return null;
  const sets = [{ id, name: id, hex: rc.petal, weight: 1 }];
  if (rc.centre) sets.push({ id: id + '-tip', name: id + ' tip', hex: rc.centre, weight: 0.0001 });
  return { flower: sets, amount: { leaf: 0, flower: 1, bract: 0, lift: 0 }, spread: 0 };
}

// ------------------------------------------------------------------------------------------------ mesh members
/* A Library mesh as a carpet member ('r:lib:<asset id>', library-mesh.js) has three placement sliders besides share, size range, clumping and colours: sink (how far it stands in the ground, a share of its
 * height), align (how far it leans to the ground's slope, 0 upright .. 1 square to the surface) and turn (how much of a full random turn about its up it takes, 1 by default). Pure: the carpet's planner copies
 * them onto each planned tree (meshKnobsOnto) and the instancer reads them (placePose). */
export const MESH_KNOBS = { sink: { min: 0, max: 0.6, def: 0 }, align: { min: 0, max: 1, def: 0 }, turn: { min: 0, max: 1, def: 1 } };
const clampK = (k, v) => { const d = MESH_KNOBS[k]; v = +v; return Number.isFinite(v) ? Math.max(d.min, Math.min(d.max, v)) : d.def; };
/** a member record's three placement values (defaults filled) */
export const meshKnobsOf = (m) => ({ sink: clampK('sink', m?.sink ?? MESH_KNOBS.sink.def), align: clampK('align', m?.align ?? MESH_KNOBS.align.def), turn: clampK('turn', m?.turn ?? MESH_KNOBS.turn.def) });
/** the member's id is a Library mesh (library-mesh.js LIB) */
export const isMeshMember = (id) => typeof id === 'string' && id.startsWith('r:lib:');
/** a planned tree with the member's non-default placement values on it (the same tree back when all are default) */
export function meshKnobsOnto(t, m) {
  if (!m) return t; const k = meshKnobsOf(m), o = {};
  if (k.sink > 0) o.sink = +k.sink.toFixed(3); if (k.align > 0) o.align = +k.align.toFixed(3); if (k.turn < 1) o.turn = +k.turn.toFixed(3);
  return Object.keys(o).length ? { ...t, ...o } : t;
}
// ------------------------------------------------------------------------------------------------ lean to the surface
/* Every member has an UP: 0 stands upright (trees, tall grasses and stems: today's behaviour), 1 sits square to the surface it is painted on, between a blend (the angle of the slope x up). A member
 * record's `align` (the layer card's "Lean to ground") wins; unset, the kind's default below, so saved carpets lean too. The same number serves the placed elements (the planner's tree.q, carpet-layers.js
 * tiltTrees: the instance transform carries the tilt on the LOD service, its impostor and meshlets) and the ground carpet's own rows (carpet.js: m.up, a row normal from the land's slope). */
export const UP_DEFAULT = { surface: 0.8, stem: 0.15, upright: 0 };
/* a coral-family member's default up by its kind */
export const upOfKind = (kind) => (kind === 'mesh' || kind === 'stone' ? UP_DEFAULT.surface : kind === 'bundle' ? UP_DEFAULT.stem : UP_DEFAULT.upright);
/** a member's up 0..1: its record's align, else `def` (the kind's) */
export const upOf = (rec, def = 0) => { const v = rec?.align; return v != null && Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : Math.max(0, Math.min(1, +def || 0)); };
/** the ground's unit normal from a height function (central differences over d m) */
export function normalOf(heightAt, x, z, d = 0.5) { const ax = heightAt(x + d, z) - heightAt(x - d, z), az = heightAt(x, z + d) - heightAt(x, z - d), l = Math.hypot(ax, 2 * d, az) || 1; return [-ax / l, (2 * d) / l, -az / l]; }
/** a tilt quaternion (x, y, z, w) that turns world up toward `normal` by `up` x its angle, after a yaw about up: q = tilt * yaw; null when it stands upright */
export function tiltQuat(normal, up, yaw = 0) { return placePose({ align: up, yaw }, 0, normal).q; }

/**
 * One placement's pose from a planned tree:{ y, yaw, q } where y is lowered by sink x height x scale, yaw is the planned random yaw scaled by turn (0 every one faces the same way, 1 a full random turn), and q (x, y, z, w) is the
 * lean to the ground normal when align > 0 and a normal is known (else null). Without any knob it returns the tree's own y and yaw and no q, so a member with nothing set is placed as before.
 * normal: [nx, ny, nz] (unit, y up) or null; height: the member's height in metres.
 */
export function placePose(t, height, normal = null) {
  const sink = t.sink > 0 ? t.sink : 0, align = t.align > 0 ? Math.min(1, t.align) : 0, turn = t.turn != null ? Math.max(0, Math.min(1, t.turn)) : 1;
  const yaw = turn < 1 ? (t.yaw ?? 0) * turn : (t.yaw ?? 0), y = (t.y ?? 0) - sink * height * (t.scale ?? 1);
  if (!(align > 0) || !normal) return { y, yaw, q: null };
  const ny = Math.max(-1, Math.min(1, normal[1])), ang = Math.acos(ny) * align; if (ang < 1e-4) return { y, yaw, q: null };
  const ax = normal[2], az = -normal[0], al = Math.hypot(ax, az) || 1, s = Math.sin(ang / 2), c = Math.cos(ang / 2);   /* Y x n: the tilt axis, flat */
  const tq = [ax / al * s, 0, az / al * s, c], hy = Math.sin(yaw / 2), hc = Math.cos(yaw / 2), yq = [0, hy, 0, hc];   /* q = tilt * yaw */
  return { y, yaw, q: [tq[3] * yq[0] + tq[0] * yq[3] + tq[1] * yq[2] - tq[2] * yq[1], tq[3] * yq[1] - tq[0] * yq[2] + tq[1] * yq[3] + tq[2] * yq[0], tq[3] * yq[2] + tq[0] * yq[1] - tq[1] * yq[0] + tq[2] * yq[3], tq[3] * yq[3] - tq[0] * yq[0] - tq[1] * yq[1] - tq[2] * yq[2]] };
}
// ------------------------------------------------------------------------------------------------ size by: Scale or Height, and the size tiers
/* A member is sized one of two ways (its record's `sizeBy`): SCALE (unset, every carpet saved before): Smallest and Largest multiply the member's own size, on top of the layer's Scale and the forest's Tree height.
 * HEIGHT ('height' + height: [lo, hi] in metres): each placed one is scaled uniformly so its true height lands in [lo, hi] (seeded by where it stands); the layer's Scale, Scale variation and Tree height do not
 * touch it, so a 5 cm cup and a 5 m anemone in one layer each land where it says. The member's OWN height is the `size` the planner spaces it by (carpet-layers.js SIZE_OF, coral/members.js sizes, a recipe's
 * or Library mesh's measured height): scale 1 stands it at that (coral/members.js placedScale). Ground members (the sward, flowers) take it as the scale range [lo, hi] / own (rangeOf above).
 * A layer's SIZE TIER sets the span the height sliders (and a Scale member's Smallest and Largest) are fine in, log sliders: Ground 2 cm to 50 cm, Low 30 cm to 3 m, Tall 2 m to 20 m; a value outside stays valid. */
export const SIZE_TIERS = {
  ground: { label: 'Ground', range: [0.02, 0.5], plain: '2 cm to 50 cm' },
  low: { label: 'Low', range: [0.3, 3], plain: '30 cm to 3 m' },
  tall: { label: 'Tall', range: [2, 20], plain: '2 m to 20 m' },
};
export const TIER_OF_ROLE = { ground: 'ground', understorey: 'low', canopy: 'tall', emergent: 'tall' };
/** a layer's tier: its own (sizeTier), else its role's */
export const tierOf = (L) => (SIZE_TIERS[L?.sizeTier] ? L.sizeTier : TIER_OF_ROLE[L?.role] ?? 'low');
/** a member's Height range [lo, hi] in metres, or null when it is sized by Scale */
export function heightRangeOf(m) { const h = m?.height; return m?.sizeBy === 'height' && Array.isArray(h) && h.length >= 2 && h[0] > 0 && h[1] > 0 ? [Math.min(h[0], h[1]), Math.max(h[0], h[1])] : null; }
export const isHeight = (m) => !!heightRangeOf(m);
/** the slider span for a tier, widened to hold the values the record already has (a value outside the tier stays valid and reachable) */
export function tierSpan(tier, values = []) {
  const [a, b] = (SIZE_TIERS[tier] ?? SIZE_TIERS.low).range, v = values.filter((x) => x > 0);
  return [Math.min(a, ...v), Math.max(b, ...v)];
}
/** metres as words: 2 cm, 12 cm, 85 cm, 1.2 m, 14 m */
export const fmtHeight = (v) => (v < 0.995 ? (v < 0.1 ? +(v * 100).toFixed(1) : Math.round(v * 100)) + ' cm' : (v < 10 ? +v.toFixed(2) : Math.round(v)) + ' m');
/** a height rounded to the step a slider of its size is fine in (1 mm under 10 cm, 1 cm under 1 m, 5 cm under 10 m, else 0.5 m) */
export const roundHeight = (v) => { const s = v < 0.1 ? 0.001 : v < 1 ? 0.01 : v < 10 ? 0.05 : 0.5; return +(Math.round(v / s) * s).toFixed(4); };
/**
 * A layer's Size by choice written onto all its members (the layer card): to Height, an element with a sheet takes its sheet range, any other member keeps what it looks like now, [own x its Smallest, own x its Largest] x the layer's Scale; to Scale, each member's Height range becomes the scale range it stood for. ownOf(id) -> the member's own height in metres or null (unknown: the member is left as it is).
 * Mutates the layer record `l` (a clone the card owns).
 */
export function setLayerSizeBy(l, mode, ownOf, sheetOf = () => null) {
  const ls = +(l.scale ?? 1) > 0 ? +(l.scale ?? 1) : 1;
  for (const m of l.members ?? []) {
    const own = +ownOf?.(m.id) || 0;
    if (mode === 'height') {
      if (isHeight(m) || !(own > 0)) continue;
      const sh = sheetOf(m.id), r = rangeOf(m);   /* it wins (an element dragged huge by a layer Scale comes back to its sheet); anything else keeps what it looks like now */
      m.height = sh ? [roundHeight(sh[0]), roundHeight(sh[1])] : [roundHeight(own * r[0] * ls), roundHeight(own * r[1] * ls)]; m.sizeBy = 'height'; delete m.sizeRange;
    } else if (isHeight(m)) {
      if (!(own > 0)) continue; const h = heightRangeOf(m), r = [+(h[0] / (own * ls)).toFixed(3), +(h[1] / (own * ls)).toFixed(3)];
      delete m.sizeBy; delete m.height; if (r[0] !== 1 || r[1] !== 1) m.sizeRange = r;
    }
  }
  if (mode === 'height') l.sizeBy = 'height'; else delete l.sizeBy;
  return l;
}
/** the Height a member joins a layer with: its sheet range when it has one, else the layer's Size by (Height: its own height x 0.85 to 1.2); null leaves it sized by Scale */
export function joinHeight(L, id, sheetOf = () => null, ownOf = () => null) {
  const sh = sheetOf(id); if (sh) return { sizeBy: 'height', height: [roundHeight(sh[0]), roundHeight(sh[1])] };
  const own = +ownOf(id) || 0; if (L?.sizeBy === 'height' && own > 0) return { sizeBy: 'height', height: [roundHeight(own * 0.85), roundHeight(own * 1.2)] };
  return null;
}
