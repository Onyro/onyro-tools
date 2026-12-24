// filament-cup.js: THE FILAMENT CUP. A mushroom-like organism 5 to 15 cm tall: A. a cup rim of dense radial filaments, flexible and tapering, curling over the edge with soft rounded tips; B. an oral disc, a central petalled rosette with 8 to 32 radial ridged lobes; C. a stalk, a bundle of fibrous strands in an open lattice with internal spaces, some strands hanging free under the cup. Pure JS (no three.js): every filament is a tube swept along its own centreline (parallel-transport rings, as classic-tendril.js and anemone-sweep.js sweep theirs), every part merged into ONE opaque indexed mesh with one material, so the whole element is one part of 1,500+ triangles at every level and qualifies for the meshlet route. The level ladder sets the triangles per filament (sides, rings) and, far off, how many filaments are drawn (the rest thicken to keep the cover). Attributes on every vertex: Cd (colour, the part's base -> mid -> tip ramp, cavity darkened), curvature (-1 hollow.. 1 ridged, geometric, object space: the disc's own mesh curvature and each tube's bend, never screen derivatives), occlusion (0 open.. 1 buried, from the neighbouring filaments), curveu (0 root.. 1 tip along a filament, across the disc from centre to edge), partId (0 rim, 1 disc, 2 stalk, 3 free strands). The carpet path keeps only position, normal, uv and color, so the material reads color (Cd) and uv (x curveu, y curvature) and nothing else. FILAMENT_CUP_SCHEMA, FILAMENT_CUP_DEFAULTS, FILAMENT_CUP_PRESETS (Filament cup, Tall, Compact, Young, Mature), FILAMENT_CUP_PALETTES, FILAMENT_CUP_LEVELS (near, mid, far) filamentCupValidate(k) -> knobs clamped to the schema filamentCupMesh(k, level) -> { position, normal, color, uv, curvature, occlusion, curveu, partId, index, tris, parts: { rim, disc, stalk, free }, size: [w, h], ms } filamentCupGeometry(THREE, k, level) -> BufferGeometry filamentCupObject(THREE, TSL, k, o) -> { object, tris, level, size } (library-mesh.js: a Library element as a carpet member) levelForCap(k, cap) -> the richest level within a triangle cap trisOf(k, level) -> the triangle count without building
import { livingLike } from '../shading/living-skin.js'; import { roundRows } from '../shading/look-rounds.js';   /* the living skin's four sliders */
export const meta = { id: 'filament-cup', library: 'component-filament-cup', name: 'Filament cup', kind: 'component', realm: 'abstract-organic',
  words: 'A filament cup: a mushroom-like organism 5 to 15 cm tall, a cup rim of dense salmon filaments curling over its edge with soft rounded tips, a teal petalled oral disc with radial ridged lobes, on a stalk made of a loose bundle of cream fibrous strands with open spaces between them, a few strands hanging free.',
  tags: ['filament cup', 'filamentous cup', 'cup', 'filaments', 'oral disc', 'rosette', 'stalk', 'fibrous', 'mushroom-like', 'fungus', 'anemone', 'coral', 'onyro', 'alien', 'organic', 'abstract organic', 'pastel', 'salmon', 'teal', 'element'] };

const num = (def, min, max, desc, x = {}) => ({ type: 'number', default: def, min, max, desc, ...x }), int = (def, min, max, desc, x = {}) => ({ type: 'integer', default: def, min, max, desc, ...x });
const col = (def, desc, plain) => ({ type: 'color', default: def, desc, plain, group: 'colour' });
export const FILAMENT_CUP_SCHEMA = {
  height: num(0.1, 0.05, 0.15, 'how tall it stands, ground to the top of the cup (m; 5 to 15 cm)', { plain: 'height', unit: 'm' }),
  cupDiameter: num(0.045, 0.02, 0.06, 'how wide the cup is across its rim (m; 2 to 6 cm)', { plain: 'cup diameter', unit: 'm' }),
  rimCount: int(108, 40, 120, 'how many radial filaments make the cup rim (40 to 120)', { plain: 'rim filaments' }),
  stalkCount: int(60, 20, 80, 'how many strands are bundled into the stalk (20 to 80)', { plain: 'stalk strands' }),
  thickness: num(1.25, 0.2, 1.5, 'how thick a filament is at its root (mm; 0.2 to 1.5), tapering to the tip', { plain: 'filament thickness', unit: 'mm' }),
  flare: num(32, 0, 60, 'how far the cup opens outward (degrees; 0 to 60)', { plain: 'cup flare', unit: 'deg' }),
  lobes: int(20, 8, 32, 'how many petalled ridged lobes ring the oral disc (8 to 32)', { plain: 'disc lobes' }),
  cupDepth: num(0.75, 0.3, 1.4, 'how deep the ruff runs down the cup\'s outside, as a share of its radius', { plain: 'cup depth' }),
  rimRows: int(2, 1, 3, 'how many rows of rim filaments stack round the disc (more: a fuller rim)', { plain: 'rim rows' }),
  rimLength: num(1, 0.6, 1.6, 'how long the rim filaments run over the edge', { plain: 'rim length' }),
  curl: num(0.55, 0, 1, 'how far the rim filaments curl over the edge and under', { plain: 'curl' }),
  taper: num(0.55, 0, 0.9, 'how much a filament thins from root to tip', { plain: 'taper' }),
  tipBulb: num(0.5, 0, 1, 'how swollen and rounded the filament tips are', { plain: 'tip bulb' }),
  discSize: num(0.42, 0.25, 0.7, 'how wide the oral disc is, as a share of the cup', { plain: 'disc size' }),
  discDome: num(0.6, 0, 1, 'how high the central rosette domes', { plain: 'rosette dome' }),
  rosette: int(7, 4, 10, 'how many rounded knobs make the central rosette', { plain: 'rosette knobs' }),
  ridge: num(0.5, 0, 1, 'how deep the radial ridges of the disc lobes run', { plain: 'ridge depth' }),
  waist: num(0.5, 0.12, 0.6, 'how narrow the stalk is at its waist, as a share of the cup', { plain: 'stalk waist' }),
  foot: num(0.35, 0, 1, 'how much the stalk spreads at its foot', { plain: 'foot spread' }),
  stalkThick: num(1, 0.5, 1.5, 'how thick the stalk strands are against the rim filaments', { plain: 'strand thickness' }),
  lattice: num(0.5, 0, 1, 'how open the stalk is: strands spread through the bundle with spaces between them', { plain: 'open lattice' }),
  twist: num(0.12, -1, 1, 'how much the strands twist round the stalk (turns)', { plain: 'twist' }),
  wave: num(0.3, 0, 1, 'how wavy the strands run', { plain: 'waviness' }),
  freeCount: int(8, 0, 24, 'how many strands hang free under the cup', { plain: 'free strands' }),
  freeLength: num(0.35, 0.1, 0.7, 'how far the free strands hang, as a share of the height', { plain: 'free length' }),
  lean: num(0.05, 0, 0.3, 'how far the whole cup leans', { plain: 'lean' }),
  variety: num(0.4, 0, 1, 'how much the filaments differ from each other (length, thickness, angle, colour)', { plain: 'variety' }),
  detail: int(0, 0, 2, 'which level of the ladder to show: 0 near, 1 mid, 2 far', { plain: 'detail level' }),
  /*
 * the 'palette' choice is gone from the panel. It sat beside the playground's own Palette pick, and when set it overrode the nine
 * colour knobs, so Suggest and the Library palette changed knobs the build no longer read. The nine knobs are the one colour set; an old saved 'palette' is laid into them (filamentCupValidate)
 */
  rimBase: col('#8e8aa3', 'the rim filaments at their root, by the disc', 'rim root'),
  rimMid: col('#e38e7b', 'the rim filaments along their run', 'rim'),
  rimTip: col('#f8c9b0', 'the rim filaments at their tips', 'rim tip'),
  discCentre: col('#5b8f9a', 'the oral disc\'s central rosette', 'rosette'),
  discMid: col('#7fb7bc', 'the oral disc\'s ridged lobes', 'disc'),
  discOuter: col('#a5a1b6', 'the oral disc at its edge, into the rim', 'disc edge'),
  stalkBase: col('#c7ae98', 'the stalk strands at the ground', 'stalk foot'),
  stalkMid: col('#f1dccb', 'the stalk strands along their run', 'stalk'),
  stalkTip: col('#eebfa9', 'the stalk strands under the cup', 'stalk top'),
  cavity: num(0.6, 0, 1, 'how dark the spaces between filaments and under the cup are', { plain: 'cavity shade', group: 'colour' }),
  curvatureShade: num(0.5, 0, 1, 'how much ridges lighten and folds darken (geometric curvature)', { plain: 'curvature shade', group: 'colour' }),
  bump: num(0.4, 0, 1, 'the fine micro-bump on the strands (fades with distance)', { plain: 'micro-bump', group: 'colour' }),
  bumpScale: num(0.35, 0.1, 1.5, 'the size of the micro-bump grain (mm)', { plain: 'bump grain', unit: 'mm', group: 'colour' }),
  glow: num(0.8, 0, 2, 'how much light comes through the thin filament tips', { plain: 'tip translucency', group: 'colour' }),
  throughBody: num(0, 0, 2, 'the body the light goes through: 0 a thin sheet, 1 a thick body, 2 a far wrap', { plain: 'light body', group: 'colour' }),
  sheen: num(0.35, 0, 1, 'a soft sheen at the grazing edges', { plain: 'sheen', group: 'colour' }),
  ...roundRows('filament cup', () => livingLike({ group: 'colour' })),
  roughness: num(0.62, 0.2, 1, 'how matte the skin is', { plain: 'roughness', group: 'colour' }),
  seed: int(1, 1, 99999, 'seed'),
};
export const FILAMENT_CUP_DEFAULTS = Object.fromEntries(Object.entries(FILAMENT_CUP_SCHEMA).map(([k, d]) => [k, d.default]));
export const FILAMENT_CUP_PRESETS = {
  'Filament cup': { about: 'the hero: a flared salmon rim, a teal rosette, a cream open stalk', knobs: {} },
  Tall: { about: 'a slender stalk under a wide cup', knobs: { height: 0.14, cupDiameter: 0.05, waist: 0.2, stalkCount: 40, flare: 38, freeCount: 6, freeLength: 0.3, seed: 3 } },
  Compact: { about: 'shorter and rounded: a full rim close over a short stalk', knobs: { height: 0.06, cupDiameter: 0.042, waist: 0.42, rimCount: 96, rimRows: 3, curl: 0.75, flare: 22, foot: 0.5, freeCount: 4, freeLength: 0.25, seed: 5 } },
  Young: { about: 'a tighter, less flared cup, short filaments, a narrow stalk', knobs: { height: 0.065, cupDiameter: 0.024, rimCount: 56, stalkCount: 30, thickness: 0.5, flare: 6, curl: 0.3, rimLength: 0.8, discSize: 0.42, lobes: 12, waist: 0.38, freeCount: 2, seed: 7 } },
  Mature: { about: 'fully flared with longer filaments and more hanging free', knobs: { height: 0.12, cupDiameter: 0.058, rimCount: 116, rimRows: 3, rimLength: 1.4, curl: 0.85, flare: 58, lobes: 28, stalkCount: 70, lattice: 0.7, freeCount: 18, freeLength: 0.55, tipBulb: 0.7, seed: 11 } },
};
/* a palette for every part at once (the knob 'palette'; own: the nine colour knobs) */
export const FILAMENT_CUP_PALETTES = {
  sheet: { rimBase: '#8e8aa3', rimMid: '#e38e7b', rimTip: '#f8c9b0', discCentre: '#5b8f9a', discMid: '#7fb7bc', discOuter: '#a5a1b6', stalkBase: '#c7ae98', stalkMid: '#f1dccb', stalkTip: '#eebfa9' },
  coral: { rimBase: '#9a5a63', rimMid: '#e8664f', rimTip: '#ffc39a', discCentre: '#d9a23c', discMid: '#f2c46b', discOuter: '#c07a6e', stalkBase: '#b98e78', stalkMid: '#f0cdb4', stalkTip: '#f3a98d' },
  ivory: { rimBase: '#b3aec4', rimMid: '#efe7dc', rimTip: '#fffaf2', discCentre: '#a58fc0', discMid: '#cdbde0', discOuter: '#ddd5e4', stalkBase: '#c9c0b2', stalkMid: '#f5efe6', stalkTip: '#efe4dc' },
  violet: { rimBase: '#4d3d6e', rimMid: '#9b6fc4', rimTip: '#e3c4f2', discCentre: '#d7a640', discMid: '#efd27c', discOuter: '#8c74a8', stalkBase: '#8f8099', stalkMid: '#d8cce2', stalkTip: '#c4a6d8' },
  glow: { rimBase: '#4f8d96', rimMid: '#9fe0d8', rimTip: '#f3fff6', discCentre: '#2e7f9a', discMid: '#58c4d6', discOuter: '#8fcfd0', stalkBase: '#9fb3ac', stalkMid: '#e2f0ea', stalkTip: '#bfe8e2' },
};
/*
 * THE LEVEL LADDER: the triangles per filament by screen size. sides and rings per filament; keep the share of filaments drawn (the rest thicken to keep the cover); cap rings per round tip.
 * Triangles at the hero's knobs: near about 51 k, mid about 13 k, far about 3.2 k; past far the LOD service's impostor or nothing.
 */
export const FILAMENT_CUP_LEVELS = {
  near: { sides: 6, rim: 18, stalk: 22, free: 12, cap: 3, discR: 16, discS: 4, keep: 1, budget: 60000 },
  mid: { sides: 4, rim: 9, stalk: 10, free: 6, cap: 1, discR: 8, discS: 2, keep: 0.8, budget: 16000 },
  far: { sides: 3, rim: 5, stalk: 5, free: 3, cap: 0, discR: 4, discS: 1, keep: 0.5, budget: 4500 },
};
export const LEVEL_NAMES = ['near', 'mid', 'far'];

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
export function filamentCupValidate(k = {}) {
  const out = { ...FILAMENT_CUP_DEFAULTS }, named = k.palette && k.palette !== 'own' ? FILAMENT_CUP_PALETTES[k.palette] : null;
  for (const [key, d] of Object.entries(FILAMENT_CUP_SCHEMA)) {
    const v = k[key]; if (v === undefined || v === null) continue;
    if (d.type === 'number' || d.type === 'integer') { let x = +v; if (!Number.isFinite(x)) continue; x = clamp(x, d.min, d.max); out[key] = d.type === 'integer' ? Math.round(x) : x; }
    else if (d.type === 'enum') { if (d.options.includes(v)) out[key] = v; }
    else if (d.type === 'color') { if (/^#[0-9a-f]{6}$/i.test(String(v))) out[key] = String(v); }
  }
  if (named) Object.assign(out, named);   /* an old saved palette (the retired choice) still wins over the knobs it was saved with, as it did: the same look, now as the nine knobs */
  return out;
}
const hexL = (h) => { const n = parseInt(String(h).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ramp3 = (a, b, c, t) => (t < 0.5 ? mix3(a, b, sm(t * 2)) : mix3(b, c, sm(t * 2 - 1)));
const rngOf = (seed) => { let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** the colours a build uses: the palette's, or the knobs' own */
/** an old knob set that names a palette (the retired choice): its nine colours laid into the knobs, the name dropped (the playground's restore, coral/play-mesh.js upgrade) */
export function filamentCupUpgrade(k = {}) { const pal = k.palette && k.palette !== 'own' ? FILAMENT_CUP_PALETTES[k.palette] : null, out = { ...k, ...(pal ?? {}) }; delete out.palette; return out; }
export const coloursOf = (K) => (K.palette && K.palette !== 'own' && FILAMENT_CUP_PALETTES[K.palette] ? FILAMENT_CUP_PALETTES[K.palette] : K);

/** the centrelines of every filament (no rings yet): [{ pts, r (radius a point), part, tip (true: a round free end), u0 (curveu at the first point), shade, seedJ }] */
function centrelines(K, L) {
  const R = K.cupDiameter / 2, H = K.height, th = K.thickness / 1000 / 2, V = K.variety, rnd = rngOf(K.seed * 97 + 13), jit = (a) => 1 + V * a * (rnd() * 2 - 1);
  const dR = R * K.discSize, out = [], flare = (K.flare * Math.PI) / 180, keep = L.keep, fat = 1 / Math.sqrt(keep);
  /* the lean: the whole element tilts toward one side, more toward the top */
  const la = rnd() * Math.PI * 2, leanAt = (y) => { const t = Math.max(0, y / H) ** 1.5 * K.lean * H; return [Math.cos(la) * t, Math.sin(la) * t]; };
  const place = (p) => { const l = leanAt(p[1]); return [p[0] + l[0], p[1], p[2] + l[1]]; };
  const yDisc = H - R * 0.08;
  /* A. THE CUP RIM: a ruff of filaments round the disc, each the arc of one tilted ellipse in its own radial plane: from the disc's edge up over the lip, down the cup's outside and curling
     under (curl and rim length sweep it further), the ring's cross-section deeper for a deep cup and tilted outward by the flare (Young: tight and upright; Mature: open and flared).
     Rows stack the ruff: each row a slightly smaller ellipse, its filaments between the row before's. */
  const nRim = Math.max(12, Math.round(K.rimCount * keep)), rows = K.rimRows, ax0 = Math.max(R * 0.12, (R - dR * 0.95) / 1.9), tilt = flare * 0.55;
  for (let i = 0; i < nRim; i++) {
    const row = i % rows, perRow = Math.ceil(nRim / rows), a = ((Math.floor(i / rows) + 0.5 * row) / perRow) * Math.PI * 2 + V * 0.5 * (rnd() - 0.5) * (6.283 / perRow);
    const rowK = 1 - row * 0.13, ax = ax0 * rowK * jit(0.05), ay = Math.max(ax * 0.8, R * K.cupDepth * 0.62) * rowK * jit(0.06), n = L.rim, ca = Math.cos(a), sa = Math.sin(a);
    const ph0 = Math.PI * 0.86, ph1 = -(0.5 + 1.9 * K.curl) * K.rimLength * jit(0.1), ct = Math.cos(tilt), st = Math.sin(tilt);
    /* the root stays on the disc's edge whatever the tilt: the centre is placed from the turned start point */
    const sx = Math.cos(ph0) * ax, sy = Math.sin(ph0) * ay, rc = dR * (0.95 + row * 0.06) - (sx * ct - sy * st * 0.6), yc = yDisc - R * 0.02 - row * R * 0.03 - (sy * ct + sx * st);
    const pts = [], rr = [], rootR = th * jit(0.22);
    for (let k = 0; k <= n; k++) {
      const u = k / n, ph = ph0 + (ph1 - ph0) * u, ex = Math.cos(ph) * ax, ey = Math.sin(ph) * ay, ox = ex * ct - ey * st * 0.6, oy = ey * ct + ex * st;   /* the ellipse turned outward by the flare about its centre */
      const rad = rc + ox, wob = K.wave * 0.1 * ax * Math.sin(u * 5 + i * 1.7) * u;
      pts.push(place([ca * rad - sa * wob, yc + oy, sa * rad + ca * wob]));
      rr.push(rootR * fat * (1 - K.taper * u) * (1 + K.tipBulb * 0.55 * sm((u - 0.82) / 0.18)));
    }
    out.push({ pts, r: rr, part: 0, tip: true, u0: 0, shade: jit(0.12) * (1 - row * 0.07), seedJ: rnd() });
  }
  /* C. THE STALK: a bundle of strands from the ground up into the cup's underside, narrow at the waist, spreading at the foot and flaring into the cup; strands sit through the bundle (an open lattice), twisting */
  const nSt = Math.max(8, Math.round(K.stalkCount * keep)), yTop = yDisc - R * 0.14, rTop = R * 0.8, rW = R * K.waist, sth = th * K.stalkThick;
  const prof = (u) => rW * (1 + K.foot * 1.6 * (1 - sm(u / 0.22)) ** 2) + (rTop - rW) * sm((u - 0.3) / 0.7) ** 1.8;
  for (let j = 0; j < nSt; j++) {
    const a0 = (j / nSt) * Math.PI * 2 + (rnd() - 0.5) * (6.283 / nSt) * (0.6 + V), shell = rnd() < 0.62 + 0.3 * (1 - K.lattice) ? 1 - 0.12 * rnd() : 0.25 + 0.55 * rnd() * (0.4 + 0.6 * K.lattice);
    const ph = rnd() * 6.283, fr = 1.5 + rnd() * 2.5, n = L.stalk, pts = [], rr = [], tw = K.twist * 6.283, r0 = sth * jit(0.3);
    for (let k = 0; k <= n; k++) {
      const u = k / n, y = -0.002 + (yTop + 0.002) * u, b = prof(u) * (shell + K.lattice * 0.18 * Math.sin(u * fr * 3.1 + ph) * (1 - shell * 0.5)), a = a0 + tw * u + K.wave * 0.25 * Math.sin(u * fr * 2 + ph);
      pts.push(place([Math.cos(a) * b, y, Math.sin(a) * b])); rr.push(r0 * fat * (1 + 0.25 * (1 - u)) * (1 - 0.15 * Math.sin(u * 9 + ph) * K.wave));
    }
    out.push({ pts, r: rr, part: 2, tip: false, u0: 0, shade: jit(0.1) * (0.82 + 0.18 * shell), seedJ: rnd(), shell });
  }
  /* the free strands: from the cup's underside near the rim, hanging down with a slight outward bow, ending in soft rounded tips */
  const nFree = Math.round(K.freeCount * Math.max(0.5, keep));
  for (let j = 0; j < nFree; j++) {
    const a = rnd() * Math.PI * 2, r0 = R * (0.62 + 0.3 * rnd()), y0 = H - R * (0.4 + 0.15 * rnd()), len = K.freeLength * H * jit(0.35), n = L.free, pts = [], rr = [], bow = R * (0.08 + 0.12 * rnd()), rt = th * 0.85 * jit(0.25);
    for (let k = 0; k <= n; k++) { const u = k / n, rad = r0 + bow * Math.sin(u * Math.PI * 0.8) - R * 0.05 * u * u, y = y0 - len * u, sw = K.wave * 0.08 * R * Math.sin(u * 4 + j);
      pts.push(place([Math.cos(a) * rad - Math.sin(a) * sw, y, Math.sin(a) * rad + Math.cos(a) * sw])); rr.push(rt * fat * (1 - K.taper * 0.6 * u) * (1 + K.tipBulb * 0.6 * sm((u - 0.8) / 0.2))); }
    out.push({ pts, r: rr, part: 3, tip: true, u0: 0, shade: jit(0.1), seedJ: rnd() });
  }
  return { lines: out, R, dR, yDisc, place, H };
}

/** the triangles a level makes, without building (the ladder's budget, the carpet's cap) */
export function trisOf(k, level = 'near') {
  const K = filamentCupValidate(k), L = FILAMENT_CUP_LEVELS[level] ?? FILAMENT_CUP_LEVELS.near, s = L.sides, keep = L.keep;
  const nRim = Math.max(12, Math.round(K.rimCount * keep)), nSt = Math.max(8, Math.round(K.stalkCount * keep)), nFree = Math.round(K.freeCount * Math.max(0.5, keep));
  const tube = (rings, tip) => rings * s * 2 + (tip ? (L.cap ? L.cap * s * 2 + s : s) : 0);
  const dS = Math.max(16, K.lobes * 2 * L.discS), disc = (L.discR + 1) * dS * 2;   /* the centre fan, the rings and the calyx */
  return nRim * tube(L.rim, true) + nSt * tube(L.stalk, false) + nFree * tube(L.free, true) + disc;
}
/** the richest level within a triangle cap ('far' when none is) */
export function levelForCap(k, cap) { for (const l of LEVEL_NAMES) if (trisOf(k, l) <= cap) return l; return 'far'; }

/** the whole mesh at one level: arrays, no three.js */
export function filamentCupMesh(k = {}, level = null) {
  const t0 = (globalThis.performance ?? Date).now(), K = filamentCupValidate(k), lv = level ?? LEVEL_NAMES[K.detail] ?? 'near', L = FILAMENT_CUP_LEVELS[lv] ?? FILAMENT_CUP_LEVELS.near;
  const C = coloursOf(K), cR = [hexL(C.rimBase), hexL(C.rimMid), hexL(C.rimTip)], cD = [hexL(C.discCentre), hexL(C.discMid), hexL(C.discOuter)], cS = [hexL(C.stalkBase), hexL(C.stalkMid), hexL(C.stalkTip)];
  const { lines, R, dR, yDisc, place, H } = centrelines(K, L);
  const pos = [], nrm = [], cu = [], cv = [], pid = [], base = [], idx = [], parts = { rim: 0, disc: 0, stalk: 0, free: 0 }, PN = ['rim', 'disc', 'stalk', 'free'];
  const S = L.sides;
  /* ---- the tubes: parallel-transport frames (no twist), smooth ring normals, a rounded cap of L.cap rings on a free tip */
  const cloud = [];   /* centreline samples with their radius: the occlusion pass reads them */
  for (const f of lines) {
    const P = f.pts, n = P.length, tri0 = idx.length, v0 = pos.length / 3, T = [];
    for (let k = 0; k < n; k++) T.push(norm(sub(P[Math.min(n - 1, k + 1)], P[Math.max(0, k - 1)])));
    let Nf = Math.abs(T[0][1]) > 0.9 ? norm(cross(T[0], [1, 0, 0])) : norm(cross(T[0], [0, 1, 0]));
    const frames = [];
    for (let k = 0; k < n; k++) { if (k) { const b = cross(T[k - 1], T[k]), bl = Math.hypot(...b); if (bl > 1e-6) { const ax = mul(b, 1 / bl), ang = Math.acos(clamp(dot(T[k - 1], T[k]), -1, 1)); Nf = rot(Nf, ax, ang); } } frames.push([Nf, cross(T[k], Nf)]); }
    /* the bend at each point: its direction (toward the centre of the turn) and how sharp it is, for the curvature attribute */
    const bend = P.map((p, k) => { if (k === 0 || k === n - 1) return [[0, 0, 0], 0]; const d = sub(T[Math.min(n - 1, k + 1)], T[Math.max(0, k - 1)]), ds = Math.hypot(...sub(P[k + 1], P[k - 1])) || 1e-6, kv = mul(d, 1 / ds), m = Math.hypot(...kv); return [m > 1e-9 ? mul(kv, 1 / m) : [0, 0, 0], m]; });
    const ramp = f.part === 0 || f.part === 3 ? cR : cS, curvK = R * 0.35;
    const ring = (c, r, Nk, Bk, u, bk, extraConvex) => {
      for (let j = 0; j < S; j++) { const a = (j / S) * Math.PI * 2, d = add(mul(Nk, Math.cos(a)), mul(Bk, Math.sin(a)));
        pos.push(c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r); nrm.push(d[0], d[1], d[2]);
        const kb = -dot(d, bk[0]) * Math.tanh(bk[1] * curvK); cv.push(clamp(kb * 0.8 + extraConvex, -1, 1)); cu.push(u); pid.push(f.part);
        base.push(mul(ramp3(ramp[0], ramp[1], ramp[2], u), f.shade)); }
    };
    for (let k = 0; k < n; k++) { const u = n > 1 ? k / (n - 1) : 0; ring(P[k], f.r[k], frames[k][0], frames[k][1], u, bend[k], 0); if (k % 2 === 0 || k === n - 1) cloud.push([P[k], f.r[k] * 1.4, f.part, f.shell ?? 1]); }
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < S; j++) { const a0 = v0 + k * S + j, a1 = v0 + k * S + ((j + 1) % S); idx.push(a0, a1, a0 + S, a1, a1 + S, a0 + S); }
    if (f.tip) {
      const k = n - 1, rT = f.r[k], c = P[k], Tk = T[k]; let last = v0 + k * S;
      for (let q = 1; q <= L.cap; q++) { const ang = (q / (L.cap + 1)) * Math.PI / 2, c2 = add(c, mul(Tk, rT * Math.sin(ang))), r2 = rT * Math.cos(ang), rv = pos.length / 3;
        ring(c2, r2, frames[k][0], frames[k][1], 1, [[0, 0, 0], 0], 0.7);
        for (let j = 0; j < S; j++) { const a0 = last + j, a1 = last + ((j + 1) % S); idx.push(a0, a1, rv + j, a1, rv + ((j + 1) % S), rv + j); }
        last = rv; }
      const tipV = pos.length / 3, e = add(c, mul(Tk, rT)); pos.push(e[0], e[1], e[2]); nrm.push(Tk[0], Tk[1], Tk[2]); cv.push(0.8); cu.push(1); pid.push(f.part); base.push(mul(ramp[2], f.shade));
      for (let j = 0; j < S; j++) idx.push(last + j, last + ((j + 1) % S), tipV);
      /* the cap rings' normals: between the side and the tangent by their angle */
      let rv = v0 + n * S; for (let q = 1; q <= L.cap; q++) { const ang = (q / (L.cap + 1)) * Math.PI / 2; for (let j = 0; j < S; j++) { const i3 = (rv + j) * 3, d = [nrm[i3], nrm[i3 + 1], nrm[i3 + 2]], m = norm(add(mul(d, Math.cos(ang)), mul(Tk, Math.sin(ang)))); nrm[i3] = m[0]; nrm[i3 + 1] = m[1]; nrm[i3 + 2] = m[2]; } rv += S; }
    }
    parts[PN[f.part]] += (idx.length - tri0) / 3;
  }
  /* ---- B. THE ORAL DISC: a height field over the cup's top (one function of x, z): a low dome under a central rosette of rounded knobs (one in the middle, the rest in a ring), a shallow trough,
     radial ridged lobes round it, and a scalloped edge that dips under the rim (no gap into the cup). Its normals and curvature come from the field itself (central differences and the
     Laplacian at a fixed step in metres: isotropic, so the polar grid's thin centre triangles draw no star) */
  {
    const tri0 = idx.length, v0 = pos.length / 3, nr = L.discR, ns = Math.max(16, K.lobes * 2 * L.discS), rosR = 0.42, hD = R * 0.32 * K.discDome, rg = R * 0.08 * K.ridge;
    const nk = K.rosette, rk = rosR * 0.58, sg = Math.max(0.05, rk * Math.sin(Math.PI / nk) * 1.1), kc = [[0, 0], ...Array.from({ length: nk }, (_, i) => [rk * Math.cos((i / nk) * 6.283), rk * Math.sin((i / nk) * 6.283)])];
    const knobsAt = (xn, zn) => { let s = 0; for (const [cx, cz] of kc) s += Math.exp(-((xn - cx) ** 2 + (zn - cz) ** 2) / (sg * sg)); return Math.min(1.2, s); };
    const hAt = (x, z) => {
      const rn = Math.hypot(x, z) / dR, a = Math.atan2(z, x), xn = x / dR, zn = z / dR, scal = 1 + 0.07 * Math.cos(K.lobes * a);
      const dome = hD * 0.45 * Math.exp(-((rn / rosR) ** 2) * 1.3), knobs = hD * 0.7 * knobsAt(xn, zn);
      const trough = -R * 0.06 * Math.sin(Math.PI * clamp(rn, 0, 1)) * (1 - 0.4 * K.discDome);
      const ridges = rg * sm((rn - rosR * 1.05) / 0.2) * (0.5 + 0.5 * Math.cos(K.lobes * a)) ** 1.5 * (1 - sm((rn - 0.92 * scal) / 0.1)), lip = -R * 0.3 * sm((rn - 0.96 * scal) / 0.12);
      return dome + knobs + trough + ridges + lip;
    };
    const e = dR * 0.012, lref = (dR * Math.PI) / Math.max(8, K.lobes) * 0.5, rows = [];
    for (let i = 0; i <= nr + 1; i++) {
      const rn = i <= nr ? i / nr : 1.14, row = [];
      for (let j = 0; j < (i === 0 ? 1 : ns); j++) {
        const a = (j / ns) * Math.PI * 2, scal = 1 + 0.07 * Math.cos(K.lobes * a), rad = rn * dR * (i ? scal : 1), x = Math.cos(a) * rad, z = Math.sin(a) * rad, h = hAt(x, z), p = place([x, yDisc + h, z]);
        const hx = hAt(x + e, z) - hAt(x - e, z), hz = hAt(x, z + e) - hAt(x, z - e), lap = (hAt(x + e, z) + hAt(x - e, z) + hAt(x, z + e) + hAt(x, z - e) - 4 * h) / (e * e), n3 = norm([-hx / (2 * e), 1, -hz / (2 * e)]);
        row.push(pos.length / 3); pos.push(p[0], p[1], p[2]); nrm.push(n3[0], n3[1], n3[2]); cu.push(clamp(rn, 0, 1)); cv.push(clamp(Math.tanh(-lap * lref * 0.25), -1, 1)); pid.push(1);
        const knob = knobsAt(x / dR, z / dR), t = clamp((rn - rosR * 0.8) / (1 - rosR * 0.8), 0, 1);
        base.push(mix3(ramp3(cD[0], cD[1], cD[2], t), mul(cD[0], 0.82), clamp(knob, 0, 1) * 0.5 * (1 - t)));
      }
      rows.push(row);
    }
    for (let j = 0; j < ns; j++) idx.push(rows[0][0], rows[1][(j + 1) % ns], rows[1][j]);
    for (let i = 1; i < rows.length - 1; i++) for (let j = 0; j < ns; j++) { const a = rows[i][j], b = rows[i][(j + 1) % ns], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % ns]; idx.push(a, b, c, b, d, c); }
    parts.disc = (idx.length - tri0) / 3;
    /* the calyx: the cup's underside closed from the disc's dipped edge down to a point inside the stalk's flare (seen only from below: no hole through the cup), in the stalk's top colour, in shade */
    const tc = idx.length, edge = rows[rows.length - 1], below = place([0, yDisc - R * 0.5, 0]), cv0 = pos.length / 3;
    pos.push(below[0], below[1], below[2]); nrm.push(0, -1, 0); cu.push(1); cv.push(-0.4); pid.push(2); base.push(mul(cS[2], 0.6));
    for (let j = 0; j < ns; j++) { const e = edge[j], a = (j / ns) * Math.PI * 2, m = norm([Math.cos(a), -1.1, Math.sin(a)]); pos.push(pos[e * 3], pos[e * 3 + 1], pos[e * 3 + 2]); nrm.push(m[0], m[1], m[2]); cu.push(1); cv.push(0.2); pid.push(2); base.push(mul(cS[2], 0.8)); }
    for (let j = 0; j < ns; j++) idx.push(cv0, cv0 + 1 + j, cv0 + 1 + ((j + 1) % ns));
    parts.stalk += (idx.length - tc) / 3;
  }
  /* ---- OCCLUSION from the neighbouring filaments (object space, once per build): each vertex sums the strands in front of its normal and the cup above it; a grid of cell q */
  const nv = pos.length / 3, occ = new Float32Array(nv), q = Math.max(R * 0.15, 1e-4), Q = q, grid = new Map(), key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const near = new Map(), nc = cloud.length, CX = new Float64Array(nc), CY = new Float64Array(nc), CZ = new Float64Array(nc), CR = new Float64Array(nc);
  for (let i = 0; i < nc; i++) { const p = cloud[i][0]; CX[i] = p[0]; CY[i] = p[1]; CZ[i] = p[2]; CR[i] = cloud[i][1]; const g = key(Math.floor(p[0] / q), Math.floor(p[1] / q), Math.floor(p[2] / q)); (grid.get(g) ?? grid.set(g, []).get(g)).push(i); }
  for (let v = 0; v < nv; v++) {
    const px = pos[v * 3], py = pos[v * 3 + 1], pz = pos[v * 3 + 2], nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2], gx = Math.floor(px / q), gy = Math.floor(py / q), gz = Math.floor(pz / q); let s = 0;
    const ck = key(gx, gy, gz); let c = near.get(ck);   /* the candidates of a cell's neighbourhood, gathered once and shared by every vertex in the cell */
    if (!c) { c = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 2; y++) for (let z = -1; z <= 1; z++) { const g = grid.get(key(gx + x, gy + y, gz + z)); if (g) for (const i of g) c.push(i); } near.set(ck, c); }
    {
      for (let ci = 0; ci < c.length; ci++) { const i = c[ci], dx = CX[i] - px, dy = CY[i] - py, dz = CZ[i] - pz, l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l < CR[i] * 1.6 || l > Q) continue;
        const w = ((CR[i] * 2) / l) * (1 - l / Q), f = (nx * dx + ny * dy + nz * dz) / l; if (f > 0) s += f * w; if (dy > l * 0.6) s += w * 0.35; } }
    occ[v] = clamp(1 - Math.exp(-s * 0.9), 0, 1);
  }
  /* the stalk's inner strands sit deeper; the underside of the cup is in the cup's shade */
  for (let v = 0; v < nv; v++) { const y = pos[v * 3 + 1], under = pid[v] !== 1 && y < yDisc - R * 0.15 && y > H * 0.45 ? sm((y - H * 0.45) / (yDisc - R * 0.15 - H * 0.45)) * 0.35 : 0; occ[v] = clamp(occ[v] + under, 0, 1); }
  /* ---- Cd: the ramp colour darkened by the cavity knob where buried; the free ends' share of the tips' light is the material's */
  const color = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  for (let v = 0; v < nv; v++) { const d = 1 - K.cavity * 0.75 * occ[v]; for (let c = 0; c < 3; c++) color[v * 3 + c] = base[v][c] * d; uv[v * 2] = pid[v] === 2 ? 0.3 * cu[v] : pid[v] === 1 ? 0 : cu[v]; uv[v * 2 + 1] = 0.5 + 0.5 * cv[v]; }
  let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity; for (let v = 0; v < nv; v++) { mnx = Math.min(mnx, pos[v * 3], pos[v * 3 + 2]); mxx = Math.max(mxx, pos[v * 3], pos[v * 3 + 2]); mny = Math.min(mny, pos[v * 3 + 1]); mxy = Math.max(mxy, pos[v * 3 + 1]); }
  return { level: lv, position: new Float32Array(pos), normal: new Float32Array(nrm), color, uv, curvature: new Float32Array(cv), occlusion: occ, curveu: new Float32Array(cu), partId: new Float32Array(pid),
    index: nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), tris: idx.length / 3, parts, size: [mxx - mnx, mxy - mny], ms: Math.round((globalThis.performance ?? Date).now() - t0) };
}
const vtx = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
/** v turned round the unit axis by ang (Rodrigues) */
function rot(v, ax, ang) { const c = Math.cos(ang), s = Math.sin(ang), d = dot(ax, v), x = cross(ax, v); return norm([v[0] * c + x[0] * s + ax[0] * d * (1 - c), v[1] * c + x[1] * s + ax[1] * d * (1 - c), v[2] * c + x[2] * s + ax[2] * d * (1 - c)]); }

/** the mesh as a three.js geometry, every attribute on it (the systems read the canonical names; the material reads color and uv) */
export function filamentCupGeometry(THREE, k = {}, level = null) {
  const m = filamentCupMesh(k, level), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(m.color, 3)); g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  for (const a of ['curvature', 'occlusion', 'curveu', 'partId']) g.setAttribute(a, new THREE.BufferAttribute(m[a], 1));
  g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData = { level: m.level, tris: m.tris, parts: m.parts, ms: m.ms, attrs: ['Cd:color', 'curvature', 'occlusion', 'curveu', 'partId'] };
  return g;
}
/** a Library element as a carpet member (library-mesh.js): stood at the origin, the richest level within the cap, one mesh with the element's material */
export async function filamentCupObject(THREE, TSL, k = {}, o = {}) {
  const K = filamentCupValidate(k), level = o.level ?? (o.cap > 0 ? levelForCap(K, o.cap) : 'near'), g = filamentCupGeometry(THREE, K, level);
  const { filamentCupMaterial } = await import('./filament-cup-material.js'), { mat } = filamentCupMaterial({ THREE, TSL }, K, o);
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'filament-cup'; mesh.castShadow = mesh.receiveShadow = true;
  const object = new THREE.Group(); object.name = 'filament-cup'; object.add(mesh);
  return { object, tris: g.userData.tris, level, size: K.height };
}

/* library.html?play=component-filament-cup&filamentcuptest=1 runs filament-cup-check.js once the element stands */
if (typeof location !== 'undefined' && /[?&]filamentcuptest=1\b/.test(location.search ?? '')) import('./filament-cup-check.js').then((m) => m.autoRun()).catch((e) => console.warn('[filament cup check]', e?.message ?? e));
/* the level within a cap and the built object */
export const FILAMENT_CUP_ELEMENT = { id: meta.library, trisAt: (k, cap) => { const level = levelForCap(k, cap); return { level, tris: trisOf(k, level) }; }, object: (THREE, TSL, k, o) => filamentCupObject(THREE, TSL, k, o) };
