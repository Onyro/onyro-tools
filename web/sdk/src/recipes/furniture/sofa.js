// Sofa: the modular rounded one from the reference (a curved run of ribbed seat, a row of bolster backs, big pumpkin arms, throw cushions).
//   seat    = a loft along an arc: a rounded section whose FRONT face carries the channels (the ribs are a pinch of the section along the length)
//   back    = a row of pillow bolsters standing on the seat, leaning back, following the arc
//   arms    = two big ribbed bolsters at the ends (radial ribs around the end axis), or none (an armless run)
//   plinth  = a dark recessed base so the sofa floats a little above the floor
// Everything is soft; the part labels are material roles (fabric, fabric2 = the throw cushions, frame = the plinth).
import { Part, FP, T, TAU, ramp, lerp, clamp, smooth, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, pillow, arcMap, arcAngle, ribCurve, lodOf } from './kit.js';

export const schema = {
  seats:     int(4, 1, 8, 'seat modules in the run', { vary: 0.4 }),
  seatW:     num(0.72, 0.5, 1.1, 'width of one module', { unit: 'm', vary: 0.25 }),
  depth:     num(1.0, 0.7, 1.3, 'seat depth', { unit: 'm', vary: 0.25 }),
  seatH:     num(0.42, 0.3, 0.55, 'seat height', { unit: 'm', vary: 0.2 }),
  backH:     num(0.46, 0.2, 0.8, 'back height above the seat', { unit: 'm', vary: 0.3 }),
  arc:       num(75, 0, 170, 'how far the run curves toward you', { unit: 'deg', vary: 0.5 }),
  ribs:      num(3, 0, 8, 'channels per module on the front of the seat', { vary: 0.4 }),
  ribDepth:  num(0.5, 0, 1, 'how deep the channels are', { vary: 0.4 }),
  puff:      num(0.55, 0.2, 1, 'how pillowy the cushions are (1 = round, low = a rounded box)', { vary: 0.35 }),
  arms:      en('pumpkin', ['pumpkin', 'bolster', 'none'], 'the arm at each end'),
  armSize:   num(0.34, 0.16, 0.5, 'thickness of an arm', { unit: 'm', vary: 0.3 }),
  cushions:  int(3, 0, 8, 'throw cushions', { vary: 0.5 }),
  base:      num(0.05, 0, 0.14, 'gap under the sofa (the recessed plinth)', { unit: 'm', vary: 0.3 }),
  colorFabric: col('#2b6f82', 'fabric (velvet, linen, bouclé ...)'),
  colorAccent: col('#d9c9a4', 'throw cushions'),
  seed:      int(1, 0, 9999, 'which cushions lean which way', { vary: 0 }),
};
export const meta = { id: 'furniture-sofa', label: 'Sofas', family: 'furniture', tags: ['sofa', 'couch', 'seating', 'modular', 'curved', 'living room', 'channel', 'velvet', 'ribbed', 'cushions'], note: 'A modular run of cushions bent along an arc, with ribbed seats, bolster backs and big rounded arms.' };

function shade(hex, d) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), f = (v) => clamp(v + d * (d > 0 ? 1 - v : v), 0, 1); return '#' + c.map((v) => Math.round(f(v) * 255).toString(16).padStart(2, '0')).join(''); }
/** the material roles of a parameter set: { label: { id, overrides } }: the colours of the schema go on the fabrics */
export const materials = (p) => ({
  fabric: { id: 'velvet', overrides: { color: p.colorFabric, color2: shade(p.colorFabric, -0.28), color3: shade(p.colorFabric, 0.2), sheenColor: shade(p.colorFabric, 0.45) } },
  fabric2: { id: 'linen', overrides: { color: p.colorAccent, color2: shade(p.colorAccent, -0.12), color3: shade(p.colorAccent, 0.1) } },
  frame: { id: 'blackened-steel' },
});

/** the overall size of a parameter set: { L: the run's centreline length, R: the arc radius (null = straight), w, d, h } */
export function shape(p) {
  const L = p.seats * p.seatW, th = p.arc * Math.PI / 180, R = th > 0.02 ? L / th : null, armX = p.arms === 'none' ? 0 : p.armSize * 0.7;
  const half = L / 2 + armX, ex = R ? Math.min(half, R) : half, w = R ? 2 * R * Math.sin(Math.min(Math.PI / 2, ex / R)) + p.armSize : 2 * half, sag = R ? R * (1 - Math.cos(Math.min(Math.PI, ex / R))) : 0;
  return { L, R, w, d: p.depth + sag, sag, h: p.seatH + p.backH, armX };
}

export function build(p, lod = 0) {
  const b = new Part(), K = lodOf(lod), S = shape(p), { L, R } = S, map = arcMap(R), D = p.depth, e1 = lerp(0.3, 1, p.puff), rng = rngOf(hash32('sofa', p.seed));
  const seatTop = p.seatH, base = p.base, nBack = Math.max(2, Math.round(p.seats * 1.75)), backT = Math.min(0.34, D * 0.34);
  // ---- plinth: a dark base, recessed
  b.set({ part: FP.frame, shade: 0.25 });
  if (base > 0.01) b.loft({ x0: -L / 2 + 0.1, x1: L / 2 - 0.1, n: Math.max(6, K.n >> 1), ring: 14, half: D / 2 - 0.16, top: () => base + 0.05, bot: () => 0, nTop: 5, nBot: 6, warp: (x, y, z) => map([x, y, z]), crease: 0.8 });
  // ---- seat: a loft along the run; the channels pinch the front of the section
  b.set({ part: FP.fabric, shade: 0.5 });
  const rc = (x) => 1 - p.ribDepth * 0.5 * (1 - (p.ribs > 0 ? ribCurve((x + L / 2) / L, p.ribs * p.seats, 0.5) : 1));
  b.loft({ x0: -L / 2, x1: L / 2, n: K.n * 2, ring: K.seg, half: D / 2, top: () => seatTop, bot: () => base, nTop: 2 / e1 + 0.6, nBot: 3.4, crease: 1.1,
    warp: (x, y, z) => { const front = clamp(z / (D / 2), 0, 1), f = lerp(1, rc(x), Math.pow(front, 0.8)); return map([x, y - (1 - f) * (y > seatTop * 0.6 ? 0.03 : 0), z * f]); } });
  // ---- back: pillow bolsters on the seat, leaning back
  const bw = L / nBack;
  for (let k = 0; k < nBack; k++) {
    const x = -L / 2 + (k + 0.5) * bw, lean = 0.1 + 0.03 * (rng() - 0.5), h = p.backH, y = seatTop + h / 2 - 0.02, zc = -D / 2 + backT / 2 + 0.02;
    pillow(b, { c: [0, 0, 0], r: [bw / 2 * 1.02, h / 2 + 0.03, backT / 2], e1: lerp(0.35, 0.9, p.puff), e2: lerp(0.5, 0.95, p.puff), seg: K.seg, rings: K.rings, part: FP.fabric, shade: 0.5,
      map: (q) => { const c = Math.cos(lean), s = Math.sin(lean), py = q[1] * c - q[2] * s, pz = q[1] * s + q[2] * c; return map([q[0] + x, py + y, pz + zc]); } });
  }
  // ---- arms
  if (p.arms !== 'none') for (const sgn of [-1, 1]) {
    const aT = p.armSize, ah = Math.max(seatTop + 0.14, p.seatH + p.backH * 0.45), x = sgn * (L / 2 + aT * 0.18), ribs = p.arms === 'pumpkin' ? 11 : 0, dpt = p.ribDepth * 0.14;
    b.grid(K.rings + 1, K.seg, (i, j) => {   // an ellipsoid whose pole points out of the end of the run; the radial ribs go around that pole
      const v = Math.PI * i / K.rings, a = TAU * j / K.seg, sv = Math.sin(v), cv = Math.cos(v), rib = ribs ? 1 - dpt * (1 - Math.pow(Math.abs(Math.cos(a * ribs / 2)), 0.5)) * sv : 1;
      const lx = sgn * aT * 0.62 * cv, ly = (ah - base) / 2 * sv * Math.cos(a) * rib, lz = (D / 2 + 0.03) * sv * Math.sin(a) * rib; return map([x + lx, base + (ah - base) / 2 + ly, lz]);
    }, { closed: true, part: FP.fabric, shade: 0.5, crease: 1.2, out: map([x, ah / 2, 0]) });
  }
  // ---- throw cushions: small leaning pillows on the seat in front of the back
  for (let k = 0; k < p.cushions; k++) {
    const t = (k + 0.5 + (rng() - 0.5) * 0.3) / Math.max(1, p.cushions), x = -L / 2 * 0.86 + t * L * 0.86 + (rng() - 0.5) * 0.06, sz = 0.36 + 0.08 * rng(), tilt = -0.42 + 0.14 * (rng() - 0.5), yaw = (rng() - 0.5) * 0.7, y = seatTop + sz * 0.46, zc = -D / 2 + backT + sz * 0.16;
    pillow(b, { c: [0, 0, 0], r: [sz * 0.5, sz * 0.5, 0.065], e1: 0.5, e2: 0.6, seg: Math.max(12, K.seg >> 1), rings: Math.max(6, K.rings >> 1), part: k % 2 ? FP.fabric : FP.fabric2, shade: 0.5, crease: 0.9,
      map: (q) => { let [px, py, pz] = [q[0], q[1], q[2]]; const c1 = Math.cos(yaw), s1 = Math.sin(yaw); [px, pz] = [px * c1 + pz * s1, -px * s1 + pz * c1]; const c2 = Math.cos(tilt), s2 = Math.sin(tilt); [py, pz] = [py * c2 - pz * s2, py * s2 + pz * c2]; return map([px + x, py + y, pz + zc]); } });
  }
  b.socket('seat', [0, seatTop, 0]).socket('front', [0, 0, D / 2]);
  return b.finish();
}

export const PRESETS = {
  'curvy modular': {},
  'straight three-seater': { seats: 3, arc: 0, arms: 'bolster', ribs: 2, ribDepth: 0.3, cushions: 2, puff: 0.7, colorFabric: '#8d9a8a' },
  'round lounge': { seats: 5, seatW: 0.8, arc: 140, depth: 1.1, backH: 0.5, armSize: 0.4, cushions: 4, colorFabric: '#d6a9b4', colorAccent: '#f1e6d6' },
  'armless blush': { seats: 4, arc: 40, arms: 'none', ribs: 2, ribDepth: 0.35, backH: 0.38, cushions: 2, colorFabric: '#d7b3a8', colorAccent: '#efe3d2' },
  'compact two-seater': { seats: 2, seatW: 0.78, arc: 20, arms: 'bolster', ribs: 3, cushions: 2, depth: 0.92, colorFabric: '#c9b79c' },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, PRESETS, defaults, validate, variant, preset, materials, shape };
