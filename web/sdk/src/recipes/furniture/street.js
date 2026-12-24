// Street furniture: one system of things that stand in a street on a footing, with shared attributes (height, size, body material and colour, an accent colour, age, care, seed): bollard an Amsterdam cast-iron post with its three crosses, a granite guard stone, a steel tube with reflective bands, a concrete ball, an old cannon bin a round litter bin with a domed lid, a hoop with a hanging bag, a post-mounted box bin, a timber-slatted bin sign a traffic post with one to three plates (round, triangle, diamond, square, a long plate; a bar or an arrow painted on), or a striped post pole a timber utility pole: crossarms, insulators, wires sagging away both ways to wall brackets (or a dead end with a guy wire to a ground anchor), a street lamp on a bracket (the lamp family's head) or a junction box; draw(b, p, lod, { ins: [], wires: false }) records its insulators (in the Part's final space) and leaves the wires to a line of poles (furniture-run) rack bike racks (Sheffield stands, a wave, wheel slots) with bikes parked at them (the bike family drawn in, three colour roles) Imperfection is realism: posts knocked crooked, paint chalking to rust, silvered and split timber when nobody looks after them.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, lodOf, beam, surface, timberSurface, woodRole, catenary } from './kit.js';
import { timber, topCut, splitsOf, outlineOf, member, railOf } from './timber.js';
import bike from './bike.js';
import lamp from './lamp.js';

export const schema = {
  kind:    en('bollard', ['bollard', 'bin', 'sign', 'pole', 'rack', 'signal', 'stop'], 'what it is'),
  bollard: en('amsterdam', ['amsterdam', 'stone', 'tube', 'ball', 'cannon'], 'a bollard: Amsterdam cast iron, granite guard stone, steel tube, concrete ball, old cannon'),
  bin:     en('drum', ['drum', 'hoop', 'box', 'slatted'], 'a bin: round with a domed lid, a hoop with a bag, a box on a post, timber slats'),
  sign:    en('round', ['round', 'triangle', 'diamond', 'square', 'plate', 'striped'], 'a sign post: the top plate\'s shape, or a striped post with no plate'),
  mark:    en('none', ['none', 'bar', 'arrow'], 'painted on the sign: nothing (a wide border), a bar, an arrow'),
  signal:  en('vehicle', ['vehicle', 'pedestrian', 'mast'], 'a traffic signal: a post with a three-lamp head and a pedestrian head, a pedestrian post with a button, or a mast arm over the road (span is the reach of the arm)'),
  stop:    en('shelter', ['shelter', 'flag', 'bench'], 'a bus stop: a glass shelter with a roof, a bench and a flag, a flag post with a timetable, or a bench stop'),
  rack:    en('sheffield', ['sheffield', 'wave', 'slots'], 'a bike rack: Sheffield stands, one wave of tube, or wheel slots'),
  height:  num(0.85, 0.3, 11, 'height: a bollard 0.5 to 1, a bin about 0.9, a sign post 2.2 to 3, a utility pole 6 to 9', { unit: 'm', vary: 0.1 }),
  size:    num(0.1, 0.03, 0.6, 'radius of a bollard or bin; half the width of a sign', { unit: 'm', vary: 0.12 }),
  count:   int(3, 1, 8, 'stands in a rack, crossarms on a pole (1 or 2), plates on a sign post (1 to 3)', { vary: 0 }),
  bikes:   int(2, 0, 12, 'bikes parked at a rack', { vary: 0 }),
  span:    num(3, 0, 12, 'a pole: how far its wires run each way, sagging', { unit: 'm', vary: 0.2 }),
  extra:   en('none', ['none', 'lamp', 'box'], 'a pole: a street lamp on a bracket, or a junction box'),
  anchor:  en('none', ['none', 'wall', 'guy'], 'a pole: where its wires end: in mid-span (a line of poles joins them), on wall brackets at the far ends (a lane between houses), or a dead end (wires one way, a guy wire to a ground anchor)'),
  bodyMat: en('iron', ['iron', 'steel', 'stone', 'concrete', 'wood', 'painted', 'aluminium'], 'the body'),
  colorBody:   col('#5a2a1e', 'the body'),
  colorAccent: col('#e9e6dd', 'a second colour: reflective bands, a sign\'s face, a bin bag, the bikes\' first colour'),
  colorMark:   col('#b3272b', 'a sign\'s border and mark; a striped post\'s second colour'),
  age:     num(0.35, 0, 1, 'age: chalky paint and rust, silvered timber, lichen on stone', { vary: 0.4 }),
  care:    num(0.7, 0, 1, 'care: 1 kept, 0 let go (knocked crooked, split, faded)', { vary: 0.3 }),
  seed:    int(1, 1, 999, 'which one of many', { vary: 0 }),
};
export const meta = { id: 'furniture-street', label: 'Street furniture', family: 'furniture', tags: ['street furniture', 'bollard', 'bin', 'litter bin', 'sign', 'traffic sign', 'utility pole', 'telegraph pole', 'bike rack', 'street', 'amsterdam', 'mykonos'], note: 'Bollards, bins, sign posts, timber utility poles and bike racks with parked bikes: one system with shared attributes.' };

const BIKE_COLOURS = ['#1d1f22', '#2c4a6e', '#e4dcc4', '#6e2a2e', '#3d5a48', '#8b9093', '#a9c8bf', '#2b2b2f'];
const MAT = { iron: 'iron', steel: 'steel', stone: 'stone', concrete: 'stone', wood: 'wood', painted: 'painted', aluminium: 'aluminium' };
const bikeColours = (p) => { const r = rngOf(hash32('rack-colours', p.seed)), out = [p.colorAccent]; while (out.length < 3) { const c = BIKE_COLOURS[Math.floor(r() * BIKE_COLOURS.length)]; if (!out.includes(c)) out.push(c); } return out; };
export const materials = (p) => {
  const m = { frame: surface(MAT[p.bodyMat], p.colorBody, p.age, p.care), accent: p.kind === 'bin' && p.bin === 'hoop' ? { id: 'plastic-matte', overrides: { color: p.colorAccent, color2: p.colorAccent, rough: 0.45 } } : surface('painted', p.colorAccent, p.age * 0.5, p.care),
    canopy2: surface('painted', p.colorMark, p.age * 0.5, p.care), metal: surface('aluminium', '#b9bab6', p.age, p.care), pole: surface('aluminium', '#a9aba7', p.age, p.care), soil: { id: 'rubber', overrides: { color: '#141312', color2: '#1d1b19' } },
    ceramic: { id: 'ceramic-glaze', overrides: { color: '#6a3a24', color2: '#4e2a1a' } }, kerb: surface('stone', '#7a776f', p.age, p.care), cord: surface('rubber', '#151515', 0, 1), shade: surface('glow', '#fff1d6', 0, 1), bulb: { emissive: '#ffe2b4', glow: 1 } };
  if (p.kind === 'signal' || p.kind === 'stop') Object.assign(m, { glass: { id: 'lacquer-black', overrides: { color: '#a9c2c4', color2: '#8fb0b4', rough: 0.08 } }, seat: surface('wood', '#8a6a46', p.age, p.care), canopy: surface('painted', p.colorBody, p.age * 0.7, p.care) });
  if (p.bodyMat === 'wood') Object.assign(m, { post: woodRole('telegraph-pole', p.age, p.care, 'y', p.height), shake: timberSurface('dark', p.colorBody, p.age, p.care, 'y'), railx: woodRole('fence-rail', p.age, p.care, 'x', p.height, { creosote: 0.5 }), railz: woodRole('fence-rail', p.age, p.care, 'z', p.height, { creosote: 0.5 }) });
  if (p.kind === 'rack') { const c = bikeColours(p), B = bike.materials(bike.validate({ age: p.age, care: p.care })); Object.assign(m, { bike: surface('iron', c[0], p.age, p.care), bike2: surface('iron', c[1], p.age, p.care), bike3: surface('iron', c[2], p.age, p.care), seat: B.seat, crate: B.crate, cord: B.cord }); }
  return m;
};

/** a convex polygon (counter-clockwise in x, y) shrunk toward its centroid by k */
const shrink = (poly, k) => { let cx = 0, cy = 0; for (const q of poly) { cx += q[0]; cy += q[1]; } cx /= poly.length; cy /= poly.length; return poly.map((q) => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * k]); };
const ngon = (n, r, a0 = Math.PI / 2) => { const o = []; for (let k = 0; k < n; k++) { const a = a0 + TAU * k / n; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; };
/** one sign plate in the XY plane facing +Z (its back at z = 0): a grey back, the border colour, the face, the mark */
function plate(b, shape, r, mark, K) {
  const poly = shape === 'round' ? ngon(K.seg, r) : shape === 'triangle' ? ngon(3, r * 1.12, Math.PI / 2) : shape === 'diamond' ? ngon(4, r) : shape === 'square' ? ngon(4, r * 1.3, Math.PI / 4) : [[-r * 1.4, -r * 0.4], [r * 1.4, -r * 0.4], [r * 1.4, r * 0.4], [-r * 1.4, r * 0.4]];
  const inr = shape === 'round' ? r : shape === 'triangle' ? r * 0.56 : shape === 'plate' ? r * 0.4 : r * 0.7, bw = mark === 'none' && shape !== 'plate' && shape !== 'diamond' && shape !== 'square' ? 0.17 * r : 0.05 * r;
  b.extrude({ poly, depth: 0.008, bevel: 0.002, part: FP.metal, shade: 0.5 });
  b.extrude({ poly: shrink(poly, 0.995), z0: 0.008, depth: 0.0015, part: FP.canopy2, shade: 0.5 });
  b.extrude({ poly: shrink(poly, 1 - bw / inr), z0: 0.0095, depth: 0.0012, part: FP.accent, shade: 0.5 });
  if (mark === 'bar') b.extrude({ poly: [[-r * 0.62, -r * 0.14], [r * 0.62, -r * 0.14], [r * 0.62, r * 0.14], [-r * 0.62, r * 0.14]], z0: 0.0107, depth: 0.001, part: FP.canopy2, shade: 0.5 });
  if (mark === 'arrow') { b.extrude({ poly: [[-r * 0.1, -r * 0.55], [r * 0.1, -r * 0.55], [r * 0.1, r * 0.1], [-r * 0.1, r * 0.1]], z0: 0.0107, depth: 0.001, part: FP.canopy2, shade: 0.5 }); b.extrude({ poly: [[-r * 0.32, r * 0.08], [r * 0.32, r * 0.08], [0, r * 0.55]], z0: 0.0107, depth: 0.001, part: FP.canopy2, shade: 0.5 }); }
}

/** a wall bracket at e that a wire ends on: a plate on the wall behind it, an arm, an insulator; dir points from the wall toward the wire */
export function hook(b, e, dir) {
  b.at(T.chain(T.move(e[0], e[1], e[2]), T.rotY(Math.atan2(dir[0], dir[2]))), () => {
    b.box({ c: [0, 0.02, -0.15], s: [0.08, 0.16, 0.012], round: 0.004, seg: 1, part: FP.metal, shade: 0.5 }); b.tube({ pts: [[0, 0.05, -0.145], [0, 0.05, -0.02]], r: 0.009, sides: 5, part: FP.metal, shade: 0.5, caps: true });
    b.revolve({ prof: [[-0.04, 0], [-0.04, 0.018], [-0.02, 0.026], [0, 0.02], [0.02, 0.026], [0.045, 0.012], [0.045, 0]], axis: 'y', seg: 8, part: FP.ceramic, shade: 0.5 });
  });
}
const ap = (M, q) => [M[0] * q[0] + M[1] * q[1] + M[2] * q[2] + M[3], M[4] * q[0] + M[5] * q[1] + M[6] * q[2] + M[7], M[8] * q[0] + M[9] * q[1] + M[10] * q[2] + M[11]];
export function draw(b, p, lod = 0, o = {}) {
  let guy = null;
  const K = lodOf(lod), F = FP.frame, H = p.height, r = p.size, rng = rngOf(hash32('street', p.kind, p.seed)), letGo = 1 - p.care, jit = (k) => (rng() - 0.5) * 2 * k * (0.15 + letGo);
  const sides = Math.max(5, K.tube), seg = K.seg;
  // knocked crooked: a post leans when nobody puts it right (a pole, a bollard, a sign)
  const tilt = T.chain(T.rotZ(jit(0.05)), T.rotX(jit(0.05)));
  if (p.kind === 'bollard') b.at(tilt, () => {
    if (p.bollard === 'amsterdam') {
      b.revolve({ prof: [[0, 0], [0, r * 1.14], [0.03, r * 1.14], [0.06, r], [H * 0.84, r * 0.9], [H * 0.85, r * 1.0], [H * 0.89, r * 1.0], [H * 0.9, r * 0.92], [H * 0.95, r * 0.9], [H * 0.975, r * 0.8], [H * 0.99, r * 0.55], [H, 0]], axis: 'y', seg, part: F, shade: 0.5, crease: 0.7 });
      for (let i = 0; i < 3; i++) { const y = H * (0.5 + 0.11 * i), rr = lerp(r, r * 0.9, y / (H * 0.84)), s = r * 0.36; b.at(T.move(0, y, rr + 0.001), () => { beam(b, [-s, -s, 0], [s, s, 0], { w: 0.018, d: 0.014, part: F, hint: [0, 0, 1] }); beam(b, [-s, s, 0], [s, -s, 0], { w: 0.018, d: 0.014, part: F, hint: [0, 0, 1] }); }); }
    } else if (p.bollard === 'stone') {
      b.revolve({ prof: [[0, 0], [0, r * 1.5], [H * 0.86, r * 1.28], [H * 0.93, r * 1.12], [H * 0.98, r * 0.72], [H, r * 0.3], [H, 0]], axis: 'y', seg: 4, a0: Math.PI / 4, part: F, shade: 0.5, crease: 0.5 });
    } else if (p.bollard === 'tube') {
      const rr = r * 0.65; b.tube({ pts: [[0, 0, 0], [0, H - rr * 0.5, 0]], r: rr, sides: seg >> 1, part: F, shade: 0.5, caps: true }); b.blob({ c: [0, H - rr * 0.5, 0], r: [rr, rr * 0.55, rr], seg: seg >> 1, part: F, shade: 0.5 });
      for (const y of [H * 0.72, H * 0.84]) b.revolve({ prof: [[y, rr * 1.02], [y + 0.05, rr * 1.02]], axis: 'y', seg: seg >> 1, part: FP.accent, shade: 0.7, out: [0, y, 0] });
    } else if (p.bollard === 'ball') {
      const R = Math.max(r * 2.4, 0.15); b.revolve({ prof: [[0, 0], [0, R * 0.55], [R * 0.08, R * 0.6]], axis: 'y', seg, part: F, shade: 0.5 }); b.blob({ c: [0, R * 0.95, 0], r: [R, R * 0.96, R], seg, rings: seg >> 1, part: F, shade: 0.5 });
    } else {
      b.revolve({ prof: [[0, 0], [0, r * 1.25], [0.04, r * 1.28], [0.08, r * 1.06], [H * 0.72, r * 0.84], [H * 0.74, r * 0.98], [H * 0.78, r * 0.98], [H * 0.8, r * 0.8], [H * 0.82, r * 0.62], [H * 0.82, 0]], axis: 'y', seg, part: F, shade: 0.5, crease: 0.8 });
      b.blob({ c: [0, H * 0.82 + r * 0.55, 0], r: [r * 0.62, r * 0.62, r * 0.62], seg: seg >> 1, part: F, shade: 0.5 });
    }
  });
  else if (p.kind === 'bin') {
    const R = Math.max(r, 0.16);
    if (p.bin === 'drum') {
      b.revolve({ prof: [[0, 0], [0, R * 0.62], [0.08, R * 0.6], [0.08, 0]], axis: 'y', seg, part: F, shade: 0.5 });
      b.revolve({ prof: [[0.08, 0], [0.08, R * 0.96], [0.1, R], [H * 0.62, R], [H * 0.63, R * 0.97]], axis: 'y', seg, part: F, shade: 0.5, crease: 0.8 });
      for (const y of [H * 0.2, H * 0.5]) b.revolve({ prof: [[y, R * 1.01], [y + 0.02, R * 1.02], [y + 0.04, R * 1.01]], axis: 'y', seg, part: F, shade: 0.5, out: [0, y, 0] });
      b.revolve({ prof: [[H * 0.6, R * 0.9], [H * 0.76, R * 0.9], [H * 0.76, 0]], axis: 'y', seg: seg >> 1, part: FP.soil, shade: 0.2, out: [0, H * 0.5, 0] });
      for (let k = 0; k < 3; k++) { const a = TAU * k / 3 + 0.5; b.tube({ pts: [[Math.sin(a) * R * 0.97, H * 0.62, Math.cos(a) * R * 0.97], [Math.sin(a) * R * 0.97, H * 0.75, Math.cos(a) * R * 0.97]], r: 0.012, sides: 4, part: F, shade: 0.5, caps: true }); }
      b.revolve({ prof: [[H * 0.74, 0], [H * 0.74, R * 1.04], [H * 0.77, R * 1.05], [H * 0.86, R * 0.86], [H * 0.94, R * 0.42], [H * 0.96, 0]], axis: 'y', seg, part: F, shade: 0.5, crease: 0.8 });
    } else if (p.bin === 'hoop') {
      const zc = R + 0.045, yh = H * 0.95; b.tube({ pts: [[0, 0, 0], [0, yh + 0.12, 0]], r: 0.03, sides, part: F, shade: 0.5, caps: true });
      const ring = []; for (let k = 0; k <= seg; k++) { const a = TAU * k / seg; ring.push([Math.sin(a) * R, yh, zc + Math.cos(a) * R]); } b.tube({ pts: ring, r: 0.011, sides: 5, part: F, shade: 0.5 });
      beam(b, [0, yh, 0.02], [0, yh, zc - R], { w: 0.02, d: 0.03, part: F });
      const fold = (a) => 1 + 0.05 * Math.sin(a * 7 + 1.3) + 0.03 * Math.sin(a * 13 + 0.4), prof = [[yh + 0.03, 1.02], [yh - 0.08, 1.04], [yh * 0.7, 0.98], [yh * 0.42, 0.88], [yh * 0.26, 0.6], [yh * 0.22, 0.25], [yh * 0.215, 0]];
      b.grid(prof.length, seg, (i, j) => { const a = TAU * j / seg, [y, k] = prof[i], s = k * R * (i > 0 && i < prof.length - 1 ? fold(a) : 1); return [Math.sin(a) * s, y, zc + Math.cos(a) * s]; }, { closed: true, part: FP.accent, shade: 0.5, crease: 1.2, out: [0, yh * 0.6, zc] });
    } else if (p.bin === 'box') {
      b.tube({ pts: [[0, 0, 0], [0, H + 0.05, 0]], r: 0.035, sides, part: F, shade: 0.5, caps: true });
      const bw = R * 2.2, bh = H * 0.55, by = H * 0.68, bz = 0.05 + R * 0.75;
      b.box({ c: [0, by, bz], s: [bw, bh, R * 1.5], round: 0.04, seg: 3, part: F, shade: 0.5 });
      b.box({ c: [0, by + bh / 2 + 0.012, bz], s: [bw + 0.03, 0.03, R * 1.5 + 0.03], round: 0.012, seg: 2, part: F, shade: 0.5 });
      b.box({ c: [0, by + bh * 0.25, bz + R * 0.75 + 0.002], s: [bw * 0.62, 0.07, 0.01], round: 0.004, seg: 1, part: FP.soil, shade: 0.2 });
      b.box({ c: [0, by - bh * 0.18, bz + R * 0.75 + 0.002], s: [bw * 0.9, 0.035, 0.006], round: 0.002, seg: 1, part: FP.accent, shade: 0.6 });
    } else {
      const n = Math.max(12, Math.round(TAU * R / 0.075)); for (let k = 0; k < n; k++) { const a = TAU * k / n + jit(0.01), x = Math.sin(a) * R, z = Math.cos(a) * R; beam(b, [x, 0.03 + Math.abs(jit(0.01)), z], [x, H * 0.85 + jit(0.012), z], { w: TAU * R / n * 0.86, d: 0.022, part: F, hint: [Math.cos(a), 0, -Math.sin(a)] }); }
      for (const y of [0.12, H * 0.74]) { const ring = []; for (let k = 0; k <= seg; k++) { const a = TAU * k / seg; ring.push([Math.sin(a) * (R + 0.013), y, Math.cos(a) * (R + 0.013)]); } b.tube({ pts: ring, r: 0.006, sides: 4, part: FP.metal, shade: 0.5 }); }
      b.revolve({ prof: [[0.05, 0], [0.05, R * 0.88], [H * 0.82, R * 0.88]], axis: 'y', seg: seg >> 1, part: FP.soil, shade: 0.2, out: [0, H, 0] });
    }
  }
  else if (p.kind === 'sign') b.at(tilt, () => {
    if (p.sign === 'striped') {
      const pr = Math.max(0.04, r * 0.4), n = Math.max(3, Math.round((H - 0.3) / 0.25)); b.revolve({ prof: [[0, 0], [0, pr], [0.3, pr]], axis: 'y', seg: seg >> 1, part: F, shade: 0.5 });
      for (let i = 0; i < n; i++) { const y0 = 0.3 + i * (H - 0.3) / n, y1 = 0.3 + (i + 1) * (H - 0.3) / n; b.revolve({ prof: [[y0, pr], [y1, pr], ...(i === n - 1 ? [[y1, 0]] : [])], axis: 'y', seg: seg >> 1, part: i % 2 ? FP.canopy2 : FP.accent, shade: 0.5, out: [0, (y0 + y1) / 2, 0] }); }
      return;
    }
    const pr = 0.03; b.tube({ pts: [[0, 0, 0], [0, H, 0]], r: pr, sides, part: FP.pole, shade: 0.5, caps: true }); b.blob({ c: [0, H, 0], r: [pr * 1.1, pr * 0.7, pr * 1.1], seg: 8, part: FP.pole, shade: 0.5 });
    let y = H - (p.sign === 'plate' ? r * 0.45 : r * 1.05) - 0.04; const n = clamp(p.count, 1, 3);
    for (let i = 0; i < n; i++) {
      const shape = i === 0 ? p.sign : 'plate', rr = i === 0 ? r : r * 0.62, hh = shape === 'plate' ? rr * 0.4 : shape === 'triangle' ? rr * 0.75 : rr;
      if (i > 0) y -= hh + 0.05;
      b.at(T.chain(T.move(0, y, pr + 0.012), T.rotY(jit(0.06))), () => plate(b, shape, rr, i === 0 ? p.mark : 'none', K));
      for (const dy of [-hh * 0.5, hh * 0.5]) b.box({ c: [0, y + dy, 0], s: [0.05, 0.025, pr * 2 + 0.03], round: 0.006, seg: 1, part: FP.metal, shade: 0.5 });
      y -= hh + 0.04;
    }
  });
  else if (p.kind === 'signal') b.at(tilt, () => {
    const pr = 0.045, Hs = clamp(H, 2.4, 6.5), head = (y, dz, ped) => {
      b.box({ c: [0, y, dz], s: ped ? [0.26, 0.4, 0.14] : [0.3, 0.92, 0.17], round: 0.03, seg: 2, part: FP.soil, shade: 0.4 });
      b.box({ c: [0, y, dz - 0.085], s: ped ? [0.31, 0.45, 0.012] : [0.35, 0.97, 0.012], round: 0.004, seg: 1, part: FP.accent, shade: 0.5 });
      const lamps = ped ? [[0.1, FP.canopy2], [-0.1, FP.accent]] : [[0.3, FP.canopy2], [0, FP.bulb], [-0.3, FP.accent]];
      for (const [dy, part] of lamps) { b.at(T.move(0, y + dy, dz + 0.085), () => b.revolve({ prof: [[0, 0], [0, 0.098], [0.012, 0.1], [0.045, 0.085]], axis: 'z', seg: Math.max(8, seg >> 1), part, shade: 0.5 })); b.box({ c: [0, y + dy + 0.105, dz + 0.1], s: [0.2, 0.012, 0.09], round: 0.004, seg: 1, part: FP.soil, shade: 0.3 }); }
    };
    b.tube({ pts: [[0, 0, 0], [0, Hs, 0]], r: pr, sides, part: F, shade: 0.5, caps: true });
    b.revolve({ prof: [[0, 0], [0, pr * 1.9], [0.08, pr * 1.5], [0.1, pr * 1.1]], axis: 'y', seg: seg >> 1, part: F, shade: 0.5 });
    if (p.signal === 'pedestrian') { head(Hs - 0.35, 0.12, true); b.box({ c: [0, 1.1, 0.07], s: [0.1, 0.16, 0.05], round: 0.012, seg: 1, part: FP.canopy2, shade: 0.5 }); b.box({ c: [0, 1.1, 0.098], s: [0.055, 0.055, 0.008], round: 0.004, seg: 1, part: FP.metal, shade: 0.6 }); return; }
    if (p.signal === 'mast') { const L = Math.max(2.5, p.span); b.tube({ pts: [[0, Hs * 0.95, 0], [0, Hs * 1.0, -L * 0.5], [0, Hs * 0.98, -L]], r: pr * 0.7, sides, part: F, shade: 0.5, caps: true }); for (const t of [0.55, 1]) head(Hs * 0.97 - 0.5, -L * t, false); return; }
    head(Hs - 0.7, 0.13, false); if (p.count > 1) head(2.35, 0.1, true);
  });
  else if (p.kind === 'stop') b.at(tilt, () => {
    const Lg = Math.max(1.6, p.span), D = 1.25, Hs = clamp(H, 2.2, 3.2), px = Lg / 2 - 0.04, flag = (x) => {
      b.tube({ pts: [[x, 0, 0], [x, Hs + 0.45, 0]], r: 0.032, sides, part: FP.pole, shade: 0.5, caps: true });
      b.at(T.move(x, Hs + 0.3, 0.034), () => b.revolve({ prof: [[0, 0], [0, 0.17], [0.012, 0.18], [0.02, 0.17]], axis: 'z', seg, part: FP.accent, shade: 0.5 })); b.box({ c: [x, Hs + 0.3, 0.04], s: [0.1, 0.18, 0.008], round: 0.003, seg: 1, part: FP.canopy2, shade: 0.5 });
      b.box({ c: [x, 1.45, 0.045], s: [0.3, 0.42, 0.012], round: 0.004, seg: 1, part: FP.metal, shade: 0.6 });
    };
    const bench = (cx, w) => { b.box({ c: [cx, 0.47, -0.02], s: [w, 0.045, 0.4], round: 0.012, seg: 1, part: FP.seat, shade: 0.5 }); for (const x of [-1, 1]) b.box({ c: [cx + x * (w / 2 - 0.1), 0.23, -0.02], s: [0.04, 0.46, 0.34], round: 0.01, seg: 1, part: F, shade: 0.5 }); };
    if (p.stop === 'flag') { flag(0); b.box({ c: [0, 0.03, 0], s: [0.5, 0.06, 0.5], round: 0.02, seg: 1, part: FP.kerb, shade: 0.5 }); return; }
    if (p.stop === 'bench') { flag(-Lg / 2 + 0.2); bench(0.1, Lg - 0.5); return; }
    b.box({ c: [0, 0.03, -D / 2], s: [Lg + 0.3, 0.06, D + 0.3], round: 0.02, seg: 1, part: FP.kerb, shade: 0.5 });
    for (const x of [-px, px]) for (const z of [-D + 0.05, -0.05]) b.tube({ pts: [[x, 0.06, z], [x, Hs, z]], r: 0.038, sides, part: F, shade: 0.5, caps: true });
    b.box({ c: [0, Hs + 0.035, -D / 2], s: [Lg + 0.3, 0.07, D + 0.3], round: 0.025, seg: 2, part: FP.canopy, shade: 0.5 });
    b.box({ c: [0, Hs + 0.085, -D / 2], s: [Lg + 0.34, 0.025, D + 0.34], round: 0.01, seg: 1, part: F, shade: 0.5 });
    b.box({ c: [0, Hs / 2 + 0.2, -D + 0.05], s: [Lg - 0.1, Hs - 0.4, 0.012], round: 0.003, seg: 1, part: FP.glass, shade: 0.5 });
    b.box({ c: [-px, Hs / 2 + 0.2, -D / 2], s: [0.012, Hs - 0.4, D - 0.15], round: 0.003, seg: 1, part: FP.glass, shade: 0.5 });
    b.box({ c: [0, 0.52, -D + 0.14], s: [Lg - 0.5, 0.045, 0.38], round: 0.012, seg: 1, part: FP.seat, shade: 0.5 }); for (const x of [-1, 1]) b.box({ c: [x * (Lg / 2 - 0.35), 0.26, -D + 0.14], s: [0.04, 0.5, 0.3], round: 0.01, seg: 1, part: F, shade: 0.5 });
    b.box({ c: [px - 0.02, Hs * 0.55, -D + 0.07], s: [0.55, 0.8, 0.02], round: 0.004, seg: 1, part: FP.accent, shade: 0.5 });
    flag(px + 0.45);
  });
  else if (p.kind === 'pole') b.at(tilt, () => {
    const R0 = clamp(0.012 * H + 0.04, 0.09, 0.16);
    if (o.axis) { o.axis.push(b.world([0, 0, 0]), b.world([0, H, 0])); o.r = [R0, R0 * 0.68]; }
    if (p.bodyMat === 'wood') {
      // a telegraph pole is a tree: a tapered round shaft that bows and twists a little, long deep checks down its length, the top weathered to a worn point, the butt rotted narrow where it enters the ground (timber.js)
      const sink = 0.55, ol = outlineOf(R0, R0, R0, 3), g = clamp(p.age * (1.2 - 0.4 * p.care), 0, 1), pr = rngOf(hash32('pole-wood', p.seed));
      const sp = splitsOf(pr, ol, { L: H + sink, n: Math.round(2 + 3 * g), m: Math.round(1 + 3 * g), depth: 0.02 + 0.03 * g, round: true, scale: 4 });
      b.at(T.move(0, -sink, 0), () => timber(b, { L: H + sink, w: R0 * 2, d: R0 * 2, w1: R0 * 1.36, d1: R0 * 1.36, round: R0, part: FP.post, shake: FP.shake, top: topCut('point', pr, { age: p.age }), seed: p.seed + 3, age: p.age, lod, splits: sp,
        bow: [(pr() - 0.5) * 0.14, (pr() - 0.5) * 0.14], twist: (pr() - 0.5) * 0.3, flute: 0.006, rot: 0.04 + 0.08 * g, rotAt: sink + 0.05 }));
    } else {
    b.grid(Math.max(4, K.rings >> 1) + 1, seg >> 1, (i, j) => { const t = i / Math.max(3, K.rings >> 1), a = TAU * j / (seg >> 1), rr = lerp(R0, R0 * 0.68, t) * (1 + 0.025 * Math.sin(a * 3 + t * 9 + p.seed)) * (1 - 0.04 * letGo * Math.pow(Math.abs(Math.sin(a * 5 + 1)), 8)); return [Math.sin(a) * rr, t * H, Math.cos(a) * rr]; }, { closed: true, part: F, shade: 0.5, crease: 1.2, out: [0, H * 0.5, 0] });
    b.blob({ c: [0, H, 0], r: [R0 * 0.7, R0 * 0.25, R0 * 0.7], seg: 8, part: F, shade: 0.5 });
    }
    const arms = clamp(p.count, 1, 2), ins = [];
    for (let i = 0; i < arms; i++) {
      const y = H - 0.28 - i * 0.6, L = 0.8 + 0.1 * i, rt = R0 * 0.7, yw = o.yaw ?? 0;
      if (p.bodyMat === 'wood') member(b, [-L, y, rt + 0.045], [L, y + jit(0.02), rt + 0.045], { w: 0.09, d: 0.09, round: 0.012, part: railOf(Math.cos(yw), -Math.sin(yw)), hint: [0, 1, 0], age: p.age, lod, seed: p.seed + 40 + i, checks: 2, shakes: 1 });
      else beam(b, [-L, y, rt + 0.045], [L, y + jit(0.02), rt + 0.045], { w: 0.09, d: 0.09, part: F, hint: [0, 1, 0] });
      for (const s of [-1, 1]) beam(b, [0, y - 0.45, rt + 0.03], [s * L * 0.55, y - 0.04, rt + 0.045], { w: 0.015, d: 0.05, part: FP.metal, hint: [0, 0, 1] });
      for (const x of [-L * 0.85, -L * 0.35, L * 0.35, L * 0.85]) { const q = [x, y + 0.045, rt + 0.045]; b.revolve({ prof: [[q[1], 0.012], [q[1] + 0.03, 0.012], [q[1] + 0.03, 0.04], [q[1] + 0.05, 0.03], [q[1] + 0.07, 0.042], [q[1] + 0.09, 0.03], [q[1] + 0.11, 0.024], [q[1] + 0.11, 0]], axis: 'y', seg: 8, part: FP.ceramic, shade: 0.5, out: [q[0], q[1] + 0.06, q[2]] }); ins.push([q[0], q[1] + 0.105, q[2]]); o.ins?.push(b.world([q[0], q[1] + 0.105, q[2]])); }
    }
    // the wires: cut in mid-span (anchor none: a line of poles joins them, furniture-run), or ending on real anchors: a wall bracket at the far end (a lane between houses), or a dead end with a guy wire
    const wires = p.span > 0.2 && o.wires !== false, ends = p.anchor === 'guy' ? [1] : [-1, 1];
    if (wires) for (let w = 0; w < ins.length; w++) {
      const q = ins[w], S = p.span * (0.92 + 0.16 * rng()), pts = [];
      if (p.anchor === 'none') { const sag = (0.06 + 0.04 * letGo) * S; for (let k = -12; k <= 12; k++) { const z = S * k / 12, u = Math.abs(z) / S; pts.push([q[0] + z * 0.02 * (w % 2 ? 1 : -1), q[1] - sag * (1 - (u - 1) ** 2), q[2] + z]); } b.tube({ pts, r: 0.006, sides: 4, part: FP.cord, shade: 0.2 }); continue; }
      for (const sd of ends) { const e = [q[0] + sd * S * 0.03 * (w % 2 ? 1 : -1), q[1] - 0.35 - 0.2 * (w % 3), q[2] + sd * S]; b.tube({ pts: catenary(q, e, (0.025 + 0.03 * letGo) * S, 14), r: 0.006, sides: 4, part: FP.cord, shade: 0.2 }); hook(b, e, [0, 0, -sd]); }
    }
    if (wires && ins.length) { const q = ins[ins.length - 1], e = [q[0] + p.span * 0.85, H - 2.6, q[2] + p.span * 0.3], pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push([lerp(q[0], e[0], t), lerp(q[1], e[1], t) - 0.35 * Math.sin(Math.PI * t), lerp(q[2], e[2], t)]); } b.tube({ pts, r: 0.007, sides: 4, part: FP.cord, shade: 0.2 }); if (p.anchor !== 'none') { const l = Math.hypot(e[0] - q[0], e[2] - q[2]); hook(b, e, [(q[0] - e[0]) / l, 0, (q[2] - e[2]) / l]); } }
    if (p.anchor === 'guy') guy = [0, H - 0.4, -R0 * 0.75];
    if (p.extra === 'lamp') {
      const y = H - 1.9, rr = R0 * 0.75, reach = 0.95; b.box({ c: [0, y, rr + 0.02], s: [0.08, 0.22, 0.03], round: 0.01, seg: 1, part: FP.metal, shade: 0.5 });
      b.tube({ pts: [[0, y - 0.05, rr + 0.03], [0.02, y + 0.12, rr + reach * 0.4], [0, y + 0.16, rr + reach]], r: 0.022, sides: 6, sub: 3, part: FP.metal, shade: 0.5, caps: true });
      const L = lamp.validate({ kind: 'hanging', shade: 'bowl', shadeR: 0.17 }); b.at(T.move(0, y + 0.14 - 0.09, rr + reach), () => lamp.head(b, L, K));
    } else if (p.extra === 'box') b.box({ c: [0, 2.1, R0 * 0.85 + 0.09], s: [0.32, 0.45, 0.16], round: 0.02, seg: 2, part: FP.metal, shade: 0.5 });
    for (let k = 0; k < 6; k++) { const y = 2.6 + k * 0.42, a = (k % 2 ? 1 : -1) * Math.PI / 2, rr = lerp(R0, R0 * 0.68, y / H); b.tube({ pts: [[Math.sin(a) * rr, y, Math.cos(a) * rr], [Math.sin(a) * (rr + 0.14), y, Math.cos(a) * (rr + 0.14)]], r: 0.009, sides: 4, part: FP.metal, shade: 0.5, caps: true }); }
  });

  else {
    const n = clamp(p.count, 1, 8), gap = p.rack === 'slots' ? 0.45 : 0.9, X = (i) => (i - (n - 1) / 2) * gap, tr = 0.024, nb = Math.min(p.bikes, p.rack === 'sheffield' ? n * 2 : p.rack === 'wave' ? n - 1 : n);
    if (p.rack === 'sheffield') for (let i = 0; i < n; i++) { const x = X(i) + jit(0.01); b.tube({ pts: [[x, 0, -0.38], [x, 0.62, -0.38], [x, 0.78, -0.33], [x, 0.82, -0.18], [x, 0.82, 0.18], [x, 0.78, 0.33], [x, 0.62, 0.38], [x, 0, 0.38]], r: tr, sides, sub: 3, part: F, shade: 0.5, caps: true }); }
    else if (p.rack === 'wave') { const pts = [], W = n * gap; for (let k = 0; k <= n * 10; k++) { const t = k / (n * 10), x = -W / 2 + t * W, ph = t * n * TAU; pts.push([x - Math.sin(ph) * gap * 0.12, 0.42 - 0.38 * Math.cos(ph), 0]); } b.tube({ pts: [[-W / 2, 0, 0], ...pts, [W / 2, 0, 0]], r: tr, sides, part: F, shade: 0.5, caps: true }); }
    else { const W = (n - 1) * gap + 0.3; for (const y of [0.06, 0.32]) b.tube({ pts: [[-W / 2, y, -0.12], [W / 2, y, -0.12]], r: 0.016, sides, part: F, shade: 0.5, caps: true }); for (const s of [-1, 1]) b.tube({ pts: [[s * W / 2, 0, -0.12], [s * W / 2, 0.32, -0.12]], r: 0.016, sides, part: F, shade: 0.5, caps: true }); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = X(i) + s * 0.03; b.tube({ pts: [[x, 0.06, -0.12], [x, 0.3, 0.05], [x, 0.5, 0.1], [x, 0.32, -0.12]], r: 0.009, sides: 4, sub: 3, part: F, shade: 0.5, caps: true }); } }
    for (let i = 0; i < nb; i++) {
      const roleI = [FP.bike, FP.bike2, FP.bike3][i % 3], seed = 1 + ((p.seed * 31 + i * 17) % 998), r2 = rngOf(hash32('rack-bike', seed)), BP = bike.validate({ style: r2() < 0.75 ? 'dutch' : 'city', basket: r2() < 0.25 ? 'front' : r2() < 0.3 ? 'crate' : 'none', stand: 'none', steer: (r2() - 0.5) * 0.9, age: p.age, care: p.care, seed });
      let M;
      if (p.rack === 'sheffield') { const st = i % n, side = i < n ? 1 : -1; M = T.chain(T.move(X(st) + side * 0.17, 0, (r2() - 0.5) * 0.25), T.rotY(Math.PI / 2 + (side < 0 ? Math.PI : 0) + (r2() - 0.5) * 0.12), T.rotX(-0.07)); }
      else if (p.rack === 'wave') M = T.chain(T.move(X(i) + gap / 2, 0, i % 2 ? -0.3 : 0.3), T.rotY(Math.PI / 2 + (i % 2 ? Math.PI : 0) + (r2() - 0.5) * 0.15));
      else M = T.chain(T.move(X(i), 0, 0.6), T.rotY(Math.PI / 2 + (r2() - 0.5) * 0.08));
      b.at(M, () => bike.draw(b, BP, Math.max(lod, 1), { role: roleI, free: false }));
    }
  }
  if (guy) guyWire(b, ap(tilt, guy), [0, 0.04, -Math.max(2.2, H * 0.48)]);
  b.socket('base', [0, 0, 0]);
  return b;
}
/** a dead end's guy wire from g0 (on the pole) to g1 (the ground): a steel wire, a yellow guard sleeve near the foot, the anchor rod and a concrete pad (the pad axis-aligned in the current frame) */
export function guyWire(b, g0, g1) {
  {
    const d = [g0[0] - g1[0], g0[1] - g1[1], g0[2] - g1[2]], l = Math.hypot(d[0], d[1], d[2]), u = [d[0] / l, d[1] / l, d[2] / l];
    b.tube({ pts: [g1, g0], r: 0.0065, sides: 4, part: FP.metal, shade: 0.4 }); b.tube({ pts: [[g1[0] + u[0] * 0.25, g1[1] + u[1] * 0.25, g1[2] + u[2] * 0.25], [g1[0] + u[0] * 2.1, g1[1] + u[1] * 2.1, g1[2] + u[2] * 2.1]], r: 0.022, sides: 8, part: FP.accent, shade: 0.5, caps: true });
    b.tube({ pts: [[g1[0] - u[0] * 0.3, g1[1] - u[1] * 0.3, g1[2] - u[2] * 0.3], [g1[0] + u[0] * 0.25, g1[1] + u[1] * 0.25, g1[2] + u[2] * 0.25]], r: 0.014, sides: 6, part: FP.metal, shade: 0.5, caps: true });
    b.box({ c: [g1[0], -0.02, g1[2]], s: [0.36, 0.08, 0.3], round: 0.03, seg: 2, part: FP.kerb, shade: 0.5 });
  }
}
export function build(p, lod = 0) { return draw(new Part(), p, lod).finish(); }

export const PRESETS = {
  'bollard, Amsterdam cast iron': { kind: 'bollard', bollard: 'amsterdam', height: 0.82, size: 0.085, bodyMat: 'iron', colorBody: '#5c2a1f', age: 0.5, care: 0.6 },
  'bollard, granite guard stone': { kind: 'bollard', bollard: 'stone', height: 0.6, size: 0.12, bodyMat: 'stone', colorBody: '#64625d', age: 0.7, care: 0.4 },
  'bollard, steel with bands': { kind: 'bollard', bollard: 'tube', height: 0.95, size: 0.1, bodyMat: 'iron', colorBody: '#33373a', colorAccent: '#e8e6df', age: 0.3, care: 0.7 },
  'bollard, concrete ball': { kind: 'bollard', bollard: 'ball', size: 0.1, bodyMat: 'concrete', colorBody: '#7a776f', age: 0.5, care: 0.5 },
  'bollard, old cannon': { kind: 'bollard', bollard: 'cannon', height: 0.9, size: 0.12, bodyMat: 'iron', colorBody: '#1e1f1f', age: 0.8, care: 0.4 },
  'litter bin, round with a lid': { kind: 'bin', bin: 'drum', height: 0.95, size: 0.24, bodyMat: 'iron', colorBody: '#2f4a3a', age: 0.4, care: 0.6 },
  'litter bin, hoop and bag': { kind: 'bin', bin: 'hoop', height: 0.9, size: 0.2, bodyMat: 'iron', colorBody: '#2e4d3c', colorAccent: '#7fa38a', age: 0.3, care: 0.7 },
  'litter bin, Amsterdam box': { kind: 'bin', bin: 'box', height: 1.0, size: 0.2, bodyMat: 'iron', colorBody: '#24533b', colorAccent: '#d7d2c2', age: 0.45, care: 0.55 },
  'litter bin, timber slats': { kind: 'bin', bin: 'slatted', height: 0.85, size: 0.24, bodyMat: 'wood', colorBody: '#8a6440', age: 0.6, care: 0.5 },
  'sign post, no entry': { kind: 'sign', sign: 'round', mark: 'bar', height: 2.5, size: 0.3, colorAccent: '#b8262a', colorMark: '#f2f0ea', count: 1, age: 0.3, care: 0.7 },
  'sign post, warning triangle': { kind: 'sign', sign: 'triangle', height: 2.4, size: 0.34, colorAccent: '#f1eee6', colorMark: '#b3272b', count: 2, age: 0.4, care: 0.6 },
  'sign post, keep right': { kind: 'sign', sign: 'round', mark: 'arrow', height: 2.3, size: 0.28, colorAccent: '#21539c', colorMark: '#f2f0ea', count: 1, age: 0.3, care: 0.7, seed: 2 },
  'sign post, priority diamond': { kind: 'sign', sign: 'diamond', height: 2.4, size: 0.3, colorAccent: '#e8b521', colorMark: '#f2f0ea', count: 1, age: 0.5, care: 0.5, seed: 3 },
  'traffic post, red and white': { kind: 'sign', sign: 'striped', height: 1.1, size: 0.12, colorAccent: '#efece4', colorMark: '#b3272b', age: 0.5, care: 0.5 },
  'utility pole, timber with wires': { kind: 'pole', height: 7.5, count: 1, span: 3.2, extra: 'lamp', anchor: 'wall', bodyMat: 'wood', colorBody: '#43392f', age: 0.75, care: 0.4 },
  'utility pole, two crossarms': { kind: 'pole', height: 8.5, count: 2, span: 3.4, extra: 'box', anchor: 'guy', bodyMat: 'wood', colorBody: '#3a3027', colorAccent: '#e1b224', age: 0.6, care: 0.5, seed: 2 },
  'bike rack, Sheffield stands with bikes': { kind: 'rack', rack: 'sheffield', count: 3, bikes: 4, bodyMat: 'steel', colorBody: '#8d9094', colorAccent: '#1d1f22', age: 0.4, care: 0.6 },
  'bike rack, wheel slots with bikes': { kind: 'rack', rack: 'slots', count: 5, bikes: 4, bodyMat: 'steel', colorBody: '#9a9c9e', colorAccent: '#2c4a6e', age: 0.5, care: 0.5, seed: 4 },
  'bike rack, wave': { kind: 'rack', rack: 'wave', count: 4, bikes: 2, bodyMat: 'iron', colorBody: '#2a2c2e', colorAccent: '#e4dcc4', age: 0.3, care: 0.7, seed: 6 },
};
Object.assign(PRESETS, {
  'traffic signal, vehicle and pedestrian heads': { kind: 'signal', signal: 'vehicle', height: 3.6, count: 2, bodyMat: 'steel', colorBody: '#3b3e41', colorAccent: '#2f9e5a', colorMark: '#c1272d', age: 0.35, care: 0.65 },
  'traffic signal, pedestrian post': { kind: 'signal', signal: 'pedestrian', height: 2.9, bodyMat: 'steel', colorBody: '#44474a', colorAccent: '#2f9e5a', colorMark: '#c1272d', age: 0.4, care: 0.6, seed: 2 },
  'traffic signal, mast arm over the road': { kind: 'signal', signal: 'mast', height: 5.6, span: 7, bodyMat: 'steel', colorBody: '#3b3e41', colorAccent: '#2f9e5a', colorMark: '#c1272d', age: 0.3, care: 0.7, seed: 3 },
  'bus stop, glass shelter with a bench': { kind: 'stop', stop: 'shelter', height: 2.6, span: 3.2, bodyMat: 'aluminium', colorBody: '#43484c', colorAccent: '#f2efe6', colorMark: '#2a62a8', age: 0.35, care: 0.6 },
  'bus stop, flag post': { kind: 'stop', stop: 'flag', height: 2.5, bodyMat: 'steel', colorBody: '#4a4d50', colorAccent: '#e8b521', colorMark: '#2a62a8', age: 0.4, care: 0.55, seed: 2 },
  'bus stop, bench and flag': { kind: 'stop', stop: 'bench', height: 2.5, span: 2.4, bodyMat: 'steel', colorBody: '#4a4d50', colorAccent: '#e8b521', colorMark: '#2a62a8', age: 0.45, care: 0.5, seed: 3 },
});
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('street-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, hook, guyWire, PRESETS, defaults, validate, variant, preset, materials };
