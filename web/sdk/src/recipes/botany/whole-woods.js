// whole-woods.js: THE ONE WHOLE-WOODS POLICY. 'Whole woods on meshlets' (?wholewoods=1, Switches row) puts every tree of a wood on the meshlet route at every distance, whatever engine grows it: the grove's species (grove/trees.js), our engine's species (treefield.js: One rule set for all three, kept here: - only on LIVE meshlets (waited for once a page, up to 20 s while the path starts); never the plain route (a plain full-detail wood is a 100 M-triangle frame); - within ONE budget in MB (a small card 450, else 1800; ?wholemb=N) shared by every engine: a kind over it keeps its old drawing and says why; - one variant a species (or member) on a small card (?wholevariants=2 the two); - hidden until its clusters exist, hidden again if the path falls back (meshlet-baked.js whenClusteredKind), and the engine then goes back to its old drawing. Why, for the Switches chip: globalThis.__wholeWoods { on, crowns, cards, why, usedMB, budgetMB, reasons, engines } and the window event 'lens:wholewoods'. WHOLE, wholeSmall(), WHOLE_MB(), WHOLE_BYTES_PER_TRI, meshletWhy(), wholeNote(kind, why), wholeReady() -> Promise<boolean>, wholeReserve(mb, engine) -> bool, wholeRelease(mb) wholeRoute(THREE, lod, group) -> a solid route (the service's baked-tree route, or one of its own on `group`), wholeTake(route, name, { geometry, material, count, castShadow }) -> handle | null stillMaterial(material) -> the material as the meshlet pipeline takes it (no vertex motion, no mask), or null; flatGeometry(THREE, parts) / soloGeometry(THREE, part): a member's parts as solid geometry
import { whenClusteredKind, bakedRoute, BAKED } from '../../speed/meshlet-baked.js';
import { createSolidRoute, meshletLive } from '../lod-solid.js';
import { meshletMaterialOk, lostCut, STILL_DROPPABLE_NODES } from '../../speed/meshlet-rules.js';
import { stillCopy, hasMotion } from '../still-maker.js';
import { tierValue } from '../../speed/tier-table.js';
import { speedQ, LOCKED_ON } from '../../speed/locked.js';   /* the lock wins over the address and a kept setting */

const Q = (k) => { try { return speedQ(k); } catch { return null; } };   /* locked-on switches need no address; web/app/switches.js keeps them in __lockedOn */   /* the address, else the Switches row's setting (as grove/trees.js CROWN_Q) */
export const WHOLE = Q('wholewoods') === '1';
export const wholeSmall = () => WHOLE && !!globalThis.__deviceBudget?.small && Q('wholevariants') !== '2';
export const WHOLE_MB = () => { const v = +Q('wholemb'); return v > 0 ? v : tierValue('wholeMB'); };   /* the tier's whole-woods MB (device-budget.js tiers) */
/* a whole wood's crowns thin sooner (the foliage levels' error x errScale, meshlet-cluster-core.js): grove/trees.js WHOLE_THIN, ?wholethin=N */
export const WHOLE_THIN = () => { const v = +Q('wholethin'); return v > 0 ? v : 0.08; };
export const WHOLE_BYTES_PER_TRI = 150;   /* the cluster store a triangle, the pool's growth in */
export const mbOfTris = (tris) => (tris * WHOLE_BYTES_PER_TRI) / 1048576;
export const meshletWhy = () => { try { const s = globalThis.__meshlet?.state?.(); return !globalThis.__meshlet ? 'the meshlet path is not loaded' : !s?.on ? 'meshlets are off' : s.fellBack ? 'meshlets fell back: ' + s.fellBack : !s.installed ? 'the meshlet path did not start' : ''; } catch (e) { return 'meshlet state unreadable'; } };
export { meshletLive };
/** count a crown taken ('crowns') or a kind left on its old drawing ('cards', with why); the first time a reason appears it is logged and sent as 'lens:wholewoods' */
export function wholeNote(k, why = '', engine = '') {
  const W = (globalThis.__wholeWoods ??= { on: WHOLE, crowns: 0, cards: 0, why: '', usedMB: 0, budgetMB: WHOLE_MB(), reasons: {}, engines: {} }); W.engines ??= {}; W.budgetMB = WHOLE_MB(); W[k] = (W[k] ?? 0) + 1;
  if (engine) { const E = (W.engines[engine] ??= { crowns: 0, cards: 0, mb: 0 }); E[k] = (E[k] ?? 0) + 1; }
  if (why) { const first = !W.reasons[why]; W.reasons[why] = (W.reasons[why] ?? 0) + 1; W.why = why; if (first) { console.info('[whole woods] cards kept: ' + why); try { globalThis.dispatchEvent?.(new CustomEvent('lens:wholewoods', { detail: { ...W } })); } catch (e) { /* no window */ } } }
  return W;
}
/** true once the meshlet path is live; false when it is off, fell back or did not start within 20 s. One wait a page, shared by every engine and module copy */
export function wholeReady() {
  if (meshletLive()) return Promise.resolve(true);
  const S = (globalThis.__wholeWoodsWait ??= {});
  return (S.p ??= new Promise((res) => { const t0 = performance.now(), iv = setInterval(() => { const s = globalThis.__meshlet?.state?.(); if (meshletLive() || s?.fellBack || (s && !s.on) || performance.now() - t0 > 20000) { clearInterval(iv); S.done = true; res(meshletLive()); } }, 200); }));
}
/** the wait is over (one way or the other): a synchronous read for an engine that polls (treefield's LOD pass) */
export const wholeSettled = () => meshletLive() || !!globalThis.__wholeWoodsWait?.done || (() => { const s = globalThis.__meshlet?.state?.(); return !!(s?.fellBack || (s && !s.on)); })();
/** take `mb` from the one budget for `engine`; false (and the reason told) when it does not fit */
export function wholeReserve(mb, engine = '') {
  const W = wholeNote('asked', '', ''); if ((W.usedMB ?? 0) + mb > WHOLE_MB()) { W.memRefused = (W.memRefused ?? 0) + 1; wholeNote('cards', `over the whole-woods budget (${WHOLE_MB()} MB)`, engine); return false; }
  if (globalThis.__memGuard?.room && !globalThis.__memGuard.room(mb, 'whole woods ' + engine)) { W.memRefused = (W.memRefused ?? 0) + 1; wholeNote('cards', `over the card's memory budget (${Math.round(globalThis.__memGuard.budgetMB())} MB in all)`, engine); return false; }
  W.usedMB = (W.usedMB ?? 0) + mb; wholeNote('crowns', '', engine); if (engine) W.engines[engine].mb = +((W.engines[engine].mb ?? 0) + mb).toFixed(1); return true;
}
export function wholeRelease(mb, engine = '') { const W = globalThis.__wholeWoods; if (!W || !(mb > 0)) return; W.usedMB = Math.max(0, W.usedMB - mb); if (engine && W.engines?.[engine]) W.engines[engine].mb = Math.max(0, +(W.engines[engine].mb - mb).toFixed(1)); }

const OWN = new WeakMap();
/** the route a whole kind takes: the LOD service's baked-tree route (its budgets, shared with the grove), or, for an engine with no service, one on its own group with the same budgets */
export function wholeRoute(THREE, lod, group) {
  if (lod) return bakedRoute(THREE, lod);
  let r = OWN.get(group); if (r) return r;
  const g = new THREE.Group(); g.name = 'whole-woods-solid'; group.add(g);
  r = createSolidRoute({ THREE, group: g, cfg: { needMeshlet: true, clusterBudget: BAKED.clusterBudget, kindBudget: BAKED.kindBudget, sliceTris: 400000 } }); OWN.set(group, r); return r;
}
/** one whole kind on the meshlet route, hidden until its clusters exist (never drawn the plain way); null when the route refuses it (the reason is in route.stats().refused) */
export function wholeTake(route, name, { geometry, material, count = 8, castShadow = true }) {
  const h = route.take(name, { geometry, material, count, castShadow, receiveShadow: false }); if (!h) return null;
  for (const m of h.meshes) { m.userData.groveSolid = true; m.userData.wholeWood = true; m.name = name; }
  whenClusteredKind(h); return h;
}

/** a material the meshlet pipeline can draw: the material's own still copy when its maker gave one (material.userData.still, e.g. blossom.js reading the puff's own coordinates from 'lpos'),
 *  else a copy without its vertex motion (positionNode) and its cut-out (maskNode, maskShadowNode); null when something else stands in the way (alpha, two sided, other node hooks) */
export function stillMaterial(m) {
  if (!m || Array.isArray(m)) return null; if (m.userData?.still) return m.userData.still;
  if (m.alphaTest > 0 || !meshletMaterialOk(m, { ignore: STILL_DROPPABLE_NODES })) return null;   /* the one refusal list (speed/meshlet-rules.js), less the hooks a still copy drops */
  if (m.userData?.meshletCut === true) { const k = stillCopy(m, { keepMask: true }); return lostCut(k) ? null : k; }   /* a declared cut-out stays in the still copy (needles); without it nothing is drawn, never solid strips */
  if (!hasMotion(m)) return m;
  const c = stillCopy(m); (m.userData ??= {}).still = c; return c;   /* the one still maker (still-maker.js) */
}
/** a part with one local (a trunk, a whole plant mesh) as solid geometry: its own vertices untouched (the material may read them: the bark's rope pattern), instance attributes made per-vertex */
export function soloGeometry(THREE, p, o = {}) {
  const g0 = p.geometry, g = new THREE.BufferGeometry(), V = g0.attributes.position.count, j = p.idx ? p.idx[0] : 0;
  for (const [n, a] of Object.entries(g0.attributes)) {
    if (!a.isInstancedBufferAttribute) { g.setAttribute(n, a); continue; }
    const it = a.itemSize, arr = new Float32Array(V * it); for (let i = 0; i < V; i++) for (let c = 0; c < it; c++) arr[i * it + c] = a.array[j * it + c]; g.setAttribute(n, new THREE.BufferAttribute(arr, it));
  }
  if (o.lpos && !g.attributes.lpos) g.setAttribute('lpos', g0.attributes.position);   /* a still material that reads the piece's own coordinates (blossom.js puffNodes) */
  g.setIndex(g0.index ?? null); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
/** a part with many locals (puffs, beads) as ONE geometry: every local baked in, at most `cap` triangles (the locals thinned evenly, each survivor grown to keep the cover: area for a small piece, volume
 *  for a big one), the piece's own coordinates kept in 'lpos' (a still material reads them where the moving one read positionGeometry), instance attributes made per-vertex. -> { geometry, kept, of } */
export function flatGeometry(THREE, p, cap = Infinity) {
  const g0 = p.geometry, L = p.locals.length, idx0 = g0.index, V = g0.attributes.position.count, T = idx0 ? idx0.count : V, triEach = T / 3;
  const keepN = Math.max(1, Math.min(L, Math.floor(cap / Math.max(1, triEach)))), step = L / keepN, grow = keepN < L ? Math.min(1.6, Math.pow(L / keepN, triEach <= 60 ? 1 / 2 : 1 / 3)) : 1;
  const names = Object.keys(g0.attributes), arr = {}; for (const n of names) arr[n] = new Float32Array(V * keepN * g0.attributes[n].itemSize); const lpos = new Float32Array(V * keepN * 3);
  const M = new THREE.Matrix4(), S = new THREE.Matrix4().makeScale(grow, grow, grow), Nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (let k = 0; k < keepN; k++) {
    const j = Math.min(L - 1, Math.floor(k * step)); M.multiplyMatrices(p.locals[j], S); Nm.getNormalMatrix(M);
    for (const n of names) { const A = g0.attributes[n], it = A.itemSize, inst = A.isInstancedBufferAttribute, out = arr[n];
      for (let i = 0; i < V; i++) { const o = (k * V + i) * it;
        if (n === 'position') { v.fromBufferAttribute(A, i); lpos[(k * V + i) * 3] = v.x; lpos[(k * V + i) * 3 + 1] = v.y; lpos[(k * V + i) * 3 + 2] = v.z; v.applyMatrix4(M); out[o] = v.x; out[o + 1] = v.y; out[o + 2] = v.z; }
        else if (n === 'normal') { v.fromBufferAttribute(A, i).applyMatrix3(Nm).normalize(); out[o] = v.x; out[o + 1] = v.y; out[o + 2] = v.z; }
        else for (let c = 0; c < it; c++) out[o + c] = inst ? A.array[(p.idx ? p.idx[j] : j) * it + c] : A.getComponent(i, c); } }
  }
  const g = new THREE.BufferGeometry(); for (const n of names) g.setAttribute(n, new THREE.BufferAttribute(arr[n], g0.attributes[n].itemSize)); g.setAttribute('lpos', new THREE.BufferAttribute(lpos, 3));
  const nv = V * keepN, ix = nv > 65535 ? new Uint32Array(T * keepN) : new Uint16Array(T * keepN); for (let k = 0; k < keepN; k++) for (let t = 0; t < T; t++) ix[k * T + t] = (idx0 ? idx0.getX(t) : t) + k * V;
  g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return { geometry: g, kept: keepN, of: L, grow };
}
