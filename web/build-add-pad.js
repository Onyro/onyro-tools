/*
 * ONE RULE for villa, buildings (skyscrapers), settlement and town: the pad is the building's footprint in plan (rotated with it) x 1.02, plus a soft blend ring, put into the land as a STAMP
 * (web/build-add-land.js stamp/unstamp: flatten strokes at an absolute level, only the pad's box is remade, the land cache and the reseat of carpets, items and trees follow). The pad height is the MEDIAN
 * ground under the footprint, never under the sea level + 0.3 m. The building takes yaw only (no lean to the slope) and stands at the pad height. Moving, turning or resizing takes the old pad out
 * and puts a new one in once it rests (300 ms); taking the item out (undo of the place, delete) gives the land back. Nothing runs per frame.
 * Exports: PAD_FAMILIES, padRef(rec), attachPad(C, h, rec) for the generic makers, villaLand(C, ref) for the land argument of the villa maker (its pool and court basins ride along, shifted to the new level).
 */
import { settleGround } from './build-settle-ground.js';
export const PAD_FAMILIES = new Set(['villa', 'buildings', 'settlement', 'town']);
export const PAD_MARGIN = 1.02;
export const PAD_SINK = 0.02;
export const PAD_EXTRA = 1.5;   /* metres of flat past the footprint x 1.02, so the footprint's corners sit well inside the flat (the land's own grid blends over a cell or two) */
export const SEA_CLEAR = 0.3;
const MAX_HALF = 45;
const REFS = new WeakMap();
export const padRef = (rec, fresh = false) => { let r = REFS.get(rec); if (!r || fresh) { r = { h: null, placed: false, gone: false, waiters: [], sid: null, last: null }; REFS.set(rec, r); } return r; };

const median = (a) => { a.sort((p, q) => p - q); const n = a.length; return n ? (n % 2 ? a[(n - 1) >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2) : NaN; };
const seaOf = (C) => { const l = C.rec?.()?.layout?.sea?.level ?? C.rec?.()?.sea?.level; return Number.isFinite(+l) ? +l : null; };

/** the building's footprint box in its own frame (x0, x1, z0, z1), from the meshes' bounds; null when it draws nothing yet */
export function localFootprint(THREE, group) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), v = new THREE.Vector3(), b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData?.noPad || /pad|shadow|ground|lawn/i.test(o.name || '')) return;
    let bb; if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox?.(); bb = o.boundingBox; } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb = o.geometry.boundingBox; }
    if (!bb || !Number.isFinite(bb.min.x) || !Number.isFinite(bb.max.x)) return;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (v.x < b.x0) b.x0 = v.x; if (v.x > b.x1) b.x1 = v.x; if (v.z < b.z0) b.z0 = v.z; if (v.z > b.z1) b.z1 = v.z; }
  });
  return b.x1 > b.x0 && b.z1 > b.z0 ? b : null;
}

/** the pad of a footprint: the level (median under it, clear of the sea) and the flatten strokes at level - PAD_SINK. toW([x, z]) puts the footprint's frame on the land. Returns { level, strokes, box } */
export function padFor({ fp, toW, gy, sea, dh0 = 0 }) {
  const cx = (fp.x0 + fp.x1) / 2, cz = (fp.z0 + fp.z1) / 2, hx = (fp.x1 - fp.x0) / 2, hz = (fp.z1 - fp.z0) / 2, PL = { x0: cx - hx * PAD_MARGIN - PAD_EXTRA, x1: cx + hx * PAD_MARGIN + PAD_EXTRA, z0: cz - hz * PAD_MARGIN - PAD_EXTRA, z1: cz + hz * PAD_MARGIN + PAD_EXTRA };
  const hs = []; const N = 9; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q = toW([fp.x0 + (fp.x1 - fp.x0) * i / (N - 1), fp.z0 + (fp.z1 - fp.z0) * j / (N - 1)]), g = gy(q[0], q[1]); if (Number.isFinite(g)) hs.push(g); }
  let level = median(hs); if (!Number.isFinite(level)) return null; if (sea != null) level = Math.max(level, sea + SEA_CLEAR);
  let dh = dh0; for (const o of [0, 10]) for (let i = 0; i < 24; i++) { const t = i / 24, u = (t * 4) % 1, side = Math.floor(t * 4), w = PL.x1 - PL.x0 + 2 * o, d = PL.z1 - PL.z0 + 2 * o;
    const p = side === 0 ? [PL.x0 - o + u * w, PL.z0 - o] : side === 1 ? [PL.x1 + o, PL.z0 - o + u * d] : side === 2 ? [PL.x1 + o - u * w, PL.z1 + o] : [PL.x0 - o, PL.z1 + o - u * d], q = toW(p), g = gy(q[0], q[1]); if (Number.isFinite(g)) dh = Math.max(dh, Math.abs(g - level)); }
  const w = PL.x1 - PL.x0, d = PL.z1 - PL.z0, W = Math.min(30, Math.max(Math.min(12, Math.max(4.5, Math.min(w, d) * 0.2)) * 0.65, 2.6 * dh)), r = W / 0.65, step = Math.min(0.7 * r, 9), lip = 0;   /* the path runs along the pad's edge: the flat reaches 0.55 r past it, more than the brush's raster cell (r / 6, up to 8 m), so every footprint corner is inside the flat */
  const L = { x0: PL.x0 + Math.min(lip, w / 2), x1: PL.x1 - Math.min(lip, w / 2), z0: PL.z0 + Math.min(lip, d / 2), z1: PL.z1 - Math.min(lip, d / 2) }, pts = [], nz = Math.max(1, Math.ceil((L.z1 - L.z0) / step));
  for (let i = 0; i <= nz; i++) { const z = L.z0 + (L.z1 - L.z0) * i / nz, nx = Math.max(1, Math.ceil((L.x1 - L.x0) / step)), row = []; for (let j = 0; j <= nx; j++) { const q = toW([L.x0 + (L.x1 - L.x0) * j / nx, z]); row.push([+q[0].toFixed(2), +q[1].toFixed(2)]); } if (i % 2) row.reverse(); pts.push(...row); }
  const reach = r * 1.2, cs = [[PL.x0, PL.z0], [PL.x1, PL.z0], [PL.x1, PL.z1], [PL.x0, PL.z1]].map(toW), box = { x0: Math.min(...cs.map((c) => c[0])) - reach, x1: Math.max(...cs.map((c) => c[0])) + reach, z0: Math.min(...cs.map((c) => c[1])) - reach, z1: Math.max(...cs.map((c) => c[1])) + reach };
  return { level, strokes: [{ pts, r: +r.toFixed(2), strength: 1, soft: 0, feature: 'flatten', level: +(level - PAD_SINK).toFixed(3) }], box, footprint: { cx, cz, hx, hz } };
}

const worldMat = (THREE, h, scaleOf) => { const X = h.X, m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), X.yaw || 0), s = scaleOf(); return m.compose(new THREE.Vector3(X.x, 0, X.z), q, new THREE.Vector3(s, 1, s)); };

/** shared timing: when the item is dropped (its group carries addId), and when it has gone */
function whenPlaced(ref, h) { return new Promise((res) => { if (ref.gone) return res(false); const tick = () => { if (ref.gone) return res(false); if (h.group?.userData?.addId != null) { ref.placed = true; return res(true); } setTimeout(tick, 120); }; tick(); }); }

/* a clear zone asked for before the recipes API exists waits in globalThis.__pendingZones and is made when it does (web/build-recipes.js); a zone dropped before that is forgotten */
export const zoneSet = (id, sp) => { const R = globalThis.BUILD?.rec; if (R?.clearZone) return R.clearZone(id, sp); (globalThis.__pendingZones ??= new Map()).set(id, sp); return null; };
export const zoneDrop = (id) => { globalThis.__pendingZones?.delete(id); return globalThis.BUILD?.rec?.unclearZone?.(id) ?? false; };
const ZSOFT = 1.2, ZHARD = 0.5;
/** the clear zone of a generic building (buildings, settlement, town): its footprint rectangle (walls to walls) is hard, a soft ring of ZSOFT metres beyond; Plants inside (rec.params.plantsInside) opens it */
function footZone(THREE, h, rec, fp) {
  const M = h.group.matrixWorld, Mi = M.clone().invert(), s = Math.max(0.01, h.group.scale.x), V = new THREE.Vector3(), reach = (ZSOFT + 0.6) / s, box = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  for (const [a, b] of [[fp.x0 - reach, fp.z0 - reach], [fp.x1 + reach, fp.z0 - reach], [fp.x1 + reach, fp.z1 + reach], [fp.x0 - reach, fp.z1 + reach]]) { V.set(a, 0, b).applyMatrix4(M); box.x0 = Math.min(box.x0, V.x); box.x1 = Math.max(box.x1, V.x); box.z0 = Math.min(box.z0, V.z); box.z1 = Math.max(box.z1, V.z); }
  const dist = (x, z) => { V.set(x, 0, z).applyMatrix4(Mi); const a = Math.max(fp.x0 - V.x, V.x - fp.x1, 0), b = Math.max(fp.z0 - V.z, V.z - fp.z1, 0); return Math.hypot(a, b) * s; };
  return { box, allow: [], hard: (x, z) => { const d = dist(x, z); return d <= 0 ? 1 : d >= ZHARD ? 0 : 1 - d / ZHARD; }, inside: (x, z) => { const d = dist(x, z); return d <= 0.6 ? 1 : d >= 0.6 + ZSOFT ? 0 : 1 - (d - 0.6) / ZSOFT; }, open: () => rec.params?.plantsInside === true, ask: { name: () => 'this building', asked: () => rec.params?.plantsInside !== undefined, answer: (yes) => { rec.params = { ...(rec.params ?? {}), plantsInside: !!yes }; zoneSet('zone-' + (rec.id ?? h.group.userData.addId), footZone(THREE, h, rec, fp)); } } };
}

/** the generic maker's pad (buildings, settlement, town): the handle takes yaw only, stands at the pad, and the land is stamped once it rests */
export function attachPad(C, h, rec, own = false) {
  const THREE = C.THREE, ref = padRef(rec), land = () => globalThis.BUILD?.addLand, gy = (x, z) => (C.gy ? C.gy(x, z) : 0);
  if (rec?.family === 'settlement' && h?.plan?.ground?.strokes?.length) return settleGround(h, rec, C.toast);   /* a district's ground ('level' or 'own') is its own stamp (web/build-settle-ground.js) */
  if (!h?.group || !h.X || !h.xf?.lift) return h;
  if (own) { const orig = h.setXform.bind(h), d0 = h.dispose?.bind(h); ref.h = h; h.padInfo = () => ref.last; h.setXform = (p) => { const q = { ...p }; if ('up' in q) q.up = null; if (ref.last?.level != null) delete q.y; orig(q); }; orig({ up: null }); h.dispose = () => { ref.gone = true; d0?.(); }; return h; }
  let sid = null, zid = null; const orig = h.setXform.bind(h), d0 = h.dispose?.bind(h); ref.h = h; h.padInfo = () => ref.last;   /* the stamp is named once the item has its id (a dropped ghost gets it at the drop), so a reload names the same one */
  /* a building whose parts arrive after it is dropped (its field builds, its levels stream in) grows past the footprint the pad was cut for: look again a moment later, up to 3 times, and pad again if it changed */
  let tries = 0; const verify = (my, fp0) => setTimeout(() => { if (ref.gone || my !== seq || tries >= 3) return; const fp = localFootprint(THREE, h.group); if (!fp) return; const d = Math.max(Math.abs(fp.x0 - fp0.x0), Math.abs(fp.x1 - fp0.x1), Math.abs(fp.z0 - fp0.z0), Math.abs(fp.z1 - fp0.z1)), big = Math.max(fp.x1 - fp.x0, fp.z1 - fp.z0, 1); if (d > 0.03 * big) { tries++; schedule(0); } }, 1500);
  let padded = false, timer = null, chain = Promise.resolve(), mv = [h.X.x, h.X.z, h.X.yaw, h.X.s], stamped = false, seq = 0;
  const scaleOf = () => h.group.scale.x;
  h.setXform = (p) => { const q = { ...p }; if ('up' in q) q.up = null; if (padded) delete q.y; orig(q); if (h.X.x !== mv[0] || h.X.z !== mv[1] || h.X.yaw !== mv[2] || h.X.s !== mv[3]) { tries = 0; schedule(300); } };
  const stable = () => new Promise((res) => { let last = -1, n = 0; const t = () => { if (ref.gone) return res(false); const s = scaleOf() + h.group.scale.y * 1e-3; if (Math.abs(s - last) < 1e-6) { if (++n >= 2) return res(true); } else n = 0; last = s; setTimeout(t, 200); }; t(); });
  const job = async (my) => {
    if (ref.gone || !(await whenPlaced(ref, h)) || !(await stable()) || my !== seq || ref.gone) return null;
    mv = [h.X.x, h.X.z, h.X.yaw, h.X.s]; const L = land(); if (!L?.stamp) return null; sid ??= 'pad-' + h.group.userData.addId;
    if (stamped) { await L.unstamp(sid); stamped = false; }
    if (ref.gone || my !== seq) return null;
    const fp = localFootprint(THREE, h.group); if (!fp || Math.max(fp.x1 - fp.x0, fp.z1 - fp.z0) / 2 > MAX_HALF) { ref.last = { skipped: fp ? 'footprint too large' : 'no footprint' }; return null; }
    const M = h.group.matrixWorld, V = new THREE.Vector3(), toW = (p) => { V.set(p[0], 0, p[1]).applyMatrix4(M); return [V.x, V.z]; };
    h.group.updateMatrixWorld(true); const pad = padFor({ fp, toW, gy, sea: seaOf(C) }); if (!pad) return null;
    const keep = L.sameStamp?.(sid, pad.strokes), level = keep ? keep.strokes[0].level + PAD_SINK : pad.level;   /* the saved pad of this plot stands (build-add-land.js sameStamp); the building takes its level, not the one read off the land it already levelled */
    padded = true; orig({ y: level, up: null }); stamped = true; ref.last = { level, box: pad.box, fp, kept: !!keep }; h.group.updateMatrixWorld(true); try { zid ??= 'zone-' + (rec.id ?? h.group.userData.addId); zoneSet(zid, footZone(THREE, h, rec, fp)); } catch (e) { console.warn('building clear zone', e); } await L.stamp(sid, pad.strokes); if (!keep) verify(my, fp); return ref.last;
  };
  function schedule(ms) { clearTimeout(timer); const my = ++seq; timer = setTimeout(() => { chain = chain.then(() => job(my)).catch((e) => { console.warn('level pad', e); return null; }); }, ms); }
  h.padDone = () => chain; orig({ up: null }); schedule(250);
  h.dispose = () => { ref.gone = true; clearTimeout(timer); seq++; if (zid) zoneDrop(zid); const was = stamped; stamped = false; chain = chain.then(async () => { if (sid && (was || ref.last)) { try { await land()?.unstamp?.(sid); } catch (e) { console.warn('level pad', e); } } }); d0?.(); };
  return h;
}

/** the villa's land argument: its own plot strokes become the rule's pad (footprint = the plot x 1.02, the median level, clear of the sea); its pool and court basins ride along, shifted to the pad */
export function villaLand(C, ref) {
  const THREE = C.THREE, land = () => globalThis.BUILD?.addLand, gy = (x, z) => (C.gy ? C.gy(x, z) : 0);
  return {
    stamp: async (id, strokes) => {
      const L = land(); if (!L?.stamp) return null; await new Promise((res) => { const t = () => (ref.h || ref.gone ? res() : setTimeout(t, 50)); t(); }); const h = ref.h; if (!h || ref.gone) return null;
      if (!(await whenPlaced(ref, h))) return null; const pl = h.padPlot?.() ?? h.villa?.plan?.plot; if (!pl) return L.stamp(id, strokes);   /* the pad is the whole built plot (villas.js padPlotOf: pool, terraces, steps), not only the plan's lot */
      const X = h.X, M = worldMat(THREE, h, () => X.s), V = new THREE.Vector3(), toW = (p) => { V.set(p[0], 0, p[1]).applyMatrix4(M); return [V.x, V.z]; };
      const pad = padFor({ fp: pl, toW, gy, sea: seaOf(C) }); if (!pad) return L.stamp(id, strokes);
      const l0 = strokes[0]?.level ?? 0, rest = strokes.slice(1).map((q) => ({ ...q, level: +(q.level - l0 + pad.level - PAD_SINK).toFixed(3) }));
      const all = [...pad.strokes, ...rest], keep = L.sameStamp?.(id, all), lv = keep ? keep.strokes[0].level + PAD_SINK : pad.level;   /* the saved pad of this plot stands (build-add-land.js sameStamp) */
      X.y = lv; h.setXform({}); ref.last = { level: lv, box: pad.box, kept: !!keep }; return L.stamp(id, all);
    },
    unstamp: async (id) => (await land()?.unstamp?.(id)) ?? false,
    savedLevel: (id) => { const v = land()?.stampLevel?.(id); return v == null ? null : v + PAD_SINK; },   /* the level of the pad saved with the scene (the villa stands on it from the first frame) */
    clear: (id, sp) => zoneSet(id, sp),
    unclear: (id) => zoneDrop(id),
  };
}
