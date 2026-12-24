// bake-cols.js: rows of flat records as columns for the scene bake (sdk/src/lens/scene-bake.js), with no imports, so a worker can use it (carpet-layers.js bakePlan / planFromBake).
/*
 * ROWS AS COLUMNS: an array of flat records becomes one typed array per numeric field (Float64: the very numbers) and, per
 * string field, a small table and Uint16 indexes; a field that is neither (or mixed) stays a JSON list. colsToRows gives the same records back (field order and values; a missing field stays missing)
 */
export function rowsToCols(rows, opts = {}) { const it = rowsToColsSteps(rows, opts); let r; do r = it.next(); while (!r.done); return r.value; }
/*
 * the same columns in steps (a yield per field and every 262,144 rows while the fields are gathered);
 * await rowsToColsAsync(rows, opts, breathe) gives the page its frames between them
 */
export async function rowsToColsAsync(rows, opts = {}, breathe = null) { const it = rowsToColsSteps(rows, opts); let r; for (;;) { r = it.next(); if (r.done) return r.value; if (breathe) await breathe(); } }
export function* rowsToColsSteps(rows, opts = {}) {
  /* the fields by a set, not a list searched per key of every row (the valley's plan bake: 0.9 s of 1.3 s); the same order (first seen) */
  const n = rows.length, fields = [], seen = new Set(), compact = !!opts.compact; let q = 0; for (const r of rows) { if ((++q & 262143) === 0) yield q; for (const k in r) { if (Object.prototype.hasOwnProperty.call(r, k) && !seen.has(k)) { seen.add(k); fields.push(k); } } }
  const cols = {};
  for (const f of fields) {
    yield f;
    let num = true, str = true, has = true; for (const r of rows) { const v = r[f]; if (v === undefined) { has = false; num = false; str = false; break; } if (typeof v !== 'number') num = false; if (typeof v !== 'string') str = false; }
    if (num) { cols[f] = { t: 'n', a: compact ? numberColumn(rows, f) : Float64Array.from(rows, (r) => r[f]) }; }
    else if (str) { const tab = [], ix = new Map(), a = new Uint16Array(n); for (let i = 0; i < n; i++) { const v = rows[i][f]; let j = ix.get(v); if (j === undefined) { j = tab.length; tab.push(v); ix.set(v, j); } a[i] = j; } if (tab.length > 65535) cols[f] = { t: 'j', a: rows.map((r) => r[f]) }; else cols[f] = { t: 's', tab, a }; }
    else cols[f] = { t: 'j', a: rows.map((r) => (has || f in r ? r[f] : undefined)), has: rows.map((r) => (f in r ? 1 : 0)) };
  }
  return { $rows: n, fields, cols };
}
/*
 * THE SMALLEST COLUMN THAT HOLDS THE NUMBERS. Whole numbers go in Uint8 (0..255), Uint16,
 * Int16, Uint32 or Int32, exactly; any other column in Float32 when every value comes back within 0.5 mm (a metre-sized number under 4096 m: positions, heights, radii, shade, yaw), else it stays Float64.
 * colsToRows reads any of them (a column is a typed array whatever its type).
 */
export function numberColumn(rows, f) {
  const n = rows.length; let int = true, lo = Infinity, hi = -Infinity, f4 = true;
  for (let i = 0; i < n; i++) { const v = rows[i][f]; if (!Number.isFinite(v)) { int = false; f4 = false; break; } if (v < lo) lo = v; if (v > hi) hi = v; if (int && !Number.isInteger(v)) int = false; if (f4 && Math.abs(Math.fround(v) - v) > 5e-4) f4 = false; }
  const T = n && int ? (lo >= 0 && hi <= 255 ? Uint8Array : lo >= 0 && hi <= 65535 ? Uint16Array : lo >= -32768 && hi <= 32767 ? Int16Array : lo >= 0 && hi <= 4294967295 ? Uint32Array : lo >= -2147483648 && hi <= 2147483647 ? Int32Array : null) : null;
  const A = T ?? (n && f4 ? Float32Array : Float64Array), a = new A(n); for (let i = 0; i < n; i++) a[i] = rows[i][f]; return a;
}
/* colsToRows in slices, breathe() awaited every 2048 rows (speed/scheduler.js loadSched.breathe); the very same records */
export async function colsToRowsAsync(c, breathe = null) {
  if (!c || typeof c.$rows !== 'number') return c; const out = new Array(c.$rows), F = c.fields.map((f) => [f, c.cols[f]]);
  for (let i = 0; i < c.$rows; i++) { const r = {}; for (const [f, C] of F) { if (C.t === 'n') r[f] = C.a[i]; else if (C.t === 's') r[f] = C.tab[C.a[i]]; else if (!C.has || C.has[i]) r[f] = C.a[i]; } out[i] = r; if (breathe && (i & 2047) === 2047) await breathe(); }
  return out;
}
/** the typed arrays of a columns record, for a worker's transfer list */
export const colsBuffers = (c) => (c?.cols ? Object.values(c.cols).map((C) => C.a).filter((a) => ArrayBuffer.isView(a)).map((a) => a.buffer) : []);
export function colsToRows(c) {
  if (!c || typeof c.$rows !== 'number') return c; const out = new Array(c.$rows);
  for (let i = 0; i < c.$rows; i++) { const r = {}; for (const f of c.fields) { const C = c.cols[f]; if (C.t === 'n') r[f] = C.a[i]; else if (C.t === 's') r[f] = C.tab[C.a[i]]; else if (!C.has || C.has[i]) r[f] = C.a[i]; } out[i] = r; }
  return out;
}
