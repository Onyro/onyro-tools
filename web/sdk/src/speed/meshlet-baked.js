// meshlet-baked.js: CARPET AND FOREST CORAL TREES AS WHOLE BAKED TREES ON MESHLETS. Why: dendrite-twigs.js bakeChunks), 8.59 ms with the wind's L1 lean. The carpet maker's lilac wood put only the bodies on meshlets and kept the cards on the LOD service: 27.6 to 30.4 ms against 18.2. So a kind here is the WHOLE tree: the bundle worker bakes the member's own knobs with crownMode 'baked' (clusterDensity, bakeChunk triangles a chunk so each chunk clusters in its own main-thread task), every chunk is one solid kind on its own solid route (lod-solid.js, its own cluster budget: the pipeline keeps cluster slots per instance), one InstancedMesh per chunk and look, tagged for the hybrid as a plant batch (meshlet-hybrid.js: a full queue from the first frame, so nothing drops in a fast zoom), hidden until its clusters exist (a 2 M-triangle tree drawn the plain way 300 times is 600 M triangles), and the one wind leans it as a whole (createSwayRig, every chunk sector 4: the L1 lean, never split, which copied the 5 to 7 M-triangle mesh twice in the probe). One geometry per knob set is shared by every look: the hybrid clusters it once. const B = await bakedTreeKind({ THREE, lod, knobs, look, material, name, buildBundle, coralGeometry, joinParts, wind, still, castShadow }) -> { H0, parts, rig, handles } | null (null: keep the old path) bakedOn() -> ?coralsolid=1 (or gl.speed.coralsolid = '1') and not ?coralbaked=0; knobs: ?coraldensity (clusters per tip, default 1: tips only), ?coralchunk, ?meshletlods (3 = Moss's cap)
import { createSolidRoute } from '../recipes/lod-solid.js';
import { createSwayRig } from '../fields/wind.js';
import { FAMILIES } from './meshlet-family.js';

/*
 * clusterBudget (6e7) and kindBudget (3e7) are copies x clusters a ROUTE may hold; they had no measured reason and were asked only by a kind's first world (the grove's joins never asked).
 * The real number is the page's one budget over every route (meshlet-admit.js admitBudget: 26.7 M on a large card, 10.7 M medium, 4 M small, held under 85 % of the binding); these stay as the ceiling of ?meshletadmit=0
 */
export const BAKED = { density: 1, chunk: 80000, whole: 1e8, keyTag: 'k1', wholeSlice: 2e7, count: 256, far: 35, farShare: 0.12, farT: 0.03, farBody: 3000, clusterBudget: 6e7, kindBudget: 3e7, checkMs: 200 };
const qOf = (k) => { try { return new URLSearchParams(globalThis.location?.search ?? '').get(k) ?? globalThis.localStorage?.getItem('gl.speed.' + k) ?? null; } catch { return null; } };
/*
 * a heavy kind (knobs crownMode 'baked': the playground's Baked clusters, 0.6 to 3 M triangles a tree) takes this route BY DEFAULT in every scene whose meshlet hybrid is on; light kinds
 * stay on the LOD service unless ?coralsolid=1. ?coralsolid=0 (or ?coralbaked=0, ?meshlet=0) is the off switch. A baked crown that is drawn plain is cut by plainCap
 */
export const bakedOn = (knobs = null) => { const c = qOf('coralsolid'); if (c === '0' || qOf('coralbaked') === '0') return false; if (c === '1') return true; return knobs?.crownMode === 'baked' && knobs?.canopy === 'cards' && qOf('meshlet') !== '0' && qOf('meshlet') !== 'off'; };
export const PLAIN_CAP = 400000, PLAIN_MID = 80000, PLAIN_COARSE = 20000;
/** the knobs of a baked crown that will be drawn the plain way (no meshlets: the device, ?meshlet=0, a fallback): bakeTarget at most PLAIN_CAP (or the level's own share), so one tree is never millions of triangles with its shadow; other kinds as they are */
export const plainCap = (knobs, cap = PLAIN_CAP) => (knobs?.crownMode === 'baked' ? { ...knobs, bakeChunk: 1e8, bakeTarget: Math.min(+knobs.bakeTarget > 0 ? +knobs.bakeTarget : Infinity, cap) } : knobs);   /* one chunk: the plain path draws the first chunk only */
let HYB_NO = false;
/** waits (up to ms) for the meshlet hybrid to be installed and on, so a tree built while the page is still starting is not sent down the plain path; false at once for ?meshlet=0 or a fallback, and after one timeout */
export async function hybridReady(ms = 5000) {
  if (HYB_NO || qOf('meshlet') === '0' || qOf('meshlet') === 'off') return false; const t0 = Date.now(); try { hybrid()?.want?.(); } catch { /* an older hybrid */ }   /* install the pipeline while the tree bakes */
  for (;;) { if (live()) return true; const s = hybrid()?.state?.(); if (s?.fellBack) return false; if (Date.now() - t0 > ms) { HYB_NO = true; return false; } await new Promise((r) => setTimeout(r, 100)); }
}
const ROUTES = new WeakMap(), KINDS = new Set(), ALL = new Set(), GEOS = new Map(), WATCH = new Set();
const hybrid = () => globalThis.__meshlet ?? null;
/*
 * with the cluster worker (meshlet-worker.js) a whole tree is ONE mesh a variant (the probe's way: 2 objects, not 35 chunks; the maker went from 36 to 59.5 fps); the chunks were only there so each
 * one clustered in its own main-thread task. The worker clusters in the background and the file (meshlet-cache.js) is kept, so the next open takes the clusters ready. ?coralwhole=0 and ?coralchunk=N keep the chunks; a member's bakedChunk is the
 * size it asks for when there is no worker
 */
const wholeOn = () => qOf('coralwhole') !== '0' && qOf('coralchunk') == null && !!hybrid()?.workerOk?.();
const live = () => { try { const s = hybrid()?.state?.(); return !!s?.on && !s.fellBack; } catch { return false; } };

export const bakedRoute = (THREE, lod) => routeOf(THREE, lod);   /* the grove's baked crown takes the same route (its own budgets, whole slices) */
/** a service's route for baked trees: its own budgets, its group inside the service's (hidden with it) */
function routeOf(THREE, lod) {
  let r = ROUTES.get(lod); if (r) return r;
  const group = new THREE.Group(); group.name = 'meshlet-baked-trees'; (lod.group ?? lod.solidGroup)?.add?.(group);
  r = createSolidRoute({ THREE, group, cfg: { needMeshlet: true, meshletTris: 64, clusterBudget: BAKED.clusterBudget, kindBudget: BAKED.kindBudget, sliceTris: wholeOn() ? BAKED.wholeSlice : 400000 } }); ROUTES.set(lod, r); ALL.add(r); return r;   /* meshletTris 64 (one cluster): the small jungle members (bromeliad, bird's nest fern, air plant: 6 of 62 on amazon-test) were refused 'small' and stayed on the service */
}
/** the baked chunks of one knob set (one build, one set of geometries for every look) */
function geosOf(THREE, knobs, { buildBundle, coralGeometry, joinParts }) {
  const key = JSON.stringify(knobs); if (GEOS.has(key)) return GEOS.get(key);
  const p = (async () => {
    const r = await buildBundle(knobs), parts = [joinParts([r.M.field, r.M.tubes]), ...(r.M.extra ?? [])].filter((m) => m?.idx?.length);
    /* a variant whose knobs differ only in what the shape ignores bakes the same triangles; the first geometry of that content serves them all (meshlet-family.js: one cluster set, one batch) */
    const geos = parts.map((m, i) => { const g = coralGeometry(THREE, m, true); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.clusterKey = `baked|${key}|${i}|${BAKED.keyTag}`; if (qOf('coralfamily') === '0') return g; const c = FAMILIES.canon(g); if (c !== g) g.dispose?.(); return c; });   /* the cluster file's key (meshlet-cache.js): the knobs with the seed, the part, the tag */
    const bb = new THREE.Box3(); for (const g of geos) bb.union(g.boundingBox);
    return { geos, H0: bb.max.y - Math.min(0, bb.min.y), tris: geos.reduce((a, g) => a + g.index.count / 3, 0), tips: r.M.tips ?? 0, bakeMs: r.M.bakeMs ?? 0 };
  })(); GEOS.set(key, p); p.catch(() => GEOS.delete(key)); return p;
}
/*
 * a baked tree is scaled by the card tree's box (field, tubes and cards: the tree it replaces, as meshlet-forest.js and the probe do), not by the baked tree's own box,
 * which holds the twig clusters beyond the cards and read about 13 % taller than the size the member asks for; ?coralref=0 keeps the baked box
 */
const REFS = new Map();
function refH0(THREE, knobs, { buildBundle, coralGeometry, joinParts }) {
  const key = JSON.stringify(knobs); if (REFS.has(key)) return REFS.get(key);
  const p = (async () => { const r = await buildBundle(knobs), g = coralGeometry(THREE, joinParts([r.M.field, r.M.tubes]), false); g.computeBoundingBox(); const bb = g.boundingBox.clone();
    if (r.M.cards) { const cg = coralGeometry(THREE, r.M.cards, false); cg.computeBoundingBox(); bb.union(cg.boundingBox); cg.dispose(); } g.dispose(); return bb.max.y - Math.min(0, bb.min.y); })(); REFS.set(key, p); p.catch(() => REFS.delete(key)); return p;
}
/* the baked tree as ONE geometry for the LOD service (its levels folded from it, coral/mesh-off.js foldOff; no meshlets), with the same reference height -> { geometry, H0 } | null */
export async function bakedTreeGeometry({ THREE, knobs, density = null, target = null, buildBundle, coralGeometry, joinParts }) {
  const K = { ...knobs, crownMode: 'baked', clusterDensity: +(density ?? BAKED.density), bakeChunk: BAKED.whole, ...(+target > 0 ? { bakeTarget: +target } : {}) }; const r = await buildBundle(K), m = joinParts([r.M.field, r.M.tubes, ...(r.M.extra ?? [])].filter((x) => x?.idx?.length)); if (!m) return null;
  const geometry = coralGeometry(THREE, m, true); geometry.computeBoundingBox(); geometry.computeBoundingSphere(); const bb = geometry.boundingBox; let H0 = bb.max.y - Math.min(0, bb.min.y); try { H0 = (await refH0(THREE, knobs, { buildBundle, coralGeometry, joinParts })) || H0; } catch (e) { /* its own height */ } return { geometry, H0, tris: geometry.index.count / 3 };
}
/** one watcher for every baked mesh: shown only once its clusters are ready; hidden again if the meshlet path falls back (never a plain full-detail forest) */
let watchT = null; const FAILED = { n: 0 };
function watch(h) {
  WATCH.add(h); if (watchT) return;
  watchT = setInterval(() => {
    if (globalThis.__bakedHold) return;   /* a measurement owns the visibility */
    const H = hybrid(), ok = live();
    for (const w of WATCH) {
      if (w.dead) { WATCH.delete(w); continue; }
      const m = w.handle.meshes[0]; if (!m) continue; const g = m.geometry, ready = ok && !!H?.ready?.(g);
      if (!ready && ok && !w.asked) { w.asked = H?.prepare?.(g, { urgent: true, plant: { lods: m.userData.meshletLods ?? 0 } }) ?? false; }
      if (!ready && ok && w.asked && !w.failed && H?.failed?.(g)) { w.failed = true; FAILED.n++; if (FAILED.n === 1) console.info('[meshlet-baked] a hidden kind could not be clustered (pool cap or build): it stays hidden', m.name); }   /* counted, read by bakedStats().failed */
      if (ready) for (const mm of w.handle.meshes) H?.meshletOnly?.(mm);   /* a render without meshlets draws its top stand-in, never the whole crown */
      const show = ready && w.shown !== false; if (m.visible !== show) m.visible = show;
    }
    if (!WATCH.size) { clearInterval(watchT); watchT = null; }
  }, BAKED.checkMs);
}

export async function bakedTreeKind({ THREE, lod, knobs, density = null, far = null, chunk = null, target = null, material, name, buildBundle, coralGeometry, joinParts, wind, still = false, castShadow = true, lods = null }) {
  if (!lod || !material || (!live() && !(await hybridReady()))) return null;
  const K = { ...knobs, crownMode: 'baked', clusterDensity: +(qOf('coraldensity') ?? density ?? BAKED.density), bakeChunk: +(qOf('coralchunk') ?? (wholeOn() ? BAKED.whole : chunk ?? BAKED.chunk)), ...(+(qOf('coraltarget') ?? target) > 0 ? { bakeTarget: +(qOf('coraltarget') ?? target) } : {}) };   /* the baked tree cut to a triangle target (bundle-worker.js, bake-target.js); part of the knobs, so of the cluster file's key */
  let G; try { G = await geosOf(THREE, K, { buildBundle, coralGeometry, joinParts }); } catch (e) { console.info('[meshlet-baked] could not bake', name, String(e?.message ?? e).slice(0, 120)); return null; }
  /* the far tree (bundle-worker.js bakeFar): the same tree with a share of its clusters and simplified templates and body, shown past BAKED.far metres; ?coralfar=0 keeps the near tree everywhere */
  const FAR = far === false ? 0 : +(qOf('coralfar') ?? BAKED.far);   /* a member's own far (false: the near tree at every distance, as the probe) */ let GF = null;
  if (FAR > 0) { try { GF = await geosOf(THREE, { ...K, bakeFar: +(qOf('coralfarshare') ?? BAKED.farShare), bakeFarT: +(qOf('coralfart') ?? BAKED.farT), bakeFarBody: +(qOf('coralfarbody') ?? BAKED.farBody) }, { buildBundle, coralGeometry, joinParts }); } catch (e) { GF = null; } }
  const route = routeOf(THREE, lod), handles = [], watches = [], levels = [];
  const list = [...G.geos.map((g) => [g, 0]), ...(GF ? GF.geos.map((g) => [g, 1]) : [])];
  for (const [i, [g, level]] of list.entries()) {
    const h = route.take(`${name}.baked${level ? 'f' : ''}${i}`, { geometry: g, material, count: BAKED.count, castShadow: castShadow && level === 0, receiveShadow: true });
    if (!h && level === 1) { for (let j = handles.length - 1; j >= 0; j--) if (levels[j] === 1) { handles[j].dispose(); handles.splice(j, 1); levels.splice(j, 1); } GF = null; break; }
    if (!h) { for (const x of handles) x.dispose(); for (const w of watches) w.dead = true; console.info('[meshlet-baked] the solid route refused', name, JSON.stringify(route.stats().refused)); return null; }
    for (const m of h.meshes) { m.userData.meshlet = true; m.userData.windSolid = true; m.userData.bakedTree = true; if (lods) m.userData.meshletLods = lods; m.visible = false; }
    /* a grown mesh (more instances than the first capacity) is a new InstancedMesh: the watcher reads h.meshes[0] each time and tags it the same */
    const show0 = h.show; h.show = (on) => { w.shown = !!on; show0(on); for (const m of h.meshes) { m.userData.meshlet = true; m.userData.bakedTree = true; } };
    const w = { handle: h, asked: false, shown: true, dead: false }; const d0 = h.dispose; h.dispose = () => { w.dead = true; d0(); };
    handles.push(h); levels.push(level); watches.push(w); watch(w);
  }
  const rig = createSwayRig(THREE, wind, { pivot: 0, parts: handles.map((handle, j) => ({ handle, sector: 4, ...(GF ? { level: levels[j] } : {}) })), still, far: GF ? FAR : 0 });
  KINDS.add({ name, tris: G.tris, farTris: GF?.tris ?? 0, rig });
  let H0 = G.H0; if (qOf('coralref') !== '0') { try { H0 = (await refH0(THREE, knobs, { buildBundle, coralGeometry, joinParts })) || G.H0; } catch (e) { H0 = G.H0; } }
  return { H0, tris: G.tris, farTris: GF?.tris ?? 0, tips: G.tips, handles, rig, parts: [{ geometry: G.geos[0], material, solid: true, baked: true }] };
}
/* any tagged meshlet mesh shown only once its clusters exist (and hidden again if the path falls back); -> a watch ({ dead } ends it) */
export function whenClustered(mesh, lods = 0) { mesh.visible = false; if (lods) mesh.userData.meshletLods = lods; const w = { handle: { meshes: [mesh] }, asked: false, shown: true, dead: false }; watch(w); return w; }
/*
 * a solid route handle (lod-solid.js take) shown only once its first mesh's clusters exist; the handle's meshes[0] is read each time (a grown handle is a new mesh), so it follows a grow.
 * Waits for its own geometry (clusterKey: the saved clusters); -> a watch ({ dead } ends it).
 */
export function whenClusteredKind(handle, lods = 0) { for (const m of handle.meshes) { m.visible = false; if (lods) m.userData.meshletLods = lods; } const w = { handle, asked: false, shown: true, dead: false }; const d0 = handle.dispose; handle.dispose = () => { w.dead = true; d0(); }; const s0 = handle.show; handle.show = (on) => { w.shown = !!on; s0(on); }; watch(w); return w; }
export const bakedStats =() => { let meshes = 0, shown = 0; for (const w of WATCH) { meshes++; if (w.handle.meshes[0]?.visible) shown++; } const r = [...ALL].map((x) => x.stats()); return { failed: FAILED.n, geometries: GEOS.size, family: FAMILIES.stats(), meshes, shown, kinds: r.reduce((a, x) => a + x.kinds, 0), instances: r.reduce((a, x) => a + x.instances, 0), clusters: r.reduce((a, x) => a + x.clusters, 0), refused: r.map((x) => x.refused), trees: [...KINDS].map((k) => ({ name: k.name.slice(0, 40), tris: k.tris, farTris: k.farTris, ...k.rig.stats() })) }; };
globalThis.__bakedTrees = { stats: bakedStats };
