// land-limits.js: THE LAND PATH'S LIMIT GUARD. Pure JS. Every land allocation (the GPU bake's storage buffers and workgroup count, the CPU grids a stroke makes) is sized through here, against the device's own limits (device.limits, or the WebGPU defaults when none is known: 256 MB buffers, 128 MB storage bindings, 65535 workgroups), so a stroke of any width is quietly capped, never an overrun. limitsOf(device | limits | null) -> { maxBuffer, maxBinding, maxWorkgroups, maxTexture, budget } (bytes / counts; budget = what the land path may hold at once) bakeRes(want, L, { bytesPerCell, arrays }) -> the largest res (a multiple of 64, 64.. 1024) whose every array fits one binding, whose workgroups fit, whose total fits the budget capGrid(nx, nz, bytesPerCell, L, arrays) -> { nx, nz, k } the grid with its cells merged by k >= 1 (k = 1: unchanged) so it fits; the caller widens its cell size by k guardDevice(device, onError) -> one calm console line per distinct uncaptured GPU error on the land path (never thrown, never a crash)
export const DEFAULT_LIMITS = { maxBufferSize: 268435456, maxStorageBufferBindingSize: 134217728, maxComputeWorkgroupsPerDimension: 65535, maxTextureDimension2D: 8192 };
export const LAND_BUDGET_MB = 256;   /* what the land path may hold on the GPU at once, on any device: */
export const MAX_RES = 1024;
export const LAND_GRID_CELLS = 1500000;   /* the land raster of one landform: 5 float arrays, 30 MB at most */

/* the cell (metres) of a landform raster over `box`: the wanted one, or wider so the grid stays under LAND_GRID_CELLS (snapped up to a half metre) */
export function landGridCell(box, c, cap = LAND_GRID_CELLS) { const w = Math.max(1, box.x1 - box.x0), h = Math.max(1, box.z1 - box.z0); if ((w / c + 1) * (h / c + 1) <= cap) return c; return Math.ceil(Math.sqrt((w * h) / cap) * 2) / 2; }

export function limitsOf(src = null) {
  const l = src?.limits ?? src ?? {}, num = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d);
  const maxBuffer = num(l.maxBufferSize, DEFAULT_LIMITS.maxBufferSize), maxBinding = Math.min(maxBuffer, num(l.maxStorageBufferBindingSize, DEFAULT_LIMITS.maxStorageBufferBindingSize));
  return { maxBuffer, maxBinding, maxWorkgroups: num(l.maxComputeWorkgroupsPerDimension, DEFAULT_LIMITS.maxComputeWorkgroupsPerDimension), maxTexture: num(l.maxTextureDimension2D, DEFAULT_LIMITS.maxTextureDimension2D),
    budget: Math.min(LAND_BUDGET_MB * 1048576, Math.floor(maxBuffer * 0.9) * 4) };
}

/* res (cells per side) for a bake of `arrays` arrays of bytesPerCell each: a multiple of 64 (the erosion's workgroup size), at most `want` */
export function bakeRes(want, L = limitsOf(), { bytesPerCell = 16, arrays = 12, wgSize = 64 } = {}) {
  let r = Math.min(MAX_RES, Math.max(64, Math.round((+want || 256) / 64) * 64));
  const ok = (n) => n * n * bytesPerCell <= L.maxBinding * 0.9 && (n * n) / wgSize <= L.maxWorkgroups && n * n * bytesPerCell * arrays <= L.budget && n <= L.maxTexture;
  while (r > 64 && !ok(r)) r -= 64;
  return r;
}

/* a CPU grid of nx * nz cells of bytesPerCell * arrays bytes must stay under the budget: merge cells by k (the caller widens its cell by k and keeps nx, nz of the result) */
export function capGrid(nx, nz, bytesPerCell = 4, L = limitsOf(), arrays = 1, maxCells = 4e6) {
  const cells = Math.max(1, nx * nz), byMem = (cells * bytesPerCell * arrays) / (L.budget / 4), byCells = cells / maxCells, k = Math.max(1, Math.sqrt(Math.max(byMem, byCells)));
  if (k <= 1) return { nx, nz, k: 1 };
  return { nx: Math.max(2, Math.ceil((nx - 1) / k) + 1), nz: Math.max(2, Math.ceil((nz - 1) / k) + 1), k };
}

const SEEN = new Set();
/* the land path's uncaptured GPU errors, said once and calmly: the stroke stays, the bake is skipped (the CPU shape stands) */
export function guardDevice(device, onError = null) {
  if (!device || device.__landGuard) return device; device.__landGuard = true;
  try { device.addEventListener?.('uncapturederror', (e) => { const m = String(e?.error?.message ?? e).slice(0, 160); if (!SEEN.has(m)) { SEEN.add(m); console.warn('[land] the GPU refused part of a stroke; the land keeps its quick shape (' + m + ')'); } onError?.(m); }); } catch { /* no events */ }
  return device;
}
