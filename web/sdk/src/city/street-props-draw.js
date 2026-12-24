// Draws what street-props.js planned: ONE InstancedMesh per material of each prop type (a furniture preset from the Library, or a SimReady collection item), plus the road markings as one mesh. const D = await drawStreetProps({ THREE, TSL, lib, lodService }, R, { presets: Map(id -> { recipe, params }), furn: the furniture index module, loadGlb: async (libraryId) -> THREE.Object3D, maxFence, signal }) D.group (add it where the settlement's details group goes, in the plan's frame), D.stats { kinds: { kind: count }, types, draws, triangles, markings: { quads, triangles }, fallback }, D.dispose() Nothing here is a primitive stand-in: a prop is its Library preset's own geometry (the furniture recipe, built once per preset at lod 1) or the dataset's own GLB (Q0, the lowest level). A preset that is not a plain mesh set (its recipe makes instanced or LOD meshes itself) is cloned, not instanced, up to 24 copies. Trees and shrubs are NOT drawn here: they go into the plan's greenery for the forest stack. Still things cost nothing (F-rules): matrixAutoUpdate off, no per-frame work, one draw per material per type, shadows are cast by the nearest types only (lamps, signals, shelters).
const MAX = { fence: 900, bollard: 400, bin: 600 }, CASTS = new Set(['signal', 'busstop', 'pole', 'lamp', 'vehicle', 'bench', 'planter']);
export async function drawStreetProps(env, R, o = {}) {
  const { THREE } = env, group = new THREE.Group(); group.name = 'street props'; const stats = { kinds: {}, types: 0, draws: 0, triangles: 0, markings: { quads: 0, triangles: 0 }, fallback: 0, missing: [] };
  const tpl = new Map(), cx = o.centre?.x ?? 0, cz = o.centre?.z ?? 0, per = new Map();
  for (const p of R.props) { const key = p.preset ?? p.model; if (!key) continue; (per.get(key) ?? per.set(key, []).get(key)).push(p); }
  const sortNear = (a) => a.sort((u, v) => Math.hypot(u.x - cx, u.z - cz) - Math.hypot(v.x - cx, v.z - cz));
  const collect = (root) => { root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root), parts = []; let plain = true; root.traverse((m) => { if (!m.geometry || !(m.isMesh || m.isInstancedMesh)) return; if (m.isInstancedMesh || m.isSkinnedMesh || m.isLOD) plain = false; parts.push({ geometry: m.geometry, material: m.material, matrix: m.matrixWorld.clone() }); }); return { parts, plain, box }; };
  const build = async (key) => {
    if (key.startsWith('simready-') || key.startsWith('lib:')) { const root = await o.loadGlb?.(key.replace(/^lib:/, ''));   /* 'lib:<id>' is any Library prop's own GLB (the open spaces' bench and statue) */ if (!root) return null; const t = collect(root); t.lift = Number.isFinite(t.box.min.y) ? -t.box.min.y : 0; t.dim = Math.max(t.box.max.x - t.box.min.x, t.box.max.y - t.box.min.y, t.box.max.z - t.box.min.z) || 1; return t; }
    const q = o.presets?.get(key); if (!q || !o.furn) return null; const f = o.furn.createFurniture({ THREE, TSL: env.TSL, lib: env.lib, botany: null, lodService: env.lodService ?? null }, q.recipe, q.params, { lod: 1 }); const t = collect(f.group); t.lift = 0; t.make = f; return t;
  };
  const M = new THREE.Matrix4(), P = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  for (const [key, listRaw] of per) {
    if (o.signal?.aborted) break; const kind = listRaw[0].kind; let list = sortNear(listRaw.slice()); const cap = MAX[kind] ?? 4000; if (list.length > cap) list = list.slice(0, cap);
    let t = null; try { t = await build(key); } catch (e) { t = null; } if (!t || !t.parts.length) { stats.missing.push(key); continue; }
    stats.kinds[kind] = (stats.kinds[kind] ?? 0) + list.length; stats.types++;
    if (!t.plain) { stats.fallback++; for (const p of list.slice(0, 24)) { const c = t.make?.group.clone(true); if (!c) break; c.position.set(p.x, p.y, p.z); c.rotation.y = p.yaw; c.matrixAutoUpdate = false; c.updateMatrix(); group.add(c); } continue; }
    for (const part of t.parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, list.length); im.name = 'street ' + kind; im.castShadow = CASTS.has(kind); im.receiveShadow = true; im.matrixAutoUpdate = false;
      list.forEach((p, i) => { Q.setFromAxisAngle(UP, p.yaw); const s = p.fit ? p.fit / (t.dim || 1) : (p.scale ?? 1); S.set(s, s, s);   /* fit: the longest side in metres (a Library prop's own size is not a street size) */ V.set(p.x, p.y + t.lift * s, p.z); P.compose(V, Q, S); M.multiplyMatrices(P, part.matrix); im.setMatrixAt(i, M); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); group.add(im); stats.draws++; const g = part.geometry; stats.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3 * list.length;
    }
  }
  // the road markings: one mesh, flat quads above the carriageway, vertex colours
  const mk = R.markings; let mat = null, geo = null;
  if (mk && mk.indices.length) {
    geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(mk.positions, 3)); geo.setAttribute('color', new THREE.BufferAttribute(mk.colors, 3)); geo.setIndex(new THREE.BufferAttribute(mk.indices, 1)); geo.computeVertexNormals(); geo.computeBoundingSphere();
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(geo, mat); m.name = 'road markings'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); stats.draws++; stats.markings = { quads: mk.indices.length / 6, triangles: mk.indices.length / 3 }; stats.triangles += mk.indices.length / 3;
  }
  stats.triangles = Math.round(stats.triangles);
  return { group, stats, dispose() { group.removeFromParent(); geo?.dispose(); mat?.dispose(); group.traverse((m) => { if (m.isInstancedMesh) m.dispose?.(); }); } };
}
export default { drawStreetProps };
