// effectors.js: THE EFFECTOR, field.effector.*@1. An effector is a null you drag: a versioned Field (field.js) whose value is its weight 0..1 at a point, plus the named CHANNELS it drives there. The material reads the channels in TSL (effectors-tsl.js), scatter, carpets and the planner read the same numbers through the JS twin here, so the two agree. THE WEIGHT (every member, one formula): shape = smoothstep(0, softness, -sdf) the influence shapes (influence.js INFLUENCE_SHAPES): 0 on the surface and outside, 1 deeper than `softness` in shaped = shape ^ falloff falloff 1 is the plain smoothstep; above 1 it hugs the middle, below 1 it spreads to the edge mask = smoothstep(t - s, t + s, noise) field.noise.fractal@1 fbm, sampled at p - center so the pattern travels with the null; noiseAmount 0 = no mask weight = shaped * mix(1, mask, noiseAmount) * strength field.effector.sphere@1 center, radius field.effector.box@1 center, size (full extents, axis-aligned) field.effector.ring@1 center, speed, width, repeat, decay, time, flat CHANNELS (EFFECTOR_CHANNELS): each has a value and an amount `<name>On` (0 leaves the channel alone, 1 drives it fully), and a neutral (what no effector means). colour [r, g, b] neutral white (use.value /.cover as a mix target: mix(base, value, cover)) writes Cd light number extra light here, 0 none (a consumer scales its emission or a light by it) writes Ce bend [x, y, z] a lean, metres of sideways tip per metre of height; m_i = weight_i * on_i effector i's say in this channel cover_i = max over j with priority_j > priority_i of m_j PRECEDENCE: a higher priority effector that drives this channel hides the lower ones under it e_i = m_i * (1 - cover_i) (a channel it does not drive never hides anything: a colour null does not override a density null) S = sum e_i, value = sum(e_i v_i) / S, cover = min(S, 1) NORMALISATION: overlaps of equal priority average instead of piling up applied = mix(neutral, value, cover) what a consumer reads; one effector alone gives mix(neutral, v, weight) ALL PARAMS ARE LIVE (numbers, ints, vec3: uniforms on the GPU), so dragging, re-weighting, re-prioritising or changing a channel builds no new pipeline. Only the stack's make-up (how many slots, which shape each) is structural; make spare slots with strength 0 to add nulls without a rebuild. effectorRef('sphere', { center, radius, softness, priority, channels: { density: 0, colour: [1, 0.4, 0.2] } }) a { field, params } ref, channels switched on const S = effectorStack([ref,...]) S.at(p) -> { weights, colour: { value, cover, applied }, light, bend, scale, density, lensWeight } S.channel('density', p) -> the applied number S.bound('density') -> [lo, hi] it can reach (a scatter's oversampling) combineChannelJS / combineChannelTSL the rule above on plain numbers / on TSL nodes (T injected, so this file loads without three.js)
import { defineField, registerField, resolveParams, getField } from './field.js';
import { INFLUENCE_SHAPES } from './influence.js';
import { INFLUENCE_RING } from './ripple.js';
import { NOISE_FRACTAL } from './noise-fractal.js';

const EPS = 1e-6;
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export const EFFECTOR_CHANNELS = Object.freeze({
  colour: Object.freeze({ type: 'vec3', neutral: [1, 1, 1], default: [1, 1, 1], attr: 'Cd', words: 'the colour it paints' }),
  light: Object.freeze({ type: 'number', neutral: 0, default: 1, min: 0, max: 100, attr: 'Ce', words: 'how much light it adds' }),
  bend: Object.freeze({ type: 'vec3', neutral: [0, 0, 0], default: [0, 0, 0], attr: null, words: 'which way and how far things lean' }),
  scale: Object.freeze({ type: 'number', neutral: 1, default: 1, min: 0, max: 10, attr: 'pscale', words: 'how much bigger or smaller things grow' }),
  density: Object.freeze({ type: 'number', neutral: 1, default: 1, min: 0, max: 8, attr: 'density', words: 'how many more or fewer things grow (0 clears)' }),
  lensWeight: Object.freeze({ type: 'number', neutral: 0, default: 1, min: 0, max: 1, attr: null, words: 'how much the second Lens shows through' }),
});
const CH = Object.keys(EFFECTOR_CHANNELS);

const SHARED = {
  softness: { type: 'number', default: 1, min: 0, max: 1000, words: 'metres over which it fades in from the edge' },
  falloff: { type: 'number', default: 1, min: 0.1, max: 8, words: 'how the fade bends: 1 smooth, above 1 tight to the middle, below 1 wide' },
  strength: { type: 'number', default: 1, min: 0, max: 1, words: 'how much it weighs at most (0 parks a spare slot)' },
  priority: { type: 'number', default: 0, min: -1000, max: 1000, words: 'a higher priority wins where effectors overlap' },
  noiseAmount: { type: 'number', default: 0, min: 0, max: 1, words: 'how much a noise pattern breaks up its edge (0 none)' },
  noiseFrequency: { type: 'number', default: 0.3, min: 0.001, max: 256, words: 'noise cells per metre' },
  noiseOctaves: { type: 'int', default: 3, min: 1, max: 8, words: 'layers of finer noise' },
  noiseSeed: { type: 'int', default: 0, min: 0, max: 2147483647, words: 'which noise pattern' },
  noiseThreshold: { type: 'number', default: 0.5, min: 0, max: 1, words: 'where the noise cuts' },
  noiseSoftness: { type: 'number', default: 0.15, min: 0.001, max: 1, words: 'how soft the noise cut is' },
};
const CHANNEL_PARAMS = {};
for (const [k, c] of Object.entries(EFFECTOR_CHANNELS)) {
  CHANNEL_PARAMS[k] = c.type === 'vec3' ? { type: 'vec3', default: c.default, words: c.words } : { type: 'number', default: c.default, min: c.min, max: c.max, words: c.words };
  CHANNEL_PARAMS[`${k}On`] = { type: 'number', default: 0, min: 0, max: 1, words: `how much it drives ${k} (0 leaves it alone)` };
}
const noiseParamsJS = (P) => ({ frequency: P.noiseFrequency, octaves: P.noiseOctaves, lacunarity: 2, gain: 0.5, seed: P.noiseSeed, offset: P.center.map((v) => -v), type: 'fbm' });

export function defineEffector({ name, words }) {
  const S = INFLUENCE_SHAPES[name];
  if (!S) throw new Error(`defineEffector: no influence shape "${name}" (influence.js)`);
  return registerField(defineField({
    id: `field.effector.${name}@1`, version: 1, kind: 'effector', domain: 'volume', space: 'world', type: 'scalar', range: [0, 1], words,
    reads: ['P'], writes: Object.values(EFFECTOR_CHANNELS).map((c) => c.attr).filter(Boolean),
    params: { ...S.params, ...SHARED, ...CHANNEL_PARAMS },
    tsl({ T, p, params: P }) {
      return T.Fn(() => {
        const q = T.vec3(p).toVar();
        const shape = T.smoothstep(T.float(0), T.max(P.softness, EPS), S.sdfTSL(T, q, P).negate());
        const shaped = T.pow(shape, P.falloff);
        const n = NOISE_FRACTAL.tsl({ T, p: q, params: { frequency: P.noiseFrequency, octaves: P.noiseOctaves, lacunarity: T.float(2), gain: T.float(0.5), seed: P.noiseSeed, offset: T.vec3(P.center).negate(), type: 'fbm' } });
        const mask = T.smoothstep(P.noiseThreshold.sub(P.noiseSoftness), P.noiseThreshold.add(P.noiseSoftness), n);
        const w = shaped.mul(T.mix(T.float(1), mask, P.noiseAmount)).mul(P.strength);
        return S.ampTSL ? w.mul(S.ampTSL(T, q, P)) : w;
      })();
    },
    js({ p, params: P }) {
      const shaped = Math.pow(smooth(0, Math.max(P.softness, EPS), -S.sdfJS(p, P)), P.falloff);
      if (!(shaped > 0) || P.strength === 0) return 0;
      const mask = P.noiseAmount > 0 ? smooth(P.noiseThreshold - P.noiseSoftness, P.noiseThreshold + P.noiseSoftness, NOISE_FRACTAL.js({ p, params: noiseParamsJS(P) })) : 1;
      return shaped * (1 + (mask - 1) * P.noiseAmount) * P.strength * (S.ampJS ? S.ampJS(p, P) : 1);
    },
  }));
}
export const isEffector = (d) => !!d && d.kind === 'effector' && d.type === 'scalar' && d.base?.startsWith('field.effector.') && CH.every((c) => d.params[c] && d.params[`${c}On`]);

export const EFFECTOR_SPHERE = defineEffector({ name: 'sphere', words: 'a ball you drag: full in the middle, fading to nothing at its edge, driving colour, light, bend, scale, density or the Lens' });
export const EFFECTOR_BOX = defineEffector({ name: 'box', words: 'a box you drag: full inside, fading to nothing at its walls, driving colour, light, bend, scale, density or the Lens' });

export const EFFECTOR_RING = INFLUENCE_RING && defineEffector({ name: 'ring', words: 'a ripple you drag: a ring that travels out from a centre (speed, width, repeat, decay), driving scale, light, colour, bend or density as it passes' });

/** a ref with its channels switched on: channels { density: 0.2, colour: [1, 0, 0] } sets each value and its amount to 1 (or { value, on } for a partial amount) */
export function effectorRef(shape, o = {}) {
  const { channels = {}, ...rest } = o, params = { ...rest };
  for (const [k, v] of Object.entries(channels)) {
    if (!EFFECTOR_CHANNELS[k]) throw new Error(`effectorRef: no channel "${k}" (${CH.join(', ')})`);
    const isObj = v && typeof v === 'object' && !Array.isArray(v);
    params[k] = isObj ? v.value : v; params[`${k}On`] = isObj ? (v.on ?? 1) : 1;
  }
  return { field: `field.effector.${shape}@1`, params };
}

// ------------------------------------------------------------------------------------------------ combining (the same rule on numbers and on nodes)
const vadd = (a, b) => a.map((x, i) => x + b[i]), vmul = (a, s) => a.map((x) => x * s);
/** slots [{ w, P }] (weight and resolved params) -> { value, cover, applied } for one channel */
export function combineChannelJS(slots, ch) {
  const C = EFFECTOR_CHANNELS[ch], vec = C.type === 'vec3', n = slots.length;
  const m = slots.map((s) => s.w * s.P[`${ch}On`]);
  let S = 0, V = vec ? [0, 0, 0] : 0;
  for (let i = 0; i < n; i++) {
    let cover = 0; for (let j = 0; j < n; j++) if (j !== i && slots[j].P.priority > slots[i].P.priority) cover = Math.max(cover, m[j]);
    const e = m[i] * (1 - cover); S += e; V = vec ? vadd(V, vmul(slots[i].P[ch], e)) : V + e * slots[i].P[ch];
  }
  const cover = Math.min(S, 1), value = vec ? vmul(V, 1 / Math.max(S, EPS)) : V / Math.max(S, EPS);
  const applied = vec ? C.neutral.map((nv, k) => nv * (1 - cover) + value[k] * cover) : C.neutral * (1 - cover) + value * cover;
  return { value, cover, applied };
}
/** the same on TSL nodes: slots [{ w (float node), P (param nodes: numbers as float nodes, vec3 as vec3 nodes) }] */
export function combineChannelTSL(T, slots, ch) {
  const C = EFFECTOR_CHANNELS[ch], vec = C.type === 'vec3', n = slots.length;
  const m = slots.map((s) => s.w.mul(s.P[`${ch}On`]));
  let S = T.float(0), V = vec ? T.vec3(0, 0, 0) : T.float(0);
  for (let i = 0; i < n; i++) {
    let cover = T.float(0);
    for (let j = 0; j < n; j++) if (j !== i) cover = T.max(cover, m[j].mul(T.float(1).sub(T.step(slots[j].P.priority, slots[i].P.priority))));
    const e = m[i].mul(T.float(1).sub(cover));
    S = S.add(e); V = V.add(vec ? T.vec3(slots[i].P[ch]).mul(e) : slots[i].P[ch].mul(e));
  }
  const cover = T.min(S, T.float(1)), value = V.div(T.max(S, EPS));
  const neutral = vec ? T.vec3(...C.neutral) : T.float(C.neutral);
  return { value, cover, applied: T.mix(neutral, value, cover) };
}

// ------------------------------------------------------------------------------------------------ the JS twin of a stack
export function effectorStack(refs = []) {
  const slots = refs.map((r) => { const def = getField(r.field); if (!isEffector(def)) throw new Error(`effectorStack: ${r.field} is not an effector`); return { def, P: resolveParams(def, r.params ?? {}) }; });
  const weights = (p) => slots.map((s) => s.def.js({ p, params: s.P }));
  function at(p) {
    const w = weights(p), live = slots.map((s, i) => ({ w: w[i], P: s.P })), out = { weights: w };
    for (const c of CH) out[c] = combineChannelJS(live, c);
    return out;
  }
  const channel = (ch, p) => { const w = weights(p); return combineChannelJS(slots.map((s, i) => ({ w: w[i], P: s.P })), ch).applied; };
  /** the range a scalar channel can reach anywhere: the neutral and every driving slot's value (a scatter oversamples by the top) */
  function bound(ch) {
    const C = EFFECTOR_CHANNELS[ch]; let lo = C.neutral, hi = C.neutral;
    for (const s of slots) if (s.P[`${ch}On`] > 0 && s.P.strength > 0) { lo = Math.min(lo, s.P[ch]); hi = Math.max(hi, s.P[ch]); }
    return [lo, hi];
  }
  return { slots, size: slots.length, at, channel, weights, bound, refs: () => slots.map((s) => ({ field: s.def.id, params: { ...s.P } })) };
}
