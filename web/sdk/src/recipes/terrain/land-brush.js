// land-brush.js: THE LAND BRUSH. Paint where a style (Alps, Dolomites, karst, dunes...) shows and the land there takes on that character, on top of the land that is there. Pure JS (no three.js), CPU. One record per painted style: recipes.landscape.landforms[] = { id, style, strokes: [{ pts: [[x, z]...], r, strength, erase?, height? }], knobs: { height, amount, scale, detail, creep } } style a landform id (LANDFORMS in landforms/landform-knobs.js: alps, dolomites, scottish-highlands, guilin-karst, namib-dunes, tuscan-hills...); its knobs (ridged, sharpness, terraces, strata, karst, dunes) set the character strokes stored as strokes, never pixels (small, editable, saved as they are); a stroke is a range that FOLLOWS ITS PATH, whatever its shape: the main ridge runs along the path, peaks and saddles are spaced along it, spurs and side valleys branch off across it, strata and folds lie along it, the falloff is across it into foothills. A closed loop makes a ring, a short dab a single peak or massif, a whole-terrain stroke (wholeArea) the style's relief everywhere. Erase strokes take away. height metres (the brush card's Height, 5.. 800): how tall the range stands above the land under it (per stroke, else the record's knob, else the style's own by the stroke's width) strength 0.. 1: how much of the style's character shows (0: a smooth rounded ridge of that height; 1: peaks, saddles, spurs, crags, towers) The land under it stays the base (the range is added); the edge falls off into foothills, softened (creep). Lakes, falls and rivers are solved after the brush, on the new land. FEATURES: each stroke carries feature (FEATURES below), its Height or Depth in metres (height), its Width (r = half-width) and its Strength; the record's style stays the character on top. range (the default, above); hill (a dab or short stroke, rounded); ridge (one sharp continuous crest); plateau (a flat top, a scarp with ledges, a talus apron); valley (carves down: soft sides, a floor that runs downhill from the stroke's higher end, a river-ready channel along it: terrain.brush.channels()); flatten (to the level under the stroke's first point, or stroke.level); raise and lower (general, smooth, they add up). Ranges max together, valleys and lower cut, flatten blends, in stroke order. ERODE: feature 'erode' with talus (deg), gully (0..1), spread (0..1) or a preset (ERODE_PRESETS: soft-hills, alpine, desert-mesa, volcanic). Under the brush only, by its falloff: slopes over the talus slump, raindrops cut gullies, the soil spreads into foothills, the mass kept (terrain/brush-erode.js). Raise takes maxSlope (deg): the raised land settles to that angle by the same relax. API landformSpec({ id, style, knobs }) -> { id, style, strokes: [], knobs } beginStroke(lf, { r, strength, erase, height }) / addPoints(lf, [[x, z]...]) / endStroke(lf) / undoStroke(lf) / wholeArea(lf, { x, z, r } | null, strength) landBrush(landforms, baseAt) -> { heightAt, maskAt(id, x, z), entries, update(lf) -> { ms, dirty }, segment(lf) -> { ms, dirty } (only the last segment's box), remove(id) } patchCellFor(r) -> the fine ground's cell for a stroke of half-width r (lake-draw.js groundPatch: fine near small strokes, coarser for big ranges) brushLedger(scene, lf, ledger) -> land.landform.<id> (from: landform <id>) LAND_BRUSH_SCHEMA, styleOf(id), brushStyleFor(words) TIPS: a stroke may carry a height-field tip (terrain/land-tips.js: tip, tipAmt, tipScale, tipSeed) that reshapes the profile of a range, hill, ridge or plateau along the stroke; none (Round) is today's stroke exactly FILL: a stroke with fill: true and a closed outline in pts (a coastline) raises everything inside it; inset (m) sets where the falloff starts (terrain/islands.js)
import { knobs as LF_KNOBS, resolve, LANDFORMS, landformFor } from './landforms/landform-knobs.js';
import { landGridCell } from './land-limits.js';
import { benchProfile, benchLevelAt, cumOf } from './land-bench.js';
import { obsidianShape } from './obsidian-shape.js';
import { duneShape } from './dune-field.js';
import { erodeGrid, relaxGrid, smoothGrid, ERODE_PRESETS, ERODE_SCHEMA, erodeKnobs } from './brush-erode.js';
import { landCache, stableHash, canon } from './land-cache.js';
import { erodeInWorker, erodeBusy } from './erode-async.js';
import { landLayer } from './land-erode-all.js';
/* live: true while a live edit (update, remove) builds, so a missed Erode pass goes to the worker; done(landformId): the worker has the real grid, build that landform again; off: always on the page (tests) */
export const ERODE_ASYNC = globalThis.__erodeAsync ??= { live: false, off: false, done: null };
export { erodeBusy };

export const LAND_DEFER = globalThis.__landDefer ??= { on: false };
import { tipFor, tipApply, tipFields, tipPoints, tipKind, tipAmtDefault, LAND_TIPS, PROFILE_TIPS } from './land-tips.js';
import { noise2 as noise2S } from '../../attrs/noise.js';
export { LAND_TIPS, PROFILE_TIPS, tipFields, tipPoints, tipKind, tipAmtDefault };
export { ERODE_PRESETS, ERODE_SCHEMA, erodeKnobs };

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const r2 = (v) => Math.round(v * 100) / 100;
const AREA_R = 3000, REACH = 1.7;
/* a range's peaks (along up to 1.05) and fine relief stand a few % over its Height; this brings the measured peak to the slider's metres */
const RANGE_FIT = 0.95;
void LF_KNOBS;

export const LAND_BRUSH_SCHEMA = {
  height: { type: 'number', default: 0, min: 0, max: 1500, unit: 'm', desc: 'how tall the range stands above the land (0: the style\'s own for the stroke\'s width)', words: ['taller', 'higher mountains', 'lower', 'a 300 m range'], tier: 'essential', group: 'land-brush' },
  amount: { type: 'number', default: 1, min: 0, max: 2, desc: 'how strongly the style shapes the land under the strokes', words: ['stronger', 'more dramatic', 'subtler', 'a hint of'], tier: 'essential', group: 'land-brush' },
  scale: { type: 'number', default: 1, min: 0.3, max: 3, desc: 'the size of the style\'s forms (peaks, crags, towers, dunes) against the default', words: ['bigger forms', 'smaller forms', 'finer'], tier: 'essential', group: 'land-brush' },
  detail: { type: 'number', default: 1, min: 0, max: 2, desc: 'how much fine relief rides on the forms', words: ['rougher', 'smoother', 'more detail'], tier: 'more', group: 'land-brush' },
  creep: { type: 'number', default: 0.5, min: 0, max: 1, desc: 'how softly the range falls into the land round it (foothills, erosion and creep across the border)', words: ['soft edge', 'hard edge', 'blended'], tier: 'more', group: 'land-brush' },
};
const knobsOf = (lf) => { const o = {}; for (const [k, d] of Object.entries(LAND_BRUSH_SCHEMA)) o[k] = Number.isFinite(+lf?.knobs?.[k]) ? Math.min(d.max, Math.max(d.min, +lf.knobs[k])) : d.default; return o; };

/** the style's character, brought to the scene's scale (metres): wavelength, amplitude, and the forms it has */
/* SHAPE STYLES, a style that is a whole height function of ours (one-land.js's members) rather than a landform's character: the land takes its height where painted, by the stroke's falloff; no fine relief, no GPU bake */
/* the Dune Lab's two presets; their knobs (duneRelief, duneAngle, duneSpacing, duneSkew, duneHorn, duneJoin, duneSeed) ride in the record's knobs, so make takes them */
const SHAPES = { 'obsidian-hills': { name: 'Obsidian hills', make: () => obsidianShape() }, 'dune-white-sands': { name: 'White Sands dunes', make: (kn) => duneShape(kn, 'white-sands') }, 'dune-namib': { name: 'Namib tall crescents', make: (kn) => duneShape(kn, 'namib') } }, SHAPE_AT = new Map();
export const shapeStyle = (id) => SHAPES[String(id).replace(/^landform-/, '')] ?? null;
/** the shape's height function; its knobs (the 'dune...' keys of the record) are part of its key; at most 8 are kept, so a slider drag does not pile them up */
const shapeAt = (id, kn) => { const k = String(id).replace(/^landform-/, ''), key = k + '|' + Object.keys(kn ?? {}).filter((q) => /^dune/.test(q)).sort().map((q) => q + '=' + kn[q]).join(','); let e = SHAPE_AT.get(key); if (!e) { e = SHAPES[k].make(kn ?? {}); SHAPE_AT.set(key, e); if (SHAPE_AT.size > 8) SHAPE_AT.delete(SHAPE_AT.keys().next().value); } return e.heightAt; };
export function styleOf(id) {
  if (shapeStyle(id)) { const k = String(id).replace(/^landform-/, ''); return { id: k, name: SHAPES[k].name, shape: k, relief: 600, lambda: 100, amp: 10, ridged: 0, sharp: 0, warp: 0, karst: 0, karstH: 0, karstSp: 100, dunes: 0, duneSp: 50, duneH: 0, windDir: 0, terraces: 0, strata: 0, buttes: 0 }; }
  const L = LANDFORMS.find((l) => l.id === id || l.id === String(id).replace(/^landform-/, '')) ?? LANDFORMS.find((l) => l.id === 'tuscan-hills'), K = resolve(L.name).knobs;
  return { id: L.id, name: L.name, relief: K.relief, lambda: Math.min(140, Math.max(22, K.scale / 60)), amp: Math.min(28, Math.max(1.5, K.relief / 85)), ridged: K.ridged, sharp: K.sharpness, warp: K.warp ?? 0.4,
    karst: K.karst > 0 ? Math.min(1, K.karst / 200) : 0, karstH: Math.min(25, (K.karst ?? 0) / 9), karstSp: Math.max(10, (K.karstSpacing ?? 600) / 40), dunes: K.dunes ?? 0, duneSp: Math.max(8, (K.duneScale ?? 400) / 25), duneH: Math.min(8, (K.duneHeight ?? 60) / 12), windDir: K.windDir ?? 45,
    terraces: K.terraces ?? 0, strata: K.strata ?? 0, buttes: K.buttes ?? 0 };
}
/** a style from words ('craggy like the Dolomites' -> dolomites) */
export const brushStyleFor = (words) => landformFor(words)?.id ?? landformFor(words) ?? null;
/* the fine ground's cell for a stroke of half-width r: 0.5 m for a small stroke, up to 4 m for a big range */
export const patchCellFor = (r) => Math.min(4, Math.max(0.5, r / 30));

// ---------------------------------------------------------------- the record and its strokes
/** the features a stroke can paint (C17: each a knob set the Land mode offers; 'depth' features cut down) */
export const FEATURES = [
  { id: 'hill', name: 'Hill', depth: false, desc: 'a dab or a short stroke, rounded' },
  { id: 'range', name: 'Mountain range', depth: false, desc: 'peaks and saddles along the stroke' },
  { id: 'ridge', name: 'Ridge', depth: false, desc: 'one sharp crest along the stroke' },
  { id: 'plateau', name: 'Plateau', depth: false, desc: 'a flat top with steep, ledged sides (a mesa)' },
  { id: 'valley', name: 'Valley', depth: true, desc: 'carves down, a floor that runs downhill, a channel for a river' },
  { id: 'flatten', name: 'Flatten', depth: false, desc: 'levels the land to the height where the stroke starts' },
  { id: 'raise', name: 'Raise', depth: false, desc: 'lifts the land, smoothly' },
  { id: 'lower', name: 'Lower', depth: true, desc: 'sinks the land, smoothly' },
  { id: 'smooth', name: 'Smooth', depth: false, desc: 'Softens bumps and sharp edges' },
  { id: 'erode', name: 'Erode', depth: false, desc: 'wears the land under the brush: steep faces slump, water cuts gullies, the soil spreads into foothills' },
  { id: 'level', name: 'Level', depth: false, desc: 'brings the land to a set height (ground level 0 unless you pick another), with a soft edge' },
  { id: 'bench', name: 'Path bench', depth: false, desc: 'a level strip along the stroke at a gentle, even grade (cut into the slope, filled below), blended back over a shoulder; for paths' },
];
/*
 * LEVEL: stroke.level is the target (metres, absolute,
 * default 0). Inside the brush the land IS the target (exact at every point, not a blend of deltas: each cell keeps a multiplier a on the land under it, h = a * land + d, so a level to 0 reads 0 over
 * rough eroded ground too); the edge blends back by Soft edge. Strength is not used (a level brush levels).
 * THE SCULPT LAYER (same day; why Raise "did nothing" on the Lake): a landform with top: true is laid after everything else the brush makes, the whole-land erodes included, so a Raise, Lower or
 * Level painted there is never undone by a Flatten, a Lower or an Erode of a style painted later in the list, and an edit there rebuilds no other landform (the Lake's Dolomites took 45 s to
 * build again after one stroke, and every landform after it with it). raise strokes with own: true settle to their max slope on their own (the land under them is not relaxed).
 */
export const SCULPT_ID = 'lf-sculpt';
export const sculptSpec = () => ({ id: SCULPT_ID, style: 'tuscan-hills', top: true, strokes: [], knobs: {} });
/** the Level brush's weight across the stroke (1 inside, a soft edge out to 1.2 half-widths; soft 0 a hard edge) */
const levelW = (t, soft) => 1 - sm(0.95 - 0.65 * Math.min(1, Math.max(0, Number.isFinite(+soft) ? +soft : 0.5)), 1.2, t);
const FEAT = new Set(FEATURES.map((f) => f.id)), featOf = (s) => (FEAT.has(s?.feature) ? s.feature : 'range');
/** a feature's own Height or Depth when the stroke has none (metres, by its half-width r) */
export const featureHeight = (f, r) => ({ hill: Math.min(160, 0.45 * r), ridge: Math.min(400, 0.8 * r), plateau: Math.min(300, 0.5 * r), valley: Math.min(250, 0.35 * r), raise: Math.min(60, 0.2 * r), lower: Math.min(60, 0.2 * r), flatten: 0, smooth: 0, erode: 0, level: 0 }[f] ?? 0);
export const landformSpec = ({ id = 'landform-1', style = 'tuscan-hills', knobs = {} } = {}) => ({ id: String(id), style: styleOf(style).id, strokes: [], knobs: { ...knobs } });
/** the Erode and max-slope knobs a stroke carries (only those set) */
const strokeExtras = (feature, o) => { const e = {}; if (feature === 'erode') { if (o.preset && ERODE_PRESETS.some((p) => p.id === o.preset)) e.preset = o.preset; for (const k of Object.keys(ERODE_SCHEMA)) if (o[k] != null && Number.isFinite(+o[k])) e[k] = r2(+o[k]); }
  { const tf = o.tip ? tipFields(o.tip, { amt: o.tipAmt, scale: o.tipScale, seed: o.tipSeed }) : {}; delete tf.feature; Object.assign(e, tf); }
  if (feature === 'raise' && Number.isFinite(+o.maxSlope) && +o.maxSlope > 0) e.maxSlope = r2(Math.min(89, Math.max(10, +o.maxSlope)));
  if (feature === 'raise' && o.own) e.own = true; return e; };
export const beginStroke = (lf, { r = 12, strength = 0.7, erase = false, height = null, feature = null, level = null, ...more } = {}) => ({ ...lf, strokes: [...(lf.strokes ?? []), { pts: [], r: r2(Math.max(0.5, r)), strength: r2(Math.min(1, Math.max(0, strength))), ...(erase ? { erase: true } : {}), ...(Number.isFinite(+height) && +height > 0 ? { height: r2(+height) } : {}), ...(FEAT.has(feature) && feature !== 'range' ? { feature } : {}), ...(level !== null && Number.isFinite(+level) ? { level: r2(+level) } : {}), ...strokeExtras(feature, more) }] });
export function addPoints(lf, pts) {
  const S = [...(lf.strokes ?? [])], k = S.length - 1; if (k < 0) return lf; const s = { ...S[k], pts: [...S[k].pts] }, gap = s.r * 0.2;
  for (const p of pts) { const q = s.pts[s.pts.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= gap) s.pts.push([r2(+p[0]), r2(+p[1])]); }
  S[k] = s; return { ...lf, strokes: S };
}
/** end a stroke: thin its points (keep turns, drop points on a straight run) */
export function endStroke(lf) {
  const S = [...(lf.strokes ?? [])], k = S.length - 1; if (k < 0) return lf; const P = S[k].pts; if (!P.length) { S.pop(); return { ...lf, strokes: S }; }
  const keep = [P[0]]; for (let i = 1; i < P.length - 1; i++) { const a = keep[keep.length - 1], b = P[i], c = P[i + 1], cr = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1); if (cr > S[k].r * 0.08 || Math.hypot(b[0] - a[0], b[1] - a[1]) > S[k].r * 1.5) keep.push(b); }
  if (P.length > 1) keep.push(P[P.length - 1]); S[k] = { ...S[k], pts: keep }; return { ...lf, strokes: S };
}
export const undoStroke = (lf) => ({ ...lf, strokes: (lf.strokes ?? []).slice(0, -1) });
/** the style over a whole area (one big stroke) or, with no area, the whole terrain */
export const wholeArea = (lf, area = null, strength = 0.7) => ({ ...lf, strokes: [...(lf.strokes ?? []), { pts: [[r2(area?.x ?? 0), r2(area?.z ?? 0)]], r: r2(area?.r ?? 1e5), strength: r2(strength), whole: true }] });

// ---------------------------------------------------------------- noise and the character
const hash2 = (i, j, s) => { let v = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 144665); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
function vn(x, z, s) { return noise2S(x, z, hash2, s); }
/** the style's surface relief at a point, 0 .. about 1 (ridged and rounded fBm by `ridged` and `sharp`, karst towers, dunes); lam: the largest form (m); lmin: no octave finer than this (the ground's cell) */
function character(st, K, x, z, fine, seed, lam, lmin) {
  const wx = x + st.warp * lam * 0.35 * (vn(x / lam + 3.1, z / lam, seed) - 0.5), wz = z + st.warp * lam * 0.35 * (vn(x / lam, z / lam - 7.7, seed + 1) - 0.5);
  let f = 1 / lam, a = 1, sum = 0, nrm = 0, rid = 0;
  for (let o = 0; o < 6 && lam / Math.pow(2.03, o) >= lmin; o++) { const w = o < 2 ? 1 : fine * K.detail, n = vn(wx * f, wz * f, seed + o * 13); sum += a * w * n; rid += a * w * Math.pow(1 - Math.abs(2 * n - 1), 1 + 2.5 * st.sharp); nrm += a; a *= 0.5; f *= 2.03; }
  let h = nrm ? Math.max(0, ((1 - st.ridged) * (sum / nrm) + st.ridged * (rid / nrm) - 0.28) * 2) : 0.5;
  if (st.karst > 0) { const sp = st.karstSp * K.scale * lam / st.lambda, ci = Math.floor(x / sp), cj = Math.floor(z / sp); let best = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj, px = (i + 0.2 + 0.6 * hash2(i, j, seed + 5)) * sp, pz = (j + 0.2 + 0.6 * hash2(i, j, seed + 6)) * sp, tall = 0.55 + 0.9 * hash2(i, j, seed + 7), d = Math.hypot(x - px, z - pz) / (sp * (0.22 + 0.12 * hash2(i, j, seed + 8))); if (d < 1) best = Math.max(best, tall * Math.pow(1 - d * d, 0.6)); }
    h = h * (1 - st.karst * 0.6) + best * 1.4 * st.karst; }
  if (st.dunes > 0) { const a2 = st.windDir * Math.PI / 180, u = (x * Math.sin(a2) - z * Math.cos(a2)) / (st.duneSp * K.scale) + 0.6 * vn(x / 60, z / 60, seed + 9), t = u - Math.floor(u), crest = t < 0.72 ? sm(0, 0.72, t) : 1 - sm(0.72, 1, t); h = h * (1 - st.dunes * 0.7) + crest * st.dunes * (0.6 + 0.4 * vn(x / 90, z / 90, seed + 10)); }
  return h;
}
/** THE RANGE ACROSS AND ALONG ITS STROKE (0 .. about 1): t = distance across / the stroke's half-width, s = metres along the path, r = the half-width. The crest runs along the path; peaks
 *  and saddles along it; spurs and side valleys across it; strata along it; the falloff across it into foothills (out to REACH r). */
function rangeShape(st, K, t, s, r, seed, strength, creep) {
  if (t >= REACH) return 0;
  /* across: Alps and Dolomites steep with a sharp crest, rounded hills a cosine; a foothill skirt past the stroke's edge (creep widens it) */
  const p = 0.7 + 1.8 * st.sharp, core = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, t)), p), foot = (0.1 + 0.12 * creep) * (1 - sm(0.55, REACH, t)) * sm(0, 0.6, t), across = Math.max(core, foot);
  if (strength <= 0) return across;
  /* along: peaks and saddles every one to two widths, ridged so the peaks are sharp in sharp styles */
  const lp = Math.max(4, r * 1.4 * K.scale), n1 = vn(s / lp, 0.37, seed + 41), n2 = vn(s / (lp * 0.45), 1.9, seed + 43), pk = Math.pow(1 - Math.abs(2 * (0.65 * n1 + 0.35 * n2) - 1), 1 + 2 * st.sharp), along = 0.5 + 0.55 * pk;
  /* spurs and side valleys: features long across the ridge and short along it, strongest on the flanks */
  const spN = vn(s / Math.max(2, r * 0.32 * K.scale), t * 1.6 + 7.3, seed + 47), spur = 1 - Math.abs(2 * spN - 1), flank = sm(0.12, 0.45, t) * (1 - sm(0.9, 1.3, t)), spurs = 1 - 0.55 * flank * (1 - spur) * (0.4 + 0.6 * st.ridged);
  /* strata and folds along the range: steps in the height (towers and ledges for terraced styles), ripples parallel to the crest */
  let v = across * along * spurs;
  if (st.strata > 0.2) v *= 1 - 0.06 * st.strata * (0.5 + 0.5 * Math.sin(t * 9 + 2 * vn(s / (r * 2), 3.3, seed + 49)));
  if (st.terraces > 0.05 || st.strata > 0.6) { const steps = 5 + Math.round(4 * st.terraces), q = Math.floor(v * steps) / steps + sm(0.65, 1, (v * steps) % 1) / steps, w = Math.max(st.terraces, (st.strata - 0.6) * 1.5) * 0.8; v += (q - v) * w; }
  return across + (v - across) * strength;
}

/** the other features' profiles across and along the stroke (0 .. about 1), the style's character riding on them by strength */
function featureShape(f, st, K, t, s, r, seed, strength, creep) {
  if (t >= REACH) return 0;
  if (f === 'hill') { const u = Math.min(1, t / REACH), bell = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * u), 1.3); return bell * (1 + 0.22 * strength * (vn(s / Math.max(3, r), t * 1.3, seed + 51) - 0.5)); }
  if (f === 'ridge') { const core = Math.pow(Math.max(0, 1 - t / 1.3), 1.15 + 1.4 * st.sharp), along = 0.88 + 0.12 * vn(s / Math.max(6, r * 3), 0.7, seed + 53);
    const spN = vn(s / Math.max(2, r * 0.4 * K.scale), t * 1.4 + 3.1, seed + 55), flank = sm(0.15, 0.5, t) * (1 - sm(0.9, 1.3, t)), spurs = 1 - 0.4 * strength * flank * Math.abs(2 * spN - 1); return core * along * spurs; }
  if (f === 'plateau') { const top = 1 - sm(0.72, 1.0 + 0.2 * creep, t), apron = (0.12 + 0.08 * creep) * (1 - sm(0.95, REACH, t)); let v = Math.max(top, apron);
    if (strength > 0 && t > 0.6 && t < 1.15) { const steps = 3 + Math.round(3 * Math.max(st.strata, st.terraces, 0.5)), q = Math.floor(v * steps) / steps + sm(0.7, 1, (v * steps) % 1) / steps; v += (q - v) * 0.7 * strength; }
    return v * (1 + 0.03 * strength * (vn(s / Math.max(4, r), t, seed + 57) - 0.5) * sm(0, 0.6, 1 - t)); }
  if (f === 'raise' || f === 'lower') return 1 - sm(0, REACH * 0.85, t);
  return 0;
}
/** a valley's floor along its stroke: the land under the path minus the depth, held from rising from the higher end down (so a river runs on it); { at(s) -> level, pts, levels, down } */
function valleyFloor(s, baseAt, D) {
  const P = s.pts, ss = [0]; for (let i = 1; i < P.length; i++) ss.push(ss[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = ss[ss.length - 1], n = Math.max(2, Math.min(400, Math.ceil(L / Math.max(1, s.r * 0.25)) + 1)), S = [], B = [];
  for (let k = 0; k < n; k++) { const sk = L * k / (n - 1); let i = 0; while (i < P.length - 2 && ss[i + 1] < sk) i++; const seg = ss[i + 1] - ss[i] || 1, a = P.length > 1 ? Math.min(1, (sk - ss[i]) / seg) : 0, b = P[Math.min(i + 1, P.length - 1)];
    const x = P[i][0] + (b[0] - P[i][0]) * a, z = P[i][1] + (b[1] - P[i][1]) * a; S.push([x, z, sk]);
    let m = 0; for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) m += baseAt(x + dx * s.r * 0.3, z + dz * s.r * 0.3); B.push(m / 5 - D); }
  const down = B[0] >= B[n - 1], lv = B.slice(), slope = 0.004 * (L / Math.max(1, n - 1));
  if (down) for (let k = 1; k < n; k++) lv[k] = Math.min(lv[k], lv[k - 1] - slope); else for (let k = n - 2; k >= 0; k--) lv[k] = Math.min(lv[k], lv[k + 1] - slope);
  return floorOf({ lv, L, n, pts: S.map((q) => [r2(q[0]), r2(q[1])]), levels: lv.map(r2), down, length: r2(L) });
}
/** a valley floor from its numbers (what the land cache keeps: lv in full precision, so a restored floor reads the same heights) */
const floorOf = (F) => { const { lv, L, n } = F; return { ...F, at: (sk) => { if (n < 2) return lv[0]; const f = Math.max(0, Math.min(n - 1, (sk / (L || 1)) * (n - 1))), i = Math.min(n - 2, f | 0), a = f - i; return lv[i] * (1 - a) + lv[i + 1] * a; } }; };
const floorData = (F) => ({ lv: F.lv, L: F.L, n: F.n, pts: F.pts, levels: F.levels, down: F.down, length: F.length });

// ---------------------------------------------------------------- the strokes rastered to a grid (each cell: falloff, the range's shape, the stroke's half-width); whole-terrain strokes direct
/** nearest point on a stroke's path: { d (m across), s (m along) } */
/*
 * THE SAME ANSWER, FEWER SEGMENTS: each path's segments keep their box and length (made once a path), and a segment whose box lies farther than the best distance so far is skipped (it cannot be nearer;
 * a margin of 1e-9 keeps rounding out of it). The arc length still adds every segment in order, so d and s are the very numbers the full walk gives. ?nearskip=0 walks every segment.
 */
const SEGS = new WeakMap();
function segsOf(P) { let g = SEGS.get(P); if (g) return g; const n = P.length - 1; g = { lo: new Float64Array(n * 2), hi: new Float64Array(n * 2), L: new Float64Array(n) };
  for (let i = 0; i < n; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9; g.L[i] = Math.sqrt(L2); g.lo[i * 2] = Math.min(a[0], b[0]); g.hi[i * 2] = Math.max(a[0], b[0]); g.lo[i * 2 + 1] = Math.min(a[1], b[1]); g.hi[i * 2 + 1] = Math.max(a[1], b[1]); }
  SEGS.set(P, g); return g; }
function nearest(P, x, z) { if (P.length < 4) return nearestAll(P, x, z); const g = segsOf(P); let d = Infinity, s = 0, acc = 0;
  for (let i = 0; i < P.length - 1; i++) { const ex = Math.max(0, g.lo[i * 2] - x, x - g.hi[i * 2]), ez = Math.max(0, g.lo[i * 2 + 1] - z, z - g.hi[i * 2 + 1]);
    if (ex * ex + ez * ez > d * d * (1 + 1e-9) + 1e-9) { acc += g.L[i]; continue; }
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9, L = Math.sqrt(L2), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), dd = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (dd < d) { d = dd; s = acc + t * L; } acc += L; }
  return { d, s }; }
function nearestAll(P, x, z) { let d = Infinity, s = 0, acc = 0; if (P.length === 1) return { d: Math.hypot(x - P[0][0], z - P[0][1]), s: 0 }; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9, L = Math.sqrt(L2), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), dd = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (dd < d) { d = dd; s = acc + t * L; } acc += L; } return { d, s }; }
/*
 * a FILLED stroke (s.fill: its pts a closed outline, a coastline) counts the inside as on the path: d = max(0, signed distance to the outline + s.inset), so the
 * feature stands at full height deeper than inset m inside and falls off across the outline as it does across a path (the inset puts the waterline on the outline). s.rings: several
 * outlines (inside any of them is inside); s.outside: the sea round them is the inside (an erase stroke that keeps hills from spilling past the coast)
 */
function nearestFill(s, x, z) { let d = Infinity, sa = 0, acc = 0, inside = false;
  for (const P of s.rings ?? [s.pts]) for (let n = P.length, i = 0, j = n - 1; i < n; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9, L = Math.sqrt(L2), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), dd = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (dd < d) { d = dd; sa = acc + t * L; } acc += L; if ((a[1] > z) !== (b[1] > z) && x < a[0] + (z - a[1]) / (b[1] - a[1]) * dx) inside = !inside; }
  if (s.outside) inside = !inside; return { d: Math.max(0, (inside ? -d : d) + (+s.inset || 0)), s: sa }; }
const nearestOf = (s, x, z) => (s.fill && s.pts.length > 2 ? nearestFill(s, x, z) : nearest(s.pts, x, z));
const edgeOf = (s, x, z, seed, cr) => 1 + 0.18 * (vn(x / (s.r * 0.6), z / (s.r * 0.6), seed + 31) - 0.5) * 2 * (0.4 + cr);
const boxOf = (s) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const p of s.pts) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); } const m = s.r * REACH * 1.2; return { x0: x0 - m, z0: z0 - m, x1: x1 + m, z1: z1 + m }; };
const union = (a, b) => (!a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) });

/* the Erode and max-slope passes, kept by their inputs (a stroke painted earlier is not worn again on every later stroke) */
const WORN = new Map();   /* kept up to WORN_MAX grids (was 24; Sea 1 has 15 Erode strokes, each a full and a quick grid, so 24 dropped grids the next rebuild needed and the Erode jobs began again) */
const WORN_MAX = 96;
const slopeCapped = (s) => featOf(s) === 'raise' && +s.maxSlope > 0 && +s.maxSlope < 89;
/*
 * THE GRID OF AN EXACT STAMP (Level strokes, benches with their levels given, erases with no edge noise: soft -0.4) says nothing of the land under it. So it is worked out in a
 * worker of its own (stamp-async.js) and given here (primeStamp), the same record built again keeps it (remove() builds every later entry), and its cache key names only itself
 */
const STAMP_GRID = new WeakMap();
export const exactStamp = (lf) => !!lf?.stamp && !!lf.strokes?.length && lf.strokes.every((s) => (s.erase ? +s.soft === -0.4 : s.feature === 'level' || (s.feature === 'bench' && Array.isArray(s.levels) && s.levels.length === s.pts?.length)));
export const primeStamp = (lf, G) => { if (G) STAMP_GRID.set(lf, { strokes: lf.strokes, n: lf.strokes.length, G }); }, stampReady = (lf) => { const q = STAMP_GRID.get(lf); return !!q && q.strokes === lf.strokes && q.n === lf.strokes.length; };
function makeEntry(lf, baseAt, prev = null, quick = false, ctx = null, memo = null) {
  const T0 = performance.now(), K = knobsOf(lf), st = styleOf(lf.style), seed = [...String(lf.id)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 100000;
  /* size (m across) for r, soft (0..1) for the edge's creep */
  const strokes = (lf.strokes ?? []).map((s, i) => ({ s, i })).filter((q) => q.s.pts?.length).map(({ s, i }) => ({ ...s, _i: i, r: +s.r > 0 ? +s.r : Math.max(0.5, (+s.size || 24) / 2), strength: Number.isFinite(+s.strength) ? +s.strength : 0.7 }));
  const area = strokes.filter((s) => s.whole || s.r > AREA_R), small = strokes.filter((s) => !(s.whole || s.r > AREA_R));
  /*
 * THE LAND CACHE: what this entry works out from its strokes (the raster grids, the Erode grids, the valley floors, the flatten levels) is remembered by a fingerprint of the base land,
 * the landforms before it and this record; a match skips the work and gives the very same numbers. Live strokes (prev) and quick passes are never looked up. ctx.prefix: kept in this page only (the prefix a valley works from)
 */
  const ckey = ctx && !prev && !quick ? stableHash((exactStamp(lf) ? 'exact-stamp-1' : ctx.base) + '|' + canon([lf.id, lf.style, lf.knobs ?? {}, lf.strokes ?? []])) : null, mem = ckey ? landCache.get(ckey) : null, memAt = (A, i) => A?.find((q) => q[0] === i)?.[1];
  /*
 * with LAND_DEFER on, ANY missed entry that has strokes to raster
 * belongs in the land worker (land-warm.js works the whole land out there, the page builds again with every entry a hit), not only an Erode pass. ?landrasterworker=0: only Erode passes go there
 */
  if (LAND_DEFER.on && ckey && !mem && !ctx.prefix && strokes.length && !lf.top && !stampReady(lf)) throw Object.assign(new Error('land cache miss: the raster belongs in the land worker'), { landMiss: true });
  /* the range's height: the stroke's, else the record's, else the style's own for the stroke's width (a 14 m dab is a knoll, not a 300 m spike) */
  const Hof = (s) => { const f = featOf(s); return (f === 'range' ? RANGE_FIT : 1) * (Number.isFinite(+s.height) && +s.height > 0 ? +s.height : f !== 'range' ? featureHeight(f, s.r) : K.height > 0 ? K.height : Math.min(800, Math.max(2, st.relief / 6), 2.2 * s.r)) * K.amount; };
  /*
 * heights accumulate where strokes overlap, capped at the taller stroke's Height (a + h (1 - a / H): one pass reaches its
 * Height at its peaks, a second pass fills the saddles and flanks toward it, never above it)
 */
  const acc = (a, h, H) => (a >= H ? Math.max(a, h) : Math.max(a, h, a + h * (1 - a / Math.max(1e-6, H))));
  /* each valley's floor (held from rising) and each flatten's level, from the land as it stands before that stroke (a valley painted down a range's flank follows the range down) */
  const floors = new Map(), levels = new Map(), chOf = (s) => ({ w: Math.max(0.8, 0.07 * s.r), d: Math.min(2.5, Math.max(0.3, 0.05 * Hof(s))) });
  /*
 * the land before stroke i is one prefix entry per i, made once and shared by every stroke and every prefix below it (memo). Each prefix used to make its own
 * prefixes again, so n flatten strokes cost 2^n rasters (14 never finished). The build that made the memo lets go of it when it ends (PRE.done; the entry's closures held every prefix's
 * raster, about 14 MB a thin stroke across 1.3 km); a later lazy call (benchOf) makes its prefix as a build of its own
 */
  const PRE = memo ?? new Map(), preEntry = (i) => { if (PRE.done) return makeEntry({ ...lf, strokes: (lf.strokes ?? []).slice(0, i), bake: null }, baseAt, null, false, ctx ? { ...ctx, prefix: true } : null); let P = PRE.get(i); if (!P) { P = makeEntry({ ...lf, strokes: (lf.strokes ?? []).slice(0, i), bake: null }, baseAt, null, false, ctx ? { ...ctx, prefix: true } : null, PRE); PRE.set(i, P); } return P; };
  const landBefore = (s) => { const pre = (lf.strokes ?? []).slice(0, s._i); if (!pre.some((q) => q.pts?.length && !q.erase)) return baseAt; const P = preEntry(s._i); return (x, z) => P.apply(x, z, baseAt(x, z)); };
  if (mem) { for (const s of small) { const F = memAt(mem.floors, s._i), v = memAt(mem.levels, s._i); if (F) floors.set(s, floorOf(F)); if (v !== undefined) levels.set(s, v); } }
  else for (const s of small) { const f = featOf(s); if (s.erase || (f !== 'valley' && f !== 'flatten')) continue; if (f === 'valley') floors.set(s, valleyFloor(s, landBefore(s), Hof(s))); else levels.set(s, Number.isFinite(+s.level) ? +s.level : landBefore(s)(s.pts[0][0], s.pts[0][1])); }   /* a flatten with its level (a pad, a stamp, Level) needs no land before it */
  /* ERODE and Raise's max slope: the land before the stroke (smooth: no fine relief) on a grid over its box, worn by terrain/brush-erode.js; the raster adds the difference */
  let pendingAny = false; const worn = new Map(), smoothBefore =(s) => { const pre = (lf.strokes ?? []).slice(0, s._i); if (!pre.some((q) => q.pts?.length && !q.erase)) return baseAt; const P = preEntry(s._i); return (x, z) => { const q = P.sample(x, z); return (q.a === 1 ? baseAt(x, z) : baseAt(x, z) * q.a) + q.h; }; };   /* the land before a stroke is built whole, never quick, so the land cache and the Erode grids keep it: a quick prefix was worked out again on every pointer move (tens of seconds on 46 strokes: "page unresponsive") */
  for (const s of small) { const f = featOf(s), ms = slopeCapped(s), qs = quick && s._i === (lf.strokes?.length ?? 0) - 1; if (s.erase || !(f === 'erode' || f === 'smooth' || ms)) continue; const D0 = mem ? memAt(mem.worn, s._i) : null; if (D0) { worn.set(s, D0); if (D0.wkey) WORN.set(D0.wkey, D0); continue; }
    const b = boxOf(s), cap = qs ? 7000 : 60000, ce = Math.max(Math.min(12, Math.max(1, s.r / 40)), Math.sqrt((b.x1 - b.x0) * (b.z1 - b.z0) / cap)), nx = Math.ceil((b.x1 - b.x0) / ce) + 1, nz = Math.ceil((b.z1 - b.z0) / ce) + 1;
    const ZERO = () => 0, at = ms && s.own ? ZERO : smoothBefore(s), atN = ms ? at : landBefore(s), probe = [[b.x0, b.z0], [b.x1, b.z1], [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], [b.x0, b.z1]].map(([x, z]) => r2(at(x, z)));
    const keyOf = (qk) => stableHash(JSON.stringify([lf.style, lf.knobs ?? {}, (lf.strokes ?? []).slice(0, s._i + 1), probe, qk])), key = keyOf(qs);
    let D = WORN.get(key);
    if (!D) {
      if (LAND_DEFER.on && !quick && !prev) throw Object.assign(new Error('land cache miss: the Erode pass belongs in the land worker'), { landMiss: true });
      const H = new Float32Array(nx * nz), W = new Float32Array(nx * nz), Hd = Hof(s), cr = Number.isFinite(+s.soft) ? +s.soft : K.creep, Hb = new Float32Array(nx * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = b.x0 + i * ce, z = b.z0 + j * ce, q = nearest(s.pts, x, z), k = j * nx + i; Hb[k] = at(x, z); H[k] = ms ? Hb[k] : atN(x, z);
        if (ms) { const t = q.d / (s.r * edgeOf(s, x, z, seed, cr)); H[k] += Hd * featureShape('raise', st, K, t, q.s, s.r, seed, s.strength, cr); W[k] = 1 - sm(1.7, 2.0, q.d / s.r); } else W[k] = f === 'smooth' ? (1 - sm(0.55, 1.2, q.d / s.r)) * Math.max(0.05, s.strength) : 1 - sm(0.9, 1.6, q.d / s.r); }
      const Hn = Float32Array.from(H), eo = ms ? null : { ...erodeKnobs(s), strength: s.strength, seed: seed + s._i, r: s.r, quick: qs };
      const mk = (Hf, stats, pending) => { const d = new Float32Array(nx * nz); for (let k = 0; k < d.length; k++) d[k] = ms ? Hf[k] - Hb[k] : Hf[k] - Hn[k] + W[k] * (Hn[k] - Hb[k]); return { x0: b.x0, z0: b.z0, c: ce, nx, nz, d, W, stats, wkey: pending ? null : key, ...(pending ? { pending: true } : {}) }; };
      const keepWorn = (Dn) => { WORN.set(key, Dn); if (WORN.size > WORN_MAX) WORN.delete(WORN.keys().next().value); };
      /*
 * on a live edit (a stroke lifted: ERODE_ASYNC.live) the full Erode pass runs in a worker (erode-worker.js, the very same pass). This build shows the stroke preview's own grid
 * (else a short relax) now and marks the entry pending; when the worker is done the real grid is kept under this key and the entry is built again from it (ERODE_ASYNC.done)
 */
      const job = ERODE_ASYNC.live && !ERODE_ASYNC.off && !ms && !qs && f !== 'smooth' ? erodeInWorker(Float32Array.from(H), Float32Array.from(W), nx, nz, ce, eo, key) : null;
      if (job) {
        const qD = WORN.get(keyOf(true));
        D = qD ? { ...qD, wkey: null, pending: true } : (relaxGrid(H, nx, nz, ce, W, eo.talus, { iters: 30, tol: Math.max(0.01, ce * 0.004) }), mk(H, null, true));
        job.then((r) => { keepWorn(mk(r.H, r.stats, false)); ERODE_ASYNC.done?.(lf.id); }).catch(() => {});
      } else {
        const stats = f === 'smooth' ? smoothGrid(H, nx, nz, ce, W, { iters: Math.min(100, Math.max(4, Math.round((0.2 * s.r / ce) ** 2 / 0.48))) }) : ms ? relaxGrid(H, nx, nz, ce, W, +s.maxSlope, { iters: qs ? 400 : 3000, tol: Math.max(0.01, ce * 0.004) }) : erodeGrid(H, nx, nz, ce, W, eo);
        D = mk(H, stats, false); keepWorn(D);
      }
    }
    if (D.pending) pendingAny = true;
    worn.set(s, D);
  }
  const wornAt = (D, x, z, A = D.d) => { const fx = (x - D.x0) / D.c, fz = (z - D.z0) / D.c; if (fx < 0 || fz < 0 || fx >= D.nx - 1 || fz >= D.nz - 1) return 0; const i = fx | 0, j = fz | 0, a = fx - i, bb = fz - j, k = j * D.nx + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - bb) + (A[k + D.nx] * (1 - a) + A[k + D.nx + 1] * a) * bb; };
  /* Smooth keeps its own fine grid (the land raster below is a sixth of the brush at the coarsest, too coarse to round a sharp edge): what the raster cannot hold of it is added back at the point, in E.sample */
  const smoothD = [...worn].filter(([s]) => featOf(s) === 'smooth').map(([, D]) => D);
  const channels = small.filter((s) => floors.has(s)).map((s, k) => { const fl = floors.get(s), ch = chOf(s); return { id: `${lf.id}-valley-${k + 1}`, pts: fl.pts, levels: fl.levels.map((v) => r2(v - ch.d)), width: r2(ch.w * 2), down: fl.down, length: fl.length }; });
  let box = null; for (const s of small) box = union(box, boxOf(s));
  /*
 * a building's pad (a live stamp's flatten at an absolute level) is EXACT like the
 * Level brush: the cell keeps a multiplier on the land under it (h = a * land + d), so inside the flat the land is the level at every point, not a delta read between cells up to 8 m apart over rough land. At the cell
 * corners the numbers are the old ones; an orphan pad (its building gone, lf.orphan) is left as it was
 */
  /*
 * A BENCH stroke (feature 'bench': pts the path, r the reach, flat the half-width of the strip, levels the profile at each point, terrain/land-bench.js) is EXACT like Level:
 * inside the flat the land is the profile at the nearest point of the path (cross-slope 0, the grade along it capped), the shoulder blends back to the land. No levels on the stroke (painted by hand): the profile is worked out from the land before it
 */
  const benchFlat = (s) => (+s.flat > 0 ? Math.min(+s.flat, s.r * 0.95) : s.r * 0.4), benches = new Map();
  const benchOf = (s) => { let B = benches.get(s); if (!B) { let P = s.pts, L = s.levels; if (!Array.isArray(L) || L.length !== P.length) { const pr = benchProfile(P, landBefore(s), { flat: benchFlat(s) }); P = pr.pts; L = pr.levels; } B = { P, L, cum: cumOf(P) }; benches.set(s, B); } return B; };
  const exactFlat = (s) => !!lf.stamp && !lf.orphan && !s.erase && featOf(s) === 'flatten' && Number.isFinite(+s.level);
  const hasLevel = small.some((s) => !s.erase && (featOf(s) === 'level' || featOf(s) === 'bench' || exactFlat(s)));
  /* the cell by the painting strokes (an erase stroke never refines it) and the grid snapped to whole cells, so undoing a stroke gives exactly the land before it */
  const paint = small.filter((s) => !s.erase); let c = paint.length ? Math.min(8, Math.max(0.5, Math.min(...paint.map((s) => (featOf(s) === 'level' ? s.r * 0.6 : featOf(s) === 'bench' ? benchFlat(s) * 2.4 : s.r))) / 6)) : 1;   /* a Level's cell a tenth of its half-width: its edge stays where the ring is */
  if (box) { const gc = landGridCell(box, c); if (gc !== c) c = gc; }   /* a thin brush over a long landform never makes more than LAND_GRID_CELLS cells (a 3 m brush over 1300 m made 6.8 M cells x 5 arrays) */
  if (box) box = { x0: Math.floor(box.x0 / c) * c, z0: Math.floor(box.z0 / c) * c, x1: box.x1, z1: box.z1 };
  let G = null;
  if (box) {
    const nx = Math.ceil((box.x1 - box.x0) / c) + 1, nz = Math.ceil((box.z1 - box.z0) / c) + 1;
    G = { x0: box.x0, z0: box.z0, c, nx, nz, m: new Float32Array(nx * nz), hgt: new Float32Array(nx * nz), r: new Float32Array(nx * nz), f: new Float32Array(nx * nz), hr: new Float32Array(nx * nz) };
    if (hasLevel) G.a = new Float32Array(nx * nz).fill(1);   /* the Level brush's multiplier on the land under it (1: none) */
    if (prev?.G && prev.G.c === c) { const Pg = prev.G, oi = Math.round((Pg.x0 - G.x0) / c), oj = Math.round((Pg.z0 - G.z0) / c); for (let j = 0; j < Pg.nz; j++) for (let i = 0; i < Pg.nx; i++) { const a = i + oi, b = j + oj; if (a >= 0 && b >= 0 && a < nx && b < nz) { const k = b * nx + a, q = j * Pg.nx + i; G.m[k] = Pg.m[q]; G.hgt[k] = Pg.hgt[q]; G.r[k] = Pg.r[q]; G.f[k] = Pg.f[q]; G.hr[k] = Pg.hr[q]; if (G.a && Pg.a) G.a[k] = Pg.a[q]; } } G.filled = true; }
  }
  let fromMem = false; if (mem?.G && G && mem.G.nx === G.nx && mem.G.nz === G.nz && mem.G.c === G.c && mem.G.x0 === G.x0 && mem.G.z0 === G.z0 && !!mem.G.a === !!hasLevel) { G = mem.G; fromMem = true; }   /* a pad turned exact (or back, an orphan) is made again from its strokes, under the same key */
  if (G && !G.filled && !fromMem && !prev && exactStamp(lf)) { const q = STAMP_GRID.get(lf); if (q && q.strokes === lf.strokes && q.n === lf.strokes.length && q.G.nx === G.nx && q.G.nz === G.nz && q.G.c === G.c && q.G.x0 === G.x0 && q.G.z0 === G.z0) { G = q.G; fromMem = true; } }
  const E = { lf, K, st, seed, strokes, small, area, G, channels, worn };
  /* per cell: the strongest stroke's range height (metres), its falloff (for the fine relief and erase) and half-width; erase strokes take away in their order */
  E.raster = (bx) => {
    if (!G) return; const i0 = Math.max(0, Math.floor((bx.x0 - G.x0) / c)), i1 = Math.min(G.nx - 1, Math.ceil((bx.x1 - G.x0) / c)), j0 = Math.max(0, Math.floor((bx.z0 - G.z0) / c)), j1 = Math.min(G.nz - 1, Math.ceil((bx.z1 - G.z0) / c));
    const near = small.map((s) => ({ s, b: boxOf(s), H: Hof(s), F: featOf(s), tp: tipFor(s) })).filter((q) => q.b.x0 < bx.x1 && bx.x0 < q.b.x1 && q.b.z0 < bx.z1 && bx.z0 < q.b.z1);
    const ROUGH = { hill: 0.25, ridge: 0.8, plateau: 0.35 };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = G.x0 + i * c, z = G.z0 + j * c; let m = 0, hh = 0, rr = 0, f = 0, hr = 0, b0 = null, A = 1; const B0 = () => (b0 ??= baseAt(x, z)), cur0 = () => (A === 1 ? B0() : A * B0()) + hh;   /* A: the Level brush's multiplier on the land under it (the cell is A * land + hh) */
      for (const { s, b, H, F, tp } of near) { if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue; const cr = Number.isFinite(+s.soft) ? +s.soft : K.creep, q = nearestOf(s, x, z), t = q.d / (s.r * edgeOf(s, x, z, seed, cr));
        if (s.erase) { const v = 1 - sm(0.6, 1.2, t); m *= 1 - v; hh *= 1 - v; f *= 1 - v; hr *= 1 - v; if (A !== 1) A += (1 - A) * v; continue; }
        if (F === 'bench') { const B = benchOf(s), q2 = nearest(B.P, x, z), w = 1 - sm(benchFlat(s), s.r, q2.d); if (w > 0) { const L = benchLevelAt(B.cum, B.L, q2.s); A *= 1 - w; hh = hh * (1 - w) + L * w; f *= 1 - w; hr *= 1 - w; m = Math.max(m, w); if (!rr) rr = s.r; } continue; }
        if (F === 'level') { const w = levelW(q.d / s.r, s.soft); if (w > 0) { const L = Number.isFinite(+s.level) ? +s.level : 0; A *= 1 - w; hh = hh * (1 - w) + L * w; f *= 1 - w; hr *= 1 - w; m = Math.max(m, w); if (!rr) rr = s.r; } continue; }   /* exact: no edge noise, so the level reads where the cursor ring is */
        if (worn.has(s)) { const D = worn.get(s), w = wornAt(D, x, z, D.W); hh += wornAt(D, x, z); if (t < REACH) m = Math.max(m, 1 - sm(0.3, REACH, t)); if (!rr) rr = s.r;   /* worn: its whole box, the deposit past the reach too */
          if (F === 'erode' || F === 'smooth') { f *= 1 - w; hr *= 1 - w; } continue; }   /* no fine relief on a worn stroke: it would stand steeper than its angle */
        if (t >= REACH) continue; const fall = 1 - sm(0.3, REACH, t), sd = seed + (s.pts.length * 7) % 97; m = Math.max(m, fall); if (!rr) rr = s.r;
        if (F === 'range' && st.shape) { const h = Math.max(0, shapeAt(st.shape, lf.knobs)(x, z)) * fall * K.amount; hh = Math.max(hh, h); hr = Math.max(hr, h); }
        else if (F === 'range') { let v = rangeShape(st, K, t, q.s, s.r, sd, s.strength, cr); if (tp) v = tipApply(tp, v, x, z, s.r); const h = v * H; if (h > hh) rr = s.r; hh = acc(hh, h, H); hr = acc(hr, h, H); f = Math.max(f, h); }
        else if (F === 'hill' || F === 'ridge' || F === 'plateau') { let v = featureShape(F, st, K, t, q.s, s.r, sd, s.strength, cr); if (tp) v = tipApply(tp, v, x, z, s.r); const h = v * H; if (h > hh) rr = s.r; hh = acc(hh, h, H); f = Math.max(f, h * ROUGH[F] * (0.3 + 0.7 * s.strength)); }
        else if (F === 'raise' || F === 'lower') { const w = featureShape(F, st, K, t, q.s, s.r, sd, s.strength, cr); hh += (F === 'lower' ? -1 : 1) * H * w; if (!lf.top) f = Math.max(f, H * w * 0.3 * s.strength); }   /* the sculpt layer's raise and lower are smooth: no style relief on them */

        else if (F === 'flatten') { const w = (1 - sm(0.55, 1.2, t)) * Math.max(0.05, s.strength); if (exactFlat(s)) { A *= 1 - w; hh = hh * (1 - w) + levels.get(s) * w; } else hh += (levels.get(s) - cur0()) * w; f *= 1 - w; hr *= 1 - w; }
        else if (F === 'valley') {
          /* soft sides rising from a flat floor (the floor is a third of the width), gullies cut into them by strength, the floor from the stroke's higher end down, a channel along it */
          const fl = floors.get(s), lev = fl.at(q.s), cur = cur0(), gN = vn(q.s / Math.max(2, s.r * 0.35), t * 1.2 + 5.1, sd + 61), flank = sm(0.35, 0.75, t) * (1 - sm(1.1, REACH, t));
          const vee = s.tip === 'valley' || s.tip === 'river-valley' ? Math.min(1, Math.max(0, Number.isFinite(+s.tipAmt) ? +s.tipAmt : 0.5)) : 0, side = (sm(0.3, REACH, t) * (1 - vee) + Math.min(1, Math.max(0, (t - 0.05) / 1.05)) * vee) * (1 - 0.35 * s.strength * flank * Math.abs(2 * gN - 1)), ch = chOf(s), u = q.d / ch.w;
          let target = lev + (cur - lev) * side; if (u < 1) target -= ch.d * (1 - u * u);
          if (target < cur) { hh += target - cur; hr *= side; f = Math.max(f * side, (cur - target) * 0.25 * sm(0.4, 0.9, t) * (0.4 + 0.6 * s.strength)); }
        }
      }
      const k = j * G.nx + i; G.m[k] = m; G.hgt[k] = hh; G.r[k] = rr; G.f[k] = f; G.hr[k] = hr; if (G.a) G.a[k] = A;
    }
  };
  if (G && !G.filled && !fromMem) E.raster(box);
  if (G && !prev && exactStamp(lf)) STAMP_GRID.set(lf, { strokes: lf.strokes, n: lf.strokes.length, G });
  E.pending = pendingAny;
  { const L = (globalThis.__landLog ??= []); if (L.length < 4000) L.push([lf.id, ctx?.prefix ? 1 : 0, ckey ? 1 : 0, mem ? 1 : 0, Math.round((performance.now() - T0) * 10) / 10, strokes.length, worn.size, prev ? 1 : 0, quick ? 1 : 0]); }   /* [id, prefix, keyed, hit, ms, strokes, worn, live, quick] per entry made: */
  if (ckey && (!mem || (G && mem.G && !fromMem && !!mem.G.a !== !!hasLevel)) && !pendingAny) landCache.put(ckey, { G, worn: [...worn].map(([s, D]) => [s._i, D]), floors: [...floors].map(([s, F]) => [s._i, floorData(F)]), levels: [...levels].map(([s, v]) => [s._i, v]) }, !ctx.prefix);
  const bil = (A, fx, fz) => { const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * G.nx + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + G.nx] * (1 - a) + A[k + G.nx + 1] * a) * b; };
  /** at a point: { m: falloff 0..1, h: the range's height (m), r: the stroke's half-width } */
  E.sample = (x, z) => {
    let m = 0, h = 0, r = 0, f = 0, hr = 0, a = 1;
    if (G) { const fx = (x - G.x0) / c, fz = (z - G.z0) / c; if (fx >= 0 && fz >= 0 && fx < G.nx - 1 && fz < G.nz - 1) { m = bil(G.m, fx, fz); h = bil(G.hgt, fx, fz); f = bil(G.f, fx, fz); hr = bil(G.hr, fx, fz); r = Math.max(G.r[(fz | 0) * G.nx + (fx | 0)], G.r[(fz | 0) * G.nx + (fx | 0) + 1]); if (G.a) { a = bil(G.a, fx, fz); if (a > 0.999999) a = 1; } } }
    if (G && smoothD.length) for (const D of smoothD) { const w0 = wornAt(D, x, z); if (w0 === 0) continue; const fx = (x - G.x0) / c, fz = (z - G.z0) / c, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, X = G.x0 + i * c, Z = G.z0 + j * c;
      h += w0 - ((wornAt(D, X, Z) * (1 - a) + wornAt(D, X + c, Z) * a) * (1 - b) + (wornAt(D, X, Z + c) * (1 - a) + wornAt(D, X + c, Z + c) * a) * b); }   /* its fine grid at the point, less what the land raster already carries there (the same grid read at the raster's four corners) */
    for (const s of area) { if (st.shape) { h = Math.max(h, Math.max(0, shapeAt(st.shape, lf.knobs)(x, z)) * s.strength / 0.7 * K.amount); m = Math.max(m, s.strength); r = Math.max(r, 400); continue; } const H = Hof(s), lam = Math.max(st.lambda * K.scale, 60), ch = character(st, K, x, z, 1, seed, lam * 3, Math.max(4, lam / 8)); h = Math.max(h, H * s.strength * ch); f = Math.max(f, h); m = Math.max(m, s.strength); r = Math.max(r, lam); }
    return { m, h, r, f, hr, a };
  };
  /* THE ERODED BAKE (terrain/brush-bake.js, the mountains engine on the GPU): when the record carries a bake of these very strokes, its heights stand in for the preview shape */
  const B = lf.bake && lf.bake.key === brushBakeKey(lf) && lf.bake.data ? decodeBake(lf.bake) : null; E.baked = !!B;
  /*
 * what you see while brushing is what you get. The preview's shape keeps the
 * overall height; the bake brings only its eroded detail (the bake minus its own blur: gullies, ribs, cut flanks), scaled to the preview (gain: the preview's peak over the bake's),
 * held to at most 1 % above and 30 % below the range there, so the land never drops or grows when the bake lands
 */
  if (B) { let pk = 0, bk = 0; if (G) for (let k = 0; k < G.hr.length; k++) pk = Math.max(pk, G.hr[k]); for (let k = 0; k < B.h.length; k++) bk = Math.max(bk, B.h[k]); bk /= 10; B.gain = pk > 0.5 && bk > 0.5 ? Math.min(20, Math.max(0.05, pk / bk)) : 1; E.bakeGain = B.gain;
    const n = B.n, rb = Math.max(2, Math.round(n * 0.05)), A = new Float32Array(n * n), T = new Float32Array(n * n); for (let k = 0; k < n * n; k++) A[k] = B.h[k] / 10;
    const box = (src, dst, dx, dy) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let o = -rb; o <= rb; o++) { const ii = i + o * dx, jj = j + o * dy; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; s += src[jj * n + ii]; c++; } dst[j * n + i] = s / c; } };
    box(A, T, 1, 0); const S2 = new Float32Array(n * n); box(T, S2, 0, 1); B.d = new Float32Array(n * n); for (let k = 0; k < n * n; k++) B.d[k] = (A[k] - S2[k]) * B.gain; }
  if (B) { const s0 = E.sample; E.sample = (x, z) => { const q = s0(x, z), fx = (x - B.x0) / B.c, fz = (z - B.z0) / B.c; if (fx < 0 || fz < 0 || fx >= B.n - 1 || fz >= B.n - 1) return q;
    const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * B.n + i, D = B.d, d = (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + B.n] * (1 - a) + D[k + B.n + 1] * a) * b;
    const edge = Math.min(fx, fz, B.n - 1 - fx, B.n - 1 - fz) / (B.n * 0.04), w = Math.min(1, Math.max(0, edge)), dd = Math.min(0.01 * q.hr, Math.max(-0.3 * q.hr, d)); return { m: q.m, h: q.h + dd * w, r: q.r, f: q.f, hr: q.hr, a: q.a, baked: true }; }; }
  E.maskAt = (x, z) => E.sample(x, z).m;
  /** a pad's hold on the land at a point, 0..1 (1 - the multiplier on the land under it: 1 in the flat, 0 past the falloff); 0 for every entry that is not a live pad */
  E.padW = (x, z) => { if (!G?.a || !lf.stamp || lf.orphan) return 0; const fx = (x - G.x0) / c, fz = (z - G.z0) / c; if (!(fx >= 0 && fz >= 0 && fx < G.nx - 1 && fz < G.nz - 1)) return 0; const w = 1 - bil(G.a, fx, fz); return w > 1e-6 ? Math.min(1, w) : 0; };
  /** the land plus the range, plus the style's fine relief riding on it (finest where the stroke is small: the fine ground's cell sets the last octave) */
  E.apply = (x, z, base) => {
    const q = E.sample(x, z); if (q.a !== 1) base *= q.a; else if (q.m <= 1e-4 && q.h <= 1e-4) return base;
    if (q.f <= 1e-3) return base + q.h;
    const lam = Math.max(st.lambda * K.scale * 0.5, q.r * 0.9), lmin = Math.max(1.5, patchCellFor(q.r) * 3), fine = character(st, K, x, z, sm(0.05, 0.6, q.m), seed, lam, lmin);
    return base + q.h + q.f * 0.18 * K.detail * (fine - 0.5) * sm(0.02, 0.4, q.m);
  };
  if (!memo) { PRE.clear(); PRE.done = true; }
  return E;
}

/** the bake's key: the strokes, the style and the knobs (a bake whose key differs is stale and the preview shape stands until it is baked again) */
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
export const brushBakeKey = (lf) => hashStr(JSON.stringify([lf.style, lf.knobs ?? {}, (lf.strokes ?? []).filter((s) => s.erase || featOf(s) === 'range').map((s) => [s.pts, s.r ?? s.size, s.strength, s.erase ? 1 : 0, s.height ?? 0, s.soft ?? null, ...(tipFor(s) ? [s.tip, s.tipAmt ?? null, s.tipScale ?? null, s.tipSeed ?? null] : [])])]));
function decodeBake(b) { const bin = atob(b.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const c = b.box[2] / b.n; return { x0: b.box[0] + c / 2, z0: b.box[1] + c / 2, c, n: b.n, h: new Int16Array(u8.buffer) }; }   /* cell centres (the erosion's cells) */
/** does the record have range strokes for the GPU bake (the other features are exact on the CPU) */
export const needsBake = (lf) => !shapeStyle(lf?.style) && (lf?.strokes ?? []).some((s) => s.pts?.length && !s.erase && !s.whole && featOf(s) === 'range');
/** what the GPU bake erodes: a square over the painting strokes (with their foothills), the ridge envelope across them (0..1, erase applied), the tallest stroke's Height and widest half-width */
export function envelopeGrid(lf, n = 257) {
  const K = knobsOf(lf), st = styleOf(lf.style), seed = 1;
  const strokes = (lf.strokes ?? []).filter((s) => s.pts?.length && !(s.whole || (+s.r || 0) > AREA_R) && (s.erase || featOf(s) === 'range')).map((s) => ({ ...s, r: +s.r > 0 ? +s.r : Math.max(0.5, (+s.size || 24) / 2), strength: Number.isFinite(+s.strength) ? +s.strength : 0.7 })), paint = strokes.filter((s) => !s.erase);
  if (!paint.length) return null;
  for (const s of paint) s._h = (Number.isFinite(+s.height) && +s.height > 0 ? +s.height : K.height > 0 ? K.height : Math.min(800, Math.max(2, st.relief / 6), 2.2 * s.r)) * K.amount; const Hmax = Math.max(1e-6, ...paint.map((s) => s._h));
  let box = null; for (const s of paint) box = union(box, boxOf(s)); const size = Math.max(box.x1 - box.x0, box.z1 - box.z0), x0 = (box.x0 + box.x1) / 2 - size / 2, z0 = (box.z0 + box.z1) / 2 - size / 2, c = size / (n - 1), env = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * c, z = z0 + j * c; let e = 0;
    for (const s of strokes) { const cr = Number.isFinite(+s.soft) ? +s.soft : K.creep, q = nearest(s.pts, x, z), t = q.d / (s.r * edgeOf(s, x, z, seed, cr)); if (s.erase) { e *= sm(0.6, 1.2, t); continue; } const cap = s._h / Hmax, v = rangeShape(st, K, t, q.s, s.r, seed, 0, cr) * (0.35 + 0.65 * s.strength) * cap; e = e >= cap ? Math.max(e, v) : Math.max(e, v, e + v * (1 - e / cap)); }
    env[j * n + i] = e; }
  return { x0, z0, size, n, env, H: Hmax, width: Math.max(...paint.map((s) => s.r)) };
}

/** the land with its painted styles: base, then each landform in order (later strokes over earlier ones). update(lf) re-rasters it all; segment(lf) only the newest segment's box (the live preview). */
export function landBrush(landforms, baseAt, opts = {}) {
  /* the sculpt layer (top: true, SCULPT_ID) comes after every other landform and after the whole-land erodes, whatever its place in the record's list */
  /*
 * ORPHAN PADS. opts.padOwners (the scene's saved item ids, web/build-recipes.js) names the buildings there are; a stamp whose building is gone (island-v2 and Sea - Island hold 4, from villas made again
 * under a new id) is an ordinary landform, exactly as before: it neither holds the land (padW) nor turns exact. No list: every stamp is a live pad
 */
  const owners = Array.isArray(opts.padOwners) ? new Set(opts.padOwners) : null, orphanOf = (l) => !!(owners && l?.stamp && !owners.has(String(l.id ?? '').replace(/^stamp-/, '').replace(/^pad-/, '')));
  const all = (landforms ?? []).filter((l) => l?.style).map((l) => (orphanOf(l) ? { ...l, orphan: true } : l)), list = [...all.filter((l) => !l.top), ...all.filter((l) => l.top)], E = [];
  /* the whole-land erodes (recipes.landscape.eroded[], terrain/land-erode-all.js) are added after everything painted (but the sculpt layer) */
  let eroded = Array.isArray(opts.eroded) ? opts.eroded : []; const EL = landLayer(() => eroded);
  const compose = (x, z, n, tail = false, recN = list[n], skip = null) => { let h = baseAt(x, z), el = false; for (let i = 0; i < n; i++) { if (skip !== null && list[i].id === skip) continue; if (!el && list[i].top) { el = true; if (eroded.length) h += EL.at(x, z); } h = E[i].apply(x, z, h); } if (!el && (tail || recN?.top) && eroded.length) h += EL.at(x, z); return h; };
  const upTo = (n, rec = null) => (x, z) => compose(x, z, n, false, rec ?? list[n]);   /* rec: the record that will stand at n (an update builds its entry before the list changes) */
  /* the land cache's fingerprint of the land under entry i: the base land's key (opts.baseKey, from scene-fill.js; none: no cache), then every landform before it (its record and the bake it carries); a top entry the erodes too */
  const ctxOf = (i, rec = list[i]) => { if (!opts.baseKey) return null; let k = opts.baseKey; for (let j = 0; j < i; j++) k = stableHash(k + '|' + canon([list[j].id, list[j].style, list[j].knobs ?? {}, list[j].strokes ?? []]) + (list[j].bake?.key ?? '')); if (rec?.top) k = stableHash(k + '|eall' + canon(eroded.filter((r) => r && r.on !== false).map((r) => [r.key ?? null, r.strength ?? 1]))); return { base: k }; };
  for (let i = 0; i < list.length; i++) E.push(makeEntry(list[i], upTo(i), null, false, ctxOf(i)));
  /*
 * A PAD HOLDS ITS LAND. What is laid after a building's pad (a whole-land erode, the sculpt layer, a landform
 * painted later; and in scene-fill.js the coast, falls, lakes and rivers, through padClamp) may lower the land there but never lift it over what the pad left: h -= (h - ref) * w where it is higher, w the pad's hold
 * (1 in the flat, fading over its falloff), ref the land just after the pad. Where nothing later lifts it the land is the very same as before. Flower Valley: the erode lifted the land 0.6 to 0.73 m over
 * the dining and living room floors (every sample); island-v2: a landform painted after the villa add-hwll19 lifted 6064 of 11793 samples; Sea - Island: the coast lifted two villas 0.3 m over the sea by up to 0.35 m
 */
  const lastPad = (x, z) => { for (let i = E.length - 1; i >= 0; i--) { if (!list[i].stamp || list[i].orphan) continue; const w = E[i].padW(x, z); if (w > 0) return { i, w }; } return null; };
  const LR = { x: NaN, z: NaN, k: -1, ref: 0 };   /* the last point's ref, so padClamp after the brush's own heightAt at the same point costs nothing */
  const pass = (x, z, k, full, w = 0) => { if (!full && LR.x === x && LR.z === z && LR.k === k) return LR.ref; let h = baseAt(x, z), el = false, ref = NaN; const n = full ? E.length : k + 1; for (let i = 0; i < n; i++) { if (!el && list[i].top) { el = true; if (eroded.length) h += EL.at(x, z); } h = E[i].apply(x, z, h); if (i === k) ref = h; } if (full && !el && eroded.length) h += EL.at(x, z); LR.x = x; LR.z = z; LR.k = k; LR.ref = ref; return full ? (h > ref ? h - (h - ref) * w : h) : ref; };   /* one pass: ref is the land just after pad k */
  const heightAt = (x, z) => { const p = lastPad(x, z); return p ? pass(x, z, p.i, true, p.w) : compose(x, z, E.length, true); };
  /** the same hold over the land as the layers after the brush leave it (scene-fill.js: coast, falls, lakes, rivers) */
  const padClamp = (x, z, h) => { const p = lastPad(x, z); if (!p) return h; const ref = pass(x, z, p.i, false); return h > ref ? h - (h - ref) * p.w : h; };
  const rebuildTop = () => { let box = null; for (let k = 0; k < list.length; k++) if (list[k].top) { const o = E[k]?.G; E[k] = makeEntry(list[k], upTo(k), null, false, ctxOf(k)); box = union(box, union(gbox(o), gbox(E[k].G))); } return box; };
  const now = () => (globalThis.performance ?? Date).now();
  /*
 * update() used to report the WHOLE landform grid as dirty (1300 m on Hill_Tree) after every stroke, so the ground, the carpets and the woods were put back over 1.3 km per stroke
 * (about 150 MB of live GPU buffers and 360 MB of JS heap each, measured). When the strokes only grew or shrank at the end (same stroke objects before it), and the style, knobs, bake and cell size are the same, only the changed strokes' boxes are dirty;
 * a landform whose Erode finished in a worker reports just the strokes that were pending
 */
  const sigOf = (lf) => ({ strokes: (lf.strokes ?? []).slice(), knobs: JSON.stringify([lf.style, lf.knobs ?? {}]), bake: lf.bake ?? null });
  const narrowDirty = (prev, now2, lf) => {
    const a = prev?.sig, b = now2?.sig; if (!a || !b || a.knobs !== b.knobs || a.bake !== b.bake || !prev.G || !now2.G || prev.G.c !== now2.G.c) { if (globalThis.__plmarks) console.log('PLMARK narrowDirty null: sig ' + [!!a, !!b] + ' knobs ' + (a && b ? a.knobs === b.knobs : '-') + ' bake ' + (a && b ? a.bake === b.bake : '-') + ' G ' + [!!prev?.G, !!now2?.G] + ' c ' + [prev?.G?.c, now2?.G?.c]); return null; }
    let k = 0; const n = Math.min(a.strokes.length, b.strokes.length); while (k < n && a.strokes[k] === b.strokes[k]) k++; if (k < n) return null;
    const tail = a.strokes.length > b.strokes.length ? a.strokes.slice(k) : b.strokes.slice(k); let box = null;
    if (tail.length) { for (const q of tail) { if (!q?.pts?.length || q.whole || (+q.r || 0) > AREA_R) return null; box = union(box, boxOf(q)); } return box; }
    for (const [q, D] of prev.worn ?? []) if (D?.pending) box = union(box, boxOf(q)); return box;
  };
  const gbox = (g) => (g ? { x0: g.x0, z0: g.z0, x1: g.x0 + g.c * g.nx, z1: g.z0 + g.c * g.nz } : null);
  const api = {
    heightAt, padClamp, entries: E, list,
    /* the land as it is without one landform (an item planning itself again reads the land under its own stamp), as metres to add to heightAt */
    without: (id, x, z) => (list.some((l) => l.id === id) ? compose(x, z, E.length, true, undefined, id) - compose(x, z, E.length, true) : 0),
    maskAt: (id, x, z) => E.find((e) => e.lf.id === id)?.maskAt(x, z) ?? 0,
    /** the valleys' river-ready channels: [{ id, pts [[x, z]], levels (the channel bed, m, running downhill), width, down (true: from pts[0]) }] (sea/river-land.js can lay a river on one) */
    channels: () => E.flatMap((e) => e.channels ?? []),
    /** where the fine ground should go: [{ box, cell }] one per stroke (fine near small strokes, coarser for big ranges; whole-terrain strokes none) */
    patchBoxes: () => E.flatMap((e) => e.small.filter((s) => !s.erase).map((s) => ({ box: boxOf(s), cell: patchCellFor(s.r) }))),
    /** the whole-land erodes (the records of recipes.landscape.eroded); -> { dirty } the box they cover (null: nothing) */
    setEroded(arr) { LR.x = NaN; const was = EL.box(); eroded = Array.isArray(arr) ? arr : []; const now2 = EL.box(); const tb = list.some((l) => l.top) ? rebuildTop() : null; return { dirty: union(union(was, now2), tb) }; },
    eroded: () => eroded, erodedLayer: EL,
    /*
 * NOTHING. It used to put the new style in the list with a null entry and then build the entry: under LAND_DEFER (scene-fill.js) a cache miss throws there on purpose, so the null stayed for the whole land
 * worker run and every heightAt, pass and reground threw (64 s frames, then a blank page). Now the entry is built first, against the land under where it will stand (upTo with the record, ctxOf with it),
 * then the list and the entries change together, the sculpt layer after a new style is built again inside the same try, and any throw puts list and entries back exactly as they were
 */
    update(lf) { LR.x = NaN; const t0 = now(), L0 = list.slice(), E0 = E.slice(); let i = list.findIndex((l) => l.id === lf.id), ins = false;
      if (i < 0) { const ft = lf.top ? -1 : list.findIndex((l) => l.top); i = ft >= 0 ? ft : list.length; ins = true; }   /* a new style goes in before the sculpt layer */
      const prev = ins ? null : E[i], old = prev?.G;
      try {
        let e; ERODE_ASYNC.live = true; try { e = makeEntry(lf, upTo(i, lf), null, false, ctxOf(i, lf)); } finally { ERODE_ASYNC.live = false; } e.sig = sigOf(lf);
        if (ins) { list.splice(i, 0, lf); E.splice(i, 0, e); } else { list[i] = lf; E[i] = e; }
        const tb = ins ? rebuildTop() : null; return { ms: Math.round((now() - t0) * 10) / 10, dirty: union(narrowDirty(prev, E[i], lf) ?? union(gbox(old), gbox(E[i].G)), tb) };
      } catch (err) { list.splice(0, list.length, ...L0); E.splice(0, E.length, ...E0); LR.x = NaN; throw err; } },
    /** the list as update() would leave it with these records in it (the land worker of a deferred update builds the land they make: scene-fill.js) */
    listWith(lfs) { const L = list.slice(); for (const lf of lfs ?? []) { if (!lf?.style) continue; const i = L.findIndex((l) => l.id === lf.id); if (i >= 0) { L[i] = lf; continue; } const ft = lf.top ? -1 : L.findIndex((l) => l.top); if (ft >= 0) L.splice(ft, 0, lf); else L.push(lf); } return L; },
    /** the live preview: the newest stroke's last segment only (the grid is kept when it still covers it, else re-made from the old one) */
    segment(lf) {
      LR.x = NaN; const t0 = now(); let i = list.findIndex((l) => l.id === lf.id); if (i < 0) return this.update(lf);
      const s = lf.strokes[lf.strokes.length - 1], P = s?.pts ?? []; if (!P.length) return { ms: 0, dirty: null };
      const seg = { pts: P.slice(-2), r: +s.r > 0 ? +s.r : Math.max(0.5, (+s.size || 24) / 2) }, bx = boxOf(seg), prev = E[i];
      const worn = featOf(s) === 'erode' || featOf(s) === 'smooth' || slopeCapped(s), e = makeEntry(lf, upTo(i), prev, worn, ctxOf(i)); e.raster(worn ? boxOf(s) : bx); e.sig = prev?.sig ?? sigOf({ ...lf, strokes: lf.strokes.slice(0, -1) }); list[i] = lf; E[i] = e;   /* the first segment of a stroke on an entry made at open (no update yet): what the landform was before this stroke, so the lift names the stroke's own box */   /* a worn stroke changes over its whole box: a quick pass while painting, the full one on lifting (update) */
      return { ms: Math.round((now() - t0) * 100) / 100, dirty: seg.r > AREA_R ? null : worn ? boxOf(s) : bx };
    },
    remove(id) { LR.x = NaN; const i = list.findIndex((l) => l.id === id); if (i < 0) return null; const L0 = list.slice(), E0 = E.slice(); list.splice(i, 1); E.splice(i, 1); try { for (let k = i; k < list.length; k++) E[k] = makeEntry(list[k], upTo(k), null, false, ctxOf(k)); } catch (err) { list.splice(0, list.length, ...L0); E.splice(0, E.length, ...E0); LR.x = NaN; throw err; } return true; },   /* all or nothing, as update */
  };
  /* the worker has a landform's real Erode grid: build it again from it and tell the page (api.onRefine({ dirty }): reground) */
  /*
 * one job at a time was already so, but every finished stroke rebuilt its landform and re-grounded the land (a Sea 1 has 15 Erode strokes:
 * 15 refills of the brush patches and the land surface, each one a new set of buffers). Now the landforms wait until the worker is idle and are built again once, the ground put back once over the union of their boxes (every grid is kept in WORN, so that build is all hits)
 */
  const doneIds = new Set();
  ERODE_ASYNC.done = (id) => {
    doneIds.add(id); if (erodeBusy.n > 0) return;
    let dirty = null, any = false; for (const d of [...doneIds]) { doneIds.delete(d); const i = list.findIndex((l) => l.id === d); if (i < 0) continue; const r = api.update(list[i]); any = true; dirty = union(dirty, r.dirty); }
    if (any) api.onRefine?.({ dirty });
  };
  return api;
}

/** into the build ledger: land.landform.<id> = { from: landform <id>, style, strokes, area } */
export function brushLedger(scene, lf, ledger) {
  const s = lf.strokes ?? [];
  return ledger.set(scene, `land.landform.${lf.id}`, { from: `landform ${lf.id}`, style: lf.style, strokes: s.length, erase: s.filter((q) => q.erase).length, whole: s.some((q) => q.whole || q.r > AREA_R), height: lf.knobs?.height ?? null }, 'land land-brush', `from: landform ${lf.id}: ${styleOf(lf.style).name} painted onto the land, blended into its own shape`);
}

/* the brush's own falloff across a stroke, 0 to 1, at t = distance / half-width (0.. REACH); the cursor draws exactly this as its gradient */
export const FALLOFF_REACH = REACH;
export function falloffAcross(feature, styleId, t, soft = 0.5, erase = false) {
  if (erase) return 1 - sm(0.6, 1.2, t);
  if (feature === 'erode') return 1 - sm(0.9, 1.6, t);
  if (feature === 'smooth') return 1 - sm(0.55, 1.2, t);
  if (feature === 'level') return levelW(t, soft);
  try { const st = styleOf(styleId), K = knobsOf(null), f = FEAT.has(feature) ? feature : 'range', v = f === 'range' ? rangeShape(st, K, t, 0, 10, 1, 0, soft) : featureShape(f, st, K, t, 0, 10, 1, 0, soft); return Math.min(1, Math.max(0, Math.abs(v))); } catch (e) { return t >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * t); }
}
