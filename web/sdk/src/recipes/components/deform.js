// deform.js: THE SHARED DEFORMERS, Lift and Twist. One pure-JS pass over any built mesh, so every component (buildComponent), coral member and part, the radial bundle and the small mesh elements (play-mesh.js) get the same two knobs by the same names, beside Lean. No three.js, so it runs in the build Worker and in Node. upLift a force up (+) or down (-): every point turns about the root toward straight up, by an angle that grows with its distance from the root (scaled by the element's own reach, so 1 bends a level tip by about 57 degrees whatever the size) and with its lever arm (cos of its elevation: an upright trunk barely moves, a level branch most). Below 0 it droops. upTwist a wring about the up axis through the root: degrees per metre of height, so the twist grows with height (a spiral). Lift first, then Twist. Normals follow by the deformation's own Jacobian (the cofactor), so a smooth skin stays smooth. DEFORM_KNOBS the two knobs in the component schema form (type, default, min, max, desc, plain, words, tier, group) deformOn(P) true when either knob moves anything reachOf(meshes) the farthest distance of any vertex from the root (m), over a list of { pos } (the size the lift scales by) deformMesh(m, P, { S, M, nStride, nScale }) in place on { pos, nrm, pa?, bounds? }: nStride 3 (Float32 normals) or 4 (Int8 * 127, the hard kit's Part.finish); M a 3x4 to the root frame deformGeometry(geo, P, { S }) in place on a BufferGeometry (position, normal)

export const DEFORM_KNOBS = {
  upLift: { type: 'number', default: 0, min: -1.5, max: 1.5, desc: 'a force pushing the whole element up (+) or letting it droop (-): reaches bend up toward their tips, more the farther from the root', plain: 'lift', group: 'shape', tier: 'more', vary: 0.2, words: ['lift', 'lifted', 'reaching up', 'upswept', 'droop', 'drooping', 'weeping', 'heavy'] },
  upTwist: { type: 'number', default: 0, min: -720, max: 720, unit: 'deg/m', desc: 'how far the whole element twists round its up axis per metre of height (deg/m): a spiral wring that grows with height', plain: 'twist', group: 'shape', tier: 'more', vary: 0.2, words: ['twist', 'twisted', 'spiral', 'wrung', 'corkscrew', 'untwisted'] },
};
export const DEFORM_KEYS = Object.keys(DEFORM_KNOBS);
export const deformOn = (P) => Math.abs(+P?.upLift || 0) > 1e-4 || Math.abs(+P?.upTwist || 0) > 1e-3;

/** the farthest distance of any vertex from the root over a list of { pos } (Float32 xyz) */
export function reachOf(list) {
  let S = 0; for (const m of list) { const p = m?.pos; if (!p) continue; for (let i = 0; i < p.length; i += 3) { const d = p[i] * p[i] + p[i + 1] * p[i + 1] + p[i + 2] * p[i + 2]; if (d > S) S = d; } }
  return Math.sqrt(S);
}

/** the point map for one set of knobs: f(x, y, z, out) */
export function deformer(P, S) {
  const L = +P?.upLift || 0, T = ((+P?.upTwist || 0) * Math.PI) / 180, iS = 1 / Math.max(1e-4, S), H = Math.PI / 2;
  return (x, y, z, o) => {
    if (L) {
      const r = Math.hypot(x, z);
      if (r > 1e-9) {
        const d = Math.hypot(r, y), f = Math.atan2(y, r), g = Math.max(-H, Math.min(H, f + L * d * iS * Math.cos(f))), r2 = d * Math.cos(g);
        x *= r2 / r; z *= r2 / r; y = d * Math.sin(g);
      }
    }
    if (T) { const a = T * y, c = Math.cos(a), s = Math.sin(a), x2 = c * x - s * z; z = s * x + c * z; x = x2; }
    o[0] = x; o[1] = y; o[2] = z; return o;
  };
}

const inv34 = (M) => {
  const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = M, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C || 1e-12, k = 1 / det;
  const R = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k];
  return [R[0], R[1], R[2], -(R[0] * tx + R[1] * ty + R[2] * tz), R[3], R[4], R[5], -(R[3] * tx + R[4] * ty + R[5] * tz), R[6], R[7], R[8], -(R[6] * tx + R[7] * ty + R[8] * tz)];
};
const xp = (M, x, y, z, o) => { o[0] = M[0] * x + M[1] * y + M[2] * z + M[3]; o[1] = M[4] * x + M[5] * y + M[6] * z + M[7]; o[2] = M[8] * x + M[9] * y + M[10] * z + M[11]; return o; };

/** in place on a mesh of arrays: positions, normals (by the Jacobian's cofactor), sway pivots (pa, when its w is set), bounds */
export function deformMesh(m, P, o = {}) {
  if (!m?.pos?.length || !deformOn(P)) return m;
  const S = o.S ?? reachOf([m]), f = deformer(P, S), ns = o.nStride ?? 3, nk = o.nScale ?? 1, M = o.M ?? null, Mi = M ? inv34(M) : null, e = Math.max(1e-5, S * 1e-4);
  const pos = m.pos, nrm = m.nrm, n = pos.length / 3, q = [0, 0, 0], c = [0, 0, 0], ax = [0, 0, 0], ay = [0, 0, 0], az = [0, 0, 0], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let v = 0; v < n; v++) {
    let x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2];
    if (M) { xp(M, x, y, z, q); x = q[0]; y = q[1]; z = q[2]; }
    f(x, y, z, c); f(x + e, y, z, ax); f(x, y + e, z, ay); f(x, y, z + e, az);
    for (let a = 0; a < 3; a++) { ax[a] -= c[a]; ay[a] -= c[a]; az[a] -= c[a]; }
    if (nrm) {
      let nx = nrm[ns * v] / nk, ny = nrm[ns * v + 1] / nk, nz = nrm[ns * v + 2] / nk;
      if (M) { const t = [M[0] * nx + M[4] * ny + M[8] * nz, M[1] * nx + M[5] * ny + M[9] * nz, M[2] * nx + M[6] * ny + M[10] * nz]; nx = t[0]; ny = t[1]; nz = t[2]; }
      const yz = [ay[1] * az[2] - ay[2] * az[1], ay[2] * az[0] - ay[0] * az[2], ay[0] * az[1] - ay[1] * az[0]], zx = [az[1] * ax[2] - az[2] * ax[1], az[2] * ax[0] - az[0] * ax[2], az[0] * ax[1] - az[1] * ax[0]], xy = [ax[1] * ay[2] - ax[2] * ay[1], ax[2] * ay[0] - ax[0] * ay[2], ax[0] * ay[1] - ax[1] * ay[0]];
      let gx = yz[0] * nx + zx[0] * ny + xy[0] * nz, gy = yz[1] * nx + zx[1] * ny + xy[1] * nz, gz = yz[2] * nx + zx[2] * ny + xy[2] * nz;
      if (Mi) { const t = [Mi[0] * gx + Mi[4] * gy + Mi[8] * gz, Mi[1] * gx + Mi[5] * gy + Mi[9] * gz, Mi[2] * gx + Mi[6] * gy + Mi[10] * gz]; gx = t[0]; gy = t[1]; gz = t[2]; }
      const l = Math.hypot(gx, gy, gz);
      if (l > 1e-20) { const k = nk / l, r = nk === 1 ? (t) => t : Math.round; nrm[ns * v] = r(gx * k); nrm[ns * v + 1] = r(gy * k); nrm[ns * v + 2] = r(gz * k); }
    }
    if (Mi) xp(Mi, c[0], c[1], c[2], c);
    for (let a = 0; a < 3; a++) { pos[3 * v + a] = c[a]; lo[a] = Math.min(lo[a], c[a]); hi[a] = Math.max(hi[a], c[a]); }
  }
  if (m.pa) for (let v = 0; v < m.pa.length / 4; v++) {
    if (!m.pa[4 * v + 3]) continue; let x = m.pa[4 * v], y = m.pa[4 * v + 1], z = m.pa[4 * v + 2];
    if (M) { xp(M, x, y, z, q); x = q[0]; y = q[1]; z = q[2]; } f(x, y, z, c); if (Mi) xp(Mi, c[0], c[1], c[2], c); m.pa[4 * v] = c[0]; m.pa[4 * v + 1] = c[1]; m.pa[4 * v + 2] = c[2];
  }
  if (m.bounds?.min && n) { m.bounds.min = lo; m.bounds.max = hi; }
  return m;
}

/** in place on a three.js BufferGeometry (no three.js import: only its attribute arrays) */
export function deformGeometry(geo, P, o = {}) {
  if (!geo || !deformOn(P)) return geo;
  const pa = geo.attributes?.position, na = geo.attributes?.normal; if (!pa) return geo;
  const m = { pos: pa.array, nrm: na?.array ?? null }; deformMesh(m, P, { S: o.S, nStride: na?.itemSize ?? 3, nScale: 1 });
  pa.needsUpdate = true; if (na) na.needsUpdate = true; geo.computeBoundingBox?.(); geo.computeBoundingSphere?.();
  return geo;
}
