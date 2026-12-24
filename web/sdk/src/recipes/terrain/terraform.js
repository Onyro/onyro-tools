// terraform.js: THE LAND RESHAPED TO FIT WHAT IS PLACED, BY HIS CHOICE HOW MUCH. One shared step for every big placed item (a lake's basin, a river's channel, later a settlement's platform and terraces): the item gives its target land on a local grid, and - `shape` (0 to 1, default 0.75; the knob SHAPE_KNOB on the item's card): 0 fits the item to the land as it is, 1 reshapes the land fully to the item's target; - the blend: h = h0 + (target - h0) * amount * weight, where `keep` cells (the water, the plot) always reach their target so the item works at any amount; - a local erosion pass (terrain/erosion.js, the droplet model) over the changed band only, by the amount, so a cut reads as worn ground and not a stamp; - the change measured (changeOf): the area moved, the deepest cut, the highest fill, and whether it is big enough to ask first. Pure JS, no three.js: const h = terraformGrid({ h0, target, nx, nz, c, amount, keep, weight, erosion, seed }) -> Float32Array (the reshaped land on that grid) const ch = changeOf(h0, h, c, { mask }) -> { area, cut, fill, volume, big }
import { erode } from './erosion.js';

export const SHAPE_DEFAULT = 0.75;
/** the knob every placed item that reshapes the land carries (the shared shape, sdk/src/materials/schema.js) */
export const SHAPE_KNOB = { type: 'number', default: SHAPE_DEFAULT, min: 0, max: 1, desc: 'how much the land is reshaped to fit it (0: it fits the land as it is; 1: the land is reshaped fully)', words: ['shape the land', 'reshape', 'carve the land', 'fit the land as it is', 'leave the land'], tier: 'essential', group: 'terraform', rebuilds: 'local' };
/** a record's amount: rec.shape, else rec.knobs.shape, else the default; 0..1 (a percentage over 1 is read as one) */
export function shapeOf(rec) {
  const v = rec?.shape ?? rec?.knobs?.shape; let a = Number.isFinite(+v) && v !== null && v !== '' ? +v : SHAPE_DEFAULT; if (a > 1) a /= 100;
  return Math.min(1, Math.max(0, a));
}
export const BIG_CHANGE = { area: 4000, height: 2.5 };

/** Blend the target land into the ground. weight (optional Float32Array 0..1): how far each cell may follow the target (the item's own fade); keep (optional Uint8Array): cells that reach the target at any amount.
 *  erosion (0..1): the local erosion pass's strength, times the amount; it runs on the changed band only and never moves a kept cell. */
export function terraformGrid({ h0, target, nx, nz, c = 1, amount = SHAPE_DEFAULT, keep = null, weight = null, erosion = 0.5, seed = 7 }) {
  const NC = nx * nz, h = new Float32Array(NC), a = Math.min(1, Math.max(0, amount));
  for (let k = 0; k < NC; k++) { const w = keep?.[k] ? 1 : a * (weight ? weight[k] : 1); h[k] = h0[k] + (target[k] - h0[k]) * w; }
  const e = Math.min(1, Math.max(0, erosion)) * a; if (e <= 0.02 || NC < 64) return h;
  /* the band that changed (and two cells round it), as a soft mask */
  const band = new Float32Array(NC); let n = 0;
  for (let k = 0; k < NC; k++) if (Math.abs(h[k] - h0[k]) > 0.05) { band[k] = 1; n++; }
  if (!n) return h;
  for (let pass = 0; pass < 2; pass++) { const b2 = band.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (b2[k] >= 1) continue; const m = Math.max(b2[k - 1], b2[k + 1], b2[k - nx], b2[k + nx]); if (m > 0) band[k] = Math.max(band[k], m * 0.6); } }
  /* droplets over a copy; the result taken back on the band only */
  const work = h.slice(), drops = Math.min(600000, Math.round(0.8 * e * NC));   /* attempts: a drop starts only where the band is (erode's where), so about 0.8 x e drops a changed cell */
  if (n * e > 50) erode(work, nx, nz, { drops, seed, where: (i, j) => band[j * nx + i], erode: 0.25 + 0.2 * e, deposit: 0.3, steps: Math.min(60, Math.max(12, Math.round(30 / Math.max(0.5, c / 2)))) });
  for (let k = 0; k < NC; k++) if (!keep?.[k] && band[k] > 0) h[k] += (work[k] - h[k]) * band[k] * Math.min(1, 0.4 + 0.6 * e);
  return h;
}

/** what the reshape did: the area that moved by more than 0.25 m (m²), the deepest cut and highest fill (m), the volume moved (m³), and whether it is big (ask first) */
export function changeOf(h0, h, c = 1, { mask = null } = {}) {
  let cells = 0, cut = 0, fill = 0, vol = 0;
  for (let k = 0; k < h.length; k++) { if (mask && !mask[k]) continue; const d = h[k] - h0[k]; if (Math.abs(d) > 0.25) cells++; if (-d > cut) cut = -d; if (d > fill) fill = d; vol += Math.abs(d); }
  const area = cells * c * c, r = (v) => Math.round(v * 10) / 10;
  return { area: Math.round(area), cut: r(cut), fill: r(fill), volume: Math.round(vol * c * c), big: area > BIG_CHANGE.area && Math.max(cut, fill) > BIG_CHANGE.height };
}
