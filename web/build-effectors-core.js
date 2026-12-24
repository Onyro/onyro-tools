// build-effectors-core.js: THE STATE BEHIND THE BUILDER'S EFFECTOR AND CARPET-BLEND PANELS. Pure JS with no DOM and no three.js: the panel (web/build-effectors.js) and the Node test drive the same calls. The engine comes in as `E` ({ effectorRef, effectorStack, resolveParams, getField, EFFECTOR_CHANNELS } from sdk/src/fields/effectors.js and field.js), so this file loads in a page and in Node. const set = createEffectorSet(E) the effectors of one scene set.add('sphere' | 'box', { center,... }) -> rec set.move(id, [x, y, z]) set.setParam(id, 'radius', 12) set.setChannel(id, 'scale', 1.6, on = 1) set.stack() -> the effectorStack (the same object while only values change: its slots are updated in place, so dragging rebuilds nothing) set.refs() set.serialize() / set.load(recs) CHANNEL_ORDER the panel lists the channels in this order: scale and density first effectOnRows(rows, stack, seed) what a carpet's rows become under the stack: density thins the rows, scale multiplies each member's height (a stand-in for the carpet engine reading `effectors`) createCarpetBlend(E) up to three carpet layers on one object, each with a blend source (height, slope, noise or an effector), a band and a softness blend.weightsAt(sample) -> [w0, w1, w2] per-layer weights at { p: [x, y, z], n: [x, y, z] } blend.engineLayers() -> [{ carpet, weight(sample) }] for createObjectCarpet(env, mesh, { layers })
import { CARPET_SCALE, carpetScale } from '/sdk/src/recipes/carpet-scale.js';   /* the one carpet Scale range */
import { maskAt, resolveMask, MASK_DENSITY_MAX } from '/sdk/src/recipes/carpet-effector-mask.js';   /* a layer's Where, the engine's own JS twin (the hand-over between layers reads it) */
export const CHANNEL_ORDER = ['scale', 'density', 'colour', 'light', 'bend', 'lensWeight'];
export const CHANNEL_WORDS = { scale: 'Scale', density: 'Density', colour: 'Colour', light: 'Light', bend: 'Bend', lensWeight: 'Lens' };
/* the shape knobs, each a reusable slider: [key, label, min, max, step, unit, { log }] per shape */
export const SHAPE_KNOBS = {
  sphere: [['radius', 'Radius', 0.5, 200, 0.5, 'm', { log: true }]],
  box: [['sx', 'Width', 1, 400, 0.5, 'm', { log: true }], ['sy', 'Height', 1, 200, 0.5, 'm', { log: true }], ['sz', 'Depth', 1, 400, 0.5, 'm', { log: true }]],   /* sizes are log knobs (web/build-knob-log.js): half a metre and two hundred both in reach */
  ring: [['speed', 'Speed', 0, 40, 0.5, 'm/s'], ['width', 'Width', 0.2, 60, 0.1, 'm'], ['repeat', 'Gap between rings', 0, 200, 0.5, 'm'], ['decay', 'Fade with distance', 0, 0.5, 0.005, '']],   /* a Ripple (sdk/src/fields/ripple.js): the carpets read its clock live (carpet-ripple.js) */
};
export const COMMON_KNOBS = [['softness', 'Softness', 0, 100, 0.5, 'm'], ['falloff', 'Falloff', 0.1, 8, 0.05, ''], ['priority', 'Priority', -10, 10, 1, '']];
/* a new effector drives scale and density at once, so dragging it over a carpet shows both */
const DEFAULT_CHANNELS = { scale: { value: 1.6, on: 1 }, density: { value: 2, on: 1 } };
export const MAX_LAYERS = 6;   /* up to six carpets on one object, one per animated effector */
/*
 * a layer's WHERE. The first three are a 3D mask on the GPU (sdk/src/recipes/carpet-effector-mask.js: live uniforms, the edge thins and shrinks);
 * the last three still hand over on the CPU (the weight at the lay)
 */
export const BLEND_SOURCES = ['all', 'height', 'effector', 'slope', 'noise', 'mask'];
export const BLEND_WORDS = { all: 'Whole object', height: 'Height band', effector: 'Inside effector', slope: 'Slope', noise: 'Noise', mask: 'Mask' };
export const MASK_SOURCES = ['all', 'height', 'effector'];
export const isMaskSource = (k) => MASK_SOURCES.includes(k);
export const effectorIdsOf = (src) => (src?.effectors?.length ? src.effectors : src?.effector ? [src.effector] : []);
export const MASK_WORDS = { concave: 'Hollows', convex: 'Ridges and edges', slope: 'Slopes', height: 'Between heights' };   /* the Loom mask picker (sdk/src/recipes/carpet-mask.js): moss in the hollows, snow on slopes */
const RING_CHANNELS = { scale: { value: 1.8, on: 1 } };
const MASKS = new WeakMap();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* where an effector with a saved `path` stands at t seconds. sweep: eased to and fro between from and to (period s, phase 0..1); orbit: round `center` at radius (a circle in x and z, y from `y` or from) */
export function pathAt(p, t) {
  const P = Math.max(0.5, p.period ?? 12), ph = ((t / P) + (p.phase ?? 0)) % 1;
  if (p.kind === 'orbit') { const c = p.center ?? [0, 0, 0], a = ph * Math.PI * 2; return [c[0] + Math.cos(a) * (p.radius ?? 5), p.y ?? c[1], c[2] + Math.sin(a) * (p.radius ?? 5)]; }
  const u = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2), a = p.from ?? [0, 0, 0], b = p.to ?? [0, 5, 0];
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}
const smooth = (e0, e1, x) => { if (e1 <= e0) return x >= e1 ? 1 : 0; const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash3 = (x, y, z, s) => { let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791) ^ Math.imul(s | 0, 2654435761)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
/** smooth value noise 0..1 at a point (frequency in cells per metre): the blend's Noise source */
export function valueNoise(p, freq = 0.2, seed = 1) {
  const x = p[0] * freq, y = p[1] * freq, z = p[2] * freq, x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const c = (i, j, k) => hash3(x0 + i, y0 + j, z0 + k, seed), l = (a, b, t) => a + (b - a) * t;
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

// ------------------------------------------------------------------------------------------------ the effector set
export function createEffectorSet(E, o = {}) {
  const items = new Map(); let seq = 0, stackObj = null, sig = '', rev = 0, dirty = false;
  const idOf = () => { let id; do id = `effector-${++seq}`; while (items.has(id)); return id; };
  const refOf = (r) => {
    const ch = {}; for (const k of CHANNEL_ORDER) if (r.channels[k]) ch[k] = { value: r.channels[k].value, on: r.channels[k].on };
    const extra = r.shape === 'sphere' ? { radius: r.radius } : r.shape === 'ring' ? { speed: r.speed, width: r.width, repeat: r.repeat, decay: r.decay, time: r.time ?? 0 } : { size: [r.sx, r.sy, r.sz] };
    return E.effectorRef(r.shape, { center: r.center, ...extra, softness: r.softness, falloff: r.falloff, priority: r.priority, strength: r.strength ?? 1, channels: ch });
  };
  /* every channel is passed (on 0 when off), so switching one on or off is a value change, never a new stack */
  const fullRef = (r) => { const ref = refOf(r); for (const k of CHANNEL_ORDER) if (!r.channels[k]) { const C = E.EFFECTOR_CHANNELS[k]; ref.params[k] = C.default; ref.params[`${k}On`] = 0; } return ref; };
  const still = () => [...items.values()].filter((r) => r.shape !== 'ring');   /* a ripple moves: it is not in the still stack the restage reads, the carpets read its clock on the GPU */
  const shapeSig = () => still().map((r) => r.shape).join(',');
  function refresh() {
    rev++; dirty = false; const refs = still().map(fullRef), s = shapeSig();
    if (!stackObj || s !== sig) { stackObj = E.effectorStack(refs); sig = s; return true; }   /* the make-up changed: a new stack */
    stackObj.slots.forEach((slot, i) => { Object.assign(slot.P, E.resolveParams(slot.def, refs[i].params)); });   /* only values: in place */
    return false;
  }
  function make(shape, p = {}) {
    const r = { id: p.id ?? idOf(), shape, center: [...(p.center ?? [0, 0, 0])], softness: p.softness ?? (shape === 'sphere' ? 4 : 3), falloff: p.falloff ?? 1, priority: p.priority ?? 0, strength: p.strength ?? 1,
      channels: JSON.parse(JSON.stringify(p.channels ?? DEFAULT_CHANNELS)) };
    if (shape === 'sphere') r.radius = p.radius ?? 8; else if (shape === 'ring') { r.speed = p.speed ?? 3; r.width = p.width ?? 2; r.repeat = p.repeat ?? 12; r.decay = p.decay ?? 0.02; if (!p.channels) r.channels = JSON.parse(JSON.stringify(RING_CHANNELS)); if (p.softness == null) r.softness = r.width; } else { const s = p.size ?? [10, 6, 10]; r.sx = s[0]; r.sy = s[1]; r.sz = s[2]; }
    if (p.path) r.path = JSON.parse(JSON.stringify(p.path));   /* a moving effector, see pathAt */
    return r;
  }
  const api = {
    get size() { return items.size; }, get rev() { return rev; },
    list: () => [...items.values()], get: (id) => items.get(id),
    add(shape, p = {}) { try { E.getField(`field.effector.${shape}@1`); } catch (e) { throw new Error(`no effector shape "${shape}"`); } const r = make(shape, p); items.set(r.id, r); refresh(); o.onChange?.('add', r); return r; },
    remove(id) { const r = items.get(id); if (!r) return false; items.delete(id); refresh(); o.onChange?.('remove', r); return true; },
    move(id, center) { const r = items.get(id); if (!r) return null; r.center = [center[0], center[1] ?? r.center[1], center[2]]; refresh(); o.onChange?.('move', r); return r; },
    setParam(id, key, v) {
      const r = items.get(id); if (!r) return null; const all = [...SHAPE_KNOBS[r.shape], ...COMMON_KNOBS].find((k) => k[0] === key); if (!all) throw new Error(`no knob "${key}" on a ${r.shape} effector`);
      r[key] = clamp(+v, all[2], all[3]); refresh(); o.onChange?.('param', r); return r;
    },
    setChannel(id, ch, value, on = 1) {
      const r = items.get(id); if (!r || !E.EFFECTOR_CHANNELS[ch]) return null; const C = E.EFFECTOR_CHANNELS[ch];
      if (!on) r.channels[ch] = { value: r.channels[ch]?.value ?? C.default, on: 0 }; else r.channels[ch] = { value: C.type === 'vec3' ? [...value] : clamp(+value, C.min, C.max), on: clamp(on, 0, 1) };
      if (!on) delete r.channels[ch].off; refresh(); o.onChange?.('channel', r); return r;
    },
    /** the live stack: the same object while only values change (rev counts every change) */
    stack() { if (!stackObj || dirty) refresh(); return stackObj; },
    /* an effector that moves every frame (a path on a living surface): its record changes, nothing else is told (no restage, no paint); the stack follows on its next read. live: { radius } breathing */
    moveQuiet(id, center, live = null) { const r = items.get(id); if (!r) return null; r.center = [center[0], center[1], center[2]]; if (live?.radius != null && r.shape === 'sphere') r.liveRadius = live.radius; dirty = true; return r; },
    setPath(id, path) { const r = items.get(id); if (!r) return null; if (path) r.path = JSON.parse(JSON.stringify(path)); else { delete r.path; delete r.liveRadius; } o.onChange?.('path', r); return r; },
    refs: () => still().map(fullRef),
    /** the ripples' refs (field.effector.ring@1, time 0): carpet-ripple.js createCarpetRipples takes them; its clock is the page's */
    rings: () => [...items.values()].filter((r) => r.shape === 'ring').map(fullRef),
    serialize: () => [...items.values()].map((r) => JSON.parse(JSON.stringify({ kind: 'effector', ...r, liveRadius: undefined }))),
    /** one saved record back in (a scene load), replacing the one with its id */
    put(rec) { const { kind, ...r } = rec; items.set(r.id, make(r.shape, r)); const n = +String(r.id).replace(/D/g, ''); if (n > seq) seq = n; refresh(); return items.get(r.id); },
    load(recs = []) { items.clear(); for (const rec of recs) { const { kind, ...r } = rec; items.set(r.id, make(r.shape, r)); const n = +String(r.id).replace(/\D/g, ''); if (n > seq) seq = n; } refresh(); return items.size; },
  };
  return api;
}

// ------------------------------------------------------------------------------------------------ a carpet under the stack
/*
 * THE RULE (scatter2D's): the carpet is laid at the top density the stack can reach, and a member stays with probability density(p) / top, so a neutral spot keeps 1 / top of the rows (the plain carpet)
 * and a density-2 spot keeps all of them. The keep is seeded per row, so dragging the null moves members in and out without reshuffling the rest. Scale multiplies each kept member's height by the scale channel there.
 * rows { count, pos: Float32Array(4 n) (x y z weight), shp: Float32Array(4 n) (height first) } -> { count, pos, shp, scale, from }. A stand-in for the carpet engine reading `effectors` itself.
 */
export function effectOnRows(rows, stack, seed = 1) {
  const n = rows.count, top = densityBoost(stack), keep = [], scale = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = [rows.pos[4 * i], rows.pos[4 * i + 1], rows.pos[4 * i + 2]], u = rnd((((seed * 2654435761) ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0) || 1)();
    if (u * top < stack.channel('density', p)) { keep.push(i); scale[i] = stack.channel('scale', p); }
  }
  const out = { count: keep.length, pos: new Float32Array(keep.length * 4), shp: new Float32Array(keep.length * 4), scale: new Float32Array(keep.length), from: Uint32Array.from(keep) };
  keep.forEach((i, j) => { for (let q = 0; q < 4; q++) { out.pos[4 * j + q] = rows.pos[4 * i + q]; out.shp[4 * j + q] = rows.shp[4 * i + q]; } out.scale[j] = scale[i]; out.shp[4 * j] = rows.shp[4 * i] * scale[i]; });
  return out;
}
/** the multiple of the carpet's density to lay before the keep (the top of the density channel the stack can reach, at least 1) */
export const densityBoost = (stack) => Math.max(stack.bound('density')[1], 1);

/*
 * { ad } with get/set/commit.
 * The centre is absolute (the up arrow lifts it in the air), the knob is the size (a ball's radius, a box's width, height and depth together), no ring (a box has no turn yet).
 * Every step is set.move / setParam: live values, no pipeline. commit(T0, T1, label) is the host's one undo step.
 */
export const effectorSize = (r) => (r.shape === 'sphere' ? r.radius : r.shape === 'box' ? r.sx : 1);
export function setEffectorXf(set, id, T) {
  const r = set?.get(id); if (!r) return; set.move(id, [T.x, T.y, T.z]);
  if (r.shape === 'sphere' && Math.abs(T.s - r.radius) > 1e-6) set.setParam(id, 'radius', T.s);
  else if (r.shape === 'box' && Math.abs(T.s - r.sx) > 1e-6) { const k = T.s / r.sx, b = [r.sx, r.sy, r.sz]; set.setParam(id, 'sx', b[0] * k); set.setParam(id, 'sy', b[1] * k); set.setParam(id, 'sz', b[2] * k); }
}
export function effectorGizmo(set, id, commit) {
  const r = set.get(id); if (!r) return null;
  return { id, ad: { lift: true, turn: false, scale: r.shape !== 'ring', live: true,
    get: () => { const q = set.get(id); return q ? { x: q.center[0], y: q.center[1], z: q.center[2], dy: 0, yaw: 0, s: effectorSize(q) } : { x: 0, y: 0, z: 0, dy: 0, yaw: 0, s: 1 }; },
    set: (T) => setEffectorXf(set, id, T), commit: (T0, T1, label) => commit(T0, T1, label) } };
}

// ------------------------------------------------------------------------------------------------ carpet blend layers
export const SCALE_RANGE = [CARPET_SCALE.min, CARPET_SCALE.max];   /* a carpet Scale runs 0.001 to 1 everywhere, read from the engine's one range */
/** a blend layer's carpet at a Scale: a preset name, a member id or a spec -> a spec whose knobs.scale is the preset's own times k (sized carpets take knobs.scale too); presets: OBJECT_CARPET_PRESETS */
export function scaledCarpet(c, k, presets = {}) {
  const P = typeof c === 'string' ? presets[c] : null, base = typeof c === 'string' ? (P ? { preset: c } : { members: [{ id: c, weight: 1 }] }) : { ...c }, K = { ...(P?.knobs ?? {}), ...(base.knobs ?? {}) };
  return { ...base, knobs: { ...(base.knobs ?? {}), scale: carpetScale((K.scale ?? 1) * k) } };
}
const DEFAULT_SOURCE = { kind: 'height', band: [0, 1], softness: 0.2, frequency: 0.2, seed: 1, effector: null, effectors: null, inside: {}, invert: false, maskKind: 'concave', alone: false };   /* alone: the layer has its own cover, no hand-over with the others (an effector's carpet) */
/** an effector record (createEffectorSet) as a mask effector, with this layer's Scale and Density inside it */
const maskEffector = (r, inside = {}) => ({ id: r.id, shape: r.shape, center: [...r.center], radius: r.liveRadius ?? r.radius, size: [r.sx, r.sy, r.sz], softness: r.liveRadius && r.radius ? r.softness * (r.liveRadius / r.radius) : r.softness, falloff: r.falloff, rot: r.rot ?? null, scale: inside[r.id]?.scale ?? 1, density: inside[r.id]?.density ?? 1, vary: inside[r.id]?.vary ?? 0 });
export function createCarpetBlend(E, o = {}) {
  const layers = []; let bounds = o.bounds ?? { y0: 0, y1: 1 }, stackOf = o.stack ?? (() => null), rev = 0, cache = { key: '', specs: [] };
  /** the source's own value 0..1 at a sample { p, n } */
  function sourceValue(src, s) {
    if (src.kind === 'all') return 1;
    if (src.kind === 'height') return clamp((s.p[1] - bounds.y0) / Math.max(bounds.y1 - bounds.y0, 1e-6), 0, 1);
    if (src.kind === 'slope') return clamp(Math.acos(clamp(s.n?.[1] ?? 1, -1, 1)) / (Math.PI / 2), 0, 1);   /* 0 flat on top, 1 vertical or under */
    if (src.kind === 'noise') return valueNoise(s.p, src.frequency, src.seed);
    if (src.kind === 'mask') { if (!o.maskValue) return 0; let sp = MASKS.get(src); if (sp?.maskKind !== src.maskKind) { sp = { maskKind: src.maskKind ?? 'concave' }; MASKS.set(src, sp); } return clamp(o.maskValue(sp, s), 0, 1); }   /* the Loom mask, 0..1 */
    if (src.kind === 'effector') { const st = stackOf(); if (!st || !src.effector) return 0; const i = o.index?.(src.effector) ?? -1; return i < 0 ? 0 : clamp(st.weights(s.p)[i], 0, 1); }
    return 0;
  }
  /** a layer's weight: inside the band, fading over `softness` on each side (of the 0..1 source); invert flips it */
  function layerWeight(L, s) {
    if (L.source.kind === 'all') return L.source.invert ? 0 : 1;
    const v = sourceValue(L.source, s), [lo, hi] = L.source.band, f = Math.max(L.source.softness, 0), w = smooth(lo - f, lo, v) * (1 - smooth(hi, hi + f, v));
    return L.source.invert ? 1 - w : w;
  }
  /** layer i's Where as the engine's mask spec (carpet-effector-mask.js resolveMask); a CPU source (slope, noise, mask) masks nothing (its weight hands over at the lay) */
  function maskSpec(i) {
    const L = layers[i]; if (!L) return null; const src = L.source;
    if (!isMaskSource(src.kind)) return { where: 'all' };
    const base = { where: src.kind, band: [...src.band], softness: src.softness, y0: bounds.y0, y1: bounds.y1, hold: !!src.hold, animated: src.kind === 'effector' && effectorIdsOf(src).some((id) => !!o.effector?.(id)?.path) };
    if (src.kind !== 'effector') return base;
    return { ...base, effectors: effectorIdsOf(src).map((id) => o.effector?.(id)).filter((r) => r && r.shape !== 'ring').map((r) => maskEffector(r, src.inside)) };
  }
  /** resolved specs, kept while nothing changed (the hand-over reads them per row) */
  const specs = () => { const key = rev + ':' + (o.rev?.() ?? 0) + ':' + bounds.y0 + ':' + bounds.y1; if (cache.key !== key) cache = { key, specs: layers.map((L, i) => resolveMask(maskSpec(i))) }; return cache.specs; };
  const touch = (why, L) => { rev++; o.onChange?.(why, L); };
  const api = {
    get layers() { return layers; }, get size() { return layers.length; }, get rev() { return rev; },
    setBounds(b) { if (b.y0 !== bounds.y0 || b.y1 !== bounds.y1) rev++; bounds = b; }, setStack(fn) { stackOf = fn; },
    add(carpet, source = {}) { if (layers.length >= MAX_LAYERS) return null; const L = { carpet, source: { ...DEFAULT_SOURCE, ...source, band: [...(source.band ?? DEFAULT_SOURCE.band)], inside: { ...(source.inside ?? {}) } } }; layers.push(L); touch('add', L); return L; },
    remove(i) { const [L] = layers.splice(i, 1); if (L) touch('remove', L); return L ?? null; },
    /** a removed layer put back where it was (undo) */
    insert(i, L) { if (!L || layers.length >= MAX_LAYERS) return null; layers.splice(Math.max(0, Math.min(i, layers.length)), 0, L); touch('add', L); return L; },
    /** this carpet's Scale and Density inside one effector (0.001 to 1, the engine's one range), live */
    setInside(i, id, patch = {}) { const L = layers[i]; if (!L || !id) return null; const cur = L.source.inside?.[id] ?? { scale: 1, density: 1, vary: 0 }, nx = { ...cur };
      /* density went through carpetScale (0.001 to 1), so no Density above 1 ever reached the mask; it has its own range, and Scale variation (0 to 1) is the third channel */
      if (patch.scale != null) nx.scale = carpetScale(+patch.scale); if (patch.density != null) nx.density = Math.min(MASK_DENSITY_MAX, Math.max(0.001, +patch.density || 1)); if (patch.vary != null) nx.vary = Math.min(1, Math.max(0, +patch.vary || 0)); L.source = { ...L.source, inside: { ...(L.source.inside ?? {}), [id]: nx } }; touch('inside', L); return nx; },
    maskSpec, maskSpecs: () => layers.map((L, i) => maskSpec(i)),
    /** the hand-over between layers (who owns a spot): Where values shared out to 1; a mask layer's own edge is drawn by the GPU, so here it only splits the overlap */
    ownAt(s) { const S = specs(), w = layers.map((L, i) => (isMaskSource(L.source.kind) ? 1e-3 + maskAt(S[i], s.p).m : layerWeight(L, s))), t = w.reduce((a, b) => a + b, 0); return t > 0 ? w.map((x) => x / t) : w; },
    setCarpet(i, carpet) { if (layers[i]) { layers[i].carpet = carpet; touch('carpet', layers[i]); } return layers[i]; },
    /* the layer's member size, a multiplier on the carpet's own (1 as it is), 0.001.. 2 */
    setScale(i, v) { const L = layers[i]; if (!L) return null; const k = clamp(+v, SCALE_RANGE[0], SCALE_RANGE[1]); if (Math.abs(k - 1) < 1e-4) delete L.scale; else L.scale = k; touch('scale', L); return L; },
    setSource(i, patch) { const L = layers[i]; if (!L) return null; if (patch.band) patch.band = [clamp(patch.band[0], 0, 1), clamp(patch.band[1], 0, 1)].sort((a, b) => a - b); L.source = { ...L.source, ...patch }; touch('source', L); return L; },
    weightsAt: (s) => layers.map((L) => layerWeight(L, s)),
    /** the same weights shared out so that they never add up to more than one (a spot is one carpet's, or a mix) */
    sharesAt(s) { const w = api.weightsAt(s), t = w.reduce((a, b) => a + b, 0); return t > 1 ? w.map((x) => x / t) : w; },
    /** the shape the carpet engine takes: createObjectCarpet(env, mesh, { layers: [{ carpet, weight }] }); weight is a function of a sample { p, n } returning 0..1 */
    /* each layer carries its Where as `mask` (the GPU draws its edge, live); the weight only shares out where layers overlap (one layer owns everything: weight 1) */
    engineLayers: () => layers.map((L, i) => ({ carpet: L.carpet, ...(L.scale != null ? { scale: L.scale } : {}), ...(L.source.alone && isMaskSource(L.source.kind) ? { alone: true } : {}), mask: maskSpec(i), weight: (layers.length === 1 || L.source.alone) && isMaskSource(L.source.kind) ? 1 : Object.assign((s) => api.ownAt(s)[i], { needsCurv: layers.some((q) => q.source.kind === 'mask') }), source: L.source.kind })),   /* needsCurv: the engine hands the surface's curvature to the weight (carpet-over-mesh.js ctxOf) */
    serialize: () => layers.map((L) => JSON.parse(JSON.stringify(L))),
    load(recs = []) { layers.length = 0; rev++; for (const L of recs.slice(0, MAX_LAYERS)) layers.push({ carpet: L.carpet, ...(Number.isFinite(L.scale) ? { scale: clamp(L.scale, SCALE_RANGE[0], SCALE_RANGE[1]) } : {}), source: { ...DEFAULT_SOURCE, ...L.source, inside: { ...(L.source?.inside ?? {}) } } }); return layers.length; },
  };
  return api;
}
