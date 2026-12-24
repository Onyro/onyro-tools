// tiers.js: PLAY AREA AND DETAIL TIERS for a recipe scene. extent { mode: 'bounded' | 'infinite', radius, mid?, far? } in the scene version (recipes.extent / recipes.def.extent). Default bounded, 60 m. near inside the play area (radius): live strands, colliders, the ball, walking, the velocity field. Interaction is per object: heroes and near. middle radius.. mid x radius (3 x): thousands of ANIMATED INSTANCES of the same recipes. Each variant is recorded ONCE as a short loop of strand motion (tiers-baked.js) and drawn instanced with a random phase, colour and scale. No solver, no colliders. far mid x radius.. far x radius: impostor cards baked at load from the same variants (8 views, tiers-cards.js), the botany trees' method; fog and light of the scene apply. soft edge: the terrain rises and the fog thickens beyond the radius (`extentTerrain`, `edgeFog`); Walk and Fly slow smoothly to a stop there (`softLimit`), no visible wall. infinite: no limit; the middle ring and the cards are generated from hashed cells around the CAMERA and follow it (the live near tier stays where the scene was made). const T = createTiers(ctx, { extent, terrain, items, presets, planOpts, classes, tier, seed, skip }); ctx = { THREE, TSL, renderer, wind, env, createField, TIERS, camera } T.near the items to grow live (plan them as before) await T.build(progress) variants (recorded), instances, cards. Add T.group to the scene. each frame: T.update(camera) T.stats (counts, ms) T.limit(cur, next) -> [x, z] the soft play-area limit for the walker / flyer
import { revOf } from '../speed/depth-mode.js';
import { mulberry, hashSeed, clamp, smooth } from './util.js';
import { planScene, proxyFor } from './scene-map.js';
import { fillScene } from './scene-fill.js';
import { recordVariant, createBakedDraw } from './tiers-baked.js';
import { createCardSheet, createCards } from './tiers-cards.js';
import { createRidges, normalizeBackdrop, backdropKindFor } from './tiers-ridges.js';
import { noiseOf } from '../attrs/noise.js';
import { createRing } from './tiers-ring.js';
export { createRidges, normalizeBackdrop, backdropKindFor };

export const EXTENT_DEFAULT = { mode: 'bounded', radius: 60 };
/** Classes the middle ring leaves out. None: moss mounds, heath and knee-high tufts are instanced too (no bare floor); only the fine moss discs of the near carpet stay with the ground shader. */
export const DROP_MID = ['carpet'];
/** How much of the play area a class stays live in: moss mounds and knee-high tufts are only seen close, beyond this share of the radius they are instanced (the ring starts there for them). */
/** Live fields that only need to look alive (moss, mounds, knee-high tufts: a wind gain of 0.1 to 1) solve every second frame: their motion runs at half speed, their cost at half. T.stepNow(field) says whether to step it this frame. */
export const STEP_STRIDE = { carpet: 2, clump: 2, 'tuft-0': 2 };
export const LIVE_SHARE = { clump: 0.55, 'tuft-0': 0.55, carpet: 0.7 };
/** Strands kept per instance in the middle ring (the lowest ranks: trunks before twigs), by class; the phone tier takes a share of it. */
export const MID_BUDGET = { 'hero-lying': 90, hero: 90, small: 40, bulb: 36, tree: 72, 'tree-far': 56, tendril: 24, 'tendril-tall': 18, clump: 14, 'tuft-0': 14, 'tuft-1': 20, 'tuft-2': 24, 'tuft-3': 28, floater: 60, default: 40 };
const COVER_SIZES = { clump: [0.15, 0.6], 'tuft-0': [0.4, 0.6], 'tuft-1': [0.8, 1.2], 'tuft-2': [1.4, 2.2], small: [0.8, 2.2], bulb: [0.5, 1.1], 'tree-far': [6, 14], 'tendril-tall': [2, 4.6] };
/** The alien tree kinds the ring and the cards draw when the scene brings none of its own (the route writes the scene's three as presets `route-tree-<kind>`): different trunks, crowns and silhouettes, never one tree repeated. */
export const TREE_KINDS = {
  stringy: { thicknessRel: 0.032, rootFlare: 1.2, fibres: 16, crown: 2, foliage: 'needles', tufts: 6, leafSize: 0.2, depth: 6 },
  thick: { thicknessRel: 0.075, rootFlare: 1.7, fibres: 6, fibreTwist: 0.8, crown: 1.15, foliage: 'fur', tufts: 5, leafSize: 0.24, depth: 5, angle: 38, decay: 0.6, radDecay: 0.6, bend: 0.06, jitter: 0.3 },
  fern: { thicknessRel: 0.028, rootFlare: 0.5, fibres: 8, crown: 1.5, foliage: 'needles', tufts: 6, leafSize: 0.5, depth: 3, angle: 52, decay: 0.78, jitter: 0.12, bend: 0.04, dangle: 0.7, dangleLen: 0.32, dangleRibbon: 0.7 },
  spiral: { preset: 'spiral', thicknessRel: 0.03, rootFlare: 0.8, fibres: 10, foliage: 'needles', tufts: 4, leafSize: 0.22, depth: 5 },
  willow: { thicknessRel: 0.05, rootFlare: 1.3, fibres: 8, crown: 1.7, foliage: 'cards', tufts: 4, leafSize: 0.12, depth: 5, dangle: 0.95, dangleLen: 0.5, dangleRibbon: 0.2 },
};
const TREE_BASE = { preset: 'stringy', depth: 5, angle: 30, decay: 0.62, jitter: 0.25, bend: 0.1, crown: 1.5, thickness: 0.042, thicknessRel: 0, rootFlare: 0, foliage: 'cards', radDecay: 0.55, sway: 1, stiffness: 0.1, fibres: 10, fibreTwist: 1.4, tufts: 3, dangle: 0.35, dangleLen: 0.3, dangleGlue: 0.4, dangleSag: 0.3, dangleRibbon: 0, leaves: 1, leafSize: 0.07, glow: 0, glowColor: '#c8fff0', rim: 0.3 };

/** { mode, radius, mid, far, soft, center } with defaults and sane limits. */
export function normalizeExtent(e, center) {
  const x = e && typeof e === 'object' ? e : {};
  return { mode: x.mode === 'infinite' ? 'infinite' : 'bounded', radius: clamp(+x.radius > 0 ? +x.radius : EXTENT_DEFAULT.radius, 8, 2000), mid: clamp(+x.mid > 0 ? +x.mid : 3, 1.5, 8), far: clamp(+x.far > 0 ? +x.far : 7, 3, 24), soft: clamp(x.soft ?? 0.2, 0.05, 0.5), center: x.center ?? center ?? [0, 0] };
}
/** The scene definition with the extent applied: the terrain rises beyond the play area (rollingTerrain `edge`), nearRadius follows the radius. Pure; returns a copy. */
export function applyExtent(def, extent) {
  const ext = normalizeExtent(extent ?? def.extent, def.start), d = { ...def, extent: { mode: ext.mode, radius: ext.radius }, nearRadius: ext.radius };
  if (ext.mode === 'bounded') d.terrain = { ...(def.terrain ?? {}), edge: { r: ext.radius, rise: def.terrain?.edge?.rise ?? 4 } }; else d.terrain = { ...(def.terrain ?? {}), rise: 0, r0: 1e7, r1: 1e7, edge: null };          // endless rolling ground: no bowl, no edge
  return d;
}
/** The fog's share: pass to createHeightFog({ edge }) so the air thickens beyond the play area. */
export function edgeFog(ext, gain = 0.55) { return ext.mode === 'bounded' ? { center: ext.center, radius: ext.radius, gain } : null; }

/**
 * The soft limit of the play area. cur and next are [x, z]; returns the corrected next. Inside the outer fifth of the radius the OUTWARD part of a step shrinks smoothly to nothing at the edge
 * (you slide along it instead of meeting a wall, the camera never stops dead), and a position beyond it (a free fly, a teleport) is eased back in. Infinite worlds are not limited.
 */
export function softLimit(ext, cur, next) {
  if (!ext || ext.mode !== 'bounded') return next;
  const [cx, cz] = ext.center, R = ext.radius, r0 = R * (1 - ext.soft), dx = next[0] - cx, dz = next[1] - cz, d = Math.hypot(dx, dz); if (d <= r0) return next;
  const ux = dx / d, uz = dz / d, sx = next[0] - cur[0], sz = next[1] - cur[1], out = sx * ux + sz * uz, k = 1 - smooth(r0, R, d);
  let nx = next[0], nz = next[1]; if (out > 0) { const cut = out * (1 - k * k); nx -= ux * cut; nz -= uz * cut; }
  const d2 = Math.hypot(nx - cx, nz - cz); if (d2 > R) { const pull = (d2 - R) * 0.25; nx -= (nx - cx) / d2 * pull; nz -= (nz - cz) / d2 * pull; }
  return [nx, nz];
}

/** Split a scene's items by distance from the centre: near (inside the radius, and every hero), mid (up to mid x radius), far (beyond). skip(item) leaves an item to someone else (botany trees). */
export function splitItems(items, ext, o = {}) {
  const [cx, cz] = ext.center, R = ext.radius, M = R * ext.mid, drop = new Set(o.drop ?? DROP_MID), near = [], mid = [], far = [];
  for (const it of items) {
    const d = Math.hypot(it.x - cx, it.z - cz);
    if (/^hero/.test(it.cls) || d < R * (LIVE_SHARE[it.cls] ?? 1)) near.push(it);
    else if (ext.mode === 'infinite' || (o.skip && o.skip(it))) continue;
    else if (d < M) { if (!drop.has(it.cls)) mid.push(it); } else far.push(it);
  }
  return { near, mid, far };
}

const BAKE_FALLBACK = ['small', 'tree-far', 'tree', 'clump', 'tuft-3', 'tuft-2', 'tuft-1', 'tuft-0', 'tendril', 'bulb'];

export function createTiers(ctx, o) {
  const { THREE, renderer, wind } = ctx, ext = normalizeExtent(o.extent, o.center), tier = o.tier ?? 'desktop', phone = tier === 'phone', q = phone ? 0.3 : 1, terrain = o.terrain, seed = o.seed ?? 1;
  const [cx, cz] = ext.center, R = ext.radius, M = R * ext.mid, F = R * ext.far, group = new THREE.Group(); group.name = 'tiers';
  const split = splitItems(o.items, ext, { skip: o.skip, drop: o.drop }), T = { ext, group, near: split.near, midItems: split.mid, farItems: split.far, variants: [], cards: null, sheet: null, stats: { built: false }, ready: false, limit: (cur, next) => softLimit(ext, cur, next) };
  const yAt = (x, z) => terrain.heightAt(x, z), counts = o.counts ?? {};
  // the backdrop tier: layered ridgelines at 1 to 6 km (tiers-ridges.js), part of the sky pixels; o.backdrop = the scene version's { kind, distance, height, layers }
  T.ridges = ctx.fog && o.backdrop !== false ? createRidges({ THREE, TSL: ctx.TSL }, { ...normalizeBackdrop(o.backdrop, backdropKindFor(o.world)), seed: o.backdrop?.seed ?? seed, fog: ctx.fog, sky: ctx.sky }) : null; if (T.ridges) group.add(T.ridges.group);
  const envV = { ...ctx.env, lightGrid: null };                                               // the recorded variants use the scene's colliders (the same solver shaders as the live fields) and no light grid

  /** extra items for a ring (the scene's own general fill, in the ring): groves, gaps, skirts; ids are prefixed, nothing lands on an existing item */
  function ringFill(kind, existing) {
    const r0 = kind === 'mid' ? R : M, r1 = kind === 'mid' ? M : F, n = kind === 'mid' ? { band: counts.midBand ?? 1300, gaps: counts.midGaps ?? 1900, skirts: counts.midSkirts ?? 2100 } : { band: counts.farBand ?? 2400, gaps: counts.farGaps ?? 1500, skirts: 0 };
    const f = fillScene({ anchors: [], classes: o.classes ?? {}, terrain, camera: { x: cx, z: cz }, seed: seed * 13 + (kind === 'mid' ? 71 : 97), q, counts: { band: n.band, seeds: 0, lambda: 0, skirts: n.skirts, gaps: n.gaps }, reach: { mid: 0, band: [r0, r1] }, style: { gaps: { reach: [r0, r1] } } });
    const cell = 6, grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663; for (const e of existing) { const k = key(Math.floor(e.x / cell), Math.floor(e.z / cell)); (grid.get(k) ?? grid.set(k, []).get(k)).push(e); }
    const clear = (it) => { const ci = Math.floor(it.x / cell), cj = Math.floor(it.z / cell); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const e of grid.get(key(i, j)) ?? []) if (Math.hypot(e.x - it.x, e.z - it.z) < 0.25 * (e.h + it.h)) return false; return true; };
    return f.items.filter((it) => Math.hypot(it.x - cx, it.z - cz) >= r0 && Math.hypot(it.x - cx, it.z - cz) < r1 && !(kind === 'mid' && DROP_MID.includes(it.cls)) && clear(it)).map((it) => ({ id: (kind === 'mid' ? 'tm-' : 'tf-') + it.id, cls: it.cls, x: it.x, z: it.z, h: it.h, y0: yAt(it.x, it.z) }));
  }
  /** ground cover: a jittered grid over the ring, so there is no bare floor: moss mounds, heath, knee-high tufts, small cones; sizes grow with the distance (a far mound still fills its share of the ground) */
  function coverItems(kind) {
    const r0 = kind === 'mid' ? R : M, r1 = kind === 'mid' ? M : F, n = Math.round((kind === 'mid' ? (counts.midCover ?? 4800) : (counts.farCover ?? 2600)) * q), area = Math.PI * (r1 * r1 - r0 * r0), cell = Math.sqrt(area / Math.max(n, 1)), rng = mulberry(seed * 131 + (kind === 'mid' ? 5 : 9)), out = [];
    const size = (cls, k) => { const [a, b] = o.classes?.[cls]?.size ?? COVER_SIZES[cls] ?? [1, 2]; return a + (b - a) * k; };
    for (let gx = -r1; gx < r1; gx += cell) for (let gz = -r1; gz < r1; gz += cell) {
      const x = cx + gx + rng() * cell, z = cz + gz + rng() * cell, d = Math.hypot(x - cx, z - cz); if (d < r0 || d > r1) continue; const t = smooth(R * 0.9, F * 0.8, d), r = rng();
      const tr = kind === 'mid' ? 0.05 : 0.2, tl = 0.07, cls = r < tr ? 'tree-far' : r < tr + tl ? 'tendril-tall' : r < tr + tl + 0.34 * (1 - tr - tl) ? 'clump' : r < tr + tl + 0.5 * (1 - tr - tl) ? 'tuft-0' : r < tr + tl + 0.7 * (1 - tr - tl) ? 'tuft-1' : r < tr + tl + 0.9 * (1 - tr - tl) ? 'small' : 'tuft-2', gain = cls === 'tree-far' ? 0.8 + 1.3 * t : 1 + (cls === 'clump' ? 4.5 : cls === 'small' ? 1.4 : 2.2) * t;
      out.push({ id: (kind === 'mid' ? 'tc-' : 'tcf-') + out.length, cls, x, z, h: size(cls, rng() * rng() * 1.6) * gain, y0: yAt(x, z) });
    }
    return out;
  }
  /** generated items the scene's owner drew itself (skip: the botany trees of a natural scene) are not instanced; the trees among them are listed in T.treeItems so the owner can plant them too */
  T.treeItems = [];
  const generated = (list) => list.filter((it) => { if (o.wet && o.wet(it.x, it.z)) return false; if (!(o.skip && o.skip(it))) return true; if (/^tree/.test(it.cls)) T.treeItems.push(it); return false; });
  const withProxy = (i) => ({ id: i.id, cls: i.cls, arch: i.arch, preset: i.preset, x: i.x, z: i.z, h: i.h, y0: i.y0 ?? yAt(i.x, i.z), proxy: i.proxy ?? proxyFor(i.cls, i.id, i.x, i.z, i.h, i.y0 ?? yAt(i.x, i.z)) });

  T.build = async (progress = () => {}) => {
    const t0 = performance.now(), st = T.stats, wait = () => new Promise((r) => setTimeout(r, 0));          // a macrotask, not a frame: while the live fields compile, frames are rare and each variant would wait for one
    const extra = o.loadExtras ? await Promise.resolve(o.loadExtras()).catch((e) => { console.warn('[tiers] extras', e?.message ?? e); return {}; }) : {};       // optional recipes the owner can add (the gap recipes): { gapTendrils: { params } }
    const lap = (k) => { st.t ??= {}; st.t[k] = Math.round(performance.now() - t0); };
    let mid = split.mid.map(withProxy); st.midScene = mid.length;
    if (ext.mode === 'bounded' && counts.boost !== 0) mid = mid.concat(generated(ringFill('mid', mid).concat(coverItems('mid'))).map(withProxy));
    if (ext.mode === 'infinite') mid = o.items.filter((i) => Math.hypot(i.x - cx, i.z - cz) >= R && !(o.skip && o.skip(i)) && !DROP_MID.includes(i.cls)).slice(0, 4000).map(withProxy);   // the first seeds of the variants: the scene's own items; the cells regenerate the rest
    st.midItems = mid.length; lap('items');
    // ---- variants: the groups the planner makes of these items (the same presets, palettes and tunes as the live fields), the biggest first
    // the trees of the ring take the scene's own kinds (presets route-tree-*) or the defaults above, spread by a hash of the item: several silhouettes, not one tree
    let presets = o.presets, tune = o.planOpts?.tune; const own = (presets ?? []).filter((p) => p.recipe === 'tree' && /^route-tree-/.test(p.id)), kinds = o.treeKinds === false ? [] : own.length ? own.map((p) => p.id) : Object.keys(TREE_KINDS).map((k) => 'tier-tree-' + k);
    if (kinds.length && !own.length) presets = presets.concat(Object.entries(TREE_KINDS).map(([k, p], i) => ({ id: 'tier-tree-' + k, name: k, recipe: 'tree', tags: ['tree', 'stringy', 'moor', k], params: { ...TREE_BASE, ...p }, seed: 3 + i, proxy: { shape: 'cylinder', radius: 1.2, height: 9 } })));
    if (kinds.length) { tune = { ...(tune ?? {}), tree: { glow: 0, rim: 0.3 }, 'tree-far': { glow: 0, rim: 0.3 } }; mid = mid.map((i) => (/^tree/.test(i.cls) ? { ...i, preset: kinds[hashSeed(String(i.id), 77) % kinds.length] } : i)); }
    const pv = o.planOpts?.variants, variants = { ...(typeof pv === 'object' && pv ? pv : { default: pv ?? 3 }), 'tendril-tall': 1 };       // one preset of the tall tendrils is enough in the ring
    const plan = planScene(mid, presets, { ...(o.planOpts ?? {}), variants, tune, composite: false, maxFields: 8 }), maxV = o.maxVariants ?? (phone ? 9 : 16), groups = plan.groups.sort((a, b) => b.items.length - a.items.length), minN = o.minInstances ?? 30, keep = groups.filter((g, k) => k < maxV && g.items.length >= (/^tree/.test(g.cls) ? 8 : minN));
    if (!keep.length && groups.length) keep.push(groups[0]);   // an empty ring (the scene fills its own distance) has no groups at all
    for (const g of groups.filter((x) => !keep.includes(x))) { const to = keep.find((k) => k.cls === g.cls) ?? keep.find((k) => k.recipe === g.recipe); if (to) to.items.push(...g.items); }
    // the tall thin tendrils of the ring: the gap recipe's instance variant (3-sided tubes) when the owner has registered it, else the tentacles recipe with CLASS_DEFAULTS
    if (extra.gapTendrils && ctx.RECIPES?.['gap-tendrils']) for (const g of keep) if (g.cls === 'tendril-tall') { g.recipe = 'gap-tendrils'; g.params = { ...extra.gapTendrils.params }; g.gap = true; }
    lap('plan');
    ctx.TIERS['tiers-var'] = { q: phone ? 0.3 : 1, maxStrands: 30000, lodMin: 1, far: 1e9 };
    const recorded = new Map();
    let vi = 0; const slotsWanted = keep.length;
    for (const g of keep) {
      progress(`Variants ${vi + 1} of ${keep.length}`, vi / keep.length);
      const hs = g.items.map((i) => i.h).sort((a, b) => a - b), hRef = hs[hs.length >> 1] || 1, proxy = proxyFor(g.cls, 'tv:' + g.key, 0, 0, hRef, 0, 0); if (g.gap) proxy.scale = hRef / (g.params.height || 3.6);      // the gap clump's own height is a dial: scale the clump to the items' median height
      const t1 = performance.now(), field = ctx.createField(envV, g.recipe, [proxy], { params: g.params, seed: g.seed + 5, tier: 'tiers-var' }), tb = performance.now() - t1;
      const recKey = g.cls + '|' + g.preset, baked = await recordVariant({ ...ctx, THREE, renderer, wind }, field, { share: recorded.get(recKey), budget: Math.round((MID_BUDGET[g.cls] ?? MID_BUDGET.default) * (phone ? 0.5 : 1) * (o.budgetScale ?? 1)), loop: o.loop ?? 2.0, fps: o.fps ?? 15, warm: o.warm ?? 30 });
      field.dispose(); if (!baked.shared) recorded.set(recKey, baked);
      const cap = Math.ceil(g.items.length * (ext.mode === 'infinite' ? 9 : 1.05)) + 8, draw = createBakedDraw({ ...ctx, THREE, renderer, wind }, baked, cap, {}), b = baked.bbox;
      const E = Math.max((b.maxY - Math.min(b.minY, 0)) * 0.5, Math.max(-b.minX, b.maxX, -b.minZ, b.maxZ) * 1.05, 0.25) * 1.12;
      const v = { key: g.key, cls: g.cls, recipe: g.recipe, preset: g.preset, hRef, baked, draw, E, cap, items: g.items, slot: vi, strands: baked.Nk, build_ms: Math.round(tb), record_ms: Math.round(performance.now() - t1 - tb), shared: !!baked.shared, rec: baked.ms };
      v.drawFar = createBakedDraw({ ...ctx, THREE, renderer, wind }, baked, cap, { frac: o.farFrac ?? 0.4 }); group.add(draw.group, v.drawFar.group); setInst(v, g.items.map((it) => instOf(it, v))); T.variants.push(v); vi++;
      await wait();
    }
    lap('variants'); st.variants = T.variants.length; st.instances = T.variants.reduce((s, v) => s + v.draw.count + v.drawFar.count, 0);
    // ---- far ring: cards baked from the variants
    progress('Impostors', 0.9);
    const tb0 = performance.now(); T.sheet = createCardSheet({ THREE, renderer }, { tile: phone ? 64 : 96, slots: Math.max(slotsWanted, 1), samples: phone ? 1 : 4 });
    for (const v of T.variants) { v.draw.setBakeSlot(1); v.draw.only(v.cap); v.draw.group.visible = true; T.sheet.bake(v.slot, v.draw.group, v.E, v.E); v.draw.show(0); }
    const far = split.far.map(withProxy).concat(ext.mode === 'bounded' && counts.farFill !== 0 ? generated(ringFill('far', split.far).concat(coverItems('far'))) : []).map(withProxy);   // counts.farFill 0: the scene fills its own distance (a field system), the ring adds nothing
    T.cardList = far.map((it) => cardOf(it)).filter(Boolean); T.cards = createCards({ THREE, TSL: ctx.TSL, renderer, wind }, T.sheet, Math.max(T.cardList.length, 64) + (ext.mode === 'infinite' ? 4000 : 0), { blend: [150, 340] }); T.cards.set(T.cardList); group.add(T.cards.mesh);
    st.cards = T.cardList.length; st.bake_ms = Math.round(performance.now() - tb0); st.build_ms = Math.round(performance.now() - t0); st.built = true; T.ready = true; progress('Ready', 1);
    if (ext.mode === 'infinite') { T.setFade(true); regen(ctx.camera ?? { position: { x: cx, z: cz } }, true); }
    return T;
  };
  /** the ring's own two draws: out to 2 x the radius the full recorded strands, beyond it the lowest-ranked 40 % (widened) */
  const setInst = (v, list) => { const split = R * Math.min(2, ext.mid * 0.67), cp = ctx.camera?.position ?? { x: cx, z: cz }, ref = ext.mode === 'infinite' ? cp : { x: cx, z: cz }, a = [], b = []; for (const t of list) (Math.hypot(t.x - ref.x, t.z - ref.z) < split ? a : b).push(t); v.draw.setInstances(a); v.drawFar.setInstances(b); };
  const instOf = (it, v) => { const r = mulberry(hashSeed(String(it.id), seed + 31)); return { x: it.x, y: it.y0 ?? yAt(it.x, it.z), z: it.z, yaw: r() * Math.PI * 2, scale: clamp(it.h / v.hRef, 0.35, v.cls === 'clump' || v.cls.startsWith('tuft') ? 7 : 3.2), phase: r(), tint: r() }; };
  function variantFor(cls, id) {
    let vs = T.variants.filter((v) => v.cls === cls); for (let k = 0; !vs.length && k < BAKE_FALLBACK.length; k++) vs = T.variants.filter((v) => v.cls === BAKE_FALLBACK[k]); if (!vs.length) return null;
    return vs[hashSeed(String(id), 3) % vs.length];
  }
  function cardOf(it) {
    const v = variantFor(it.cls, it.id); if (!v) return null; const r = mulberry(hashSeed(String(it.id), seed + 57)), s = clamp(it.h / v.hRef, 0.3, 6);
    return { x: it.x, y: it.y0 ?? yAt(it.x, it.z), z: it.z, yaw: r() * Math.PI * 2, slot: v.slot, E: v.E * s, tint: r() };
  }

  // ---- infinite worlds: cells of 24 m around the camera; a cell holds a number of instances from the variants' class mix. the cells live in a toroidal cache (tiers-ring.js), made once when they enter; a crossing re-places the cached items into pooled objects and arrays
  let lastCell = null, RING = null, ringDirty = false;
  const vnoise = noiseOf(2, 'density', seed), PI = [], PC = [], PA = [], PB = [], NPER = []; let NC = 0;   /* pools and their live counts: the arrays are never shortened (a shortened array grows again: garbage) */
  const dens = phone ? 0.04 : 0.11, farDens = phone ? 0.006 : 0.015;   // per m2: what the bounded ring holds (11 k instances in 90 k m2, 6.8 k cards in 450 k m2)
  const cellCount = (theme, r, d) => Math.floor((d < M ? dens : farDens) * 576 * theme + r) * (d > F + 24 ? 0 : 1);
  let RP = { px: 0, pz: 0 };
  const visit = (vi, x, y, z, g, yaw, phase, tint) => {
    const v = T.variants[vi]; if (!v) return; const dx = x - RP.px, dz = z - RP.pz, dd = Math.sqrt(dx * dx + dz * dz), lx = x - cx, lz = z - cz; if (lx * lx + lz * lz < R * R || dd > F) return;
    const hh = v.hRef * Math.exp(g * 0.55) * (1 + 0.7 * smooth(M * 0.6, F, dd));
    if (dd < M) { const k = v.slot; if (NPER[k] >= v.cap - 1) return; const pool = PI[k], t = pool[NPER[k]] ?? (pool[NPER[k]] = { x: 0, y: 0, z: 0, yaw: 0, scale: 1, phase: 0, tint: 0 }); NPER[k]++;
      t.x = x; t.y = y; t.z = z; t.yaw = yaw; t.phase = phase; t.tint = tint; t.scale = clamp(hh / v.hRef, 0.35, v.cls === 'clump' || v.cls.startsWith('tuft') ? 7 : 3.2); return; }
    const cap = T.cards?.capacity ?? 1e9; if (NC >= cap) return; const c = PC[NC] ?? (PC[NC] = { x: 0, y: 0, z: 0, yaw: 0, slot: 0, E: 1, tint: 0 });
    c.x = x; c.y = y; c.z = z; c.yaw = yaw; c.slot = v.slot; c.E = v.E * clamp(hh / v.hRef, 0.3, 6); c.tint = tint; NC++;
  };
  function regen(camera, force) {
    const cell = 24, px = camera.position.x, pz = camera.position.z, ci = Math.round(px / cell), cj = Math.round(pz / cell); if (!force && !ringDirty && lastCell && lastCell[0] === ci && lastCell[1] === cj) return; ringDirty = false; lastCell ??= [0, 0]; lastCell[0] = ci; lastCell[1] = cj;
    const t0 = performance.now(), nv = T.variants.length; if (!nv) return;
    RING ??= createRing({ cell, reach: Math.ceil(F / cell) + 1, maxPerCell: Math.ceil(dens * cell * cell * 1.75) + 1, seed: seed + 211, theme: (i, j) => 0.25 + 1.5 * vnoise(i / 3, j / 3) ** 1.4, yAt, weights: T.variants.map((v) => v.items.length) });
    for (let k = 0; k < nv; k++) { PI[k] ??= []; PA[k] ??= []; PB[k] ??= []; NPER[k] = 0; } NC = 0; RP.px = px; RP.pz = pz;
    RING.fill(px, pz, cellCount, visit);
    const split = R * Math.min(2, ext.mid * 0.67), s2 = split * split; let inst = 0;
    for (let k = 0; k < nv; k++) { const v = T.variants[k], a = PA[k], b = PB[k], pool = PI[v.slot]; let na = 0, nb = 0; for (let n = 0; n < NPER[v.slot]; n++) { const t = pool[n], dx = t.x - px, dz = t.z - pz; if (dx * dx + dz * dz < s2) a[na++] = t; else b[nb++] = t; } v.draw.setInstances(a, na); v.drawFar.setInstances(b, nb); inst += NPER[v.slot]; }
    T.cards.set(PC, NC); T.stats.instances = inst; T.stats.cards = NC; T.stats.ring = { ms: +(performance.now() - t0).toFixed(2), madeItems: RING.stats.lastMadeItems, madeCells: RING.stats.lastMadeCells, MB: +(RING.stats.bytes / 1048576).toFixed(1) };
  }

  // ---- per frame: cull the instances and the cards against the camera's frustum, draw the visible ones
  const frus = new THREE.Frustum(), pm = new THREE.Matrix4(), campos = new THREE.Vector3(), sph = new THREE.Sphere();
  T.frame = 0; T.stepNow = (f) => { const s = STEP_STRIDE[f.plan?.cls] ?? 1; return s === 1 || (T.frame + (f._ph ??= hashSeed(String(f.plan?.key ?? f.plan?.preset ?? ''), 1) % s)) % s === 0; };
  T.update = (camera) => {
    // the ring shows variant by variant as they are recorded, the cards when they are baked
    T.frame++; T.ridges?.follow(camera); if (!T.variants.length) return;
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frus.setFromProjectionMatrix(pm, undefined, revOf(camera)); campos.setFromMatrixPosition(camera.matrixWorld);
    if (ext.mode === 'infinite' && T.ready) regen(camera, false);
    let inst = 0, strands = 0; for (const v of T.variants) { const n = v.draw.cull(frus, campos, M + R * 1.2, sph), f = v.drawFar.cull(frus, campos, M + R * 1.2, sph); inst += n + f; strands += n * v.strands + f * v.strands * (o.farFrac ?? 0.4); v.visible = n + f; }
    const c = T.cards ? T.cards.cull(frus, campos, F + R * 1.2, sph) : 0; Object.assign(T.stats, { visibleInstances: inst, visibleMidStrands: strands, visibleCards: c });
  };
  /** a land edit's box (build-recipes.js reground): the ring's cells there re-read their heights at the next frame (one regen however many bands the edit takes) */
  T.invalidate = (b) => { if (!RING || !b) return; if (RING.invalidate(b.x0, b.x1, b.z0, b.z1)) ringDirty = true; };
  T.setFade = (on) => { for (const v of T.variants) for (const d of [v.draw, v.drawFar]) d.U.fade.value.set(on ? 5 : -2, on ? 12 : -1, M * 1.05, M * 1.25); };   // infinite worlds: copies grow in between 5 and 12 m from the camera and fade out at the ring's end (cards take over)
  T.dispose = () => { T.ridges?.dispose(); for (const v of T.variants) { v.draw.dispose(); v.drawFar.dispose(); } T.cards?.dispose(); T.sheet?.dispose(); group.removeFromParent(); };
  return T;
}
