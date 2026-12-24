// the small things that make a facade, a deck or a bridge read as built and lived in. Railing styles, window frame and sill, door, shutter, drainpipe with gutter, air-conditioner, awning and sign: each a kit part (kit/parts.js KIT_PARTS, so the Library components, the building grammar and the ships all ask for them by name) with a seed, per-instance variation, the attributes it reads (age, wet, damage and the Age and Wear dial care) and a detail ladder. Pure JavaScript on the hard-surface kit's Part, like the rest of the kit. Frame of every part: x along the wall, y up, z out from the wall (the wall plane is z = 0); a window, door, shutter, awning or sign stands on y = 0 with its centre on x = 0. Roles (x.as(role)): frame (painted trim, leaves, boards), body (stone and plaster: sills, lintels, surrounds), glass, metal (ironwork, pipes, casings), accent (fabric, sign faces), accent2 (the second stripe), stain (a run-off streak). The ladder (kitInto's lod): 0 = the hero level (every bar, hinge, rivet), 1 = mid (fewer, merged into the building's own mesh by the city), 2 = low, 3 = a card (one flat plate of the silhouette). A city far away drops them. The attributes: age (paint and rust), wet (damp and run-off streaks), damage (missing, hanging, bent) and care (neglect hastens it); attrsOf reads them from an attribute store or a plain record.
import { T, P as LAB } from '../hard/kit.js';
import { clamp, add, sub, mul, unit, cross, UP, HALF_PI, D2R, num, int, along, pathOf, turn } from './shapes.js';

/** the roles a detail part draws in, and the Part label each takes when the caller asks for them apart (the city adapter, a component with several material slots) */
export const ROLE = { frame: LAB.frame, body: LAB.body, glass: LAB.glass, metal: LAB.metal, accent: LAB.accent, accent2: LAB.trim, stain: LAB.decal };

// ------------------------------------------------------------------------------------------------ the knobs every detail part shares
const enumOf = (def, options, desc) => ({ type: 'enum', default: def, options, desc });
/* the knobs every kit part has: its seed and spread and the attributes it reads. Added to every part; a deck part with the defaults draws exactly what it drew before. */
export const COMMON = {
  seed: int(1, 'this one\'s seed: small differences between copies of the same part, never its structure (rule C10)', 0, 9999),
  spread: num(0.04, 'how far its sizes drift with the seed (a share, rule C10)', 0, 0.15),
  age: num(0, 'age, 0 new to 1 old: faded paint, rust and its run-off (the attribute age)', 0, 1),
  wet: num(0, 'how wet it is, 0 to 1: damp, drips and streaks (the attribute wet)', 0, 1),
  damage: num(0, 'damage, 0 whole to 1 ruined: pieces missing, hanging or bent (the attribute damage)', 0, 1),
  care: num(0, 'neglect, 0 kept to 1 neglected (the Age and Wear dial care): neglect hastens decay', 0, 1),
};
const hash01 = (seed, k) => { let h = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((k | 0) + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
/** the seeded drift of a size: V(k, value) is value within +/- spread of itself, the same for the same seed and k (the structure is never drawn from it) */
export const varier = (P) => { const V = (k, v, s = 1) => v * (1 + (hash01(P.seed, k) - 0.5) * 2 * P.spread * s); V.h = (k) => hash01(P.seed, k); return V; };

// ------------------------------------------------------------------------------------------------ attributes
/** a plain record of attributes as a store's reader: { age, wet, damage, care } -> { attr(name) } */
export const recordAttrs = (rec = {}) => ({ attr: (n) => +rec[n] || 0 });
/** the attributes a part reads, from an attribute store reader (anything with attr(name)) or a plain record. age and wet and damage are the standard attributes; care is the Age and Wear dial. */
export function attrsOf(src) {
  const A = src && typeof src.attr === 'function' ? src : recordAttrs(src ?? {});
  return { age: clamp(A.attr('age'), 0, 1), wet: clamp(A.attr('wet'), 0, 1), damage: clamp(A.attr('damage'), 0, 1), care: clamp(+A.attr('care') || 0, 0, 1) };
}
/** what the attributes come to in this part: D (decay: pieces go missing and hang) and S (stain: damp and rust leave run-off streaks), both 0..1 */
export function wearOf(P) {
  const A = clamp(P.age, 0, 1), N = clamp(P.care, 0, 1);
  return { A, N, D: clamp(P.damage + Math.max(0, A - 0.6) * (0.5 + 0.5 * N), 0, 1), S: clamp(P.wet * (0.35 + 0.65 * A) + A * 0.4 * (0.4 + 0.6 * N) - 0.12, 0, 1) };
}

// ------------------------------------------------------------------------------------------------ small shapes (flat-faced: a box is 12 triangles, not a rounded 100)
/** a box from corner a to corner c, faces left out by letter in `skip` (R +x, L -x, U +y, D -y, F +z, K -z) */
export function cube(b, a, c, x, skip = '') {
  const [x0, y0, z0] = a, [x1, y1, z1] = c, part = x.label, f = (k, p0, p1, p2, p3) => { if (!skip.includes(k)) b.quad(p0, p1, p2, p3, { part }); };
  if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5 || z1 - z0 < 1e-5) return;
  f('R', [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]); f('L', [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]);
  f('U', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); f('D', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  f('F', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); f('K', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
}
/** a box centred on c with sizes s */
const cubeC = (b, c, s, x, skip) => cube(b, [c[0] - s[0] / 2, c[1] - s[1] / 2, c[2] - s[2] / 2], [c[0] + s[0] / 2, c[1] + s[1] / 2, c[2] + s[2] / 2], x, skip);
/** a thin round bar a -> c */
function rod(b, a, c, r, x, sides = 6) { if (Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) < 1e-5) return; b.tube({ pts: [a, add(a, mul(sub(c, a), 0.5)), c], r, sides: x.sides(sides), caps: true, part: x.label, crease: 0.5 }); }
/** a box lying along a -> c in the plane facing +z: width w (across, in y) and depth d (in z) */
function slat(b, a, c, w, d, x) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], L = Math.hypot(dx, dy, dz); if (L < 1e-5) return;
  const t = [dx / L, dy / L, dz / L], s0 = Math.abs(t[1]) > 0.95 ? [1, 0, 0] : UP, s = unit(cross(s0, t)), u = cross(t, s);
  b.push([t[0], s[0], u[0], a[0], t[1], s[1], u[1], a[1], t[2], s[2], u[2], a[2]]); cubeC(b, [L / 2, 0, 0], [L, w, d], x); b.pop();
}
/** a polyline of the points of an arc, centre (cx, cy), radius r, angles a0..a1 (radians), at depth z */
const arc = (cx, cy, r, a0, a1, n, z = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a), z]; });
/** the outline of an opening w x h with a round head (counter-clockwise, in x and y) */
const archPoly = (w, h, n = 8) => { const r = w / 2, cy = h - r; return [[-r, 0], [r, 0], ...arc(0, cy, r, 0, Math.PI, n).map((p) => [p[0], p[1]])]; };
/**
 * Voussoirs: the ring of wedge bricks or stones round a round head, from radius r0 out to r1 about (0, cy), standing zs out of the wall; every other one a little proud and a little longer, the keystone
 * taller (read from Siena's brick arches and the farmhouses' brick-trimmed openings in stone). An odd count so the keystone sits on top; fewer and wider far off.
 */
function voussoirs(b, r0, r1, cy, zs, x, V) {
  const n = Math.max(5, Math.round((Math.PI * (r0 + r1)) / 2 / (x.q > 0.5 ? 0.12 : 0.24)) | 1), da = Math.PI / n, key = (n - 1) / 2;
  for (let k = 0; k < n; k++) {
    const a = Math.PI - da * (k + 0.5), ca = Math.cos(a), sa = Math.sin(a), ro = r1 + (k === key ? (r1 - r0) * 0.3 : k % 2 ? (r1 - r0) * 0.12 : 0), z = zs + (k % 2 ? 0.012 : 0) + (k === key ? 0.015 : 0) + (V.h(400 + k) - 0.5) * 0.01;
    slat(b, [r0 * ca, cy + r0 * sa, z / 2], [ro * ca, cy + ro * sa, z / 2], z, ((r0 + ro) / 2) * da * 0.9, x);
  }
}
/** a run-off streak hanging from p (the top), length len and width w at the top, facing the horizontal direction n, in the stain role (a flat quad a hair off the surface) */
function streak(b, p, w, len, x, n = [0, 0, 1], taper = 0.3) {
  if (len < 0.02 || w < 0.004) return;
  const t = unit(cross(UP, n)), q = add(p, mul(n, 0.004)), p0 = sub(q, mul(t, w / 2)), p1 = add(q, mul(t, w / 2)), p2 = add(sub(q, [0, len, 0]), mul(t, (w * taper) / 2)), p3 = sub(sub(q, [0, len, 0]), mul(t, (w * taper) / 2));
  const nn = cross(sub(p2, p0), sub(p3, p1)), flip = nn[0] * n[0] + nn[1] * n[1] + nn[2] * n[2] < 0;
  b.quad(...(flip ? [p1, p0, p3, p2] : [p0, p1, p2, p3]), { part: x.as('stain').label });
}
/** a flat card of a part's silhouette: the far level (one plate w x h with its back on z = 0, thickness d) */
const card = (b, w, h, d, x, role = 'frame', y0 = 0) => cube(b, [-w / 2, y0, 0], [w / 2, y0 + h, d], x.as(role), 'KDLR');

// ------------------------------------------------------------------------------------------------ railing styles (the deck's stanchion railing stays in parts.js; these are the others)
/** the railing's other styles, over a path of points: wrought (balusters, rails, finials), timber (posts, flat rails, balusters), tube (stainless posts, a round top rail and cable infill) */
export function railingStyle(b, P, x, pts) {
  const V = varier(P), W = wearOf(P), H = V(1, P.height), q = x.q, A = along(pts, Math.max(P.postSpacing * V(2, 1, 2), 0.3));
  const gone = (k) => V.h(100 + k) < W.D * 0.5, lean = (k) => (V.h(200 + k) - 0.5) * W.D * 0.16;
  const rail = (y, r, sides) => b.tube({ pts: pts.map((p) => [p[0], p[1] + y, p[2]]), r, sides: x.sides(sides), caps: true, part: x.label, crease: 0.5 });
  const baluster = (xs, bs, y0, y1, x2) => {
    for (const [i, a] of xs.entries()) {
      if (gone(i)) continue; const p = a.p;
      if (q < 0.7) { const t = a.t, w = bs * 1.2, A = [p[0] - t[0] * w / 2, p[1] + y0, p[2] - t[2] * w / 2], B = [p[0] + t[0] * w / 2, p[1] + y0, p[2] + t[2] * w / 2], C = [B[0], p[1] + y1, B[2]], D = [A[0], p[1] + y1, A[2]]; b.quad(A, B, C, D, { part: x2.label }); b.quad(B, A, D, C, { part: x2.label }); }      // a flat ribbon seen from both sides
      else cube(b, [p[0] - bs / 2, p[1] + y0, p[2] - bs / 2], [p[0] + bs / 2, p[1] + y1, p[2] + bs / 2], x2, 'UD');
    }
  };
  if (x.card) { for (let i = 0; i < pts.length - 1; i++) slat(b, [pts[i][0], pts[i][1] + H / 2, pts[i][2]], [pts[i + 1][0], pts[i + 1][1] + H / 2, pts[i + 1][2]], H, 0.02, x.as('metal')); return; }
  if (P.style === 'wrought') {
    const bs = P.barSize, X = x.as('metal'), step = Math.max(P.spacing * V(3, 1, 2), 0.04) / Math.min(1, q + 0.25), B = along(pts, step);
    rail(0.07, bs * 0.8, 4); rail(H, P.railRadius * 1.5, 6); rail(H * 0.5, bs * 0.45, 4);
    baluster(B.pts, bs, 0.07, H, X);
    for (const [i, a] of A.pts.entries()) {                                       // posts: thicker, with a finial on top
      const lx = lean(i); cube(b, [a.p[0] - bs * 1.3, a.p[1], a.p[2] - bs * 1.3], [a.p[0] + bs * 1.3 + lx, a.p[1] + H + 0.02, a.p[2] + bs * 1.3], X, 'D');
      if (P.finial && x.hero) b.blob({ c: [a.p[0] + lx, a.p[1] + H + 0.05, a.p[2]], r: [bs * 1.7, bs * 2.3, bs * 1.7], seg: x.sides(6), part: X.label });
    }
    if (P.scroll && x.hero) for (let i = 0; i < A.pts.length - 1; i++) {        // a C-scroll in the middle of every second bay
      if (i % 2 || gone(i + 40)) continue; const a = A.pts[i], c = A.pts[i + 1], m = mul(add(a.p, c.p), 0.5), t = unit(sub(c.p, a.p)), rr = Math.min(0.1, H * 0.12);
      b.tube({ pts: arc(0, 0, rr, 0.3, Math.PI * 2 - 0.3, 10).map((p) => [m[0] + t[0] * p[0], m[1] + H * 0.28 + p[1], m[2] + t[2] * p[0]]), r: bs * 0.5, sides: x.sides(4), part: X.label });
    }
    return;
  }
  if (P.style === 'timber') {
    const w = P.barSize * 2.6, X = x.as('frame'), step = Math.max(P.spacing * V(3, 1, 2), 0.05) / Math.min(1, q + 0.25), B = along(pts, step);
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], c = pts[i + 1]; slat(b, [a[0], a[1] + H - w * 0.5, a[2]], [c[0], c[1] + H - w * 0.5, c[2]], w * 0.9, w * 1.5, X); slat(b, [a[0], a[1] + 0.06, a[2]], [c[0], c[1] + 0.06, c[2]], w * 0.7, w * 1.2, X); }
    baluster(B.pts, w * 0.45, 0.09, H - w, X);
    for (const [i, a] of A.pts.entries()) { const lx = lean(i); cube(b, [a.p[0] - w * 0.6, a.p[1], a.p[2] - w * 0.6], [a.p[0] + w * 0.6 + lx, a.p[1] + H + 0.04, a.p[2] + w * 0.6], X, 'D'); if (q > 0.5) cube(b, [a.p[0] - w * 0.75 + lx, a.p[1] + H + 0.04, a.p[2] - w * 0.75], [a.p[0] + w * 0.75 + lx, a.p[1] + H + 0.06, a.p[2] + w * 0.75], X, 'D'); }
    return;
  }
  const X = x.as('metal');                                                         // tube: stainless posts, a round top rail, cables between them
  rail(H, P.railRadius * 2.1, 8); rail(0.07, P.railRadius * 1.3, 6);
  for (const [i, a] of A.pts.entries()) { if (gone(i + 60)) continue; const lx = lean(i); cube(b, [a.p[0] - 0.025, a.p[1], a.p[2] - 0.006], [a.p[0] + 0.025 + lx, a.p[1] + H, a.p[2] + 0.006], X, 'D'); }
  const n = Math.max(2, P.rails + 1); for (let k = 1; k < n; k++) if (!gone(k + 80)) rail(0.07 + ((H - 0.07) * k) / n, 0.004, 3);
}

// ------------------------------------------------------------------------------------------------ the parts
export const DETAIL_PARTS = {
  window: {
    label: 'Window', ownWear: true, tags: ['window', 'window frame', 'frame', 'sill', 'window sill', 'lintel', 'casement', 'sash', 'sash window', 'arched window', 'opening', 'reveal', 'surround', 'building', 'facade', 'house'],
    desc: 'A window frame with its sill, lintel and surround: casement, sash, arched or plain (Cycladic), glazing bars, an iron grille as a knob. Stands on y = 0, centred on x = 0, the wall at z = 0; damp streaks under the sill.',
    schema: { width: num(0.9, 'opening width', 0.25, 3, 'm'), height: num(1.3, 'opening height', 0.25, 3.5, 'm'), style: enumOf('casement', ['casement', 'sash', 'arched', 'plain'], 'casement (two leaves), sash (a meeting rail), arched (a round head), plain (a thick surround, Cycladic)'),
      frame: num(0.055, 'width of the frame bars', 0.015, 0.16, 'm'), depth: num(0.06, 'how far the frame stands out of the wall', 0.02, 0.3, 'm'), surround: num(0.08, 'plaster or stone surround round the opening (0: none)', 0, 0.4, 'm'),
      sill: num(0.12, 'how far the sill projects (0: none)', 0, 0.4, 'm'), lintel: int(0, 'a stone lintel over the opening (0 or 1)', 0, 1), cols: int(2, 'glazing columns', 1, 4), rows: int(2, 'glazing rows', 1, 6),
      glass: int(1, 'draw the glass (0 or 1)', 0, 1), bars: int(0, 'an iron grille in front (0 or 1)', 0, 1), voussoirs: int(0, 'the surround of an arched head as a ring of wedge bricks or stones with a keystone (0 or 1)', 0, 1), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), w = V(1, P.width), h = V(2, P.height), f = V(3, P.frame), d = P.depth, s = P.surround, F = x.as('frame'), Bd = x.as('body'), G = x.as('glass'), M = x.as('metal');
      if (x.card) { card(b, w + 2 * s, h + s, 0.02, Bd, 'body'); card(b, w, h, 0.03, x, 'glass'); return; }
      const arched = P.style === 'arched', plain = P.style === 'plain', r = w / 2, hs = arched ? h - r : h;       // hs: where the straight sides end
      if (s > 0.004) {                                                                                             // the surround, raised a little from the wall
        const zs = 0.035 + (plain ? 0.03 : 0);
        if (arched) { cube(b, [-w / 2 - s, 0, 0], [-w / 2, hs, zs], Bd, 'R'); cube(b, [w / 2, 0, 0], [w / 2 + s, hs, zs], Bd, 'L'); if (P.voussoirs) voussoirs(b, r, r + s * 1.6, hs, zs, Bd, V); else b.tube({ pts: arc(0, hs, r + s / 2, 0, Math.PI, Math.max(6, Math.round(14 * x.q))), r: s * 0.52, sides: x.sides(6), part: Bd.label, crease: 0.9 }); }
        else { cube(b, [-w / 2 - s, -0.01, 0], [-w / 2, h + s, zs], Bd, 'R'); cube(b, [w / 2, -0.01, 0], [w / 2 + s, h + s, zs], Bd, 'L'); cube(b, [-w / 2, h, 0], [w / 2, h + s, zs], Bd, 'D'); }
      }
      if (P.lintel && !arched) cube(b, [-w / 2 - s - 0.1, h + s, 0], [w / 2 + s + 0.1, h + s + 0.13, 0.07 + d * 0.3], Bd, 'D');
      if (P.sill > 0.003) { const so = P.sill, sw = w / 2 + Math.max(s, 0.03) + 0.05; cube(b, [-sw, -0.055, 0], [sw, 0.0, so], Bd, 'K'); if (x.hero) cube(b, [-sw + 0.02, -0.075, 0], [sw - 0.02, -0.055, so * 0.55], Bd, 'K'); }
      // the leaves
      const fz = plain ? 0.012 : 0.012, fd = plain ? d * 0.6 : d;
      if (arched) {
        cube(b, [-w / 2, 0, fz], [-w / 2 + f, hs, fz + fd], F, 'R'); cube(b, [w / 2 - f, 0, fz], [w / 2, hs, fz + fd], F, 'L'); cube(b, [-w / 2 + f, 0, fz], [w / 2 - f, f * 1.3, fz + fd], F, 'D');
        b.tube({ pts: arc(0, hs, r - f / 2, 0, Math.PI, Math.max(6, Math.round(14 * x.q))), r: f * 0.52, sides: x.sides(6), part: F.label, crease: 0.9 });
        cube(b, [-w / 2 + f, hs - f * 0.4, fz + fd * 0.1], [w / 2 - f, hs + f * 0.4, fz + fd * 0.9], F);
      } else {
        cube(b, [-w / 2, 0, fz], [-w / 2 + f, h, fz + fd], F, 'R'); cube(b, [w / 2 - f, 0, fz], [w / 2, h, fz + fd], F, 'L');
        cube(b, [-w / 2 + f, 0, fz], [w / 2 - f, f * 1.4, fz + fd], F, 'D'); cube(b, [-w / 2 + f, h - f, fz], [w / 2 - f, h, fz + fd], F, 'U');
      }
      if (P.glass) { const gw = w - 2 * f, gh = hs - (arched ? 0 : f * 2.4), g0 = f * 1.4; if (arched) { b.push(T.move(0, g0, fz + fd * 0.4)); b.extrude({ poly: archPoly(gw, h - g0 - f * 0.4, 6), depth: 0.006, part: G.label }); b.pop(); } else cube(b, [-gw / 2, g0, fz + fd * 0.4], [gw / 2, g0 + gh, fz + fd * 0.4 + 0.006], G, 'KDLRU'); }
      if (!plain || P.cols > 1) {                                                                                 // glazing bars and the mullion
        const gl = Math.max(0.01, f * 0.38), gz0 = fz + fd * 0.25, gz1 = fz + fd * 0.75, gx = w - 2 * f, gy = hs - f * 1.4 - (arched ? 0 : f), cols = P.cols, rows = P.rows;
        for (let k = 1; k < cols; k++) { const cx = -gx / 2 + (gx * k) / cols, mull = P.style === 'casement' && cols % 2 === 0 && k === cols / 2; if (!x.hero && !mull) continue; cube(b, [cx - (mull ? f * 0.6 : gl / 2), f * 1.4, mull ? fz : gz0], [cx + (mull ? f * 0.6 : gl / 2), hs, mull ? fz + fd : gz1], F, 'D'); }
        for (let k = 1; k < rows; k++) { const cy = f * 1.4 + (gy * k) / rows, meet = P.style === 'sash' && rows % 2 === 0 && k === rows / 2; if (!x.hero && !meet) continue; cube(b, [-w / 2 + f, cy - (meet ? f * 0.5 : gl / 2), meet ? fz - 0.01 : gz0], [w / 2 - f, cy + (meet ? f * 0.5 : gl / 2), meet ? fz + fd + 0.012 : gz1], F, 'D'); }
      }
      if (x.hero && !plain) { for (const sx of [-1, 1]) cube(b, [sx * (w / 2 - f * 0.5) - 0.012, h * 0.52, fz + fd], [sx * (w / 2 - f * 0.5) + 0.012, h * 0.52 + 0.07, fz + fd + 0.014], M); }   // a latch each side
      if (P.bars) { const n = Math.max(3, Math.round(((w - 2 * f) / 0.1) * x.q)), z = fz + fd + 0.025; for (let k = 0; k <= n; k++) { const cx = -w / 2 + f + ((w - 2 * f) * k) / n; cube(b, [cx - 0.008, f, z - 0.008], [cx + 0.008, hs - (arched ? 0 : f), z + 0.008], M, 'UD'); } cube(b, [-w / 2 + f, hs * 0.5, z - 0.008], [w / 2 - f, hs * 0.5 + 0.016, z + 0.008], M); }
      // damp: a streak down the wall under the sill, rust from the grille, and (decayed) a pane gone
      if (W.S > 0.05) { const n = 1 + Math.round(W.S * 3); for (let k = 0; k < n; k++) streak(b, [(V.h(10 + k) - 0.5) * w * 0.8, -0.07, 0.002], 0.05 + 0.08 * V.h(20 + k), 0.2 + W.S * (0.5 + 0.8 * V.h(30 + k)), x); }
    },
  },
  door: {
    label: 'Door', ownWear: true, tags: ['door', 'front door', 'doorway', 'entrance', 'leaf', 'door frame', 'panelled door', 'plank door', 'glazed door', 'fanlight', 'threshold', 'step', 'building', 'facade', 'house'],
    desc: 'A door in its case: panelled, plank (ledged and braced) or glazed, a fanlight over it as a knob, a stone surround and a step, a handle and hinges. Stands on y = 0, centred on x = 0, the wall at z = 0.',
    schema: { width: num(1, 'door width', 0.5, 2.6, 'm'), height: num(2.1, 'door height', 1.5, 3.5, 'm'), style: enumOf('panelled', ['panelled', 'plank', 'glazed'], 'panelled, plank (vertical boards with ledges), glazed (glass over panels)'),
      frame: num(0.08, 'width of the case', 0.03, 0.2, 'm'), leaf: num(0.045, 'thickness of the leaf', 0.025, 0.1, 'm'), fanlight: num(0, 'a fanlight over the door, its height (0: none)', 0, 0.8, 'm'), arch: int(0, 'a round head (0 or 1)', 0, 1), voussoirs: int(0, 'the surround of the arch as a ring of wedge bricks or stones with a keystone (0 or 1)', 0, 1),
      surround: num(0.1, 'stone surround (0: none)', 0, 0.4, 'm'), step: num(0.12, 'height of a step in front (0: none)', 0, 0.35, 'm'), handle: int(1, 'a handle (0 or 1)', 0, 1), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), w = V(1, P.width), h = V(2, P.height), f = V(3, P.frame), t = P.leaf, F = x.as('frame'), Bd = x.as('body'), G = x.as('glass'), M = x.as('metal'), s = P.surround, st = P.step, arch = P.arch === 1, r = w / 2, hs = arch ? h - r : h;
      if (x.card) { card(b, w + 2 * s, h + s + P.fanlight, 0.03, Bd, 'body'); card(b, w, h, 0.05, x, 'frame'); return; }
      const zc = 0.02;
      if (s > 0.005) {
        if (arch) { cube(b, [-w / 2 - s, 0, 0], [-w / 2, hs, 0.05], Bd, 'R'); cube(b, [w / 2, 0, 0], [w / 2 + s, hs, 0.05], Bd, 'L'); if (P.voussoirs) voussoirs(b, r, r + s * 1.5, hs, 0.05, Bd, V); else b.tube({ pts: arc(0, hs, r + s / 2, 0, Math.PI, Math.max(6, Math.round(14 * x.q))), r: s * 0.55, sides: x.sides(6), part: Bd.label, crease: 0.9 }); }
        else { cube(b, [-w / 2 - s, 0, 0], [-w / 2, h + P.fanlight + s, 0.05], Bd, 'R'); cube(b, [w / 2, 0, 0], [w / 2 + s, h + P.fanlight + s, 0.05], Bd, 'L'); cube(b, [-w / 2, h + P.fanlight, 0], [w / 2, h + P.fanlight + s, 0.05], Bd, 'D'); }
      }
      if (st > 0.01) { cube(b, [-w / 2 - s - 0.1, 0, 0], [w / 2 + s + 0.1, st, 0.34 + st], Bd, 'K'); if (x.q > 0.5) cube(b, [-w / 2 - s - 0.2, 0, 0.34 + st], [w / 2 + s + 0.2, st * 0.5, 0.64 + st], Bd, 'K'); }
      // the case, the leaf (a swing of a few degrees when decayed), the lock side's hinges
      const hang = W.D > 0.6 ? (V.h(5) - 0.5) * 0.08 * W.D : 0;
      if (arch) { cube(b, [-w / 2, 0, zc], [-w / 2 + f, hs, zc + 0.09], F, 'R'); cube(b, [w / 2 - f, 0, zc], [w / 2, hs, zc + 0.09], F, 'L'); b.tube({ pts: arc(0, hs, r - f / 2, 0, Math.PI, Math.max(6, Math.round(14 * x.q))), r: f * 0.55, sides: x.sides(6), part: F.label, crease: 0.9 }); }
      else { cube(b, [-w / 2, 0, zc], [-w / 2 + f, h, zc + 0.09], F, 'R'); cube(b, [w / 2 - f, 0, zc], [w / 2, h, zc + 0.09], F, 'L'); cube(b, [-w / 2 + f, h - f, zc], [w / 2 - f, h, zc + 0.09], F, 'U'); }
      if (P.fanlight > 0.05 && !arch) { const fy = h; cube(b, [-w / 2, fy, zc], [w / 2, fy + f * 0.7, zc + 0.09], F, 'RL'); cube(b, [-w / 2, fy + P.fanlight - f * 0.7, zc], [w / 2, fy + P.fanlight, zc + 0.09], F, 'RL'); cube(b, [-w / 2 + f, fy + f * 0.7, zc + 0.03], [w / 2 - f, fy + P.fanlight - f * 0.7, zc + 0.036], G, 'KDLRU'); if (x.q > 0.5) for (let k = 1; k < 5; k++) cube(b, [-w / 2 + f + ((w - 2 * f) * k) / 5 - 0.007, fy + f * 0.7, zc + 0.03], [-w / 2 + f + ((w - 2 * f) * k) / 5 + 0.007, fy + P.fanlight - f * 0.7, zc + 0.05], F, 'D'); }
      const lw = w - 2 * f, lz = zc + 0.02, lt = t;
      b.push(T.chain(T.move(-lw / 2, 0, 0), T.rotY(hang), T.move(lw / 2, 0, 0)));
      if (arch) { b.push(T.move(0, 0, lz)); b.extrude({ poly: archPoly(lw, h - f, 8), depth: lt, part: F.label }); b.pop(); }
      else cube(b, [-lw / 2, 0.015, lz], [lw / 2, h - f - 0.004, lz + lt], F, 'KD');
      const yb = 0.12, yt = (arch ? hs : h - f) - 0.1;
      if (P.style === 'panelled') {
        const cols = w > 1.45 ? 2 : 1, rows = h > 2.3 ? 3 : 2, gx = lw / cols;
        for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) { const x0 = -lw / 2 + gx * c + 0.1, x1 = -lw / 2 + gx * (c + 1) - 0.1, hh = (yt - yb) / rows, y0p = yb + hh * rr + 0.05, y1p = yb + hh * (rr + 1) - 0.05; if (rr === rows - 1 && arch) continue; cube(b, [x0, y0p, lz + lt], [x1, y1p, lz + lt + 0.016], F, 'KD'); }
      } else if (P.style === 'plank') {
        const n = Math.max(4, Math.round((lw / 0.12) * Math.min(1, x.q + 0.4)));
        for (let k = 0; k < n; k++) { const x0 = -lw / 2 + (lw * k) / n + 0.002, x1 = -lw / 2 + (lw * (k + 1)) / n - 0.002, dz = (V.h(50 + k) - 0.5) * 0.012; cube(b, [x0, 0.015, lz + lt + dz], [x1, (arch ? hs : h - f) - 0.02, lz + lt + 0.012 + dz], F, 'KDUL'); }
        for (const yy of [h * 0.18, h * 0.5, h * 0.8]) if (yy < yt + 0.1) cube(b, [-lw / 2 + 0.01, yy - 0.05, lz + lt + 0.022], [lw / 2 - 0.01, yy + 0.05, lz + lt + 0.04], F, 'KD');
        if (x.q > 0.5) slat(b, [-lw / 2 + 0.05, h * 0.18, lz + lt + 0.04], [lw / 2 - 0.05, Math.min(h * 0.8, yt), lz + lt + 0.04], 0.09, 0.016, F);
      } else {
        const y2 = h * 0.5; cube(b, [-lw / 2 + 0.1, 0.12, lz + lt], [lw / 2 - 0.1, y2 - 0.04, lz + lt + 0.016], F, 'KD');
        cube(b, [-lw / 2 + 0.1, y2 + 0.08, lz + lt * 0.4], [lw / 2 - 0.1, yt, lz + lt * 0.4 + 0.006], G, 'KDLRU');
        for (let k = 1; k < 3; k++) cube(b, [-lw / 2 + 0.1 + ((lw - 0.2) * k) / 3 - 0.01, y2 + 0.08, lz + lt * 0.3], [-lw / 2 + 0.1 + ((lw - 0.2) * k) / 3 + 0.01, yt, lz + lt + 0.012], F, 'D');
      }
      if (P.handle) { const hx = lw / 2 - 0.1, hy = Math.min(1.05, h * 0.5), hz = lz + lt + 0.02; cube(b, [hx - 0.025, hy - 0.09, hz], [hx + 0.025, hy + 0.09, hz + 0.008], M, 'KD'); rod(b, [hx, hy, hz + 0.008], [hx, hy, hz + 0.07], 0.012, M, 5); rod(b, [hx - 0.07, hy, hz + 0.07], [hx + 0.01, hy, hz + 0.07], 0.011, M, 5); }
      if (x.hero) for (const yy of [0.25, h * 0.5, h - 0.3]) cube(b, [-lw / 2 - 0.004, yy - 0.06, lz + lt - 0.005], [-lw / 2 + 0.09, yy + 0.06, lz + lt + 0.01], M, 'KD');
      b.pop();
      if (W.S > 0.05) streak(b, [(V.h(12) - 0.5) * w, st > 0.01 ? st * 0.5 : 0, 0.002 + (st > 0.01 ? 0.64 : 0)], 0.1, 0.1 + W.S * 0.4, x, [0, 0, 1], 0.5);
    },
  },
  shutter: {
    label: 'Shutter', ownWear: true, tags: ['shutter', 'shutters', 'louvred shutter', 'louvre', 'jalousie', 'plank shutter', 'window shutter', 'blind', 'building', 'facade', 'house', 'mediterranean'],
    desc: 'A window shutter, or a pair of them: louvred, plank (ledged) or panelled; hung closed or swung open on its hinges by a knob; neglected ones hang askew with slats gone. Stands on y = 0, a pair centred on x = 0, the wall at z = 0.',
    schema: { width: num(0.42, 'width of one leaf', 0.15, 1.2, 'm'), height: num(1.3, 'height', 0.3, 3, 'm'), style: enumOf('louvred', ['louvred', 'plank', 'panelled'], 'louvred (slats in a frame), plank (boards with ledges), panelled'),
      pair: int(2, 'one leaf or a pair, either side of the window (1 or 2)', 1, 2), gap: num(0.9, 'between the two leaves of a pair (the window width)', 0, 3, 'm'), open: num(0, 'how far the leaves are swung open on their hinges', 0, 120, 'deg'),
      thick: num(0.035, 'thickness of a leaf', 0.02, 0.08, 'm'), side: enumOf('left', ['left', 'right'], 'the hinge side of a single leaf'), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), w = V(1, P.width), h = V(2, P.height), th = P.thick, F = x.as('frame'), M = x.as('metal'), n = P.pair === 2 ? 2 : 1;
      if (x.card) { for (let k = 0; k < n; k++) { const cx = n === 2 ? (k ? 1 : -1) * (P.gap / 2 + w / 2) : 0; b.push(T.move(cx, 0, 0)); card(b, w, h, th, F); b.pop(); } return; }
      const leaf = (k) => {                                                                                          // one leaf, its centre on x = 0, standing on y = 0
        const st = 0.045, rail = 0.07, z0 = 0.018, gone = (j) => V.h(300 + k * 40 + j) < W.D * 0.35;
        cube(b, [-w / 2, 0, z0], [-w / 2 + st, h, z0 + th], F, 'R'); cube(b, [w / 2 - st, 0, z0], [w / 2, h, z0 + th], F, 'L'); cube(b, [-w / 2 + st, 0, z0], [w / 2 - st, rail, z0 + th], F, 'D'); cube(b, [-w / 2 + st, h - rail, z0], [w / 2 - st, h, z0 + th], F, 'U');
        if (P.style === 'louvred') {
          const ns = Math.max(3, Math.round((h - 2 * rail) / (x.hero ? 0.05 : 0.085))), y0 = rail, y1 = h - rail, dy = (y1 - y0) / ns;
          for (let j = 0; j < ns; j++) { if (gone(j)) continue; const yy = y0 + dy * (j + 0.5); b.push(T.chain(T.move(0, yy, z0 + th * 0.5), T.rotX(-0.62))); cube(b, [-w / 2 + st, -dy * 0.62, -th * 0.18], [w / 2 - st, dy * 0.62, th * 0.18], F, 'KLR'); b.pop(); }
          if (x.q > 0.5) cube(b, [-0.006, rail, z0 + th * 0.2], [0.006, h - rail, z0 + th * 0.55], F, 'RLKU');
        } else if (P.style === 'plank') {
          const np = Math.max(2, Math.round((w - 2 * st) / (0.1 * Math.min(1.2, x.q + 0.3))));
          for (let j = 0; j < np; j++) { if (gone(j + 20)) continue; const xa = -w / 2 + st + ((w - 2 * st) * j) / np, xb = -w / 2 + st + ((w - 2 * st) * (j + 1)) / np; cube(b, [xa + 0.002, rail, z0 + th * 0.2 + (V.h(60 + j) - 0.5) * 0.006], [xb - 0.002, h - rail, z0 + th * 0.9], F, 'KDULR'); }
          for (const yy of [h * 0.2, h * 0.78]) cube(b, [-w / 2 + st, yy - 0.04, z0 + th * 0.9], [w / 2 - st, yy + 0.04, z0 + th * 1.5], F, 'KDLR');
          if (x.q > 0.5) slat(b, [-w / 2 + st + 0.02, h * 0.2, z0 + th * 1.5], [w / 2 - st - 0.02, h * 0.78, z0 + th * 1.5], 0.07, 0.014, F);
        } else {
          const mid = h * 0.5; for (const [ya, yb] of [[rail, mid - 0.03], [mid + 0.03, h - rail]]) { cube(b, [-w / 2 + st + 0.04, ya + 0.04, z0 + th], [w / 2 - st - 0.04, yb - 0.04, z0 + th + 0.014], F, 'KDLR'); }
          cube(b, [-w / 2 + st, mid - 0.03, z0], [w / 2 - st, mid + 0.03, z0 + th], F, 'KDLR');
        }
        if (x.hero) for (const yy of [0.18, h - 0.18]) cube(b, [-w / 2 - 0.01, yy - 0.025, z0 + th], [-w / 2 + 0.18, yy + 0.025, z0 + th + 0.006], M, 'KD');   // strap hinges
      };
      for (let k = 0; k < n; k++) {
        const sgn = n === 2 ? (k ? 1 : -1) : P.side === 'left' ? -1 : 1, cx = n === 2 ? sgn * (P.gap / 2 + w / 2) : 0, hinge = cx + sgn * (w / 2);                      // the hinge is the outer edge
        const ang = Math.max(0, P.open + (W.D > 0.5 ? (V.h(70 + k) - 0.5) * 30 * W.D : 0)) * D2R, tilt = W.D > 0.55 ? (V.h(80 + k) - 0.3) * 0.16 * W.D : 0;      // a neglected leaf hangs from its top hinge and drops at the free edge
        b.push(T.chain(T.move(hinge, 0, 0), T.rotY(sgn * ang), T.move(-hinge, 0, 0), T.move(hinge, h * 0.8, 0), T.rotZ(tilt * sgn), T.move(-hinge, -h * 0.8, 0), T.move(cx, 0, 0))); leaf(k); b.pop();
      }
      if (W.S > 0.1) streak(b, [0, -0.01, 0.002], w * 0.6, 0.15 + W.S * 0.5, x);
    },
  },
  drainpipe: {
    label: 'Drainpipe', ownWear: true, tags: ['drainpipe', 'downpipe', 'rainwater pipe', 'down pipe', 'gutter', 'guttering', 'rainwater head', 'hopper', 'eaves', 'roof drainage', 'building', 'facade', 'house'],
    desc: 'A rainwater pipe from the eaves to the ground with a swan-neck jog under the roof, clips to the wall, a shoe at the foot, and a half-round gutter along the eave that feeds it (a rainwater head as a knob). Wall at z = 0, the gutter at the top y = height.',
    schema: { height: num(6, 'height of the gutter above the ground', 1.5, 40, 'm'), radius: num(0.045, 'pipe radius', 0.02, 0.12, 'm'), section: enumOf('round', ['round', 'square'], 'round or square pipe'), offset: num(0.045, 'gap between pipe and wall', 0.02, 0.12, 'm'),
      clipEvery: num(1.5, 'a clip every so many metres', 0.6, 4, 'm'), gutter: num(2.5, 'length of gutter running along the eave (0: none)', 0, 12, 'm'), gutterSide: enumOf('right', ['right', 'left', 'both'], 'which way the gutter runs from the pipe'),
      gutterRadius: num(0.06, 'gutter radius', 0.03, 0.15, 'm'), eave: num(0.22, 'how far the eave overhangs the wall (the pipe jogs back under it)', 0, 0.8, 'm'), hopper: int(0, 'a rainwater head where the gutter meets the pipe (0 or 1)', 0, 1), shoe: int(1, 'a kicked shoe at the foot (0 or 1)', 0, 1), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), H = V(1, P.height), r = V(2, P.radius), off = P.offset, M = x.as('metal'), sq = P.section === 'square', eave = P.eave, gr = P.gutterRadius, zp = off + r, gz = Math.max(eave, 0.04) + gr * 0.5;
      const gsides = P.gutterSide === 'both' ? [-1, 1] : P.gutterSide === 'left' ? [-1] : [1];
      if (x.card) { card(b, r * 2.4, H, zp + r, M, 'metal'); if (P.gutter > 0) for (const sd of gsides) cube(b, [Math.min(0, sd * P.gutter), H - gr * 1.6, 0], [Math.max(0, sd * P.gutter), H, gz + gr], M, 'K'); return; }
      const run = [[0, H - gr, gz], [0, H - gr - 0.25, gz], [0, H - gr - 0.25 - Math.max(0.14, Math.abs(gz - zp) * 1.6), zp]];       // the swan neck: down from the gutter outlet, then back to the wall
      run.push([0, P.shoe ? 0.5 : 0.1, zp]); if (P.shoe) { run.push([0, 0.28, zp + 0.02]); run.push([0, 0.1, zp + 0.12 + r]); } else run.push([0, 0.03, zp]);
      if (sq) for (let i = 0; i < run.length - 1; i++) slat(b, run[i], run[i + 1], r * 1.9, r * 1.9, M);
      else b.tube({ pts: run, r, sides: x.sides(10), sub: x.q > 0.5 ? 3 : 2, caps: true, part: M.label, crease: 0.6 });
      // clips: a collar and a stem to the wall every clipEvery along the straight run; some are gone when decayed
      const yv1 = run[2][1] - 0.2, yv0 = run[3][1] - 0.05, ncl = Math.max(1, Math.floor((yv1 - yv0) / P.clipEvery) + 1);
      for (let k = 0; k < ncl; k++) { const yy = ncl === 1 ? (yv0 + yv1) / 2 : yv1 - ((yv1 - yv0) * k) / (ncl - 1) + (V.h(40 + k) - 0.5) * 0.1; if (V.h(140 + k) < W.D * 0.4) continue; cube(b, [-r * 1.3, yy - 0.015, zp - r * 1.3], [r * 1.3, yy + 0.015, zp + r * 1.3], M, 'KD'); cube(b, [-0.008, yy - 0.012, 0], [0.008, yy + 0.012, zp - r], M, 'KLRDU'); }
      // the gutter: a half-round trough along the eave, open on top, with end caps and hangers
      if (P.gutter > 0.05) {
        const nj = Math.max(4, Math.round(8 * x.q));
        for (const sd of gsides) {
          const x1 = sd * P.gutter, sag = (V.h(9) - 0.5) * 0.03 * (1 + W.D * 3), yg = (xx) => H - gr * 0.2 - (sag * Math.abs(xx)) / Math.max(P.gutter, 0.5);
          for (const k of [1, 0.9]) b.grid(nj, 5, (i, j) => { const a = Math.PI * (i / (nj - 1)), xx = x1 * (j / 4); return [xx, yg(xx) - gr * k * Math.sin(a), gz + gr * k * Math.cos(a)]; }, { part: M.label, flip: k < 1, out: [x1 / 2, yg(x1 / 2) - gr * 0.2, gz], crease: 0.9 });
          b.grid(2, nj, (i, j) => { const a = Math.PI * (j / (nj - 1)); return i === 0 ? [x1, yg(x1) - gr * 0.3, gz] : [x1, yg(x1) - gr * Math.sin(a), gz + gr * Math.cos(a)]; }, { part: M.label, out: [x1 - sd * 5, yg(x1) - gr * 0.3, gz], crease: 0.9 });
          if (x.q > 0.5) for (const e of [0.3, 0.7]) rod(b, [x1 * e, yg(x1 * e) - gr, gz], [x1 * e, yg(x1 * e) - gr - 0.03, 0.0], 0.012, M, 4);
        }
      }
      if (P.hopper) { cubeC(b, [0, H - 0.12, gz], [0.26, 0.28, 0.2], M, 'K'); if (x.q > 0.5) cubeC(b, [0, H + 0.03, gz], [0.31, 0.04, 0.25], M, 'K'); }
      // run-off: a damp stain on the wall behind the pipe and under the gutter, longer as it gets older and wetter
      if (W.S > 0.04) { streak(b, [0, H - 0.1, 0.002], r * 4 + 0.05, Math.min(H - 0.3, 0.6 + W.S * H * 0.7), x, [0, 0, 1], 0.6); if (P.gutter > 0.1) for (const k of [0.35, 0.7]) streak(b, [gsides[0] * P.gutter * k, H - 0.12, 0.002], 0.09, 0.15 + W.S * 0.6 * V.h(60 + k * 10), x); }
    },
  },
  acUnit: {
    label: 'Air-conditioner', ownWear: true, tags: ['air conditioner', 'air-conditioner', 'ac unit', 'aircon', 'air conditioning', 'condenser', 'split unit', 'window unit', 'hvac', 'heat pump', 'building', 'facade', 'house', 'roof'],
    desc: 'An air-conditioning unit: an outdoor wall box on brackets with a fan grille and refrigerant lines, a window unit with louvres, or an indoor split unit; condensate rust and drip streaks under it as it ages. Wall at z = 0, the unit\'s bottom on y = 0.',
    schema: { style: enumOf('wall', ['wall', 'window', 'split'], 'wall box (outdoor unit on brackets), window unit, split (indoor wall unit)'), width: num(0.85, 'width', 0.4, 1.6, 'm'), height: num(0.6, 'height', 0.18, 1.1, 'm'), depth: num(0.32, 'depth', 0.15, 0.6, 'm'),
      grille: int(1, 'draw the fan grille (0 or 1)', 0, 1), pipes: int(1, 'refrigerant lines to the wall (0 or 1)', 0, 1), bracket: num(0.07, 'standoff from the wall on its brackets (0: flush)', 0, 0.2, 'm'), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), w = V(1, P.width), h = V(2, P.height), d = V(3, P.depth), Bd = x.as('body'), M = x.as('metal'), st = P.style, bz = st === 'wall' ? P.bracket : 0;
      if (x.card) { card(b, w, h, d + bz, Bd, 'body'); return; }
      const tilt = W.D > 0.5 ? (V.h(4) - 0.5) * 0.1 * W.D : 0;
      if (st === 'wall') {
        b.push(T.chain(T.move(0, h / 2, bz + d / 2), T.rotZ(tilt), T.move(0, -h / 2, -(bz + d / 2)))); cube(b, [-w / 2, 0, bz], [w / 2, h, bz + d], Bd, 'K');
        if (P.grille) {
          const gr = Math.min(h * 0.42, w * 0.3), cx = w * 0.12, cy = h / 2, n = Math.max(2, Math.round(3 * x.q)), z = bz + d + 0.004;
          for (let k = 1; k <= n; k++) b.tube({ pts: arc(cx, cy, (gr * k) / n, 0, Math.PI * 2, Math.max(8, Math.round(16 * x.q)), z), r: 0.004, sides: x.sides(4), part: M.label });
          for (let k = 0; k < 4; k++) { const a = (Math.PI / 2) * k + 0.3; rod(b, [cx, cy, z], [cx + gr * Math.cos(a), cy + gr * Math.sin(a), z], 0.004, M, 3); }
          if (x.q > 0.5) { b.push(T.move(cx, cy, z)); b.revolve({ prof: [[0, 0], [0.004, 0.04], [0.02, 0]], seg: x.sides(8), axis: 'z', part: M.label }); b.pop(); }
        }
        if (x.q > 0.5) for (let k = 0; k < 6; k++) cube(b, [w / 2 - 0.19, 0.06 + k * ((h - 0.12) / 6), bz + d + 0.001], [w / 2 - 0.03, 0.06 + k * ((h - 0.12) / 6) + 0.008, bz + d + 0.006], M, 'KDU');
        b.pop();
        if (bz > 0.01) for (const sx of [-1, 1]) { cube(b, [sx * w * 0.32 - 0.02, -0.04, 0], [sx * w * 0.32 + 0.02, 0, bz + d * 0.7], M, 'K'); slat(b, [sx * w * 0.32, -0.04, bz + d * 0.55], [sx * w * 0.32, -0.19, 0.0], 0.04, 0.012, M); }
        if (P.pipes) { rod(b, [-w / 2 + 0.07, 0.07, bz], [-w / 2 + 0.07, 0.07, 0], 0.016, M, 5); rod(b, [-w / 2 + 0.07, 0.12, bz + d * 0.1], [-w / 2 - 0.2, 0.12, 0.0], 0.012, M, 4); rod(b, [-w / 2 + 0.11, 0.0, bz + 0.02], [-w / 2 + 0.11, -0.3, 0.02], 0.009, M, 4); }
      } else if (st === 'window') {
        cube(b, [-w / 2, 0, 0], [w / 2, h, d], Bd, 'K'); cube(b, [-w / 2 - 0.12, h * 0.1, 0], [-w / 2, h * 0.9, d * 0.5], Bd, 'R'); cube(b, [w / 2, h * 0.1, 0], [w / 2 + 0.12, h * 0.9, d * 0.5], Bd, 'L');
        const n = Math.max(3, Math.round(7 * x.q)); for (let k = 0; k < n; k++) cube(b, [-w / 2 + 0.05, h * 0.12 + ((h * 0.55) * k) / n, d], [w / 2 - 0.05, h * 0.12 + ((h * 0.55) * k) / n + 0.012, d + 0.025], M, 'KDLR');
        cube(b, [-w / 2 + 0.05, h * 0.74, d], [w / 2 - 0.05, h * 0.92, d + 0.012], M, 'KDLR'); if (x.hero) for (const sx of [-1, 1]) b.blob({ c: [sx * w * 0.3, h * 0.83, d + 0.02], r: [0.02, 0.02, 0.012], seg: 5, part: M.label });
        cube(b, [-w / 2 - 0.03, -0.045, 0], [w / 2 + 0.03, 0, d + 0.06], M, 'K');
      } else {
        const sh = Math.min(h, 0.32), sd = Math.min(d, 0.22);
        b.box({ s: [w, sh, sd], c: [0, sh / 2, sd / 2], round: Math.min(0.05, sh * 0.3), seg: 2, part: Bd.label });
        cube(b, [-w / 2 + 0.03, 0.02, sd - 0.01], [w / 2 - 0.03, 0.045, sd + 0.04], M, 'KLR'); if (x.q > 0.5) b.blob({ c: [w / 2 - 0.07, sh * 0.62, sd + 0.002], r: [0.008, 0.008, 0.004], seg: 5, part: M.label });
        if (P.pipes) { rod(b, [w / 2 - 0.06, sh * 0.3, 0.01], [w / 2 + 0.2, sh * 0.3, 0.01], 0.012, M, 4); rod(b, [w / 2 - 0.1, 0, 0.03], [w / 2 - 0.1, -0.5, 0.03], 0.008, M, 4); }
      }
      // condensate: a drip streak and rust where the brackets bleed, longer the wetter and older it is
      if (W.S > 0.04) { streak(b, [(V.h(8) - 0.5) * w * 0.5, -0.02, 0.002], 0.09, 0.2 + W.S * 0.9, x); if (st === 'wall' && bz > 0.01 && W.A > 0.3) for (const sx of [-1, 1]) streak(b, [sx * w * 0.32, -0.18, 0.002], 0.05, 0.1 + W.A * W.S * 0.7, x); }
    },
  },
  awning: {
    label: 'Awning', ownWear: true, tags: ['awning', 'canopy', 'shade', 'sun blind', 'sunshade', 'shop awning', 'striped awning', 'canvas', 'fabric', 'marquee', 'shopfront', 'building', 'facade', 'cafe', 'shop'],
    desc: 'A fabric awning over a window or a shop: sloped with a valance and ribs (striped as a knob), a rolled-up one in its housing, or a fixed canopy. It sags and loses its colour as it ages. The wall at z = 0, the top edge fixed at y = 0, hanging down.',
    schema: { width: num(2.4, 'width', 0.5, 8, 'm'), projection: num(1.1, 'how far it reaches from the wall', 0.3, 3, 'm'), drop: num(0.55, 'how far the front edge hangs below the wall fixing', 0.05, 1.5, 'm'), valance: num(0.22, 'the hanging valance at the front', 0, 0.5, 'm'),
      style: enumOf('sloped', ['sloped', 'rolled', 'canopy'], 'sloped fabric on ribs, rolled up in its housing, or a fixed canopy'), stripes: int(0, 'alternate stripes of the second colour (0 or 1)', 0, 1), scallop: int(0, 'a scalloped valance edge (0 or 1)', 0, 1), ribs: int(4, 'ribs under the fabric', 2, 8), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), w = V(1, P.width), pr = V(2, P.projection), dr = V(3, P.drop), va = P.valance, A1 = x.as('accent'), A2 = x.as('accent2'), M = x.as('metal'), sag = W.D * 0.18 + W.A * W.N * 0.06;
      if (x.card) { card(b, w, dr + va, 0.02, A1, 'accent', -dr - va); return; }
      if (P.style === 'rolled') {
        cube(b, [-w / 2, -0.08, 0], [w / 2, 0.03, 0.14], M, 'K'); b.tube({ pts: [[-w / 2 + 0.01, -0.17, 0.16], [0, -0.17, 0.16], [w / 2 - 0.01, -0.17, 0.16]], r: 0.09, sides: x.sides(10), caps: true, part: A1.label });
        if (x.q > 0.5) { for (const sx of [-1, 1]) cube(b, [sx * w / 2 - 0.02, -0.3, 0], [sx * w / 2 + 0.02, -0.08, 0.02], M, 'K'); cube(b, [-w / 2, -0.28, 0.1], [w / 2, -0.25, 0.24], A2, 'K'); } return;      // the roll hangs out of its housing, a strap bar under it
      }
      const ns = P.stripes ? Math.max(4, Math.round((w / 0.25) * Math.min(1, x.q + 0.3))) : 1, nrow = Math.max(3, Math.round(5 * x.q));
      const surf = (u, j) => [-w / 2 + w * u, -dr * j - sag * 4 * j * (1 - j) * 0.5, pr * j];       // u across the fabric, j from the wall (0) to the front edge (1)
      const dep = (u) => (P.scallop ? va * (0.7 + 0.3 * Math.abs(Math.sin(Math.PI * u * (w / 0.28)))) : va);
      for (let k = 0; k < ns; k++) {
        const u0 = k / ns, u1 = (k + 1) / ns, Fx = k % 2 ? A2 : A1;
        for (const flip of [false, true]) b.grid(nrow, 2, (i, jj) => surf(jj ? u1 : u0, i / (nrow - 1)), { part: Fx.label, flip, out: null, crease: 0.9 });
        if (va > 0.02) {
          const nv = P.scallop ? Math.max(2, Math.round(4 * Math.min(1, x.q + 0.3))) : 1;
          for (let s = 0; s < nv; s++) {
            const ua = u0 + (u1 - u0) * (s / nv), ub = u0 + (u1 - u0) * ((s + 1) / nv), A = surf(ua, 1), C = surf(ub, 1), ea = dep(ua), eb = dep(ub);
            for (const flip of [false, true]) b.grid(2, 2, (i, j) => { const p = j ? C : A; return [p[0], p[1] - (i ? (j ? eb : ea) : 0), p[2]]; }, { part: Fx.label, flip, out: null });
          }
        }
      }
      // the frame under it: ribs from the wall to the front, a front bar, a back bar
      const nr = P.ribs; for (let k = 0; k < nr; k++) { const c = surf(k / (nr - 1), 1); rod(b, [c[0], -0.01, 0], [c[0], c[1] - 0.015, c[2]], 0.009, M, 4); }
      rod(b, [-w / 2, -dr - 0.015, pr], [w / 2, -dr - 0.015, pr], 0.011, M, 5); rod(b, [-w / 2, 0, 0.01], [w / 2, 0, 0.01], 0.013, M, 5);
      if (P.style === 'canopy') { for (const sx of [-1, 1]) rod(b, [sx * (w / 2 - 0.05), -dr - 0.015, pr], [sx * (w / 2 - 0.05), -dr - 0.6, 0.0], 0.008, M, 4); cube(b, [-w / 2, -dr - 0.1, pr - 0.02], [w / 2, -dr + 0.01, pr + 0.02], x.as('frame'), ''); }     // a fixed canopy: tie rods back to the wall and a deep fascia on its front edge
      if (W.S > 0.1) streak(b, [(V.h(3) - 0.5) * w * 0.7, 0, 0.002], 0.07, 0.3 + W.S * 0.5, x);
    },
  },
  sign: {
    label: 'Sign', ownWear: true, tags: ['sign', 'signboard', 'blade sign', 'hanging sign', 'shop sign', 'fascia', 'lightbox', 'plaque', 'number plate', 'bracket', 'wrought iron', 'shopfront', 'building', 'facade', 'pub', 'shop'],
    desc: 'A sign: a blade sign hung from a wrought-iron scroll bracket, a flat fascia board over a shopfront, a projecting lightbox, or a small number plate. It tilts and hangs on one chain when neglected. The wall at z = 0.',
    schema: { style: enumOf('blade', ['blade', 'fascia', 'lightbox', 'plate'], 'blade (a hanging board on a bracket), fascia (a flat board over a shopfront), lightbox (projecting, glowing), plate (a small plaque)'), width: num(0.6, 'width of the board', 0.12, 4, 'm'), height: num(0.45, 'height of the board', 0.1, 1.5, 'm'),
      thick: num(0.04, 'thickness of the board', 0.015, 0.2, 'm'), bracket: num(0.7, 'reach of a blade sign\'s bracket from the wall', 0.2, 1.5, 'm'), hang: num(0.12, 'chain length between bracket and board', 0, 0.5, 'm'), border: num(0.03, 'width of the painted border', 0, 0.12, 'm'), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), w = V(1, P.width), h = V(2, P.height), t = P.thick, Fc = x.as('accent'), Fr = x.as('frame'), M = x.as('metal'), bd = P.border, tilt = W.D > 0.4 ? (V.h(6) - 0.5) * 0.4 * W.D : 0;
      if (x.card) { card(b, w, h, t + 0.01, Fc, 'accent', P.style === 'blade' ? -h - P.hang : 0); return; }
      const face = (cx, cy, z0, both) => {           // a board: its frame colour all round, the accent face on the front (and the back for a blade sign)
        cube(b, [cx - w / 2, cy - h / 2, z0], [cx + w / 2, cy + h / 2, z0 + t], Fr, 'K');
        const i0 = bd > 0.004 ? bd : 0; cube(b, [cx - w / 2 + i0, cy - h / 2 + i0, z0 + t], [cx + w / 2 - i0, cy + h / 2 - i0, z0 + t + 0.006], Fc, 'KDULR');
        if (both) cube(b, [cx - w / 2 + i0, cy - h / 2 + i0, z0 - 0.006], [cx + w / 2 - i0, cy + h / 2 - i0, z0], Fc, 'FDULR');
      };
      if (P.style === 'blade') {
        const L = P.bracket;
        cube(b, [-0.04, -0.22, 0], [0.04, 0.12, 0.02], M, 'K'); rod(b, [0, 0, 0.02], [0, 0, L], 0.012, M, 5);
        if (x.q > 0.5) { b.tube({ pts: [[0, -0.2, 0.02], [0, -0.13, L * 0.3], [0, -0.05, L * 0.62], [0, 0, L * 0.92]], r: 0.008, sides: x.sides(4), part: M.label }); b.blob({ c: [0, 0.0, L + 0.012], r: [0.022, 0.022, 0.022], seg: x.sides(6), part: M.label }); }
        b.push(T.chain(T.move(0, 0, L * 0.5), T.rotX(tilt), T.move(0, 0, -L * 0.5)));
        for (const zz of [L * 0.5 - w * 0.4, L * 0.5 + w * 0.4]) { if (W.D > 0.7 && zz < L * 0.5) continue; rod(b, [0, 0, zz], [0, -P.hang, zz], 0.004, M, 3); }
        b.push(T.chain(T.move(0, -P.hang - h / 2, L * 0.5), T.rotY(HALF_PI))); face(0, 0, -t / 2, true); b.pop(); b.pop();
      } else if (P.style === 'fascia') {
        cube(b, [-w / 2 - 0.03, 0, 0], [w / 2 + 0.03, h, 0.02], Fr, 'K'); face(0, h / 2, 0.02, false);
        if (x.hero) for (const sx of [-1, 1]) cube(b, [sx * w / 2 - 0.03, h * 0.5 - 0.04, 0.02 + t], [sx * w / 2 + 0.03, h * 0.5 + 0.04, 0.02 + t + 0.01], M, 'K');
      } else if (P.style === 'lightbox') {
        const dd = Math.max(t, 0.16); cube(b, [-w / 2, 0, 0], [w / 2, h, dd], Fr, 'K'); cube(b, [-w / 2 + bd, bd, dd], [w / 2 - bd, h - bd, dd + 0.008], Fc, 'KDULR'); rod(b, [0, h, 0.01], [0, h + 0.18, 0.01], 0.008, M, 4);
      } else {
        b.push(T.rotZ(tilt)); cube(b, [-w / 2, 0, 0], [w / 2, h, 0.018], Fr, 'K'); cube(b, [-w / 2 + bd, bd, 0.018], [w / 2 - bd, h - bd, 0.024], Fc, 'KDULR');
        if (x.q > 0.5) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.blob({ c: [sx * (w / 2 - bd * 0.7), h / 2 + sy * (h / 2 - bd * 0.7), 0.026], r: [0.006, 0.006, 0.004], seg: 5, part: M.label }); b.pop();
      }
      if (W.S > 0.1 && P.style !== 'blade') streak(b, [(V.h(5) - 0.5) * w * 0.8, 0, 0.002], 0.06, 0.15 + W.S * 0.5, x);
    },
  },
  // the Italian town's props: the wall lamp and the flower pot. C12: the lamp's arm is the blade sign's wrought bracket (one scroll for both), the pot a turned profile like the bollard's
  wallLamp: {
    label: 'Wall lamp', ownWear: true, tags: ['wall lamp', 'wall lantern', 'lantern', 'street lamp', 'lamp', 'bracket', 'wrought iron', 'scroll', 'italian', 'siena', 'old town', 'street light', 'building', 'facade'],
    desc: 'A street lantern on a curly wrought-iron bracket, fixed to the wall at first-floor height: a back plate, an arm with a C-scroll under it, a lantern of four glass panes under a pointed cap (or a globe) hanging from its end. It tilts and loses panes when neglected. The wall at z = 0, the bracket\'s arm at y = 0.',
    schema: { style: enumOf('lantern', ['lantern', 'globe'], 'lantern (four panes under a pointed cap) or globe (a round glass under a small shade)'), reach: num(0.6, 'reach of the bracket from the wall', 0.25, 1.2, 'm'),
      size: num(0.42, 'height of the lantern', 0.2, 0.8, 'm'), drop: num(0.08, 'hanger between the arm and the lantern', 0, 0.4, 'm'), scroll: int(1, 'the C-scroll and curl under the arm (0 or 1)', 0, 1), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), L = V(1, P.reach), s = V(2, P.size), M = x.as('metal'), G = x.as('glass'), tilt = W.D > 0.4 ? (V.h(6) - 0.5) * 0.35 * W.D : 0;
      if (x.card) { card(b, 0.08, s + 0.3, L, x, 'metal', -s - 0.2); return; }
      cube(b, [-0.05, -0.16, 0], [0.05, 0.08, 0.018], M, 'K'); rod(b, [0, 0, 0.018], [0, 0, L], 0.013, M, 5);
      if (P.scroll && x.q > 0.3) {
        b.tube({ pts: [[0, -0.14, 0.02], [0, -0.12, L * 0.22], [0, -0.06, L * 0.5], [0, -0.01, L * 0.78]], r: 0.007, sides: x.sides(4), part: M.label });
        if (x.q > 0.5) { const rr = Math.min(0.055, L * 0.1); b.tube({ pts: arc(0, 0, rr, -0.4, Math.PI * 1.7, 9).map((p) => [0, -0.07 + p[1], L * 0.3 + p[0]]), r: 0.006, sides: x.sides(4), part: M.label }); b.blob({ c: [0, 0, L + 0.016], r: [0.02, 0.02, 0.02], seg: x.sides(6), part: M.label }); }
      }
      const yh = -P.drop, z = L - 0.06; rod(b, [0, 0, z], [0, yh, z], 0.006, M, 4);
      b.push(T.chain(T.move(0, yh, z), T.rotX(tilt)));
      if (P.style === 'globe') {
        turn(b, [[0, -0.07], [s * 0.26, -0.07], [0.03, 0], [0, 0]], M, 10);
        b.blob({ c: [0, -s * 0.45, 0], r: [s * 0.3, s * 0.34, s * 0.3], seg: x.sides(10), part: G.label });
      } else {
        const w0 = s * 0.36, w1 = s * 0.26, hc = s * 0.24, hb = s * 0.62, y1 = -hc, y2 = y1 - hb;
        b.push(T.move(0, y1, 0)); b.revolve({ prof: [[0, w0 * 1.05], [hc * 0.25, w0 * 0.98], [hc, 0.012]], seg: 4, a0: Math.PI / 4, axis: 'y', part: M.label }); b.pop();      // the cap: a four-sided point
        b.push(T.move(0, y2, 0)); b.revolve({ prof: [[0, w1], [hb, w0 * 0.92]], seg: 4, a0: Math.PI / 4, axis: 'y', part: G.label }); b.pop();                                  // the panes, wider at the top
        b.push(T.move(0, y2 - s * 0.12, 0)); b.revolve({ prof: [[0, 0.01], [s * 0.12, w1 * 1.04]], seg: 4, a0: Math.PI / 4, axis: 'y', part: M.label }); b.pop();
        if (x.q > 0.5) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) rod(b, [sx * w1 * 0.71, y2, sz * w1 * 0.71], [sx * w0 * 0.66, y1, sz * w0 * 0.66], 0.005, M, 3);
      }
      b.pop();
      if (W.S > 0.12) streak(b, [0, -0.17, 0.002], 0.05, 0.12 + W.S * 0.5, x);
    },
  },
  pot: {
    label: 'Flower pot', ownWear: true, tags: ['flower pot', 'pot', 'planter', 'terracotta', 'geranium', 'geraniums', 'flowers', 'window box', 'trough', 'sill', 'doorstep', 'herbs', 'italian', 'mediterranean', 'building', 'facade'],
    desc: 'A terracotta pot (or a trough) of geraniums on a sill, a step or beside a door: a turned pot with a rolled rim, a cushion of leaves, flower heads on short stalks. Old pots go pale with lime and green at the foot; neglected ones hold a few dry leaves. Stands on y = 0 against the wall at z = 0.',
    schema: { style: enumOf('pot', ['pot', 'trough'], 'pot (round) or trough (a long box along the wall)'), radius: num(0.14, 'radius of the pot (a trough: half its depth)', 0.06, 0.4, 'm'), height: num(0.2, 'height of the pot', 0.08, 0.6, 'm'),
      width: num(0.7, 'length of a trough', 0.3, 1.6, 'm'), plant: enumOf('geranium', ['geranium', 'herb', 'none'], 'geranium (leaves and red flower heads), herb (a taller green tuft), none (an empty pot)'), bloom: num(0.65, 'how many flower heads', 0, 1), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), r = V(1, P.radius), h = V(2, P.height), Bd = x.as('body'), Lf = x.as('frame'), Fl = x.as('accent'), trough = P.style === 'trough', wd = trough ? V(3, P.width) : 2 * r;
      if (x.card) { card(b, wd, h + (P.plant === 'none' ? 0 : r * 1.2), 2 * r, x, 'body'); return; }
      if (trough) { cube(b, [-wd / 2, 0, 0.01], [wd / 2, h, 0.01 + 2 * r], Bd, 'K'); cube(b, [-wd / 2 - 0.015, h - 0.03, 0], [wd / 2 + 0.015, h, 0.025 + 2 * r], Bd, 'K'); }
      else { b.push(T.move(0, 0, r + 0.01)); turn(b, [[0, 0], [r * 0.7, 0], [r * 0.95, h * 0.8], [r * 1.1, h * 0.82], [r * 1.1, h], [r * 0.9, h], [r * 0.88, h * 0.93], [0, h * 0.93]], Bd, 12); b.pop(); }
      if (P.plant === 'none') return;
      const n = Math.max(2, Math.round((trough ? 6 : 3) * (0.5 + x.q))), cz = r + 0.01, dry = W.N * W.A;
      for (let k = 0; k < n; k++) {
        const u = trough ? (k / Math.max(1, n - 1) - 0.5) * (wd - r) : (V.h(10 + k) - 0.5) * r, vz = (V.h(20 + k) - 0.5) * r * 0.9, rr = r * (0.5 + 0.25 * V.h(30 + k)) * (1 - dry * 0.5);
        b.blob({ c: [u, h + rr * (P.plant === 'herb' ? 1.4 : 0.55), cz + vz], r: [rr, rr * (P.plant === 'herb' ? 1.6 : 0.7), rr], seg: x.sides(6), part: Lf.label });
      }
      if (P.plant !== 'geranium') return;
      const m = Math.round((trough ? 7 : 3) * P.bloom * (1 - dry * 0.7) * (0.6 + x.q * 0.6));
      for (let k = 0; k < m; k++) {
        const u = trough ? (V.h(40 + k) - 0.5) * (wd - r * 0.6) : (V.h(40 + k) - 0.5) * r * 1.3, vz = (V.h(50 + k) - 0.5) * r, yt = h + r * (0.75 + 0.5 * V.h(60 + k)), fr = r * (0.2 + 0.08 * V.h(70 + k));
        if (x.q > 0.5) rod(b, [u * 0.8, h + r * 0.3, cz + vz * 0.8], [u, yt, cz + vz], 0.004, Lf, 3);
        b.blob({ c: [u, yt, cz + vz], r: [fr, fr * 0.8, fr], seg: x.sides(5), part: Fl.label });
      }
    },
  },
  // the classical column. One part, its order a knob (C12: a member, not a recipe)
  column: {
    label: 'Column', ownWear: true, tags: ['column', 'classical column', 'pillar', 'colonnade', 'portico', 'temple', 'peristyle', 'shaft', 'capital', 'base', 'drum', 'doric', 'ionic', 'corinthian', 'tuscan', 'fluted', 'marble', 'stone', 'ruin', 'greek', 'roman', 'classical', 'architecture'],
    desc: 'A classical column standing on y = 0: a base of its order (a square plinth and its mouldings; the Greek Doric has none), a shaft of stone drums narrowing toward the top with a slight swelling (entasis), fluted or plain, and its capital: Tuscan, Doric (an echinus under a square abacus), Ionic (volutes on a bolster) or Corinthian (a bell of acanthus leaves). Old, its arrises wear and its drums slip; a ruin breaks off with its capital lying at its foot.',
    schema: { order: enumOf('doric', ['tuscan', 'doric', 'ionic', 'corinthian'], 'the order: tuscan (plain, a torus base), doric (fluted, no base, a flaring echinus), ionic (volutes), corinthian (acanthus leaves)'),
      height: num(6, 'from the ground to the top of the capital', 1.5, 22, 'm'), diameter: num(0.8, 'the shaft\'s diameter at its foot', 0.15, 2.6, 'm'), taper: num(0.18, 'how much narrower the shaft is at its top (a share)', 0, 0.35),
      entasis: num(0.02, 'the swelling of the shaft\'s profile (a share of its diameter)', 0, 0.06), flutes: int(-1, 'flutes round the shaft (-1: its order\'s own, 0: plain)', -1, 32),
      drums: int(5, 'the stone drums of the shaft (1: a monolith)', 1, 14), plinth: int(-1, 'a square plinth under the base (-1: its order\'s own)', -1, 1), broken: num(0, 'a ruin: the share of the shaft still standing (0: whole); the capital lies at its foot', 0, 0.95), ...COMMON },
    build(b, P, x) {
      const V = varier(P), W = wearOf(P), S = x.as('body'), H = V(1, P.height), D = V(2, P.diameter), R0 = D / 2, ord = P.order, TAU = Math.PI * 2;
      const fl = P.flutes >= 0 ? P.flutes : { tuscan: 0, doric: 20, ionic: 24, corinthian: 24 }[ord] ?? 0, hasBase = ord !== 'doric', plinth = P.plinth >= 0 ? P.plinth > 0 : hasBase;
      const pH = plinth ? D * 0.16 : 0, bH = hasBase ? pH + D * (ord === 'tuscan' ? 0.2 : 0.36) : 0, cH = D * ({ tuscan: 0.5, doric: 0.46, ionic: 0.55, corinthian: 1.15 }[ord] ?? 0.5);
      const y0 = bH, y1 = Math.max(y0 + D, H - cH), Hs = y1 - y0, R1 = R0 * (1 - P.taper), brk = P.broken > 0.02 ? P.broken : 1;
      const rad = (t) => R0 + (R1 - R0) * t + P.entasis * D * Math.sin(Math.PI * t);
      if (x.card) { cube(b, [-R0 * 1.1, 0, -R0 * 1.1], [R0 * 1.1, y0 + Hs * brk + (brk < 1 ? 0 : cH), R0 * 1.1], S, 'D'); return; }
      // the shaft, drum by drum: flutes (sharp arrises for the Doric, fillets between them for the others) fading at the ends, each drum's arris worn back with age, the drums slipping as it decays
      const flOn = fl > 0 && x.q > 0.3, k = x.hero ? 4 : x.q > 0.5 ? 3 : 2, cols = flOn ? fl * k : x.sides(18), fd = R0 * (ord === 'doric' ? 0.055 : 0.07);
      const flute = (th, t) => { if (!flOn) return 0; const f = ((th * fl) / TAU) % 1, g = ord === 'doric' ? Math.sin(Math.PI * f) : f < 0.78 ? Math.sin((Math.PI * f) / 0.78) : 0; return fd * g * Math.min(1, t / 0.025, (1 - t) / 0.03); };
      const nD = Math.max(1, P.drums), ch = D * (0.006 + 0.02 * W.A), rowsIn = x.hero ? 2 : 1;
      for (let d = 0; d < nD; d++) {
        const t0 = d / nD, t1 = Math.min((d + 1) / nD, brk); if (t0 >= brk) break; const top = t1 >= brk && brk < 1;
        const dx = d ? (V.h(30 + d) - 0.5) * W.D * 0.08 * D : 0, dz = d ? (V.h(50 + d) - 0.5) * W.D * 0.08 * D : 0, cA = (top ? 0 : ch) / Hs;
        const ts = [t0, t0 + ch / Hs, ...Array.from({ length: rowsIn }, (_, i) => t0 + ((t1 - t0) * (i + 1)) / (rowsIn + 1)), ...(top ? [] : [t1 - cA]), t1];
        const jag = (th) => (top ? D * (0.12 + 0.5 * V.h(70 + Math.floor((th / TAU) * 7)) * (0.5 + 0.5 * Math.sin(th * 3 + V.h(77) * 6))) : 0);
        const P3 = (i, j) => { const t = ts[i], th = (TAU * j) / cols, edge = i === 0 || (i === ts.length - 1 && !top), r = (rad(t) - flute(th, t)) * (edge ? 1 - (0.6 * ch) / R0 : 1), y = y0 + Hs * t - (i === ts.length - 1 ? jag(th) : 0); return [Math.sin(th) * r + dx, y, Math.cos(th) * r + dz]; };
        b.grid(ts.length, cols, P3, { closed: true, part: S.label, crease: flOn && ord === 'doric' ? 0.2 : 0.6, out: [dx, y0 + Hs * (t0 + t1) / 2, dz] });
        if (top) b.grid(2, cols, (i, j) => (i === 0 ? [dx, y0 + Hs * t1 - D * 0.3, dz] : P3(ts.length - 1, j)), { closed: true, part: S.label, crease: 0.2, out: [dx, y0 - D, dz] });
      }
      // the base: a square plinth, then a torus (Tuscan) or the Attic base (two tori round a scotia)
      const seg = x.sides(24), rev = (prof, y) => { b.push(T.move(0, y, 0)); b.revolve({ prof, seg, axis: 'y', part: S.label }); b.pop(); };
      if (plinth) cube(b, [-D * 0.7, 0, -D * 0.7], [D * 0.7, pH, D * 0.7], S, 'D');
      if (ord === 'tuscan') rev([[0, R0 * 1.18], [D * 0.05, R0 * 1.3], [D * 0.12, R0 * 1.3], [D * 0.17, R0 * 1.12], [D * 0.2, R0 * 1.02]], pH);
      else if (hasBase) rev([[0, R0 * 1.3], [D * 0.05, R0 * 1.4], [D * 0.1, R0 * 1.3], [D * 0.13, R0 * 1.2], [D * 0.18, R0 * 1.08], [D * 0.23, R0 * 1.16], [D * 0.27, R0 * 1.22], [D * 0.31, R0 * 1.14], [D * 0.34, R0 * 1.04], [D * 0.36, R0 * 1.02]], pH);
      // the capital, standing on the shaft or lying at its foot (a ruin: tipped on its side beside the column)
      const cap = () => {
        const r1 = rad(1);
        if (ord === 'doric') { rev([[0, r1], [D * 0.02, r1 * 1.03], [D * 0.03, r1 * 0.99], [D * 0.045, r1 * 1.03], [D * 0.06, r1 * 1.0], [D * 0.11, r1 * 1.08], [D * 0.18, R0 * 1.2], [D * 0.24, R0 * 1.42], [D * 0.26, R0 * 1.44]], 0); cube(b, [-R0 * 1.46, D * 0.26, -R0 * 1.46], [R0 * 1.46, cH, R0 * 1.46], S); return; }
        if (ord === 'tuscan') { rev([[0, r1 * 1.08], [D * 0.04, r1 * 1.08], [D * 0.06, r1], [D * 0.2, r1 * 1.0], [D * 0.22, r1 * 1.1], [D * 0.3, R0 * 1.26], [D * 0.34, R0 * 1.3]], 0); cube(b, [-R0 * 1.32, D * 0.34, -R0 * 1.32], [R0 * 1.32, cH, R0 * 1.32], S); return; }
        if (ord === 'ionic') {
          rev([[0, r1 * 1.05], [D * 0.03, r1 * 1.08], [D * 0.06, r1], [D * 0.16, r1 * 1.18], [D * 0.2, r1 * 1.2]], 0);
          const yv = D * 0.3, vx = R0 * 1.25, n = x.hero ? 40 : 22, rr = D * 0.035;
          cube(b, [-vx, yv - D * 0.02, -R0 * 0.95], [vx, cH - D * 0.08, R0 * 0.95], S);                     // the canalis between the volutes
          for (const sx of [-1, 1]) {
            b.tube({ pts: [[sx * vx, yv, -R0 * 0.95], [sx * vx, yv, 0], [sx * vx, yv, R0 * 0.95]], r: (t) => D * 0.2 * (1 - 0.28 * Math.sin(Math.PI * t)), sides: x.sides(14), caps: true, part: S.label });      // the bolster, waisted
            for (const sz of [-1, 1]) b.tube({ pts: Array.from({ length: n }, (_, i) => { const u = i / (n - 1), a = -Math.PI / 2 + sx * u * Math.PI * 5, r = D * (0.2 - 0.17 * u); return [sx * vx + Math.cos(a) * r, yv + Math.sin(a) * r, sz * (R0 * 0.95 + rr)]; }), r: rr, sides: x.sides(6), caps: true, part: S.label });
          }
          cube(b, [-R0 * 1.2, cH - D * 0.08, -R0 * 1.2], [R0 * 1.2, cH, R0 * 1.2], S); return;
        }
        // corinthian: a bell, two rows of eight acanthus leaves curling out, small volutes at the corners under a thin abacus with concave sides
        const bell = (t) => r1 + (R0 * 1.08 - r1) * t * t; rev(Array.from({ length: 7 }, (_, i) => [cH * 0.86 * (i / 6), bell(i / 6)]), 0);
        const leaves = x.q > 0.3 ? 8 : 4, lseg = x.sides(6);
        for (const [row, hh, yb] of [[0, cH * 0.36, 0.02], [1, cH * 0.36, cH * 0.3]]) for (let i = 0; i < leaves; i++) {
          const th = (TAU * (i + row * 0.5)) / leaves, rb = bell(yb / (cH * 0.86)) * 0.96;
          b.push(T.chain(T.rotY(th), T.move(0, yb + hh * 0.5, rb), T.rotX(0.32), T.rotZ(Math.PI / 2))); b.blob({ c: [0, 0, 0], r: [hh * 0.62, D * 0.2, D * 0.05], seg: lseg, part: S.label }); b.pop();
          b.push(T.chain(T.rotY(th), T.move(0, yb + hh * 1.08, rb + D * 0.1), T.rotX(1.1), T.rotZ(Math.PI / 2))); b.blob({ c: [0, 0, 0], r: [hh * 0.26, D * 0.15, D * 0.04], seg: lseg, part: S.label }); b.pop();
        }
        if (x.q > 0.3) for (let i = 0; i < 4; i++) { const th = (TAU * (i + 0.5)) / 4, c = Math.cos(th), s = Math.sin(th), rv = R0 * 1.18; b.tube({ pts: Array.from({ length: 10 }, (_, k) => { const u = k / 9, a = u * Math.PI * 3, r = D * (0.11 - 0.08 * u); return [s * (rv + Math.cos(a) * r * 0.4), cH * 0.78 + Math.sin(a) * r, c * (rv + Math.cos(a) * r * 0.4)]; }), r: D * 0.025, sides: x.sides(5), caps: true, part: S.label }); }
        cube(b, [-R0 * 1.42, cH * 0.86, -R0 * 1.42], [R0 * 1.42, cH, R0 * 1.42], S);
      };
      if (brk >= 1) { b.push(T.move(0, y1, 0)); cap(); b.pop(); }
      else { const a = V.h(90) * TAU, rr = D * 1.6 + R0; b.push(T.chain(T.move(Math.sin(a) * rr, R0 * 1.3, Math.cos(a) * rr), T.rotY(a + 0.4), T.rotX(1.45))); cap(); b.pop(); }
    },
  },
};

/** scatter run-off streaks on any other part (the deck's pipes, ladders, hatches...): hung from the lower side faces of what was just built (vertices v0 on), as many as age, wet and neglect call for */
export function stainsInto(b, v0, P, x) {
  const W = wearOf(P); if (W.S < 0.08 || x.card) return;
  const V = varier(P), n = b.pos.length / 3; let y0 = Infinity, y1 = -Infinity; for (let v = v0; v < n; v++) { y0 = Math.min(y0, b.pos[3 * v + 1]); y1 = Math.max(y1, b.pos[3 * v + 1]); }
  const H = Math.max(y1 - y0, 0.05), want = Math.min(6, Math.round(W.S * 5)), cand = []; for (let v = v0; v < n; v++) { const ny = b.nrm[3 * v + 1], yy = b.pos[3 * v + 1]; if (Math.abs(ny) < 0.35 && yy < y0 + H * 0.6 && yy > y0 + H * 0.12) cand.push(v); }
  if (!cand.length) return; const S = x.as('stain');
  for (let k = 0; k < want; k++) {
    const v = cand[Math.floor(V.h(500 + k) * cand.length)], nn = [b.nrm[3 * v], 0, b.nrm[3 * v + 2]], l = Math.hypot(nn[0], nn[2]); if (l < 0.3) continue;
    streak(b, [b.pos[3 * v], b.pos[3 * v + 1], b.pos[3 * v + 2]], Math.min(0.12, 0.02 + 0.03 * H + 0.03 * V.h(520 + k)), Math.min(0.7, H * (0.15 + 0.5 * W.S * V.h(540 + k)) + 0.05), S, [nn[0] / l, 0, nn[2] / l]);
  }
}
void sub; void pathOf;
