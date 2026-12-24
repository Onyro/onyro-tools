// living/breed.js: MAKING NEW ONES FROM OLD: the arithmetic behind the Reef maker's Cross, Wild and Nine more, on flat knob rows (flat.js), pure and seeded, so the same press gives the same creature. crossFlat(A, B, how, t, seed) how: 'blend' (every number both bodies use, meeting at t; colours from either) | 'wear' (A keeps its body and grows what grows on B) | 'stand' (B's whole body grows on A) varyFlat(K, seed, amount) a sister: shapes and colours nudged, never chaos nineOf(K, seed) nine of them, six close and three bold wildFlat(pool, seed) a creature nobody made: two bodies of the pool crossed one way or another, pushed, wearing a third's colours withLocks(next, now, keys) the pinned knobs stay as they are
import { REEF_SCHEMA, SLOTS, PLANS_OF, prefixed, resolveFlat, flatten, unflatten, LOOK_KEYS } from './flat.js';
import { LIVING_SCHEMA, GUEST_SCHEMA, PLAN_DEFAULTS, PLANS, vary } from './knobs.js';
import { varyKnobs } from '../remix.js';
import { lerp, rng } from './contract.js';

const GKEYS = ['plan', ...Object.keys(GUEST_SCHEMA), ...Object.keys(LIVING_SCHEMA).filter((k) => k !== 'plan')], COLS = ['colBase', 'colMid', 'colTip', 'colArm', 'colArmTip'], isCol = (k) => REEF_SCHEMA[k]?.type === 'color';
const COLOUR_ROWS = Object.fromEntries(Object.entries(REEF_SCHEMA).filter(([, d]) => d.type === 'color')), LOOKS = Object.fromEntries(['gloss', 'sheen', 'through', 'glow', 'pores', 'skinCurve', 'skinFilm', 'edgeShade'].map((k) => [k, REEF_SCHEMA[k]]));
const uses = (k, plan) => !PLANS_OF[k] || PLANS_OF[k].includes(plan);
const slotOf = (K, p) => { const o = {}; for (const k of [...GKEYS, ...COLS]) { const q = prefixed(p, k); if (q in K) o[k] = K[q]; } return o; }, putSlot = (K, p, o) => { for (const k of [...GKEYS, ...COLS]) { const q = prefixed(p, k); if (q in REEF_SCHEMA && o[k] !== undefined) K[q] = o[k]; } return K; };
const mixHex = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(255 * Math.pow(lerp(Math.pow(parseInt(a.slice(i, i + 2), 16) / 255, 2.2), Math.pow(parseInt(b.slice(i, i + 2), 16) / 255, 2.2), t), 1 / 2.2)).toString(16).padStart(2, '0')).join('');
export const withLocks = (next, now, keys) => { const o = { ...next }; for (const k of keys ?? []) if (k in now) o[k] = now[k]; return resolveFlat(o); };

/** where a whole body stands when it becomes a guest: round a mouth, at the ends of branches, along a stem, over a blade */
function standOn(host, body) {
  const g = {}; for (const k of [...Object.keys(LIVING_SCHEMA), ...COLS]) if (body[k] !== undefined) g[k] = body[k]; const arms = body.plan === 'radial', big = body.size && body.girth ? Math.min(1, body.girth * 1.2) : 0.4;
  const at = host.plan === 'tube' ? 'rim' : host.plan === 'stem' && host.forks > 0 ? 'tip' : host.plan === 'radial' ? 'tip' : 'surface', n = at === 'rim' ? Math.round(lerp(18, 7, big)) : at === 'tip' ? 16 : Math.round(lerp(46, 12, big));
  Object.assign(g, { at, n, size: at === 'surface' ? 0.18 : 0.3, count: 1, tilt: at === 'tip' ? 0 : 0.45, from: 0.2, to: 0.97, fall: at === 'surface' ? 0.3 : 0, swell: 0, groups: 0, face: 0, fold: 0, symmetry: arms ? body.symmetry : at === 'surface' ? 'spiral' : body.symmetry, forks: Math.min(2, body.forks), arms: Math.min(26, body.arms), pinnules: Math.min(20, body.pinnules) }); return g;
}
export function crossFlat(A0, B0, how = 'blend', t = 0.5, seed = 1) {
  const A = resolveFlat(A0), B = resolveFlat(B0), r = rng(seed * 31 + 7), K = { ...(how === 'blend' && t > 0.5 ? B : A) }, O = how === 'blend' && t > 0.5 ? A : B, w = how === 'blend' ? (t > 0.5 ? 1 - t : t) : 0.3; K.seed = 1 + (A.seed * 7919 + B.seed * 104729 + seed) % 9998;
  if (how === 'blend') {
    for (const k of Object.keys(LIVING_SCHEMA)) { const d = REEF_SCHEMA[k]; if (!d || k === 'seed' || k === 'size' || d.type === 'enum') continue; if (uses(k, K.plan) && uses(k, O.plan)) K[k] = d.type === 'integer' ? Math.round(lerp(K[k], O[k], w)) : lerp(K[k], O[k], w); }
    K.size = Math.exp(lerp(Math.log(K.size), Math.log(O.size), w));
    for (const p of SLOTS) { const pk = prefixed(p, 'plan'), a = K[pk], b = O[pk]; if (a === 'none' && b !== 'none' && r() < 0.35 + w) putSlot(K, p, slotOf(O, p)); else if (a !== 'none' && a === b) for (const k of GKEYS) { const q = prefixed(p, k), d = REEF_SCHEMA[q]; if (d && d.type === 'number') K[q] = lerp(K[q], O[q], w); else if (d && d.type === 'integer') K[q] = Math.round(lerp(K[q], O[q], w)); } }
  } else if (how === 'wear') {
    const from = B.onPlan !== 'none' ? slotOf(B, 'on') : { ...standOn(A, B), plan: B.plan }; if (A.onPlan === 'none') putSlot(K, 'on', from); else putSlot(K, 'also', from);
    const sock = K.plan === 'stem' ? null : K.plan === 'tube' ? 'rim' : 'surface'; for (const p of SLOTS) if (K[prefixed(p, 'plan')] !== 'none' && K[prefixed(p, 'at')] === 'inside' && K.plan !== 'tube') K[prefixed(p, 'at')] = sock ?? 'tip';
  } else { if (A.onPlan !== 'none') putSlot(K, 'also', slotOf(A, 'on')); putSlot(K, 'on', { ...standOn(A, B), plan: B.plan }); }
  /* the host's own colours meet the other's a little; a borrowed part keeps its own */
  for (const k of Object.keys(COLOUR_ROWS)) if (!SLOTS.some((p) => k.startsWith(p + 'Col'))) K[k] = mixHex(K[k], O[k], how === 'blend' ? w * (0.5 + r()) : 0.12);
  for (const k of Object.keys(LOOKS)) K[k] = lerp(K[k], O[k], w); return resolveFlat(K);
}
export function varyFlat(K0, seed, amount = 0.6) {
  const K = resolveFlat(K0), look = Object.fromEntries(LOOK_KEYS.map((k) => [k, K[k]])), g = vary(unflatten(K), seed, amount), F = flatten({ ...g, seed }, look), out = { ...F };
  for (const k of Object.keys(COLOUR_ROWS)) out[k] = K[k]; const C = varyKnobs({ ...COLOUR_ROWS, ...LOOKS }, out, amount, seed); return resolveFlat({ ...out, ...C, seed });
}
export const nineOf = (K, seed) => Array.from({ length: 9 }, (_, i) => varyFlat(K, 1 + (seed * 97 + i * 1013) % 9998, i < 6 ? 0.55 + 0.1 * i : 1.8 + 0.5 * (i - 6)));
/** pool: [K]. The body plans meet in every way the cross knows; the colours come whole from one of them, so they still belong together */
export function wildFlat(pool, seed) {
  const r = rng(seed * 613 + 5), pick = () => { let k = null; for (let i = 0; i < 3; i++) { k = pool[Math.floor(r() * pool.length) % pool.length]; if (PLANS.includes(k.onPlan) || k.onPlan === 'none' || r() < 0.2) break; } return k; }, a = pick(); let b = pick(); for (let i = 0; i < 6 && (b === a || b.plan === a.plan && r() < 0.7); i++) b = pick(); const c = pick(), how = r() < 0.45 ? 'stand' : r() < 0.6 ? 'wear' : 'blend';
  let K = varyFlat(crossFlat(a, b, how, 0.3 + 0.4 * r(), seed), seed, 1.5); const map = { colBase: 'colBase', colMid: 'colMid', colTip: 'colTip', colCrest: 'colCrest', colHold: 'colHold', colArm: 'colArm', colArmTip: 'colArmTip', colFloat: 'colFloat', colGlow: 'colGlow', onColBase: 'onColBase', onColMid: 'onColMid', onColTip: 'onColTip', onColArm: 'onColArm', onColArmTip: 'onColArmTip', alsoColBase: 'colMid', alsoColMid: 'onColMid', alsoColTip: 'onColTip' };
  if (c.onPlan === 'none') Object.assign(map, { onColBase: 'colMid', onColMid: 'colTip', onColTip: 'colCrest', onColArm: 'colTip', onColArmTip: 'colCrest', alsoColMid: 'colTip', alsoColTip: 'colCrest' });
  for (const [to, from] of Object.entries(map)) if (isCol(to) && c[from]) K[to] = c[from]; K = varyFlat(K, seed, 0.4); K.stage = 1; K.size = Math.min(3, Math.max(0.12, K.size)); return resolveFlat({ ...K, seed });
}
/** another body under the same creature: its own sensible proportions, everything else kept */
export const bodyPatch = (plan) => ({ plan, girth: 0.08, wall: 0.06, neck: 0.35, taper: 0.5, tip: 'blunt', flare: 0, belly: 0, throat: plan === 'tube' ? 0.8 : 0, ...PLAN_DEFAULTS[plan], ...(plan === 'radial' ? { arms: 22, reach: 0.9, bodyH: 0.18, open: 0.6, hold: 'disc' } : plan === 'strap' ? { forks: 0, hold: 'disc' } : plan === 'stem' ? { hold: 'claws' } : { ribs: 14, ribDepth: 0.08, hold: 'crust', ruffle: 0.2 }) });
