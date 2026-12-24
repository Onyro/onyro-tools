// cloud-layer.js: THE CLOUDS TOOL'S RECORD. Pure JS (no three.js, no DOM). One cloud layer per scene, saved with it (scene.json adds[]: { kind: 'clouds', id: 'clouds', preset, knobs }); drawn by cloud-host.js over any scene, lit by the host's one sun. CLOUD_PRESETS the nine presets' ids (cloud-presets.js presets: preset + the plain-word knobs of the sky and the high layer (shared knob shape, tiers, words) cloudLayerSpec({ preset, knobs, from }) -> the record cloudValues(rec) -> every plain value (the preset's, then the record's knobs) cloudFitOf(rec) -> the engine's set() argument (cloud-presets.js toFit) fit(ref) -> { preset, knobs, why } | null the fit contract: ref = { kind (the reading's words for its sky), cover (cloud share of the sky, 0..1), cloud [r, g, b] and sky [r, g, b] (0..255, the mean colours of the photo's cloud and clear-sky pixels), words }. The preset from the words first, else from the numbers; cover, far cover, dark base and warmth from the photo.
import { knobs as PLAIN, presets, resolve, toFit, autoName } from './cloud-presets.js';

export const CLOUD_PRESETS = Object.keys(presets);
const ESSENTIAL = new Set(['cover', 'farCover', 'height', 'size', 'softness', 'density', 'warmth', 'wind', 'high']);
/** the planner's words per knob (the first three are tried by the reach test); the cloud-presets label comes after */
const WORDS = {
  cover: ['cloudy', 'more cloud', 'clear sky'], farCover: ['cloud on the horizon', 'clear horizon'], height: ['high cloud base', 'low clouds'], depth: ['tall clouds', 'shallow clouds'],
  size: ['big clouds', 'small clouds'], towering: ['towering'], merge: ['cloud banks', 'separate clouds'], lobes: ['cauliflower', 'bumpy tops'], lobeSize: ['big billows'], fine: ['fine billows'],
  softness: ['soft clouds', 'crisp clouds'], density: ['thick clouds', 'thin clouds'], wisps: ['wispy edges'], darkBase: ['dark bases'], flat: ['layered cloud', 'sheet of cloud'],
  rows: ['ripples', 'rows of cloud'], streaks: ['streaky clouds'], anvil: ['anvil tops'], rain: ['rain shafts', 'rain'], warmth: ['gilded clouds', 'warm clouds'], glow: ['silver lining'],
  light: ['bright clouds'], shade: ['light-filled shadows'], haze: ['hazy distance'], wind: ['windy', 'fast clouds', 'still clouds'], boil: ['boiling billows'],
  high: ['high cloud', 'cirrus above'], highStreaks: ['mares tails'], highRows: ['high ripples'],
};
const NAMES = Object.fromEntries(CLOUD_PRESETS.map((id) => [id, presets[id].name]));
export const CLOUD_LAYER_SCHEMA = {
  preset: { type: 'string', default: 'fair', enum: CLOUD_PRESETS, desc: 'the kind of sky: ' + CLOUD_PRESETS.map((id) => NAMES[id].toLowerCase()).join(', '), plain: 'Clouds', group: 'clouds', tier: 'essential',
    words: ['fair-weather cumulus', 'storm clouds', 'overcast', 'mackerel sky', 'cirrus', 'golden-hour clouds', 'pastel clouds', 'cotton candy clouds', 'towering cumulus'] },
  ...Object.fromEntries(PLAIN.filter((k) => k.group !== 'puffs').map((k) => [k.key, { type: 'number', default: resolve('fair')[k.key], min: k.min, max: k.max, step: k.step, desc: k.say, plain: k.label[0].toUpperCase() + k.label.slice(1),
    group: k.group === 'high' ? 'high cloud' : 'clouds', tier: ESSENTIAL.has(k.key) ? 'essential' : 'more', words: [...(WORDS[k.key] ?? []), k.label].filter((w, i, a) => a.indexOf(w) === i) }])),
};
const KEYS = Object.keys(CLOUD_LAYER_SCHEMA).filter((k) => k !== 'preset');
const r2 = (v) => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** the record: the preset and only the knobs that differ from it, each held to its range */
export function cloudLayerSpec({ preset = 'fair', knobs = {}, from = null } = {}) {
  const p = presets[preset] ? preset : 'fair', base = resolve(p), k = {};
  for (const [key, v] of Object.entries(knobs ?? {})) { const d = CLOUD_LAYER_SCHEMA[key]; if (!d || key === 'preset' || !Number.isFinite(+v)) continue; const x = r2(clamp(+v, d.min, d.max)); if (Math.abs(x - base[key]) > 1e-6) k[key] = x; }
  return { kind: 'clouds', id: 'clouds', name: autoName({ ...base, ...k }, presets[p].palette) || presets[p].name, preset: p, knobs: k, ...(from ? { from } : {}) };
}
export const cloudValues = (rec) => ({ ...resolve(presets[rec?.preset] ? rec.preset : 'fair'), ...(rec?.knobs ?? {}) });
export const cloudFitOf = (rec) => toFit(cloudValues(rec), presets[rec?.preset]?.kind);
export const cloudKnobKeys = () => KEYS.slice();

/* the preset the words name, or null */
export function presetFromWords(t = '', { generic = true } = {}) {
  const s = String(t).toLowerCase();
  if (/cotton.?candy|candy.?floss|candyfloss/.test(s)) return 'cotton';
  if (/\b(pastel|onyro|dreamy)\b/.test(s)) return 'pastel';
  if (/storm|thunder|anvil|cumulonimbus/.test(s)) return 'storm';
  if (/mackerel|altocumulus|cirrocumulus|rippl|dappl/.test(s)) return 'mackerel';
  if (/overcast|grey sky|gray sky|stratus|cloud deck|leaden|dull sky/.test(s)) return 'overcast';
  if (/tower|congestus|billowing|billows|cauliflower/.test(s)) return 'towering';
  if (/golden|sunset|sunrise|dusk|dawn/.test(s) && /cloud/.test(s)) return 'golden';
  if (/cirrus|wisps?\b|mares.? tails|high thin/.test(s) && !/cumul/.test(s)) return 'cirrus';
  if (/cumul|puffy|fluffy|fair.?weather/.test(s) || (generic && /scattered|broken cloud|clouds?\b/.test(s))) return 'fair';   /* a bare 'clouds' (a region's label) names no kind */
  return null;
}
const luma = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

/** THE FIT (C9 contract): the photo's sky read into a preset and its knobs; null when the photo shows no cloud and the words name none */
export function fit(ref = {}) {
  const { kind = '', cover = null, cloud = null, sky = null, words = '' } = ref ?? {}, why = [];
  let preset = presetFromWords(words) ?? presetFromWords(kind, { generic: false }); if (preset) why.push('the words: ' + preset);
  const cov = cover != null && Number.isFinite(+cover) ? clamp(+cover, 0, 1) : null, Lc = cloud ? luma(cloud) : null, warm = cloud ? (cloud[0] - cloud[2]) / 255 : 0;
  if (!preset) {
    if (cov == null || cov < 0.03) return null;
    if (cov > 0.85) preset = Lc != null && Lc < 0.32 ? 'storm' : 'overcast';
    else if (Lc != null && Lc < 0.35 && cov > 0.45) preset = 'storm';
    else if (warm > 0.12) preset = 'golden';
    else preset = 'fair';
    why.push(`the photo: ${Math.round(cov * 100)} % of its sky is cloud${Lc != null ? `, cloud brightness ${r2(Lc)}` : ''}`);
  }
  const base = resolve(preset), k = {};
  if (cov != null && preset !== 'cirrus') { k.cover = r2(clamp(cov * (preset === 'overcast' ? 1 : 0.9), 0.05, 1)); k.farCover = r2(clamp(Math.max(k.cover, base.farCover * (0.6 + cov)), 0, 1)); }
  if (Lc != null) k.darkBase = r2(clamp(base.darkBase + (0.75 - Lc) * 0.8, 0, 1));   /* grey clouds: darker bases */
  if (cloud) k.warmth = r2(clamp(base.warmth + warm * 2.5, 0, 2));
  const rec = cloudLayerSpec({ preset, knobs: k });
  return { preset, knobs: rec.knobs, name: rec.name, why: why.join('; ') };
}
