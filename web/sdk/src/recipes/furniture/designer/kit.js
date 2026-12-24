// Designer furniture kit: Design language only (proportions, materials, construction, feel); no named product is copied and no brand appears in any name, word or file. Pure JavaScript on the hard-surface Part. X is width, Y up, Z depth, the front faces +Z, everything stands on y = 0, metres. softBox a soft, subdivided, rounded cushion volume: crown, seat compression, baked tension wrinkles, welts and stitch lines as geometry legs the base types (peg, square taper, hairpin, block, cone, glide, bronze-capped) plate a tabletop / slab in any plan (rect, round, oval, boat, pebble) with a real edge profile (bullnose, eased, knife, square) flutedPanel, tubePath, familyOf (the recipe contract from a schema + build), the material roles (upholstery, timber, stone, metals)
import { Part, FP, T, TAU, lerp, clamp, smooth, sgnpow, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, mixHex, shadeHex, noise2 } from '../kit.js';
export { Part, FP, T, TAU, lerp, clamp, smooth, sgnpow, num, int, en, col, rngOf, hash32, mixHex, shadeHex, noise2 };

/** Detail levels [hero, mid, far]: segments and rings of a cushion, points of a welt ring, sides of a tube, `fine` = seams, stitches and wrinkles drawn */
export const DLOD = [{ seg: 56, rings: 26, ring: 100, tube: 8, fine: 2, cyl: 40 }, { seg: 22, rings: 9, ring: 36, tube: 5, fine: 1, cyl: 20 }, { seg: 9, rings: 4, ring: 12, tube: 3, fine: 0, cyl: 10 }];
export const dlod = (l, boost = 1) => { const L = DLOD[Math.min(2, Math.max(0, l | 0))], k = l | 0 ? (l === 1 ? Math.sqrt(boost) : 1) : boost; return k === 1 ? L : { ...L, seg: Math.round(L.seg * k), rings: Math.round(L.rings * k), ring: Math.round(L.ring * k) }; };

// ---------------------------------------------------------------- soft volumes
/**
 * A cushion: a superquadric (e1 vertical, e2 around: 0.2 a tailored box, 0.5 a soft one, 1 a pillow) of size s at c, deformed in the metre units of crown (both faces swell), sag (the top dishes where a body sits),
 * wrinkle (ridged tension creases that gather toward the corners) and optionally bent by map([x, y, z]).
 * seam: 'piping' draws a welt around the top and bottom edge, 'topstitch' two fine stitch lines, 'flat-fell' a low raised fell, 'none'.
 * L supplies the detail level (dlod).
 */
export function softBox(b, o) {
  const { c = [0, 0, 0], s = [0.6, 0.2, 0.6], e1 = 0.3, e2 = 0.4, part = FP.fabric, shade = 0.5, crown = 0, sag = 0, wrinkle = 0, wseed = 1, map = null, seam = 'none', L = DLOD[0], level = 0.9, dish = false, tuft = null, drape = 0, pr = 0.0065, cord = FP.cord, crease = 1.1 } = o;
  const rx = s[0] / 2, ry = s[1] / 2, rz = s[2] / 2, seg = L.seg, rings = L.rings, wr = L.fine >= 1 ? wrinkle * 1.6 : 0, M = map ?? ((p) => p);
  const pt = (v, a) => {
    const sv = Math.sin(v), cv = Math.cos(v), nx = sgnpow(sv, e1) * sgnpow(Math.cos(a), e2), nz = sgnpow(sv, e1) * sgnpow(Math.sin(a), e2), ny = sgnpow(cv, e1), sg = ny >= 0 ? 1 : -1;
    const face = Math.pow(Math.abs(ny), 4), bump = (1 - nx * nx) * (1 - nz * nz) * face;
    let y = ry * ny + sg * crown * bump;
    if (sg > 0 || dish) y -= sag * bump;
    if (drape) { const e = Math.max(Math.abs(nx), Math.abs(nz)); y -= drape * Math.pow(e, 5) * (0.7 + 0.3 * Math.sin((nx + nz) * 11 + wseed)); }
    if (tuft && L.fine >= 1) { const ta = (nx * 0.5 + 0.5) * tuft.nx, tb = (nz * 0.5 + 0.5) * tuft.nz + (Math.floor(ta) % 2) * 0.5 * (tuft.diamond ? 1 : 0), gx = ta - Math.floor(ta) - 0.5, gz = tb - Math.floor(tb) - 0.5; y -= sg * tuft.depth * Math.exp(-(gx * gx + gz * gz) * 16) * face; }
    if (wr > 0) {
      const tens = Math.min(1, Math.abs(nx * nz) * 1.6 + 0.15), r1 = noise2(nx * 2.2 + wseed * 7.1, nz * 2.2 + wseed * 3.3, wseed), r2 = noise2(nx * 5.5 - wseed, nz * 5.5 + wseed * 2, wseed + 9);
      y += sg * (((1 - Math.abs(r1 * 2 - 1)) * 0.8 + (1 - Math.abs(r2 * 2 - 1)) * 0.2) - 0.5) * wr * (0.35 + tens) * face * (sg > 0 ? 1 : 0.4);
    }
    return [c[0] + rx * nx, c[1] + y, c[2] + rz * nz];
  };
  b.grid(rings + 1, seg, (i, j) => M(pt(Math.PI * i / rings, TAU * j / seg)), { closed: true, part, shade, crease, out: M([c[0], c[1], c[2]]) });
  if (tuft && L.fine >= 1) for (let i = 0; i < tuft.nx; i++) for (let j = 0; j < tuft.nz; j++) {
    const ax = (i + 0.5) / tuft.nx * 2 - 1, az = (j + 0.5) / tuft.nz * 2 - 1, off = tuft.diamond && i % 2 ? 0.5 / tuft.nz * 2 : 0; if (Math.abs(az + off) > 0.86 || Math.abs(ax) > 0.86) continue;
    const cc = M([c[0] + rx * ax * 0.96, c[1] + ry + crown * 0.8 - tuft.depth * 1.02, c[2] + rz * (az + off) * 0.96]); b.blob({ c: cc, r: [0.0085, 0.006, 0.0085], seg: 6, part: cord, shade: 0.5 });
  }
  if (seam !== 'none' && L.fine >= 1) {
    const N = L.ring, ringAt = (lev, r, sides, prt, sh = 0.5, dashed = false) => {
      const cv = sgnpow(lev, 1 / e1), v = Math.acos(clamp(cv, -1, 1)), pts = [];
      for (let k = 0; k <= N; k++) pts.push(M(pt(v, TAU * (k % N) / N)));
      if (dashed) for (let q = 0; q + 3 <= N; q += 5) b.tube({ pts: pts.slice(q, q + 4), r, sides, part: prt, shade: sh, caps: true, crease: 1.2 });
      else b.tube({ pts, r, sides, part: prt, shade: sh, caps: false, crease: 1.2 });
    };
    for (const sg of [1, -1]) {
      if (seam === 'piping') ringAt(sg * level, pr, L.tube >> 1 || 3, cord, 0.5);
      else if (seam === 'flat-fell') ringAt(sg * level, 0.0028, 4, part, shade);
      else if (seam === 'topstitch') { ringAt(sg * level, 0.0011, 3, cord, 0.4, L.fine === 2); ringAt(sg * Math.min(0.995, level + 0.045), 0.0011, 3, cord, 0.4, L.fine === 2); }
    }
  }
  return b;
}
/*
 * An upholstered shell: a padded wall around an ellipse in plan (half sizes ax, az, centre cz),
 * from the back (angle 0, toward -z) round to +-reach radians, its height above y0 falling from backH at the back to armH at the sides and to ~0 at the front ends; thickness t with a fully rounded crest,
 * leaning out by tilt (radians) at the back; puff swells the inner face; piping (a cord role) along the crest when seam is 'piping'. Stations by L (seg along, the crest's own ring).
 */
export function shell(b, o) {
  const { y0 = 0.4, ax = 0.26, az = 0.25, cz = 0, reach = 2.4, backH = 0.36, armH = 0.16, t = 0.055, tilt = 0.12, puff = 0.5, part = FP.fabric, cord = FP.cord, seam = 'none', L = DLOD[0], base = -0.06 } = o;
  const N = Math.max(10, Math.min(72, Math.round(L.seg * 0.9))), crest = Math.max(3, Math.min(9, L.rings >> 2)), sec = [];
  /* the section, (out, up) in metres from the wall's centre line at its foot: up the outer face, over the round crest, down the inner face, across the foot */
  const hAt = (k) => { const s = Math.cos(k * Math.PI / 2), arm = armH * (1 - Math.pow(1 - s, 3)) + 0.012; return arm + (backH - armH) * Math.pow(Math.max(0, s), 2.2); };
  const pt = (j, q) => {
    const k = clamp(j / (N - 1) * 2 - 1, -1, 1), th = k * reach, h = hAt(Math.abs(k)), lean = tilt * Math.pow(Math.max(0, Math.cos(th)), 1.5);
    const [ou, up] = q(h), cx = Math.sin(th), cz2 = -Math.cos(th), r = 1 + (ou + up * Math.sin(lean)) / Math.max(ax, az);
    return [ax * cx * r, y0 + up, cz + az * cz2 * r];
  };
  for (let i = 0; i <= 1; i++) sec.push((h) => [t / 2, lerp(base, h - t / 2, i)]);
  for (let i = 1; i < crest; i++) { const a = Math.PI * i / crest; sec.push((h) => [t / 2 * Math.cos(a), h - t / 2 + t / 2 * Math.sin(a)]); }
  const bulge = 0.012 * puff;
  for (let i = 0; i <= 3; i++) sec.push((h) => { const u = i / 3; return [-t / 2 - bulge * Math.sin(Math.PI * u) * (h > 0.08 ? 1 : 0.3), lerp(h - t / 2, base, u)]; });
  sec.push(sec[0]);
  /* columns: one collapsed station at each end closes the wall like a cap */
  const cols = N + 2;
  b.grid(sec.length, cols, (i, j) => { const jj = clamp(j - 1, 0, N - 1); if (j === 0 || j === cols - 1) { const a = pt(jj, (h) => [0, (base + h - t / 2) / 2]); return a; } return pt(jj, sec[i]); },
    { part, shade: 0.5, crease: 0.55, out: [0, y0 + backH * 0.3, cz] });
  if (seam === 'piping' && L.fine >= 1) { const pts = []; for (let j = 0; j < N; j++) pts.push(pt(j, (h) => [0, h + 0.002])); b.tube({ pts, r: 0.0055, sides: Math.max(3, L.tube >> 1), part: cord, shade: 0.5, caps: true }); }
  return b;
}
/** rotate a point about the x axis through (y0, z0): for a leaning back cushion */
export const leanX = (ang, y0 = 0, z0 = 0) => { const cs = Math.cos(ang), sn = Math.sin(ang); return (p) => [p[0], y0 + (p[1] - y0) * cs - (p[2] - z0) * sn, z0 + (p[1] - y0) * sn + (p[2] - z0) * cs]; };
/** stand a cushion modelled lying (thin along y, its big face up) upright so its face looks toward +z, then move it to c: for backs and headboards */
export const standAt = (c) => (p) => [p[0] + c[0], -p[2] + c[1], p[1] + c[2]];
/** compose maps: first a, then b */
export const then = (a, b) => (p) => b(a(p));
/** a map that yaws then tilts a scatter cushion about its centre c and moves it (for pillows on a seat) */
export const poseMap = (c, yaw = 0, tilt = 0, roll = 0) => {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
  return (p) => { let x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2]; [x, y] = [x * cr - y * sr, x * sr + y * cr]; [y, z] = [y * ct - z * st, y * st + z * ct]; [x, z] = [x * cy + z * sy, -x * sy + z * cy]; return [x + c[0], y + c[1], z + c[2]]; };
};
/** a bend along x: ends curve toward +z with radius R (the arc of a wrap-around back) */
export const bendX = (R) => (p) => { if (!R || R > 1e3) return p; const th = p[0] / R, s = Math.sin(th), cs = Math.cos(th); return [R * s - p[2] * s, p[1], R - R * cs + p[2] * cs]; };

// ---------------------------------------------------------------- frames and bases
/** a tube along a path of [x, y, z] (smoothed through the points): tubular frames, cantilevers, hairpins */
export const tubePath = (b, { pts, r = 0.011, sides = 8, part = FP.metal, shade = 0.5, sub = 4, caps = true }) => b.tube({ pts, r, sides, part, shade, sub, caps });
/** a bevelled box by corner points (x0, y0, z0 to x1, y1, z1) */
export const cube = (b, { a, c, round = 0.006, part = FP.wood, shade = 0.5, seg = 1 }) => b.box({ c: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], s: [Math.abs(c[0] - a[0]), Math.abs(c[1] - a[1]), Math.abs(c[2] - a[2])], round: Math.min(round, Math.abs(c[0] - a[0]) * 0.45, Math.abs(c[1] - a[1]) * 0.45), seg, part, shade });
/** a leg or foot at (x, z): kind peg | taper | square | block | cone | hairpin | glide | bronze-peg (peg with a capped foot); h the height; r the radius (half-width); lean [dx, dz] splays it outward */
export function leg(b, { kind = 'peg', x = 0, z = 0, h = 0.2, r = 0.02, part = FP.wood, cap = FP.accent, lean = [0, 0], L = DLOD[0], y0 = 0, foot = null }) {
  const top = [x + lean[0], y0 + h, z + lean[1]];
  /* timber legs carry the grain up their length (FP.post: the wood role with its axis on y), and round legs get enough sides to read as turned at their size */
  if (part === FP.wood) part = FP.post;
  const sides = Math.max(L.tube, Math.round((L.cyl ?? 20) * 0.4));
  switch (kind) {
    case 'taper': case 'peg': b.tube({ pts: [[x, y0, z], top], r: (t) => lerp(r * (foot ?? (kind === 'peg' ? 0.62 : 0.5)), r, t), sides, part, shade: 0.5, caps: true }); break;
    case 'bronze-peg': b.tube({ pts: [[x, y0, z], [x, y0 + h * 0.05, z], top], r: (t) => lerp(r * 0.55, r, t), sides: L.tube, part, shade: 0.5, caps: true }); b.tube({ pts: [[x, y0, z], [x, y0 + h * 0.07, z]], r: r * 0.6, sides: L.tube, part: cap, shade: 0.55, caps: true }); break;
    case 'square': beamLeg(b, x, z, y0, h, r, part, lean); break;
    case 'block': b.box({ c: [x, y0 + h / 2, z], s: [r * 2, h, r * 2], round: Math.min(0.02, r * 0.5), seg: 2, part, shade: 0.5 }); break;
    case 'cone': b.revolve({ prof: [[0, 0], [0, r * 0.45], [h * 0.9, r], [h, r * 0.85], [h, 0]], axis: 'y', seg: L.cyl >> 1, part, shade: 0.5, crease: 0.7, out: [0, h, 0] }); break;
    case 'hairpin': for (const s of [-1, 1]) b.tube({ pts: [[x + s * r * 0.9, y0 + h, z], [x + s * r * 0.35, y0 + h * 0.5, z], [x, y0, z]], r: 0.005, sides: 6, part, shade: 0.5, caps: true, sub: 3 }); break;
    case 'glide': b.revolve({ prof: [[0, 0], [0, r * 1.1], [0.006, r * 1.2], [0.012, r * 0.9], [0.012, 0]], axis: 'y', seg: L.cyl >> 1, part: cap, shade: 0.5, out: [0, 0.006, 0] }); break;
  }
  return b;
}
function beamLeg(b, x, z, y0, h, r, part, lean) {
  const sec = (rr, y, ox, oz) => [[ox - rr, y, oz - rr], [ox + rr, y, oz - rr], [ox + rr, y, oz + rr], [ox - rr, y, oz + rr]];
  const lo = sec(r * 0.55, y0, x, z), hi = sec(r, y0 + h, x + lean[0], z + lean[1]);
  b.grid(4, 4, (i, j) => (i === 0 ? [(lo[0][0] + lo[2][0]) / 2, y0, (lo[0][2] + lo[2][2]) / 2] : i === 1 ? lo[j] : i === 2 ? hi[j] : [(hi[0][0] + hi[2][0]) / 2, y0 + h, (hi[0][2] + hi[2][2]) / 2]), { closed: true, part, shade: 0.5, crease: 0.5 });
}
/** a recessed plinth under a piece: a darker box set in from the edge */
export const plinth = (b, { w, d, h, inset = 0.05, part = FP.frame, y0 = 0, cz = 0 }) => b.box({ c: [0, y0 + h / 2, cz], s: [w - inset * 2, h, d - inset * 2], round: 0.01, seg: 1, part, shade: 0.35 });

// ---------------------------------------------------------------- slabs and tops
/** plan outline factor for a shape at angle a: [fx, fz] in -1..1 (superellipse; boat = lens, pebble = soft wobble) */
export function planPt(shape, a) {
  const c = Math.cos(a), s = Math.sin(a);
  switch (shape) {
    case 'round': case 'oval': return [sgnpow(c, 1), sgnpow(s, 1)];
    case 'boat': { const k = 1 - 0.12 * Math.pow(Math.abs(s), 1.6) * 0; return [sgnpow(c, 0.5) * 1, sgnpow(s, 0.9) * (1 - 0.18 * Math.abs(c) * 0.0)]; }
    case 'pebble': { const k = 1 + 0.07 * Math.sin(2 * a + 0.6) + 0.045 * Math.sin(3 * a + 2.1); return [sgnpow(c, 2 / 2.6) * k, sgnpow(s, 2 / 2.6) * k]; }
    case 'squircle': return [sgnpow(c, 2 / 4), sgnpow(s, 2 / 4)];
    default: return [sgnpow(c, 2 / 14), sgnpow(s, 2 / 14)];
  }
}
/**
 * A slab top w x d, thickness t, its top at y0 + t. shape rect | squircle | round | oval | boat | pebble; edge square | eased | bullnose | knife (a thin visible edge that thickens inward);
 * rectR rounds the corners of a rect in plan (metres, a true radius: the corners get their own stations); edgeR is the radius of the top arris (eased, bullnose and soft; null: the profile's own).
 * soft = a softly rounded top edge of radius edgeR over a smaller rounded underside (solid timber that has been handled). The underside is closed.
 */
export function plate(b, { w, d, t = 0.04, y0 = 0, shape = 'rect', edge = 'eased', part = FP.top, shade = 0.5, seg = 72, rectR = 0.03, edgeR = null, cz = 0, cx = 0 }) {
  const rx = w / 2, rz = d / 2, e = edgeR != null ? clamp(edgeR, 0.001, t * 0.5) : Math.min(t * 0.5, 0.02);
  let prof;
  switch (edge) {
    case 'bullnose': { prof = []; const r = t / 2; for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + Math.PI * k / 8; prof.push([r - r * Math.cos(a), r + r * Math.sin(a)]); } break; }
    case 'knife': prof = [[0.05, 0], [0.012, t * 0.42], [0, t * 0.55], [0, t * 0.8], [0.004, t]]; break;
    case 'square': prof = [[0.002, 0], [0, 0.002], [0, t - 0.002], [0.002, t]]; break;
    case 'soft': { const er = clamp(edgeR ?? t * 0.45, 0.002, t * 0.7), rb = Math.max(0.001, Math.min(er * 0.45, t - er)); prof = [];
      for (let k = 0; k <= 3; k++) { const th = Math.PI / 2 * (1 - k / 3); prof.push([rb - rb * Math.cos(th), rb - rb * Math.sin(th)]); }
      for (let k = 0; k <= 6; k++) { const th = Math.PI / 2 * k / 6; prof.push([er - er * Math.cos(th), t - er + er * Math.sin(th)]); }
      break; }
    default: prof = [[e * 1.1, 0], [e * 0.25, e * 0.2], [0, e], [0, t - e], [e * 0.25, t - e * 0.2], [e * 1.1, t]];
  }
  const rows = prof.length + 2, rr = shape === 'rect' ? clamp(rectR, 0, Math.min(rx, rz) * 0.95) : 0;
  const outline = rr > 0.001 ? prof.map(([ins]) => roundRect(Math.max(0.001, rx - ins), Math.max(0.001, rz - ins), Math.max(0.0008, rr - ins * 0.6), seg)) : null;
  return b.grid(rows, seg, (i, j) => {
    if (i === 0) return [cx, y0, cz];
    if (i === rows - 1) return [cx, y0 + t, cz];
    const [ins, dy] = prof[i - 1];
    if (outline) { const q = outline[i - 1][j]; return [cx + q[0], y0 + dy, cz + q[1]]; }
    const [fx, fz] = planPt(shape, TAU * j / seg), sx = Math.max(0, 1 - ins / rx), sz = Math.max(0, 1 - ins / rz);
    return [cx + rx * fx * sx, y0 + dy, cz + rz * fz * sz];
  }, { closed: true, part, shade, crease: 0.8, out: [cx, y0 + t / 2, cz] });
}
/** n points [x, z] around a rounded rectangle of half sizes hx, hz and corner radius r, counter-clockwise from +x; the corners take more stations than their length (about 9 % of n each) */
export function roundRect(hx, hz, r, n) {
  r = Math.min(r, hx, hz); const ex = hx - r, ez = hz - r, segs = [], arc = Math.PI / 2 * r, W = 8;
  const line = (a, c) => segs.push({ len: Math.hypot(c[0] - a[0], c[1] - a[1]), w: 1, at: (u) => [lerp(a[0], c[0], u), lerp(a[1], c[1], u)] });
  const corner = (ox, oz, a0) => segs.push({ len: arc, w: W, at: (u) => { const a = a0 + Math.PI / 2 * u; return [ox + r * Math.cos(a), oz + r * Math.sin(a)]; } });
  line([hx, 0], [hx, ez]); corner(ex, ez, 0); line([ex, hz], [-ex, hz]); corner(-ex, ez, Math.PI / 2); line([-hx, ez], [-hx, -ez]); corner(-ex, -ez, Math.PI); line([-ex, -hz], [ex, -hz]); corner(ex, -ez, Math.PI * 1.5); line([hx, -ez], [hx, 0]);
  const tot = segs.reduce((s, g) => s + g.len * g.w, 0), out = [];
  for (let j = 0; j < n; j++) { let s = tot * j / n; for (const g of segs) { const L = g.len * g.w; if (s <= L || g === segs[segs.length - 1]) { out.push(g.at(L > 0 ? Math.min(1, s / L) : 0)); break; } s -= L; } }
  return out;
}
/** a vertical panel with flutes (reeded timber or stone), w x h, depth t behind, n flutes of the given depth on the +z face, centred at c */
export function flutedPanel(b, { c = [0, 0, 0], w = 0.6, h = 0.7, t = 0.02, n = 12, depth = 0.006, part = FP.wood, shade = 0.5, L = DLOD[0], round = 0.004 }) {
  b.box({ c: [c[0], c[1], c[2] - depth / 2], s: [w, h, Math.max(0.004, t - depth)], round, seg: 1, part, shade });
  if (L.fine < 1) return b;
  const cols = n * 5 + 1, z0 = c[2] + t / 2 - depth;
  b.grid(2, cols, (i, j) => { const u = j / (cols - 1), k = Math.abs(Math.sin(Math.PI * u * n)); return [c[0] - w / 2 + w * u, c[1] + (i === 0 ? -h / 2 : h / 2), z0 + depth * Math.pow(k, 0.55)]; }, { part, shade, crease: 0.9, out: [c[0], c[1], c[2] - 1] });
  return b;
}
/** a column (a pedestal, a fluted stem) as a revolve of a profile [[y, r]], optionally fluted by `flutes` radial ribs of the given depth */
export function column(b, { prof, flutes = 0, depth = 0.008, seg = 40, part = FP.wood, shade = 0.5 }) {
  if (!flutes) return b.revolve({ prof, axis: 'y', seg, part, shade, crease: 0.9 });
  seg = Math.max(seg, flutes * 6);
  return b.grid(prof.length, seg, (i, j) => { const a = TAU * j / seg, [y, r] = prof[i], k = r > 0.02 ? 1 - depth * (1 - Math.pow(Math.abs(Math.cos(a * flutes / 2)), 0.6)) : 1; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k]; }, { closed: true, part, shade, crease: 0.5, out: [0, prof[0][0] + 1, 0] });
}

// ---------------------------------------------------------------- materials as our layers (roles -> library material ids)
export const UPHOLSTERY = ['linen', 'boucle', 'velvet', 'wool', 'leather-smooth', 'leather-aniline', 'leather-saddle'];
export const TIMBERS = ['oak', 'walnut', 'ash', 'ebonised'];
export const METALS = ['blackened-steel', 'aged-brass', 'bronze', 'brushed-steel', 'chrome'];
export const TOPS = ['oak', 'walnut', 'ash', 'marble', 'travertine', 'black-marble', 'glass', 'lacquer', 'leather-wrap', 'laminate'];
const sh = (hx, d) => shadeHex(hx, d);
/** upholstery kind + colour -> a material spec { id, overrides } for the cloth class */
export function upholsterySpec(kind, c) {
  switch (kind) {
    /* boucle is the library's looped Boucle (cloth class, kind boucle), not wool drawn as a coarse weave; velvet a deeper face and a stronger, tighter sheen at grazing */
    case 'boucle': return { id: 'boucle', overrides: { color: c, color2: sh(c, 0.7), color3: mixHex(c, '#ffffff', 0.25), sheenColor: mixHex(c, '#ffffff', 0.6) } };
    case 'velvet': return { id: 'velvet', overrides: { color: sh(c, 0.85), color2: sh(c, 0.62), color3: sh(c, 1.15), sheenColor: mixHex(c, '#f2dcc4', 0.6), sheen: 1.2, sheenRough: 0.3, scale: 2.4, amount: 0.35 } };
    case 'wool': return { id: 'wool', overrides: { color: c, color2: sh(c, 0.82), color3: sh(c, 1.1), scale: 1.6, bump: 0.5 } };
    case 'leather-smooth': return { id: 'leather', overrides: { color: c, color2: sh(c, 0.78), color3: sh(c, 1.15), bump: 0.12, rough: 0.42, clearcoat: 0.18, sheen: 0.2, amount: 0.22, scale: 7 } };
    case 'leather-aniline': return { id: 'leather', overrides: { color: c, color2: sh(c, 0.62), color3: mixHex(c, '#d9b48a', 0.3), bump: 0.22, rough: 0.5, clearcoat: 0.08, sheen: 0.3, amount: 0.22, scale: 6 } };
    case 'leather-saddle': return { id: 'leather', overrides: { color: c, color2: sh(c, 0.55), color3: mixHex(c, '#c98f55', 0.3), bump: 0.3, rough: 0.6, clearcoat: 0.04, sheen: 0.18, amount: 0.55, scale: 5 } };
    default: return { id: 'linen', overrides: { color: c, color2: sh(c, 0.88), color3: sh(c, 1.08), scale: 5, bump: 0.3, amount: 0.6, sheen: 0.25 } };   /* a 4 to 5 mm weave (scale 1.4 drew 2 cm cells: a basket weave on the sofa) */
  }
}
export const isLeather = (k) => String(k).startsWith('leather');
export const timberSpec = (k, c) => ({ oak: { id: 'oak', overrides: { color: c || '#c9a56f' } }, ash: { id: 'oak', overrides: { color: c || '#dcc9a2', color2: '#b79c6c', color3: '#8f7747', rough: 0.55 } }, walnut: { id: 'walnut', overrides: c ? { color: c } : {} }, ebonised: { id: 'walnut', overrides: { color: '#241a14', color2: '#14100c', color3: '#0c0907', rough: 0.4 } } }[k] ?? { id: 'oak', overrides: {} });
export const metalSpec = (k) => ({ 'blackened-steel': { id: 'blackened-steel' }, 'aged-brass': { id: 'polished-gold', overrides: { color: '#d6b36c', color2: '#9a7430', rough: 0.34, kind: 'patina', amount: 0.25, bump: 0 } }, bronze: { id: 'polished-copper', overrides: { color: '#c08a62', color2: '#6c4a32', rough: 0.4, kind: 'mottle', amount: 0.3 } }, 'brushed-steel': { id: 'brushed-steel' }, chrome: { id: 'chrome' } }[k] ?? { id: 'blackened-steel' });
/* a timber TOP is oiled to a satin-to-light gloss (roughness 0.28 to 0.34: the window and the sun catch in it, GGX at F0 0.04 live and in the tracer); legs and frames keep the timber's own sheen */
const oiled = (t) => ({ ...t, overrides: { ...t.overrides, rough: 0.3, rough2: 0.34 } });
export const topSpec = (k, c) => ({
  oak: oiled(timberSpec('oak', c)), walnut: oiled(timberSpec('walnut', c)), ash: oiled(timberSpec('ash', c)),
  marble: { id: 'carrara-marble', overrides: c ? { color: c } : {} }, 'black-marble': { id: 'black-marble' },
  travertine: { id: 'concrete', overrides: { color: c || '#d9c8a8', color2: '#bfa982', color3: '#efe3c8', rough: 0.5, amount: 0.55, bump: 0.35, scale: 1.4, kind: 'mottle' } },
  glass: { id: 'lacquer-black', overrides: { color: '#1b2a33', color2: '#22333d', rough: 0.05, clearcoat: 1, ccRough: 0.02 } },
  lacquer: { id: 'lacquer-black', overrides: { color: c || '#2a2723', rough: 0.12, clearcoat: 1 } },
  'leather-wrap': upholsterySpec('leather-saddle', c || '#6b4426'),
  laminate: { id: 'plastic-matte', overrides: { color: c || '#d8d4cb', rough: 0.55 } },
}[k] ?? timberSpec('oak', c));
/** the role table for the usual params (any key may be missing) */
export function rolesOf(p) {
  const r = {};
  if (p.upholstery) r.fabric = upholsterySpec(p.upholstery, p.colorFabric ?? '#c9bfae');
  if (p.upholstery) r.fabric2 = upholsterySpec(p.upholstery2 ?? (isLeather(p.upholstery) ? 'linen' : p.upholstery), p.colorAccent ?? '#8a7a66');
  if (p.upholstery) r.cord = upholsterySpec(isLeather(p.upholstery) ? 'leather-smooth' : p.upholstery, p.colorPiping ?? sh(p.colorFabric ?? '#c9bfae', 0.82));
  r.leather = upholsterySpec(p.leatherKind ?? 'leather-aniline', p.colorLeather ?? '#7a4a2e');
  r.wood = timberSpec(p.timber ?? 'oak', p.colorWood);
  r.metal = metalSpec(p.metal ?? 'blackened-steel');
  r.accent = metalSpec(p.accentMetal ?? 'aged-brass');
  r.top = topSpec(p.topMat ?? 'oak', p.colorTop);
  if (p.boards != null && p.boards >= 0 && ['oak', 'walnut', 'ash'].includes(p.topMat ?? 'oak')) r.top = { ...r.top, overrides: { ...(r.top.overrides ?? {}), plank: p.boards } };   /* the width of the boards a timber top is glued from (0: one piece) */
  r.stone = topSpec(p.stoneMat ?? 'travertine', p.colorStone);
  r.frame = { id: 'blackened-steel', overrides: { color2: '#15130f' } };
  r.glass = { id: 'glass-clear' };
  r.ceramic = { id: 'porcelain' };
  r.book = { id: 'painted-wood', overrides: { color: '#8a6a4c' } };
  return r;
}

// ---------------------------------------------------------------- the recipe contract from a schema + a build
/** shared knob groups */
export const gUph = (o = {}) => ({
  upholstery: en(o.upholstery ?? 'linen', UPHOLSTERY, 'upholstery: linen, boucle, velvet, wool, or smooth, aniline or saddle leather'),
  colorFabric: col(o.colorFabric ?? '#cfc6b6', 'main upholstery colour'), colorAccent: col(o.colorAccent ?? '#8d7e68', 'second fabric (scatter cushions, trim)'),
  seam: en(o.seam ?? 'piping', ['piping', 'flat-fell', 'topstitch', 'none'], 'seam style: welted piping, flat-fell, topstitch or none'),
  puff: num(o.puff ?? 0.55, 0, 1, 'fullness: 0 tailored, 1 pillowy', { vary: 0.3 }), soft: num(o.soft ?? 0.45, 0, 1, 'softness: seat compression and sag', { vary: 0.3 }), wrinkle: num(o.wrinkle ?? 0.4, 0, 1, 'tension wrinkles and creases', { vary: 0.3 }),
});
export const gFrame = (o = {}) => ({
  leatherKind: en(o.leatherKind ?? 'leather-aniline', ['leather-smooth', 'leather-aniline', 'leather-saddle'], 'leather for slings, pads and wraps'), colorLeather: col(o.colorLeather ?? '#7a4a2e', 'leather colour'),
  timber: en(o.timber ?? 'oak', TIMBERS, 'timber'), colorWood: col(o.colorWood ?? '', 'timber colour (empty: the timber\'s own)'), metal: en(o.metal ?? 'blackened-steel', METALS, 'metal: blackened steel, aged brass, bronze, brushed steel, chrome'), accentMetal: en(o.accentMetal ?? 'aged-brass', METALS, 'detail metal (caps, pulls, inlays)'),
});
/* the grain roles: FP.post is the timber with its grain up (legs, posts), railx / railz along a rail; each a copy of the wood role with its axis turned, no boards. A family's own wood stays the source. */
export function grainRoles(r) {
  const w = r.wood; if (!w) return r;
  const turn = (axis) => ({ ...w, axis, overrides: { ...(w.overrides ?? {}), axis, plank: 0 } });
  r.post ??= turn([0, 1, 0]); r.railx ??= turn([1, 0, 0]); r.railz ??= turn([0, 0, 1]);
  return r;
}
/** Wrap a schema + build + presets into the family contract used by FURNITURE (meta, schema, build, PRESETS, defaults, validate, variant, preset, materials, slots). */
export function familyOf({ id, label, tags, note, slot, slots, schema, build, presets, materials, shape }) {
  const validate = (params) => validateWith(schema, params), defaults = () => defaultsOf(schema), PRESETS = presets;
  return {
    meta: { id, label, family: 'furniture', tags, note, slot, designer: true }, schema, build, PRESETS, defaults, validate,
    variant: (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount)),
    preset: (name) => validate({ ...PRESETS[name] }), materials: (p) => grainRoles((materials ?? rolesOf)(p)), slots: slots ?? Object.fromEntries(Object.keys(PRESETS).map((n) => [n, slot])), shape,
  };
}
/** The four design languages, named by feel; every family's presets are keyed 'Language, piece'. */
export const LANGS = { milanese: 'Milanese low modular', timber: 'Refined timber and bronze', architectural: 'Architectural sculptural', playful: 'Sculptural playful' };
