// The ends of a tube sweep, and a profile that folds back. Pure JS, no shader of its own. A tube sweep (core.js makeSweep) is a ring of vertices swept along the strand; each ROW of the ring grid sits at a place along the strand (v), at a radius factor (m) and an axial offset (a, in radii), with a normal tilted by (nr, na). A plain tube has rows v = r / rings, m = 1, a = 0, normal (1, 0). Here the same grid gets more rows: caps: style.cap = { start, end } each 'none' | 'flat' | 'round'. Flat: the ring shrinks to the axis at the same place, with a hard edge (a disc). Round: a quarter dome of the tube's radius (a soft end). profile: style.profile = { x: [...], y: [...], aspect } the lathe path (x along the tube 0..1, y the radius in the profile's own units), already spaced by arc length. Each row takes its place and radius from the path, so the tube can swell, pinch, flare and fold back over itself like a vase profile turned around the strand. Without a profile the radius is the style's own. Defaults (no cap, no profile) return null and the tube is built as it always was.
import { sampleCurve, resampleCurve } from './curve.js';
export const CAP_STYLES = ['none', 'flat', 'round'];
/** the params of a recipe that has capStart and capEnd dials -> the style option ({} when both are none, so the style is untouched) */
export const capStyle = (P) => { const s = CAP_STYLES.includes(P.capStart) ? P.capStart : 'none', e = CAP_STYLES.includes(P.capEnd) ? P.capEnd : 'none'; return s === 'none' && e === 'none' ? {} : { cap: { start: s, end: e } }; };
/** the schema entries for the two cap dials (spread into a recipe's schema): the lab draws them as two small None / Flat / Round switches */
export const capSchema = (what = 'tube') => ({
  capStart: { type: 'string', enum: CAP_STYLES, default: 'none', seg: true, desc: `what closes the first end of the ${what}: none leaves it open, flat is a disc, round is a soft dome` },
  capEnd:   { type: 'string', enum: CAP_STYLES, default: 'none', seg: true, desc: `what closes the last end of the ${what}` },
});
/** the lathe path of a profile curve (points [x, y]) as `n + 1` rows spaced by arc length; aspect = how many radii long the tube is, so the spacing and the normals follow the real shape */
export function profileRows(pts, n, aspect = 14) {
  const rs = resampleCurve(sampleCurve(pts, 24), n, aspect, 1).pts; return { x: rs.map((p) => +p[0].toFixed(4)), y: rs.map((p) => +p[1].toFixed(4)), aspect };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v)), DOME = 6;
/** the rows of a tube: null for a plain tube. Each row: v (place along the strand), m (radius factor), a (axial offset in radii), nr/na (normal: radial and axial parts), link (joined to the next row by triangles) */
export function tubeRows(st, rings) {
  const cs = st.cap?.start ?? 'none', ce = st.cap?.end ?? 'none', pr = st.profile; if (cs === 'none' && ce === 'none' && !pr) return null;
  const body = [];
  if (pr) { const N = pr.x.length, asp = pr.aspect ?? 14;
    for (let j = 0; j < N; j++) { const a = Math.max(0, j - 1), b = Math.min(N - 1, j + 1), dax = (pr.x[b] - pr.x[a]) * asp, dr = pr.y[b] - pr.y[a], len = Math.hypot(dax, dr) || 1; body.push({ v: clamp01(pr.x[j]), m: pr.y[j], a: 0, nr: dax / len, na: -dr / len, link: true }); } }
  else for (let r = 0; r <= rings; r++) body.push({ v: r / rings, m: 1, a: 0, nr: 1, na: 0, link: true });
  const n = body.length, first = body[0], last = body[n - 1], dirS = pr && pr.x[Math.min(2, n - 1)] < pr.x[0] ? 1 : -1, dirE = pr && pr.x[n - 1] < pr.x[Math.max(0, n - 3)] ? -1 : 1, rows = [];
  if (cs === 'flat') { rows.push({ v: first.v, m: 0, a: 0, nr: 0, na: dirS, link: true }, { v: first.v, m: first.m, a: 0, nr: 0, na: dirS, link: false }); }
  else if (cs === 'round') for (let k = 0; k < DOME; k++) { const ph = (Math.PI / 2) * (1 - k / DOME); rows.push({ v: first.v, m: k ? first.m * Math.cos(ph) : 0, a: dirS * first.m * Math.sin(ph), nr: Math.cos(ph), na: dirS * Math.sin(ph), link: true }); }
  rows.push(...body);
  if (ce === 'flat') { rows[rows.length - 1].link = false; rows.push({ v: last.v, m: last.m, a: 0, nr: 0, na: dirE, link: true }, { v: last.v, m: 0, a: 0, nr: 0, na: dirE, link: false }); }
  else if (ce === 'round') for (let k = 1; k <= DOME; k++) { const ph = (Math.PI / 2) * (k / DOME); rows.push({ v: last.v, m: k === DOME ? 0 : last.m * Math.cos(ph), a: dirE * last.m * Math.sin(ph), nr: Math.cos(ph), na: dirE * Math.sin(ph), link: k < DOME }); }
  rows[rows.length - 1].link = false;
  return { rows, unit: pr ? 0.05 : 0 };
}
/** write the rows into an instanced tube geometry: position = (angle, v, radius factor), normal = (radial, axial, axial offset); cols + 1 vertices per row */
export function applyRows(THREE, geo, tr, cols) {
  const nu = cols + 1, rows = tr.rows, pos = new Float32Array(rows.length * nu * 3), nor = new Float32Array(rows.length * nu * 3), idx = [];
  rows.forEach((w, r) => { for (let c = 0; c < nu; c++) { const o = (r * nu + c) * 3; pos[o] = (c / cols) * Math.PI * 2; pos[o + 1] = w.v; pos[o + 2] = w.m; nor[o] = w.nr; nor[o + 1] = w.na; nor[o + 2] = w.a; } });
  for (let r = 0; r < rows.length - 1; r++) if (rows[r].link) for (let c = 0; c < nu - 1; c++) { const a = r * nu + c, b = a + 1, d = a + nu, e = d + 1; idx.push(a, d, b, b, d, e); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
}
