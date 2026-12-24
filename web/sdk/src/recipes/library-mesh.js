// library-mesh.js: ANY LIBRARY MESH AS A CARPET MEMBER. The Library's meshes (generated and imported models: asset kind mesh, a ladder of GLB levels Q0... M, and the saved playground items) become members of a layered carpet through the path every other recipe member takes (recipe-members.js): id 'r:lib:<asset id>', built ONCE (one shared kind however many placements), every material part flattened into its own geometry (a bench's wood and its iron ends, a blossom tree's trunk and its heads: every part stays), drawn as instances on the LOD service (the real mesh near, a clustered one mid, an impostor far for anything tall) and, where the part qualifies, on the meshlet route (lod.solid.take; the asset's `meshlet` stamp says whether it was checked: ready true / false / absent). Share, size range, clumping, colours come from the layer's member row; sink, align and turn from member-knobs.js (MESH_KNOBS). LIB, memberIdOf(assetId), isLibraryMember(id), assetIdOf(id|pid) the ids ('lib:' is the preset id inside 'r:...') isMeshAsset(a) an index or asset entry a carpet can take (kind mesh with levels, or a saved item with a GLB ladder) pickLevel(levels, { meshlet }) -> { name, tris, file } the level to load: the richest within the cap (60 k triangles, 120 k when its meshlet stamp is ready), else the lightest heightOf(asset) -> m the member's height (size_m[1]) buildLibraryMesh(THREE, asset, { load(url) -> Promise<{ scene } | null>, base(asset) -> url prefix }) -> { object, main, size, level, meshlet, dispose } | null object: a Group stood on the ground at the origin (centred, lowest point at 0, fitted to size_m height), every material its own mesh (a multi-material mesh is split by its groups) meshMemberCards(items, { query }) -> the picker's rows: a PROCEDURAL element is not a Library mesh here:
export const LIB = 'lib:';
export const memberIdOf = (assetId) => 'r:' + LIB + assetId;
export const isLibraryMember = (id) => typeof id === 'string' && id.startsWith('r:' + LIB);
export const assetIdOf = (id) => String(id).replace(/^r:/, '').replace(/^lib:/, '');
const LADDER = ['Q0', 'Q1', 'Q2', 'XS', 'S', 'M'], CAP = 60000, CAP_MESHLET = 120000;

/*
 * A CARPET MEMBER IS AT MOST CARPET_TRIS TRIANGLES at the level it is drawn with (it is repeated hundreds of times); the richest level within it is taken.
 * carpetFit(asset) -> { ok, level, tris, why }: why is the plain words for a refusal (its lightest level is still over the line), shown at the pick, never a silent drop
 */
export const CARPET_TRIS = 20000;
export function carpetFit(a) {
  const lv = a?.levels; if (!lv || (Array.isArray(lv) ? !lv.length : !Object.keys(lv).length)) return { ok: false, level: null, tris: null, why: 'It has no model to draw yet' };
  const p = pickLevel(lv, { cap: CARPET_TRIS }); if (!p) return { ok: false, level: null, tris: null, why: 'It has no model to draw yet' };
  if (p.tris != null && +p.tris > CARPET_TRIS) return { ok: false, level: p.name, tris: +p.tris, why: 'Its lightest model is ' + Math.round(p.tris / 1000) + ' k triangles, too heavy to repeat over a carpet (the line is ' + CARPET_TRIS / 1000 + ' k)' };
  return { ok: true, level: p.name, tris: p.tris ?? null, why: '' };
}
export function isMeshAsset(a) {
  if (!a || !a.id) return false;
  const k = a.kind ?? a.type; if (a.status && a.status !== 'ready') return false;
  if (k !== 'mesh' && k !== 'model' && k !== 'item' && !/^mine-/.test(a.id)) return false;
  const lv = a.levels; return Array.isArray(lv) ? lv.length > 0 : !!lv && Object.keys(lv).length > 0;
}

/** levels: the asset's { Q0: { file, tris, bytes }, ... } (a list of names has no sizes: the first of the ladder that is there is taken) */
export function pickLevel(levels, o = {}) {
  const cap = o.cap > 0 ? o.cap : o.meshlet === true ? CAP_MESHLET : CAP;   /* a caller's own cap (a carpet member: CARPET_TRIS) */
  if (Array.isArray(levels)) { const n = LADDER.find((x) => levels.includes(x)) ?? levels[0]; return n ? { name: n, tris: null, file: n + '.glb' } : null; }
  const names = LADDER.filter((n) => levels?.[n]?.file); if (!names.length) return null;
  const tri = (n) => +levels[n].tris || 0;
  let best = null; for (const n of names) if (tri(n) <= cap && (!best || tri(n) >= tri(best))) best = n;
  if (!best) best = names.reduce((a, n) => (tri(n) < tri(a) ? n : a), names[0]);
  return { name: best, tris: levels[best].tris ?? null, file: levels[best].file };
}
export const heightOf = (a) => { const h = +(Array.isArray(a?.size_m) ? a.size_m[1] : NaN); return h > 0 ? h : null; };

/** a mesh with several materials as one mesh per material (flattenObject skips an array material): its groups become meshes, sharing the geometry's buffers through a sub-geometry */
function splitMulti(THREE, root) {
  const multi = []; root.traverse((m) => { if (m.isMesh && Array.isArray(m.material)) multi.push(m); });
  for (const m of multi) {
    const g = m.geometry, groups = g.groups?.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : g.attributes.position.count, materialIndex: 0 }], par = m.parent; if (!par) continue;
    for (const gr of groups) {
      const mat = m.material[gr.materialIndex ?? 0]; if (!mat) continue;
      const sub = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) sub.setAttribute(n, a);
      const src = g.index, idx = []; for (let i = gr.start; i < gr.start + gr.count; i++) idx.push(src ? src.getX(i) : i);
      sub.setIndex(idx); const c = new THREE.Mesh(sub, mat); c.name = (m.name || 'part') + '.' + (gr.materialIndex ?? 0); c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); par.add(c);
    }
    par.remove(m);
  }
}

/** the mean colour of a built object as a hex: vertex colours when a part has them, else the material's colour, weighted by triangles */
export function meanHex(THREE, root) {
  let r = 0, g = 0, b = 0, w = 0;
  root.traverse((m) => {
    if (!m.isMesh || !m.geometry?.attributes?.position) return; const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, C = m.geometry.attributes.color;
    let c = [1, 1, 1]; if (C) { let a = 0, bb = 0, cc = 0; const step = Math.max(1, Math.floor(C.count / 200)); let k = 0; for (let i = 0; i < C.count; i += step) { a += C.getX(i); bb += C.getY(i); cc += C.getZ(i); k++; } c = [a / k, bb / k, cc / k]; }
    const col = m.material?.color; if (col) c = [c[0] * col.r, c[1] * col.g, c[2] * col.b];
    r += c[0] * n; g += c[1] * n; b += c[2] * n; w += n;
  });
  if (!(w > 0)) return '#9a8f86';
  const q = (v) => Math.round(Math.max(0, Math.min(1, v / w)) * 255).toString(16).padStart(2, '0'); return '#' + q(r) + q(g) + q(b);
}

export async function buildLibraryMesh(THREE, asset, o = {}) {
  const lv = pickLevel(asset?.levels, { meshlet: asset?.meshlet?.ready, ...(o.cap > 0 ? { cap: o.cap } : {}) }); if (!lv) return null; if (o.cap > 0 && +lv.tris > o.cap) return null;   /* over the carpet cap at its lightest: no member (carpetFit said why at the pick) */
  const url = (o.base ? o.base(asset) : '') + lv.file, gltf = await o.load(url); if (!gltf?.scene) return null;
  const root = new THREE.Group(); root.name = 'library-mesh-' + asset.id; root.add(gltf.scene); splitMulti(THREE, root);
  root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root); if (bb.isEmpty()) return null;
  const nat = bb.max.y - bb.min.y, want = o.height ?? heightOf(asset) ?? nat, k = nat > 1e-6 ? want / nat : 1, c = bb.getCenter(new THREE.Vector3());
  const stand = new THREE.Group(); stand.name = root.name; stand.add(root); root.scale.setScalar(k); root.position.set(-c.x * k, -bb.min.y * k, -c.z * k); stand.updateMatrixWorld(true);
  let tris = 0; stand.traverse((m) => { if (m.isMesh && m.geometry?.attributes?.position) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  return { object: stand, main: meanHex(THREE, stand), size: want, level: lv.name, tris, meshlet: asset?.meshlet ?? null, dispose() { /* the shared kind owns the geometry once flattened */ } };
}

/** the picker's rows for the carpet maker's Add member: the Library's meshes with their picture, triangles and meshlet state, matched to a search, grouped by category */
export function meshMemberCards(items, o = {}) {
  const q = String(o.query ?? '').toLowerCase().split(/\s+/).filter(Boolean), out = [];
  for (const a of items ?? []) {
    if (!isMeshAsset(a)) continue; const hay = [a.name, a.category, ...(a.tags ?? []), a.description ?? ''].join(' ').toLowerCase();
    if (q.length && !q.every((w) => hay.includes(w))) continue;
    out.push({ id: memberIdOf(a.id), assetId: a.id, name: String(a.name ?? a.id).replace(/ · .*$/, ''), category: a.category ?? 'model', thumb: a.thumb ?? a.thumbnail ?? 'thumb.webp', tris: a.tris ?? null, meshlet: a.meshlet?.ready ?? null, group: a.category ?? 'model' });
  }
  return out.sort((x, y) => x.group.localeCompare(y.group) || x.name.localeCompare(y.name));
}
