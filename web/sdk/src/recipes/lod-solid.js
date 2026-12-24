// lod-solid.js: THE LOD SERVICE'S SOLID ROUTE. A kind that is opaque, front-side, static (no positionNode, no alpha, no vertex work) does not need the service's GPU rows: it is placed ONCE as a plain InstancedMesh with CPU matrices, tagged `userData.meshlet = true` when it is worth it, and the hybrid drawing path (speed/meshlet-hybrid.js) draws it through meshlet clusters by screen size. The service keeps cards, alpha, wind, carpet rows. It costs no service kind (a village used to run out of the 128 kinds), no indirect draw and no impostor bake. const route = createSolidRoute({ THREE, group, query }); const h = route.take(name, { geometry, material, count, castShadow, receiveShadow }) -> handle | null (null: the service keeps it) handle: the service's own shape: { kind, route: 'meshlet' | 'plain', meshes, count, add(list) -> ids, update(ids, transforms), remove(ids), setAttributes(ids, { tint }), getAttributes(ids), show(on), dispose() } THE ROUTES: 'meshlet' when the geometry has at least `meshletTris` triangles and every instance of it fits the cluster budget, so the budget is instances x clusters (64 triangles each); 'plain' (a standard instanced draw, three's own bound-sphere cull) when the kind is small enough to draw whole (`plainTris` instance-triangles); null otherwise. ?solid=0 (or the setting gl.speed.solid = '0') keeps everything on the service.
export const SOLID = { meshletTris: 1500, sliceTris: 90000, clusterBudget: 60000, kindBudget: 24000, plainTris: 300000, plainKindTris: 120000, cluster: 64, tableMB: 0, rowBytes: 256, capBytes: 0, revealDeadlineMs: 30000, revealRetries: 8, revealRetryMs: 5000 };   /* fix4-budgets: an expired reveal asks again by itself revealRetries times, revealRetryMs apart, then ends 'abandoned' (named) */   /* capBytes 0 = one submit of uploads on the tier (gpu-admit pieceOf); revealDeadlineMs: a reveal with no admitted turn by then ends expired */
/*
 * THE BUDGET IN BYTES, not a fixed count. r187's occlusion table keeps, for every instance, one 4-byte slot per cluster of its geometry's FINEST level, plus the instance's rows
 * (matrix, bounds, level: ~256 B; leaf-backs-estimate.mjs, meshlet-rings.js). A producer that knows where its instances are (a carpet ring by screen size, a far band whose geometry keeps only the coarse
 * levels: userData.clusterLevelsFrom) passes cfg.tableMB, and the route then takes a kind while instances x (finest clusters x 4 + 256) B fits in all; tableMB 0 keeps the counts above.
 */
/* the id of a copy the page budget left out (handle.add past handle.room()); update, pose, remove and setAttributes skip it */
export const NONE = 0xffffffff;
export const solidTableBytes = (finestClusters, instances = 1, rowBytes = SOLID.rowBytes) => Math.max(0, instances) * (Math.max(1, finestClusters) * 4 + rowBytes);
const getStore = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
import { meshletMaterialOk, solidRefusedNode } from '../speed/meshlet-rules.js';
import { kindBusy, kindShown } from '../speed/pool-shrink.js';   /* a meshlet kind nobody draws for a while leaves the pool (parked), back on its next add */
import { meshletTwin } from '../speed/meshlet-convert.js';
import { admitFits, admitTake, admitGive, admitRoom, admitRefused, admitNet, admitOn } from '../speed/meshlet-admit.js';
import { askWork, takeWork, turnWork, retireLater, pieceOf, reportWork } from '../speed/gpu-admit.js';
import { noteCause } from '../speed/gpu-bounds.js';
/*
 * - AN UPLOAD IS ONLY THE ROWS WRITTEN. range() set needsUpdate even when no row was written, and three r187 uploads an attribute with needsUpdate and no update ranges WHOLE: an owed add (no room
 * this frame) sent the kind's whole capacity, uncharged, on exactly the busy frame. Now an empty range flags nothing, and the ranges written before three's next upload are kept as ONE union
 * (they used to be cleared by the next flush in the same frame, so an earlier write could miss its upload). The rows of update, remove, tint and pose are reported to the one ledger (pose as
 * steady work), the owed rows go up on their admitted turn, and a colour attribute made on a drawn mesh is reported;
 * - AN EXPIRED REVEAL HAS AN OWNER: the route asks again by itself (revealRetries, revealRetryMs apart); after the last it ends 'abandoned' (terminal, named once in the console, listed in
 * route.stats().unrevealed with refused ones); an add or handle.retry() starts the series again;
 * - handle.ready(id): the copy is on the card and drawn (its mesh shown, its rows not owed): adoptMeshes keeps a source drawn until then.
 */
/*
 * REPLACEMENTS AND FIRST REVEALS ARE ADMITTED, OLD MESHES RETIRED AFTER. A kind that outgrows its capacity is rebuilt
 * at twice the size; the old and new instance arrays were both in memory and the old one was disposed in the same tick it left the group (a culled draw may still hold its bind group). Now:
 * - the bytes a replacement or a first reveal sends (copies x (matrix 64 B + colour 12 B + per-instance attributes)) are asked of the one admission (gpu-admit.js): when the frame has no room, the
 * new mesh waits hidden and the OLD one keeps drawing until its turn (turnWork), then they swap in one tick; a first reveal waits hidden the same way. Ids never change (picking and the
 * producers' ids hold);
 * - an old mesh leaves the group first and is disposed only after the frames that may still draw it (retireLater);
 * - the instance writes are uploaded as the range of ids written since the last upload (addUpdateRange), not the whole capacity, for every add, update, pose, remove and tint.
 * A SPLIT IS NEVER SPLIT ONLY IN THE LEDGER. three r187 makes a new instance buffer whole (WebGPUAttributeUtils.createAttribute:
 * mappedAtCreation, the whole array copied), so a mesh's first bind is ONE upload of its full capacity that no producer can slice. So:
 * - THE CAPACITY IS BOUNDED BY ONE SUBMIT: a kind never builds a mesh whose full upload (cap x the bytes of one copy) prices over one submit on the tier (gpu-admit pieceOf('bytes'), C.capBytes
 * to override); a growth stops there and add() past it gives NONE (counted in S.capNet, handle.capped, room() says so first). 'split' cannot come back for a replacement, and if it does (the tier
 * fell under it) it is the producer's refusal, never parts charged and the whole uploaded;
 * - a first reveal and a replacement are charged their FULL capacity (what the card receives), not the copies added;
 * - EVERY REVEAL HAS A TERMINAL OUTCOME (handle.reveal: { state: 'waiting' | 'shown' | 'refused' | 'expired' | 'superseded' | 'disposed', why, bytes, retries }): a wait is never a turn (turnWork with
 * force false; an expiry asks again) until C.revealDeadlineMs, then 'expired'; on 'refused' or 'expired' the old mesh keeps drawing (a first reveal stays hidden) and the next add() or
 * handle.retry() asks again; S.revealExpired, S.revealRefused count them;
 * - LATER ADDS ARE ADMITTED BEFORE THEIR ROWS GO UP: the rows of an add that the frame has no room for are written on the CPU only (their GPU rows are still the zero-scale or empty rows they were:
 * nothing shows) and their range is flushed on the admitted turn (S.owedRows, S.addWaits);
 * - handle.meshes holds every staged mesh (newest first, then the one drawing while a replacement waits); the pool parker (pool-shrink kindBusy) is given the drawn ones only;
 * - the per-instance attributes upload as the range written (static usage plus addUpdateRange): DynamicDrawUsage made three rewrite the whole attribute on every render.
 */   /* the page's one budget of copies x clusters */

/*
 * r187's MeshletDrawingPipeline createDrawMaterial CLONES every material, and three's copy() does JSON.parse(JSON.stringify(userData)); a material whose userData holds a live object
 * (disc-anemone.js: userData.disc = the maker, which holds the material; coral-bloom.js: Object values go non-enumerable (still readable, never cloned or stringified): every material a solid route takes.
 */
export function hideLiveUserData(material) { const u = material?.userData; if (!u) return material; for (const k of Object.keys(u)) { const v = u[k]; if (v && typeof v === 'object') Object.defineProperty(u, k, { value: v, enumerable: false, writable: true, configurable: true }); } return material; }
/** why a geometry and material cannot be a solid kind ('' when they can): the hybrid's own rules, so a kind is never taken off the service for nothing */
export function solidWhy(geometry, material, converted = false) {
  if (!geometry?.attributes?.position || !geometry.attributes.normal) return 'geometry';
  if (!material || Array.isArray(material)) return 'material';
  if (material.transparent || material.transmission > 0 || material.alphaHash || (material.alphaToCoverage && !converted) || (material.alphaTest > 0 && !converted) || material.opacity < 1) return 'alpha';   /* converted = a twin (meshlet-convert.js): r187 draws alpha-tested meshes */
  if ((material.side !== 0 && !converted) || (material.vertexColors && !converted) || material.flatShading || material.wireframe || material.displacementMap) return 'side or vertex colours';
  if (material.depthTest === false || material.depthWrite === false || material.colorWrite === false || material.polygonOffset || material.clippingPlanes?.length) return 'state';
  const nk = solidRefusedNode(material); if (nk) return nk;
  return meshletMaterialOk(material) ? '' : 'unsupported';
}
/*
 * is the hybrid drawing path live on this page (speed/meshlet-hybrid.js publishes window.__meshlet)? A kind on the meshlet route drawn WITHOUT the pipeline is a plain
 * InstancedMesh at full detail for every instance (no levels), so a producer that asks for needMeshlet keeps its kinds on the service when the path is off, missing, or fell back
 */
export function meshletFell() { try { const H = globalThis.__meshlet; return !!(H?.fellBack ? H.fellBack() : H?.state?.()?.fellBack); } catch { return false; } }
export function meshletLive() { try { const H = globalThis.__meshlet; if (!H?.state) return false; const s = H.state(); return !!s.on && !s.fellBack; } catch { return false; } }
export function solidOn(query = typeof location !== 'undefined' ? location.search : '', store = getStore()) {
  const q = new URLSearchParams(query).get('solid'); if (q === '0' || q === 'off') return false; if (q === '1' || q === 'on') return true;
  let s = null; try { s = store?.getItem('gl.speed.solid') ?? null; } catch { s = null; } return s !== '0' && s !== 'off';
}

export function createSolidRoute({ THREE, group, query = undefined, store = undefined, cfg = {} }) {
  const C = { convert: (() => { try { return new URLSearchParams(query ?? globalThis.location?.search ?? '').get('solidconvert') === '1'; } catch { return false; } })(), ...SOLID, ...cfg }, on = solidOn(query, store), kinds = new Set();
  const S = { on, kinds: 0, meshletKinds: 0, plainKinds: 0, instances: 0, clusters: 0, tris: 0, bytes: 0, refused: {}, grew: 0 };
  const clustersOf = (tris) => Math.max(1, Math.ceil(tris / C.cluster));
  const white = (m) => { if (!m.instanceColor) { m.setColorAt(0, _c.setRGB(1, 1, 1)); m.instanceColor.array.fill(1); if (m.parent && m.visible) reportWork('solid rows', { who: 'solid colour ' + (m.name || ''), bytes: m.instanceColor.array.byteLength }); } };   /* fix4-budgets: a colour made on a drawn mesh goes up whole at its next draw: reported */
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
  const refuse = (why) => { S.refused[why] = (S.refused[why] ?? 0) + 1; return null; };

  /** the route for a kind of `count` instances: 'meshlet', 'plain' or null */
  function routeFor(geometry, material, count, noMeshlet = false, converted = false) {
    if (!S.on) return refuse('off'); const why = solidWhy(geometry, material, converted); if (why) return refuse(why);
    const tris = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3, cl = clustersOf(tris) * Math.max(1, count);
    const page = admitFits(cl), fits = page && (C.tableMB > 0 ? S.bytes + solidTableBytes(clustersOf(tris), Math.max(1, count), C.rowBytes) <= C.tableMB * 1048576 : cl <= C.kindBudget && S.clusters + cl <= C.clusterBudget);   /* and the page's copies x clusters (meshlet-admit.js) */
    if (!page && !noMeshlet && tris >= C.meshletTris) { S.pageRefused = (S.pageRefused ?? 0) + 1; admitRefused(); }
    if (!noMeshlet && tris >= C.meshletTris && tris <= C.sliceTris * 1.5 && fits) { if (C.needMeshlet && !meshletLive()) return refuse('meshlets off'); return 'meshlet'; }
    if (C.needMeshlet) return refuse(tris < C.meshletTris ? 'small' : 'over the cluster budget');   /* a producer that needs meshlets keeps the service's levels otherwise */
    if (tris * Math.max(1, count) <= C.plainKindTris && S.tris + tris * count <= C.plainTris) return 'plain';
    return refuse(tris > C.sliceTris * 1.5 ? 'too many triangles' : 'over the budget');
  }

  /*
 * instAttrs { name: itemSize } are per-instance attributes on the kind's geometry (a class material's dial row and seed: lmInst, lmWear),
 * grown with the kind and written by handle.setInstance(id, name, values); noMeshlet keeps a kind whose material reads per-object uniforms off the clusters (r187's meshlet batches feed none)
 */
  function take(name, { geometry, material, count = 1, castShadow = true, receiveShadow = true, instAttrs = null, noMeshlet = false, convert: cfgConvert = false, ptMaterial = null } = {}) {
    hideLiveUserData(material);
    /* a kind the solid route refuses only for DoubleSide, vertexColors, alphaToCoverage or alphaTest is taken as its twin (meshlet-convert.js) */
    let converted = false; if ((C.convert || cfgConvert) && solidWhy(geometry, material) !== '') { const tw = meshletTwin(THREE, C.TSL ?? null, geometry, material); if (tw && !solidRefusedNode(tw.material) && !solidWhy(tw.geometry, tw.material, true)) { geometry = tw.geometry; material = tw.material; converted = true; S.converted = (S.converted ?? 0) + 1; } }
    const route = routeFor(geometry, material, count, noMeshlet, converted); if (!route) return null;
    const tris = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3, per = route === 'meshlet' ? clustersOf(tris) : 0;
    const ia = instAttrs ? Object.entries(instAttrs) : [], perCopy = 64 + 12 + ia.reduce((s, [, size]) => s + size * 4, 0);
    const maxCap = () => Math.max(1, Math.floor((C.capBytes > 0 ? C.capBytes : pieceOf('bytes')) / perCopy));   /* one submit's upload of one copy's matrix, colour and attributes, on this tier */
    let shown = true, vis = true, dead = false, cap = Math.min(maxCap(), Math.max(8, 1 << Math.ceil(Math.log2(Math.max(1, count))))), hi = 0, live = 0, mesh = null, drawing = null; const free = [], tints = new Map(), meshes = [], parkList = [];
    /*
 * A REPLACEMENT'S INSTANCE ATTRIBUTES ARE STAGED. The geometry is shared with the mesh that is drawing, so a grown attribute set on it would reach the
 * card before the replacement's turn: it waits in `staged` (writes go to both) and is set on the geometry in the swap
 */
    const staged = new Map();
    const sizeAttrs = (stage) => { for (const [nm, size] of ia) { const old = staged.get(nm) ?? geometry.attributes[nm]; if (old?.isInstancedBufferAttribute && old.count >= cap) continue; const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size); if (old?.isInstancedBufferAttribute) a.array.set(old.array.subarray(0, Math.min(old.array.length, a.array.length))); if (stage) staged.set(nm, a); else geometry.setAttribute(nm, a); } };   /* fix3-budgets: static usage (written by range in setInstance), never DynamicDraw (a whole rewrite every render) */
    const build = (old) => {
      sizeAttrs(!!old);
      const m = new THREE.InstancedMesh(geometry, material, cap); m.name = 'solid.' + name; m.castShadow = castShadow; m.receiveShadow = receiveShadow; m.userData.noPick = true; m.userData.solid = route; if (ptMaterial) m.userData.ptMaterial = ptMaterial;   /* what the path tracer takes for this kind (pathtrace/bvh.js) */
      if (route === 'meshlet') m.userData.meshlet = true; else { m.frustumCulled = true; if (noMeshlet) m.userData.meshlet = false; }
      if (old) { m.name = old.name; Object.assign(m.userData, old.userData); m.visible = vis;   /* a grown kind keeps its taker's name, tags and shown state (a grove crown's ninth tree lost its name and drew before its clusters); the HANDLE's shown state, never the old mesh's (a reveal wait may hold it hidden) */ m.instanceMatrix.array.set(old.instanceMatrix.array.subarray(0, hi * 16)); if (old.instanceColor) { white(m); m.instanceColor.array.set(old.instanceColor.array.subarray(0, hi * 3)); } }
      if (m.userData.cullCap) m.userData.cullCap = Math.max(m.userData.cullCap, hi);   /* a reserved kind grown past its reserve: the culling holds its batch at the new size (culling-cap.js capFloorOf) */
      m.count = hi; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; return m;
    };
    mesh = drawing = build(null); meshes.push(mesh); parkList.push(mesh); group.add(mesh); let firstShown = false;
    /* every staged mesh in handle.meshes (newest first), the drawn ones (not waiting) in the parker's list; both arrays kept in place (pool-shrink holds the reference) */
    const syncMeshes = () => { meshes.length = 0; meshes.push(mesh); if (drawing && drawing !== mesh) meshes.push(drawing); parkList.length = 0; for (const m of meshes) if (m === drawing && !waiting.has(m)) parkList.push(m); };
    /* 811 copies hit the net): the copies a take was admitted for are RESERVED in the page ledger at once, so other woods cannot spend that room before this kind's own add */
    let reserved = route === 'meshlet' && admitOn() ? Math.max(0, count) : 0; if (reserved) admitTake(reserved * per);
    const account = (d) => { S.instances += d; if (route === 'meshlet') { S.clusters += d * per; S.bytes += Math.sign(d) * solidTableBytes(per, Math.abs(d), C.rowBytes); if (d > 0) { const r = Math.min(d, reserved); reserved -= r; admitTake((d - r) * per); } else admitGive(-d * per); } else S.tris += d * tris; };
    /*
 * ROOM, the copies this kind may still add on the meshlet path: its kind budget, its route's and the page's copies x clusters (meshlet-admit.js). A producer asks
 * BEFORE it adds (the grove's joins, a carpet ring): what does not fit stays on its old drawing (cards). add() past it is the net: those copies get the id NONE and are left out (counted, named once)
 */
    const capRoom = () => Math.max(0, maxCap() - hi + free.length);   /* fix3-budgets: copies the bounded capacity still takes */
    const room = () => { if (route !== 'meshlet') return capRoom(); if (meshletFell()) return 0;   /* after the hybrid fell back no near copy is let on (the producer keeps cards); the copies already there are left out of the plain path (meshlet-hybrid.js fall) */ const p = Math.max(1, per), byKind = C.tableMB > 0 ? Infinity : (C.kindBudget - live * p) / p, byRoute = C.tableMB > 0 ? (C.tableMB * 1048576 - S.bytes) / solidTableBytes(p, 1, C.rowBytes) : (C.clusterBudget - S.clusters) / p; return Math.max(0, Math.floor(Math.min(byKind, byRoute, reserved + admitRoom() / p, capRoom()))); };
    /* the meshes a write reaches: the newest (the write target) and, while a replacement waits its turn, the one drawing (for the ids it holds), so the drawing copies never go stale */
    const capOf = (m) => m.instanceMatrix.array.length / 16;
    const targets = (i) => (drawing && drawing !== mesh && i < capOf(drawing) ? [mesh, drawing] : [mesh]);
    const write = (i, t, stride8, j, r = M) => {
      let x, y, z, s, qx, qy, qz, qw, sy = 1;
      if (stride8) { const o = j * 8; x = t[o]; y = t[o + 1]; z = t[o + 2]; s = t[o + 3]; qx = t[o + 4]; qy = t[o + 5]; qz = t[o + 6]; qw = t[o + 7]; }
      else { ({ x = 0, y = 0, z = 0 } = t); s = t.scale ?? t.pscale ?? 1; if (t.q ?? t.orient) [qx, qy, qz, qw] = t.q ?? t.orient; else { _q.setFromEuler(_e.set(t.pitch || 0, t.yaw || 0, t.roll || 0)); ({ x: qx, y: qy, z: qz, w: qw } = _q); } sy = t.stretchY > 0 ? Math.max(0.5, Math.min(2, t.stretchY)) : 1; }   /* stretchY: a copy's height stretch, as the LOD service's */
      _m.compose(_p.set(x, y, z), _q.set(qx, qy, qz, qw), _s.set(s, s * sy, s)); for (const m of targets(i)) m.setMatrixAt(i, _m); dirty(i, r);
    };
    const tint = (i, r, g, b) => { for (const m of targets(i)) { white(m); m.setColorAt(i, _c.setRGB(r, g, b)); } };
    /* the ids written since the last upload: one range a frame (matrices 16 floats, colours 3), on every mesh a write reached (the drawing one clipped to its capacity) */
    const M = { lo: Infinity, hi: -1, placed: false }, K = { lo: Infinity, hi: -1 }, O = { lo: Infinity, hi: -1, waiting: false }, dirty = (i, r = M, sway = false) => { if (i < r.lo) r.lo = i; if (i > r.hi) r.hi = i; if (!sway) r.placed = true; };   /* placed: a row of this range was put somewhere, not only leaned by the wind */   /* O: the rows of adds not yet admitted (fix3-budgets) */
    /* C-N1: nothing written, nothing flagged (needsUpdate with no range is a WHOLE upload in three r187); the rows written before three's next upload are one union range (three clears the ranges after it uploads) */
    const UR = new WeakMap();
    const range = (a, items, r) => { if (!a || !(r.hi >= r.lo)) return 0; const n = a.array ? a.array.length / items : Infinity; if (r.lo > n - 1) return 0; const lo = r.lo, hi = Math.min(r.hi, n - 1);
      if (typeof a.addUpdateRange === 'function') { let u = UR.get(a); if (!u || !(a.updateRanges?.length > 0)) { u = { lo, hi }; UR.set(a, u); } else { u.lo = Math.min(u.lo, lo); u.hi = Math.max(u.hi, hi); } a.clearUpdateRanges?.(); a.addUpdateRange(u.lo * items, (u.hi - u.lo + 1) * items); }
      a.needsUpdate = true; return (hi - lo + 1) * items * 4; };
    const flushRange = (pick, items, r) => { let b = 0; for (const m of (drawing && drawing !== mesh ? [mesh, drawing] : [mesh])) b += range(pick(m), items, r); r.lo = Infinity; r.hi = -1; r.placed = false; return b; };
    const charge = (bytes, steady = false) => { if (bytes > 0) reportWork(steady ? 'solid pose' : 'solid rows', { who: 'solid ' + name, bytes, steady }); };
    const instBytes = (n) => n * (64 + (mesh?.instanceColor ? 12 : 0) + ia.reduce((s, [, size]) => s + size * 4, 0));
    const capOfMesh = (m) => (m ? capOf(m) : cap);
    /*
 * THE WANTED VISIBILITY LIVES ON THE HANDLE (vis), not on a mesh; show() sets vis and the mesh that is drawing takes it at once, a waiting one on its turn.
 * EVERY GENERATION IS TRACKED, AND A REPLACEMENT REACHES THE CARD ONLY AFTER ITS ADMITTED TURN:
 * - `drawing` is the one mesh in the group; `mesh` (meshes[0]) the newest. A replacement waits OUTSIDE the group (three makes no buffer or pipeline for an object no scene holds) with its
 * staged instance attributes, while the drawing mesh keeps drawing and takes every write to the ids it holds;
 * - a replacement superseded before its turn never reached the card: it is freed at once (gen counts the generations; a stale turn shows nothing);
 * - its turn is honoured as the ledger says: 'now' swaps; 'split' takes each further part on its own admitted turn, then swaps; a wait past the ledger's limit (expired) is not a turn: it asks
 * again; a REFUSAL is terminal: never shown, the old mesh keeps drawing, counted (revealRefused, handle.refused);
 * - the swap adds the replacement and takes the old one out in the same tick; the old one is retired on the page's frames after that (retireLater), never by a wall timer.
 */
    const waiting = new Set(); let gen = 0; const inGroup = (m) => (group.children ? group.children.includes(m) : m.parent === group);
    const parkedNow = () => route === 'meshlet' && !kindShown(geometry, handle, shown);
    const sync = (m) => { if (m && !waiting.has(m) && !parkedNow()) vis = m.visible; };   /* a producer's hand hide (mesh.visible = false) is read back from a mesh we do not hold */
    const applyVis = (m) => { if (!dead && drawing === m && !waiting.has(m) && !parkedNow()) m.visible = vis; };
    const swap = (m) => {
      if (dead || m !== mesh) return false; waiting.delete(m);
      if (m !== drawing) { for (const [nm, a] of staged) geometry.setAttribute(nm, a); staged.clear(); const old = drawing; drawing = m; group.add(m); if (old) { group.remove(old); S.retiredMeshes = (S.retiredMeshes ?? 0) + 1; retireLater(() => old.dispose?.()); } }
      if (m === drawing && !inGroup(m)) group.add(m);   /* a first reveal joins on its turn */
      syncMeshes(); applyVis(m); return true;
    };
    /** a first reveal or a replacement: shown now when the frame has room, else it waits (hidden, or outside the group) until an admitted turn. Every call ends in ONE terminal state (handle.reveal) */
    const tnow = () => globalThis.performance?.now?.() ?? Date.now();
    const admitShow = (m, bytes, auto = 0) => {
      const g0 = ++gen, w = { who: 'solid ' + name, bytes }, R = { gen: g0, state: 'waiting', why: '', bytes, retries: 0, auto }, t0 = tnow(); handle.reveal = R;
      const stale = () => dead || g0 !== gen || m !== mesh;
      const end = (state, why = '') => { if (R.state !== 'waiting') return; R.state = state; R.why = why; R.ms = Math.round(tnow() - t0); if (state === 'shown') { waiting.delete(m); handle.refused = null; } else if (state === 'refused' || state === 'expired') handle.refused = why || state; syncMeshes();
        if (state === 'refused') { R.final = true; noteCause('solid reveal ' + name, 'refused: ' + (why || 'refused') + '; the kind stays as it was (a first reveal stays hidden)'); }
        if (state === 'expired') {   /* C-N3: the owner of an expired reveal is the route: it asks again on a slow timer, then ends abandoned */
          if (auto < C.revealRetries) { S.revealAutoRetries = (S.revealAutoRetries ?? 0) + 1; const t = setTimeout(() => { if (!dead && handle.reveal === R && R.state === 'expired' && waiting.has(mesh)) admitShow(mesh, instBytes(capOfMesh(mesh)), auto + 1); }, C.revealRetryMs); t?.unref?.(); }
          else { R.state = 'abandoned'; R.final = true; S.revealAbandoned = (S.revealAbandoned ?? 0) + 1; noteCause('solid reveal ' + name, 'no admitted turn after ' + (auto + 1) + ' tries: the kind stays as it was (a first reveal stays hidden); the next add asks again'); } } };
      /* a split or a refusal: one indivisible upload the frame cannot take; the old mesh keeps drawing (a first reveal stays hidden), never parts charged and the whole sent */
      const refuse = (r) => { S.revealRefused = (S.revealRefused ?? 0) + 1; if (r?.verdict === 'split') S.revealSplitRefused = (S.revealSplitRefused ?? 0) + 1; end('refused', r?.verdict === 'split' ? 'one upload of ' + Math.round(r.ms) + ' ms is over one submit; three uploads a new instance buffer whole' : r?.why || 'refused'); };
      const v = askWork(w); if (v.verdict === 'now') { takeWork(w); swap(m); end('shown'); return; }
      waiting.add(m); if (m === drawing) { m.visible = false; if (inGroup(m)) group.remove(m); } S.revealWaits = (S.revealWaits ?? 0) + 1; syncMeshes();   /* fix4-budgets: a waiting first reveal waits OUTSIDE the group like a replacement: a caller that sets mesh.visible (adoptMeshes' sync) cannot draw it before its turn */
      if (v.verdict === 'refuse' || v.verdict === 'split') { refuse(v); return; }
      const turn = () => {
        if (stale()) { end(dead ? 'disposed' : 'superseded'); return; }
        turnWork(w, { force: false }).then((r) => {
          if (stale()) { end(dead ? 'disposed' : 'superseded'); return; }
          if (r?.verdict === 'refuse' || r?.verdict === 'split') { refuse(r); return; }   /* terminal: never shown after a refusal */
          if (r?.expired || r?.verdict === 'wait') {   /* a wait is not a turn: ask again, until the deadline (terminal, the old mesh kept) */
            R.retries++; S.revealRetries = (S.revealRetries ?? 0) + 1;
            if (tnow() - t0 >= C.revealDeadlineMs) { S.revealExpired = (S.revealExpired ?? 0) + 1; end('expired', 'no admitted turn in ' + C.revealDeadlineMs + ' ms; the next add or handle.retry() asks again'); return; }
            setTimeout(turn, 0); return;
          }
          if (r?.verdict !== 'now') { refuse(r); return; }
          swap(m); end('shown');
        }, (e) => { end('refused', 'admission threw: ' + String(e?.message ?? e).slice(0, 80)); });
      };
      turn();
    };
    /* the rows of adds the frame had no room for: flushed on their own admitted turn (never shown unpaid; a dispose ends the wait) */
    const flushOwed = () => { if (O.hi < O.lo) return; dirty(O.lo); dirty(O.hi); dirty(O.lo, K); dirty(O.hi, K); O.lo = Infinity; O.hi = -1; S.owedRows = 0; touched(); };
    /*
 * fix3-integrate: every answer of the turn is read. A split (the owed rows are over one submit: a tier stepped down, or many adds owed) used to ask again at once for ever with the same rows,
 * a spin that never sent them; now the rows go up in parts of rows/parts, each on its own admitted turn. A refusal (or a split of one row) ends the wait, named (S.addRefused, S.addWhy): the rows stay
 * owed and the next add asks again. Only an expired wait asks again by itself (the turn already waited its frames)
 */
    const flushPart = (n) => { const a = O.lo, b = Math.min(O.hi, a + n - 1); dirty(a); dirty(b); dirty(a, K); dirty(b, K); O.lo = b + 1; if (O.hi < O.lo) { O.lo = Infinity; O.hi = -1; } S.owedRows = O.hi >= O.lo ? O.hi - O.lo + 1 : 0; touched(); };
    const owe = () => {
      if (O.waiting || O.hi < O.lo) return; O.waiting = true; O.part = 0;
      const go = () => { if (dead || O.hi < O.lo) { O.waiting = false; return; } const left = O.hi - O.lo + 1, n = O.part > 0 ? Math.min(O.part, left) : left, w = { who: 'solid add ' + name, bytes: instBytes(n) };
        turnWork(w, { force: false }).then((r) => { if (dead) { O.waiting = false; return; } const v = r?.verdict;
          if (v === 'now') { if (n >= left) { O.waiting = false; O.part = 0; flushOwed(); return; } flushPart(n); setTimeout(go, 0); return; }
          if (v === 'split' && n > 1) { O.part = Math.max(1, Math.ceil(n / Math.max(2, r.parts | 0))); S.addSplits = (S.addSplits ?? 0) + 1; setTimeout(go, 0); return; }
          if (v === 'refuse' || v === 'split' || !r?.expired) { O.waiting = false; O.part = 0; S.addRefused = (S.addRefused ?? 0) + 1; S.addWhy = String(r?.why || v || 'no answer').slice(0, 120); return; }
          S.addWaits = (S.addWaits ?? 0) + 1; setTimeout(go, 0); }, () => { O.waiting = false; }); };
      go();
    };
    const touched = (flush = true) => { let b = 0; if (mesh.instanceColor) { if (M.hi >= M.lo) { dirty(M.lo, K); dirty(M.hi, K); } b += flushRange((m) => m.instanceColor, 3, K); } if (flush) b += flushRange((m) => m.instanceMatrix, 16, M); mesh.count = hi; if (drawing !== mesh) drawing.count = Math.min(hi, capOf(drawing)); for (const m of new Set([mesh, drawing])) { try { m.computeBoundingSphere(); if (m.boundingSphere) m.boundingSphere.radius *= 1.06; } catch { /* empty */ } } return b; };
    const grow = (need) => { if (need <= cap) return true; const top = maxCap(); if (need > top) return false; while (cap < need) cap = Math.min(cap * 2, top); const prev = mesh; sync(drawing); mesh = build(prev); S.grew++; dirty(0); dirty(Math.max(0, hi - 1));
      if (prev !== drawing) { waiting.delete(prev); prev.dispose?.(); S.supersededFreed = (S.supersededFreed ?? 0) + 1; }   /* a replacement superseded before its turn never reached the card: freed now */
      syncMeshes(); admitShow(mesh, instBytes(cap)); return true; };   /* charged its whole capacity: what three uploads at its first bind */
    /* the range of one per-instance attribute written since three last uploaded it (three clears updateRanges after the upload: an empty list starts a new range) */
    const AR = new WeakMap(), attrRange = (a, id) => { let r = AR.get(a); if (!r || !(a.updateRanges?.length > 0)) { r = { lo: id, hi: id }; AR.set(a, r); } else { if (id < r.lo) r.lo = id; if (id > r.hi) r.hi = id; }
      if (typeof a.addUpdateRange === 'function') { a.clearUpdateRanges?.(); a.addUpdateRange(r.lo * a.itemSize, (r.hi - r.lo + 1) * a.itemSize); } a.needsUpdate = true; charge(a.itemSize * 4); };   /* fix4-budgets: one row, reported */
    const handle = {
      kind: name, route, index: -1, meshes, get count() { return live; }, room, perCopy: per, refused: null, reveal: null, capped: false,
      /** ask again for a reveal that ended 'refused' or 'expired' (the old mesh kept drawing meanwhile); true when a new ask started */
      retry() { const st = handle.reveal?.state; if (dead || !(st === 'refused' || st === 'expired' || st === 'abandoned') || !waiting.has(mesh)) return false; admitShow(mesh, instBytes(capOfMesh(mesh))); return true; },
      /* fix4-budgets: copy id is on the card and drawn: its mesh is shown (not waiting), the drawing mesh holds it, its rows are not owed */
      ready(id) { if (dead || id == null || id === NONE || !drawing || waiting.has(drawing) || id >= hi || id >= capOf(drawing)) return false; return !(O.hi >= O.lo && id >= O.lo && id <= O.hi); },
      /** the service handle's shape (fix4-stage1's adoptMeshes reads it): 'yes' (ready), 'no' (NONE, disposed, or the first reveal ended for good: refused or abandoned), 'wait' otherwise */
      drawable(id) { if (dead || id == null || id === NONE) return 'no'; if (handle.ready(id)) return 'yes'; const st = handle.reveal?.state; if (waiting.has(drawing) && (st === 'refused' || st === 'abandoned')) return 'no'; return 'wait'; },
      add(list) {
        const stride8 = ArrayBuffer.isView(list), n = stride8 ? list.length / 8 : list.length, ids = new Uint32Array(n); let k = route === 'meshlet' && admitOn() ? Math.min(n, room()) : n;
        if (k < n) { ids.fill(NONE, k); S.netCopies = (S.netCopies ?? 0) + (n - k); admitNet(n - k, name); }
        if (k < n && capRoom() <= k) handle.capped = true;   /* room() stopped at the capacity line */
        const kc = Math.min(k, capRoom()); if (kc < k) { ids.fill(NONE, kc, k); S.capNet = (S.capNet ?? 0) + (k - kc); handle.capped = true; k = kc; }   /* fix3-budgets: past one submit's capacity */
        const cap0 = cap, firstAdd = !firstShown && k > 0;
        for (let j = 0; j < k; j++) { const f = free.pop(); const i = f ?? hi++; if (i >= cap) grow(i + 1); ids[j] = i; }
        /* the rows the drawing mesh will upload by range: admitted now, or owed (written on the CPU, flushed on their turn). A first reveal or a replacement uploads them with its whole capacity */
        const grew = cap !== cap0, w = { who: 'solid ' + name, bytes: instBytes(k) }, pay = k > 0 && !firstAdd && !grew ? askWork(w) : null, owed = pay && pay.verdict !== 'now';
        if (pay && !owed) takeWork(w);
        for (let j = 0; j < k; j++) { write(ids[j], stride8 ? list : list[j], stride8, j, owed ? O : M);   /* an object list passed the whole array as one placement, so every tree added by object (whole-woods crowns and bark, recipe members) stood at (0, 0, 0), scale 1 */ const tn = !stride8 && list[j].tint; if (tn) { tint(ids[j], tn[0] ?? tn.r ?? 1, tn[1] ?? tn.g ?? 1, tn[2] ?? tn.b ?? 1); tints.set(ids[j], tn); } }
        live += k; account(k); touched(); if (route === 'meshlet' && k > 0) kindBusy(geometry, handle, true, parkList, shown);
        if (owed) { S.owedRows = Math.max(0, O.hi - O.lo + 1); owe(); }
        if (firstAdd) { firstShown = true; sync(mesh); admitShow(mesh, instBytes(capOf(mesh))); }   /* the first reveal: charged the whole capacity its first bind uploads (carpets-3) */
        else if (k > 0 && (handle.reveal?.state === 'expired' || handle.reveal?.state === 'abandoned')) handle.retry();   /* an expired (or abandoned) reveal asks again on the next add */
        return ids;
      },
      /*
 * the capacity made NOW, to n copies (a power of two, at most one submit's): a producer that knows its most copies at its open (the carpet cells' variants) grows
 * once behind the loading screen, never by doubling from 8 in flight -> the capacity
 */
      /*
 * the meshes are TAGGED with it (userData.cullCap): r187's meshlet batch of this kind is made at the capacity from the open and the culling sized for it
 * (culling-cap.js capFloorOf), never grown with the copies in flight (lod-solid's high-water id is the mesh's count and never falls)
 */
      reserve(n) { if (dead) return cap; if (n > cap) grow(Math.min(maxCap(), Math.ceil(n / 8) * 8)); if (route === 'meshlet') for (const m of meshes) m.userData.cullCap = Math.min(cap, Math.max(m.userData.cullCap || 0, n | 0, hi)); return cap; },   /* the copies asked for */
      update(ids, transforms) { const stride8 = ArrayBuffer.isView(transforms); ids.forEach((id, j) => { if (id !== NONE) write(id, stride8 ? transforms : transforms[j], stride8, j); }); charge(touched()); },   /* fix4-budgets: the rows written, reported */
      /*
 * a whole matrix per frame for one instance (the lean and the bend), then posed() once: the version bumps, no bounds pass
 * (the meshlet pipeline re-bounds each changed instance itself; three's own sphere was padded at add for the few centimetres a tree leans)
 */
      pose(id, m4, sway = false) {   /* sway: only the wind says so (fields/wind.js): a write without it is a placement and redraws its shadows */ if (id < hi && free.indexOf(id) < 0) { for (const m of targets(id)) m.setMatrixAt(id, m4); dirty(id, M, sway); } },
      /*
 * THE WIND'S WRITES ARE COUNTED APART (instanceMatrix.swayVersion: how many of its versions only leaned copies in place), so the
 * shadow cache sees a swaying caster, not a new one: every write read as a changed caster and redrew every cascade it stands in, the far ones too, for as long as the wind blew
 */
      posed() { const ms = M.placed ? null : [...new Set([mesh, drawing])].map((m) => m?.instanceMatrix).filter(Boolean).map((a) => [a, a.version]); charge(flushRange((m) => m.instanceMatrix, 16, M), true); if (ms) for (const [a, v] of ms) a.swayVersion = (a.swayVersion ?? 0) + (a.version - v); },
      remove(ids) { const z = new THREE.Matrix4().makeScale(0, 0, 0); let r = 0; for (const id of ids) { if (id === NONE) continue; for (const m of targets(id)) m.setMatrixAt(id, z); dirty(id); free.push(id); tints.delete(id); r++; } live -= r; account(-r); charge(touched()); if (route === 'meshlet' && live <= 0) kindBusy(geometry, handle, false, parkList, shown); },
      setAttributes(ids, values) {
        const many = Array.isArray(values); ids.forEach((id, j) => { const a = many ? values[j] : values; if (id !== NONE && a?.tint) { tint(id, a.tint[0], a.tint[1], a.tint[2]); tints.set(id, a.tint); dirty(id, K); } });
        if (mesh.instanceColor) charge(flushRange((m) => m.instanceColor, 3, K));
      },
      setInstance(id, nm, values) { for (const a of [geometry.attributes[nm], staged.get(nm)]) { if (!a || id >= a.count) continue; a.array.set(values, id * a.itemSize); attrRange(a, id); } },   /* the drawing attribute and the staged one, uploaded by range */
      getAttributes(ids) { return Array.from(ids, (id) => ({ tint: tints.get(id) ?? [1, 1, 1], seed: 0, age: 0, attention: 0, wetness: 0, snow: 0, moss: 0 })); },
      show(on2) { shown = vis = !!on2; if (route !== 'meshlet' || kindShown(geometry, handle, shown)) for (const m of new Set([drawing, ...meshes])) if (m && !waiting.has(m)) m.visible = shown; },   /* the drawing mesh now, a waiting one on its turn (audit-review 1) */
      dispose() { if (route === 'meshlet') kindBusy(geometry, handle, false, [], shown); account(-live); live = 0; if (reserved) { admitGive(reserved * per); reserved = 0; } dead = true; gen++; if (handle.reveal?.state === 'waiting') { handle.reveal.state = 'disposed'; } waiting.clear(); staged.clear(); O.lo = Infinity; O.hi = -1;
        if (mesh !== drawing) mesh.dispose?.(); if (drawing) { const d = drawing; group.remove(d); retireLater(() => d.dispose?.()); }   /* detached now, disposed after its frames; a replacement that never reached the card freed now */
        kinds.delete(handle); S.kinds = kinds.size; if (route === 'meshlet') S.meshletKinds--; else S.plainKinds--; },
    };
    kinds.add(handle); S.kinds = kinds.size; if (route === 'meshlet') S.meshletKinds++; else S.plainKinds++;
    return handle;
  }
  /* fix4-budgets: the kinds whose reveal ended without showing (refused, expired, abandoned) and the kinds past their capacity line: nothing hidden goes untold */
  const unrevealed = () => [...kinds].filter((h) => h.reveal && h.reveal.state !== 'shown' && h.reveal.state !== 'waiting' && h.reveal.state !== 'superseded').map((h) => ({ kind: h.kind, state: h.reveal.state, why: h.reveal.why, tries: (h.reveal.auto ?? 0) + 1, final: !!h.reveal.final }));
  const cappedKinds = () => [...kinds].filter((h) => h.capped).map((h) => h.kind);
  return { take, stats: () => ({ ...S, refused: { ...S.refused }, unrevealed: unrevealed(), capped: cappedKinds() }), unrevealed, config: C, routeFor, dispose() { for (const h of [...kinds]) h.dispose(); } };
}
