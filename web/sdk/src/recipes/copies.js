// copies.js: THE COPY RULE. Every producer that places the same thing more than once (an Add item placed again, a scatter stroke, a painted forest, a carpet member, a rock) follows one rule: ONE SMALL SHARED VARIANT SET PER KIND PER SCENE: 3 to 6 variants of a kind, grown or built once (the first one is exactly the first version made), and every later stroke or placement reuses them. PER COPY, ONLY: a turn, a slight tilt, a small scale change and a colour variation (hue, saturation and value spread around the palette). That is the only randomness (C10: varied, never chaos). The parts: COPY_RULE the numbers (variants, tilt, scale, hue, sat, val); every producer reads them, a scene may override per kind through copyRule(kind, over) variantOf(scope, kind, seed, n) -> { slot, seed, first }: the copy's variant: slot = its seed's hash mod n; slot 0 keeps the first seed this scene saw for the kind, the other slots are fixed seeds derived from it. So painting the same carpet again finds the same variants: no new kinds. copyVary(seed, base?, rule?) -> { yaw, tilt: [x, z] (radians), scale, tint: [r, g, b] }: the per-copy variation, a pure function of the copy's seed (the same copy looks the same on every load) tintFrom(baseRgb, seed, rule?) -> [r, g, b] multiplier: the base colour moved in hue, saturation and value by the rule's spread, divided by the base (multiplies any material's colour) sharedOf(owner, name) -> Map: the per-scene registry a producer keeps its built kinds in (owner: the scene, the renderer or the LOD service; WeakMap, so a new scene starts empty) createCopyPool(THREE, { geometry, material, parent, name, castShadow, receiveShadow }) -> one InstancedMesh for every copy of one part of one kind: add(matrix, tint) -> slot, set(slot, matrix), hide(slot, on), remove(slot), sync() (bounds once after changes), count, mesh. Draw calls stay one per part however many copies there are. followPool(pool, object, local, tint) -> a copy that follows an Object3D (an Add item's handle group): its world matrix x local, hidden when the object or an ancestor is; checked once a frame (one shared rAF tick for every pool: a still copy is one compare of 16 numbers, nothing is uploaded) COPIES.stats() { kinds: { producer: n }, copies: { producer: n }, pools, slots }: the census for the proof (window.__copies)
import { mulberry32Raw } from '../attrs/noise.js';
const TAU = Math.PI * 2;
export const COPY_RULE = { variants: 4, minVariants: 3, maxVariants: 6, tilt: 0.06, scale: [0.9, 1.12], hue: 0.018, sat: 0.08, val: 0.09 };
const OVER = new Map();
/** the rule for one kind: the shared numbers, with a kind's own over them (a rock may tilt more, a tree less) */
export function copyRule(kind = '', over = null) { if (over) OVER.set(kind, { ...(OVER.get(kind) ?? {}), ...over }); return { ...COPY_RULE, ...(OVER.get(kind) ?? {}) }; }
/** a 32-bit hash of a string or number (FNV-1a over the text) */
export function hash32(v) { const s = String(v); let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
/** a small seeded random stream (mulberry32) */
export function rngOf(seed) { let a = hash32(seed) || 1; return mulberry32Raw(a); }

// ---------------------------------------------------------------- the per-scene registry and the variant set
const SHARED = (globalThis[Symbol.for('lens.copies.shared')] ??= new WeakMap());   /* one registry per page, whichever URL loaded this module (the web copy and sdk/src, any ?v=), so a carpet from build-recipes and a forest's from build-add-make share */
export function sharedOf(owner, name = 'kinds') { const key = owner && typeof owner === 'object' ? owner : globalThis; let m = SHARED.get(key); if (!m) SHARED.set(key, (m = new Map())); let r = m.get(name); if (!r) m.set(name, (r = new Map())); return r; }
const clampN = (n) => Math.max(COPY_RULE.minVariants, Math.min(COPY_RULE.maxVariants, Math.round(n ?? COPY_RULE.variants)));
/** the copy's variant of a kind in this scene. slot 0 is the first version the scene made (its own seed, untouched); slots 1..n-1 are fixed seeds derived from it */
export function variantOf(scope, kind, seed, n = COPY_RULE.variants) {
  const N = clampN(n), reg = sharedOf(scope, 'variants'); let v = reg.get(kind);
  if (!v) { v = { first: seed ?? 1, n: N, seen: new Set() }; reg.set(kind, v); }
  const slot = seed == null || seed === v.first ? 0 : hash32(kind + '#' + seed) % v.n; v.seen.add(slot);
  return { slot, seed: slot === 0 ? v.first : (Math.abs(hash32(v.first + '/' + slot)) % 99991) + 1, first: v.first, n: v.n };
}

// ---------------------------------------------------------------- the per-copy variation
function rgb2hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d > 1e-6) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h /= 6; if (h < 0) h += 1; } return [h, mx > 0 ? d / mx : 0, mx]; }
function hsv2rgb(h, s, v) { h = ((h % 1) + 1) % 1; const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s); return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6]; }
/** the base colour moved by the rule's hue, saturation and value spread, as a multiplier of the base (so it multiplies any material's own colour, 0..2 per channel) */
export function tintFrom(base = [0.6, 0.6, 0.6], seed = 1, rule = COPY_RULE) {
  const r = rngOf('tint/' + seed), [h, s, v] = rgb2hsv(base[0], base[1], base[2]), c = (k) => (r() * 2 - 1) * k;
  const out = hsv2rgb(h + c(rule.hue), Math.min(1, Math.max(0, s * (1 + c(rule.sat)))), Math.max(0, v * (1 + c(rule.val))));
  return out.map((x, j) => Math.min(2, Math.max(0, x / Math.max(1e-3, base[j]))));
}
/** the per-copy variation: a turn (any), a slight tilt, a small scale change and a tint, all from the copy's seed */
export function copyVary(seed = 1, base = null, rule = COPY_RULE) {
  const r = rngOf('copy/' + seed), a = r() * TAU, t = rule.tilt * Math.sqrt(r());
  return { yaw: r() * TAU, tilt: [Math.cos(a) * t, Math.sin(a) * t], scale: rule.scale[0] + (rule.scale[1] - rule.scale[0]) * r(), tint: tintFrom(base ?? [0.6, 0.55, 0.5], seed, rule) };
}

// ---------------------------------------------------------------- the census
const ST = { kinds: {}, copies: {}, pools: 0, slots: 0 };
export const COPIES = (globalThis.__copies ??= { stats: () => ({ kinds: { ...ST.kinds }, copies: { ...ST.copies }, pools: ST.pools, slots: ST.slots }), kind(p, d = 1) { ST.kinds[p] = (ST.kinds[p] ?? 0) + d; }, copy(p, d = 1) { ST.copies[p] = (ST.copies[p] ?? 0) + d; } });

// ---------------------------------------------------------------- the copy pool: one InstancedMesh per part of a kind
export function createCopyPool(THREE, { geometry, material, parent, name = 'copies', castShadow = true, receiveShadow = true, cap = 8, colour = true } = {}) {
  let mesh = null, size = 0, n = 0, dirty = false; const slots = [], of = [], M = new THREE.Matrix4(), C = new THREE.Color(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
  const make = (c) => {
    const m = new THREE.InstancedMesh(geometry, material, c); m.name = name; m.castShadow = castShadow; m.receiveShadow = receiveShadow; m.count = n; m.userData.copyPool = true; m.userData.noPick = true;
    if (mesh) { m.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(0, n * 16)); if (mesh.instanceColor && colour) { m.setColorAt(0, C.setRGB(1, 1, 1)); m.instanceColor.array.set(mesh.instanceColor.array.subarray(0, n * 3)); } parent?.remove(mesh); mesh.dispose(); }
    else if (colour) m.setColorAt(0, C.setRGB(1, 1, 1));
    mesh = m; size = c; parent?.add(m); return m;
  };
  make(cap); ST.pools++;
  const P = {
    get mesh() { return mesh; }, get count() { return n; }, geometry, material,
    add(matrix, tint = null) { if (n >= size) { if (!mesh) { ST.pools++; P.empty = false; } make(Math.max(cap, size * 2)); } const i = n++; mesh.count = n; const s = { i, m: matrix ? matrix.clone() : new THREE.Matrix4(), shown: true }; slots.push(s); of[i] = s; mesh.setMatrixAt(i, s.m); if (colour) mesh.setColorAt(i, tint ? C.setRGB(tint[0], tint[1], tint[2]) : C.setRGB(1, 1, 1)); mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; dirty = true; ST.slots++; return s; },
    set(s, matrix) { if (!s || s.i < 0) return; s.m.copy(matrix); if (s.shown) { mesh.setMatrixAt(s.i, s.m); mesh.instanceMatrix.needsUpdate = true; dirty = true; } },
    hide(s, on) { if (!s || s.i < 0 || s.shown === !on) return; s.shown = !on; mesh.setMatrixAt(s.i, on ? Z : s.m); mesh.instanceMatrix.needsUpdate = true; dirty = true; },
    tint(s, t) { if (!s || s.i < 0 || !colour) return; mesh.setColorAt(s.i, C.setRGB(t[0], t[1], t[2])); mesh.instanceColor.needsUpdate = true; },
    remove(s) {   /* the last copy takes the removed one's place: the list stays packed, one draw */
      if (!s || s.i < 0) return; const i = s.i, last = n - 1, L = of[last];
      if (i !== last) { of[i] = L; L.i = i; mesh.setMatrixAt(i, L.shown ? L.m : Z); if (mesh.instanceColor) { mesh.getColorAt(last, C); mesh.setColorAt(i, C); mesh.instanceColor.needsUpdate = true; } }
      of.length = last; n = last; mesh.count = n; s.i = -1; slots.splice(slots.indexOf(s), 1); mesh.instanceMatrix.needsUpdate = true; dirty = true; ST.slots--;
      if (!n) { parent?.remove(mesh); mesh.dispose(); mesh = null; size = 0; ST.pools--; P.empty = true; P.onEmpty?.(); }
    },
    sync() { if (!dirty || !mesh) return; dirty = false; mesh.computeBoundingSphere(); },
  };
  return P;
}

// ---------------------------------------------------------------- a copy that follows an object (an Add item's handle group)
const FOLLOW = new Set(); let ticking = false;
function tick() {
  if (!FOLLOW.size) { ticking = false; return; }
  const pools = new Set();
  for (const f of FOLLOW) {
    const o = f.object; let shown = o.visible, attached = false; for (let p = o.parent; p; p = p.parent) { if (!p.visible) shown = false; if (p.isScene) { attached = true; break; } }
    if (!attached) shown = false;
    let d = false; if (shown) { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, l = f.last; for (let i = 0; i < 16; i++) if (l[i] !== e[i]) { d = true; l[i] = e[i]; } }
    if (f.cb) { if (d || shown !== f.shown) { f.shown = shown; f.cb(o.matrixWorld, shown); } continue; }
    if (d) { f.M.multiplyMatrices(o.matrixWorld, f.local); f.pool.set(f.slot, f.M); pools.add(f.pool); }
    if (shown !== f.shown) { f.shown = shown; f.pool.hide(f.slot, !shown); pools.add(f.pool); }
  }
  for (const p of pools) p.sync();
  requestAnimationFrame(tick);
}
/** a copy drawn by someone else (an instance on the LOD service): cb(matrixWorld, shown) once a frame when the object moved, or was hidden or shown; the same shared tick */
export function followObject(object, cb) {
  const f = { object, cb, last: new Float64Array(16).fill(NaN), shown: null }; FOLLOW.add(f);
  if (!ticking && typeof requestAnimationFrame === 'function') { ticking = true; requestAnimationFrame(tick); }
  return { dispose() { FOLLOW.delete(f); } };
}
/** a copy that is one instance of a LOD-service kind (handle from lod.register), following an object (its world position, turn and mean scale; hidden: scale 0) */
export function serviceCopy(THREE, handle, object, extra = {}) {
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  const tOf = (M, shown) => { M.decompose(P, Q, S); return { x: P.x, y: P.y, z: P.z, scale: shown ? (S.x + S.y + S.z) / 3 : 0, q: [Q.x, Q.y, Q.z, Q.w], ...extra }; };
  object.updateWorldMatrix(true, false); const ids = handle.add([tOf(object.matrixWorld, true)]); COPIES.copy('service');
  const fo = followObject(object, (M, shown) => handle.update(ids, [tOf(M, shown)]));
  return { ids, dispose() { fo.dispose(); handle.remove(ids); COPIES.copy('service', -1); } };
}
export function followPool(THREE, pool, object, local = null, tint = null) {
  const f = { pool, object, local: local ? local.clone() : new THREE.Matrix4(), M: new THREE.Matrix4(), last: new Float64Array(16).fill(NaN), shown: true, slot: null };
  object.updateWorldMatrix(true, false); f.M.multiplyMatrices(object.matrixWorld, f.local); f.slot = pool.add(f.M, tint); FOLLOW.add(f);
  if (!ticking && typeof requestAnimationFrame === 'function') { ticking = true; requestAnimationFrame(tick); }
  return { slot: f.slot, dispose() { FOLLOW.delete(f); pool.remove(f.slot); } };
}
