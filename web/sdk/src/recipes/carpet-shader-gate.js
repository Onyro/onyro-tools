// carpet-shader-gate.js. A carpet's meshes are HIDDEN when the carpet adopts them and shown one by one once their pipelines are compiled through the one compile lock (lens/slice-pace.js budgetedCompile into the scene pass's own target and MRT, as meshlet-flag.js pageCompile), a drawn frame between two. A mesh is never drawn before its shader is built, so no frame builds a carpet's node programs in render (the v2 open: render 1,080 ms, submit-batch frame callbacks 27.6 s). The load hold reads progress() (its 'carpets' stage) and lifts only when nothing is pending. adopt(group) every mesh under the group not seen before: hidden and queued (call it again when the carpet adds meshes; HIDDEN ON A LAYER, not by `visible`: the mesh's mask goes to GATE_LAYER (layer 29, no camera sees it; its own mask kept in userData.gateMask) and comes back once warm. A mesh parked for its first use (carpet.js firstPark, layer 30, userData.firstWait) is passed by: compiling it would build nothing and count it warm, and unparking it would break the first-use pacing; carpet.js adopts it again at firstOpen. Off (nothing hidden, as before): no page renderer with compileAsync (node tests), or ?carpetgate=0. A compile that throws shows the mesh anyway (counted failed: never a failing compile again and again).
import { budgetedCompile } from '../lens/slice-pace.js';

const W = (globalThis.__carpetGate ??= { q: [], busy: false, warmed: 0, failed: 0, ms: 0, worstMs: 0, seen: new WeakSet(), lastErr: null });
/*
 * the pump waits on one compile at a time, so a compile that never answered (the compile lock frees itself after its timeout, the
 * compile's own promise need not) held every carpet adopted after it hidden for good. A compile past GATE.stallMs shows its mesh and the pump goes on (W.stalled; the compile may still finish)
 */
/*
 * gb-stall-18: THE GATE GIVES UP BEFORE THE COVER DOES. Its wait on one compile was 20 s, the cover's
 * stall rule (load-hold.js STALL_MS) 20 s too, and the gate's steps were no progress to the cover: one compile that never answered held the stage still for exactly the cover's stall, so the
 * cover lifted 'stall' as the gate moved on. Now the gate's wait is half the cover's, and every gate step (warmed, failed, given up) is progress (load-hold.js progress; hold-carpets-test 9k)
 */
/*
 * gb-stall-19: a give-up is NAMED to the cover (load-hold.js holdTimeout: never an unnamed lift), and after GATE.stallsOff give-ups the gate stops (every mesh waiting and every mesh
 * adopted after shown at once, W.off): a renderer whose compiles do not answer would hold each carpet 10 s more
 */
export const GATE = { stallMs: 10000, stallsOff: 2 };
const named = (why) => { const H = globalThis.__loadHold; if (!H?.metrics) return; const t = (H.metrics.timeouts ??= []); if (!t.includes(why)) t.push(why); };   /* load-hold.js holdTimeout (not imported: the cover imports the page's stages, not the recipes) */
W.stalled ??= 0; W.pending = () => W.q.length + (W.busy ? 1 : 0);   /* readable from the console: WeakSet seen prints {} */
const page = () => { const B = globalThis.BUILD, R = B?.renderer; return R?.compileAsync && B?.camera ? { B, R } : null; };
const sceneKey = () => globalThis.BUILD?.scene?.uuid ?? null;   /* the give-ups count a scene, not the tab (a uuid: W keeps no old scene alive) */
export const warmOn = () => !!page() && !(W.off && W.offScene === sceneKey()) && !/[?&]carpetgate=0(&|$)/.test(globalThis.location?.search ?? '');
export const GATE_LAYER = 1 << 29;
const hide = (o) => { if (o.layers.mask !== GATE_LAYER) { o.userData.gateMask = (o.layers.mask & ~GATE_LAYER) || 1; o.layers.mask = GATE_LAYER; } };
const show = (o) => { if (o.layers.mask === GATE_LAYER) o.layers.mask = o.userData.gateMask ?? 1; delete o.userData.gateMask; };
/* the pump waits for a drawn frame (requestAnimationFrame: none while the tab is hidden, so a hidden tab compiles nothing); a host with no rAF (node) a timer */
const frame = () => new Promise((r) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => r()); else setTimeout(r, 16); });

export function adopt(group, on = warmOn()) {
  if (!on || !group) return 0; let n = 0;
  group.traverse((o) => { if (!(o.isMesh || o.isInstancedMesh) || W.seen.has(o) || o.userData.firstWait || o.visible === false) return; W.seen.add(o); hide(o); o.userData.carpetWarm = 'waiting'; W.q.push(o); n++; });
  if (n) pump(); return n;
}
/** one mesh at a time; the camera sees the mesh only inside the compile's synchronous start (three's compileAsync projects what the camera's layers see), hidden again before the first await */
async function pump(compile = pageCompile) {
  if (W.busy) return; W.busy = true;
  try { while (W.q.length) { const m = W.q.shift(); if (!m.parent || m.userData.carpetWarm !== 'waiting') { if (m.userData.carpetWarm === 'waiting') m.userData.carpetWarm = 'gone'; continue; }
    const t0 = performance.now(); let ok = true, tm = 0; try { const r = await Promise.race([Promise.resolve().then(() => compile(m)).then(() => 'ok'), new Promise((res) => { let open = 0; tm = setInterval(() => { if (!globalThis.__loadHold?.covering && (open += 500) >= GATE.stallMs) res('stall'); }, 500); })]);   /* under the cover the compile's own answer is waited for; only on a scene in view does a silent one give way */ if (r === 'stall') { ok = false; W.stalled++; const sk = sceneKey(); if (W.stallScene !== sk) { W.stallScene = sk; W.stalledHere = 0; } W.stalledHere = (W.stalledHere ?? 0) + 1; W.lastErr = 'compile over ' + GATE.stallMs + ' ms: ' + (m.name || 'mesh'); named('carpet gate: compile over ' + GATE.stallMs / 1000 + ' s: ' + (m.name || 'mesh')); if (W.stalledHere >= GATE.stallsOff) { W.off = true; W.offScene = sk; for (const q of W.q.splice(0)) if (q.userData.carpetWarm === 'waiting') { q.userData.carpetWarm = 'ungated'; show(q); } } } } catch (e) { ok = false; W.failed++; W.lastErr = String(e?.message ?? e).slice(0, 160); } finally { clearTimeout(tm); }
    const ms = performance.now() - t0; W.ms += ms; if (ms > W.worstMs) W.worstMs = ms; if (ok) W.warmed++;
    if (m.userData.carpetWarm === 'waiting') { m.userData.carpetWarm = ok ? 'warm' : 'failed'; show(m); }
    await frame(); } }
  finally { W.busy = false; }
}
function pageCompile(m) {
  const P = page(); if (!P) return Promise.resolve();
  const { B, R } = P, sp = B.scenePass?.(), scene = globalThis.lensHost?.scene ?? B.scene;
  return budgetedCompile(R, m, B.camera, scene, { target: sp?.renderTarget ?? null, mrt: sp?.getMRT?.() ?? null, alive: () => !!m.parent, name: 'carpet gate ' + (m.name || 'mesh'),
    wrap: (call) => { const k = m.layers.mask; m.layers.mask = m.userData.gateMask ?? 1; try { return call(); } finally { m.layers.mask = k; } } });   /* the camera sees it only inside the compile's synchronous start (three projects by the camera's layers) */
}
export function progress() { return { pending: W.q.length + (W.busy ? 1 : 0), warmed: W.warmed, failed: W.failed, ms: Math.round(W.ms), worstMs: Math.round(W.worstMs), on: warmOn() }; }
/** THE OPEN'S CARPET WORK (the load hold's 'carpets' stage): every carpet on the page (globalThis.__carpets) laid to where its fill is heading or hidden (carpet.openState), every adopted mesh's shader built,
 *  and the far patches with no plan or commit still running (globalThis.__carpetMeshlets jobs). f = done over done plus pending, counted in pieces, so the bar moves as each one lands; f 1 only when none is left */
export function openProgress() {
  let done = 0, wait = 0, cells = 0, queued = 0; for (const c of globalThis.__carpets ?? []) { let o = null; try { o = c.openState?.(); } catch (e) { o = null; } if (!o) continue; cells += o.cells; queued += o.queued; if (o.done) done++; else wait++; }
  const g = progress(); let jobs = 0; try { jobs = globalThis.__carpetMeshlets?.stats?.().jobs ?? 0; } catch (e) { jobs = 0; }
  const pend = wait + g.pending + jobs + Math.min(queued, 50), have = done + g.warmed + g.failed + Math.min(cells, 50);
  return { f: pend === 0 ? 1 : Math.min(0.99, have / Math.max(1, have + pend)), carpets: done + wait, carpetsWaiting: wait, shaders: g.pending, patches: jobs, cellsQueued: queued };
}
/* a host that warms the carpet itself (carpet-warm.js warmByDrawing, warmTrickle, warmAsync: the Bloom brush's shelf, its own frames and states) takes its meshes off the gate first: each one still */
export function release(group) { let n = 0; group?.traverse?.((o) => { if (o.userData?.carpetWarm === 'waiting') { o.userData.carpetWarm = 'external'; show(o); n++; } }); W.released = (W.released ?? 0) + n; return n; }
/** a gated mesh parked for its first use after it was adopted (carpet.js firstPark): off the gate, its own mask back (the park then keeps it), seen no more, so firstOpen adopts it again; the pump skips it */
export function unadopt(o) { if (o?.userData?.carpetWarm !== 'waiting') return false; show(o); o.userData.carpetWarm = 'parked'; W.seen.delete(o); return true; }
/** node tests: the same queue with a stand-in compile */
export const _test = { W, pump };
try { globalThis.__carpetOpen = openProgress; } catch (e) { /* no global */ }
