// understorey.js: UNDER THE CANOPY, the jungle batch B1. @part job: the jungle floor members on the grove engine (buttress roots, rotting log, climbing philodendron, calathea, torch ginger, pandanus, cacao, spikemoss, pitcher plant, termite mound) Ten members of the grove engine (trees.js grows and meshes them, palms.js chain and plainRoot, the blades of buildBlades), each a record here plus a describe function, so each is a botany species like the monstera: Add, the brush, carpet layers and clusters, its playground (the botany-tree knobs), its Library item and the whole-woods meshlet route all come with it. Every one draws as a SOLID CROWN on meshlets (desc.solidBlades: blade-crown.js; the log, the roots and the mound are bark only). The knobs each reads (one name each, the grove's TREE_SCHEMA): age (bigger, older, more pods, more decay), fullness (branchDensity: leaves, stems, fronds), leafSize, broken (snapped tops, a split log), moss (on the bark), trunkGirth, crownWidth (a mat's spread), tatter. UNDER the ten records (grove keys), merged into the grove's SPECIES describeUnder({ species, seed, height, K, x, z }) the plant description trees.js grows
import { SPECIES } from './jungle-species.js';
import { BLADE, hash3 } from './trees.js';
import { plainRoot, chain, F } from './palms.js';

import { UNDER_B3, B3_BY_KIND } from './understorey-b3.js';
import { UNDER_LITTER, LITTER_BY_KIND } from './understorey-litter.js';   /* the forest floor's litter */
import { B4_UNDER, B4_BY_KIND } from './canopy-b4.js';
import { FORMS_BY_KIND } from './forms2-woody.js';   /* better forms of nine woody plants, new keys (it adds its own records to SPECIES) */
import { JUNGLE_FORMS_BY_KIND } from './forms2-jungle.js';   /* and of seven jungle plants */
import { STUB, GOLDEN, TAU, norm, cross, clamp, merge, plant, blade, rootOf, stubEnd } from './under-kit.js';


export const UNDER = {
  plankroots: plant({ label: 'Plank buttress roots', height: 16, gloss: 0.3, under: { kind: 'buttress', radius: 0.72, roots: 6 },
    trunk: { radius: 0.02, buttress: { height: 0.2, count: 6, reach: 4.6 }, lumps: 0.04 }, bark: { scale: 0.55, furrow: 0.1, plates: 0.3, upper: 2, rings: 0 }, tint: { bark: [1.1, 1.08, 1.0] } }),
  rottinglog: plant({ label: 'Fallen rotting log', height: 1, gloss: 0.15, under: { kind: 'log', length: 8, radius: 0.42 },
    trunk: { radius: 0.02, lumps: 0.15 }, bark: { scale: 0.35, furrow: 0.45, plates: 0.6, upper: 2, rings: 0 }, tint: { bark: [0.85, 0.8, 0.72] } }),
  philodendron: plant({ label: 'Climbing philodendron', height: 9, gloss: 0.85, under: { kind: 'climber', host: 0.24, leaf: 0.55 },
    bark: { scale: 0.3, furrow: 0.2, plates: 0.4, upper: 2, rings: 0 }, tint: { bark: [0.95, 0.95, 0.9] } }),
  calathea: plant({ label: 'Calathea', height: 0.9, gloss: 0.7, greenStem: 0.9, under: { kind: 'calathea', leaves: 12, leaf: 0.38 }, tint: { bark: [0.9, 1.2, 0.8] } }),
  torchginger: plant({ label: 'Torch ginger', height: 4, gloss: 0.5, greenStem: 0.9, under: { kind: 'ginger', stems: 9, torches: 3 }, tint: { bark: [0.9, 1.2, 0.8] } }),
  pandanus: plant({ label: 'Pandanus', height: 7, gloss: 0.45, under: { kind: 'pandanus', props: 9, forks: 2 },
    bark: { scale: 0.18, furrow: 0.25, plates: 0.2, upper: 2, rings: 0.55, ringFreq: 5 }, tint: { bark: [1.1, 1.06, 0.98] } }),
  cacao: plant({ label: 'Cacao', height: 6, gloss: 0.55, under: { kind: 'cacao', branches: 4, pods: 9 },
    bark: { scale: 0.25, furrow: 0.2, plates: 0.35, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.96, 0.9] } }),
  spikemoss: plant({ label: 'Spikemoss carpet', height: 0.2, gloss: 0.35, under: { kind: 'spikemoss', patches: 9, spread: 0.75 } }),
  pitcher: plant({ label: 'Pitcher plant', height: 0.6, gloss: 0.7, greenStem: 0.8, under: { kind: 'pitcher', stems: 3 }, tint: { bark: [0.9, 1.15, 0.8] } }),
  termitemound: plant({ label: 'Termite mound', height: 3, gloss: 0.05, under: { kind: 'mound', radius: 0.9, turrets: 3 },
    trunk: { radius: 0.02, buttress: { height: 0.8, count: 9, reach: 0.22 }, lumps: 0.3 }, bark: { scale: 0.45, furrow: 0.7, plates: 0.15, upper: 2, rings: 0 }, tint: { bark: [1.45, 1.02, 0.72] } }),
};
Object.assign(UNDER, UNDER_B3, UNDER_LITTER);   /* fourteen more members, understorey-b3.js */
Object.assign(UNDER, B4_UNDER);   /* the canopy's vines, epiphytes, palms and root curtain, canopy-b4.js */
Object.assign(SPECIES, UNDER);
export const UNDER_ORDER = Object.keys(UNDER);


/* ---------- plank buttress roots: the base of a giant, plank fins that snake out and fall to the ground, surface roots running on from them, a top snapped or forking into the dark */
function describeButtress({ species, seed, height, K, x = 0, z = 0 }) {
  const age = K.age ?? 0.55, P0 = SPECIES[species].under, bt = SPECIES[species].trunk.buttress;
  const BT = { height: bt.height * (0.75 + 0.6 * age), count: Math.round(bt.count * (0.7 + 0.6 * (K.branchDensity ?? 1)) * 0.85), reach: bt.reach * (0.6 + 0.8 * age) };
  const R = rootOf(species, { x, z, H: height, seed, K }, { trunk: { buttress: BT } }), H = R.H, r0 = P0.radius * (K.trunkGirth ?? 1) * (0.8 + 0.5 * age);
  const trunks = (G, desc, rnd) => {
    const n = 26, pts = [], top = H * (0.72 + 0.1 * rnd()), ph = rnd() * TAU;
    for (let k = 0; k <= n; k++) { const t = k / n, y = -0.7 + (top + 0.7) * t, w = 0.25 * Math.sin(t * 3 + ph) * t; pts.push([x + w, y, z + 0.6 * w]); }
    G.fixR ??= []; let par = -1; pts.forEach((q, k) => { par = G.add(q[0], q[1], q[2], par, F.TRUNK, 0); G.fixR[par] = r0 * (1 - 0.28 * k / n); });
    const s = par - n, topNode = par, tq = pts[n];
    if ((K.broken ?? 0.2) > 0.55) stubEnd(G, topNode);
    else for (let f = 0, nf = 2 + (rnd() < 0.5 ? 1 : 0); f < nf; f++) {   /* the bole forks into a few thick limbs rising into the dark, each snapped off */
      const a = ph + f * TAU / nf + rnd() * 0.6, L = H - top + H * 0.12 * rnd(), lp = [];
      for (let k = 1; k <= 8; k++) { const u = k / 8; lp.push([tq[0] + Math.cos(a) * L * 0.35 * u, tq[1] + L * u, tq[2] + Math.sin(a) * L * 0.35 * u]); }
      stubEnd(G, chain(G, lp, topNode, F.TRUNK, 0, r0 * 0.5, r0 * 0.36));
    }
    /* surface roots run on from the planks' feet: the fins' own angles (trees.js buildBark: th = (i + 0.35 hash) / count, the ring frame of a vertical stem: dir = (-sin th, 0, -cos th)) */
    const nr = Math.min(BT.count, Math.round(P0.roots * (0.6 + 0.6 * age)));
    for (let i = 0; i < BT.count && i < nr; i++) {
      const th = (i + 0.35 * hash3(i, s, 7, seed)) / BT.count * TAU, d = [-Math.sin(th), -Math.cos(th)], foot = r0 * (1 + BT.reach * 0.75), L = 2 + 4.5 * rnd() * (0.6 + age), rp = [], wob = rnd() * TAU, rr = r0 * (0.18 + 0.08 * rnd());
      for (let k = 0; k <= 14; k++) { const u = k / 14, side = Math.sin(u * 5 + wob) * 0.5 * u, along = foot * 0.85 + L * u, px = x + d[0] * along - d[1] * side, pz = z + d[1] * along + d[0] * side, rk = rr * (1 - 0.65 * u);
        rp.push([px, k === 0 ? 0.25 : k === 14 ? -rk * 1.2 : rk * (0.35 + 0.25 * Math.sin(u * 9 + wob)), pz]); }
      chain(G, rp, s + 2, F.TRUNK, 0, rr, rr * 0.35);   /* a branch of the bole's foot, not a stem of its own: a free stem's full-detail rings take the bark's crack relief, deeper than a thin root */
    }
  };
  return { key: `under|buttress|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, lodScale: 1.2 };
}

/* ---------- a fallen rotting log: a tapering trunk lying on the floor, its broken ends jagged, branch stubs, shelf fungi in tiers, seedlings and ferns on its back, moss on the bark (the moss knob) */
function describeLog({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, age = K.age ?? 0.55, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H;
  const Lg = P0.length * (H / SPECIES[species].height) * (0.75 + 0.5 * (K.crownWidth ?? 1) / 1.1), r0 = P0.radius * (H / SPECIES[species].height) * (K.trunkGirth ?? 1);
  const segs = [], seedTops = []; /* { from, to } node ranges of the pieces; the seedlings' top nodes */
  const trunks = (G, desc, rnd) => {
    segs.length = 0; seedTops.length = 0;
    const split = (K.broken ?? 0.2) > 0.5, a0 = rnd() * TAU, bend = (rnd() - 0.5) * 0.12, pieces = split ? [[0, 0.46], [0.54, 1]] : [[0, 1]];
    G.fixR ??= [];
    for (const [u0, u1] of pieces) {
      const n = Math.max(4, Math.round(Lg * (u1 - u0) / 0.4)), at = (u) => { const s = (u - 0.5) * Lg, a = a0 + bend * s; return [x + Math.cos(a) * s, z + Math.sin(a) * s]; };
      const rAt = (u) => r0 * (1 - 0.3 * u) * (1 + 0.06 * Math.sin(u * 17 + seed)) * (1 - 0.18 * age * Math.sin(u * 7 + 1) ** 2);
      const sink = (r) => r * (0.78 - 0.12 * age);   /* a rotting log sinks into the litter as it softens */
      const [x0, z0] = at(u0), [x1, z1] = at(Math.min(1, u0 + 0.01)), dx = x1 - x0, dz = z1 - z0, dl = Math.hypot(dx, dz) || 1;
      let par = G.add(x0 - dx / dl * 0.02, sink(rAt(u0)), z0 - dz / dl * 0.02, -1, F.TRUNK, 0); G.fixR[par] = rAt(u0) * 0.06;   /* a closed end: a ring of almost no radius just before the first */
      const from = par;
      for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n, [px, pz] = at(u), r = rAt(u); par = G.add(px, sink(r), pz, par, F.TRUNK, 0); G.fixR[par] = r; }
      stubEnd(G, par); segs.push({ from: from + 1, to: par, u0, u1 });
      for (let b = 0, nb = 1 + Math.floor(rnd() * 3); b < nb; b++) {   /* branch stubs */
        const k = from + 2 + Math.floor(rnd() * (n - 3)), q = G.p(k), up = rnd() < 0.6, aa = a0 + Math.PI / 2 * (rnd() < 0.5 ? 1 : -1), L = 0.4 + 1.1 * rnd(), rr = G.fixR[k] * (0.22 + 0.15 * rnd());
        const dir = norm(up ? [Math.cos(aa) * 0.5, 1, Math.sin(aa) * 0.5] : [Math.cos(aa), 0.25, Math.sin(aa)]);
        stubEnd(G, chain(G, [[q[0] + dir[0] * L * 0.5, q[1] + dir[1] * L * 0.5, q[2] + dir[2] * L * 0.5], [q[0] + dir[0] * L, Math.max(rr, q[1] + dir[1] * L), q[2] + dir[2] * L]], k, F.TRUNK, 0, rr, rr * 0.8));
      }
    }
    for (let s = 0, ns = Math.round(5 * (K.branchDensity ?? 1) * (0.5 + age)); s < ns; s++) {   /* seedlings rooting on its back (their stems here, before the radii; their leaves in blades) */
      const sg = segs[Math.floor(rnd() * segs.length)], k = sg.from + 1 + Math.floor(rnd() * Math.max(1, sg.to - sg.from - 2)), p = G.p(k), r = G.fixR[k] ?? r0, h = 0.12 + 0.35 * rnd(), q0 = [p[0] + (rnd() - 0.5) * r * 0.6, p[1] + r * 0.92, p[2] + (rnd() - 0.5) * r * 0.6];
      seedTops.push(chain(G, [[q0[0], q0[1] + h * 0.5, q0[2]], [q0[0] + (rnd() - 0.5) * 0.05, q0[1] + h, q0[2] + (rnd() - 0.5) * 0.05]], k, F.TRUNK, 0, 0.008, 0.0075));
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], fungi = Math.round(6 + 16 * age), lean = (K.branchDensity ?? 1);
    const ringAt = (k) => { const p = G.p(k), q = G.p(Math.min(k + 1, G.n - 1)), t = norm([q[0] - p[0], 0, q[2] - p[2]]); return { p, t, side: [-t[2], 0, t[0]], r: G.fixR[k] ?? r0 }; };
    const pick = () => { const s = segs[Math.floor(rnd() * segs.length)]; return s.from + 1 + Math.floor(rnd() * Math.max(1, s.to - s.from - 2)); };
    for (let f = 0; f < fungi; f++) {   /* shelf fungi: tiers of 2 to 4 brackets on a flank, sticking straight out, domed */
      const k = pick(), { p, side, r } = ringAt(k), sd = rnd() < 0.5 ? 1 : -1, tiers = 2 + Math.floor(rnd() * 3), ang = 0.3 + 0.9 * rnd();
      for (let t = 0; t < tiers; t++) {
        const el = ang - t * 0.22, out3 = [side[0] * sd * Math.cos(el), Math.sin(el), side[2] * sd * Math.cos(el)], base = [p[0] + out3[0] * r * 0.95, p[1] + out3[1] * r * 0.95, p[2] + out3[2] * r * 0.95], az = Math.atan2(out3[2], out3[0]), s = (0.09 + 0.12 * rnd()) * (0.7 + 0.5 * age);
        out.push(blade({ base, a: az, e: 0.08, node: k, r: rnd(), len: s, width: s * 0.75, type: BLADE.wood, profile: 'oblong', petiole: 0, droop: -0.05, fold: 0, curl: 0.55, rows: 5, cols: 3, face: [0, 1, 0] }));
      }
    }
    for (const top of seedTops) { const tq = G.p(top);   /* the seedlings' leaves (their stems grew with the log, trunks) */
      for (let l = 0, nl = 2 + Math.floor(rnd() * 3); l < nl; l++) out.push(blade({ base: tq, a: rnd() * TAU, e: 0.2 + 0.4 * rnd(), node: top, r: rnd(), len: 0.06 + 0.08 * rnd(), width: 0.025 + 0.015 * rnd(), droop: 0.2, rows: 6, cols: 2 })); }
    for (let s = 0, nf = Math.round(3 * lean); s < nf; s++) {   /* small ferns on its back */
      const k = pick(), { p, r } = ringAt(k), base = [p[0], p[1] + r * 0.9, p[2]], a0 = rnd() * TAU;
      for (let l = 0; l < 6; l++) out.push(blade({ base, a: a0 + l * GOLDEN, e: 0.5 - 0.08 * l, node: k, r: rnd(), len: 0.25 + 0.2 * rnd(), width: 0.06, type: BLADE.pinnate, profile: 'frond', petiole: 0.1, count: 16, droop: 0.6, fold: 0.1, rows: 10, cols: 2 }));
    }
    return out;
  };
  return { key: `under|log|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: Math.max(1, Lg / 15 * 1.2 / 0.3) };
}

/* ---------- a climbing philodendron on a mossy snag: the vine spirals up the host, small heart leaves pressed flat low down, big ones held out on stalks higher up, aerial roots hanging */
function describeClimber({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, rh = P0.host * (K.trunkGirth ?? 1), age = K.age ?? 0.55;
  const vine = [];
  const trunks = (G, desc, rnd) => {
    vine.length = 0;
    const hp = []; for (let k = 0; k <= 16; k++) { const t = k / 16; hp.push([x + 0.12 * Math.sin(t * 2.3 + seed), -0.3 + (H + 0.3) * t, z + 0.1 * Math.cos(t * 1.7 + seed)]); }
    const top = chain(G, hp, -1, F.TRUNK, 0, rh * 1.15, rh * 0.75); stubEnd(G, top);
    const reach = H * (0.6 + 0.3 * age), turns = reach / (3.5 + 2 * rnd()), a0 = rnd() * TAU, n = Math.round(reach / 0.15), vp = [];
    for (let k = 0; k <= n; k++) { const t = k / n, y = 0.02 + reach * t, hx = x + 0.12 * Math.sin(y / (H + 0.3) * 2.3 + seed), hz = z + 0.1 * Math.cos(y / (H + 0.3) * 1.7 + seed), a = a0 + turns * TAU * t, rr = rh * (1.15 - 0.4 * y / H) + 0.035;
      vp.push([hx + Math.cos(a) * rr, y, hz + Math.sin(a) * rr]); vine.push({ a, y }); }
    const first = G.n; chain(G, vp, -1, F.GROW, 0, 0.022, 0.014);
    vine.forEach((v, k) => { v.node = first + k; v.p = vp[k]; });
    for (let k = 6; k < n; k += 5 + Math.floor(rnd() * 4)) {   /* aerial roots, hanging toward the floor */
      const q = vp[k], L = Math.min(q[1] - 0.05, 1 + 2.5 * rnd()), pts = []; if (L < 0.4) continue;
      for (let j = 1; j <= 6; j++) { const u = j / 6; pts.push([q[0] + Math.cos(vine[k].a) * 0.06 * u, q[1] - L * u, q[2] + Math.sin(vine[k].a) * 0.06 * u]); }
      chain(G, pts, first + k, F.GROW, 0, 0.008, 0.0075);
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * P0.leaf * (0.8 + 0.4 * age), step = Math.max(1, Math.round(2.2 / (K.branchDensity ?? 1)));
    for (let k = 2; k < vine.length; k += step) {
      const v = vine[k], hy = v.y / H, adult = hy > 0.3, out3 = [Math.cos(v.a), 0, Math.sin(v.a)];
      if (!adult) {   /* shingle leaves pressed flat on the bark, pointing up the stem */
        const s = ls * (0.25 + 0.35 * hy), up = [0, 1, 0];
        out.push({ ...blade({ base: v.p, a: v.a, e: 1.25, node: v.node, r: rnd(), len: s, width: s * 0.42, profile: 'heart', petiole: 0.02, droop: -0.1, fold: 0.05, curl: 0.1, rows: 10, cols: 3, face: out3 }), dir: norm([up[0] + out3[0] * 0.15, 1, up[2] + out3[2] * 0.15]) });
      } else {
        const s = ls * (0.7 + 0.6 * hy) * (0.85 + 0.3 * rnd()), az = v.a + (rnd() - 0.5) * 0.9;
        out.push(blade({ base: v.p, a: az, e: 0.15 + 0.5 * rnd(), node: v.node, r: rnd(), len: s, width: s * 0.36, profile: 'heart', petiole: 0.3, droop: 0.45, fold: 0.16, curl: 0.2, rows: 14, cols: 4, damage: (K.tatter ?? 0.35) * 0.4 * rnd() }));
      }
    }
    return out;
  };
  return { key: `under|climber|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades };
}

/* ---------- calathea: a rosette of oval leaves held up on stalks, each with feathered bands (blade type striped) */
function describeCalathea({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, tops = [];
  const trunks = (G, desc, rnd) => {
    tops.length = 0;
    const base = chain(G, [[x, -0.05, z], [x, 0.04, z]], -1, F.TRUNK, 0, 0.03 * sc, 0.025 * sc), n = Math.round(P0.leaves * (K.branchDensity ?? 1) * (0.75 + 0.4 * (K.age ?? 0.55)));
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN + rnd() * 0.4, young = i / n, h = H * (0.35 + 0.45 * (1 - young * 0.6) * (0.8 + 0.4 * rnd())), lean = 0.12 + 0.25 * young, pts = [];
      for (let k = 1; k <= 4; k++) { const u = k / 4; pts.push([x + Math.cos(a) * lean * h * u * u, 0.04 + h * u, z + Math.sin(a) * lean * h * u * u]); }
      tops.push({ node: chain(G, pts, base, F.TRUNK, 0, 0.0085 * sc, 0.0075 * sc), a, young });
    }
  };
  const blades = (G, desc, rnd) => tops.map((t) => { const s = P0.leaf * (K.leafSize ?? 1) * (H / SPECIES[species].height) * (0.75 + 0.4 * rnd());
    return blade({ base: G.p(t.node), a: t.a, e: 1.15 - 0.75 * t.young + (rnd() - 0.5) * 0.25, node: t.node, r: rnd(), len: s, width: s * 0.24, type: BLADE.striped, profile: 'ovate', petiole: 0.02, count: 7 + Math.floor(rnd() * 5), droop: 0.18, fold: 0.14, curl: 0.12, rows: 22, cols: 4, damage: (K.tatter ?? 0.35) * 0.3 * rnd() }); });
  return { key: `under|calathea|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: 1.4 };
}

/* ---------- torch ginger: a clump of tall leafy pseudostems (leaves in two ranks), and flower stalks from the ground, each topped by a torch of waxy bracts */
function describeGinger({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, stems = [], torches = [];
  const trunks = (G, desc, rnd) => {
    stems.length = 0; torches.length = 0;
    const n = Math.round(P0.stems * (K.branchDensity ?? 1));
    for (let s = 0; s < n; s++) {
      const a = rnd() * TAU, off = 0.15 + 0.45 * Math.sqrt(rnd()) * sc, h = H * (0.6 + 0.4 * rnd()), lean = 0.08 * (rnd() - 0.3), bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off, pts = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([bx + Math.cos(a) * lean * h * t * t, (k ? 0 : -0.1) + h * t, bz + Math.sin(a) * lean * h * t * t]); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.03 * sc, 0.02 * sc); stems.push({ first, h, a: rnd() * Math.PI, pts });
    }
    for (let t = 0, nt = Math.max(1, Math.round(P0.torches * (0.5 + (K.age ?? 0.55)))); t < nt; t++) {
      const a = rnd() * TAU, off = 0.4 + 0.5 * rnd() * sc, h = (0.8 + 0.7 * rnd()) * sc, bx = x + Math.cos(a) * off, bz = z + Math.sin(a) * off, pts = [];
      for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push([bx + Math.cos(a) * 0.08 * u, (k ? 0 : -0.05) + h * u, bz + Math.sin(a) * 0.08 * u]); }
      torches.push({ node: chain(G, pts, -1, F.TRUNK, 0, 0.013 * sc, 0.011 * sc), p: pts[6] });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * sc;
    for (const s of stems) for (let k = 3; k <= 8; k++) for (let side = 0; side < 2; side++) {   /* two ranks of long oblong leaves up the upper stem */
      if (rnd() < 0.15) continue; const q = s.pts[k], a = s.a + side * Math.PI + (rnd() - 0.5) * 0.3, L = (0.55 + 0.3 * rnd()) * ls;
      out.push(blade({ base: q, a, e: 0.2 + 0.3 * rnd() - 0.05 * (8 - k), node: s.first + k, r: rnd(), len: L, width: L * 0.12, profile: 'oblong', petiole: 0.03, droop: 0.55, fold: 0.22, curl: 0.15, rows: 12, cols: 2, damage: (K.tatter ?? 0.35) * 0.6 * rnd() }));
    }
    for (const t of torches) {   /* the torch: rings of waxy bracts, the outer ones reflexed, the inner ones a closed cone */
      for (let ring = 0; ring < 5; ring++) {
        const m = ring < 2 ? 8 : 7, u = ring / 4, len = (0.13 - 0.07 * u) * sc, e = -0.55 + 1.75 * u;
        for (let j = 0; j < m; j++) out.push(blade({ base: [t.p[0], t.p[1] + 0.02 * ring * sc, t.p[2]], a: j * TAU / m + ring * 0.4, e, node: t.node, r: rnd(), len, width: len * 0.42, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: ring < 2 ? 0.25 : -0.1, fold: 0.45, curl: 0.1, rows: 6, cols: 2 }));
      }
    }
    return out;
  };
  return { key: `under|ginger|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades };
}

/* ---------- pandanus: a leaning stem raised on slanting prop roots, forking into a few limbs, each ending in a spiral tuft of long keeled strap leaves (dead ones hanging brown); fruit heads when old */
function describePandanus({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, tips = [];
  const trunks = (G, desc, rnd) => {
    tips.length = 0;
    const stilt = (0.9 + 0.9 * rnd()) * sc, az = rnd() * TAU, ld = [Math.cos(az), Math.sin(az)], lean = 0.12 + 0.12 * rnd(), fork = H * (0.55 + 0.1 * rnd()), n = 16, pts = [], rr = 0.1 * sc * (K.trunkGirth ?? 1);
    for (let k = 0; k <= n; k++) { const t = k / n, off = fork * lean * t * t; pts.push([x + ld[0] * off, stilt + (fork - stilt) * t, z + ld[1] * off]); }
    const first = G.n; chain(G, pts, -1, F.TRUNK, 0, rr * 1.1, rr * 0.85); const top = first + n;
    for (let p = 0, np = Math.round(P0.props * (0.6 + 0.6 * age)); p < np; p++) {   /* prop roots: from the lower stem, slanting out straight to the ground */
      const k = Math.min(n - 2, Math.floor(rnd() * 4)), q = pts[k], a = p / np * TAU + rnd() * 0.5, out = (0.5 + 0.9 * rnd()) * sc + q[1] * 0.45, rp = [];
      for (let j = 1; j <= 7; j++) { const u = j / 7; rp.push([q[0] + Math.cos(a) * out * u, q[1] * (1 - u) - 0.12 * u + 0.05 * Math.sin(u * Math.PI), q[2] + Math.sin(a) * out * u]); }
      chain(G, rp, first + k, F.TRUNK, 0, rr * 0.55, rr * 0.4);
    }
    const nf = Math.max(1, Math.round(P0.forks * (0.4 + 0.6 * (K.branchDensity ?? 1)) + (age > 0.6 ? 1 : 0)));
    for (let f = 0; f < nf; f++) {
      const a = az + f * TAU / nf + (rnd() - 0.5) * 0.8, L = (H - fork) * (0.8 + 0.4 * rnd()), q = pts[n], lp = [], spread = nf > 1 ? 0.55 : 0.15;
      for (let j = 1; j <= 6; j++) { const u = j / 6; lp.push([q[0] + Math.cos(a) * L * spread * u, q[1] + L * (u - 0.15 * u * u), q[2] + Math.sin(a) * L * spread * u]); }
      const end = chain(G, lp, top, F.TRUNK, 0, rr * 0.75, rr * 0.55); tips.push({ node: end, p: lp[5] });
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * sc, nl = Math.round(26 * (0.7 + 0.5 * (K.branchDensity ?? 1)));
    for (const t of tips) {
      const a0 = rnd() * TAU;
      for (let i = 0; i < nl; i++) { const age2 = i / nl, L = (1.1 + 0.6 * rnd()) * ls * (0.6 + 0.5 * age2);   /* a spiral (the screw pine's three-ranked twist) */
        out.push(blade({ base: [t.p[0], t.p[1] - 0.25 * age2 * sc, t.p[2]], a: a0 + i * TAU / 3.08, e: 1.25 - 1.5 * age2 + (rnd() - 0.5) * 0.15, node: t.node, r: rnd(), len: L, width: 0.045 * ls, profile: 'strap', petiole: 0, droop: 0.7 + 0.6 * age2, fold: 0.6, curl: 0, twist: (rnd() - 0.5) * 0.3, rows: 14, cols: 1, damage: (K.tatter ?? 0.35) * 0.3 * rnd() })); }
      for (let d = 0; d < 3; d++) out.push(blade({ base: [t.p[0], t.p[1] - 0.35 * sc, t.p[2]], a: rnd() * TAU, e: -1.2, node: t.node, r: rnd(), len: 1.0 * ls, width: 0.035 * ls, type: BLADE.wood, profile: 'strap', petiole: 0, droop: 0.2, fold: 0.9, rows: 8, cols: 1 }));
      if (age > 0.6 && rnd() < 0.7) for (let j = 0; j < 14; j++) {   /* a fruit head: a ball of orange keys */
        const a = j * GOLDEN, e = Math.asin(1 - 2 * (j + 0.5) / 14) * 0.9;
        out.push(blade({ base: [t.p[0], t.p[1] - 0.45 * sc, t.p[2]], a, e, node: t.node, r: rnd(), len: 0.12 * sc, width: 0.06 * sc, type: BLADE.bract, profile: 'oblong', petiole: 0, droop: 0, fold: 0.9, curl: 0.3, rows: 4, cols: 2 }));
      }
    }
    return out;
  };
  return { key: `under|pandanus|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades };
}

/* ---------- cacao: a short trunk to the jorquette, a fan of three to five limbs, drooping leaves with a red young flush at the tips, and ridged pods straight on the trunk and the old wood */
function describeCacao({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, limbs = [], wood = [];
  const trunks = (G, desc, rnd) => {
    limbs.length = 0; wood.length = 0;
    const jq = (1.2 + 0.4 * rnd()) * sc, rr = 0.085 * sc * (K.trunkGirth ?? 1) * (0.7 + 0.6 * age), pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([x + 0.05 * Math.sin(t * 3 + seed), (k ? 0 : -0.2) + jq * t, z + 0.04 * Math.cos(t * 2 + seed)]); }
    const first = G.n; chain(G, pts, -1, F.TRUNK, 0, rr, rr * 0.85); const jn = first + 6;
    for (let k = 1; k <= 6; k++) wood.push({ node: first + k, p: pts[k], r: rr * 0.9 });
    const nb = Math.round(P0.branches * (0.8 + 0.3 * (K.branchDensity ?? 1))), a0 = rnd() * TAU;
    for (let b = 0; b < nb; b++) {
      const a = a0 + b * TAU / nb + (rnd() - 0.5) * 0.5, L = (H - jq) * (0.85 + 0.25 * rnd()), lp = [], q = pts[6], e = 0.85 + 0.25 * rnd();
      for (let j = 1; j <= 10; j++) { const u = j / 10, rise = Math.sin(e) * L * u * (1 - 0.12 * u), out = Math.cos(e) * L * u * (0.7 + 0.6 * u); lp.push([q[0] + Math.cos(a) * out, q[1] + rise, q[2] + Math.sin(a) * out]); }
      const lf = G.n; chain(G, lp, jn, F.TRUNK, 0, rr * 0.55, rr * 0.18); limbs.push({ first: lf, n: 10, a });
      for (let j = 1; j <= 4; j++) wood.push({ node: lf + j, p: lp[j], r: rr * 0.5 });
      for (let s = 0, ns = 1 + Math.floor(rnd() * 2 * (K.branchDensity ?? 1)); s < ns; s++) {   /* side shoots off the limb, arching out and down */
        const k = 3 + Math.floor(rnd() * 5), qq = lp[k], aa = a + (rnd() < 0.5 ? 1 : -1) * (0.6 + 0.6 * rnd()), Ls = L * (0.35 + 0.25 * rnd()), sp = [];
        for (let j = 1; j <= 5; j++) { const u = j / 5; sp.push([qq[0] + Math.cos(aa) * Ls * u, qq[1] + Ls * 0.25 * u - Ls * 0.3 * u * u, qq[2] + Math.sin(aa) * Ls * u]); }
        const sf = G.n; chain(G, sp, lf + k - 1, F.TRUNK, 0, rr * 0.22, rr * 0.1); limbs.push({ first: sf, n: 5, a: aa });
      }
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * sc;
    for (const L of limbs) for (let j = 1; j < L.n; j++) {
      const node = L.first + j, tipish = j >= L.n - 2, q = G.p(node);
      for (let s = 0, ns = Math.round(3 * (K.branchDensity ?? 1)); s < ns; s++) { if (rnd() < 0.15) continue; const flush = tipish && rnd() < 0.55, len = (flush ? 0.18 : 0.3 + 0.14 * rnd()) * ls;
        out.push(blade({ base: q, a: L.a + (s % 2 ? 1 : -1) * (0.9 + 0.7 * rnd()), e: flush ? -1.2 : -0.35 - 0.45 * rnd(), node, r: rnd(), len, width: len * 0.2, type: flush ? BLADE.bract : BLADE.entire, profile: 'ovate', petiole: 0.06, droop: flush ? 0.1 : 0.35, fold: 0.18, curl: 0.15, rows: 10, cols: 2, damage: (K.tatter ?? 0.35) * 0.5 * rnd() })); }
    }
    for (let p = 0, np = Math.round(P0.pods * (0.3 + 1.2 * age)); p < np && wood.length; p++) {   /* pods: two deep folded halves back to back hang from a short stalk on the old wood */
      const w = wood[Math.floor(rnd() * wood.length)], a = rnd() * TAU, o = [Math.cos(a), 0, Math.sin(a)], base = [w.p[0] + o[0] * w.r, w.p[1] - 0.02, w.p[2] + o[2] * w.r], len = (0.17 + 0.08 * rnd()) * sc, tg = [-o[2], 0, o[0]];
      const e = -1.2 + (rnd() - 0.5) * 0.4, rr = rnd();
      for (const sd of [1, -1]) out.push(blade({ base, a, e, node: w.node, r: rr, len, width: len * 0.28, type: BLADE.bract, profile: 'ovate', petiole: 0.08, droop: 0, fold: 1.25, curl: 0.25, rows: 8, cols: 3, face: tg.map((v) => v * sd) }));
    }
    return out;
  };
  return { key: `under|cacao|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades };
}

/* ---------- spikemoss (Selaginella): a low mat of flat branching fronds from many crowns over a metre or two of floor */
function describeSpikemoss({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, crowns = [], spread = P0.spread * (K.crownWidth ?? 1) * sc;
  R.env = { y0: 0, y1: H, s: () => 0.6, axis: () => [x, z], box: [x - spread * 1.4, 0, z - spread * 1.4, x + spread * 1.4, H * 2, z + spread * 1.4] };
  const trunks = (G, desc, rnd) => {
    crowns.length = 0;
    const n = Math.round(P0.patches * (K.branchDensity ?? 1));
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, d = spread * Math.sqrt(rnd()), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      crowns.push({ node: chain(G, [[cx, -0.03, cz], [cx, 0.012, cz]], -1, F.TRUNK, 0, 0.012, 0.01), p: [cx, 0.015, cz], k: 1 - 0.4 * d / Math.max(spread, 1e-3) }); }
  };
  const blades = (G, desc, rnd) => {
    const out = [];
    for (const c of crowns) for (let f = 0, nf = 10 + Math.floor(rnd() * 7); f < nf; f++) {
      const L = (0.12 + 0.16 * rnd()) * sc * (K.leafSize ?? 1) * (0.7 + 0.5 * c.k);
      out.push(blade({ base: c.p, a: rnd() * TAU, e: 0.05 + 0.35 * rnd() * c.k, node: c.node, r: rnd(), len: L, width: L * 0.2, type: BLADE.pinnate, profile: 'frond', petiole: 0.05, count: 16, droop: 0.18, fold: 0.08, curl: -0.05, rows: 10, cols: 2 }));
    }
    return out;
  };
  return { key: `under|spikemoss|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: Math.max(1, spread * 2 / 15 / 0.3 * 0.8) };
}

/* ---------- pitcher plant (Nepenthes): sprawling stems of strap leaves, a tendril from each leaf tip ending in a pitcher (three folded halves round a cup, a lid on top), some resting on the ground */
function describePitcher({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, leaves = [];
  const trunks = (G, desc, rnd) => {
    leaves.length = 0;
    for (let s = 0, ns = Math.round(P0.stems * (K.branchDensity ?? 1)); s < ns; s++) {
      const a = rnd() * TAU, L = H * (0.8 + 0.6 * rnd()), up = 0.4 + 0.5 * rnd(), pts = [];
      for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([x + Math.cos(a) * L * Math.cos(up) * u, (k ? 0 : -0.05) + L * Math.sin(up) * u * (1 - 0.3 * u), z + Math.sin(a) * L * Math.cos(up) * u]); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.009 * sc, 0.006 * sc);
      for (let k = 2; k <= 8; k++) leaves.push({ node: first + k, p: pts[k], a: a + (k % 2 ? 1 : -1) * (0.7 + 0.5 * rnd()) });
    }
    for (const l of leaves) {   /* the tendril from each leaf's tip, curling down to the pitcher */
      const L = (0.16 + 0.06 * rnd()) * sc, tip = [l.p[0] + Math.cos(l.a) * L, l.p[1] + 0.02, l.p[2] + Math.sin(l.a) * L], drop = Math.min(tip[1] * 0.9, (0.06 + 0.12 * rnd()) * sc), pts = [];
      l.lower = tip[1] - drop < 0.06; for (let k = 1; k <= 5; k++) { const u = k / 5; pts.push([tip[0] + Math.cos(l.a) * 0.04 * u, tip[1] - drop * u * u, tip[2] + Math.sin(l.a) * 0.04 * u]); }
      l.tendril = chain(G, pts, l.node, F.TRUNK, 0, 0.0078, 0.0075); l.cup = pts[4];
    }
  };
  const blades = (G, desc, rnd) => {
    const out = [], ls = (K.leafSize ?? 1) * sc, share = 0.4 + 0.5 * (K.age ?? 0.55);
    for (const l of leaves) {
      const len = (0.16 + 0.06 * rnd()) * ls; out.push(blade({ base: l.p, a: l.a, e: 0.1 + 0.2 * rnd(), node: l.node, r: rnd(), len, width: len * 0.16, profile: 'oblong', petiole: 0.08, droop: 0.15, fold: 0.15, curl: 0.1, rows: 8, cols: 2, damage: (K.tatter ?? 0.35) * 0.4 * rnd() }));
      if (rnd() > share) continue;
      const pl = (l.lower ? 0.15 : 0.12) * ls * (0.8 + 0.4 * rnd()), c = l.cup, rr = rnd();
      for (let j = 0; j < 3; j++) { const a = j * TAU / 3 + rnd() * 0.3, o = [Math.cos(a), 0, Math.sin(a)];
        out.push(blade({ base: [c[0] + o[0] * pl * 0.12, c[1], c[2] + o[2] * pl * 0.12], a, e: 1.45, node: l.tendril, r: rr, len: pl, width: pl * 0.3, type: BLADE.bract, profile: 'oblong', petiole: 0, droop: -0.15, fold: 0.85, curl: 0.2, rows: 8, cols: 3, face: o })); }
      out.push(blade({ base: [c[0], c[1] + pl * 0.95, c[2]], a: l.a + Math.PI, e: 0.35, node: l.tendril, r: rr, len: pl * 0.32, width: pl * 0.16, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0, fold: 0.1, rows: 4, cols: 2 }));
    }
    return out;
  };
  return { key: `under|pitcher|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, blades, lodScale: 1.5 };
}

/* ---------- a termite mound: a broad earthen base tapering to a spire, fluted (the trunk's buttress as shallow ridges), with side turrets; colour the earth's (bark tint), no moss by default */
function describeMound({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, age = K.age ?? 0.55, bt = SPECIES[species].trunk.buttress, sc = height / SPECIES[species].height;
  const R = rootOf(species, { x, z, H: height, seed, K }, { trunk: { buttress: { height: bt.height, count: Math.round(bt.count * (0.7 + 0.5 * (K.branchDensity ?? 1))), reach: bt.reach * (0.6 + 0.8 * (K.gnarl ?? 1) / 1.5) } } }), H = R.H;
  const R0 = P0.radius * (K.trunkGirth ?? 1) * (0.75 + 0.5 * (K.crownWidth ?? 1) / 1.1) * sc;
  const trunks = (G, desc, rnd) => {
    const n = 14, pts = [], ph = rnd() * TAU; G.fixR ??= []; let par = -1;
    for (let k = 0; k <= n; k++) { const t = k / n; pts.push([x + 0.06 * H * Math.sin(t * 2.5 + ph) * t, -0.3 + (H + 0.3) * t, z + 0.05 * H * Math.cos(t * 2 + ph) * t]); }
    pts.forEach((q, k) => { const t = k / n; par = G.add(q[0], q[1], q[2], par, F.TRUNK, 0); G.fixR[par] = R0 * (0.12 + 0.88 * Math.pow(1 - t, 1.25)); });
    const first = par - n;
    for (let s = 0, ns = Math.round(P0.turrets * (0.4 + 0.9 * age)); s < ns; s++) {   /* side turrets rising beside the spire */
      const k = 2 + Math.floor(rnd() * 5), q = pts[k], a = rnd() * TAU, off = G.fixR[first + k] * (0.6 + 0.3 * rnd()), h = H * (0.3 + 0.4 * rnd()) - q[1], tp = [], r1 = G.fixR[first + k] * (0.35 + 0.2 * rnd());
      if (h < 0.2) continue;
      for (let j = 1; j <= 6; j++) { const u = j / 6; tp.push([q[0] + Math.cos(a) * off * Math.sqrt(u), q[1] + h * u, q[2] + Math.sin(a) * off * Math.sqrt(u)]); }
      chain(G, tp, first + k, F.TRUNK, 0, r1, r1 * 0.15);
    }
  };
  return { key: `under|mound|${seed}|${H.toFixed(2)}`, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true, trunks, lodScale: 1.3 };
}

const BY_KIND = { ...B3_BY_KIND, ...B4_BY_KIND, ...LITTER_BY_KIND, ...FORMS_BY_KIND, ...JUNGLE_FORMS_BY_KIND, buttress: describeButtress, log: describeLog, climber: describeClimber, calathea: describeCalathea, ginger: describeGinger, pandanus: describePandanus, cacao: describeCacao, spikemoss: describeSpikemoss, pitcher: describePitcher, mound: describeMound };
/** the plant description of an under-canopy member (trees.js growPlant grows it) */
export function describeUnder(o) { const k = SPECIES[o.species]?.under?.kind, f = BY_KIND[k]; if (!f) throw new Error(`no under-canopy member ${o.species}`); return f({ seed: 1, ...o, height: o.height ?? SPECIES[o.species].height }); }
