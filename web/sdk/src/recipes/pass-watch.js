// pass-watch.js: what became of a compute pass that was asked for. three's compileComputeAsync resolves when a pipeline failed too (it marks error on the backend's record), and it resolves at once for a pipeline another pass is still having made (share-compute.js), so "it resolved" is not "it is there". passMade(renderer, node) -> true | false | null (this renderer cannot tell: o.silentMs of looking in which no pipeline of the page landed either. Only time the page is SEEN AND DRAWING counts: a hidden tab or a page at rest makes nothing silent. One timer for all, only while something is waited for (once a second while the page is not drawing). nameLost(node, renderer, name) / forgetLost(node): plants not drawn for want of a pass, BY NAME: under the cover on the hold's own list ('Some plants are missing'), later as a chip; looked at again every few seconds and taken back when the pipeline came after all. One the card did not refuse is asked for again every minute and when the tab comes back (e.ask): silence is never the last word. One state for every copy of this module on the page (globalThis[Symbol.for('pass.watch')]): one debt, one chip, with a key of its own (nostall.js has 'plants-lost'). THE COVER: what is asked by name and unanswered is one debt ('plants'); it ends made, failed or silent, and the cover's last stage has its own end besides (load-hold.js FINISH_MS), so nothing here holds it for ever.
export const PASS_WATCH = { lookMs: 100, silentMs: 30000, againMs: 4000, askMs: 60000 };
const G = (globalThis[Symbol.for('pass.watch')] ??= { watch: new Set(), lost: new Map(), key: {}, timer: null, again: null, chipOf: '', made: 0, back: false }), WATCH = G.watch, LOSTBY = G.lost, KEY = G.key;
const hidden = () => globalThis.document?.hidden === true;
const entryOf = (renderer, node) => { const e = renderer?._pipelines?.get?.(node); return e?.pipeline && (node.version === undefined || e.version === undefined || e.version === node.version) ? e : null; };
export function passMade(renderer, node) {
  const P = renderer?._pipelines; if (!node || !P?.get || !P.has) return null; if (!P.has(node)) return false; const e = entryOf(renderer, node); if (!e) return false;
  const d = renderer.backend?.get?.(e.pipeline); return d == null || (d.pipeline !== undefined && d.error !== true);
}
/** three has an entry for this version of the node: its pipeline is made, on its way, or failed */
export const passAsked = (renderer, node) => !!(renderer?._pipelines?.has?.(node) && entryOf(renderer, node));
export const passBroken = (renderer, node) => { const e = entryOf(renderer, node); return !!e && renderer.backend?.get?.(e.pipeline)?.error === true; };
const landed = () => { const P = globalThis.__pipelines; return P ? (P.created ?? 0) - (P.pending ?? 0) : G.made; };   /* no count of the page's pipelines: those of the passes asked for here */
function look() {
  G.timer = null; const now = performance.now(), n = landed(), H = hidden(); let drawing = false;
  for (const w of [...WATCH]) { const dt = Math.min(1000, now - w.at), f = w.renderer?.info?.frame, awake = !H && (f === undefined || f !== w.f); w.at = now; w.f = f; drawing ||= awake; if (n !== w.n) { w.n = n; w.quiet = 0; } else if (awake) w.quiet += dt; const v = verdict(w); if (v) { WATCH.delete(w); if (v === 'made') G.made++; w.res(v); } }
  if (WATCH.size) (G.timer = setTimeout(look, drawing ? PASS_WATCH.lookMs : PASS_WATCH.lookMs * 10))?.unref?.();
}
function verdict(w) { if (w.renderer?._isDeviceLost || w.renderer?.backend?.device !== w.dev) return 'lost'; const m = passMade(w.renderer, w.node); if (m === null) return 'unknown'; if (m) return 'made'; if (passBroken(w.renderer, w.node)) return 'failed'; return w.quiet >= w.silentMs ? 'silent' : null; }
export function whenMade(renderer, node, o = {}) {
  const w = { renderer, node, dev: renderer?.backend?.device, name: o.name ?? null, silentMs: o.silentMs ?? PASS_WATCH.silentMs, quiet: 0, at: performance.now(), n: landed(), f: renderer?.info?.frame, res: null };
  const v = verdict(w); if (v) return Promise.resolve(v); return new Promise((res) => { w.res = res; WATCH.add(w); if (!G.timer) (G.timer = setTimeout(look, PASS_WATCH.lookMs))?.unref?.(); });
}
/** nobody waits for this pass any more under this name (its compile was refused, its cull is gone) */
export function stopWatch(node, name = null) { for (const w of [...WATCH]) if (w.node === node && (name === null || w.name === name)) { WATCH.delete(w); w.res('lost'); } }
/** the names being waited for (the cover's debt counts the named ones only: a cull's own passes) */
const waiting = () => [...new Set([...WATCH].map((w) => w.name).filter(Boolean))];
(globalThis.__liftOwed ??= new Map()).set(KEY, { name: 'plants', who: () => waiting().slice(0, 4), owed: () => waiting().length });
export const plainName = (n) => String(n ?? 'plants').replace(/^ambient-/, '').replace(/^carpet-(card-)?/, '').replace(/^component-/, '').replace(/-lod$/, '').replace(/-/g, ' ').slice(0, 24);
export const lostNames = () => [...new Set([...LOSTBY.values()].map((e) => e.name))];
function tell() {
  const names = lostNames(), H = globalThis.__loadHold;
  if (H?.covering) { const l = (H.failed ??= []); for (const n of names) if (!l.includes('plants: ' + n)) l.push('plants: ' + n); for (const e of LOSTBY.values()) e.told = true; return; }
  const late = [...new Set([...LOSTBY.values()].filter((e) => !e.told).map((e) => e.name))], key = late.join(); if (key === G.chipOf) return; G.chipOf = key; const S = globalThis.__say;
  try { if (late.length) S?.set?.('plants-not-made', 'Some plants could not be drawn', { sub: late.slice(0, 4).join(', ') + (late.length > 4 ? ' and more' : '') + '. Reload the page', warn: true, ms: 0 }); else S?.clear?.('plants-not-made'); } catch (e) { /* no status place */ }
}
const untell = (n) => { const H = globalThis.__loadHold, l = H?.covering ? H.failed : null, i = l ? l.indexOf('plants: ' + n) : -1; if (i >= 0 && !lostNames().includes(n)) l.splice(i, 1); };
function lookAgain(now = false) { clearTimeout(G.again); G.again = null; const t = performance.now(); for (const [node, e] of [...LOSTBY]) { if (passMade(e.renderer, node) === true) { e.back?.(); forgetLost(node); } else if (e.ask && !hidden() && !passBroken(e.renderer, node) && (now || t - e.asked >= PASS_WATCH.askMs)) { e.asked = t; e.ask(); } } if (LOSTBY.size) (G.again = setTimeout(lookAgain, PASS_WATCH.againMs))?.unref?.(); }
/** back(): its failed state is lifted; ask(): it is asked for anew, failed until it is there (the others of its group do not wait for it again) */
export function nameLost(node, renderer, name, back = null, ask = null) { if (LOSTBY.has(node)) return; LOSTBY.set(node, { renderer, name: plainName(name), told: false, back, ask, asked: performance.now() });
  if (!G.back && globalThis.document) { G.back = true; globalThis.document.addEventListener?.('visibilitychange', () => { if (!hidden() && LOSTBY.size) lookAgain(true); }); } console.warn('[cull] a count pass could not be made:', name ?? ''); tell(); if (!G.again) (G.again = setTimeout(lookAgain, PASS_WATCH.againMs))?.unref?.(); }
/** its cull is gone, was given a new renderer, or its pipeline came after all */
export function forgetLost(node) { stopWatch(node); const e = LOSTBY.get(node); if (!e) return; LOSTBY.delete(node); untell(e.name); tell(); if (!LOSTBY.size && G.again) { clearTimeout(G.again); G.again = null; } }
export const forgetAllLost = () => { for (const n of [...LOSTBY.keys()]) forgetLost(n); };
