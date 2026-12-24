// understorey-b3.js: UNDER THE CANOPY, jungle batch B3. @part job: the second ten-plus of the jungle floor on the grove engine (anthurium, forest begonia, spiral ginger, cycad, rafflesia, veiled stinkhorn, spiny palm, dieffenbachia, caladium, seedling and sapling bank, Piper, Psychotria, sword fern, slime mold) Fourteen members, each a record here plus a describe function, grown and meshed by trees.js exactly as B1's ten. Every one draws as a SOLID CROWN on meshlets (desc.solidBlades, blade-crown.js: opaque, two-sided as real back faces, colour in attributes, no cut-out). Bracts and flowers take the species' Blossom colour (a share-0 bloom record: the palette's `flower`), dry parts (fungus caps, litter, spines) the palette's `dry`. The knobs they read are the grove's own, one name each: age (older, more flowers, a flower open), fullness (branchDensity), leafSize, tatter, crown (a mat's spread), girth, gnarl. UNDER_B3 the fourteen records (merged into UNDER and the grove's SPECIES by understorey.js) B3_BY_KIND kind -> describe function
import { SPECIES } from './jungle-species.js';
import { BLADE } from './trees.js';
import { chain, frond, F } from './palms.js';
import { GOLDEN, TAU, plant, blade, rootOf, stubEnd } from './under-kit.js';

const bloom = (colour) => ({ share: 0, colour });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const UNDER_B3 = {
  anthurium: plant({ label: 'Anthurium', height: 0.9, gloss: 0.9, greenStem: 0.9, bloom: bloom('#c8202a'), under: { kind: 'anthurium', leaves: 9, leaf: 0.4, spathes: 3 }, tint: { bark: [0.9, 1.2, 0.8] } }),
  begonia: plant({ label: 'Forest begonia', height: 0.5, gloss: 0.6, greenStem: 0.3, bloom: bloom('#f0a0c0'), under: { kind: 'begonia', stems: 9, leaf: 0.17, sprays: 2 }, tint: { bark: [1.5, 0.85, 0.75] } }),
  costus: plant({ label: 'Spiral ginger', height: 2.2, gloss: 0.6, greenStem: 0.8, bloom: bloom('#c2281c'), under: { kind: 'costus', canes: 4, leaf: 0.34 }, tint: { bark: [1.2, 1.0, 0.85] } }),
  cycad: plant({ label: 'Cycad', height: 2.6, gloss: 0.45, greenStem: 0, bloom: bloom('#b8602a'), under: { kind: 'cycad', fronds: 16, trunk: 0.9, cone: 1 },
    bark: { scale: 0.3, furrow: 0.5, plates: 0.8, upper: 2, rings: 0.6, ringFreq: 9 }, tint: { bark: [0.8, 0.74, 0.66] } }),
  rafflesia: plant({ label: 'Rafflesia', height: 0.3, gloss: 0.2, greenStem: 0, bloom: bloom('#9a2a1a'), under: { kind: 'rafflesia', petals: 5, size: 0.46 },
    bark: { scale: 0.3, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [0.75, 0.62, 0.55] } }),
  stinkhorn: plant({ label: 'Veiled stinkhorn', height: 0.22, gloss: 0.15, greenStem: 0, bloom: bloom('#f4f0e2'), under: { kind: 'stinkhorn', stems: 1 },
    bark: { scale: 0.08, furrow: 0.5, plates: 0.1, upper: 2, rings: 0 }, barkColour: '#eee9da' }),
  bactris: plant({ label: 'Spiny palm', height: 5, gloss: 0.5, greenStem: 0, bloom: bloom('#6a1a3a'), under: { kind: 'bactris', stems: 5, fronds: 7 },
    bark: { scale: 0.2, furrow: 0.2, plates: 0.2, upper: 2, rings: 0.8, ringFreq: 14 }, tint: { bark: [0.8, 0.78, 0.66] } }),
  dieffenbachia: plant({ label: 'Dieffenbachia', height: 1.3, gloss: 0.7, greenStem: 0.7, bloom: bloom('#e8eccc'), under: { kind: 'dieff', canes: 4, leaf: 0.4 },
    bark: { scale: 0.15, furrow: 0.15, plates: 0.1, upper: 2, rings: 0.5, ringFreq: 12 }, tint: { bark: [0.9, 1.1, 0.8] } }),
  caladium: plant({ label: 'Caladium', height: 0.45, gloss: 0.55, greenStem: 0.4, bloom: bloom('#f4f0dc'), under: { kind: 'caladium', leaves: 11, leaf: 0.2 }, tint: { bark: [1.2, 0.9, 0.8] } }),
  seedlings: plant({ label: 'Seedling and sapling bank', height: 1, gloss: 0.5, greenStem: 0.8, bloom: bloom('#c9452c'), under: { kind: 'seedlings', count: 42, spread: 1.5 }, tint: { bark: [1.0, 1.05, 0.85] } }),
  piper: plant({ label: 'Piper', height: 2.2, gloss: 0.75, greenStem: 0.5, bloom: bloom('#b8341c'), under: { kind: 'piper', stems: 5, leaf: 0.2, spikes: 3 }, tint: { bark: [1.0, 1.05, 0.85] } }),
  psychotria: plant({ label: 'Psychotria', height: 1.8, gloss: 0.8, greenStem: 0.6, bloom: bloom('#d41a1a'), under: { kind: 'psychotria', stems: 3, leaf: 0.28 }, tint: { bark: [1.0, 1.05, 0.85] } }),
  swordfern: plant({ label: 'Sword fern', height: 0.9, gloss: 0.5, greenStem: 0.9, bloom: bloom('#c9452c'), under: { kind: 'swordfern', fronds: 20, len: 0.85 }, tint: { bark: [0.9, 1.15, 0.8] } }),
  slimemold: plant({ label: 'Slime mold', height: 0.08, gloss: 0.8, greenStem: 0, bloom: bloom('#e6c820'), under: { kind: 'slime', arms: 5, reach: 0.45 },
    bark: { scale: 0.05, furrow: 0.1, plates: 0, upper: 2, rings: 0 }, barkColour: '#e6d46a' }),
};

/* what every description carries: the crown route takes it as a solid crown (blades as real geometry), no cards, nothing colonised */
const finish = (kind, R, seed, extra) => ({ key: `under|${kind}|${seed}|${R.H.toFixed(2)}`, roots: [R], K: R.K, seed, H: R.H, noColonise: true, noCards: true, solidBlades: true, ...extra });
/* a mat's or a bank's wide footprint: the carpet and the density grid read it */
const widen = (R, x, z, r, h) => { R.env = { y0: 0, y1: h, s: () => 0.6, axis: () => [x, z], box: [x - r, 0, z - r, x + r, h * 2, z + r] }; };
/* a small ball of overlapping bracts (a bud, a cabbage): rings of blades from flat to closed, base at p */
const budBlades = (out, p, size, node, rnd, nr = 3) => { for (let r = 0; r < nr; r++) for (let j = 0; j < 6; j++) {
  const e = 1.35 - 0.95 * r / Math.max(1, nr - 1), len = size * (0.9 - 0.2 * r);
  out.push(blade({ base: [p[0], p[1] + 0.01, p[2]], a: j * TAU / 6 + r * 0.5 + rnd() * 0.2, e, node, r: rnd(), len, width: len * 0.62, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.25, fold: 0.5, curl: 0.45, rows: 6, cols: 2 })); } };

/* ---------- anthurium: a rosette of glossy heart leaves on stalks, and from the crown spathes (flat red hearts with a pale tail, the spadix) held up on their own stalks */
function describeAnthurium({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, tops = [], spathes = [];
  const trunks = (G, desc, rnd) => {
    tops.length = 0; spathes.length = 0;
    const base = chain(G, [[x, -0.05, z], [x, 0.05 * sc, z]], -1, F.TRUNK, 0, 0.03 * sc, 0.026 * sc), n = Math.max(3, Math.round(P0.leaves * (K.branchDensity ?? 1) * (0.7 + 0.5 * age)));
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN + rnd() * 0.3, young = i / n, h = H * (0.42 + 0.4 * (1 - young * 0.5) * (0.8 + 0.4 * rnd())), lean = 0.14 + 0.3 * young, pts = [];
      for (let k = 1; k <= 4; k++) { const u = k / 4; pts.push([x + Math.cos(a) * lean * h * u * u, 0.05 * sc + h * u, z + Math.sin(a) * lean * h * u * u]); }
      tops.push({ node: chain(G, pts, base, F.TRUNK, 0, 0.0075 * sc, 0.0062 * sc), a, young, p: pts[3] });
    }
    for (let s = 0, ns = Math.round(P0.spathes * (0.3 + 1.1 * age)); s < ns; s++) {
      const a = rnd() * TAU, off = (0.04 + 0.1 * rnd()) * sc, h = H * (0.72 + 0.3 * rnd()), bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off, pts = [];
      for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push([bx + Math.cos(a) * 0.05 * u * sc, (k ? 0.04 : -0.03) + h * u, bz + Math.sin(a) * 0.05 * u * sc]); }
      spathes.push({ node: chain(G, pts, -1, F.TRUNK, 0, 0.0055 * sc, 0.0045 * sc), p: pts[4], a });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc;
    for (const t of tops) { const s = ls * (0.7 + 0.5 * (1 - t.young * 0.5)) * (0.85 + 0.3 * rnd());
      out.push(blade({ base: t.p, a: t.a, e: 0.95 - 0.7 * t.young + (rnd() - 0.5) * 0.2, node: t.node, r: rnd(), len: s, width: s * 0.66, profile: 'heart', petiole: 0.03, droop: 0.28, fold: 0.1, curl: 0.18, rows: 14, cols: 4, damage: (K.tatter ?? 0.35) * 0.3 * rnd() })); }
    const sl = 0.17 * sc * (0.8 + 0.4 * age);
    for (const s of spathes) {
      out.push(blade({ base: s.p, a: s.a, e: 1.15, node: s.node, r: rnd(), len: sl, width: sl * 0.78, type: BLADE.bract, profile: 'heart', petiole: 0.02, droop: 0.12, fold: 0.05, curl: 0.35, rows: 9, cols: 3 }));
      out.push(blade({ base: [s.p[0], s.p[1] + 0.01 * sc, s.p[2]], a: s.a + 0.2, e: 0.75, node: s.node, r: rnd(), len: sl * 0.8, width: sl * 0.09, type: BLADE.wood, profile: 'strap', petiole: 0, droop: -0.2, fold: 0.9, curl: 0, rows: 5, cols: 1 }));
    }
    return out;
  };
  return finish('anthurium', R, seed, { trunks, blades, lodScale: 1.4 });
}

/* ---------- forest begonia: red succulent stems each ending in one lopsided heart leaf, and sprays of pink four-petalled flowers on tall stalks */
function describeBegonia({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, tops = [], sprays = [];
  const trunks = (G, desc, rnd) => {
    tops.length = 0; sprays.length = 0;
    const base = chain(G, [[x, -0.05, z], [x, 0.03, z]], -1, F.TRUNK, 0, 0.028 * sc, 0.024 * sc), n = Math.max(3, Math.round(P0.stems * (K.branchDensity ?? 1) * (0.7 + 0.5 * age)));
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN + rnd() * 0.5, h = H * (0.3 + 0.45 * rnd()), lean = 0.35 + 0.35 * rnd(), pts = [];
      for (let k = 1; k <= 3; k++) { const u = k / 3; pts.push([x + Math.cos(a) * lean * h * u * u, 0.03 + h * u, z + Math.sin(a) * lean * h * u * u]); }
      tops.push({ node: chain(G, pts, base, F.TRUNK, 0, 0.0085 * sc, 0.007 * sc), a, p: pts[2] });
    }
    for (let s = 0, ns = Math.round(P0.sprays * (0.3 + 1.4 * age)); s < ns; s++) {
      const a = rnd() * TAU, h = H * (1.0 + 0.5 * rnd()), pts = [], bx = x + Math.cos(a) * 0.05 * sc, bz = z + Math.sin(a) * 0.05 * sc;
      for (let k = 0; k <= 5; k++) { const u = k / 5; pts.push([bx + Math.cos(a) * 0.12 * h * u * u, (k ? 0.03 : -0.03) + h * u, bz + Math.sin(a) * 0.12 * h * u * u]); }
      sprays.push({ node: chain(G, pts, -1, F.TRUNK, 0, 0.006 * sc, 0.0048 * sc), pts, a });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc;
    for (const t of tops) { const s = ls * (0.75 + 0.5 * rnd());
      out.push(blade({ base: t.p, a: t.a + (rnd() - 0.5) * 0.5, e: 0.25 + 0.3 * rnd(), node: t.node, r: rnd(), len: s, width: s * 0.78, profile: 'heart', petiole: 0.03, droop: 0.3, fold: 0.06, curl: 0.2, twist: (rnd() - 0.5) * 0.7, rows: 10, cols: 4, damage: (K.tatter ?? 0.35) * 0.4 * rnd() })); }
    for (const sp of sprays) for (let k = 3; k <= 5; k++) for (let f = 0; f < (k === 5 ? 1 : 2); f++) {   /* flowers: four pink petals round each fork */
      const q = sp.pts[k], fa = sp.a + (f ? 1.9 : -1.9) + rnd() * 0.5, c = [q[0] + Math.cos(fa) * 0.03 * sc, q[1] + 0.01, q[2] + Math.sin(fa) * 0.03 * sc], pl = (0.03 + 0.012 * rnd()) * sc;
      for (let j = 0; j < 4; j++) out.push(blade({ base: c, a: fa + j * TAU / 4, e: 0.55, node: sp.node, r: rnd(), len: pl, width: pl * 0.8, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.15, fold: 0.2, curl: 0.5, rows: 4, cols: 2 }));
    }
    return out;
  };
  return finish('begonia', R, seed, { trunks, blades, lodScale: 1.5 });
}

/* ---------- spiral ginger (Costus): a few tall canes twisting as they rise, one leaf at each turn, and a cone of overlapping red bracts at the tip */
function describeCostus({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, canes = [];
  const trunks = (G, desc, rnd) => {
    canes.length = 0;
    for (let c = 0, nc = Math.max(1, Math.round(P0.canes * (K.branchDensity ?? 1))); c < nc; c++) {
      const a = rnd() * TAU, off = (0.1 + 0.45 * Math.sqrt(rnd())) * sc, h = H * (0.65 + 0.35 * rnd()) * (0.6 + 0.5 * age), lean = (rnd() - 0.4) * 0.14, bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off, n = 14, pts = [], tw = rnd() * TAU;
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push([bx + Math.cos(a) * lean * h * t * t + Math.cos(tw + k * 0.9) * 0.028 * sc * t, (k ? 0 : -0.1) + h * t, bz + Math.sin(a) * lean * h * t * t + Math.sin(tw + k * 0.9) * 0.028 * sc * t]); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.017 * sc, 0.009 * sc); canes.push({ first, pts, n, a0: rnd() * TAU });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc;
    for (const c of canes) {
      for (let k = 3; k <= c.n; k++) { const L = ls * (0.8 + 0.3 * rnd()) * (1 - 0.35 * k / c.n);
        out.push(blade({ base: c.pts[k], a: c.a0 + k * 2.5, e: 0.5 + 0.2 * rnd() - 0.15 * k / c.n, node: c.first + k, r: rnd(), len: L, width: L * 0.3, profile: 'oblong', petiole: 0.03, droop: 0.4, fold: 0.2, curl: 0.15, rows: 10, cols: 3, damage: (K.tatter ?? 0.35) * 0.5 * rnd() })); }
      const tip = c.pts[c.n]; if (age < 0.25) continue;
      for (let ring = 0; ring < 6; ring++) {   /* the cone: each ring of bracts lies over the one below it */
        const u = ring / 5, len = (0.085 - 0.03 * u) * sc, e = 0.55 + 0.9 * u;
        for (let j = 0; j < 7; j++) out.push(blade({ base: [tip[0], tip[1] - 0.12 * sc + 0.03 * ring * sc, tip[2]], a: j * TAU / 7 + ring * 0.45, e, node: c.first + c.n, r: rnd(), len, width: len * 0.7, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.15, fold: 0.55, curl: 0.2, rows: 5, cols: 2 }));
      }
    }
    return out;
  };
  return finish('costus', R, seed, { trunks, blades });
}

/* ---------- cycad: a short thick scaly trunk (the leaf bases' scars) and a crown of stiff pinnate fronds, a cone of scales at its heart when old enough */
function describeCycad({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, th = clamp(H * P0.trunk * (0.12 + 0.4 * age), 0.08, H * 0.65);
  let top = -1;
  const trunks = (G, desc, rnd) => {
    const R0 = 0.15 * sc * (K.trunkGirth ?? 1) * (0.7 + 0.6 * age), pts = [], ph = rnd() * TAU;
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([x + 0.03 * th * Math.sin(t * 2.2 + ph) * t, (k ? 0 : -0.15) + th * t, z + 0.03 * th * Math.cos(t * 1.7 + ph) * t]); }
    top = chain(G, pts, -1, F.TRUNK, 0, R0 * 1.25, R0 * 0.85);
    if ((K.broken ?? 0.2) > 0.6 && age > 0.6) stubEnd(G, top);
  };
  const blades = (G, desc, rnd) => {
    const out = [], q = G.p(top), nf = Math.max(6, Math.round(P0.fronds * (0.6 + 0.5 * (K.branchDensity ?? 1)) * (0.7 + 0.4 * age))), Pm = { rise: 0.85, frondLen: 1.55 * sc * (K.leafSize ?? 1), frondWidth: 0.3 * sc, leaflets: 26, droop: 0.7, fold: 0.22, petiole: 0.1, tatter: K.tatter ?? 0.35 };
    for (let i = 0; i < nf; i++) out.push(frond(Pm, { base: [q[0], q[1] - 0.02, q[2]], a: i * GOLDEN, age: i / nf, dead: false, node: top, rnd, scale: 0.85 + 0.3 * rnd() }));
    if (P0.cone && age > 0.35) for (let r = 0; r < 6; r++) {   /* the cone: scales on an ovoid, outer rings first */
      const u = r / 5, rr = 0.09 * sc * Math.sin(Math.PI * (0.18 + 0.82 * u)) + 0.01;
      for (let j = 0; j < 8; j++) out.push(blade({ base: [q[0] + Math.cos(j * TAU / 8 + r * 0.5) * rr, q[1] + 0.03 * sc + 0.24 * sc * u, q[2] + Math.sin(j * TAU / 8 + r * 0.5) * rr], a: j * TAU / 8 + r * 0.5, e: 0.9 - 0.9 * u, node: top, r: rnd(), len: 0.08 * sc, width: 0.06 * sc, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.7, curl: 0.2, rows: 4, cols: 2 }));
    }
    return out;
  };
  return finish('cycad', R, seed, { trunks, blades, lodScale: 1.3 });
}

/* ---------- rafflesia: one huge flat flower on the floor (five thick lobes round a raised ring and its spikes, five smaller sepals between them), opening with age, on a root of its host vine that runs over the floor with a bud or two */
function describeRafflesia({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, open = smooth(0.12, 0.62, age), flowers = [], buds = [];
  widen(R, x, z, 2.4 * sc, H);
  const trunks = (G, desc, rnd) => {
    flowers.length = 0; buds.length = 0;
    const a = rnd() * TAU, d = [Math.cos(a), Math.sin(a)], pts = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16 - 0.45, w = Math.sin(t * 5 + seed) * 0.25 * sc; pts.push([x + d[0] * t * 3.4 * sc - d[1] * w, 0.026, z + d[1] * t * 3.4 * sc + d[0] * w]); }
    const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.034 * sc, 0.02 * sc);
    for (const k of [4, 12]) { const q = pts[k], s = (k < 8 ? -1 : 1), bp = []; for (let j = 1; j <= 5; j++) bp.push([q[0] - d[1] * s * 0.12 * sc * j, 0.022, q[2] + d[0] * s * 0.12 * sc * j]); chain(G, bp, first + k, F.TRUNK, 0, 0.014 * sc, 0.009 * sc); }
    flowers.push({ p: [x, 0.03, z], node: first + 6, s: 1 });
    if ((K.branchDensity ?? 1) > 1.2) flowers.push({ p: [x + d[0] * 1.5 * sc, 0.03, z + d[1] * 1.5 * sc], node: first + 12, s: 0.6 });
    buds.push({ p: pts[15], node: first + 15 }, { p: pts[1], node: first + 1 });
  };
  const blades = (G, desc, rnd) => {
    const out = [], L0 = P0.size * sc;
    for (const f of flowers) {
      const L = L0 * f.s, o = open * (f === flowers[0] ? 1 : 0.85), a0 = rnd() * TAU, c = f.p;
      for (let j = 0; j < 5; j++) { const a = a0 + j * TAU / 5 + (rnd() - 0.5) * 0.14, len = L * (0.4 + 0.6 * o) * (0.92 + 0.16 * rnd());   /* the five lobes, thick, pushed out flat when open and standing up round a ball when not */
        out.push(blade({ base: [c[0] + Math.cos(a) * 0.09 * sc * f.s, c[1], c[2] + Math.sin(a) * 0.09 * sc * f.s], a, e: 1.25 * (1 - o) + 0.07 * o, node: f.node, r: rnd(), len, width: len * 0.95, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.05 + 0.3 * (1 - o), fold: 0.1 + 0.5 * (1 - o), curl: 0.12, rows: 9, cols: 4, face: [0, 1, 0] })); }
      for (let j = 0; j < 5; j++) { const a = a0 + (j + 0.5) * TAU / 5, len = L * 0.42 * (0.4 + 0.6 * o);   /* the smaller sepals between the lobes */
        out.push(blade({ base: [c[0] + Math.cos(a) * 0.07 * sc * f.s, c[1] - 0.002, c[2] + Math.sin(a) * 0.07 * sc * f.s], a, e: 0.1, node: f.node, r: rnd(), len, width: len * 0.8, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.1, curl: 0.1, rows: 5, cols: 3, face: [0, 1, 0] })); }
      if (o > 0.2) {
        for (let j = 0; j < 14; j++) out.push(blade({ base: [c[0] + Math.cos(j * TAU / 14) * 0.2 * sc * f.s, c[1] + 0.01, c[2] + Math.sin(j * TAU / 14) * 0.2 * sc * f.s], a: j * TAU / 14, e: 1.3, node: f.node, r: rnd(), len: 0.1 * sc * f.s * o, width: 0.09 * sc * f.s, type: BLADE.wood, profile: 'oblong', petiole: 0, droop: -0.1, fold: 0.5, curl: 0.4, rows: 4, cols: 2 }));   /* the raised ring of the disc */
        for (let j = 0; j < 16; j++) out.push(blade({ base: [c[0] + Math.cos(j * GOLDEN) * 0.1 * sc * f.s * Math.sqrt(j / 16), c[1] + 0.02, c[2] + Math.sin(j * GOLDEN) * 0.1 * sc * f.s * Math.sqrt(j / 16)], a: j * GOLDEN, e: 1.4, node: f.node, r: rnd(), len: 0.05 * sc * f.s * o, width: 0.012 * sc, type: BLADE.wood, profile: 'strap', petiole: 0, droop: 0, fold: 0.9, rows: 3, cols: 1 }));   /* its spikes */
      }
    }
    for (const b of buds) budBlades(out, b.p, 0.1 * sc * (0.7 + 0.5 * rnd()), b.node, rnd);
    for (let i = 0; i < 4; i++) { const k = 3 + i * 3, a = rnd() * TAU;   /* the host vine's few leaves, lying on the floor */
      const q = G.p(flowers[0].node - 6 + k); out.push(blade({ base: [q[0], 0.05, q[2]], a, e: 0.3, node: flowers[0].node - 6 + k, r: rnd(), len: 0.13 * sc, width: 0.09 * sc, profile: 'ovate', petiole: 0.08, droop: 0.2, fold: 0.1, curl: 0.2, rows: 6, cols: 2 })); }
    return out;
  };
  return finish('rafflesia', R, seed, { trunks, blades, lodScale: 1.4 });
}

/* ---------- veiled stinkhorn (Phallus indusiatus): a white hollow stem from a torn egg-cup, an olive bell of a cap, and the veil, a lacy skirt hanging from the cap and flaring toward the ground; an egg when young */
function describeStinkhorn({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, egg = age < 0.2, horns = [];
  widen(R, x, z, 0.4 * sc, H);
  const trunks = (G, desc, rnd) => {
    horns.length = 0;
    const n = clamp(Math.round(P0.stems * (K.branchDensity ?? 1)), 1, 3);
    for (let s = 0; s < n; s++) {
      const a = rnd() * TAU, off = s ? (0.35 + 0.3 * rnd()) * sc : 0, bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off, h = H * (0.55 + 0.5 * age) * (1 - 0.2 * s), pts = [];
      if (egg) { horns.push({ p: [bx, 0.02, bz], node: chain(G, [[bx, -0.02, bz], [bx, 0.012 * sc, bz]], -1, F.TRUNK, 0, 0.01 * sc, 0.008 * sc), h: 0, a }); continue; }
      for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push([bx + Math.sin(u * 3 + seed + s) * 0.006 * sc, (k ? 0 : -0.02) + h * u, bz + Math.cos(u * 2.4 + seed + s) * 0.005 * sc]); }
      horns.push({ p: pts[6], node: chain(G, pts, -1, F.TRUNK, 0, 0.0125 * sc * (K.trunkGirth ?? 1), 0.0105 * sc * (K.trunkGirth ?? 1)), h, a, b: [bx, bz] });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [];
    for (const hn of horns) {
      const bx = hn.b?.[0] ?? hn.p[0], bz = hn.b?.[1] ?? hn.p[2];
      if (hn.h === 0) { budBlades(out, [bx, 0.0, bz], 0.045 * sc, hn.node, rnd, 3); continue; }
      for (let j = 0; j < 7; j++) out.push(blade({ base: [bx, 0, bz], a: j * TAU / 7 + rnd() * 0.3, e: 0.85, node: hn.node, r: rnd(), len: 0.05 * sc * (0.8 + 0.4 * rnd()), width: 0.034 * sc, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.3, fold: 0.5, curl: 0.5, rows: 5, cols: 2 }));   /* the torn egg-cup */
      const t = hn.p, cl = 0.034 * sc;
      for (let j = 0; j < 10; j++) out.push(blade({ base: [t[0], t[1] + 0.012 * sc, t[2]], a: j * TAU / 10, e: 0.4, node: hn.node, r: rnd(), len: cl, width: cl * 0.66, type: BLADE.wood, profile: 'ovate', petiole: 0, droop: 1.7, fold: 0.15, curl: 0.5, rows: 6, cols: 2 }));   /* the bell: ten strips from the crown of the cap down its sides */
      for (let tier = 0; tier < 2; tier++) for (let j = 0, m = tier ? 12 : 17; j < m; j++) { const len = (tier ? 0.095 : 0.145) * sc * (0.75 + 0.35 * rnd()) * (0.5 + 0.7 * smooth(0.1, 0.6, age));   /* the veil: a lacy skirt in two tiers, flaring */
        out.push(blade({ base: [t[0], t[1] - 0.004 * sc - 0.01 * tier * sc, t[2]], a: j * TAU / m + tier * 0.25 + rnd() * 0.12, e: -0.95, node: hn.node, r: rnd(), len, width: len * 0.26, type: BLADE.bract, profile: 'oblong', petiole: 0, droop: -0.75, fold: 0.2, curl: 0.1, rows: 7, cols: 2 })); }
    }
    return out;
  };
  return finish('stinkhorn', R, seed, { trunks, blades, lodScale: 1.8 });
}

/* ---------- spiny palm (Bactris): a clump of slender ringed stems armed with black spines, each carrying a few arching pinnate fronds, and a bunch of dark fruit under the crown */
function describeBactris({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, stems = [];
  widen(R, x, z, 2.6 * sc, H);
  const trunks = (G, desc, rnd) => {
    stems.length = 0;
    for (let s = 0, ns = Math.max(2, Math.round(P0.stems * (K.branchDensity ?? 1) * (0.5 + 0.6 * age))); s < ns; s++) {
      const a = rnd() * TAU, off = 0.1 + 0.55 * Math.sqrt(rnd()), h = H * (0.55 + 0.45 * rnd()) * (0.45 + 0.65 * age), lean = (0.05 + 0.1 * rnd()), n = 14, pts = [], bx = x + Math.cos(a) * off * sc, bz = z + Math.sin(a) * off * sc;
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push([bx + Math.cos(a) * lean * h * t * t, (k ? 0 : -0.15) + h * t, bz + Math.sin(a) * lean * h * t * t]); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.034 * sc * (K.trunkGirth ?? 1), 0.024 * sc * (K.trunkGirth ?? 1)); stems.push({ first, n, pts, a, h });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], Pm = { rise: 0.7, frondLen: 1.55 * sc * (K.leafSize ?? 1), frondWidth: 0.34 * sc, leaflets: 20, droop: 0.9, fold: 0.25, petiole: 0.16, tatter: K.tatter ?? 0.35 };
    for (const s of stems) {
      const top = s.pts[s.n], nf = Math.max(4, Math.round(P0.fronds * (0.6 + 0.4 * (K.branchDensity ?? 1)) * (0.7 + 0.4 * age)));
      for (let i = 0; i < nf; i++) out.push(frond(Pm, { base: top, a: i * GOLDEN + s.a, age: i / nf, dead: false, node: s.first + s.n, rnd, scale: 0.8 + 0.3 * rnd() }));
      for (let k = 3; k < s.n; k += 2) for (let j = 0; j < 3; j++) { const q = s.pts[k], aa = j * TAU / 3 + k * 1.3;   /* the spines: rings of three, black, angled down */
        out.push(blade({ base: [q[0] + Math.cos(aa) * 0.028 * sc, q[1], q[2] + Math.sin(aa) * 0.028 * sc], a: aa, e: -0.15, node: s.first + k, r: rnd(), len: 0.07 * sc * (0.6 + 0.8 * rnd()), width: 0.01 * sc, type: BLADE.wood, profile: 'strap', petiole: 0, droop: 0.1, fold: 0.9, rows: 3, cols: 1 })); }
      if (age > 0.4) for (let f = 0; f < 18; f++) { const aa = f * GOLDEN;   /* the fruit bunch */
        out.push(blade({ base: [top[0] + Math.cos(aa) * 0.04 * sc, top[1] - 0.12 * sc - 0.1 * sc * (f / 18), top[2] + Math.sin(aa) * 0.04 * sc], a: aa, e: -0.7, node: s.first + s.n, r: rnd(), len: 0.035 * sc, width: 0.028 * sc, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.2, fold: 0.7, curl: 0.5, rows: 4, cols: 2 })); }
    }
    return out;
  };
  return finish('bactris', R, seed, { trunks, blades, lodScale: 1.3 });
}

/* ---------- dieffenbachia: a few thick ringed canes, bare below, each with broad pale-patterned leaves on short sheathing stalks near the top */
function describeDieff({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, canes = [];
  const trunks = (G, desc, rnd) => {
    canes.length = 0;
    for (let c = 0, nc = Math.max(1, Math.round(P0.canes * (K.branchDensity ?? 1) * (0.6 + 0.5 * age))); c < nc; c++) {
      const a = rnd() * TAU, off = (0.05 + 0.3 * Math.sqrt(rnd())) * sc, h = H * (0.5 + 0.5 * rnd()) * (0.55 + 0.6 * age), lean = (rnd() - 0.2) * 0.35, n = 9, pts = [], bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off;
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push([bx + Math.cos(a) * lean * h * t * t, (k ? 0 : -0.1) + h * t, bz + Math.sin(a) * lean * h * t * t]); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.026 * sc * (K.trunkGirth ?? 1), 0.019 * sc * (K.trunkGirth ?? 1)); canes.push({ first, pts, n, a0: rnd() * TAU });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc;
    for (const c of canes) for (let k = 4; k <= c.n; k++) { const L = ls * (0.8 + 0.3 * rnd()) * (0.75 + 0.25 * k / c.n);
      out.push(blade({ base: c.pts[k], a: c.a0 + k * 2.2, e: 0.7 - 0.45 * (1 - k / c.n) + 0.1 * rnd(), node: c.first + k, r: rnd(), len: L, width: L * 0.42, type: BLADE.striped, profile: 'ovate', petiole: 0.14, count: 3, droop: 0.32, fold: 0.12, curl: 0.14, rows: 14, cols: 4, damage: (K.tatter ?? 0.35) * 0.4 * rnd() })); }
    return out;
  };
  return finish('dieffenbachia', R, seed, { trunks, blades, lodScale: 1.4 });
}

/* ---------- caladium: heart leaves held out flat on long stalks from a tuber, each patterned with pale veins, and a small white spathe or two */
function describeCaladium({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, tops = [], spathes = [];
  const trunks = (G, desc, rnd) => {
    tops.length = 0; spathes.length = 0;
    const base = chain(G, [[x, -0.05, z], [x, 0.03, z]], -1, F.TRUNK, 0, 0.026 * sc, 0.024 * sc), n = Math.max(3, Math.round(P0.leaves * (K.branchDensity ?? 1) * (0.7 + 0.5 * age)));
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN + rnd() * 0.3, h = H * (0.5 + 0.5 * rnd()), lean = 0.2 + 0.35 * rnd(), pts = [];
      for (let k = 1; k <= 3; k++) { const u = k / 3; pts.push([x + Math.cos(a) * lean * h * u * u, 0.03 + h * u, z + Math.sin(a) * lean * h * u * u]); }
      tops.push({ node: chain(G, pts, base, F.TRUNK, 0, 0.0078 * sc, 0.0065 * sc), a, p: pts[2] });
    }
    for (let s = 0, ns = Math.round(2 * (0.3 + age)); s < ns; s++) { const a = rnd() * TAU, h = H * (0.55 + 0.3 * rnd()), bx = x + Math.cos(a) * 0.05 * sc, bz = z + Math.sin(a) * 0.05 * sc;
      spathes.push({ node: chain(G, [[bx, -0.02, bz], [bx, 0.03 + h * 0.5, bz], [bx + Math.cos(a) * 0.02 * sc, 0.03 + h, bz + Math.sin(a) * 0.02 * sc]], -1, F.TRUNK, 0, 0.0055 * sc, 0.0045 * sc), p: [bx + Math.cos(a) * 0.02 * sc, 0.03 + h, bz + Math.sin(a) * 0.02 * sc], a }); }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc;
    for (const t of tops) { const s = ls * (0.75 + 0.5 * rnd());
      out.push(blade({ base: t.p, a: t.a + (rnd() - 0.5) * 0.6, e: 0.12 + 0.25 * rnd(), node: t.node, r: rnd(), len: s, width: s * 0.72, type: BLADE.striped, profile: 'heart', petiole: 0.03, count: 7, droop: 0.22, fold: 0.05, curl: 0.12, rows: 10, cols: 4, damage: (K.tatter ?? 0.35) * 0.3 * rnd(), face: [0, 1, 0] })); }
    for (const s of spathes) out.push(blade({ base: s.p, a: s.a, e: 1.2, node: s.node, r: rnd(), len: 0.07 * sc, width: 0.04 * sc, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.2, curl: 0.7, rows: 6, cols: 2 }));
    return out;
  };
  return finish('caladium', R, seed, { trunks, blades, lodScale: 1.6 });
}

/* ---------- the seedling and sapling bank: the ladder of young trees that waits in the shade, cotyledon pairs on the floor, seedlings with a few leaves, saplings with a branched top, and the litter they stand in */
function describeSeedlings({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, spread = P0.spread * (K.crownWidth ?? 1) * sc, young = [];
  widen(R, x, z, spread * 1.4, H);
  const SHAPES = ['ovate', 'oblong', 'heart', 'ovate'];
  const trunks = (G, desc, rnd) => {
    young.length = 0;
    for (let i = 0, ns = Math.max(6, Math.round(P0.count * (K.branchDensity ?? 1) * (0.5 + 0.8 * age))); i < ns; i++) {
      const a = rnd() * TAU, d = spread * Math.sqrt(rnd()), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d, h = clamp(0.05 + H * Math.pow(rnd(), 2.3) * (0.45 + 0.7 * age), 0.05, H * 1.15), r0 = 0.0042 + 0.011 * h, pts = [];
      const kind = h < 0.17 ? 0 : h < 0.55 ? 1 : 2;
      for (let k = 0; k <= 3; k++) { const u = k / 3; pts.push([sx + Math.sin(u * 3 + i) * 0.02 * h, (k ? 0 : -0.02) + h * u, sz + Math.cos(u * 2.4 + i) * 0.02 * h]); }
      const node = chain(G, pts, -1, F.TRUNK, 0, r0, r0 * 0.72), side = [];
      if (kind === 2) for (let b = 0; b < 2; b++) { const q = pts[2], ba = rnd() * TAU, bp = [[q[0] + Math.cos(ba) * 0.08 * h, q[1] + 0.05 * h, q[2] + Math.sin(ba) * 0.08 * h], [q[0] + Math.cos(ba) * 0.2 * h, q[1] + 0.14 * h, q[2] + Math.sin(ba) * 0.2 * h]]; side.push({ node: chain(G, bp, node - 1, F.TRUNK, 0, r0 * 0.6, r0 * 0.45), p: bp[1], a: ba }); }
      young.push({ node, p: pts[3], h, kind, shape: SHAPES[i % 4], side, a });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * sc;
    for (const y of young) {
      if (y.kind === 0) { for (let j = 0; j < 2; j++) out.push(blade({ base: y.p, a: y.a + j * Math.PI, e: 0.15, node: y.node, r: rnd(), len: 0.035 * ls, width: 0.026 * ls, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.1, curl: 0.2, rows: 4, cols: 2 }));
        out.push(blade({ base: y.p, a: y.a + 1.5, e: 1.0, node: y.node, r: rnd(), len: 0.04 * ls, width: 0.02 * ls, profile: y.shape, petiole: 0, droop: 0.1, fold: 0.15, rows: 4, cols: 2 })); continue; }
      const nl = y.kind === 1 ? 3 + Math.floor(rnd() * 3) : 5 + Math.floor(rnd() * 3), L0 = (y.kind === 1 ? 0.07 : 0.12) * ls * (0.8 + 0.4 * rnd());
      for (let j = 0; j < nl; j++) out.push(blade({ base: y.p, a: y.a + j * GOLDEN, e: 0.35 + 0.5 * rnd(), node: y.node, r: rnd(), len: L0, width: L0 * 0.5, profile: y.shape, petiole: 0.1, droop: 0.3, fold: 0.15, curl: 0.15, rows: 6, cols: 2 }));
      for (const s of y.side) for (let j = 0; j < 3; j++) out.push(blade({ base: s.p, a: s.a + j * 2.1, e: 0.3 + 0.4 * rnd(), node: s.node, r: rnd(), len: L0 * 0.9, width: L0 * 0.45, profile: y.shape, petiole: 0.1, droop: 0.3, fold: 0.15, rows: 5, cols: 2 }));
    }
    for (let i = 0, nl = Math.round(20 * (K.branchDensity ?? 1)); i < nl; i++) { const a = rnd() * TAU, d = spread * 1.05 * Math.sqrt(rnd());   /* leaf litter */
      out.push(blade({ base: [x + Math.cos(a) * d, 0.012, z + Math.sin(a) * d], a: rnd() * TAU, e: 0.02, node: young[0].node, r: rnd(), len: 0.07 + 0.08 * rnd(), width: 0.045, type: BLADE.wood, profile: 'ovate', petiole: 0, droop: 0, fold: 0, curl: 0.3, rows: 4, cols: 2, face: [0, 1, 0] })); }
    return out;
  };
  return finish('seedlings', R, seed, { trunks, blades, lodScale: Math.max(1, spread * 2 / 15 / 0.3 * 0.8) });
}

/* ---------- Piper (the black pepper shrub): arching jointed stems, glossy leaves in alternate pairs of sides, and pendant spikes of berries, three tapes each */
function describePiper({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, stems = [];
  widen(R, x, z, 1.6 * sc, H);
  const trunks = (G, desc, rnd) => {
    stems.length = 0;
    for (let s = 0, ns = Math.max(2, Math.round(P0.stems * (K.branchDensity ?? 1) * (0.6 + 0.5 * age))); s < ns; s++) {
      const a = rnd() * TAU, off = (0.04 + 0.25 * rnd()) * sc, h = H * (0.65 + 0.35 * rnd()), reach = H * (0.2 + 0.3 * rnd()), n = 10, pts = [], bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off, kz = 0.03 * sc;
      for (let k = 0; k <= n; k++) { const t = k / n, kink = (k % 2 ? 1 : -1) * kz * t; pts.push([bx + Math.cos(a) * reach * t * t + Math.cos(a + 1.57) * kink, (k ? 0 : -0.1) + h * Math.sin(t * 1.35) / Math.sin(1.35), bz + Math.sin(a) * reach * t * t + Math.sin(a + 1.57) * kink]); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.013 * sc * (K.trunkGirth ?? 1), 0.007 * sc); stems.push({ first, pts, n, a });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc;
    for (const s of stems) for (let k = 2; k <= s.n; k++) {
      const side = k % 2 ? 1 : -1, L = ls * (0.8 + 0.4 * rnd()) * (1 - 0.25 * k / s.n);
      out.push(blade({ base: s.pts[k], a: s.a + side * (1.1 + 0.4 * rnd()), e: 0.15 + 0.35 * rnd(), node: s.first + k, r: rnd(), len: L, width: L * 0.62, profile: 'heart', petiole: 0.06, droop: 0.4, fold: 0.14, curl: 0.18, rows: 10, cols: 3, damage: (K.tatter ?? 0.35) * 0.4 * rnd() }));
      if (k >= 5 && rnd() < 0.5 * P0.spikes / 3 * (0.4 + 1.2 * age)) { const sl = (0.16 + 0.1 * rnd()) * sc, q = s.pts[k], ba = s.a + side * 0.6 + rnd();
        for (let j = 0; j < 3; j++) out.push(blade({ base: q, a: ba + j * TAU / 3, e: -1.35, node: s.first + k, r: rnd(), len: sl, width: 0.011 * sc, type: BLADE.bract, profile: 'strap', petiole: 0, droop: 0.1, fold: 0.9, rows: 6, cols: 1 })); }
    }
    return out;
  };
  return finish('piper', R, seed, { trunks, blades, lodScale: 1.3 });
}

/* ---------- Psychotria (hot lips): upright stems with opposite pairs of big glossy leaves, and at the tip two cupped red bracts facing each other like lips */
function describePsychotria({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, stems = [];
  widen(R, x, z, 1.2 * sc, H);
  const trunks = (G, desc, rnd) => {
    stems.length = 0;
    for (let s = 0, ns = Math.max(1, Math.round(P0.stems * (K.branchDensity ?? 1))); s < ns; s++) {
      const a = rnd() * TAU, off = (0.05 + 0.35 * rnd()) * sc, h = H * (0.7 + 0.3 * rnd()), lean = (rnd() - 0.4) * 0.2, n = 9, pts = [], bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off;
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push([bx + Math.cos(a) * lean * h * t * t, (k ? 0 : -0.1) + h * t, bz + Math.sin(a) * lean * h * t * t]); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.016 * sc * (K.trunkGirth ?? 1), 0.009 * sc); stems.push({ first, pts, n, a0: rnd() * TAU });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * sc, lips = (q, node, ang, sz) => { for (const sd of [0, 1]) { const aa = ang + sd * Math.PI;
      out.push(blade({ base: [q[0] + Math.cos(aa) * 0.01 * sc, q[1], q[2] + Math.sin(aa) * 0.01 * sc], a: aa, e: 1.0, node, r: rnd(), len: sz, width: sz * 0.62, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: -0.05, fold: 0.5, curl: 0.95, rows: 8, cols: 3, face: [Math.cos(aa), 0.3, Math.sin(aa)] })); } };
    for (const s of stems) {
      for (let k = 2; k < s.n; k++) for (let sd = 0; sd < 2; sd++) { const L = ls * (0.8 + 0.4 * rnd()) * (1 - 0.3 * k / s.n);
        out.push(blade({ base: s.pts[k], a: s.a0 + (k % 2) * Math.PI / 2 + sd * Math.PI, e: 0.45 - 0.2 * k / s.n, node: s.first + k, r: rnd(), len: L, width: L * 0.46, profile: 'ovate', petiole: 0.08, droop: 0.35, fold: 0.14, curl: 0.12, rows: 11, cols: 3, damage: (K.tatter ?? 0.35) * 0.4 * rnd() })); }
      if (age > 0.25) lips(s.pts[s.n], s.first + s.n, s.a0, 0.1 * sc * (0.7 + 0.5 * age));
      if (age > 0.55) lips(s.pts[s.n - 1], s.first + s.n - 1, s.a0 + 1.4, 0.075 * sc);
    }
    return out;
  };
  return finish('psychotria', R, seed, { trunks, blades, lodScale: 1.4 });
}

/* ---------- sword fern (Nephrolepis): a shuttlecock of long upright pinnate fronds arching at the tips, and runners over the floor each ending in a small new plant */
function describeSwordfern({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, kids = []; let base = -1;
  widen(R, x, z, 1.1 * sc, H);
  const trunks = (G, desc, rnd) => {
    kids.length = 0;
    base = chain(G, [[x, -0.05, z], [x, 0.05 * sc, z]], -1, F.TRUNK, 0, 0.03 * sc, 0.026 * sc);
    for (let r = 0, nr = Math.round(3 * (0.4 + age)); r < nr; r++) { const a = rnd() * TAU, L = (0.45 + 0.45 * rnd()) * sc, pts = [];
      for (let k = 1; k <= 5; k++) { const u = k / 5; pts.push([x + Math.cos(a) * L * u, 0.012, z + Math.sin(a) * L * u]); }
      kids.push({ node: chain(G, pts, base, F.TRUNK, 0, 0.006, 0.005), p: pts[4], a }); }
  };
  const blades = (G, desc, rnd) => {
    const out = [], Pm = { rise: 1.05, frondLen: P0.len * sc * (K.leafSize ?? 1), frondWidth: 0.11 * sc, leaflets: 38, droop: 0.62, fold: 0.18, petiole: 0.08, tatter: K.tatter ?? 0.35 }, nf = Math.max(6, Math.round(P0.fronds * (K.branchDensity ?? 1) * (0.6 + 0.6 * age))), q = [x, 0.05 * sc, z];
    for (let i = 0; i < nf; i++) out.push(frond(Pm, { base: q, a: i * GOLDEN, age: i / nf, dead: i > nf - 2 && age > 0.8, node: base, rnd, scale: 0.85 + 0.3 * rnd() }));
    for (const k of kids) for (let j = 0; j < 3; j++) out.push(frond({ ...Pm, frondLen: 0.28 * sc, frondWidth: 0.05 * sc, leaflets: 16 }, { base: k.p, a: k.a + j * 2.1, age: 0.3 + 0.3 * j, dead: false, node: k.node, rnd, scale: 1 }));
    return out;
  };
  return finish('swordfern', R, seed, { trunks, blades, lodScale: 1.3 });
}

/* ---------- slime mold: a yellow plasmodium flowing over the floor in a network of veins that fork and thin, broad sheets at the fronts, and a dusting of small spore heads */
function describeSlime({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, reach = P0.reach * (K.crownWidth ?? 1), veins = [], fronts = [];
  widen(R, x, z, reach * 1.1, 0.3);
  const trunks = (G, desc, rnd) => {
    veins.length = 0; fronts.length = 0;
    const path = (sx, sz, a0, len, r0, n, parent, depth) => {
      const pts = []; let a = a0, px = parent >= 0 ? sx + Math.cos(a0) * 0.012 : sx, pz = parent >= 0 ? sz + Math.sin(a0) * 0.012 : sz;   /* a branch starts a hand's width off its parent's node, never on it (a zero-length tube has no normal) */
      for (let k = 0; k <= n; k++) { const r = r0 * (1 - 0.5 * k / n); pts.push([px, r * 0.85, pz]); a += (rnd() - 0.5) * 0.7; px += Math.cos(a) * len / n; pz += Math.sin(a) * len / n; }
      const first = G.n; chain(G, pts, parent, F.TRUNK, 0, r0, r0 * 0.5); const end = G.n - 1;
      for (let k = 0; k <= n; k++) veins.push({ node: first + k, p: pts[k] });
      fronts.push({ node: end, p: pts[n], a });
      if (depth < 2) for (let b = 2; b < n - 1; b += 2) if (rnd() < 0.65) path(pts[b][0], pts[b][2], a0 + (rnd() < 0.5 ? 1 : -1) * (0.6 + 0.7 * rnd()), len * (0.45 + 0.2 * rnd()), r0 * 0.62, 5, first + b, depth + 1);
    };
    for (let i = 0, na = Math.max(3, Math.round(P0.arms * (K.branchDensity ?? 1) * (0.6 + 0.6 * age))); i < na; i++) path(x, z, i * TAU / na + rnd() * 0.5, reach * (0.7 + 0.5 * rnd()) * (0.5 + 0.7 * age), 0.0075 * (0.7 + 0.5 * age), 9, -1, 0);
  };
  const blades = (G, desc, rnd) => {
    const out = [];
    for (const f of fronts) for (let j = 0; j < 2; j++) out.push(blade({ base: [f.p[0], 0.006, f.p[2]], a: f.a + (j ? 0.5 : -0.5), e: 0.01, node: f.node, r: rnd(), len: (0.06 + 0.06 * rnd()) * (0.6 + age), width: 0.06 * (0.6 + age), type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0, fold: 0, curl: 0.15, rows: 5, cols: 3, face: [0, 1, 0] }));
    for (let i = 0, ns = Math.round(36 * (0.3 + age)); i < ns; i++) { const v = veins[Math.floor(rnd() * veins.length)];   /* spore heads: tiny stalked domes on the veins */
      out.push(blade({ base: [v.p[0], v.p[1] + 0.004, v.p[2]], a: rnd() * TAU, e: 1.45, node: v.node, r: rnd(), len: 0.02 + 0.02 * rnd(), width: 0.018, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0.05, fold: 0.8, curl: 0.5, rows: 4, cols: 2 })); }
    return out;
  };
  return finish('slime', R, seed, { trunks, blades, lodScale: 1.8 });
}

/* the engine leaves wood thinner than K.woodMin (0.007 m) to the leaf sprays; these plants have no sprays and their thin stems, stalks, runners and veins are the geometry, so the floor drops to 2 mm */
const thin = (f) => (o) => f({ ...o, K: { ...o.K, woodMin: Math.min(o.K.woodMin ?? 0.007, 0.002) } });
export const B3_BY_KIND = Object.fromEntries(Object.entries({ anthurium: describeAnthurium, begonia: describeBegonia, costus: describeCostus, cycad: describeCycad, rafflesia: describeRafflesia, stinkhorn: describeStinkhorn, bactris: describeBactris, dieff: describeDieff, caladium: describeCaladium, seedlings: describeSeedlings, piper: describePiper, psychotria: describePsychotria, swordfern: describeSwordfern, slime: describeSlime }).map(([k, f]) => [k, thin(f)]));
