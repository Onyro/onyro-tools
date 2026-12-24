// understorey-litter.js: THE FOREST FLOOR'S LITTER. @part job: litter patches on the grove engine: broken twigs, bark pieces and curls, fallen wood and broken branches, fallen leaves of six kinds (broad tropical, oak, maple, palm frond pieces, a tropical and a temperate mix) Eight members of the grove engine, each a record here plus a describe function, grown and meshed by trees.js exactly as the jungle members of understorey.js and understorey-b3.js, so each is a botany species of its own: Add, the brush, carpet layers and clusters, the playground, the Library item and the whole-woods meshlet route all come with it. A member is a PATCH lying on the ground (radius 1 to 1.4 m, 0.1 m deep), many tiny pieces in drifts that thin to the rim, so a carpet of patches covers the floor without a bare gap. Every one draws as a SOLID CROWN on meshlets (desc.solidBlades, blade-crown.js: opaque, each leaf with its real back face, colour in attributes, no cut-out, no alpha test); twigs, bark chunks and wood are tubes of the engine's own bark (the species' bark rows copy the jungle trees', so the pieces match their trees). Colours: a fresh leaf takes the Leaf colours (shade, sun), an accent leaf (autumn red, a late flush) the Blossom colour, a dry leaf the palette's dry brown; how many of each: the age dial (dry), the species' accent share. Knobs (the grove's own, one name each): age (dry, grey, more broken), fullness and leafDensity (how many pieces), leafSize, leafCup (how crumpled and curled), tatter (holes: torn strips, lobes gone, skeleton leaves), crown (patch width), girth (thicker pieces), clumping (drifts against even), moss (on wood), broken (snapped share of fallen wood). UNDER_LITTER the records (grove keys), merged into the grove's SPECIES by understorey.js LITTER_BY_KIND kind -> describe function
import { SPECIES } from './jungle-species.js';
import { BLADE } from './trees.js';
import { chain } from './palms.js';
import { TAU, norm, plant, blade, rootOf, stubEnd } from './under-kit.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const bloom = (colour) => ({ share: 0, colour });
/* the node flag of a litter piece: the engine's twig flag, not its trunk flag (a trunk chain has 16 sides or more at full detail; these are sticks lying on the floor) */
const TWIG = 4;

export const UNDER_LITTER = {
  litterTwigs: plant({ label: 'Broken twigs', height: 1, gloss: 0.1, greenStem: 0, bloom: bloom('#8a6a3a'), under: { kind: 'twigs', count: 56, spread: 1.15 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.25, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
  litterBark: plant({ label: 'Bark pieces and curls', height: 1, gloss: 0.1, greenStem: 0, bloom: bloom('#7a5a3a'), under: { kind: 'barks', count: 30, spread: 1.1 }, trunk: { radius: 0.02, lumps: 0 }, bark: { scale: 0.3, furrow: 0.32, plates: 0.55, upper: 2, rings: 0 }, tint: { bark: [1.1, 0.98, 0.88] } }),
  litterWood: plant({ label: 'Fallen wood and broken branches', height: 1, gloss: 0.1, greenStem: 0, bloom: bloom('#8a7a5a'), under: { kind: 'deadwood', count: 7, spread: 1.4 }, trunk: { radius: 0.02, lumps: 0.18 }, bark: { scale: 0.33, furrow: 0.4, plates: 0.5, upper: 2, rings: 0 }, tint: { bark: [0.95, 0.88, 0.78] } }),
  litterBroad: plant({ label: 'Fallen broad leaves', height: 1, gloss: 0.35, greenStem: 0, bloom: bloom('#b8822a'), under: { kind: 'leaves', shape: 'broad', count: 230, spread: 1.25, accent: 0.18 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
  litterOak: plant({ label: 'Fallen oak leaves', height: 1, gloss: 0.3, greenStem: 0, bloom: bloom('#a8501e'), under: { kind: 'leaves', shape: 'oak', count: 120, spread: 1.15, accent: 0.3 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
  litterMaple: plant({ label: 'Fallen maple leaves', height: 1, gloss: 0.3, greenStem: 0, bloom: bloom('#c03a1a'), under: { kind: 'leaves', shape: 'maple', count: 120, spread: 1.15, accent: 0.34 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
  /* the petals under a cherry in bloom, all in the Blossom colour */
  litterPetals: plant({ label: 'Fallen cherry petals', height: 1, gloss: 0.1, greenStem: 0, bloom: bloom('#fbf3f4'), under: { kind: 'leaves', shape: 'petals', count: 1100, spread: 1.3, accent: 1 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
  litterPalm: plant({ label: 'Fallen palm fronds', height: 1, gloss: 0.35, greenStem: 0, bloom: bloom('#8a6a2a'), under: { kind: 'leaves', shape: 'palm', count: 16, spread: 1.4, accent: 0 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
  litterTropical: plant({ label: 'Tropical leaf litter', height: 1, gloss: 0.3, greenStem: 0, bloom: bloom('#a8662a'), under: { kind: 'leaves', shape: 'tropical', count: 270, spread: 1.3, accent: 0.2 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
  litterForest: plant({ label: 'Forest leaf litter', height: 1, gloss: 0.3, greenStem: 0, bloom: bloom('#b0561e'), under: { kind: 'leaves', shape: 'forest', count: 230, spread: 1.25, accent: 0.28 }, bark: { scale: 0.12, furrow: 0.3, plates: 0.2, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.92, 0.82] } }),
};

/* ---------- shared pieces ---------- */
/** the patch's footprint, for the carpet and the density grid (like the mats of understorey-b3.js) */
const widen = (R, x, z, r, h) => { R.env = { y0: 0, y1: h, s: () => 0.6, axis: () => [x, z], box: [x - r, 0, z - r, x + r, h * 2, z + r] }; };
const gauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 1.6;
/** a scatter inside the patch: a few drifts and an even share, thick to 0.55 R and thinning to the rim, so patches placed side by side leave no seam */
function scatterer(rnd, R, clump) {
  const nc = Math.max(1, Math.round(1 + 4 * clump)), cs = Array.from({ length: nc }, () => { const a = rnd() * TAU, d = R * 0.7 * Math.sqrt(rnd()); return [Math.cos(a) * d, Math.sin(a) * d, R * (0.28 + 0.3 * rnd())]; });
  return () => {
    for (let t = 0; t < 14; t++) {
      let px, pz;
      if (clump <= 0.05 || rnd() < 0.4) { const a = rnd() * TAU, d = R * Math.sqrt(rnd()); px = Math.cos(a) * d; pz = Math.sin(a) * d; }
      else { const c = cs[Math.floor(rnd() * nc)]; px = c[0] + gauss(rnd) * c[2]; pz = c[1] + gauss(rnd) * c[2]; }
      const d = Math.hypot(px, pz) / R; if (d < 1.08 && rnd() < 1 - smooth(0.55, 1.08, d)) return [px, pz];
    }
    return [0, 0];
  };
}
/** one broken twig lying on the floor: a bent chain tapering to a snapped end, with forks (each snapped short); returns the node range and its tip */
function twigPiece(G, rnd, o, depth = 0) {
  const n = Math.max(3, Math.round(o.L / (0.1 * o.sc))), first = G.n, pts = []; let a = o.a, px = o.x, pz = o.z;
  const lift = o.lift ?? (rnd() < 0.3 ? 0.05 * o.L * rnd() : 0);
  for (let k = 0; k <= n; k++) { const u = k / n; pts.push([px, k ? Math.max(o.r * (1 - 0.5 * u) * 0.9, o.y0 + o.r * 0.9 + lift * u * u) : -0.004, pz]); a += (rnd() - 0.5) * o.bend; px += Math.cos(a) * o.L / n; pz += Math.sin(a) * o.L / n; }
  const tip = stubEnd(G, chain(G, pts, -1, TWIG, 0, o.r, o.r * 0.45));
  if (depth < 1) for (let k = 2; k < n; k++) if (rnd() < o.fork) {
    const side = rnd() < 0.5 ? 1 : -1, b = a + side * (0.5 + 0.6 * rnd()), q = pts[k];
    twigPiece(G, rnd, { ...o, x: q[0] + Math.cos(b) * 0.012, z: q[2] + Math.sin(b) * 0.012, a: b, L: o.L * (0.25 + 0.3 * rnd()), r: o.r * 0.55, y0: q[1] - o.r * 0.5, fork: 0 }, depth + 1);
  }
  return { first, tip, pts, a };
}
/** a few dry leaf fragments caught among the pieces (the bark of the crown route needs wood, a litter patch needs a leaf or two) */
const scrap = (out, rnd, node, p, size, n) => { for (let i = 0; i < n; i++) out.push(blade({ base: [p[0] + (rnd() - 0.5) * size * 2, 0.006 + 0.004 * rnd(), p[2] + (rnd() - 0.5) * size * 2], a: rnd() * TAU, e: 0.03, node, r: rnd(), len: size * (0.6 + 0.8 * rnd()), width: size * (0.4 + 0.3 * rnd()), type: BLADE.wood, profile: 'ovate', petiole: 0, droop: 0.1, fold: -0.2, curl: -0.4, rows: 4, cols: 1, face: [0, 1, 0] })); };

/* ---------- broken twigs: sticks lying criss-cross, forked, snapped at both ends, a few dry leaf scraps among them ---------- */
function describeTwigs({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, spread = P0.spread * (K.crownWidth ?? 1) * sc, girth = K.trunkGirth ?? 1;
  widen(R, x, z, spread * 1.1, H);
  const tops = [];
  const trunks = (G, desc, rnd) => {
    tops.length = 0; const at = scatterer(rnd, spread, K.clumping ?? 1), n = Math.max(6, Math.round(P0.count * (K.branchDensity ?? 1) * (K.leafDensity ?? 1) * 0.9));
    for (let i = 0; i < n; i++) {
      const [px, pz] = at(), long = Math.pow(rnd(), 1.8), L = (0.1 + 0.55 * long) * sc * (0.85 + 0.3 * (1 - age) + (K.leafSize ?? 1) * 0.15) * 0.9, r = (0.0016 + 0.0055 * Math.pow(rnd(), 1.2)) * sc * girth * (0.8 + 0.4 * age);
      const t = twigPiece(G, rnd, { x: x + px, z: z + pz, a: rnd() * TAU, L, r, sc, bend: 0.5 + 0.5 * (K.gnarl ?? 1) * 0.6, fork: 0.28 * (K.fineTwigs ?? 1) + 0.12, y0: 0.0035 * rnd() * (1 + 3 * rnd() * rnd()) });
      tops.push({ node: t.tip, p: t.pts[t.pts.length - 1] });
    }
  };
  const blades = (G, desc, rnd) => { const out = [], ls = (K.leafSize ?? 1) * sc; for (let i = 0, nl = Math.round(14 * (K.leafDensity ?? 1) * (0.4 + age)); i < nl; i++) { const t = tops[Math.floor(rnd() * tops.length)]; scrap(out, rnd, t.node, t.p, 0.03 * ls * (0.6 + 0.8 * rnd()), 1); } return out; };
  return { key: `under|litter-twigs|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: Math.max(1, spread * 2 / 15 / 0.3 * 0.8) };
}

/* ---------- bark pieces and curls: half-sunk rolls and slabs of the trees' own bark (tubes), and thin curled sheets and strips ---------- */
function describeBarks({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, spread = P0.spread * (K.crownWidth ?? 1) * sc, girth = K.trunkGirth ?? 1, cup = clamp(0.35 + 0.65 * (K.leafCup ?? 0), 0, 1);
  const chunkShare = clamp(0.28 + 0.5 * (girth - 1) + 0.25 * (1 - cup) - 0.2 * (K.tatter ?? 0.35), 0.1, 0.8), tops = [];
  widen(R, x, z, spread * 1.1, H);
  const trunks = (G, desc, rnd) => {
    tops.length = 0; const at = scatterer(rnd, spread, K.clumping ?? 1), n = Math.max(4, Math.round(P0.count * (K.branchDensity ?? 1) * (K.leafDensity ?? 1)));
    for (let i = 0, nc = Math.max(3, Math.round(n * chunkShare * 0.55)); i < nc; i++) {   /* chunks and rolls: short, fat, half sunk, both ends blunt */
      const [px, pz] = at(), L = (0.12 + 0.3 * rnd()) * sc * (K.leafSize ?? 1), r = (0.02 + 0.04 * rnd()) * sc * girth, a = rnd() * TAU, ca = Math.cos(a), sa = Math.sin(a), y = r * 0.42, m = 3, pts = [], first = G.n;
      pts.push([x + px - ca * (L * 0.5 + 0.012), -0.004, z + pz - sa * (L * 0.5 + 0.012)]);
      for (let k = 0; k <= m; k++) { const u = k / m - 0.5; pts.push([x + px + ca * L * u, y + 0.2 * r * Math.sin(u * 6 + i), z + pz + sa * L * u]); }
      G.fixR ??= []; let par = -1; pts.forEach((q, k) => { par = G.add(q[0], q[1], q[2], par, TWIG, 0); const t = k / (pts.length - 1); G.fixR[par] = k === 0 ? r * 0.12 : r * (0.78 + 0.22 * Math.sin(Math.PI * t) + 0.06 * Math.sin(i * 3 + k)) * (k === pts.length - 1 ? 0.7 : 1); });
      stubEnd(G, par); tops.push({ node: first + 1, p: pts[1] });
    }
    for (let i = 0; i < 3; i++) { const [px, pz] = at(); twigPiece(G, rnd, { x: x + px, z: z + pz, a: rnd() * TAU, L: 0.2 * sc, r: 0.0025 * sc, sc, bend: 0.5, fork: 0.2, y0: 0 }); }   /* a stick or two among them */
    if (!tops.length) tops.push({ node: 0, p: [x, 0, z] });
  };
  const blades = (G, desc, rnd) => {
    const out = [], at = scatterer(rnd, spread, K.clumping ?? 1), n = Math.round(P0.count * (K.branchDensity ?? 1) * (K.leafDensity ?? 1) * (1 - chunkShare) * 2.2), ls = (K.leafSize ?? 1) * sc, dry = smooth(0.35, 0.95, age);
    for (let i = 0; i < n; i++) {
      const [px, pz] = at(), roll = rnd() < 0.4 + 0.4 * cup, L = (roll ? 0.1 + 0.28 * rnd() : 0.14 + 0.3 * rnd()) * ls, w = L * (roll ? 0.1 + 0.1 * rnd() : 0.15 + 0.17 * rnd()), t = tops[i % tops.length], c = cup * (0.6 + 0.6 * rnd());
      out.push(blade({ base: [x + px, 0.004 + w * 0.55 * c + 0.008 * rnd(), z + pz], a: rnd() * TAU, e: 0.02 + 0.05 * c * rnd(), node: t.node, r: rnd(), len: L, width: w, type: rnd() < dry * 0.5 ? BLADE.wood : BLADE.entire, profile: roll ? 'strap' : 'oblong', petiole: 0, droop: lerp(0.1, -0.1, c) * (0.5 + rnd()), fold: -(0.2 + 0.5 * c) * (0.5 + 0.5 * rnd()), curl: -(0.3 + 0.7 * c) * (0.5 + 0.5 * rnd()), twist: (rnd() - 0.5) * 1.0 * c, rows: roll ? 6 : 5, cols: 2, face: [0, 1, 0] }));
    }
    return out;
  };
  return { key: `under|litter-bark|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: Math.max(1, spread * 2 / 15 / 0.3 * 0.8) };
}

/* ---------- fallen wood and broken branches: forked boughs lying where they fell (snapped at both ends), rotten chunks, split log halves, with brackets of shelf fungus when old and moss on their backs ---------- */
function describeDeadwood({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, spread = P0.spread * (K.crownWidth ?? 1) * sc, girth = K.trunkGirth ?? 1, broken = K.broken ?? 0.2;
  widen(R, x, z, spread * 1.3, H);
  const pieces = [];
  const trunks = (G, desc, rnd) => {
    pieces.length = 0; const at = scatterer(rnd, spread, 0.5 * (K.clumping ?? 1)), n = Math.max(2, Math.round(P0.count * (K.branchDensity ?? 1) * (0.55 + 0.7 * (K.leafDensity ?? 1) * 0.5 + 0.3 * age)));
    for (let i = 0; i < n; i++) {
      const [px, pz] = at(), roll = rnd(), a = rnd() * TAU;
      if (roll < 0.5 - 0.25 * broken) {   /* a bough: a long bent bough with forks, snapped ends */
        const L = (0.7 + 1.6 * rnd()) * sc * (0.8 + 0.3 * (K.crownWidth ?? 1)), r = (0.014 + 0.034 * rnd()) * sc * girth * (0.8 + 0.4 * age);
        const t = twigPiece(G, rnd, { x: x + px, z: z + pz, a, L, r, sc, bend: 0.22 + 0.25 * (K.gnarl ?? 1), fork: 0.32 + 0.2 * (K.fineTwigs ?? 1), y0: 0, lift: 0.05 * L * rnd() });
        pieces.push({ node: t.first + 2, p: t.pts[2], r, long: true });
      } else if (roll < 0.82 - 0.1 * broken) {   /* a chunk: a rotten block of trunk, both ends broken, half sunk */
        const L = (0.2 + 0.4 * rnd()) * sc, r = (0.06 + 0.08 * rnd()) * sc * girth, ca = Math.cos(a), sa = Math.sin(a), y = r * (0.7 - 0.2 * age), pts = [], first = G.n;
        pts.push([x + px - ca * (L * 0.5 + 0.02), -0.01, z + pz - sa * (L * 0.5 + 0.02)]); for (let k = 0; k <= 3; k++) { const u = k / 3 - 0.5; pts.push([x + px + ca * L * u, y + 0.1 * r * Math.sin(u * 8 + i), z + pz + sa * L * u]); }
        G.fixR ??= []; let par = -1; pts.forEach((q, k) => { par = G.add(q[0], q[1], q[2], par, TWIG, 0); G.fixR[par] = k === 0 ? r * 0.1 : r * (0.9 + 0.12 * Math.sin(i * 5 + k * 2) - 0.1 * age * (k % 2)); });
        stubEnd(G, par); pieces.push({ node: first + 2, p: pts[2], r, long: false, dirA: a });
      } else {   /* a split log: two halves lying a hand apart, one a little shorter */
        const L = (0.35 + 0.5 * rnd()) * sc, r = (0.05 + 0.06 * rnd()) * sc * girth, off = r * 2.15, nx = -Math.sin(a), nz = Math.cos(a), ca = Math.cos(a), sa = Math.sin(a);
        for (let h = 0; h < 2; h++) {
          const pts = [], first = G.n, sh = h ? 0.82 : 1, rr = r * (h ? 0.9 : 1), ox = x + px + nx * off * (h - 0.5) + ca * (h ? 0.03 : 0), oz = z + pz + nz * off * (h - 0.5) + sa * (h ? 0.03 : 0), yaw = a + (h ? 0.07 : -0.05), cy = Math.cos(yaw), sy = Math.sin(yaw);
          pts.push([ox - cy * (L * 0.5 * sh + 0.02), -0.01, oz - sy * (L * 0.5 * sh + 0.02)]); for (let k = 0; k <= 3; k++) { const u = (k / 3 - 0.5) * sh; pts.push([ox + cy * L * u, rr * 0.62, oz + sy * L * u]); }
          G.fixR ??= []; let par = -1; pts.forEach((q, k) => { par = G.add(q[0], q[1], q[2], par, TWIG, 0); G.fixR[par] = k === 0 ? rr * 0.1 : rr * (0.92 + 0.1 * Math.sin(h * 4 + k * 2.3)); });
          stubEnd(G, par); pieces.push({ node: first + 2, p: pts[2], r: rr, long: false, dirA: yaw });
        }
      }
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], nb = Math.round((3 + 12 * smooth(0.3, 1, age)) * (K.branchDensity ?? 1));
    for (let f = 0; f < nb && pieces.length; f++) {   /* shelf fungus: tiers of brackets on a chunk's flank, and dry leaf scraps heaped against it */
      const q = pieces[Math.floor(rnd() * pieces.length)]; if (q.long) continue; const a = rnd() * TAU, tiers = 1 + Math.floor(rnd() * 3);
      for (let t = 0; t < tiers; t++) { const s = (0.05 + 0.07 * rnd()) * (0.7 + 0.5 * age) * sc; out.push(blade({ base: [q.p[0] + Math.cos(a) * q.r * 0.9, q.p[1] + q.r * (0.3 + 0.3 * t), q.p[2] + Math.sin(a) * q.r * 0.9], a, e: 0.08, node: q.node, r: rnd(), len: s, width: s * 0.75, type: BLADE.wood, profile: 'oblong', petiole: 0, droop: -0.05, fold: 0, curl: 0.55, rows: 4, cols: 2, face: [0, 1, 0] })); }
    }
    for (let i = 0; i < 6 && pieces.length; i++) { const q = pieces[Math.floor(rnd() * pieces.length)]; scrap(out, rnd, q.node, q.p, 0.05 * sc * (0.6 + 0.8 * rnd()), 2); }
    return out;
  };
  return { key: `under|litter-wood|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: Math.max(1, spread * 2 / 15 / 0.3 * 0.9) };
}

/* ---------- fallen leaves ---------- */
/** how crumpled: flat and domed (edges down) through cupped to rolled and twisted, per leaf */
const bend = (cu, r, r2) => ({ droop: lerp(0.12, -0.14 * (0.35 + 0.65 * r), cu), fold: lerp(0.12, -(0.2 + 0.4 * r2), cu), curl: lerp(0.1, -(0.3 + 0.6 * r), cu), twist: (r2 - 0.5) * 1.6 * cu, e: 0.02 + 0.07 * cu * r });
/** one fallen leaf of a shape, lying at p with yaw; kind 'fresh' (Leaf colours), 'accent' (Blossom colour) or 'dry' (the palette's dry). Lobed shapes are several flat blades from one point (the lobes laid over a midrib), each its own small crumple. */
function leaf(out, o) {
  const { rnd, node, shape, L, kind, cu, tat, skel, stack } = o, type = kind === 'dry' ? BLADE.wood : kind === 'accent' ? BLADE.bract : BLADE.entire, b = (cuK = 1) => bend(cu * cuK, rnd(), rnd());
  const y0 = 0.0035 + stack + L * 0.05 * cu, p = [o.x, y0, o.z], yaw = o.yaw, ca = Math.cos(yaw), sa = Math.sin(yaw);
  const add = (base, a, len, width, profile, rows, cols, extra = {}) => { const k = b(extra.cuK ?? 1); out.push(blade({ base, a, e: k.e, node, r: rnd(), len, width, type, profile, petiole: extra.petiole ?? 0, droop: k.droop, fold: k.fold, curl: k.curl, twist: k.twist, rows, cols, face: [0, 1, 0] })); };
  if (shape === 'petals') add(p, yaw, L, L * 0.36, 'heart', 2, 1);
  else if (shape === 'broad') {
    const profile = ['ovate', 'ovate', 'oblong', 'heart'][Math.floor(rnd() * 4)], w = L * (0.2 + 0.08 * rnd()), big = L > 0.22, rows = big ? 7 : 5, cols = big ? 2 : 1;
    if (skel) { skeleton(out, o, type, y0); return; }
    if (tat > 0.55 && L > 0.15) {   /* torn along the veins into strips (banana and heliconia fall like this), fanned a little */
      const k = 2 + Math.floor(rnd() * 2), sw = w / k;  /* a strip's half width */
      for (let i = 0; i < k; i++) { const s = (i - (k - 1) / 2), off = s * sw * 2.1, ang = yaw + s * 0.13; add([p[0] - sa * off, y0 + 0.0008 * i, p[2] + ca * off], ang, L * (0.8 + 0.2 * rnd()), sw * 0.95, profile, rows, 1, { petiole: 0.1, cuK: 0.8 }); }
    } else add(p, yaw, L, w, profile, rows, cols, { petiole: 0.1 });
  } else if (shape === 'oak') {
    if (skel) { skeleton(out, o, type, y0); return; }
    add(p, yaw, L, L * 0.15, 'oblong', 5, 1, { petiole: 0.12, cuK: 0.7 });
    const us = [0.3, 0.5, 0.7], lens = [0.28, 0.34, 0.26], wids = [0.11, 0.12, 0.1];
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
      if (rnd() < tat * 0.5) continue;   /* eaten or torn away */
      const u = us[i] * L, q = [p[0] + ca * u - sa * sd * L * 0.04, y0 + 0.0011 * (i + 1), p[2] + sa * u + ca * sd * L * 0.04];
      add(q, yaw + sd * (1.15 - 0.2 * i), L * lens[i] * (0.85 + 0.3 * rnd()), L * wids[i], 'ovate', 3, 1, { cuK: 0.6 });
    }
    add([p[0] + ca * L * 0.93, y0 + 0.0014, p[2] + sa * L * 0.93], yaw, L * 0.24, L * 0.1, 'ovate', 3, 1, { cuK: 0.6 });
  } else if (shape === 'maple') {
    if (skel) { skeleton(out, o, type, y0); return; }
    const az = [-1.25, -0.62, 0, 0.62, 1.25], ln = [0.55, 0.85, 1, 0.85, 0.55], wd = [0.1, 0.16, 0.19, 0.16, 0.1];
    add(p, yaw + Math.PI, L * 0.6, L * 0.05, 'strap', 3, 1, { cuK: 0.4 });   /* the stalk */
    for (let i = 0; i < 5; i++) { if (i !== 2 && rnd() < tat * 0.45) continue; add([p[0], y0 + 0.0011 * (i + 1), p[2]], yaw + az[i], L * ln[i] * (0.9 + 0.2 * rnd()), L * wd[i], 'ovate', 4, 1, { cuK: 0.65 }); }
  } else if (shape === 'palm') frondPiece(out, o, type, y0);
}
/** a skeleton leaf: the midrib and the veins left after the rest has rotted away */
function skeleton(out, o, type, y0) {
  const { rnd, node, L, yaw } = o, ca = Math.cos(yaw), sa = Math.sin(yaw), cu = o.cu * 0.5, k = bend(cu, rnd(), rnd());
  out.push(blade({ base: [o.x, y0, o.z], a: yaw, e: k.e, node, r: rnd(), len: L, width: L * 0.045, type, profile: 'strap', petiole: 0, droop: k.droop, fold: 0, curl: 0, twist: 0, rows: 4, cols: 1, face: [0, 1, 0] }));
  for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const u = (0.18 + 0.2 * i) * L; out.push(blade({ base: [o.x + ca * u, y0 + 0.001, o.z + sa * u], a: yaw + sd * (1.0 - 0.15 * i), e: 0.02, node, r: rnd(), len: L * (0.34 - 0.05 * i), width: L * 0.03, type, profile: 'strap', petiole: 0, droop: 0.1, fold: 0, curl: 0, rows: 3, cols: 1, face: [0, 1, 0] })); }
}
/** a piece of palm frond: the pinnate blade (leaflets as real triangles), snapped at one end, lying on its rachis (a thin tube) */
function frondPiece(out, o, type, y0) {
  const { rnd, node, L, yaw } = o, wid = L * (0.16 + 0.06 * rnd()), cu = o.cu * 0.4, k = bend(cu, rnd(), rnd());
  out.push(blade({ base: [o.x, y0 + 0.004, o.z], a: yaw, e: 0.04, node, r: rnd(), len: L, width: wid, type: BLADE.pinnate, profile: 'frond', petiole: 0.05, count: 12 + Math.floor(rnd() * 9), droop: k.droop * 0.4, fold: lerp(0.18, k.fold, cu), curl: 0, twist: k.twist * 0.3, rows: 7, cols: 2, face: [0, 1, 0] }));
  void type;
}

function describeLeaves({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, spread = P0.spread * (K.crownWidth ?? 1) * sc, ls = (K.leafSize ?? 1) * sc;
  const cup = clamp(0.28 + 0.72 * (K.leafCup ?? 0) + 0.25 * (age - 0.55), 0, 1), tat = K.tatter ?? 0.35, dryShare = clamp((age - 0.2) * 1.15, 0, 1) ** 1.3, accent = P0.accent ?? 0, shape = P0.shape;
  widen(R, x, z, spread * 1.1, H);
  const tops = [], palm = [];
  const trunks = (G, desc, rnd) => {
    tops.length = 0; palm.length = 0; const at = scatterer(rnd, spread, K.clumping ?? 1);
    if (shape === 'palm') {   /* the rachis of each frond piece: a thin tube along the leaflets' spine, snapped at its tip */
      for (let i = 0, n = Math.max(3, Math.round(P0.count * (K.branchDensity ?? 1) * (K.leafDensity ?? 1))); i < n; i++) {
        const [px, pz] = at(), L = (0.25 + 0.55 * rnd()) * ls * 1.3, a = rnd() * TAU, ca = Math.cos(a), sa = Math.sin(a), r = 0.0045 * (L / 0.5) + 0.002, pts = [];
        for (let k = 0; k <= 3; k++) { const u = k / 3; pts.push([x + px + ca * L * u, k ? 0.007 : -0.004, z + pz + sa * L * u]); }
        const nd = chain(G, pts, -1, TWIG, 0, r, r * 0.45); stubEnd(G, nd); palm.push({ x: x + px, z: z + pz, a, L, node: nd - 3 });
      }
    }
    for (let i = 0, n = shape === 'palm' ? 4 : 7; i < n; i++) { const [px, pz] = at(); const t = twigPiece(G, rnd, { x: x + px, z: z + pz, a: rnd() * TAU, L: (0.1 + 0.3 * rnd()) * sc, r: 0.002 * sc, sc, bend: 0.5, fork: 0.15, y0: 0 }); tops.push({ node: t.first + 1 }); }
  };
  const blades = (G, desc, rnd) => {
    const out = [], n = Math.max(shape === 'palm' ? 0 : 10, Math.round(P0.count * (K.branchDensity ?? 1) * (K.leafDensity ?? 1) * (shape === 'palm' ? 0 : 1))), at = scatterer(rnd, spread, K.clumping ?? 1), skelP = smooth(0.45, 1, tat) * 0.22 * (shape === 'palm' ? 0 : 1);
    const sizeOf = { broad: () => (0.12 + 0.26 * Math.pow(rnd(), 1.4)) * 1.15, oak: () => 0.14 + 0.1 * rnd(), maple: () => 0.13 + 0.1 * rnd(), petals: () => 0.022 + 0.012 * rnd() };
    for (let i = 0; i < n; i++) {
      const [px, pz] = at(); let sh = shape, L;
      if (shape === 'tropical') { sh = 'broad'; L = sizeOf.broad() * (rnd() < 0.25 ? 0.6 : 1); }
      else if (shape === 'forest') { const r = rnd(); sh = r < 0.3 ? 'oak' : r < 0.55 ? 'maple' : 'broad'; L = sh === 'broad' ? 0.08 + 0.1 * rnd() : sizeOf[sh](); }
      else L = sizeOf[sh]();
      const r2 = rnd(), kind = shape === 'petals' ? 'accent' : r2 < dryShare ? 'dry' : r2 < dryShare + (1 - dryShare) * accent ? 'accent' : 'fresh', t = tops[i % tops.length] ?? { node: 0 };
      leaf(out, { rnd, node: t.node, shape: sh, L: L * ls, kind, cu: clamp(cup * (0.55 + 0.9 * rnd()) * (kind === 'dry' ? 1.15 : 0.85), 0, 1), tat, skel: rnd() < skelP * (kind === 'dry' ? 1.4 : 0.6), x: x + px, z: z + pz, yaw: rnd() * TAU, stack: 0.0032 * Math.floor(rnd() * 5) + 0.0009 * rnd() });
    }
    if (shape === 'palm') for (const f of palm) leaf(out, { rnd, node: f.node, shape: 'palm', L: f.L, kind: 'fresh', cu: cup, tat, skel: false, x: f.x, z: f.z, yaw: f.a, stack: 0 });
    return out;
  };
  return { key: `under|litter-${shape}|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: Math.max(1, spread * 2 / 15 / 0.3 * 0.8) };
}

/* the engine leaves wood thinner than K.woodMin (0.007 m) to the leaf sprays; a twig, a stalk and a rachis here are the geometry, so the floor drops to 1 mm */
const thin = (f) => (o) => f({ ...o, K: { ...o.K, woodMin: Math.min(o.K.woodMin ?? 0.007, 0.001) } });
export const LITTER_BY_KIND = { twigs: thin(describeTwigs), barks: thin(describeBarks), deadwood: thin(describeDeadwood), leaves: thin(describeLeaves) };
void norm;
