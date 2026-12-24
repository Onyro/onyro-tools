// land-bench.js. A BENCH is a landform stroke (feature 'bench', terrain/land-brush.js) that holds the land under a path to a smoothed profile: the centre line's heights smoothed and capped in grade, the same height across the path's width (cross-slope 0), blending back into the slope over a shoulder. This file works the PROFILE out; land-brush.js lays it (exact, like Level). benchProfile(pts, heightAt, opts) -> { pts, levels, maxGrade, cut } the centre line resampled every `step` m with the height of the bench at each benchLevelAt(pts, levels, s) -> the profile's height at arc length s benchStroke(pts, heightAt, opts) -> a ready stroke { pts, levels, r, flat, feature: 'bench', strength: 1 } pathGrades(pts, heightAt, opts) -> { along: [deg], cross: [deg] } sampled every 2 m (the node proof; the page check reads the same numbers)
const D2R = Math.PI / 180;
const r2 = (v) => Math.round(v * 100) / 100;

/** a polyline resampled every `step` metres (first and last point kept) */
export function resamplePts(P, step) {
  if (P.length < 2) return P.map((p) => [p[0], p[1]]);
  const out = [[P[0][0], P[0][1]]]; let carry = 0;
  for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az); if (L < 1e-9) continue; let d = step - carry; while (d <= L) { out.push([ax + (bx - ax) * d / L, az + (bz - az) * d / L]); d += step; } carry = L - (d - step); }
  const last = P[P.length - 1], e = out[out.length - 1]; if (Math.hypot(last[0] - e[0], last[1] - e[1]) > step * 0.3) out.push([last[0], last[1]]); else out[out.length - 1] = [last[0], last[1]];
  return out;
}

/** the profile under a path: heights of the centre line (the mean of the centre and the two edges of the flat, so the cut and the fill balance), smoothed, then relaxed until no step is steeper than maxGrade */
export function benchProfile(pts, heightAt, { step = 4, flat = 2.5, maxGrade = 8, smoothPasses = 24 } = {}) {
  const P = resamplePts(pts, step), n = P.length;
  if (n < 2) return { pts: P, levels: P.map(([x, z]) => r2(heightAt(x, z))), maxGrade: 0, cut: 0 };
  const raw = P.map(([x, z], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
    return (heightAt(x, z) + heightAt(x + nx * flat, z + nz * flat) + heightAt(x - nx * flat, z - nz * flat)) / 3; });
  const seg = []; for (let i = 0; i + 1 < n; i++) seg.push(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]));
  let h = raw.slice();
  for (let k = 0; k < smoothPasses; k++) h = h.map((v, i) => (i === 0 || i === n - 1 ? v : (h[i - 1] + 2 * v + h[i + 1]) / 4));
  const tg = Math.tan(maxGrade * D2R);
  for (let it = 0; it < 600; it++) { let worst = 0;
    for (let i = 0; i + 1 < n; i++) { const d = h[i + 1] - h[i], lim = tg * seg[i], ex = Math.abs(d) - lim; if (ex > 1e-4) { const s = Math.sign(d) * ex / 2; h[i] += s; h[i + 1] -= s; worst = Math.max(worst, ex); } }
    if (worst < 1e-3) break; }
  let mg = 0, cut = 0; for (let i = 0; i + 1 < n; i++) mg = Math.max(mg, Math.atan(Math.abs(h[i + 1] - h[i]) / seg[i]) / D2R); for (let i = 0; i < n; i++) cut = Math.max(cut, Math.abs(h[i] - raw[i]));
  return { pts: P.map(([x, z]) => [r2(x), r2(z)]), levels: h.map(r2), maxGrade: r2(mg), cut: r2(cut), dev: h.map((v, i) => Math.abs(v - raw[i])) };
}

/** the profile's height at arc length s along pts (cum: the running length at each point) */
export function benchLevelAt(cum, levels, s) {
  const n = levels.length; if (s <= 0) return levels[0]; if (s >= cum[n - 1]) return levels[n - 1];
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const t = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]); return levels[lo] * (1 - t) + levels[hi] * t;
}
export const cumOf = (P) => { const c = [0]; for (let i = 1; i < P.length; i++) c.push(c[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return c; };

/** a ready landform stroke: half-width of the flat `flat`, reach (flat + shoulder) `r` */
export function benchStroke(pts, heightAt, { flat = 2.5, shoulder = 6, ...o } = {}) {
  const pr = benchProfile(pts, heightAt, { flat, ...o });
  return { pts: pr.pts, levels: pr.levels, r: r2(flat + shoulder), flat, strength: 1, feature: 'bench' };
}

/** the walker's numbers along a path: the grade along it and the cross-slope over `half` m each side, every 2 m (degrees, signed along: + is uphill in the path's direction) */
export function pathGrades(pts, heightAt, { half = 1.25, step = 2 } = {}) {
  const P = resamplePts(pts, step), along = [], cross = [];
  for (let i = 0; i + 1 < P.length; i++) { const [x, z] = P[i], [x2, z2] = P[i + 1], d = Math.hypot(x2 - x, z2 - z) || 1, nx = -(z2 - z) / d, nz = (x2 - x) / d;
    along.push(Math.atan((heightAt(x2, z2) - heightAt(x, z)) / d) / D2R); cross.push(Math.atan((heightAt(x + nx * half, z + nz * half) - heightAt(x - nx * half, z - nz * half)) / (2 * half)) / D2R); }
  return { along, cross };
}
export const statsOf = (A) => { const s = A.map(Math.abs).sort((a, b) => a - b); return { median: r2(s[s.length >> 1] ?? 0), p90: r2(s[Math.floor(s.length * 0.9)] ?? 0), max: r2(s[s.length - 1] ?? 0) }; };

/** a path cut back at each end until the bench there stays within `cutMax` metres of the land (a line asked to climb more than the grade cap allows is cut where it can no longer be done; the rest is the walkable part) */
export function trimToBench(pts, heightAt, { cutMax = 3, step = 4, ...o } = {}) {
  let P = resamplePts(pts, step);
  for (let it = 0; it < 200 && P.length > 6; it++) { const pr = benchProfile(P, heightAt, { step, ...o }), n = pr.dev.length, a = pr.dev[0] > cutMax, b = pr.dev[n - 1] > cutMax; if (!a && !b) break; if (a) P = P.slice(2); if (b) P = P.slice(0, -2); }
  return P;
}
