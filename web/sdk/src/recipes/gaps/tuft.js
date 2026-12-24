// Gap recipe: a GRASS TUFT you can place by itself. A dozen blades from one root, each a strip of cards along a curved spine drawn by the botany card shader's simple leaf family (the `tuftblade` shape row: a long taper to a point, a midrib, a paler tip), so it is the fern's strip machinery (fern.js createStrips) with blades for fronds: no carpet engine, no strand pool, no new shader. A tuft of 12 blades is 240 triangles. create(env, { params, seed, tier, placements }) -> field (placements [{ x, y, z, yaw, scale, id }]; three variants are built and shared by the placements, as the fern does) Presets: joint tuft (wall joints, 5 to 12 cm), wall-foot clump (taller, with seed stalks' straw), fine fescue (thin blue-green hair), paving tuft (flat and splayed).
import { N, I, C, makeGap, mulberry, hashSeed, TAU, v3, clamp } from './kit.js';
import { MeshBuilder } from '../botany/meshbuild.js';
import { defineShape, shapeId, FAMILY, CAT } from '../botany/shapes.js';
import { addFrond, createStrips } from './fern.js';

defineShape('tuftblade', { family: 0, w: 0.92, peak: 0.1, b1: 0.35, b2: 1.15, veinCount: 0, veinStr: 0.12, vein: '#d6e2a8', tip: '#c9c482', tipMix: 0.32, under: '#b4c48c', underMix: 0.3 });

export const schema = {
  blades:     I(12, 4, 40, 'blades in a tuft', 'shape', { vary: 0.3 }),
  height:     N(0.09, 0.03, 0.6, 'blade length, on average', 'shape', { unit: 'm', vary: 0.3 }),
  width:      N(0.0024, 0.0008, 0.012, 'half-width of a blade at its base', 'shape', { unit: 'm', vary: 0.25 }),
  spread:     N(0.008, 0, 0.08, 'radius the blades root in (a joint is narrow)', 'shape', { unit: 'm', vary: 0.3 }),
  tilt:       N(22, 0, 75, 'angle of the blades from the vertical, on average', 'shape', { unit: 'deg', vary: 0.3 }),
  tiltSpread: N(16, 0, 45, 'spread of that angle', 'shape', { unit: 'deg' }),
  droop:      N(0.7, 0, 2.5, 'how far the blades bend over toward their tips', 'shape', { vary: 0.3 }),
  dry:        N(0.15, 0, 1, 'share of dead straw blades', 'colour', { vary: 0.3 }),
  colorBlade: C('#5f8d36', 'the blade colour'),
  colorTip:   C('#a2bf5c', 'the paler colour of young blades'),
  colorDry:   C('#b3a067', 'dead straw blades'),
  sway:       N(1, 0, 3, 'how much the wind moves the blades', 'motion'),
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** one tuft: { bark (empty), leaf (MeshBuilder), height, radius, sockets } */
export function buildTuft(P, seed, q = 1) {
  const rng = mulberry(hashSeed('tuft', seed)), bark = new MeshBuilder(false), leaf = new MeshBuilder(true), cA = hex(P.colorBlade), cB = hex(P.colorTip), cD = hex(P.colorDry);
  const code = FAMILY.simple + 8 * CAT.foliage + 32 * shapeId('tuftblade'), Hmax = Math.max(P.height, 0.03), sway = (y) => Math.pow(clamp(y / Hmax, 0, 1), 1.3) * 0.5 * P.sway;
  const n = Math.max(3, Math.round(P.blades * clamp(Math.sqrt(q), 0.5, 1.2))), sockets = { tips: [], base: [{ p: [0, 0, 0], up: [0, 1, 0], scale: P.height, rank: 0 }], top: [] };
  for (let i = 0; i < n; i++) {
    const az = i * 2.39996 + rng() * 0.6, hd = [Math.cos(az), 0, Math.sin(az)], r0 = P.spread * Math.sqrt(rng()), root = [hd[0] * r0, 0, hd[2] * r0];
    const dead = rng() < P.dry, len = P.height * (0.6 + 0.55 * rng()) * (dead ? 0.85 : 1), tilt = clamp(P.tilt + (rng() - 0.5) * 2 * P.tiltSpread, 0, 85) * Math.PI / 180;
    // the spine: leaves the root at `tilt`, bends over toward the tip (droop), a little twist sideways so neighbouring blades cross
    const segs = 5, pts = [root.slice()], side = [-hd[2], 0, hd[0]], twist = (rng() - 0.5) * 0.25; let d = v3.norm([hd[0] * Math.sin(tilt), Math.cos(tilt), hd[2] * Math.sin(tilt)]), cur = root.slice();
    for (let s = 1; s <= segs; s++) { const t = s / segs; d = v3.norm(v3.add([d[0], d[1] - P.droop * (dead ? 0.32 : 0.2) * (0.2 + t), d[2]], v3.mul(side, twist * 0.3))); cur = v3.add(cur, v3.mul(d, len / segs)); pts.push(cur.slice()); }
    const col = dead ? lerp3(cD, cA, rng() * 0.2) : lerp3(cA, cB, rng() * 0.6);
    addFrond(leaf, pts, { W: P.width * (0.75 + 0.5 * rng()), code, phase: rng() * TAU, sway, flutter: 0.01 + 0.015 * rng(), Hmax, hk: rng() * 0.999, col, amp: 0.95 });
    sockets.tips.push({ p: pts[segs], up: d, scale: P.width * 4, rank: rng() });
  }
  return { bark, leaf, height: Hmax, radius: Math.max(P.spread + P.height * 0.4, 0.02), sockets };
}

export function create(env, o = {}) { const P = tuft.validate(o.params ?? {}); return createStrips(env, o, P, buildTuft, 3); }

const PRESETS = {
  'joint-tuft': { label: 'Joint tuft', description: 'A small tuft of fine grass, a dozen blades 5 to 12 cm, rooted in a wall joint or a crack, a few dead ones among them.', tags: ['grass', 'tuft', 'joint', 'wall', 'crack', 'small', 'dry-stone'],
    params: { blades: 12, height: 0.085, width: 0.0022, spread: 0.006, tilt: 26, tiltSpread: 18, droop: 0.8, dry: 0.15 } },
  'wall-foot': { label: 'Wall-foot clump', description: 'A taller clump at the foot of a wall or a post: coarse blades 20 to 30 cm, some gone to straw.', tags: ['grass', 'clump', 'wall foot', 'verge', 'coarse', 'straw'],
    params: { blades: 22, height: 0.24, width: 0.0035, spread: 0.025, tilt: 20, tiltSpread: 16, droop: 1.0, dry: 0.3, colorBlade: '#5a8034', colorTip: '#9cb258' } },
  fescue: { label: 'Fine fescue', description: 'Hair-thin blue-green blades in a dense round tuft, 8 to 15 cm, as on thin soil, wall tops and moor.', tags: ['fescue', 'grass', 'fine', 'hair', 'blue-green', 'moor', 'wall top'],
    params: { blades: 30, height: 0.11, width: 0.0011, spread: 0.01, tilt: 30, tiltSpread: 20, droop: 1.2, dry: 0.2, colorBlade: '#5d7d58', colorTip: '#8ea684', colorDry: '#a89a6a' } },
  'paving-tuft': { label: 'Paving tuft', description: 'A flat, splayed tuft between paving stones or setts, 4 to 8 cm, trodden outward.', tags: ['grass', 'tuft', 'paving', 'setts', 'cracks', 'street', 'small'],
    params: { blades: 10, height: 0.06, width: 0.0026, spread: 0.008, tilt: 52, tiltSpread: 16, droop: 1.3, dry: 0.1 } },
};
export const tuft = makeGap({
  id: 'gap-tuft', label: 'Grass tuft', note: 'One tuft of grass placed by itself: a dozen tapering blades from one root, for wall joints, wall feet and paving cracks.', tags: ['grass', 'tuft', 'tufts', 'joint', 'wall', 'crack', 'blades', 'fescue'], group: 'Grasses',
  roles: ['grass-tuft', 'tuft', 'wall-plant', 'joint-plant', 'ground-plant'], schema, presets: PRESETS, create,
});
export default tuft;
