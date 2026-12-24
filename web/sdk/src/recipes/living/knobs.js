// living/knobs.js: ONE SET OF KNOBS for every living thing: a knob has one name, one range and one meaning on all four body plans, so any two organisms can be crossed knob by knob and the planner, the dice and the maker read one table. A GENOME is a flat set of these knobs plus `guests`: what stands on it (each guest a genome of its own, sized as a share of its host). LIVING_SCHEMA { knob: { type, default, min, max, options, desc, plain, group, plans, words } } PLAN_DEFAULTS resolve(K) -> every knob, clamped atStage(K) -> the same knobs at their stage of life vary(K, seed, amount) a sister of the same kind (varied, never chaos) cross(A, B, o) the child of two genomes
import { cl, lerp, sm, rng } from './contract.js';

const n = (def, min, max, desc, group, x = {}) => ({ type: 'number', default: def, min, max, step: (max - min) / 200, desc, group, ...x }), i = (def, min, max, desc, group, x = {}) => ({ type: 'integer', default: def, min, max, step: 1, desc, group, ...x }), e = (def, options, desc, group, x = {}) => ({ type: 'enum', default: def, options, desc, group, ...x });
export const PLANS = ['stem', 'strap', 'tube', 'radial'];
export const LIVING_SCHEMA = {
  plan: e('stem', PLANS, 'the body plan: a branching stem, a strap or sheet, a tube or vase, a body with arms', 'body'),
  size: n(1, 0.01, 40, 'how tall or long it is (m); a guest\'s is a share of its host\'s', 'body', { words: ['taller', 'bigger'] }),
  girth: n(0.1, 0.004, 1.6, 'how wide it is for its height', 'body', { words: ['fatter', 'thinner'] }),
  taper: n(0.5, 0, 1, 'how much it thins toward its end', 'body'),
  count: i(1, 1, 60, 'how many rise from the same hold', 'body', { words: ['tuft', 'colony', 'cluster'] }),
  clump: n(0.1, 0, 1, 'how far apart they stand on it, as a share of the size', 'body'),
  splay: n(0.25, 0, 1.4, 'how far the outer ones lean out', 'body'),
  symmetry: e('radial', ['radial', 'bilateral', 'spiral', 'helix', 'dome', 'none'], 'the order its parts keep', 'body'),
  lean: n(0, -1.2, 1.2, 'how far it leans from upright (rad)', 'line'), bend: n(0.2, -2.5, 2.5, 'one long bend over its length', 'line'), curl: n(0, -2.5, 2.5, 'how much the ends curl', 'line'),
  droop: n(0, -1.2, 1.5, 'below 0 it floats up, above 0 it hangs', 'line'), drift: n(0, 0, 1, 'what droop pulls toward: 0 straight down, 1 downstream (+x), all one way', 'line'), wander: n(0.15, 0, 1, 'how crooked its line is', 'line'), twist: n(0, -4, 4, 'turns along its length (rad)', 'line'),
  creep: n(0, 0, 1, 'a stem that runs along the ground', 'line', { plans: ['stem'] }),
  forks: i(0, 0, 6, 'how many times it divides', 'branching', { plans: ['stem', 'strap'] }), split: i(2, 1, 40, 'how many parts each division makes', 'branching', { plans: ['stem', 'strap'] }), splitAt: n(0.35, 0.05, 0.9, 'how far up the first division is', 'branching', { plans: ['stem', 'strap'] }),
  spread: n(0.8, 0, 2.6, 'how wide a division opens (rad)', 'branching', { plans: ['stem', 'strap'] }), falloff: n(0.8, 0.3, 1, 'how much shorter each division is', 'branching', { plans: ['stem', 'strap'] }), dominance: n(0, 0, 1, '0 equal forks, 1 one leader with side branches', 'branching', { plans: ['stem'] }),
  flat: n(0, 0, 1, 'grown in one plane, across the current', 'branching', { plans: ['stem', 'radial'] }), fill: n(0, 0, 1.6, 'branches that grow into free space until it is full; how wide', 'branching', { plans: ['stem'] }),
  ribs: i(0, 0, 60, 'ridges round it', 'section'), ribDepth: n(0, 0, 0.45, 'how deep the ridges are', 'section'), lumps: n(0, 0, 1, 'knobs and swellings', 'section'), rings: i(0, 0, 60, 'growth rings along a tube', 'section', { plans: ['tube'] }),
  wall: n(0.06, 0.004, 0.6, 'how thick a sheet or a tube\'s wall is, as a share of its width', 'section'), midrib: n(0, 0, 1, 'a raised rib down the middle of a blade', 'section', { plans: ['strap'] }), cup: n(0, -1.5, 1.5, 'a blade cupped or arched across', 'section', { plans: ['strap'] }),
  widest: n(0.35, 0.02, 0.9, 'where along it a blade is widest', 'section', { plans: ['strap'] }), neck: n(0.35, 0.03, 1.2, 'how narrow the foot is', 'section', { plans: ['strap', 'tube'] }), fan: n(0, 0, 5.6, 'a blade that fans out from its foot (rad); 0 a strap', 'section', { plans: ['strap'] }),
  belly: n(0, -0.5, 1.5, 'how far a tube swells in the middle', 'section', { plans: ['tube', 'radial'] }), flare: n(0, -0.95, 2.5, 'how far the mouth opens out or closes in', 'section', { plans: ['tube', 'radial'] }), throat: n(0.8, 0, 0.97, 'how deep the hollow goes', 'section', { plans: ['tube', 'radial'] }),
  ruffle: n(0, 0, 1, 'how much longer the edge grew than the body it is on', 'edge'), ruffleCount: i(8, 2, 40, 'how many folds along the edge', 'edge'), torn: n(0, 0, 1, 'tears in from the edge', 'edge'),
  arms: i(16, 0, 160, 'how many arms', 'arms', { plans: ['radial'] }), rows: i(1, 1, 6, 'rings of arms, one inside the next', 'arms', { plans: ['radial'] }), reach: n(1, 0.05, 2, 'how long an arm is, as a share of the size', 'arms', { plans: ['radial'] }), armGirth: n(0.05, 0.004, 0.5, 'how thick an arm is for its length', 'arms', { plans: ['radial'] }),
  open: n(0.7, 0, 1.2, 'closed over the mouth to spread wide', 'arms', { plans: ['radial'] }), fold0: n(0.5, 0, 1.2, 'how far the inner rings stand up from the outer', 'arms', { plans: ['radial'] }), pinnules: i(0, 0, 90, 'side barbs along each side of an arm', 'arms', { plans: ['radial'] }), pinnuleLen: n(0.16, 0.02, 0.6, 'how long the barbs are, as a share of the arm', 'arms', { plans: ['radial'] }),
  bodyH: n(0.2, 0, 1, 'how tall the body is, as a share of the size', 'arms', { plans: ['radial'] }), turns: n(3, 0.5, 9, 'turns of a helix of arms', 'arms', { plans: ['radial'] }), coneH: n(0.8, 0.1, 3, 'how tall the helix stands', 'arms', { plans: ['radial'] }), loss: n(0, 0, 0.9, 'arms lost, more on one side', 'arms', { plans: ['radial'] }),
  tip: e('blunt', ['point', 'blunt', 'bulb', 'bladder'], 'how a stem or an arm ends', 'ends'), tipSize: n(2, 1, 9, 'how far a bulb or a bladder swells over the stem', 'ends'),
  hold: e('disc', ['none', 'disc', 'claws', 'crust', 'bulb', 'cirri'], 'what holds it down', 'ends'), holdSize: n(0.12, 0, 1.2, 'how far the hold reaches, as a share of the size', 'ends'), holdRise: n(0.45, 0.05, 1.4, 'how high a crust stands for its width', 'ends'),
  bladders: i(0, 0, 80, 'gas floats on the blades or along the stem', 'ends'), bladderSize: n(0.02, 0.002, 0.2, 'a float\'s radius, as a share of the size', 'ends'), bladderPair: i(1, 0, 1, 'floats in pairs either side of the midrib', 'ends'),
  flex: n(0.3, 0, 1, 'how limp it is in the current, 0 stiff', 'life'), stage: n(1, 0, 2, 'its life: 0 a bud, 1 its prime, 2 decayed', 'life'), ages: n(0, 0, 0.8, 'how many in a tuft are old and brown, or still buds', 'life'), irregular: n(0.35, 0, 1, 'how broken its order is: uneven lengths, stubs, missing parts', 'life'), seed: i(1, 1, 999999, 'which one of its kind', 'life'),
};
/** where a plan's sensible start differs from the table's */
export const PLAN_DEFAULTS = { stem: { girth: 0.08 }, strap: { girth: 0.12, taper: 0.4, wall: 0.02, flex: 0.8 }, tube: { girth: 0.5, flex: 0.05, wall: 0.18, neck: 0.7, taper: 0, bend: 0.1, wander: 0.08 }, radial: { girth: 0.3, taper: 0.8, tip: 'point', wall: 0.2, hold: 'none', flex: 0.4, bend: 0 } };
/* a guest is a whole genome plus where it stands */
export const GUEST_SCHEMA = { at: e('tip', ['tip', 'rim', 'surface', 'inside', 'foot'], 'which socket of its host it plugs into', 'guest'), n: i(1, 1, 400, 'how many', 'guest'), from: n(0.1, 0, 1, 'where along the host they begin', 'guest'), to: n(0.97, 0, 1, 'where they end', 'guest'), tilt: n(0, -1.6, 1.6, 'how far they lean toward the host\'s own tip (rad)', 'guest'), fall: n(0, -1, 1, 'how much smaller they get toward the tip', 'guest'), groups: i(0, 0, 8, 'gathered in tufts round a tip', 'guest'), face: n(0, -3.2, 3.2, 'turned about their own axis (rad)', 'guest'), fold: n(0, -1.2, 1.2, 'two ranks folded toward each other (rad)', 'guest'), swell: n(0, 0, 1, 'bigger in the middle of their run', 'guest'), foot: n(0.5, 0, 1, 'how far each spreads where it grows out of its host', 'guest') };

const clampTo = (d, v) => { if (d.type === 'enum') return d.options.includes(v) ? v : d.default; let x = +v; if (v == null || !Number.isFinite(x)) x = d.default; x = cl(x, d.min, d.max); return d.type === 'integer' ? Math.round(x) : x; };
const PLAINKEYS = ['knobs', 'like', 'paint', 'paintHold', 'paintArm', 'paintFloat', 'part', 'armPart', 'borrow', 'name', 'bodyTaper', 'cover', 'lift'];
export function resolve(K0 = {}) {
  const plan = PLANS.includes(K0.plan) ? K0.plan : K0.borrow ? 'tube' : 'stem', D = PLAN_DEFAULTS[plan], o = {}; for (const [k, d] of Object.entries(LIVING_SCHEMA)) o[k] = clampTo(d, K0[k] ?? D[k] ?? d.default); o.plan = plan;
  for (const k of PLAINKEYS) if (K0[k] !== undefined) o[k] = K0[k];
  o.guests = (K0.guests ?? []).map((g) => { const q = resolve(g); for (const [k, d] of Object.entries(GUEST_SCHEMA)) q[k] = clampTo(d, g[k] ?? d.default); if (g.hold === undefined) q.hold = 'none'; return q; }); return o;
}

/** the life of it: one number changes shape, pose, number and colour together. 0 a bud (small, stubby, closed, pale), 1 its prime (untouched), 2 decayed (collapsed, torn, arms and guests gone, bleached at the ends) */
export function atStage(K) {
  const s = K.stage; if (Math.abs(s - 1) < 1e-3) return K; const o = { ...K };
  if (s < 1) { const b = 1 - s; o.size = K.size * lerp(1, 0.22, sm(b)); o.girth = Math.min(1.6, K.girth * lerp(1, 1.7, b)); o.open = K.open * lerp(1, 0.08, b); o.forks = Math.max(K.forks ? 1 : 0, Math.round(K.forks * lerp(1, 0.35, b))); o.ruffle = K.ruffle * s; o.reach = K.reach * lerp(1, 0.55, b); o.splitAt = lerp(K.splitAt, Math.max(K.splitAt, 0.72), b); if (K.plan === 'stem') { o.spread = K.spread * lerp(1, 0.55, b); o.girth = Math.min(1.6, K.girth * lerp(1, 1.35, b)); } o.arms = Math.max(Math.min(K.arms, 5), Math.round(K.arms * lerp(1, 0.7, b))); o.flare = lerp(K.flare, Math.min(K.flare, -0.25), b); o.count = Math.max(1, Math.round(K.count * lerp(1, 0.5, b))); o.curl = K.curl + (K.plan === 'strap' ? 1.6 : 0.5) * b; o.fade = -b * 0.5; o.thinned = b * 0.4; }
  else { const d = s - 1; o.droop = K.droop + 0.9 * d * (0.4 + K.flex); o.torn = Math.min(1, K.torn + 0.85 * d); o.loss = Math.min(0.9, K.loss + 0.6 * d); o.irregular = Math.min(1, K.irregular + 0.45 * d); o.lean = cl(K.lean + 0.35 * d, -1.2, 1.2); o.belly = K.belly * (1 - 0.5 * d) - 0.12 * d; o.lumps = Math.min(1, K.lumps + 0.35 * d); o.open = lerp(K.open, 1.15, d * 0.8); o.size = K.size * (1 - 0.18 * d); o.flex = Math.min(1, K.flex + 0.1 * d); o.fade = d * 0.65; o.thinned = d * 0.6; }
  return o;
}
/** what a sister of the same kind may change, and by how much (a share of the value, or of the range when it may cross 0) */
const VARY = { size: 0.22, girth: 0.16, taper: 0.12, lean: -0.08, bend: -0.09, curl: -0.07, droop: -0.05, wander: 0.35, twist: -0.06, splitAt: 0.16, spread: 0.18, falloff: 0.07, belly: -0.07, flare: -0.05, ruffle: 0.22, ruffleCount: 0.22, torn: 0.4, arms: 0.16, reach: 0.14, open: 0.14, pinnuleLen: 0.12, ribs: 0.14, ribDepth: 0.2, lumps: 0.3, count: 0.2, clump: 0.15, splay: 0.25, irregular: 0.25, holdSize: 0.15, bladders: 0.25, loss: 0.5, n: 0.14, tilt: -0.04, throat: 0.05 };
export function vary(K0, seed, amount = 1) {
  const K = structuredClone(K0), r = rng(seed * 7919 + 13), walk = (k, S) => { for (const [key, a] of Object.entries(VARY)) { const d = S[key] ?? LIVING_SCHEMA[key]; if (!d || k[key] === undefined && !(key in (PLAN_DEFAULTS[k.plan] ?? {}))) { r(); continue; } const x = k[key] ?? PLAN_DEFAULTS[k.plan]?.[key], v = a > 0 ? x * (1 + r.s() * a * amount) : x + r.s() * -a * amount * (d.max - d.min) * 0.5; k[key] = d.type === 'integer' ? Math.round(cl(v, d.min, d.max)) : cl(v, d.min, d.max); } for (const g of k.guests ?? []) walk(g, GUEST_SCHEMA); };
  walk(K, {}); K.seed = seed; return K;
}

/**
 * THE CROSS: one genome from two, no new code. o: { keep: 'a' (the child stands on A's body plan) , mix 0..1 (how far A's shared numbers move toward B's), guests: 'a' | 'b' | 'both' | 'body' }.
 * guests 'body': B's whole body becomes what stands on A (a strap on a branching stem). Every number both parents set blends by the same name; what only one has stays its own.
 */
export function cross(A, B, o = {}) {
  const a = structuredClone(A), b = structuredClone(B), mix = o.mix ?? 0.35, blend = ['taper', 'bend', 'curl', 'droop', 'wander', 'twist', 'ruffle', 'ruffleCount', 'torn', 'lumps', 'irregular', 'flex', 'ribs', 'ribDepth', 'splay', 'open', 'spread'];
  for (const k of blend) if (a[k] !== undefined && b[k] !== undefined) { const v = lerp(a[k], b[k], mix); a[k] = LIVING_SCHEMA[k].type === 'integer' ? Math.round(v) : v; }
  const g = o.guests ?? 'both', own = a.guests ?? []; if (g === 'b') a.guests = b.guests ?? []; else if (g === 'both') a.guests = [...own, ...(b.guests ?? [])];
  else if (g === 'body') { const body = { ...b, ...(o.place ?? {}) }; delete body.hold; delete body.count; body.size = o.place?.size ?? 0.35; a.guests = o.keepOwn ? [...own, body] : [body]; }
  const mixHex = (x, y) => '#' + [1, 3, 5].map((k) => Math.round(lerp(parseInt(x.slice(k, k + 2), 16), parseInt(y.slice(k, k + 2), 16), mix)).toString(16).padStart(2, '0')).join('');
  if (a.paint && b.paint) for (const k of ['base', 'mid', 'tip', 'crest']) if (a.paint[k] && b.paint[k]) a.paint[k] = mixHex(a.paint[k], b.paint[k]);
  a.name = o.name ?? `${A.name ?? 'one'} x ${B.name ?? 'other'}`; a.seed = o.seed ?? ((A.seed ?? 1) * 31 + (B.seed ?? 1)) % 999983; return a;
}
