// locked.js: One source the engines import directly, so the lock is known before any engine module runs and nothing (the address, a kept browser setting) can turn a locked switch off. web/app/switches.js re-exports it for the Switches page. A locked key's value is final; other keys read address, then the kept setting.
export const LOCKED_ON = Object.freeze({ wholewoods: '1', carpetmeshlets: '1' });
/** a speed switch's value: locked first, else the address, else the kept browser setting (gl.speed.<k>), else null */
export function speedQ(k) {
  if (k in LOCKED_ON) return LOCKED_ON[k];
  try { return new URLSearchParams(globalThis.location?.search ?? '').get(k) ?? globalThis.localStorage?.getItem('gl.speed.' + k) ?? null; } catch { return null; }
}
try { globalThis.__lockedOn = LOCKED_ON; } catch { /* no global */ }
