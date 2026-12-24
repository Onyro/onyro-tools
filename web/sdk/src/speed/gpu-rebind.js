// @part job: after a card reset's new renderer, every GPU owner follows it (a live renderer reference) and the scene's first uses go to the card at most 64 MB a frame
/*
 * gpu-rebind.js. web/build.js's level-2 recovery makes a new renderer and calls each fn in globalThis.__rendererRebind (carpet.js was
 * the only one). The LOD service, its culler, impostors and far merge, the grove backend and the far shell kept the old renderer (their computes ran on a lost device), and the new renderer uploaded
 * every buffer and texture of the scene on its first frame (hundreds of MB to GBs in one submit).
 * liveRenderer(r) -> a reference whose methods and fields are the CURRENT renderer's (bound to it); retargeted by every rebind. Owners keep it in place of the renderer (lod-service.js).
 * rebindTarget(ref) -> the renderer it points at now;  onRebind(fn, label) -> remove(): a registrant in globalThis.__rendererRebind
 * paceFirstUse(scene, { mbPerFrame, frame, next }) -> { st, step() }: every mesh shown is taken off the camera's layers (layer PACE_LAYER only) and given back in order (single meshes first, then the
 * smallest), each frame at most mbPerFrame of first-use bytes (its geometry's arrays, its instance rows, its material's textures; a shared array or texture counted once); gpu-admit charged
 * installRebindPace(sceneOf, opts) -> registers the pacer as the LAST rebind fn of a page (window.__rebindPace)
 * firstUseBytes(mesh, seen) -> bytes this mesh adds to the card on its first draw (seen: a Set of arrays and images already counted)
 */
export const PACE = { mbPerFrame: 64, layer: 31 };
const REB = (globalThis.__rendererRebind ??= new Set());
export function onRebind(fn, label = '') { fn.label ??= label; REB.add(fn); return () => REB.delete(fn); }
const TARGET = Symbol('live.target');
export function liveRenderer(r) {
  if (!r || r[TARGET]) return r; const box = { r, bound: new Map() };
  const ref = new Proxy({}, {
    get(_, k) { if (k === TARGET) return box; const v = box.r[k]; if (typeof v !== 'function') return v; let b = box.bound.get(k); if (!b || b.f !== v) { b = { f: v, g: v.bind(box.r) }; box.bound.set(k, b); } return b.g; },
    set(_, k, v) { box.r[k] = v; return true; }, has(_, k) { return k in box.r; },
  });
  box.off = onRebind((nr) => { if (nr && nr !== box.r) { box.r = nr; box.bound.clear(); box.n = (box.n ?? 0) + 1; } }, 'live renderer');
  return ref;
}
export const rebindTarget = (ref) => ref?.[TARGET]?.r ?? ref;
export const dropLive = (ref) => { try { ref?.[TARGET]?.off?.(); } catch { /* gone */ } };
/** bytes a mesh's first draw uploads: geometry arrays (index, attributes, instance rows) and its material's textures, each array or image once */
export function firstUseBytes(o, seen = new Set()) {
  let b = 0; const add = (arr) => { if (!arr || seen.has(arr)) return; seen.add(arr); b += arr.byteLength ?? 0; };
  const g = o?.geometry; if (g) { add(g.index?.array); for (const k in g.attributes ?? {}) { const a = g.attributes[k]; add(a?.isInterleavedBufferAttribute ? a.data?.array : a?.array); } }
  add(o?.instanceMatrix?.array); add(o?.instanceColor?.array);
  for (const m of Array.isArray(o?.material) ? o.material : [o?.material]) { if (!m) continue; for (const k in m) { const t = m[k]; if (!t?.isTexture) continue; const img = t.image ?? t.source?.data; if (!img || seen.has(img)) continue; seen.add(img); const w = img.width | 0, h = img.height | 0, d = img.depth | 0 || 1; b += Math.round(w * h * d * 4 * (t.generateMipmaps === false ? 1 : 1.34)); } }
  return b;
}
/** takes every shown mesh off the camera and gives them back by the frame budget */
export function paceFirstUse(scene, { mbPerFrame = PACE.mbPerFrame, layer = PACE.layer, frame = () => 0, take = null } = {}) {
  const st = { pending: 0, given: 0, frames: 0, worstMB: 0, mbs: [] }, list = [], seen = new Set(), budget = mbPerFrame * 1048576;
  scene?.traverseVisible?.((o) => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || o.layers?.mask === 1 << layer) return; const bytes = firstUseBytes(o, seen); list.push({ o, mask: o.layers.mask, bytes, single: !(o.isInstancedMesh || o.count > 1) }); o.layers.set(layer); });
  list.sort((a, b) => (a.single === b.single ? a.bytes - b.bytes : a.single ? -1 : 1)); st.pending = list.length; let i = 0, f0 = null;
  const step = () => {
    const f = frame(); if (f === f0) return st; f0 = f; if (i >= list.length) return st; let used = 0; st.frames++;
    while (i < list.length) { const e = list[i]; if (used > 0 && used + e.bytes > budget) break; if (e.o.layers.mask === 1 << layer) e.o.layers.mask = e.mask; used += e.bytes; i++; st.given++; }   /* one mesh over the budget alone goes in its own frame */
    try { take?.({ who: 'rebind', bytes: used }); } catch { /* the ledger's own */ } const mb = used / 1048576; st.mbs.push(+mb.toFixed(1)); if (mb > st.worstMB) st.worstMB = +mb.toFixed(1); st.pending = list.length - i; return st;
  };
  return { st, step, done: () => i >= list.length };
}
/** the page's pacer: the last rebind fn; steps once a frame (requestAnimationFrame) until every mesh is back */
export function installRebindPace(sceneOf, { frame = null, take = null } = {}) {
  const P = (globalThis.__rebindPace ??= { runs: 0, last: null });
  if (P.fn) REB.delete(P.fn);
  P.fn = (r) => { const sc = sceneOf?.(); if (!sc) return; P.runs++; const fr = frame ?? (() => r?.info?.frame ?? 0), pace = paceFirstUse(sc, { frame: fr, take }); P.last = pace.st;
    const raf = globalThis.requestAnimationFrame; if (typeof raf !== 'function') return; let n = 0; const loop = () => { pace.step(); try { globalThis.__speed?.onDemand?.wake?.(100); } catch { /* none */ } if (!pace.done() && ++n < 36000) raf(loop); }; raf(loop); };
  P.fn.label = 'rebind pace'; REB.add(P.fn); return P;
}
