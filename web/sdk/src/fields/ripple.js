// ripple.js: the RING influence shape, field.influence.ring@1. A ring is an influence that MOVES: a band of weight that travels out from a centre, so a scale, light or colour channel it drives makes carpets grow, bloom or pulse in waves. THE PROFILE (one formula, JS and TSL): d = distance from the centre (flat 1: on the ground plane, y ignored; flat 0: a sphere of waves) u0 = d - speed * time how far this point is from the ring's front, metres (negative inside the front) n = repeat > 0 ? round(u0 / repeat): 0 which ring of a train (repeat is the gap between rings, metres; 0 = one ring) u = u0 - repeat * n the distance to the nearest ring weight = smoothstep(0, softness, width - |u|) x exp(-decay * d) x (n <= 0) x strength the band is `width` metres either side of the ring, fading over `softness`; decay thins it per metre travelled; rings not emitted yet (n > 0) do not exist `time` is a live param (seconds): a wave moves by changing one uniform, 0 new pipelines. Time is the caller's: the same time gives the same field on any machine (stateless). A channel it drives (scale 2, light 1...) is mix(neutral, value, weight) like any effector, so scale 2 with width 1.5 swells carpets to double as the band passes.
import { defineInfluence } from './influence.js';

/** the distance a ring sees and how far it is from the nearest ring (JS twin) */
export function ringU(p, P) {
  const dy = (p[1] - P.center[1]) * (1 - P.flat), d = Math.hypot(p[0] - P.center[0], dy, p[2] - P.center[2]);
  const u0 = d - P.speed * P.time, n = P.repeat > 0 ? Math.floor(u0 / P.repeat + 0.5) : 0;
  return { d, u: u0 - P.repeat * n, n };
}
/** the same on TSL nodes: { d, u, n } nodes (arithmetic masks, no branches) */
export function ringUNode(T, p, P) {
  const dv = p.sub(P.center), d = T.length(T.vec3(dv.x, dv.y.mul(T.float(1).sub(P.flat)), dv.z));
  const rep = T.max(P.repeat, T.float(1e-6)), has = T.step(T.float(1e-6), P.repeat), u0 = d.sub(P.speed.mul(P.time));
  const n = T.floor(u0.div(rep).add(0.5)).mul(has);
  return { d, u: u0.sub(P.repeat.mul(n)), n };
}

export const INFLUENCE_RING = defineInfluence({
  name: 'ring', words: 'a ring of influence that travels out from a centre: a band of weight with a speed, a width, a gap between rings and a decay',
  params: {
    center: { type: 'vec3', default: [0, 0, 0], words: 'where the waves start' },
    speed: { type: 'number', default: 2, min: 0, max: 1000, words: 'metres per second the ring travels' },
    width: { type: 'number', default: 1.5, min: 0, max: 10000, words: 'metres either side of the ring that it reaches' },
    repeat: { type: 'number', default: 0, min: 0, max: 10000, words: 'metres between rings (0: a single ring)' },
    decay: { type: 'number', default: 0, min: 0, max: 100, words: 'how fast the rings fade with distance, per metre' },
    time: { type: 'number', default: 0, min: -1e7, max: 1e7, words: 'seconds on the clock (the page sets it each frame)' },
    flat: { type: 'number', default: 1, min: 0, max: 1, words: '1 waves along the ground, 0 a sphere of waves' },
  },
  sdfTSL: (T, p, P) => ringUNode(T, p, P).u.abs().sub(P.width),
  sdfJS: (p, P) => Math.abs(ringU(p, P).u) - P.width,
  ampTSL: (T, p, P) => { const r = ringUNode(T, p, P); return T.exp(r.d.mul(P.decay).negate()).mul(T.step(r.n, T.float(0))); },
  ampJS: (p, P) => { const r = ringU(p, P); return r.n <= 0 ? Math.exp(-P.decay * r.d) : 0; },
});

/** the profile alone, for a test or a preview curve: weight at distance d from the centre at time t (flat ring, no noise, strength 1) */
export function ringProfile(d, t, o = {}) {
  const { speed = 2, width = 1.5, repeat = 0, decay = 0, softness = 1 } = o, u0 = d - speed * t, n = repeat > 0 ? Math.floor(u0 / repeat + 0.5) : 0, u = u0 - repeat * n;
  const x = Math.min(1, Math.max(0, (width - Math.abs(u)) / Math.max(softness, 1e-6)));
  return n <= 0 ? x * x * (3 - 2 * x) * Math.exp(-decay * d) : 0;
}
