// influence.js: THE INFLUENCE FIELD, field.influence.*@1: a weight 0..1 at any point, in a declared space. Material, scatter, growth and motion all read the same weight, so effectors, blends, portal spill and reality blending need no redesign later. THE CONTRACT every influence member keeps: type 'scalar', range [0, 1], domain 'volume', kind 'influence'; 1 is "fully here", 0 is "not at all". Every member shares strength (0..1, scales the weight) and invert (structural: 1 - shape, then strength). A member brings only its shape(ctx) in TSL and JS. SHAPES: weight = smoothstep(0, softness, -sdf), where sdf is the signed distance to the shape's surface (negative inside), so the weight is 0 on the surface and outside, rises over `softness` metres inward and is 1 deeper in. softness 0 is a hard edge (kept at 1e-6 so nothing divides by 0). field.influence.sphere@1 center, radius (the outer edge) field.influence.box@1 center, size (full extents x y z, axis-aligned in its space; rotate by transforming p into the box's space) Combining weights (priority, normalised overlap) and the channels an effector drives live in effectors.js (field.effector.*@1), on these same shapes. defineInfluence({ name, words, params, sdfTSL(T, p, P), sdfJS(p, P) }) a new member keeps the contract by construction isInfluence(def) true for any definition that keeps it INFLUENCE_SHAPES[name] { params, sdfTSL, sdfJS, ampTSL?, ampJS? } of each member, so effectors reuse the very same shapes
import { defineField, registerField } from './field.js';

export const INFLUENCE_SHAPES = {};

const SHARED = {
  strength: { type: 'number', default: 1, min: 0, max: 1, words: 'how much the influence weighs at most' },
  softness: { type: 'number', default: 0.5, min: 0, max: 1000, words: 'metres over which it fades in from the edge' },
  invert: { type: 'bool', default: false, words: 'outside instead of inside' },
};
const EPS = 1e-6;
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export function defineInfluence({ name, words, params, sdfTSL, sdfJS, ampTSL = null, ampJS = null, space = 'world' }) {
  INFLUENCE_SHAPES[name] = Object.freeze({ params, sdfTSL, sdfJS, ampTSL, ampJS });   /* ampTSL, ampJS, optional: a 0..1 factor that is not a distance (the ring's decay, ripple.js) */
  return registerField(defineField({
    id: `field.influence.${name}@1`, version: 1, kind: 'influence', domain: 'volume', space, type: 'scalar', range: [0, 1], reads: ['P'], words,
    params: { ...params, ...SHARED },
    tsl({ T, p, params: P }) {
      return T.Fn(() => {
        const shape = T.smoothstep(T.float(0), T.max(P.softness, EPS), sdfTSL(T, T.vec3(p), P).negate());
        const w = (P.invert ? T.float(1).sub(shape) : shape).mul(P.strength);
        return ampTSL ? w.mul(ampTSL(T, T.vec3(p), P)) : w;
      })();
    },
    js({ p, params: P }) {
      const shape = smooth(0, Math.max(P.softness, EPS), -sdfJS(p, P));
      return (P.invert ? 1 - shape : shape) * P.strength * (ampJS ? ampJS(p, P) : 1);
    },
  }));
}
export const isInfluence = (d) => !!d && d.kind === 'influence' && d.type === 'scalar' && d.range?.[0] === 0 && d.range?.[1] === 1 && d.base?.startsWith('field.influence.');

export const INFLUENCE_SPHERE = defineInfluence({
  name: 'sphere', words: 'a ball of influence, full in the middle, fading to nothing at its edge',
  params: { center: { type: 'vec3', default: [0, 0, 0], words: 'where it is' }, radius: { type: 'number', default: 1, min: 0, max: 10000, words: 'metres to the edge' } },
  sdfTSL: (T, p, P) => T.length(p.sub(P.center)).sub(P.radius),
  sdfJS: (p, P) => Math.hypot(p[0] - P.center[0], p[1] - P.center[1], p[2] - P.center[2]) - P.radius,
});

export const INFLUENCE_BOX = defineInfluence({
  name: 'box', words: 'a box of influence, full inside, fading to nothing at its walls',
  params: { center: { type: 'vec3', default: [0, 0, 0], words: 'where it is' }, size: { type: 'vec3', default: [1, 1, 1], words: 'metres across, x y z' } },
  sdfTSL: (T, p, P) => {
    const q = T.abs(p.sub(P.center)).sub(P.size.mul(0.5)).toVar();
    return T.length(T.max(q, T.vec3(0))).add(T.min(T.max(q.x, T.max(q.y, q.z)), T.float(0)));
  },
  sdfJS: (p, P) => {
    const q = [0, 1, 2].map((i) => Math.abs(p[i] - P.center[i]) - P.size[i] * 0.5);
    return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0);
  },
});
