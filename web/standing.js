// standing.js: a piece that comes as it stands (a tree baked from its playground) in place of one that is grown here: its shape, colours and leaf picture, unpacked. Read by the page a visitor takes away (text) and the front page's stage (a file, build/bake-trees.mjs)
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
async function piece(d, p, n, c, u, i, picture) {
  const V = p.length / 4, P = new Float32Array(V * 3), C = new Float32Array(V * 3); for (let v = 0; v < V; v++) for (let k = 0; k < 3; k++) { P[v * 3 + k] = d.lo[k] + (p[v * 4 + k] / 65535) * (d.hi[k] - d.lo[k]); const x = c[v * 4 + k] / 255; C[v * 3 + k] = x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2, u instanceof Uint16Array)); g.setIndex(new THREE.BufferAttribute(i, 1));
  const t = new THREE.Texture(await createImageBitmap(picture, { premultiplyAlpha: 'none' })); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; const m = new THREE.MeshStandardNodeMaterial({ map: t, vertexColors: true, roughness: d.rough, side: THREE.DoubleSide }); if (d.cut) { m.alphaTest = 0.4; const L = new Float32Array(V); for (let v = 0; v < V; v++) L[v] = c[v * 4 + 3] / 255; g.setAttribute('leaf', new THREE.BufferAttribute(L, 1)); const { attribute, normalViewGeometry, texture } = TSL;
    /* a leaf is thin: both its faces take the light the same way, and some of it comes through */
    m.normalNode = normalViewGeometry; m.emissiveNode = texture(t).rgb.mul(attribute('leaf', 'float')).mul(0.2); }
  return { geometry: () => g, material: () => ({ mat: m }) };
}
/** from the text inside a downloaded page */
export async function fromText(d) {
  const raw = async (s, T) => new T(await (await fetch('data:application/octet-stream;base64,' + s)).arrayBuffer()), [p, n, c, u, i] = await Promise.all([raw(d.p, Uint16Array), raw(d.n, Int8Array), raw(d.c, Uint8Array), raw(d.u, Float32Array), raw(d.i, Uint32Array)]);
  return piece(d, p, n, c, u, i, await (await fetch('data:image/png;base64,' + d.map)).blob());
}
/** from a file: a squeezed block that starts with its own list (how long, a line of JSON, then the arrays one after another, each on a fourth byte) */
export async function fromFile(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), long = new DataView(b).getUint32(0, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, long))); let at = 4 + long;
  const take = (T, n) => { at = Math.ceil(at / 4) * 4; const a = new T(b, at, n); at += a.byteLength; return a; }, p = take(Uint16Array, d.v * 4), n = take(Int8Array, d.v * 4), c = take(Uint8Array, d.v * 4), u = take(Uint16Array, d.v * 2), i = take(Uint32Array, d.i);
  return piece(d, p, n, c, u, i, new Blob([take(Uint8Array, d.m)], { type: 'image/webp' }));
}
