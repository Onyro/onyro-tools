// lod-service.js: THE SHARED LOD SERVICE. One culling, level-of-detail, impostor and far-merge service for every kind that registers with it, instead of each recipe running its own: one GPU cull pass a frame for every instance of every kind, with a depth pyramid for occlusion (cull.js createInstanceCuller); one screen-size policy (the bound sphere's diameter on screen, x quality x the budget's bias) picks the level for every kind, with hysteresis; level changes cross-fade by dithering; octahedral impostors stand in at range (impostors.js, a build-time bake when a kind registers); beyond its far size a kind hands its colour to the ground (carpet-far.js createFarMerge); a frame budget (triangles or ms) pulls every switch distance in smoothly when the frame is over it. What stays in its own engine: the carpet (carpet.js: a ring of cells regrown round the eye, its own cull pass and detail ladder; its rows are made and dropped every frame, so they never register) and the trees until the trees merge. const lod = createLodService({ THREE, TSL, renderer, camera, depth: () => texture | null, knobs: { quality: 1.2 } }); scene.add(lod.group) const oak = lod.register('oak', { levels: [{ geometry, material, maxPixels: Infinity }, { geometry, material, maxPixels: 380 }], impostor: { bake: true }, far: { colour: [r, g, b], cover: 0.6 }, castShadow }); const ids = oak.add([{ x, y, z, scale, yaw | q, tint, seed }]); oak.update(ids, transforms); oak.remove(ids); lod.unregister(oak) per frame: lod.update(dt) before the render. lod.set(knob, v), lod.apply(preset), lod.stats(), await lod.readAttributes(ids), lod.dispose() adoptMeshes(lod, root, o): every repeated static mesh under root (the same geometry and material two or more times) becomes one instanced kind: ATTRIBUTES: written by the service, per instance, every frame: lod (0-3 mesh level, 4 impostor, 5 merged into the ground), attention (0..1: how much the eye is on it, near and centred 1, behind or far 0), inView (0/1), and the screen size in px. GPU: lod.nodes.lod (the level a mesh draws), lod.nodes.attention, lod.nodes.inView (varyings), lod.buffers.seen (vec4 per instance: attention, inView, px, lod). CPU: await lod.readAttributes(ids) -> [{ lod, lodPrev, lodFade, attention, inView, px }]; adoptMeshes also copies lod and attention onto each source's userData twice a second. written by the host, per instance: tint (Cd multiplier, 0..2 per channel; the service applies it to meshes and impostors alike), seed (0..1), age, wetness, snow, moss, and attention as a floor (the planner's own care: the attention read is the larger of the eye's and this). handle.setAttributes(ids, {... }), handle.getAttributes(ids); shaders read lod.nodes.tint / seed / age /... P, pscale and orient come from add / update. Nothing else is written per instance.
import { createInstanceCuller, KIND_ROWS, LEVELS_MAX, CODE_IMPOSTOR, CODE_NONE, quatOf, qrot } from './cull.js';
import { createImpostors } from './impostors.js';
import { createSolidRoute } from './lod-solid.js';
import { liveRenderer, dropLive } from '../speed/gpu-rebind.js';   /* the service, its culler, impostors, far merge and rest follow a recovery's new renderer */
import { instanceTwinOf } from '../materials/instance-twin.js';
import { sceneWind } from '../fields/wind.js';
export { lodDrawn } from './lod-drawn.js';   /* picks keep an adopted source (hidden here, drawn as an instance) as shown */
/* the producers' cluster budget (instances x clusters of 64 triangles): three r187 sizes its cluster lists by objects x chunks (capped at 4 M entries of 4 bytes), so a few */
export const SOLID_PRODUCERS = { clusterBudget: 2000000, kindBudget: 1000000 };
import { createFarMerge } from './carpet-far.js';
import { createLodRest } from './lod-occluder.js';
import { errorOfLevel, maxPixelsForError } from '../speed/sse.js';
import { createLevelBudget, LINE_TIERS, heavyOf, nearDetail } from '../speed/level-budget.js';   /* the near plants' detail held to the tier's triangles */
import { frameLine } from '../speed/submit-line.js';
import { createNearFrame } from '../speed/near-frame.js';   /* every whole-scene draw of the near plants billed, the card's time, the record */
import { deviceCaps } from '../speed/mb-ledger.js';
import { deviceNow } from '../speed/device-tier.js';
const SHADOW_STEP = !/[?&]shadowstep=0(&|$)/.test(globalThis.location?.search ?? '');
import { FRAME_TRIANGLES } from '../speed/budgets.js';
import { cardTrouble } from '../speed/held-steps.js'; import { plainName } from './pass-watch.js'; import { watchPipelines } from '../land/land-warm.js';   /* fix4-stage1: a fulfilled warm compile is checked against its pipelines' GPU objects */
import { askWork, takeWork, turnWork, pieceOf, retireLater } from '../speed/gpu-admit.js';   /* rows declared, first reveals admitted, geometry retired after detach */

// THE KNOBS, in the shared knob shape (sdk/src/materials/schema.js header) plus tier and words (what the planner hears). The knob index reads them through menu-declared's knobsFrom 'schema:lod-service.js:LOD_SCHEMA'. live: true = changes the next frame, no rebuild.
export const LOD_SCHEMA = {
  quality:      { type: 'number', default: 1, min: 0.25, max: 2.5, step: 0.05, group: 'Detail', tier: 'essential', live: true, desc: 'how far detail reaches: 2 keeps each detailed level twice as far, 0.5 halves it', words: ['detail distance', 'sharper far away', 'more detail', 'less detail', 'faster'] },
  fadeTime:     { type: 'number', default: 0.35, min: 0.05, max: 1.5, step: 0.05, unit: 's', group: 'Detail', tier: 'essential', live: true, desc: 'seconds a change of detail takes, both levels dithered together so nothing pops', words: ['popping', 'smooth hand-over', 'calm'] },
  farStrength:  { type: 'number', default: 1, min: 0, max: 1.5, step: 0.05, group: 'Far', tier: 'essential', live: true, desc: 'how strongly far things tint the ground they stand on once they are too small to draw', words: ['far colour', 'distant woods', 'ground tint'] },
  speckle:      { type: 'number', default: 0.6, min: 0, max: 1, step: 0.05, group: 'Far', tier: 'more', live: true, desc: 'far things on the ground as a smooth tint (0) or a fine speckle of their colour (1)', words: ['speckle', 'far texture'] },
  farFade:      { type: 'number', default: 1.8, min: 1.1, max: 4, step: 0.1, group: 'Far', tier: 'more', live: true, desc: 'how wide the hand-over to the ground is, in multiples of a thing\'s far size', words: ['far fade'] },
  hysteresis:   { type: 'number', default: 0.12, min: 0, max: 0.4, step: 0.01, group: 'Detail', tier: 'more', live: true, desc: 'how far past a switch a thing must go before it switches back, so nothing flickers on the line', words: ['flicker'] },
  occlusion:    { type: 'boolean', default: true, group: 'Culling', tier: 'more', live: true, desc: 'skip things hidden behind hills and buildings (last frame\'s depth)', words: ['hidden', 'behind the hill'] },
  attnPx:       { type: 'number', default: 240, min: 20, max: 1200, step: 10, unit: 'px', group: 'Attention', tier: 'more', live: true, desc: 'how big on screen a thing must be for full attention (attention also falls toward the frame\'s edge)', words: ['where you look', 'attention', 'focus'] },
  budgetMs:     { type: 'number', default: 0, min: 0, max: 50, step: 0.5, unit: 'ms', group: 'Budget', tier: 'more', live: true, desc: 'a frame-time budget (0 off): over it every switch distance pulls in smoothly; set it above the display\'s frame', words: ['frame budget', 'smooth frame rate', 'phone'] },
  budgetTriangles: { type: 'number', default: 0, min: 0, max: 60e6, step: 1e5, group: 'Budget', tier: 'expert', live: true, desc: 'a triangle budget a frame (0 off): over it every switch distance pulls in until it fits', words: ['triangle budget'] },
  budgetRate:   { type: 'number', default: 1.2, min: 0.1, max: 5, step: 0.1, group: 'Budget', tier: 'expert', live: true, desc: 'how quickly the budget pulls distances in or lets them back out, per second', words: [] },
  minBias:      { type: 'number', default: 0.3, min: 0.05, max: 1, step: 0.05, group: 'Budget', tier: 'expert', live: true, desc: 'the furthest the budget may pull distances in (0.3: to 30 % of their size)', words: [] },
  shadowMargin: { type: 'number', default: 6, min: 0, max: 60, step: 1, unit: 'm', group: 'Culling', tier: 'expert', live: true, desc: 'metres added round the view so things just off screen still cast their shadows in', words: ['shadows off screen'] },
  impostors:    { type: 'boolean', default: true, group: 'Far', tier: 'expert', live: false, desc: 'bake an octahedral impostor for kinds big enough to need one (at build time, re-made when they register again)', words: ['impostors', 'billboards'] },
  warm:         { type: 'boolean', default: false, group: 'Detail', tier: 'expert', live: true, desc: 'a new kind builds its shaders before it shows (compileAsync, off the drawn frame; one kind at a time) and casts its shadow a frame later, so a growing forest never builds every shader in one frame', words: ['stutter while growing', 'hitch when trees appear'] },
  debug:        { type: 'enum', default: 'off', options: ['off', 'levels', 'crossfades', 'normals'], group: 'Debug', tier: 'expert', live: true, desc: 'colour by level (green, yellow, orange, red; blue impostor), show only fades (magenta), or world normals', words: [] },
};
export const LOD_DEFAULTS = () => Object.fromEntries(Object.entries(LOD_SCHEMA).map(([k, v]) => [k, v.default]));
// THE PRESETS. Values only for what differs from the defaults.
export const LOD_PRESETS = {
  balanced: { about: 'the defaults: detail to its switch sizes, quick dithered hand-overs, far things tint the ground' },
  phone:    { about: 'a phone or a weak laptop: detail pulled in, a 33 ms frame budget, a smooth far tint', knobs: { quality: 0.6, budgetMs: 33, speckle: 0.3, fadeTime: 0.3 } },
  sharp:    { about: 'a strong card at rest: detail held half again as far, slower hand-overs, a frame budget only past 20 ms', knobs: { quality: 1.5, fadeTime: 0.5, budgetMs: 20 } },
  calm:     { about: 'slow flights and stills: long hand-overs and a wide band against flicker', knobs: { fadeTime: 0.9, hysteresis: 0.22, farFade: 2.4 } },
};
// THE VIEW'S QUALITY TIER. Before, the tier was decided in six places and recorded nowhere. decideLod is the one decision; everything that picks a level reads the result. decideLod({ query, coarse, shortSide, saved }) -> { tier: 'phone' | 'desktop', preset, knobs, ground: { detail }, sea, tufts, from, overrides: [{ flag, value }] } tier: ?tier= or the device (a coarse pointer and a short side <= 820 px is a phone). preset and knobs: the version's own recipes.lod (saved: a preset name, knobs, or false for the service off), else the tier's preset (phone: 'phone', desktop: 'balanced'); ground.detail: the ground cover's strand detail (0.5, ?carpet=full 1). sea: the sea's tier (phone 'low', else 'medium'; ?sea= overrides). tufts: the tuft pool's tier (the view's; ?tufts= overrides, '0' none). Query flags never write the saved value:
export const LOD_META = new Set(['preset', 'view', 'knobs', 'off']);
export function decideLod({ query = null, coarse = false, shortSide = Infinity, saved = undefined } = {}) {
  const Q = query instanceof URLSearchParams ? query : new URLSearchParams(query ?? ''), overrides = [], flag = (k) => { const v = Q.get(k); if (v != null) overrides.push({ flag: k, value: v }); return v; };
  const qt = flag('tier'), device = coarse && shortSide <= 820 ? 'phone' : 'desktop', tier = qt === 'phone' || qt === 'desktop' ? qt : device;
  const qlod = flag('lod'), off = qlod === '0' || saved === false || saved?.off === true;
  const S = saved && typeof saved === 'object' ? saved : {}, flatKnobs = Object.fromEntries(Object.entries(S).filter(([k]) => !LOD_META.has(k) && k in LOD_SCHEMA));
  const preset = off ? null : (S.preset && LOD_PRESETS[S.preset] ? S.preset : tier === 'phone' ? 'phone' : 'balanced'), knobs = off ? {} : { ...(LOD_PRESETS[preset]?.knobs ?? {}), ...flatKnobs, ...(S.knobs ?? {}) };
  const qc = flag('carpet'), qs = flag('sea'), qtu = flag('tufts');
  /*
 * the service pulls its switch distances in when
 * a frame draws more (budgetTriangles; the near band untouched); a version's own budget wins;
 * OFF by default: All coral island draws 43 to 52 M even at the floor, so the budget only pushed its near-middle corals to coarser levels (close-up SSIM 0.67 against 0.90 run to run)
 */
  const qtb = flag('tribudget');
  /* (speed/device-budget.js, the Switches row "Small card tier") the budget is on at the phone's 3 M with the 60 % floor, as ?tribudget=1 on a phone; ?tribudget=0 keeps it off */
  /* the card's tier sets it (device-budget.js tiers: small 3 M, medium 6 M, large off), so the medium tier gets one too */
  const tierTris = globalThis.__deviceBudget?.tris ?? (globalThis.__deviceBudget?.small ? FRAME_TRIANGLES.phone : 0), smallCard = !off && tierTris > 0 && qtb !== '0' && !(knobs.budgetTriangles > 0);
  if (smallCard) { knobs.budgetTriangles = tierTris; knobs.minBias ??= 0.6; }
  if (!off && knobs.budgetTriangles == null && qtb && qtb !== '0') { knobs.budgetTriangles = +qtb > 1 ? +qtb : FRAME_TRIANGLES[tier] ?? FRAME_TRIANGLES.desktop; knobs.minBias ??= 0.6; }   /* the pull-in floored at 60 %: at 30 % the island's corals went to their coarse level and impostors at 3 x the size */
  return { tier, preset, off, knobs, ground: { detail: qc === 'full' ? 1 : 0.5 }, sea: qs ?? (tier === 'phone' ? 'low' : 'medium'), tufts: qtu ?? tier,
    from: qt ? 'query ?tier=' + qt : coarse && shortSide <= 820 ? 'device: coarse pointer, short side ' + Math.round(shortSide) + ' px' : 'device: desktop', overrides };
}
/* the page's view tier, decided once: the browser's own query and pointer, the version's saved recipes.lod */
export function viewLod(saved) {
  const g = globalThis; if (g.__lensViewLod) return g.__lensViewLod;
  const coarse = !!g.matchMedia?.('(pointer: coarse)')?.matches, shortSide = g.screen ? Math.min(g.screen.width, g.screen.height) : Infinity;
  return (g.__lensViewLod = decideLod({ query: g.location?.search ?? '', coarse, shortSide, saved }));
}
/** write the decision to the build ledger (key 'lod', by 'lod-service') and keep it with the version (recipes.lod.view: what the view used, never read back as a decision) */
export function recordLod(scene, D, ledger) {
  const why = D.overrides.length ? 'session overrides: ' + D.overrides.map((o) => '?' + o.flag + '=' + o.value).join(' ') : D.from;
  const v = { tier: D.tier, preset: D.preset, off: D.off, sea: D.sea, tufts: D.tufts, groundDetail: D.ground.detail };
  if (JSON.stringify(ledger?.get?.(scene, 'lod')) !== JSON.stringify(v)) ledger?.set?.(scene, 'lod', v, 'lod-service', why);   /* once per change, not once per load (a saved version keeps its ledger) */
  const R = (scene.recipes ??= {}); if (R.lod !== false) { const base = R.lod && typeof R.lod === 'object' ? R.lod : {}; R.lod = { ...base, view: { tier: D.tier, preset: D.preset, from: D.from, overrides: D.overrides } }; }
  return D;
}
const DEBUG_OF = { off: 0, levels: 1, crossfades: 2, normals: 3 };

/** the bytes three uploads at a geometry's first draw or compile (every attribute array and the index): what a level's reveal really sends */
/* fix4-stage1: a kind's warm compile (one level, one generation) ends here at the latest; K.warmMs overrides */
export const LOD_WARM_MS = 20000;
export function geometryBytes(g) { let b = 0; for (const k in g?.attributes ?? {}) b += g.attributes[k]?.array?.byteLength ?? 0; return b + (g?.index?.array?.byteLength ?? 0); }
/*
 * one turn of a kind's first reveal through the GPU admission, the answer honoured as given and CHARGED.
 * THE PARTS ARE THE REAL WORK. A kind's reveal uploads its LEVELS' geometry (the rows went up at add); each level is one indivisible upload (three
 * makes its buffers whole), so the plan is one part a level, by its own bytes (k.revealBytes, or the level meshes' geometryBytes), each on its own admitted turn, and the caller compiles or joins
 * THAT level then (k.revealLevel). Answers: 'part' (level k.revealLevel admitted and taken, more to come), 'reveal' (the last level admitted and taken), 'hold' (wait: nothing taken), 'refused'
 * (terminal: a refusal, or one level's upload over one submit, which cannot be sliced). Before, a split charged ms parts across frames and then joined every level in one frame, uncharged.
 * Pure: a test passes its own ask and take
 */
/*
 * A HOLD HAS A CLAIM AND AN END. A level over the 8 ms frame budget was admitted only as the first taker of a frame, and the warm queue waits behind its head, so one
 * big level could hold every kind behind it for good. Now a level held REVEAL_HOLD.claimAfter asks in a row asks with a claim (gpu-admit: admitted while the frame stays under one submit's line, one
 * claim a frame); a level held longer than REVEAL_HOLD.deadlineMs ends the reveal 'refused' with k.revealExpired set: the warm queue moves on (warmStep's refusal path, its levels rolled back) and
 * the service's owner puts the kind back at the queue's TAIL later (requeueHeld). Pure apart from the clock: a test passes its own ask, take and now
 */
export const REVEAL_HOLD = { claimAfter: 30, deadlineMs: 20000, requeueMs: 4000, requeues: 6, slowMs: 60000 };
/* a warm that only ran out of time goes back on the queue's tail after 4, 8, 16.. 60 s (its pipelines go on being made meanwhile, so the next look mostly finds them there); one that really failed never does. Returns how many */
export const warmPause = (n) => Math.min(60000, 4000 * 2 ** Math.max(0, n - 1));
export function requeueSlow({ kinds, queue, stats = {}, now = () => (globalThis.performance?.now?.() ?? Date.now()), pause = warmPause }) {
  const t = now(); let n = 0; for (const k of kinds) { if (!k || k.dead || k.warm !== 'failed' || !k.warmSlow || t - k.warmAt < pause(k.warmTries)) continue; k.warmSlow = false; k.warm = 'queued'; k.revealPlan = null; k.revealExpired = false; queue.push(k); stats.again = (stats.again ?? 0) + 1; n++; } return n;
}
export function revealTurn(k, { ask = askWork, take = takeWork, now = () => (globalThis.performance?.now?.() ?? Date.now()), cfg = REVEAL_HOLD } = {}) {
  const who = 'lod reveal ' + k.name;
  const P = (k.revealPlan ??= { bytes: (k.revealBytes ?? (k.meshes?.length ? k.meshes.map((m) => geometryBytes(m.geometry)) : [Math.max(1, k.count | 0) * 64])).map((b) => Math.max(1, b)), next: 0, holds: 0, since: now() });
  P.holds ??= 0; P.since ??= now();
  if (P.next >= P.bytes.length) return 'reveal';
  const w = { who, bytes: P.bytes[P.next] }, v = ask(w, { claim: P.holds >= cfg.claimAfter });
  if (v.verdict === 'wait') {
    P.holds++; if (now() - P.since < cfg.deadlineMs) return 'hold';
    k.revealExpired = true; k.revealWhy = 'level ' + P.next + ' had no admitted turn in ' + cfg.deadlineMs + ' ms (' + P.holds + ' asks)'; return 'refused';
  }
  if (v.verdict !== 'now') { k.revealExpired = false; k.revealWhy = v.verdict === 'split' ? 'one level of ' + Math.round(v.ms) + ' ms is over one submit' : (v.why || 'refused'); return 'refused'; }
  take(w); if (v.claimed) k.revealClaims = (k.revealClaims ?? 0) + 1; P.holds = 0; P.since = now(); k.revealLevel = P.next++; return P.next >= P.bytes.length ? 'reveal' : 'part';
}
/*
 * the owner of the held-up reveals: each kind whose reveal expired (warm 'refused', revealExpired) goes back on the queue's tail after cfg.requeueMs, its plan started again; after cfg.requeues
 * tries it is named (stats.abandoned), holds no cover any more, and is asked again once a minute. A real refusal (revealExpired false) is never retried. Returns how many it put back. Pure: a test passes its own kinds, queue and clock
 */
export function requeueHeld({ kinds, queue, stats = {}, now = () => (globalThis.performance?.now?.() ?? Date.now()), cfg = REVEAL_HOLD, warn = (m) => console.warn(m) }) {
  const t = now(); let n = 0;
  for (const kind of kinds) {
    if (!kind || kind.dead || kind.warm !== 'refused' || !kind.revealExpired) continue;
    kind.revealTries = kind.revealTries ?? 1; kind.revealAt ??= t;
    if (kind.revealTries > cfg.requeues && !kind.revealAbandoned) { kind.revealAbandoned = true; stats.abandoned = (stats.abandoned ?? 0) + 1; warn('lod-service: ' + kind.name + ' never had a turn to show yet (' + kind.revealWhy + '); asked again once a minute'); }
    if (t - kind.revealAt < (kind.revealAbandoned ? cfg.slowMs ?? 60000 : cfg.requeueMs)) continue;
    kind.revealTries++; kind.revealAt = undefined; kind.revealPlan = null; kind.revealExpired = false; kind.warm = 'queued'; queue.push(kind); stats.requeued = (stats.requeued ?? 0) + 1; n++;
  }
  return n;
}
/** fix3-budgets: the admitted row upload of an add (see createLodService's rows note). queue(start, n, who) asks each piece (at most one submit of rows) before send(start, n) runs it, in order;
 *  a piece with no room waits its own turn (turn: a wait is never a turn). Pure: a test passes its own ask, take, turn and piece */
export const ROW_BYTES = 64;
export function createRowQueue({ send, ask = askWork, take = takeWork, turn = turnWork, piece = () => pieceOf('bytes'), rowBytes = ROW_BYTES } = {}) {
  const Q = [], stats = { queued: 0, sent: 0, waits: 0, owed: 0, splits: 0, refused: 0, why: null }; let pending = null, dead = false;
  const go = (e) => { const i = Q.indexOf(e); if (i < 0) return; Q.splice(i, 1); stats.owed -= e.n; stats.sent++; send(e.s, e.n); };
  /*
 * fix3-integrate: every answer of the turn is read. A piece is one submit at the tier it was cut for; when the tier steps down the same piece comes back 'split' at once (no frame waited), and
 * the pump asked again with it for ever: a promise loop that never yields to the page. A split now cuts the head piece in parts; a refusal (or a split of one row) drops the piece, counted and named
 * (stats.refused, stats.why), never sent unpaid; only an expired wait asks again (the turn already waited its frames)
 */
  const cutHead = (e, parts) => { const per = Math.max(1, Math.ceil(e.n / Math.max(2, parts | 0))), out = []; for (let s = e.s; s < e.s + e.n; s += per) out.push({ s, n: Math.min(per, e.s + e.n - s), who: e.who }); Q.splice(Q.indexOf(e), 1, ...out); stats.splits++; };
  const bad = [];   /* fix4-stage1: the rows a refusal dropped (never sent): an adopter keeps its source drawn for these */
  const refuse = (e, r) => { const i = Q.indexOf(e); if (i < 0) return; Q.splice(i, 1); stats.owed -= e.n; stats.refused++; stats.why = String(r?.why || r?.verdict || 'no answer').slice(0, 120); bad.push([e.s, e.n]); };
  const inR = (id, s, n) => id >= s && id < s + n;
  const pump = () => {
    while (Q.length && !dead) { const e = Q[0], w = { who: e.who, bytes: e.n * rowBytes }; if (ask(w).verdict !== 'now') break; take(w); go(e); }
    if (!Q.length || pending || dead) return; const e = Q[0];
    pending = Promise.resolve(turn({ who: e.who, bytes: e.n * rowBytes })).then((r) => { pending = null; if (dead) return; const v = r?.verdict;
      if (v === 'now') go(e); else if (v === 'split' && e.n > 1) cutHead(e, r.parts); else if (r?.expired) stats.waits++; else refuse(e, r);
      pump(); }, () => { pending = null; });
  };
  return {
    stats, get size() { return Q.length; },
    /* fix4-stage1: is this row still waiting for its upload, or was its upload refused (never sent) */
    owes(id) { return Q.some((e) => inR(id, e.s, e.n)); },
    refusedRow(id) { return bad.some(([s, n]) => inR(id, s, n)); },
    queue(start, n, who = 'lod rows') { if (dead || !(n > 0)) return; for (let i = bad.length - 1; i >= 0; i--) if (bad[i][0] < start + n && start < bad[i][0] + bad[i][1]) bad.splice(i, 1); const per = Math.max(1, Math.floor(piece() / rowBytes)); for (let s = start; s < start + n; s += per) { const k = Math.min(per, start + n - s); Q.push({ s, n: k, who }); stats.queued++; stats.owed += k; } pump(); },
    stop() { dead = true; Q.length = 0; stats.owed = 0; },
  };
}
/*
 * THE TABLE'S ROWS: freed ids go back as merged ranges, so a later add of n finds n in a row; an add no range holds takes the high water (which only rises); past cap it
 * says so (onFull) and throws. T: { highWater, cap } (the culler, or a plain object in node). -> { alloc(n) -> start, freeRanges([[start, n]]), free, freeRows() }
 */
export function createRowRanges(T, onFull = null) {
  const free = [];
  function freeRanges(rs) { if (!rs.length) return; for (const [a, n] of rs) free.push([a, n]); free.sort((a, b) => a[0] - b[0]); let w = 0; for (let j = 1; j < free.length; j++) { const last = free[w]; if (last[0] + last[1] === free[j][0]) last[1] += free[j][1]; else free[++w] = free[j]; } free.length = w + 1; }   /* the high water never falls here (the S13 re-review of 1607a9f45: cull.writeInstances raises it again after a remove, so rows lowered under it were lost for good) */
  function alloc(n) {
    for (let j = 0; j < free.length; j++) if (free[j][1] >= n) { const s = free[j][0]; free[j][0] += n; free[j][1] -= n; if (!free[j][1]) free.splice(j, 1); return s; }
    const s = T.highWater; if (s + n > T.cap) { try { onFull?.({ what: 'instances', n, max: T.cap }); } catch { /* the host's notice must never break the build */ } throw new Error(`lod-service: capacity ${T.cap} exceeded`); } T.highWater = s + n; return s;
  }
  return { alloc, freeRanges, free, freeRows: () => { let k = 0; for (const r of free) k += r[1]; return k; } };
}
export function createLodService({ THREE, TSL, renderer, camera, capacity = 65536, maxKinds = 32, depth = null, occluders = null, impostor = {}, far = {}, knobs = {}, visibleCapacity, onFull = null } = {}) {
  const { Fn, uniform, storage, float, int, uint, vec3, vec4, select, length, max, floor, smoothstep, positionGeometry, normalGeometry, normalLocal, instanceIndex,
    materialColor, materialOpacity, screenCoordinate, interleavedGradientNoise } = TSL;
  renderer = liveRenderer(renderer);   /* every call goes to the page's current renderer (web/build.js recover: __rendererRebind); three makes the buffers again on it from the arrays it keeps */
  const K = { ...LOD_DEFAULTS(), ...knobs };
  { let w = null; try { w = new URLSearchParams(globalThis.location?.search ?? '').get('lodwarm'); } catch (e) { w = null; } if (w === '1') K.warm = true; else if (w === '0') K.warm = false; }   /* ?lodwarm=1 compiles a new kind's levels in the background before they show (the Switches row) */
  /*
 * the layout reserves each kind's count on every level it has
 * (LEVELS_MAX) and its impostors, so the lists need up to capacity x (LEVELS_MAX + 1); they were made at x3. Made at the worst case once, at creation (262,144 rows: 5.2 MB), never grown in a frame
 */
  const cull = createInstanceCuller({ THREE, TSL, renderer, capacity, maxKinds, visibleCapacity: visibleCapacity || capacity * (LEVELS_MAX + 1) });
  const visOver = { n: 0, worst: 0, last: 0, dropped: 0 };   /* a layout past the lists: counted (stats().visOver), its caps cut to the room left (no write past the buffer) */
  const { pos, quat, visible, seen } = cull.buffers;
  // host attributes, two vec4 a instance: A = tint (packed r x 65536 + g x 256 + b, byte / 128), seed, age, attention floor; B = wetness, snow, moss, stretchY
  const attrArrA = new Float32Array(cull.cap * 4), attrArrB = new Float32Array(cull.cap * 4);
  const attrAttrA = new THREE.StorageBufferAttribute(attrArrA, 4), attrAttrB = new THREE.StorageBufferAttribute(attrArrB, 4);
  const attrA = storage(attrAttrA, 'vec4', cull.cap).setName('lodAttrABuf'), attrB = storage(attrAttrB, 'vec4', cull.cap).setName('lodAttrBBuf');
  const TINT_ONE = 128 * 65536 + 128 * 256 + 128, byte = (v) => Math.max(0, Math.min(255, Math.round(v * 128)));
  const packTint = (c) => byte(c[0]) * 65536 + byte(c[1]) * 256 + byte(c[2]), unpackTint = (t) => [Math.floor(t / 65536) / 128, (Math.floor(t / 256) % 256) / 128, (t % 256) / 128];
  const idHash = (id) => ((Math.imul(id, 2654435761 | 0) >>> 0) >>> 8) / 16777216;
  const group = new THREE.Group(); group.name = 'lod-service';

  // ---- shared per-instance nodes: one shader per material type; the per-mesh list offset and level are object uniforms
  const uBase = uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.lodBase | 0);
  const uLevel = uniform(0, 'int').onObjectUpdate(({ object }) => object.userData.lodLevel | 0);
  const uBakeKind = uniform(-1, 'int').onObjectUpdate(({ object }) => object.userData.lodBakeKind ?? -1);
  const U = { camMain: uniform(new THREE.Vector3()), farFade: uniform(K.farFade), debug: uniform(0, 'int') };
  /* the list read and the id it holds are clamped in the shader (a cap the layout cut can never be read past, a stale entry never indexes past the rows) */
  const isBake = uBakeKind.greaterThanEqual(0), entry = visible.element(TSL.min(uBase.add(instanceIndex), TSL.uint(cull.visCap - 1)));
  const iid = TSL.min(entry.bitAnd(0xffffff), TSL.uint(cull.cap - 1)), fadeByte = entry.shiftRight(24), ps = pos.element(iid), qk = quat.element(iid);
  const kindId = select(isBake, uBakeKind, TSL.clamp(int(qk.w), int(0), int(cull.maxKinds - 1))),   /* gb-stall-7: a freed row's w is -1; the kind row is never read outside the table */ q = quatOf(TSL, qk), scale = ps.w, kRow = (i) => cull.buffers.kinds.element(kindId.mul(KIND_ROWS).add(i));
  const farAlphaV = Fn(() => {   // the far fade, per instance, by the cull's own formula (the main camera, not the shadow camera)
    const b = kRow(0), farPx = kRow(2).x, c = ps.xyz.add(qrot(TSL, q, b.xyz.mul(scale)));
    const px = b.w.mul(scale).mul(2).mul(cull.U.projScale).div(max(length(c.sub(U.camMain)), float(0.001))).mul(cull.U.quality).mul(cull.U.bias);
    return select(isBake.or(farPx.lessThanEqual(0)), float(1), smoothstep(farPx, farPx.mul(U.farFade), px));
  });
  const aA = attrA.element(iid), aB = attrB.element(iid), sn = seen.element(iid);
  /* THE HEIGHT STRETCH a copy (add's stretchY; the carpet cells' crown-lift buckets, at most 8 %): the local y x stretchY before the uniform scale; 0, never written, is 1 */
  const syV = select(isBake, float(1), select(aB.w.greaterThan(0), aB.w, float(1)));
  const tintOf = (t) => vec3(floor(t.div(65536)), floor(t.div(256)).mod(256), t.mod(256)).div(128);
  const nodes = {
    isBake, kindId, iid, q, scale, position: ps.xyz, kRow,
    fade: select(isBake, float(127), float(fadeByte)).toVarying('vLodFade'), farAlpha: farAlphaV().toVarying('vLodFar'), kindIdV: float(kindId).toVarying('vLodKind'),
    hash: float(iid.mul(uint(2654435761)).shiftRight(8)).div(16777216).toVarying('vLodHash'), qV: q.toVarying('vLodQuat'), kindColour: kRow(7).xyz.toVarying('vLodColour'),
    normalW: qrot(TSL, q, normalGeometry).toVarying('vLodNormalW'),
    tint: select(isBake, vec3(1), tintOf(aA.x)).toVarying('vLodTint'), seed: select(isBake, float(0), aA.y).toVarying('vLodSeed'), age: select(isBake, float(0), aA.z).toVarying('vLodAge'),
    attention: select(isBake, float(0), max(sn.x, aA.w)).toVarying('vLodAttention'), inView: select(isBake, float(1), sn.y).toVarying('vLodInView'),
    wetness: select(isBake, float(0), aB.x).toVarying('vLodWetness'), snow: select(isBake, float(0), aB.y).toVarying('vLodSnow'), moss: select(isBake, float(0), aB.z).toVarying('vLodMoss'),
    lod: float(uLevel),
  };
  // the dithered keep: the incoming level keeps noise < t a, the outgoing t a <= noise < a (a = far alpha): the two add up to one surface, and the hand-over to the ground is the same dither
  nodes.keep = Fn(() => {
    const n = interleavedGradientNoise(screenCoordinate.xy), f = nodes.fade, t = f.mod(128).div(127), outgoing = f.greaterThanEqual(127.5), a = nodes.farAlpha, ta = t.mul(a);
    return select(outgoing, n.greaterThanEqual(ta).and(n.lessThan(a)), n.lessThan(ta));
  })();
  const DEBUG_COLOURS = [[0.1, 0.9, 0.2], [0.95, 0.85, 0.1], [1, 0.45, 0.05], [0.9, 0.1, 0.1], [0.15, 0.45, 1]];
  nodes.debugColour = Fn(([base, nW]) => {
    let lv = vec3(...DEBUG_COLOURS[4]); for (let i = 3; i >= 0; i--) lv = select(uLevel.equal(i), vec3(...DEBUG_COLOURS[i]), lv);
    const fading = nodes.fade.mod(128).lessThan(126.5), m1 = select(U.debug.equal(1), vec3(lv), vec3(base)), m2 = select(fading, vec3(1, 0, 1), vec3(base).mul(0.35));
    return select(U.debug.equal(3), vec3(nW).mul(0.5).add(0.5), select(U.debug.equal(2), m2, m1));
  });
  /*
 * a kind's material, wrapped once: the instance transform from the GPU buffers (an existing positionNode runs first, in local space), the crossfade dither AND-ed with any mask, the debug colours and the tint.
 * A kind with its own maskShadowNode must AND lod.nodes.keep into it itself.
 */
  function inject(mat) {
    if (mat.userData.lodInjected) return; mat.userData.lodInjected = true;
    const userPos = mat.positionNode, userMask = mat.maskNode, userColour = mat.colorNode;
    mat.positionNode = Fn(() => { const local = userPos ?? positionGeometry; normalLocal.assign(select(isBake, normalGeometry, qrot(TSL, q, normalGeometry))); return select(isBake, local, qrot(TSL, q, local.mul(vec3(scale, scale.mul(syV), scale))).add(ps.xyz)); })();
    mat.maskNode = userMask ? nodes.keep.and(userMask) : nodes.keep;
    if (mat.maskShadowNode) mat.maskShadowNode = nodes.keep.and(mat.maskShadowNode);
    const base = userColour ? vec4(userColour) : vec4(materialColor, materialOpacity);
    /*
 * the base is made a variable at the top of the colour's own stack. Built as the debug select's argument, the material's.toVar() nodes (the coral body's trunk, limb, rib) were
 * assigned only inside the debug-view branch that first built them, and the normal view read them unassigned: 0, black (the WGSL of endless-coral-mountains' coral body)
 */
    mat.colorNode = Fn(() => { const b = vec4(base).toVar('lodBase'); return vec4(nodes.debugColour(b.xyz.mul(nodes.tint), nodes.normalW), b.w); })();
    mat.needsUpdate = true;
  }
  const imp = createImpostors({ THREE, TSL, renderer, cull, nodes, U, uLevel, uBase, tile: 64, capacity: 16, ...((desk) => ({ bakeTris: desk ? 24e6 : 6e6, maxViews: desk ? 64 : 16 }))((() => { try { return deviceCaps(deviceNow(renderer)).cls === 'desktop'; } catch (e) { return false; } })()), minCols: 8, onCard: (kind, on) => cardIn(kind, on), onNone: (kind) => cardNone(kind), ...impostor });
  imp.mesh.visible = false; group.add(imp.mesh);   // shown by layout() once a kind has impostors: an empty indirect draw still costs a draw call
  let farMerge = null; const farOf = () => (farMerge ??= createFarMerge({ THREE, TSL, renderer, cull, U, K, ...far }));   // made on first use: a kind with far, or a ground asking for groundNode

  // ---- the registry
  const kindsList = []; let dirtyLayout = false, dataGen = 0;   /* dataGen: any add, remove, update or kind change wakes the rest gate (lod-occluder.js) */
  const toIndexed = (g) => { if (g.index) return g; const n = g.attributes.position.count, idx = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); return g; };
  /* freed ids go back as merged ranges, so a later add of n finds n in a row (they went back one id each, never merged, and once the high water reached the capacity every add of more than one threw) */
  const RR = createRowRanges(cull, onFull), freeRanges = RR.freeRanges, alloc = RR.alloc;   /* the allocator a pure part, the cells' table replay runs this one */
  const churn = { reg: 0, unreg: 0 };   /* how many kinds were made and let go on this page (a still page makes none) */
  function register(name, opts) {
    const reuse = kindsList.findIndex((kd) => kd.dead), k = reuse >= 0 ? reuse : kindsList.length;
    if (k >= maxKinds) { try { onFull?.({ what: 'kinds', name, max: maxKinds }); } catch { /* the host's notice must never break the build */ } throw new Error('lod-service: too many kinds'); }
    const levels = opts.levels.slice(0, LEVELS_MAX), g0 = levels[0].geometry; g0.computeBoundingSphere();
    const bs = opts.bounds || { center: g0.boundingSphere.center.clone(), radius: g0.boundingSphere.radius };
    if (opts.sse ?? globalThis.__lodSse) levelsByError(levels, bs.radius, { ...(globalThis.__lodSse || {}), ...(opts.sse || {}), shared: opts.bounds });   /* screen-space error switches, ?lodsse=1 */
    const kind = { name, index: k, levels, bs, count: 0, ids: new Set(), meshes: [], opts, tris: [], shTris: [], shGeos: [], line: false, impostor: !!(K.impostors && opts.impostor && opts.impostor.bake !== false), far: opts.far ? opts.far : null, shown: true }; if (kind.far) farOf();
    levels.forEach((lv, i) => {
      inject(lv.material);
      const src = toIndexed(lv.geometry), g = new THREE.BufferGeometry();
      for (const a in src.attributes) g.setAttribute(a, src.attributes[a]);
      g.setIndex(src.index); g.boundingSphere = new THREE.Sphere(bs.center.clone(), bs.radius * 1e6);
      g.setIndirect(cull.buffers.argsAttr, (k * LEVELS_MAX + i) * 5 * 4); cull.setArgs(k * LEVELS_MAX + i, src.index.count);
      const m = new THREE.Mesh(g, lv.material); m.frustumCulled = false; m.userData.noShadow = lv.castShadow === false; m.castShadow = (opts.castShadow ?? true) && !m.userData.noShadow;   /* a level may opt out of shadows (lv.castShadow false: the grove's mid trees) */ m.receiveShadow = opts.receiveShadow ?? true;
      m.userData.lodLevel = i; m.userData.worstCopies = 0; m.userData.nearLine = () => kind.line; m.onBeforeRender = () => { if (kind.line) nearF?.touch(); }; m.userData.lensCrowd = true; m.userData.noPick = true; m.name = `${name}.L${i}`; kind.meshes.push(m); kind.tris.push(src.index.count / 3); group.add(m);
      /*
 * A LEVEL'S SHADOW DRAWS A LIGHTER MESH'S TRIANGLES for the same copies, only one its maker measured within 5 cm of
 * that level: a second draw record (cull.js argsArr's second
 * half: the pass writes the same count into both), its geometry the next level's own buffers (nothing uploaded twice), swapped in only while three draws the shadow map (onBeforeShadow / onAfterShadow, r187
 * ShadowBaseNode). A shadow map's render object is its own (its render context), so neither draw is ever remade. Up to four maps a frame redrew every near plant at full detail
 */
      const nx = opts.shadowGeos?.[i]; let sh = 0; if (SHADOW_STEP && m.castShadow && nx) { const s2 = toIndexed(nx), same = Object.keys(src.attributes).sort().join() === Object.keys(s2.attributes).sort().join();
        if (same && s2.index.count < src.index.count) { const g2 = new THREE.BufferGeometry(); for (const a in s2.attributes) g2.setAttribute(a, s2.attributes[a]); g2.setIndex(s2.index); g2.boundingSphere = g.boundingSphere; const slot = cull.slotCount + k * LEVELS_MAX + i; g2.setIndirect(cull.buffers.argsAttr, slot * 5 * 4); cull.setArgs(slot, s2.index.count);
          m.onBeforeShadow = () => { m.geometry = g2; }; m.onAfterShadow = () => { m.geometry = g; }; kind.shGeos.push(g2); sh = s2.index.count / 3; } }
      kind.shTris.push(m.castShadow ? sh || src.index.count / 3 : 0);
    });
    churn.reg++; kindsList[k] = kind; writeKindRows(kind);
    if (K.warm && opts.warm !== false && typeof renderer.compileAsync === 'function') { for (const m of kind.meshes) group.remove(m); kind.warm = 'queued'; warmQ.push(kind); }
    if (kind.impostor) { imp.bake(kind); writeKindRows(kind); }   /* its card comes over the next frames (impostors.js step); until then its rows say it has none */
    dirtyLayout = true; dataGen++; occluders?.touch?.(); return makeHandle(kind);
  }
  // THE WARM QUEUE: a new kind waits outside the drawn group while renderer.compileAsync builds its node states and pipelines for the scene's own lights (cooperative: it yields between objects), then joins the group without its shadow, and casts its shadow one frame later, one kind at a time. A transparent kind is never compiled ahead (three r186: compileAsync on a transparent object stalls, CLAUDE.md): it joins at once, still one kind a frame.
  const warmQ = [], shadowQ = []; let warming = null, warmGen = 0; const warmStats = { compiled: 0, direct: 0, failed: 0, maxMs: 0 };
  const sceneOf = () => { let r = group; while (r.parent) r = r.parent; return r.isScene ? r : null; };
  /*
 * fix4-stage1: NO WAIT, TIMEOUT OR REFUSAL OF THE WARM ENDS AS A JOIN.
 * - every level's compile is one GENERATION (warming = { kind, gen, at }): it ends at K.warmMs (LOD_WARM_MS, 20 s) checked every frame, and an answer from an older generation is ignored (warmStats.late);
 * - the queue is let go (warming null) on every outcome: ready, failed, rejected, the deadline, the kind gone;
 * - a FULFILLED compile is checked against its pipelines' GPU objects (watchPipelines, the land warm's check): a pipeline still building is waited for (to the same deadline); a failed one, none made, or
 * a renderer with no pipeline table (unverified) fail the kind; a REJECTED compile fails it. A failed kind never joins (warm 'failed', warmWhy, counted), like a refusal;
 * - levels joined one by one (no scene, or a transparent kind) are taken out again on a later refusal or failure (rollback): never a partial LOD left drawing;
 * - the warm turned off since the kind queued: it joins as any kind does without the warm (its first draw compiles), never through an unchecked compile
 */
  const warmMs = () => K.warmMs ?? LOD_WARM_MS;
  const rollback = (kind) => { for (const m of kind.meshes) if (m.parent === group) group.remove(m); };
  const pipeState = (made) => { const be = renderer.backend; if (!renderer._pipelines?.getForRender || typeof be?.get !== 'function') return 'unverified'; if (!made.length) return 'none'; let open = false;
    for (const pl of made) { const d = be.get(pl); if (d?.error === true) return 'failed'; if (d?.pipeline === undefined) open = true; } return open ? 'open' : 'ready'; };
  const troubleOf = (k) => { const n = plainName(k.name), key = 'lod-' + k.name, bad = !k.dead && k.ids.size > 0 && k.shown !== false && (k.warm === 'failed' || (k.warm === 'refused' && (!k.revealExpired || k.revealAbandoned))); if (!bad) { if (k.warm !== 'queued' || k.dead) cardTrouble(key, null); return; } cardTrouble(key, { kind: 'plants: ' + n, why: (k.warm === 'failed' ? k.warmWhy : k.revealWhy) ?? '', title: 'One kind of plant is still missing', sub: k.warmSlow || k.revealExpired ? n + ': the graphics card is busy, it is asked again' : n + ': the graphics card refused it. Reload the page' }); };
  const WHY = { unverified: 'its pipelines cannot be checked on this renderer', none: 'no pipeline was made for it', failed: 'a pipeline failed to compile', open: 'the deadline passed with its pipeline still building' };
  function failKind(kind, why) { if (warmQ[0] === kind) warmQ.shift(); kind.warm = 'failed'; kind.warmWhy = String(why).slice(0, 160); warmStats.failed++; rollback(kind); troubleOf(kind); try { console.warn('lod-service: warm', kind.name, kind.warmWhy); } catch (e) { /* no console */ } }
  function endWarm(w) { if (warming !== w) return false; warming = null; w.watch?.stop(); w.tmp?.remove(w.lv); return true; }
  function joinKind(kind, how) { kind.warm = how; kind.warmTries = 0; troubleOf(kind); if (kind.dead) return; for (const m of kind.meshes) { m.castShadow = false; m.visible = kind.shown; group.add(m); } try { globalThis.__sceneAdded?.({ kinds: [kind.name] }); } catch (e) { /* no edit bus on this page */ }   /* paint-job2-bind: a kind's meshes join the scene when their warm ends, after any add edit; */ if (kind.opts.castShadow ?? true) shadowQ.push(kind); }
  function levelReady(w) { if (!endWarm(w)) return; const kind = w.kind; warmStats.maxMs = Math.max(warmStats.maxMs, Math.round(performance.now() - w.at)); if (w.last) { if (warmQ[0] === kind) warmQ.shift(); warmStats.compiled++; joinKind(kind, 'compiled'); } }
  function levelFailed(w, why) { if (!endWarm(w)) return; if (why === WHY.open || why === 'deadline') { warmStats.timedOut = (warmStats.timedOut ?? 0) + 1; w.kind.warmSlow = true; w.kind.warmTries = (w.kind.warmTries ?? 0) + 1; w.kind.warmAt = performance.now(); } failKind(w.kind, why); }
  /** the generation in flight: its compile answered (phase 'check') or not; read every frame until ready, failed or the deadline */
  function checkWarm() {
    const w = warming; if (!w) return; if (w.kind.dead) { endWarm(w); if (warmQ[0] === w.kind) warmQ.shift(); rollback(w.kind); return; }
    const t = performance.now(); w.spent = (w.spent ?? 0) + Math.min(1000, t - (w.seen ?? w.at)); w.seen = t; const late = w.spent > warmMs();   /* time the page is drawing; five minutes in a hidden tab are one look */
    if (w.phase === 'check') { const st = pipeState(w.made); if (st === 'ready') { levelReady(w); return; } if (st === 'open' && !late) return; levelFailed(w, WHY[st] ?? st); return; }
    if (late) levelFailed(w, 'deadline');
  }
  function warmStep() {
    if (shadowQ.length) { const kind = shadowQ.shift(); if (!kind.dead) for (const m of kind.meshes) m.castShadow = (kind.opts.castShadow ?? true) && !m.userData.noShadow; return; }
    if (warming) { checkWarm(); return; }
    if (!warmQ.length) return;
    /* a kind's FIRST REVEAL waits for a frame with room for its rows (its copies x 64 B, gpu-admit.js); it is asked again next frame, never dropped */
    /*
 * the answer is honoured as given and the reveal is CHARGED: 'now' takes it; 'split' takes one part a frame (k0.revealParts) and reveals after the last;
 * 'wait' asks next frame; 'refuse' is terminal (the kind stays out of the drawn group, counted in warmStats.refused; its rows still draw through the service)
 */
    /*
 * with the warm on, a kind is revealed LEVEL BY LEVEL, each level's upload on its own admitted turn (revealTurn 'part'): compiled alone then (compileAsync makes its
 * buffers), or, where a kind is not compiled ahead (transparent, no scene), joined alone then (its first draw makes them); the kind shows whole after the last. A refusal is terminal (counted)
 */
    const kind = warmQ[0]; if (kind.dead) { warmQ.shift(); rollback(kind); return; }
    const root = sceneOf(), clear = kind.meshes.every((m) => !(Array.isArray(m.material) ? m.material.some((x) => x.transparent) : m.material?.transparent));
    if (!K.warm) { warmQ.shift(); warmStats.direct++; joinKind(kind, 'direct'); return; }   /* the warm turned off since this kind queued: joined as without the warm, never an unchecked compile */
    const r = revealTurn(kind); if (r === 'hold') return;
    if (r === 'refused') { warmQ.shift(); kind.warm = 'refused'; warmStats.refused = (warmStats.refused ?? 0) + 1; rollback(kind); return; }   /* N5: levels joined earlier leave with it */
    const lv = kind.meshes[kind.revealLevel], last = r === 'reveal'; warmStats.parts = (warmStats.parts ?? 0) + 1;
    if (!root || !clear) { if (lv) { lv.castShadow = false; lv.visible = kind.shown; group.add(lv); } if (last) { warmQ.shift(); warmStats.direct++; joinKind(kind, 'direct'); } return; }
    if (!lv) { if (last) { warmQ.shift(); warmStats.compiled++; joinKind(kind, 'compiled'); } return; }
    const tmp = new THREE.Group(); lv.visible = true; tmp.add(lv);
    const w = warming = { kind, gen: ++warmGen, at: performance.now(), lv, tmp, last, phase: 'compile', made: [], watch: null };
    w.watch = watchPipelines(renderer, (ro, pl) => { if (pl && ro?.object === lv && warming === w) w.made.push(pl); });
    let p; try { p = renderer.compileAsync(tmp, camera, root); } catch (e) { levelFailed(w, 'compile threw: ' + String(e?.message ?? e).slice(0, 120)); return; }
    Promise.resolve(p).then(() => { if (warming !== w) { warmStats.late = (warmStats.late ?? 0) + 1; return; } w.watch?.stop(); w.phase = 'check'; checkWarm(); },
      (e) => { if (warming !== w) { warmStats.late = (warmStats.late ?? 0) + 1; return; } levelFailed(w, 'compile rejected: ' + String(e?.message ?? e).slice(0, 120)); });
  }
  /* fix4-budgets: a kind whose reveal hold expired goes back on the warm queue's tail (requeueHeld); warm.held lists every refused kind with why */
  const requeueReveals = () => { requeueSlow({ kinds: kindsList, queue: warmQ, stats: warmStats, ...(K.warmPause ? { pause: K.warmPause } : {}) }); requeueHeld({ kinds: kindsList, queue: warmQ, stats: warmStats }); for (const k of kindsList) if (k && (k.warm === 'refused' || k.warm === 'failed')) troubleOf(k); };
  const heldReveals = () => kindsList.filter((k) => k && !k.dead && k.warm === 'refused').map((k) => ({ name: k.name, why: k.revealWhy ?? '', expired: !!k.revealExpired, tries: k.revealTries ?? 1, abandoned: !!k.revealAbandoned }));
  function unregister(handle) {
    const kind = kindsList[handle.index]; if (!kind || kind.dead || kind.name !== handle.kind) return;
    handle.remove([...kind.ids]); for (const m of kind.meshes) { group.remove(m); const g = m.geometry; retireLater(() => g.dispose()); } for (const g of kind.shGeos ?? []) retireLater(() => g.dispose());   /* detached first, disposed after the frames that may still draw it */
    if (kind.impostor) imp.drop(kind); cardDone(kind); if (noCard.delete(kind)) sayCards(); churn.unreg++; dataGen++; occluders?.touch?.(); Object.assign(kind, { dead: true, cell: -1, levels: [], meshes: [], tris: [], shTris: [], shGeos: [], line: false, impostor: false, far: null, count: 0 }); writeKindRows(kind); dirtyLayout = true;
  }
  /*
 * a kind's card is there (all its views baked) or gone (a grown atlas): only then do its rows name it. askCard(rank): who wants it, the lowest first (level-budget.js cardRank), -> a promise
 * for a kind whose card is still to come, null when nothing is waited for: the cells' copies come once it is in (coral/members.js, recipe-members.js), so a far copy never stands bare nor as a mesh
 */
  let stirred = 0;   /* what this service changed on screen since it was made, for a picture that rests (stir, below) */
  function cardIn(kind, on) { if (kind.dead) return; writeKindRows(kind); dirtyLayout = true; dataGen++; stirred++; if (on) { cardDone(kind); if (kind.cardAgain) { kind.cardAgain = false; sayCards(); } } }
  /* a kind that got no cell (the atlas at the card's largest texture, or its bytes refused) draws its meshes at every distance, the pull counts them; the page is told (onFull what 'cards') and it is asked for again every 5 s */
  let noCardAt = 0; const noCard = new Set(), sayCards = () => { try { onFull?.({ what: 'cards', kinds: noCard.size, names: [...noCard].slice(0, 6).map((k) => k.name) }); } catch (e) { /* the host's notice must never break a build */ } };
  function cardNone(kind) { kind.impostor = false; if (!noCard.size) noCardAt = performance.now(); noCard.add(kind); writeKindRows(kind); dirtyLayout = true; dataGen++; cardDone(kind); if (!kind.cardAgain) { stirred++; sayCards(); } }   /* refused again changes nothing on screen: it is no stir (a held photo ended every 5 s while the chip was up) */
  const cardsAgain = () => { for (const k of [...noCard]) { noCard.delete(k); if (k.dead) continue; k.cardAgain = true; k.impostor = true; imp.bake(k); writeKindRows(k); } };
  const cardDone = (kind) => { const W = kind.cardWait; kind.cardWait = null; for (const f of W ?? []) f(); };
  const askCard = (kind, rank = 1e6) => { if (kind.dead || !kind.impostor || !kind.rebaking) return null; kind.cardRank = Math.min(kind.cardRank ?? Infinity, rank); return new Promise((f) => (kind.cardWait ??= []).push(f)); };
  const cardInfo = (kind) => { const v = kind.rows?.[1]?.[3] ?? -1; return { imp: v > 0 ? v : 0, bare: v < -1.5 }; };
  function writeKindRows(kind) {
    const L = kind.levels, T = [1, 2, 3].map((i) => (L[i] ? L[i].maxPixels : -1)), fo = kind.far || {};
    const card = kind.impostor && !kind.rebaking, impPx = card ? (kind.opts.impostor.maxPixels ?? (L.length > 1 ? L[L.length - 1].maxPixels * 0.5 : 80)) : kind.opts.impostor && kind.opts.impostor.bake !== false && K.impostors ? -2 : -1;   /* -2: a card wanted and not there (cull.js lineBare) */
    const farPx = kind.opts.minPixels ?? fo.minPixels ?? 1.5, col = fo.colour || fo.color || [0.5, 0.5, 0.5];
    kind.rows = [[kind.bs.center.x, kind.bs.center.y, kind.bs.center.z, kind.bs.radius], [...T, impPx], [farPx, L.length, card ? 1 : 0, kind.opts.impostor?.roughness ?? 0.85],
      ...[0, 1, 2, 3].map((i) => [kind.layout ? kind.layout[i].base : 0, kind.layout ? kind.layout[i].cap : 0, i === 0 ? (kind.cell ?? -1) : i === 1 && kind.line ? 1 : i === 2 && kind.line ? heavyOf(kind.tris[0]) : 0, i === 0 ? (kind.opts.impostor?.glow ?? 0) : 0]), [col[0], col[1], col[2], kind.far ? (fo.cover ?? 0.6) : 0]];
    cull.writeKind(kind.index, kind.rows); if (kind.info) lineB?.rebill(kind.info, cardInfo(kind));   /* its card landed or is gone: its copies are billed as they now draw, in this frame */
  }
  function layout() {
    layGen++;   /* the counts are read again after a layout (readDue) */
    let off = 0, impCount = 0, need = 0;
    for (const kind of kindsList) {
      kind.layout = [0, 1, 2, 3].map((i) => { const lv = kind.levels[i]; if (!lv) return { base: 0, cap: 0 }; const want = Math.min(kind.count, lv.maxInstances ?? Infinity), base = Math.min(off, cull.visCap), capL = Math.max(0, Math.min(want, cull.visCap - base)); need += want; off = base + capL; kind.meshes[i].userData.lodBase = base; kind.meshes[i].userData.worstCopies = capL; return { base, cap: capL }; });
      if (kind.impostor && !kind.rebaking) impCount += kind.count;
    }
    const impWant = Math.min(impCount, impostor.maxInstances ?? Infinity), impCap = Math.max(0, Math.min(impWant, cull.visCap - off)); need += impWant; cull.U.impBase.value = off; cull.U.impCap.value = impCap; imp.mesh.userData.lodBase = off; imp.mesh.userData.worstCopies = impCap; off += impCap;
    visOver.last = Math.max(0, need - cull.visCap); if (visOver.last) { visOver.n++; visOver.worst = Math.max(visOver.worst, need); visOver.dropped = visOver.last; if (visOver.n === 1 || visOver.n % 50 === 0) console.warn(`lod-service: visible lists need ${need} entries, have ${cull.visCap}: ${visOver.last} slots cut (they fall to the next level or are not drawn)`); }
    for (const kind of kindsList) writeKindRows(kind);
    imp.mesh.visible = impCap > 0; dirtyLayout = false;
  }
  const _q = new THREE.Quaternion(), _e = new THREE.Euler();
  function writeOne(i, kindIndex, t, stride8, j) {
    let x, y, z, s, qx, qy, qz, qw;
    if (stride8) { const o = j * 8; x = t[o]; y = t[o + 1]; z = t[o + 2]; s = t[o + 3]; qx = t[o + 4]; qy = t[o + 5]; qz = t[o + 6]; qw = t[o + 7]; }
    else { ({ x = 0, y = 0, z = 0 } = t); s = t.scale ?? t.pscale ?? 1; if (t.q ?? t.orient) [qx, qy, qz, qw] = t.q ?? t.orient; else { _q.setFromEuler(_e.set(t.pitch || 0, t.yaw || 0, t.roll || 0)); ({ x: qx, y: qy, z: qz, w: qw } = _q); } }
    if (qw < 0) { qx = -qx; qy = -qy; qz = -qz; }
    cull.posArr.set([x, y, z, s], i * 4); cull.quatArr.set([qx, qy, qz, kindIndex], i * 4);
  }
  const ranges = (arr) => { const s = [...arr].sort((a, b) => a - b), out = []; for (const id of s) { const r = out[out.length - 1]; if (r && r[0] + r[1] === id) r[1]++; else out.push([id, 1]); } return out; };
  const ATTR_NAMES = ['tint', 'seed', 'age', 'attention', 'wetness', 'snow', 'moss', 'stretchY'];
  /*
 * AN ADD'S ROWS GO UP ON AN ADMITTED TURN. The rows are written on the CPU at once (ids, picking and the producers' writes
 * hold); their GPU upload (the cull's position and quaternion rows, the two attribute rows: ROW_BYTES a copy) is asked first, in pieces of at most one submit, in add order. A piece the frame has no
 * room for waits in rowQ for its own turn (turnWork, a wait never a turn); until then its slots are still the dead rows the card holds (quaternion w = -1: the cull draws nothing there). A later
 * remove or update of those ids writes the CPU rows and the flush sends what is current. rowStats { queued, sent, waits, owed }
 */
  const RQ = createRowQueue({ send: (s, n) => { cull.writeInstances(s, n); uploadAttrs(s, n); dataGen++; } }), queueRows = RQ.queue, rowStats = RQ.stats;
  function writeAttrs(i, a) {
    if (a.tint) attrArrA[i * 4] = packTint(a.tint); if (a.seed !== undefined) attrArrA[i * 4 + 1] = a.seed; if (a.age !== undefined) attrArrA[i * 4 + 2] = a.age; if (a.attention !== undefined) attrArrA[i * 4 + 3] = a.attention;
    if (a.wetness !== undefined) attrArrB[i * 4] = a.wetness; if (a.snow !== undefined) attrArrB[i * 4 + 1] = a.snow; if (a.moss !== undefined) attrArrB[i * 4 + 2] = a.moss; if (a.stretchY > 0) attrArrB[i * 4 + 3] = Math.max(0.5, Math.min(2, a.stretchY));
  }
  const uploadAttrs = (start, n) => { attrAttrA.addUpdateRange(start * 4, n * 4); attrAttrA.needsUpdate = true; attrAttrB.addUpdateRange(start * 4, n * 4); attrAttrB.needsUpdate = true; };
  function makeHandle(kind) {
    return {
      kind: kind.name, index: kind.index, meshes: kind.meshes, get count() { return kind.count; },
      add(list) {
        const stride8 = ArrayBuffer.isView(list), n = stride8 ? list.length / 8 : list.length, start = alloc(n), ids = new Uint32Array(n);
        for (let j = 0; j < n; j++) { const i = start + j; writeOne(i, kind.index, stride8 ? list : list[j], stride8, j); ids[j] = i; kind.ids.add(i); attrArrA.set([TINT_ONE, idHash(i), 0, 0], i * 4); attrArrB.set([0, 0, 0, 0], i * 4); if (!stride8) writeAttrs(i, list[j]); }
        queueRows(start, n, 'lod ' + kind.name); kind.count += n;   /* fix3-budgets: the rows' upload asked BEFORE it is sent (pieces of one submit, in order); */ dirtyLayout = true; dataGen++; stirred++; if (farMerge) farMerge.dirty = true; return ids;
      },
      setAttributes(ids, values) { const many = Array.isArray(values); ids.forEach((id, j) => { if (kind.ids.has(id)) writeAttrs(id, many ? values[j] : values); }); for (const [s, n] of ranges(ids)) uploadAttrs(s, n); },
      getAttributes(ids) { return Array.from(ids, (id) => ({ tint: unpackTint(attrArrA[id * 4]), seed: attrArrA[id * 4 + 1], age: attrArrA[id * 4 + 2], attention: attrArrA[id * 4 + 3], wetness: attrArrB[id * 4], snow: attrArrB[id * 4 + 1], moss: attrArrB[id * 4 + 2], stretchY: attrArrB[id * 4 + 3] || 1 })); },
      remove(ids) { const gone = []; for (const id of ids) { if (!kind.ids.delete(id)) continue; cull.quatArr[id * 4 + 3] = -1; gone.push(id); kind.count--; } freeRanges(ranges(gone)); for (const [s, n] of ranges(ids)) cull.writeInstances(s, n); dirtyLayout = true; dataGen++; if (gone.length) stirred++; if (farMerge) farMerge.dirty = true; },
      update(ids, transforms) { const stride8 = ArrayBuffer.isView(transforms); ids.forEach((id, j) => writeOne(id, kind.index, stride8 ? transforms : transforms[j], stride8, j)); for (const [s, n] of ranges(ids)) cull.writeInstances(s, n); dataGen++; if (farMerge) farMerge.dirty = true; },
      /*
 * fix4-stage1: can this id's copy be seen yet? 'yes' (its rows are on the card and the kind is in the drawn group), 'wait' (rows owed, or the kind still warming) or 'no' (gone,
 * its rows refused, the kind failed or refused): an adopter hides its source only on 'yes'
 */
      drawable(id) { if (kind.dead || !kind.ids.has(id) || RQ.refusedRow(id) || kind.warm === 'failed' || kind.warm === 'refused') return 'no'; if (RQ.owes(id) || kind.warm === 'queued' || !kind.meshes.some((m) => m.parent === group)) return 'wait'; return 'yes'; },
      /* what the near plants' pull reads of this kind (speed/level-budget.js add), and the kind put on the line: its levels follow setLine's pull instead of the budget's bias */
      get levelInfo() { const L = kind.levels; return (kind.info ??= { tris: kind.tris.slice(), shadow: kind.shTris.slice(), px: [1, 2, 3].map((i) => (L[i] ? L[i].maxPixels : -1)), ...cardInfo(kind), R: kind.bs.radius }); },   /* one object a kind, kept true as its card comes and goes */
      /** its card still to come: a promise, the lowest rank baked first; null when there is nothing to wait for */ askCard: (rank) => askCard(kind, rank), get cardOwed() { return !!kind.impostor && !!kind.rebaking && !kind.dead; },
      onLine(on = true) { if (kind.dead || kind.line === !!on) return; kind.line = !!on; writeKindRows(kind); dataGen++; },
      /** show or hide the whole kind (its host group was hidden): the meshes stop drawing, the instances stay */
      show(on) { kind.shown = !!on; for (const m of kind.meshes) m.visible = kind.shown; },
    };
  }

  // ---- the budget: over it, a global bias scales every screen size by sqrt(target / measured), smoothed, floored at minBias, with a 12 % dead band
  const budget = { mode: 'off', target: 0, measured: 0, bias: 1, action: 'off' }, holds = new Map();
  let emaMs = 16.7, reading = false, frameNo = 0;
  const OLD_READ = typeof location !== 'undefined' && new URLSearchParams(location.search).get('lodread') === '8', lastCam = new Float32Array(16); let lastReadAt = -1e9, lastKinds = -1, lastLay = -1, layGen = 0, trail = false;
  /** the view moved, or kinds or instances changed, since the last read, and 250 ms have passed */
  const readDue = (cam) => {
    const t = performance.now(); if (t - lastReadAt < 250) return false; const e = cam.matrixWorld.elements; let moved = false;
    for (let i = 0; i < 16; i++) if (Math.abs(e[i] - lastCam[i]) > 1e-4) { moved = true; break; }
    const changed = moved || kindsList.length !== lastKinds || layGen !== lastLay;
    if (!changed) { if (!trail || t - lastReadAt < 600) return false; trail = false; lastReadAt = t; return true; }   /* one more read once the view has rested (fades and hysteresis settle over a few frames), then none */
    lastCam.set(e); lastKinds = kindsList.length; lastLay = layGen; lastReadAt = t; trail = true; return true;
  };
  function stepBudget(dt) {
    const tri = K.budgetTriangles > 0, ms = !tri && K.budgetMs > 0; budget.mode = tri ? 'triangles' : ms ? 'ms' : 'off';
    if (budget.mode === 'off') { budget.bias += (1 - budget.bias) * Math.min(1, dt * K.budgetRate * 2); budget.action = budget.bias > 0.999 ? 'off' : 'releasing'; return; }
    /* the line kinds hold their own triangles (level-budget.js); the rest keep what the budget leaves, never under a quarter of it, so near plants never pull the page's other items in to the floor */
    budget.target = tri ? Math.max(K.budgetTriangles - (stats_.line || 0), K.budgetTriangles * 0.25) : K.budgetMs; budget.measured = tri ? Math.max(0, (stats_.triangles || 0) - (stats_.line || 0)) : emaMs; if (!budget.measured) return;
    const ratio = budget.target / budget.measured; let want = budget.bias * Math.sqrt(ratio); if (ratio > 1 && ratio < 1.12) want = budget.bias;
    want = Math.min(1, Math.max(K.minBias, want)); budget.bias += (want - budget.bias) * Math.min(1, dt * K.budgetRate);
    const pct = Math.round(budget.bias * 100), moving = Math.abs(want - budget.bias) > 0.005;
    budget.action = ratio < 1 ? `over: pulling distances in to ${pct}%` : pct < 100 && moving ? `under: letting distances out (${pct}%)` : pct < 100 ? `within budget, holding at ${pct}%` : 'within budget';
  }
  const stats_ = { line: 0, shadow: 0, triangles: 0, visible: 0, perKind: {}, impostors: 0 }, _size = new THREE.Vector2();
  let cullCamera = null;
  // OCCLUSION from our own small depth pass: the occluders (the ground: hills hide what stands behind them) drawn depth-only at 512 x 256 with this frame's camera, before the culls, into the shared depth pyramid (cull.js sharedHiz) that the instance culler AND every point cull (the carpet) test against. A host with its own scene depth passes depth: () => texture instead (last frame's).
  /* the depth pass, pyramid, cull and readbacks rest while nothing changed (lod-occluder.js) */
  const occGet = () => (typeof occluders === 'function' ? occluders() : occluders); occGet.touch = () => { occluders?.touch?.(); };
  const rest = createLodRest({ THREE, renderer, cull, getList: occGet, fadeS: () => K.fadeTime, isOn: () => !!K.occlusion }), _key = new Float64Array(12);
  /** a land or occluder edited in place (brush, erode, add, delete): the next frame re-picks the occluders, renders the depth and culls again */
  const touchOccluders = () => { occGet.touch(); rest.touch(); }; (globalThis.__lodTouch ??= () => { for (const s of globalThis.__lodServices ?? []) s.touchOccluders?.(); });
  /*
 * THE NEAR PLANTS' PULL. The carpet cells' members give their copies here (coral/members.js route 'service'); solved on the CPU from where they stand (speed/level-budget.js), the
 * least pull that holds the tier's triangles in the main view and the submit line over the view and its shadow maps, whatever way the eye looks. No copies: p 0, nothing runs
 */
  let lineB = null, nearF = null; const OWE = {}; (globalThis.__liftOwed ??= new Map()).set(OWE, { name: 'plant cards', owed: () => { let n = 0; for (const k of kindsList) if (!k.dead && k.rebaking && !k.cardAgain && k.cardWait?.length) n++; return n; } });
  /* and for the kinds with plants standing whose first draw is still being made (their meshes join the page only then), a held one that will be asked again too; a kind given up is named (nameless: 'growth'), never waited for */
  const OWE_KIND = {}; globalThis.__liftOwed.set(OWE_KIND, { name: 'near plants', owed: () => { let n = 0; for (const k of kindsList) { if (!k || k.dead || k.shown === false || !k.ids.size) continue; if ((k.warm === 'queued' && !k.warmTries) || (k.warm === 'refused' && k.revealExpired && !k.revealAbandoned)) n++; } return n; } });   /* the cover waits for the cards the near plants wait for (load-hold.js) */
  const lineOf = () => { if (lineB) return lineB; let C = null; try { C = deviceCaps(deviceNow(renderer)); } catch (e) { C = deviceCaps({}); } const T = C.cls === 'desktop' ? LINE_TIERS.desktop : LINE_TIERS.rest; lineB = createLevelBudget({ mainTris: T.mainTris, lineTris: frameLine(C) * T.line || Infinity }); nearF = createNearFrame({ renderer, line: frameLine(C) * T.line || Infinity, most: T.mainTris }); lineB.detail(nearDetail()); return lineB; };
  const _lsz = new THREE.Vector2(); function lineStep(cam, dt) { if (!lineB) return; const t = performance.now(), time = nearF.card(t); nearF.views(lineB, t); renderer.getDrawingBufferSize(_lsz); const half = THREE.MathUtils.degToRad(cam.fov ?? 50) / 2, e = cam.matrixWorld.elements, L = lineB.frame({ x: e[12], y: e[13], z: e[14] }, { pxPerRad: (_lsz.y / (2 * Math.tan(half))) * K.quality, halfFov: Math.atan(Math.tan(half) * (cam.aspect ?? _lsz.x / Math.max(1, _lsz.y))) }, t, dt, time); if (L) { stirred++; cull.U.line.value.set(L.bias, L.fullPx, L.nearM, L.cardBias); cull.U.lineSnap.value = L.snap ? 1 : 0; cull.U.lineBare.value = L.bare ?? 1; cull.U.lineAll.value = L.all ?? 1; }
    nearF.step(lineB, { eye: { x: e[12], y: e[13], z: e[14] }, owed: imp.owed, baking: imp.owed ? kindsList.filter((k) => !k.dead && k.rebaking && k.line).slice(0, 6).map((k) => k.name) : null, time }); }
  function update(dt = 1 / 60) {
    frameNo++; if (dirtyLayout) layout(); imp.step?.(); if (frameNo % 30 === 0) requeueReveals(); if (noCard.size && performance.now() - noCardAt > 5000) { noCardAt = performance.now(); cardsAgain(); } if (warmQ.length || shadowQ.length) warmStep();   /* fix4-budgets: the held-up reveals' owner, outside warmStep */
    sceneWind().step(camera);   /* the one wind's clock and its rigs (solid parts' instance matrices), once a frame whoever calls */
    const cam = cullCamera || camera; cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); _key[0] = dataGen; _key[1] = kindsList.length; _key[2] = layGen; _key[3] = K.quality; _key[4] = K.hysteresis; _key[5] = K.attnPx; _key[6] = K.fadeTime; _key[7] = K.shadowMargin; _key[8] = K.occlusion ? 1 : 0; _key[9] = K.farFade; lineStep(cam, dt); _key[10] = Math.round(budget.bias * 1000) + (lineB ? Math.round(lineB.p * 1e4) * 1e4 : 0); _key[11] = DEBUG_OF[K.debug] ?? (K.debug | 0);
    const { own, run } = rest.frame(cam, dt, _key, depth != null);
    if (!own && run) { const t = typeof depth === 'function' ? depth() : depth; if (t) cull.setDepth(t, 'prev'); }
    if (!cull.highWater && !kindsList.some((kd) => !kd.dead)) { if (run) {   /* with kinds registered the cull runs even over 0 rows, so no kind draws last frame's lists */ renderer.getDrawingBufferSize(_size); cull.setCamera(camera, { width: _size.x, height: _size.y, cullCamera: cam }); cull.buildPyramid(); } return; }   // no kinds yet: the pyramid still serves the carpet
    emaMs += (dt * 1000 - emaMs) * 0.1; stepBudget(dt); if (!run) return;   /* at rest: no depth render, no pyramid, no cull, no readback */
    const cu = cull.U; cu.count.value = cull.highWater; cu.quality.value = K.quality; cu.bias.value = budget.bias; cu.hyst.value = K.hysteresis; cu.attnPx.value = K.attnPx;
    cu.fadeStep.value = Math.max(1, Math.round(dt / K.fadeTime * 255)); cu.margin.value = K.shadowMargin; cu.occlusion.value = K.occlusion ? 1 : 0;
    U.farFade.value = K.farFade; U.debug.value = DEBUG_OF[K.debug] ?? (K.debug | 0);
    renderer.getDrawingBufferSize(_size); cull.setCamera(camera, { width: _size.x, height: _size.y, cullCamera: cullCamera || camera });
    U.camMain.value.copy(cu.cam.value); farMerge?.update(K, dt); cull.run();
    /*
 * the counts are read only when the view or the kinds changed since the last read
 * , at most one in flight and one every 250 ms; ?lodread=8 restores the old every-8-frames read
 */
    if (!reading && (OLD_READ ? frameNo % 8 === 0 : readDue(cam))) readCounts();
  }
  async function readCounts() {
    reading = true;
    try {
      const buf = new Uint32Array(await renderer.getArrayBufferAsync(cull.buffers.argsAttr)); let tri = 0, vis = 0, ln = 0, shT = 0; const per = {};
      /*
 * only what draws counts: a hidden kind (its host hidden, or its level meshes hidden because a whole copy on meshlets draws it) keeps culling
 * but draws nothing; counted, it read 12.8 M on Sea 1's small-card overview where the View panel saw 4 to 5 M, and the budget pulled the shown kinds in for triangles nobody drew
 */
      const drawn = (m) => { for (let p = m; p; p = p.parent) if (p.visible === false) return false; return true; };
      for (const kind of kindsList) { if (kind.dead) continue; const c = kind.meshes.map((m, i) => (kind.shown === false || !drawn(m) ? 0 : buf[(kind.index * LEVELS_MAX + i) * 5 + 1])); c.forEach((n, i) => { tri += n * kind.tris[i]; if (kind.line) ln += n * kind.tris[i]; shT += n * (kind.shTris[i] ?? 0); vis += n; }); per[kind.name] = c; }
      const ni = buf[cull.IMP * 5 + 1]; tri += ni * 2; vis += ni; Object.assign(stats_, { line: ln, shadow: shT + ni * 2, triangles: tri, visible: vis, perKind: per, impostors: ni });
    } catch { /* not on the GPU yet */ }
    reading = false;
  }
  /*
 * THE PRODUCERS' SOLID ROUTE. A producer (the grove's bark, recipe members) asks lod.solid.take() first:
 * a solid still kind becomes one static InstancedMesh the hybrid draws through meshlet clusters (its own levels and per-cluster culling, one batch per material); null keeps it on the service.
 * needMeshlet: only while the hybrid is live (window.__meshlet), never a plain full-detail draw. Its group sits in the service's group (hidden with it). ?solid=0 off.
 */
  let solidRoute = null; const solidGroup = new THREE.Group(); solidGroup.name = 'lod-solid-producers'; group.add(solidGroup);
  /* the route is ON for the producers whose solid parts move by instance matrices (the coral members, sdk/src/fields/wind.js); ?solid=0 off. */
  /* the meshlet readout's carpet line (meshlet-hybrid.js chip): what the carpets on this page draw where, and the frame's draw calls */
  globalThis.__meshletLine = () => { const s = solidRoute?.stats?.(), W = globalThis.__wind, live = kindsList.filter((k) => !k.dead); let dc = null; try { dc = renderer.info?.render?.drawCalls ?? null; } catch { dc = null; }
    return `Carpets: ${s?.meshletKinds ?? 0} solid parts on meshlets (${s?.instances ?? 0} placed), ${live.length} kinds on the service${dc != null ? `, ${dc} draw calls` : ''}${W ? `, wind ${W.ms.toFixed(2)} ms` : ''}`; };
  const solidOf = () => (solidRoute ??= createSolidRoute({ THREE, group: solidGroup, cfg: { needMeshlet: true, ...SOLID_PRODUCERS } }));
  /* every service on the page, for the tier pace (device-budget.js startTierPace: a notch down sets its triangle budget live; a service with its own budget is left alone) */
  const API = {
    __tierBudget: !(knobs.budgetTriangles > 0) || knobs.budgetTriangles === globalThis.__deviceBudget?.tris,
    get solid() { return solidOf(); },
    group, register, unregister, update, nodes, knobs: K, schema: LOD_SCHEMA, presets: LOD_PRESETS, cull, impostors: imp, far: { groundNode: (base, o) => farOf().groundNode(base, o), get merge() { return farMerge; } }, ATTR_NAMES, kinds: kindsList, churn,
    attributes: { attrA, attrB, attrAttrA, attrAttrB }, buffers: { seen, seenAttr: cull.buffers.seenAttr, state: cull.buffers.state },
    /** the standard attributes the service writes, per instance (reads two buffers back: call it a few times a second at most) */
    async readAttributes(ids) {
      const [st, se] = await Promise.all([renderer.getArrayBufferAsync(cull.buffers.stateAttr), renderer.getArrayBufferAsync(cull.buffers.seenAttr)]), S = new Uint32Array(st), E = new Float32Array(se);
      return Array.from(ids, (id) => ({ lod: S[id] & 7, lodPrev: (S[id] >> 3) & 7, lodFade: (S[id] >> 8) & 255, attention: Math.max(E[id * 4], attrArrA[id * 4 + 3]), inView: E[id * 4 + 1], px: E[id * 4 + 2] }));
    },
    async readLevels(ids) { return (await this.readAttributes(ids)).map(({ lod, lodPrev, lodFade }) => ({ lod, lodPrev, lodFade })); },
    set(name, v) { if (name in K) K[name] = v; }, setQuality(v) { K.quality = v; },
    /*
 * a knob held while something stands: hold(owner, { budgetMs: 30 }) sets it unless the page set its own (a value other than
 * the default, not held by anyone: kept, the hold does nothing for that knob); release(owner) puts back what was there when the first hold came, or the next holder's value
 */
    hold(owner, knobs = {}) { const D = LOD_DEFAULTS(); for (const [k, v] of Object.entries(knobs)) { if (!(k in K)) continue; let h = holds.get(k);
      if (!h) { if (K[k] !== D[k]) continue; h = { was: K[k], by: new Map() }; holds.set(k, h); } h.by.set(owner, v); K[k] = v; } return this.held(); },
    release(owner) { for (const [k, h] of holds) { if (!h.by.delete(owner)) continue; if (h.by.size) K[k] = [...h.by.values()].pop(); else { K[k] = h.was; holds.delete(k); } } return this.held(); },
    held() { return Object.fromEntries([...holds].map(([k, h]) => [k, { value: K[k], by: [...h.by.keys()], was: h.was }])); }, setBudget({ triangles = 0, ms = 0 } = {}) { K.budgetTriangles = triangles; K.budgetMs = ms; },
    /** a preset by name (LOD_PRESETS) or a knobs object: the knobs it names, the rest back to the defaults */
    apply(p) { const kn = typeof p === 'string' ? LOD_PRESETS[p]?.knobs ?? {} : p ?? {}; Object.assign(K, LOD_DEFAULTS(), kn); holds.clear(); return { ...K }; },
    /** the near plants' level budget (made on first use) */ get lineBudget() { return lineOf(); },
    /*
 * for a picture that rests (still.js through __cells.stir, carpet-residency.js): n goes up when copies come or go, a kind joins the drawing, a card is whole or given up, the atlas grows,
 * the pull moves; busy while a card is still to be baked or the pull is on its way: under a held picture this service does not run, so what it still owes must end the hold. A reader only
 */
    stir: () => ({ n: stirred + imp.grew + warmStats.compiled + warmStats.direct, busy: imp.busy || !!lineB?.settling }),
    setTierLimit(name, level, n) { const kind = kindsList.find((k) => k.name === name); if (!kind || !kind.levels[level]) return; kind.levels[level].maxInstances = n; dirtyLayout = true; },
    setCullCamera(cam) { cullCamera = cam; }, cut() { cull.cut(); },
    /* who holds the rows, biggest first, and the free ranges */
    kindCounts(n = 14) { return { cap: cull.cap, highWater: cull.highWater, freeRows: RR.freeRows(), freeRanges: RR.free.length, top: kindsList.filter((k) => !k.dead).map((k) => [k.name, k.count]).sort((a, b) => b[1] - a[1]).slice(0, n) }; },
    stats() {
      const live = kindsList.filter((k) => !k.dead);
      return { instances: live.reduce((a, k) => a + k.count, 0), kinds: live.length, visible: stats_.visible, triangles: stats_.triangles, impostors: stats_.impostors, perKind: stats_.perKind, quality: K.quality, shadowTriangles: stats_.shadow /* one shadow map's: the page draws up to four a frame */, line: lineB ? { ...lineB.read(), drawnM: +(stats_.line / 1e6).toFixed(2) } : null,
        budget: { ...budget }, warm: { queued: warmQ.length + (warming ? 1 : 0), shadows: shadowQ.length, ...warmStats, held: heldReveals() }, solidUnrevealed: solidRoute?.unrevealed?.() ?? [], rows: { ...rowStats, waiting: RQ.size }, meshes: group.children.filter((m) => m.visible).length, occlusion: !!cull.hiz.U.on.value, hizBuilds: cull.hiz.builds, visCap: cull.visCap, visOver: { ...visOver } };
    },
    /* what the service HOLDS per live kind whose name has `prefix`: { name, count, heights: Float32Array } the height each registered copy stands at (its scale x the level-0 geometry's height), read from the instance rows, whether in view or not (stats().perKind only counts what draws now, and an impostor is not in it) */
    instanceHeights(prefix = '') {
      return kindsList.filter((k) => !k.dead && k.name.startsWith(prefix)).map((k) => { const g = k.levels[0].geometry; g.computeBoundingBox(); const H = g.boundingBox.max.y - g.boundingBox.min.y, ids = [...k.ids], heights = new Float32Array(ids.length); ids.forEach((id, j) => { heights[j] = cull.posArr[id * 4 + 3] * H; }); return { name: k.name, count: k.count, height0: H, heights }; });
    },
    /*
 * what each live kind whose name has `prefix` holds, for the tracer's stand-ins (sdk/src/trace/service-proxies.js):
 * { name, geometry (level 0), material, mesh (level 0, for its world matrix), count, rows: Float32Array 8 a copy (x, y, z, scale, qx, qy, qz, qw) } read from the instance rows; scale 0 is a hidden copy
 */
    traceRows(prefix = '') {
      return kindsList.filter((k) => !k.dead && k.shown !== false && k.name.startsWith(prefix)).map((k) => { const ids = [...k.ids], rows = new Float32Array(ids.length * 8);
        ids.forEach((id, j) => { const o = j * 8, q = id * 4; for (let c = 0; c < 4; c++) rows[o + c] = cull.posArr[q + c]; const qx = cull.quatArr[q], qy = cull.quatArr[q + 1], qz = cull.quatArr[q + 2];
          rows[o + 4] = qx; rows[o + 5] = qy; rows[o + 6] = qz; rows[o + 7] = Math.sqrt(Math.max(0, 1 - qx * qx - qy * qy - qz * qz)); });   /* w from xyz, as cull.js quatOf (writeOne keeps w >= 0) */
        return { name: k.name, geometry: k.levels[0].geometry, material: k.levels[0].material, mesh: k.meshes[0] ?? null, count: ids.length, rows }; });
    },
    async benchCull(n = 60, withPyramid = true) { const device = renderer.backend.device, t = []; for (let r = 0; r < 5; r++) { await device.queue.onSubmittedWorkDone(); const t0 = performance.now(); for (let i = 0; i < n; i++) (withPyramid ? cull.run() : cull.cullOnly()); await device.queue.onSubmittedWorkDone(); t.push((performance.now() - t0) / n); } t.sort((a, b) => a - b); return { ms: +t[2].toFixed(3), spread: +(t[4] - t[0]).toFixed(3), instances: cull.highWater }; },
    get cullRuns() { return rest.runs; }, touchOccluders, get occluderRest() { return rest; },
    dispose() { dropLive(renderer); globalThis.__liftOwed?.delete(OWE); globalThis.__liftOwed?.delete(OWE_KIND); nearF?.dispose(); RQ.stop(); rest.dispose(); try { globalThis.__lodServices?.delete(API); } catch { /* none */ } solidRoute?.dispose(); for (const kind of kindsList) { kind.meshes.forEach((m) => { group.remove(m); m.geometry.dispose(); }); for (const g of kind.shGeos ?? []) g.dispose(); } imp.dispose(); farMerge?.dispose(); kindsList.length = 0; group.removeFromParent(); },
  };
  try { (globalThis.__lodServices ??= new Set()).add(API); } catch { /* none */ }
  return API;
}

// ================================================================================================ adoptMeshes: the existing kinds register Every static mesh under root that repeats becomes ONE instanced kind of the service: one draw (and one shadow draw) for all its copies instead of one each, the GPU's frustum and occlusion cull, the dithered hand-overs, and an impostor when the kind is heavy (impostorTris). The sources stay where they are, drawn no more (visible = false); sync() follows them every other frame: a moved, scaled or regrown source moves its instance, a hidden ancestor hides it (scale 0), a removed source drops it, and a rescan every rescanS seconds takes in new ones. lod and attention are copied onto source.userData. Left alone (the old path): instanced and skinned meshes, transparent or array materials, a material with its own positionNode (wind, its own instancing), frustumCulled = false (custom vertex work), non-uniform scale, unique meshes, anything with userData.noLod, the service's own meshes.
const LONE_ON = !/[?&]lonesolid=0(&|$)/.test(globalThis.location?.search ?? '');   /* ?lonesolid=0 leaves a lone plant unique (the old way) */
const UNIQUE_PLANT = /tree|coral|botany|grove|blossom|crown|trunk|bark|branch|plant|shrub|fungus|anemone|frond|kelp|fern/i;
const chainOf = (m, root) => { let s = ''; for (let p = m; p && p !== root; p = p.parent) s += (p.name || '') + ' '; return s; };
/*
 * A shared material that reads values PER OBJECT lost them
 * when its meshes became one InstancedMesh: the one object has none. Two ways back, one program per material type either way:
 * DIALS: a material library class material (userData.lensDials; dials from mesh.userData.lensMat.buf) is drawn by its per-instance twin (materials/instance-twin.js, lib.instanceClass): each source's
 * dials are a row of the class's table (shared by equal dials), its seed and Age and Wear ride in lmInst; meshlets keep working (attributes, not object uniforms). ?adoptdials=0 turns it off.
 * OBJECT: any other per-object value (OBJ_KEYS: the villa layers' tint, kind, glow and house values v, the surface kit's userData.kit, a lensMat without a twin) splits the kind by those values and the
 * kind's meshes carry them (fade copied live); such a kind never goes on meshlets. A source whose material or geometry changes leaves its kind and is taken in again by the next scan.
 * ?adoptdials=0 turns both off (the old path, for an A/B).
 */
const DIALS_ON = !/[?&]adoptdials=0(&|$)/.test(globalThis.location?.search ?? '');
const OBJ_KEYS = ['tint', 'kind', 'glow', 'v', 'kit', 'lensMat'], LIVE_KEYS = ['fade'];
const SEED_LANE = 36, WEAR_LANES = [40, 44];   /* kit.js DIAL.seed (9, x) and DIAL.wearAge's vec4 (10): a mesh's own seed and Age and Wear, not its look */
const bufKey = (b) => { let s = ''; const n = Math.min(48, b.length ?? Object.keys(b).length); for (let i = 0; i < n; i++) { if (i === SEED_LANE || (i >= WEAR_LANES[0] && i < WEAR_LANES[1])) continue; s += (Math.round(b[i] * 1e4) / 1e4) + ','; } return s; };
const sameBuf = (a, b) => { const n = Math.min(48, a.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; };
const objIds = new WeakMap(); let objNext = 1; const idOfObj = (v) => { let i = objIds.get(v); if (!i) objIds.set(v, (i = objNext++)); return i; };
export function objectSig(m, twin = null) {
  const u = m.userData; let s = ''; if (!DIALS_ON) return s;   /* ?adoptdials=0 is the whole old path (the A/B's before) */
  for (const k of OBJ_KEYS) {
    const v = u[k]; if (v == null) continue;
    try {
      if (k === 'lensMat') { if (twin || !v.buf) continue; s += '|lm' + bufKey(v.buf); }
      else if (k === 'v') s += '|v' + (typeof v === 'object' ? idOfObj(v) : v);
      else if (k === 'kit') { const { seed, ...rest } = v; void seed; s += '|kit' + JSON.stringify(rest); }
      else if (v.isColor) s += '|' + k + v.getHexString();
      else s += '|' + k + (typeof v === 'object' ? JSON.stringify(v) : v);
    } catch (e) { void e; s += '|' + k + idOfObj(v); }
  }
  return s;
}
const twinCache = new WeakMap();
/** the per-instance twin of a mesh's class material (null: not a dial material, or ?adoptdials=0) */
export function dialTwinOf(m) {
  if (!DIALS_ON) return null; const mt = m.material, lm = m.userData.lensMat;
  if (!mt?.userData?.lensDials || mt.userData.lensTable || lm?.surface) return null;
  let t = twinCache.get(mt); if (t === undefined) { t = instanceTwinOf(mt); twinCache.set(mt, t); } return t;
}
const shallowGeo = (THREE, g) => { const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); if (g.index) c.setIndex(g.index); for (const gr of g.groups) c.addGroup(gr.start, gr.count, gr.materialIndex); c.setDrawRange(g.drawRange.start, g.drawRange.count); c.boundingSphere = g.boundingSphere?.clone() ?? null; c.boundingBox = g.boundingBox?.clone() ?? null; c.userData = { ...g.userData }; c.name = g.name; return c; };
export function adoptMeshes(lod, root, o = {}) {
  const THREE = o.THREE, minCount = o.minCount ?? 2, impostorTris = o.impostorTris ?? 1500, maxRadius = o.maxRadius ?? 30, rescanS = o.rescanS ?? 2;
  const kinds = new Map(), bySource = new Map(), stats = { kinds: 0, sources: 0, solid: 0, skipped: {}, byGroup: {}, syncs: 0 };
  const solidGroup = o.solid === false ? null : new THREE.Group(), solid = solidGroup ? createSolidRoute({ THREE, group: solidGroup, ...(o.solidCfg ? { cfg: o.solidCfg } : {}) }) : null;
  if (solidGroup) { solidGroup.name = 'lod-solid'; root.add(solidGroup); }
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  let cur = null; const skip = (why) => { stats.skipped[why] = (stats.skipped[why] ?? 0) + 1; const top = cur ? topOf(cur) : '?', G = (stats.byGroup[top] ??= {}); G[why] = (G[why] ?? 0) + 1; return null; };
  const topOf = (m) => { let t = m; while (t.parent && t.parent !== root) t = t.parent; return t.name || t.type; };
  /*
 * fix4-stage1: A SOURCE STAYS DRAWN UNTIL ITS COPY CAN BE SEEN. The originals were hidden at add, before the copy's rows were on the card (owed in the row queue), before
 * a solid route's first reveal was shown, and for a solid add that gave the id NONE (no copy at all). Now each entry is pending until drawState says 'yes' (the service's handle.drawable: rows sent,
 * kind in the drawn group; the solid route: its reveal 'shown'); 'no' (rows refused, kind failed or refused, NONE) gives the source back for good (lodNet: not adopted again)
 */
  const NONE_ID = 0xffffffff;
  const drawState = (e) => { if (e.id == null || e.id === NONE_ID) return 'no'; const h = e.kind.h; if (typeof h.drawable === 'function') return h.drawable(e.id); return h.reveal?.state === 'shown' ? 'yes' : 'wait'; };
  const giveBack = (e) => { const kind = e.kind; try { kind.h.remove([e.id]); } catch (err) { /* gone */ } dropRows(kind, [e]); bySource.delete(e.m); const i = kind.list.indexOf(e); if (i >= 0) kind.list.splice(i, 1); e.m.visible = true; delete e.m.userData.lodHidden; delete e.m.userData.lodId; e.m.userData.lodNet = true; stats.netKept = (stats.netKept ?? 0) + 1; if (e.pending) stats.pending--; };
  const reveal = (e) => { const st = drawState(e); if (st === 'yes') { e.pending = false; stats.pending--; if (on) e.m.visible = false; e.m.userData.lodHidden = true; } else if (st === 'no') giveBack(e); return st; };
  const keyOf = (m) => {
    cur = m;
    if (m.userData?.lodNet) return skip('refused by its route');
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.isBatchedMesh || m.userData.noLod || m.userData.lodLevel != null) return null;
    const g = m.geometry, mt = m.material;
    if (!g?.attributes?.position || g.isInstancedBufferGeometry || g.indirect || g.morphAttributes?.position) return skip('instanced or special geometry');
    if (!mt || Array.isArray(mt)) return skip('several materials');
    if (!mt.isNodeMaterial) return skip('not a node material');
    if (mt.transparent || mt.positionNode || m.frustumCulled === false) return skip(mt.transparent ? 'transparent' : 'own vertex work');
    for (let p = m.parent; p && p !== root; p = p.parent) if (p.isLOD || p.userData?.noLod || p.name === 'lod-service') return skip('inside its own LOD');
    const tw = dialTwinOf(m);
    return g.uuid + '|' + mt.uuid + (tw ? '|D' : objectSig(m));
  };
  /* the per-object values a kind's meshes carry (OBJECT kinds) */
  const putObj = (kind, src) => { if (!src) return; for (const mm of kind.h.meshes) { for (const k of OBJ_KEYS) if (src.userData[k] !== undefined) mm.userData[k] = src.userData[k]; for (const k of LIVE_KEYS) if (src.userData[k] !== undefined) mm.userData[k] = src.userData[k]; } };
  const dropRows = (kind, list) => { if (kind.twin) for (const e of list) { if (e.row != null) kind.twin.dropRow(e.row); kind.byId[e.id] = null; e.row = null; } };
  const shownChain = (m) => { for (let p = m.parent; p; p = p.parent) { if (!p.visible) return false; if (p === root || p.isScene) return true; } return false; };
  const xf = (m) => {
    m.matrixWorld.decompose(_p, _q, _s); const s = (_s.x + _s.y + _s.z) / 3;
    return { ok: Math.abs(_s.x - s) < 0.02 * s && Math.abs(_s.y - s) < 0.02 * s && Math.abs(_s.z - s) < 0.02 * s, t: { x: _p.x, y: _p.y, z: _p.z, scale: s, q: [_q.x, _q.y, _q.z, _q.w] } };
  };
  function scan() {
    const groups = new Map();
    root.traverse((m) => { if (bySource.has(m)) return; const k = keyOf(m); if (!k) return; if (!m.visible && !m.userData.lodHidden) return; let a = groups.get(k); if (!a) groups.set(k, (a = [])); a.push(m); });
    for (const [k, list] of groups) {
      let kind = kinds.get(k);
      const usable = list.filter((m) => { const r = xf(m); if (!r.ok) skip('non-uniform scale'); return r.ok; });
      /*
 * a LONE heavy plant was 'unique', so it drew its whole mesh
 * at every distance. A unique kind whose name says it grows (a tree, coral, plant ...) and that the solid route takes AS MESHLETS (cluster levels by distance) goes there; anything else unique stays as it was
 */
      const lone = LONE_ON && !kind && usable.length < minCount && solid && usable.length >= 1 && UNIQUE_PLANT.test(chainOf(usable[0], root)) && (() => { const g0 = usable[0].geometry, t0 = (g0.index ? g0.index.count : g0.attributes.position.count) / 3; return t0 >= (o.uniqueTris ?? 8000) && solid.routeFor(g0, usable[0].material, 1) === 'meshlet'; })();
      if (!kind && usable.length < minCount && !lone) { skip('unique'); continue; }
      if (!kind) {
        const m0 = usable[0], g = m0.geometry; g.computeBoundingSphere?.();
        if (!g.boundingSphere || g.boundingSphere.radius > maxRadius) { skip('too big'); continue; }
        const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
        /* a solid still kind (opaque, front side, no vertex work) is one static InstancedMesh for the hybrid's meshlets: no service kind, no impostor bake (lod-solid.js) */
        /* a DIALS kind draws its class's per-instance twin on its own shallow copy of the geometry (the instance attributes are the kind's); an OBJECT kind never goes on meshlets, nor a kind whose sources refuse them */
        const name = `adopt.${m0.name || g.type}.${kinds.size}`, twin = dialTwinOf(m0), sig = twin ? '' : objectSig(m0), obj = sig !== '', noMeshlet = obj || usable.some((m) => m.userData.meshlet === false);
        const sh = twin ? solid?.take(name, { geometry: shallowGeo(THREE, g), material: twin.material, count: usable.length, castShadow: m0.castShadow, receiveShadow: m0.receiveShadow, instAttrs: { lmInst: 4, lmWear: 4 }, noMeshlet })
          : solid?.take(name, { geometry: g, material: m0.material, count: usable.length, castShadow: m0.castShadow, receiveShadow: m0.receiveShadow, noMeshlet });
        if (sh) {
          kind = { h: sh, list: [], tris, solid: true, twin, obj, sig, byId: twin ? [] : null }; kinds.set(k, kind); stats.kinds++; stats.solid++; if (lone) stats.lone = (stats.lone ?? 0) + 1; if (twin) stats.dials = (stats.dials ?? 0) + 1; if (obj) stats.objectKinds = (stats.objectKinds ?? 0) + 1;
          if (twin) { const kd = kind; sh.meshes[0].userData.ptInstanceSources = () => kd.byId; sh.meshes[0].userData.ptInstanceVersion = 0; }
        }
        else if (lone) { skip('unique'); continue; }
        else if (twin) { skip('dials need the solid route'); continue; }   /* drawn as themselves, in their own colours */
        else try {
          const mat = m0.material.clone();
          const h = lod.register(name, { warm: false, levels: [{ geometry: g, material: mat, maxPixels: Infinity }], impostor: tris >= impostorTris ? { bake: true, maxPixels: o.impostorPx ?? 48 } : null, far: false, castShadow: m0.castShadow, receiveShadow: m0.receiveShadow, minPixels: o.minPixels ?? 1.5 });
          kind = { h, list: [], tris, obj, sig }; kinds.set(k, kind); stats.kinds++; if (obj) stats.objectKinds = (stats.objectKinds ?? 0) + 1;
        } catch (e) { console.warn('lod adopt:', e.message); skip('register failed'); continue; }
        if (obj) putObj(kind, m0);
      }
      /* each DIALS source's own row (a full table leaves that source drawn as itself) */
      let rows = null, take = usable;
      if (kind.twin) { rows = []; take = []; for (const m of usable) { const r = kind.twin.instOf(m.userData.lensMat?.buf); if (r) { rows.push(r); take.push(m); } else skip('dial table full'); } if (!take.length) continue; }
      /* a full service leaves the rest drawn as they are */
      let ids; try { ids = kind.h.add(take.map((m, i) => { const t = xf(m).t; return { ...t, scale: shownChain(m) ? t.scale : 0 }; })); } catch (e) { if (rows) for (const r of rows) kind.twin.dropRow(r.row); if (!stats.full) console.warn('lod adopt:', e.message); stats.full = (stats.full ?? 0) + 1; skip('service full'); continue; }
      take.forEach((m, i) => {
        const e = { m, id: ids[i], kind, el: m.matrixWorld.elements.slice(), shown: shownChain(m), mat: m.material, geo: m.geometry }; if (e.id === NONE_ID) { m.userData.lodNet = true; if (rows) kind.twin.dropRow(rows[i].row); stats.netKept = (stats.netKept ?? 0) + 1; return; }   /* fix4-stage1: a copy the route refused (NONE) is never adopted: the source keeps drawing */
        bySource.set(m, e); kind.list.push(e); e.pending = true; m.userData.lodId = ids[i]; stats.sources++; stats.pending = (stats.pending ?? 0) + 1;   /* N5: the source stays drawn until its copy can be seen (reveal below and in sync) */
        if (rows) { const r = rows[i], b = m.userData.lensMat?.buf; e.row = r.row; e.buf = b ? Float32Array.from(b instanceof Float32Array ? b : Object.values(b)) : null; kind.h.setInstance(e.id, 'lmInst', r.inst); kind.h.setInstance(e.id, 'lmWear', [0, 0, 0, 0]); kind.byId[e.id] = m; }
      });
      if (rows) kind.h.meshes[0].userData.ptInstanceVersion++;
      for (const m of take) { const e = bySource.get(m); if (e?.pending) reveal(e); }
    }
  }
  let frame = 0, lastScan = 0, lastRead = 0, reading = false, on = true, rescanMul = 1, lastRuns = -1;   /* the rescan backs off 2x up to 8x while scans find nothing; the attribute readback waits for a cull run */
  function sync(now = performance.now()) {
    if (!on) return; frame++; if ((frame & 1) && frame > 2) return; stats.syncs++;
    const moved = new Map(), gone = new Map(), rescan = now - lastScan > rescanS * 1000 * rescanMul;
    for (const [m, e] of bySource) {
      let attached = false; for (let p = m.parent; p; p = p.parent) if (p === root) { attached = true; break; }
      /* a source dressed again (another material or geometry: a swap, lib.apply) or, at the rescan, with other per-object values, leaves its kind; the next scan takes it in under its new key */
      if (attached && (m.material !== e.mat || m.geometry !== e.geo || (rescan && e.kind.obj && objectSig(m) !== e.kind.sig))) attached = false;
      if (attached && e.kind.twin) {   /* its dials changed (a slider, the weather): its row follows, one row rewritten */
        const b = m.userData.lensMat?.buf;
        if (b && e.buf && !sameBuf(b, e.buf)) { e.kind.twin.dropRow(e.row); const r = e.kind.twin.instOf(b); if (!r) { e.row = null; attached = false; } else { e.row = r.row; e.buf.set(b instanceof Float32Array ? b.subarray(0, e.buf.length) : Object.values(b).slice(0, e.buf.length)); e.kind.h.setInstance(e.id, 'lmInst', r.inst); e.kind.h.meshes[0].userData.ptInstanceVersion++; } }
      }
      if (!attached) { (gone.get(e.kind) ?? gone.set(e.kind, []).get(e.kind)).push(e); continue; }
      if (e.pending) { if (reveal(e) !== 'yes' && !bySource.has(m)) continue; }   /* N5: still waiting (drawn as itself; its copy kept in step below) or given back (gone from the list) */
      else if (m.visible) { m.visible = false; }   // the host showed it again: it stays drawn by the service
      const shown = shownChain(m), el = m.matrixWorld.elements; let same = shown === e.shown;
      if (same && shown) for (let i = 0; i < 16; i++) if (el[i] !== e.el[i]) { same = false; break; }
      if (!same) { e.shown = shown; e.el = el.slice(); const t = xf(m).t; if (!shown) t.scale = 0; (moved.get(e.kind) ?? moved.set(e.kind, []).get(e.kind)).push([e.id, t]); }
    }
    for (const [kind, list] of moved) kind.h.update(list.map((x) => x[0]), list.map((x) => x[1]));
    for (const [kind, list] of gone) { kind.h.remove(list.map((e) => e.id)); dropRows(kind, list); if (kind.twin) kind.h.meshes[0].userData.ptInstanceVersion++; for (const e of list) { bySource.delete(e.m); e.m.visible = true; delete e.m.userData.lodHidden; kind.list.splice(kind.list.indexOf(e), 1); } }
    for (const kind of kinds.values()) { const any = kind.list.some((e) => e.shown); for (const mm of kind.h.meshes) mm.visible = any; if (kind.obj && kind.list.length) putObj(kind, kind.list[0].m); }
    if (rescan) { lastScan = now; const n0 = bySource.size; scan(); const chg = bySource.size !== n0 || gone.size; rescanMul = chg ? 1 : Math.min(8, rescanMul * 2); if (chg) lod.touchOccluders?.(); }
    if (!reading && now - lastRead > 500 && bySource.size && (lod.cullRuns === undefined || lod.cullRuns !== lastRuns)) {
      lastRead = now; lastRuns = lod.cullRuns; const es = [...bySource.values()].filter((e) => !e.kind.solid); if (!es.length) return; reading = true;
      lod.readAttributes(es.map((e) => e.id)).then((r) => { r.forEach((a, i) => { const u = es[i].m.userData; u.lod = a.lod; u.attention = +a.attention.toFixed(3); u.inView = a.inView; }); }).catch(() => {}).finally(() => { reading = false; });
    }
  }
  /** the old path back: every source drawn again, every adopted kind gone */
  function release() {
    for (const [m] of bySource) { m.visible = true; delete m.userData.lodHidden; delete m.userData.lodId; }
    for (const kind of kinds.values()) { dropRows(kind, kind.list); if (kind.solid) kind.h.dispose(); else lod.unregister(kind.h); }
    bySource.clear(); kinds.clear();
  }
  /* every adopted kind with how its per-object values are carried (dials: rows of the twin's table; object: split and carried; none) and its sources' own colours (lensMat dials) */
  function census() {
    return [...kinds.values()].map((kd) => {
      const m0 = kd.list[0]?.m, cols = new Set(); for (const e of kd.list) { const c = e.m.userData.lensMat?.dials?.color; if (c) cols.add(c.map((v) => +v.toFixed(3)).join(',')); }
      const mm = kd.h.meshes[0];
      return { name: kd.h.kind, route: kd.solid ? (mm?.userData?.solid ?? 'solid') : 'service', mode: kd.twin ? 'dials' : kd.obj ? 'object' : 'none', sources: kd.list.length, material: m0?.material?.name || m0?.material?.type || '?',
        cls: m0?.userData?.lensMat?.cls ?? null, drawnBy: mm?.material?.name || mm?.material?.type || '?', colours: cols.size, rows: kd.twin ? new Set(kd.list.map((e) => e.row)).size : 0, keys: m0 ? OBJ_KEYS.filter((k) => m0.userData[k] != null) : [] };
    });
  }
  /** A/B on one page without a rebuild: off draws every source again and hides the adopted kinds; on hands them back (the bake and the registry stay) */
  function enable(v) {
    on = !!v; for (const [m, e] of bySource) m.visible = !on || !!e.pending; lod.group.visible = on; if (solidGroup) solidGroup.visible = on; if (!on) lod.cull.hiz.off();   /* off: the carpet's culls stop testing the pyramid too */
    if (on) { frame = 0; sync(); }
    return on;
  }
  scan(); lastScan = performance.now();
  return { sync, scan, touch() { rescanMul = 1; lastScan = 0; }, release, enable, census, stats, kinds, solid, get on() { return on; }, get sources() { return bySource.size; } };
}

export { CODE_IMPOSTOR, CODE_NONE };

/*
 * SCREEN-SPACE ERROR: each mesh level's maxPixels from its geometric error, so a level is drawn while its error on
 * screen stays under tolerancePx (1.5 px). A level's error is lv.error (metres) or the estimate from its triangle count against level 0. Impostor quads, stubs and level 0 keep
 * theirs; the result never rises above the level before nor falls below the level after. Parts of one plant share one bounds object: the first part fixes the switches for all
 * (shared), so bark and leaves change level together. Mutates and returns levels.
 */
const SSE_SHARED = new WeakMap();
export function levelsByError(levels, radius, { tolerancePx = 1.5, shared = null } = {}) {
  const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3, t0 = tri(levels[0].geometry);
  const memo = shared && SSE_SHARED.get(shared);
  for (let i = 1; i < levels.length; i++) {
    const lv = levels[i], g = lv.geometry; if (g.userData?.stub || tri(g) <= 2) continue;
    const px = memo?.[i] ?? maxPixelsForError(lv.error ?? errorOfLevel(radius, tri(g), t0), radius, tolerancePx), hi = levels[i - 1].maxPixels ?? Infinity, lo = levels[i + 1]?.maxPixels ?? 0;
    lv.maxPixelsWas = lv.maxPixels; lv.maxPixels = Math.max(lo, Math.min(hi, px));
  }
  if (shared && !memo) SSE_SHARED.set(shared, levels.map((l) => l.maxPixels));
  return levels;
}
