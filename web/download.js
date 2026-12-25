// download.js: takes the piece on the stage away as a file. The graphics card works out where every point really stands and what colour it is
// (each point drawn to one pixel with the piece's own material), and that one bake is written as GLB, USDZ, PLY, OBJ or STL. The WebGPU page keeps the live material.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { esc } from '/library-ui.js';
import { guardCompileAsync } from '/sdk/src/speed/compile-guard.js';
import { lockedCompile, RE_ENTER } from '/sdk/src/lens/slice-pace.js';
import { leafTable } from '/sdk/src/recipes/botany/leaf-real.js';
import { breathe, cutLeaves, fewer, isCut, leafPart, pictures, png } from '/download-leaves.js';

export const FORMATS = [
  ['glb', 'GLB', 'Blender, Houdini, Unity, Unreal, three.js'],
  ['usdz', 'USDZ', 'AR on iPhone and iPad'],
  ['ply', 'PLY', 'Points and colours, real leaf shapes'],
  ['obj', 'OBJ', 'Opens nearly everywhere'],
  ['stl', 'STL', 'Shape only, 100 mm tall'],
  ['html', 'WebGPU page', 'One file, still alive in the browser'],
];
const MADE = 'Made with tools.onyro.com', WIDE = 4096, MOST = 4e6;
const enc = (s) => new TextEncoder().encode(s), srgb = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));

// ---- the bake
const shown = (o, root) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === root) break; } return true; };
export function meshesOf(root) {
  const out = []; root.updateWorldMatrix(true, true);
  root.traverse((o) => { if (!o.isMesh || !o.geometry?.attributes?.position || !shown(o, root) || o.userData?.fitSkip || /shadow|grid|ground|plinth|ruler/i.test(o.name || '')) return;
    const g = o.geometry, n = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? (Number.isFinite(g.instanceCount) ? g.instanceCount : Math.min(...Object.values(g.attributes).filter((a) => a.isInstancedBufferAttribute || a.data?.isInstancedInterleavedBuffer).map((a) => a.count))) : 1; if (n > 0) out.push({ o, g, n }); });
  return out;
}
/** draws one still picture with a piece's own transform and one moment in time, and reads it back */
async function shoot(renderer, camera, now, o, n, geo, m, target, W, h) {
  guardCompileAsync(renderer);
  const q = o.isInstancedMesh ? new THREE.InstancedMesh(geo, m, n) : new THREE.Mesh(geo, m); if (o.isInstancedMesh) { q.instanceMatrix = o.instanceMatrix; q.instanceColor = o.instanceColor; } q.userData = o.userData; q.frustumCulled = false; q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.matrix.copy(o.matrixWorld); q.matrixWorld.copy(o.matrixWorld); q.isPoints = !!m.userData.dots;
  const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; s.add(q);
  const aside = (go) => { const was = renderer.getRenderTarget(), wasM = renderer.getMRT?.() ?? null, a = renderer.getClearAlpha(), sh = renderer.shadowMap.enabled; const clock = renderer._nodes?.nodeFrame, live = clock?.time; if (clock) Object.defineProperty(clock, 'time', { get: () => now, set() {}, configurable: true, enumerable: true });   /* every pass sees the piece at one moment, so nothing sways between them */
  renderer.shadowMap.enabled = false; renderer.setMRT?.(null); renderer.setRenderTarget(target); renderer.setClearAlpha(0);
  try { return go(); } finally { if (clock) Object.defineProperty(clock, 'time', { value: live, writable: true, configurable: true, enumerable: true }); renderer.setRenderTarget(was); renderer.setMRT?.(wasM); renderer.setClearAlpha(a); renderer.shadowMap.enabled = sh; } };
  /* the card makes the drawing ready in the background while the page goes on; only then is it drawn */
  await lockedCompile(() => aside(() => { const held = renderer[RE_ENTER]; renderer[RE_ENTER] = true; try { return renderer.compileAsync(s, camera); } finally { renderer[RE_ENTER] = held; } }), 'download'); await breathe();
  /* a point has no size on the screen, so a leaf's close detail would read as full on every corner (pale ribs, brown rims): the points take the plain leaf */
  aside(() => { const G = leafTable(TSL, THREE).gain, was = G.value; if (m.userData.dots) G.value = 0; try { renderer.render(s, camera); } finally { G.value = was; } });
  return renderer.readRenderTargetPixelsAsync(target, 0, 0, W, h);
}
const srcOf = (o) => (Array.isArray(o.material) ? o.material[0] : o.material);
function inks({ o, g }) {
  const src = srcOf(o), { vec3, vec4, float } = TSL;
  return { base: src.colorNode ? vec4(src.colorNode).rgb : src.vertexColors && g.attributes.color ? TSL.materialColor.rgb.mul(TSL.vertexColor().rgb) : TSL.materialColor.rgb, glow: src.emissiveNode ? vec3(src.emissiveNode) : src.emissive ? TSL.materialEmissive : vec3(0), rough: src.roughnessNode ? float(src.roughnessNode) : float(src.roughness ?? 0.6),
    material: () => { const m = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending }); m.fog = false; m.toneMapped = false; m.vertexColors = src.vertexColors && !src.colorNode; if (src.color) m.color = src.color; m.map = src.map ?? null; m.emissive = src.emissive; m.emissiveIntensity = src.emissiveIntensity; m.emissiveMap = src.emissiveMap ?? null; return m; } };
}
/** one mesh's points, read back from the card: { p, nn, c } in the world; no colour (c) for leaves, their picture holds it */
async function points(renderer, camera, { o, g, n }, now, bare) {
  const V = g.attributes.position.count, all = V * n, h = Math.ceil(all / WIDE), src = srcOf(o), { vec4, float } = TSL, I = inks({ o, g });
  const geo = g.isInstancedBufferGeometry ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, a); if (g.isInstancedBufferGeometry) geo.instanceCount = n; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const at = TSL.vertexIndex.add(TSL.instanceIndex.mul(V)).toUint(), x = float(at.mod(WIDE)).add(0.5).div(WIDE).mul(2).sub(1), y = float(1).sub(float(at.div(WIDE)).add(0.5).div(h).mul(2));
  const made = [], target = new THREE.RenderTarget(WIDE, h, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); target.texture.colorSpace = THREE.NoColorSpace;
  const read = async (out) => { const m = I.material(); m.positionNode = src.positionNode ?? null; m.normalNode = src.normalNode ?? null; m.setupModelViewProjection = () => vec4(x, y, 0.5, 1); m.outputNode = out; m.userData.dots = true; made.push(m); return shoot(renderer, camera, now, o, n, geo, m, target, WIDE, h); };
  try {
    const p = await read(vec4(TSL.positionWorld, 1)), nn = await read(vec4(TSL.normalWorldGeometry, 1)), c = bare ? null : await read(vec4(I.base.max(0).add(I.glow.max(0).mul(0.6)), I.rough));
    return { V, all, p, nn, c };
  } finally { target.dispose(); for (const m of made) m.dispose(); }
}
/** the whole piece: [{ name, pos, nor, col (linear 0..1), idx, rough }], its foot at the middle of the floor */
export async function bake({ renderer, camera, root }) {
  const L = meshesOf(root), sum = L.reduce((s, m) => s + m.g.attributes.position.count * m.n, 0); if (!L.length) throw new Error('nothing stands on the stage yet'); if (sum > MOST) throw new Error('this one is too large to take away; try fewer leaves or branches');
  const out = [], box = new THREE.Box3(), v = new THREE.Vector3(), now = renderer._nodes?.nodeFrame?.time ?? 0;
  for (const m of L) {
    await breathe(); const cut = isCut(srcOf(m.o)), { V, all, p, nn, c } = await points(renderer, camera, m, now, cut), pos = new Float32Array(all * 3), nor = new Float32Array(all * 3), col = new Float32Array(cut ? 0 : all * 3); let rough = 0, seen = 0; const mean = [0, 0, 0];
    if (cut) {
      for (let i = 0; i < all; i++) { if (i % 40000 === 0) await breathe(); for (let k = 0; k < 3; k++) { pos[i * 3 + k] = p[i * 4 + k]; nor[i * 3 + k] = nn[i * 4 + k]; } }
      const S = await pictures(m, { ...inks(m), draw: (o, g, geo, mat, t, W, H) => shoot(renderer, camera, now, o, 1, geo, mat, t, W, H) }), part = await leafPart(m.o.name || 'leaves', S, pos, nor, V, m.n, Math.min(1, Math.max(0.04, srcOf(m.o).roughness ?? 0.7))); if (!part.idx.length) continue; for (let i = 0; i < part.pos.length; i += 3) box.expandByPoint(v.set(part.pos[i], part.pos[i + 1], part.pos[i + 2])); out.push(part); continue;
    }
    for (let i = 0; i < all; i++) { if (i % 40000 === 0) await breathe(); let good = true; for (let k = 0; k < 3; k++) { pos[i * 3 + k] = p[i * 4 + k]; nor[i * 3 + k] = nn[i * 4 + k]; const x = c[i * 4 + k]; col[i * 3 + k] = x; if (!Number.isFinite(x)) good = false; } if (good) { for (let k = 0; k < 3; k++) mean[k] += (col[i * 3 + k] = Math.min(1, Math.max(0, col[i * 3 + k]))); rough += Number.isFinite(c[i * 4 + 3]) ? c[i * 4 + 3] : 0.6; seen++; } else col[i * 3] = NaN; }
    for (let k = 0; k < 3; k++) mean[k] /= seen || 1; for (let i = 0; i < all; i++) if (Number.isNaN(col[i * 3])) for (let k = 0; k < 3; k++) col[i * 3 + k] = mean[k];
    const ix = m.g.index?.array ?? null, r0 = m.g.drawRange, total = ix ? ix.length : V, from = Math.min(r0.start, total), to = Math.min(total, from + (Number.isFinite(r0.count) ? r0.count : total)), one = Math.floor((to - from) / 3), idx = new Uint32Array(one * 3 * m.n); let w = 0;
    const flip = m.o.matrixWorld.determinant() < 0;
    for (let q = 0; q < m.n; q++) for (let t = 0; t < one; t++) { if (t % 40000 === 0) await breathe(); const a = (ix ? ix[from + t * 3] : from + t * 3) + q * V, b = (ix ? ix[from + t * 3 + 1] : from + t * 3 + 1) + q * V, d = (ix ? ix[from + t * 3 + 2] : from + t * 3 + 2) + q * V;
      const A = a * 3, B = b * 3, D = d * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[D] - pos[A], vy = pos[D + 1] - pos[A + 1], vz = pos[D + 2] - pos[A + 2], area = (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2; if (!(area > 1e-24)) continue;
      idx[w++] = a; idx[w++] = flip ? d : b; idx[w++] = flip ? b : d; }
    if (!w) continue; const part = pack({ name: m.o.name || 'part', pos, nor, col, idx: idx.slice(0, w), rough: Math.min(1, Math.max(0.04, rough / (seen || 1))) }); for (let i = 0; i < part.pos.length; i += 3) box.expandByPoint(v.set(part.pos[i], part.pos[i + 1], part.pos[i + 2])); if (m.g.isInstancedBufferGeometry && m.o.material.positionNode) normals(part); out.push(part);
  }
  if (!out.length) throw new Error('nothing stands on the stage yet');
  const mid = box.getCenter(new THREE.Vector3()); for (const g of out) { for (let i = 0; i < g.pos.length; i += 3) { if (i % 90000 === 0) await breathe(); g.pos[i] -= mid.x; g.pos[i + 1] -= box.min.y; g.pos[i + 2] -= mid.z; const l = Math.hypot(g.nor[i], g.nor[i + 1], g.nor[i + 2]) || 1; if (l > 0.5) { g.nor[i] /= l; g.nor[i + 1] /= l; g.nor[i + 2] /= l; } else { g.nor[i] = 0; g.nor[i + 1] = 1; g.nor[i + 2] = 0; } } }
  out.size = box.getSize(new THREE.Vector3()); return out;
}
/** only the points a triangle uses */
function pack(g) { const n = g.pos.length / 3, to = new Int32Array(n).fill(-1); let k = 0; for (let i = 0; i < g.idx.length; i++) { const a = g.idx[i]; if (to[a] < 0) to[a] = k++; g.idx[i] = to[a]; } if (k === n) { /* same count, maybe a new order */ } const P = new Float32Array(k * 3), N = new Float32Array(k * 3), C = new Float32Array(k * 3); for (let i = 0; i < n; i++) { const j = to[i]; if (j < 0) continue; for (let q = 0; q < 3; q++) { P[j * 3 + q] = g.pos[i * 3 + q]; N[j * 3 + q] = g.nor[i * 3 + q]; C[j * 3 + q] = g.col[i * 3 + q]; } } let uv = g.uv; if (uv) { uv = new Float32Array(k * 2); for (let i = 0; i < n; i++) if (to[i] >= 0) { uv[to[i] * 2] = g.uv[i * 2]; uv[to[i] * 2 + 1] = g.uv[i * 2 + 1]; } } return { ...g, pos: P, nor: N, col: C, uv }; }
function normals(g) { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); t.setIndex(new THREE.BufferAttribute(g.idx, 1)); t.computeVertexNormals(); g.nor = t.attributes.normal.array; }

// ---- the writers
export async function glb(parts, name) {
  const bin = [], views = [], acc = [], meshes = [], mats = [], images = [], textures = []; let at = 0;
  const put = (a, target) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); views.push({ buffer: 0, byteOffset: at, byteLength: b.length, target }); bin.push(b); at += b.length; const pad = (4 - (at % 4)) % 4; if (pad) { bin.push(new Uint8Array(pad)); at += pad; } return views.length - 1; };
  for (const [i, g] of parts.entries()) { await breathe(); const n = g.pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < g.pos.length; k++) { const q = k % 3; if (g.pos[k] < lo[q]) lo[q] = g.pos[k]; if (g.pos[k] > hi[q]) hi[q] = g.pos[k]; }
    let look = {}, uv = {}; if (g.tex) { const im = await png(g.tex); images.push({ name: g.name, mimeType: 'image/png', bufferView: put(im) }); textures.push({ source: images.length - 1, sampler: 0 }); look = { alphaMode: 'MASK', alphaCutoff: 0.5 }; }
    const C = new Uint16Array(n * 4); for (let k = 0; k < n; k++) { for (let q = 0; q < 3; q++) C[k * 4 + q] = Math.round(g.col[k * 3 + q] * 65535); C[k * 4 + 3] = 65535; }
    const a0 = acc.length; acc.push({ bufferView: put(g.pos, 34962), componentType: 5126, count: n, type: 'VEC3', min: lo, max: hi }, { bufferView: put(g.nor, 34962), componentType: 5126, count: n, type: 'VEC3' }, { bufferView: put(C, 34962), componentType: 5123, normalized: true, count: n, type: 'VEC4' }, { bufferView: put(g.idx, 34963), componentType: 5125, count: g.idx.length, type: 'SCALAR' }); if (g.tex) { uv = { TEXCOORD_0: acc.length }; acc.push({ bufferView: put(g.uv, 34962), componentType: 5126, count: n, type: 'VEC2' }); }
    mats.push({ name: `${name} ${i + 1}`, doubleSided: true, ...look, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], ...(g.tex ? { baseColorTexture: { index: textures.length - 1 } } : {}), metallicFactor: 0, roughnessFactor: +g.rough.toFixed(3) } }); meshes.push({ name: g.name, primitives: [{ attributes: { POSITION: a0, NORMAL: a0 + 1, ...(g.tex ? uv : { COLOR_0: a0 + 2 }) }, indices: a0 + 3, material: i }] }); }
  let J = enc(JSON.stringify({ asset: { version: '2.0', generator: MADE }, scene: 0, scenes: [{ name, nodes: [0] }], nodes: [{ name, children: meshes.map((_, i) => i + 1) }, ...meshes.map((m, i) => ({ name: m.name, mesh: i }))], meshes, materials: mats, ...(images.length ? { images, textures, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }] } : {}), accessors: acc, bufferViews: views, buffers: [{ byteLength: at }] })); const pad = (4 - (J.length % 4)) % 4; if (pad) { const q = new Uint8Array(J.length + pad).fill(32); q.set(J); J = q; }
  return new Blob([new Uint32Array([0x46546c67, 2, 12 + 8 + J.length + 8 + at, J.length, 0x4e4f534a]), J, new Uint32Array([at, 0x004e4942]), ...bin], { type: 'model/gltf-binary' });
}
const count = (parts) => [parts.reduce((s, g) => s + g.pos.length / 3, 0), parts.reduce((s, g) => s + g.idx.length / 3, 0)];
export async function ply(parts, name) {
  const [V, T] = count(parts), head = enc(`ply\nformat binary_little_endian 1.0\ncomment ${name}\ncomment ${MADE}\nelement vertex ${V}\n${['x', 'y', 'z', 'nx', 'ny', 'nz'].map((k) => 'property float ' + k).join('\n')}\n${['red', 'green', 'blue'].map((k) => 'property uchar ' + k).join('\n')}\nelement face ${T}\nproperty list uchar uint vertex_indices\nend_header\n`);
  const a = new DataView(new ArrayBuffer(V * 27)), f = new DataView(new ArrayBuffer(T * 13)); let p = 0, q = 0, o = 0;
  for (const g of parts) { for (let i = 0; i < g.pos.length; i += 3, p += 27) { if (i % 60000 === 0) await breathe(); for (let k = 0; k < 3; k++) { a.setFloat32(p + k * 4, g.pos[i + k], true); a.setFloat32(p + 12 + k * 4, g.nor[i + k], true); a.setUint8(p + 24 + k, srgb(g.col[i + k])); } } for (let i = 0; i < g.idx.length; i += 3, q += 13) { if (i % 60000 === 0) await breathe(); f.setUint8(q, 3); for (let k = 0; k < 3; k++) f.setUint32(q + 1 + k * 4, g.idx[i + k] + o, true); } o += g.pos.length / 3; }
  return new Blob([head, a.buffer, f.buffer], { type: 'application/octet-stream' });
}
export async function obj(parts, name) {
  const out = [enc(`# ${name}\n# ${MADE}\n# colours stand after each point (x y z r g b)\n`)]; let o = 1, u = 1, s = [], bytes = 0; const flush = () => { const t = enc(s.join('\n') + '\n'); bytes += t.length; out.push(t); s = []; }, push = (l) => { s.push(l); if (s.length > 9000) flush(); }, n4 = (x) => Math.round(x * 1e4) / 1e4, n5 = (x) => Math.round(x * 1e5) / 1e5, pics = [], mtl = [`# ${name}\n# ${MADE}`]; if (parts.some((g) => g.tex)) push('mtllib leaves.mtl');
  for (const [j, g] of parts.entries()) { push(`o ${g.name.replace(/\s+/g, '_')}_${j + 1}`); push(`usemtl part${j + 1}`); mtl.push(`newmtl part${j + 1}\nKd 1 1 1\nKs 0.04 0.04 0.04\nNs ${Math.round((1 - g.rough) * 200)}`); if (g.tex) { mtl.push(`map_Kd leaves${j + 1}.png\nmap_d -imfchan m leaves${j + 1}.png`); pics.push([`leaves${j + 1}.png`, await png(g.tex)]); }
    for (let i = 0; i < g.pos.length; i += 3) { if (i % 9000 === 0) await breathe(); push(`v ${n5(g.pos[i])} ${n5(g.pos[i + 1])} ${n5(g.pos[i + 2])}` + (g.tex ? '' : ` ${n4(srgb(g.col[i]) / 255)} ${n4(srgb(g.col[i + 1]) / 255)} ${n4(srgb(g.col[i + 2]) / 255)}`)); } for (let i = 0; i < g.nor.length; i += 3) { if (i % 9000 === 0) await breathe(); push(`vn ${n4(g.nor[i])} ${n4(g.nor[i + 1])} ${n4(g.nor[i + 2])}`); } if (g.tex) for (let i = 0; i < g.uv.length; i += 2) { if (i % 9000 === 0) await breathe(); push(`vt ${n5(g.uv[i])} ${n5(1 - g.uv[i + 1])}`); }
    for (let i = 0; i < g.idx.length; i += 3) { if (i % 9000 === 0) await breathe(); push('f ' + [0, 1, 2].map((k) => { const a = g.idx[i + k]; return `${a + o}/${g.tex ? a + u : ''}/${a + o}`; }).join(' ')); } o += g.pos.length / 3; if (g.tex) u += g.uv.length / 2; } flush();
  if (!pics.length && bytes < 4e7) return new Blob(out, { type: 'text/plain' }); 
  return new Blob([await zip([['piece.obj', out], ...(pics.length ? [['leaves.mtl', enc(mtl.join('\n') + '\n')], ...pics] : [])], true)], { type: 'application/zip' });
}
/** Z up, 100 mm tall */
export async function stl(parts, name) {
  const [, T] = count(parts), b = new DataView(new ArrayBuffer(84 + T * 50)), k = 100 / Math.max(1e-6, parts.size.y); enc(`${name}. ${MADE}`.replace(/^solid/i, 'Solid').slice(0, 79)).forEach((c, i) => { if (i < 80) b.setUint8(i, c); }); b.setUint32(80, T, true); let p = 84;
  for (const g of parts) for (let i = 0; i < g.idx.length; i += 3, p += 50) { if (i % 30000 === 0) await breathe(); const v = [0, 1, 2].map((q) => { const a = g.idx[i + q] * 3; return [g.pos[a] * k, -g.pos[a + 2] * k, g.pos[a + 1] * k]; }), u = v[1].map((x, q) => x - v[0][q]), w = v[2].map((x, q) => x - v[0][q]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; n.map((x) => x / l).concat(...v).forEach((x, q) => b.setFloat32(p + q * 4, x, true)); }
  return new Blob([b.buffer], { type: 'model/stl' });
}
/** fewer triangles for a phone: each part keeps its share of the most; leaves thin out and grow a little, trunks and skins get plainer */
async function lighter(parts, most) {
  const [, T] = count(parts); if (T <= most) return parts; const { MeshoptSimplifier: S } = await import('three/addons/libs/meshopt_simplifier.module.js'); await S.ready; const out = [];
  /* sixty thousand triangles at a time, the edge between two pieces held so no crack opens; again over what is left, with the pieces cut elsewhere, until it is few enough */
  const plain = async (g, idx0, goal) => { let idx = idx0; for (let pass = 0; pass < 4 && idx.length > goal * (pass ? 1.15 : 1); pass++) { const per = 180000, k = Math.ceil(idx.length / per), share = goal / idx.length, got = [], to = new Int32Array(g.pos.length / 3);
      for (let c = 0; c < k; c++) { await breathe(); const I = idx.slice(c * per, (c + 1) * per), from = []; to.fill(-1); for (let i = 0; i < I.length; i++) { const a = I[i]; if (to[a] < 0) { to[a] = from.length; from.push(a); } I[i] = to[a]; } const P = new Float32Array(from.length * 3), C = new Float32Array(from.length * 3); for (let i = 0; i < from.length; i++) for (let q = 0; q < 3; q++) { P[i * 3 + q] = g.pos[from[i] * 3 + q]; C[i * 3 + q] = g.col[from[i] * 3 + q]; }
        const want = Math.max(12, Math.floor((I.length * share) / 3) * 3); let [r] = S.simplifyWithAttributes(I, P, 3, C, 3, [0.6, 0.6, 0.6], null, want, 1, k > 1 ? ['LockBorder'] : []); if (k === 1 && r.length > want * 1.15 && S.simplifySloppy) [r] = S.simplifySloppy(I, P, 3, null, want, 1); got.push(Uint32Array.from(r, (a) => from[a])); }
      const n = got.reduce((a, r) => a + r.length, 0), all = new Uint32Array(n); let w = 0; for (const r of got) { all.set(r, w); w += r.length; } if (n > idx.length * 0.97) { idx = all; break; } idx = all; } return idx; };
  for (const g of parts) { await breathe(); const n = g.idx.length / 3, goal = Math.max(12, Math.floor(n * (most / T))); if (n <= goal) { out.push(g); continue; } const f = await fewer(g, goal); if (g.leaf) { out.push(pack(f)); continue; }
    if (f === g) { out.push(pack({ ...g, idx: await plain(g, g.idx, goal * 3) })); continue; } await breathe(); const { trunk, trunkMost, ...rest } = f, t = trunk.length > trunkMost * 3 ? await plain(f, trunk, trunkMost * 3) : trunk, idx = new Uint32Array(t.length + rest.idx.length); idx.set(t); idx.set(rest.idx, t.length); out.push(pack({ ...rest, idx })); }
  out.size = parts.size; return out;
}
/* AR viewers read colour from a picture only: every triangle has four pixels of its own in it, set so that the blend between its corners is exact */
export async function usdz(parts0, name) {
  const parts = await lighter(parts0, 200000), files = [], mats = [], geos = [];
  for (let j = 0; j < parts.length; j++) {
    await breathe(); const g = parts[j], T = g.idx.length / 3; let st;
    if (g.tex) { files.push([`textures/c${j}.png`, await png(g.tex)]); st = new Array(T); for (let t = 0; t < T; t++) { if (t % 8000 === 0) await breathe(); st[t] = [0, 1, 2].map((k) => { const a = g.idx[t * 3 + k] * 2; return `(${g.uv[a].toFixed(6)},${(1 - g.uv[a + 1]).toFixed(6)})`; }).join(','); } }
    else { let S = 64; while ((S / 2) ** 2 < T) S *= 2; const im = new ImageData(S, S), row = S / 2; st = new Array(T); im.data.fill(255);
    for (let t = 0; t < T; t++) { if (t % 8000 === 0) await breathe(); const x = (t % row) * 2, y = Math.floor(t / row) * 2, c = [0, 1, 2].map((k) => { const a = g.idx[t * 3 + k] * 3; return [srgb(g.col[a]), srgb(g.col[a + 1]), srgb(g.col[a + 2])]; }), px = (X, Y, C) => { for (let k = 0; k < 3; k++) im.data[(Y * S + X) * 4 + k] = Math.min(255, Math.max(0, C[k])); };
      px(x, y, c[0]); px(x + 1, y, c[1]); px(x, y + 1, c[2]); px(x + 1, y + 1, c[1].map((v, k) => v + c[2][k] - c[0][k])); const u = (X) => ((X + 0.5) / S).toFixed(6), v = (Y) => (1 - (Y + 0.5) / S).toFixed(6); st[t] = `(${u(x)},${v(y)}),(${u(x + 1)},${v(y)}),(${u(x)},${v(y + 1)})`; }
    const cv = new OffscreenCanvas(S, S); cv.getContext('2d').putImageData(im, 0, 0); files.push([`textures/c${j}.png`, new Uint8Array(await (await cv.convertToBlob({ type: 'image/png' })).arrayBuffer())]); }
    const v3 = async (a, d) => { const o = new Array(a.length / 3), e = 10 ** d, r = (x) => Math.round(x * e) / e; for (let i = 0; i < o.length; i++) { if (i % 8000 === 0) await breathe(); o[i] = `(${r(a[i * 3])},${r(a[i * 3 + 1])},${r(a[i * 3 + 2])})`; } await breathe(); return o.join(','); };
    const nor = new Float32Array(g.idx.length * 3); g.idx.forEach((a, i) => { for (let k = 0; k < 3; k++) nor[i * 3 + k] = g.nor[a * 3 + k]; });
    geos.push(`def Mesh "Part${j}" ( prepend apiSchemas = ["MaterialBindingAPI"] ) {\nuniform bool doubleSided = 1\nuniform token subdivisionScheme = "none"\nint[] faceVertexCounts = [${new Array(T).fill(3).join(',')}]\nint[] faceVertexIndices = [${g.idx.join(',')}]\npoint3f[] points = [${await v3(g.pos, 5)}]\nnormal3f[] normals = [${await v3(nor, 3)}] ( interpolation = "faceVarying" )\ntexCoord2f[] primvars:st = [${st.join(',')}] ( interpolation = "faceVarying" )\nrel material:binding = </Piece/Looks/M${j}>\n}\n`);
    mats.push(`def Material "M${j}" {\ntoken outputs:surface.connect = </Piece/Looks/M${j}/S.outputs:surface>\ndef Shader "S" {\nuniform token info:id = "UsdPreviewSurface"\ncolor3f inputs:diffuseColor.connect = </Piece/Looks/M${j}/T.outputs:rgb>\n${g.tex ? `float inputs:opacity.connect = </Piece/Looks/M${j}/T.outputs:a>\nfloat inputs:opacityThreshold = 0.5\n` : ''}float inputs:roughness = ${g.rough.toFixed(3)}\nfloat inputs:metallic = 0\ntoken outputs:surface\n}\ndef Shader "T" {\nuniform token info:id = "UsdUVTexture"\nasset inputs:file = @textures/c${j}.png@\ntoken inputs:sourceColorSpace = "sRGB"\ntoken inputs:wrapS = "clamp"\ntoken inputs:wrapT = "clamp"\nfloat2 inputs:st.connect = </Piece/Looks/M${j}/U.outputs:result>\nfloat3 outputs:rgb\nfloat outputs:a\n}\ndef Shader "U" {\nuniform token info:id = "UsdPrimvarReader_float2"\nstring inputs:varname = "st"\nfloat2 outputs:result\n}\n}\n`);
  }
  files.unshift(['piece.usda', enc(`#usda 1.0\n(\n  defaultPrim = "Piece"\n  metersPerUnit = 1\n  upAxis = "Y"\n  doc = "${name.replace(/["\\]/g, '')}. ${MADE}"\n)\ndef Xform "Piece" ( kind = "component" ) {\n${geos.join('')}def Scope "Looks" {\n${mats.join('')}}\n}\n`)]);
  return new Blob([await zip(files)], { type: 'model/vnd.usdz+zip' });
}
/** a zip: nothing squeezed and every file starting on a 64th byte, as USDZ asks; or squeezed, for the rest */
async function zip(files, squeeze) {
  /* a file given in many bits goes in bit by bit: it is never laid out whole */
  const squeezed = async (bits) => { const z = new CompressionStream('deflate-raw'), got = new Response(z.readable).arrayBuffer(), w = z.writable.getWriter(); for (const q of bits) { await w.write(q); await breathe(); } await w.close(); return new Uint8Array(await got); };
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = async (bits) => { let c = ~0; for (const b of bits) for (let a = 0; a < b.length; a += 4e6) { const to = Math.min(b.length, a + 4e6); for (let i = a; i < to; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); await breathe(); } return ~c >>> 0; }; const out = [], dir = []; let at = 0;
  const rec = (sig, len) => { const d = new DataView(new ArrayBuffer(len)); d.setUint32(0, sig, true); return d; }, add = (b) => { out.push(b instanceof DataView ? new Uint8Array(b.buffer) : b); at += b.byteLength; };
  for (const [n, given] of files) { await breathe(); const bits = Array.isArray(given) ? given : [given], long = bits.reduce((a, q) => a + q.length, 0); const name = enc(n), c = await crc(bits), way = squeeze && !/png$/.test(n) ? 8 : 0, b = way ? await squeezed(bits) : bits[0], off = at, bare = at + 30 + name.length + 4, pad = (64 - (bare % 64)) % 64, h = rec(0x04034b50, 30); h.setUint16(4, 20, true); h.setUint16(8, way, true); h.setUint16(12, 33, true); h.setUint32(14, c, true); h.setUint32(18, b.length, true); h.setUint32(22, long, true); h.setUint16(26, name.length, true); h.setUint16(28, 4 + pad, true); add(h); add(name); const e = new DataView(new ArrayBuffer(4 + pad)); e.setUint16(0, 0x1986, true); e.setUint16(2, pad, true); add(e); add(b);
    const d = rec(0x02014b50, 46); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(10, way, true); d.setUint16(14, 33, true); d.setUint32(16, c, true); d.setUint32(20, b.length, true); d.setUint32(24, long, true); d.setUint16(28, name.length, true); d.setUint32(42, off, true); dir.push(d, name); }
  const start = at; for (const d of dir) add(d); const e = rec(0x06054b50, 22); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, at - start, true); e.setUint32(16, start, true); add(e);
  const all = new Uint8Array(at); let p = 0; for (const b of out) { all.set(b, p); p += b.length; } return all;
}

// ---- the page that stays alive: the front page's own stage with this one piece, everything in the one file
async function sourceOf() {
  const L = window.LIBPLAY, st = L?.pg?.state; if (!st?.k) return null; const P = L.client?.presets?.[st.preset] ?? {}, first = P.component ?? L.asset?.id ?? L.id, from = L.asset?.playground?.from, { elementOf } = await import('/pieces.js');
  for (const of of [from, first, L.id].filter(Boolean)) { try { const el = await elementOf(of); if (el.material && (el.geometry || el.geometryAsync)) return { of, knobs: st.k }; } catch { /* not one the stage can grow */ } } return null;
}
/** a piece the front page's stage cannot grow goes along as it stands: one mesh, one picture, small numbers */
async function still(parts0) {
  const parts = await lighter(parts0, 450000), V = count(parts)[0], T = count(parts)[1], s = parts.size, P = new Uint16Array(V * 4), N = new Int8Array(V * 4), C = new Uint8Array(V * 4), U = new Float32Array(V * 2), I = new Uint32Array(T * 3), leaf = parts.filter((g) => g.tex), big = Math.max(4, ...leaf.map((g) => g.tex.size)), H0 = big * Math.max(1, leaf.length); let S = big, v = 0, w = 0, tall = 0;
  const k0 = Math.min(1, 16000 / H0); S = Math.floor(S * k0); const H = H0 ? S * Math.max(1, leaf.length) + (leaf.length ? 8 : 0) : 4;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const g of parts) for (let i = 0; i < g.pos.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], g.pos[i]); hi[k] = Math.max(hi[k], g.pos[i]); }
  const cv = new OffscreenCanvas(S, H), x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, H - (leaf.length ? 8 : 4), S, 8);
  for (const g of parts) { const at = v; for (let i = 0; i < g.pos.length / 3; i++, v++) { if (i % 20000 === 0) await breathe(); for (let k = 0; k < 3; k++) { P[v * 4 + k] = Math.round(((g.pos[i * 3 + k] - lo[k]) / (hi[k] - lo[k] || 1)) * 65535); N[v * 4 + k] = Math.round(Math.max(-1, Math.min(1, g.nor[i * 3 + k])) * 127); C[v * 4 + k] = srgb(g.col[i * 3 + k]); } C[v * 4 + 3] = g.tex ? 255 : 0; if (g.tex) { U[v * 2] = g.uv[i * 2]; U[v * 2 + 1] = (tall + g.uv[i * 2 + 1] * S) / H; } else { U[v * 2] = 0.5; U[v * 2 + 1] = 1 - 3 / H; } }
    for (const a of g.idx) I[w++] = a + at; if (g.tex) { const one = new OffscreenCanvas(g.tex.size, g.tex.size); one.getContext('2d').putImageData(new ImageData(g.tex.rgba, g.tex.size, g.tex.size), 0, 0); x.drawImage(one, 0, tall, S, S); tall += S; } }
  const b64 = async (b) => { const u = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }); return u.slice(u.indexOf(',') + 1); };
  return { lo, hi, rough: +(parts.reduce((a, g) => a + g.rough, 0) / parts.length).toFixed(2), cut: leaf.length > 0, p: await b64(new Blob([P])), n: await b64(new Blob([N])), c: await b64(new Blob([C])), u: await b64(new Blob([U])), i: await b64(new Blob([I])), map: await b64(await cv.convertToBlob({ type: 'image/png' })) };
}
export async function page(src, name, parts) {
  const [r, own, three] = await Promise.all(['/piece.js', '/LICENSE', '/vendor/three/LICENSE'].map((u) => fetch(u))); if (![r, own, three].every((q) => q.ok)) throw new Error('the page could not be fetched'); const notice = `${(await own.text()).trim()}\n\nIt includes three.js:\n\n${(await three.text()).trim()}`.replace(/--+/g, '-'), code = (await r.text()).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const m = [0, 0, 0]; let n = 0; for (const g of parts ?? []) { if (g.tex) { const d = g.tex.rgba; for (let i = 0; i < d.length; i += 4 * 97) if (d[i + 3] > 128) { for (let k = 0; k < 3; k++) m[k] += (d[i + k] / 255) ** 2.2; n++; } } else for (let i = 0; i < g.col.length; i += 30) { for (let k = 0; k < 3; k++) m[k] += g.col[i + k]; n++; } } const c = new THREE.Color(...m.map((v) => v / (n || 1))), h = c.getHSL({}, THREE.SRGBColorSpace); c.setHSL(h.h, Math.min(0.55, 0.25 + h.s), 0.21, THREE.SRGBColorSpace);   /* the air: the piece's own colour, deep */
  const data = JSON.stringify({ name: name.replace(/\S{24}(?=\S)/g, '$& '), ...(src ? { of: src.of, knobs: src.knobs } : { still: await still(parts) }), air: '#' + c.getHexString() }).replace(/</g, '\\u003c');
  return new Blob([`<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(name)}</title>\n<!--\n${MADE}. Source: https://github.com/Onyro/onyro-tools\n\n${notice}\n-->\n<style>html, body { margin: 0; height: 100%; background: #0e0f12; overflow: hidden } canvas { position: fixed; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab } #say { position: fixed; inset: 0; display: grid; place-items: center; color: #8d8a83; font: 400 14px/1.5 Inter, ui-sans-serif, system-ui, sans-serif; pointer-events: none }</style>\n</head>\n<body>\n<canvas aria-label="${esc(name)}, live"></canvas><div id="say">Growing</div>\n<script id="piece" type="application/json">${data}</script>\n<script type="module">${code}</script>\n</body>\n</html>\n`], { type: 'text/html' });
}

// ---- the button and its list
export async function make(kind) {
  const L = window.LIBPLAY, H = L.H ?? L, name = (document.querySelector('#lpbar .ttl')?.textContent || L.name || 'Piece').replace(/\s+/g, ' ').replace(/ bundle$/i, '').trim(), root = L.object ?? L.inst?.group ?? L.field?.group ?? H.group ?? L.group;
  if (!root) throw new Error('nothing stands on the stage yet'); 
  const same = () => { const o = []; (L.object ?? L.inst?.group ?? L.field?.group ?? H.group ?? L.group)?.traverse((q) => { if (q.isMesh) o.push(q.geometry.uuid); }); return o.join(); }, was = same(); let parts = await bake({ renderer: H.renderer, camera: H.camera, root }), blob; if (same() !== was) throw new Error('it changed on the way, try again'); if ((kind === 'ply' || kind === 'stl') && parts.some((g) => g.leaf)) { const all = parts.filter((g) => g.leaf).reduce((s, g) => s + g.idx.length, 0), out = []; for (const g of parts) out.push(g.leaf ? await cutLeaves(g, Math.max(20000, Math.floor((1.6e6 * g.idx.length) / all))) : g); out.size = parts.size; parts = out; }
  if (kind === 'html') { const s = await sourceOf(); blob = await page(s, name, parts); } else blob = await { glb, usdz, ply, obj, stl }[kind](parts, name);
  const [v, t] = count(parts); return { blob, file: (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'piece') + (blob.type === 'application/zip' ? '-obj.zip' : '.' + kind), points: v, triangles: t };
}
export async function mountDownload() {
  const save = document.querySelector('#lpbar .lpacts [data-do="save"]'); if (!save || document.getElementById('dl')) return;
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
#dlmenu { position: fixed; z-index: 40; width: 292px; max-width: calc(100vw - 28px); box-sizing: border-box; padding: 6px; border-radius: 14px; background: rgba(17,18,22,.94); border: 1px solid var(--hair, rgba(255,255,255,.09)); box-shadow: 0 18px 60px rgba(0,0,0,.45); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); font: 400 12px/1.4 var(--sans, Inter, system-ui, sans-serif); }
#dlmenu[hidden] { display: none; }
#dlmenu button { all: unset; box-sizing: border-box; width: 100%; display: grid; gap: 1px; padding: 9px 12px; border-radius: 9px; cursor: pointer; }
#dlmenu button b { font-weight: 500; font-size: 13px; color: var(--ink, #ece8df); } #dlmenu button span { color: var(--ink2, rgba(236,232,223,.64)); }
#dlmenu button:hover { background: rgba(255,255,255,.07); } #dlmenu button:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: -2px; } #dlmenu[aria-busy=true] button { opacity: .45; pointer-events: none; } #dlmenu[aria-busy=true] button.on { opacity: 1; }
#dlmenu .err span { color: #f0b7a4; }` }));
  const b = Object.assign(document.createElement('button'), { type: 'button', id: 'dl', className: 'ui-btn is-ghost', textContent: 'Download', title: 'Take this away as a file' }); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); save.after(b);
  const m = Object.assign(document.createElement('div'), { id: 'dlmenu', hidden: true }); m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Download as'); document.body.append(m); let busy = false;
  const shut = (back) => { if (m.hidden || busy) return; m.hidden = true; b.setAttribute('aria-expanded', 'false'); if (back) b.focus(); };
  const open = async () => { m.innerHTML = FORMATS.map(([k, n, l]) => `<button type="button" role="menuitem" data-k="${k}"><b>${n}</b><span>${l}</span></button>`).join(''); m.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); m.style.top = r.bottom + 8 + 'px'; m.style.left = Math.max(14, Math.min(r.left, innerWidth - m.offsetWidth - 14)) + 'px'; m.querySelector('button')?.focus({ preventScroll: true }); };
  b.addEventListener('click', () => (m.hidden ? open() : shut(true)));
  addEventListener('pointerdown', (e) => { if (!m.contains(e.target) && e.target !== b) shut(); }, true);
  addEventListener('keydown', (e) => { if (m.hidden) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); } const L = [...m.querySelectorAll('button')], i = L.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); L[(i + (e.key === 'ArrowDown' ? 1 : L.length - 1)) % L.length]?.focus(); } }, true);
  m.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-k]'); if (!k || busy) return; busy = true; m.setAttribute('aria-busy', 'true'); k.classList.add('on'); k.classList.remove('err'); const line = k.querySelector('span'), was = FORMATS.find(([n]) => n === k.dataset.k)[2]; line.textContent = 'Preparing'; await new Promise((r) => setTimeout(r, 60));
    try { const d = await make(k.dataset.k), a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(d.blob), download: d.file }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); line.textContent = `Saved, ${d.blob.size > 1e6 ? (d.blob.size / 1e6).toFixed(1) + ' MB' : Math.ceil(d.blob.size / 1e3) + ' KB'}`; }
    catch (err) { console.error('[download]', err); k.classList.add('err'); line.textContent = 'It did not work: ' + (err?.message ?? err); }
    busy = false; m.removeAttribute('aria-busy'); k.classList.remove('on'); setTimeout(() => { if (!m.hidden && !k.classList.contains('err')) line.textContent = was; }, 4000);
  });
}
