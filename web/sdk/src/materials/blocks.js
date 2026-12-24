// blocks.js: MATERIAL BLOCKS AND TRANSITIONS. Pure JS, no three.js: the GPU side is blocks-tsl.js. A BLOCK is a named reusable material in ONE canonical attribute set (C18 names, sdk/src/attrs/registry.js): { id, name, words, from, Cd: [r, g, b] linear, rough, metallic, height, vary: { Cd, rough, size, amount } } Cd rough metallic the surface (linear colour, 0..1 roughness, 0..1 metal) height 0..1, how proud the block's surface stands where its own pattern is high (moss fills the cracks of stone in a height blend) vary the block's own mottle: a second colour and roughness by a value noise of `size` metres, `amount` 0..1 from lineage: the preset or module the numbers were taken from (C12: no block is invented where a material already exists) Blocks come from the classic presets (presets.js, opaque classes: metal, dielectric, coated) with blockFromPreset(id), and a few named ones below whose colours are read from the materials that already draw them (moss: surface-weather.js, rust: words.js and the wear layer, coral skin: coral-look.js). A preset's wood grain or marble veins become the block's mottle; the patterns themselves stay in the class shaders (classes.js) for now. A TRANSITION blends block A into block B by a weight w (0 = all A, 1 = all B) driven by six sources, each normalised to 0..1 from its canonical attribute: height (height - heightFrom) / (heightTo - heightFrom), clamped metres slope slope / 90 degrees (default on the GPU: acos of the world normal's y) curvature curvature * 0.5 + 0.5 (ridges 1, hollows 0) -1..1 occlusion 1 - occlusion (shut in 1, open sky 0) 0..1 noise field.noise.fractal@1 at noiseSize metres, noiseSeed 0..1 influence any field.influence.*@1 (sdk/src/fields/influence.js), when the transition names one 0..1 by.<source> in -1..1 says how much each source drives B (negative: its opposite). The driver is the weighted mean, the two blocks' heights push it (heightBlend), the noise roughens the edge (jitter), and coverage 0..1 sweeps the edge so that coverage 0 is exactly A everywhere and coverage 1 exactly B: d = sum |k| * (k >= 0 ? s: 1 - s) / max(sum |k|, 1e-6) x = d + heightBlend * (B.height * nB - A.height * nA) + jitter * (noise - 0.5) hi = 1 + softness + heightBlend + jitter / 2, lo = -hi + 1, edge = hi - coverage * (hi - lo) w = smoothstep(edge - softness, edge + softness, x), then forced to `force` when forceOn = 1 Every attribute mixes as a * (1 - w) + b * w, so w = 0 gives A bit for bit and w = 1 gives B (WGSL mix(a, b, 1) is a + (b - a), not always b). Every knob is a uniform on the GPU: swapping blocks or moving a knob builds no new pipeline. Structural only: which influence member is attached (or none). BLOCKS, blockById(id), blockFromPreset(id), resolveBlock(b) the blocks TRANSITION_KNOBS, resolveTransition(t) the knobs in the shared schema shape, defaults filled, clamped transitionSources(t, at) at = { height, slope, curvature, occlusion, noise, influence } canonical values -> six 0..1 sources transitionWeight(t, src, nA, nB, A, B) the JS twin of the GPU weight blendAt(spec, at, P) the whole point: { w, Cd, rough, metallic } (noise and influence evaluated by their JS twins at P)
import { PRESETS, byId } from './presets.js';
import { evalField, resolveParams } from '../fields/field.js';
import '../fields/noise-fractal.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const hexToLinear = (h) => [1, 3, 5].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255));
const isHex = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
const col = (c, d) => (isHex(c) ? hexToLinear(c) : Array.isArray(c) && c.length === 3 && c.every(Number.isFinite) ? c.map((v) => clamp(v, 0, 1)) : [...d]);
export const lerp = (a, b, t) => a * (1 - t) + b * t;

// ------------------------------------------------------------------------------------------------ blocks
const OPAQUE = ['metal', 'dielectric', 'coated'];
/** a block from a classic preset (its colour, second colour, roughness, metal; its pattern becomes the mottle) */
export function blockFromPreset(id) {
  const p = byId[id]; if (!p) throw new Error(`blockFromPreset: no preset ${id}`);
  if (!OPAQUE.includes(p.cls)) throw new Error(`blockFromPreset: ${id} is ${p.cls}; a block is opaque (metal, dielectric, coated), glass and cloth keep their class shaders`);
  return resolveBlock({
    id, name: p.name, words: p.words ?? [], from: `materials/presets.js:${id}`,
    Cd: p.color, rough: p.rough, metallic: p.cls === 'metal' ? 1 : p.metal ?? 0, height: p.kind === 'none' ? 0.3 : clamp(0.3 + (p.bump ?? 0) * 0.3, 0, 1),
    vary: { Cd: p.color2, rough: p.rough2 ?? p.rough, size: 0.6 / Math.max(0.2, p.scale ?? 1), amount: p.kind === 'none' ? 0 : clamp((p.amount ?? 1) * 0.6, 0, 1) },
  });
}
const NAMED = [
  { id: 'moss', name: 'Moss', words: ['moss', 'mossy', 'moss covered'], from: 'materials/weathering.js mossDark, mossLight',
    Cd: [0.075, 0.12, 0.02], rough: 0.92, metallic: 0, height: 0.15, vary: { Cd: [0.025, 0.045, 0.008], rough: 0.96, size: 0.12, amount: 0.7 } },
  { id: 'rust', name: 'Rust', words: ['rust', 'rusty', 'corroded', 'oxidised iron'], from: 'materials/words.js rust #9a4a2a; materials/weathering.js rust stains',
    Cd: '#9a4a2a', rough: 0.85, metallic: 0, height: 0.55, vary: { Cd: '#5a2814', rough: 0.95, size: 0.08, amount: 0.65 } },
  { id: 'coral-skin', name: 'Coral skin', words: ['coral', 'coral skin', 'coral flesh'], from: 'materials/coral-look.js LOOK.coral, LOOK.coralHi',
    Cd: '#e9806d', rough: 0.55, metallic: 0, height: 0.6, vary: { Cd: '#f4a08c', rough: 0.45, size: 0.05, amount: 0.6 } },
];
const BLOCK_D = { Cd: [0.6, 0.6, 0.6], rough: 0.5, metallic: 0, height: 0.3, vary: { Cd: [0.5, 0.5, 0.5], rough: 0.5, size: 0.5, amount: 0 } };
/** defaults filled, colours linear, numbers clamped; a block is plain JSON */
export function resolveBlock(b = {}) {
  const v = b.vary ?? {};
  return {
    id: String(b.id ?? 'block'), name: b.name ?? b.id ?? 'Block', words: [...(b.words ?? [])], from: b.from ?? null,
    Cd: col(b.Cd, BLOCK_D.Cd), rough: clamp(Number.isFinite(b.rough) ? b.rough : BLOCK_D.rough, 0, 1), metallic: clamp(Number.isFinite(b.metallic) ? b.metallic : 0, 0, 1),
    height: clamp(Number.isFinite(b.height) ? b.height : BLOCK_D.height, 0, 1),
    vary: { Cd: col(v.Cd, b.Cd ? col(b.Cd, BLOCK_D.Cd) : BLOCK_D.vary.Cd), rough: clamp(Number.isFinite(v.rough) ? v.rough : b.rough ?? 0.5, 0, 1),
      size: clamp(Number.isFinite(v.size) ? v.size : BLOCK_D.vary.size, 0.005, 100), amount: clamp(Number.isFinite(v.amount) ? v.amount : 0, 0, 1) },
  };
}
/** every block: the named ones, then one per opaque classic preset */
export const BLOCKS = Object.freeze([...NAMED.map(resolveBlock), ...PRESETS.filter((p) => OPAQUE.includes(p.cls)).map((p) => blockFromPreset(p.id))]);
const BY_ID = Object.fromEntries(BLOCKS.map((b) => [b.id, b]));
export const blockById = (id) => BY_ID[id] ?? null;
/** an id, words that name one, or a block object */
export function toBlock(x) {
  if (x && typeof x === 'object') return resolveBlock(x);
  const s = String(x ?? '').toLowerCase().trim();
  return BY_ID[s] ?? BLOCKS.find((b) => b.words.includes(s)) ?? (() => { throw new Error(`no material block "${x}"`); })();
}
/** the seed of a block's own mottle (stable per id) */
export const blockSeed = (b) => { let h = 2166136261; for (const c of String(b.id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; };

// ------------------------------------------------------------------------------------------------ the transition
export const SOURCES = ['height', 'slope', 'curvature', 'occlusion', 'noise', 'influence'];
const n = (d, min, max, desc, group, extra = {}) => ({ type: 'number', default: d, min, max, desc, group, ...extra });
/* the knobs, in the shared schema shape; every one is live (a uniform) */
export const TRANSITION_KNOBS = {
  coverage: n(0.5, 0, 1, 'How much of the surface turns to the second material', 'Transition', { tier: 'essential', words: ['more', 'less', 'covered', 'a little'] }),
  softness: n(0.08, 0.0001, 0.5, 'How soft the edge between the two is', 'Transition', { tier: 'more' }),
  jitter: n(0.3, 0, 1, 'How much the noise breaks up the edge', 'Transition', { tier: 'more' }),
  heightBlend: n(0.25, 0, 1, 'How much each material\'s own relief pushes the edge (moss settles in the cracks)', 'Transition', { tier: 'more' }),
  byHeight: n(0, -1, 1, 'Higher up turns to the second (negative: lower down)', 'Driven by', { tier: 'more' }),
  bySlope: n(0, -1, 1, 'Steeper turns to the second (negative: flatter)', 'Driven by', { tier: 'more' }),
  byCurvature: n(0, -1, 1, 'Ridges turn to the second (negative: hollows)', 'Driven by', { tier: 'more' }),
  byOcclusion: n(0, -1, 1, 'Shut-in places turn to the second (negative: open sky)', 'Driven by', { tier: 'more' }),
  byNoise: n(1, -1, 1, 'Noise patches turn to the second', 'Driven by', { tier: 'more' }),
  byInfluence: n(0, -1, 1, 'Inside the influence turns to the second', 'Driven by', { tier: 'more' }),
  heightFrom: n(0, -10000, 10000, 'Metres where the height source starts', 'Sources', { tier: 'expert' }),
  heightTo: n(10, -10000, 10000, 'Metres where the height source is full', 'Sources', { tier: 'expert' }),
  noiseSize: n(2, 0.01, 1000, 'Metres across a noise patch', 'Sources', { tier: 'expert' }),
  noiseSeed: { type: 'integer', default: 0, min: 0, max: 99999, desc: 'Which noise pattern', group: 'Sources', tier: 'expert' },
  forceOn: n(0, 0, 1, 'Force the weight (a check or a fade): 1 uses `force` everywhere', 'Debug', { tier: 'expert' }),
  force: n(0, 0, 1, 'The forced weight', 'Debug', { tier: 'expert' }),
};
export const TRANSITION_DEFAULTS = Object.fromEntries(Object.entries(TRANSITION_KNOBS).map(([k, s]) => [k, s.default]));
export function resolveTransition(t = {}) {
  const out = {};
  for (const [k, s] of Object.entries(TRANSITION_KNOBS)) { const v = t[k]; out[k] = Number.isFinite(v) ? clamp(s.type === 'integer' ? Math.round(v) : v, s.min, s.max) : s.default; }
  if (t.by) for (const src of SOURCES) if (Number.isFinite(t.by[src])) out['by' + src[0].toUpperCase() + src.slice(1)] = clamp(t.by[src], -1, 1);
  return out;
}
const K_OF = (t) => [t.byHeight, t.bySlope, t.byCurvature, t.byOcclusion, t.byNoise, t.byInfluence];
/** canonical values at a point -> the six sources, each 0..1 */
export function transitionSources(t, at = {}) {
  const span = t.heightTo - t.heightFrom, safe = span + (Math.abs(span) <= 1e-6 ? 1e-6 : 0);
  return [clamp(((at.height ?? 0) - t.heightFrom) / safe, 0, 1), clamp((at.slope ?? 0) / 90, 0, 1), clamp((at.curvature ?? 0) * 0.5 + 0.5, 0, 1),
    clamp(1 - (at.occlusion ?? 1), 0, 1), clamp(at.noise ?? 0, 0, 1), clamp(at.influence ?? 0, 0, 1)];
}
const smooth = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0), 0, 1); return u * u * (3 - 2 * u); };
/** the JS twin of the GPU weight: src six 0..1 sources, nA / nB the blocks' own mottle noise at the point */
export function transitionWeight(t, src, nA = 0, nB = 0, A = BLOCK_D, B = BLOCK_D) {
  const k = K_OF(t); let num = 0, den = 0;
  for (let i = 0; i < 6; i++) { const a = Math.abs(k[i]), pos = k[i] >= 0 ? 1 : 0; num += a * (src[i] * pos + (1 - src[i]) * (1 - pos)); den += a; }
  const d = num / Math.max(den, 1e-6), x = d + t.heightBlend * (B.height * nB - A.height * nA) + t.jitter * (src[4] - 0.5);
  const hi = 1 + t.softness + t.heightBlend + t.jitter * 0.5, lo = 1 - hi, edge = hi - t.coverage * (hi - lo);
  const w = smooth(edge - t.softness, edge + t.softness, x);
  return w * (1 - t.forceOn) + t.force * t.forceOn;
}
/** one block's attributes after its own mottle (n its noise 0..1) */
export function blockAttrs(b, nb) {
  const m = nb * b.vary.amount;
  return { Cd: b.Cd.map((c, i) => lerp(c, b.vary.Cd[i], m)), rough: lerp(b.rough, b.vary.rough, m), metallic: b.metallic };
}
/** a block's mottle noise ref (the field the GPU side builds) */
export const blockNoiseRef = (b) => ({ field: 'field.noise.fractal@1', params: { frequency: 1 / b.vary.size, seed: blockSeed(b), octaves: 4 } });
export const transitionNoiseRef = (t) => ({ field: 'field.noise.fractal@1', params: { frequency: 1 / t.noiseSize, seed: t.noiseSeed, octaves: 4 } });

/** a blend spec: { a, b, ...transition knobs or by: {...}, influence: { field, params } } -> resolved { A, B, t, influence } */
export function resolveBlend(spec = {}) {
  return { A: toBlock(spec.a ?? 'concrete'), B: toBlock(spec.b ?? 'moss'), t: resolveTransition(spec), influence: spec.influence ? { field: spec.influence.field, params: resolveParams(spec.influence.field, spec.influence.params ?? {}) } : null };
}
/** the whole point on the CPU (the planner, checks): at = canonical values (height, slope, curvature, occlusion) at world point P; noise and influence by their JS twins.
 *  Pass at.noise / at.nA / at.nB / at.influence to use given values instead. */
export function blendAt(spec, at = {}, P = [0, 0, 0]) {
  const r = spec.A && spec.t ? spec : resolveBlend(spec), { A, B, t } = r;
  const noise = at.noise ?? evalField(transitionNoiseRef(t), P), nA = at.nA ?? evalField(blockNoiseRef(A), P), nB = at.nB ?? evalField(blockNoiseRef(B), P);
  const influence = at.influence ?? (r.influence ? evalField(r.influence, P) : 0);
  const w = transitionWeight(t, transitionSources(t, { ...at, noise, influence }), nA, nB, A, B), a = blockAttrs(A, nA), b = blockAttrs(B, nB);
  return { w, Cd: a.Cd.map((c, i) => lerp(c, b.Cd[i], w)), rough: lerp(a.rough, b.rough, w), metallic: lerp(a.metallic, b.metallic, w) };
}
