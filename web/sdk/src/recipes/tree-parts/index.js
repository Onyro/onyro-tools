// index.js: the tree-parts registry and the glue every tree uses. TREE_PARTS_ALL (parts.js) the ten parts, one interface: build({ frames, knobs, rng,... }) -> { strands, beads, blobs, lights, poms, cotton } (TREE_PARTS: the first eight, the Parts row's table) exposedName(name) 'weepVariety' -> 'tpWeepVariety': a component's knob for a part's canonical (Blossom) name, so nothing collides with the tree's own knobs treePartKnobs(ids) component knob specs for those parts (each part's count knob defaults to 0: a tree is unchanged until a part is switched on) runParts(ids, frames, values, seed) every part built from a tree's frames and a values map (exposed names): { strands, beads, blobs, lights, bill } emitParts(b, out, labels, o) the result drawn into a recipe Part builder (tubes for strands, small ellipsoids for beads, blobs and lights); poms and cotton go to b.inst (instanced, tip-members.js) billOf(out, o) the instance and triangle bill of a result
import { mulberry32Raw } from '../../attrs/noise.js';
export { TREE_PARTS, TREE_PARTS_ALL, POM_TIPS, COTTON_PUFFS, pomCluster, catmullPts, ropeStrand, tentacleLimb, puffAt, ROPE_TRUNK, TENTACLE_LIMBS, BEAD_PUFFS, BEAD_TIPS, BEAD_THREADS, CORAL_TIPS, TIP_LIGHTS, FINE_BLOOM } from './parts.js';
export { framesFromNet, framesFromSkeleton, framesStats } from './frames.js';
import { TREE_PARTS_ALL } from './parts.js';
import { icoLevelFor } from '../cotton.js';
import { leanSides, roundScale } from '../components/field-ops.js';

const COUNT = { ropeTrunk: 'strands', tentacleLimbs: 'limbs', beadPuffs: 'puffs', beadTips: 'beads', beadThreads: 'weeps', coralTips: 'coralTips', tipLights: 'tipLights', fineBloom: 'bloom', pomTips: 'pomTips', cottonPuffs: 'cottonTips' };
export const PART_BY_ID = Object.fromEntries(TREE_PARTS_ALL.map((p) => [p.id, p]));
export const exposedName = (n) => 'tp' + n[0].toUpperCase() + n.slice(1);
export const countKnob = (id) => COUNT[id];

/** knobs of the listed parts, as a component's knob specs; vary: 0 on counts is not set (the variation engine may move them) */
export function treePartKnobs(ids = TREE_PARTS_ALL.map((p) => p.id)) {
  const out = {}, seen = new Set();
  for (const id of ids) {
    const part = PART_BY_ID[id]; if (!part) throw new Error('tree part: unknown ' + id);
    for (const [name, k] of Object.entries(part.knobs)) {
      const key = exposedName(name); if (seen.has(key)) continue; seen.add(key);   /* beadSize is shared by three parts: one knob, one name */
      out[key] = { type: k.type, default: COUNT[id] === name ? 0 : k.default, min: COUNT[id] === name ? 0 : k.min, max: k.max, desc: k.desc + (k.type === 'integer' && COUNT[id] === name ? ' (0: the part is off)' : ''), group: 'treeparts', part: id };
    }
  }
  return out;
}

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const mulberry = (a) => mulberry32Raw(a);

/** the values of one part: its canonical names read from `values` by their exposed names, the part's own defaults where the map has none */
export function valuesOf(part, values) {
  const k = {}; for (const [name, spec] of Object.entries(part.knobs)) { const v = values[exposedName(name)] ?? values[name]; k[name] = v == null ? (COUNT[part.id] === name ? 0 : spec.default) : v; } return k;
}

export function runParts(ids, frames, values, seed = 1, o = {}) {
  const out = { strands: [], beads: [], blobs: [], lights: [], poms: [], cotton: [], tips: {}, bill: {} };
  for (const id of ids) {
    const part = PART_BY_ID[id], k = valuesOf(part, values); if (!(k[COUNT[id]] > 0)) continue;
    const rng = mulberry(seed * 7919 + hash(id)), rng2 = mulberry(seed * 104729 + hash(id + ':2'));
    const r = part.build({ frames, knobs: k, rng, rng2, curve: o.curve, hooks: o.hooks, anchors: o.anchors, centre: o.centre, sites: o.sites });
    for (const key of ['strands', 'beads', 'blobs', 'lights', 'poms', 'cotton']) if (r[key]) out[key].push(...r[key].map((x) => ({ ...x, part: id })));
    if (r.vines) out.strands.push(...r.vines.map((x) => ({ ...x, part: id, vine: 1 })));
    out.bill[id] = { strands: r.strands?.length ?? 0, beads: r.beads?.length ?? 0, blobs: r.blobs?.length ?? 0, lights: r.lights?.length ?? 0, vines: r.vines?.length ?? 0, poms: r.poms?.length ?? 0, cotton: r.cotton?.length ?? 0 };
    if (id === 'pomTips') out.tips.pom = k.pomColour; if (id === 'cottonPuffs') { out.tips.cotton = k.cottonColour; out.tips.cottonLobes = k.cottonLobes; }
  }
  return out;
}

/* the instanced tips' face tolerance when the host passes none */
const TIP_TOL = [0.002, 0.004, 0.008];
export const pomDetailFor = (r, tol) => { if (!(tol > 0)) return 4; const lim = Math.sqrt(8 * tol / Math.max(r, 1e-6)) * 1.3; return Math.max(0, Math.min(7, Math.ceil(1.107 / lim) - 1)); };
/** a cotton puff's core and shell subdivisions (cotton.js icosphere: 20 x 4^n faces) for radius r within tol */
export const cottonLevels = (r, tol) => { const core = icoLevelFor(r, tol, 2); return { detail: core, shell: Math.max(0, core - 1) }; };
export const medianSize = (a) => { if (!a?.length) return 0; const s = a.map((x) => x.s).sort((x, y) => x - y); return s[s.length >> 1]; };
/** the triangles of the instanced tips of a result (poms, cotton) at tol */
export function tipTris(out, o = {}) {
  const tol = o.tol ?? 0, poms = out.poms ?? [], cot = out.cotton ?? [], pd = pomDetailFor(medianSize(poms), tol), cl = cottonLevels(medianSize(cot), tol), lobes = Math.max(1, Math.round(o.cottonLobes ?? out.tips?.cottonLobes ?? 3));
  return poms.length * 20 * (pd + 1) ** 2 + cot.length * lobes * 20 * (4 ** cl.detail + 4 ** cl.shell);
}
const SIDES = [4, 3, 3], BEAD = [{ seg: 6, rings: 3 }, { seg: 5, rings: 2 }, { seg: 4, rings: 2 }];
/*
 * draw a result into a recipe Part builder b. labels { strand, bead, puff, light } = the part labels (materials) to use; lod 0..2
 * o.tol: strands keep a point only where they bend more than tol (radius within tol / 2), tubes and balls take the
 * fewest sides that stay within tol of round (field-ops leanSides, width-matched); without it the old fixed counts (the Blossom tree passes none: its fingerprint holds)
 */
export function emitParts(b, out, labels, o = {}) {
  const lod = Math.max(0, Math.min(2, o.lod ?? 0)), sides = SIDES[lod], bd = BEAD[lod], radAt = (r) => (t) => { const x = t * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x)); return i < 0 ? r[0] : r[i] + (r[i + 1] - r[i]) * (x - i); };
  const tol = o.tol > 0 ? o.tol : 0;
  if (out.poms?.length || out.cotton?.length) {   /* the instanced tip members (tip-members.js) ride in b.inst, in the builder's frame; the host draws them (components/index.js createComponent) */
    const M = b.M, sc = Math.cbrt(Math.abs(M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]))) || 1, at = (x) => ({ ...x, p: b.world(x.p), s: x.s * sc, sy: (x.sy ?? x.s) * sc });
    (b.inst ??= []).push({ poms: (out.poms ?? []).map(at), cotton: (out.cotton ?? []).map(at), tips: { ...(out.tips ?? {}) }, tol: tol || TIP_TOL[lod] });
  }
  if (!tol) {
    for (const s of out.strands) if (s.pts.length > 1) b.tube({ pts: s.pts, r: radAt(s.r), sides, part: labels.strand, crease: 0.5 });
    for (const x of out.beads) b.blob({ c: x.p, r: [x.s, x.s, x.s], seg: bd.seg, rings: bd.rings, part: labels.bead });
    for (const x of out.blobs) b.blob({ c: x.p, r: [x.s, x.sy ?? x.s, x.s], seg: bd.seg + 2, rings: bd.rings + 1, part: labels.puff ?? labels.bead });
    for (const x of out.lights) b.blob({ c: x.p, r: [x.r, x.r, x.r], seg: bd.seg, rings: bd.rings, part: labels.light ?? labels.bead });
    return;
  }
  for (const s of out.strands) {
    if (s.pts.length < 2) continue; const R = s.r.length === s.pts.length ? s.r : s.pts.map((_, i) => radAt(s.r)(i / Math.max(1, s.pts.length - 1))), K = leanRun(s.pts, R, tol), n = leanSides(Math.max(...R), tol, sides), k = roundScale(n) / roundScale(sides);
    b.tube({ pts: K.map((i) => s.pts[i]), r: radAt(K.map((i) => R[i] * k)), sides: n, part: labels.strand, crease: 0.5 });
  }
  const ball = (c, r, seg0, rings0, part) => { const m = Math.max(...r), seg = leanSides(m, tol, seg0), rings = Math.max(2, Math.min(rings0, Math.ceil(seg / 2))), k = roundScale(seg) / roundScale(seg0); b.blob({ c, r: r.map((x) => x * k), seg, rings, part }); };
  for (const x of out.beads) ball(x.p, [x.s, x.s, x.s], bd.seg, bd.rings, labels.bead);
  for (const x of out.blobs) ball(x.p, [x.s, x.sy ?? x.s, x.s], bd.seg + 2, bd.rings + 1, labels.puff ?? labels.bead);
  for (const x of out.lights) ball(x.p, [x.r, x.r, x.r], bd.seg, bd.rings, labels.light ?? labels.bead);
}
/** the points of a polyline worth a ring: greedy runs whose inner points lie within tol of the straight line and tol / 2 of the straight taper, at most 24 points or 100 x tol long */
function leanRun(P, R, tol) {
  const keep = [0]; let a = 0;
  while (a < P.length - 1) {
    let b = a + 1;
    for (let e = a + 2; e < P.length && e - a <= 24; e++) {
      const A = P[a], B = P[e], ab = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2; if (L2 > (tol * 100) ** 2) break; let ok = true;
      for (let j = a + 1; j < e && ok; j++) { const Q = P[j], t = Math.max(0, Math.min(1, ((Q[0] - A[0]) * ab[0] + (Q[1] - A[1]) * ab[1] + (Q[2] - A[2]) * ab[2]) / Math.max(1e-18, L2)));
        ok = Math.hypot(Q[0] - A[0] - ab[0] * t, Q[1] - A[1] - ab[1] * t, Q[2] - A[2] - ab[2] * t) <= Math.min(tol, 0.5 * Math.min(R[a], R[e])) && Math.abs(R[j] - (R[a] + (R[e] - R[a]) * t)) <= tol * 0.5; }
      if (!ok) break; b = e;
    }
    keep.push(b); a = b;
  }
  return keep;
}

/** the bill: instances (beads, blobs, lights) and triangles for a given lod, for the report */
export function billOf(out, lod = 0) {
  const sides = SIDES[Math.max(0, Math.min(2, lod))], bd = BEAD[Math.max(0, Math.min(2, lod))];
  const ball = (seg, rings) => 2 * seg * rings, tubeTris = out.strands.reduce((a, s) => a + 2 * sides * Math.max(0, s.pts.length - 1), 0);
  const inst = out.beads.length + out.blobs.length + out.lights.length, tris = tubeTris + (out.beads.length + out.lights.length) * ball(bd.seg, bd.rings) + out.blobs.length * ball(bd.seg + 2, bd.rings + 1);
  const tip = tipTris(out, { tol: TIP_TOL[Math.max(0, Math.min(2, lod))] });
  return { strands: out.strands.length, instances: inst + (out.poms?.length ?? 0) + (out.cotton?.length ?? 0), triangles: tris + tip, tipTriangles: tip };
}
