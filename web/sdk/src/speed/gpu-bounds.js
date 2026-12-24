// gpu-bounds.js: THE GPU SAFETY NET. @part job: GPU safety net: two with DMA_DRAM_ACCESS_OUT_OF_BOUNDS, MISSING_MACRO_DATA: the front end read past an indirect or index range). WebGPU clamps a shader's own array reads, but a count that grows past its list (a cull pass skipped while its kernel compiles, then run twice in a row on one argument set) or a loop whose end comes from data runs as far as the number says, and a frame that long is reset by Windows (2 s TDR). This module is the one place those numbers are held: GPU_SAFE.on on by default; ?gpusafe=0 gives the old behaviour (Switches row "GPU safety net") HEADROOM the margin kept under each limit, with its reason capCount(n, cap, culprit) CPU: a count or indirect argument clamped to the capacity of what it addresses; one console warning per culprit, kept in window.__gpuSafe.causes safeBytes(device, share?) CPU: the largest single buffer the page should ask for (min(maxBufferSize, maxStorageBufferBindingSize) less the buffer headroom) loopEnd(end, max) GPU: a runtime Loop's end held to a constant max safeIndex(i, len) GPU: a data index held to len - 1 (min, no branch)
export const GPU_SAFE = { on: !/[?&]gpusafe=0(&|$)/.test(globalThis.location?.search ?? '') };

/** the headroom per limit: share = the part of the limit the page may use (1 - share is the margin), why = one line */
export const HEADROOM = {
  buffer: { share: 0.85, why: 'one buffer: 15 % under min(maxBufferSize, maxStorageBufferBindingSize); a buffer at the limit made the 2.47 GB meshlet pool fail and a device reset' },
  memory: { share: 0.75, why: 'the page holds 3/4 of the card (device-budget memShare): Chrome, the compositor and Windows keep the rest; a full card faulted every load ' },
  submitMs: { share: 0.45, ms: 900, why: 'without the card clock: two settled submits over 0.9 s of wall time step the tier down (55 % under the 2 s Windows TDR); one over 2 s while loading' },
  submitGpu: { share: 0.25, ms: 500, hardMs: 1000, warnMs: 250, why: 'GPU time per submit on the card clock (timestamp queries): at most 0.5 s, a quarter of the 2 s TDR; two over it or one over 1 s step the tier down, one over 0.25 s is named' },
  submitWork: { ms: 50, hardMs: 500, frameMs: 8, maxCbs: 96, why: 'work in one submit, before it is sent: at most 50 ms (GPU-RESETS rule 1, a tenth of the 500 ms line). A producer piece over it is split (gpu-admit.js), an atomic one over 500 ms refused; the frame batch is cut into submits of at most 50 ms and 96 command buffers (submit-batch.js); 8 ms a frame for streaming producers' },
  loops: { max: 256, why: 'a loop whose end comes from data stops at 256 (every knob here is 64 or less): a huge or garbage count can never hang the card' },
  counts: { share: 1, why: 'a draw count never passes the list it draws from (exact: one more instance reads past the list)' },
  workgroups: { share: 1, max: 65535, why: 'a dispatch keeps to maxComputeWorkgroupsPerDimension (65535): one larger is refused or split' },
};

const S = (globalThis.__gpuSafe ??= { on: GPU_SAFE.on, headroom: HEADROOM, causes: {}, clamps: 0 });
S.on = GPU_SAFE.on; S.headroom = HEADROOM;

/** once per culprit: a console warning naming it, and a count in window.__gpuSafe.causes */
export function noteCause(culprit, msg) {
  const c = S.causes[culprit]; if (c) { c.n++; return; }
  S.causes[culprit] = { n: 1, first: Math.round(globalThis.performance?.now?.() ?? 0), msg };
  try { console.warn('[gpu-safe] ' + culprit + ': ' + msg); } catch { /* no console */ }
}

/** a count or indirect argument held to the capacity it addresses; NaN, negative and fractional counts become whole and in range */
export function capCount(n, cap, culprit = 'count') {
  const v = Number.isFinite(n) ? Math.floor(n) : 0, c = Math.max(0, Math.floor(cap));
  if (!GPU_SAFE.on) return v;
  if (v > c) { S.clamps++; noteCause(culprit, `asked ${v}, holds ${c}: clamped`); return c; }
  if (v < 0 || !Number.isFinite(n)) { S.clamps++; noteCause(culprit, `asked ${n}: set to 0`); return 0; }
  return v;
}

/** the largest single buffer to ask for, in bytes (Infinity when the limits are not known) */
export function safeBytes(device = null, share = HEADROOM.buffer.share, always = false) {
  const L = device?.limits; if (!L) return Infinity;
  const v = Math.min(L.maxBufferSize ?? Infinity, L.maxStorageBufferBindingSize ?? Infinity);
  if (!Number.isFinite(v)) return Infinity;
  return GPU_SAFE.on || always ? Math.floor(v * share) : v;
}

/** a runtime Loop's end (an int or uint node) held to a constant, in the node's own type: Loop({ start: int(0), end: loopEnd(U.n, 64), type: 'int' }) or Loop(loopEnd(U.n.toInt(), 8), ...) */
export const loopEnd = (end, max = HEADROOM.loops.max) => (GPU_SAFE.on && end?.isNode && typeof end.min === 'function' ? end.min(max) : end);

/** a data index (a uint node) held to len - 1 (len a JS number) */
export const safeIndex = (i, len) => (GPU_SAFE.on && i?.isNode && typeof i.min === 'function' ? i.min(Math.max(0, (len | 0) - 1)) : i);

/*
 * PAIRED KERNELS: two compute nodes that must run in turn (a cull's two parities: each zeroes the other's count). A runner that skips a kernel until its pipeline is ready (lens/nostall.js) runs
 * either only when both are ready, and never replays one late; one alone counts into a set nobody zeroes
 */
const PAIRS = (globalThis[Symbol.for('gpu.computePairs')] ??= new WeakMap());
export function pairCompute(a, b) { if (a && b) { PAIRS.set(a, b); PAIRS.set(b, a); } }
export const computePartner = (c) => (GPU_SAFE.on && c ? PAIRS.get(c) ?? null : null);

/* THE DRAW NET (CPU, every draw three makes): an InstancedMesh's count held to its instance buffer, an instanced geometry's instanceCount to its shortest instanced attribute, an indirect draw's
 * offset to its argument buffer (a draw past it is skipped). A few property reads a draw; an instanced geometry is re-checked only when its instanceCount changes. installBoundsNet(renderer) once */
export function installBoundsNet(renderer) {
  const be = renderer?.backend; if (!GPU_SAFE.on || !be?.draw || be.__boundsNet) return S;
  be.__boundsNet = true; const seen = new WeakMap(), d0 = be.draw.bind(be);
  be.draw = function (ro, info) {
    const o = ro?.object, g = ro?.geometry ?? o?.geometry;
    if (o?.isInstancedMesh && o.instanceMatrix && o.count > o.instanceMatrix.count) o.count = capCount(o.count, o.instanceMatrix.count, 'InstancedMesh ' + (o.name || o.uuid.slice(0, 8)));
    if (g) {
      const ia = g.indirect, iaB = ia?.array ? ia.count * ia.itemSize * (ia.array.BYTES_PER_ELEMENT ?? 4) : 0; if (ia?.array && (g.indirectOffset ?? 0) + 20 > iaB) { noteCause('indirect ' + (o?.name || g.name || '?'), `offset ${g.indirectOffset} past its ${iaB}-byte arguments: draw skipped`); return; }   /* the size from count, not the page array (meshlet-cache.js leanCulling leaves r187's args a 4-element array once on the card: every meshlet draw was skipped) */
      if (g.isInstancedBufferGeometry && Number.isFinite(g.instanceCount) && seen.get(g) !== g.instanceCount) {
        let cap = Infinity; for (const k in g.attributes) { const a = g.attributes[k]; if (a?.isInstancedBufferAttribute || a?.isInstancedInterleavedBuffer || a?.data?.isInstancedInterleavedBuffer) cap = Math.min(cap, a.count / Math.max(1, a.meshPerAttribute ?? a.data?.meshPerAttribute ?? 1)); }
        if (Number.isFinite(cap) && !g.indirect && g.instanceCount > cap) g.instanceCount = capCount(g.instanceCount, cap, 'instanceCount ' + (o?.name || g.name || '?'));
        seen.set(g, g.instanceCount);
      }
    }
    return d0(ro, info);
  };
  return S;
}

/** the Switches row's line: the headroom in words */
export const headroomLine = () => `${Math.round((1 - HEADROOM.buffer.share) * 100)} % under the buffer limit, ${Math.round((1 - HEADROOM.memory.share) * 100)} % of the card kept free, a submit at most ${HEADROOM.submitGpu.ms / 1000} s of GPU time (TDR 2 s), loops at most ${HEADROOM.loops.max}`;
