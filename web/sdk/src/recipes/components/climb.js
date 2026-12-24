// Climbers in a component: the palettes a mass takes its bract colours from, and the frame that puts a component on any surface. A climber part is a botany climber (flora.js buildClimber) grown in a wall frame { origin, right, up, normal, w, h } that the part's place and turn give, in the component's own space. bractsOf(palette, pick, seed, lens) -> [bract, bract2]: the component's foot at `point`, its +Z out along `normal`, its +Y the `up` hint laid onto the surface (any surface: a role's face, an attribute's sample, a recipe's wall frame); c.placeOn({ point, normal, up }) applies it frameSurface(frame, at = 0.5) -> { point, normal, up } for a recipe wall frame (gap-lane wallFrames(), a house's walls), `at` along its width

export const BRACT_PALETTES = {
  magenta: [['#d6246e', '#f0589a'], ['#c81e64', '#e84a90'], ['#b91c5e', '#de4486'], ['#d42a78', '#f066a6']],
  orange: [['#f06a22', '#ffa04a'], ['#e85a1c', '#fb8c3c'], ['#f27a2c', '#ffb25a'], ['#e0641e', '#f89848']],
  white: [['#f1ece4', '#fffdf8'], ['#ece4da', '#fbf5ec'], ['#f4eee8', '#ffffff'], ['#e8e2d8', '#f8f2e8']],
};
BRACT_PALETTES.mixed = [BRACT_PALETTES.magenta[0], BRACT_PALETTES.orange[0], BRACT_PALETTES.magenta[2], BRACT_PALETTES.white[0], BRACT_PALETTES.orange[2], BRACT_PALETTES.magenta[1]];
export const PALETTE_NAMES = ['magenta', 'orange', 'white', 'mixed'];

const h2r = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) / 255);
const r2h = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const hash = (a, b) => { let h = (Math.imul(a | 0, 2654435761) ^ Math.imul(b | 0, 40503)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/* the bract pair for one instance: `pick` (its index in the mass) and `seed` choose inside the palette; */
export function bractsOf(palette, pick = 0, seed = 1, lens = null) {
  if (Array.isArray(lens) && lens.length) { const c = lens[Math.floor(hash(seed, pick) * lens.length) % lens.length]; return [c, r2h(h2r(c).map((v) => v + (1 - v) * 0.28))]; }
  const P = BRACT_PALETTES[palette] ?? BRACT_PALETTES.magenta, k = palette === 'mixed' ? (pick + Math.floor(hash(seed, 7) * P.length)) % P.length : Math.floor(hash(seed, pick + 11) * P.length) % P.length;
  return P[k];
}

const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a 3x4 matrix (rows) placing a component's foot on a surface: +Z along the normal, +Y the up hint laid onto the surface (a ceiling or a floor takes +Y from world Z) */
export function surfaceFrame(point, normal, up = [0, 1, 0]) {
  const z = unit(normal); let u = up; const d = u[0] * z[0] + u[1] * z[1] + u[2] * z[2]; u = [u[0] - z[0] * d, u[1] - z[1] * d, u[2] - z[2] * d];
  if (Math.hypot(u[0], u[1], u[2]) < 1e-3) u = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const y = unit(u), x = cross(y, z);
  return [x[0], y[0], z[0], point[0], x[1], y[1], z[1], point[1], x[2], y[2], z[2], point[2]];
}
/** a recipe wall frame as a surface: a point on its foot (`at` along its width), its normal and up */
export const frameSurface = (f, at = 0.5) => ({ point: [0, 1, 2].map((i) => f.origin[i] + f.right[i] * f.w * at), normal: f.normal, up: f.up });
