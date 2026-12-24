// alien-sheets/fungus.js: THE PETAL FUNGUS. A petal-fungus hybrid 3 to 8 m across, 1.5 to 4 m tall: 3 to 12 large flowing fan lobes with wavy rims that curl over, layered ribbed folds underneath with soft thickness, rising from a short fluted base (single, multi-root or a cluster of stems). Waxy white-lilac skin, peach to orange glowing from inside near the base and in the folds; grows in groups at different scales and moves slowly in the wind. Blocks (blocks.js): ribbon (each lobe a fan: narrow at the stem, wide and ruffled at its rim, curling under), sweep (the fluted stem with its feet).
import { livingLike } from '../../shading/living-skin.js'; import { silkLike } from '../../shading/silk-skin.js'; import { newLook, roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { BREAKUP_SCHEMA } from '../../shading/breakup.js';
import { selfShade } from './self-shade.js';
import { relaxSheets } from '../components/avoid.js';
import { mesh, ribbon, sweep, finish, catmull, rngOf, hex, mix3, sstep, clamp, lerp, curvShade, knobsOf, num, int, colr, TAU, V } from './blocks.js';

export const FUNGUS_SCHEMA = {
  diameter: num(5.5, 3, 8, 'how wide the lobes spread (m)', 'diameter'),
  height: num(2.6, 1.5, 4, 'how tall it stands (m)', 'height'),
  lobes: int(6, 3, 12, 'fan lobes', 'lobe count'),
  stems: int(1, 1, 4, 'stems in the cluster (each with its own lobes)', 'stems'),
  lobeWidth: num(0.5, 0.25, 1, 'how wide each lobe fans out, as a share of the diameter', 'lobe width'),
  spread: num(0.6, 0, 1, 'how far the lobes lean out (0 upright cup, 1 flat open)', 'spread'),
  rimCurl: num(0.5, 0, 1, 'how far the rims curl over and under (flat to highly curled)', 'rim curl'),
  cup: num(0.1, -0.5, 1, 'how cupped each lobe is across (below 0 it arches)', 'cup'),
  folds: int(16, 4, 40, 'ribbed folds along each lobe (coarse to fine)', 'fold density'),
  foldDepth: num(0.05, 0, 0.12, 'how deep the folds are', 'fold depth'),
  ...roundRows('petal fungus', () => ({ foldEase: num(0, 0, 1, 'the folds melt out towards the rim, into a smooth thin web (0 folded to the end)', 'smooth ends') })),
  ruffle: num(0.6, 0, 1, 'how much the rim waves', 'rim waves'),
  ruffleN: int(5, 2, 10, 'waves across a lobe\'s rim', 'rim wave count'),
  layer: num(0.5, 0, 1, 'how much the lobes stack in height and size', 'layering'),
  thickness: num(0.035, 0.01, 0.08, 'soft thickness, as a share of a lobe\'s width', 'thickness'),
  stemHeight: num(0.14, 0.05, 0.5, 'stem height, as a share of the height', 'stem height'),
  stemWidth: num(0.07, 0.03, 0.15, 'stem width, as a share of the diameter', 'stem width'),
  stemFolds: int(14, 0, 30, 'flutes down the stem', 'stem flutes'),
  roots: int(5, 0, 10, 'root feet the base splits into (0 a single smooth base)', 'base roots'),
  colOuter: colr('#f2e8ef', 'the lobes\' rims and outer skin (white lilac)', 'outer'),
  colInner: colr('#e7a9b3', 'the inner folds (rose)', 'inner'),
  colGlow: colr('#ff8448', 'the glow from inside, near the base (orange)', 'glow'),
  colTip: colr('#fff6f8', 'the waxy rim edge', 'rim'),
  colBase: colr('#d8b2a2', 'the stem and base', 'base'),
  colValley: colr('#7c3e42', 'deep in the folds', 'fold valleys'),
  glowAt: num(0.35, 0, 0.8, 'how far up the lobes the inner glow reaches', 'glow reach'),
  curvShade: num(0.6, 0, 1, 'how strongly the surface bend shades it', 'curvature shading'),
  gloss: num(0.4, 0, 1, 'how waxy the skin is', 'wax'),
  sheen: num(0.5, 0, 1, 'soft sheen at the silhouette', 'sheen'),
  ...roundRows('petal fungus', () => ({ ...livingLike(), ...silkLike() })),
  through: num(1.8, 0, 3, 'light through the lobes', 'translucency'),
  throughBody: num(0, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', 'light body'),
  striation: num(0.3, 0, 1, 'fine lines along the folds', 'striation'),
  glow: num(0.6, 0, 1, 'inner glow (emission)', 'inner glow'),
  skinCurve: num(0.6, 0, 1, 'how strongly the surface bend shades the skin: hollows darken, convex edges let more light through', 'edge curvature', { live: true }),
  edgeShade: num(0.5, 0, 1, 'edge shading: hollows darker, convex edges lifted', 'edge shading', { live: true }),
  skinFilm: num(0.3, 0, 1, 'iridescence: a thin film colour that turns with the viewing angle', 'iridescence', { live: true }),
  skinFilmThickness: num(380, 80, 900, 'the thin film thickness in nanometres (its colours)', 'film thickness', { live: true }),
  /* the shared organic noise, live (the facing, rim and iridescence of that module are the skin block's: not offered twice) */
  ...Object.fromEntries(Object.entries(BREAKUP_SCHEMA).filter(([k]) => !['breakFacing', 'breakRim', 'breakIri', 'partWave', 'partSoft'].includes(k)).map(([k, d]) => [k, { ...d }])),
  ...roundRows('petal fungus', () => ({ rimDetail: num(0, 0, 1, 'finer mesh in the pleats and the curled rim, for standing close (0 the plain mesh)', 'rim detail') })),   /* 19 pleats on 30 columns fold like paper; at 1 a pleat has 4 columns and half the rows sit in the last fifth, where the rim turns */
  ...roundRows('petal fungus', () => ({ selfShade: num(0, 0, 1, 'the dark between folds and under the petals, measured on the shape (0 none)', 'dark gaps') })),
  sway: num(0, 0, 1, 'sway (0 = the still variation, the one meshlets and carpets draw)', 'sway'),
  seed: int(7, 1, 99999, 'seed', 'seed'),
};
export const FUNGUS_DEFAULTS = Object.fromEntries(Object.entries(FUNGUS_SCHEMA).map(([k, d]) => [k, d.default]));
export const FUNGUS_PRESETS = {
  'Petal fungus': { knobs: {}, about: 'flowing white-lilac fan lobes glowing peach inside, on a fluted base' },
  'Open': { knobs: { spread: 0.9, rimCurl: 0.3, cup: 0.15, lobes: 5, diameter: 7, height: 2, seed: 11 }, about: 'lobes opened out wide' },
  'Cupped': { knobs: { spread: 0.3, cup: 0.7, rimCurl: 0.7, lobes: 7, diameter: 4, height: 3.4, seed: 23 }, about: 'upright, cupped lobes' },
  'Multi-lobe': { knobs: { lobes: 11, lobeWidth: 0.45, ruffle: 0.8, ruffleN: 7, layer: 0.8, seed: 31 }, about: 'many narrower, layered lobes' },
  'Clustered': { knobs: { stems: 3, lobes: 4, diameter: 7.5, height: 3, roots: 3, seed: 5 }, about: 'a cluster of stems in one group' },
  ...roundRows('petal fungus', () => ({   /* the four silk presets come with its round */
  'Combed silk': { knobs: { silk: 1, rimDetail: 1, silkBands: 3, foldEase: 0.6, rimCurl: 0.75, thickness: 0.014, selfShade: 0.65, lobeWidth: 0.6, cup: 0.2, ruffleN: 3, silkCross: 0.9, silkBlend: 0.5, veinTrunks: 6, veinLinks: 0.45,  gloss: 0.3, sheen: 0.25, skinFilm: 0.2, through: 1.8, glow: 0.12, striation: 0, curvShade: 0.6, folds: 13, foldDepth: 0.085, ruffle: 0.35, colOuter: '#8a3a66', colInner: '#5a2b52', colGlow: '#b0542c', colTip: '#ffcf8f', colBase: '#3a2648', colValley: '#141a3a' }, about: 'plum, teal, navy and amber combed along the ribs, a clear amber lining at the turned ends, dew and small warm lights' },
  'Veined web': { knobs: { silk: 1, rimDetail: 1, lobes: 4, lobeWidth: 1, spread: 0.62, cup: 0.5, rimCurl: 0.95, thickness: 0.012, folds: 19, foldDepth: 0.03, foldEase: 1, ruffle: 0.22, ruffleN: 5, selfShade: 0.7, silkCross: 0.72, silkBlend: 0.4, veinTrunks: 5, veinThick: 0.95, silkVein: '#d9a452', silkClear: '#c8801a', veinLinks: 0.6, silkDew: 0.7, gloss: 0.3, sheen: 0.25, skinFilm: 0.2, through: 2.2, glow: 0.1, striation: 0, curvShade: 0.6, colOuter: '#8a3a66', colInner: '#5a2b52', colGlow: '#b0542c', colTip: '#ffcf8f', colBase: '#3a2648', colValley: '#141a3a' }, about: 'broad smooth petals of clear amber: dark veins fork from the foot to the rim and join into cells, light in the thin web between them; plum and teal strands at the foot' },
  'Coral cups': { knobs: { diameter: 3, height: 1.5, lobes: 6, lobeWidth: 0.6, spread: 0.6, cup: 0.12, stemHeight: 0.08, folds: 5, foldDepth: 0.035, ruffle: 0.75, ruffleN: 4, rimCurl: 0.25, silk: 1, rimDetail: 1, silkBands: 1.4, silkFine: 3, silkRelief: 0.55, silkLining: 0, silkPores: 1, silkDew: 0.8, silkEmber: 0.7, silkA: '#c4564c', silkB: '#d07a66', silkC: '#8e2c3a', silkD: '#c58436', silkGlow: '#ff9a3a', gloss: 0.32, sheen: 0.25, skinFilm: 0.08, through: 1.8, glow: 0.1, striation: 0, colOuter: '#d06a5c', colInner: '#a8403c', colGlow: '#c8782c', colTip: '#ffc9a8', colBase: '#7c3a3a', colValley: '#5a1c2c' }, about: 'low ruffled cups of coral flesh, pores in patches, warm light in the thin places; made to be laid as a carpet' },
  'Neon silk': { knobs: { silk: 1, rimDetail: 1, gloss: 0.4, sheen: 0.3, skinFilm: 0.45, through: 1.8, glow: 0.12, striation: 0, folds: 13, foldDepth: 0.085, ruffle: 0.75, silkA: '#6d1f86', silkB: '#1f86b8', silkC: '#120f3a', silkD: '#ff5fc8', silkClear: '#c9702c', silkGlow: '#ff3fc4', silkEmber: 2, silkFine: 5, colOuter: '#6d1f86', colInner: '#3b1560', colGlow: '#ff3fc4', colTip: '#8ff0ff', colBase: '#1c1240', colValley: '#0a0a24' }, about: 'the same silk at night: violet and blue strands, magenta lights in the valleys' },
  })),
  'Swaying': { knobs: { sway: 0.6 }, about: 'the moving variation (off meshlets; the still one is the default)' },
};
export const FUNGUS_ROLES = { outer: '#f2e8ef', inner: '#e7a9b3', glow: '#ff8448', base: '#d8b2a2' };
export const FUNGUS_PARTS = ['base', 'stem', 'lobe', 'rim'];
export const FUNGUS_LEVELS = [
  { name: 'full', along: 36, across: 30, sSides: 48, sRings: 24 },
  { name: 'mid', along: 14, across: 12, sSides: 20, sRings: 9 },
  { name: 'far', along: 6, across: 5, sSides: 8, sRings: 4 },
];
const PROBE_LEVEL = { name: 'probe', along: 14, across: 12 };   /* the relaxation's probe: between the middle and the far level */
export const fungusKnobs = (k) => knobsOf(FUNGUS_SCHEMA, k);

/* the placement ladder of one lobe: its own placement first, then a shift of its angle (never past a third of the gap to its neighbours), a flatter lean, a looser rim curl, and the width last of all */
function* lobeLadder(n, deep = true) {
  const gap = TAU / Math.max(1, n);
  for (const ws of (deep ? [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4] : [1])) for (const curl of (deep ? [1, 0.5, 0] : [1, 0])) for (const dl of [0, 0.25, -0.25]) for (const k of [0, 1, -1, 2, -2]) yield { da: k * 0.1 * gap, dl, curl, ws };
}
/** a level's columns and rows with the rim detail, and where row k sits along the lobe (the plain mesh: evenly) */
const lobeGrid = (K, LV) => { const d = K.rimDetail ?? 0; if (!d || LV.name === 'far' || LV.name === 'probe') return { M: LV.across, S: LV.along, at: (k) => k / LV.along }; const S = Math.round(LV.along * (1 + 0.4 * d)), M = Math.round(LV.across * (1 + (LV.name === 'full' ? 1.6 : 1) * d)); return { M, S, at: (k) => { const s = k / S; return s * (1 - d) + d * (s < 0.5 ? 1.6 * s : 0.8 + 0.4 * (s - 0.5)); } }; };
/** one lobe built into mesh B at level LV from its base numbers b and a placement pl */
function buildLobe(B, K, LV, b, pl) {
  const Q = lobeGrid(K, LV);
  const a = b.a + pl.da, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], lean = b.lean + pl.dl, W = b.W * pl.ws, curl = K.rimCurl * pl.curl;
  const pts = [[b.c[0] + out[0] * b.sR * 0.6, b.sH * 0.92, b.c[2] + out[2] * b.sR * 0.6]];
  for (let k = 1; k <= Q.S; k++) { const t = Q.S === LV.along ? (k - 0.5) / LV.along : (Q.at(k) + Q.at(k - 1)) / 2, ang = b.lean0 + (lean - b.lean0) * Math.pow(t, 1.3) + curl * 1.2 * Math.pow(t, 5), d = V.add(V.scl(out, Math.sin(ang)), [0, Math.cos(ang), 0]); pts.push(V.add(pts[k - 1], V.scl(d, Q.S === LV.along ? b.len / LV.along : b.len * (Q.at(k) - Q.at(k - 1))))); }
  /* a fan is never wider than its share of the circle round the stem: at each point its width is held under the chord that share leaves at that distance, so neighbours meet at the rim without crossing and a lobe is narrow where it leaves the stem */
  const share = (t) => { let k = Math.min(pts.length - 1, Math.max(0, Math.round(t * LV.along))); if (Q.S !== LV.along) for (k = 0; k < Q.S && Q.at(k + 1) <= t + 1e-6;) k++; const r = Math.hypot(pts[k][0] - b.c[0], pts[k][2] - b.c[2]); const s = Math.sin(Math.min(1.4, b.half)) * 0.94; return 2 * r * s / (1 + Math.max(0, K.cup) * s); };   /* a cupped fan pulls its edges toward the axis by cup x width / 2: the chord is taken at that smaller radius */
  const prof = (t) => W * (0.1 + 0.95 * Math.sin(Math.PI * 0.5 * Math.min(1, Math.pow(t, 0.75) * 1.08))) * (t > 0.88 ? Math.sqrt(Math.max(0.05, 1 - Math.pow((t - 0.88) / 0.12, 2))) : 1), wid = (t) => Math.min(share(t), prof(t)), ratio = (() => { let a = 0, c = 0; for (let k = 1; k <= 8; k++) { const t = 0.1 + 0.11 * k; a += wid(t); c += prof(t); } return a / Math.max(1e-6, c); })();   /* the folds keep their density per metre when the fan is narrower (a fixed fold count on a narrow sheet would cap its thickness at the tight bend) */
  ribbon(B, { spine: pts, ...(Q.S === LV.along ? {} : { tOf: Q.at }), side: (k) => { const t = Q.at(k), q = b.tw * t; return V.add(V.scl(side, Math.cos(q)), V.scl(out, Math.sin(q))); },
    width: wid,
    M: Q.M, cup: K.cup, ribs: Math.max(4, Math.round(K.folds * Math.sqrt(Math.min(1, ratio)))), ribDepth: K.foldDepth, ...(K.rimDetail ? { edgeThin: 0.8 * K.rimDetail, ribTrue: true } : {}), ...(K.foldEase ? { ribEase: (t) => 1 - K.foldEase * sstep(0.35, 0.8, t) } : {}), ruffle: K.ruffle * 0.4, ruffleN: 3, endRuffle: K.ruffle, endN: K.ruffleN, endCurl: curl * 0.6, edgeCurl: curl * 0.5, phase: b.sd * 9, seed: b.sd,
    thick: (t) => W * K.thickness * lerp(1.6, 1, sstep(0, 0.4, t)), part: (t) => (t > 0.85 ? 3 : 2), along: (t) => 0.3 + 0.7 * t, thin: (t, x) => lerp(0.6, 0.12, sstep(0, 0.5, t)) + 0.2 * sstep(0.88, 1, t) });
}
/** one stem (a short fluted sweep, flaring at the foot into root feet and at the top where the lobes leave) into mesh B at level LV */
function buildStem(B, K, LV, st, ph, seed) {
  const { c, sH, sR } = st, H = K.height, sp = []; for (let i = 0; i <= LV.sRings; i++) { const t = i / LV.sRings; sp.push([c[0], -0.02 * H + (sH + 0.02 * H) * t, c[2]]); }
  const P = [[0, sR * (K.roots ? 2.3 : 1.6)], [0.12, sR * 1.25], [0.45, sR], [0.8, sR * 1.15], [1, sR * 1.9]];
  sweep(B, sp, (u, th) => { const g = K.stemFolds ? Math.pow(Math.abs(Math.sin(K.stemFolds * th * 0.5 + 0.2 * Math.sin(u * 4 + ph[0]))), 0.8) : 0.6, e = Math.pow(Math.max(0, 1 - u / 0.2), 1.5), lobe = K.roots ? Math.pow(0.5 + 0.5 * Math.cos(K.roots * th + ph[1]), 1.3) : 1;
    return catmull(P, u) * (1 + 0.08 * (g - 0.6) * 2) * (1 - 0.45 * e * (1 - Math.sqrt(lobe))); }, { sides: LV.sSides, partAt: (u) => (u < 0.2 ? 0 : 1), along: (u) => u * 0.3, thick: () => 0.7, seed, fs: () => Math.PI * sR / Math.max(4, K.stemFolds) * 2 });
}
/** the root zone of the stems: where a lobe leaves its stem's flared top, passing through it is by design (a centroid inside it is not counted) */
export const fungusRootZone = (stems) => (q) => stems.some((s) => Math.hypot(q[0] - s.c[0], q[2] - s.c[2]) < s.sR * 2.6 && q[1] < s.sH + s.sR * 2.5);

/** the layout of a fungus: its stems, the base numbers of every lobe and the placement the relaxation found (spread: how far apart the stems of a cluster stand); ok is false when some lobe still crosses another */
function layoutFungus(K, spread, reach, last, quick = false) {
  const R = rngOf(K.seed * 5813 + 7), H = K.height, D = K.diameter, a0 = R() * TAU, stems = [], lobes = [], probeStems = mesh();
  for (let st = 0; st < K.stems; st++) {
    const sa = a0 + st * 2.4, sdist = K.stems === 1 ? 0 : D * 0.16 * spread * (0.7 + 0.5 * R()), c = [Math.cos(sa) * sdist, 0, Math.sin(sa) * sdist], sc = K.stems === 1 ? 1 : 0.75 + 0.25 * R() * (st === 0 ? 1.3 : 1);
    const sH = H * K.stemHeight * sc, sR = D * K.stemWidth * 0.5 * sc, ph = Array.from({ length: 4 }, () => R() * TAU), S = { c, sH, sR, ph, sseed: R() }; stems.push(S);
    buildStem(probeStems, K, FUNGUS_LEVELS[1], S, ph, S.sseed);
    // ---- the lobes: fans from the stem's top, layered round it, leaning out and curling their rims under (their base numbers; relaxed below)
    const n = K.lobes;
    for (let i = 0; i < n; i++) {
      const lay = K.layer * ((i % 3) / 2 - 0.5), a = sa + (i + (R() - 0.5) * 0.5) / n * TAU;
      const len = reach * Math.hypot(D * 0.5 * sc, H - sH) * (0.9 + 0.2 * R()) * (1 - 0.2 * lay), lean0 = lerp(0.15, 0.85, K.spread) - 0.2 * lay, lean = lerp(0.75, 1.75, K.spread) * (1 + 0.1 * lay) + (R() - 0.5) * 0.25, W = D * K.lobeWidth * sc * (0.75 + 0.4 * R()) * (1 - 0.2 * lay);
      lobes.push({ a, len, lean0, lean, W, c, sR, sH, tw: (R() - 0.5) * 0.5, sd: R(), n, stem: st });
    }
    /* each lobe's half share of the circle: half the angle to its nearer neighbour on this stem (the angles are jittered, so the shares are uneven) */
    const mine = lobes.filter((b) => b.stem === st), ang = (x, y) => { const d = Math.abs(x - y) % TAU; return Math.min(d, TAU - d); };
    for (const b of mine) b.half = mine.length < 2 ? Math.PI : Math.min(...mine.filter((o) => o !== b).map((o) => ang(o.a, b.a))) / 2;
  }
  /*
 * no petal passes through another: the lobes are placed one by one on a probe at the middle detail level, each taking the first placement of its ladder
 * (angle, lean, rim curl, then width) that crosses no stem and no lobe already placed (components/avoid.js relaxSheets); every level then draws the same placement. A cluster that cannot be cleared spreads its stems apart.
 */
  const placed = relaxSheets(lobes.map((b) => ({ ladder: quick ? function* () { yield { da: 0, dl: 0, curl: 1, ws: 1 }; } : () => lobeLadder(b.n, last), build: (pl, lv) => { const M = mesh(); buildLobe(M, K, lv ?? PROBE_LEVEL, b, pl); return { pos: M.pos, idx: M.idx }; } })),
    { probe: (quick ? FUNGUS_LEVELS[2] : PROBE_LEVEL), obstacles: [{ pos: probeStems.pos, idx: probeStems.idx }], ignore: fungusRootZone(stems), stopOnFail: !last });
  return { stems, lobes, placed, ok: placed.every((p) => !p.crossings) && placed.length === lobes.length };
}

/* the layout is the same at every detail level and under every colour knob: found once per geometry and kept for the few last */
const LAYOUTS = new Map();
const layoutKey = (K) => JSON.stringify(Object.entries(K).filter(([k]) => !/^col/.test(k) && k !== 'curvShade' && k !== 'glowAt'));
function cachedLayout(K, tries) {
  const key = layoutKey(K); if (LAYOUTS.has(key)) return LAYOUTS.get(key);
  /* a cheap look first: at each spread the lobes are placed as they are (no ladder) on the coarsest probe, and only a spread where that is clear gets the full relaxation (a cluster used to run the whole ladder at every spread on the way) */
  let L; for (let i = 0; i < tries.length; i++) { const lastTwo = i >= tries.length - 2; if (!lastTwo && tries.length > 1 && !layoutFungus(K, tries[i][0], tries[i][1], false, true).ok) continue; L = layoutFungus(K, tries[i][0], tries[i][1], lastTwo); if (L.ok) { L.attempt = i; break; } }
  LAYOUTS.set(key, L); if (LAYOUTS.size > 8) LAYOUTS.delete(LAYOUTS.keys().next().value); return L;
}

export function fungusMesh(K0, level = 0) {
  const K = fungusKnobs(K0), LV = FUNGUS_LEVELS[clamp(level | 0, 0, FUNGUS_LEVELS.length - 1)], B = mesh(), H = K.height, groups = [], tries = K.stems > 1 ? [[1, 1], [1.35, 1], [1.8, 1], [2.4, 0.9], [3, 0.8], [3.6, 0.7], [4.4, 0.6], [5.5, 0.5]] : [[1, 1]];
  const L = cachedLayout(K, tries);
  const { stems, lobes, placed } = L;
  stems.forEach((S, st) => { const v0 = B.pos.length / 3; buildStem(B, K, LV, S, S.ph, S.sseed); groups.push({ kind: 'stem', stem: st, v0, v1: B.pos.length / 3 }); });
  lobes.forEach((b, i) => { const v0 = B.pos.length / 3; buildLobe(B, K, LV, b, placed[i].placement); groups.push({ kind: 'lobe', stem: b.stem, v0, v1: B.pos.length / 3, crossings: placed[i].crossings, tries: placed[i].tries, ws: placed[i].placement.ws }); });
  // ---- colour: white-lilac rims, rose folds, orange glow near the base
  const cO = hex(K.colOuter), cI = hex(K.colInner), cG = hex(K.colGlow), cT = hex(K.colTip), cB = hex(K.colBase), cV = hex(K.colValley);
  const m = finish(B, (v, c) => {
    const p = c.part; let C, o = 1, whole = null; if (K.silk > 0) whole = curvShade(mix3(cI, cO, sstep(0.05, 0.95, c.along)), c.curv, cV, K.curvShade * 0.35, 0.12);   /* a combed petal: one run of point colour from root to rim, no step where a part begins */
    if (p <= 1) { C = mix3(mix3(cB, cV, 0.25), cB, sstep(0, 0.25, c.along)); C = mix3(C, cG, 0.3 * sstep(0.15, 0.3, c.along)); C = curvShade(C, c.curv, cV, K.curvShade * 0.7, 0.3); o = lerp(0.5, 1, sstep(0, H * 0.1, c.y)); }
    else { const t = (c.along - 0.3) / 0.7, gl = 1 - sstep(K.glowAt * 0.4, K.glowAt + 0.15, t); C = mix3(cI, cO, sstep(0.15, 0.85, t)); C = mix3(C, cG, gl * 0.75 * (0.6 + 0.4 * Math.max(0, -c.curv))); C = curvShade(C, c.curv, mix3(cV, cI, 0.3), K.curvShade, 0.25);
      if (p === 3) C = mix3(C, cT, 0.5); o = lerp(0.6, 1, sstep(0, 0.4, t)); }
    if (whole) C = whole; const j = (c.seed - 0.5) * 0.06; return { c: [C[0], C[1] * (1 - j), C[2] * (1 + j)], o };
  }, FUNGUS_PARTS);
  if (K.selfShade > 0) { const S = selfShade(m); for (let v = 0; v < S.length; v++) m.occl[v] = Math.max(0.05, m.occl[v] * lerp(1, Math.pow(S[v], 1.2), K.selfShade)); }
  m.level = LV.name; m.attempt = L.attempt; m.K = K; m.groups = groups; m.stems = stems; return m;
}
