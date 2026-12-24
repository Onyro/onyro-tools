// Street lines: the street things drawn ALONG A LINE, one system with shared attributes (the line, the street's width, a spacing, the body and accent colours, age, care, seed): tram grooved tram rails, one or two tracks, set in setts, concrete slabs, herringbone brick or asphalt; contact wires on span wires between steel poles or wall rosettes, span-wire lamps wires timber utility poles along the line, wires sagging pole to pole, the end poles dead-ended on guy wires, service drops to the facades on wall brackets, spare coils and a tangle of extra cables kerb kerb stones (granite, basalt, concrete, whitewashed) with a gutter of setts or a dished channel, dropped kerbs at crossings, gully grates crossing stripes across a road: painted (worn through where the wheels run) or white granite strips set in the road, over asphalt, setts, slabs or brick row a row of street things: Amsterdam bollards, bikes parked side by side, striped traffic posts, street lamps The line: params.line [[x, z],...], else the route knob (the Recipe lab's curve editor). Its outside (right of travel: +z for a line along +x) is the road side of a kerb. Built from the family's own parts: paving's stones, patterns and grates, street.js poles, hooks and guy wires, the lamp's heads, bikes. Imperfection is realism: rails polished on top and rusty in the groove, paint worn through in the wheel tracks, kerbs settled and chipped, wires sagging and cables tangling when nobody looks after them.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, lodOf, surface, mixHex, shadeHex, routeKnob, lineOf, lineSampler, sweep, catenary, noise2 } from './kit.js';
import paving from './paving.js';
import { stonePhoto } from './stone-photo.js';
import street from './street.js';
import lamp from './lamp.js';
import bike from './bike.js';

export const schema = {
  kind:    en('tram', ['tram', 'wires', 'kerb', 'crossing', 'row'], 'what runs along the line: tram tracks, overhead wires on poles, a kerb, a crossing, a row of street things'),
  route:   routeKnob([[-7, 0], [7, 0]], 'the line in plan (metres); a line drawn in the Builder takes its place'),
  street:  num(9, 3, 30, 'tram and wires: the street between the span-wire anchors, or to the facades', { unit: 'm', vary: 0.1 }),
  width:   num(3, 0.2, 8, 'crossing: how long the stripes are; kerb: the gutter', { unit: 'm', vary: 0.1 }),
  tracks:  int(2, 1, 2, 'tram: one track or two', { vary: 0 }),
  anchor:  en('pole', ['none', 'pole', 'wall'], 'tram: no overhead wires, span wires between steel poles, or span wires to wall rosettes (between facades)'),
  spacing: num(22, 0.3, 60, 'tram: a span-wire every; wires: a pole every; row: one every; crossing: a stripe (and a gap as wide)', { unit: 'm', vary: 0.1 }),
  lamps:   int(2, 0, 6, 'tram: a span-wire lamp on every n-th span; wires: a bracket lamp on every n-th pole (0: none)', { vary: 0 }),
  tangle:  num(0.3, 0, 1, 'wires: service drops to the facades, spare coils and extra cables', { vary: 0.3 }),
  height:  num(5.8, 0.02, 12, 'tram: the contact wire; wires: the poles; kerb: how far it stands above the road; row: the bollards, posts or lamps', { unit: 'm', vary: 0.05 }),
  bed:     en('setts', ['none', 'asphalt', 'setts', 'slabs', 'herringbone'], 'tram: what the rails are set in; crossing: the road under the stripes'),
  stripe:  en('paint', ['paint', 'granite'], 'crossing: painted stripes, or white granite strips set in the road'),
  kerbMat: en('granite', ['granite', 'basalt', 'concrete', 'whitewash'], 'kerb: the stones'),
  gutter:  en('setts', ['none', 'setts', 'channel'], 'kerb: two rows of setts or a dished channel on the road side'),
  drops:   int(1, 0, 4, 'kerb: dropped kerbs (crossings, driveways)', { vary: 0 }),
  item:    en('bollard', ['bollard', 'bike', 'post', 'lamp'], 'row: Amsterdam bollards, parked bikes, striped traffic posts, street lamps'),
  bollard: en('amsterdam', ['amsterdam', 'stone', 'tube', 'ball', 'cannon'], 'row of bollards: which bollard'),
  bodyMat: en('steel', ['iron', 'steel', 'wood', 'concrete', 'aluminium'], 'poles, posts and bollards'),
  colorBody:   col('#3d4744', 'poles, posts, bollards, lamps'),
  colorAccent: col('#ecebe6', 'the stripes, the bikes\' first colour, guard sleeves'),
  colorStone:  col('#5f5d59', 'the bed\'s setts and slabs, the kerb'),
  age:     num(0.4, 0, 1, 'age: rust in the grooves, worn paint, settled stones, silvered poles', { vary: 0.4 }),
  care:    num(0.65, 0, 1, 'care: 1 kept, 0 let go (sagging wires and tangles, paint worn through, chipped kerbs, a bike fallen over)', { vary: 0.3 }),
  seed:    int(1, 1, 999, 'which one of many', { vary: 0 }),
};
export const meta = { id: 'furniture-run', label: 'Street lines', family: 'furniture', line: true, tags: ['tram tracks', 'tram', 'rails', 'overhead wires', 'catenary', 'cables', 'utility poles', 'kerb', 'curb', 'crossing', 'zebra crossing', 'bollards', 'parked bikes', 'street', 'amsterdam', 'mykonos'],
  note: 'Street things along a line: tram tracks with overhead wires, utility poles and their wires, kerbs with gutters, crossings, rows of bollards, bikes or lamps.' };

// ---------------------------------------------------------------- the bed (paving's own patterns) and the materials
const BED = { setts: { pattern: 'setts', unit: 0.16, joint: 0.012, relief: 0.4, stoneMat: 'granite' }, slabs: { pattern: 'slabs', unit: 0.6, joint: 0.008, relief: 0.1, stoneMat: 'concrete' }, herringbone: { pattern: 'herringbone', unit: 0.2, joint: 0.006, relief: 0.35, stoneMat: 'brick', angle0: 45 } };
const TOP = { none: 0.004, asphalt: 0.012, setts: 0.03, slabs: 0.018, herringbone: 0.024 };
const bedOf = (p, bed = p.bed) => { const B = BED[bed]; if (!B) return null; const brick = bed === 'herringbone';
  return { ...B, colorStone: brick ? '#6e3527' : p.colorStone, colorStone2: brick ? '#4a2621' : shadeHex(p.colorStone, 0.8), colorJoint: brick ? '#7f786b' : bed === 'slabs' ? '#57544e' : '#4a453e', age: p.age, care: p.care }; };
const KERB = { granite: { w: 0.2, L: 1.0, mat: 'stone', c: '#6c6a65' }, basalt: { w: 0.16, L: 0.8, mat: 'stone', c: '#3f3f3e' }, concrete: { w: 0.15, L: 0.5, mat: 'stone', c: '#8a877f' }, whitewash: { w: 0.14, L: 0.6, mat: 'whitewash', c: '#f2efe8' } };
const BIKE_COLOURS = ['#1d1f22', '#2c4a6e', '#e4dcc4', '#6e2a2e', '#3d5a48', '#8b9093', '#a9c8bf', '#2b2b2f'];
const MAT = { iron: 'iron', steel: 'steel', wood: 'wood', concrete: 'stone', aluminium: 'aluminium' };
export const materials = (p) => {
  const pav = bedOf(p, p.kind === 'kerb' ? (p.gutter === 'setts' ? 'setts' : 'none') : p.bed), base = pav ? paving.materials(paving.validate(pav)) : {}, k = KERB[p.kerbMat];
  const m = { ...base, kerb: ((sp) => (p.kind === 'kerb' && (p.kerbMat === 'granite' || p.kerbMat === 'basalt') ? stonePhoto(sp, 'granite', 0.8, p.age, p.care) : sp))(surface(k.mat, p.kind === 'kerb' ? (p.kerbMat === 'granite' || p.kerbMat === 'basalt' ? mixHex(k.c, p.colorStone, 0.3) : k.c) : '#6c6a65', p.age, p.care)), grate: surface('iron', '#2a2827', p.age, p.care), soil: { id: 'rubber', overrides: { color: '#0f0e0d', color2: '#171513' } },
    rail: { id: 'brushed-steel', overrides: { rough: 0.32 + 0.2 * (1 - p.care), color2: '#8d8f90' } }, frame: surface(MAT[p.bodyMat], p.colorBody, p.age, p.care), pole: surface(MAT[p.bodyMat] === 'wood' ? 'iron' : MAT[p.bodyMat], p.colorBody, p.age, p.care),
    metal: surface('steel', '#5d6164', p.age, p.care), cord: surface('rubber', '#141414', 0, 1), ceramic: { id: 'ceramic-glaze', overrides: { color: '#6a3a24', color2: '#4e2a1a' } },
    accent: p.kind === 'crossing' && p.stripe === 'granite' ? surface('stone', '#d6d3cb', p.age * 0.6, p.care) : p.kind === 'crossing' ? { id: 'plastic-matte', overrides: { color: mixHex(p.colorAccent, '#bdb9ae', clamp(p.age * (1.2 - 0.4 * p.care), 0, 1) * 0.35), color2: p.colorAccent, rough: 0.7 } } : surface('painted', p.colorAccent, p.age * 0.5, p.care),
    shade: { id: 'porcelain', overrides: { color: '#fff2d8', color2: '#fff2d8', rough: 0.25, emissive: 0.9 } }, bulb: { emissive: '#ffe2b4', glow: 1 } };
  if (p.kind === 'tram' && p.bed === 'asphalt' || p.kind === 'crossing' && p.bed === 'asphalt') Object.assign(m, { pave: surface('stone', '#434446', p.age, p.care), pave2: surface('stone', '#2f3032', p.age * 0.5, p.care), joint: surface('stone', '#38393b', p.age, p.care) });
  if (p.kind === 'wires') Object.assign(m, street.materials(street.validate({ kind: 'pole', bodyMat: p.bodyMat === 'concrete' ? 'concrete' : p.bodyMat, colorBody: p.colorBody, colorAccent: p.colorAccent, age: p.age, care: p.care })), { cord: surface('rubber', '#141414', 0, 1) });
  if (p.kind === 'row' && p.item === 'lamp') Object.assign(m, lamp.materials(lampOf(p)));
  if (p.kind === 'row' && (p.item === 'bollard' || p.item === 'post')) Object.assign(m, street.materials(street.validate({ kind: p.item === 'post' ? 'sign' : 'bollard', bodyMat: p.bodyMat, colorBody: p.colorBody, colorAccent: p.colorAccent, colorMark: '#b3272b', age: p.age, care: p.care })));
  if (p.kind === 'row' && p.item === 'bike') { const r = rngOf(hash32('run-bikes', p.seed)), c = [p.colorAccent]; while (c.length < 3) { const x = BIKE_COLOURS[Math.floor(r() * BIKE_COLOURS.length)]; if (!c.includes(x)) c.push(x); }
    const B = bike.materials(bike.validate({ age: p.age, care: p.care })); Object.assign(m, { bike: surface('iron', c[0], p.age, p.care), bike2: surface('iron', c[1], p.age, p.care), bike3: surface('iron', c[2], p.age, p.care), seat: B.seat, crate: B.crate, cord: B.cord, metal: B.metal }); }
  return m;
};
const lampOf = (p) => lamp.validate({ kind: 'street', height: p.height, shade: 'lantern', shadeR: 0.17, panes: 4, stemR: 0.05, flutes: 24, metalMat: p.bodyMat === 'aluminium' ? 'aluminium' : p.bodyMat === 'steel' ? 'steel' : 'iron', colorMetal: p.colorBody, colorShade: '#f6ead0', age: p.age, care: p.care });

// ---------------------------------------------------------------- shared pieces
const ccw2 = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const q = P[i], r = P[(i + 1) % P.length]; a += q[0] * r[1] - r[0] * q[1]; } return a < 0 ? P.slice().reverse() : P; };
/** straight runs of the line (consecutive segments within half a degree), cut to [s0, s1]: [{ a, c (arc lengths), i }] */
function runsOf(L, LS, s0 = 0, s1 = LS.length) {
  const acc = [0]; for (let i = 1; i < L.length; i++) acc.push(acc[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
  const ang = (i) => Math.atan2(L[i + 1][1] - L[i][1], L[i + 1][0] - L[i][0]), cuts = [0];
  for (let i = 1; i < L.length - 1; i++) { let d = Math.abs(ang(i) - ang(i - 1)); d = Math.min(d, TAU - d); if (d > 0.009) cuts.push(acc[i]); }
  cuts.push(acc[acc.length - 1]); const out = [];
  for (let i = 0; i < cuts.length - 1; i++) { const a = Math.max(cuts[i], s0), c = Math.min(cuts[i + 1], s1); if (c - a > 0.05) out.push({ a, c, i }); }
  return out;
}
/** pave a strip of the line between u0 and u1 (to the outside), from s0 to s1, in one of paving's patterns laid along the line */
export function paveStrip(b, L, LS, pav, u0, u1, lod, seedK, s0, s1, y = 0) {
  if (!pav) return;
  for (const r of runsOf(L, LS, s0, s1)) {
    const A = LS.at(r.a), C = LS.at(r.c), q = [LS.pos(A, u0, 0), LS.pos(C, u0, 0), LS.pos(C, u1, 0), LS.pos(A, u1, 0)].map((v) => [v[0], v[2]]), deg = ((Math.atan2(C.z - A.z, C.x - A.x) * 180 / Math.PI) % 180 + 180) % 180;
    const P = { ...paving.validate(pav), angle: deg + (pav.angle0 ?? 0), seed: 1 + ((seedK * 37 + r.i * 11) % 998) };
    if (y) b.at(T.move(0, y, 0), () => paving.draw(b, P, lod, { area: q })); else paving.draw(b, P, lod, { area: q });
  }
}
/** a flat open surface over the strip (asphalt, a channel): rows along the line, a profile across [[u, y], ...] */
export function strip(b, S, LS, prof, part) { b.grid(S.length, prof.length, (i, j) => LS.pos(S[i], prof[j][0], prof[j][1]), { part, shade: 0.5, crease: 0.9, out: LS.pos(S[0], (prof[0][0] + prof[prof.length - 1][0]) / 2, -50) }); }
/** a slim steel pole (a tram's span-wire pole): a cast base, a tapered tube, collars and a ball finial; at (x, z), top h */
function steelPole(b, x, z, h, K, part) {
  b.at(T.move(x, 0, z), () => {
    b.revolve({ prof: [[0, 0], [0, 0.17], [0.05, 0.17], [0.09, 0.13], [0.55, 0.11], [0.6, 0.095], [0.6, 0]], axis: 'y', seg: Math.max(10, K.seg >> 1), part, shade: 0.5, crease: 0.7 });
    b.tube({ pts: [[0, 0.55, 0], [0, h, 0]], r: (t) => lerp(0.095, 0.06, t), sides: Math.max(8, K.tube + 2), part, shade: 0.5, caps: true });
    for (const y of [h * 0.55, h - 0.5]) b.revolve({ prof: [[y - 0.03, 0.06], [y - 0.02, 0.085], [y + 0.02, 0.085], [y + 0.03, 0.06]], axis: 'y', seg: Math.max(8, K.seg >> 2), part, shade: 0.5, out: [0, y, 0] });
    b.blob({ c: [0, h + 0.05, 0], r: [0.06, 0.065, 0.06], seg: 10, part, shade: 0.5 });
  });
}
/** a cast wall rosette at e, the plate on the facade behind it, facing dir (plan, toward the wire) */
function rosette(b, e, dir, K) {
  b.at(T.chain(T.move(e[0], e[1], e[2]), T.rotY(Math.atan2(-dir[1], dir[0]))), () => b.revolve({ prof: [[-0.075, 0], [-0.075, 0.12], [-0.062, 0.126], [-0.048, 0.108], [-0.042, 0.056], [-0.024, 0.034], [-0.01, 0.018], [0.002, 0]], axis: 'x', seg: Math.max(10, K.seg >> 1), part: FP.metal, shade: 0.5 }));
}
/** a short insulator along a wire at a, pointing along d */
const insulator = (b, a, d, part = FP.ceramic) => b.tube({ pts: [[a[0] - d[0] * 0.07, a[1] - d[1] * 0.07, a[2] - d[2] * 0.07], [a[0] + d[0] * 0.07, a[1] + d[1] * 0.07, a[2] + d[2] * 0.07]], r: 0.017, sides: 6, part, shade: 0.4, caps: true });
const unit3 = (a, c) => { const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };

// ---------------------------------------------------------------- the kinds
export function draw(b, p, lod = 0, o = {}) {
  const L = lineOf(p, o), LS = lineSampler(L), len = LS.length, K = lodOf(lod), rng = rngOf(hash32('run', p.kind, p.seed)), letGo = 1 - p.care, g = clamp(p.age * (1.2 - 0.4 * p.care), 0, 1);
  const S = LS.every(lod ? 0.8 : 0.4), H = p.kind === 'kerb' ? Math.min(p.height, 0.3) : p.kind === 'tram' ? clamp(p.height, 4.2, 7.5) : p.kind === 'wires' ? Math.max(p.height, 4.5) : p.kind === 'row' ? clamp(p.height, ...({ bollard: [0.4, 1.3], post: [0.6, 1.6], lamp: [2.4, 8], bike: [0, 9] }[p.item])) : p.height;
  if (p.kind === 'tram') {
    const half = 1.435 / 2 + 0.026, C = p.tracks === 2 ? [-1.5, 1.5] : [0], top = TOP[p.bed] + 0.002, rails = [], pav = bedOf(p);
    for (const c of C) for (const sg of [-1, 1]) rails.push({ u: c + sg * half, sg });
    // the rails: a grooved rail swept along the line; the head and the lip polished by the wheels, the groove and the sides dark with rust
    const sec = [[0.052, -0.06], [0.052, top], [-0.003, top], [-0.006, top - 0.04], [-0.036, top - 0.044], [-0.039, top - 0.002], [-0.051, top - 0.002], [-0.051, -0.06]];
    for (const r of rails) { const s = r.sg > 0 ? sec : sec.map(([w, y]) => [-w, y]).reverse(); sweep(b, S, s, { part: (cell) => (cell.j === 1 || cell.j === 5 ? FP.rail : FP.grate), du: r.u, caps: false, crease: 0.4 }); }
    // the bed between and beside the rails, clear of them
    // (the stones at the middle tier at least: a bed of setts is thousands of stones, paving's To-do of a coarser far tier)
    const edges = [-(Math.max(...C.map(Math.abs)) + half + 0.3)]; for (const r of rails.sort((a, c) => a.u - c.u)) edges.push(r.u - 0.056, r.u + 0.056); edges.push(Math.max(...C.map(Math.abs)) + half + 0.3);
    for (let i = 0; i + 1 < edges.length; i += 2) { if (p.bed === 'asphalt') strip(b, S, LS, [[edges[i], 0.012], [edges[i + 1], 0.012]], FP.pave); else paveStrip(b, L, LS, pav, edges[i], edges[i + 1], Math.max(lod, 1), i + p.seed, 0, len); }
    if (p.bed === 'asphalt') for (let k = 0; k < Math.round(len / 6 * (0.5 + letGo)); k++) { const s = rng() * len, w = 0.6 + rng() * 1.4, u = lerp(edges[0], edges[edges.length - 1], rng()); const Sp = [LS.at(s), LS.at(Math.min(len, s + 0.8 + rng() * 2))]; strip(b, Sp, LS, [[u - w / 2, 0.0135], [u + w / 2, 0.0135]], FP.pave2); }
    if (p.anchor === 'none') { b.socket('start', LS.pos(LS.at(0), 0, 0)); return b; }
    // the overhead: span wires across at every span, anchored on poles or wall rosettes; a contact wire over each track, staggered side to side; span-wire lamps
    const n = Math.max(2, Math.round(len / p.spacing) + 1), Hc = H, Ha = Hc + 1.0, W2 = p.street / 2, lampP = lamp.validate({ kind: 'hanging', shade: 'bowl', shadeR: 0.24, metalMat: 'steel', colorMetal: p.colorBody, age: p.age, care: p.care }), cw = C.map(() => []);
    for (let k = 0; k < n; k++) {
      const st = LS.at(len * k / (n - 1)), zig = (k % 2 ? 1 : -1) * 0.2, end = p.anchor === 'pole' ? W2 - 0.1 : W2, pts = [[-end, Ha]];
      C.forEach((c, i) => { pts.push([c + zig, Hc + 0.32]); cw[i].push(LS.pos(st, c + zig, Hc)); });
      const lampHere = p.lamps > 0 && k % p.lamps === Math.min(1, n - 1) % p.lamps, lu = C.length === 2 ? 0 : 1.9;
      if (lampHere) { let i = pts.findIndex((q) => q[0] > lu); if (i < 0) i = pts.length; const a = pts[i - 1], c = pts[i] ?? [end, Ha]; pts.splice(i, 0, [lu, lerp(a[1], c[1], (lu - a[0]) / ((c[0] - a[0]) || 1)) - 0.06]); }
      pts.push([end, Ha]);
      const P3 = pts.map(([u, y]) => LS.pos(st, u, y)), wire = [];
      for (let i = 0; i + 1 < P3.length; i++) { const seg = catenary(P3[i], P3[i + 1], 0.03 + 0.03 * letGo, 6); wire.push(...(i ? seg.slice(1) : seg)); }
      b.tube({ pts: wire, r: 0.0055, sides: 4, part: FP.cord, shade: 0.2 });
      for (const [i, sgn] of [[0, 1], [P3.length - 1, -1]]) { const d = unit3(P3[i], P3[i + sgn]); insulator(b, [P3[i][0] + d[0] * 0.55, P3[i][1] + d[1] * 0.55 - 0.012, P3[i][2] + d[2] * 0.55], d, FP.cord); }
      C.forEach((c) => { const top3 = LS.pos(st, c + zig, Hc + 0.32), bot = LS.pos(st, c + zig, Hc); b.tube({ pts: [top3, bot], r: 0.005, sides: 4, part: FP.metal, shade: 0.4, caps: true }); b.box({ c: [bot[0], bot[1] + 0.02, bot[2]], s: [0.07, 0.05, 0.07], round: 0.01, seg: 1, part: FP.metal, shade: 0.5 }); });
      if (lampHere) { const lp = LS.pos(st, lu, 0), y = pts.find((q) => q[0] === lu)[1]; lamp.hung(b, lampP, K, [lp[0], y, lp[2]], 0.14); }
      for (const sg of [-1, 1]) { const at = LS.pos(st, sg * W2, 0); if (p.anchor === 'pole') { steelPole(b, at[0], at[2], Ha + 0.6, K, FP.pole); const cl = LS.pos(st, sg * (W2 - 0.08), Ha); b.box({ c: cl, s: [0.08, 0.14, 0.08], round: 0.01, seg: 1, part: FP.metal, shade: 0.5 }); } else rosette(b, LS.pos(st, sg * W2, Ha), [-sg * st.ox, -sg * st.oz], K); }
    }
    for (const line of cw) { const pts = []; for (let k = 0; k + 1 < line.length; k++) { const seg = catenary(line[k], line[k + 1], 0.04 + 0.04 * letGo, Math.max(6, Math.round(Math.hypot(line[k + 1][0] - line[k][0], line[k + 1][2] - line[k][2]) / 2))); pts.push(...(k ? seg.slice(1) : seg)); } b.tube({ pts, r: 0.0065, sides: 4, part: FP.cord, shade: 0.2 }); }
  }
  else if (p.kind === 'wires') {
    // timber poles along the line, each turned so its wires run along it; the wires join pole to pole; the end poles are dead ends on guy wires
    const n = Math.max(2, Math.round(len / p.spacing) + 1), poles = [], arms = p.tangle > 0.6 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const st = LS.at(len * k / (n - 1)), at = LS.pos(st, 0, 0), rec = { ins: [], axis: [], wires: false, yaw: Math.atan2(st.tx, st.tz) }, extra = p.lamps > 0 && k % p.lamps === 1 % p.lamps ? 'lamp' : rng() < 0.2 + 0.3 * p.tangle ? 'box' : 'none';
      const P = street.validate({ kind: 'pole', height: H * (0.96 + 0.08 * rng()), count: arms, span: 0, extra, anchor: 'none', bodyMat: p.bodyMat === 'concrete' ? 'concrete' : p.bodyMat, colorBody: p.colorBody, colorAccent: p.colorAccent, age: p.age, care: p.care, seed: 1 + ((p.seed * 31 + k * 17) % 998) });
      b.at(T.chain(T.move(at[0], 0, at[2]), T.rotY(Math.atan2(st.tx, st.tz))), () => street.draw(b, P, lod, rec));
      poles.push({ st, ins: rec.ins, axis: rec.axis, r: rec.r, H: P.height });
      if (k === 0 || k === n - 1) { const sg = k === 0 ? -1 : 1, top = rec.axis[0].map((v, i) => lerp(v, rec.axis[1][i], (P.height - 0.45) / P.height)); street.guyWire(b, top, [at[0] + sg * st.tx * Math.max(2.2, P.height * 0.48), 0.04, at[2] + sg * st.tz * Math.max(2.2, P.height * 0.48)]); }
    }
    const onPole = (q, y, toward) => { const a = q.axis[0], c = q.axis[1], t = clamp(y / q.H, 0, 1), m = [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)], d = [toward[0] - m[0], toward[2] - m[2]], l = Math.hypot(d[0], d[1]) || 1, rr = lerp(q.r[0], q.r[1], t) + 0.012; return [m[0] + d[0] / l * rr, m[1], m[2] + d[1] / l * rr]; };
    for (let k = 0; k + 1 < poles.length; k++) {
      const A = poles[k], C = poles[k + 1], span = Math.hypot(C.st.x - A.st.x, C.st.z - A.st.z);
      for (let w = 0; w < Math.min(A.ins.length, C.ins.length); w++) b.tube({ pts: catenary(A.ins[w], C.ins[w], (0.016 + 0.02 * letGo + 0.012 * p.tangle) * span * (0.9 + 0.2 * rng()), 14), r: 0.006, sides: 4, part: FP.cord, shade: 0.2 });
      // the tangle: extra cables clamped lower down the poles, each its own sag
      for (let e = 0; e < Math.round(p.tangle * 4 * (0.6 + letGo)); e++) { const y = A.H - 1.4 - e * 0.32 - rng() * 0.2, a = onPole(A, y, [C.st.x, 0, C.st.z]), c = onPole(C, y + (rng() - 0.5) * 0.3, [A.st.x, 0, A.st.z]); b.tube({ pts: catenary(a, c, (0.035 + 0.05 * rng() + 0.04 * letGo) * span, 14), r: 0.007 + 0.006 * rng(), sides: 4, part: FP.cord, shade: 0.2 }); }
    }
    for (const [k, q] of poles.entries()) {
      // service drops to the facades on wall brackets (real anchors), and a spare coil hung on the pole
      if (q.ins.length && rng() < 0.25 + 0.7 * p.tangle) { const sd = k % 2 ? 1 : -1, s = clamp(q.st.s + (rng() - 0.5) * 6, 0, len), at = LS.at(s), e = LS.pos(at, sd * p.street / 2, 3.3 + rng() * 1.2), w = q.ins[Math.floor(rng() * q.ins.length)]; b.tube({ pts: catenary(w, e, 0.2 + 0.25 * letGo, 14), r: 0.0065, sides: 4, part: FP.cord, shade: 0.2 }); street.hook(b, e, [-sd * at.ox, 0, -sd * at.oz]); }
      if (rng() < p.tangle * 0.6) { const y = 3.6 + rng() * 0.8, c = onPole(q, y, [q.st.x + q.st.ox, 0, q.st.z + q.st.oz]), pts = [], R = 0.2 + 0.06 * rng(); for (let t = 0; t <= 3 * 18; t++) { const a = TAU * t / 18, off = t * 0.0012; pts.push([c[0] + q.st.ox * (R + off) * (1 - Math.cos(a)) * 0.5 + q.st.tx * Math.sin(a) * R * 0.6, c[1] - R * (1 - Math.cos(a)) - off, c[2] + q.st.oz * (R + off) * (1 - Math.cos(a)) * 0.5 + q.st.tz * Math.sin(a) * R * 0.6]); } b.tube({ pts, r: 0.008, sides: 4, part: FP.cord, shade: 0.2 }); }
    }
  }
  else if (p.kind === 'kerb') {
    const k = KERB[p.kerbMat], kw = k.w, hk = H, G = p.gutter === 'none' ? 0 : p.width, grates = [], drops = [];
    for (let i = 0; i < p.drops; i++) drops.push(len * (i + 0.5) / p.drops);
    const topAt = (s) => { let h = hk; for (const d of drops) { const x = Math.abs(s - d); h = Math.min(h, x < 1.2 ? 0.025 : x < 2.1 ? lerp(0.025, hk, (x - 1.2) / 0.9) : hk); } return h; };
    // the stones: a metre of granite (half a metre of concrete) each, settled, now and then chipped along the front arris; a dropped kerb ramps down and up again
    let s = 0, i = 0;
    while (s < len - 0.02) {
      const l = Math.min(k.L * (0.92 + 0.16 * rng()), len - s), sa = s + 0.004, sc = s + l - 0.004, dy = (rng() - 0.5) * 0.012 * (0.3 + letGo), du = (rng() - 0.5) * 0.008 * (0.3 + letGo), chip = letGo > 0.25 && rng() < letGo * 0.25, n = Math.max(2, Math.ceil(l / 0.3)), St = [];
      for (let j = 0; j <= n; j++) St.push(LS.at(lerp(sa, sc, j / n)));
      sweep(b, St, (j) => { const t = topAt(St[j].s) + dy, r = chip && j > n / 3 && j < n * 0.8 ? 0.045 : 0.02; return [[0, -0.2], [0, t - r], [-r * 0.3, t - r * 0.3], [-r, t], [-kw + 0.008, t], [-kw, t - 0.008], [-kw, -0.2]]; }, { part: FP.kerb, du, crease: 0.55 });
      s += l; i++;
    }
    for (let x = 6; x < len - 2; x += 12) if (!drops.some((d) => Math.abs(d - x) < 2.5)) grates.push(x);
    if (p.gutter === 'setts') { const cuts = [0, ...grates.flatMap((x) => [x - 0.34, x + 0.34]), len]; for (let j = 0; j + 1 < cuts.length; j += 2) paveStrip(b, L, LS, { ...bedOf(p, 'setts'), unit: Math.max(0.1, G / 2.6) }, 0.008, G, lod, j + p.seed, cuts[j], cuts[j + 1]); }
    else if (p.gutter === 'channel') strip(b, S, LS, [[0.004, 0.02], [G * 0.25, 0.008], [G * 0.5, 0.0], [G * 0.75, 0.008], [G, 0.02]], FP.kerb);
    if (G > 0.25) for (const x of grates) { const st = LS.at(x), q = LS.pos(st, G / 2, 0); paving.grate(b, q[0], q[2], Math.atan2(st.tx, st.tz), p.gutter === 'channel' ? 0.004 : 0.03); }
  }
  else if (p.kind === 'crossing') {
    // the line is the walking line across the road; each stripe lies across it, as long as the crossing is wide
    const sp = clamp(p.spacing, 0.3, 1.2), pitch = sp * 2, n = Math.max(1, Math.floor((len + sp) / pitch)), s0 = (len - (n - 1) * pitch) / 2, W = p.width, top = TOP[p.bed], pav = bedOf(p), M = 0.5, bl = Math.max(lod, 1);
    const centres = []; for (let k = 0; k < n; k++) centres.push(s0 + k * pitch);
    if (p.bed === 'asphalt') { strip(b, LS.every(1), LS, [[-W / 2 - M, top], [W / 2 + M, top]], FP.pave); for (let k = 0; k < Math.round(2 + 3 * letGo); k++) { const s = rng() * len, w = 0.5 + rng(), u = (rng() - 0.5) * W; strip(b, [LS.at(s), LS.at(Math.min(len, s + 0.6 + rng()))], LS, [[u - w / 2, top + 0.0012], [u + w / 2, top + 0.0012]], FP.pave2); } }
    else if (pav) { if (p.stripe === 'granite') { const cuts = [0, ...centres.flatMap((c) => [c - sp / 2, c + sp / 2]), len]; for (let j = 0; j + 1 < cuts.length; j += 2) paveStrip(b, L, LS, pav, -W / 2 - M, W / 2 + M, bl, j, cuts[j], cuts[j + 1]); for (const c of centres) for (const sg of [-1, 1]) paveStrip(b, L, LS, pav, sg < 0 ? -W / 2 - M : W / 2, sg < 0 ? -W / 2 : W / 2 + M, bl, 50 + sg, c - sp / 2, c + sp / 2); }
      else paveStrip(b, L, LS, pav, -W / 2 - M, W / 2 + M, bl, 1, 0, len); }
    const wheel = (u) => { let w = 0; for (let c = -W; c <= W; c += 1.8) w = Math.max(w, Math.exp(-(((u - c - 0.9) / 0.28) ** 2))); return w; };
    for (const c of centres) {
      if (p.stripe === 'granite') {   // white granite strips set flush in the road, each a few stones long
        let u = -W / 2; while (u < W / 2 - 0.05) { const l = Math.min(0.5 + 0.4 * rng(), W / 2 - u), A = LS.at(c - sp / 2 + 0.006), C = LS.at(c + sp / 2 - 0.006), P = ccw2([LS.pos(A, u + 0.005, 0), LS.pos(C, u + 0.005, 0), LS.pos(C, u + l - 0.005, 0), LS.pos(A, u + l - 0.005, 0)].map((v) => [v[0], v[2]])); paving.stone(b, P, { h: Math.max(0.02, top + 0.002), bev: 0.008, dome: 0.003 * (1 + g), part: FP.accent, dy: (rng() - 0.5) * 0.004 * (0.3 + letGo), lod }); u += l; }
      } else {   // paint: worn through in the wheel tracks and where the weather got at it; cells along the stripe merged where they are whole
        const du = lod ? 0.2 : 0.1, ds = lod ? 0.25 : 0.125, y = top + (p.bed === 'setts' || p.bed === 'herringbone' ? 0.012 : 0.0025);
        for (let sa = c - sp / 2; sa < c + sp / 2 - 1e-4; sa += ds) { const sc = Math.min(c + sp / 2, sa + ds); let run = null; const flush = (ue) => { if (run == null) return; const A = LS.at(sa), C = LS.at(sc); b.grid(2, 2, (i, j) => LS.pos(i ? C : A, j ? ue : run, y), { part: FP.accent, shade: 0.5, out: LS.pos(A, run, y - 1) }); run = null; };
          for (let u = -W / 2; u < W / 2 - 1e-4; u += du) { const wv = g * (0.3 + 0.7 * wheel(u + du / 2)), keep = noise2((u + 9) * 2.3, sa * 2.3, p.seed) * 0.65 + noise2((u + 3) * 9, sa * 9, p.seed + 7) * 0.35 > wv * 0.95; if (keep && run == null) run = u; if (!keep) flush(u); }
          flush(W / 2); }
      }
    }
  }
  else {
    // a row: one item every `spacing`, centred on the line; each its own seed (posts lean their own way, bikes their own colour and bars)
    const n = Math.max(1, Math.floor(len / Math.max(0.3, p.spacing) + 1e-6) + 1), s0 = (len - (n - 1) * p.spacing) / 2;
    for (let k = 0; k < n; k++) {
      const st = LS.at(s0 + k * p.spacing), at = LS.pos(st, 0, 0), yaw = LS.yaw(st), seed = 1 + ((p.seed * 31 + k * 7) % 998);
      if (p.item === 'bike') {
        const r2 = rngOf(hash32('run-bike', seed)), fallen = letGo > 0.55 && r2() < (letGo - 0.5) * 0.4, back = k % 2 ? 1 : -1, BP = bike.validate({ style: r2() < 0.7 ? 'dutch' : 'city', basket: r2() < 0.25 ? 'front' : r2() < 0.3 ? 'crate' : 'none', stand: 'kick', lean: 0.1 + 0.08 * r2(), steer: (r2() - 0.5) * 1.2, age: p.age, care: p.care, seed });
        b.at(T.chain(T.move(at[0] + st.ox * back * 0.12, 0, at[2] + st.oz * back * 0.12), T.rotY(yaw + (back > 0 ? -Math.PI / 2 : Math.PI / 2) + (r2() - 0.5) * 0.2), ...(fallen ? [T.move(0, 0.03, 0), T.rotX((r2() < 0.5 ? 1 : -1) * 1.42)] : [])), () => bike.draw(b, BP, Math.max(lod, 1), { role: [FP.bike, FP.bike2, FP.bike3][k % 3], free: !fallen }));
      } else if (p.item === 'lamp') b.at(T.chain(T.move(at[0], 0, at[2]), T.rotY(yaw)), () => lamp.draw(b, { ...lampOf(p), height: H }, lod));
      else b.at(T.chain(T.move(at[0], 0, at[2]), T.rotY(yaw)), () => street.draw(b, street.validate({ kind: p.item === 'post' ? 'sign' : 'bollard', sign: 'striped', bollard: p.bollard, height: H, size: p.item === 'post' ? 0.12 : p.bollard === 'stone' ? 0.12 : 0.085, bodyMat: p.bodyMat, colorBody: p.colorBody, colorAccent: p.colorAccent, colorMark: '#b3272b', age: p.age, care: p.care, seed }), lod));
    }
  }
  b.socket('start', LS.pos(LS.at(0), 0, 0)); b.socket('end', LS.pos(LS.at(len), 0, 0));
  return b;
}
export function build(p, lod = 0, o = {}) { return draw(new Part(), p, lod, o).finish(); }

export const PRESETS = {
  'tram tracks, Amsterdam double in setts': { kind: 'tram', tracks: 2, bed: 'setts', anchor: 'pole', street: 11, spacing: 16, lamps: 2, height: 5.8, route: [[-8, 0], [8, 0]], bodyMat: 'steel', colorBody: '#3a4541', colorStone: '#5d5b57', age: 0.45, care: 0.65 },
  'tram tracks, wires to the facades': { kind: 'tram', tracks: 2, bed: 'slabs', anchor: 'wall', street: 9, spacing: 16, lamps: 1, height: 5.8, route: [[-10, -1.5], [0, 0.5], [10, 3.5]], colorStone: '#7b7870', age: 0.35, care: 0.75, seed: 2 },
  'tram track, single in asphalt': { kind: 'tram', tracks: 1, bed: 'asphalt', anchor: 'pole', street: 7.5, spacing: 20, lamps: 0, height: 5.6, route: [[-10, 0], [10, 0]], age: 0.6, care: 0.45, seed: 3 },
  'tram tracks, no wires, herringbone': { kind: 'tram', tracks: 2, bed: 'herringbone', anchor: 'none', route: [[-6, 0], [6, 0]], age: 0.5, care: 0.6, seed: 4 },
  'overhead wires, Mykonos timber poles': { kind: 'wires', height: 7.2, spacing: 14, street: 5, tangle: 0.45, lamps: 2, route: [[-14, 0], [0, 1.2], [14, -0.5]], bodyMat: 'wood', colorBody: '#43392f', colorAccent: '#e1b224', age: 0.75, care: 0.4 },
  'overhead wires, tangled cables': { kind: 'wires', height: 7.6, spacing: 11, street: 4.5, tangle: 0.95, lamps: 0, route: [[-11, 0], [11, 0]], bodyMat: 'wood', colorBody: '#382f26', colorAccent: '#e1b224', age: 0.85, care: 0.15, seed: 5 },
  'kerb, granite with a setts gutter': { kind: 'kerb', kerbMat: 'granite', gutter: 'setts', width: 0.32, height: 0.12, drops: 1, route: [[-6, 0], [6, 0]], colorStone: '#5f5d59', age: 0.5, care: 0.6 },
  'kerb, concrete with a channel': { kind: 'kerb', kerbMat: 'concrete', gutter: 'channel', width: 0.3, height: 0.13, drops: 1, route: [[-6, 0], [2, 0], [6, 2.5]], age: 0.45, care: 0.5, seed: 2 },
  'kerb, Cycladic whitewashed': { kind: 'kerb', kerbMat: 'whitewash', gutter: 'none', height: 0.1, drops: 0, route: [[-5, 0], [5, 0.6]], age: 0.4, care: 0.75, seed: 3 },
  'zebra crossing, painted on asphalt': { kind: 'crossing', stripe: 'paint', bed: 'asphalt', width: 3.2, spacing: 0.5, route: [[0, -4.5], [0, 4.5]], colorAccent: '#efeee8', age: 0.55, care: 0.5 },
  'crossing, granite stripes in brick': { kind: 'crossing', stripe: 'granite', bed: 'herringbone', width: 3, spacing: 0.45, route: [[0, -4], [0, 4]], age: 0.45, care: 0.65, seed: 2 },
  'crossing, painted on setts': { kind: 'crossing', stripe: 'paint', bed: 'setts', width: 2.6, spacing: 0.5, route: [[0, -3.5], [0, 3.5]], colorAccent: '#f2f0e8', colorStone: '#5a5854', age: 0.7, care: 0.35, seed: 3 },
  'row of Amsterdam bollards': { kind: 'row', item: 'bollard', bollard: 'amsterdam', height: 0.82, spacing: 1.6, bodyMat: 'iron', colorBody: '#5c2a1f', route: [[-6, 0], [6, 0]], age: 0.5, care: 0.6 },
  'row of bikes along a canal': { kind: 'row', item: 'bike', spacing: 0.62, colorAccent: '#1d1f22', route: [[-4, 0], [4, 0]], age: 0.45, care: 0.45, seed: 2 },
  'row of traffic posts': { kind: 'row', item: 'post', height: 1.1, spacing: 1.4, colorAccent: '#efece4', route: [[-5, 0], [5, 0]], age: 0.5, care: 0.5, seed: 3 },
  'row of street lamps': { kind: 'row', item: 'lamp', height: 3.6, spacing: 9, bodyMat: 'iron', colorBody: '#2c3a33', route: [[-14, 0], [14, 0]], age: 0.35, care: 0.75, seed: 4 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => { const v = validateWith(schema, params); if (Array.isArray(params?.line)) v.line = params.line; return v; };
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('run-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
