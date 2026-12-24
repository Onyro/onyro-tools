// living/flat.js: A GENOME AS ONE FLAT ROW OF KNOBS. The engine grows a genome (knobs.js: a body and the guests on it); a slider, a preset and a Library save are flat. The body keeps its knobs' names; what stands on it wears the prefix `on` (onSize, onArms), a second kind the prefix `also`. Colours are knobs too. REEF_SCHEMA the element schema (coral/play-mesh.js playSchema reads it):
import { LIVING_SCHEMA, PLAN_DEFAULTS, GUEST_SCHEMA, PLANS } from './knobs.js';
import { cl } from './contract.js';
import { MACRO_SCHEMA, MACRO_KEYS } from '../../shading/close-detail.js'; import { VEIN_SCHEMA, VEIN_KEYS } from '../../shading/vein-tree.js';

export const SLOTS = ['on', 'also'], BORROWED = ['fluted-anemone', 'disc-anemone'];
export const prefixed = (p, k) => p + k[0].toUpperCase() + k.slice(1);
/* the words on the panel, one per knob, the same for a body and for what grows on it */
const NAMES = { plan: 'body plan', size: 'size', girth: 'girth', taper: 'taper', count: 'how many', clump: 'spacing', splay: 'splay', symmetry: 'order', lean: 'lean', bend: 'bend', curl: 'curl', droop: 'droop', drift: 'pulled downstream', wander: 'crookedness', twist: 'twist', creep: 'creeping', forks: 'divisions', split: 'branches', splitAt: 'first division', spread: 'spread', falloff: 'length kept', dominance: 'one leader', flat: 'in one plane', fill: 'fills its space',
  ribs: 'ribs', ribDepth: 'rib depth', lumps: 'lumps', rings: 'growth rings', wall: 'thickness', midrib: 'midrib', cup: 'cupping', widest: 'widest at', neck: 'foot width', fan: 'fan', belly: 'belly', flare: 'mouth', throat: 'throat', ruffle: 'ruffle', ruffleCount: 'folds', torn: 'torn', arms: 'arms', rows: 'rings of arms', reach: 'arm length', armGirth: 'arm thickness', open: 'open', fold0: 'inner arms up', pinnules: 'feathering', pinnuleLen: 'feather length',
  bodyH: 'body height', turns: 'spiral turns', coneH: 'spiral height', loss: 'arms lost', tip: 'tips', tipSize: 'tip swelling', hold: 'held by', holdSize: 'hold reach', holdRise: 'mound height', bladders: 'floats', bladderSize: 'float size', bladderPair: 'floats in pairs', flex: 'limpness', stage: 'life stage', ages: 'mixed ages', irregular: 'irregular', at: 'stands on', n: 'how many', from: 'from', to: 'to', tilt: 'tilt', fall: 'smaller to the tip', groups: 'tufts', face: 'turned', fold: 'folded in', swell: 'biggest mid way', foot: 'foot spread' };
const SECTION = { plan: 'body', size: 'body', girth: 'body', taper: 'body', count: 'body', clump: 'body', splay: 'body', symmetry: 'arms', lean: 'line', bend: 'line', curl: 'line', droop: 'line', drift: 'line', wander: 'line', twist: 'line', creep: 'line', forks: 'branching', split: 'branching', splitAt: 'branching', spread: 'branching', falloff: 'branching', dominance: 'branching', flat: 'branching', fill: 'branching', ribs: 'form', ribDepth: 'form', lumps: 'form', rings: 'form', wall: 'form', midrib: 'form', cup: 'form', widest: 'form', neck: 'form', fan: 'form', belly: 'form', flare: 'form', throat: 'form', ruffle: 'form', ruffleCount: 'form', torn: 'form',
  arms: 'arms', rows: 'arms', reach: 'arms', armGirth: 'arms', open: 'arms', fold0: 'arms', pinnules: 'arms', pinnuleLen: 'arms', bodyH: 'arms', turns: 'arms', coneH: 'arms', loss: 'arms', tip: 'ends', tipSize: 'ends', hold: 'ends', holdSize: 'ends', holdRise: 'ends', bladders: 'ends', bladderSize: 'ends', bladderPair: 'ends', flex: 'life', stage: 'life', ages: 'life', irregular: 'life' };
export const SECTIONS = [['reef', 'Reef', true], ['body', 'Body'], ['line', 'Line'], ['branching', 'Branching'], ['form', 'Form and edge'], ['arms', 'Arms'], ['ends', 'Tips and hold'], ['on', 'What grows on it'], ['also', 'And on it too'], ['colour', 'Colour'], ['skin', 'Skin'], ['life', 'Life and water']];
/** which body plans a knob does anything for (absent: all of them) */
export const PLANS_OF = { creep: ['stem'], dominance: ['stem'], fill: ['stem'], flat: ['stem', 'radial'], forks: ['stem', 'strap'], split: ['stem', 'strap'], splitAt: ['stem', 'strap'], spread: ['stem', 'strap'], falloff: ['stem', 'strap'], ribs: ['stem', 'tube'], ribDepth: ['stem', 'tube'], rings: ['tube'], wall: ['strap', 'tube', 'radial'], midrib: ['strap'], cup: ['strap'], widest: ['strap'], fan: ['strap'], neck: ['strap', 'tube'], belly: ['tube', 'radial'], flare: ['tube', 'radial'], throat: ['tube', 'radial'], ruffle: ['strap', 'tube'], ruffleCount: ['strap', 'tube'], torn: ['strap'], twist: ['stem', 'strap', 'tube'], symmetry: ['radial'], arms: ['radial'], rows: ['radial'], reach: ['radial'], armGirth: ['radial'], open: ['radial'], fold0: ['radial'], pinnules: ['radial'], pinnuleLen: ['radial'], bodyH: ['radial'], turns: ['radial'], coneH: ['radial'], loss: ['radial'], tip: ['stem', 'radial'], tipSize: ['stem', 'radial'], bladders: ['stem', 'strap'], bladderSize: ['stem', 'strap'], bladderPair: ['strap'], drift: ['strap', 'stem', 'radial'] };
const FINE = new Set(['clump', 'drift', 'creep', 'falloff', 'dominance', 'flat', 'fill', 'rings', 'midrib', 'cup', 'widest', 'neck', 'rows', 'armGirth', 'fold0', 'pinnuleLen', 'bodyH', 'turns', 'coneH', 'loss', 'holdRise', 'bladderSize', 'bladderPair', 'taper', 'splay', 'symmetry', 'lift', 'plan']);
const GUEST_MAIN = new Set(['plan', 'n', 'size', 'at', 'girth', 'tilt', 'from', 'to', 'arms', 'reach', 'open', 'pinnules', 'ruffle', 'fan', 'curl', 'bend', 'forks', 'flare']);
/* left to the body alone: a guest has no hold, no floats, no ground */
const BODY_ONLY = new Set(['creep', 'hold', 'holdSize', 'holdRise', 'bladders', 'bladderSize', 'bladderPair', 'stage', 'seed', 'drift0']);
const HEX = (def, desc, plain, x = {}) => ({ type: 'color', default: def, desc, plain, group: 'colour', part: 'colour', ...x });
const DARK = { colMid: '#6a7a4a' };

function schema() {
  const S = {}, row = (k, d, x = {}) => ({ ...d, plain: NAMES[k] ?? k, part: 'shape', tier: FINE.has(k) ? 'fine' : 'essential', ...x });
  for (const [k, d] of Object.entries(LIVING_SCHEMA)) { if (k === 'seed') continue; const { plans, words, ...r } = d; void plans; void words; S[k] = row(k, r, { group: SECTION[k], ...(PLANS_OF[k] ? { when: { plan: PLANS_OF[k] } } : {}) }); }
  Object.assign(S.size, { min: 0.03, max: 6, desc: 'how tall or long it is (m)' }); S.plan.desc = 'the body: a branching stem, a strap or sheet, a tube or vase, a body with arms'; S.count.max = 40; S.plan.norandom = true; S.creep.norandom = true;
  S.lift = row('lift', { type: 'number', default: 0, min: 0, max: 0.6, desc: 'how far the body stands off the ground on its hold, as a share of its size' }, { plain: 'stands off', group: 'ends' });
  for (const p of SLOTS) {
    S[prefixed(p, 'plan')] = { type: 'enum', default: 'none', options: ['none', ...PLANS, ...BORROWED], desc: 'what grows on it: another body plan, or one of our anemones borrowed whole', plain: p === 'on' ? 'what grows on it' : 'and on it too', group: p, part: 'shape', tier: 'essential', norandom: true };
    for (const [k, d] of [...Object.entries(GUEST_SCHEMA), ...Object.entries(LIVING_SCHEMA).filter(([q]) => q !== 'plan' && !BODY_ONLY.has(q))]) {
      const { plans, words, ...r } = d; void plans; void words; const only = (GUEST_SCHEMA[k] ? PLANS : PLANS_OF[k] ?? PLANS).concat(GUEST_SCHEMA[k] || ['size', 'irregular'].includes(k) ? BORROWED : []);
      S[prefixed(p, k)] = row(k, r, { group: p, tier: GUEST_MAIN.has(k) ? 'essential' : 'fine', when: { [prefixed(p, 'plan')]: only } });
    }
    Object.assign(S[prefixed(p, 'size')], { min: 0.004, max: 1.4, default: 0.2, desc: 'how big each is, as a share of its host' }); S[prefixed(p, 'n')].max = 400; S[prefixed(p, 'count')].max = 12;
  }
  const C = (k, def, desc, plain, sub, x) => { S[k] = HEX(def, desc, plain, { sub, tier: 'essential', ...x }); };
  C('colBase', '#3a2f2a', 'the body at its foot', 'foot', 'Body'); C('colMid', '#7a6a4a', 'the body half way up', 'middle', 'Body'); C('colTip', '#c8b070', 'the body at its ends and lips', 'tips', 'Body'); C('colCrest', '#e8d8a8', 'what the ridges catch', 'ridges', 'Body'); C('colHold', '#4a3a2c', 'the hold', 'hold', 'Body');
  C('colArm', '#b0803a', 'the arms (a body with arms)', 'arms', 'Crown', { when: { plan: ['radial'] } }); C('colArmTip', '#ffe0a0', 'the arms\' tips', 'arm tips', 'Crown', { when: { plan: ['radial'] } }); C('colFloat', '#a39a40', 'the floats', 'floats', 'Body', { when: { plan: ['stem', 'strap'] } });
  for (const p of SLOTS) { const w = { [prefixed(p, 'plan')]: PLANS }, sub = p === 'on' ? 'Crown' : 'Tips', of = p === 'on' ? 'what grows on it' : 'the second kind on it'; C(prefixed(p, 'colBase'), '#8a4a3a', of + ', at its foot', 'its foot', sub, { when: w }); C(prefixed(p, 'colMid'), '#d08050', of + ', half way', 'its middle', sub, { when: w }); C(prefixed(p, 'colTip'), '#ffd8a0', of + ', at its tips', 'its tips', sub, { when: w }); C(prefixed(p, 'colArm'), '#d08050', of + ': its arms', 'its arms', sub, { when: { [prefixed(p, 'plan')]: ['radial'] } }); C(prefixed(p, 'colArmTip'), '#ffd8a0', of + ': its arms\' tips', 'its arm tips', sub, { when: { [prefixed(p, 'plan')]: ['radial'] } }); }
  C('colGlow', '#ffb070', 'the light inside', 'glow', 'Glow');
  const k = (key, def, min, max, desc, plain, x = {}) => { S[key] = { type: 'number', default: def, min, max, desc, plain, group: 'skin', part: 'shape', tier: 'essential', ...x }; };
  k('gloss', 0.5, 0, 1, 'how wet and shiny the skin is', 'gloss'); k('sheen', 0.45, 0, 1.5, 'the rim of its own colour where the skin turns away', 'rim'); k('through', 0.9, 0, 2, 'the scene\'s light passing through thin parts', 'light through'); k('glow', 0.2, 0, 3, 'an inner light in the tips and floats', 'glow');
  k('pores', 0.3, 0, 1.5, 'pits in the skin of the body and the hold', 'pores'); k('skinCurve', 0.6, 0, 1, 'crests catch the light, hollows go deep', 'curvature', { live: true }); k('skinFilm', 0.3, 0, 1, 'a thin film whose hue turns as you orbit', 'iridescence', { live: true }); k('edgeShade', 0.5, 0, 1, 'edges and creases drawn a little stronger', 'edges', { live: true }); k('breakup', 0.7, 0, 2, 'how much the colour breaks up over the skin', 'colour breakup', { live: true, tier: 'fine' }); k('breakRibs', 2, 0, 6, 'fine ribs in the colour, along the body', 'colour ribs', { live: true, tier: 'fine' });
  /* the macro ladder of the shared skin and the veins of a thin blade; macro 0 and veinAmount 0 leave a skin as it was */
  for (const [q, d] of Object.entries({ ...MACRO_SCHEMA, ...VEIN_SCHEMA, veinAmount: { ...VEIN_SCHEMA.veinAmount, default: 0, live: false } })) S[q] = { ...d, group: 'skin', part: d.type === 'color' ? 'colour' : 'shape', tier: q === 'macro' || q === 'colDots' ? 'essential' : 'fine' };
  S.current = { type: 'number', default: 0.6, min: 0, max: 1.5, desc: 'how strong the water runs over it here (a scene has its own)', plain: 'current', group: 'life', part: 'shape', tier: 'essential', live: true, norandom: true };
  S.detail = { type: 'enum', default: 'hero', options: ['hero', 'near', 'mid', 'low', 'draft'], desc: 'which level this stage draws: hero is close up; a carpet draws near, mid and low by their size on screen', plain: 'detail level', group: 'life', part: 'shape', tier: 'fine', norandom: true };
  S.seed = { type: 'integer', default: 1, min: 1, max: 999999, desc: 'which one of its kind', plain: 'seed' }; return S;
}
export const REEF_SCHEMA = schema();
/** knobs that never change the mesh: the skin's, the water's, which level is shown */
export const LOOK_KEYS = [...MACRO_KEYS, ...VEIN_KEYS, 'gloss', 'sheen', 'through', 'glow', 'pores', 'skinCurve', 'skinFilm', 'edgeShade', 'breakup', 'breakRibs', 'colGlow', 'current', 'detail'];
export const LIVE = [...[...MACRO_KEYS, ...VEIN_KEYS].filter((k) => k !== 'macro' && k !== 'veinAmount'), 'skinCurve', 'skinFilm', 'edgeShade', 'breakup', 'breakRibs', 'current'];

/** where a creature came from, carried in its row beside the knobs (the grower never reads it; a save's lineage does): { how: 'cross' | 'rolled', way, parents: [Library ids], name } */
export const bornOf = (b) => { if (!b || !['cross', 'rolled'].includes(b.how)) return null; const t = (v, n) => String(v ?? '').replace(/[^\w ,.:;'()+-]/g, '').slice(0, n); return { how: b.how, ...(b.way ? { way: t(b.way, 12) } : {}), parents: (Array.isArray(b.parents) ? b.parents : []).map((x) => t(x, 90)).filter((x) => /^component-[a-z0-9-]+$/.test(x)).slice(0, 6), name: t(b.name, 60) }; };
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v ?? '');
export function clampKnob(d, v) { if (d.type === 'enum') return d.options.includes(v) ? v : d.default; if (d.type === 'color') return isHex(v) ? v : d.default; let x = +v; if (v == null || !Number.isFinite(x)) x = d.default; x = cl(x, d.min ?? -Infinity, d.max ?? Infinity); return d.type === 'integer' ? Math.round(x) : x; }
/* one pass over a flat array of rows: a carpet asks for a kind's knobs again and again */
const ROWS = Object.entries(REEF_SCHEMA).map(([k, d]) => { const p = SLOTS.find((s) => k.startsWith(s) && k[s.length] >= 'A' && k[s.length] <= 'Z') ?? ''; return { k, d, p, q: p ? k[p.length].toLowerCase() + k.slice(p.length + 1) : k, set: d.type === 'enum' ? new Set(d.options) : null, int: d.type === 'integer', num: d.type === 'number' || d.type === 'integer' }; });
/** every knob of the row; a knob a save never named reads its body plan's own default */
export function resolveFlat(K = {}) {
  const o = {}, body = PLAN_DEFAULTS[K.plan] ?? PLAN_DEFAULTS.stem;
  for (const { k, d, p, q, set, int, num } of ROWS) { let v = K[k]; if (v === undefined) v = (p ? PLAN_DEFAULTS[K[p + 'Plan']] : body)?.[q];
    if (num) { let x = +v; if (v == null || x !== x || x === Infinity || x === -Infinity) x = d.default; x = x < d.min ? d.min : x > d.max ? d.max : x; o[k] = int ? Math.round(x) : x; } else if (set) o[k] = set.has(v) ? v : d.default; else o[k] = isHex(v) ? v : d.default; }
  return o;
}
const mixHex = (h, t, to = 0) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
const paintOf3 = (mid, tip) => ({ base: mixHex(mid, 0.45), mid, tip });
export function unflatten(K0) {
  const K = resolveFlat(K0), g = { seed: K.seed, lift: K.lift }; for (const k of Object.keys(LIVING_SCHEMA)) if (k !== 'seed') g[k] = K[k];
  g.paint = { base: K.colBase, mid: K.colMid, tip: K.colTip, crest: K.colCrest, vary: 0.2 }; g.paintHold = paintOf3(K.colHold, mixHex(K.colHold, 0.25, 255)); if (K.plan === 'radial') g.paintArm = paintOf3(K.colArm, K.colArmTip); g.paintFloat = paintOf3(K.colFloat, mixHex(K.colFloat, 0.25, 255));
  g.guests = []; for (const p of SLOTS) { const plan = K[prefixed(p, 'plan')]; if (plan === 'none') continue; const q = {}; for (const k of [...Object.keys(GUEST_SCHEMA), ...Object.keys(LIVING_SCHEMA)]) if (k !== 'plan' && !BODY_ONLY.has(k)) q[k] = K[prefixed(p, k)]; q.hold = 'none';
    if (BORROWED.includes(plan)) q.borrow = plan; else q.plan = plan; q.paint = { base: K[prefixed(p, 'colBase')], mid: K[prefixed(p, 'colMid')], tip: K[prefixed(p, 'colTip')], vary: 0.18 }; if (plan === 'radial') q.paintArm = paintOf3(K[prefixed(p, 'colArm')], K[prefixed(p, 'colArmTip')]);
    if (plan === 'radial' && q.n > 40) { q.part = 'polyp'; q.armPart = 'polyp'; } g.guests.push(q); }
  return g;
}
export function flatten(g, look = {}) {
  const K = {}, P = g.paint ?? {}; for (const k of Object.keys(LIVING_SCHEMA)) if (g[k] !== undefined) K[k] = g[k]; if (g.lift) K.lift = g.lift;
  const col = (p, pre) => { if (!p) return; if (p.base) K[pre('colBase')] = p.base; if (p.mid) K[pre('colMid')] = p.mid; if (p.tip) K[pre('colTip')] = p.tip; }; col(P, (x) => x); K.colCrest = P.crest ?? mixHex(P.tip ?? '#c8b070', 0.3, 255); K.colHold = g.paintHold?.mid ?? mixHex(P.base ?? '#3a2f2a', 0.1); if (g.paintArm) { K.colArm = g.paintArm.mid; K.colArmTip = g.paintArm.tip; } if (g.paintFloat) K.colFloat = g.paintFloat.mid; K.colGlow = P.crest ?? P.tip ?? '#ffb070';
  (g.guests ?? []).slice(0, SLOTS.length).forEach((q, i) => { const p = SLOTS[i], pre = (k) => prefixed(p, k); K[pre('plan')] = q.borrow ?? q.plan ?? 'stem'; for (const k of [...Object.keys(GUEST_SCHEMA), ...Object.keys(LIVING_SCHEMA)]) if (k !== 'plan' && !BODY_ONLY.has(k) && q[k] !== undefined) K[pre(k)] = q[k]; col(q.paint ?? {}, pre); const A = q.paintArm ?? (q.plan === 'radial' ? { mid: q.paint?.mid, tip: q.paint?.tip } : null); if (A?.mid) { K[pre('colArm')] = A.mid; K[pre('colArmTip')] = A.tip; } });
  void DARK; return resolveFlat({ ...K, ...look });
}
