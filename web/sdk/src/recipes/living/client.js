// living/client.js: the page's way in to the growth engine. TWO LANES, each a worker with one job at a time. `full` grows the levels and draws the small pictures; a job nobody wants any more (its signal aborted), a picture in the way of a shape, or one past STOP ms has its worker ended and a fresh one started: the newest asked for is always next. No worker (Node, a refused module worker): the same growth on the page in 10 ms slices. growLiving(genome, level, { signal, ground }) -> mesh (contract.js) livingStill(genome, { w, h, yaw, level, signal }) -> { rgb, w, h } | null livingGeometry(THREE, genome, level, o) -> a BufferGeometry LANES: the lanes' own counts, for the checks { made, ended, stopped } makeLanes(spawn) -> { grow, still } the same over another worker (the test's)
import { growAsync } from './grow.js';
import { registerAdapters } from './adapters.js';
import { toGeometry } from './contract.js';
registerAdapters();
export const LANES = { made: 0, ended: 0, stopped: 0 }, STOP = 9000;
const abortErr = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
const spawnHere = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));

function lane(spawn) {
  let W = null, off = false, bad = 0, busy = null, timer = 0, ticket = 0; const Q = [];
  const start = () => { if (W || off) return W; try { W = spawn(); if (!W) { off = true; return null; } LANES.made++; W.onmessage = (e) => { const j = busy; if (!j || e.data.ticket !== j.ticket) return; done(); bad = 0; e.data.error ? j.no(new Error(e.data.error)) : j.yes(e.data.mesh); next(); }; W.onerror = (e) => { const j = busy; e?.preventDefault?.(); drop(); j?.no(new Error('living worker failed')); if (++bad >= 3) { off = true; for (const q of Q.splice(0)) q.no(new Error('living worker failed')); } else next(); };   /* one failure costs its own job: the next has a fresh worker; three in a row and the lane is off */ } catch { off = true; W = null; } return W; };
  const done = () => { clearTimeout(timer); busy = null; }, drop = () => { done(); W?.terminate(); W = null; };
  /** ends the job in hand: its worker goes, the next has a fresh one */
  const end = (err, again) => { const j = busy; if (!j) return; LANES.ended++; drop(); if (again) Q.push(j); else j.no(err); start(); next(); };
  function next() {
    while (!busy && Q.length) { const j = Q.shift(); if (j.signal?.aborted) { j.no(abortErr()); continue; } if (!start()) { j.no(new Error('no living worker')); continue; }
      busy = j; j.ticket = ++ticket; W.postMessage({ ticket: j.ticket, genome: j.genome, level: j.level, still: j.still, clock: j.clock }); timer = setTimeout(() => { LANES.stopped++; end(Object.assign(new Error('living: past its time'), { past: true })); }, STOP); timer?.unref?.(); }
  }
  return { get on() { return !!start(); }, ask(o, first) { return new Promise((yes, no) => { const j = { ...o, genome: structuredClone(o.genome), yes, no };
    o.signal?.addEventListener('abort', () => { if (busy === j) end(abortErr()); else { const i = Q.indexOf(j); if (i >= 0) { Q.splice(i, 1); no(abortErr()); } } }, { once: true });
    if (first) Q.unshift(j); else Q.push(j); if (first && busy?.still) end(null, true); else next(); }); } };
}
export function makeLanes(spawn) { const quick = lane(spawn), full = lane(spawn);
  return { grow: (genome, level, signal, clock) => (level === 'draft' ? quick : full).ask({ genome, level, signal, clock }, true), still: (genome, level, still, signal) => full.ask({ genome, level, still, signal }, false), get on() { return full.on && quick.on; } }; }
let L = null; const lanes = () => (L ??= makeLanes(spawnHere));

/** o: { signal, ground, clock (the stage's hero only), whole: true (no page fallback after STOP: it says so instead) }. A job ended at STOP has kept nothing: the same level is grown again on the page, in slices, to the same bytes */
export async function growLiving(genome, level = 'near', o = {}) {
  if (o.signal?.aborted) throw abortErr(); if (o.ground || !lanes().on) return growAsync(genome, level, o);
  try { return await lanes().grow(genome, level, o.signal, o.clock); } catch (e) { if (e.name === 'AbortError' || o.signal?.aborted) throw abortErr(); if (e.past) { console.warn('[living] ' + level + ' not grown in ' + STOP / 1000 + ' s: nothing kept' + (o.whole ? '' : ', growing it on the page in slices')); if (o.whole) throw e; } return growAsync(genome, level, o); }
}
/** a small picture of a genome, drawn in the worker (no GPU); null where there is no worker */
export async function livingStill(genome, o = {}) { return lanes().on ? lanes().still(genome, o.level ?? 'mid', { w: o.w ?? 132, h: o.h ?? 118, yaw: o.yaw ?? 0.5 }, o.signal) : null; }
export async function livingGeometry(THREE, genome, level = 'near', o = {}) { const m = await growLiving(genome, level, o); return toGeometry(THREE, m, { recipe: 'living', level, name: genome.name ?? null, avgLum: 0.4 }); }
