// cloud-placed.js: A SINGLE CLOUD PLACED IN THE SCENE. Pure JS (no three.js, no DOM). One cloud path: a placed cloud is the SAME record as the Clouds tool's (cloud-layer.js: { kind: 'clouds', preset, knobs }, the nine presets of cloud-presets.js, the same knob names and ranges) plus WHERE it is: rec.at = { x, y, z, yaw, size }. The Clouds tool's one sky layer has no `at`; a record with `at` is a placed cloud (kept in scene.json adds[] under its own id 'cloud-N'). It is drawn by the existing puffs engine (clouds-puffs.js, kind 'cumulus'), all placed clouds by ONE instance of it (cloud-placed-host.js): one set of materials however many clouds there are. PLACED_PRESETS the presets a placed cloud offers (fair, towering, golden, pastel, cotton, storm, overcast, mist: ids of cloud-presets.js) PLACED_SCHEMA the card's knob table: the shared knob names where they exist (pDensity, pSoftness, pLobes, light) plus size, height, seed, colour (shape of cloud-layer.js CLOUD_LAYER_SCHEMA) placedCloudSpec({ id, preset, knobs, at, seed, colour, from }) -> the record placedValues(rec) -> every value (the preset's, then the record's knobs) isPlaced(rec) cloudShape(rec, lod) -> { points, seeds, tints, dens, soft, n } the puffs of this cloud in world metres (points: x, y, z, radius per puff; lod 1 = a third of the puffs, each bigger: the same silhouette) with `form` [x, y, z, yaw, wide, tall, deep, clear]: how the whole cloud is stretched about its place cloudExtent(rec) -> { w, h, d } in metres, as drawn placeHeight(preset) -> how high a new one of this kind floats lodOf(dist, size, was) -> 0 | 1 cloudCost(rec, dist, { w, h, fov, steps, res, clusters }) -> the march cost at a distance fit(ref) -> { preset, knobs, size, colour, why } | null (the C9 contract)
import { presets as SKY, placedOnly, resolve, puffsCumulus, knobs as PLAIN } from './cloud-presets.js';
import { mulberry32Raw } from '../attrs/noise.js';

export const PLACED_PRESETS = ['fair', 'towering', 'golden', 'pastel', 'cotton', 'storm', 'overcast', 'mist'];
const presets = { ...SKY, ...placedOnly };
export const placedKind = (id) => presets[id] ?? null;   // the preset behind a kind (the sky's, or a placed-only one)
export const PLACED_NAMES = Object.fromEntries(PLACED_PRESETS.map((id) => [id, presets[id].name.replace(/ cumulus$/i, '').replace(/^Fair-weather$/, 'Cumulus')]));
const TINT = { fair: '#ffffff', towering: '#fbfcff', golden: '#fff0d6', pastel: '#ffe6ef', cotton: '#ffc9dc', storm: '#9ea6b3', overcast: '#d3d7de', mist: '#e8eef0' };
const SIZE = { fair: 140, towering: 220, golden: 150, pastel: 150, cotton: 110, storm: 260, overcast: 320, mist: 320 };
/** what a kind starts with besides its size and colour: wide, tall, deep (stretch about its place), clear (m round the eye that thin out), height (m above the ground); absent = 1, 1, 1, an eighth of its size, 70 */
const FORM = { mist: { tall: 0.2, clear: 25, height: 2 } }, form0 = (p, k, size) => FORM[p]?.[k] ?? (k === 'clear' ? Math.round(size * 0.12) : 1);   // clear: now it thins out over about a puff
export const placeHeight = (preset) => FORM[preset]?.height ?? 70;
const R2 = (v) => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const say = (k) => PLAIN.find((p) => p.key === k);
/** the knobs a placed cloud has, each from the shared table (cloud-presets.js knobs) with the word a card shows */
const SHARED = [['pLobes', 'Puffiness', 'basic'], ['pDensity', 'Density', 'basic'], ['pSoftness', 'Softness', 'basic'], ['light', 'Brightness', 'basic']];
export const PLACED_SCHEMA = {
  preset: { type: 'string', default: 'fair', enum: PLACED_PRESETS, desc: 'the kind of cloud: ' + PLACED_PRESETS.map((id) => presets[id].name.toLowerCase()).join(', '), plain: 'Kind', tier: 'essential', words: ['cumulus cloud', 'puffy cloud', 'towering cumulus', 'cotton candy cloud', 'storm cloud'] },
  size: { type: 'number', default: 140, min: 10, max: 600, step: 1, desc: 'How wide the cloud is, in metres.', plain: 'Size', tier: 'essential', words: ['big cloud', 'small cloud'], at: true },
  wide: { type: 'number', default: 1, min: 0.1, max: 4, step: 0.01, desc: 'Stretches it from side to side: 1 is as wide as its size.', plain: 'Width', tier: 'essential', words: ['wide cloud', 'narrow cloud'], at: true, stretch: true },
  tall: { type: 'number', default: 1, min: 0.05, max: 4, step: 0.01, desc: 'Stretches or flattens it upward: 1 is as tall as its kind.', plain: 'Height', tier: 'essential', words: ['tall cloud', 'flat cloud', 'low mist'], at: true, stretch: true },
  deep: { type: 'number', default: 1, min: 0.1, max: 4, step: 0.01, desc: 'Stretches it from front to back: 1 is as deep as its size.', plain: 'Depth', tier: 'essential', words: ['deep cloud', 'long bank of cloud'], at: true, stretch: true },
  height: { type: 'number', default: 60, min: 0, max: 600, step: 1, desc: 'How high its base floats above the ground, in metres.', plain: 'Above ground', tier: 'essential', words: ['low cloud', 'high cloud'], at: true },
  ...Object.fromEntries(SHARED.map(([k, plain, tier]) => { const p = say(k); return [k, { type: 'number', default: resolve('fair')[k], min: k === 'light' ? 0.3 : k === 'pDensity' ? 0.02 : p.min, max: k === 'light' ? 1.5 : p.max, step: p.step, desc: p.say, plain, tier, words: [plain.toLowerCase(), p.label] }]; })),
  clear: { type: 'number', default: 17, min: 0, max: 120, step: 1, desc: 'How many metres round you it thins out, so you can see where you walk inside it.', plain: 'Clear around you', tier: 'basic', words: ['walk through the mist'], at: true },
  seed: { type: 'number', default: 1, min: 1, max: 999, step: 1, desc: 'The shape of this cloud: another number, another cloud.', plain: 'Shape', tier: 'essential', words: ['another cloud'], at: true },
  colour: { type: 'colour', default: '#ffffff', desc: 'The colour of the cloud in light.', plain: 'Colour', tier: 'essential', words: ['pink cloud', 'grey cloud', 'golden cloud'] },
};
export const PLACED_KNOB_KEYS = SHARED.map((s) => s[0]);

export const isPlaced = (rec) => rec?.kind === 'clouds' && !!rec.at;
const base = (preset) => ({ ...resolve(preset), ...(presets[preset]?.puffs ? {} : puffsCumulus) });
export const placedValues = (rec) => ({ ...base(presets[rec?.preset] ? rec.preset : 'fair'), ...(rec?.knobs ?? {}) });

/** the record: the preset and only the knobs that differ from it, each held to its range; `at` is where it floats */
export function placedCloudSpec({ id = 'cloud-1', preset = 'fair', knobs = {}, at = {}, seed, colour, from = null } = {}) {
  const p = presets[preset] && PLACED_PRESETS.includes(preset) ? preset : 'fair', b = base(p), k = {};
  for (const [key, v] of Object.entries(knobs ?? {})) { const d = PLACED_SCHEMA[key]; if (!d || d.at || d.type !== 'number' || !Number.isFinite(+v)) continue; const x = R2(clamp(+v, d.min, d.max)); if (Math.abs(x - b[key]) > 1e-6) k[key] = x; }
  const sz = PLACED_SCHEMA.size, ht = PLACED_SCHEMA.height;
  const rec = { kind: 'clouds', id, name: presets[p].name, preset: p, knobs: k, seed: Math.round(clamp(+seed || 1, 1, 999)), colour: /^#[0-9a-f]{6}$/i.test(colour ?? '') ? colour.toLowerCase() : TINT[p],
    at: { x: R2(+at.x || 0), y: R2(+at.y || 0), z: R2(+at.z || 0), yaw: R2(+at.yaw || 0), size: R2(clamp(+at.size || SIZE[p], sz.min, sz.max)) } };
  for (const k of ['wide', 'tall', 'deep', 'clear']) { const d = PLACED_SCHEMA[k], v = at[k] == null ? NaN : R2(clamp(+at[k], d.min, d.max)); if (Number.isFinite(v) && v !== form0(p, k, rec.at.size)) rec.at[k] = v; }   // kept only when it differs from its kind: a save from before reads and writes as it was
  void ht; if (from) rec.from = from; return rec;
}

// ---- the shape ---------------------------------------------------------------------------------------------------
const rng = (seed) => { let s = (Math.imul(seed >>> 0, 2654435761) + 0x9E3779B9) | 0; return mulberry32Raw(s); };
/** how tall and how stretched this kind heaps: from the preset's depth over its width, flat for sheets */
const formOf = (preset) => { const s = presets[preset]?.sky ?? {}, ratio = (s.depth ?? 1.5) / (s.size ?? 1.5), flat = s.flat ?? 0; return { tall: clamp(0.3 + 0.17 * ratio, 0.28, 0.95) * (1 - 0.7 * flat), stretch: 1 + 0.5 * flat + (preset === 'towering' || preset === 'storm' ? -0.15 : 0.1) }; };

/** how the cloud is stretched about its place, and how far round the eye it thins */
export const formOfRec = (rec) => { const A = rec.at, p = rec.preset, v = (k) => A[k] ?? form0(p, k, A.size); return { wide: v('wide'), tall: v('tall'), deep: v('deep'), clear: v('clear') }; };
/** a form's stretch in JS: world offset to the puffs' own space (inv) and back (fwd); the shader does the same */
export const formInv = (f, x, y, z) => { const c = Math.cos(f[3]), s = Math.sin(f[3]), a = (x * c - z * s) / f[4], b = (x * s + z * c) / f[6]; return [a * c + b * s, y / f[5], b * c - a * s]; };
export const formFwd = (f, x, y, z) => { const c = Math.cos(f[3]), s = Math.sin(f[3]), a = (x * c - z * s) * f[4], b = (x * s + z * c) * f[6]; return [a * c + b * s, y * f[5], b * c - a * s]; };
/** how big it is as drawn, m */
export function cloudExtent(rec) { const s = cloudShape(rec), f = formOfRec(rec); let lo = 1e9, hi = -1e9; for (let i = 0; i < s.n; i++) { lo = Math.min(lo, s.points[i * 4 + 1] - s.points[i * 4 + 3]); hi = Math.max(hi, s.points[i * 4 + 1] + s.points[i * 4 + 3]); } return { w: rec.at.size * f.wide, h: (hi - lo) * f.tall, d: rec.at.size * f.deep }; }

export function cloudShape(rec, lod = 0) {
  const v = placedValues(rec), A = rec.at, W = A.size, Rw = W / 2, form = formOf(rec.preset), p = clamp(v.pLobes / 1.5, 0, 1), r = rng(rec.seed ?? 1);
  const bank = rec.preset === 'mist', N = Math.round(bank ? lerp(5, 12, p) : lerp(5, 30, p)), raw = []; let sq = 0;   // a bank of mist: a few wide puffs spread evenly over the whole width, so they run into one sheet
  if (bank) for (let i = 0; i < N; i++) { const a = i * 2.39996 + r() * 0.7, rr = Rw * Math.sqrt((i + 0.3) / N) * (0.85 + 0.3 * r()), rad = Rw * lerp(0.95, 0.6, p) * (0.8 + 0.4 * r()); raw.push({ x: Math.cos(a) * rr, y: rad * 0.35 * ((sq += 0.618) % 1), z: Math.sin(a) * rr, rad, sd: r(), tj: [r() - 0.5, r() - 0.5, r() - 0.5] }); }
  else for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2, rr = i === 0 ? 0 : Rw * form.stretch * Math.pow(r(), 0.65), x = Math.cos(a) * rr, z = Math.sin(a) * rr / form.stretch, d = Math.sqrt(Math.max(0, 1 - (rr / (Rw * form.stretch)) ** 2));
    const rad = Rw * lerp(0.46, 0.2, p) * (0.55 + 0.6 * d) * (0.8 + 0.4 * r()) * (i === 0 ? 1.15 : 1), y = rad * 0.6 + W * form.tall * Math.pow(d, 1.2) * (i === 0 ? 0.6 : 0.25 + 0.75 * r());
    raw.push({ x, y, z, rad, sd: r(), tj: [r() - 0.5, r() - 0.5, r() - 0.5] });
  }
  let ext = 1e-6; for (const q of raw) ext = Math.max(ext, Math.hypot(q.x, q.z) + q.rad);
  const k = Rw / ext; raw.sort((a, b) => b.rad - a.rad);
  const use = lod ? raw.slice(0, Math.max(3, Math.ceil(raw.length / 3))) : raw, grow = lod ? 1.45 : 1, n = use.length;
  const points = new Float32Array(n * 4), seeds = new Float32Array(n), tints = new Float32Array(n * 3), dens = new Float32Array(n), soft = new Float32Array(n);
  const c = Math.cos(A.yaw), s = Math.sin(A.yaw), col = hexRGB(rec.colour ?? TINT[rec.preset]), br = v.light;
  use.forEach((q, i) => {
    const x = q.x * k, z = q.z * k;
    points.set([A.x + x * c + z * s, A.y + q.y * k, A.z - x * s + z * c, q.rad * k * grow], i * 4); seeds[i] = q.sd;
    for (let ch = 0; ch < 3; ch++) tints[i * 3 + ch] = clamp(col[ch] * br, 0, 1) - 1 + q.tj[ch] * 0.03;   // the system's own colour is white: the tint is the offset to this cloud's colour
    dens[i] = v.pDensity / 1.4; soft[i] = clamp(v.pSoftness, 0.02, 1);                                      // the system runs density 1.4 and softness 1: per-cloud factors
  });
  const f = formOfRec(rec); return { points, seeds, tints, dens, soft, n, form: [A.x, A.y, A.z, A.yaw, f.wide, f.tall, f.deep, f.clear, rec.preset === 'mist' ? 1 / W : 0] };   // the last: a bank of mist (its noise goes by its size), or 0 for a cloud
}
function hexRGB(h) { const c = (i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) / 255, lin = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return [lin(c(0)), lin(c(1)), lin(c(2))]; }

/** the level for a distance: near (all puffs) or far (a third, each bigger); a band between the two switches so a cloud at the edge does not flicker */
export const lodOf = (dist, size, was = 0) => (was ? (dist < size * 4.5 ? 0 : 1) : (dist > size * 6 ? 1 : 0));

/** the march cost of one cloud at a distance (half-resolution march, `steps` samples a pixel, the proxies of its clusters): pixels covered, samples, triangles drawn */
export function cloudCost(rec, dist, { w = 1920, h = 1080, fov = 50, steps = 5, res = 0.5, clusters = null } = {}) {
  const f = formOfRec(rec), R = rec.at.size * Math.max(f.wide, f.deep, f.tall) / 2 * 1.15, rpx = R / (Math.max(1, dist) * 2 * Math.tan((fov * Math.PI) / 360)) * h, area = Math.min(w * h, Math.PI * rpx * rpx) * res * res;
  const lod = lodOf(dist, rec.at.size, 0), n = clusters ?? Math.ceil(cloudShape(rec, lod).n / 2.2);
  return { lod, px: Math.round(area), samples: Math.round(area * steps), clusters: n, tris: n * 180 * 3 };
}

/* THE FIT: the photo's sky read into a placed cloud's kind and look; null when the photo shows no cloud and the words name none. ref = { words, cover, cloud [r, g, b] 0..255, sky, width (m) } */
export function fit(ref = {}) {
  const t = String(ref?.words ?? '').toLowerCase(), why = [];
  let preset = /\bmist|\bfog/.test(t) ? 'mist' : /cotton|candy/.test(t) ? 'cotton' : /pastel|dreamy/.test(t) ? 'pastel' : /storm|thunder/.test(t) ? 'storm' : /overcast|grey sky/.test(t) ? 'overcast' : /tower|billow/.test(t) ? 'towering' : /golden|sunset|dusk/.test(t) && /cloud/.test(t) ? 'golden' : /cumul|puffy|fluffy|cloud/.test(t) ? 'fair' : null;
  if (preset) why.push('the words: ' + preset);
  const c = ref?.cloud, cov = ref?.cover == null ? null : +ref.cover; if (!preset) { if (cov == null || cov < 0.03) return null; preset = 'fair'; why.push('the photo shows cloud'); }
  let colour = TINT[preset], knobs = {};
  if (c) { const hx = '#' + c.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join(''); colour = hx; why.push('colour from the photo\'s cloud ' + hx); const l = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; knobs = { light: R2(clamp(0.6 + l * 0.6, 0.3, 1.5)) }; }
  return { preset, knobs, size: ref?.width ? clamp(+ref.width, 10, 600) : SIZE[preset], colour, why };
}
export const sizeOf = (preset) => SIZE[preset] ?? 140;
export const tintOf = (preset) => TINT[preset] ?? '#ffffff';
