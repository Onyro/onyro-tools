// leaf-crown.js: THE BEECH CROWN AS REAL LEAF GEOMETRY. The grove's crown is alpha cards (a spray picture per quad), which the meshlet pipeline cannot take, so each tree was split across two systems (bark on meshlets, leaves on the LOD service: Sea 1 101 against 64 ms). The same route here: every card of the near level becomes a small SPRAY OF OPAQUE LEAVES (real front and back faces), placed on the card's own frame (its base point, up, side and normal), and the bark and the leaves are joined into ONE mesh a variant (grove/trees.js crownGeometrySteps), clustered in the cluster worker with saved clusters. the leaf is no longer a flat folded diamond. leafOutline() reads the species' row of the shape table (botany/shapes.js: width, peak, b1, b2, lobes, depth: the numbers the card shader draws) and samples it on a few stations a side; a leaf is a pointed oval with a midrib fold, a droop along its length and an edge wave, its normals smooth and bent toward the spray's outside (no facets); a spray is a short twig with leaves alternating along it in a flat fan, smaller toward the tip. Pure functions, no three.js: const T = leafTemplates({ species }) -> { variants: [{ pos, nrm, rid, idx, tris }] } (unit card frame: x across, y up the card, z the card's normal) const Q = cardsOfLeafGeometry(pos, idx, info) -> { n, at, up, side, nrm, sz, o, rnd } read back from the near level's quads (cupped or crossed too) const L = leafCrown(Q, T, { target, bark }) -> { pos, nrm, rid, sky..., idx, n, keep, scale, tris } (world frame, positions only; colours are the caller's)
import { LEAF } from '../leaf-real.js';
import { SHAPES } from '../shapes.js';
const hash = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** leaves a spray (one terminal leaf and the rest alternating along the twig), edge stations a side (a leaf is 4 x stations triangles, both faces), len = a leaf's length in card units, droop, fold and wave in leaf lengths / half widths */
/*
 * sides 1: a leaf is ONE face turned to the crown's outside (three's meshlet pipeline draws FrontSide only: MeshletDrawingPipeline.js refuses any other side, so a double sided leaf would leave the meshlets), half the
 * triangles of the two faced leaf; sides 2 (?leafsides=2) gives each leaf its back face too (seen from under the crown). innerFrac: the share of extra sprays set on the thin inner wood.
 */
export const CROWN = { leaves: 4, stations: 4, tipStations: 5, len: 0.42, droop: 0.2, fold: 0.16, wave: 0.045, variants: 4, sides: 1, trisPerSpray: 34, innerFrac: 0.55, innerSize: 0.55, maxScale: 3, defaultTarget: 500000, tag: 'c4' };

const BEECH = { w: 0.66, peak: 0.42, b1: 0.8, b2: 1.15, lobes: 0, lobeDepth: 0 };
const shapeRow = (s) => (s && typeof s === 'object' ? s : SHAPES.find((r) => r.name === (s ?? 'beech')) ?? BEECH);

/** a leaf's outline from a row of the shape table: the half width (in leaf lengths) at v along the leaf, w(v) = W sin(pi v^a)^b, widest at `peak`, b1 below it and b2 above (the card shader's own curve),
 *  the pinnate lobes cut in; the beech's leaf is 8 cm by 5 cm so W is 0.47 of the table's w. A pointed tip: the last stretch draws out to a point. */
export function leafOutline(shape) {
  const s = shapeRow(shape), peak = Math.max(0.12, Math.min(0.9, s.peak ?? 0.42)), a = Math.log(0.5) / Math.log(peak), W = 0.47 * (s.w ?? 0.66), b1 = s.b1 ?? 0.8, b2 = s.b2 ?? 1.1, lobes = s.lobes ?? 0, depth = s.lobeDepth ?? 0;
  const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  return (v) => { const t = Math.min(1, Math.max(0.0005, v)), sn = Math.sin(Math.pow(t, a) * Math.PI), b = b1 + (b2 - b1) * sm(peak - 0.08, peak + 0.08, t);
    let h = W * Math.pow(Math.max(sn, 0), b); if (lobes > 0) h *= 1 - depth * Math.pow(0.5 * (1 - Math.cos(t * lobes * Math.PI * 2)), 2.2) * sm(0.1, 0.3, t); return h; };   /* narrow sinuses, broad round lobes (an oak's, not a star's) */
}
/** the edge stations along a leaf (v values) for n stations a side: the widest part first, the rest spread so the polygon keeps the outline's area */
const stationsOf = (n, peak) => (n <= 1 ? [peak] : n === 2 ? [peak * 0.66, peak + (1 - peak) * 0.5] : n === 3 ? [peak * 0.5, peak * 1.05, peak + (1 - peak) * 0.58] : Array.from({ length: n }, (_, i) => 0.12 + 0.72 * i / (n - 1)));

/** one leaf into the arrays: base point P, axis a (unit), flat side sd, face normal nf, length len; front and back faces. The outline is a polygon of a base, a pair (left, right) a station and a tip (no rib
 *  vertices, so 4 x stations triangles in all, both faces); the rib's fold is in the normals (the edge vertices lean out sideways: a soft crease, no facet), the droop, edge lift and wave are in the positions. */
function pushLeaf(acc, o) {
  let um = 1e-6; for (let i = 0; i < o.st.length; i++) um = Math.max(um, o.outline(o.st[i]) * (o.hwMul?.[i] ?? 1)); if (LEAF.on) um *= 1.08;   /* lu, the place across the leaf as a share of its widest half width: straight across the leaf, so a midrib and its veins run straight whatever the outline does */
  const { P, a, sd, nf, len, outline, st, droop, fold, ph, k, centre } = o, ns = st.length, wave = o.wave * Math.min(1, 5 / ns);   /* many stations (lobes, teeth) keep the edge wave gentle, no zigzag */
  /* no two leaves alike: each twists a little along its midrib, curls its tip its own way and has uneven halves; the same triangles */
  const own = LEAF.on && !o.plain, ro = (i) => hash(Math.floor((o.lk ?? 0) * 9973) + i * 17, 77), tw = own ? (ro(1) - 0.5) * 0.9 : 0, cu = own ? (ro(2) - 0.35) * 0.3 * len : 0, hs = (i, s) => (own ? 1 + (ro(20 + s) - 0.5) * 0.3 * Math.sin(Math.PI * st[i]) + (ro(24 + s) - 0.5) * 0.22 * Math.sin(2 * Math.PI * st[i]) : 1);
  const at = (v, u, zf, wv) => { if (own) { const w = tw * v * v, c = Math.cos(w), n = Math.sin(w), zz = -(droop * len * v * v + 0.04 * len * v) - cu * v * v * v, up = zf + wv, x = u * c - up * n, y = zz + u * n + up * c; return [0, 1, 2].map((q) => P[q] + a[q] * v * len + sd[q] * x + nf[q] * y); }
    const dr = droop * len * v * v + 0.04 * len * v, vv = v * len, z = -dr + zf + wv;   /* the droop bends the tip down the face normal; the fold lifts the edge */
    return [P[0] + a[0] * vv + sd[0] * u + nf[0] * z, P[1] + a[1] * vv + sd[1] * u + nf[1] * z, P[2] + a[2] * vv + sd[2] * u + nf[2] * z]; };
  const verts = [], vv = [], lean = [], hwu = [], rib = !!o.rib, w = rib ? 3 : 2;   /* o.rib puts a midrib vertex at each station, so the fold is in the shape (a V seen edge-on reads as a leaf, not a line) */
  verts.push(at(0, 0, 0, 0)); vv.push(0); lean.push(0); hwu.push(0);
  st.forEach((v, i) => { const hw0 = outline(v) * len * (o.hwMul?.[i] ?? 1), hw = hw0 * hs(i, 0), hw2 = hw0 * hs(i, 1), sg = o.fine ? Math.sin(v * 7.5 + ph * 1.9) : (i + ph) % 2 ? 1 : -1;
    verts.push(at(v, -hw, fold * hw, wave * len * sg)); vv.push(v); lean.push(-1); hwu.push(hw / len);
    if (rib) { verts.push(at(v, 0, 0, 0)); vv.push(v); lean.push(0); hwu.push(0); }
    verts.push(at(v, hw2, fold * hw2, -wave * len * sg)); vv.push(v); lean.push(1); hwu.push(hw2 / len); });
  verts.push(at(1, 0, -0.02 * len, 0)); vv.push(1); lean.push(0); hwu.push(0);
  if (own) um = 1.03 * Math.max(1e-6, ...hwu);   /* the leaf's own width, uneven halves and all: its veins reach its edge. spread-ok: a leaf's few points */
  const tipV = 1 + w * ns; let tris;
  if (!rib) {
    tris = [[0, 2, 1]];
    for (let i = 0; i < ns - 1; i++) { const L0 = 1 + 2 * i, R0 = L0 + 1, L1 = L0 + 2, R1 = L0 + 3; tris.push([L0, R0, R1], [L0, R1, L1]); }
    const e = 1 + 2 * (ns - 1); tris.push([e, e + 1, tipV]);
  } else {
    tris = [[0, 2, 1], [0, 3, 2]];
    for (let i = 0; i < ns - 1; i++) { const L0 = 1 + 3 * i, C0 = L0 + 1, R0 = L0 + 2, L1 = L0 + 3, C1 = L0 + 4, R1 = L0 + 5; tris.push([L0, C0, C1], [L0, C1, L1], [C0, R0, R1], [C0, R1, C1]); }
    const e = 1 + 3 * (ns - 1); tris.push([e, e + 1, tipV], [e + 1, e + 2, tipV]);
  }
  if (o.hole && tris.length > 5) tris = tris.filter((_, i) => i !== 1 + 2 * Math.floor((ns - 1) * 0.55));   /* the odd insect-eaten leaf: one inner triangle out (a notch of sky through it) */
  const nv = verts.length, acc3 = new Array(nv).fill(0).map(() => [0, 0, 0]);
  for (const [i, j, l] of tris) { const A = verts[i], B = verts[j], C = verts[l], f = cross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]); for (const q of [i, j, l]) { acc3[q][0] += f[0]; acc3[q][1] += f[1]; acc3[q][2] += f[2]; } }
  for (const back of o.sides === 2 ? [false, true] : [false]) {
    const b0 = acc.pos.length / 3, sgn = back ? -1 : 1;    for (let i = 0; i < nv; i++) {
      const p = verts[i], n0 = norm(acc3[i]), ob = norm([p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]]), m = 0.6, c = 0.38 * lean[i] * (1 - 0.5 * vv[i]);   /* the crease: edges lean outward of the face, soft */
      const n1 = [n0[0] + sd[0] * c, n0[1] + sd[1] * c, n0[2] + sd[2] * c], n = norm([n1[0] * sgn + ob[0] * m, n1[1] * sgn + ob[1] * m, n1[2] * sgn + ob[2] * m]);
      acc.pos.push(p[0], p[1], p[2]); acc.nrm.push(n[0], n[1], n[2]); acc.rid.push(k + 0.5 * vv[i]); acc.lk?.push(o.lk ?? 0); acc.lv?.push(vv[i]); acc.lu?.push(lean[i] * hwu[i] / um);
    }
    for (const [i, j, l] of tris) back ? acc.idx.push(b0 + i, b0 + l, b0 + j) : acc.idx.push(b0 + i, b0 + j, b0 + l);
  }
}

/* a leaf as ONE STRIP from its base to its tip: points left and right of the midrib in turn (F.strip { l, r: [[v, half width],...] } in leaf lengths), so a lobed outline costs points - 2 triangles (six for an oak's, two for a plain leaf). Its place across is straight (lu), as pushLeaf's */
export function pushStrip(acc, o) {
  const { P, a, sd, nf, len, droop, fold, k, centre, strip } = o, r = (i) => hash(Math.floor((o.lk ?? 0) * 9973) + i * 17, 77), tw = (r(1) - 0.5) * 0.9, cu = (r(2) - 0.35) * 0.3, um = 1.08 * Math.max(...strip.l.map((q) => q[1]), ...strip.r.map((q) => q[1])), V = [], flip = r(3) < 0.5 ? 1 : -1;   /* spread-ok: a leaf outline of a few points, written by hand in FORMS */
  const at = (v, u) => { const w = tw * v * v, c = Math.cos(w), n = Math.sin(w), h = fold * Math.abs(u), z = -droop * v * v - 0.04 * v - cu * v * v * v, x = u * c - h * n, y = z + u * n + h * c; return [0, 1, 2].map((q) => P[q] + (a[q] * v + sd[q] * x + nf[q] * y) * len); };
  const put = (v, u) => { V.push([at(v, u), v, u / um]); return V.length - 1; }, L = [], R = []; put(0, 0); for (const [v, w] of flip > 0 ? strip.l : strip.r) L.push(put(v, -w * (0.9 + 0.2 * r(10 + v * 9)))); for (const [v, w] of flip > 0 ? strip.r : strip.l) R.push(put(v, w * (0.9 + 0.2 * r(20 + v * 9)))); const tip = put(1, 0), T = [];
  let i = 0, j = 0; T.push([0, R[0], L[0]]); while (i < L.length - 1 || j < R.length - 1) { if (j === R.length - 1 || (i < L.length - 1 && V[L[i + 1]][1] < V[R[j + 1]][1])) { T.push([L[i], R[j], L[i + 1]]); i++; } else { T.push([L[i], R[j], R[j + 1]]); j++; } } T.push([L[i], R[j], tip]);
  emitPiece(acc, V, T, { centre, sides: o.sides, k, lk: o.lk, m: 0.6, nrmOf: (n, f) => { const w = V[n][2] * 0.38 * (1 - 0.5 * V[n][1]), l = Math.hypot(f[0], f[1], f[2]) || 1; return [f[0] / l + sd[0] * w, f[1] / l + sd[1] * w, f[2] / l + sd[2] * w]; } });
}

/* a short shoot as one bent card of two triangles, its leaves cut out by leaf-spray.js: across -1..1, along 0..1; its corners lifted unevenly, so its two halves catch the light apart. asp: half width over length */
export function pushShoot(acc, o) {
  const { P, a, sd, nf, len, droop, k, centre, asp } = o, r = (i) => hash(Math.floor((o.lk ?? 0) * 9973) + i * 17, 77), c = 1 / Math.hypot(1, droop), up = a.map((x, q) => (x - nf[q] * droop) * c), out = nf.map((x, q) => (x + a[q] * droop) * c), e = (r(1) - 0.4) * 0.2, d = (r(2) < 0.5 ? -1 : 1) * (0.07 + 0.1 * r(3));
  /* its two long sides rise by the same amount, one up and one down: both have the same length, so its two triangles count the same number of shoots (leaf-spray.js shootsIn) and no leaf is cut at the fold */
  const V = [[-1, 0, 0], [1, 0, e], [-1, 1, d], [1, 1, e - d]].map(([u, v, z]) => [[0, 1, 2].map((q) => P[q] + (up[q] * v + sd[q] * u * asp + out[q] * z) * len), v, u]);
  emitPiece(acc, V, r(9) < 0.5 ? [[0, 1, 3], [0, 3, 2]] : [[0, 1, 2], [1, 3, 2]], { centre, sides: o.sides, k, lk: o.lk, m: 0.6 });
}

/** a few sprays in the unit card frame: a short twig, one leaf at its end and the rest alternating along it in a flat fan (about 55 degrees off the twig), the size dropping toward the tip, each leaf a little rolled,
 *  drooped and waved; the variants differ in hand, leaf count, size, curl and tilt. o.species / o.shape names a row of the shape table. */
/*
 * every leaf the card shader draws, as real opaque geometry, from the same shape table row (outline, lobes, serration, the palmate and compound numbers) and the grove's spray table (layout, count).
 * A form: family simple (the beech's sprays: alternate leaves on a short twig; lobes and teeth sampled from the row), palmate (maple, plane, fan palm: a fan of lobe tips and sinuses round the
 * petiole), compound (ash, palm frond, jacaranda, fern: leaflet pairs along a rachis, odd pinnate with a terminal leaflet), scale (cypress: flat sprigs of short broad scales, a compound of tiny
 * leaflets), needles (pines, spruce: sprigs of three-sided needles, closed from every side, so a one faced mesh still reads), trifoliate (bramble). The tables are keyed by the shape row's name
 * (the grove's leaf tile or the botany leaf shape), so both engines' species find their form. target: the leaf triangles a variant.
 */
const FORM_BASE = { family: 'simple', leaves: CROWN.leaves, len: CROWN.len, stations: CROWN.stations, tipStations: CROWN.tipStations, droop: CROWN.droop, target: 700000, hole: 0.06 };   /* 700 k: what the beech v3 crown drew (708 k) before its plan was made exact; at 500 k the sprays grow to twice their size */
export const FORMS = {
  beech: { shape: 'beech' },
  oak: { shape: { w: 0.95, peak: 0.6, b1: 1.0, b2: 0.9, lobes: 4, lobeDepth: 0.55 }, leaves: 4, len: 0.36, droop: 0.14, rib: true, fold: 0.35, lobeSamples: 3, target: 900000, maxScale: 1.4 },   /* smaller leaves, rounder lobes (3 samples a lobe: peak and two shoulders), a folded midrib */
  hawthorn: { shape: { w: 0.95, peak: 0.62, b1: 0.9, b2: 0.8, lobes: 3, lobeDepth: 0.7, serr: 0.12 }, leaves: 4, len: 0.4, target: 300000 },
  hazel: { shape: { w: 0.95, peak: 0.42, b1: 0.55, b2: 1.25, serr: 0.12 }, leaves: 4, len: 0.44, target: 300000 },
  linden: { shape: 'linden', leaves: 4, len: 0.44 },
  birch: { shape: 'birch', leaves: 5, len: 0.34, droop: 0.32 },
  cherry: { shape: 'cherry', leaves: 4, len: 0.46, droop: 0.28 },
  ovate: { shape: 'ovate' }, citrus: { shape: 'citrus', leaves: 5, len: 0.38 }, loquat: { shape: 'loquat', leaves: 4, len: 0.5, droop: 0.3 },
  olive: { shape: 'olive', leaves: 7, len: 0.34, stations: 2, tipStations: 3, droop: 0.08 },
  lanceolate: { shape: 'lanceolate', leaves: 6, len: 0.38, stations: 3 },
  willow: { shape: 'willow', leaves: 7, len: 0.42, stations: 2, tipStations: 3, droop: 0.4 },
  eucalypt: { shape: 'eucalypt', leaves: 5, len: 0.46, stations: 3, droop: 0.45 },
  box: { shape: { w: 0.55, peak: 0.45, b1: 0.8, b2: 1.0 }, leaves: 7, len: 0.24, stations: 2, tipStations: 3, droop: 0.06, target: 250000 },
  bamboo: { shape: 'lanceolate', leaves: 8, len: 0.5, stations: 2, tipStations: 3, droop: 0.35, hole: 0, angle: 0.5 },   /* bamboo's own blades, narrow and many, in fans */
  pad: { shape: 'pad', leaves: 2, len: 0.6, stations: 3, droop: 0, hole: 0 },
  maple: { family: 'palmate', shape: 'maple', leaves: 3, len: 0.5, droop: 0.12, soft: true },
  plane: { family: 'palmate', shape: 'plane', leaves: 3, len: 0.52, droop: 0.12, soft: true },
  ivy: { family: 'palmate', shape: 'ivy', leaves: 3, len: 0.42, droop: 0.05 },
  fanpalm: { family: 'palmate', shape: 'fanpalm', leaves: 1, len: 0.9, droop: 0.2, lobesMax: 14 },
  ash: { family: 'compound', shape: 'ash', leaflet: { w: 0.42, peak: 0.42, b1: 0.85, b2: 1.2, serr: 0.04 }, leaves: 2, len: 0.8, pairsMax: 5, stations: 2 },
  palmfrond: { family: 'compound', shape: 'palmfrond', leaflet: { w: 0.16, peak: 0.35, b1: 0.9, b2: 1.4 }, leaves: 1, len: 1, pairsMax: 16, stations: 1, droop: 0.5 },
  jacaranda: { family: 'compound', shape: 'jacaranda', leaflet: { w: 0.5, peak: 0.45, b1: 0.9, b2: 1.1 }, leaves: 2, len: 0.7, pairsMax: 9, stations: 1 },
  fern: { family: 'compound', shape: 'fern', leaflet: { w: 0.32, peak: 0.4, b1: 0.9, b2: 1.3 }, leaves: 2, len: 0.85, pairsMax: 10, stations: 1, droop: 0.35 },
  cypress: { family: 'scale', shape: 'cypress', leaflet: { w: 0.7, peak: 0.45, b1: 0.8, b2: 0.9 }, leaves: 2, len: 0.8, pairsMax: 7, stations: 1, droop: 0.05, target: 400000, hole: 0 },
  pine: { family: 'needles', shape: 'pine', leaves: 2, len: 0.85, needles: 22, needleLen: 0.42, thick: 0.014, target: 800000, hole: 0 },
  stonepine: { family: 'needles', shape: 'pine', leaves: 2, len: 0.85, needles: 24, needleLen: 0.55, thick: 0.013, target: 800000, hole: 0 },
  spruce: { family: 'needles', shape: 'spruce', leaves: 3, len: 0.8, needles: 26, needleLen: 0.2, thick: 0.016, spread: 1.25, target: 800000, hole: 0 },
  /*
 * an oak's leaves gathered at a short twig's end (a whorl of large leaves cut into three broad lobes a side, half the triangles of a leaf above); a pine's needles in a brush at
 * the shoot's end, flat for the Scots pine's plates, a rounder, looser bunch for the Aleppo's. A needle of these is one long triangle (its back face is the crown's, withBacks), so a bunch costs a third of a sprig
 */
  oakcluster: { shape: { w: 1.0, peak: 0.62, b1: 1.0, b2: 0.8, lobes: 3, lobeDepth: 0.3 }, leaves: 8, len: 0.46, droop: 0.16, fold: 0.3, lobeSamples: 2, whorl: 0.5, target: 320000, maxScale: 1.7 },
  /* the oak's shoots, 25 cm with seven lobed leaves of 10 to 12 cm each, cut out of a card of two triangles (leaf-spray.js); a further level's grown card holds more shoots, so a leaf keeps its size */
  oakspray: { cut: 'spray', shoot: 0.46, shape: { w: 0.9, peak: 0.6 }, leaves: 5, len: 0.42, droop: 0.12, whorl: 0.2, wide: 1.5, hole: 0, target: 105000, maxScale: 1.3, thin: { errScale: 0.05, sizeErr: 0.06 } },
  /* the oak's real leaf, 12 to 16 cm, nine to a twig end, gathered toward its tip and turned all ways: two broad lobes a side and a blunt end in six triangles (above: eight leaves of 39 cm in ten each) */
  oaktwig: { shape: { w: 0.9, peak: 0.6 }, strip: { l: [[0.3, 0.2], [0.46, 0.14], [0.66, 0.32]], r: [[0.4, 0.24], [0.74, 0.27]] }, leaves: 9, len: 0.33, droop: 0.16, fold: 0.3, whorl: 0.34, wide: 1.7, target: 152000, maxScale: 1.6, thin: { errScale: 0.09, sizeErr: 0.112, outline: 0.06 }, core: { even: true, over: { strip: { l: [[0.62, 0.3]], r: [[0.8, 0.27]] } }, share: 0.6, frac: 1, low: 8, lowMore: 0.6, deep: -2, heart: 8, size: 1, maxScale: 1.6, back: 0 } },
  sprucespray: { family: 'needles', shape: 'spruce', feather: 7, leaves: 8, len: 0.96, needles: 14, needleLen: 0.15, thick: 0.02, from: 0.02, spread: 1.1, blade: true, target: 230000, hole: 0, maxScale: 1.6 },
  /* a Norway spruce's bough end: a shoot that lies along the bough and the cords that HANG from it (the look of an old spruce), a few flat side shoots; needles pressed along each cord, so a triangle is a length of cord and not a star */
  sprucecomb: { family: 'needles', shape: 'spruce', feather: 7, comb: 0.66, leaves: 10, len: 0.98, needles: 9, needleLen: 0.2, thick: 0.017, from: 0.02, spread: 0.62, blade: true, target: 175000, hole: 0, maxScale: 1.6 },
  /* the same bough end with the levels taking over as the other new forms' do (it thins inside 60 m) */
  /* the same spray with its needles cut out (needle-skin.js): cords as wide as the needles reach */
  sprucecut: { family: 'needles', cut: 'needles', shape: 'spruce', feather: 7, comb: 0.6, leaves: 11, len: 0.98, needles: 5.6, needleLen: 0.215, thick: 0.0277, from: 0.02, spread: 0.5, blade: true, target: 104000, hole: 0, maxScale: 1.6, thin: { errScale: 0.029, sizeErr: 0.0225, slim: 0.8 } },
  sprucetwig: { family: 'needles', shape: 'spruce', feather: 7, comb: 0.6, leaves: 11, len: 0.98, needles: 5.6, needleLen: 0.215, thick: 0.0148, from: 0.02, spread: 0.5, blade: true, target: 104000, hole: 0, maxScale: 1.6, thin: { errScale: 0.036, sizeErr: 0.028, slim: 0.8 } },
  pinetuft: { family: 'needles', shape: 'pine', leaves: 3, len: 0.62, needles: 26, needleLen: 0.5, thick: 0.02, from: 0.42, spread: 1.15, blade: true, target: 190000, hole: 0 },
  pinebunch: { family: 'needles', shape: 'pine', leaves: 3, len: 0.7, needles: 28, needleLen: 0.62, thick: 0.019, from: 0.4, spread: 1.0, blade: true, target: 200000, hole: 0 },
  /* the pines' real twig end: a brush of needles round the last hand's breadth of a shoot, a triangle a bundle of needles; the Scots pine's short and stiff, the Aleppo pine's long, thin and loose */
  pinetwig: { family: 'needles', shape: 'pine', leaves: 3, len: 0.62, needles: 24, needleLen: 0.42, thick: 0.02, from: 0.45, spread: 1.05, blade: true, target: 230000, hole: 0, maxScale: 1.5, thin: { errScale: 0.04, sizeErr: 0.024 }, core: { over: { leaves: 3, len: 0.66, needles: 9, needleLen: 0.55, thick: 0.07, spread: 1.25, from: 0.1 }, share: 0.36, frac: 0.6, heart: 0.76, size: 1.1, maxScale: 1.7, back: 0.1 } },
  alepptwig: { family: 'needles', shape: 'pine', leaves: 4, len: 0.6, needles: 22, needleLen: 0.62, thick: 0.017, from: 0.5, spread: 0.85, blade: true, target: 260000, hole: 0, maxScale: 1.5, thin: { errScale: 0.04, sizeErr: 0.024 }, core: { over: { leaves: 4, len: 0.66, needles: 8, needleLen: 0.62, thick: 0.065, spread: 1.05, from: 0.15 }, share: 0.4, frac: 0.6, heart: 0.8, size: 1.15, maxScale: 1.7, back: 0.1 } },
  /*
 * a twig in full flower: small balls round it, each a cluster of some fifteen flowers a side (ten triangles; the flowers themselves, 4 cm, are
 * the petal material's: as triangles they came out 26 cm wide). domes: how many a sprig, dome: a ball's radius, ballIn: how much of it the dark ball inside takes, faces: how many small triangles stand out from a ball, three cut-out flowers on each, face: from a face's middle to its corner, stalk: how far it stands from the twig (both in sprig sizes), cup: how much it bulges
 */
  cherrybloom: { family: 'blossom', shape: 'cherryflower', domes: 4, dome: 0.19, stalk: 0.16, cup: 0.85, ballIn: 1, faces: 5, face: 0.12, target: 375000, hole: 0, maxScale: 1.5, backs: false /* a cluster is closed all round */, thin: { errScale: 0.04, sizeErr: 0.04, ball: 0.027 } },
  /* twigs of flowers or needles cut out of a card of two triangles at their real size (twig-cut.js) */
  cherrytwig: { cut: 'spray', twig: 'cherry', shoot: 0.46, shape: { w: 0.9, peak: 0.6 }, leaves: 5, len: 0.42, droop: 0.1, whorl: 0.12, wide: 1.6, hole: 0, target: 96000, maxScale: 1.3, thin: { errScale: 0.05, sizeErr: 0.06 } },
  shidaretwig: { cut: 'spray', twig: 'shidare', shoot: 0.46, shape: { w: 0.9, peak: 0.6 }, leaves: 4, len: 0.5, droop: 0.08, whorl: 0.12, wide: 1.2, hole: 0, target: 120000, maxScale: 1.3, thin: { errScale: 0.05, sizeErr: 0.06 } },
  scotstwig: { cut: 'spray', twig: 'scots', shoot: 0.46, shape: { w: 0.9, peak: 0.6 }, leaves: 4, len: 0.62, droop: -0.1, whorl: 0.12, wide: 1.4, hole: 0, target: 88000, maxScale: 1.3, thin: { errScale: 0.05, sizeErr: 0.06 } },
  aleppospray: { cut: 'spray', twig: 'aleppo', shoot: 0.46, shape: { w: 0.9, peak: 0.6 }, leaves: 4, len: 0.64, droop: 0.05, whorl: 0.12, wide: 1.4, hole: 0, target: 92000, maxScale: 1.3, thin: { errScale: 0.05, sizeErr: 0.06 } },
  spruceboughs: { cut: 'spray', twig: 'spruce', shoot: 0.46, shape: { w: 0.9, peak: 0.6 }, leaves: 4, len: 0.8, droop: 0.25, whorl: 0.12, wide: 0.8, hole: 0, target: 90000, maxScale: 1.3, thin: { errScale: 0.05, sizeErr: 0.06 } },
  bramble: { family: 'trifoliate', shape: 'ovate', leaflet: { w: 0.7, peak: 0.45, b1: 0.75, b2: 1.1, serr: 0.14 }, leaves: 2, len: 0.42, target: 250000 },
  /*
 * the countryside's leaves. Sweet chestnut: a long narrow leaf with deep forward teeth and a folded midrib; holly: a stiff glossy oval with a wavy spiny
 * margin (five shallow lobes, each tipped by a tooth); yew: flat dark needles in two ranks along a shoot (a compound of narrow leaflets)
 */
  chestnut: { shape: { w: 0.34, peak: 0.5, b1: 0.95, b2: 0.9, serr: 0.16 }, leaves: 5, len: 0.5, droop: 0.22, rib: true, fold: 0.3, target: 420000 },
  holly: { shape: { w: 0.6, peak: 0.5, b1: 0.85, b2: 0.85, lobes: 5, lobeDepth: 0.28, serr: 0.12 }, leaves: 6, len: 0.3, stations: 2, tipStations: 3, droop: 0.05, rib: true, fold: 0.35, lobeSamples: 2, target: 260000 },
  yew: { family: 'compound', shape: 'fern', leaflet: { w: 0.22, peak: 0.5, b1: 0.9, b2: 0.9 }, leaves: 3, len: 0.62, pairsMax: 14, stations: 1, droop: 0.12, target: 420000, hole: 0 },
  /*
 * the countryside's low shrubs drew a tree's crown (spruce 800 k, olive and ash 700 k targets: 250 to 325 k triangles under a 0.5 to 2.5 m bush). Their own forms, the
 * same leaves at a bush's budget: gorse's spines, the burnet's finer ones, the rock rose's and sage's small grey leaves, the rose's leaflets, the honeysuckle's pairs
 */
  gorse: { family: 'needles', shape: 'spruce', leaves: 3, len: 0.7, needles: 18, needleLen: 0.16, thick: 0.014, spread: 1.3, target: 110000, hole: 0 },
  burnet: { family: 'needles', shape: 'spruce', leaves: 3, len: 0.6, needles: 14, needleLen: 0.11, thick: 0.012, spread: 1.4, target: 50000, hole: 0 },
  shrublet: { shape: 'olive', leaves: 7, len: 0.3, stations: 2, tipStations: 3, droop: 0.08, target: 80000 },
  rose: { family: 'compound', shape: 'ash', leaflet: { w: 0.55, peak: 0.45, b1: 0.85, b2: 1.0, serr: 0.1 }, leaves: 2, len: 0.5, pairsMax: 3, stations: 2, target: 150000 },
  twiner: { shape: 'ovate', leaves: 4, len: 0.36, droop: 0.2, target: 140000 },
};
/** the form of a species' leaf: by the grove leaf tile or the botany leaf shape name (aliases: the grove's alder and field tree reuse hazel and oak), with the base filled in */
const FORM_ALIAS = { field: 'oak', alder: 'hazel', serrate: 'cherry', lance: 'lanceolate', lobed: 'oak', palm: 'maple', geranium: 'ivy' };
/* Needle crowns (pine, stone pine, spruce) thin by their pieces, single needles: a level that keeps a tenth of them grows each (a needle's radius x 11 to x 100), and the foliage levels let a grown piece show once its excess is 19 px (sizeErr 0.16): the shards of a 40 m pine. A needle crown's grown pieces may show only once their excess is about 5 px (sizeErr 0.6), so the finer levels hold out to 80 m and the shards come only far away. One number for both engines (grove crowns, card-free crowns of ours) and every needle form; */
export const NEEDLE_SIZE_ERR = (() => { try { const v = +new URLSearchParams(globalThis.location?.search ?? '').get('needlesize'); return v > 0 ? v : 0.6; } catch { return 0.6; } })();   /* ?needlesize=N a tuning number like ?wholethin (0.16 is the look before this fix, for a before and after on one build) */
export const needleSizeErr = (names) => ((Array.isArray(names) ? names : Object.keys(names ?? {})).some((n) => FORMS[n]?.family === 'needles' || FORMS[FORM_ALIAS[n]]?.family === 'needles') ? NEEDLE_SIZE_ERR : 0);
/*
 * the jungle's own leaf economy. A jungle crown (desc.jungle, leafTemplates({ lean: true })) spends its triangles
 * on fewer, larger sprays whose leaves are drawn with two edge stations a side (an ovate or lanceolate leaf is a kite with its crease in the normals, not a ten sided polygon), so a crown is 60 to 90 k triangles
 * with its backs, not 560 k; the cover is kept by growing the sprays (maxScale), the leaf is the same shape row, size is per card.
 */
export const JUNGLE_LEAN = {
  beech: { stations: 2, tipStations: 3, widen: 1.15, target: 190000, maxScale: 3 },
  bamboo: { stations: 2, tipStations: 3, widen: 1.1, target: 220000, maxScale: 2.4 },
  maple: { target: 190000, maxScale: 3 },
  plane: { target: 190000, maxScale: 3 },
  loquat: { stations: 2, tipStations: 3, widen: 1.15, target: 190000, maxScale: 3 },
  ash: { target: 190000, maxScale: 3 },
  jacaranda: { target: 190000, maxScale: 3 },
  bramble: { target: 190000, maxScale: 3 },
};
export function formOf(name, lean = false) { const k = FORMS[name] ? name : FORM_ALIAS[name] ?? 'beech'; return { name: k, ...FORM_BASE, ...FORMS[k], ...(lean ? JUNGLE_LEAN[k] : null) }; }
export const FORM_NAMES = Object.keys(FORMS);

/** one piece of leaf geometry (palmate, needles, leaflets) into the arrays: verts [[x,y,z], v along], tris; normals from the faces, mixed toward the crown's outside; turned so the face looks along `face` when given */
function emitPiece(acc, V, T, o) {
  const nv = V.length, A = new Array(nv).fill(0).map(() => [0, 0, 0]), F = T.map(([i, j, l]) => { const a = V[i][0], b = V[j][0], c = V[l][0]; return cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); });
  if (o.face) { let d = 0; for (const f of F) d += f[0] * o.face[0] + f[1] * o.face[1] + f[2] * o.face[2]; if (d < 0) { for (let t = 0; t < T.length; t++) { T[t] = [T[t][0], T[t][2], T[t][1]]; F[t] = F[t].map((x) => -x); } } }
  T.forEach(([i, j, l], t) => { for (const q of [i, j, l]) { A[q][0] += F[t][0]; A[q][1] += F[t][1]; A[q][2] += F[t][2]; } });
  const m = o.m ?? 0.6, c = o.centre;
  for (const back of o.sides === 2 ? [false, true] : [false]) {
    const b0 = acc.pos.length / 3, sg = back ? -1 : 1;
    for (let i = 0; i < nv; i++) {
      const p = V[i][0], n0 = norm(o.nrmOf ? o.nrmOf(i, A[i]) : A[i]), ob = norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]), n = norm([n0[0] * sg + ob[0] * m, n0[1] * sg + ob[1] * m, n0[2] * sg + ob[2] * m]);
      acc.pos.push(p[0], p[1], p[2]); acc.nrm.push(n[0], n[1], n[2]); acc.rid.push(o.k + 0.5 * V[i][1]); acc.lk?.push(o.lk ?? 0); acc.lv?.push(V[i][1]); acc.lu?.push(V[i][2] ?? 0);
    }
    for (const [i, j, l] of T) back ? acc.idx.push(b0 + i, b0 + l, b0 + j) : acc.idx.push(b0 + i, b0 + j, b0 + l);
  }
}
/*
 * a cluster of blossom as one small closed ball of ten triangles, its flatter side to the twig (as an open dome of five, those facing away left their neighbours as lone plates in the air). Its place in uv is flat, the same on both
 * sides: u across, v along, either middle at 0, 0.5, so the petal material can lay whole flowers on it
 */
function clusterDome(acc, o) {
  const { P, f, R, cup, turn, k, lk, centre, sides, r } = o, e1 = norm(cross(f, Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(f, e1), S = o.ballIn ?? 1, sides5 = S < 1 ? 4 : 5, hub = [0, 1, 2].map((i) => P[i] - f[i] * R * cup * 0.78), at = (x, y, h) => [0, 1, 2].map((i) => hub[i] + ((e1[i] * x + e2[i] * y) * R + f[i] * (h + cup * 0.78) * R) * S), V = [[at(0, 0, 0), 0.5, 0]], T = [], N = [f];
  for (let p = 0; p < sides5; p++) { const th = turn + p * 6.2832 / sides5 + 0.3 * (r(p + 20) - 0.5), m = 0.88 + 0.12 * r(p + 30), x = Math.cos(th) * m, y = Math.sin(th) * m; V.push([at(x, y, -cup * m * m), 0.5 + y / 2, x]); N.push(norm([0, 1, 2].map((i) => f[i] + (e1[i] * x + e2[i] * y) * cup * 1.6))); T.push([0, 1 + p, 1 + (p + 1) % sides5]); }
  V.push([at(0, 0, -cup * 1.55), 0.5, 0]); N.push([-f[0], -f[1], -f[2]]); for (let p = 0; p < sides5; p++) T.push([1 + sides5, 1 + (p + 1) % sides5, 1 + p]);
  emitPiece(acc, V, T, { centre, sides, k, lk: lk * 0.48, m: 0.25, nrmOf: (i) => N[i] });   /* no face to turn to: it is closed, and wound outward here */
  /* the faces: round the ball by the golden angle, each a little out from it and leaning its own way, so from anywhere some stand past its edge. lk over a half says face to the petal material */
  for (let j = 0, nf = o.faces ?? 0; j < nf; j++) {
    const a = turn + j * 2.39996, z = 1 - (2 * (j + 0.5)) / nf, q = Math.sqrt(1 - z * z), g = norm([0, 1, 2].map((i) => (e1[i] * Math.cos(a) + e2[i] * Math.sin(a)) * q + f[i] * z)), n = norm(g.map((x, i) => x + 1.5 * (r(40 + j * 7 + i) - 0.5))), t1 = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross(n, t1), b = 6.28 * r(43 + j * 7), L = o.face * (0.85 + 0.3 * r(44 + j * 7));
    const at3 = [0, 1, 2].map((i) => hub[i] + ((e1[i] * Math.cos(a) + e2[i] * Math.sin(a)) * q + f[i] * z * cup * 0.78) * R * 0.95 + n[i] * 0.02);
    emitPiece(acc, [0, 1, 2].map((c) => { const u = 1.5708 + c * 2.0944, w = u + b; return [[0, 1, 2].map((i) => at3[i] + (t1[i] * Math.cos(w) + t2[i] * Math.sin(w)) * L), 0.5 + Math.sin(u) / 2, Math.cos(u)]; }), [[0, 1, 2]], { centre, sides, k, lk: 0.53 + 0.46 * r(45 + j * 7), m: 0.25, nrmOf: () => norm(n.map((x, i) => x + g[i])) });
  }
}
/** a palmate leaf: the lobe tips and the sinuses between them round the petiole's end, a fan from there (2 x lobes triangles a face), cupped a little and drooped at the tips */
function palmateLeaf(acc, o) {
  const { P, a, sd, nf, len, row, k, centre, sides, lk } = o, L = Math.max(3, Math.min(o.lobesMax ?? 9, Math.round(row.lobes || 5))), depth = Math.min(0.85, row.lobeDepth ?? 0.5);
  const spread = Math.PI * (L >= 9 ? 0.82 : 0.62), C = [P[0] + a[0] * len * 0.12, P[1] + a[1] * len * 0.12, P[2] + a[2] * len * 0.12];
  const at = (th, r) => { const ca = Math.cos(th), sa = Math.sin(th), z = -o.droop * len * (r / len) * (r / len) * 0.6 + 0.05 * r; return [C[0] + (a[0] * ca + sd[0] * sa) * r + nf[0] * z, C[1] + (a[1] * ca + sd[1] * sa) * r + nf[1] * z, C[2] + (a[2] * ca + sd[2] * sa) * r + nf[2] * z]; };
  const R = (th) => len * 0.62 * (1 - 0.32 * Math.abs(th) / Math.PI), V = [[C, 0]], rim = [];
  const ux = (th, r) => Math.sin(th) * r / (len * 0.62); rim.push([at(-spread - 0.35, len * 0.16), 0.1, ux(-spread - 0.35, len * 0.16)]);
  const step = 2 * spread / (L - 1), dep = o.soft ? depth * 0.8 : depth;   /* o.soft rounds each lobe with two shoulders beside its tip (maple, plane) */
  for (let i = 0; i < L; i++) { const th = -spread + step * i; if (o.soft) rim.push([at(th - step * 0.2, R(th) * 0.86), 0.9, ux(th - step * 0.2, R(th) * 0.86)]); rim.push([at(th, R(th)), 1, ux(th, R(th))]); if (o.soft) rim.push([at(th + step * 0.2, R(th) * 0.86), 0.9, ux(th + step * 0.2, R(th) * 0.86)]); if (i < L - 1) { const ts = th + step / 2; rim.push([at(ts, R(ts) * (1 - dep)), 0.5, ux(ts, R(ts) * (1 - dep))]); } }
  rim.push([at(spread + 0.35, len * 0.16), 0.1, ux(spread + 0.35, len * 0.16)]);
  V.push(...rim); const T = []; for (let j = 1; j < V.length - 1; j++) T.push([0, j, j + 1]);
  emitPiece(acc, V, T, { face: nf, centre, sides, k, lk });
}
/** a needle sprig: needles round a shoot by the golden angle, each three thin faces from its base ring to its point (3 triangles, closed from every side), the normals round the needle */
function needleSprig(acc, o) {
  const { P, a, len, k, centre, sides, lk, f, r } = o, n = f.needles, GA = 2.39996, up0 = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e1 = norm(cross(a, up0)), e2 = norm(cross(a, e1));
  for (let j = 0; j < n; j++) {
    const t0 = f.from ?? 0.08, t = t0 + (0.98 - t0) * j / n, ph = j * GA, rad = [e1[0] * Math.cos(ph) + e2[0] * Math.sin(ph), e1[1] * Math.cos(ph) + e2[1] * Math.sin(ph), e1[2] * Math.cos(ph) + e2[2] * Math.sin(ph)];
    const beta = (f.spread ?? 0.9) * (0.7 + 0.3 * r(j * 3 + 1)) * (1 - 0.35 * t), d = norm([a[0] * Math.cos(beta) + rad[0] * Math.sin(beta), a[1] * Math.cos(beta) + rad[1] * Math.sin(beta), a[2] * Math.cos(beta) + rad[2] * Math.sin(beta)]);
    const l = len * f.needleLen * (1 - 0.25 * r(j * 3 + 2)) * (1 - 0.3 * t * t), w = len * f.thick, B = [P[0] + a[0] * len * t, P[1] + a[1] * len * t, P[2] + a[2] * len * t];
    if (f.blade) { const sdb = norm(cross(d, rad)), b2 = w * 1.3, V = [[[B[0] - sdb[0] * b2, B[1] - sdb[1] * b2, B[2] - sdb[2] * b2], 0, -1], [[B[0] + sdb[0] * b2, B[1] + sdb[1] * b2, B[2] + sdb[2] * b2], 0, 1], [[B[0] + d[0] * l, B[1] + d[1] * l, B[2] + d[2] * l], 1]]; emitPiece(acc, V, [[0, 1, 2]], { face: cross(sdb, d), centre, sides, k: k + j * 0.01, lk: (lk + j * 0.618) % 1, m: 0.45, nrmOf: () => norm([rad[0] + d[0] * 0.4, rad[1] + d[1] * 0.4, rad[2] + d[2] * 0.4]) }); continue; }
    const q1 = norm(cross(d, up0[0] === 0 && Math.abs(d[1]) > 0.95 ? [1, 0, 0] : up0)), q2 = norm(cross(d, q1));
    const ring = [0, 1, 2].map((s) => { const th = s * 2.0944; return [B[0] + (q1[0] * Math.cos(th) + q2[0] * Math.sin(th)) * w, B[1] + (q1[1] * Math.cos(th) + q2[1] * Math.sin(th)) * w, B[2] + (q1[2] * Math.cos(th) + q2[2] * Math.sin(th)) * w]; });
    const tip = [B[0] + d[0] * l, B[1] + d[1] * l, B[2] + d[2] * l], V = [[ring[0], 0, -1], [ring[1], 0, 1], [ring[2], 0, 0], [tip, 1]], T = [[0, 1, 3], [1, 2, 3], [2, 0, 3]];
    for (let t3 = 0; t3 < 3; t3++) { const [i0, i1, i2] = T[t3], A = V[i0][0], Bv = V[i1][0], Cv = V[i2][0], fn = cross([Bv[0] - A[0], Bv[1] - A[1], Bv[2] - A[2]], [Cv[0] - A[0], Cv[1] - A[1], Cv[2] - A[2]]), mid = [(A[0] + Bv[0]) / 2 - B[0], (A[1] + Bv[1]) / 2 - B[1], (A[2] + Bv[2]) / 2 - B[2]];
      if (fn[0] * mid[0] + fn[1] * mid[1] + fn[2] * mid[2] < 0) T[t3] = [i0, i2, i1]; }
    emitPiece(acc, V, T, { centre, sides, k: k + j * 0.01, lk: (lk + j * 0.618) % 1, m: 0.45, nrmOf: (i) => (i < 3 ? [V[i][0][0] - B[0], V[i][0][1] - B[1], V[i][0][2] - B[2]] : d) });
  }
}
/** a compound leaf: a rachis along a, leaflet pairs along it (slanted forward by the row's x2), a terminal leaflet; the rachis arches down by droop (a palm frond's arch) */
function compoundLeaf(acc, o) {
  const { P, a, sd, nf, len, row, k, centre, sides, lk, f, r } = o, pairs = Math.max(1, Math.min(f.pairsMax ?? 8, Math.round(row.x1 || 5))), slant = row.x2 || 0.6, fill = row.x3 || 0.6;
  const out = leafOutline(f.leaflet), pk = f.leaflet.peak ?? 0.42, st = stationsOf(f.stations ?? 2, pk), stT = stationsOf((f.stations ?? 2) + 1, pk), scale = f.family === 'scale';
  const rach = (t) => { const z = -(f.droop ?? 0.2) * len * t * t * 0.5; return [P[0] + a[0] * len * t + nf[0] * z, P[1] + a[1] * len * t + nf[1] * z, P[2] + a[2] * len * t + nf[2] * z]; };
  const tang = (t) => { const p = rach(Math.max(0, t - 0.02)), q = rach(Math.min(1, t + 0.02)); return norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]); };
  const ll0 = scale ? len * 0.2 : len * (0.62 / Math.sqrt(pairs)) * (0.6 + 0.6 * fill);
  for (let j = 0; j < pairs; j++) {
    const t = 0.12 + 0.8 * j / Math.max(1, pairs - (scale ? 0 : 0.5)), T0 = tang(t), Pq = rach(t), taper = f.shape === 'palmfrond' ? 1 - 0.55 * Math.abs(t - 0.45) : 1 - 0.25 * t;
    for (const s of [-1, 1]) {
      const ang = s * (Math.PI / 2 - slant * 0.9) * (scale ? 0.7 : 1), ca = Math.cos(ang), sa = Math.sin(ang), sdT = norm(cross(nf, T0)), dir = norm([T0[0] * ca + sdT[0] * sa, T0[1] * ca + sdT[1] * sa, T0[2] * ca + sdT[2] * sa]);
      const sdl = norm(cross(nf, dir)), nfl = norm(cross(sdl, dir)), lr = r(j * 7 + (s > 0 ? 1 : 2));
      pushLeaf(acc, { P: Pq, a: dir, sd: sdl, nf: nfl, len: ll0 * taper * (0.9 + 0.2 * lr), outline: out, st, sides, droop: 0.12, fold: 0.1, wave: 0.02, ph: j, k: k + j * 0.02, centre, lk: (lk + j * 0.37 + (s > 0 ? 0.5 : 0)) % 1 });
    }
  }
  if (!scale && f.shape !== 'palmfrond') { const T1 = tang(1), sdl = norm(cross(nf, T1)), nfl = norm(cross(sdl, T1)); pushLeaf(acc, { P: rach(0.94), a: T1, sd: sdl, nf: nfl, len: ll0 * 1.05, outline: out, st: stT, sides, droop: 0.1, fold: 0.1, wave: 0.02, ph: 0, k: k + 0.9, centre, lk }); }
}
/** the edge stations of a simple leaf for its row: lobed rows sample every lobe's peak and sinus, toothed rows (serr 0.1 and up) put a notch between stations; -> { st, mul } */
function simpleStations(row, n, pk, per = 4) {
  if ((row.lobes ?? 0) > 0 && (row.lobeDepth ?? 0) > 0.2) { const L = row.lobes, st = []; for (let j = 1; j < per * L; j++) st.push(0.06 + 0.9 * j / (per * L)); return { st, mul: null }; }
  const base = stationsOf(n, pk); if (!((row.serr ?? 0) >= 0.1)) return { st: base, mul: null };
  const st = [], mul = []; base.forEach((v, i) => { st.push(v); mul.push(1); if (i < base.length - 1) { st.push((v + base[i + 1]) / 2); mul.push(1 - 0.6 * row.serr); } }); return { st, mul };
}

/*
 * the templates are made once per set of numbers that shape them (the
 * leafCrownRange copies them into each crown). leafTemplatesBuilt counts the real builds.
 */
const TEMPLATES = new Map();
export let leafTemplatesBuilt = 0;
export function leafTemplates(o = {}) {
  const key = JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]])) + (LEAF.on ? '|lf1' : ''), hit = TEMPLATES.get(key); if (hit) return hit;
  const T = makeLeafTemplates(o); TEMPLATES.set(key, T); leafTemplatesBuilt++; return T;
}
function makeLeafTemplates(o) {
  const F = { ...formOf(o.form ?? o.leaf ?? (typeof o.species === 'string' ? o.species : null) ?? 'beech', !!o.lean), ...(o.over ?? null) }, fam = F.family;
  const nLeaves = o.leaves ?? F.leaves, len0 = o.len ?? F.len, nv = o.variants ?? CROWN.variants, seed = o.seed ?? 7, ns = o.stations ?? F.stations, sides = (o.sides ?? CROWN.sides) === 2 ? 2 : 1;
  const row = shapeRow(o.shape ?? F.shape), outline = leafOutline(row), pk = Math.max(0.12, Math.min(0.9, row.peak ?? 0.42)), SS = simpleStations(row, ns, pk, F.lobeSamples), ST = simpleStations(row, o.tipStations ?? F.tipStations, pk, F.lobeSamples), stSide = SS.st, stTip = ST.st;
  const PLAIN = fam === 'simple' && !F.strip && !F.shoot && !F.rib && !(row.lobes > 0) && !SS.mul, FN = PLAIN && o.fine ? Array.from({ length: o.fine }, (_, i) => 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / (o.fine + 1))) : null;   /* o.fine: points a side, closer together at the base and the tip, where the edge turns; a toothed edge keeps its own */
  if (F.widen) { SS.mul = stSide.map((_, i) => (SS.mul?.[i] ?? 1) * F.widen); ST.mul = stTip.map((_, i) => (ST.mul?.[i] ?? 1) * F.widen); }   /* a leaf of one or two stations is a kite with less area than the polygon; widen gives the area back */
  const variants = [];
  for (let v = 0; v < nv; v++) {
    const acc = { pos: [], nrm: [], rid: [], idx: [], lk: [], lv: [], lu: [] }, r = (i) => hash(v * 131 + i, seed), hand = r(1) < 0.5 ? 1 : -1, n = Math.max(1, nLeaves), bend = (r(2) - 0.5) * 0.3, sz = 0.9 + 0.2 * r(3);
    if (fam === 'blossom') {   /* balls round a twig, from its foot to past its end, by the golden angle */
      const centre = [0, 0.42, -0.12], m = F.domes; for (let k = 0; k < m; k++) { const rk = (i) => hash(v * 977 + k * 31 + i, seed + 5), t = (k + 0.2 + 0.6 * rk(1)) / m, a = k * 2.39996 + 6.28 * r(4), end = k === m - 1 ? 1.4 : 0, f = norm([Math.cos(a), 0.12 + end + 0.5 * (rk(2) - 0.5), Math.sin(a)]), s = F.stalk * (0.7 + 0.6 * rk(3));
        clusterDome(acc, { P: [bend * t * t + f[0] * s, 0.08 + 0.5 * t + f[1] * s, f[2] * s], f, R: F.dome * (0.85 + 0.3 * rk(5)), cup: F.cup, turn: 6.28 * rk(6), k, lk: rk(7), centre, sides, r: rk, faces: F.faces, face: F.face, ballIn: F.ballIn }); }
      variants.push({ pos: Float32Array.from(acc.pos), nrm: Float32Array.from(acc.nrm), rid: Float32Array.from(acc.rid), lk: Float32Array.from(acc.lk), lv: Float32Array.from(acc.lv), lu: Float32Array.from(acc.lu), idx: Uint32Array.from(acc.idx), tris: acc.idx.length / 3 }); continue;
    }
    if (fam !== 'simple' && fam !== 'palmate') {   /* the shoots of a needle, compound, scale or trifoliate spray fan up from the card's base */
      const centre = [0, 0.42, -0.12];
      for (let k = 0; k < n; k++) {
        const rk = (i) => hash(v * 977 + k * 31 + i, seed + 5), ang = n === 1 ? (rk(1) - 0.5) * 0.3 : (k / (n - 1) - 0.5) * (fam === 'needles' ? 1.0 : 0.8) + (rk(1) - 0.5) * 0.2, lift = (rk(2) - 0.5) * 0.3;
        const a = norm([Math.sin(ang), Math.cos(ang), lift]), sd = norm(cross([0, 0, 1], a)), nf = norm(cross(sd, a)), P = [0, 0.04, 0], len = len0 * sz * (0.85 + 0.25 * rk(3)), lk = rk(4), rr = (i) => hash(v * 577 + k * 53 + i, seed + 9);
        if (fam === 'needles' && F.comb) {   /* cords hanging under the shoot: the share F.comb of them hang, the rest lie */
          const t = k ? 0.05 + 0.88 * ((k - 1 + 0.5 * rk(5)) / Math.max(1, n - 1)) : 0, sg = k % 2 ? 1 : -1, hang = k && rk(6) < F.comb, Lk = k ? len0 * sz * (hang ? 0.3 + 0.34 * rk(3) : 0.34 + 0.16 * rk(3)) * (1 - 0.45 * t) : len0 * sz, ak = k ? norm(hang ? [sg * (0.1 + 0.42 * rk(7)), 0.12 + 0.3 * rk(8), -1] : [sg * 0.8, 0.62, -0.2 - 0.3 * rk(2)]) : norm([0, 1, -0.05]);
          needleSprig(acc, { P: [0, 0.02 + len0 * sz * t, -0.05 * t], a: ak, len: Lk, k, centre, sides, lk, f: { ...F, needles: Math.max(5, Math.round(F.needles * (k ? 0.45 + 1.1 * Lk / len0 : 1.4))), needleLen: Math.min(0.55, F.needleLen * len0 / Math.max(0.2, Lk)), thick: F.thick * len0 / Math.max(0.2, Lk) }, r: rr }); }
        else if (fam === 'needles' && F.feather) {   /* a flat feathered spray (spruce): one long shoot up the card and side shoots off it, forward and hanging, shorter toward the tip; needles by a shoot's length */
          const t = k ? 0.1 + 0.72 * ((k - 1) / Math.max(1, n - 2)) : 0, sg = k % 2 ? 1 : -1, th = k ? sg * (0.95 - 0.35 * t) : 0, Lk = k ? len0 * sz * 0.5 * (1 - 0.62 * t) * (0.85 + 0.3 * rk(3)) : len0 * sz, ak = norm([Math.sin(th), Math.cos(th), k ? -0.3 - 0.25 * rk(2) : -0.06]);
          needleSprig(acc, { P: [0, 0.02 + len0 * sz * t, -0.05 * t], a: ak, len: Lk, k, centre, sides, lk, f: { ...F, needles: Math.max(5, Math.round(F.needles * (k ? 0.62 * (1 - 0.35 * t) : 1.15))), needleLen: F.needleLen * len0 / Math.max(0.2, Lk) * (k ? 0.85 : 1), thick: F.thick * len0 / Math.max(0.2, Lk) }, r: rr }); }
        else if (fam === 'needles') needleSprig(acc, { P, a, len, k, centre, sides, lk, f: F, r: rr });
        else if (fam === 'trifoliate') for (const [s, th] of [[0, 0], [1, -1.0], [2, 1.0]]) { const c = Math.cos(th), si = Math.sin(th), al = norm([a[0] * c + sd[0] * si, a[1] * c + sd[1] * si, a[2] * c + sd[2] * si]), sdl = norm(cross([0, 0, 1], al)), nfl = norm(cross(sdl, al)), st0 = s ? 0.3 : 0.5, b = [P[0] + a[0] * len * st0, P[1] + a[1] * len * st0, P[2] + a[2] * len * st0];
          pushLeaf(acc, { P: b, a: al, sd: sdl, nf: nfl, len: len * (s ? 0.62 : 0.75), outline: leafOutline(F.leaflet), st: simpleStations(F.leaflet, 3, F.leaflet.peak).st, hwMul: simpleStations(F.leaflet, 3, F.leaflet.peak).mul, sides, droop: 0.15, fold: 0.14, wave: 0.03, ph: s + v, k: k + s * 0.1, centre, lk: (lk + s * 0.33) % 1 }); }
        else compoundLeaf(acc, { P, a, sd, nf, len, row, k, centre, sides, lk, f: F, r: rr });
      }
      variants.push({ pos: Float32Array.from(acc.pos), nrm: Float32Array.from(acc.nrm), rid: Float32Array.from(acc.rid), lk: Float32Array.from(acc.lk), lv: Float32Array.from(acc.lv), lu: Float32Array.from(acc.lu), idx: Uint32Array.from(acc.idx), tris: acc.idx.length / 3 });
      continue;
    }
    const twig = (t) => [bend * t * t, 0.1 + 0.62 * t, 0.015 * Math.sin(t * 3)], centre = [0, 0.42, -0.12];
    const tw = (t) => { const a = twig(Math.max(0, t - 0.02)), b = twig(Math.min(1, t + 0.02)); return norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); };
    for (let k = 0; k < n; k++) {
      const term = k === n - 1, t = term ? 1 : F.whorl ? F.whorl + (1 - F.whorl) * (k / Math.max(1, n - 1)) : 0.14 + 0.66 * (n > 2 ? k / (n - 2) : 0.5), side = hand * (k % 2 ? -1 : 1), rk = (i) => hash(v * 977 + k * 31 + i, seed + 5);
      const tg = tw(t), ang = term ? (rk(1) - 0.5) * 0.3 : side * (0.75 + 0.35 * rk(1)) * (F.angle ?? 1), c = Math.cos(ang), s = Math.sin(ang);
      const a0 = norm([tg[0] * c + tg[1] * s, tg[1] * c - tg[0] * s, tg[2] + (rk(2) - 0.5) * 0.2]), P = twig(t);
      const roll = (rk(3) - 0.5) * 0.5 * (F.wide ?? 1), tilt = (rk(4) - 0.5) * 0.35 + (F.wide ? (rk(8) - 0.5) * F.wide : 0);
      const sd0 = norm(cross([0, 0, 1], a0)), nf0 = norm(cross(sd0, a0)), cr = Math.cos(roll), sr = Math.sin(roll);
      const sd = [sd0[0] * cr + nf0[0] * sr, sd0[1] * cr + nf0[1] * sr, sd0[2] * cr + nf0[2] * sr], nf = norm(cross(sd, a0)), a = norm([a0[0] + nf[0] * tilt, a0[1] + nf[1] * tilt, a0[2] + nf[2] * tilt]);
      const size = len0 * sz * (term ? 0.82 : 1 - 0.32 * t) * (0.9 + 0.2 * rk(5)), lk = hash(v * 977 + k * 31 + 99, seed + 5), dr = F.droop * (0.6 + 0.8 * rk(6));
      if (fam === 'palmate') { palmateLeaf(acc, { P, a, sd, nf, len: size, row, k, centre, sides, lk, droop: dr, lobesMax: F.lobesMax, soft: F.soft }); continue; }
      if (F.shoot) { pushShoot(acc, { P, a, sd, nf, len: size, asp: F.shoot, sides, droop: dr, k, centre, lk }); continue; }
      if (F.strip) { pushStrip(acc, { P, a, sd, nf, len: size, strip: F.strip, sides, droop: dr, fold: F.fold ?? CROWN.fold, k, centre, lk }); continue; }
      pushLeaf(acc, { P, a, sd, nf, len: size, outline, fine: !!FN, st: FN ?? (term ? stTip : stSide), hwMul: FN ? null : term ? ST.mul : SS.mul, sides, droop: dr, fold: F.fold ?? CROWN.fold, rib: F.rib, wave: CROWN.wave, ph: k + v, k, centre, out: acc, lk, hole: hash(v * 977 + k * 31 + 77, seed + 5) < F.hole });
    }
    variants.push({ pos: Float32Array.from(acc.pos), nrm: Float32Array.from(acc.nrm), rid: Float32Array.from(acc.rid), lk: Float32Array.from(acc.lk), lv: Float32Array.from(acc.lv), lu: Float32Array.from(acc.lu), idx: Uint32Array.from(acc.idx), tris: acc.idx.length / 3 });
  }
  return { variants, sides, plain: PLAIN ? ns : 0, round: FN ? o.fine : 0, form: F.name, family: fam, target: F.target, maxScale: F.maxScale, ...(F.backs === false ? { backs: false } : null), ...(F.cut ? { cut: F.cut } : null), ...(F.twig ? { twig: F.twig } : null), ...(F.thin ? { thin: F.thin } : null)   /* how soon the crown's coarser levels take over: the cluster build's own two factors (errScale on how far a piece moved, sizeErr on how much it grew, outline on how much a lobed leaf lost when it was drawn with fewer triangles) */, ...(F.core && !o.lean && o.core !== false ? { core: { ...F.core, variants: leafTemplates({ ...o, form: F.name, sides, over: F.core.over, core: false }).variants } } : null) };
}

/** the near level's quads read back (buildLeaves: 4 vertices a plain quad, 6 a cupped one; the second quad of a crossed card is another plain quad): -> arrays a card each */
export function cardsOfLeafGeometry(pos, idx, info) { return runAll(cardsOfLeafGeometrySteps(pos, idx, info)); }
/* the same in steps (due: the caller's time slice is spent) */
export function* cardsOfLeafGeometrySteps(pos, idx, info, due = () => false) {
  const at = [], up = [], side = [], nrm = [], sz = [], o = [], rnd = [], tile = [];
  for (let i = 0, q = 0; i + 5 < idx.length; q++) {
    if ((q & 2047) === 2047 && due()) yield;
    const b = idx[i], w = idx[i + 2] === b + 3 ? 2 : 3, ni = (w - 1) * 6, p = (v) => [pos[(b + v) * 3], pos[(b + v) * 3 + 1], pos[(b + v) * 3 + 2]];
    const BL = p(0), BR = p(w - 1), TL = p(w), s = [BR[0] - BL[0], BR[1] - BL[1], BR[2] - BL[2]], u = [TL[0] - BL[0], TL[1] - BL[1], TL[2] - BL[2]], z = Math.hypot(s[0], s[1], s[2]) || 1e-6;
    const sd = [s[0] / z, s[1] / z, s[2] / z], upN = norm(u);
    at.push((BL[0] + BR[0]) / 2, (BL[1] + BR[1]) / 2, (BL[2] + BR[2]) / 2); up.push(...upN); side.push(...sd); nrm.push(...norm(cross(sd, upN))); sz.push(z);
    o.push(info[b * 4], info[b * 4 + 1], info[b * 4 + 2]); const iw = info[b * 4 + 3]; tile.push(Math.floor(iw)); rnd.push((iw - Math.floor(iw)) / 0.99);
    i += ni;
  }
  return { n: sz.length, at: Float32Array.from(at), up: Float32Array.from(up), side: Float32Array.from(side), nrm: Float32Array.from(nrm), sz: Float32Array.from(sz), o: Float32Array.from(o), rnd: Float32Array.from(rnd), tile: Int16Array.from(tile) };
}

/** which cards are kept for a triangle target, and by how much the kept ones grow so the crown keeps its cover: -> { keepFrac, scale, n } (cards are kept by their own hashed number, so the choice is stable) */
/*
 * SPRAYS ON THE INNER WOOD: the cards sit at the branch ends, so the inner twigs were bare. Candidate points are the bark's own vertices on thin wood (the
 * shortest edge of a bark triangle is a ring edge, 2 r sin(pi / seg), so a short one means a thin twig; maxEdge in metres), picked by hash, each a spray standing on the twig: its face out of the twig, its up between the
 * twig's outward and the sky. Returns cards in the same arrays as cardsOfLeafGeometry (n = frac x the tip cards, fewer when the wood has fewer candidates).
 */
export function innerCards(bpos, bidx, Q, o = {}) { return runAll(innerCardsSteps(bpos, bidx, Q, o)); }
export function* innerCardsSteps(bpos, bidx, Q, o = {}, due = () => false) {
  const maxEdge = o.maxEdge ?? 0.05, want = Math.round((o.frac ?? CROWN.innerFrac) * Q.n), seed = o.seed ?? 11, nb = bpos.length / 3, thin = new Uint8Array(nb);
  for (let i = 0; i + 2 < bidx.length; i += 3) { if ((i % 98304) === 98301 && due()) yield; for (let e = 0; e < 3; e++) { const a = bidx[i + e], b = bidx[i + (e + 1) % 3], d = Math.hypot(bpos[a * 3] - bpos[b * 3], bpos[a * 3 + 1] - bpos[b * 3 + 1], bpos[a * 3 + 2] - bpos[b * 3 + 2]); if (d < maxEdge && d > 1e-5) { thin[a] = 1; thin[b] = 1; } } }
  const cand = []; const cl = o.clear; for (let i = 0; i < nb; i++) if (thin[i] && !(cl && bpos[i * 3 + 1] < cl[3] && Math.hypot(bpos[i * 3] - cl[0], bpos[i * 3 + 2] - cl[1]) < cl[2])) cand.push(i);   /* clear [x, z, radius, height]: none on the bole */
  const med = Float32Array.from(Q.sz).sort()[Math.floor(Q.n / 2)] || 0.5,   /* a typed sort (the same order, no comparator) */ step = cand.length / Math.max(1, want), pick = [];
  for (let k = 0; k < want && k * step < cand.length; k++) pick.push(cand[Math.min(cand.length - 1, Math.floor((k + hash(k, seed)) * step))]);
  const n = pick.length, at = new Float32Array(n * 3), up = new Float32Array(n * 3), side = new Float32Array(n * 3), nrm = new Float32Array(n * 3), sz = new Float32Array(n), oo = new Float32Array(n * 3), rnd = new Float32Array(n), tile = new Int16Array(n);
  if (due()) yield;
  for (let k = 0; k < pick.length; k++) {
    if ((k & 4095) === 4095 && due()) yield;
    const v = pick[k];
    const p = [bpos[v * 3], bpos[v * 3 + 1], bpos[v * 3 + 2]], N = norm(o.normals ? [o.normals[v * 3], o.normals[v * 3 + 1], o.normals[v * 3 + 2]] : [0, 1, 0]);
    const j = [hash(k, seed + 1) - 0.5, hash(k, seed + 2) * 0.4, hash(k, seed + 3) - 0.5], u0 = norm([N[0] * 0.5 + j[0], N[1] * 0.5 + 0.6 + j[1], N[2] * 0.5 + j[2]]), d = u0[0] * N[0] + u0[1] * N[1] + u0[2] * N[2];
    const U = norm([u0[0] - N[0] * d, u0[1] - N[1] * d, u0[2] - N[2] * d]), S = norm(cross(U, N));
    at.set(p, k * 3); up.set(U, k * 3); side.set(S, k * 3); nrm.set(N, k * 3); oo.set(N, k * 3); sz[k] = med * (o.size ?? CROWN.innerSize) * (0.8 + 0.4 * hash(k, seed + 4)); rnd[k] = hash(k, seed + 5);
  }
  return { n, at, up, side, nrm, sz, o: oo, rnd, tile };
}
/** the tip cards then the inner sprays as one set of cards */
export function joinCards(A, B) {
  const f = (k, w) => { const r = new A[k].constructor((A.n + B.n) * w); r.set(A[k], 0); r.set(B[k], A.n * w); return r; };
  return { n: A.n + B.n, at: f('at', 3), up: f('up', 3), side: f('side', 3), nrm: f('nrm', 3), sz: f('sz', 1), o: f('o', 3), rnd: f('rnd', 1), tile: f('tile', 1) };
}

export function crownPlan(Q, T, target) {
  const per = T.variants.reduce((a, v) => a + v.tris, 0) / T.variants.length, cap = Math.max(1, Math.floor((target ?? CROWN.defaultTarget) / per));
  /* kept by the cap-th smallest card number, so the target holds exactly (the cards' numbers are not spread evenly: the beech kept 708 k for 500 k) */
  /* Q.key, when a caller set it (the jungle's lean crown: rnd over the card's share of open sky), ranks the cards instead of rnd, so the dark interior goes first; Q.eff is the cover the cards give (their weights summed) */
  const key = Q.key ?? Q.rnd; let keepFrac = Q.key ? Infinity : 1; if (cap < Q.n) { const r = Float32Array.from(key).sort(); keepFrac = r[cap - 1] + 1e-7; } let n = 0; for (let i = 0; i < Q.n; i++) if (key[i] < keepFrac) n++;
  return { keepFrac, n, scale: n >= Q.n ? 1 : Math.min(T.maxScale ?? CROWN.maxScale, Math.max(Q.key ? 1 : 0, Math.sqrt((Q.eff ?? Q.n) / Math.max(1, n)) * 0.92)), perCluster: per };
}

/** how near each card stands to the crown's own skin, from any side (0 the skin, less the deeper): the cards counted in cells a thirtieth of the crown wide, the air outside flooded in, and the steps from it */
export function skinOf(Q) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < Q.n * 3; i++) { const a = i % 3, v = Q.at[i]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const e = Math.max(1e-3, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 30), n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / e) + 3), cell = (i) => { const [x, y, z] = [0, 1, 2].map((a) => 1 + Math.floor((Q.at[i * 3 + a] - lo[a]) / e)); return (z * n[1] + y) * n[0] + x; }, N = n[0] * n[1] * n[2], cnt = new Uint16Array(N), D = new Int16Array(N).fill(-1);
  for (let i = 0; i < Q.n; i++) cnt[cell(i)]++; const min = Math.max(1, (Q.n / Math.max(1, cnt.reduce((a, c) => a + (c > 0), 0))) * 0.3), step = [1, -1, n[0], -n[0], n[0] * n[1], -n[0] * n[1]]; let edge = [0]; D[0] = 0;
  const inside = (q, s) => { const r = q + s; if (r < 0 || r >= N) return false; if (s === 1 || s === -1) return Math.floor(r / n[0]) === Math.floor(q / n[0]); if (s === n[0] || s === -n[0]) return Math.floor(r / (n[0] * n[1])) === Math.floor(q / (n[0] * n[1])); return true; };
  const skin = []; for (let h = 0; h < edge.length; h++) for (const s of step) { const r = edge[h] + s; if (!inside(edge[h], s) || D[r] >= 0) continue; if (cnt[r] < min) { D[r] = 0; edge.push(r); } else { D[r] = 1; skin.push(r); } }
  for (let h = 0; h < skin.length; h++) for (const s of step) { const r = skin[h] + s; if (inside(skin[h], s) && D[r] < 0) { D[r] = D[skin[h]] + 1; skin.push(r); } }
  const out = new Float32Array(Q.n); for (let i = 0; i < Q.n; i++) out[i] = -D[cell(i)] - 0.9 * hash(i, 41); return out;
}
/* A CROWN WITH AN INSIDE. T.core { over (what the inner twigs change in the species' own form: fewer and larger leaves), share (of the triangles), frac (of the cards at most, the ones furthest from its skin), deep (never nearer than this many cells; of a crown of clouds heart: this near a cloud's middle, tree-habit.js cloudAt), back (how far it is set in, in card sizes), size, maxScale }: deep in the crown, where no leaf can be told from the next, a card is a few of the species' leaves, larger; what that saves goes to real leaves on the outside. open: how near each card is to the crown's skin (skinOf). -> the plan, and Q.pick (0 left out, 1 a twig, 2 a core piece) */
export function corePlan(Q, T, target, open, limit = T.core.deep ?? -2) {
  const C = T.core, mean = (V, f) => V.reduce((a, v) => a + f(v), 0) / V.length, per = mean(T.variants, (v) => v.tris), perC = mean(C.variants, (v) => v.tris), cut = Math.min(limit, Float32Array.from(open).sort()[Math.min(Q.n - 1, Math.floor(C.frac * Q.n))]), pick = (Q.pick = new Uint8Array(Q.n)), key = [[], []];
  const rk = (i) => (open[i] >= 9 && C.lowMore ? Q.rnd[i] * C.lowMore : Q.rnd[i]);   /* the lowest boughs, the ones you stand beside, keep more of their leaves */
  for (let i = 0; i < Q.n; i++) key[open[i] < cut ? 1 : 0].push(rk(i));
  const all = target / Math.max(1, key[0].length * per + key[1].length * perC);   /* C.even: one share of both kinds, so one size of leaf in the whole tree */
  const cap = C.even ? [Math.floor(all * key[0].length), Math.floor(all * key[1].length)] : [Math.floor((target * (1 - C.share)) / per), Math.floor((target * C.share) / perC)], n = [0, 0], keep = key.map((k, j) => (cap[j] < k.length ? Float32Array.from(k).sort()[Math.max(0, cap[j] - 1)] + 1e-7 : 2));
  for (let i = 0; i < Q.n; i++) { const j = open[i] < cut ? 1 : 0; if (rk(i) < keep[j]) { pick[i] = 1 + j; n[j]++; } }
  const grow = (j, m) => Math.min(m, Math.max(1, Math.sqrt(key[j].length / Math.max(1, n[j])) * 0.92));
  return { keepFrac: 2, n: n[0] + n[1], nTwig: n[0], nCore: n[1], scale: grow(0, T.maxScale ?? CROWN.maxScale), coreScale: C.size * grow(1, C.maxScale ?? 2), perCluster: per };
}

/** the world frame leaf vertices of the kept cards, from card index c0 to c1 (so a caller can slice the work): positions, normals (the leaf's own mixed toward the crown's outward), the leaf id, the card's number.
 *  Writes into `out` at vertex offset v0 and index offset i0 and returns the new offsets. */
export function leafCrownRange(Q, T, plan, out, c0, c1, v0, i0, seedKey = 0) {
  const nv = T.variants.length;
  for (let c = c0; c < c1; c++) {
    if (Q.pick ? !Q.pick[c] : (Q.key ?? Q.rnd)[c] >= plan.keepFrac) continue;
    const core = Q.pick?.[c] === 2, V = core ? T.core.variants : T.variants, g = V[Math.floor(hash(c, seedKey + 3) * (core ? V.length : nv)) % V.length], k = Q.sz[c] * (core ? plan.coreScale : plan.scale), c3 = c * 3;
    const X = [Q.side[c3] * k, Q.side[c3 + 1] * k, Q.side[c3 + 2] * k], Y = [Q.up[c3] * k, Q.up[c3 + 1] * k, Q.up[c3 + 2] * k], Z = [Q.nrm[c3], Q.nrm[c3 + 1], Q.nrm[c3 + 2]], Zk = [Z[0] * k, Z[1] * k, Z[2] * k];
    const ox = Q.o[c3], oy = Q.o[c3 + 1], oz = Q.o[c3 + 2], ol = Math.hypot(ox, oy, oz) || 1, inn = core ? (T.core.back ?? 0) * Q.sz[c] / ol : 0, base = [Q.at[c3] - ox * inn, Q.at[c3 + 1] - oy * inn, Q.at[c3 + 2] - oz * inn];   /* a core piece stands back behind the leaves */
    const fs = T.sides === 1 && (Z[0] * ox + Z[1] * oy + Z[2] * oz) < 0 ? -1 : 1;   /* a one faced leaf turns half a turn about the spray's up so its face looks to the crown's outside */
    const cnt = g.pos.length / 3;
    for (let j = 0; j < cnt; j++) {
      const x = g.pos[j * 3], y = g.pos[j * 3 + 1], z = g.pos[j * 3 + 2], d = (v0 + j) * 3;
      const xs = x * fs, zs = z * fs;
      out.pos[d] = base[0] + X[0] * xs + Y[0] * y + Zk[0] * zs; out.pos[d + 1] = base[1] + X[1] * xs + Y[1] * y + Zk[1] * zs; out.pos[d + 2] = base[2] + X[2] * xs + Y[2] * y + Zk[2] * zs;
      const nx = g.nrm[j * 3] * fs, ny = g.nrm[j * 3 + 1], nz = g.nrm[j * 3 + 2] * fs;
      let wx = X[0] / k * nx + Y[0] / k * ny + Z[0] * nz, wy = X[1] / k * nx + Y[1] / k * ny + Z[1] * nz, wz = X[2] / k * nx + Y[2] / k * ny + Z[2] * nz;
      const l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l;
      const m = 0.25, ex = wx + (ox / ol) * m, ey = wy + (oy / ol) * m, ez = wz + (oz / ol) * m, el = Math.hypot(ex, ey, ez) || 1;
      out.nrm[d] = ex / el; out.nrm[d + 1] = ey / el; out.nrm[d + 2] = ez / el;
      out.rid[v0 + j] = Q.rnd[c] * 0.6 + g.rid[j] * 0.08 + hash(c, 91) * 0.3;
      if (out.lk) { const u = (g.lk ? g.lk[j] : 0) + hash(c, 17); out.lk[v0 + j] = u - Math.floor(u); }   /* each leaf's own number in this crown (its colour spread, the odd yellowed one) */
      if (out.lv) out.lv[v0 + j] = g.lv ? g.lv[j] : 0;
      if (out.lu) out.lu[v0 + j] = g.lu ? g.lu[j] : 0;
    }
    for (let j = 0; j < g.idx.length; j++) out.idx[i0 + j] = g.idx[j] + v0;
    v0 += cnt; i0 += g.idx.length;
  }
  return [v0, i0];
}

/*
 * LEAF BACKS ON MESHLETS. r187's meshlet pipeline draws FrontSide only, so a one faced leaf vanishes
 * when seen from behind (under a crown, a shrub on a slope above you). Every card-free crown now carries each leaf's back face as real geometry: the same points, the winding reversed, the normal
 * flipped, so the cluster build gets both faces (its foliage pieces join triangles that share a point, so a leaf's two faces thin together). The back face is lit by the crown's own light: a normal
 * turned away from the sun takes the light through the leaf (trees.js crownThru). ?leafbacks=0 (Switches row "Leaf backs on meshlets") is the one faced crown.
 */
/** the back faces of a leaf mesh as more geometry: vertices `from`.. copied (position and every listed column; normals negated), each triangle whose corners are all leaf vertices pushed again with its
 *  winding reversed. cols: { name: [array, itemSize] } (position and normal required). Returns { cols (same names, new arrays), index, backs: the triangles added } */
export function withBacks(cols, index, from = 0) {
  const P = cols.position[0], n = P.length / 3, m = n - from, out = {};
  for (const [k, [a, s]] of Object.entries(cols)) { const o = new a.constructor((n + m) * s); o.set(a.subarray(0, n * s), 0); o.set(a.subarray(from * s, n * s), n * s); if (k === 'normal') for (let i = n * s; i < (n + m) * s; i++) o[i] = -o[i]; out[k] = [o, s]; }
  let add = 0; for (let t = 0; t < index.length; t += 3) if (index[t] >= from && index[t + 1] >= from && index[t + 2] >= from) add++;
  const I = new ((n + m) > 65535 ? Uint32Array : index.constructor)(index.length + add * 3); I.set(index, 0); let j = index.length;
  for (let t = 0; t < index.length; t += 3) { const a = index[t], b = index[t + 1], c = index[t + 2]; if (a < from || b < from || c < from) continue; I[j++] = a - from + n; I[j++] = c - from + n; I[j++] = b - from + n; }
  return { cols: out, index: I, backs: add };
}
/* withBacks in steps, the same result; due() says when the step's time is spent (the grove queue's slice), so a 500k-triangle crown never holds the page */
export function* withBacksSteps(cols, index, from = 0, due = () => false) {
  const P = cols.position[0], n = P.length / 3, m = n - from, out = {};
  for (const [k, [a, s]] of Object.entries(cols)) { const o = new a.constructor((n + m) * s); o.set(a.subarray(0, n * s), 0); o.set(a.subarray(from * s, n * s), n * s); if (k === 'normal') for (let i = n * s, e = (n + m) * s; i < e; i++) { o[i] = -o[i]; if ((i & 65535) === 65535 && due()) yield; } out[k] = [o, s]; if (due()) yield; }
  let add = 0; for (let t = 0; t < index.length; t += 3) { if (index[t] >= from && index[t + 1] >= from && index[t + 2] >= from) add++; if ((t & 131071) === 0 && t && due()) yield; }
  const I = new ((n + m) > 65535 ? Uint32Array : index.constructor)(index.length + add * 3); I.set(index, 0); let j = index.length;
  for (let t = 0; t < index.length; t += 3) { const a = index[t], b = index[t + 1], c = index[t + 2]; if ((t & 131071) === 0 && t && due()) yield; if (a < from || b < from || c < from) continue; I[j++] = a - from + n; I[j++] = c - from + n; I[j++] = b - from + n; }
  return { cols: out, index: I, backs: add };
}
const runAll = (g) => { let r; while (!(r = g.next()).done); return r.value; };
