// canopy-b4.js: IN THE CANOPY, jungle batch B4. @part job: the canopy of the jungle on the grove engine: four canopy trees (durian, mango, samauma, tonka), three palms (acai, buriti, inaja), the hanging vines (woody liana loops, jade vine, passionflower, hoya), the epiphytes (staghorn fern, basket fern, hanging Rhipsalis cactus, air plants, an epiphyte limb kit) and the aerial root curtain. Trees are records like B2's (canopy-trees.js: bark, crown on meshlets, cards, far card; durian and mango hang their fruit as the tualang hangs its nests, desc.nests, one colour a species). Everything else is a member of the understorey engine (understorey.js: a record here plus a describe function) drawn as a SOLID CROWN on meshlets (desc.solidBlades, blade-crown.js: opaque, real back faces, colour in attributes, no cut-out, no world-position shade map). PIVOT: every member stands on y = 0. A HANGING member (vines, curtain, Rhipsalis, air plant festoons) is drawn from its lowest tip at 0 up to its anchor at the top, where a short limb stub holds it, so the carpet's hangs-on layer (carpet-layers.js L.hangs) puts the tip at the host's height and the member reads as hanging from the limb above; a SITTING epiphyte (staghorn, basket fern, limb kit) has its mount at 0. Every tube, root and stem is a chain of nodes (palms.js chain) the engine meshes with outward winding. B4_UNDER grove key -> record (merged into UNDER by understorey.js) B4_BY_KIND kind -> describe function B4_TREES id -> tree record (merged into canopy-trees.js CANOPY and the grove's SPECIES)
import { SPECIES, tree, broadleaf } from './jungle-species.js';
import { CANOPY } from './canopy-trees.js';
import { BLADE } from './trees.js';
import { chain, frond, F } from './palms.js';
import { GOLDEN, TAU, norm, clamp, plant, blade, rootOf } from './under-kit.js';

const bloom = (colour) => ({ share: 0, colour });
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- the four canopy trees (records as canopy-trees.js: sizes relative to the height H, (m) metres) */
export const B4_TREES = {
  durian: tree(broadleaf, {
    label: 'Durian', group: 'canopy', region: 'borneo', height: 34, leaf: 'driptip', gloss: 0.6, crownLeaf: 'loquat',   /* its card tile was 'loquat', not in LEAF_TILES (index -1, the second spray landed on the table's last tile: since the countryside, yew); the near crown keeps the loquat leaf */
    crown: { base: 0.42, width: 0.3, peak: 0.58, round: 0.42, irregular: 0.34, shell: 0.72, lobes: 10, lobeSize: 0.07, clump: 0.7, holes: 0.3, holeScale: 0.06, attractors: 1000 },
    trunk: { radius: 0.022, leader: 0.3, lean: 0.012, sweep: 0.02, flare: 0.15, lumps: 0.05, buttress: { height: 0.04, count: 3, reach: 1.4 } },
    grow: { step: 0.024, influence: 7, kill: 1.7, tropism: -0.04, gnarl: 0.3, maxIter: 170 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.7, perTwig: 5, droop: 0.4, up: 0.35 },
    bark: { scale: 0.3, furrow: 0.5, plates: 0.55, upper: 2 },
    tint: { leaf: [0.82, 0.94, 0.8], bark: [1.0, 0.94, 0.86] },
    barkColour: '#74604c',
    nests: { count: 14, len: 0.32, r: 0.13, colour: '#7d8a38' },   /* the spiny green fruit hanging on thick stalks under the big limbs */
  }),
  mango: tree(broadleaf, {
    label: 'Mango', group: 'canopy', region: 'both', height: 20, leaf: 'driptip', gloss: 0.7, crownLeaf: 'driptip',
    crown: { base: 0.16, width: 0.58, peak: 0.5, round: 0.92, irregular: 0.22, shell: 0.78, lobes: 12, lobeSize: 0.1, clump: 0.8, holes: 0.16, holeScale: 0.07, attractors: 900 },
    trunk: { radius: 0.034, leader: 0.18, leaders: 2, splitAt: 0.3, leaderAngle: 0.5, lean: 0.015, sweep: 0.03, flare: 0.35, lumps: 0.1, buttress: null },
    grow: { step: 0.024, influence: 7, kill: 1.7, tropism: 0.02, gnarl: 0.32, maxIter: 165 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.85, perTwig: 3, droop: 0.45, up: 0.3 },
    bark: { scale: 0.25, furrow: 0.5, plates: 0.45, upper: 2 },
    tint: { leaf: [0.78, 0.9, 0.74], bark: [0.92, 0.9, 0.86] },
    barkColour: '#5c5648',
    nests: { count: 22, len: 0.26, r: 0.07, colour: '#c97a2a' },   /* fruit on long stalks among the leaves, orange where ripe */
  }),
  samauma: tree(broadleaf, {
    label: 'Samauma (Sterculia)', group: 'canopy', region: 'amazon', height: 30, leaf: 'fig', gloss: 0.4, crownLeaf: 'fig',
    crown: { base: 0.46, width: 0.62, peak: 0.42, round: 0.35, irregular: 0.34, shell: 0.72, lobes: 12, lobeSize: 0.1, clump: 0.7, holes: 0.3, holeScale: 0.08, attractors: 700 },
    trunk: { radius: 0.03, leader: 0.22, leaders: 3, splitAt: 0.5, leaderAngle: 0.9, lean: 0.01, sweep: 0.03, flare: 0.2, lumps: 0.05, buttress: { height: 0.09, count: 5, reach: 2.8 } },
    grow: { step: 0.024, influence: 7, kill: 1.7, tropism: -0.05, gnarl: 0.3, maxIter: 180 },
    twig: { splits: 1, length: 0.34, angle: 0.55, radius: 0.007 },
    cards: { size: 1.1, perTwig: 3, droop: 0.3, up: 0.4 },
    bark: { scale: 0.35, furrow: 0.15, plates: 0.2, upper: 2 },
    tint: { leaf: [0.9, 1.0, 0.86], bark: [1.1, 1.08, 1.02] },
    barkColour: '#a9a08c',
    bloom: { share: 0.07, colour: '#c8402a' },
  }),
  tonka: tree(broadleaf, {
    label: 'Tonka (Dipteryx)', group: 'canopy', region: 'amazon', height: 36, leaf: 'kapok', gloss: 0.5, crownLeaf: 'kapok',
    crown: { base: 0.5, width: 0.4, peak: 0.52, round: 0.6, irregular: 0.3, shell: 0.74, lobes: 11, lobeSize: 0.08, clump: 0.75, holes: 0.28, holeScale: 0.06, attractors: 1150 },
    trunk: { radius: 0.024, leader: 0.26, lean: 0.01, sweep: 0.02, flare: 0.1, lumps: 0.03, buttress: { height: 0.05, count: 4, reach: 1.6 } },
    grow: { step: 0.022, influence: 7, kill: 1.6, tropism: 0.02, gnarl: 0.26, maxIter: 190 },
    twig: { splits: 2, length: 0.3, angle: 0.55, radius: 0.005 },
    cards: { size: 0.85, perTwig: 3, droop: 0.25, up: 0.5 },
    bark: { scale: 0.3, furrow: 0.45, plates: 0.4, upper: 2 },
    tint: { leaf: [0.88, 0.98, 0.84], bark: [1.0, 0.96, 0.9] },
    barkColour: '#8a7358',
    bloom: { share: 0.24, colour: '#b46ad0' },
  }),
};
Object.assign(CANOPY, B4_TREES); Object.assign(SPECIES, B4_TREES);

/* ---------- the records of the members that are not trees (understorey.js plant(): a species row of the grove; `under` carries the member's own numbers) */
export const B4_UNDER = {
  liana: plant({ label: 'Woody liana loops', height: 14, gloss: 0.5, greenStem: 0, bloom: bloom('#e8c84a'), under: { kind: 'liana', strands: 2, leaf: 0.11 },
    bark: { scale: 0.3, furrow: 0.6, plates: 0.3, upper: 2, rings: 0 }, barkColour: '#6a5a44' }),
  jadevine: plant({ label: 'Jade vine', height: 7, gloss: 0.7, greenStem: 0.2, bloom: bloom('#5fd6b4'), under: { kind: 'jadevine', racemes: 4, leaf: 0.2 },
    bark: { scale: 0.2, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, barkColour: '#6a5e44' }),
  passion: plant({ label: 'Passionflower vine', height: 5, gloss: 0.6, greenStem: 0.7, bloom: bloom('#7a3aa8'), under: { kind: 'passion', leaf: 0.12, flowers: 5 }, tint: { bark: [0.9, 1.1, 0.8] } }),
  hoya: plant({ label: 'Hoya vine', height: 3, gloss: 0.9, greenStem: 0.6, bloom: bloom('#f4d4de'), under: { kind: 'hoya', leaf: 0.075, umbels: 5 }, tint: { bark: [0.9, 1.1, 0.8] } }),
  staghorn: plant({ label: 'Staghorn fern', height: 0.9, gloss: 0.5, greenStem: 0, bloom: bloom('#c9452c'), under: { kind: 'staghorn', antlers: 7, shields: 8 },
    bark: { scale: 0.2, furrow: 0.5, plates: 0.3, upper: 2, rings: 0 }, barkColour: '#6a5848' }),
  basketfern: plant({ label: 'Basket fern (Drynaria)', height: 0.8, gloss: 0.5, greenStem: 0.4, bloom: bloom('#c9452c'), under: { kind: 'basketfern', fronds: 11, baskets: 9 }, tint: { bark: [1.0, 0.9, 0.7] } }),
  rhipsalis: plant({ label: 'Hanging Rhipsalis cactus', height: 1.2, gloss: 0.4, greenStem: 1, bloom: bloom('#f6f0e8'), under: { kind: 'rhipsalis', strands: 26, reach: 0.5 }, tint: { bark: [0.85, 1.15, 0.8] } }),
  airplant: plant({ label: 'Air plant (Tillandsia)', height: 0.3, gloss: 0.3, greenStem: 0.4, bloom: bloom('#d83a78'), under: { kind: 'airplant', plants: 4, leaf: 0.17 }, tint: { bark: [1, 1, 1] } }),
  limbkit: plant({ label: 'Epiphyte limb kit', height: 3, gloss: 0.4, greenStem: 0, bloom: bloom('#e8a8d0'), under: { kind: 'limbkit', length: 3, garden: 1 },
    bark: { scale: 0.3, furrow: 0.5, plates: 0.4, upper: 2, rings: 0 }, barkColour: '#5a4a3a' }),
  rootcurtain: plant({ label: 'Aerial root curtain', height: 10, gloss: 0.3, greenStem: 0, bloom: bloom('#c8a070'), under: { kind: 'curtain', roots: 34, spread: 1.6 },
    bark: { scale: 0.3, furrow: 0.4, plates: 0.3, upper: 2, rings: 0 }, barkColour: '#8a7458' }),
  acai: plant({ label: 'Acai palm', height: 13, gloss: 0.55, greenStem: 0, bloom: bloom('#3a1a52'), under: { kind: 'palmb4', stems: 4, radius: 0.045, fronds: 9, frondLen: 2.6, frondWidth: 0.5, leaflets: 28, droop: 1.1, fold: 0.4, rise: 0.55, shaft: 0.5, bunch: 1 },
    bark: { scale: 0.2, furrow: 0.1, plates: 0.1, upper: 2, rings: 0.5, ringFreq: 6 }, barkColour: '#9a9684' }),
  buriti: plant({ label: 'Buriti palm', height: 24, gloss: 0.5, greenStem: 0, bloom: bloom('#a8321e'), under: { kind: 'palmb4', stems: 1, radius: 0.22, fronds: 14, frondLen: 3.6, frondWidth: 2.6, leaflets: 22, droop: 0.5, fold: 0.25, rise: 0.8, fan: 1, petiole: 0.6, shaft: 0, bunch: 1 },
    bark: { scale: 0.3, furrow: 0.15, plates: 0.2, upper: 2, rings: 0.4, ringFreq: 3 }, barkColour: '#8a826e' }),
  inaja: plant({ label: 'Inaja palm', height: 16, gloss: 0.55, greenStem: 0, bloom: bloom('#8a5a2a'), under: { kind: 'palmb4', stems: 1, radius: 0.26, bole: 0.2, fronds: 16, frondLen: 6.4, frondWidth: 1.0, leaflets: 60, droop: 1.0, fold: 0.7, rise: 0.8, shaft: 0.7, bunch: 1, bases: 1 },
    bark: { scale: 0.3, furrow: 0.5, plates: 0.4, upper: 2, rings: 0.2, ringFreq: 2 }, barkColour: '#6a5a46' }),
};

/* what every description carries: the crown route takes it as a solid crown (blades as real geometry), no cards, nothing colonised */
const finish = (kind, R, seed, extra) => ({ key: `under|${kind}|${seed}|${R.H.toFixed(2)}`, roots: [R], K: R.K, seed, H: R.H, noColonise: true, noCards: true, solidBlades: true, ...extra });
/* the footprint and the height the carpet and the density grid read */
const widen = (R, x, z, r, h) => { R.env = { y0: 0, y1: h, s: () => 0.6, axis: () => [x, z], box: [x - r, 0, z - r, x + r, h * 1.1, z + r] }; };
/* a blade with its direction given (a hanging leaf, a flower facing out), the face as given */
const bladeTo = (o, dir, face) => ({ ...blade({ ...o, a: 0, e: 0, face }), dir: norm(dir) });
/* a limb stub the hanging members hang from: from (x, y, z) out along azimuth a, returns its first and last node */
const limbStub = (G, x, y, z, a, len, r) => { const pts = []; for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push([x - Math.cos(a) * len * 0.35 + Math.cos(a) * len * u, y + 0.04 * Math.sin(u * 3), z - Math.sin(a) * len * 0.35 + Math.sin(a) * len * u]); }
  const first = G.n; chain(G, pts, -1, F.TRUNK, 0, r, r * 0.65); return { first, last: G.n - 1, at: first + 1, p: pts };   /* `at`: the node a strand hangs from, at p[1] (a strand's first point is the node, never a second one on the same spot: a zero-length tube has no normal) */
};
/* a hanging strand from `top` down to `bottomY`: lateral loops of radius amp, `nl` vertical loops (the path doubles back on itself), a gentle drift; returns the points, top first */
const strandPts = (top, drop, n, amp, turns, a0, nl, loopY, drift) => {
  const pts = [];
  for (let k = 0; k <= n; k++) { const t = k / n, env = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 0.8 + 0.2 * t, ph = a0 + turns * TAU * t;
    pts.push([top[0] + Math.cos(ph) * amp * env + drift[0] * t, top[1] - drop * t + loopY * Math.sin(t * TAU * nl) * Math.sin(Math.PI * t), top[2] + Math.sin(ph) * amp * env + drift[1] * t]); }
  return pts;
};
/* the same strand in a chain, its radius swelling and thinning a little along it (a ladder of knuckles) */
const knuckled = (G, pts, parent, r0, r1, every, swell) => { let p = parent, first = -1, last = -1; const n = pts.length - 1;   /* pts[0] is the parent's own place: the chain starts at pts[1]; node of pts[k] = first + k */
  for (let s = 0; s < n; s += every) { const seg = pts.slice(s + 1, Math.min(n, s + every) + 1), ra = r0 + (r1 - r0) * s / n, rb = r0 + (r1 - r0) * Math.min(n, s + every) / n, odd = (s / every) % 2;
    if (first < 0) first = G.n - 1; p = chain(G, seg, p, F.TRUNK, 0, ra * (odd ? 1 + swell : 1), rb * (odd ? 1 : 1 + swell)); last = p; }
  return { first, last };
};

/* ---------- woody liana loops (monkey ladder, Bauhinia): thick flat-looking stems hung from a limb in great loops that double back, a few thin side shoots with small butterfly leaves near the top, flowers when old */
function describeLiana({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, gi = K.trunkGirth ?? 1, strands = [], tips = [];
  widen(R, x, z, 1.8 * sc, H);
  const trunks = (G, desc, rnd) => {
    strands.length = 0; tips.length = 0;
    const lim = limbStub(G, x, H, z, rnd() * TAU, 1.4 * Math.sqrt(sc), 0.07 * Math.sqrt(sc)), top = lim.p[1];
    for (let s = 0, ns = Math.max(1, Math.round(P0.strands * (K.branchDensity ?? 1))); s < ns; s++) {
      const n = Math.round(H * 9), drop = H * (0.82 + 0.16 * age) * (s ? 0.9 : 1), pts = strandPts(top, drop, n, (0.45 + 0.3 * rnd() + (K.crownWidth ?? 1) * 0.2) * sc, 1.4 + 1.6 * rnd(), rnd() * TAU, 2 + Math.floor(rnd() * 2), 0.1 * H * (0.8 + 0.4 * rnd()), [(rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9]);
      pts.forEach((q) => { q[1] = Math.max(0.05, q[1]); });
      const r0 = 0.05 * sc * gi * (s ? 0.75 : 1), r = knuckled(G, pts, lim.at, r0, r0 * 0.55, 8, 0.28); strands.push({ ...r, pts, n }); tips.push(pts[n]);
      for (let k = 6, c = 0; k < n * 0.7 && c < 9; k += 6 + Math.floor(rnd() * 8), c++) {   /* side shoots toward the light, with leaves */
        const q = pts[k], a = rnd() * TAU, L = (0.5 + 0.9 * rnd()) * sc, sp = []; for (let j = 1; j <= 5; j++) { const u = j / 5; sp.push([q[0] + Math.cos(a) * L * u, q[1] + 0.18 * L * Math.sin(u * 2), q[2] + Math.sin(a) * L * u]); }
        strands[strands.length - 1].shoots ??= []; strands[strands.length - 1].shoots.push({ node: chain(G, sp, strands[strands.length - 1].first + k, F.GROW, 0, 0.007 * sc, 0.004 * sc), pts: sp, a }); }
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc * (0.8 + 0.4 * age);
    for (const st of strands) {
      for (const sh of st.shoots ?? []) for (let k = 1; k < sh.pts.length; k++) for (let sd = 0; sd < 2; sd++) { const L = ls * (0.8 + 0.4 * rnd()) * (1.2 - 0.3 * k / 5);
        out.push(blade({ base: sh.pts[k], a: sh.a + (sd ? 1.5 : -1.5) + rnd() * 0.4, e: 0.2 + 0.3 * rnd(), node: sh.node, r: rnd(), len: L, width: L * 1.15, profile: 'heart', petiole: 0.12, droop: 0.3, fold: 0.5, curl: 0.2, rows: 5, cols: 3, damage: (K.tatter ?? 0.35) * 0.4 * rnd() })); }
      if (age > 0.6) for (const sh of (st.shoots ?? []).slice(0, 5)) { const q = sh.pts[sh.pts.length - 1];   /* the old plant flowers: a small cluster of pale petals */
        for (let j = 0; j < 5; j++) out.push(blade({ base: q, a: j * TAU / 5, e: 0.7, node: sh.node, r: rnd(), len: 0.05 * sc, width: 0.04 * sc, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.3, curl: 0.5, rows: 4, cols: 2 })); }
    }
    return out;
  };
  return finish('liana', R, seed, { trunks, blades, lodScale: 1.2 });
}

/* ---------- jade vine (Strongylodon): a woody twining stem hung from a limb, leaves in threes, and the long pendant racemes of turquoise claw-shaped flowers (the Blossom colour) */
function describeJadeVine({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, stems = [], rac = [];
  widen(R, x, z, 1.5 * sc, H);
  const trunks = (G, desc, rnd) => {
    stems.length = 0; rac.length = 0;
    const lim = limbStub(G, x, H, z, rnd() * TAU, 1.2 * sc, 0.045 * sc), top = lim.p[1];
    for (let s = 0, ns = Math.max(1, Math.round(2 * (K.branchDensity ?? 1))); s < ns; s++) {
      const n = Math.round(H * 8), pts = strandPts(top, H * (0.85 + 0.1 * rnd()), n, (0.3 + 0.3 * rnd()) * sc, 2 + 2 * rnd(), rnd() * TAU, 3, 0.04 * H, [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6]); pts.forEach((q) => { q[1] = Math.max(0.05, q[1]); });
      const r = knuckled(G, pts, lim.at, 0.028 * sc * (K.trunkGirth ?? 1), 0.012 * sc, 10, 0.12); stems.push({ ...r, pts, n });
      for (let k = 8, c = 0, want = Math.round(P0.racemes * (0.2 + 1.2 * age)); k < n * 0.55 && c < want; k += 7 + Math.floor(rnd() * 8), c++) {   /* a raceme: a stalk hanging a metre, flowers in whorls along its lower two thirds */
        const q = pts[k], a = rnd() * TAU, L = (0.5 + 0.55 * rnd()) * sc, rp = []; for (let j = 0; j <= 6; j++) { const u = j / 6; rp.push([q[0] + Math.cos(a) * 0.1 * sc * u + 0.04 * Math.sin(u * 5 + c), q[1] - L * u, q[2] + Math.sin(a) * 0.1 * sc * u]); }
        rp.forEach((p2) => { p2[1] = Math.max(0.03, p2[1]); }); rac.push({ node: chain(G, rp, stems[stems.length - 1].first + k, F.GROW, 0, 0.006 * sc, 0.004 * sc), pts: rp, L }); }
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc * (0.8 + 0.4 * age);
    for (const st of stems) for (let k = 4; k < st.n; k += 4) { const q = st.pts[k], a = rnd() * TAU;   /* three leaflets on a stalk */
      for (let j = 0; j < 3; j++) { const L = ls * (j === 1 ? 1.1 : 0.85) * (0.85 + 0.3 * rnd()); out.push(blade({ base: q, a: a + (j - 1) * 0.9, e: 0.1 + 0.3 * rnd() - 0.1 * j, node: st.first + k, r: rnd(), len: L, width: L * 0.55, profile: 'ovate', petiole: 0.25, droop: 0.4, fold: 0.15, curl: 0.15, rows: 9, cols: 3, damage: (K.tatter ?? 0.35) * 0.4 * rnd() })); } }
    for (const rc of rac) for (let j = 2; j <= 6; j++) for (let f = 0; f < 3; f++) {   /* the claws: each flower a curved keel and a standard, hooked down */
      const q = rc.pts[j], fa = j * 1.3 + f * 2.1 + rnd(), s = 0.06 * sc * (0.85 + 0.3 * rnd());
      out.push(bladeTo({ base: [q[0] + Math.cos(fa) * 0.012 * sc, q[1], q[2] + Math.sin(fa) * 0.012 * sc], node: rc.node, r: rnd(), len: s, width: s * 0.3, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.5, fold: 0.7, curl: 0.9, rows: 6, cols: 2 }, [Math.cos(fa) * 0.5, -1, Math.sin(fa) * 0.5], [Math.cos(fa), 0.3, Math.sin(fa)]));
      out.push(bladeTo({ base: [q[0] + Math.cos(fa) * 0.012 * sc, q[1] + 0.004, q[2] + Math.sin(fa) * 0.012 * sc], node: rc.node, r: rnd(), len: s * 0.7, width: s * 0.4, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.2, fold: 0.5, curl: 0.5, rows: 5, cols: 2 }, [Math.cos(fa) * 0.9, -0.1, Math.sin(fa) * 0.9], [-Math.sin(fa), 0.2, Math.cos(fa)])); }
    return out;
  };
  return finish('jadevine', R, seed, { trunks, blades, lodScale: 1.3 });
}

/* ---------- passionflower vine (Passiflora): a slender stem with three-lobed leaves, curling tendrils, flowers with a purple fringed corona, and oval fruit */
function describePassion({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, stems = [], tend = [];
  widen(R, x, z, 1.3 * sc, H);
  const trunks = (G, desc, rnd) => {
    stems.length = 0; tend.length = 0;
    const lim = limbStub(G, x, H, z, rnd() * TAU, 0.9 * sc, 0.03 * sc), top = lim.p[1];
    for (let s = 0, ns = Math.max(1, Math.round(2 * (K.branchDensity ?? 1))); s < ns; s++) {
      const n = Math.round(H * 8), pts = strandPts(top, H * (0.85 + 0.1 * rnd()), n, (0.25 + 0.25 * rnd()) * sc, 2.5 + 2 * rnd(), rnd() * TAU, 2, 0.04 * H, [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5]); pts.forEach((q) => { q[1] = Math.max(0.05, q[1]); });
      const r = knuckled(G, pts, lim.at, 0.012 * sc, 0.006 * sc, 12, 0.1); stems.push({ ...r, pts, n });
      for (let k = 5; k < n; k += 5 + Math.floor(rnd() * 4)) { const q = pts[k], a = rnd() * TAU, tp = [];   /* a tendril: a loose coil */
        for (let j = 1; j <= 12; j++) { const u = j / 12, rr = 0.05 * sc * (1 - 0.5 * u); tp.push([q[0] + Math.cos(a) * 0.06 * sc * u + Math.cos(u * 10) * rr * 0.4, q[1] + 0.05 * sc * u + Math.sin(u * 10) * rr, q[2] + Math.sin(a) * 0.06 * sc * u + Math.sin(u * 10) * rr * 0.4]); }
        tend.push(chain(G, tp, stems[stems.length - 1].first + k, F.GROW, 0, 0.0025, 0.0015)); }
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc * (0.8 + 0.4 * age);
    for (const st of stems) {
      for (let k = 3; k < st.n; k += 3) { const L = ls * (0.8 + 0.4 * rnd()); out.push(blade({ base: st.pts[k], a: rnd() * TAU, e: 0.1 + 0.3 * rnd(), node: st.first + k, r: rnd(), len: L, width: L * 0.95, profile: 'lobed', petiole: 0.3, droop: 0.35, fold: 0.2, curl: 0.15, rows: 10, cols: 5, damage: (K.tatter ?? 0.35) * 0.4 * rnd() })); }
      for (let f = 0, nf = Math.round(P0.flowers * (0.2 + 1.2 * age)); f < nf; f++) { const k = 4 + Math.floor(rnd() * (st.n - 8)), q = st.pts[k], a = rnd() * TAU, c = [q[0] + Math.cos(a) * 0.08 * sc, q[1] - 0.03 * sc, q[2] + Math.sin(a) * 0.08 * sc], fs = 0.045 * sc * (0.85 + 0.3 * rnd());
        const fd = [Math.cos(a), 0.15, Math.sin(a)];
        for (let j = 0; j < 10; j++) { const ja = j * TAU / 10, side = norm([-Math.sin(a), 0, Math.cos(a)]), up = norm([0, 1, 0]), dir = norm([fd[0] * 0.2 + (Math.cos(ja) * side[0] + Math.sin(ja) * up[0]), fd[1] * 0.2 + Math.sin(ja), fd[2] * 0.2 + (Math.cos(ja) * side[2] + Math.sin(ja) * up[2])]);   /* ten tepals in a disc facing out */
          out.push(bladeTo({ base: c, node: st.first + k, r: rnd(), len: fs, width: fs * 0.34, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0, fold: 0.1, curl: 0.2, rows: 4, cols: 2 }, dir, fd)); }
        for (let j = 0; j < 12; j++) { const ja = j * TAU / 12, side = norm([-Math.sin(a), 0, Math.cos(a)]), dir = norm([fd[0] * 0.6 + Math.cos(ja) * side[0], fd[1] * 0.6 + Math.sin(ja), fd[2] * 0.6 + Math.cos(ja) * side[2]]);   /* the corona: a fringe of short thread-like filaments */
          out.push(bladeTo({ base: c, node: st.first + k, r: rnd(), len: fs * 0.42, width: 0.004 * sc + 0.003, type: BLADE.wood, profile: 'strap', petiole: 0, droop: 0, fold: 0.9, rows: 3, cols: 1 }, dir, fd)); } }
      if (age > 0.7) for (let f = 0; f < 3; f++) { const k = 6 + Math.floor(rnd() * (st.n - 12)), q = st.pts[k];   /* oval fruit */
        for (let j = 0; j < 5; j++) out.push(blade({ base: [q[0], q[1] - 0.03, q[2]], a: j * TAU / 5, e: -1.1, node: st.first + k, r: rnd(), len: 0.07 * sc, width: 0.045 * sc, type: BLADE.wood, profile: 'ovate', petiole: 0, droop: 0.2, fold: 0.7, curl: 0.5, rows: 5, cols: 2 })); }
    }
    return out;
  };
  return finish('passion', R, seed, { trunks, blades, lodScale: 1.4 });
}

/* ---------- hoya vine: a trailing stem hung from a limb with thick glossy paired leaves, and rounded umbels of waxy star flowers */
function describeHoya({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, stems = [];
  widen(R, x, z, 1.1 * sc, H);
  const trunks = (G, desc, rnd) => {
    stems.length = 0;
    const lim = limbStub(G, x, H, z, rnd() * TAU, 0.7 * sc, 0.03 * sc), top = lim.p[1];
    for (let s = 0, ns = Math.max(1, Math.round(3 * (K.branchDensity ?? 1))); s < ns; s++) {
      const n = Math.round(H * 10), pts = strandPts(top, H * (0.8 + 0.15 * rnd()), n, (0.12 + 0.2 * rnd()) * sc, 1.2 + 1.5 * rnd(), rnd() * TAU, 1, 0.03 * H, [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5]); pts.forEach((q) => { q[1] = Math.max(0.05, q[1]); });
      const r = knuckled(G, pts, lim.at, 0.009 * sc, 0.006 * sc, 12, 0.08); stems.push({ ...r, pts, n });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc * (0.8 + 0.4 * age);
    for (const st of stems) {
      for (let k = 2; k < st.n; k += 2) for (let sd = 0; sd < 2; sd++) { const L = ls * (0.8 + 0.4 * rnd()); out.push(blade({ base: st.pts[k], a: k * 1.7 + sd * Math.PI, e: -0.1 + 0.4 * rnd(), node: st.first + k, r: rnd(), len: L, width: L * 0.6, profile: 'ovate', petiole: 0.06, droop: 0.2, fold: 0.35, curl: 0.2, rows: 7, cols: 3, damage: (K.tatter ?? 0.35) * 0.3 * rnd() })); }
      for (let u = 0, nu = Math.round(P0.umbels * (0.15 + 1.2 * age)); u < nu; u++) {   /* an umbel: a round head of little five-pointed stars */
        const k = 4 + Math.floor(rnd() * (st.n - 8)), q = st.pts[k], a = rnd() * TAU, c = [q[0] + Math.cos(a) * 0.07 * sc, q[1] - 0.05 * sc, q[2] + Math.sin(a) * 0.07 * sc], fs = 0.014 * sc + 0.006;
        for (let f = 0; f < 9; f++) { const ua = f * GOLDEN, ue = Math.asin(1 - 2 * (f + 0.5) / 9) * 0.9, d = [Math.cos(ua) * Math.cos(ue), Math.sin(ue) * 0.6 - 0.2, Math.sin(ua) * Math.cos(ue)], p = [c[0] + d[0] * 0.04 * sc, c[1] + d[1] * 0.04 * sc, c[2] + d[2] * 0.04 * sc];
          for (let j = 0; j < 5; j++) { const ja = j * TAU / 5, sd = norm([-d[2], 0, d[0]]), dd = norm([d[0] + Math.cos(ja) * sd[0] * 1.4, d[1] + Math.sin(ja) * 1.4, d[2] + Math.cos(ja) * sd[2] * 1.4]);
            out.push(bladeTo({ base: p, node: st.first + k, r: rnd(), len: fs, width: fs * 0.7, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0, fold: 0.1, curl: 0.2, rows: 3, cols: 1 }, dd, d)); } } }
    }
    return out;
  };
  return finish('hoya', R, seed, { trunks, blades, lodScale: 1.4 });
}

/* ---------- staghorn fern (Platycerium): a bark board, rounded brown shield fronds overlapping against it (a green young one on top) and the forked antler fronds arching out and down */
function describeStaghorn({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, mid = 0.38 * sc; let board = -1;
  widen(R, x, z, 0.9 * sc, H);
  const trunks = (G, desc, rnd) => {
    const pts = []; for (let k = 0; k <= 4; k++) pts.push([x - 0.03 * sc, 0.02 + (mid * 2 - 0.04) * k / 4, z]);   /* the board: a stout stub standing in the plane the fern spreads in */
    board = chain(G, pts, -1, F.TRUNK, 0, 0.065 * sc, 0.05 * sc);
  };
  const blades = (G, desc, rnd) => {
    const out = [], out3 = [1, 0, 0], c = [x, mid, z];
    for (let i = 0, n = Math.round(P0.shields * (0.5 + 0.7 * age) * (K.branchDensity ?? 1)); i < n; i++) {   /* shields: flat lobed plates round the centre, the older outer ones brown, dry */
      const ang = i * GOLDEN, rr = 0.09 * sc * (0.3 + 0.8 * Math.sqrt(i / n)), s = 0.3 * sc * (0.8 + 0.3 * rnd()) * (1 - 0.3 * (1 - i / n)), green = i > n - 3;
      out.push(bladeTo({ base: [x + 0.03 * sc + 0.01 * i * 0, mid + Math.sin(ang) * rr, z + Math.cos(ang) * rr], node: board, r: rnd(), len: s, width: s * 0.9, type: green ? BLADE.entire : BLADE.wood, profile: 'lobed', petiole: 0, droop: 0.05, fold: 0.25, curl: 0.35, rows: 9, cols: 5, damage: green ? 0 : 0.15 * rnd() },
        [0.55, Math.sin(ang) * 0.5, Math.cos(ang) * 0.5], out3)); }
    for (let i = 0, n = Math.max(3, Math.round(P0.antlers * (0.5 + 0.7 * age) * (K.branchDensity ?? 1))); i < n; i++) {   /* antlers: a stalk and two to four forking strap lobes, arching out */
      const ang = i * TAU / n + (rnd() - 0.5) * 0.4, dy = Math.sin(ang), dz = Math.cos(ang), L = 0.55 * sc * (K.leafSize ?? 1) * (0.7 + 0.4 * rnd());
      const base = [x + 0.06 * sc, mid + dy * 0.08 * sc, z + dz * 0.08 * sc];
      for (let b = 0, nb = 2 + Math.floor(rnd() * 3); b < nb; b++) { const sp = (b - (nb - 1) / 2) * 0.35, dir = [0.9 + 0.2 * rnd(), dy * 1.1 - 0.15 + sp * dz * 0.5, dz * 1.1 - sp * dy * 0.5];
        out.push(bladeTo({ base, node: board, r: rnd(), len: L * (0.85 + 0.3 * rnd()), width: L * 0.2, profile: 'lance', petiole: 0.12, droop: 0.55, fold: 0.18, curl: 0.4, rows: 12, cols: 3, damage: (K.tatter ?? 0.35) * 0.35 * rnd() }, dir, [0, 1, 0])); } }
    return out;
  };
  return finish('staghorn', R, seed, { trunks, blades, lodScale: 1.5 });
}

/* ---------- basket fern (Drynaria): a creeping furry rhizome on the bark, a nest of brown leaf-catching basket leaves round it, and long deeply cut green fronds arching out */
function describeBasketFern({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, rz = [];
  widen(R, x, z, 1.0 * sc, H);
  const trunks = (G, desc, rnd) => {
    rz.length = 0; const base = chain(G, [[x, 0.02, z], [x, 0.09 * sc, z]], -1, F.TRUNK, 0, 0.05 * sc, 0.04 * sc);
    for (let r = 0, nr = Math.round(2 + 3 * age); r < nr; r++) { const a = rnd() * TAU, L = (0.2 + 0.35 * rnd()) * sc, pts = []; for (let k = 1; k <= 5; k++) { const u = k / 5; pts.push([x + Math.cos(a) * L * u, 0.05 * sc * (1 - u) + 0.02, z + Math.sin(a) * L * u]); }
      rz.push({ node: chain(G, pts, base, F.TRUNK, 0, 0.012 * sc, 0.009 * sc), p: pts[3], a }); }
    rz.base = base;
  };
  const blades = (G, desc, rnd) => {
    const out = [], q = [x, 0.07 * sc, z], nb = Math.round(P0.baskets * (0.5 + 0.6 * age));
    for (let i = 0; i < nb; i++) { const a = i * GOLDEN, s = 0.2 * sc * (0.7 + 0.5 * rnd());   /* basket leaves: stiff, lobed, brown, standing round the centre like a cup */
      out.push(blade({ base: q, a, e: 0.95 - 0.35 * rnd(), node: rz.base, r: rnd(), len: s, width: s * 0.75, type: BLADE.wood, profile: 'lobed', petiole: 0, droop: 0.1, fold: 0.45, curl: 0.3, rows: 8, cols: 4, damage: 0.1 * rnd() })); }
    const Pm = { rise: 0.9, frondLen: 0.62 * sc * (K.leafSize ?? 1), frondWidth: 0.13 * sc, leaflets: 20, droop: 0.9, fold: 0.3, petiole: 0.2, tatter: K.tatter ?? 0.35 }, nf = Math.max(4, Math.round(P0.fronds * (K.branchDensity ?? 1) * (0.5 + 0.7 * age)));
    for (let i = 0; i < nf; i++) out.push(frond(Pm, { base: q, a: i * GOLDEN, age: 0.15 + 0.7 * i / nf, dead: false, node: rz.base, rnd, scale: 0.8 + 0.4 * rnd() }));
    for (const r of rz) out.push(frond({ ...Pm, frondLen: 0.35 * sc, frondWidth: 0.08 * sc, leaflets: 12 }, { base: r.p, a: r.a, age: 0.4, dead: false, node: r.node, rnd, scale: 1 }));
    return out;
  };
  return finish('basketfern', R, seed, { trunks, blades, lodScale: 1.3 });
}

/* ---------- Rhipsalis: a mass of pencil-thin green stems hung from a mount, forking, ending in clusters of white berries */
function describeRhipsalis({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, ends = [];
  widen(R, x, z, 0.8 * sc, H);
  const trunks = (G, desc, rnd) => {
    ends.length = 0; const base = chain(G, [[x - 0.12 * sc, H + 0.02, z], [x, H, z], [x + 0.12 * sc, H + 0.02, z]], -1, F.TRUNK, 0, 0.03 * sc, 0.03 * sc);
    const strand = (p0, a, L, r, parent, depth) => { const pts = [], n = Math.max(4, Math.round(L / 0.07));
      for (let k = 0; k <= n; k++) { const u = k / n; pts.push([p0[0] + Math.cos(a) * L * 0.25 * u * u + Math.sin(u * 7 + a * 3) * 0.02 * sc, p0[1] - L * u, p0[2] + Math.sin(a) * L * 0.25 * u * u + Math.cos(u * 6 + a * 2) * 0.02 * sc]); }
      pts.forEach((q) => { q[1] = Math.max(0.04, q[1]); }); const id = G.n, last = chain(G, pts.slice(depth ? 1 : 0), parent, F.TRUNK, 0, r, r * 0.6);
      ends.push({ node: last, p: pts[n], a });
      if (depth < 2) for (let b = 3; b < n - 1; b += 3 + Math.floor(rnd() * 3)) if (rnd() < 0.7) strand(pts[b], a + (rnd() < 0.5 ? 1 : -1) * (0.5 + 0.8 * rnd()), (L - (L * b) / n) * (0.5 + 0.3 * rnd()), r * 0.7, id + b - (depth ? 1 : 0), depth + 1); };
    for (let i = 0, n = Math.max(5, Math.round(P0.strands * (K.branchDensity ?? 1) * (0.4 + 0.7 * age))); i < n; i++) strand([x + (rnd() - 0.5) * 0.16 * sc, H, z + (rnd() - 0.5) * 0.16 * sc], rnd() * TAU, H * (0.55 + 0.45 * rnd()) * (0.5 + 0.6 * age), 0.0055 * sc, base, 0);
  };
  const blades = (G, desc, rnd) => {
    const out = [];
    for (const e of ends) { if (rnd() > 0.35 + 0.5 * age) continue; for (let j = 0; j < 3; j++) out.push(blade({ base: [e.p[0], e.p[1] + 0.01, e.p[2]], a: e.a + j * 2.1, e: 0.3, node: e.node, r: rnd(), len: 0.014 * sc + 0.006, width: 0.014 * sc + 0.006, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.7, curl: 0.5, rows: 3, cols: 2 })); }
    return out;
  };
  return finish('rhipsalis', R, seed, { trunks, blades, lodScale: 1.6 });
}

/* ---------- air plants (Tillandsia): a few rosettes of thin silvery curving strap leaves on a twig, one with a spike of bright bracts; the old plant sets a festoon of grey threads (Spanish moss) hanging from it */
function describeAirPlant({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, rosettes = [];
  const fest = (K.crownWidth ?? 1) > 1.3, Y0 = fest ? 1.0 : 0.04 * sc;   /* a festoon plant sits at the top of its hanging threads (the pivot stays at the bottom) */
  widen(R, x, z, 0.5 * sc, Y0 + 0.3);
  const trunks = (G, desc, rnd) => {
    rosettes.length = 0; const tw = []; for (let k = 0; k <= 6; k++) { const u = k / 6; tw.push([x + (u - 0.5) * 0.5 * sc, Y0 - 0.02 * (1 - Math.sin(Math.PI * u)) , z + 0.04 * sc * u * u]); } const twig = G.n; chain(G, tw, -1, F.TRUNK, 0, 0.012 * sc, 0.009 * sc);
    const near = (px) => twig + Math.max(0, Math.min(6, Math.round(((px - x) / (0.5 * sc) + 0.5) * 6)));
    for (let i = 0, n = Math.max(1, Math.round(P0.plants * (K.branchDensity ?? 1) * (0.5 + 0.6 * age))); i < n; i++) { const u = n > 1 ? i / (n - 1) : 0.5, p = [x + (u - 0.5) * 0.45 * sc + (rnd() - 0.5) * 0.04 * sc, Y0 + 0.05 * sc, z + (rnd() - 0.5) * 0.06 * sc];
      rosettes.push({ node: chain(G, [[p[0], Y0 + 0.025 * sc, p[2]], p], near(p[0]), F.TRUNK, 0, 0.008 * sc, 0.007 * sc), p, size: 0.8 + 0.5 * rnd() }); }
    if (fest) for (let t = 0; t < 7; t++) { const px = x + (rnd() - 0.5) * 0.4 * sc, L = (Y0 - 0.05) * (0.5 + 0.5 * rnd()), pts = [];   /* the festoon: grey threads hanging from the twig, tips near the floor */
      for (let k = 1; k <= 8; k++) { const u = k / 8; pts.push([px + Math.sin(u * 9 + t) * 0.02 * sc, Y0 - 0.02 - L * u, z + Math.cos(u * 8 + t) * 0.02 * sc]); }
      chain(G, pts, near(px), F.TRUNK, 0, 0.0035, 0.002); }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc;
    rosettes.forEach((ro, ri) => { const n = Math.round(18 * (K.branchDensity ?? 1) ** 0.5);
      for (let i = 0; i < n; i++) { const a = i * GOLDEN, L = ls * ro.size * (0.7 + 0.5 * rnd());
        out.push(blade({ base: ro.p, a, e: 0.9 - 0.7 * (i / n) + (rnd() - 0.5) * 0.15, node: ro.node, r: rnd(), len: L, width: 0.016 * sc + 0.006, profile: 'lance', petiole: 0, droop: 0.9, fold: 0.4, curl: 0.5, twist: (rnd() - 0.5) * 0.6, rows: 8, cols: 2, damage: (K.tatter ?? 0.35) * 0.2 * rnd() })); }
      if (age > 0.35 && ri === 0) for (let s = 0; s < 7; s++) { const lv = 0.07 * sc * (1 - 0.35 * s / 7);   /* the flower spike: overlapping bright bracts */
        for (let j = 0; j < 2; j++) out.push(blade({ base: [ro.p[0], ro.p[1] + 0.03 * sc + 0.028 * sc * s, ro.p[2]], a: s * 2 + j * Math.PI, e: 1.15, node: ro.node, r: rnd(), len: lv, width: lv * 0.55, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.05, fold: 0.5, curl: 0.3, rows: 5, cols: 2 })); } });
    return out;
  };
  return finish('airplant', R, seed, { trunks, blades, lodScale: 1.8 });
}

/* ---------- epiphyte limb kit: a mossy limb with a garden along its top (moss cushions, small ferns, orchid sprays, a bromeliad rosette), to hang under any crown or lie on a trunk; the mount is its base end */
function describeLimbKit({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, L = P0.length * sc, spots = []; let limb = -1;
  widen(R, x, z, L * 0.55, 0.9 * sc);
  const trunks = (G, desc, rnd) => {
    spots.length = 0; const a = rnd() * TAU, pts = [], ca = Math.cos(a), sa = Math.sin(a);
    for (let k = 0; k <= 14; k++) { const u = k / 14; pts.push([x + ca * L * u * 0.5 - sa * Math.sin(u * 3) * 0.12 * sc, 0.3 * sc + 0.28 * sc * Math.sin(u * 2.4) + 0.2 * sc * u, z + sa * L * u * 0.5 + ca * Math.sin(u * 3) * 0.12 * sc]); }
    limb = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.13 * sc * (K.trunkGirth ?? 1), 0.06 * sc);
    for (let k = 2; k <= 14; k += 3) { const q = pts[k], sp = []; for (let j = 1; j <= 4; j++) { const u = j / 4, b = a + (k % 2 ? 1.3 : -1.3); sp.push([q[0] + Math.cos(b) * 0.3 * sc * u, q[1] + 0.12 * sc * u - 0.05 * sc * u * u, q[2] + Math.sin(b) * 0.3 * sc * u]); }
      chain(G, sp, limb + k, F.TRUNK, 0, 0.04 * sc, 0.02 * sc); }   /* short side limbs */
    for (let i = 0, n = Math.round(14 * P0.garden * (K.branchDensity ?? 1) * (0.5 + 0.6 * age)); i < n; i++) { const k = 1 + Math.floor(rnd() * 13), q = pts[k], t = rnd(); spots.push({ node: limb + k, p: [q[0], q[1] + 0.1 * sc, q[2]], kind: i % 4, a: rnd() * TAU }); }
  };
  const blades = (G, desc, rnd) => {
    const out = [], Pm = { rise: 0.9, frondLen: 0.4 * sc * (K.leafSize ?? 1), frondWidth: 0.07 * sc, leaflets: 14, droop: 0.8, fold: 0.3, petiole: 0.15, tatter: K.tatter ?? 0.35 };
    for (const s of spots) {
      if (s.kind === 0) { for (let j = 0; j < 22; j++) { const aa = j * GOLDEN, rr = 0.06 * sc * Math.sqrt(j / 22);   /* a moss cushion: short bright stiff tips packed together */
          out.push(blade({ base: [s.p[0] + Math.cos(aa) * rr, s.p[1] - 0.02 * sc, s.p[2] + Math.sin(aa) * rr], a: aa, e: 1.2 + 0.3 * rnd(), node: s.node, r: rnd(), len: 0.045 * sc * (0.7 + 0.6 * rnd()), width: 0.014 * sc, profile: 'lance', petiole: 0, droop: 0.2, fold: 0.5, curl: 0.2, rows: 3, cols: 1 })); } }
      else if (s.kind === 1) { for (let j = 0; j < 4; j++) out.push(frond(Pm, { base: s.p, a: s.a + j * 1.6, age: 0.3 + 0.2 * j, dead: false, node: s.node, rnd, scale: 0.7 + 0.5 * rnd() })); }
      else if (s.kind === 2) { const sp = []; for (let j = 0; j <= 5; j++) sp.push([s.p[0] + Math.cos(s.a) * 0.05 * j * sc / 5, s.p[1] + (0.04 + 0.34 * j / 5) * sc, s.p[2] + Math.sin(s.a) * 0.05 * j * sc / 5]);
        for (let j = 0; j < 3; j++) out.push(blade({ base: s.p, a: s.a + j * 2.1, e: 0.8, node: s.node, r: rnd(), len: 0.22 * sc, width: 0.04 * sc, profile: 'lance', petiole: 0, droop: 0.5, fold: 0.5, curl: 0.4, rows: 7, cols: 2 }));   /* strap leaves and a spray of blossoms */
        for (let j = 1; j <= 5; j++) for (let p = 0; p < 4; p++) out.push(bladeTo({ base: sp[j], node: s.node, r: rnd(), len: 0.028 * sc, width: 0.026 * sc, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0, fold: 0.2, curl: 0.2, rows: 3, cols: 2 }, [Math.cos(s.a + p * 1.6) * 0.8, 0.1, Math.sin(s.a + p * 1.6) * 0.8], [Math.cos(s.a), 0.4, Math.sin(s.a)])); }
      else { for (let j = 0; j < 9; j++) out.push(blade({ base: s.p, a: j * GOLDEN, e: 0.95 - 0.7 * j / 9, node: s.node, r: rnd(), len: 0.2 * sc * (0.8 + 0.4 * rnd()), width: 0.04 * sc, profile: 'lance', petiole: 0, droop: 0.6, fold: 0.45, curl: 0.3, rows: 6, cols: 2 })); }
    }
    return out;
  };
  return finish('limbkit', R, seed, { trunks, blades, lodScale: 1.4 });
}

/* ---------- aerial root curtain: a limb stub at the top and thin roots hanging from it, straight and a little twisted, a few thick ones, some forked, tips reaching toward the floor */
function describeCurtain({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55;
  widen(R, x, z, P0.spread * sc, H);
  const trunks = (G, desc, rnd) => {
    const a0 = rnd() * TAU, lim = limbStub(G, x, H, z, a0, 2.6 * Math.sqrt(sc), 0.11 * Math.sqrt(sc)), nr = Math.max(6, Math.round(P0.roots * (K.branchDensity ?? 1) * (0.35 + 0.8 * age)));
    for (let i = 0; i < nr; i++) {
      const u = rnd(), q = lim.p[Math.min(4, Math.floor(u * 5))], thick = rnd() < 0.18, len = H * (thick ? 0.97 : 0.4 + 0.58 * Math.pow(rnd(), 0.6)) * (0.5 + 0.55 * age), r0 = thick ? 0.04 * sc * (0.6 + 0.8 * age) : 0.005 + 0.007 * rnd(), n = Math.max(5, Math.round(len / 0.5)), pts = [];
      const sx = q[0] + (rnd() - 0.5) * 0.5, sz = q[2] + (rnd() - 0.5) * 0.5, tw = rnd() * TAU;
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push([sx + Math.sin(tw + t * 5) * 0.05 * sc * t + (rnd() - 0.5) * 0.01, Math.max(0.03, H - len * t), sz + Math.cos(tw + t * 4) * 0.05 * sc * t + (rnd() - 0.5) * 0.01]); }
      const first = G.n; chain(G, pts, lim.first + Math.min(4, Math.floor(u * 5)), F.TRUNK, 0, r0, r0 * (thick ? 0.8 : 0.5));
      if (thick || rnd() < 0.3) for (let k = 2; k < n - 1; k += 3) { const b = rnd() * TAU, bl = (0.4 + 0.6 * rnd()), bp = []; for (let j = 1; j <= 3; j++) { const v = j / 3; bp.push([pts[k][0] + Math.cos(b) * 0.2 * v, Math.max(0.03, pts[k][1] - bl * v), pts[k][2] + Math.sin(b) * 0.2 * v]); } chain(G, bp, first + k, F.TRUNK, 0, r0 * 0.4, r0 * 0.25); }
    }
  };
  return finish('curtain', R, seed, { trunks, blades: () => [], lodScale: 1.2 });
}

/* ---------- palms, three on one builder (acai: a clump of slender stems, plumes, a purple fruit bunch; buriti: one tall stem under a huge round crown of fan leaves; inaja: one stout stem, huge upright plumes, old frond bases, a hanging bunch) */
function describePalmB4({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, stems = [], gi = K.trunkGirth ?? 1;
  widen(R, x, z, (P0.stems > 1 ? 3.4 : 5.2) * sc, H);
  const trunks = (G, desc, rnd) => {
    stems.length = 0;
    for (let s = 0, ns = Math.max(1, Math.round(P0.stems * (P0.stems > 1 ? (K.branchDensity ?? 1) * (0.5 + 0.6 * age) : 1))); s < ns; s++) {
      const a = rnd() * TAU, off = ns > 1 ? (0.15 + 0.6 * Math.sqrt(rnd())) * sc : 0, h = H * (ns > 1 ? 0.55 + 0.45 * rnd() : 1) * (0.4 + 0.65 * age), lean = (ns > 1 ? 0.1 : 0.04) * (0.5 + rnd()), sl = P0.shaft ? P0.shaft * sc * 0.6 : 0, n = Math.max(8, Math.round(h / 0.8)), pts = [], bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off, tw = rnd() * TAU;
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push([bx + Math.cos(a) * lean * h * t * t + Math.sin(tw + t * 3) * 0.04 * sc * t, (k ? 0 : -0.1) + (h - sl) * t, bz + Math.sin(a) * lean * h * t * t + Math.cos(tw + t * 3) * 0.04 * sc * t]); }
      const r0 = P0.radius * gi * sc * (0.6 + 0.5 * age), first = G.n; chain(G, pts, -1, F.TRUNK, 0, r0 * (1 + (P0.bole ?? 0)), r0 * 0.85);
      let top = G.n - 1, tp = pts[n];
      if (sl) { const sh = []; for (let j = 1; j <= 3; j++) sh.push([tp[0], tp[1] + sl * j / 3, tp[2]]); top = chain(G, sh, top, F.TRUNK, 0, r0 * 1.25, r0 * 1.1); tp = sh[2]; }   /* a crownshaft: a smooth fat sheath under the crown */
      const hang = []; if (P0.bunch && age > 0.45) for (let j = 0, nh = 5; j < nh; j++) { const ja = j * TAU / nh + a, hp = []; for (let q = 0; q <= 4; q++) { const u = q / 4; hp.push([tp[0] + Math.cos(ja) * (0.05 + 0.25 * u) * sc, tp[1] - (P0.shaft ?? 0) * sc * 0.4 - 0.1 * sc - 0.9 * sc * u, tp[2] + Math.sin(ja) * (0.05 + 0.25 * u) * sc]); }
        hang.push({ node: chain(G, hp, top, F.TRUNK, 0, 0.008 * sc, 0.005 * sc), pts: hp }); }
      stems.push({ first, n, pts, a, h, top, tp, hang, r0 });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], Pm = { rise: P0.rise, frondLen: P0.frondLen * sc * (K.leafSize ?? 1), frondWidth: P0.frondWidth * sc, leaflets: P0.leaflets, droop: P0.droop, fold: P0.fold, petiole: P0.petiole ?? 0.2, fan: !!P0.fan, tatter: K.tatter ?? 0.35 };
    for (const s of stems) {
      const nf = Math.max(5, Math.round(P0.fronds * (0.6 + 0.4 * (K.branchDensity ?? 1)) * (0.6 + 0.5 * age))), q = [s.tp[0], s.tp[1] + 0.02, s.tp[2]];
      for (let i = 0; i < nf; i++) out.push(frond(Pm, { base: q, a: i * GOLDEN + s.a, age: i / nf, dead: i > nf - 3 && age > 0.75, node: s.top, rnd, scale: 0.85 + 0.25 * rnd() }));
      if (P0.bases) for (let k = Math.max(2, s.n - 7); k < s.n; k++) for (let j = 0; j < 4; j++) { const aa = j * TAU / 4 + k * 1.1, qq = s.pts[k];   /* old frond bases, stubs standing out of the stem */
        out.push(blade({ base: [qq[0] + Math.cos(aa) * s.r0 * 0.9, qq[1], qq[2] + Math.sin(aa) * s.r0 * 0.9], a: aa, e: 0.1, node: s.first + k, r: rnd(), len: 0.5 * sc, width: 0.22 * sc, type: BLADE.wood, profile: 'oblong', petiole: 0, droop: 0.6, fold: 0.5, curl: 0.2, rows: 5, cols: 2 })); }
      for (const hg of s.hang) for (let j = 1; j <= 4; j++) for (let f = 0; f < 3; f++) { const q2 = hg.pts[j], aa = j * 2 + f * 2.1;   /* the fruit: beads along each strand */
        out.push(blade({ base: q2, a: aa, e: -0.9, node: hg.node, r: rnd(), len: 0.05 * sc, width: 0.04 * sc, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.7, curl: 0.5, rows: 4, cols: 2 })); }
    }
    return out;
  };
  return finish('palmb4', R, seed, { trunks, blades, lodScale: 1.3 });
}

/* the engine leaves wood thinner than K.woodMin (0.007 m) to the leaf sprays; these members' thin stems, tendrils, roots and strands are the geometry, so the floor drops to 2 mm */
const thin = (f) => (o) => f({ ...o, K: { ...o.K, woodMin: Math.min(o.K.woodMin ?? 0.007, 0.002) } });
export const B4_BY_KIND = Object.fromEntries(Object.entries({ liana: describeLiana, jadevine: describeJadeVine, passion: describePassion, hoya: describeHoya, staghorn: describeStaghorn, basketfern: describeBasketFern, rhipsalis: describeRhipsalis, airplant: describeAirPlant, limbkit: describeLimbKit, curtain: describeCurtain, palmb4: describePalmB4 }).map(([k, f]) => [k, thin(f)]));
