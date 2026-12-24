// living/reckon.js: HOW TALL AND HOW WIDE a genome will stand, reckoned from its knobs, nothing grown. A copy is drawn at its mesh's own metres (coral/members.js placedScale, `natural`), so this number only spaces a carpet and picks a proxy; the Library's own items read their measured size (sizes.js). reckon(genome) -> { h, k } h metres, k the crown's radius over the height
import { resolve, atStage } from './knobs.js';
const cl = (x, a, b) => Math.min(b, Math.max(a, x));
/** a line of length L: how high it gets, how far out it reaches */
function line(K, L) { let a = Math.abs(K.lean), x = 0, y = 0, top = 0, out = 0; const n = 10, h = L / n; for (let i = 1; i <= n; i++) { const t = i / n; a += (Math.abs(K.bend) * (0.5 + t) + Math.abs(K.curl) * 3 * t * t) / n; let dx = Math.sin(a), dy = Math.cos(a) - K.droop * (0.4 + 1.6 * t) * 0.8; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; x += dx * h; y = Math.max(0, y + dy * h); top = Math.max(top, y); out = Math.max(out, Math.abs(x)); } return [Math.max(top, L * 0.34), out]; }
function box(K0) {
  const K = atStage(K0), S = K.size; let h, r;
  if (K.borrow) { h = S; r = S * 0.45; }
  else if (K.plan === 'radial') { const body = S * K.bodyH, L = S * K.reach, a = cl(0.1 + K.open * 1.5, 0, 1.55); h = body + L * Math.max(0.12, Math.cos(a) * 0.9) + (K.symmetry === 'helix' ? L * K.coneH * 0.6 : 0); r = S * K.girth * 0.5 + L * Math.max(Math.sin(a), 0.25) * 0.92; }
  else if (K.plan === 'strap' && K.fan > 0) { const [y, x] = line(K, S), w = S * Math.sin(Math.min(K.fan / 2, Math.PI / 2)) * 0.95; h = y; r = Math.max(x, w); }
  else if (K.forks > 0 && !(K.plan === 'stem' && K.dominance >= 0.5)) { const [y, x] = line(K, S), t = K.splitAt, wide = cl((K.spread / 2) * (1 + 0.35 * (K.forks - 1)), 0, 1.5), f = 1 - K.irregular * 0.12; h = y * (t + (1 - t) * Math.max(0.35, Math.cos(wide))) * f; r = x * 0.8 + S * (1 - t) * Math.sin(wide) * 0.8 * f; }
  else { const [y, x] = line(K, S); h = y; r = x + (K.plan === 'tube' ? S * K.girth * 0.5 * (1 + Math.max(0, K.belly * 0.6, K.flare * 0.8)) : S * K.girth * 0.5); if (K.forks > 0) r = Math.max(r, S * (1 - K.splitAt) * K.falloff * Math.sin(cl(K.spread, 0, 1.57)) * 0.75); if (K.fill > 0 && K.plan === 'stem') { r = Math.max(r, S * 0.5 * K.fill); h = Math.max(h, S * 0.95); } }
  for (const g of K.guests) { const [gh, gr] = box({ ...g, size: g.size * S, guests: g.guests ?? [] }), out = Math.max(gh, gr); if (g.at === 'surface') r += out * 0.6; else if (g.at === 'foot') { h = Math.max(h, gh); r = Math.max(r, gr); } else { h += (g.at === 'inside' ? 0.5 : 0.55) * gh; r += out * 0.45; } }
  if (K.count > 1) { const s = K.splay * 0.6; h *= Math.max(0.6, Math.cos(s) * 0.98); r = r * 0.95 + S * K.clump * 0.95 + h * Math.sin(Math.min(1.4, s)); } return [h + (K.lift ?? 0) * S, r];
}
/* what the sketch leaves out (the tallest of a crowd, a body the ground holds up), measured once over the items and 60 Wild rolls against the low level */
const TRIM = { stem: [1.42, 1.1], strap: [1.6, 0.72], tube: [1.4, 0.8], radial: [1.18, 1.2] };
export function reckon(genome) { const K = resolve(genome), [h, r] = box(K), H = Math.max(0.01, h * TRIM[K.plan][0]), wide = Math.max(r * TRIM[K.plan][1], K.hold === 'none' ? 0 : K.holdSize * K.size * 0.6); return { h: +H.toFixed(3), k: +(wide / H).toFixed(3) }; }
