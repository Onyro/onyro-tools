// palms.js: palms on the trees engine. A palm doesn't branch: a ringed stem (curved, leaning, swollen at the base,
// raised on stilt roots or wearing old frond bases) and a crown of fronds built as blades (trees.js `buildBlades`):
// pinnate fronds for coconut, oil palm, stilt palm and rattan, fan leaves for the understory fan palm.
// Young fronds stand up in the middle, older ones arch out and droop, dead ones hang brown against the stem.
import { SPECIES } from './jungle-species.js';
import { BLADE } from './trees.js';
import { livedStem } from '../lived.js';

export const F = { TRUNK: 1, GROW: 2 };
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const GOLDEN = 2.39996;

// a root record for plants that don't colonise: the engine still reads its species, height, knobs and envelope
export function plainRoot(species, { x = 0, z = 0, H, seed = 1, K }) {
  const sp = SPECIES[species]; if (!sp) throw new Error(`unknown species ${species}`);
  H = H ?? sp.height;
  const env = { y0: 0, y1: H, s: () => 0.6, axis: () => [x, z], box: [x - H, 0, z - H, x + H, H * 1.2, z + H] };
  return { species, sp, x, z, H, seed, K, lean: [0, 0], bowDir: [1, 0], env };
}

// a chain of nodes along points, all with a fixed radius (palm stems, roots, canes don't follow the pipe model)
export function chain(G, pts, parent, flag, root, r0, r1 = r0) {
  G.fixR ??= [];
  let p = parent;
  pts.forEach((q, k) => { p = G.add(q[0], q[1], q[2], p, flag, root); G.fixR[p] = r0 + (r1 - r0) * k / Math.max(1, pts.length - 1); });
  return p;
}

// one frond (or fan leaf) leaving the crown at azimuth a; age 0 = the newest, upright spear, 1 = the oldest; dead = hanging
export function frond(P, { base, a, age, dead, node, rnd, scale = 1 }) {
  const elev = dead ? -1.25 + 0.2 * rnd() : (P.rise ?? 0.6) * 1.35 * (1 - age) - 0.3 * age + (rnd() - 0.5) * 0.15;
  const dir = norm([Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev)]);
  const side = norm([-Math.sin(a), 0, Math.cos(a)]), face = norm([side[1] * dir[2] - side[2] * dir[1], side[2] * dir[0] - side[0] * dir[2], side[0] * dir[1] - side[1] * dir[0]]);
  const len = P.frondLen * scale * (dead ? 0.85 : 0.72 + 0.32 * Math.sin(Math.PI * Math.min(1, 0.25 + age))) * (0.9 + 0.2 * rnd());
  return {
    base, dir, face: face[1] < 0 ? face.map(v => -v) : face, length: len, width: P.frondWidth * scale * (dead ? 0.5 : 1) * (0.9 + 0.2 * rnd()), node,
    type: P.fan ? BLADE.fan : BLADE.pinnate, profile: P.fan ? 'fan' : 'frond', petiole: P.petiole ?? 0.16,
    count: P.leaflets, droop: dead ? 0.3 : P.droop * (0.5 + 0.8 * age) * (0.85 + 0.3 * rnd()), fold: dead ? 1.1 : P.fold * (0.8 + 0.4 * rnd()),
    curl: P.fan ? 0.3 : 0.15, twist: (rnd() - 0.5) * 0.5, rows: P.fan ? 10 : 18, cols: P.fan ? 4 : 3,
    damage: dead ? 1 : (0.12 + 0.3 * age * rnd()) * (0.4 + 1.7 * (P.tatter ?? 0.35)), rnd: rnd(),
  };
}

export function describePalm({ species, seed = 1, height, K, x = 0, z = 0 }) {
  const R = plainRoot(species, { x, z, H: height, seed, K }), sp = R.sp, P = sp.palm, H = R.H;
  let crownNode = -1, crownPos = null;
  const caneTops = [];
  const trunks = (G, desc, rnd) => {
    if (P.canes) {
      // rattan: a few thin canes arching up and over, fronds all along them, whips at the tips
      for (let c = 0; c < P.canes; c++) {
        const a = rnd() * Math.PI * 2, reach = H * (0.35 + 0.4 * rnd()), top = H * (0.55 + 0.45 * rnd()), pts = [];
        for (let k = 0; k <= 24; k++) { const u = k / 24; pts.push([x + Math.cos(a) * reach * u * u, top * Math.sin(Math.PI * 0.5 * Math.min(1, u * 1.25)) - (u > 0.8 ? (u - 0.8) * top * 0.6 : 0), z + Math.sin(a) * reach * u * u]); }
        const first = G.n; chain(G, pts, -1, F.TRUNK, 0, P.radius * 1.2, P.radius * 0.6);
        caneTops.push({ from: first, to: G.n - 1 });
      }
      return;
    }
    // the stem: a lean that straightens towards the crown (coconut), a swollen bole, and stilt roots or frond bases
    const LV = livedStem(K, species, seed), az0 = rnd() * Math.PI * 2, az = LV ? LV.az : az0, leanK = P.lean + (LV?.lean ?? 0);   /* a palm with a history leans down the wind */
    const ld = [Math.cos(az), Math.sin(az)], n = 26, stilt = P.stilts ? 1.2 + 0.4 * rnd() : 0;
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, off = H * leanK * (2 * t - t * t) + H * P.curve * 0.15 * Math.sin(Math.PI * t);
      pts.push([x + ld[0] * off, stilt + (H - stilt) * t * (1 - 0.5 * leanK * leanK) - (k ? 0 : 0.3), z + ld[1] * off]);
    }
    G.fixR ??= [];
    let par = -1;
    pts.forEach((q, k) => { const t = k / n; par = G.add(q[0], q[1], q[2], par, F.TRUNK, 0); G.fixR[par] = P.radius * (1 + P.bole * Math.pow(1 - t, 4)) * (1 - 0.18 * t); });
    crownNode = par; crownPos = pts[n];
    const base = crownNode - n;
    if (P.stilts) for (let s = 0; s < P.stilts; s++) {
      // stilt roots: from the raised stem base down and out to the ground, in a cone
      const a = s / P.stilts * Math.PI * 2 + rnd() * 0.5, h0 = stilt * (0.3 + 0.7 * rnd()), out = 0.5 + 0.7 * rnd(), rp = [];
      for (let k = 1; k <= 8; k++) { const u = k / 8; rp.push([x + Math.cos(a) * (P.radius + out * u), h0 * (1 - u) - 0.15 * u, z + Math.sin(a) * (P.radius + out * u)]); }
      chain(G, rp, base, F.TRUNK, 0, 0.035, 0.028);
    }
    if (P.bases) for (let b = 0; b < P.bases; b++) {
      // old frond bases spiralling up the stem (oil palm)
      const t = 0.12 + 0.8 * b / P.bases, k = Math.round(t * n), a = b * GOLDEN, q = pts[k], r = G.fixR[base + k];
      const o = [Math.cos(a), Math.sin(a)];
      chain(G, [[q[0] + o[0] * r * 1.1, q[1] + 0.05, q[2] + o[1] * r * 1.1], [q[0] + o[0] * (r + 0.28), q[1] + 0.32, q[2] + o[1] * (r + 0.28)]], base + k, F.TRUNK, 0, 0.07, 0.04);
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [];
    if (P.canes) {
      for (const c of caneTops) for (let f = 0; f < P.fronds; f++) {
        const i = c.from + 4 + Math.floor((c.to - c.from - 5) * f / P.fronds), a = rnd() * Math.PI * 2;
        out.push(frond({ ...P, tatter: desc.K.tatter }, { base: G.p(i), a, age: 0.4 + 0.4 * rnd(), dead: rnd() < 0.08, node: i, rnd, scale: 0.8 + 0.3 * rnd() }));
      }
      return out;
    }
    const a0 = rnd() * 6.283;
    for (let f = 0; f < P.fronds; f++) {
      const age = f / P.fronds, a = a0 + f * GOLDEN;
      out.push(frond({ ...P, tatter: desc.K.tatter }, { base: [crownPos[0], crownPos[1] - age * 0.35 * (P.frondLen / 5), crownPos[2]], a, age, dead: false, node: crownNode, rnd }));
    }
    for (let d = 0; d < P.dead; d++) out.push(frond({ ...P, tatter: desc.K.tatter }, { base: [crownPos[0], crownPos[1] - 0.45, crownPos[2]], a: rnd() * 6.283, age: 1, dead: true, node: crownNode, rnd }));
    return out;
  };
  return { key: `palm|${species}|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades };
}
