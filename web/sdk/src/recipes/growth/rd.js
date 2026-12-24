// Gray-Scott reaction-diffusion on a periodic grid: the labyrinth of a brain coral. Generated once on the CPU (about 0.3 s for 128 x 128) and shared by every brain coral as one tileable texture.
// Returns a Uint8Array of w*h*4: R = the pattern (0 groove .. 255 ridge), GB = its gradient (for a normal without extra taps), A = 255.
import { mulberry32Raw } from '../../attrs/noise.js';
export function grayScott(w = 128, h = 128, steps = 2400, { F = 0.037, k = 0.06, Du = 0.16, Dv = 0.08, seed = 7 } = {}) {
  let s = seed >>> 0; const rnd = mulberry32Raw(s);
  let U = new Float32Array(w * h).fill(1), V = new Float32Array(w * h), U2 = new Float32Array(w * h), V2 = new Float32Array(w * h);
  for (let n = 0; n < 40; n++) { const cx = Math.floor(rnd() * w), cy = Math.floor(rnd() * h), r = 2 + Math.floor(rnd() * 3); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const i = ((cy + y + h) % h) * w + (cx + x + w) % w; U[i] = 0.5; V[i] = 0.25 + rnd() * 0.1; } }
  for (let it = 0; it < steps; it++) {
    for (let y = 0; y < h; y++) { const ym = ((y + h - 1) % h) * w, y0 = y * w, yp = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const xm = (x + w - 1) % w, xp = (x + 1) % w, i = y0 + x, u = U[i], v = V[i];
        const lu = U[ym + x] + U[yp + x] + U[y0 + xm] + U[y0 + xp] - 4 * u + 0.25 * (U[ym + xm] + U[ym + xp] + U[yp + xm] + U[yp + xp] - 4 * u), lv = V[ym + x] + V[yp + x] + V[y0 + xm] + V[y0 + xp] - 4 * v + 0.25 * (V[ym + xm] + V[ym + xp] + V[yp + xm] + V[yp + xp] - 4 * v), uvv = u * v * v;
        U2[i] = u + (Du * lu * 0.8 - uvv + F * (1 - u)); V2[i] = v + (Dv * lv * 0.8 + uvv - (F + k) * v);
      } }
    [U, U2] = [U2, U]; [V, V2] = [V2, V];
  }
  let lo = 1e9, hi = -1e9; for (let i = 0; i < V.length; i++) { lo = Math.min(lo, V[i]); hi = Math.max(hi, V[i]); }
  const out = new Uint8Array(w * h * 4), val = (x, y) => (V[((y + h) % h) * w + ((x + w) % w)] - lo) / (hi - lo + 1e-9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, gx = (val(x + 1, y) - val(x - 1, y)) * 2, gy = (val(x, y + 1) - val(x, y - 1)) * 2; out[o] = Math.round(val(x, y) * 255); out[o + 1] = Math.round(Math.max(0, Math.min(1, gx * 0.5 + 0.5)) * 255); out[o + 2] = Math.round(Math.max(0, Math.min(1, gy * 0.5 + 0.5)) * 255); out[o + 3] = 255; }
  return out;
}
