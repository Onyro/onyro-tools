// @part job: the light's per-frame GPU ledger: sky tables, probe, mist, froxels, shadow maps (cascades aged in), the contact pre-pass lane, clouds; reported to the one admission light-admit.js: ONE PER-FRAME LEDGER FOR THE LIGHT'S OWN GPU WORK. The sky tables, the environment probe, the mist, the froxel volume, the shadow maps, the contact pre-pass and the clouds each had their own limiter; nothing stopped them all landing in the same frame (a sun drag: four sky tables, four cascades, a probe capture and a full mist march at once). const L = lightLedger(); one ledger per page (globalThis, so every copy of this module reads the same one) L.spend(lane, ms, { transient }) record work; transient = work that happens because something changed (a table rebuilt, a map redrawn). Only transient work makes a frame busy: the steady work of a scene at rest (the mist march, the cloud march at its cadence) never does, so the look at rest never changes L.busy() this frame's transient work passed LIGHT_BUDGET.busyMs; L.pressed(): busy now and the frame before (a drag, not one blip) L.shadow({ px, casters, lamp, first }) admit one shadow map redraw against the frame's pixel and caster caps (lamps get lampShare of them; first: a priority map, aged in: the room under the HARD line (hardMs) and hard admission (not busy, fits): the probe and the froxel volume, never forced L.optional(key, maxSkip) optional work on a busy frame: false (skip it) at most maxSkip frames in a row, then true A frame is one DRAWN frame of the page, else one animation frame (document.timeline.currentTime, the same value in every requestAnimationFrame callback of a frame), or one task (a microtask tick) where there is none (Node). THE CONTACT PRE-PASS HAS ITS OWN LANE (contact({ casters })): its caster draws no longer fill the cascades' caster cap (in a scene of a few thousand casters it held cascade 1 for the whole move), and it never makes a frame busy. And every spend is reported to the GPU admission (gpu-admit.js report, steady: counted in the frame and the batch's 50 ms cut, not in the streaming producers' budget), so window.__gpuAdmit.lanes shows the light beside the uploads. Pure helpers for the producers: fogSteps, froxelGrid, froxelSlab, froxelPlan, probeState / probeAdmit.

export const LIGHT_BUDGET = {
  busyMs: 8,                                        // a frame whose transient light work passed this (estimated ms) is busy
  hardMs: 16,                                       // the HARD line: admitted work (L.admit, L.room: the probe, the froxel build and integration) never takes a frame's transient light work past it
  ns: { skyStep: 2, fogStep: 0.9, froxelCell: 0.9, shadowPx: 0.25, caster: 2000, probeFace: 60000, cloudPx: 40 },
  shadow: { px: 2 * 2048 * 2048, casters: 6000, lampShare: 0.5, contactCasters: 6000 },   // per frame: two 2048 maps of pixels, 6000 caster draws; lamps at most half of either; the contact pre-pass its own 6000
  fog: { steps: 17e6, minSteps: 8, busyShare: 0.5 },                 // the classic mist: pixels x steps a frame (2560 x 1440 internal at 18 steps fits), halved while pressed, never under 8 steps
  froxel: { maxCells: 1 << 20, maxBytes: 48 * 1048576, firstCells: 230400, maxSkip: 2, dims: [[8, 256], [8, 256], [8, 128]] },   // the volume's grid limits; its first fill a quarter of the desktop grid an update
  sky: { coalesceMs: 250, probeMinMs: 100, probeMaxWaitMs: 1000 },  // sky tables: a new build starts at most every coalesceMs; the probe: at most every probeMinMs, never on a table frame, waits at most probeMaxWaitMs
  cloud: { maxSkip: 1, shadowMaxSkip: 4 },                           // clouds on a busy frame: the march skips at most one frame in a row, the shadow and occlusion at most four
};

import { frameNow } from './drawn-frame.js';
import { reportWork } from './gpu-admit.js';
const KEY = Symbol.for('lens.lightLedger');
let microTick = 0, microQueued = false;
const microKey = () => { if (!microQueued) { microQueued = true; queueMicrotask(() => { microQueued = false; microTick++; }); } return 'm' + microTick; };
/** the frame key: the animation frame's time in a page, a task tick elsewhere */
export const frameKeyOf = () => { const f = frameNow(); if (f != null) return 'd' + f; const t = globalThis.document?.timeline?.currentTime; return Number.isFinite(t) ? 't' + t : microKey(); };

export function createLightLedger({ frameKey = frameKeyOf, budget = LIGHT_BUDGET, report = reportWork } = {}) {
  let key = null, ms = 0, transient = 0, px = 0, casters = 0, lampPx = 0, lampCasters = 0, maps = 0, prevBusy = false, streak = 0, contactCasters = 0, aloneTaken = false;
  const reserve = { px: 0, casters: 0, held: 0 }, claim = { px: 0, casters: 0, held: -1 };   /* the OLDEST priority map that did not fit claims room in the next frame (reserve); the claim made this frame (claim) */
  const lanes = {}, skips = new Map();
  /*
 * THE NEAR PLANTS' TRIANGLES A MAP. A service level of 60,000 copies is ONE caster object, so the caster cap never saw it: every map draws all of the near plants'
 * shadow triangles (their lists are the main view's). level-budget.js nearBill says what a map costs and what the frame's line leaves beside the depth pre-pass and the main view. The first map of a frame is in the line's own bill; a second only
 * where it fits; after a jump one a frame. A held map ages in as before: the oldest claim goes first, so none starves
 */
  const nearRoom = (own) => { const B = globalThis.__nearBill; if (!B) return true; const one = B.oneMap > 0, held = !own && reserve.held > 0; if (!one && !(B.shadow > 0)) return true; const n = maps + 1 + (held ? 1 : 0); return one ? n <= 1 : n <= 1 || (2 + (B.extra ?? 0)) * B.main + n * B.shadow <= B.line; };
  const stats = { frames: 0, busyFrames: 0, deferred: {}, shadowDeferred: 0, lastBusyMs: 0, lanes };
  const roll = () => {
    const k = frameKey(); if (k === key) return;
    if (key !== null) { const b = transient >= budget.busyMs; prevBusy = b; streak = b ? streak + 1 : 0; if (b) { stats.busyFrames++; stats.lastBusyMs = +transient.toFixed(2); } }
    key = k; ms = 0; transient = 0; px = 0; casters = 0; lampPx = 0; lampCasters = 0; maps = 0; contactCasters = 0; aloneTaken = false;
    reserve.px = claim.held >= 0 ? claim.px : 0; reserve.casters = claim.held >= 0 ? claim.casters : 0; reserve.held = claim.held >= 0 ? claim.held + 1 : 0; claim.px = 0; claim.casters = 0; claim.held = -1; for (const l in lanes) lanes[l] = 0; stats.frames++;
  };
  const L = {
    budget, stats,
    spend(lane, est, { transient: t = false } = {}) { roll(); const v = Math.max(0, +est || 0); ms += v; if (t) transient += v; lanes[lane] = (lanes[lane] ?? 0) + v; if (v > 0 && report) report('light ' + lane, { ms: v, steady: true }); return v; },
    /** the contact pre-pass's caster draws, in a lane of its own (never the cascades' cap, never busy): true while under its own cap (contactCasters) */
    contact({ casters: c = 0 } = {}) { roll(); contactCasters += Math.max(0, c | 0); L.spend('contact', c * budget.ns.caster * 1e-6); const ok = contactCasters <= budget.shadow.contactCasters; if (!ok) stats.contactOver = (stats.contactOver ?? 0) + 1; return ok; },
    busy() { roll(); return transient >= budget.busyMs; },
    pressed() { roll(); return (transient >= budget.busyMs && prevBusy) || streak >= 2; },
    get spent() { roll(); return { ms: +ms.toFixed(3), transient: +transient.toFixed(3), px, casters, maps, reserve: { ...reserve } }; },
    /*
 * one shadow map redraw: px its pixels, c the casters it draws (0 when unknown); lamp: a lamp's map (lampShare of the caps); steady: a redraw a scene at rest makes too (the wind's sway,
 * alwaysUpdate): inside the caps, but never what makes a frame busy (the look at rest stays the same).
 * NO MAP PASSES THE CAPS. first (a producer's nearest dirty map once held, or one AGED in) no longer lets a map through: it is a
 * PRIORITY map. One that does not fit CLAIMS room for the next frame (the other maps there are admitted only while they leave the claim free), so it goes then, inside the caps. A map larger
 * than a whole frame's caps on its own (a cascade of 9000 casters) goes ALONE: only as the frame's first shadow work, a priority map, nothing else after it that frame (stats.alone)
 */
    shadow({ px: p = 0, casters: c = 0, lamp = false, first = false, steady = false, held = first ? 1 : 0 } = {}) {   /* held: frames this map has waited (the oldest claim wins: a priority map younger than the standing claim leaves its room free too) */
      roll(); const S = budget.shadow, k = lamp ? S.lampShare : 1, pri = !!first, owns = pri && held >= reserve.held;
      const rp = owns ? 0 : reserve.px, rc = owns ? 0 : reserve.casters;
      const near = nearRoom(owns); if (!near) stats.nearHeld = (stats.nearHeld ?? 0) + 1;
      const fits = near && !aloneTaken && px + p + rp <= S.px && casters + c + rc <= S.casters && (!lamp || (lampPx + p <= S.px * k && lampCasters + c <= S.casters * k));
      const oversize = p > S.px || c > S.casters, alone = near && pri && oversize && maps === 0 && px === 0 && casters === 0;
      if (!fits && !alone) {
        stats.shadowDeferred++; stats.deferred.shadow = (stats.deferred.shadow ?? 0) + 1;
        if (pri && held > claim.held) { claim.px = Math.min(p, S.px); claim.casters = Math.min(c, S.casters); claim.held = held; stats.claims = (stats.claims ?? 0) + 1; }
        return false;
      }
      if (alone) { aloneTaken = true; stats.alone = (stats.alone ?? 0) + 1; }
      if (owns) { reserve.px = 0; reserve.casters = 0; reserve.held = 0; }   /* the claim is served */
      px += p; casters += c; maps++; if (globalThis.__nearBill) globalThis.__nearBill.maps++; if (lamp) { lampPx += p; lampCasters += c; }
      L.spend(lamp ? 'lampShadow' : 'shadow', (p * budget.ns.shadowPx + c * budget.ns.caster) * 1e-6, { transient: !steady }); return true;
    },
    /* the room left under the HARD line this frame (budget.hardMs minus the transient light work so far), in estimated ms; never negative */
    room() { roll(); return Math.max(0, budget.hardMs - transient); },
    /*
 * HARD admission for optional light work of est ms: true only when the frame is not busy and the work fits under the hard line. Never forced: a refusal is a wait
 * (the caller keeps its last result and asks again), counted in stats.deferred[lane]. Nothing is admitted past its deadline on a busy frame
 */
    admit(lane, est = 0) { roll(); const ok = !(transient >= budget.busyMs) && transient + Math.max(0, +est || 0) <= budget.hardMs; if (!ok) stats.deferred[lane] = (stats.deferred[lane] ?? 0) + 1; return ok; },
    /** optional work on a busy frame: skipped (false) at most maxSkip frames in a row per key, so nothing waits for long; a calm frame always runs it */
    optional(k, maxSkip = 1) {
      roll(); const s = skips.get(k) ?? 0;
      if (!(transient >= budget.busyMs) || s >= maxSkip) { skips.set(k, 0); return true; }
      skips.set(k, s + 1); stats.deferred[k] = (stats.deferred[k] ?? 0) + 1; return false;
    },
  };
  return L;
}
/*
 * one cascade's redraw this frame. A cascade held 'age' frames in a row (the nearest wanting one, drawn === 0: one frame; the others
 * two, as the far ones are only due every farInterval frames anyway) becomes a PRIORITY map: it claims room in the next frame and goes then, inside the caps (no map passes them, the first
 * included: it ages in like any other). Pure:
 */
export function cascadeAdmit(L, { px = 0, casters = 0, drawn = 0, steady = false, heldFor = 0, age = 2 } = {}) {
  return L.shadow({ px, casters, first: heldFor >= (drawn === 0 ? 1 : age), steady, held: heldFor });
}
/*
 * who redraws a shadow map. A map nostall held casters out of (lens/nostall.js shadowCapped) must be drawn again, but only when its OWNER lets it: the sun's cascades
 * (cascades.js: mark the cascade dirty, cascadeAdmit decides next tick), the shadow cache's lights (shadow-cache.js: want it, its ledger charge and coalescing decide). An owner is (shadow) => true when
 * it took the redraw as its own wish, never setting needsUpdate itself (three writes false right after the draw). claimShadowRedraw -> true when an owner took it
 */
const OWNERS = Symbol.for('lens.shadowOwners');
export const shadowOwners = () => (globalThis[OWNERS] ??= new Set());
export function registerShadowOwner(fn) { shadowOwners().add(fn); return () => shadowOwners().delete(fn); }
export function claimShadowRedraw(shadow) { for (const fn of shadowOwners()) { try { if (fn(shadow) === true) return true; } catch (e) { /* an owner that throws does not own it */ } } return false; }
/** the page's one ledger */
export const lightLedger = () => (globalThis[KEY] ??= createLightLedger());

/** the classic mist's step count for this pass: the pixels it marches (the half-resolution pass's) x steps within LIGHT_BUDGET.fog.steps (half while the frame is pressed), never over the
 *  shader's compile-time ceiling (max) nor under minSteps. At 1920 x 1080 and 2560 x 1440 internal the 18 steps hold (the look at rest is unchanged); at 3840 x 2160 the march takes 8 */
export function fogSteps({ pixels, max, pressed = false, budget = LIGHT_BUDGET.fog }) {
  const ceil = Math.max(1, Math.floor(max)), px = Math.max(1, pixels | 0), allowed = budget.steps * (pressed ? budget.busyShare : 1);
  return Math.max(Math.min(budget.minSteps, ceil), Math.min(ceil, Math.floor(allowed / px)));
}

/** a froxel grid checked against the limits: whole numbers in each axis's range, cells and bytes (three vec4 buffers, 48 bytes a cell) under the caps, and under the device's binding limit
 *  when given. A grid that fails falls back to the tier's own grid (fallback); returns { grid, ok, reason, cells, bytes } */
export function froxelGrid(grid, fallback, { limits = LIGHT_BUDGET.froxel, maxBinding = Infinity } = {}) {
  const check = (g) => {
    if (!Array.isArray(g) || g.length !== 3) return 'not three numbers';
    for (let i = 0; i < 3; i++) { const v = g[i], [lo, hi] = limits.dims[i]; if (!Number.isInteger(v)) return `axis ${i} is not a whole number`; if (v < lo || v > hi) return `axis ${i} ${v} outside ${lo}..${hi}`; }
    const cells = g[0] * g[1] * g[2]; if (cells > limits.maxCells) return `${cells} cells over ${limits.maxCells}`;
    if (cells * 48 > limits.maxBytes) return `${cells * 48} bytes over ${limits.maxBytes}`;
    if (cells * 16 > maxBinding) return `a buffer of ${cells * 16} bytes over the device's binding limit`;
    return null;
  };
  const why = grid == null ? null : check(grid); let g = grid == null || why ? fallback.slice() : grid.slice(), shrunk = false;
  for (let k = 0; check(g) && k < 24; k++) { const i = g[2] > 8 ? 2 : g[0] >= g[1] ? 0 : 1; g[i] = Math.max(8, g[i] >> 1); shrunk = true; }   /* the tier's grid itself too big for this device: halved, depth first, until it fits */
  const cells = g[0] * g[1] * g[2];
  return { grid: g, ok: !why && !shrunk, reason: why ?? (shrunk ? 'the tier grid was halved to fit the device' : null), cells, bytes: cells * 48 };
}

/*
 * the environment probe's own quota (sky-light.js): a capture at most every probeMinMs, never in a frame that drew a sky table or is busy, and only while its cost (est ms) fits the frame's room
 * under the hard line. the deadline (probeMaxWaitMs) no longer lets it into a busy or sky-table frame: past it the probe is OVERDUE
 * (probeState says so, the page counts it) and goes on the first calm frame. Waiting is a wait, never a capture.
 * "busy" is the SOFT line (8 ms of transient light work), and two stale cascades pass it on every frame of a move, so an overdue probe waited the whole orbit (no sky
 * light until the camera stopped, then a pop). Past its deadline the probe goes on a busy frame too, but only while its cost fits the room under the HARD line (16 ms) and never on a sky-table
 * frame: admitted against the hard bound, never forced past it (why 'overdue')
 */
export function probeState({ now, lastCap, wantSince, skyThisFrame = false, busy = false, room = Infinity, est = 0, budget = LIGHT_BUDGET.sky }) {
  const overdue = now - wantSince >= budget.probeMaxWaitMs;
  if (now - lastCap < budget.probeMinMs) return { go: false, why: 'min', overdue };
  if (skyThisFrame) return { go: false, why: 'sky', overdue };
  if (busy && !overdue) return { go: false, why: 'busy', overdue };
  if (busy) return est <= room ? { go: true, why: 'overdue', overdue } : { go: false, why: 'room', overdue };
  if (est > room) return { go: false, why: 'room', overdue };
  return { go: true, why: 'calm', overdue };
}
export const probeAdmit = (o) => probeState(o).go;

/*
 * ONE FROXEL UPDATE, settled or not, through the hard line. A cycle snapshots the camera, builds the grid in depth slabs, then integrates it
 * (the apply reads the last integrated cycle until then). Each update builds as many slices as fit 'room' (estimated ms under the hard line; at most 'slab' slices while the volume was never
 * published, the whole remainder after), then integrates once every slice is built and the integration fits what is left. At rest the room holds the whole grid and its integration (one update
 * a cycle, as before); on a heavy frame the cycle spreads over frames; a frame with no room dispatches nothing (a wait). No forced full rebuild.
 * returns { begin (snapshot the camera, fill from 0), from, n (slices to build, 0 = none), integrate, costMs }
 */
export function froxelPlan({ fill, Z, XY, ready, done = false, room, slab = Z, nsCell = LIGHT_BUDGET.ns.froxelCell * 1e-6, integShare = 0.33 }) {   /* done: the current cycle was integrated (a built cycle waiting for its integration is never thrown away) */
  const begin = fill >= Z && done, f = begin ? 0 : fill, per = XY * nsCell, integMs = XY * Z * integShare * nsCell;
  const cap = ready ? Z - f : Math.min(slab, Z - f), n = Math.max(0, Math.min(cap, Math.floor(Math.max(0, room) / Math.max(per, 1e-12))));
  const built = f + n >= Z, left = room - n * per, integrate = built && left >= integMs;
  return { begin, from: f, n, integrate, costMs: n * per + (integrate ? integMs : 0) };
}

/** the first fill of a froxel volume in depth slabs: how many slices one update builds so it touches at most firstCells (at least one slice) */
export const froxelSlab = ([X, Y, Z], firstCells = LIGHT_BUDGET.froxel.firstCells) => Math.max(1, Math.min(Z, Math.floor(firstCells / Math.max(1, X * Y))));
