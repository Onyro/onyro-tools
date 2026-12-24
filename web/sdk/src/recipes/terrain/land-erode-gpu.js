// land-erode-gpu.js: ERODE THE WHOLE LAND ON THE GPU. A small TSL compute kernel on one height grid (metres, nx x nz, row-major) with the same three knobs as the Erode brush (terrain/brush-erode.js): talus the steepest a slope may stand: pairs of cells further apart in height than that slide the excess to the lower one (symmetric, so the mass is kept); gully rain falls on every cell, water runs to the lower neighbours by their slope, carries soil where it is fast and lays it where it slows (the soil is kept: what is still in the water at the end settles where it is), so the flanks cut into rills and the valleys silt up; spread how much of the soil is laid down on the way (a high spread makes wide aprons and soft foothills, a low one keeps sharp bases). The strength is not run: the caller blends result and start (delta x strength), so the slider is free after the run. const k = createLandErode({ THREE, TSL, renderer, H, nx, nz, cell }); await k.run({ talus, gully, spread, iterations, onProgress, cancel }); const out = await k.read(); k.dispose(); Seven storage buffers at most in any pass (WebGPU guarantees 8). Deterministic: no random numbers.
export const SLICE_CELLS = 8e6, MAX_ITERS = 2000, FENCE_MS = 15000;   /* grid cells x dispatches one slice may hold before its fence; the most iterations a run takes. the longest a fence may take */
/*
 * THE TILES OF ONE KERNEL. No dispatch covers more than `most` cells (SLICE_CELLS, 8 M): a grid over that runs every kernel (the initial and final ones too)
 * as tiles of `tile` cells (a multiple of 64) at these offsets; the last tile is moved back to end at the grid's end (it overlaps the one before: every kernel here reads only buffers it does not
 * write, and settle zeroes what it adds, so running a cell twice gives the same result). Pure: tested in Node.
 */
export function erodeTiles(Np, most = SLICE_CELLS) { const m = Math.floor(Math.max(64, +most || SLICE_CELLS) / 64) * 64, n = Math.max(1, Math.ceil(Np / m)), tile = Math.min(Np, m, Math.ceil(Np / n / 64) * 64), offs = []; for (let o = 0; o < Np; o += tile) offs.push(Math.min(o, Np - tile)); return { tile, offs }; }   /* equal tiles, the fewest that keep each under `most` */
/** a fence with a deadline: resolves true when the queue finished, false when `ms` passed first (a failure state the run reports, never a success) */
export function fenceWithin(p, ms = FENCE_MS, timer = setTimeout) { if (!p || typeof p.then !== 'function') return Promise.resolve(true); let id = 0; return Promise.race([Promise.resolve(p).then(() => true, () => false), new Promise((r) => { id = timer(() => r(false), ms); })]).finally(() => clearTimeout(id)); }
/*
 * fix3-load-land: did this kernel's dispatch really run? Its pipeline exists, is the current version and the card has it (the froxels' test, froxel-mist.js). A renderer without a pipeline
 * table cannot say: true (it compiles in the call, as three's own compute does)
 */
export function kernelRan(renderer, c) { const P = renderer?._pipelines, B = renderer?.backend; if (!P?.has || !P?.get || !B?.get) return true; if (!P.has(c)) return false; const d = P.get(c); return !!d?.pipeline && (d.version === undefined || c.version === undefined || d.version === c.version) && B.get(d.pipeline)?.pipeline !== undefined; }
/*
 * one dispatch that is KNOWN to have run: dispatched, checked (kernelRan); a skipped one (nostall's page compute holds a kernel still compiling) is asked again on the next frame with the same offset,
 * before anything after it; past deadlineMs the run fails (an Error with notRun: true), never goes on with a hole in it.
 * with whatever offset the uniform holds then: one tile of a land over 8 M cells instead of all). Returns the number of retries
 */
/** what the LAST renderer.compute through nostall did (fix3-budgets' computeRan: renderer[Symbol.for('lens.nostall')].lastCompute { asked, ran, kept, skipped }), read through the same symbol so this module
 *  needs no nostall import; null without it (then kernelRan decides) */
export const lastCompute = (renderer) => renderer?.[Symbol.for('lens.nostall')]?.lastCompute ?? null;
export const dispatchDidRun = (renderer, c) => { const lc = lastCompute(renderer); return lc && typeof lc.asked === 'number' ? lc.ran >= lc.asked && kernelRan(renderer, c) : kernelRan(renderer, c); };
export async function dispatchRan({ renderer, k, set = () => {}, ran = (c) => dispatchDidRun(renderer, c), frame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16))), now = () => performance.now(), deadlineMs = FENCE_MS, what = 'a kernel' } = {}) {
  const t0 = now(); for (let n = 0; ; n++) { set(); renderer.compute(k); if (ran(k)) return n; if (now() - t0 > deadlineMs) throw Object.assign(new Error(`erode: ${what} did not run within ${deadlineMs} ms (its pipeline was not ready)`), { notRun: true, what }); await frame(); }
}
export const NO_LATE = Symbol.for('lens.compute.noLate');
export function createLandErode({ THREE, TSL, renderer, H, nx, nz, cell, maxCells = SLICE_CELLS, fenceMs = FENCE_MS }) {
  const { Fn, uniform, float, int, instanceIndex, instancedArray, max, min, clamp, abs, sqrt, select } = TSL;
  const N = nx * nz, Np = Math.ceil(N / 64) * 64, NX = int(nx), NX1 = int(nx - 1), NZ1 = int(nz - 1), T = erodeTiles(Np, maxCells);
  const HA = instancedArray(Np, 'float'), HB = instancedArray(Np, 'float'), WA = instancedArray(Np, 'float'), WB = instancedArray(Np, 'float'), SA = instancedArray(Np, 'float'), SB = instancedArray(Np, 'float'), SL = instancedArray(Np, 'float');
  const U = { tan: uniform(0.7), rate: uniform(0.12), rain: uniform(0.02), kc: uniform(0.4), ke: uniform(0.3), kd: uniform(0.3), evap: uniform(0.03), cell: uniform(cell), off: uniform(0, 'int') };   /* off: the first cell of this tile */
  const ix = (x, y) => clamp(y, int(0), NZ1).mul(NX).add(clamp(x, int(0), NX1));
  const nb8 = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]];
  const coords = () => { const k = int(instanceIndex).add(U.off).toVar(); return [k, k.mod(NX).toVar(), k.div(NX).toVar()]; };

  /* the start: heights in, the water and the soil in the water empty */
  const seed = new Float32Array(Np); seed.set(H);
  const seedBuf = instancedArray(seed, 'float');
  const initPass = Fn(() => { const [k] = coords(); HA.element(k).assign(seedBuf.element(k)); WA.element(k).assign(0); SA.element(k).assign(0); WB.element(k).assign(0); SB.element(k).assign(0); })().compute(T.tile);

  /* thermal: HA -> HB, every pair of neighbours moves a share of what is over the talus, the same amount out of the higher and into the lower */
  const thermal = Fn(() => {
    const [k, x, y] = coords(); const h = HA.element(k).toVar(), acc = float(0).toVar();
    for (const [dx, dy, dist] of nb8) { const hn = HA.element(ix(x.add(dx), y.add(dy))), dh = hn.sub(h), ex = max(abs(dh).sub(U.tan.mul(dist).mul(U.cell)), 0.0); acc.addAssign(select(dh.greaterThan(0.0), ex, ex.negate())); }
    HB.element(k).assign(h.add(acc.mul(U.rate)));
  })().compute(T.tile);
  /* the drop to the lower neighbours, summed (to share a cell's water between them), HB -> SL */
  const slopes = Fn(() => {
    const [k, x, y] = coords(); const h = HB.element(k).toVar(), s = float(0).toVar();
    for (const [dx, dy, dist] of nb8) s.addAssign(max(h.sub(HB.element(ix(x.add(dx), y.add(dy)))), 0.0).div(dist));
    SL.element(k).assign(s);
  })().compute(T.tile);
  /* water and soil move one cell down their slopes; the soil is picked up or laid by the water's capacity; HB, WA, SA, SL -> HA, WB, SB */
  const flow = Fn(() => {
    const [k, x, y] = coords(); const h = HB.element(k).toVar(), sl = SL.element(k).toVar(), inW = U.rain.toVar(), inS = float(0).toVar(), steep = float(0).toVar(), low = h.toVar();
    for (const [dx, dy, dist] of nb8) {
      const j = ix(x.add(dx), y.add(dy)), hj = HB.element(j), up = max(hj.sub(h), 0.0).div(dist), share = up.div(max(SL.element(j), 1e-6));
      inW.addAssign(WA.element(j).mul(share)); inS.addAssign(SA.element(j).mul(share));
      steep.assign(max(steep, h.sub(hj).div(dist))); low.assign(min(low, hj));
    }
    /* a pit (no lower neighbour) keeps its own water and soil */
    const pit = sl.lessThanEqual(1e-6); inW.addAssign(select(pit, WA.element(k), float(0))); inS.addAssign(select(pit, SA.element(k), float(0)));
    const cap = U.kc.mul(sqrt(inW)).mul(min(steep, 1.2)), dig = min(max(cap.sub(inS), 0.0).mul(U.ke), max(h.sub(low), 0.0).mul(0.5)), lay = max(inS.sub(cap), 0.0).mul(U.kd);
    HA.element(k).assign(h.sub(dig).add(lay)); WB.element(k).assign(inW.mul(float(1).sub(U.evap))); SB.element(k).assign(inS.add(dig).sub(lay));
  })().compute(T.tile);
  /* the water and soil go back to A for the next round; what is still in the water settles where it is */
  const swap = Fn(() => { const [k] = coords(); WA.element(k).assign(WB.element(k)); SA.element(k).assign(SB.element(k)); })().compute(T.tile);
  const settle = Fn(() => { const [k] = coords(); HA.element(k).addAssign(SA.element(k)); SA.element(k).assign(0); })().compute(T.tile);
  const copyBack = Fn(() => { const [k] = coords(); HA.element(k).assign(HB.element(k)); })().compute(T.tile);
  const device = () => renderer.backend?.device;
  let lastRun = null;
  const KERNELS = { initPass, thermal, slopes, flow, swap, settle, copyBack }; { const noLate = (globalThis[NO_LATE] ??= new WeakSet()); for (const k of Object.values(KERNELS)) noLate.add(k); }   /* never replayed late by nostall (the WeakSet fix3-budgets' markNoLate fills; the same symbol, no nostall import) */
  /* a fence with its deadline: past it the run FAILS (an Error with fence: true; the caller drops the result and frees the buffers), never goes on */
  const fence = async (L, what) => { const ok = await fenceWithin(device()?.queue?.onSubmittedWorkDone?.(), fenceMs); if (ok) return; if (L) L.failed = 'fence ' + what; throw Object.assign(new Error(`erode: the card did not finish ${what} within ${fenceMs} ms`), { fence: true, what }); };

  return {
    nx, nz, cell, initPass, tiles: T, kernels: KERNELS, get lastRun() { return lastRun; },
    /*
 * knobs: talus (deg), gully (0..1), spread (0..1); iterations default 120; cancel(): true stops between slices; onProgress(0..1).
 * a slice is budgeted in grid cells x dispatches (sliceCells, 8 M by default), not in iterations: a 1 M-cell land with gullies
 * used to stack 6 iterations x 4 whole-grid kernels (24 M cell-dispatches) before one fence. The first slice is one dispatch; a slice that came back under 60 ms doubles the next, one over
 * 150 ms halves it. The kernels run in the very same order (thermal, slopes, flow, swap per iteration; a slice may end inside an iteration, the queue keeps the order), so the result is
 * the same; the result is read only after the last slice and settle are fenced. k.lastRun: { slices, maxDispatches, maxCells, cellsBudget, tile, tiles, maxDispatchCells, failed }.
 * a grid over maxCells (8 M) runs every kernel, the start and the settle too, in tiles (erodeTiles), one fence a tile; every fence has a deadline
 * (fenceMs): past it the run throws (fence: true) and erode-all drops the result.
 */
    async run({ talus = 38, gully = 0.5, spread = 0.4, iterations = 120, batch = 8, onProgress = null, cancel = null, between = null, sliceCells = SLICE_CELLS } = {}) {
      const t0 = performance.now(); U.tan.value = Math.tan(talus * Math.PI / 180) * 0.95; U.cell.value = cell;
      U.rain.value = 0.015 * gully; U.kc.value = 0.12 * cell ** 0.5 * (0.5 + gully); U.ke.value = 0.25; U.kd.value = 0.12 + 0.5 * spread; U.rate.value = 0.1;
      const iters = Math.max(0, Math.min(MAX_ITERS, Math.floor(+iterations || 0))), per = gully > 0.01 ? [thermal, slopes, flow, swap] : [thermal, copyBack], total = iters * per.length;
      const cap = Math.max(1, Math.min(Math.max(1, Math.floor(+batch || 1)) * per.length, Math.floor(Math.max(T.tile * T.offs.length, +sliceCells || SLICE_CELLS) / (T.tile * T.offs.length))));   /* whole-grid kernels a slice may hold: never more than the old batch, never over the cell budget (one at least; a grid over it is tiled, so one kernel is already one fence) */
      let allow = 1, d = 0; const L = lastRun = { slices: 0, maxDispatches: 0, maxCells: 0, cellsBudget: cap * T.tile * T.offs.length, cap, dispatches: 0, edgeDispatches: 0, tile: T.tile, tiles: T.offs.length, maxDispatchCells: T.tile, failed: null, retried: 0, compiled: null };
      /* the kernels are compiled first, off the frame (compileComputeAsync, with the fence's deadline: past it the run fails), so the dispatches below find them ready */
      if (renderer.compileComputeAsync) { const ok = await fenceWithin(Promise.resolve().then(() => renderer.compileComputeAsync(Object.values(KERNELS))), fenceMs); L.compiled = ok; if (!ok) { L.failed = 'compile'; throw Object.assign(new Error(`erode: the kernels did not compile within ${fenceMs} ms`), { fence: true, what: 'compile' }); } }
      /* one kernel over the whole grid, tile by tile: every dispatch at most T.tile cells and KNOWN to have run (dispatchRan); a tiled grid fences after every tile (one dispatch a fence) */
      const one = async (k, loop = true) => { for (const o of T.offs) { try { L.retried += await dispatchRan({ renderer, k, set: () => { U.off.value = o; }, deadlineMs: fenceMs, what: 'a kernel' }); } catch (e) { L.failed = 'not run'; throw e; } if (loop) L.dispatches++; else L.edgeDispatches++; if (T.offs.length > 1) await fence(L, 'a tile'); } };   /* dispatches: the loop's (as before); edgeDispatches: the start and the settle */
      await one(initPass, false); await fence(L, 'the start');
      while (d < total) {
        if (cancel?.()) return { cancelled: true, ms: Math.round(performance.now() - t0), done: Math.floor(d / per.length) };
        const n = Math.min(allow, total - d), ts = performance.now();
        for (let j = 0; j < n; j++) await one(per[(d + j) % per.length]);
        d += n; L.slices++; L.maxDispatches = Math.max(L.maxDispatches, n * T.offs.length); L.maxCells = Math.max(L.maxCells, n * T.tile * T.offs.length);
        await fence(L, 'slice ' + L.slices); const ms = performance.now() - ts;
        allow = ms < 60 ? Math.min(cap, allow * 2) : ms > 150 ? Math.max(1, Math.floor(allow / 2)) : allow;
        if (between) await between(); onProgress?.(Math.min(1, d / Math.max(1, total)));
      }
      await one(settle, false); await fence(L, 'the settle');
      return { cancelled: false, ms: Math.round(performance.now() - t0), done: iters, slices: L.slices };
    },
    /** the eroded heights (metres), nx * nz */
    async read() { let id = 0; const buf = await Promise.race([renderer.getArrayBufferAsync(HA.value), new Promise((_, rej) => { id = setTimeout(() => rej(Object.assign(new Error(`erode: the result did not come back within ${fenceMs} ms`), { fence: true, what: 'read' })), fenceMs); })]).finally(() => clearTimeout(id)); return new Float32Array(buf).slice(0, N); },   /* the read back has the same deadline */
    dispose() { for (const b of [HA, HB, WA, WB, SA, SB, SL, seedBuf]) b.value?.dispose?.(); },
  };
}
