// canopy-trees.js: ten canopy and emergent trees of the rainforest as members of the grove engine (the same grower, bark, crowns on meshlets, cards and far card as the kapok), and the three tree parts they needed that the engine did not have: prop roots (banyan) pillar roots dropped from the big limbs to the ground, thick where they took root, and a curtain of thin hanging roots bee nests (tualang) half-moon combs hanging under the high limbs; their bark vertices take the nest colour (trees.js solidBarkGeometry, desc.nests) a crown in bloom (tulip tree, copaia, teak, breadfruit's fruit) a share of the leaves in the flower colour (trees.js colours and fillCrownColours, U.bloom; groveColours bloom) Each record is data on the jungle's broadleaf (jungle-species.js); sizes as in tree-species.js (H relative, (m) metres). describeCanopy grows one; jungle.js describePlant sends the records with props or nests here. References:
import { SPECIES, tree, broadleaf } from './jungle-species.js';
import { describeTree } from './trees.js';
import { F } from './palms.js';

export const CANOPY = {
  banyan: tree(broadleaf, {
    label: 'Banyan', group: 'canopy', region: 'borneo', height: 24, leaf: 'fig', gloss: 0.7,
    crown: { base: 0.28, width: 0.78, peak: 0.42, round: 0.5, irregular: 0.38, shell: 0.72, lobes: 18, lobeSize: 0.08, clump: 0.75, holes: 0.3, holeScale: 0.06, attractors: 2500 },
    trunk: { radius: 0.045, leader: 0.12, leaders: 4, splitAt: 0.16, leaderAngle: 0.85, lean: 0.01, sweep: 0.02, flare: 0.45, flareLobes: 7, lumps: 0.22, buttress: null },
    grow: { step: 0.022, influence: 7, kill: 1.6, tropism: -0.32, gnarl: 0.4, maxIter: 190 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.55, perTwig: 8, droop: 0.2, up: 0.5 },
    bark: { scale: 0.35, furrow: 0.12, plates: 0.2, upper: 2 },
    tint: { leaf: [0.9, 0.98, 0.9], bark: [1.2, 1.17, 1.1] },
    props: { pillars: 16, hanging: 30, reach: 0.18, thick: 0.16 },
    barkColour: '#a59d8f',
  }),
  brazilnut: tree(broadleaf, {
    label: 'Brazil nut', group: 'emergent', region: 'amazon', height: 50, leaf: 'driptip', gloss: 0.45,
    crown: { base: 0.7, width: 0.3, peak: 0.55, round: 0.34, irregular: 0.32, shell: 0.72, lobes: 12, lobeSize: 0.06, clump: 0.8, holes: 0.3, holeScale: 0.05, attractors: 2600 },
    trunk: { radius: 0.024, leader: 0.18, lean: 0.006, sweep: 0.01, flare: 0, lumps: 0.04, buttress: { height: 0.05, count: 4, reach: 1.8 } },
    grow: { step: 0.018, influence: 7, kill: 1.6, tropism: -0.12, gnarl: 0.3, maxIter: 200 },
    twig: { splits: 2, length: 0.34, angle: 0.55, radius: 0.006 },
    cards: { size: 0.55, perTwig: 10, droop: 0.2, up: 0.5 },
    bark: { scale: 0.4, furrow: 0.62, plates: 0.3, upper: 2 },
    tint: { leaf: [0.95, 1.0, 0.92], bark: [1.0, 0.95, 0.88] },
  }),
  tualang: tree(broadleaf, {
    label: 'Tualang', group: 'emergent', region: 'borneo', height: 68, leaf: 'ash', gloss: 0.35, crownLeaf: 'ash',
    crown: { base: 0.68, width: 0.3, peak: 0.5, round: 0.45, irregular: 0.42, shell: 0.75, lobes: 14, lobeSize: 0.05, clump: 0.85, holes: 0.36, holeScale: 0.045, attractors: 2800 },
    trunk: { radius: 0.02, leader: 0.2, lean: 0.005, sweep: 0.01, flare: 0, lumps: 0.02, buttress: { height: 0.075, count: 6, reach: 4.2 } },
    grow: { step: 0.017, influence: 7, kill: 1.6, tropism: -0.05, gnarl: 0.28, maxIter: 210 },
    twig: { splits: 2, length: 0.32, angle: 0.55, radius: 0.006 },
    cards: { size: 0.5, perTwig: 10, droop: 0.2, up: 0.5 },
    bark: { scale: 0.6, furrow: 0.04, plates: 0.08, upper: 2 },
    tint: { leaf: [1.0, 1.04, 0.95], bark: [1.12, 1.12, 1.1] },
    nests: { count: 8, len: 1.0, r: 0.3, colour: '#3b2614' },
    barkColour: '#d9d5ca',   /* the silver-white bole (groveColours: in place of the palette's bark) */
  }),
  mahogany: tree(broadleaf, {
    label: 'Big-leaf mahogany', group: 'canopy', region: 'amazon', height: 36, leaf: 'ash', gloss: 0.55, crownLeaf: 'ash',
    crown: { base: 0.42, width: 0.46, peak: 0.55, round: 0.78, irregular: 0.3, shell: 0.7, lobes: 13, lobeSize: 0.08, clump: 0.8, holes: 0.2, holeScale: 0.06, attractors: 3000 },
    trunk: { radius: 0.03, leader: 0.22, lean: 0.015, sweep: 0.03, flare: 0, lumps: 0.06, buttress: { height: 0.06, count: 5, reach: 2.2 } },
    grow: { step: 0.022, tropism: 0.04, gnarl: 0.32, maxIter: 185 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.5, perTwig: 12, droop: 0.25, up: 0.45 },
    bark: { scale: 0.22, furrow: 0.75, plates: 0.6, upper: 2 },
    tint: { leaf: [0.86, 0.94, 0.84], bark: [1.0, 1.0, 1.0] },
    barkColour: '#6e4a36',   /* reddish-brown furrowed */
  }),
  teak: tree(broadleaf, {
    label: 'Teak', group: 'canopy', region: 'borneo', height: 30, leaf: 'fig', gloss: 0.2, crownLeaf: 'loquat',
    crown: { base: 0.5, width: 0.36, peak: 0.6, round: 0.8, irregular: 0.35, shell: 0.75, lobes: 9, lobeSize: 0.1, clump: 0.6, holes: 0.34, holeScale: 0.08, attractors: 1700 },
    trunk: { radius: 0.024, leader: 0.35, lean: 0.02, sweep: 0.03, flare: 0.55, flareLobes: 6, lumps: 0.05, buttress: null },
    grow: { step: 0.026, influence: 7, kill: 1.7, tropism: 0.12, gnarl: 0.24, maxIter: 160 },
    twig: { splits: 1, length: 0.36, angle: 0.5, radius: 0.008 },
    cards: { size: 0.85, perTwig: 6, droop: 0.3, up: 0.5 },
    bark: { scale: 0.18, furrow: 0.85, plates: 0.12, upper: 2 },
    tint: { leaf: [1.0, 1.0, 0.86], bark: [1.15, 1.08, 1.0] },
    bloom: { share: 0.14, colour: '#ece6d2' },
  }),
  rubber: tree(broadleaf, {
    label: 'Rubber tree', group: 'canopy', region: 'amazon', height: 25, leaf: 'kapok', gloss: 0.5, crownLeaf: 'bramble',
    crown: { base: 0.48, width: 0.3, peak: 0.62, round: 0.7, irregular: 0.45, shell: 0.8, lobes: 8, lobeSize: 0.09, clump: 0.7, holes: 0.46, holeScale: 0.08, attractors: 1150 },
    trunk: { radius: 0.019, leader: 0.4, lean: 0.03, sweep: 0.05, flare: 0.2, lumps: 0.03, buttress: null },
    grow: { step: 0.026, influence: 7, kill: 1.7, tropism: 0.3, gnarl: 0.3, maxIter: 160 },
    twig: { splits: 2, length: 0.3, angle: 0.5, radius: 0.005 },
    cards: { size: 0.66, perTwig: 4, droop: 0.35, up: 0.45 },   /* kept under ~420 k crown triangles in the playground: the meshlet pool overflows between ~480 k and the cap */
    bark: { scale: 0.3, furrow: 0.1, plates: 0.15, upper: 2, rings: 0.35, ringFreq: 1.2 },
    tint: { leaf: [0.92, 1.0, 0.9], bark: [1.0, 1.0, 1.0] },
    barkColour: '#9c968a',
  }),
  balsa: tree(broadleaf, {
    label: 'Balsa', group: 'canopy', region: 'amazon', height: 24, leaf: 'maple', gloss: 0.2, crownLeaf: 'plane',
    crown: { base: 0.55, width: 0.32, peak: 0.6, round: 0.5, irregular: 0.45, shell: 0.85, lobes: 7, lobeSize: 0.09, clump: 0.6, holes: 0.45, holeScale: 0.09, attractors: 700 },
    trunk: { radius: 0.022, leader: 0.4, lean: 0.03, sweep: 0.04, flare: 0.3, lumps: 0.02, buttress: null },
    grow: { step: 0.032, influence: 8, kill: 2, tropism: 0.35, gnarl: 0.16, maxIter: 110 },
    twig: { splits: 0, length: 0.3, angle: 0.5, radius: 0.011 },
    cards: { size: 1.05, perTwig: 5, droop: 0.4, up: 0.6 },
    bark: { scale: 0.3, furrow: 0.04, plates: 0.08, upper: 2, rings: 0.3, ringFreq: 1.4 },
    tint: { leaf: [0.95, 1.03, 0.92], bark: [1.08, 1.08, 1.06] },
    barkColour: '#c9c4b6',
  }),
  tulip: tree(broadleaf, {
    label: 'African tulip tree', group: 'canopy', region: 'both', height: 20, leaf: 'ash', gloss: 0.55, crownLeaf: 'ash',
    crown: { base: 0.36, width: 0.42, peak: 0.55, round: 0.8, irregular: 0.3, shell: 0.72, lobes: 11, lobeSize: 0.1, clump: 0.75, holes: 0.22, holeScale: 0.07, attractors: 2400 },
    trunk: { radius: 0.026, leader: 0.25, lean: 0.03, sweep: 0.04, flare: 0.35, lumps: 0.06, buttress: { height: 0.05, count: 4, reach: 1.1 } },
    grow: { step: 0.024, tropism: 0.06, gnarl: 0.3, maxIter: 175 },
    twig: { splits: 2, length: 0.28, angle: 0.55, radius: 0.005 },
    cards: { size: 0.48, perTwig: 12, droop: 0.2, up: 0.55 },
    bark: { scale: 0.25, furrow: 0.25, plates: 0.3, upper: 2 },
    tint: { leaf: [0.82, 0.92, 0.8], bark: [1.12, 1.1, 1.06] },
    bloom: { share: 0.2, colour: '#f2661c' },
  }),
  copaia: tree(broadleaf, {
    label: 'Rainforest jacaranda (copaia)', group: 'canopy', region: 'amazon', height: 32, leaf: 'ash', gloss: 0.35, crownLeaf: 'jacaranda',
    crown: { base: 0.62, width: 0.3, peak: 0.55, round: 0.55, irregular: 0.38, shell: 0.78, lobes: 9, lobeSize: 0.08, clump: 0.7, holes: 0.32, holeScale: 0.07, attractors: 1700 },
    trunk: { radius: 0.018, leader: 0.3, lean: 0.01, sweep: 0.02, flare: 0.2, lumps: 0.02, buttress: { height: 0.04, count: 3, reach: 1.0 } },
    grow: { step: 0.024, influence: 7, kill: 1.7, tropism: 0.15, gnarl: 0.24, maxIter: 170 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.55, perTwig: 9, droop: 0.25, up: 0.55 },
    bark: { scale: 0.3, furrow: 0.15, plates: 0.2, upper: 2 },
    tint: { leaf: [0.95, 1.02, 0.92], bark: [1.05, 1.04, 1.0] },
    barkColour: '#b3ab9b',
    bloom: { share: 0.42, colour: '#8f6ad8' },
  }),
  breadfruit: tree(broadleaf, {
    label: 'Breadfruit', group: 'canopy', region: 'both', height: 18, leaf: 'fig', gloss: 0.65, crownLeaf: 'plane',
    crown: { base: 0.26, width: 0.46, peak: 0.5, round: 0.85, irregular: 0.3, shell: 0.75, lobes: 10, lobeSize: 0.11, clump: 0.7, holes: 0.24, holeScale: 0.08, attractors: 1900 },
    trunk: { radius: 0.03, leader: 0.3, lean: 0.03, sweep: 0.04, flare: 0.4, lumps: 0.08, buttress: null },
    grow: { step: 0.026, tropism: 0.05, gnarl: 0.3, maxIter: 160 },
    twig: { splits: 1, length: 0.32, angle: 0.55, radius: 0.008 },
    cards: { size: 0.8, perTwig: 6, droop: 0.25, up: 0.5 },
    bark: { scale: 0.25, furrow: 0.2, plates: 0.3, upper: 2 },
    tint: { leaf: [0.92, 1.02, 0.86], bark: [1.15, 1.12, 1.06] },
    bloom: { share: 0.06, colour: '#b8c84e' },
  }),
};
Object.assign(SPECIES, CANOPY);
export const CANOPY_ORDER = Object.keys(CANOPY);

/** how many nodes hang from each node (the limb's size before the pipe model has run) */
function subtree(G) { const n = G.n, c = new Uint32Array(n).fill(1); for (let i = n - 1; i >= 0; i--) { const p = G.parent[i]; if (p >= 0) c[p] += c[i]; } return c; }
/** a hanging chain of nodes with its own radius profile (fixR), returned as its node ids */
function hang(G, from, pts, radii) { G.fixR ??= []; const ids = []; let p = from; pts.forEach((q, k) => { p = G.add(q[0], q[1], q[2], p, F.TRUNK, G.root[from]); G.fixR[p] = radii[k]; ids.push(p); }); return ids; }

/** one canopy tree: the grove's describeTree, plus the prop roots and bee nests its record asks for */
export function describeCanopy({ species, seed = 1, height, K, x = 0, z = 0 }) {
  const d = describeTree({ species, seed, height, knobs: K, x, z }), sp = SPECIES[species], R = d.roots[0], H = R.H, age = K.age ?? 0.5, riders = new Set(), nestIds = [];
  const P = sp.props, N = sp.nests;
  d.afterGrow = (G, desc, rnd) => {
    const sub = subtree(G), big = sub.reduce((m, v, i) => (G.flag[i] & F.TRUNK ? m : Math.max(m, v)), 1);
    const limb = (i) => !(G.flag[i] & F.TRUNK) && G.parent[i] >= 0;
    if (P) {
      /* PILLAR ROOTS: from limbs carrying a share of the crown, out past the trunk's reach, down to the ground; thin where they leave the limb, thick where they rooted (old trees more and thicker) */
      const want = Math.round(P.pillars * (0.2 + 0.95 * age)), cand = [];
      for (let i = 0; i < G.n; i++) if (limb(i) && sub[i] > big * 0.025 && G.y[i] > H * 0.14 && G.y[i] < H * 0.5 && Math.hypot(G.x[i] - x, G.z[i] - z) > H * P.reach) cand.push(i);
      for (let k = 0, made = 0; k < cand.length * 3 && made < want && cand.length; k++) {
        const i = cand[Math.floor(rnd() * cand.length)]; if ((G.kids[i].length > 3)) continue;
        const y0 = G.y[i], n = Math.max(6, Math.round(y0 / 1.4)), r1 = P.thick * (H / 24) * (0.45 + 0.8 * age) * (0.6 + 0.8 * rnd()), r0 = Math.min(r1 * 0.5, 0.09), pts = [], rad = [];   /* P.thick (m): a rooted pillar's radius at the ground on a 24 m tree */
        const wx = (rnd() - 0.5) * 0.4, wz = (rnd() - 0.5) * 0.4;
        for (let j = 1; j <= n; j++) { const t = j / n, e = Math.sin(Math.PI * t) * 0.25; pts.push([G.x[i] + wx * t + Math.sin(t * 5 + k) * e * 0.3, y0 - (y0 + 0.35) * t, G.z[i] + wz * t + Math.cos(t * 4 + k) * e * 0.3]); rad.push(r0 + (r1 - r0) * Math.pow(t, 0.6) * (1 + 0.5 * Math.max(0, t - 0.88) / 0.12)); }
        hang(G, i, pts, rad).forEach((id) => riders.add(id)); made++;
      }
      /* THE CURTAIN: thin aerial roots hanging part way down from the limbs, the newest not yet at the ground */
      const wantH = Math.round(P.hanging * (0.35 + 0.8 * age));
      for (let k = 0, made = 0; k < G.n && made < wantH; k++) {
        const i = Math.floor(rnd() * G.n); if (!limb(i) || G.y[i] < H * 0.2 || sub[i] < 6) continue;
        const len = G.y[i] * (0.25 + 0.6 * rnd()), n = Math.max(3, Math.round(len / 1.2)), pts = [], rad = [], rr = 0.008 + 0.01 * rnd();
        for (let j = 1; j <= n; j++) { pts.push([G.x[i] + (rnd() - 0.5) * 0.06, G.y[i] - len * j / n, G.z[i] + (rnd() - 0.5) * 0.06]); rad.push(rr * (1 - 0.4 * j / n)); }
        hang(G, i, pts, rad).forEach((id) => riders.add(id)); made++;
      }
    }
    if (N) {
      /* BEE NESTS: under near-level limbs high in the crown, a half-moon comb a metre long (the giant honeybee's): the chain's radius swells and closes */
      const want = Math.round(N.count * (0.25 + 0.9 * age)), cand = [];
      for (let i = 0; i < G.n; i++) { const p = G.parent[i]; if (!limb(i) || sub[i] < big * 0.02 || G.y[i] < R.env.y0 * 0.95) continue; const dy = G.y[i] - G.y[p], L = Math.hypot(G.x[i] - G.x[p], dy, G.z[i] - G.z[p]) || 1; if (Math.abs(dy) / L < 0.45) cand.push(i); }
      const prof = [0.12, 0.2, 0.55, 0.85, 1, 0.97, 0.85, 0.62, 0.3, 0.08];   /* a short stalk, then the comb swelling and closing gently */
      for (let k = 0, made = 0; k < cand.length * 2 && made < want && cand.length; k++) {
        const i = cand[Math.floor(rnd() * cand.length)]; if (nestIds.some((q) => Math.hypot(G.x[q.at] - G.x[i], G.y[q.at] - G.y[i], G.z[q.at] - G.z[i]) < 1.5)) continue;
        const L = N.len * (0.7 + 0.6 * rnd()), r = N.r * (0.75 + 0.5 * rnd()), pts = prof.map((_, j) => [G.x[i], G.y[i] - 0.25 - L * j / (prof.length - 1), G.z[i]]);
        const ids = hang(G, i, pts, prof.map((v) => Math.max(0.02, v * r))); ids.forEach((id) => riders.add(id)); nestIds.push({ at: i, ids, r, L }); made++;
      }
    }
  };
  d.post = (G) => {
    /* hanging roots and nests ride with the limb they hang from instead of swinging like twigs (as the strangler fig's aerial roots: climbers.js) */
    for (const k of riders) { let p = G.parent[k]; while (riders.has(p)) p = G.parent[p]; G.d1[k] = G.d1[p]; G.d2[k] = G.d2[p]; G.ph1[k] = G.ph1[p]; G.ph2[k] = G.ph2[p]; }
    if (nestIds.length) d.nests = nestIds.filter((q) => !(G.flag[q.at] & 32)).map((q) => [+G.x[q.at].toFixed(3), +(G.y[q.at] - 0.05).toFixed(3), +G.z[q.at].toFixed(3), +q.r.toFixed(3), +(q.L + 0.35).toFixed(3)]);   /* 32: F_GONE (a snapped limb took its nest) */
  };
  d.key = `${species}|${seed}|${H.toFixed(2)}`;
  return d;
}
