// @part job: one page budget of copies x clusters on the meshlet path (every solid-route kind takes from it; past it the farthest copies stay on cards), so r187's cull and visibility buffer never grow with the copy count meshlet-admit.js: THE ONE BUDGET OF COPIES x CLUSTERS ON THE MESHLET PATH. r187's MeshletDrawingPipeline keeps, for every copy of a geometry, one 4-byte visibility slot per cluster of its finest level (objects x maxChunks, grown 1.5 x and held only to the binding limit), and its per-frame cluster cull runs one thread per cluster of every visible copy at its chosen level. So the work and the biggest buffer grow with COPIES x CLUSTERS, not with the geometry. The solid route (lod-solid.js) admitted a kind by its first world's copies only; every wood that joined the same variant later (grove/trees.js joins) added its copies with no check: 51 k grove trees of 3.7 to 9 k clusters each, about 380 M slots, a visibility buffer at the binding limit (the 2.47 GB pool lesson) and an uncapped cull. Every meshlet-route kind on the page now takes its copies from this ONE ledger. admitBudget(B, limits) -> clusters (copies x finest clusters) the page may hold on the meshlet path admitRoom() -> what is left admitFits(n) admitTake(n) / admitGive(n) admitOn() -> false for ?meshletadmit=0 or ?gpusafe=0 (the old behaviour) ?meshletadmit=N a budget of N million clusters window.__meshletAdmit { used, budget, peak, refused, net } THE NUMBER (the 60 M per route it replaces had no reason; it was per route and joins never asked it): the smaller of two lines. time: a submit carries at most ADMIT.submitMs (50 ms, a tenth of the safety net's 500 ms line) of meshlet work. 1.37 M clusters drawn in a 6.4 to 6.9 ms frame, so at least 200 k clusters a ms (large); medium 80 k and small 30 k are the tier steps. In a wood seen from inside, the levels keep at most a quarter of every copy's finest clusters, and the shadow cascades cull again at 3 px (about half): share 0.25 x passes 1.5. large 200 k x 50 / 0.375 = 26.7 M, medium 10.7 M, small 4 M. memory: the visibility slots (4 B, grown 1.5 x) stay inside the safety net's one-buffer line (85 % of min(maxBufferSize, maxStorageBufferBindingSize)): a 2 GB binding holds 304 M.
import { tierName } from './tier-table.js';
import { HEADROOM, noteCause, GPU_SAFE } from './gpu-bounds.js';

export const ADMIT = { clustersPerMs: { large: 200000, medium: 80000, small: 30000 }, submitMs: HEADROOM.submitWork.ms, share: 0.25, passes: 1.5, slotBytes: 4 * 1.5 };
const qv = (k) => { try { return new URLSearchParams(globalThis.location?.search ?? '').get(k); } catch { return null; } };
export const admitOn = () => GPU_SAFE.on && qv('meshletadmit') !== '0';
const limitsNow = () => { try { return globalThis.__meshlet?.limits?.() ?? globalThis.__meshletLimits ?? null; } catch { return null; } };

/** the budget in clusters (copies x finest clusters): the time line of the tier and the memory line of the binding, the smaller; an address ?meshletadmit=N (millions) wins */
export function admitBudget(B = globalThis.__deviceBudget, limits = limitsNow()) {
  const q = +qv('meshletadmit'); if (q > 0) return Math.round(q * 1e6);
  const t = tierName(B), time = (ADMIT.clustersPerMs[t] ?? ADMIT.clustersPerMs.large) * ADMIT.submitMs / (ADMIT.share * ADMIT.passes);
  const bind = limits ? Math.min(limits.maxBufferSize ?? Infinity, limits.maxStorageBufferBindingSize ?? Infinity) : Infinity;
  const mem = Number.isFinite(bind) ? Math.floor((bind * HEADROOM.buffer.share) / ADMIT.slotBytes) : Infinity;
  return Math.floor(Math.min(time, mem));
}
/** a ledger (the page has one, on globalThis; a test makes its own with a fixed budget) */
export function createLedger(budget = () => admitBudget()) {
  const L = { used: 0, peak: 0, refused: 0, net: 0, budget: typeof budget === 'function' ? budget : () => budget };
  L.room = () => Math.max(0, L.budget() - L.used);
  L.fits = (n) => L.used + Math.max(0, n) <= L.budget();
  L.take = (n) => { L.used += n; if (L.used < 0) L.used = 0; L.peak = Math.max(L.peak, L.used); return L.used; };
  L.copies = (per, want = Infinity) => Math.max(0, Math.min(want, Math.floor(L.room() / Math.max(1, per))));
  L.stats = () => ({ on: admitOn(), used: L.used, peak: L.peak, budget: L.budget(), refused: L.refused, net: L.net, netBy: { ...(L.netBy ?? {}) }, share: +(L.used / Math.max(1, L.budget())).toFixed(3) });
  return L;
}
const PAGE = (globalThis.__meshletAdmitLedger ??= createLedger());
try { Object.defineProperty(globalThis, '__meshletAdmit', { get: () => PAGE.stats(), configurable: true }); } catch { /* read only */ }
export const admitLedger = () => PAGE;
export const admitRoom = () => (admitOn() ? PAGE.room() : Infinity);
export const admitFits = (n) => !admitOn() || PAGE.fits(n);
export const admitTake = (n) => PAGE.take(Math.max(0, n));
export const admitGive = (n) => PAGE.take(-Math.max(0, n));
/** a kind refused for the budget (counted) */
export const admitRefused = (why = '') => { PAGE.refused++; if (PAGE.refused === 1) noteCause('meshlet copies', 'a kind stays off the meshlet path: copies x clusters over the page budget (' + Math.round(PAGE.budget() / 1e6) + ' M)' + (why ? ': ' + why : '')); };
/** the safety net: copies a producer added without asking room() first, left out of the meshlet path (they draw nothing; the producer should have sent them to cards) */
export const admitNet = (n, kind = '') => { PAGE.net += n; const by = (PAGE.netBy ??= {}), k = String(kind).slice(0, 60); if (by[k] != null || Object.keys(by).length < 12) by[k] = (by[k] ?? 0) + n; noteCause('meshlet copies net', `${n} copies of ${kind || 'a kind'} past the page budget (${Math.round(PAGE.budget() / 1e6)} M copies x clusters) left out; the producer must ask handle.room()`); };
