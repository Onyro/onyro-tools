/* a plan record is cloned as plain data. A scene's params can carry a function (a callback, a bound method) and structuredClone throws on it, so functions and non-plain objects are dropped from the copy and the knobs rebound by the caller (S.plan.k = S.k) */
export function cloneData(v, seen = new WeakMap()) {
  if (typeof v === 'function' || typeof v === 'symbol') return undefined;
  if (v === null || typeof v !== 'object') return v;
  if (seen.has(v)) return seen.get(v);
  if (ArrayBuffer.isView(v)) return v.slice();
  if (v instanceof Map) { const m = new Map(); seen.set(v, m); for (const [a, b] of v) m.set(cloneData(a, seen), cloneData(b, seen)); return m; }
  if (v instanceof Set) { const m = new Set(); seen.set(v, m); for (const a of v) m.add(cloneData(a, seen)); return m; }
  if (Array.isArray(v)) { const a = []; seen.set(v, a); for (let i = 0; i < v.length; i++) { const x = cloneData(v[i], seen); a.push(x === undefined ? null : x); } return a; }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return undefined;
  const o = {}; seen.set(v, o); for (const key of Object.keys(v)) { const x = cloneData(v[key], seen); if (x !== undefined) o[key] = x; } return o;
}
