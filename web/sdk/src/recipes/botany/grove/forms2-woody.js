// forms2-woody.js: THE BETTER FORMS OF NINE WOODY PLANTS. Each is a new grove key beside the old one, which is untouched (../forms2.js says why and maps the ids). @part job: cushion shrubs clothed to the ground, prickly pear grown pad on pad, a shingled climbing philodendron, a full cacao, a feathery jacaranda, as grove plants All are plain descriptions of the under-canopy kind (understorey.js: trunks and blades, solid geometry, the meshlet route, a near and a mid mesh, a far card). the mid mesh. cushion a dome of shoots from the ground up, on a few hidden stems: thyme, spiny burnet, gorse, cistus, Greek sage pads each pad grows from the rim of the pad before it, two or three to a pad, in nearly its plane; fruit on the top rims shingle a philodendron wound round its host, leaves on every side, small and flat low, big and hanging high fanlimbs the cacao: a short trunk, a ring of limbs that fork flat, leaves in two ranks hanging along every branch, pods on the old wood feather the jacaranda: a vase of forking limbs, feathery leaves at the tips, flower trusses over the whole crown The sliders each reads: height, crownWidth, branchDensity (fullness), leafSize, age, gnarl, trunkGirth, blossom (the amount; its colour comes with the palette's flower), and form: droop, gaps, broken, lift (clear trunk), lean, tatter, deadWood.
import { SPECIES } from './jungle-species.js';
import { BLADE } from './trees.js';
import { chain, F } from './palms.js';
import { livedStem } from '../lived.js';
import { GOLDEN, TAU, norm, cross, clamp, plant, blade, rootOf, stubEnd } from './under-kit.js';

const woody = (o) => { const p = plant({ greenStem: 0, tint: { bark: [1, 1, 1] }, ...o }); delete p.region; return p; };
export const FORMS_WOODY = {
  thyme2: woody({ label: 'Wild thyme', height: 0.32, gloss: 0.2, bloom: { colour: '#c8a2d8', share: 1 }, under: { kind: 'cushion', aspect: 1.15, shoots: 270, stems: 7, stemR: 0.018, fine: 1, leaf: { len: 0.05, width: 0.24, per: 6, profile: 'oblong' }, flower: { kind: 'head', n: 120, size: 0.06 } } }),
  burnet2: woody({ label: 'Spiny burnet', height: 0.5, gloss: 0.15, bloom: { colour: '#b8402a', share: 1 }, under: { kind: 'cushion', aspect: 0.95, shoots: 380, stems: 8, stemR: 0.018, sprig: { len: 0.3, width: 0.3, count: 7 }, thorns: 2, flower: { kind: 'berry', n: 120, size: 0.024 } } }),
  gorse2: woody({ label: 'Gorse', height: 1.8, gloss: 0.25, bloom: { colour: '#f2c818', share: 1 }, under: { kind: 'cushion', aspect: 0.62, shoots: 440, stems: 8, stemR: 0.016, fine: 1, leaf: { len: 0.19, width: 0.075, per: 4, profile: 'strap' }, lumps: 1.3, flower: { kind: 'pea', n: 560, size: 0.115 } } }),
  cistus2: woody({ label: 'Cistus', height: 1, gloss: 0.15, bloom: { colour: '#e08ab8', share: 1 }, under: { kind: 'cushion', aspect: 0.62, shoots: 330, stems: 8, stemR: 0.016, leaf: { len: 0.13, width: 0.25, per: 5, profile: 'ovate' }, flower: { kind: 'saucer', n: 50, size: 0.042 } } }),
  sage2: woody({ label: 'Greek sage', height: 0.8, gloss: 0.1, bloom: { colour: '#b8a2d8', share: 1 }, under: { kind: 'cushion', aspect: 0.68, shoots: 300, stems: 8, stemR: 0.018, leaf: { len: 0.135, width: 0.18, per: 5, profile: 'oblong' }, flower: { kind: 'spire', n: 34, size: 0.2 } } }),
  pear2: woody({ label: 'Prickly pear', rev: 3, height: 1.8, gloss: 0.35, dryColour: '#7c7260', bloom: { colour: '#b8324a', share: 1, dials: 'fruit' }, under: { kind: 'pads', pad: 0.34, stems: 3 } }),
  philodendron2: plant({ label: 'Climbing philodendron', height: 9, gloss: 0.85, under: { kind: 'shingle', host: 0.15, leaf: 0.62, vines: 2 }, bark: { scale: 0.3, furrow: 0.2, plates: 0.4, upper: 2, rings: 0 }, tint: { bark: [0.95, 0.95, 0.9] } }),
  cacao2: plant({ label: 'Cacao', rev: 2, height: 6, gloss: 0.55, under: { kind: 'fanlimbs', limbs: 5, pods: 22 }, bark: { scale: 0.25, furrow: 0.2, plates: 0.35, upper: 2, rings: 0 }, tint: { bark: [1.0, 0.96, 0.9] } }),
  jacaranda2: woody({ label: 'Jacaranda', rev: 3, height: 9.5, gloss: 0.3, bloom: { colour: '#b79ae8', share: 1 }, under: { kind: 'feather', limbs: 5, tips: 150 }, bark: { scale: 0.3, furrow: 0.35, plates: 0.3, upper: 2, rings: 0 }, tint: { bark: [1, 1, 1] } }),
};
Object.assign(SPECIES, FORMS_WOODY);

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const faceUp = (d) => { const u = Math.abs(d[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0], k = dot(u, d); return norm([u[0] - d[0] * k, u[1] - d[1] * k, u[2] - d[2] * k]); };
/** a unit vector square to d, turned by a round it */
export const across = (d, a) => { const f = faceUp(d), s = norm(cross(d, f)); return [f[0] * Math.cos(a) + s[0] * Math.sin(a), f[1] * Math.cos(a) + s[1] * Math.sin(a), f[2] * Math.cos(a) + s[2] * Math.sin(a)]; };
/** a blade by its direction (under-kit's blade takes angles) */
export const leafAt = (o) => { const dir = norm(o.dir), b = { ...blade({ a: 0, e: 0, ...o }), dir, face: o.face ?? faceUp(dir) }; if (o.near) b.near = true; if (o.grow) b.grow = o.grow; if (o.bulge) b.bulge = o.bulge; if (o.wrap) b.wrap = o.wrap; if (o.ridge) b.ridge = o.ridge; if (o.space) b.space = o.space; return b; };
/** the sliders as they are set (index.js groveKnobs form): 0 or 1 is the plant as it comes, so a slider at its default changes nothing */
export const formOf = (K) => { const f = K.form ?? {}; return { droop: f.droop ?? 0, open: Math.max(0, (f.gaps ?? 1) - 1), snap: Math.max(0, (f.broken ?? 0.2) - 0.2), lift: Math.max(0, f.lift || 0), fruit: f.fruit ?? 1, tat: f.tatter ?? 0.35, dead: f.deadWood ?? 0, lean: Math.tan(((f.lean ?? 0) * Math.PI) / 180), dir: ((f.leanDir ?? 40) * Math.PI) / 180 }; };
/** the mid level's budget: the blades left at that level (b.near is drawn close only) may cost 0.42 of the near ones, whatever the sliders say; past it the smallest go too, and what stays widens by the share of leaf area that went, so the
 *  plant keeps its weight. Costs as trees.js buildBlades counts them */
const thinMid = (L) => {
  const tri = (b, q) => 4 * Math.max(3, Math.round((b.rows ?? 12) * q)) * Math.max(1, Math.round((b.cols ?? 3) * q)), area = (b) => b.length * b.width; let near = 0, mid = 0, A = 0; for (const b of L) { near += tri(b, 1); if (!b.near) { mid += tri(b, 0.5); A += area(b); } }
  const cap = 0.42 * near; if (mid <= cap || !(A > 0)) return L; const mix = (i) => ((Math.imul(i + 1, 2654435761) >>> 0) / 4294967296) * 0.5 + 0.75, order = L.map((b, i) => [b, area(b) * mix(i)]).filter(([b]) => !b.near).sort((x, y) => x[1] - y[1]); let gone = 0;
  for (const [b] of order) { if (mid <= cap) break; mid -= tri(b, 0.5); gone += area(b); b.near = true; } const k = Math.min(1.6, A / Math.max(0.5 * A, A - gone)); for (const b of L) if (!b.near) b.grow = (b.grow ?? 1) * k; return L; };
/** the description, its Lean slider laid over whatever grew: the higher a point, the further it stands over */
export const made = (kind, R, K, seed, H, trunks, blades) => { const f = formOf(K), life = livedStem(K, kind, seed), wa = ((K.windBentDir ?? 70) * Math.PI) / 180, wb = 0.3 * (K.windBent ?? 0), dx = f.lean * Math.cos(f.dir) + (life ? life.lean * Math.cos(life.az) : 0) + wb * Math.sin(wa), dz = f.lean * Math.sin(f.dir) + (life ? life.lean * Math.sin(life.az) : 0) - wb * Math.cos(wa), over = Math.hypot(dx, dz) > 1e-4;   /* the Lean slider, its past (lived.js) and the years of wind */
  return { key: `form2|${kind}|${seed}|${H.toFixed(2)}${SPECIES[kind]?.rev ? '|r' + SPECIES[kind].rev : ''}` /* rev: a shape changed in place before any saved scene had it: an older bake is not its bake */, roots: [R], K, seed, H, noColonise: true, noCards: true, solidBlades: true,
    trunks: (G, desc, rnd) => { const n0 = G.n; trunks(G, desc, rnd); if (over) for (let i = n0; i < G.n; i++) { const y = Math.max(0, G.y[i]); G.x[i] += dx * y; G.z[i] += dz * y; } },
    blades: (G, desc, rnd) => { const L = thinMid(blades(G, desc, rnd)); if (over) for (const b of L) { const y = Math.max(0, b.base[1]); b.base = [b.base[0] + dx * y, b.base[1], b.base[2] + dz * y]; } return L; } }; };
export const bloomK = (K) => clamp(K.blossom ?? 1, 0, 2);

/* ---------- a cushion: shoots over a whole dome down to the ground, each its leaves or a sprig, on stems nobody sees; lumpy, a few dead patches with age */
function describeCushion({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, H0 = SPECIES[species].height, age = K.age ?? 0.55, fm = formOf(K), up0 = H * Math.min(0.6, fm.lift), Rh = (H - up0) * 0.94, Rw = H * P0.aspect * (K.crownWidth ?? 1) * (0.85 + 0.3 * age), stems = [];
  const trunks = (G, desc, rnd) => {
    stems.length = 0; const g1 = K.trunkGirth ?? 1, first = chain(G, [[x, -0.03 * H, z], [x, 0.02 * H, z]], -1, F.TRUNK, 0, H * P0.stemR * 1.6 * g1, H * P0.stemR * 1.3 * g1);
    for (let i = 0, n = P0.stems; i < n; i++) {
      const a = i * GOLDEN + rnd() * 0.5, e = 0.25 + 1.15 * ((i + 0.5) / n), d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], pts = [], g = 0.05 * (K.gnarl ?? 1) * H;
      for (let j = 1; j <= 4; j++) { const u = j / 4; pts.push([x + d[0] * Rw * 0.45 * u + (rnd() - 0.5) * g, 0.02 * H + up0 * Math.min(1, 2 * u) + d[1] * Rh * 0.45 * u * (0.7 + 0.3 * u), z + d[2] * Rw * 0.45 * u + (rnd() - 0.5) * g]); }
      stems.push({ d, node: chain(G, pts, first, F.TRUNK, 0, H * P0.stemR * g1, H * P0.stemR * 0.45) });
    }
  };
  const nodeOf = (d) => { let b = stems[0], k = -2; for (const s of stems) { const q = dot(s.d, d); if (q > k) { k = q; b = s; } } return b.node; };
  const blades = (G, desc, rnd) => {
    const L = [], ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU], lump = P0.lumps ?? 1, N = Math.round(P0.shoots * (K.branchDensity ?? 1) * (0.8 + 0.35 * age)), ls = K.leafSize ?? 1, holes = clamp(0.02 + fm.dead * 0.3, 0, 0.45), cut = rnd() * TAU, wedge = fm.snap * 1.1;
    const shell = (a, el) => 1 + lump * (0.1 * Math.sin(3 * a + ph[0]) * Math.cos(2.3 * el + ph[1]) + 0.075 * Math.sin(5 * a + ph[1] + 3 * el) + 0.05 * Math.sin(9 * a - 6 * el + ph[2]));
    const spot = (u, a) => { const y = clamp(u, 0, 1), el = Math.asin(y), c = Math.cos(el), d = [Math.cos(a) * c, y, Math.sin(a) * c], k = shell(a, el); return { d, p: [x + d[0] * Rw * k, up0 + Math.max(0.015 * H, d[1] * Rh * k), z + d[2] * Rw * k] }; };
    /* a rough closed layer deep under the shoots, in their shade: no ground and no stem shows through */
    for (let i = 0, n = P0.sprig || P0.fine ? 230 : 72, fine = P0.sprig || P0.fine ? 0.46 : 1; i < n; i++) { const S = spot(1 - (i + 0.5) / n, i * GOLDEN), a = Math.atan2(S.d[2], S.d[0]), dir = norm([Math.cos(a) * S.d[1] + (rnd() - 0.5) * 0.9, -Math.hypot(S.d[0], S.d[2]) + (rnd() - 0.5) * 0.5, Math.sin(a) * S.d[1] + (rnd() - 0.5) * 0.9]), len = H * (0.28 + 0.25 * P0.aspect) * (0.8 + 0.4 * rnd()) * fine, k = 0.55 + 0.2 * rnd(); L.push(leafAt({ base: add([x + (S.p[0] - x) * k, up0 + Math.max(0.12 * H, (S.p[1] - up0) * k), z + (S.p[2] - z) * k], dir, -len * 0.5), dir, face: norm(add(S.d, across(S.d, rnd() * TAU), 0.5)), node: nodeOf(S.d), r: rnd() * 0.3, len, width: len * 0.3, profile: 'ovate', petiole: 0, droop: 0.1, fold: 0.3, curl: 0.2, rows: 3, cols: 1, near: i % 2 === 1, grow: 1.7 })); }
    for (let i = 0; i < N; i++) {
      const inner = i % 5 === 4, S = spot(1 - (i + 0.5) / N, i * GOLDEN + (rnd() - 0.5) * 0.3), dead = rnd() < holes, node = nodeOf(S.d), ax = norm([S.d[0], S.d[1] + 0.45 - 0.55 * fm.droop, S.d[2]]), near = i % 2 === 1, az = Math.atan2(S.d[2], S.d[0]), off = Math.abs(((az - cut + 3 * Math.PI) % TAU) - Math.PI);
      if (off < wedge && S.d[1] < 0.85) continue;   /* a side torn out (Broken limbs) */
      if (fm.open > 0 && 0.5 + 0.5 * Math.sin(4 * az + ph[2]) * Math.cos(5 * S.d[1] + ph[0]) < 0.42 * fm.open) continue;   /* open patches (Gaps) */
      const p = inner ? [x + (S.p[0] - x) * 0.82, up0 + (S.p[1] - up0) * 0.82, z + (S.p[2] - z) * 0.82] : add(S.p, S.d, (rnd() - 0.7) * 0.09 * H);
      if (P0.sprig) {   /* two feathery sprigs a shoot: tiny leaves or spines along a twig */
        const g = P0.sprig, len = Math.min(0.42, g.len * Math.sqrt(H * H0)) * ls * (0.75 + 0.5 * rnd()), t = across(S.d, rnd() * TAU), dir = norm([ax[0] * 0.75 + t[0] * 0.75, ax[1] * 0.75 + t[1] * 0.75 + 0.15, ax[2] * 0.75 + t[2] * 0.75]), f0 = add(S.d, across(S.d, rnd() * TAU), 0.55), face = norm(add(f0, dir, -dot(f0, dir)));
        L.push(leafAt({ base: add(p, dir, -len * 0.6), dir, face, node, r: rnd(), len, width: len * g.width * (dead ? 0.1 : 1), type: dead ? BLADE.wood : BLADE.pinnate, profile: 'frond', count: g.count, petiole: 0.03, droop: 0.05 + 0.2 * Math.max(0, fm.droop), damage: fm.tat * 0.4 * rnd(), fold: 0.35, curl: 0.1, rows: 3, cols: 1, near, grow: 1.6 }));
      } else {   /* broad leaves set round the shoot, the lower ones wider out */
        const g = P0.leaf, len = g.len * ls * Math.sqrt(H / H0), a0 = rnd() * TAU, n = g.per;
        for (let j = 0; j < n; j++) { const s = j / n, dir = norm(add(ax, across(ax, a0 + j * GOLDEN), 0.45 + 0.75 * (1 - s))), k = (0.75 + 0.4 * rnd()) * (1 - 0.35 * s), f0 = add(S.d, across(S.d, rnd() * TAU), 0.6), face = norm(add(f0, dir, -dot(f0, dir))); L.push(leafAt({ base: add(p, ax, -len * 0.9 * (1 - s)), dir, face, node, r: rnd(), len: len * k, width: len * k * g.width, type: dead ? BLADE.wood : BLADE.entire, profile: g.profile, petiole: 0.08, droop: 0.12 + 0.3 * Math.max(0, fm.droop), damage: fm.tat * 0.4 * rnd(), fold: 0.25, curl: 0.15, rows: 3, cols: 1, near: j % 2 === 1 || j === 4, grow: 1.7 })); }
      }
      if (P0.thorns && !inner) for (let t = 0; t < P0.thorns; t++) { const dir = norm(add(ax, across(ax, rnd() * TAU), 0.5 + 0.7 * rnd())), len = H * 0.12 * (0.7 + 0.6 * rnd()); L.push(leafAt({ base: add(p, dir, -len * 0.4), dir, node, r: rnd(), len, width: len * 0.03, type: BLADE.wood, profile: 'strap', petiole: 0, droop: 0, fold: 0.6, curl: 0, rows: 3, cols: 1, near: t > 0 || near, grow: 1.6 })); }
    }
    const f = P0.flower, nf = Math.round(f.n * bloomK(K) * (0.7 + 0.3 * (K.branchDensity ?? 1))), sz = f.size * (f.kind === 'saucer' ? 1 : f.kind === 'pea' ? 0.6 : H);
    const petal = (o) => L.push(leafAt({ type: BLADE.bract, petiole: 0, droop: 0, rows: 3, cols: 1, r: rnd(), ...o }));
    for (let i = 0; i < nf; i++) {
      const S = spot(1 - Math.pow((i + rnd()) / nf, 0.85) * (f.kind === 'spire' ? 0.6 : 0.93), i * GOLDEN * 1.37 + rnd() * 1.4), node = nodeOf(S.d), up = norm([S.d[0], S.d[1] + 0.8, S.d[2]]), p = add(S.p, S.d, 0.02 * H), near = i % 2 === 1;
      if (f.kind === 'saucer') {   /* a rock rose: five wide crumpled petals open flat round a yellow eye */
        const c = norm(add(up, across(up, rnd() * TAU), 0.35)), a0 = rnd() * TAU; for (let k = 0; k < 5; k++) petal({ base: add(p, c, 0.012), dir: norm(add(c, across(c, a0 + (k * TAU) / 5), 2.6)), face: c, node, len: sz * (0.9 + 0.2 * rnd()), width: sz * 0.62, profile: 'fan', fold: -0.08, curl: -0.25 });
        petal({ base: add(p, c, 0.014), dir: c, node, len: sz * 0.28, width: sz * 0.12, type: BLADE.wood, near: true });
      } else if (f.kind === 'spire') {   /* a stalk above the leaves with four whorls */
        const len = sz * (0.8 + 0.5 * rnd()), d = norm([S.d[0] * 0.35, 1, S.d[2] * 0.35]); L.push(leafAt({ base: p, dir: d, node, r: rnd(), len, width: len * 0.025, profile: 'strap', petiole: 0, droop: 0, fold: 0.6, rows: 3, cols: 1 }));
        for (let w = 0; w < 4; w++) for (let k = 0; k < 3; k++) petal({ base: add(p, d, len * (0.42 + 0.17 * w)), dir: norm(add(across(d, (k * TAU) / 3 + w), d, 0.5)), node, len: H * 0.028 * (1.15 - 0.15 * w), width: H * 0.011, profile: 'ovate', fold: 0.5, near: (k + w) % 2 === 1, grow: 1.4 });
      } else for (let k = 0, n = f.kind === 'head' ? 3 : f.kind === 'pea' ? 1 : 2; k < n; k++) petal({ base: add(p, S.d, f.kind === 'pea' ? 0.05 * H * rnd() : 0), dir: norm(add(up, across(up, (k * TAU) / n + rnd()), f.kind === 'pea' ? 0.9 : 0.6)), node, len: sz * (0.8 + 0.4 * rnd()), width: sz * (f.kind === 'pea' ? 0.5 : 0.42), profile: 'ovate', fold: f.kind === 'pea' ? 0.35 : 0.8, near: near || k > 0, grow: 1.8 });
    }
    for (const b of L) if (b.base[1] < 0) b.base[1] = 0;   /* the lowest shoots start at the ground, never under it */
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- prickly pear: every pad stands on the rim of the one before it */
function describePads({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, cw = K.crownWidth ?? 1, fm = formOf(K), wild = 0.6 + 0.4 * (K.gnarl ?? 1), roots = [];
  const trunks = (G, desc, rnd) => {
    roots.length = 0; const n = Math.max(1, Math.round(P0.stems * (0.6 + 0.6 * age) * clamp(cw, 0.5, 2)));
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + rnd(), r = i ? 0.22 * sc * Math.sqrt(i) * cw : 0, b = [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], h = 0.16 * sc * (0.7 + 0.6 * age) + 0.5 * H * fm.lift, rr = 0.055 * sc * (K.trunkGirth ?? 1);
      const node = stubEnd(G, chain(G, [[b[0], -0.05, b[2]], [b[0], h * 0.5, b[2]], [b[0] + Math.cos(a) * 0.02, h, b[2] + Math.sin(a) * 0.02]], -1, F.TRUNK, 0, rr, rr * 0.7)); roots.push({ p: [b[0], h * 0.75, b[2]], a, node }); }
  };
  const blades = (G, desc, rnd) => {
    const L = [], size = P0.pad * sc * (K.leafSize ?? 1); let budget = Math.round(44 * (K.branchDensity ?? 1) * (1 - 0.6 * fm.snap));
    /* two rounded halves back to back. p: where it joins, d: the way it grows, n: its face */
    const slab = (o) => { for (const s of [1, -1]) L.push(leafAt({ ...o, face: o.n.map((v) => v * s), profile: 'pad', petiole: 0, droop: 0, fold: 0, curl: 0 })); };
    const pad = (p, d, n, len, node, depth) => { const w = len * (0.31 + 0.06 * rnd()); budget--; slab({ base: p, dir: d, n, node, r: rnd(), len, width: w, type: depth > 2 && rnd() < 0.22 * fm.dead * fm.dead ? BLADE.wood : BLADE.entire, damage: fm.tat * 0.3 * rnd(), rows: 8, cols: 2, space: 'ends', bulge: len * (depth ? 0.055 : 0.085) }); return { p, d, n, len, w, node, depth }; };
    let front = roots.map((q) => pad(q.p, norm([Math.cos(q.a) * 0.25, 1, Math.sin(q.a) * 0.25]), [Math.cos(q.a + 1.57), 0, Math.sin(q.a + 1.57)], size * 1.12, q.node, 0));
    const tips = [];
    for (let g = 1; g < 7 && front.length && budget > 0; g++) {
      const next = [];
      for (const P of front) {
        const side = norm(cross(P.d, P.n)), kids = g === 1 ? 2 + (rnd() < 0.6 ? 1 : 0) : rnd() < 0.12 + 0.05 * g + 0.25 * fm.open ? 0 : rnd() < 0.62 ? 2 : rnd() < 0.5 ? 1 : 3;
        if (!kids || P.p[1] + P.len > H * 0.93 || budget <= 0) { tips.push(P); continue; }
        const from = rnd() < 0.5 ? 1 : -1;
        for (let k = 0; k < kids && budget > 0; k++) {
          const t = kids === 1 ? (rnd() - 0.5) * 0.7 : from * (k - (kids - 1) / 2) * (1.15 + 0.25 * rnd()), c = Math.cos(t), s = Math.sin(t), rim = add(add(P.p, P.d, P.len * (0.58 + 0.38 * c)), side, P.w * 0.95 * s), d0 = norm(add(add([0, 0, 0], P.d, c + 0.25), side, s)), d = norm([d0[0], d0[1] + 0.35 - 0.6 * fm.droop, d0[2]]);
          const n1 = add(P.n, side, Math.tan(clamp((rnd() - 0.5) * 1.5 * wild, -1.2, 1.2))), n = norm(add(n1, d, -dot(n1, d))); next.push(pad(add(rim, d, -0.02 * P.len), d, n, size * (1.02 - 0.05 * g) * (0.8 + 0.35 * rnd()), P.node, g));
        }
      }
      front = next;
    }
    tips.push(...front);
    for (const P of tips) { const side = norm(cross(P.d, P.n)), n = Math.round((1 + 3 * rnd()) * bloomK(K));
      for (let k = 0; k < n; k++) { const t = (k - (n - 1) / 2) * 0.42 + (rnd() - 0.5) * 0.15, fr = 0.075 * sc * (0.85 + 0.3 * rnd()); L.push(leafAt({ base: add(add(P.p, P.d, P.len * (0.57 + 0.4 * Math.cos(t))), side, P.w * 0.92 * Math.sin(t)), dir: norm(add(P.d, side, Math.sin(t))), face: P.n, node: P.node, r: 0.5, len: fr, width: fr * 0.28, type: BLADE.bract, profile: 'pad', petiole: 0, droop: 0, fold: 0, curl: 0, wrap: 1, rows: 5, cols: 4, space: 'ends' })); } }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- a philodendron that covers its host: two vines wound close, a leaf on every joint and on every side */
function describeShingle({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, rh = P0.host * (K.trunkGirth ?? 1), age = K.age ?? 0.55, fm = formOf(K), wob = K.gnarl ?? 1, far = ((K.crownWidth ?? 1) - 1) * 0.22, joints = [];
  const axis = (y) => [x + 0.14 * wob * Math.sin((y / H) * 2.3 + seed), y, z + 0.12 * wob * Math.cos((y / H) * 1.7 + seed)];
  const trunks = (G, desc, rnd) => {
    joints.length = 0; const reach = H * (0.62 + 0.3 * age) * (1 - 0.4 * fm.snap), hp = []; for (let k = 0; k <= 14; k++) hp.push(axis(-0.3 + (reach * 1.06 + 0.3) * (k / 14))); stubEnd(G, chain(G, hp, -1, F.TRUNK, 0, rh * 1.15, rh * 0.7));
    for (let v = 0; v < P0.vines; v++) {
      const n = Math.round(reach / 0.24), a0 = rnd() * TAU + (v * TAU) / P0.vines, turns = reach / (2.2 + rnd()), pts = [], as = [], top = v ? 0.82 : 1;
      for (let k = 0; k <= n; k++) { const t = (k / n) * top, y = 0.03 + reach * t, c = axis(y), a = a0 + (v % 2 ? -1 : 1) * turns * TAU * t + 0.25 * Math.sin(k), rr = rh * (1.15 - (0.45 * y) / H) + 0.03; pts.push([c[0] + Math.cos(a) * rr, y, c[2] + Math.sin(a) * rr]); as.push(a); }
      const first = G.n; chain(G, pts, -1, F.GROW, 0, 0.024, 0.013); pts.forEach((p, k) => { if (k) joints.push({ p, a: as[k], node: first + k, t: p[1] / reach }); });
      for (let k = 5; k < n; k += 6 + Math.floor(rnd() * 5)) { const q = pts[k], Lr = Math.min(q[1] - 0.03, 0.8 + 2 * rnd()), rp = []; if (Lr < 0.5) continue; for (let j = 1; j <= 4; j++) { const u = j / 4; rp.push([q[0] + Math.cos(as[k]) * 0.05 * u, q[1] - Lr * u, q[2] + Math.sin(as[k]) * 0.05 * u]); } chain(G, rp, first + k, F.GROW, 0, 0.007, 0.006); }   /* aerial roots */
    }
  };
  const blades = (G, desc, rnd) => {
    const L = [], ls = (K.leafSize ?? 1) * P0.leaf * (0.8 + 0.35 * age), dens = clamp(2.3 * (K.branchDensity ?? 1), 0.3, 5), tat = fm.tat * 0.4;
    for (const J of joints) if (J.t >= fm.lift) for (let m = 0, n = Math.floor(dens + rnd()); m < n; m++) {
      const a = J.a + (m % 2 ? Math.PI * 0.62 : 0) * (rnd() < 0.5 ? 1 : -1) + (rnd() - 0.5) * 0.7, c = axis(J.p[1]), rr = Math.hypot(J.p[0] - c[0], J.p[2] - c[2]), base = [c[0] + Math.cos(a) * rr, J.p[1] + (rnd() - 0.5) * 0.1, c[2] + Math.sin(a) * rr], o3 = [Math.cos(a), 0, Math.sin(a)];
      if (rnd() < 0.45 * fm.open) continue; const type = rnd() < 0.25 * fm.dead ? BLADE.wood : BLADE.entire;
      if (J.t < 0.2) { const s = ls * (0.34 + 0.9 * J.t) * (0.8 + 0.4 * rnd()), sd = (rnd() - 0.5) * 0.9; L.push(leafAt({ base, dir: [o3[0] * 0.22 - o3[2] * sd, 1, o3[2] * 0.22 + o3[0] * sd], face: o3, node: J.node, r: rnd(), len: s, width: s * 0.4, type, profile: 'heart', petiole: 0.05, droop: 0, fold: 0.06, curl: 0.15, rows: 5, cols: 1 })); }   /* young leaves pressed flat on the bark */
      else { const s = ls * (0.62 + 0.62 * J.t) * (0.8 + 0.4 * rnd()), e = 0.55 - 0.9 * rnd() * (1 - 0.4 * J.t); L.push(leafAt({ base: add(base, o3, far), dir: [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], node: J.node, r: rnd(), type, len: s * 1.28, width: s * 0.4, profile: 'heart', petiole: 0.24, droop: 0.95 + 0.4 * rnd() + 0.5 * fm.droop, fold: 0.14, curl: 0.22, rows: 7, cols: 2, damage: tat * rnd() })); }
    }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- cacao: a low ring of limbs that fork flat into a full crown, leaves in two ranks hanging along each branch */
function describeFanlimbs({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, fm = formOf(K), arms = [], wood = [], cw = 0.75 + 0.35 * (K.crownWidth ?? 1);
  const trunks = (G, desc, rnd) => {
    arms.length = 0; wood.length = 0; const jq = Math.min(H * 0.7, (1.25 + 0.35 * rnd()) * sc + 0.7 * H * fm.lift), rr = 0.105 * sc * (K.trunkGirth ?? 1) * (0.7 + 0.6 * age), pts = [], g = 0.06 * sc * (K.gnarl ?? 1);
    for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push([x + g * Math.sin(t * 3 + seed), (k ? 0 : -0.2) + jq * t, z + g * Math.cos(t * 2 + seed)]); }
    const f0 = G.n; chain(G, pts, -1, F.TRUNK, 0, rr, rr * 0.86); G.fixR[f0] = rr * 1.5; G.fixR[f0 + 1] = rr * 1.08; for (let k = 1; k <= 5; k++) for (let q = 0; q < 6; q++) wood.push({ node: f0 + k, p: pts[k], q: pts[k - 1], r: rr * 0.95 });   /* most of the fruit sits on the trunk itself */
    const run = (q, parent, a, e1, L1, r0, depth, snapped = false) => { const e = e1 - 0.35 * fm.droop, L = snapped ? L1 * 0.3 : L1;
      const n = depth === 0 ? 6 : 4, lp = [], bow = (rnd() - 0.5) * 0.7, flat = depth ? 0.4 + 0.7 * rnd() : 0.62; let p = q; for (let j = 1; j <= n; j++) { const u = j / n, aa = a + bow * u, ee = e * (1 - flat * u); p = add(p, [Math.cos(aa) * Math.cos(ee), Math.sin(ee), Math.sin(aa) * Math.cos(ee)], L / n); lp.push(p); }
      const first = G.n; chain(G, lp, parent, F.TRUNK, 0, r0, r0 * (depth === 2 ? 0.35 : 0.42)); arms.push({ first, from: q, pts: lp, n, a, bow, depth }); if (!depth) for (let j = 0; j < 3; j++) wood.push({ node: first + j, p: lp[j], q: j ? lp[j - 1] : q, r: r0 * 0.9 });
      if (depth < 2 && !snapped) for (let k = 1, s = rnd() < 0.5 ? 1 : -1; k < n; k++, s = -s) { if (depth && rnd() < 0.42) continue; run(lp[k], first + k, a + (bow * k) / n + s * (0.65 + 0.4 * rnd()), 0.05 + 1.0 * rnd(), L * (depth ? 0.6 : 0.66) * (1.1 - (0.45 * k) / n), r0 * 0.5, depth + 1); }
    };
    /* the stem goes on through the crown and its limbs leave it at every height, wide below, short and steep above: one rounded crown, no storeys */
    const up = [], hu = (H - jq) * (0.24 + 0.3 * Math.min(1, age / 0.55)), nu = 5; for (let k = 1; k <= nu; k++) up.push([pts[5][0] + 0.05 * sc * Math.sin(k * 1.3 + seed), jq + (hu * k) / nu, pts[5][2] + 0.05 * sc * (Math.cos(k * 1.7 + seed) - 1)]); const f1 = G.n; chain(G, up, f0 + 5, F.TRUNK, 0, rr * 0.8, rr * 0.36);
    const nb = Math.max(4, Math.round((P0.limbs + 4) * (0.6 + 0.4 * Math.min(1, age / 0.55)) * (0.85 + 0.2 * (K.branchDensity ?? 1)))), a0 = rnd() * TAU;
    for (let b = 0; b < nb; b++) { const t = b / (nb - 1), k = Math.min(nu, Math.max(0, Math.round(t * nu + 0.7 * (rnd() - 0.5)))); run(k ? up[k - 1] : pts[5], k ? f1 + k - 1 : f0 + 5, a0 + b * GOLDEN + 0.35 * (rnd() - 0.5), 0.62 + 0.75 * t + 0.4 * (rnd() - 0.4), (H - jq) * (0.5 + 0.22 * Math.sin(Math.PI * (0.16 + 0.72 * t))) * (0.85 + 0.3 * rnd()) * cw, rr * (0.52 - 0.2 * t), 0, b % 3 === 1 && rnd() < fm.snap * 2); }
  };
  const blades = (G, desc, rnd) => {
    const L = [], ls = (K.leafSize ?? 1) * sc, dens = K.branchDensity ?? 1, tat = fm.tat * 0.5; let i = 0;
    for (const A of arms) if (rnd() >= 0.4 * fm.dead) for (let j = A.depth ? 0 : 2; j < A.n; j++) {
      const q = A.pts[j], q0 = j ? A.pts[j - 1] : A.from, a = A.a + (A.bow * (j + 1)) / A.n, last = j === A.n - 1, m = rnd() < 0.4 * fm.open ? 0 : Math.floor((last ? 4.6 : 2.2) * dens + rnd());
      for (let s = 0; s < m; s++, i++) {
        const flush = last && A.depth && s === 0 && rnd() < 0.4, az = a + (s % 2 ? 1 : -1) * (last ? 0.35 + 0.5 * rnd() : 0.95 + 0.45 * rnd()), len = (flush ? 0.26 : 0.5 + 0.24 * rnd()) * ls, e = flush ? -1.25 : -0.15 - 0.95 * rnd(), t = last ? 0 : rnd();
        L.push(leafAt({ base: [q[0] + (q0[0] - q[0]) * t, q[1] + (q0[1] - q[1]) * t, q[2] + (q0[2] - q[2]) * t], dir: [Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)], node: A.first + j, r: rnd(), len, width: len * 0.17, type: flush ? BLADE.bract : BLADE.entire, profile: 'frond', petiole: 0.07, droop: 0.85 + 0.6 * rnd() + 0.5 * fm.droop, fold: 0.26, curl: 0.16, rows: 4, cols: 1, damage: tat * rnd(), near: i % 2 === 1, grow: 1.5 }));
      }
    }
    for (let p = 0, np = Math.round(P0.pods * (0.3 + 1.2 * age) * fm.fruit); p < np && wood.length; p++) {   /* pods: a heavy ribbed body with a drawn-out tip, hanging straight from the bark, often two or three from one cushion */
      const w = wood[Math.floor(rnd() * wood.length)], u = rnd(), a0 = rnd() * TAU, nk = 1 + Math.floor(rnd() * 2.4);
      for (let k = 0; k < nk; k++) { const a = a0 + k * 0.75, o3 = [Math.cos(a), 0, Math.sin(a)], young = rnd() < 0.25, len = (young ? 0.13 : 0.23 + 0.1 * rnd()) * sc, b = [0, 1, 2].map((i) => w.p[i] + (w.q[i] - w.p[i]) * u); if (k) p++; if (b[1] < len * 0.7) continue; L.push(leafAt({ base: add(add(b, o3, w.r * 0.9 + len * 0.05), [0, 1, 0], len * 0.1), dir: [o3[0] * (0.28 + 0.2 * rnd()), -1, o3[2] * (0.28 + 0.2 * rnd())], face: o3, node: w.node, r: rnd(), len, width: len * 0.2, type: young ? BLADE.entire : BLADE.bract, profile: 'pod', petiole: 0.03, droop: 0.12, wrap: 1, ridge: 0.13, rows: 7, cols: 5 })); }
    }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}

/* ---------- jacaranda: a broad dome. It forks low, limbs go out to every side of a half sphere and sag as they reach, feathery leaves at the tips, violet trusses over the whole outside */
function describeFeather({ species, seed, height, K, x = 0, z = 0 }) {
  const P0 = SPECIES[species].under, R = rootOf(species, { x, z, H: height, seed, K }), H = R.H, sc = H / SPECIES[species].height, age = K.age ?? 0.55, cw = 0.72 + 0.32 * (K.crownWidth ?? 1), fm = formOf(K), tips = [];
  const trunks = (G, desc, rnd) => {
    tips.length = 0; const base = H * Math.min(0.6, 0.17 * (0.85 + 0.35 * rnd()) + 0.7 * fm.lift), rr = 0.021 * H * (K.trunkGirth ?? 1) * (0.7 + 0.6 * age), la = rnd() * TAU, ln = 0.05 + 0.08 * rnd(), pts = [];
    for (let k = 0; k <= 5; k++) { const t = k / 5, off = ln * base * t * t + 0.012 * H * Math.sin(3 * t + seed); pts.push([x + Math.cos(la) * off, (k ? 0 : -0.25) + base * t, z + Math.sin(la) * off]); }
    const f0 = G.n; chain(G, pts, -1, F.TRUNK, 0, rr, rr * 0.82);
    const reach = H - base, wood = [], wide = (v) => norm([v[0] * cw, v[1], v[2] * cw]);
    /* dir: the way it sets out; it bows sideways a little and sags the more it lies flat. Its forks open in a cone round it, so the crown fills on every side and not only upward */
    const grow = (q, parent, dir, L, r0, d) => {
      const n = d < 1 ? 4 : 3 - (d > 1), lp = [], bw = across(dir, rnd() * TAU), bow = 0.3 * (K.gnarl ?? 1) * (0.4 + rnd()), sag = (0.16 + 0.1 * d + 0.35 * fm.droop) * (1 - Math.max(0, dir[1]) * 0.8); let p = q, D = dir;
      for (let j = 1; j <= n; j++) { const u = j / n; D = norm([dir[0] + bw[0] * bow * Math.sin(u * 4.2), dir[1] + bw[1] * bow * Math.sin(u * 4.2) - sag * u, dir[2] + bw[2] * bow * Math.sin(u * 4.2)]); p = add(p, D, L / n); if (p[1] < 0.13 * H) p[1] = 0.13 * H; lp.push(p); if (d > 0 || j > 2) wood.push({ p, node: G.n + j - 1 }); }
      const first = G.n, end = chain(G, lp, parent, F.TRUNK, 0, r0, r0 * 0.55), top = lp[n - 1]; if (d === 1 && rnd() < fm.snap * 0.5) return; if (d >= 2) return;
      const kids = d === 0 ? 3 : 2, roll = rnd() * TAU;
      for (let k = 0; k < kids; k++) { const c = 0.42 + 0.22 * rnd() + (d === 0 ? 0.08 : 0), s = across(D, roll + (k * TAU) / kids + (rnd() - 0.5) * 0.5), v = add([D[0] * Math.cos(c), D[1] * Math.cos(c), D[2] * Math.cos(c)], s, Math.sin(c)); grow(top, end, norm([v[0], Math.max(-0.12, v[1] + 0.1), v[2]]), L * (0.68 + 0.14 * rnd()), r0 * 0.58, d + 1); }
      if (d > 0) { const s = across(D, rnd() * TAU); grow(lp[1], first + 1, norm([D[0] + s[0] * 1.1, Math.max(-0.1, D[1] + s[1] * 1.1), D[2] + s[2] * 1.1]), L * 0.6, r0 * 0.42, 2); }
    };
    for (let b = 0, n = P0.limbs; b < n; b++) { const up = b === n - 1, a = la + b * (TAU / (n - 1)) + (rnd() - 0.5) * 0.6, e = up ? 1.3 : (b % 2 ? 0.88 : 0.45) + 0.2 * rnd(); grow(pts[5], f0 + 5, wide([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]), reach * (up ? 0.33 : 0.265 + 0.02 * (b % 2)) * (up ? 1 : 0.75 + 0.25 * cw) * (0.88 + 0.24 * rnd()), rr * (up ? 0.55 : 0.62), 0); }
    /* the crown's outside: places spread evenly over a lumpy dome, each reached by a twig from the nearest wood, nearest first, so later twigs grow off earlier ones and no side stays bare */
    const c0 = [x, H * 0.36, z], sh = rnd() * TAU, aim = [], nT = Math.round(P0.tips * (0.55 + 0.8 * age) * Math.sqrt(Math.max(0.3, K.branchDensity ?? 1)));
    for (let i = 0; i < nT; i++) {
      const y = 1 - 1.22 * ((i + 0.5) / nT), h = Math.pow(Math.max(0, 1 - y * y), y > 0 ? 0.3 : 0.5), az = i * GOLDEN + 0.35 * rnd(), lump = 1 + 0.1 * Math.sin(3 * az + sh) * h + 0.09 * Math.sin(5 * az + 7 * y + 2 * sh) + 0.06 * Math.sin(9 * y + 3 * sh), f = lump * (i % 4 === 1 ? 0.5 + 0.25 * rnd() : 0.82 + 0.18 * Math.sqrt(rnd())); if (rnd() < 0.3 * fm.open + 0.2 * fm.dead * fm.dead) continue;
      const t = [c0[0] + Math.cos(az) * h * f * 0.56 * H * cw, c0[1] + y * f * (y > 0 ? 0.57 : 0.42) * H + 0.6 * base * fm.lift - 0.1 * H * fm.droop * h, c0[2] + Math.sin(az) * h * f * 0.56 * H * cw]; let m = Infinity; for (const w of wood) m = Math.min(m, Math.hypot(w.p[0] - t[0], w.p[1] - t[1], w.p[2] - t[2])); aim.push({ t, m });
    }
    aim.sort((a, b) => a.m - b.m);
    for (const { t } of aim) {
      let w = null, m = Infinity; for (const v of wood) { const g = Math.hypot(v.p[0] - t[0], v.p[1] - t[1], v.p[2] - t[2]) * (v.p[1] > t[1] + 0.02 * H ? 1.25 : 1); if (g < m) { m = g; w = v; } } if (!w || m > 0.3 * H) continue;
      const s = across(norm([t[0] - w.p[0], t[1] - w.p[1] + 1e-4, t[2] - w.p[2]]), rnd() * TAU), q = [0, 1, 2].map((i) => w.p[i] + (t[i] - w.p[i]) * 0.5 + s[i] * m * 0.13 * (K.gnarl ?? 1) + (i === 1 ? m * 0.06 : 0)), r1 = Math.max(0.0075 * sc, 0.0021 * H * Math.sqrt(m / (0.1 * H))), end = chain(G, [q, t], w.node, F.TRUNK, 0, r1, r1 * 0.75);
      wood.push({ p: q, node: end - 1 }, { p: t, node: end }); tips.push({ p: t, q, node: end, a: Math.atan2(t[2] - z, t[0] - x) });
    }
  };
  const blades = (G, desc, rnd) => {
    const L = [], bk = bloomK(K), mid = [x, H * 0.42, z], full = 1 + 0.75 * Math.max(0, 1 - bk), ls = (K.leafSize ?? 1) * sc, nl = (1.3 + 1.7 * Math.max(0, 1 - bk)) /* out of bloom it is in full, longer leaf */ * (K.branchDensity ?? 1) * (1 - 0.4 * Math.min(1, bk));
    for (const T of tips) {
      for (let s = 0, n = Math.max(1, Math.floor(nl + rnd())); s < n; s++) { const az = T.a + (s - (n - 1) / 2) * 1.05 + (rnd() - 0.5) * 0.5, e = 0.3 - 0.35 * rnd(), len = (0.5 + 0.22 * rnd()) * ls * full; L.push(leafAt({ base: T.p, dir: [Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)], node: T.node, r: rnd(), len, width: len * 0.3, type: BLADE.pinnate, profile: 'frond', count: 8, petiole: 0.12, droop: 0.5 + 0.35 * rnd() + 0.4 * fm.droop, damage: fm.tat * 0.4 * rnd(), fold: 0.1, curl: 0.12, rows: 4, cols: 1, near: s % 2 === 1, grow: 1.4 })); }
      for (let t = 0, nt = Math.floor((1.75 * bk + rnd() * Math.min(1, bk)) * (0.6 + 0.4 * (K.branchDensity ?? 1))); t < nt; t++) {   /* a loose upright truss of trumpets */
        const o3 = norm([T.p[0] - mid[0], T.p[1] - mid[1], T.p[2] - mid[2]]), ax = norm(add(add(o3, [0, 0.55, 0]), [Math.cos(T.a + t * 2), 0, Math.sin(T.a + t * 2)], 0.4)) /* a truss stands out of the dome, whichever side it is on */, hL = (0.55 + 0.3 * rnd()) * sc, p0 = add(t ? [0, 1, 2].map((i) => T.p[i] + (T.q[i] - T.p[i]) * (0.3 * t)) : T.p, [Math.cos(T.a + t * 2.4), 0.15, Math.sin(T.a + t * 2.4)], (t ? 0.32 + 0.18 * rnd() : 0) * sc);
        for (let k = 0; k < 5; k++) { const u = (k + 0.5) / 5, len = 0.44 * sc * (1.15 - 0.4 * u);   /* fewer, larger trumpets: the same cover for a third less */ L.push(leafAt({ base: add(p0, ax, hL * (0.25 + 0.8 * u)), dir: norm(add(across(ax, k * GOLDEN), ax, -0.15 + 0.7 * u)), node: T.node, r: rnd(), len, width: len * 0.62, type: BLADE.bract, profile: 'fan', petiole: 0, droop: 0.4, fold: 0.5, curl: 0.2, rows: 3, cols: 1, near: k % 2 === 1, grow: 1.5 })); }
      }
    }
    return L;
  };
  return made(species, R, K, seed, H, trunks, blades);
}
export const FORMS_BY_KIND = { cushion: describeCushion, pads: describePads, shingle: describeShingle, fanlimbs: describeFanlimbs, feather: describeFeather };
