// hedge.js: a laid hedgerow along a line, and bramble patches, on the same engine as the trees (trees.js).
//   createHedge(line, { THREE, TSL, renderer?, colours, seed, knobs, height, width, laid, mix, chunk })
//     line: [[x, z], ...] in metres. Returns the same object as createTree.
//   createBramble({ THREE, TSL, renderer?, colours, x, z, radius, height, seed, knobs })
// A laid hedge: every 40–50 cm a stem (pleacher) was cut near the ground and bent over along the line; new shoots
// grow straight up from it. Here the pleachers are trunks lying at 25–40° along the line, and space colonisation
// fills a hedge-shaped envelope from them, with a ragged top and real gaps.
import { SPECIES } from './tree-species.js';
import { createWorld, rng, vnoise3, compass } from './trees.js';
import { knobDefaults } from './tree-presets.js';

const F = { TRUNK: 1, GROW: 2 };
const lerp = (a, b, t) => a + (b - a) * t;
const deep = (base, over) => { const o = { ...base }; for (const k in over) o[k] = (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k])) ? { ...base[k], ...over[k] } : over[k]; return o; };

// hedge members: mostly hawthorn, with hazel and field maple, as in an old English hedge
const hedgeSpecies = (name, H) => deep(SPECIES[name], {
  crown: { attractors: 520, lobes: 0, clump: 0.3, shell: 0.55, holes: 0.3, holeScale: 0.16 / H },
  trunk: { radius: 0.024, leader: 0, stems: 1, flare: 0, lumps: 0.15, twist: 0, lean: 0, sweep: 0 },
  grow: { step: 0.036, influence: 7, kill: 1.6, tropism: 0.28, gnarl: 0.5, maxIter: 70 },
  twig: { ...SPECIES[name].twig, splits: 2, length: 0.14 },
  cards: { ...SPECIES[name].cards, size: SPECIES[name].cards.size * 0.8, perTwig: 4 },
});

function polylineLength(line) { let L = 0; for (let i = 1; i < line.length; i++) L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); return L; }
function pointAt(line, s) { /* position and unit tangent at arc length s */
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l || i === line.length - 1) { const t = Math.min(1, Math.max(0, s / l)); return { p: [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; }
    s -= l;
  }
}
function nearestOn(line, x, z) { /* distance to the line, arc length and the tangent there */
  let best = { d: 1e9, s: 0, t: [1, 0], q: [x, z] }, acc = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)), qx = a[0] + dx * t, qz = a[1] + dz * t, d = Math.hypot(x - qx, z - qz);
    if (d < best.d) best = { d, s: acc + t * l, t: [dx / l, dz / l], q: [qx, qz] };
    acc += l;
  }
  return best;
}

export function hedgeChunk({ line, s0, s1, height, width, laid, mixWeights, seed, K: K0, sprays = 0.6, barkCut = 0.006 }) {
  // a hedge is seen as a wall of leaves, never one spray at a time: fewer, larger, flat sprays cover the same area, and
  // twigs under barkCut (hidden in the leaves) get no bark tube; bark was most of v1's 528k triangles for 33 m
  const K = { ...K0, leafDensity: K0.leafDensity * sprays, leafSize: K0.leafSize / Math.sqrt(sprays), leafCup: 0 };
  const r = rng(seed), H = height, roots = [];
  const sub = []; for (let s = s0; s <= s1 + 1e-6; s += Math.min(1, s1 - s0)) sub.push(pointAt(line, Math.min(s, s1)).p);
  if (sub.length < 2) sub.push(pointAt(line, s1).p);
  // envelope: a rounded hedge section that wanders in height and width, with gaps
  const env = {
    y0: 0.05, y1: H * 1.25, attractorScale: (s1 - s0),
    s(x, y, z) {
      const n = nearestOn(sub, x, z), along = s0 + n.s;
      const top = H * (0.85 + 0.3 * vnoise3(along * 0.45, 0, 0, seed) + 0.12 * vnoise3(along * 1.7, 3, 0, seed));
      const t = y / top; if (t <= 0.02 || t >= 1) return 9;
      const half = width * 0.5 * (0.8 + 0.4 * vnoise3(along * 0.6, t * 2, 5, seed)) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.62))), 0.45);
      return n.d / Math.max(half, 0.02);
    },
    axis(y) { return sub[0]; },
    box: [Math.min(...sub.map(p => p[0])) - width, 0, Math.min(...sub.map(p => p[1])) - width, Math.max(...sub.map(p => p[0])) + width, H * 1.3, Math.max(...sub.map(p => p[1])) + width],
  };
  const pick = () => { const u = r(); let a = 0; for (const [n, w] of mixWeights) { a += w; if (u < a) return n; } return mixWeights[0][0]; };
  const stems = [];
  for (let s = s0 + 0.2 * r(); s < s1; s += 0.38 + 0.18 * r()) stems.push(s);
  for (const s of stems) {
    const name = pick(), sp = hedgeSpecies(name, H), at = pointAt(line, s);
    roots.push({ species: name, sp, x: at.p[0], z: at.p[1], H, seed: seed * 31 + roots.length, K, lean: [0, 0], bowDir: [1, 0], env, s, t: at.t });
  }
  // pleachers: laid along the line at 25–40°, a few left standing upright
  const trunks = (G, desc, rnd) => {
    desc.roots.forEach((R, ri) => {
      const upright = rnd() > laid * 0.85, side = (rnd() - 0.5) * 0.5;
      const elev = upright ? 1.35 + rnd() * 0.2 : 0.42 + rnd() * 0.28, len = upright ? H * (0.5 + 0.3 * rnd()) : 1.4 + 1.1 * rnd();
      let d = [R.t[0] * Math.cos(elev) + -R.t[1] * side, Math.sin(elev), R.t[1] * Math.cos(elev) + R.t[0] * side];
      const l = Math.hypot(...d); d = d.map(v => v / l);
      let p = [R.x, -0.15, R.z], par = G.add(p[0], p[1], p[2], -1, F.TRUNK, ri);
      const n = Math.ceil(len / 0.12);
      for (let k = 1; k <= n; k++) {
        d = [d[0] + (rnd() - 0.5) * 0.12, d[1] + (rnd() - 0.5) * 0.08 - (upright ? 0 : 0.012), d[2] + (rnd() - 0.5) * 0.12];
        const m = Math.hypot(...d); d = d.map(v => v / m);
        p = [p[0] + d[0] * len / n, p[1] + d[1] * len / n, p[2] + d[2] * len / n];
        par = G.add(p[0], p[1], p[2], par, F.TRUNK | (k > 2 ? F.GROW : 0), ri);
      }
    });
  };
  const outward = (p) => { const n = nearestOn(sub, p[0], p[2]); const ox = (p[0] - n.q[0]) / (n.d || 1), oz = (p[2] - n.q[1]) / (n.d || 1); const up = Math.max(0, p[1] / H - 0.55) * 1.6; const l = Math.hypot(ox, up, oz) || 1; return [ox / l, up / l, oz / l]; };
  return { key: `hedge|${seed}|${s0.toFixed(2)}|${H}|${width}`, roots, K, seed, H, trunks, outward, barkCut };
}

// sprays: the share of leaf sprays kept (each grown larger to cover the same area); barkCut (m): no bark on thinner twigs.
// sprays 1, barkCut 0 = v1
export function createHedge(line, { THREE, TSL, renderer = null, colours, seed = 1, knobs = {}, height = 2.1, width = 1.6, laid = 1, mix = [['hawthorn', 0.7], ['hazel', 0.2], ['maple', 0.1]], chunk = 6, impostorRes = 1024, sprays = 0.6, barkCut = 0.006, ground = null, where = null } = {}) {
  const L = polylineLength(line), n = Math.max(1, Math.round(L / (ground ? Math.min(chunk, 3) : chunk))), items = [];
  for (let c = 0; c < n; c++) {
    const s0 = L * c / n, s1 = L * (c + 1) / n;
    const mid = pointAt(line, (s0 + s1) / 2).p; if (where && !where(mid[0], mid[1])) continue;   /* a chunk stands on the ground under its middle, and only where painted */
    items.push({ x: 0, y: ground ? ground(mid[0], mid[1]) : 0, z: 0, gx: mid[0], gz: mid[1], yaw: 0, scale: 1, phase: c * 1.7, make: K => hedgeChunk({ line, s0, s1, height, width, laid, mixWeights: mix, seed: seed * 100 + c, K, sprays, barkCut }) });
  }
  const knobsH = { fineTwigs: 1, broken: 0.05, deadWood: 0.1, ...knobs };
  return createWorld({ THREE, TSL, renderer, colours, knobs: knobsH, items, impostorRes });
}

// bramble: arching canes that root again where they touch the ground, with leafy side shoots
const brambleSpecies = deep(SPECIES.hazel, {
  label: 'Bramble', leaf: 'bramble', gloss: 0.25,
  trunk: { radius: 0.02, stems: 16, flare: 0, lumps: 0, twist: 0, lean: 0, sweep: 0 },
  twig: { splits: 1, length: 0.1, angle: 0.6, radius: 0.0025 },
  cards: { size: 0.22, perTwig: 6, droop: 0.35, up: 0.4, cross: false },
  bark: { furrow: 0.05, plates: 0.6, scale: 0.05, upper: 2 },
  tint: { leaf: [0.92, 0.98, 0.9], bark: [1.15, 0.8, 0.85] },
});
export function createBramble({ THREE, TSL, renderer = null, colours, x = 0, z = 0, radius = 1.6, height = 1.1, seed = 1, knobs = {}, impostorRes = 1024, ground = null }) {
  const make = K => {
    const H = height, canes = 18 + Math.round(radius * 5);
    const env = { y0: 0, y1: H, axis: () => [x, z], s: () => 0.5, box: [x - radius * 1.4, 0, z - radius * 1.4, x + radius * 1.4, H * 1.3, z + radius * 1.4] };
    const sp = deep(brambleSpecies, { trunk: { stems: canes } });
    const roots = [{ species: 'bramble', sp, x, z, H, seed, K, lean: [0, 0], bowDir: [1, 0], env }];
    const trunks = (G, desc, rnd) => {
      for (let c = 0; c < canes; c++) {
        // first-year canes arch up and over and root again at their tips; older ones lean, sprawl and cross
        const a = rnd() * Math.PI * 2, b0 = rnd() * radius * 0.35, reach = radius * (0.45 + 0.8 * rnd()), top = H * (0.45 + 0.7 * rnd());
        const bx = x + Math.cos(a) * b0, bz = z + Math.sin(a) * b0, steps = 20, wob = (rnd() - 0.5) * 1.4, lift = 0.6 + 0.6 * rnd();
        let par = G.add(bx, -0.05, bz, -1, F.TRUNK, 0);
        for (let k = 1; k <= steps; k++) {
          const u = k / steps, aa = a + wob * u * u;
          const px = bx + Math.cos(aa) * reach * u, pz = bz + Math.sin(aa) * reach * u;
          const py = top * Math.sin(Math.PI * Math.pow(u, lift)) * (1 - 0.2 * u) + 0.02 + (rnd() - 0.5) * 0.03;
          par = G.add(px, py, pz, par, F.GROW, 0);
          if (k > 2 && k < steps && rnd() < 0.85) {
            // a leafy side shoot
            let q = [px, py, pz], d = [Math.cos(aa + (rnd() - 0.5) * 2.6) * 0.6, 0.35 + rnd() * 0.5, Math.sin(aa + (rnd() - 0.5) * 2.6) * 0.6], sp2 = par;
            for (let j = 0; j < 3; j++) { q = [q[0] + d[0] * 0.1, q[1] + d[1] * 0.1, q[2] + d[2] * 0.1]; sp2 = G.add(q[0], q[1], q[2], sp2, F.GROW, 0); d[1] -= 0.18; }
          }
        }
      }
    };
    const outward = p => { const dx = p[0] - x, dz = p[2] - z, l = Math.hypot(dx, p[1] * 0.8, dz) || 1; return [dx / l, p[1] * 0.8 / l + 0.3, dz / l]; };
    return { key: `bramble|${seed}|${radius}|${height}`, roots, K, seed, H, trunks, outward, noColonise: true };
  };
  return createWorld({ THREE, TSL, renderer, colours, knobs: { broken: 0, deadWood: 0.05, ...knobs }, items: [{ x: 0, y: ground ? ground(x, z) : 0, z: 0, gx: x, gz: z, yaw: 0, scale: 1, phase: 0.3, make }], impostorRes });
}
