// The radial bundle's build worker: builds bundleMeshes off the page's thread, writes what it made into the browser's cache so the next open skips the build, and hands back the meshes as transferable arrays plus the marks the studio fits its camera to (the foot, the split, the crown's centre, a sample of crown points). dendrite-cards.js crownCards for every member, the tube ends eased into the cards' stems); no key means no cache (a live preview or a passing tweak is never written). postMessage({ id, knobs, key }) -> { id, M: { field, tubes, canopy, cards, tris, ms, pillows }, marks, cached, hit } or { id, error }
import { bundleMeshes } from '../components/lbundle.js';
import { crownCards, cardStems, netAtlasLines, atlasLines } from '../components/dendrite-cards.js';
import { laceSprigs, laceBuild } from '../components/dendrite-lace.js';
import { reachOf } from '../components/deform.js';
import { twigTemplates, twigPlacements, bakeClusters, bakeChunks } from '../components/dendrite-twigs.js';
import { faceTol, capTris } from '../components/simplify.js';
import { flowOn } from '../components/flowfan.js';
import { cutTemplates, simplifyChunks } from './bake-target.js';

let DB = null;
const db = () => (DB ??= new Promise((res) => { try { const r = indexedDB.open('coral-world', 1); r.onupgradeneeded = () => r.result.createObjectStore('built'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } }));
const tx = async (mode, fn) => { const d = await db(); if (!d) return null; return new Promise((res) => { try { const t = d.transaction('built', mode), r = fn(t.objectStore('built')); t.oncomplete = () => res(r?.result ?? true); t.onerror = t.onabort = () => res(null); } catch { res(null); } }); };
const MESH = (m) => (m ? { pos: m.pos, nrm: m.nrm, idx: m.idx, u: m.u, v: m.v, shade: m.shade, uv: m.uv, xs: m.xs, tag: m.tag, veinMask: m.veinMask, skinThick: m.skinThick, rimDist: m.rimDist, copy: m.copy, tris: m.tris } : null);   // xs: a ribbon's across share; tag: each strand's role
/** several meshes of field-ops' shape (plus uv) as one */
function joinMeshes(list) {
  list = list.filter((m) => m && m.idx.length); if (list.length < 2) return list[0] ?? null;
  const nv = list.reduce((s, m) => s + m.pos.length / 3, 0), ni = list.reduce((s, m) => s + m.idx.length, 0), o = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), u: new Float32Array(nv), v: new Float32Array(nv), shade: new Float32Array(nv), idx: new Uint32Array(ni), tris: 0 };
  let v0 = 0, i0 = 0;
  for (const m of list) { const n = m.pos.length / 3; o.pos.set(m.pos, v0 * 3); o.nrm.set(m.nrm, v0 * 3); if (m.uv) o.uv.set(m.uv, v0 * 2); o.u.set(m.u, v0); o.v.set(m.v, v0); o.shade.set(m.shade ?? new Float32Array(n).fill(1), v0); for (let k = 0; k < m.idx.length; k++) o.idx[i0 + k] = m.idx[k] + v0; v0 += n; i0 += m.idx.length; o.tris += m.tris ?? m.idx.length / 3; }
  return o;
}

/** the marks for the camera fit: every member's foot and split averaged, the crown's points (lines and the canopy's vertices, sampled) */
function marksOf(M) {
  const Bs = M.members ?? [M.bundle], avg = (k) => [0, 1, 2].map((a) => Bs.reduce((s, B) => s + B[k][a], 0) / Bs.length), crown = [];
  for (const B of Bs) { const P = B.net.pts; for (let i = 0; i < P.length; i += 9) if (!B.trunkOf[i]) crown.push(P[i][0], P[i][1], P[i][2]); }
  for (const cp of [M.canopy?.pos, M.cards?.pos, M.lace?.pos]) if (cp) for (let i = 0; i < cp.length; i += 3 * 23) crown.push(cp[i], cp[i + 1], cp[i + 2]);
  const base = avg('base'); base[1] = 0;
  return { base, split: avg('split'), centre: avg('crown'), crown: Float32Array.from(crown), stats: { members: Bs.length, ...Bs[0].stats, pillows: M.pillows ?? 0, cards: M.cards?.cards ?? M.laceCards ?? 0 } };
}
// THE DONOR (crownMode clusters): one deeper tree of the same rules (generations 5 to 8 are the templates), grown once and kept in the page's cache by the rules' knobs, never by the seed
const DONOR_OFF = new Set(['seed', 'count', 'clusterDepth', 'clusterDensity', 'clusterFrom', 'clusterScaleMin', 'clusterScaleMax', 'clusterGrow', 'clusterThick', 'clusterTone', 'crownMode', 'twigTo', 'twigThick', 'twigCount', 'laceTris', 'laceSheet', 'tubeTo', 'depth']);
const donorKey = (knobs) => 'twigdonor:v1:' + JSON.stringify(Object.entries(knobs).filter(([k]) => !DONOR_OFF.has(k) && !k.startsWith('lace')).sort(([a], [b]) => (a < b ? -1 : 1)));
async function donorFor(knobs) {
  const from = (knobs.clusterDepth ?? 4) + 1, nvar = knobs.clusterVariants ?? 8, grow = +(knobs.clusterGrow ?? 1) || 1, thick = +(knobs.clusterThick ?? 1) || 1, tone = knobs.clusterTone === 'cards' ? 'cards' : 'tips', key = donorKey(knobs) + from + 'n' + nvar + (grow !== 1 || thick !== 1 ? 'g' + grow + 't' + thick : '') + (tone === 'cards' ? 'cc' : '');   /* the cover's templates (grow, thick) are their own; at 1 the old key */ let T = DONORS.get(key) ?? (await tx('readonly', (st) => st.get(key)));
  if (!T || !T.variants) { const D = bundleMeshes({ ...knobs, canopy: 'cards', seed: 7, depth: 8, count: 12, tubeTo: 2, cells: 36, sides: 4 }); T = twigTemplates(D.bundle, { variants: nvar, from, uDepth: 8, grow, thick, tone }); T.ring = T.variants.reduce((a, v) => a + v.ring, 0) / T.variants.length; await tx('readwrite', (st) => st.put(T, key)); }
  DONORS.set(key, T); return T;
}
const DONORS = new Map();
function build(knobs, T = null, S = null) {
  const baked = knobs.crownMode === 'baked', clusters = knobs.canopy === 'cards' && (knobs.crownMode === 'clusters' || baked) && T;
  if (clusters) {   // the tree to generation 4 (its tips the donor's ring wide, the colour ramp kept to the donor's depth), the clusters instanced on its tips
    const K = { ...knobs, tubeTo: 99, depth: knobs.clusterDepth ?? 4, count: Math.round((knobs.count ?? 24) * (knobs.twigCount ?? 1.9)), rTip: T.ring, uDepth: 8, sides: 5, spacing: 0.08, cells: 60, smooth: 1 }, M0 = bundleMeshes(K), B = M0.bundle;
    const Pl = twigPlacements(B, T, { seed: knobs.seed ?? 1, density: baked ? (knobs.clusterDensity ?? 2.5) : 1, from: knobs.clusterFrom ?? 2, smin: knobs.clusterScaleMin ?? 0.6, smax: knobs.clusterScaleMax ?? 1.6 }), geoms = []; for (let k = 0; k < T.variants.length; k++) geoms.push(T.variants[k], T.mirrored[k]);
    const src = geoms.slice(0, 2 * T.variants.length).reduce((a, g) => a + g.tris, 0);
    /*
 * THE FAR BAKE (knob bakeFar, the share of clusters kept, 0.15 to 0.5): the meshlet pipeline's six levels halve a tree at most five times, so a 2 M-triangle
 * baked tree never costs under about 60 k triangles however far it stands; the far tree keeps every n-th cluster (made bigger by the square root of n, so the crown keeps its cover), the templates and the
 * generation-4 body simplified (simplify.js capTris: templates to bakeFarT of their triangles, the body to bakeFarBody), the same placements and colour roles, so the near and far trees are one tree
 */
    if (baked && knobs.bakeFar > 0) {
      const step = Math.max(1, Math.round(1 / knobs.bakeFar)), grow = Math.sqrt(step) ** 0.6, keep = []; for (let n = 0; n < Pl.n; n += step) keep.push(n);
      const mat = new Float32Array(keep.length * 16), variant = new Uint8Array(keep.length);
      keep.forEach((n, j) => { variant[j] = Pl.variant[n]; for (let c = 0; c < 16; c++) mat[j * 16 + c] = Pl.mat[n * 16 + c] * (c < 12 && c % 4 !== 3 ? grow : 1); });
      Pl.n = keep.length; Pl.variant = variant; Pl.mat = mat;
      for (let k = 0; k < geoms.length; k++) { const g = geoms[k], X = { tubes: { ...g } }; capTris(X, Math.max(24, Math.round(g.tris * (knobs.bakeFarT ?? 0.2))), { parts: ['tubes'], fixed: [] }); geoms[k] = { ...g, ...X.tubes, tris: X.tubes.idx.length / 3 }; }
      const Bd = { field: M0.field, tubes: M0.tubes }; capTris(Bd, knobs.bakeFarBody ?? 12000, { parts: ['field', 'tubes'], fixed: [] }); M0.field = Bd.field; M0.tubes = Bd.tubes;
    }
    /* bakeTarget, the whole tree's triangles (0 off): the templates cut first (bake-target.js), the meshopt simplifier takes the baked chunks the rest of the way */
    let cut = null, shrink = null; if (baked && knobs.bakeTarget > 0) cut = cutTemplates(geoms, Pl, (M0.field?.idx.length ?? 0) / 3 + (M0.tubes?.idx.length ?? 0) / 3, knobs.bakeTarget, capTris, S ? 0.6 : undefined);   /* with the simplifier the templates give up at most 40 percent, the simplifier takes the rest */
    if (baked) { const t1 = performance.now(); let chunks = bakeChunks([M0.field, M0.tubes], cut ? cut.geoms : geoms, Pl, knobs.bakeChunk ?? 250000); if (cut) { shrink = simplifyChunks(chunks, S, knobs.bakeTarget); chunks = shrink.chunks; } const mesh = chunks[0]; return { M: { field: null, tubes: MESH(mesh), extra: chunks.slice(1).map(MESH), canopy: null, cards: null, lace: null, tris: chunks.reduce((a, c) => a + c.tris, 0), ms: M0.ms + Math.round(performance.now() - t1), bakeMs: Math.round(performance.now() - t1), tips: Pl.n, tipsN: Pl.tipsN, sideN: Pl.sideN, optimise: cut ? { target: knobs.bakeTarget, source: cut.from, afterTemplates: cut.to, templateShare: +cut.frac.toFixed(3), simplified: !!S, final: chunks.reduce((a, c) => a + c.tris, 0), error: shrink?.error ?? 0, ms: shrink?.ms ?? 0 } : null, reach: reachOf([M0.field, M0.tubes, M0.canopy]) }, marks: marksOf(M0) }; }
    return { M: { field: MESH(M0.field), tubes: MESH(M0.tubes), tris: M0.tris + src, ms: M0.ms, reach: reachOf([M0.field, M0.tubes, M0.canopy]), twigs: { geoms: geoms.map((g) => ({ pos: g.pos.slice(), nrm: g.nrm.slice(), idx: g.idx.slice(), u: g.u.slice(), v: g.v.slice(), shade: g.shade.slice(), tris: g.tris })), variant: Pl.variant, mat: Pl.mat, n: Pl.n, ringMs: Pl.ms, templateTris: src } }, marks: marksOf(M0) };
  }
  const twigs = knobs.canopy === 'cards' && knobs.crownMode === 'twigs', cards = knobs.canopy === 'cards' && !twigs;   // crownMode twigs sweeps the tree's own deeper generations (tubeTo twigTo), no cards
  const M = bundleMeshes(twigs ? { ...knobs, tubeTo: knobs.twigTo ?? 7, depth: Math.max(knobs.depth ?? 7, 8), count: Math.round((knobs.count ?? 24) * (knobs.twigCount ?? 1.9)), twigThick: knobs.twigThick > 1 ? knobs.twigThick : 2.5 } : cards ? { ...knobs, tubeEnds: (B) => cardStems(B, knobs) } : knobs);
  if (cards) {   // the atlas's layout (dendrite-cards atlasLines: cols = ceil(sqrt(2 n)), rows = ceil(n / cols)); the page draws the atlas itself
    const n = Math.max(1, Math.round(knobs.cardVariants ?? 8)), cols = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / cols), t0 = performance.now();
    if (knobs.crownMode === 'geometry') {   // the same cards as opaque ribbons (dendrite-lace.js), for the meshlet pipeline
      const list = (M.members ?? [M.bundle]).map((B) => crownCards(B, knobs, { cols, rows, variants: n, lace: true })), A = knobs.cardNet === 'net' ? netAtlasLines(knobs, { variants: n }) : atlasLines(knobs, { variants: n });
      M.lace = laceBuild(list.flatMap((c) => c.frames), laceSprigs(A, { widen: knobs.laceWiden, kmin: knobs.laceKmin, kmax: knobs.laceKmax, taper: knobs.laceTaper, tip: knobs.laceTip }), knobs); M.tris += M.lace.tris; M.laceCards = list.reduce((s, c) => s + (c.cards ?? 0), 0);
    } else {
      const list = (M.members ?? [M.bundle]).map((B) => crownCards(B, knobs, { cols, rows, variants: n, tol: faceTol(knobs.lod ?? 0) }));
      M.cards = joinMeshes(list); if (M.cards) { M.cards.cards = list.reduce((s, c) => s + (c.cards ?? 0), 0); M.tris += M.cards.tris; }
    }
    M.ms += Math.round(performance.now() - t0);
  }
  const capN = knobs.capTris > 0 ? knobs.capTris : flowOn(knobs) ? 150000 : 1200000;   /* a flow preset at the slider limits built 875k; 150k unless the caller sets one */
  if (capN > 0) { M.capped = capTris(M, capN, flowOn(knobs) ? { fixed: ['cards', 'skin'] } : undefined); M.tris = M.capped.to; }
  // reach: the farthest vertex from the root before any deform (the size Lift scales by, deform.js reachOf), for the playground's live Lift and Twist on the GPU
  return { M: { field: MESH(M.field), tubes: MESH(M.tubes), canopy: MESH(M.canopy), cards: MESH(M.cards), lace: MESH(M.lace), skin: MESH(M.skin), tris: M.tris, ms: M.ms, capped: M.capped ?? null, pillows: M.pillows, reach: reachOf([M.field, M.tubes, M.canopy]), avoided: M.avoided }, marks: marksOf(M) };
}

/*
 * A MESH ELEMENT'S LEVELS here too (mesh-off.js meshJob): { id, mesh, K, lods, three } -> { id, levels, hit, key, ms } (arrays moved),
 * kept in this worker's own store ('built') under the element, its knobs and the code version (every module members.js imports, hashed once a worker)
 */
const meshKit = async () => { throw new Error('not in the open tools'); };
async function meshMsg(d) { try { self.postMessage({ id: d.id, loading: true }); if (!d.three) throw new Error('no three.js address'); const k = await meshKit(d.three); self.postMessage({ id: d.id, alive: true }); const beat = () => self.postMessage({ id: d.id, alive: true });   /* each long step answered for */ if (d.foldGeo) { const f = await k.M.foldGeoJob(d, { THREE: k.THREE, tx, version: k.version, beat }); self.postMessage({ id: d.id, fold: f.fold, hit: f.hit, ms: f.ms }, f.xfer); return; }
  const r = await k.M.meshJob(d, { THREE: k.THREE, rows: k.rows, tx, version: k.version, beat }); self.postMessage({ id: d.id, levels: r.levels, ...(r.fold ? { fold: r.fold } : {}), hit: r.hit, key: r.key, ms: r.ms }, r.xfer); } catch (err) { MO = null; self.postMessage({ id: d.id, error: String(err?.message ?? err).slice(0, 300) }); } }
self.onmessage = async (e) => {
  if (e.data?.ping) { self.postMessage({ id: e.data.id, pong: true }); return; }   /* mesh-off's lanes ask whether the module (its static imports) has loaded; only they ping */
  if (e.data?.mesh || e.data?.foldGeo) return meshMsg(e.data);
  const { id, knobs, key } = e.data, t0 = performance.now();
  try {
    let hit = false, out = key ? await tx('readonly', (s) => s.get(key)) : null;
    if (out && out.M) hit = true;
    else { let S = null; if (knobs.bakeTarget > 0 && e.data.simp) { try { S = (await import(e.data.simp)).MeshoptSimplifier; await S.ready; } catch { S = null; } } out = build(knobs, knobs.crownMode === 'clusters' || knobs.crownMode === 'baked' ? await donorFor(knobs) : null, S); }
    const cached = !hit && key ? !!(await tx('readwrite', (s) => s.put(out, key))) : hit;
    const xfer = []; if (out.M.extra) for (const m of out.M.extra) for (const k of ['pos', 'nrm', 'idx', 'u', 'v', 'shade', 'xs']) if (m[k]?.buffer) xfer.push(m[k].buffer);
    if (out.M.twigs) { for (const g of out.M.twigs.geoms) for (const k of ['pos', 'nrm', 'idx', 'u', 'v', 'shade']) if (g[k]?.buffer) xfer.push(g[k].buffer); xfer.push(out.M.twigs.variant.buffer, out.M.twigs.mat.buffer); }
    for (const m of [out.M.field, out.M.tubes, out.M.canopy, out.M.cards, out.M.lace, out.M.skin]) if (m) for (const k of ['pos', 'nrm', 'idx', 'u', 'v', 'shade', 'uv', 'xs', 'tag', 'veinMask', 'skinThick', 'rimDist', 'copy']) if (m[k]?.buffer) xfer.push(m[k].buffer);
    if (out.marks.crown?.buffer) xfer.push(out.marks.crown.buffer);
    self.postMessage({ id, ...out, cached, hit, ms: Math.round(performance.now() - t0) }, xfer);
  } catch (err) { self.postMessage({ id, error: String(err?.stack ?? err?.message ?? err) }); }
};
