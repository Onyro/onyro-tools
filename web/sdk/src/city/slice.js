// slice.js. A cooperative slicer for long synchronous builders: makeSlicer(on, ms) -> async () => void that hands the thread back (a macrotask) when ms have passed since the last time, and mapSlice(list, slc, fn) = list.map(fn) with a slc() before each item. Off (on = false) it does nothing, so a node test or a film render runs straight through, exactly as before. globalThis.__sliceDebug = {} turns on a log of every stretch over 150 ms between two calls with its caller (__sliceDebug.log), for finding what is still one long task.
export function makeSlicer(on, ms = 8) {
  const now = () => (globalThis.performance ?? Date).now(); let last = now();
  return async () => {
    if (globalThis.__sliceDebug && on) { const g = now() - last; if (g > 150) (globalThis.__sliceDebug.log ??= []).push([Math.round(g), (new Error().stack.split('\n')[2] ?? '').trim().slice(0, 110)]); }
    if (!on || now() - last < ms) return;
    await new Promise((r) => (typeof setImmediate === 'function' && typeof document === 'undefined' ? setImmediate(r) : setTimeout(r, 0))); last = now();
  };
}
export async function mapSlice(list, slc, fn) { const out = []; for (let i = 0; i < list.length; i++) { await slc(); out.push(fn(list[i], i)); } return out; }
