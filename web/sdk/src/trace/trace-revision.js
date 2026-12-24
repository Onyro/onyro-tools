// @part job: the traced photo's revision signal: what changed the picture without changing the BVH (a paint layer written on the GPU, a material, a display-only change), and when the photo restarts for it trace-revision.js. The tracer kept its sums whenever its BVH signature was unchanged, and a paint layer written straight into a texture on the GPU or a material's new look changes neither the triangles nor the BVH, so a converged photo kept showing the old colours and bounces. Whoever changes what the traced picture reads raises ONE minimal signal here; the photo (photo.js) restarts for it, once: bumpTraceRevision(kind, detail) kind 'paint' | 'material' (radiance-affecting: the photo restarts, its surface buffer and colour bake made again) | 'display' (the finish or the composite only: redrawn, the samples kept). A bus on globalThis (__traceRev), so the page's copy of this module and the SDK's are one signal traceRevision() -> { n, restart, display, last } n every bump, restart the radiance-affecting ones, display the display-only ones revisionStep(st, rev, now, o) -> { st, act: 'none' | 'redraw' | 'hold' | 'restart', detail } pure. Continuous paint is COALESCED: while radiance bumps keep coming the photo holds (no pass), and restarts ONCE when none came for holdMs; a display bump only redraws Not a revision: a streamed LOD swap verified as the same triangles (scene-change.js lodSwap) keeps its samples; every other count change restarts (keepsSamples below).
export const REV = { holdMs: 400, maxHoldMs: 4000, why: 'a paint stroke bumps every few frames: one restart after it rests (400 ms), and at most every 4 s while it goes on so the photo follows' };
const BUS = () => (globalThis.__traceRev ??= { n: 0, restart: 0, display: 0, last: null });

export function bumpTraceRevision(kind = 'material', detail = null) {
  const B = BUS(), k = kind === 'display' ? 'display' : kind === 'paint' ? 'paint' : 'material';
  B.n++; if (k === 'display') B.display++; else B.restart++;
  B.last = { kind: k, at: Math.round(typeof performance !== 'undefined' ? performance.now() : Date.now()), detail: detail ?? null };
  return B.n;
}
export const traceRevision = () => { const B = BUS(); return { n: B.n, restart: B.restart, display: B.display, last: B.last }; };

/** one frame of the photo against the revision: st { restart, display, since, first } the photo's last seen counts; returns the new st and what to do */
export function revisionStep(st, rev, now, { holdMs = REV.holdMs, maxHoldMs = REV.maxHoldMs } = {}) {
  const s = st ?? { restart: rev.restart, display: rev.display, since: -1, first: -1 };
  if (rev.restart !== s.restart) {   /* a radiance-affecting change: hold while they keep coming */
    const n = { ...s, restart: rev.restart, display: rev.display, since: now, first: s.first < 0 ? now : s.first };
    if (now - n.first >= maxHoldMs) return { st: { ...n, since: -1, first: -1 }, act: 'restart', detail: { kind: rev.last?.kind ?? 'material', coalesced: true, forced: 'maxHold' } };
    return { st: n, act: 'hold', detail: { kind: rev.last?.kind ?? 'material' } };
  }
  if (s.since >= 0) {
    if (now - s.since >= holdMs) return { st: { ...s, display: rev.display, since: -1, first: -1 }, act: 'restart', detail: { kind: rev.last?.kind ?? 'material', coalesced: true } };
    return { st: { ...s, display: rev.display }, act: 'hold', detail: null };
  }
  if (rev.display !== s.display) return { st: { ...s, display: rev.display }, act: 'redraw', detail: null };
  return { st: s, act: 'none', detail: null };
}

/** a streamed change keeps the photo's samples only when it is a VERIFIED representation swap (lodSwap: the same triangles drawn another way); a count change under 5 % no longer does */
export const keepsSamples = (swap) => !!(swap && swap.meshes > 0);

/** the scene's material revision (three bumps material.version on needsUpdate: a new shader or look): summed over what the photo traces, checked with the scene count. Textures are left out on
 *  purpose (a canvas or video texture bumps every frame and would restart the photo for ever); a paint written on the GPU says so with bumpTraceRevision('paint') */
/*
 * the fresh chat's light-trace-5): the key folds in each material's IDENTITY with its version, in mesh order (a running hash of id and version), so a swap to another material of the
 * same version changes it. Still checked once a second (photo.js)
 */
export function materialKey(meshes) {
  let h = 0, n = 0; const mix = (x) => { h = (Math.imul(h, 31) + Math.imul((x.id | 0) + 1, 1009) + (x.version | 0)) >>> 0; n++; };
  for (const o of meshes) { const m = o?.material; if (!m) continue; if (Array.isArray(m)) { for (const x of m) if (x) mix(x); } else mix(m); }
  return n + ':' + h;
}

/*
 * a fence wait with a deadline. Resolves 'done', 'timeout' (no answer in ms), 'failed' (the promise rejected: a lost device), 'none' (no fence to ask) or 'dead' (the mount ended:
 * life.own runs it). Never hangs, never throws; the caller ends the photo with an explicit failure on anything but 'done' (photo.js). queue: { onSubmittedWorkDone }, life: trace-life.js createLife
 */
export const FENCE = { ms: 10000, why: 'generous: a slow pass is 50 ms by its budget; a card that does not answer in 10 s is unhealthy, and the photo stops instead of waiting for ever' };
export function fenceWithin(queue, { ms = FENCE.ms, life = null, setT = (f, t) => setTimeout(f, t), clearT = (t) => clearTimeout(t) } = {}) {
  return new Promise((ok) => {
    let done = false, t = null, off = null; const fin = (v) => { if (done) return; done = true; if (t !== null) clearT(t); off?.(); ok(v); };
    if (life?.dead) { fin('dead'); return; } off = life?.own ? life.own(() => fin('dead')) : null; t = setT(() => fin('timeout'), ms);
    let p = null; try { p = queue?.onSubmittedWorkDone?.(); } catch (e) { fin('failed'); return; }
    if (!p?.then) { fin('none'); return; } p.then(() => fin('done'), () => fin('failed'));   /* fix4-light-land: a queue with no fence to ask is NO EVIDENCE, never 'done' (it was) */
  });
}

