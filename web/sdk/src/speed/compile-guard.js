// compile-guard.js: A FAILED compileAsync NEVER LEAVES THE RENDERER RAISED. @part job: compile guard: a renderer.compileAsync that throws gives the renderer back its call depth, render context, draw functions, target and MRT, so later frames reuse their render contexts and render objects Run simpleland-6 (the census's new render objects): after the reveal, on the load that had not settled, the main scene's meshes got a NEW RenderObject every drawn frame and the part that changed was the RENDER CONTEXT (55 to 64 new ones per 10 s; lights, cameras, scenes and override sources one each). three r187 keys a render context by (attachments, MRT id, camera type, CALL DEPTH) and a render object by its context. compileAsync raises the call depth in _beginPreCompile and lowers it only in _finishPreCompile, with no try/finally between: a compile that THROWS (in its prelude, or in an item after an await) leaves _callDepth one higher for good, with _precompilationState, _currentRenderContext, _handleObjectFunction (pipelines made instead of draws: the "renderer left blank" trap of CLAUDE.md) and the target and MRT it switched to. Every later frame then draws at a new depth: a new render context, a new render object (an object uniform buffer and a bind group) per mesh per frame, until the descriptor heap cannot grow. The load-time warms (lod-service's one compile a level a frame, the land and sky warms, nostall's stills) catch the rejection as a failed warm and go on to the next one: one leak a frame. guardCompileAsync(renderer) wraps renderer.compileAsync once: a synchronous return with the prelude unfinished, or a rejection with a precompilation still open, puts the renderer back (_finishPreCompile for the open one, then the snapshot taken at the call: call depth, render context, draw and object functions, compilation list, target, MRT) frameDepthCheck(renderer) at the top of a page frame (installSpeed's S.frame): no render and no precompilation can be open there; a raised depth is put back to -1 (counted) window.__compileGuard = { calls, threw, repaired, depthResets, last: [{ at, why }] }
import { lockedCompile, RE_ENTER } from '../lens/slice-pace.js';
export const CG = (globalThis.__compileGuard ??= { calls: 0, threw: 0, repaired: 0, depthResets: 0, last: [] });
const KEY = Symbol.for('lens.compileGuard');
const snap = (r) => ({ depth: r._callDepth, ctx: r._currentRenderContext, rof: r._currentRenderObjectFunction, hof: r._handleObjectFunction, cp: r._compilationPromises, ps: r._precompilationState,
  rt: r.getRenderTarget?.() ?? null, face: r.getActiveCubeFace?.() ?? 0, mip: r.getActiveMipmapLevel?.() ?? 0, mrt: r.getMRT?.() ?? null });
const note = (why) => { CG.last.push({ at: Math.round(globalThis.performance?.now?.() ?? 0), why: String(why).slice(0, 160) }); if (CG.last.length > 8) CG.last.shift(); };
/** put the renderer back to the state s (taken before a compileAsync); an open precompilation is finished first (three's own restore) */
export function restoreAfterCompile(r, s, why = 'compileAsync threw', { depth = true } = {}) {
  let did = false;
  try { if (r._precompilationState && r._precompilationState !== s.ps && typeof r._finishPreCompile === 'function') { r._finishPreCompile(); did = true; } } catch (e) { r._precompilationState = s.ps; }
  if (depth && r._callDepth !== s.depth) { r._callDepth = s.depth; did = true; }   /* a later rejection (after an await) restores only what the compile itself swapped: the open precompilation above gives the depth back */
  if (!depth && r._handleObjectFunction !== r._createObjectPipeline) { if (did) { CG.repaired++; note(why); } return did; }
  if (r._handleObjectFunction !== s.hof) { r._handleObjectFunction = s.hof; did = true; }
  if (r._currentRenderObjectFunction !== s.rof) { r._currentRenderObjectFunction = s.rof; did = true; }
  if (r._compilationPromises !== s.cp) { r._compilationPromises = s.cp; did = true; }
  if (r._currentRenderContext !== s.ctx) { r._currentRenderContext = s.ctx; did = true; }
  if (r._precompilationState !== s.ps) { r._precompilationState = s.ps; did = true; }
  try { if (r.getRenderTarget?.() !== s.rt) { r.setRenderTarget(s.rt, s.face, s.mip); did = true; } if (r.getMRT?.() !== s.mrt) { r.setMRT(s.mrt); did = true; } } catch (e) { /* a lost device */ }
  if (did) { CG.repaired++; note(why); }
  return did;
}
export function guardCompileAsync(r) {
  if (!r || typeof r.compileAsync !== 'function' || r[KEY]) return r?.[KEY] ?? null; const orig = r.compileAsync;
  const direct = function (...a) {
    CG.calls++; const s = snap(this), by = (new Error().stack ?? '').split(String.fromCharCode(10)).slice(2, 4).map((l) => l.trim().replace(/^at /, '').replace(/\(?https?:\/\/[^/]+\//, '').slice(0, 80)).join(' < '); let p;   /* who asked: named with a repair */
    try { p = orig.apply(this, a); } catch (e) { CG.threw++; restoreAfterCompile(this, s, 'compileAsync threw: ' + String(e?.message ?? e).slice(0, 100) + ' (' + by + ')'); throw e; }
    /* the prelude has no await: back here with three's draw function still swapped means it threw before its own restore (the promise is already rejected) */
    if (this._handleObjectFunction === this._createObjectPipeline && s.hof !== this._createObjectPipeline) { CG.threw++; restoreAfterCompile(this, s, 'compileAsync prelude threw (' + by + ')'); }
    return Promise.resolve(p).catch((e) => { CG.threw++; restoreAfterCompile(this, { ...s, rt: this.getRenderTarget?.() ?? null, face: this.getActiveCubeFace?.() ?? 0, mip: this.getActiveMipmapLevel?.() ?? 0, mrt: this.getMRT?.() ?? null }, 'compileAsync rejected: ' + String(e?.message ?? e).slice(0, 100) + ' (' + by + ')', { depth: false }); throw e; });
  };
  r.compileAsync = function (...a) { if (this[RE_ENTER]) return direct.apply(this, a); return lockedCompile(() => direct.apply(this, a), 'guarded compile'); };   /* every compileAsync one at a time through budgetedCompile's lock (r187 has one _precompilationState); the lock holder's own call goes straight through */
  r[KEY] = { orig }; return r[KEY];
}
/** the top of a page frame: no render and no precompilation is open there. Whatever a throw left raised goes back to three's idle state (call depth -1, the direct draw function, no
 *  compilation list or precompilation; an open precompilation is finished first, so its target and MRT come back). Counted in depthResets */
export function frameDepthCheck(r) {
  if (!r || typeof r._callDepth !== 'number') return false; let did = false;
  try { if (r._precompilationState && typeof r._finishPreCompile === 'function') { r._finishPreCompile(); did = true; } } catch (e) { r._precompilationState = null; did = true; }
  if (r._callDepth !== -1) { r._callDepth = -1; did = true; }
  if (r._renderObjectDirect && r._handleObjectFunction !== r._renderObjectDirect) { r._handleObjectFunction = r._renderObjectDirect; did = true; }
  if (r._currentRenderObjectFunction != null) { r._currentRenderObjectFunction = null; did = true; }
  if (r._compilationPromises != null) { r._compilationPromises = null; did = true; }
  if (r._precompilationState != null) { r._precompilationState = null; did = true; }
  if (did) { CG.depthResets++; note('the renderer was left raised at the top of a frame'); }
  return did;
}
