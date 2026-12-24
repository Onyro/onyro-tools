// THE STONE FIELD: one generator of laid stone as a seamless tile, pure JS (page, Worker, Node), so a wall reads stone by stone, gap by gap, from a metre away. Rule C14: one engine (courses of stones, each its own size, shape, lean, face and tone), members are kinds of data (STONE_KINDS): dry-stone (deep dark gaps, rounded weathered stones, small pinning stones wedged in the gaps), coursed rubble (thin flat Dales stones in lime, tight courses), and rough stone (one rock face, no joints: copings, through-stones, gateposts). The shader (index.js) reads the tile with relief.js (parallax occlusion, from reference/oss/threejs-silhouette-pom, MIT) and decals.js on top. stoneTile(kind, o) -> { kind, w, h, tileW, tileH, depth, mortar, t1, t2, stats } (memoised per kind, resolution and seed) t1 RGBA8: r height (1 the stone's proudest face, 0 the back of the deepest gap), g stone (1 a stone, 0 a gap or lime), b tone (each stone its own, 0..1), a cavity (1 open, 0 a deep crevice) t2 RGBA8: rg the tangent-space normal (x along the wall, y up; 0.5 flat), b ledge (an upward-facing top edge: where moss, grit and lichen sit), a lichen spots (crusty discs on the faces) Every channel averages correctly under the mip chain (tone and the stone mask are linear), so far away the wall settles to its mean colour with no shimmer. Row 0 of the tile is its bottom (v = 0), so the shader samples with v up the wall and no flip.
import { mulberry32 } from '../attrs/noise.js';

const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mul32 = (s) => mulberry32(s);
const hash2 = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** periodic value noise: px, py cells across the tile (integers), u, v in 0..1 of the tile; -1..1 */
function pnoise(u, v, px, py, s) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, wx = fx * fx * (3 - 2 * fx), wy = fy * fy * (3 - 2 * fy);
  const m = (a, n) => ((a % n) + n) % n, x0 = m(xi, px), x1 = m(xi + 1, px), y0 = m(yi, py), y1 = m(yi + 1, py);
  const a = hash2(x0, y0, s), b = hash2(x1, y0, s), c = hash2(x0, y1, s), d = hash2(x1, y1, s);
  return (a + (b - a) * wx + (c - a) * wy + (a - b - c + d) * wx * wy) * 2 - 1;
}

// metres; res pixels per metre. rowH a course's height and rowVar its spread; len a stone's length and lenVar its spread; fill the share of its course a stone fills (the rest is gap above it); gap the joint between stones in a course; round how rounded a stone's corners are (a share of its half-height); wobble how far the outline wanders; wave how much the courses rise and fall; proud how far a stone stands out or sits back; tilt how much a face leans; dome how rounded a face is to its arrises; facets the split-stone roughness; depth the deepest gap; mortar 1 lime in the joints (its face this share of the depth back); pins the share of gap cells with a small pinning stone; spots lichen discs per stone face; solid one rock face with no joints. Round 2: bulge how far a whole face swells, a share of the stone's half-height (a field stone is a weathered lump, not a split slab); knobs the lumps across a face (the same share); pits the weathering cups (m); spotCell the lichen cell (m: bigger cells, bigger colonies)
export const STONE_KINDS = {
  drystone:         { label: 'Dry-stone', tileW: 6.4, tileH: 1.6, res: 320, rowH: 0.14, rowVar: 0.9, len: 0.26, lenVar: 1.1, fill: [0.9, 1.0], gap: [0.001, 0.009], round: 0.4, wobble: 0.008, wave: 0.035, proud: 0.035, tilt: 0.35, dome: 0.006, facets: 0.011, depth: 0.1, mortar: 0, pins: 0.6, spots: 1.3, spotCell: 0.045, big: 0.32, chip: 0.2, nChips: 5, pinShape: 1.3, skew: 0.3, lumpy: 0.14, bulge: 0.16, knobs: 0.2, pits: 0.0008 },
  'coursed-rubble': { label: 'Coursed rubble', tileW: 4.8, tileH: 1.6, res: 320, rowH: 0.068, rowVar: 0.6, len: 0.2, lenVar: 0.8, fill: [0.8, 0.97], gap: [0.004, 0.013], round: 0.3, wobble: 0.004, wave: 0.008, proud: 0.012, tilt: 0.12, dome: 0.006, facets: 0.006, depth: 0.04, mortar: 0.4, pins: 0.12, spots: 0.7, big: 0.04, chip: 0.22, skew: 0.06, lumpy: 0.1 },
  'rough-stone':    { label: 'Rough stone', tileW: 1.6, tileH: 1.6, res: 320, solid: 1, facets: 0.01, dome: 0, proud: 0, tilt: 0, depth: 0.03, mortar: 0, pins: 0, spots: 1.2 },
};
export const STONE_KIND_IDS = Object.keys(STONE_KINDS);
// the centimetre crust over every face, so a stone is crusty and knobbly, never a smooth pillow. crust scales it (0 off); metres: knobbles 3 to 5 cm across (1.6 mm), ribs and grooves 2 cm across (a ridged noise, 0.8 mm), flakes (plates about 4 cm across, some lifted 0.4 to 1 mm with a sharp rim, cracks between), and the lichen rosettes raised 0.5 mm. Each feature is three or more pixels across at 3 mm a pixel (the round-1 pitfall: finer grain pits every face).
const CRUST = { drystone: 1, 'coursed-rubble': 0.6, 'rough-stone': 1.15 };
const CR = { knob: 0.0032, rib: 0.0012, flake: 0.001, crack: 0.0004, rosette: 0.0005, cell: 0.05, lift: 0.3, warp: 0.45 };
/** the crust at (u, v) of a W x H tile: [height (m, up), albedo shift (-1 darker .. 1 paler)] */
function crustAt(u, v, W, H, S, amt) {
  const R = Math.round, kn = pnoise(u, v, R(W * 24), R(H * 24), S + 50) * 0.6 + pnoise(u, v, R(W * 41), R(H * 41), S + 51) * 0.4;
  const rg = 1 - Math.abs(pnoise(u, v, R(W * 52), R(H * 52), S + 52) + 0.35 * pnoise(u, v, R(W * 88), R(H * 88), S + 53));
  // the flakes: a jittered grid (periodic), F1 and F2 to the nearest centres; a plate lifts as a whole and tips a little, the crack runs where F2 - F1 is small
  const cs = CR.cell, nx = Math.max(1, R(W / cs)), ny = Math.max(1, R(H / cs)), wx = CR.warp * pnoise(u, v, R(W * 9), R(H * 9), S + 59), wy = CR.warp * pnoise(u, v, R(W * 9), R(H * 9), S + 60), gx = u * nx + wx, gy = v * ny + wy, ix = Math.floor(gx), iy = Math.floor(gy);
  let f1 = 9, f2 = 9, id = 0, ddx = 0, ddy = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const cx = ((ix + a) % nx + nx) % nx, cy = ((iy + b) % ny + ny) % ny, px = ix + a + 0.15 + 0.7 * hash2(cx, cy, S + 54), py = iy + b + 0.15 + 0.7 * hash2(cx, cy, S + 55);
    const dx = (gx - px) * cs, dy = (gy - py) * cs * 1.25, d = Math.sqrt(dx * dx + dy * dy);
    if (d < f1) { f2 = f1; f1 = d; id = cy * nx + cx; ddx = dx; ddy = dy; } else if (d < f2) f2 = d;
  }
  const lifted = hash2(id, 7, S + 56) < CR.lift ? 1 : 0, tip = (hash2(id, 3, S + 57) - 0.5) * 0.05, edge = f2 - f1, crack = lifted * smooth(0.005, 0.0015, edge);
  const flake = lifted * (0.4 + 0.6 * hash2(id, 5, S + 58)) * smooth(0.0006, 0.0028, edge) + tip * (ddx + ddy * 0.5) / cs * lifted;
  const hgt = amt * (CR.knob * kn + CR.rib * (rg - 0.6) + CR.flake * flake - CR.crack * crack);
  // the albedo: a lifted flake's fresh edge paler, the cracks and grooves darker (the mips settle it to the mean)
  return [hgt, amt * (0.35 * flake * (0.6 + 0.4 * lifted) - 0.6 * crack - 0.25 * (0.6 - rg) + 0.12 * kn)];
}

/** the courses and the stones in them, periodic in both directions (the tile wraps), in metres */
function layout(K, rnd) {
  const nRows = Math.max(1, Math.round(K.tileH / K.rowH)), rows = [];
  let hs = Array.from({ length: nRows }, () => K.rowH * (1 + K.rowVar * (rnd() * 2 - 1) * (rnd() < 0.2 ? 1.4 : 1))).map((h) => Math.max(K.rowH * 0.35, h));
  const kH = K.tileH / hs.reduce((a, b) => a + b, 0); hs = hs.map((h) => h * kH);
  let y = 0;
  for (const rh of hs) {
    const n = Math.max(2, Math.round(K.tileW / K.len)); let ls = Array.from({ length: n }, () => Math.max(0.06, K.len * (1 + K.lenVar * (rnd() * 2 - 1)) * (rh / K.rowH) ** 0.5));
    const kL = K.tileW / ls.reduce((a, b) => a + b, 0); ls = ls.map((l) => l * kL);
    let x = rnd() * K.tileW; const stones = [];
    for (const l of ls) {
      const g = K.gap[0] + (K.gap[1] - K.gap[0]) * rnd() ** 1.5, f = K.fill[0] + (K.fill[1] - K.fill[0]) * rnd(), sh = rh * f, gv = Math.min(K.gap[1] * 0.6, (rh - sh) * 0.5);
      let y0 = y + gv * 0.5 + (rh - sh - gv) * rnd() ** 2, hx = Math.max(0.02, (l - g) / 2), hy = sh / 2;
      // now and then a big stone reaches down into the course below (the stones under it are partly hidden: a wall is never in neat bands)
      if (rnd() < (K.big ?? 0)) { const ex = rh * (0.4 + 0.5 * rnd()); y0 -= ex; hy += ex / 2; }
      // chips: two or three cuts across the corners and ends (a split stone is an irregular polygon, never a rounded box)
      const chips = Array.from({ length: (K.nChips ?? 2) + Math.floor(rnd() * 2) }, () => { const a = rnd() * Math.PI * 2, nx = Math.cos(a), ny = Math.sin(a), reach = Math.abs(nx) * hx + Math.abs(ny) * hy; return [nx, ny, reach * (1 - (K.chip ?? 0.2) * (0.3 + rnd()))]; });
      const mh = Math.min(hx, hy);
      stones.push({ cx: x + l / 2, cy: y0 + hy, hx, hy, rc: Math.min(mh * 0.92, mh * K.round * (0.55 + 0.9 * rnd())), bulge: mh * (K.bulge ?? 0) * (0.55 + 0.9 * rnd()), knobs: mh * (K.knobs ?? 0) * (0.5 + rnd()), ks: Math.floor(rnd() * 997), skew: (rnd() - 0.5) * (K.skew ?? 0.2), taper: (rnd() - 0.5) * (K.skew ?? 0.2), chips, proud: K.proud * rnd() ** 0.7,
        wob: Math.min(hx, hy) * (K.lumpy ?? 0.15) * (0.5 + rnd()), tx: (rnd() - 0.5) * K.tilt, ty: (rnd() - 0.5) * K.tilt * 0.6, tone: rnd() < 0.12 ? (rnd() < 0.5 ? rnd() * 0.15 : 0.85 + rnd() * 0.15) : 0.2 + 0.6 * rnd(), band: rnd() * 6, id: rnd() });
      x += l;
    }
    rows.push({ y0: y, y1: y + rh, stones }); y += rh;
  }
  return rows;
}

const CACHE = new Map();
/**
 * A seamless tile of laid stone for a kind (STONE_KINDS id). o: { seed, res (pixels per metre; the kind's own by default, about 3 mm a pixel), maxPx (cap on the width, default 2048) }.
 * Cost: about 0.25 s for a 2048 x 512 dry-stone tile on one core; memoised, so every wall of a kind shares it.
 */
export function stoneTile(kind = 'drystone', o = {}) {
  const K = STONE_KINDS[kind] ?? STONE_KINDS.drystone, seed = o.seed ?? 1, maxPx = o.maxPx ?? 2048;
  const res = Math.min(o.res ?? K.res, maxPx / K.tileW), w = Math.round(K.tileW * res / 4) * 4, h = Math.round(K.tileH * res / 4) * 4, key = kind + '|' + w + '|' + seed;
  if (CACHE.has(key)) return CACHE.get(key);
  const t0 = (globalThis.performance ?? Date).now(), rnd = mul32(0x9e3779b9 ^ seed * 7919 ^ kind.length * 131), rows = K.solid ? [] : layout(K, rnd), W = K.tileW, H = K.tileH, sx = W / w, sy = H / h, D = K.depth;
  const depth = new Float32Array(w * h), mask = new Float32Array(w * h), tone = new Float32Array(w * h), spots = new Float32Array(w * h), S = seed * 13 + 5, crustAmt = K.crust ?? CRUST[kind] ?? 0;
  // per scanline of the tile, which course; per course and column, which stone (the courses wave, so a look-up per row band is widened by the wave)
  const nR = rows.length, rowAt = (y) => { y = ((y % H) + H) % H; for (let i = 0; i < nR; i++) if (y < rows[i].y1) return i; return nR - 1; };
  const colOf = rows.map((r) => { const a = new Int16Array(w); r.stones.forEach((s, k) => { const x0 = s.cx - s.hx - 0.5 * K.gap[1], x1 = s.cx + s.hx + 0.5 * K.gap[1]; for (let px = Math.floor(x0 / sx); px <= Math.ceil(x1 / sx); px++) a[((px % w) + w) % w] = k; }); return a; });
  const wave = Float32Array.from({ length: w }, (_, i) => (K.wave ?? 0) * pnoise((i + 0.5) / w, 0.5, Math.max(1, Math.round(W * 1.3)), 1, S + 7));
  for (let j = 0; j < h; j++) {
    const v = (j + 0.5) / h, y = v * H;
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5) / w, x = u * W, at = j * w + i;
      const fine = pnoise(u, v, Math.round(W * 70), Math.round(H * 70), S + 3);
      const facet = pnoise(u, v, Math.round(W * 4), Math.round(H * 4), S + 5) * 0.6 + pnoise(u, v, Math.round(W * 11), Math.round(H * 11), S + 6) * 0.3;
      const cr = crustAmt ? crustAt(u, v, W, H, S, crustAmt) : [0, 0];
      if (K.solid) {
        // one rock face: split facets, pits and a hairline crack or two
        const crack = smooth(0.022, 0.0, Math.abs(pnoise(u, v, Math.round(W * 3), Math.round(H * 3), S + 9) + 0.15 * pnoise(u, v, Math.round(W * 14), Math.round(H * 14), S + 10))) * smooth(0.35, 0.6, pnoise(u, v, 3, 3, S + 13) * 0.5 + 0.5);
        depth[at] = K.facets * (facet + 0.1 * fine + 1) + 0.005 * crustAmt + D * 0.3 * crack * smooth(0.2, 0.5, pnoise(u, v, 2, 2, S + 11) * 0.5 + 0.5);
        depth[at] = Math.min(D, Math.max(0, depth[at] - cr[0]));
        mask[at] = 1; tone[at] = clamp(0.5 + 0.25 * pnoise(u, v, Math.round(W * 2), Math.round(H * 2), S + 12) + 0.08 * fine - 0.16 * cr[1], 0, 1); continue;
      }
      // the outline wanders; the courses rise and fall along the wall
      const wob = pnoise(u, v, Math.round(W * 11), Math.round(H * 11), S + 1) * 0.8 + fine * 0.2;
      const lump = wob, yw0 = y + wave[i], yw = ((yw0 % H) + H) % H, r0 = rowAt(yw);
      let best = 1e9, bs = null, bdx = 0, bdy = 0;
      for (let dr = -1; dr <= 1; dr++) {
        const ri = (((r0 + dr) % nR) + nR) % nR, R = rows[ri], oy = r0 + dr < 0 ? -H : r0 + dr >= nR ? H : 0, k0 = colOf[ri][i], nS = R.stones.length;
        for (let dk = -1; dk <= 1; dk++) {
          const s = R.stones[(((k0 + dk) % nS) + nS) % nS];
          let dx = x - s.cx; dx -= W * Math.round(dx / W); const dy = yw - (s.cy + oy);
          // a stone is a rounded box, sheared and tapered a little (a split stone is never square)
          const qy = dy, qx = (dx - s.skew * qy) / (1 + s.taper * clamp(qy / s.hy, -1, 1));
          const ax = Math.abs(qx) - (s.hx - s.rc), ay = Math.abs(qy) - (s.hy - s.rc);
          let sd = hyp(Math.max(ax, 0), Math.max(ay, 0)) + Math.min(Math.max(ax, ay), 0) - s.rc;
          for (const c of s.chips) sd = Math.max(sd, qx * c[0] + qy * c[1] - c[2]);
          sd += s.wob * (s.id < 0.5 ? lump : -lump);
          if (sd < best) { best = sd; bs = s; bdx = dx; bdy = dy; }
        }
      }
      const sd = best + wob * K.wobble, s = bs, inner = -sd, edgeW = Math.max(0.012, s.rc * 0.9);
      // the face: set back by its own amount, leaning, domed to its arrises, split into facets; banded along its bed (sedimentary layers)
      const lean = s.tx * bdx + s.ty * bdy + Math.abs(s.tx) * s.hx + Math.abs(s.ty) * s.hy, edgeDrop = K.dome + 0.25 * D * (s.rc / Math.max(0.02, s.hy));
      // a field stone swells over its whole face (bulge), is knobbled by its own noise (knobs) and weathered into shallow cups (pits)
      const mh = Math.min(s.hx, s.hy) * 0.95, tIn = Math.min(1, Math.max(0, inner) / mh), knob = s.knobs ? s.knobs * pnoise(u, v, Math.round(W * 6), Math.round(H * 6), S + 40 + s.ks) * (0.4 + 0.6 * tIn) : 0;
      const pit = K.pits ? K.pits * smooth(0.3, 0.8, pnoise(u, v, Math.round(W * 18), Math.round(H * 18), S + 41)) : 0;
      // the swell is flat in the middle and rolls over at the arrises (a cubic falloff), not a loaf
      const faceAt = (inn) => s.proud + lean * 0.5 + edgeDrop * (1 - Math.min(1, Math.max(0, inn) / edgeW)) ** 2 + s.bulge * (1 - Math.min(1, Math.max(0, inn) / mh)) ** 3 + knob + pit + K.facets * (facet - 0.3) + 0.004 * crustAmt;
      if (sd < 0) {
        // the crust rides on the face up to the arris and fades over the roll into the gap (a gap's flank is fresher, shaded stone)
        const onFace = smooth(0, 0.006, inner);
        depth[at] = faceAt(inner) + 0.0005 * fine - cr[0] * onFace; mask[at] = 1;
        tone[at] = clamp(s.tone + 0.08 * pnoise(u * W / 0.4 + s.band, v * H / 0.05, 999, 999, S + 8) + 0.05 * fine - 0.16 * cr[1] * onFace, 0, 1);
      } else {
        const base = faceAt(0), gd = base + (D - base) * (1 - Math.exp(-sd / (K.mortar ? 0.002 : 0.005)));
        // in lime the stone's flank down to the mortar is still stone (seen at a slant it read as a black rim); in a dry wall the flank falls into the dark gap
        depth[at] = K.mortar ? Math.min(gd, D * K.mortar + 0.002 * fine) : gd; mask[at] = K.mortar ? 1 - smooth(D * K.mortar * 0.55, D * K.mortar * 0.95, gd) : 0; tone[at] = K.mortar ? clamp(s.tone, 0, 1) * mask[at] + 0.5 * (1 - mask[at]) : 0.5;
        // pinning stones wedged in the wider gaps
        if (K.pins > 0 && sd > 0.006) {
          const cs = 0.06, ci = Math.floor(x / cs), cj = Math.floor(y / cs), nx = Math.round(W / cs), r1 = hash2(((ci % nx) + nx) % nx, cj, S + 20);
          if (r1 < K.pins) {
            // a sliver: long and thin, pointed at its ends, its outline chipped
            const pcx = (ci + 0.3 + 0.4 * hash2(ci, cj, S + 21)) * cs, pcy = (cj + 0.3 + 0.4 * hash2(ci, cj, S + 22)) * cs, pr = cs * (0.18 + 0.3 * hash2(ci, cj, S + 23));
            let ddx = x - pcx; ddx -= W * Math.round(ddx / W); const dy2 = y - pcy - ddx * (hash2(ci, cj, S + 25) - 0.5) * 0.5;
            const dd = Math.abs(ddx) * 0.5 + Math.abs(dy2) * (K.pinShape ?? 2.2) + hyp(ddx * 0.3, dy2 * 1.2) * 0.4 + wob * 0.006 - pr;
            if (dd < 0 && sd > pr * 0.4) { depth[at] = Math.min(depth[at], D * (0.4 + 0.25 * (1 - Math.min(1, -dd / 0.007)) ** 2)); mask[at] = 1; tone[at] = clamp(hash2(ci, cj, S + 24), 0.1, 0.9); }
          }
        }
      }
      depth[at] = Math.min(D, Math.max(0, depth[at]));
    }
  }
  // lichen spots: crusty discs on the faces, a few per stone (cells of 3 cm, one disc in some)
  if (K.spots > 0) {
    const cs = K.spotCell ?? 0.03, nx = Math.round(W / cs), ny = Math.round(H / cs);
    for (let cj = 0; cj < ny; cj++) for (let ci = 0; ci < nx; ci++) {
      const colony = smooth(-0.1, 0.5, pnoise(ci / nx, cj / ny, Math.round(W * 2.5), Math.round(H * 2.5), S + 36));
      if (hash2(ci, cj, S + 30) > 0.45 * K.spots * colony) continue;
      const cx = (ci + 0.5 + 0.6 * (hash2(ci, cj, S + 31) - 0.5)) * cs, cy = (cj + 0.5 + 0.6 * (hash2(ci, cj, S + 32) - 0.5)) * cs, r = cs * (0.12 + 0.5 * hash2(ci, cj, S + 33) ** 2), k = 0.5 + 0.5 * hash2(ci, cj, S + 34);
      const i0 = Math.floor((cx - r * 1.3) / sx), i1 = Math.ceil((cx + r * 1.3) / sx), j0 = Math.max(0, Math.floor((cy - r * 1.3) / sy)), j1 = Math.min(h - 1, Math.ceil((cy + r * 1.3) / sy));
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const i = ((ii % w) + w) % w, at = j * w + i, d = hyp(ii * sx + sx / 2 - cx, j * sy + sy / 2 - cy), edge = r * (1 + 0.45 * pnoise(i / w, j / h, Math.round(W * 90), Math.round(H * 90), S + 35));
        if (d < edge && mask[at] > 0.5) spots[at] = Math.max(spots[at], k * smooth(edge, edge * 0.7, d));
      }
    }
  }
  // the lichen rosettes stand a little proud of the face
  if (crustAmt) for (let at = 0; at < w * h; at++) if (spots[at] > 0) depth[at] = Math.max(0, depth[at] - CR.rosette * crustAmt * smooth(0.1, 0.5, spots[at]));
  // normals from the height (central differences, wrapping), the cavity from two blurs (a crevice is deeper than what is round it)
  const t1 = new Uint8Array(w * h * 4), t2 = new Uint8Array(w * h * 4), blur = (src, r) => {
    const a = new Float32Array(w * h), b = new Float32Array(w * h), n = 2 * r + 1;
    for (let j = 0; j < h; j++) { let acc = 0; for (let k = -r; k <= r; k++) acc += src[j * w + ((k % w) + w) % w]; for (let i = 0; i < w; i++) { a[j * w + i] = acc / n; acc += src[j * w + (i + r + 1) % w] - src[j * w + ((i - r) % w + w) % w]; } }
    for (let i = 0; i < w; i++) { let acc = 0; for (let k = -r; k <= r; k++) acc += a[(((k % h) + h) % h) * w + i]; for (let j = 0; j < h; j++) { b[j * w + i] = acc / n; acc += a[((j + r + 1) % h) * w + i] - a[(((j - r) % h + h) % h) * w + i]; } }
    return b;
  };
  const b1 = blur(depth, Math.max(2, Math.round(0.012 / sx))), b2 = blur(depth, Math.max(4, Math.round(0.05 / sx)));
  let gapShare = 0, nStones = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = j * w + i, dL = depth[j * w + (i + w - 1) % w], dR = depth[j * w + (i + 1) % w], dD = depth[((j + h - 1) % h) * w + i], dU = depth[((j + 1) % h) * w + i];
    // the surface is minus the depth, so its normal is normalize(d depth / dx, d depth / dy, 1): it leans to +x where the face falls away to the right, up (a ledge) on a stone's top edge
    const gx = (dR - dL) / (2 * sx), gy = (dU - dD) / (2 * sy), nl = hyp(gx, gy, 1), nx = gx / nl, ny = gy / nl;
    const cav = clamp(1 - (depth[at] - b1[at]) * 18 / D * 0.5 - (depth[at] - b2[at]) * 6 / D * 0.5, 0, 1) * (1 - 0.55 * smooth(0.35 * D, D, depth[at]));
    t1[at * 4] = Math.round(255 * (1 - depth[at] / D)); t1[at * 4 + 1] = Math.round(255 * mask[at]); t1[at * 4 + 2] = Math.round(255 * tone[at]); t1[at * 4 + 3] = Math.round(255 * cav);
    t2[at * 4] = Math.round(255 * clamp(nx * 0.5 + 0.5, 0, 1)); t2[at * 4 + 1] = Math.round(255 * clamp(ny * 0.5 + 0.5, 0, 1)); t2[at * 4 + 2] = Math.round(255 * clamp(ny * 2.2, 0, 1) * mask[at]); t2[at * 4 + 3] = Math.round(255 * spots[at]);
    gapShare += 1 - mask[at];
  }
  for (const r of rows) nStones += r.stones.length;
  const out = { kind, w, h, tileW: W, tileH: H, depth: D, mortar: K.mortar, solid: !!K.solid, t1, t2,
    stats: { ms: Math.round((globalThis.performance ?? Date).now() - t0), courses: rows.length, stones: nStones, stonesPerM2: +(nStones / (W * H)).toFixed(1), gapShare: +(gapShare / (w * h)).toFixed(3), mmPerPx: +(sx * 1000).toFixed(2) } };
  CACHE.set(key, out); return out;
}
