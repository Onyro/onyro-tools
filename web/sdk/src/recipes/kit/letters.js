// Lettering for the kit: a geometric sans drawn as strokes (upper and lower case, digits, the Greek capitals a port of registry needs), laid as ribbons on any surface. One font for every painted name: a ship's name at the bow and stern, a ferry line's name amidships, later shop signs and neon tubes (the same strokes as tubes). it replaces bow.js's 5 x 7 block letters, which read as a toy. textInto(b, text, map, o) map(u, v) -> [x, y, z]: u metres along the line from its start, v metres up from the baseline; o { h (cap height, m), weight (stroke over cap height), slant, track (letter spacing over cap height), part, out(u, v) -> a point behind the surface (normals face away from it), maxSeg } textLen(text, h, o) -> metres GLYPH_SET: the characters drawn Pure JavaScript on the hard kit's Part: a Worker, Node and the page.

const XH = 0.7;
const arc = (cx, cy, rx, ry, a0, a1, n = 0) => { const k = n || Math.max(3, Math.ceil(Math.abs(a1 - a0) / 15)), out = []; for (let i = 0; i <= k; i++) { const a = ((a0 + ((a1 - a0) * i) / k) * Math.PI) / 180; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return out; };
const ring = (cx, cy, rx, ry) => ({ closed: true, pts: arc(cx, cy, rx, ry, 0, 360, 24).slice(0, -1) });
const cat = (...parts) => { const out = []; for (const p of parts) for (const q of p) { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-4) out.push(q); } return out; };
const dot = (x, y) => [[x, y - 0.045], [x, y + 0.045]];

/** skeletons: [width, strokes]; each stroke a polyline [[x, y], ...] (or { closed, pts }) on a cap height of 1, x-height 0.7, descenders to -0.26 */
const G = {
  A: [0.72, [[[0, 0], [0.36, 1], [0.72, 0]], [[0.15, 0.34], [0.57, 0.34]]]],
  B: [0.64, [[[0, 0], [0, 1]], cat([[0, 1], [0.34, 1]], arc(0.34, 0.75, 0.25, 0.25, 90, -90), [[0, 0.5]]), cat([[0, 0.5], [0.37, 0.5]], arc(0.37, 0.25, 0.27, 0.25, 90, -90), [[0, 0]])]],
  C: [0.74, [arc(0.39, 0.5, 0.39, 0.5, 42, 318)]],
  D: [0.72, [{ closed: true, pts: cat([[0, 0], [0, 1], [0.28, 1]], arc(0.28, 0.5, 0.44, 0.5, 90, -90)) }]],
  E: [0.58, [[[0.58, 1], [0, 1], [0, 0], [0.58, 0]], [[0, 0.52], [0.5, 0.52]]]],
  F: [0.55, [[[0.55, 1], [0, 1], [0, 0]], [[0, 0.5], [0.48, 0.5]]]],
  G: [0.78, [cat(arc(0.39, 0.5, 0.39, 0.5, 42, 360), [[0.44, 0.5]])]],
  H: [0.68, [[[0, 0], [0, 1]], [[0.68, 0], [0.68, 1]], [[0, 0.52], [0.68, 0.52]]]],
  I: [0, [[[0, 0], [0, 1]]]],
  J: [0.5, [cat([[0.5, 1], [0.5, 0.3]], arc(0.25, 0.3, 0.25, 0.3, 0, -170))]],
  K: [0.66, [[[0, 0], [0, 1]], [[0.64, 1], [0, 0.36]], [[0.21, 0.57], [0.66, 0]]]],
  L: [0.54, [[[0, 1], [0, 0], [0.54, 0]]]],
  M: [0.84, [[[0, 0], [0, 1], [0.42, 0.18], [0.84, 1], [0.84, 0]]]],
  N: [0.7, [[[0, 0], [0, 1], [0.7, 0], [0.7, 1]]]],
  O: [0.8, [ring(0.4, 0.5, 0.4, 0.5)]],
  P: [0.62, [cat([[0, 0], [0, 1], [0.34, 1]], arc(0.34, 0.73, 0.27, 0.27, 90, -90), [[0, 0.46]])]],
  Q: [0.8, [ring(0.4, 0.5, 0.4, 0.5), [[0.5, 0.24], [0.82, -0.06]]]],
  R: [0.66, [cat([[0, 0], [0, 1], [0.34, 1]], arc(0.34, 0.73, 0.27, 0.27, 90, -90), [[0, 0.46]]), [[0.3, 0.46], [0.66, 0]]]],
  S: [0.62, [cat(arc(0.31, 0.75, 0.28, 0.25, 32, 270), arc(0.31, 0.25, 0.31, 0.25, 90, -148))]],
  T: [0.66, [[[0, 1], [0.66, 1]], [[0.33, 1], [0.33, 0]]]],
  U: [0.68, [cat([[0, 1], [0, 0.34]], arc(0.34, 0.34, 0.34, 0.34, 180, 360), [[0.68, 1]])]],
  V: [0.72, [[[0, 1], [0.36, 0], [0.72, 1]]]],
  W: [1.02, [[[0, 1], [0.23, 0], [0.51, 0.84], [0.79, 0], [1.02, 1]]]],
  X: [0.68, [[[0, 1], [0.68, 0]], [[0.68, 1], [0, 0]]]],
  Y: [0.68, [[[0, 1], [0.34, 0.47], [0.68, 1]], [[0.34, 0.47], [0.34, 0]]]],
  Z: [0.62, [[[0, 1], [0.62, 1], [0, 0], [0.62, 0]]]],
  a: [0.58, [ring(0.29, 0.35, 0.29, 0.35), [[0.58, XH], [0.58, 0]]]],
  b: [0.58, [[[0, 1], [0, 0]], ring(0.29, 0.35, 0.29, 0.35)]],
  c: [0.56, [arc(0.3, 0.35, 0.3, 0.35, 45, 315)]],
  d: [0.58, [ring(0.29, 0.35, 0.29, 0.35), [[0.58, 1], [0.58, 0]]]],
  e: [0.58, [cat([[0.02, 0.36], [0.58, 0.36]], arc(0.29, 0.35, 0.29, 0.35, 0, 318))]],
  f: [0.38, [cat([[0.12, 0], [0.12, 0.78]], arc(0.29, 0.78, 0.17, 0.2, 180, 40)), [[0, 0.66], [0.36, 0.66]]]],
  g: [0.58, [ring(0.29, 0.35, 0.29, 0.35), cat([[0.58, XH], [0.58, -0.04]], arc(0.29, -0.04, 0.29, 0.22, 0, -165))]],
  h: [0.54, [[[0, 1], [0, 0]], cat([[0, 0.4]], arc(0.27, 0.43, 0.27, 0.27, 180, 0), [[0.54, 0]])]],
  i: [0, [[[0, 0], [0, XH]], dot(0, 0.93)]],
  j: [0.16, [cat([[0.16, XH], [0.16, -0.1]], arc(0.02, -0.1, 0.14, 0.16, 0, -120)), dot(0.16, 0.93)]],
  k: [0.52, [[[0, 1], [0, 0]], [[0.48, XH], [0, 0.25]], [[0.17, 0.41], [0.52, 0]]]],
  l: [0, [[[0, 1], [0, 0]]]],
  m: [0.84, [[[0, XH], [0, 0]], cat([[0, 0.42]], arc(0.21, 0.47, 0.21, 0.23, 180, 0), [[0.42, 0]]), cat([[0.42, 0.42]], arc(0.63, 0.47, 0.21, 0.23, 180, 0), [[0.84, 0]])]],
  n: [0.54, [[[0, XH], [0, 0]], cat([[0, 0.4]], arc(0.27, 0.43, 0.27, 0.27, 180, 0), [[0.54, 0]])]],
  o: [0.6, [ring(0.3, 0.35, 0.3, 0.35)]],
  p: [0.58, [[[0, XH], [0, -0.26]], ring(0.29, 0.35, 0.29, 0.35)]],
  q: [0.58, [ring(0.29, 0.35, 0.29, 0.35), [[0.58, XH], [0.58, -0.26]]]],
  r: [0.3, [[[0, XH], [0, 0]], cat([[0, 0.4]], arc(0.23, 0.43, 0.23, 0.27, 180, 72))]],
  s: [0.46, [cat(arc(0.23, 0.53, 0.2, 0.17, 35, 270), arc(0.23, 0.18, 0.23, 0.18, 90, -150))]],
  t: [0.36, [cat([[0.13, 0.92], [0.13, 0.15]], arc(0.3, 0.15, 0.17, 0.15, 180, 290)), [[0, 0.66], [0.34, 0.66]]]],
  u: [0.54, [cat([[0, XH], [0, 0.27]], arc(0.27, 0.27, 0.27, 0.27, 180, 360), [[0.54, XH]]), [[0.54, XH], [0.54, 0]]]],
  v: [0.56, [[[0, XH], [0.28, 0], [0.56, XH]]]],
  w: [0.82, [[[0, XH], [0.2, 0], [0.41, 0.58], [0.62, 0], [0.82, XH]]]],
  x: [0.52, [[[0, XH], [0.52, 0]], [[0.52, XH], [0, 0]]]],
  y: [0.56, [[[0, XH], [0.28, 0.03]], [[0.56, XH], [0.18, -0.26]]]],
  z: [0.5, [[[0, XH], [0.5, XH], [0, 0], [0.5, 0]]]],
  0: [0.6, [ring(0.3, 0.5, 0.3, 0.5)]],
  1: [0.34, [[[0, 0.78], [0.3, 1], [0.3, 0]]]],
  2: [0.6, [cat(arc(0.3, 0.7, 0.29, 0.3, 160, -32), [[0, 0], [0.6, 0]])]],
  3: [0.6, [cat(arc(0.28, 0.75, 0.26, 0.25, 155, -90), arc(0.3, 0.26, 0.3, 0.26, 90, -150))]],
  4: [0.64, [[[0.48, 0], [0.48, 1], [0, 0.3], [0.64, 0.3]]]],
  5: [0.6, [cat([[0.56, 1], [0.1, 1], [0.06, 0.56]], arc(0.3, 0.32, 0.3, 0.32, 128, -150))]],
  6: [0.6, [ring(0.3, 0.32, 0.3, 0.32), arc(0.62, 0.36, 0.6, 0.64, 180, 102)]],
  7: [0.6, [[[0, 1], [0.6, 1], [0.18, 0]]]],
  8: [0.6, [ring(0.3, 0.76, 0.25, 0.24), ring(0.3, 0.27, 0.3, 0.27)]],
  9: [0.6, [ring(0.3, 0.68, 0.3, 0.32), arc(-0.02, 0.64, 0.6, 0.64, 0, -78)]],
  '.': [0, [[[0, 0.0], [0, 0.12]]]],
  '-': [0.36, [[[0, 0.4], [0.36, 0.4]]]],
  'Π': [0.68, [[[0, 0], [0, 1], [0.68, 1], [0.68, 0]]]],
  'Σ': [0.62, [[[0.62, 1], [0, 1], [0.32, 0.5], [0, 0], [0.62, 0]]]],
  'Λ': [0.72, [[[0, 0], [0.36, 1], [0.72, 0]]]],
};
for (const [g, l] of [['Α', 'A'], ['Β', 'B'], ['Ε', 'E'], ['Ζ', 'Z'], ['Η', 'H'], ['Ι', 'I'], ['Κ', 'K'], ['Μ', 'M'], ['Ν', 'N'], ['Ο', 'O'], ['Ρ', 'P'], ['Τ', 'T'], ['Υ', 'Y'], ['Χ', 'X']]) G[g] = G[l];
export const GLYPH_SET = Object.keys(G).join('');
const SPACE = 0.34;

const norm = (s) => (Array.isArray(s) ? { closed: false, pts: s } : s);
/** the advance of one character in cap heights */
const adv = (ch, w, track) => (ch === ' ' ? SPACE : G[ch] ? w + G[ch][0] * (1 - w) + track : 0);
/** the length of a line of text, in metres */
export function textLen(text, h, o = {}) { const w = o.weight ?? 0.15, tr = o.track ?? 0.14; let s = 0; for (const ch of text) s += adv(ch, w, tr); return Math.max(0, s - tr) * h; }

/** the text as ribbons through map(u, v): every stroke one strip, mitred at its corners, butt at its ends */
export function textInto(b, text, map, o = {}) {
  const h = o.h ?? 1, w = o.weight ?? 0.15, tr = o.track ?? 0.14, sl = o.slant ?? 0, half = (w * h) / 2, maxSeg = o.maxSeg ?? h * 0.3, part = o.part;
  const k = 1 - w, X = (x) => (w / 2 + x * k) * h, Y = (y) => (w / 2 + y * k) * h;
  let pen = 0;
  for (const ch of text) {
    const g = G[ch];
    if (g) for (const st of g[1].map(norm)) {
      let p = st.pts.map(([x, y]) => [pen + X(x), Y(y)]);
      const dense = [];
      for (let i = 0; i < p.length; i++) { dense.push(p[i]); const q = st.closed ? p[(i + 1) % p.length] : p[i + 1]; if (!q || (!st.closed && i === p.length - 1)) continue; const d = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), n = Math.ceil(d / maxSeg); for (let s = 1; s < n; s++) dense.push([p[i][0] + ((q[0] - p[i][0]) * s) / n, p[i][1] + ((q[1] - p[i][1]) * s) / n]); }
      p = dense; const N = p.length; if (N < 2) continue;
      const seg = (i) => { const a = p[i], c = p[(i + 1) % N], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
      // a mitred corner up to a turn of about 105 degrees; a sharper one (the foot of N, V, W, the apex of A) is bevelled flat: two columns at the same point, one per side's normal
      const cols = [];
      for (let i = 0; i < N; i++) {
        const nA = i > 0 || st.closed ? seg((i - 1 + N) % N) : null, nB = i < N - 1 || st.closed ? seg(i) : null;
        if (!nA || !nB) { cols.push([p[i], nA ?? nB]); continue; }
        const mx = nA[0] + nB[0], my = nA[1] + nB[1], ml = Math.hypot(mx, my) || 1, c = (mx / ml) * nB[0] + (my / ml) * nB[1];
        if (c < 0.6) cols.push([p[i], nA], [p[i], nB]); else cols.push([p[i], [mx / ml / c, my / ml / c]]);
      }
      const pt = (i, j) => { const [q, n] = cols[j], s = i ? -half : half, u = q[0] + n[0] * s, v = q[1] + n[1] * s; return map(u + v * sl, v); };
      let cu = 0, cv = 0; for (const q of p) { cu += q[0]; cv += q[1]; }
      b.grid(2, cols.length, pt, { closed: st.closed, part, out: o.out ? o.out(cu / N, cv / N) : null, crease: 0.9 });
    }
    pen += adv(ch, w, tr) * h;
  }
  return pen;
}
