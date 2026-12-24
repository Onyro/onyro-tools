// @part job: what each second of a page costs, the card and the main thread apart: the card's own clock summed by pass, the frame callbacks' milliseconds; always on, read by the rig's seconds rows frame-bill.js: Both numbers were already taken (gpu-stall-guard.js passTimer times every pass of every frame it has a read-back for; submit-batch.js wraps every frame callback) and thrown away. globalThis.__frameBill = { card: { ms, frames, render, compute: Map(name -> { ms, n, at }) }, main: { ms, cbs }, since } sums since the page began; a reader takes differences:.since(its own memory) Cost: a map look-up a timed pass, two clock reads a callback, no string and no object made a frame. A pass is named by its label, or by the first thing drawn in it where it has none (both strings the timer has in hand). KINDS names a kind at most: a new one past that takes the place of the one longest unused if that was over STALE frames ago (a load's bakes), else it goes to 'other', which is always shown.
export const KINDS = 96, STALE = 240, READERS = 8;
export const frameBill = (g = globalThis) => (g.__frameBill ??= { card: { ms: 0, frames: 0, render: new Map(), compute: new Map() }, main: { ms: 0, cbs: 0 }, readers: [], since: (mem, top) => billSince(mem, top, g.__frameBill) });
export function billPass(kind, label, what, ms, B = frameBill()) {
  const by = kind === 'compute' ? B.card.compute : B.card.render, k = label || what || '?'; B.card.ms += ms; let r = by.get(k);
  if (!r && by.size >= KINDS) { let old = null, at = Infinity; for (const [q, v] of by) if (q !== 'other' && v.at < at) { at = v.at; old = q; } if (B.card.frames - at > STALE) by.delete(old); else { r = by.get('other'); if (!r) by.set('other', (r = { ms: 0, n: 0, at: 0 })); } }
  if (!r) by.set(k, (r = { ms: 0, n: 0, at: 0 })); r.ms += ms; r.n++; r.at = B.card.frames; }
export function billFrame(B = frameBill()) { B.card.frames++; }
export function billMain(ms, B = frameBill()) { B.main.ms += ms; B.main.cbs++; for (let i = 0; i < B.readers.length; i++) if (ms > B.readers[i].max) B.readers[i].max = ms; }
/** the difference since the last call with the same memory (each reader its own, the longest callback too): { card: { ms, frames, perFrame }, passes: [[name, ms a frame, times a frame]] dearest first,
 *  other: ms a frame in passes past the names, main: { ms, cbs, max } } */
export function billSince(mem, top = 14, B = frameBill()) {
  if (!mem.seen) { mem.seen = new Map(); mem.max = mem.max ?? 0; if (B.readers.length < READERS) B.readers.push(mem); }
  const d = { ms: B.card.ms - (mem.ms ?? 0), frames: B.card.frames - (mem.frames ?? 0) }, n = Math.max(1, d.frames), L = [], r1 = (x) => Math.round(x * 100) / 100; mem.ms = B.card.ms; mem.frames = B.card.frames; let other = 0;
  for (const c of ['render', 'compute']) { const by = B.card[c]; for (const [k, v] of by) { const q = mem.seen.get(v), ms = v.ms - (q?.ms ?? 0), t = v.n - (q?.n ?? 0); if (t > 0) { if (k === 'other') other += ms; L.push([(c === 'compute' ? 'compute ' : '') + k, ms, t]); } if (q) { q.ms = v.ms; q.n = v.n; q.at = d; } else mem.seen.set(v, { ms: v.ms, n: v.n, at: d }); } }
  for (const [v, q] of mem.seen) if (q.at !== d) mem.seen.delete(v);
  L.sort((a, b) => b[1] - a[1]); const main = { ms: Math.round(B.main.ms - (mem.main ?? 0)), cbs: B.main.cbs - (mem.cbs ?? 0), max: Math.round(mem.max) }; mem.main = B.main.ms; mem.cbs = B.main.cbs; mem.max = 0;
  return { card: { ms: r1(d.ms), frames: d.frames, perFrame: r1(d.ms / n) }, passes: L.slice(0, top).map(([k, ms, c]) => [k.slice(0, 90), r1(ms / n), r1(c / n)]), other: r1(other / n), main };
}
