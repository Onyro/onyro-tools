// bake-target.js: THE BAKED CORAL TREE TO A TRIANGLE TARGET. Pure JS, no DOM, so the build worker and the Node check share it. The knob is bakeTarget (triangles for the whole tree, 0 off). Two stages, source first: 1. cutTemplates: the twig templates (680 to 900 triangles each, instanced on 5,500 places) are simplified by our own quadric collapse (simplify.js capTris) to the share the target asks, never under MIN_FRAC of themselves (a template under a fifth of its triangles loses its forks). The clusters, their places and their cover stay exactly where they were. 2. simplifyChunks: three's bundled meshopt simplifier (examples/jsm/libs/meshopt_simplifier.module.js, MIT) takes the baked chunks the rest of the way to the target, positions only, the vertices kept as they are (so u, v, shade and normals are the baked ones), the unused vertices dropped. Without the simplifier module only stage 1 runs (the result says how far it got).
export const MIN_FRAC = 0.2;
const trisOf = (geoms, Pl) => { let s = 0; for (let n = 0; n < Pl.n; n++) s += geoms[Pl.variant[n]].tris; return s; };

/** stage 1. -> { geoms (new array, the donor's untouched), frac, from, to } (triangles of the whole tree: body + every placed template) */
export function cutTemplates(geoms, Pl, bodyTris, target, capTris, minFrac = MIN_FRAC) {
  const twig = trisOf(geoms, Pl), from = bodyTris + twig;
  if (!(target > 0) || from <= target) return { geoms, frac: 1, from, to: from };
  const frac = Math.min(1, Math.max(minFrac, (target * 1.12 - bodyTris) / twig)), out = geoms.map((g) => { const X = { tubes: { ...g } }; capTris(X, Math.max(24, Math.round(g.tris * frac)), { parts: ['tubes'], fixed: [] }); return { ...g, ...X.tubes, tris: X.tubes.idx.length / 3 }; });
  return { geoms: out, frac, from, to: bodyTris + trisOf(out, Pl) };
}

/** a mesh (field-ops' shape) with only the vertices its index uses */
export function compact(m, idx) {
  const nv = m.pos.length / 3, map = new Int32Array(nv).fill(-1); let n = 0;
  for (let i = 0; i < idx.length; i++) if (map[idx[i]] < 0) map[idx[i]] = n++;
  const o = { idx: new Uint32Array(idx.length), tris: idx.length / 3 }, take = (name, size) => { const a = m[name]; if (!a) return; const b = new Float32Array(n * size); for (let v = 0; v < nv; v++) { const d = map[v]; if (d < 0) continue; for (let c = 0; c < size; c++) b[d * size + c] = a[v * size + c]; } o[name] = b; };
  take('pos', 3); take('nrm', 3); take('u', 1); take('v', 1); take('shade', 1); take('xs', 1); take('uv', 2);
  for (let i = 0; i < idx.length; i++) o.idx[i] = map[idx[i]]; return o;
}

/** stage 2. S: the module's MeshoptSimplifier (ready). -> { chunks, from, to, error (metres, the worst chunk), ms } */
export function simplifyChunks(chunks, S, target) {
  const t0 = Date.now(), from = chunks.reduce((a, c) => a + c.tris, 0);
  if (!S || !(target > 0) || from <= target) return { chunks, from, to: from, error: 0, ms: 0 };
  let err = 0; const out = chunks.map((c) => {
    const want = Math.max(300, Math.round(target * c.tris / from)); if (c.tris <= want) return c;
    const sc = S.getScale(c.pos, 3), [idx, e] = S.simplify(c.idx, c.pos, 3, want * 3, 0.05, []); err = Math.max(err, e * sc);
    const o = compact(c, idx); return o;
  });
  return { chunks: out, from, to: out.reduce((a, c) => a + c.tris, 0), error: +err.toFixed(4), ms: Date.now() - t0 };
}
