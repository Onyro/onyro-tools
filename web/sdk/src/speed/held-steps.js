/*
 * held-steps.js: A STEP COUNTS AS DONE ONCE IT WAS SUBMITTED.
 * r187's meshlet pipeline ticks a one-time step off when it ASKS for it (getComputeNodesBefore: transformFrames--, transformedCount), and nostall drops its whole culling set while one kernel of it still
 * compiles. The next frame asked for the set without the step: a batch made in that frame kept world matrices of zero, and
 * its kind drew nothing until its plants changed. What was ticked off and never ran, and what is done about it here:
 * the matrices and bounds of instanced batches given back: asked for again in the next frame's own set
 * the measure of the culling's counters (_readCounters: the first one replaces a batch's budget, two steps after a rebuild) not taken, not counted: zeros of a set that never ran shrank the budgets
 * the occlusion's own count of measured frames begins again
 * and in nostall.js: a cached shadow map drawn while its set was dropped is drawn again (its owner's own caps).
 * No submit is added: the step rides in the set the next frame asks for anyway, once a frame; a page at rest is woken for it (WAKES).
 * A KERNEL THAT FAILED (the card refused it) never comes: it held the whole list for good. It is named (cardTrouble: the page's list of what is missing, the cover's list or one chip) and the list goes on without it:
 * a bending kind's own positions   that kind leaves the clusters (o.refuse(material)) and is drawn the plain way
 * a step a kind brought along      the same (the list runs without it: nostall's rule holds a list for the culling's own steps only)
 * anything else                    that list goes on without the occlusion passes, ONE LIST A FRAME (each makes its culling and kernels anew; the card has just refused something): the others keep their last
 * result, a list that was refused nothing keeps its occlusion, a new list begins without; if a step still fails, or the list has no occlusion, everything goes the plain way
 * (o.fall, meshlet-hybrid.js, under its triangle caps and the byte pace of submit-line.js createPlainPace)
 * What was left out of a list is told by nostall node by node (NS.leftOut, only while a list is drawn): a member left out for its own reason never marks a step that ran as owed.
 * cardTrouble(key, { kind, why, title, sub } | null)     cardTroubles() -> [{ kind, why }]
 * doneWhenRun(pipe, renderer, S, { refuse, fall }) -> bool     S.steps: { sets, back, unmeasured, threw, slips }     owedSteps(pipe) -> [{ name, plants, shadow, frames }] ticked off and not submitted yet
 */
/** a page at rest is asked for the frame that gives a step back, at most this many times a batch (a kernel that never gets ready does not keep the page awake for good) */
export const WAKES = 600;
const OWED = Symbol.for('meshlet.owedSteps');
const T = () => (globalThis[Symbol.for('card.troubles')] ??= new Map());
export const cardTroubles = () => [...T().values()].map(({ kind, why }) => ({ kind, why }));
export function cardTrouble(key, t) {
  const M = T(), was = M.get(key), H = globalThis.__loadHold, S = globalThis.__say; if (!t) { if (!was) return; M.delete(key); if (H?.failed) H.failed = H.failed.filter((x) => x !== was.kind); try { S?.clear?.('card-' + key); } catch { /* no status place */ } return; }
  if (was) return; M.set(key, t); console.warn('[card] ' + t.kind + ': ' + t.why); if (H?.covering) { const l = (H.failed ??= []); if (!l.includes(t.kind)) l.push(t.kind); return; }
  try { S?.set?.('card-' + key, t.title, { sub: t.sub, warn: true, ms: 0 }); } catch { /* no status place */ }
}
export function doneWhenRun(pipe, renderer, S = {}, o = {}) {
  if (!pipe || pipe[OWED] || typeof pipe.createBatch !== 'function' || typeof pipe._drawBatches !== 'function') return false;
  const st = S.steps = { sets: 0, back: 0, unmeasured: 0, threw: 0, slips: 0 }, slip = (e) => { try { if (st.slips++) return; st.slip = String(e?.message ?? e).slice(0, 160); console.warn('[held-steps] its own book-keeping failed, the plants are drawn all the same:', st.slip); T().set('steps-watch', { kind: 'the watch over the plants\' steps', why: 'failed: ' + st.slip }); } catch { /* never the picture */ } },   /* the name is its own (meshletStats in meshlet-hybrid.js reserves it; `held` is the hybrid's counter), and a failure in here never costs a draw */
     owed = pipe[OWED] = new Map(), noHide = new WeakSet(), counted = new WeakSet(), nsOf = () => renderer?.[Symbol.for('lens.nostall')], dropped = () => { const s = renderer?.[Symbol.for('lens.nostall')]?.stats; return (s?.computeSetHeld ?? 0) + (s?.computeNotRun ?? 0); };   /* the whole set, or any member of it left out */
  let asked = null, h0 = 0;
  const cb = pipe.createBatch.bind(pipe); pipe.createBatch = (entry, ...rest) => { const b = cb(entry, ...rest); try {
    if (b && b.transformNode && typeof b.getComputeNodesBefore === 'function' && !b.__asks) { b.__asks = true; const g = b.getComputeNodesBefore, ob = entry?.objects?.[0], material = entry?.material, name = ob?.name || ob?.parent?.name || material?.name || ob?.type || '';
      b.getComputeNodesBefore = function (compile = false) { const had = this.transformedCount, r = g.call(this, compile); if (compile !== true && r.length && asked) asked.push({ b: this, had, name, material }); return r; }; }
    } catch (e) { slip(e); } return b; };
  let turnF = null; const uv = pipe.updateView; if (typeof uv === 'function') pipe.updateView = function (record, ...rest) { if (this.occlusionCulling === true || this._shadowPass === true || !record?.view?.occlusion) return uv.call(this, record, ...rest);
    let turn = false; try { const f = renderer?.info?.frame ?? this._gpuProjectionId; if (noHide.has(record)) { if (f !== turnF) { turnF = f; noHide.delete(record); turn = true; st.turned = (st.turned ?? 0) + 1; } else globalThis.__speed?.onDemand?.wake?.(300); } } catch (e) { slip(e); } if (turn) return uv.call(this, record, ...rest);   /* else its turn is another frame's */
    this.occlusionCulling = true; try { return uv.call(this, record, ...rest); } finally { this.occlusionCulling = false; } };
  /* named once and gone on without; a node is looked at once */
  const dead = (mine, record, D) => { if (!D?.size || noHide.has(record)) return; const L = [...D]; for (const c of L) if (!counted.has(c)) { counted.add(c); st.failed = (st.failed ?? 0) + 1; }
    for (const c of L) { const m = mine.find((x) => x.b.transformNode === c), step = String(c?.name || 'a step').replace('MeshletDrawingPipeline ', '');
      if (m && m.b.deformed === true && o.refuse) { o.refuse(m.material); owed.delete(m.b); cardTrouble('kind-' + m.name, { kind: 'plants: ' + m.name, why: 'the card refused its positions (' + step + '): drawn the plain way', title: 'One kind of plant is drawn the plain way', sub: m.name + ': the graphics card refused a step of its fast way' }); continue; }
      if (!m && !/^MeshletDrawingPipeline /.test(String(c?.name || c?.computeNode?.name || ''))) { const e = record?.entries?.find((x) => x.batch?.computeNodes?.includes(c)), kn = e?.objects?.[0]?.name || e?.material?.name || step;   /* not one of the culling's own: the list runs without it, so only its kind leaves the clusters */
        if (!cardTroubles().some((t) => t.kind === 'plants: ' + kn)) { if (e?.material && o.refuse) o.refuse(e.material); cardTrouble('kind-' + kn, { kind: 'plants: ' + kn, why: 'the card refused one of its steps (' + step + ')' + (e ? ': drawn the plain way' : ''), title: 'One kind of plant is drawn the plain way', sub: kn + ': the graphics card refused a step of its fast way' }); } continue; }
      if (!m && record?.view?.occlusion) { pipe.occlusionCulling = false; noHide.add(record); globalThis.__speed?.onDemand?.wake?.(300); cardTrouble('hidden-plants', { kind: 'plants behind others', why: 'the card refused a step (' + step + '): they are drawn too', title: 'Plants behind others are drawn too', sub: 'The graphics card refused the step that leaves them out, so the scene may run slower' }); break; }
      if (o.fall) { queueMicrotask(() => o.fall('the card refused a step of the culling: ' + step));   /* after this render: the drawing pipeline is never changed inside one */
        owed.clear(); cardTrouble('fast-plants', { kind: 'plants, the fast way', why: 'the card refused a step (' + step + '): drawn the plain way', title: 'Plants are drawn the plain way', sub: 'The graphics card refused a step of the fast way, so the scene may run slower' }); break; } } };
  const d0 = pipe._drawBatches; pipe._drawBatches = function (list, record) { const was = asked, hWas = h0, mine = asked = [], left = new Set(), refused = new Set(); let ran = false, wake = false, NS = null, lWas, rWas;
    try { h0 = dropped(); NS = nsOf(); lWas = NS?.leftOut; rWas = NS?.deadSteps; if (NS) { NS.leftOut = left; NS.deadSteps = refused; } } catch (e) { slip(e); }
    try { const r = d0.call(this, list, record); ran = true; return r; } finally { try {
      const held = dropped() !== h0; if (held) st.sets++; if (!ran) st.threw++;
      for (const { b, had, name } of mine) { if (ran && !left.has(b.transformNode)) { if (owed.delete(b)) cardTrouble('late-' + name, null); continue; } b.transformFrames = b.history === true ? 2 : 1; b.transformedCount = had; st.back++; const e = owed.get(b); const n = (e?.frames ?? 0) + 1; owed.set(b, { name, frames: n }); if (n <= WAKES) wake = true; else if (n === WAKES + 1) cardTrouble('late-' + name, { kind: 'plants: ' + name, why: 'not drawn yet: a step of the graphics card is not ready', title: 'One kind of plant is still missing', sub: name + ': the graphics card has not finished a step it needs' }); }
      if (wake) globalThis.__speed?.onDemand?.wake?.(300);
      if (NS) { NS.leftOut = lWas; NS.deadSteps = rWas; } dead(mine, record, refused); } catch (e) { slip(e); } finally { asked = was; h0 = hWas; if (NS) try { NS.leftOut = lWas; NS.deadSteps = rWas; } catch (e) { slip(e); } } } };
  if (typeof pipe._readCounters === 'function') { const rc = pipe._readCounters; pipe._readCounters = function (record, ...rest) { let skip = false; try { skip = dropped() !== h0; if (skip) { st.unmeasured++; record.occlusionProjections = 0; } } catch (e) { slip(e); } if (skip) return; return rc.call(this, record, ...rest); }; }
  return true;
}
export function owedSteps(pipe) { const out = []; for (const [b, e] of pipe?.[OWED] ?? []) { if (!b.culling?.batches?.includes(b)) { pipe[OWED].delete(b); continue; } out.push({ name: e.name, plants: b.count, shadow: b.culling.shadow === true, frames: e.frames }); } return out; }
