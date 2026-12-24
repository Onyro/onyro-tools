// cluster-head.js: THE ALIEN ANEMONE CLUSTER AS A TIP. One small cluster per branch end: the alien anemone engine (alien-sheets/anemone.js, tentacles kept clear of each other by its Spacing knob) as a HEAD in the shape tip-heads.js carries, so the L-system, the placements, the three levels and the far-far head work exactly as for the member's own head. Three detail levels (the engine's full, mid and far; level 3 is decimateBag of the far one, made by the member as for its own head). Pure JS (Node and Workers). clusterHead(K, li, o) -> { bag, foot, shape, dropped: null } (li 0 hero, 1 mid, 2 far) in the member's own vertex layout: o.layout 'alien' (colour, occlusion, partId, seed: the fluted anemone) or 'strip' (the palette strip uv of the disc anemone: o.np parts, o.stripPart[alien part] -> strip part) o.height the head's height in the member's units (the cluster is built one unit tall and scaled) o.colours the engine's colour knobs from the member's own palette o.extra constant attributes the member's stem carries (the disc's ribMask) CLUSTER_KNOBS the one set of engine knobs of the cluster (a small lantern crown: few, long tentacles on a plain column)
import { anemoneMesh, ANEMONE_DEFAULTS } from '../alien-sheets/anemone.js';
import { bagOf, headBag, scaleBag, matchFoot, decimateBag, tinyTarget } from './tip-heads.js';

/** one small cluster: a plain column (foot not flared, so the stem joins a clean ring) under a crown of twenty tentacles, bulbous tips; the tentacle count and detail follow the level through the engine's own share */
export const CLUSTER_KNOBS = { height: 1, width: 0.5, waist: 0.8, flare: 1, bulge: 0.3, ribs: 0, lean: 0, discWidth: 1.5, dome: 0.3, collar: 0.4, mouth: 0.12, tentacles: 26, rows: 2, tentLength: 0.55, tentThick: 0.05, taper: 0.8, curl: 1.1, spread: 0.7, wave: 0.3, tipBulb: 1.4, collarBeads: 0, warts: 0, base: 0, roots: 0, rootsOn: 0, frill: 0, petals: 0, spacing: 0.8, sway: 0 };
/** the alien parts (0 foot, 1 column, 2 collar, 3 disc, 4 tentacle, 5 tip, 6 bead, 7 frill, 8 petal, 9 base, 10 root) on the fluted anemone's (0 base, 1 column, 2 crown ring, 3 oral disc, 4 tentacle): 0 is the foot piece the member crops, so nothing maps to it */
export const FLUTED_PARTS = [1, 1, 2, 3, 4, 4, 2, 4, 4, 1, 1];
/** the same on the disc anemone's strip (0 rim, 1 ribbons, 2 dome, 3 trunk, 4 roots) */
export const DISC_PARTS = [3, 3, 0, 2, 1, 0, 0, 1, 1, 3, 3];

const KEY = (K, li, o) => [li, o.layout, o.height, K.branchSeed, JSON.stringify(o.colours ?? {})].join('|');
const CACHE = new Map();
function buildHead(K, li, o) {
  const key = KEY(K, li, o), had = CACHE.get(key); if (had) return had;
  const kn = { ...ANEMONE_DEFAULTS, ...CLUSTER_KNOBS, ...(o.colours ?? {}), seed: 3 + ((K.branchSeed | 0) % 97) }, m = anemoneMesh(kn, Math.min(2, li)), n = m.pos.length / 3, s = o.height / Math.max(1e-6, kn.height);
  let attrs;
  if (o.layout === 'alien') {
    const part = Float32Array.from(m.part, (p) => FLUTED_PARTS[Math.round(p)] ?? 1);
    attrs = { position: { w: 3, data: m.pos }, normal: { w: 3, data: m.nrm }, color: { w: 3, data: m.col }, uv: { w: 2, data: m.uv }, curvature: { w: 1, data: m.curv }, occlusion: { w: 1, data: m.occl }, curveu: { w: 1, data: m.along }, partId: { w: 1, data: part }, seed: { w: 1, data: m.seed } };
  } else {
    const part = Float32Array.from(m.part, (p) => o.stripPart[Math.round(p)] ?? 3), uv = new Float32Array(n * 2);
    for (let v = 0; v < n; v++) { uv[v * 2] = (part[v] + 0.03 + 0.94 * Math.min(1, Math.max(0, m.along[v]))) / o.np; uv[v * 2 + 1] = 0.5; }
    attrs = { position: { w: 3, data: m.pos }, normal: { w: 3, data: m.nrm }, uv: { w: 2, data: uv }, curvature: { w: 1, data: m.curv }, curveu: { w: 1, data: m.along }, part: { w: 1, data: part }, ...Object.fromEntries(Object.entries(o.extra ?? {}).map(([k, v]) => [k, { w: 1, data: new Float32Array(n).fill(v) }])) };
  }
  const raw = scaleBag(bagOf(n, attrs, m.idx), s), h = { ...headBag(raw, { partAttr: o.layout === 'alien' ? 'partId' : 'part', drop: [] }), tris: m.tris };
  if (CACHE.size > 24) CACHE.delete(CACHE.keys().next().value); CACHE.set(key, h); return h;
}
/** the head at level li (0 hero, 1 mid, 2 far, 3 far-far for `count` heads) as the member's own heads come: mid and far matched to the hero's foot, the far-far a clustered copy of the far one */
export function clusterHead(K, li, o, count = 1) {
  if (li >= 3) { const far = clusterHead(K, 2, o), tg = tinyTarget(count), k3 = '3|' + KEY(K, 2, o) + '|' + tg; let h3 = CACHE.get(k3); if (!h3) { h3 = { ...far, bag: decimateBag(far.bag, tg), dropped: null, tris: tg }; CACHE.set(k3, h3); } return h3; }
  const h = buildHead(K, li, o); if (li === 0) return h;
  const k = 'm|' + KEY(K, li, o); let m = CACHE.get(k); if (!m) { m = { ...matchFoot(h, buildHead(K, 0, o)), tris: h.tris }; CACHE.set(k, m); } return m;
}
