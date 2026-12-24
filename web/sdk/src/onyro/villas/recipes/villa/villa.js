// The villa recipe: one house (exterior, walk-in interior, garden, furnishing and planting slots) from knobs and a seed.
// Levels: hero (full facade + interior when near), mid (shell with openings, dark glass, no kit detail, no interior),
// low (massing + window colour, one draw), far (massing blocks, one draw). Auto switches by screen size with a dithered
// cross-fade (opaque, no pop). Interiors exist only near: built when the camera comes within `interiorNear`, dropped at 1.6x.
import { revOf } from '../../../../speed/depth-mode.js';
import { loadQuiet, reportsLoad } from '../../../../lens/settled.js';   /* fix3-integrate: the one load contract (a cap is a failed load, never settled) */
import { schema, defaults, floorPreset } from './schema.js';
import { PRESETS as PHOTO, STYLES, sampleStyle } from './styles.js';
import { buildPlan } from './lib/plan.js';
import { Buckets, setThree } from './lib/geo.js';
import { buildShell, buildKit, buildGarden, buildInterior, buildInteriorShellSteps, buildBlocks, Kit } from './lib/build.js';
import { materials, tintFor, kindFor, kelvin } from './lib/mats.js';
import { typologyKnobs, TYPOLOGIES } from './lib/typology.js';
import { mirrorMaterial } from '../../shaders/villa-water.js';
import { buildProxies } from './lib/proxies.js';
import { buildInteriorData, buildInteriorSteps, LIGHT_PRESETS, groupLevel } from './interior/build.js';
import { libraryMaterial, CATALOG, floorUniforms, FLOOR_ROUGH } from '../../shaders/materials.js'; import { closeSet } from '../../shaders/villa-close.js';
import { lampOf } from './lib/build.js';
import { roomLamps } from './lamps.js';
import { localLights } from '../../../../light/local-lights.js';
import { hash } from './lib/rng.js';
import { cloneData } from './lib/clone-data.js';
import { uniforms as lampUniforms } from '../../shaders/villa-lamp.js';
import { viewHeightPx } from '../../../../speed/view-size.js';
import { holdShadows, sunGlass } from '../../../../light/cascades.js';
import { roomAir } from '../../../../light/froxel-mist.js';   /* the rooms' air for the Volume mist (the sun's shafts cut by the cascades, a glow round the lamps) */

export const meta = { id: 'villa', label: 'Villa', note: 'Contemporary villa (and house or office by the same rules): massing, roof, facade, walk-in interior, garden, slots, light, wear.', size_m: [8, 60], version: 1 };
export { schema };
export const PRESETS = Object.fromEntries(Object.entries(PHOTO).map(([id, p]) => [id, { name: p.name, words: p.words, knobs: p.knobs, photo: p.photo, view: p.view, clay: !!p.clay }]));
export const contract = {
  format: 'recipe-contract/1', reads: ['wind'], writes: ['slots', 'cuts'], knobs: 'schema',
  materials: { wall: 'villa-surfaces', glass: 'villa-glass', water: 'villa-water', lamp: 'villa-lamp', wear: 'villa-wear', far: 'villa-blocks' },
  parts: ['massing', 'roof', 'facade', 'interior', 'slots', 'light', 'garden', 'wear'], uses: [],
  size_m: meta.size_m, detail: { far: 'merged blocks', low: 'massing + window colour', mid: 'shell + openings', hero: 'full facade + interior near' },
};
const LEVELS = ['hero', 'mid', 'low', 'far'];
const HEAVY = { t: 0 };           // at most one heavy build per ~frame across every villa
// Kinds: every building has one canonical key, the recipe id plus the knobs that change its shape or its baked colours, plus the seed. Copies of a kind share one plan (cloned, 1-8 ms instead of 30-45 ms of planning) and one set of geometry per level, whichever way they were placed (Add, a street, a town, instances()).
const SHAPE = new Set(['frameColour', 'shutterColour', 'wallColour', 'concreteTone', 'paving', 'roofColour', 'poolTile', 'trimColour', 'glassTint']);
const KINDS = new Map();          // kind key -> { plan, levels: { far|low|mid: template }, uses }
export function kindKey(raw, seed) { const keys = Object.keys(raw).filter(k => schema[k]?.rebuilds === 'plan' || schema[k]?.rebuilds === 'geo' || SHAPE.has(k) || k === 'massing' || k === 'archetype' || k === 'typology' || k === 'plot').sort();
  return 'villa:' + (hash('kind', seed, JSON.stringify(keys.map(k => [k, raw[k]]))) >>> 0).toString(36); }
export function kindStats() { let geos = 0; for (const e of KINDS.values()) for (const t of Object.values(e.levels)) geos += t.length; return { kinds: KINDS.size, geometries: geos }; }
// Batches: copies of one kind that stand at the far or low level are drawn together, one instanced draw per material,
// under their common parent. A copy writes its slot only when it moves or changes level: a still scene costs nothing.
const BATCH = new Map();          // parent uuid | kind | level -> { parent, meshes: [InstancedMesh], cap, n, free: [] }
// The scene's sun: night lights follow it. setSceneSun(elevationDegrees) once per sun change; until it is called, each building's `night` knob is used (the previews).
const SUN = { night: null };
export function setSceneSun(elevationDeg) { SUN.night = elevationDeg == null ? null : Math.max(0, Math.min(1, (6 - elevationDeg) / 12)); }
const UNIT = new WeakMap();
function unitCube(THREE) { let g = UNIT.get(THREE); if (!g) { const B = new Buckets(); B.box('u', -0.5, -0.5, -0.5, 0.5, 0.5, 0.5); g = B.geometry(THREE, 'u'); UNIT.set(THREE, g); } return g; }

export function resolveKnobs(params = {}, seed = 1) {
  const k = defaults(), style = params.style && params.style !== 'none' ? params.style : null;
  if (style) Object.assign(k, sampleStyle(style, seed, params));
  Object.assign(k, params);
  if (style && !params.archetype) k.massing = '';
  /* a floor finish preset sets the floor's material, albedo and gloss together; a knob set on its own (a non-zero albedo or gloss, a chosen material) wins */
  floorPreset(k, params);
  if (params.typology && params.typology !== 'villa') { const t = typologyKnobs(params, seed); for (const [key, val] of Object.entries(t)) if (!(key in params) || ['massing', 'archetype', 'width', 'depth', 'storeyH', 'frameT', 'recess', 'panelW', 'multiUnit'].includes(key)) k[key] = val; } // buildings: the typology writes the massing from the area targets and the plot
  return k;
}

export function create({ THREE, TSL, renderer = null, seed = 1, params = {}, palette = null, wind = null, vary = null } = {}) {
  setThree(THREE); const M = materials(THREE, TSL), MATS = M, object = new THREE.Group(); object.name = 'villa';
  const S = { vary, slot: null, copyQueue: [], params: { ...params }, seed, k: null, plan: null, built: {}, level: null, want: 'auto', interior: null, fade: null, lastCam: new Float32Array(17), queued: new Set(), children: [], tints: {}, sphere: new THREE.Sphere() };
  const V = { wear: new THREE.Vector4(), grime: 0, seed: 0, groundY: 0, night: 0, lampCol: new THREE.Color(), lampPower: 1, poolLight: 0, lampSurf: 1, lampsOn: 0 };
  const tmpV = new THREE.Vector3();

  function refreshValues() {
    const k = S.k; V.wear.set(k.age, k.stains, k.chips, k.moss); V.grime = k.grime; V.seed = (hash('wear', S.seed) % 997) / 31; V.night = k.night;
    const c = kelvin(k.lampWarmth); V.lampCol.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); V.lampPower = k.lampPower; V.poolLight = k.poolLight; V.lampSurf = k.previewLight === false ? 0 : 1; lampUniforms(THREE, TSL).preview.value = V.lampSurf; // off: no lamp layer, no fake bounce, no fake AO (the host lights it)
    if (k.lightPreset && k.lightPreset !== 'auto' && LIGHT_PRESETS[k.lightPreset]) V.night = LIGHT_PRESETS[k.lightPreset].night;
    if (SUN.night !== null) V.night = SUN.night; // the scene's sun decides: no lit windows by day
    applyMovables(); applyLights(); floorFinish(k);
    for (const [key, col] of Object.entries(S.tints)) { col.set(tintFor(key, k)); if (S.vary && key !== 'glass' && key !== 'light') col.multiplyScalar(S.vary); } // a copy's colour variation: a uniform, not a new material
    object.traverse(o => { if (o.isMesh && o.userData.key) o.userData.kind = kindFor(o.userData.key, k); });
  }
  /* the floor finish knobs into the floors' shared uniforms, and the floor's roughness for the traced photo (it reads material.roughness) */
  function floorFinish(k) { closeSet(TSL, k);   /* the close detail's three sliders */
    const F = floorUniforms(THREE, TSL); F.albedo.value = Math.max(0, +k.floorAlbedo || 0); F.gloss.value = Math.min(1, Math.max(0, +k.floorGloss || 0)); const fm = M.get('floor', k); if (fm) fm.roughness = F.gloss.value > 0.001 ? FLOOR_ROUGH(F.gloss.value) : (fm.userData.roughHint ?? 1); }   /* no floor gloss: the material's own sheen for the tracer (materials.js trace) */
  function tint(key) { if (!S.tints[key]) { S.tints[key] = new THREE.Color(tintFor(key, S.k)); if (S.vary && key !== 'glass' && key !== 'light') S.tints[key].multiplyScalar(S.vary); } return S.tints[key]; }
  function addMeshes(group, B, kind) {
    let tris = 0, draws = 0;
    for (const key of B.keys()) {
      const g = B.geometry(THREE, key); if (!g) continue;
      const m = guardLit(new THREE.Mesh(g, M.get(key, S.k))); m.name = `${kind}:${key}`;
      m.userData = { key, tint: tint(key), kind: kindFor(key, S.k), fade: 1, glow: 1, v: V };
      m.castShadow = !['light', 'water', 'vc'].includes(key) || (key === 'vc' && kind === 'low'); m.receiveShadow = key !== 'light';
      group.add(m); tris += g.index.count / 3; draws++;
    }
    return { tris, draws };
  }
  /* the dark glass reads a per-instance 'lit' attribute (villa-glass.js); a plain shell or interior mesh given that material has none and three warned 'Vertex attribute lit not found'. Every non-instanced mesh that can get the dark glass is given a zero 'lit' (the window stays unlit, as the missing attribute read) */
  function guardLit(m) { const g = m.geometry; if (m.material?.name === 'villa-glass-dark' && !m.isInstancedMesh && g && !g.attributes.lit) g.setAttribute('lit', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return m; }
  function addKit(group, K, kind, glassMode) {
    let tris = 0, draws = 0; const unit = unitCube(THREE);
    for (const [key, b] of K.m) {
      const n = b.lit.length; if (!n) continue;
      const g = unit.clone(); g.setAttribute('lit', new THREE.InstancedBufferAttribute(new Float32Array(b.lit), 1));
      const m = new THREE.InstancedMesh(g, M.get(key, S.k, glassMode), n); m.name = `${kind}:kit:${key}`;
      m.instanceMatrix.array.set(b.mat); m.instanceMatrix.needsUpdate = true;
      if (key === 'metal') { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.col), 3); }
      m.userData = { key, tint: tint(key), kind: 0, fade: 1, glow: 1, v: V, kit: true };
      m.castShadow = key !== 'glass' && key !== 'light'; m.receiveShadow = key !== 'light';
      m.computeBoundingSphere(); group.add(m); tris += n * 12; draws++;
    }
    return { tris, draws };
  }
  function buildLevel(level) {
    const t0 = performance.now(), group = new THREE.Group(); group.name = 'villa-' + level; group.visible = false;
    let s = { tris: 0, draws: 0 };
    const shareable = level !== 'hero', ent = shareable ? KINDS.get(S.kind) : null, tpl = ent?.levels[level];
    if (tpl) { // a copy: the kind's geometry, this copy's own uniforms (tint, fade, night)
      for (const t of tpl) { t.geometry.userData.refs = (t.geometry.userData.refs || 1) + 1;
        const m = t.inst ? new THREE.InstancedMesh(t.geometry, M.get(t.key, S.k, t.glassMode), t.count) : new THREE.Mesh(t.geometry, M.get(t.key, S.k));
        if (t.inst) { m.instanceMatrix = t.instanceMatrix; if (t.instanceColor) m.instanceColor = t.instanceColor; m.boundingSphere = t.boundingSphere; }
        m.name = t.name; m.userData = { key: t.key, tint: tint(t.key), kind: t.inst ? 0 : kindFor(t.key, S.k), fade: 1, glow: 1, v: V, kit: !!t.inst, shared: true }; m.castShadow = t.castShadow; m.receiveShadow = t.receiveShadow;
        group.add(m); s.tris += t.tris; s.draws++; }
      offMeshlets(group); object.add(group); S.built[level] = { group, ...s, ms: performance.now() - t0, shared: true }; return S.built[level]; }
    const acc = r => { s.tris += r.tris; s.draws += r.draws; };
    if (level === 'hero' || level === 'mid') {
      const B = buildShell(THREE, S.plan, { inner: level === 'hero' });
      const K = buildKit(THREE, S.plan, B, { level });
      if (B.kit) K.merge(B.kit);
      buildGarden(THREE, S.plan, B, K, { level });
      acc(addMeshes(group, B, level)); acc(addKit(group, K, level, 'dark'));
      const pools = S.plan.garden.filter(g => g.type === 'pool'), big = pools.sort((a, b) => b.w * b.d - a.w * a.d)[0];
      if (level === 'hero' && S.k.mirror && big && (big.w * big.d >= 40 || big.shape === 'reflecting')) {
        const wm = group.children.find(o => o.userData.key === 'water');
        if (wm) { const mm = mirrorMaterial(THREE, TSL, big.shape === 'reflecting' ? big.y - 0.02 : big.y - 0.12, big); wm.material = mm.material; group.add(mm.target); if (mm.wet) { group.add(mm.wet); s.draws += 1; } S.mirror = mm; s.draws += 1; reflectOutside(mm.reflection); }   /* the pool's rect for its depth tint, and its wet coping (villa-water.js wetRing) */
      }
    } else acc(addMeshes(group, buildBlocks(THREE, S.plan, { windows: level === 'low' }), level));
    if (shareable && ent && !group.children.some(o => o.userData.key === 'water' && o.material?.name === 'villa-water-mirror')) // the first copy of a kind keeps its geometry for the rest
      ent.levels[level] = group.children.filter(o => o.isMesh).map(o => { o.geometry.userData.refs = (o.geometry.userData.refs || 0) + 1; o.userData.shared = true;
        return { name: o.name, key: o.userData.key, geometry: o.geometry, inst: !!o.isInstancedMesh, count: o.count, instanceMatrix: o.instanceMatrix, instanceColor: o.instanceColor, boundingSphere: o.boundingSphere, glassMode: o.isInstancedMesh ? 'dark' : undefined, castShadow: o.castShadow, receiveShadow: o.receiveShadow, tris: o.isInstancedMesh ? o.count * 12 : o.geometry.index.count / 3 }; });
    offMeshlets(group); object.add(group);
    S.built[level] = { group, ...s, ms: performance.now() - t0 };
    return S.built[level];
  }
  const CLEAR_PT = { albedo: [1, 1, 1], rough: 0.03, metal: 0, transmission: 1, ior: 1.5, emissive: [0, 0, 0], tint: [0.62, 0.7, 0.74] };   /* the tracer's clear glass (pathtrace/bvh.js ptMaterialOf reads userData.ptMaterial; transmission over 0.5 sets the light-through bit traceOpen skips) */
  const tmpCam = new THREE.Vector3();
  const WHITE = new THREE.Color(1, 1, 1), tmpM = new THREE.Matrix4(), frustum = new THREE.Frustum(), sph = new THREE.Sphere(), inv = new THREE.Matrix4();
  // the house's paint scheme (lib/paint.js) tints its painted and plastered parts room by room: walls, and ceilings lighter
  const paintCache = new Map();
  function paintTint(H, p, name) { const P = H.plan.paint, lib = CATALOG[p.mat]; if (!P || !lib || !/^(paint|plaster)/.test(p.mat)) return WHITE;
    const room = H.plan.rooms.find(r => r.rid === p.rid), sc = room && P.rooms[room.id]; if (!sc) return WHITE;
    const target = /ceiling/.test(name) ? sc.ceiling.hex : sc.walls.hex, key = p.mat + target; let c = paintCache.get(key);
    if (!c) { const t = new THREE.Color(target), b = new THREE.Color(lib.knobs?.tone?.default || '#f0eee8'); c = new THREE.Color(Math.min(2, t.r / Math.max(b.r, 1e-3)), Math.min(2, t.g / Math.max(b.g, 1e-3)), Math.min(2, t.b / Math.max(b.b, 1e-3))); paintCache.set(key, c); }
    return c; }
  /*
 * the pool mirror draws the whole scene once more into its own one-sample target, so every interior material built a second, full-size pipeline
 * for it (test-villa: 71 more render pipelines, 62 of them large). The pool reflects the outside only: the walk-in interior is hidden for the reflector's own render (a visibility flip,
 * no rebuild). Later the pool can move onto the shared live reflection pass.
 */
  function reflectOutside(refl) {
    const rb = refl?.reflector ?? refl; if (!rb || typeof rb.updateBefore !== 'function' || rb.__outside) return; rb.__outside = true; const own = rb.updateBefore;
    /* the sun's cascades do not redraw inside this pass (holdShadows): a map drawn while the interior is hidden would stay cached without it */
    rb.updateBefore = function (frame) { const g = S.interior?.group, was = g ? g.visible : false; if (!g || !was) return own.call(this, frame); g.visible = false; try { return holdShadows(() => own.call(this, frame)); } finally { g.visible = was; } };
  }
  function matFor(id) { if (CATALOG[id]) return libraryMaterial(THREE, TSL, id, { use: 'int' }); if (id === 'light') return M.light; if (id === 'glassClear') return M.glass.clear; return M.get(id, S.k); }
  function levelFor(group) { return !S.k.lightPreset || S.k.lightPreset === 'auto' ? 1 : groupLevel(S.k.lightPreset, group); }
  function addInterior2(group, H) { const it = addInterior2Steps(group, H); let r; while (!(r = it.next()).done); return r.value; }
  function* addInterior2Steps(group, H) {
    const rooms = new Map(), g = rid => { let x = rooms.get(rid); if (!x) { x = new THREE.Group(); x.name = 'room:' + rid; group.add(x); rooms.set(rid, x); } return x; };
    let tris = 0, draws = 0, n = 0; S.movables = [];
    for (const [name, p] of H.parts) { yield; for (const geo of Buckets.chunks(THREE, p.B.source(), 10000)) { if (!geo) continue; // a big part in pieces, one per slice
      const m = guardLit(new THREE.Mesh(geo, matFor(p.mat))); m.name = name; m.userData = { key: name, part: name, tint: paintTint(H, p, name), kind: 0, fade: 1, glow: p.emissive ? levelFor(p.group) : 1, group: p.group, fixed: p.fixed, emissive: p.emissive, v: V };
      glassPt(m); m.castShadow = false; m.receiveShadow = true; g(p.rid).add(m); tris += geo.index.count / 3; draws++; yield; } }
    for (const mv of H.movables) { if (++n % 4 === 0) yield; const pv = new THREE.Group(); pv.name = mv.id; pv.position.fromArray(mv.pivot); pv.userData = { movable: mv.kind, axis: new THREE.Vector3(...mv.axis), dir: mv.dir && new THREE.Vector3(...mv.dir), travel: mv.travel, base: pv.position.clone(), fixed: false };
      for (const key of mv.B.keys()) { const geo = mv.B.geometry(THREE, key); if (!geo) continue; geo.translate(-mv.pivot[0], -mv.pivot[1], -mv.pivot[2]); const m = guardLit(new THREE.Mesh(geo, matFor(mv.mat[key] || mv.mat.front))); m.name = `${mv.id}.${key}`; m.userData = { key: m.name, part: m.name, tint: WHITE, kind: 0, fade: 1, glow: 1, v: V, fixed: false }; m.receiveShadow = true; pv.add(m); tris += geo.index.count / 3; draws++; }
      g(mv.room).add(pv); S.movables.push(pv); }
    for (const [mat, arr] of H.kit || []) { yield; const n = arr.length / 16, m = new THREE.InstancedMesh(unitCube(THREE).clone(), matFor(mat), n); m.instanceMatrix.array.set(arr); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); // repeated furniture: one draw per material
      m.name = 'kit:' + mat; glassPt(m); m.userData = { ...m.userData, key: 'kit:' + mat, part: 'kit:' + mat, tint: WHITE, kind: 0, fade: 1, glow: 1, v: V, kit: true }; m.castShadow = false; m.receiveShadow = true; group.add(m); tris += n * 12; draws++; }
    offMeshlets(group); S.roomGroups = rooms; applyMovables(); return { tris, draws };
  }
  function applyMovables() { const dO = S.k.doorsOpen || 0, wO = S.k.drawersOpen || 0;
    for (const pv of S.movables || []) { const u = pv.userData; if (u.movable === 'drawer') pv.position.copy(u.base).addScaledVector(u.dir, u.travel * wO); else pv.quaternion.setFromAxisAngle(u.axis, u.travel * dO); } }
  function applyLights() { if (!S.interior) return; S.interior.group.traverse(o => { if (o.isMesh && o.userData.emissive) o.userData.glow = levelFor(o.userData.group); }); S.poolDirty = true; }
  const tmpP = new THREE.Vector3(), tmpD = new THREE.Vector3(), tmpC = new THREE.Color();
  /* the old preview light pool (a fixed pool of three.js spot and point lights, added by no page since roomLamps) is retired: the fittings are real local lights through lamps.js and the one fixture table (light/fixture-kinds.js) */
  // cells and portals: the room the camera is in, and the rooms it can see through doors and openings; from outside, rooms behind glazing in view
  function cullRooms(camera) {
    if (!S.H || !S.roomGroups) return; object.updateWorldMatrix(true, false); inv.copy(object.matrixWorld).invert();
    const cam = camera.position.clone().applyMatrix4(inv); frustum.setFromProjectionMatrix(tmpM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), undefined, revOf(camera));
    const seen = (c, r) => { sph.center.fromArray(c).applyMatrix4(object.matrixWorld); sph.radius = r; return frustum.intersectsSphere(sph); };
    const inside = S.H.cells.find(c => cam.x >= c.volume.min[0] && cam.x <= c.volume.max[0] && cam.y >= c.volume.min[1] - 0.2 && cam.y <= c.volume.max[1] + 0.2 && cam.z >= c.volume.min[2] && cam.z <= c.volume.max[2]);
    const vis = new Set();
    if (inside) { const q = [[inside, 0]]; vis.add(inside.id); while (q.length) { const [c, dpt] = q.shift(); if (dpt >= 3) continue; for (const p of c.portals) if (p.to && p.to !== 'outside' && !vis.has(p.to) && seen(p.centre, Math.hypot(...p.size) / 2 + 0.2)) { vis.add(p.to); const n = S.H.cells.find(x => x.id === p.to); if (n) q.push([n, dpt + 1]); } } }
    else { const far = S.k.multiUnit || (S.k.typology && S.k.typology !== 'villa') ? S.k.interiorRoomNear : 1e9; /* a block: only the rooms near the camera are furnished, the rest read as lit glass */
      for (const c of S.H.cells) { if (far < 1e9) { const m = c.volume.min, M = c.volume.max, dx = Math.max(m[0] - cam.x, 0, cam.x - M[0]), dy = Math.max(m[1] - cam.y, 0, cam.y - M[1]), dz = Math.max(m[2] - cam.z, 0, cam.z - M[2]); if (Math.hypot(dx, dy, dz) > far) continue; }
        if (c.portals.some(p => p.to === 'outside' && seen(p.centre, Math.hypot(...p.size) / 2 + 0.5))) vis.add(c.id); } }
    let n = 0; for (const [rid, grp] of S.roomGroups) { grp.visible = vis.has(rid); if (grp.visible) n++; } S.visibleRooms = n;
  }
  // the interior builds as a job: the basic shell, then one room per step, then the meshes. buildInteriorNow runs it to
  // the end; the update loop runs it in slices of `budget` ms a frame so walking in never stalls a frame for long.
  /*
 * a building of more than three floors furnishes the camera's floor and builds the
 * floors above and below as shell only (walls, doors, plates: what a stair or a window shows) (the plan's room levels; the floor the camera's eye is on, inside or looking in from outside at that height); another band is built in slices
 * when the camera moves a floor, the old band stays until the new one is done (no pop). Houses (three floors or fewer) build whole, as before.
 */
  function roomLevels() { const P = S.plan; if (P._lv && P._lvOf === P.rooms) return P._lv; const ys = [...new Set(P.rooms.filter(r => r.type !== 'void').map(r => Math.round(r.y * 2) / 2))].sort((a, b) => a - b), lv = [];
    for (const y of ys) if (!lv.length || y - lv[lv.length - 1] > 1.6) lv.push(y); P._lv = lv; P._lvOf = P.rooms; return lv; }
  const levelOf = (y, lv) => { let i = 0; for (let j = 0; j < lv.length; j++) if (y >= lv[j] - 0.8) i = j; return i; };
  function bandKey() { const lv = roomLevels(); if (lv.length <= 3 || S.camLY == null) return 'all'; return Math.max(1, Math.min(lv.length - 2, levelOf(S.camLY - 1.2, lv))); }
  function bandPlan(key) { const P = S.plan; if (key === 'all') return P; const lv = roomLevels(), d = (y) => Math.abs(levelOf(y, lv) - key), keep = (y) => d(y) <= 1;
    return { ...P, rooms: P.rooms.map(r => d(r.y) === 0 ? r : d(r.y) === 1 ? { ...r, _shell: true } : { ...r, _out: true }), walls: P.walls.filter(w => keep(w.y)), band: { key, levels: [lv[key - 1], lv[key + 1]] } }; }
  function interiorJob() {
    const t0 = performance.now(), group = new THREE.Group(), v2 = S.k.interiorStyle !== 'basic'; group.name = 'villa-interior';
    S.plan.k = { ...S.k, ...(S.plan.grow ? { width: S.plan.k.width, depth: S.plan.k.depth, panelW: S.plan.k.panelW, storeyH: S.plan.k.storeyH, _grown: S.plan.k._grown } : {}) }; // live geometry knobs, the plan's grown size
    const B = new Buckets(), K = new Kit(), bk = bandKey(), PV = bandPlan(bk); S.H = null; S.roomGroups = null;
    const vols = []; return { group, B, K, a: { tris: 0, draws: 0 }, b: { tris: 0, draws: 0 }, v2, vols, bandKey: bk, shell: buildInteriorShellSteps(THREE, PV, B, K, { v2, perVolume: vols }), it: v2 ? buildInteriorSteps(PV, S.k, S.seed, lampOf) : null, work: 0, first: performance.now() - t0, slices: 1 };
  }
  // the shell's meshes, one material per step
  function* shellMeshes(job) { job.vols.push(job.B.m); for (const m of job.vols) for (const [key, b] of m) { if (!b.idx.length) continue; yield; const one = new Buckets(); one.m.set(key, b);
      for (const g of Buckets.chunks(THREE, b, 10000)) { if (!g) continue; const mm = new THREE.Mesh(g, M.get(key, S.k)); mm.name = `interior:${key}`; mm.userData = { key, tint: tint(key), kind: kindFor(key, S.k), fade: 1, glow: 1, v: V }; mm.castShadow = false; mm.receiveShadow = key !== 'light'; job.group.add(mm); job.a.tris += g.index.count / 3; job.a.draws++; yield key + ':' + g.attributes.position.count; } }
    for (const [key, b] of job.K.m) { yield; const one = new Kit(); one.m.set(key, b); const r = addKit(job.group, one, 'interior', 'clear'); job.b.tris += r.tris; job.b.draws += r.draws; } }
  // one slice of the interior job: steps until the next one would take the slice past `budget` (the last step's cost
  // is the estimate), at least one step a slice. Phases: the shell, its meshes, the rooms, the rooms' meshes.
  function stepInterior(job, budget) {
    const t0 = performance.now(); let H = null;
    const note = ph => { const d = performance.now() - t0; if (d > (job.worst?.ms || 0)) job.worst = { ms: +d.toFixed(1), phase: ph }; };
    const end = ph => { note(ph); const d = performance.now() - t0; job.work += d; job.max = Math.max(job.max || 0, d); job.slices++; return false; };
    const run = (gen, ph) => { let n = 0; for (;;) { const el = performance.now() - t0; if (n && el + (job.est || 0) > budget) return { stop: true }; const s0 = performance.now(), r = gen.next(); job.last = performance.now() - s0; job.est = Math.max(job.last, (job.est || 0) * 0.9); n++; if (r.done) return { done: true, value: r.value }; } };
    let r;
    if (job.shell) { r = run(job.shell, 'shell'); if (r.stop) return end('shell'); job.shell = null; job.shellAdd = shellMeshes(job); }
    if (job.shellAdd) { r = run(job.shellAdd, 'shell-meshes'); if (r.stop) return end('shell-meshes'); job.shellAdd = null; }
    if (job.it) { r = run(job.it, 'rooms'); if (r.stop) return end('rooms'); H = r.value; }
    const { group, a, b } = job; let c = { tris: 0, draws: 0 };
    if (H) { job.H = H; job.it = null; job.add = addInterior2Steps(group, H); }
    if (job.add) { r = run(job.add, 'meshes'); if (r.stop) return end('meshes'); c = r.value; S.H = job.H; }
    /*
 * no interior mesh cast the sun's shadow, so the low sun lit the back walls through the partitions, the
 * ceiling rafts and the chimney breast: the page's "sun patches" there were leaks, and the traced photo (whose sun rays meet those walls) read 4 x darker. The interior's big
 * opaque parts cast (the cascades cache a still shadow, speed/shadow-cache.js); glass, lamps, glowing parts, blended layers and furniture do not.
 * on by default (the knob interiorShadow); the casters always drew, the back wall's sunset light was never the sun's
 */
    group.traverse(o => { if (o.isMesh) { o.castShadow = interiorCasts(o); } });
    const d = performance.now() - t0; job.work += d; job.max = Math.max(job.max || 0, d);
    note('finish'); { const prev = S.interior; if (prev) { prev.group.removeFromParent(); disposeGroup(prev.group); } } S.interior = { casts: S.k?.interiorShadow !== false, bandKey: job.bandKey, group, tris: a.tris + b.tris + c.tris, draws: a.draws + b.draws + c.draws, ms: job.work, slices: job.slices, maxSlice: job.max, first: job.first, worst: job.worst };
    S.built.hero?.group.add(group); setGlass('clear'); S.job = null;
    return true;
  }
  function buildInteriorNow() { const job = S.job || interiorJob(); stepInterior(job, Infinity); }
  /*
 * THE ROOM LAMPS AS REAL LIGHTS. While the interior stands, its fittings are a few local
 * lights a room (lamps.js roomLamps, sdk/src/light/local-lights.js), which the live view, the bounce light and the traced photo all see; dimmer by day (lampDay), full at dusk and
 * night (the host's setLampLight, else this house's night knob), each kept inside its room's box. Off with roomLamps false. Checked a few times a second, written only when the
 * house moved or the level changed; the emitters glow with the same level (V.lampsOn, shaders/villa-lamp.js)
 */
  const LAMPS = { list: [], H: null, key: '', tick: 0, dusk: null }, lpV = new THREE.Vector3(), lpX = new THREE.Vector3();
  function lampLevel() { const dusk = LAMPS.dusk ?? V.night, d = Math.min(1, Math.max(0, S.k.lampDay ?? 0.3)); return (d + (1 - d) * Math.min(1, Math.max(0, dusk))) * (S.k.lampPower ?? 1); }
  function clearLamps() { for (const l of LAMPS.list) l.h.remove(); LAMPS.list = []; LAMPS.H = null; LAMPS.key = ''; V.lampsOn = 0; sunGlass(object.uuid, null); roomAir(object.uuid, null); }
  /* the page has settled: settled, or failed at its cap); a page without that loader: the house's lamps have stood 20 s */
  function lampsCalm() { if (loadQuiet()) return true; if (reportsLoad() || typeof globalThis.__waitSettled === 'function') return false; LAMPS.calmAt ??= performance.now(); return performance.now() - LAMPS.calmAt > 20000; }
  /* and the lamp pass has drawn the casters as they stand now (the furniture that came in late), so the switch-on builds nothing (local-light-shadows.js warmReady) */
  function lampsWarm() { try { return globalThis.__localLights?.shadows?.warmReady?.() ?? true; } catch { return true; } }
  function syncLamps(force = false) {
    if (!force && (LAMPS.tick++ % 12) !== 0) return;
    /* only when the knob changes (it was forced every 12th frame, so the card's Lamp shadows switch, which writes the scene's record, was undone at once) */
    /*
 * on unless the knob says false, but switched on only once the house has lamps and the page has settled
 * ; once on it stays on; the card's switch turns it off at once
 */
    const shWant = S.k.lampShadows !== false, sh = shWant && (LAMPS.sh === true || (LAMPS.list.length > 0 && lampsCalm() && lampsWarm()));
    if (LAMPS.sh !== sh && (sh || LAMPS.sh !== undefined || !shWant)) { LAMPS.sh = sh; try { globalThis.__localLights?.shadows?.setEnabled(sh); } catch { /* no shadow lamps */ } }
    const want = !!(S.interior && S.H && S.k.roomLamps !== false && !S.job);
    if (!want) { if (LAMPS.list.length) clearLamps(); return; }
    object.updateWorldMatrix(true, false); const M = object.matrixWorld, e = M.elements, lvl = lampLevel(), key = e.map((v) => v.toFixed(3)).join() + '|' + lvl.toFixed(3);
    if (LAMPS.H === S.H && key === LAMPS.key) return;
    if (LAMPS.H !== S.H) { clearLamps(); LAMPS.H = S.H; LAMPS.list = roomLamps(S.H).map((x) => ({ ...x, h: null })); }
    LAMPS.key = key; V.lampsOn = lvl;
    const sc = lpX.set(e[0], e[1], e[2]).length(), yaw = Math.atan2(-e[2], e[0]), sy = lpX.set(e[4], e[5], e[6]).length();
    const W = (p) => lpV.fromArray(p).applyMatrix4(M).toArray(), D = (d) => lpV.fromArray(d).transformDirection(M).toArray();
    for (const l of LAMPS.list) { const d = l.def, b = d.box;
      const w = { ...d, position: W(d.position), direction: D(d.direction ?? [0, -1, 0]), uAxis: d.kind === 'rect' ? D(d.uAxis ?? (Math.abs(d.direction[1]) > 0.9 ? [1, 0, 0] : [-d.direction[2], 0, d.direction[0]])) : undefined, size: d.size ? [d.size[0] * sc, d.size[1] * sc] : undefined, lumens: d.lumens * sc * sc, level: lvl, owner: 'villa',
        box: b ? { centre: W(b.centre), half: [b.half[0] * sc, b.half[1] * sy, b.half[2] * sc], yaw } : null };
      if (l.h) l.h.set(w); else l.h = localLights().add(w); }
    /*
 * the sun in these rooms comes through the panes: the rooms' boxes (the lamps') and the panes' transmission (villa-glass.js: (1 - glassOpacity) x 0.88 for the
 * low-e coat, two panes 2F / (1 + F) at F0 glassReflect) dim the cascaded sun inside them (light/cascades.js sunGlass)
 */
    const GU = MATS.glassU, op = GU?.glassOpacity?.value ?? 0.2, f0 = GU?.glassReflect?.value ?? 0.08, seen = new Set(), boxes = [];
    for (const l of LAMPS.list) { const b = l.def?.box ? l.h?.def?.box ?? null : null; if (!b) continue; const k = b.centre.map((v) => v.toFixed(2)).join(); if (!seen.has(k)) { seen.add(k); boxes.push(b); } }
    sunGlass(object.uuid, boxes, (1 - op) * 0.88 * (1 - 2 * f0 / (1 + f0)));
    roomAir(object.uuid, boxes, () => S.k.roomAir ?? 0.35);   /* the same boxes hold the rooms' air for the Volume mist; the card's Room air knob is read every frame (no rebuild) */
  }
  function dropInterior() {
    S.job = null; if (!S.interior) return; S.H = null; S.roomGroups = null; S.movables = []; S.interior.group.removeFromParent(); disposeGroup(S.interior.group); S.interior = null; setGlass('dark');
  }
  /*
 * the outside glass is never swapped to the blended clear glass in place. A material swap kept the
 * meshlet path's verdict for the object (it is keyed by the material's version, not the material) and drew alpha-blended glass through clusters. The opaque dark pane stays as it is (it may draw on
 * meshlets) and a clear twin sharing its geometry (blended, so it draws on the standard path) shows instead while the interior is open; the twin carries the tracer's glass (transmission 1), so
 * traceOpen passes it and the light cache and the settle see into the rooms.
 */
  const TWINS = new WeakMap();
  function setGlass(mode) { const h = S.built.hero; if (!h) return; const panes = [];
    h.group.traverse(o => { if (o.isMesh && o.userData.key === 'glass' && !o.userData.clearTwin && !o.parent?.name.includes('interior')) panes.push(o); });
    for (const o of panes) { let t = TWINS.get(o);
      if (mode === 'clear' && !t) { const cm = M.get('glass', S.k, 'clear'); t = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, cm, o.count) : new THREE.Mesh(o.geometry, cm);
        if (o.isInstancedMesh) { t.instanceMatrix = o.instanceMatrix; if (o.instanceColor) t.instanceColor = o.instanceColor; t.boundingSphere = o.boundingSphere; }
        t.matrixAutoUpdate = o.matrixAutoUpdate; t.position.copy(o.position); t.quaternion.copy(o.quaternion); t.scale.copy(o.scale); t.name = o.name + ':clear';
        t.userData = { ...o.userData, clearTwin: true, meshlet: false, ptMaterial: CLEAR_PT }; t.castShadow = false; t.receiveShadow = o.receiveShadow; o.parent.add(t); TWINS.set(o, t); }
      if (t) t.visible = mode === 'clear'; o.visible = mode !== 'clear'; } }
  /* every villa material reads per-object uniforms (villa-objects.js onObjectUpdate: tint, kind, fade, glow, wear, night, lamps) and r187's meshlet batches feed no per-object uniforms, so a villa mesh on clusters would draw one house's colours, fade and night for all. The hybrid keeps plain meshes off by default (policy); ?meshletsolid=1 would let them on. Each villa mesh refuses until those values move to attributes. */
  function offMeshlets(g) { g.traverse((o) => { if (o.isMesh && o.userData.meshlet === undefined) o.userData.meshlet = false; }); }
  /* only glass is the tracer's clear glass (a blended material of the glass class: villa-glass.js, the library's glass); any other blended material stays a solid surface in the trace */
  /*
 * only the interior's big parts cast the sun's shadow: the shell's walls, floors and ceilings (interior:<key>), and the rooms' ceilings, rafts,
 * chimney breasts, partitions and walls. Furniture, the repeated kit, doors and drawers do not: each caster is one more draw in every cascade that redraws (0 and 1 on every moving frame)
 */
  const INTERIOR_CASTER = /ceiling|raft|fire\.breast|chimney|partition|wall|stair/i;
  function interiorCasts(o) { if (S.k?.interiorShadow === false || o.isInstancedMesh) return false; const mt = Array.isArray(o.material) ? o.material[0] : o.material, k = String(o.userData?.key ?? '');
    if (!mt || mt.transparent || o.userData?.emissive || o.userData?.clearTwin || o.userData?.fixed === false || k === 'light' || /glass/i.test(k + ' ' + (mt.name || ''))) return false;
    return /^interior:/.test(o.name) || INTERIOR_CASTER.test(k); }
  function interiorShadowSync() { const on = S.k?.interiorShadow !== false; if (!S.interior || S.interior.casts === on) return; S.interior.casts = on; S.interior.group.traverse(o => { if (o.isMesh) o.castShadow = interiorCasts(o); }); }
  function glassPt(m) { const mt = m.material; if (mt?.transparent && !m.userData.ptMaterial && (mt.userData?.lensClass === 'glass' || /glass/i.test(mt.name || ''))) m.userData.ptMaterial = CLEAR_PT; return m; }
  function disposeGroup(g) { g.traverse(o => { if (o.isMesh && o.userData.clearTwin) return; if (o.isMesh) { const u = o.geometry.userData; if (u.refs > 1) u.refs--; else { o.geometry.dispose(); for (const e of KINDS.values()) for (const [l, t] of Object.entries(e.levels)) if (t.some(x => x.geometry === o.geometry)) delete e.levels[l]; } if (o.material?.name === 'villa-water-mirror' || o.material?.name === 'villa-pool-wet') o.material.dispose(); } }); } // shared kind geometry goes when its last copy does
  function disposeLevels() { dropInterior(); for (const l of Object.keys(S.built)) { S.built[l].group.removeFromParent(); disposeGroup(S.built[l].group); } S.built = {}; S.level = null; S.fade = null; }
  function setFade(group, f) { group.traverse(o => { if (o.isMesh) o.userData.fade = f; }); }
  function finishFade() { const F = S.fade; if (!F) return; F.from.group.visible = false; setFade(F.from.group, 1); setFade(F.to.group, 1); S.fade = null; rebatch(); }
  // ---- batches: this copy's slot in its kind's instanced draw at the far and low levels ----
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), lastT = { p: new THREE.Vector3(NaN), q: new THREE.Quaternion(), s: new THREE.Vector3() };
  function batchable() { return (S.level === 'far' || S.level === 'low') && !S.fade && S.k?.batch !== false && !!object.parent && !!KINDS.get(S.kind)?.levels[S.level]; }
  function growBatch(b) { const cap = Math.max(8, b.cap * 2), old = b.meshes;
    b.meshes = b.tpl.map((t, j) => { const m = new THREE.InstancedMesh(t.geometry, M.get(t.key, S.k), cap); m.name = `batch:${S.kind}:${b.level}:${t.key}`;
      for (let i = 0; i < cap; i++) m.setMatrixAt(i, ZERO); if (old[j]) { m.instanceMatrix.array.set(old[j].instanceMatrix.array); old[j].removeFromParent(); old[j].dispose(); }
      m.userData = { key: t.key, tint: tint(t.key), kind: kindFor(t.key, S.k), fade: 1, glow: 1, v: V, batch: true }; m.castShadow = t.castShadow; m.receiveShadow = t.receiveShadow; m.frustumCulled = true; b.parent.add(m); return m; });
    b.cap = cap; }
  function unbatch() { const sl = S.slot; if (!sl) return; S.slot = null; const b = sl.b;
    for (const m of b.meshes) { m.setMatrixAt(sl.i, ZERO); m.instanceMatrix.needsUpdate = true; } b.free.push(sl.i);
    if (S.built[sl.level] && S.level === sl.level) S.built[sl.level].group.visible = true;
    if (b.free.length >= b.n) { for (const m of b.meshes) { m.removeFromParent(); m.dispose(); } BATCH.delete(b.key); } }
  function rebatch() { const want = batchable() ? S.level : null;
    if (S.slot && (S.slot.level !== want || S.slot.b.parent !== object.parent || S.slot.b.kind !== S.kind)) unbatch();
    if (!want) return;
    if (!S.slot) { const key = object.parent.uuid + '|' + S.kind + '|' + want; let b = BATCH.get(key);
      if (!b) { b = { key, kind: S.kind, level: want, parent: object.parent, tpl: KINDS.get(S.kind).levels[want], cap: 0, n: 0, free: [], meshes: [] }; BATCH.set(key, b); }
      let i = b.free.pop(); if (i === undefined) { i = b.n++; if (b.n > b.cap) growBatch(b); } S.slot = { b, i, level: want }; lastT.p.set(NaN, 0, 0); }
    if (!lastT.p.equals(object.position) || !lastT.q.equals(object.quaternion) || !lastT.s.equals(object.scale)) { lastT.p.copy(object.position); lastT.q.copy(object.quaternion); lastT.s.copy(object.scale); object.updateMatrix();
      for (const m of S.slot.b.meshes) { m.setMatrixAt(S.slot.i, object.matrix); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }
    S.built[want].group.visible = false; }
  function spawnCopy({ i, p, seed, params }) { const r = n => ((hash('copy', S.seed, i, n) >>> 0) % 10000) / 10000;
    const c = create({ THREE, TSL, renderer, seed, params, vary: p.vary ?? 0.93 + r(1) * 0.14 });
    const pos = p.position || [0, 0, 0]; c.object.position.set(pos[0], pos[1], pos[2]);
    if (p.orient) c.object.quaternion.fromArray(p.orient); else c.object.rotation.set((r(2) - 0.5) * (p.tilt ?? 0.025), p.yaw ?? r(3) * Math.PI * 2, (r(4) - 0.5) * (p.tilt ?? 0.025));
    c.object.scale.setScalar(p.pscale ?? 0.97 + r(5) * 0.06); object.add(c.object); S.children.push(c); }
  function placedChanged() { return S.slot && (!lastT.p.equals(object.position) || !lastT.q.equals(object.quaternion) || !lastT.s.equals(object.scale)); }

  function rebuild(scope = 'plan') {
    const keep = Object.keys(S.built);
    S.used = new Set(['style', 'seed', 'level', 'lodBias', 'interior', 'interiorNear', 'slotProxies', 'heroDetail', 'massing', 'archetype']);
    const raw = resolveKnobs(S.params, S.seed); S.raw = raw; S.k = new Proxy(raw, { get: (t, p) => { if (typeof p === 'string') S.used.add(p); return t[p]; } });
    S.kind = kindKey(raw, S.seed);
    if (scope === 'plan' || !S.plan) { const e = KINDS.get(S.kind); if (e) { S.plan = cloneData(e.plan); S.plan.k = S.k; } else { S.plan = buildPlan(S.k, S.seed); KINDS.set(S.kind, { plan: cloneData({ ...S.plan, k: { ...raw } }), levels: {}, uses: 0 }); } }
    disposeLevels(); refreshValues();
    buildLevel('far'); buildLevel('low'); // cheap, always ready
    for (const l of keep) if (l === 'hero' || l === 'mid') S.queued.add(l);
    const b = S.plan.bounds; S.sphere.center.set((b.x0 + b.x1) / 2, b.y1 / 2, (b.z0 + b.z1) / 2); S.sphere.radius = Math.hypot(b.x1 - b.x0, b.y1, b.z1 - b.z0) / 2;
    if (S.proxies) { S.proxies.removeFromParent(); S.proxies.geometry.dispose(); S.proxies = null; }
    if (S.k.slotProxies) { const g = buildProxies(THREE, S.plan).geometry(THREE, 'clay'); if (g) { S.proxies = new THREE.Mesh(g, M.clay); S.proxies.name = 'villa-slot-proxies'; S.proxies.castShadow = true; object.add(S.proxies); } }
    show(S.want !== 'auto' ? S.want : 'low', true);
  }
  function show(level, instant = false) {
    if (!S.built[level]) { S.queued.add(level); return false; }
    if (S.level === level) return true;
    unbatch(); // a batched copy draws itself again while it changes level
    const from = S.level ? S.built[S.level] : null, to = S.built[level];
    to.group.visible = true; if (from) from.group.visible = true;
    if (instant || !from) { if (from) from.group.visible = false; setFade(to.group, 1); S.fade = null; }
    else { S.fade = { from, to, t: 0, t0: performance.now() }; setFade(to.group, 0); setFade(from.group, 1); clearTimeout(S.fadeTimer); S.fadeTimer = setTimeout(finishFade, 420); } // the fade always finishes, even if nothing calls update() again
    if (S.level === 'hero' && level !== 'hero') dropInterior();
    S.level = level; return true;
  }
  function chooseLevel(camera) {
    const c = tmpV.copy(S.sphere.center).applyMatrix4(object.matrixWorld), dist = Math.max(0.1, camera.position.distanceTo(c)); S.dist = dist;
    if (S.want !== 'auto') return S.want;
    const H = viewHeightPx(renderer, 810), tanH = Math.tan((camera.fov || 50) * Math.PI / 360);
    const px = S.sphere.radius / (dist * tanH) * H / 2 * S.k.lodBias, cur = S.level, hy = l => (cur === l ? 0.85 : 1);
    S.dist = dist; S.px = px;
    if (px > 420 * hy('hero') || (dist < S.k.interiorNear && px > 120)) return 'hero';
    if (px > 110 * hy('mid')) return 'mid';
    if (px > 24 * hy('low')) return 'low';
    return 'far';
  }
  function camChanged(camera) {
    const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, L = S.lastCam; let ch = false;
    for (let i = 0; i < 16; i++) if (L[i] !== e[i]) { ch = true; L[i] = e[i]; }
    if (L[16] !== p[0] + p[5]) { ch = true; L[16] = p[0] + p[5]; }
    return ch;
  }
  const handle = {
    object,
    update(dt = 1 / 60, camera) {
      if (S.copyQueue.length) { const t0 = performance.now(); while (S.copyQueue.length && performance.now() - t0 < 6) spawnCopy(S.copyQueue.shift()); } // copies build in slices, never while the user waits
      for (const c of S.children) c.update(dt, camera);
      if (!camera) return;
      if (SUN.night !== null && V.night !== SUN.night) V.night = SUN.night;
      try { syncLamps(); } catch (e) { if (!LAMPS.err) { LAMPS.err = String(e?.message ?? e); console.warn('[villa lamps]', e); } }   /* a lamp never stops the house */
      const moved = camChanged(camera);
      if (!moved && !S.fade && !S.queued.size && !S.pendingInterior && !placedChanged()) return; // still: nothing to do
      object.updateWorldMatrix(true, false); V.groundY = object.matrixWorld.elements[13];
      const want = chooseLevel(camera);
      if (want !== S.level) { if (!show(want)) S.queued.add(want); }
      // heavy builds: one per frame across all villas
      if (S.queued.size && performance.now() - HEAVY.t > 12) {
        const l = [...S.queued][0]; S.queued.delete(l);
        if (!S.built[l]) { buildLevel(l); HEAVY.t = performance.now(); }
        if (l === chooseLevel(camera)) show(l);
      }
      // interior near
      const near = S.level === 'hero' && S.k.interior && (S.dist ?? 1e9) < S.k.interiorNear * (S.plan?.grow?.plan || 1);
      if (near) { tmpCam.copy(camera.position); object.worldToLocal(tmpCam); S.camLY = tmpCam.y; }
      const rebanded = near && S.interior && !S.job && S.interior.bandKey !== 'all' && S.interior.bandKey !== bandKey();
      if (near && (!S.interior || S.job || rebanded)) { S.pendingInterior = true; if (performance.now() - HEAVY.t > 12 && S.fade === null) { if (!S.job) S.job = interiorJob(); else stepInterior(S.job, 5); HEAVY.t = performance.now(); if (S.interior && !S.job) S.pendingInterior = false; } }
      else if (S.interior && ((S.dist ?? 0) > S.k.interiorNear * 1.6 * (S.plan?.grow?.plan || 1) || S.level !== 'hero')) { dropInterior(); S.pendingInterior = false; }
      else S.pendingInterior = false;
      if (S.interior) interiorShadowSync();
      if (S.interior && moved) cullRooms(camera);
      if (S.fade) { // wall clock, not frames: a fade takes 0.35 s however often the app draws
        S.fade.t = Math.min(1, (performance.now() - S.fade.t0) / 350);
        setFade(S.fade.to.group, S.fade.t); setFade(S.fade.from.group, 1 + S.fade.t);
        if (S.fade.t >= 1) finishFade();
      }
      rebatch();
    },
    set(changes = {}) {
      let scope = false;
      for (const [key, val] of Object.entries(changes)) {
        if (key === 'seed') { S.seed = val; scope = 'plan'; continue; }
        if (S.params[key] === val) continue; S.params[key] = val;
        const r = schema[key]?.rebuilds; if (r === 'plan') scope = 'plan'; else if (r === 'geo' && scope !== 'plan') scope = 'geo';
        else if (['frameColour', 'shutterColour', 'wallColour', 'concreteTone', 'paving', 'roofColour', 'poolTile'].includes(key) && !scope) scope = 'blocks';
        if (key === 'level') S.want = val;
      }
      if (scope === 'plan' || scope === 'geo') rebuild(scope);
      else { const raw = resolveKnobs(S.params, S.seed); S.raw = raw; S.k = new Proxy(raw, { get: (t, p) => { if (typeof p === 'string') S.used?.add(p); return t[p]; } }); refreshValues();
        if (scope === 'blocks') { for (const l of ['low', 'far']) { const was = S.level === l; S.built[l].group.removeFromParent(); disposeGroup(S.built[l].group); delete S.built[l]; buildLevel(l); if (was) { S.level = null; show(l, true); } }
          if (changes.frameColour || changes.shutterColour) for (const l of ['hero', 'mid']) if (S.built[l]) { const was = S.level === l; const hadInt = !!S.interior; dropInterior(); S.built[l].group.removeFromParent(); disposeGroup(S.built[l].group); delete S.built[l]; buildLevel(l); if (was) { S.level = null; show(l, true); } if (hadInt) S.pendingInterior = true; } }
      }
      if (changes.level) { S.want = changes.level; if (S.want !== 'auto') { if (!S.built[S.want]) buildLevel(S.want); show(S.want, true); } }
      return { rebuilt: scope };
    },
    setPalette(p) {
      if (!p?.colours?.length) return;
      const roles = { wall: 'wallColour', concrete: 'concreteTone', frame: 'frameColour', shutter: 'shutterColour', trim: 'trimColour', roof: 'roofColour', glass: 'glassTint', paving: 'paving', pool: 'poolTile' }, ch = {};
      const free = [];
      for (const c of p.colours) { const r = c.role && (roles[c.role] || (schema[c.role]?.type === 'color' ? c.role : null)); if (r) ch[r] = c.hex; else free.push(c); }
      const lum = h => { const n = parseInt(h.slice(1), 16); return 0.3 * (n >> 16 & 255) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255); };
      free.sort((a, b) => lum(b.hex) - lum(a.hex)); const order = ['wallColour', 'paving', 'trimColour', 'roofColour', 'shutterColour', 'frameColour'];
      free.forEach((c, i) => { const r = i === free.length - 1 && free.length > 1 ? 'frameColour' : order[i]; if (r && !(r in ch)) ch[r] = c.hex; });
      return handle.set(ch);
    },
    setLevel(l) { return handle.set({ level: l }); },
    // copies: a small variant set (3 to 6, the `variants` knob) built once each and shared by every copy; per copy only a turn, a slight tilt, a small scale change and a colour variation. Built in slices.
    instances(points = [], { variants } = {}) {
      for (const c of S.children) { c.object.removeFromParent(); c.dispose(); } S.children = []; S.copyQueue = [];
      const nv = Math.max(1, Math.min(6, variants ?? S.k.variants ?? 4)), base = { ...S.params }; delete base.level;
      for (const [i, p] of points.entries()) S.copyQueue.push({ i, p, seed: p.seed ?? hash(S.seed, i % nv), params: { ...base, ...(p.params || {}) } });
      return S.children;
    },
    prebuild(levels = LEVELS) { for (const l of levels) if (!S.built[l]) buildLevel(l); },
    _job() { return { job: !!S.job, slices: S.job?.slices, pending: S.pendingInterior, fade: !!S.fade, heavy: performance.now() - HEAVY.t, interior: !!S.interior }; },
    /* a still camera skips the update; the settle raised the interior distance and asks for one look */
    wake() { S.pendingInterior = true; },
    interiorNow() { if (!S.built.hero) buildLevel('hero'); if (S.level !== 'hero') show('hero', true); if (!S.interior) buildInteriorNow(); },
    stats() {
      const levels = {}; for (const l of LEVELS) if (S.built[l]) levels[l] = { triangles: S.built[l].tris, draws: S.built[l].draws, ms: +S.built[l].ms.toFixed(1) };
      if (S.interior) levels.interior = { triangles: S.interior.tris, draws: S.interior.draws, ms: +S.interior.ms.toFixed(1), slices: S.interior.slices || 1, maxSlice: +(S.interior.maxSlice ?? S.interior.ms).toFixed(1), first: +(S.interior.first ?? 0).toFixed(1), worst: S.interior.worst };
      const cur = S.level ? S.built[S.level] : null, inT = S.level === 'hero' && S.interior ? S.interior : { tris: 0, draws: 0 };
      const P = S.plan, own = { level: S.level, want: S.want, triangles: (cur?.tris || 0) + inT.tris, draws: (cur?.draws || 0) + inT.draws, levels, px: S.px && +S.px.toFixed(0), dist: S.dist && +S.dist.toFixed(1),
        openings: P.openings.filter(o => o.kind !== 'passage').length, rooms: P.rooms.length, slots: P.slots.length, fixtures: P.fixtures.length, volumes: P.volumes.length, interior: !!S.interior };
      if (S.children.length) { own.children = S.children.length; for (const c of S.children) { const s = c.stats(); own.triangles += s.triangles; own.draws += s.draws; } }
      return own;
    },
    get plan() { return S.plan; }, get knobs() { return { ...S.raw }; }, usedKnobs() { return [...(S.used || [])]; }, get seed() { return S.seed; },
    slots() { return S.plan.slots; },
    interiorData() { const H = S.H; if (!H) return null; return { style: H.style, lights: H.lights, presets: LIGHT_PRESETS, placeholders: H.slots, views: H.views, cells: H.cells,
      paint: S.plan.paint || null, parts: [...H.parts.values()].map(p => ({ name: p.name, room: p.rid, material: p.mat, fixed: p.fixed, emissive: p.emissive, group: p.group })), movables: H.movables.map(m => ({ id: m.id, room: m.room, kind: m.kind, pivot: m.pivot, axis: m.axis, direction: m.dir, travel: m.travel })), visibleRooms: S.visibleRooms }; }, cuts() { return S.plan.cuts; }, lamps() { return S.plan.lamps; },
    groups() { return { ...Object.fromEntries(Object.entries(S.built).map(([l, b]) => [l, b.group])), interior: S.interior?.group }; },
    materials: M, values: V,
    /* how far towards dusk the scene's sun is (0 day, 1 dusk and night): the room lamps' level between lampDay and full */
    setLampLight(dusk) { if (LAMPS.dusk !== dusk) { LAMPS.dusk = dusk; syncLamps(true); } },
    lamps: () => ({ n: LAMPS.list.length, level: V.lampsOn, rooms: [...new Set(LAMPS.list.map((l) => l.room))].length, list: LAMPS.list.map((l) => ({ room: l.room, kind: l.def.kind, lumens: Math.round(l.def.lumens), name: l.def.name })) }),
    dispose() { clearLamps(); for (const c of S.children) c.dispose(); S.copyQueue = []; clearTimeout(S.fadeTimer); unbatch(); disposeLevels(); object.removeFromParent(); },
  };
  rebuild('plan');
  if (palette) handle.setPalette(palette);
  if (params.level && params.level !== 'auto') handle.setLevel(params.level);
  return handle;
}
export default { meta, schema, contract, PRESETS, create };
export { STYLES, sampleStyle };
