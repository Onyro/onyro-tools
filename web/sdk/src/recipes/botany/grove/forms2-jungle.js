// forms2-jungle.js: THE BETTER FORMS OF THE JUNGLE PLANTS. Beside forms2-woody.js, the same rules: a new grove key each, the older plant untouched. @part job: a moth orchid, a torch ginger with arching canes, a hanging pitcher plant, palms with a full globe of split fans, a slime mold as a web of veins, as grove plants moth thick basal leaves, one or two arching stems, flowers in two ranks facing out, buds at the tip canes long canes arching out of one clump, leaves in two ranks that turn from upright to hanging, a torch on its own stalk urns pitchers hung from the leaf tips on a tendril that turns up again: a waisted body, a rolled lip, a lid fans a palm whose every leaf is a round fan split into segments, on its own stalk, from straight up to hanging web veins that join and part over the ground, finer to the edge, a lobed front
import { SPECIES } from './jungle-species.js';
import { BLADE } from './trees.js';
import { chain, F } from './palms.js';
import { livedTurn } from '../lived.js';
import { GOLDEN, TAU, norm, cross, clamp, plant, rootOf, stubEnd } from './under-kit.js';
import { add, across, leafAt, formOf, made, bloomK } from './forms2-woody.js';

const smoothBark = (o = {}) => ({ scale: 0.2, furrow: 0.1, plates: 0, upper: 2, rings: 0, ...o });
export const FORMS_JUNGLE = {
  orchid2: plant({ label: 'Orchid', height: 0.35, gloss: 0.7, greenStem: 0.8, bloom: { colour: '#c8a2d8', share: 1 }, under: { kind: 'moth', stems: 2, leaves: 6, flowers: 8 } }),
  torchginger2: plant({ label: 'Torch ginger', height: 4, gloss: 0.5, greenStem: 0.9, under: { kind: 'canes', stems: 11, torches: 4 }, tint: { bark: [0.9, 1.2, 0.8] } }),
  pitcher2: plant({ label: 'Pitcher plant', height: 0.6, gloss: 0.7, greenStem: 0.8, under: { kind: 'urns', stems: 4 }, tint: { bark: [0.9, 1.15, 0.8] } }),
  buriti2: plant({ label: 'Buriti palm', rev: 2, height: 24, gloss: 0.5, greenStem: 0, bloom: { colour: '#a8321e', share: 1 }, tint: { bark: [1, 1, 1] }, under: { kind: 'fans', radius: 0.31, flare: 0.3, boots: 16, fans: 30, fan: 2.05, stalk: 2.9, segs: 15, round: 2.75, skirt: 3, strands: 4 }, bark: smoothBark({ scale: 0.3, plates: 0.2, furrow: 0.15, rings: 0.4, ringFreq: 3 }), barkColour: '#8a826e' }),
  fanpalm2: plant({ label: 'Understory fan palm', rev: 3, height: 3.2, gloss: 0.7, region: 'borneo', bloom: { colour: '#b0281e', share: 1, dials: 'fruit' }, tint: { bark: [1, 0.96, 0.9] }, under: { kind: 'fans', radius: 0.046, flare: 0.35, boots: 8, fans: 11, fan: 0.6, stalk: 1.0, segs: 22, round: 2.86, skirt: 1, disc: 1, bend: 0.1, strands: 3, strand: 0.4 }, bark: smoothBark({ scale: 0.1, furrow: 0.4, rings: 0.4, ringFreq: 8 }) }),
  washingtonia2: plant({ label: 'Fan palm', rev: 3, height: 11, gloss: 0.4, greenStem: 0, tint: { bark: [1, 1, 1] }, under: { kind: 'fans', radius: 0.27, flare: 0.2, boots: 26, fans: 30, fan: 1.15, stalk: 1.25, segs: 15, round: 2.3, skirt: 20, coat: 1.7, tips: 0.35, bend: 0.03 }, bark: smoothBark({ scale: 0.3, furrow: 0.35, plates: 0.3, rings: 0.35, ringFreq: 4 }), barkColour: '#8d8171' }),
  slimemold2: plant({ label: 'Slime mold', height: 0.08, gloss: 0.8, greenStem: 0, bloom: { colour: '#e6c820', share: 1 }, under: { kind: 'web', points: 250, reach: 0.45 }, bark: smoothBark({ scale: 0.05 }), barkColour: '#e6d46a' }),
};
Object.assign(SPECIES, FORMS_JUNGLE);
const dirOf = (a, e) => [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
/** how much room the plant takes, for the card and the bounds (understorey-b3.js widen) */
const widen = (R, x, z, r, h) => { R.env = { y0: 0, y1: h, s: () => 0.6, axis: () => [x, z], box: [x - r, 0, z - r, x + r, h * 1.3, z + r] }; };
/** a stem too thin for the engine's bark mesh (it leaves out what is under a finger thick): folded strips along its points; the nodes under it stay, so it moves with the plant */
const thread = (L, pts, node, r0, r1) => { for (let k = 1; k < pts.length; k++) { const A = pts[k - 1], B = pts[k], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], len = Math.hypot(...d), w = r0 + ((r1 - r0) * k) / (pts.length - 1); if (len > 1e-6) L.push(leafAt({ base: add(A, d, -0.06), dir: d, node: typeof node === 'function' ? node(k) : node, r: 0.4, len: len * 1.12, width: w * 1.25, profile: 'vein', petiole: 0, droop: 0, fold: 0.75, curl: 0, rows: 3, cols: 1 })); } };

/* ---------- the moth orchid */
function describeMoth({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, age = K.age ?? 0.55, fm = formOf(K), sprays = [], root = { node: 0 };
  widen(R, x, z, H, H);
  const trunks = (G, desc, rnd) => {
    sprays.length = 0; root.node = chain(G, [[x, -0.03 * H, z], [x, 0.05 * H, z]], -1, F.TRUNK, 0, 0.03 * H, 0.026 * H);
    for (let r = 0; r < 5; r++) {   /* grey roots over the ground */
      const a = rnd() * TAU, L = H * (0.25 + 0.25 * rnd()), p = [];
      for (let j = 1; j <= 3; j++) p.push([x + Math.cos(a + 0.3 * j) * L * j / 3, 0.02 * H * (3 - j), z + Math.sin(a + 0.3 * j) * L * j / 3]);
      chain(G, p, root.node, F.TRUNK, 0, 0.01 * H, 0.006 * H);
    }
    const n = Math.max(1, Math.round(P0.stems * (0.4 + 0.6 * (K.branchDensity ?? 1)) * (0.6 + 0.7 * age)));
    for (let s = 0; s < n; s++) {
      const a = s * GOLDEN + rnd(), L = H * (1.35 + 0.3 * rnd()) * (1 - 0.5 * fm.snap * (s % 2)), pts = []; let p = [x, 0.05 * H, z], e = 1.42 - 0.1 * s;
      for (let k = 1; k <= 11; k++) { const u = k / 11; e -= (0.03 + 0.4 * u * u) * (0.75 + 0.4 * rnd()) * (0.8 + 0.4 * (K.crownWidth ?? 1)) * (1 + fm.droop); p = add(p, dirOf(a + 0.25 * Math.sin(u * 2) + 0.18 * (K.gnarl ?? 1) * Math.sin(k * 1.7 + s), Math.max(-0.7, e)), L / 11); pts.push(p); }
      const first = G.n; chain(G, pts, root.node, F.TRUNK, 0, 0.0085 * H * (K.trunkGirth ?? 1), 0.0045 * H * (K.trunkGirth ?? 1)); sprays.push({ first, pts, a });
    }
  };
  const blades = (G, desc, rnd) => {
    const L = [], ls = (K.leafSize ?? 1) * H, nl = Math.max(3, Math.round(P0.leaves * (0.7 + 0.5 * age) * (0.4 + 0.6 * (K.branchDensity ?? 1)))), bk = bloomK(K);
    for (let i = 0; i < nl; i++) {
      const a = (i % 2) * Math.PI + 0.5 * (rnd() - 0.5) + i * 0.35, len = (0.52 + 0.2 * rnd()) * ls * (1 - 0.05 * i);
      L.push(leafAt({ base: [x, (0.03 + 0.012 * i) * H, z], dir: dirOf(a, 0.35 + 0.09 * i), node: root.node, r: rnd(), len, width: len * 0.17, type: rnd() < 0.45 * fm.dead ? BLADE.wood : BLADE.entire, profile: 'oblong', petiole: 0.04, droop: 0.65 + 0.3 * fm.droop, fold: 0.28, curl: 0.12, rows: 8, cols: 2, damage: fm.tat * 0.3 * rnd() }));
    }
    for (const S of sprays) {
      thread(L, [[x, 0.05 * H, z], ...S.pts], (k) => S.first + k - 1, 0.0085 * H * (K.trunkGirth ?? 1), 0.0045 * H * (K.trunkGirth ?? 1));
      const n = Math.round(P0.flowers * (0.55 + 0.45 * Math.min(1.6, bk)) * (bk > 0.02 ? 1 : 0));
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.45 * fm.open) continue;
        const u0 = Math.min(0.75, 0.42 + 0.6 * fm.lift), u = u0 + (0.98 - u0) * (i / Math.max(1, n - 1)), kf = u * 10, k = Math.min(9, Math.floor(kf)), f = kf - k, A = S.pts[k], B = S.pts[k + 1] ?? A, p = [0, 1, 2].map((q) => A[q] + (B[q] - A[q]) * f), T = norm([B[0] - A[0], B[1] - A[1], B[2] - A[2]]), side = norm(cross(T, [0, 1, 0.001]));
        const sg = i % 2 ? 1 : -1, node = S.first + k + 1, sz = 0.15 * H * (1.08 - 0.45 * (i / n)) * (0.9 + 0.2 * rnd());
        const out = norm(add(add([0, 0, 0], side, sg * 0.75), [Math.cos(S.a), -0.12, Math.sin(S.a)], 0.8)), st = norm([out[0] * 0.8, 0.3, out[2] * 0.8]), c = add(p, st, sz * 0.75);
        L.push(leafAt({ base: p, dir: st, node, r: rnd(), len: sz * 0.78, width: sz * 0.035, profile: 'strap', petiole: 0, droop: 0.1, fold: 0.7, rows: 3, cols: 1, near: true }));
        if (i > n - 3) { L.push(leafAt({ base: c, dir: out, node, r: rnd(), len: sz * 0.55, width: sz * 0.2, type: BLADE.bract, profile: 'bud', petiole: 0, droop: 0.3, wrap: 1, rows: 4, cols: 2 })); continue; }
        const up = norm(add([0, 1, 0], out, -out[1])), sd = norm(cross(up, out));
        const pt = (dir, len, w, o = {}) => L.push(leafAt({ base: add(c, out, o.fwd ?? 0), dir, face: out, node, r: rnd(), len, width: w, type: BLADE.bract, profile: 'ovate', petiole: 0, droop: 0, fold: -0.06, curl: -0.14, rows: 3, cols: 1, ...o }));
        const at = (t) => [0, 1, 2].map((q) => up[q] * Math.cos(t) + sd[q] * Math.sin(t) + out[q] * 0.12);
        pt(at(0), sz * 0.66, sz * 0.17); pt(at(2.25), sz * 0.62, sz * 0.17, { near: true }); pt(at(-2.25), sz * 0.62, sz * 0.17, { near: true });   /* three sepals behind */
        for (const s of [1, -1]) pt(at(s * 1.32), sz * 0.68, sz * 0.33, { profile: 'fan', fwd: sz * 0.03, rows: 4, cols: 2, curl: 0.12, grow: 1.2 });   /* two broad petals before them */
        pt(norm(add(out, up, -0.55)), sz * 0.36, sz * 0.13, { face: up, profile: 'heart', fold: 0.7, curl: 0.4, fwd: sz * 0.04, droop: -0.5 });   /* the lip */
        pt(norm(add(out, up, 0.2)), sz * 0.14, sz * 0.05, { type: BLADE.entire, fwd: sz * 0.05, near: true });   /* the column */
      }
    }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- torch ginger */
function describeCanes({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, fm = formOf(K), canes = [], torches = [], cw = K.crownWidth ?? 1;
  const trunks = (G, desc, rnd) => {
    canes.length = 0; torches.length = 0; const n = Math.max(3, Math.round(P0.stems * (0.4 + 0.6 * (K.branchDensity ?? 1)) * (0.75 + 0.45 * age)));
    for (let s = 0; s < n; s++) {
      const a = s * GOLDEN + 0.6 * (rnd() - 0.5), u = Math.sqrt((s + 0.5) / n), off = (0.08 + 0.4 * u) * sc * cw, L = H * (0.72 + 0.42 * rnd()) * (1.06 - 0.2 * u), pts = []; let p = [x + Math.cos(a) * off, -0.1 * sc, z + Math.sin(a) * off], e = 1.5 - 0.22 * u * cw;
      for (let k = 0; k <= 11; k++) { const t = k / 11; pts.push(p); e -= (0.012 + 0.16 * t * t) * (0.6 + 0.8 * rnd()) * (0.7 + 0.5 * cw) * (1 + fm.droop); p = add(p, dirOf(a + 0.09 * (K.gnarl ?? 1) * Math.sin(k * 1.9 + s), e), L / 11); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.03 * sc * (K.trunkGirth ?? 1), 0.012 * sc); canes.push({ first, pts, a, cut: rnd() < fm.snap ? 7 : 12 });
    }
    for (let t = 0, nt = Math.max(1, Math.round(P0.torches * (0.4 + 1.1 * age))); t < nt; t++) {
      const a = t * 2.1 + rnd(), off = (0.8 + 0.35 * rnd()) * sc * cw, h = (1.0 + 0.75 * rnd()) * sc, lean = 0.1 + 0.16 * rnd(), pts = [];
      for (let k = 0; k <= 7; k++) { const u = k / 7, o = off + lean * h * u * u; pts.push([x + Math.cos(a) * o, -0.05 + h * u, z + Math.sin(a) * o]); }
      torches.push({ node: chain(G, pts, -1, F.TRUNK, 0, 0.016 * sc, 0.013 * sc), p: pts[7], d: norm([Math.cos(a) * lean * 1.6, 1, Math.sin(a) * lean * 1.6]), open: 0.55 + 0.45 * rnd() });
    }
  };
  const blades = (G, desc, rnd) => {
    const L = [], ls = (K.leafSize ?? 1) * sc;
    for (const C of canes) {
      const bend = norm(cross([Math.cos(C.a), 0, Math.sin(C.a)], [0, 1, 0]));
      for (let k = 3 + Math.round(6 * fm.lift); k <= 11 && k < C.cut; k++) for (let j = 0; j < 2; j++) {
        if (rnd() < 0.06 + 0.4 * fm.open) continue;
        const sg = (k + j) % 2 ? 1 : -1, q = C.pts[k], q0 = C.pts[k - 1], t = (k + j * 0.5) / 11, S = [q[0] - q0[0], q[1] - q0[1], q[2] - q0[2]], T = norm(S), b = add(q0, S, j ? 1 : 0.5);
        /* low leaves stand out and hang, high ones run on with the cane */
        const lay = 1.05 - 0.75 * t, dir = norm(add(add([0, 0, 0], T, 0.45 + 0.9 * t), bend, sg * lay * (0.85 + 0.3 * rnd()))), up = norm(add([0, 1, 0], T, -0.5)), len = (0.62 + 0.22 * Math.sin(Math.PI * t) + 0.12 * rnd()) * ls;
        L.push(leafAt({ base: b, dir, face: up, node: C.first + k, r: rnd(), len, width: len * 0.12, type: k === 3 && rnd() < fm.dead ? BLADE.wood : BLADE.entire, profile: 'frond', petiole: 0.03, droop: (1.25 - 0.75 * t) * (0.8 + 0.4 * rnd()) + 0.4 * fm.droop, fold: 0.2, curl: 0.14, rows: 7, cols: 1, damage: fm.tat * 0.6 * rnd(), near: j === 1 && k % 2 === 0, grow: 1.25 }));
      }
    }
    for (const T of torches) {   /* a skirt of long bracts turned right down, then rings that stand up into a tight cone */
      const s = 0.3 * sc;
      const ring = (m, len, w, e, y, droop = 0) => { for (let j = 0; j < m; j++) { const o3 = across(T.d, (j * TAU) / m + y * 9), dir = norm(add([o3[0] * Math.cos(e), o3[1] * Math.cos(e), o3[2] * Math.cos(e)], T.d, Math.sin(e)));
        L.push(leafAt({ base: add(add(T.p, T.d, y * s), o3, 0.1 * s), dir, face: norm(add(T.d, o3, -Math.sin(e))), node: T.node, r: rnd(), len: len * s * (0.92 + 0.16 * rnd()), width: w * s, type: BLADE.bract, profile: 'ovate', petiole: 0, droop, fold: 0.25, curl: 0.2, rows: 5, cols: 1, near: j % 2 === 1, grow: 1.6 })); } };
      ring(7, 0.85 * T.open, 0.17, 0.35 - 0.75 * T.open, 0, 0.9); ring(7, 0.66 * T.open, 0.16, 0.5 - 0.35 * T.open, 0.08, 0.55);
      ring(9, 0.36, 0.1, 0.8, 0.12); ring(8, 0.32, 0.09, 1.05, 0.24); ring(7, 0.28, 0.08, 1.2, 0.36); ring(5, 0.22, 0.07, 1.35, 0.48);
    }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- the pitcher plant */
function describeUrns({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, fm = formOf(K), leaves = [], stems = [], ls = K.leafSize ?? 1;
  const trunks = (G, desc, rnd) => {
    leaves.length = 0; stems.length = 0;
    for (let s = 0, n = Math.max(1, Math.round(P0.stems * (0.5 + 0.5 * (K.branchDensity ?? 1)))); s < n; s++) {
      const a = s * GOLDEN + rnd(), Ls = H * (0.95 + 0.5 * rnd()) * (1 - 0.5 * fm.snap), pts = []; let p = [x + 0.03 * sc * Math.cos(a), -0.04, z + 0.03 * sc * Math.sin(a)], e = 1.25;
      for (let k = 0; k <= 9; k++) { pts.push(p); e += (k < 5 ? -0.11 : 0.1) * (0.5 + rnd()) * (K.crownWidth ?? 1) + 0.12 * ((K.gnarl ?? 1) - 1) * Math.sin(k * 2.3 + s); p = add(p, dirOf(a + 0.3 * Math.sin(k), e), Ls / 9); }
      const first = G.n; chain(G, pts, -1, F.TRUNK, 0, 0.0062 * sc * (K.trunkGirth ?? 1), 0.004 * sc);
      stems.push({ first, pts });
      for (let k = 2 + Math.round(5 * fm.lift); k <= 9; k++) if (rnd() >= 0.45 * fm.open) leaves.push({ node: first + k, p: pts[k], a: a + k * GOLDEN, t: k / 9 });
    }
    for (const l of leaves) {   /* from the leaf's tip a tendril drops, turns up again, and there the pitcher stands */
      l.len = (0.26 + 0.07 * rnd()) * sc * ls * (1 - 0.35 * Math.max(0, l.t - 0.7)); l.e = 0.75 - 0.5 * rnd() - 0.5 * (1 - l.t); l.has = l.t < 0.93 && rnd() < 0.42 + 0.5 * age; l.size = (0.135 - 0.045 * l.t) * sc * ls * (0.75 + 0.45 * rnd()) * (0.8 + 0.3 * age);
      if (!l.has) continue;
      const o = dirOf(l.a, 0), tip = add(add(l.p, o, l.len * Math.cos(l.e) * 0.96), [0, 1, 0], l.len * (Math.sin(l.e) - 0.2)), room = Math.max(0.012, tip[1] - 0.012), drop = Math.min(room, (0.09 + 0.1 * rnd()) * sc + l.size * 0.6), pts = [tip];
      for (const [u, d] of [[0.3, 0.22], [0.5, 0.6], [0.62, 0.92], [0.78, 1], [0.92, 0.9]]) pts.push([tip[0] + o[0] * 0.075 * sc * u, tip[1] - drop * d, tip[2] + o[2] * 0.075 * sc * u]);
      l.tendril = chain(G, pts, l.node, F.TRUNK, 0, 0.0032 * sc, 0.0036 * sc); l.cup = pts[5]; l.o = o; l.line = pts;
    }
  };
  const blades = (G, desc, rnd) => {
    const L = [], g = K.trunkGirth ?? 1;
    for (const s of stems) thread(L, s.pts, (k) => s.first + k, 0.0062 * sc * g, 0.004 * sc * g);
    for (const l of leaves) {
      if (l.has) thread(L, l.line, l.tendril, 0.0022 * sc, 0.0026 * sc);
      L.push(leafAt({ base: l.p, dir: dirOf(l.a, l.e), node: l.node, r: rnd(), len: l.len, width: l.len * 0.15, type: rnd() < 0.3 * fm.dead ? BLADE.wood : BLADE.entire, profile: 'oblong', petiole: 0.1, droop: 0.3 + 0.4 * fm.droop, fold: 0.2, curl: 0.12, rows: 6, cols: 1, damage: fm.tat * 0.4 * rnd() }));
      if (!l.has) continue;
      const pl = l.size, ax = norm([l.o[0] * 0.14, 1, l.o[2] * 0.14]), r = rnd(), back = [-l.o[0], 0, -l.o[2]], top = add(l.cup, ax, pl), red = l.t < 0.55, put = (o) => L.push(leafAt({ node: l.tendril, r, petiole: 0, droop: 0, ...o }));
      put({ base: l.cup, dir: ax, face: l.o, len: pl, width: pl * 0.22, type: red ? BLADE.bract : BLADE.entire, profile: 'urn', wrap: 1, rows: 9, cols: 4 });
      put({ base: add(top, ax, -pl * 0.03), dir: ax, face: l.o, len: pl * 0.09, width: pl * 0.26, type: red ? BLADE.wood : BLADE.bract, profile: 'lip', wrap: 1, rows: 3, cols: 4 });   /* the rolled lip */
      put({ base: add(add(top, back, pl * 0.17), ax, pl * 0.05), dir: norm(add(l.o, ax, 0.75)), len: pl * 0.5, width: pl * 0.2, type: BLADE.bract, profile: 'heart', droop: 0.35, fold: -0.15, curl: 0.15, rows: 4, cols: 1 });   /* the lid, hinged at the back */
      for (const s of [0.45, -0.45]) put({ base: add(l.cup, l.o, pl * 0.13), dir: ax, face: norm(add(cross(l.o, ax), l.o, s)), len: pl * 0.85, width: pl * 0.05, type: BLADE.entire, profile: 'strap', fold: 0, rows: 3, cols: 1, near: true });   /* two wings down the front */
    }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- a palm of split fans: each leaf a round of folded segments on its own stalk, the crown a globe */
function describeFans({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, fm = formOf(K), cw = 0.6 + 0.4 * (K.crownWidth ?? 1), top = { node: 0, p: [0, 0, 0] }, strands = [];
  widen(R, x, z, (P0.stalk * cw + P0.fan) * sc, H);
  const trunks = (G, desc, rnd) => {
    strands.length = 0; const crown = (P0.stalk + P0.fan) * sc * 0.75, w0 = rnd() * TAU, h = Math.max(0.3 * sc, (H - crown) * (0.45 + 0.6 * Math.min(1, age + 0.35)) * (1 + 0.4 * fm.lift)), n = 14, a = livedTurn(K, rnd() * TAU), b = (P0.bend ?? 0.025) * (0.6 + 0.8 * rnd()) * (0.4 + 0.6 * (K.gnarl ?? 1)), pts = [], r0 = P0.radius * sc * (K.trunkGirth ?? 1);
    for (let k = 0; k <= n; k++) { const t = k / n; pts.push([x + Math.cos(a) * b * h * t * t, (k ? 0 : -0.15) + h * t, z + Math.sin(a) * b * h * t * t]); }
    const f0 = G.n; let end = chain(G, pts, -1, F.TRUNK, 0, r0, r0 * 0.8);
    /* a palm's stem as it stands: a swollen foot of old roots, a long nearly even shaft that has had good years and lean ones, a last swelling where the leaves come off */
    for (let k = 0; k <= n; k++) { const t = k / n, y = Math.max(0, pts[k][1]); G.fixR[f0 + k] = r0 * (1 - 0.2 * t) * (1 + (P0.flare ?? 0) * Math.exp(-y / (r0 * 2.6)) + 0.05 * Math.sin(t * 7 + w0) + 0.035 * Math.sin(t * 17 + 2 * w0)) * (1 + 0.16 * Math.exp(-Math.pow((1 - t) * h / (r0 * 3.2), 2))); }
    { const tip = pts[n], u = r0 * 0.9; end = chain(G, [[tip[0], tip[1] + u * 0.7, tip[2]], [tip[0], tip[1] + u * 1.5, tip[2]]], end, F.TRUNK, 0, r0 * 0.5, r0 * 0.12); }   /* closed to a growing point: seen between the fans it is never a sawn end */
    end = stubEnd(G, end); top.node = end; top.p = pts[n]; top.pts = pts; top.f0 = f0; top.r = r0;
    for (let j = 0, nh = Math.round((P0.strands ?? 0) * (0.4 + 0.9 * age) * bloomK(K)); j < nh; j++) {   /* fruit strands arching out and down under the crown */
      const ja = j * GOLDEN + a, hp = []; for (let q = 1; q <= 5; q++) { const u = q / 5, sk = P0.strand ?? 1, o = (0.25 + 0.75 * Math.sin(u * 1.5)) * sc * sk; hp.push([top.p[0] + Math.cos(ja) * o, top.p[1] - 1.9 * sc * sk * u * u, top.p[2] + Math.sin(ja) * o]); }
      strands.push({ node: chain(G, hp, top.node, F.TRUNK, 0, 0.022 * sc * Math.sqrt(P0.strand ?? 1), 0.012 * sc * Math.sqrt(P0.strand ?? 1)), pts: hp }); }
  };
  const blades = (G, desc, rnd) => {
    const L = [], n = Math.max(5, Math.round(P0.fans * (0.35 + 0.65 * (K.branchDensity ?? 1)) * (0.62 + 0.55 * age) * (1 - 0.35 * fm.open))), dead = Math.round((P0.skirt ?? 0) * (0.25 + 1.1 * age) + fm.dead * 6), a0 = rnd() * TAU, lf = K.leafSize ?? 1;
    /* a point on the stem's side, m metres under its top */
    const down = (m, a, out = 0.9) => { const n = top.pts.length - 1, H1 = top.pts[n][1], t = clamp(1 - m / H1, 0.02, 1) * n, k = Math.min(n - 1, Math.floor(t)), f = t - k, A = top.pts[k], B = top.pts[k + 1], r = (G.fixR[top.f0 + k] * (1 - f) + G.fixR[top.f0 + k + 1] * f) * out; return { p: [A[0] + (B[0] - A[0]) * f + Math.cos(a) * r, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f + Math.sin(a) * r], node: top.f0 + k + 1 }; };
    const fan = (a, e, size, stalk, brown, broken, under = 0) => {
      const d0 = dirOf(a, e), arch = 0.35 + 0.25 * rnd(), b0 = under ? down(under, a).p : add(top.p, d0, top.r * 0.7), pr = rnd(), st = leafAt({ base: b0, dir: d0, node: top.node, r: pr, len: stalk, width: 0.022 * Math.sqrt(sc * P0.fan) * (P0.radius > 0.1 ? 1.4 : 0.8), type: brown ? BLADE.wood : BLADE.entire, profile: 'strap', petiole: 0, droop: brown ? 0.25 : arch * (0.7 + fm.droop), fold: 0.7, rows: 4, cols: 1 });
      L.push(st);
      /* the stalk bends under the fan (buildBlades' own steps, followed here), so the fan starts where it ends */
      let d = norm(st.dir), p = b0; for (let r = 1; r <= 4; r++) { d = norm([d[0], d[1] - st.droop * 0.25 * (0.4 + 0.4 * r), d[2]]); p = add(p, d, stalk / 4); }
      const h = norm(cross(d, [0, 1, 0.0001])); { const n0 = norm(cross(h, d)), dip = brown ? 0.2 : (0.35 + 0.6 * rnd()) * clamp(1.25 - e, 0.2, 1); d = norm(add([d[0] * Math.cos(dip), d[1] * Math.cos(dip), d[2] * Math.cos(dip)], n0, -Math.sin(dip))); }   /* the blade nods at the stalk's end, so its face looks out */
      const nrm = norm(add(cross(h, d), [0, 1, 0], brown ? 0 : 0.15)), S = Math.max(5, Math.round(P0.segs * (brown ? 0.47 : 1))), span = P0.round * (brown ? (P0.coat ? 0.55 : 0.35) : 1), roll = (rnd() - 0.5) * 0.5;
      if (P0.disc && !brown) {   /* a nearly whole round leaf: pleats side by side, each a roof, short teeth at the rim; the droop is the leaf's own, so the pleats stay joined; tattered, it splits here and there */
        const dr = 0.12 + 0.2 * rnd() + 0.4 * fm.droop, cup = 0.1 + 0.12 * rnd();
        for (let j = 0; j < S; j++) { if (rnd() < 0.12 * fm.tat + (broken ? 0.4 : 0)) continue; const v = (j / (S - 1)) * 2 - 1, t = v * span, len = size * (1 - 0.1 * v * v) * (0.985 + 0.03 * rnd());
          L.push(leafAt({ base: p, dir: norm(add(add([d[0] * Math.cos(t), d[1] * Math.cos(t), d[2] * Math.cos(t)], h, Math.sin(t)), nrm, cup)), face: nrm, node: top.node, r: pr * 0.8 + rnd() * 0.2, len, width: len * Math.tan(span / (S - 1)) * 1.12, type: BLADE.entire, profile: 'pleat', petiole: 0, droop: dr, fold: 0.42, curl: 0, rows: 4, cols: 1, space: 'rim', damage: fm.tat * 0.2 * rnd(), near: j % 2 === 1, grow: 1.95 })); }
        return;
      }
      for (let j = 0; j < S; j++) {
        if (broken && rnd() < 0.5) continue;
        const v = (j / (S - 1)) * 2 - 1, t = v * span + (rnd() - 0.5) * 0.05, dir = norm(add(add([d[0] * Math.cos(t), d[1] * Math.cos(t), d[2] * Math.cos(t)], h, Math.sin(t)), nrm, 0.16 + 0.22 * Math.abs(v))), len = size * (1 - 0.26 * v * v) * (0.94 + 0.12 * rnd());
        L.push(leafAt({ base: p, dir, face: norm(add(nrm, h, (j % 2 ? 1 : -1) * 0.22 + roll * 0.4)), node: top.node, r: pr * 0.6 + rnd() * 0.4, len, width: len * Math.tan((span / (S - 1)) * 0.5) * (P0.blunt ? 0.98 : 0.8), type: brown ? BLADE.wood : BLADE.entire, profile: P0.blunt ? 'gore2' : 'gore', petiole: 0, droop: (P0.tips ?? 0.2) * (0.7 + 0.8 * rnd()) + 0.4 * fm.droop + (brown ? 0.5 : 0), fold: 0.32, curl: 0, rows: brown ? 3 : 4, cols: 1, damage: fm.tat * 0.35 * rnd(), near: j % 2 === 1, grow: 1.95 }));
      }
    };
    for (let i = 0; i < n; i++) { const t = (i + 0.35) / n, young = i < 2; fan(a0 + i * GOLDEN, 1.45 - 2.05 * Math.pow(t, 1.15) + (rnd() - 0.5) * 0.18, P0.fan * sc * lf * (young ? 0.6 : 0.9 + 0.2 * rnd()), P0.stalk * sc * cw * (young ? 0.6 : 0.85 + 0.25 * rnd()), false, rnd() < fm.snap); }
    for (let i = 0; i < dead; i++) { const q = i / Math.max(1, dead); fan(a0 + 1 + i * GOLDEN, (P0.coat ? -0.95 : -0.75) - 0.42 * q - 0.12 * rnd(), P0.fan * sc * lf * (P0.coat ? 0.92 : 0.8), P0.stalk * sc * (P0.coat ? 0.42 : 0.62), true, false, P0.coat ? 0.05 + P0.coat * sc * q : 0); }   /* last year's, hanging against the stem; a coat of them down the stem of a Washingtonia */
    for (let i = 0, nb = Math.round((P0.boots ?? 0) * (0.6 + 0.7 * age)); i < nb; i++) { const a = a0 + i * GOLDEN, s = down((0.12 + (P0.boots * 0.075) * (i + 0.5) / nb) * top.r * 3.4, a, 0.82), len = top.r * (1.3 + 0.6 * rnd()); L.push(leafAt({ base: s.p, dir: dirOf(a, 1.3 - 0.2 * rnd()), face: dirOf(a, 0), node: s.node, r: rnd(), len, width: top.r * 0.17, type: BLADE.wood, profile: 'strap', petiole: 0, droop: 0.1, fold: 0.15, curl: 0, rows: 3, cols: 1, near: i % 2 === 1, grow: 1.4 })); }   /* the feet of old leaf stalks, still on the stem under the crown */
    for (const s of strands) for (let q = 1; q < 5; q++) for (let j = 0; j < 5; j++) { const o3 = dirOf((j * TAU) / 5 + q, -0.35), len = 0.3 * sc * (P0.strand ?? 1) * (0.8 + 0.4 * rnd()); L.push(leafAt({ base: add(s.pts[q], o3, 0.02 * sc * (P0.strand ?? 1)), dir: o3, node: s.node, r: rnd(), len, width: len * 0.26, type: BLADE.bract, profile: 'bud', petiole: 0, droop: 0.7, wrap: 1, rows: 3, cols: 2, near: j % 2 === 1, grow: 1.5 })); }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- a slime mold: points thrown over a lobed patch, each joined to the nearest one nearer the middle, some to a neighbour too; a vein is as thick as what it feeds */
function describeWeb({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, age = K.age ?? 0.55, fm = formOf(K), reach = P0.reach * Math.max(0.6, H / SPECIES[species].height) * (K.crownWidth ?? 1) * (0.55 + 0.75 * age), root = { node: 0 };
  widen(R, x, z, reach * 1.2, 0.3);
  const trunks = (G) => { root.node = chain(G, [[x, 0, z], [x, 0.004, z]], -1, F.TRUNK, 0, 0.005, 0.005); };
  const blades = (G, desc, rnd) => {
    const L = [], ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU], edge = (a) => reach * (0.78 + 0.17 * Math.sin(3 * a + ph[0]) + 0.12 * Math.sin(5 * a + ph[1]) + 0.07 * Math.sin(9 * a + ph[2])), N = Math.round(P0.points * clamp(K.branchDensity ?? 1, 0.2, 2.2)), pts = [{ x: 0, z: 0, r: 0, u: 0, a: 0, up: -1, w: 1, kids: 0 }], links = [];
    for (let i = 0; i < N; i++) { const a = i * GOLDEN + (rnd() - 0.5) * 0.9, u = Math.pow((i + rnd()) / N, 0.62), r = edge(a) * u; if (rnd() < 0.35 * fm.open) continue; pts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r, a, u, up: -1, w: 1, kids: 0 }); }
    pts.sort((p, q) => p.r - q.r);
    for (let i = 1; i < pts.length; i++) {
      const P = pts[i]; let b = 0, bd = 1e9, c = -1, cd = 1e9;
      for (let j = 0; j < i; j++) { const Q = pts[j], cost = Math.hypot(P.x - Q.x, P.z - Q.z) + 0.22 * Q.r; if (cost < bd) { c = b; cd = bd; b = j; bd = cost; } else if (cost < cd) { c = j; cd = cost; } }
      P.up = b; pts[b].kids++; if (c > 0 && c !== b && rnd() < 0.24) links.push([i, c]);
    }
    for (let i = pts.length - 1; i > 0; i--) pts[pts[i].up].w += pts[i].w;
    const vein = (P, Q, w, near) => { const type = rnd() < 0.5 * fm.dead ? BLADE.wood : BLADE.bract; if (w < 0.0065 && rnd() < 0.5 * fm.snap) return;
      const dx = Q.x - P.x, dz = Q.z - P.z, len = Math.hypot(dx, dz); if (len < 1e-4) return; const b = 0.35 * (K.gnarl ?? 1) * (rnd() - 0.5) * len, m = { x: (P.x + Q.x) / 2 - (dz / len) * b, z: (P.z + Q.z) / 2 + (dx / len) * b };
      for (const [A, B] of [[P, m], [m, Q]]) { const l2 = Math.hypot(B.x - A.x, B.z - A.z), d = [(B.x - A.x) / l2, 0, (B.z - A.z) / l2]; L.push(leafAt({ base: [x + A.x - d[0] * w * 0.4, 0.0012, z + A.z - d[2] * w * 0.4], dir: d, face: [0, 1, 0], node: root.node, r: rnd(), len: l2 + w * 0.8, width: w, type, profile: 'vein', petiole: 0, droop: 0, fold: 0, curl: 0, bulge: w * 0.9, rows: 3, cols: 1, near, grow: 1.4 })); }
    };
    const wOf = (w) => 0.0036 * (0.75 + 0.5 * age) * Math.pow(w, 0.42) * (K.trunkGirth ?? 1);
    for (let i = 1; i < pts.length; i++) vein(pts[i], pts[pts[i].up], wOf(pts[i].w), pts[i].w < 5 && i % 4 !== 0);
    for (const [i, j] of links) vein(pts[i], pts[j], wOf(1.2), true);
    /* the front: the sheet's lobes where the web ends */
    for (const P of pts) if (P.kids === 0 && P.u > 0.52) for (let j = 0; j < 3; j++) { const a = P.a + [0, 0.8, -0.75][j] + 0.4 * (rnd() - 0.5), len = reach * (0.055 + 0.045 * rnd()) * (0.8 + 0.4 * (K.leafSize ?? 1)); L.push(leafAt({ base: [x + P.x - Math.cos(a) * len * 0.3, 0.001 + 0.0006 * j, z + P.z - Math.sin(a) * len * 0.3], dir: [Math.cos(a), 0, Math.sin(a)], face: [0, 1, 0], node: root.node, r: rnd(), len, width: len * 0.42, type: BLADE.bract, profile: 'pad', petiole: 0, droop: 0, fold: 0, curl: 0, bulge: 0.0035, rows: 3, cols: 1, damage: fm.tat * 0.3 * rnd(), near: j > 0, grow: 1.6 })); }
    for (let i = 0, ns = Math.round(50 * age * bloomK(K)); i < ns; i++) { const P = pts[1 + Math.floor(rnd() * (pts.length - 1))], h = H * (0.05 + 0.05 * rnd()) * (1 + 2 * fm.lift); L.push(leafAt({ base: [x + P.x, 0, z + P.z], dir: norm([rnd() - 0.5 + fm.droop, 3, rnd() - 0.5]), node: root.node, r: rnd(), len: h, width: h * 0.2, type: BLADE.bract, profile: 'spore', petiole: 0, droop: 0, wrap: 1, rows: 5, cols: 2, near: i % 4 !== 0, grow: 1.5 })); }   /* spore heads on short stalks */
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}
export const JUNGLE_FORMS_BY_KIND = { moth: describeMoth, canes: describeCanes, urns: describeUrns, fans: describeFans, web: describeWeb };
