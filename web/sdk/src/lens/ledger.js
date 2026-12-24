// ledger.js: THE BUILD LEDGER: one record per value a build decides, who set it and why, so one owner per value is checkable and a build can fail when two stages fight over it. Every stage that decides a shared value (the camera, the metre, the land, the sun, the subjects) writes it here, and reads it back from here, never from its own copy. Pure JS, no files; the ledger lives on the scene: scene.recipes.ledger = [{ key, value, by, why, was, at }]. The last entry per key is the truth. set(scene, key, value, by, why) -> value write (a key written again needs a why, else the entry carries fault: 'written again without a why') get(scene, key, fallback) -> the value the last entry's value, or fallback entry(scene, key) -> the last { key, value, by, why, was, at } or null; history(scene, key) -> every entry of the key, oldest first lock(scene, key, by) -> after this, a set by anyone but `by` is a fault ('written after its owner locked it'); the owner's own later set still needs a why faults(scene) -> [{ key, by, fault, at }] every entry with a fault keys(scene) -> the keys written, in order of first write; snapshot(scene) -> { key: value } the truth per key diff(a, b, { only }) -> [{ key, a, b }] keys whose truth differs between two ledgers (Try it first against the real route) Keys are dotted names (camera.eye, camera.pitch, camera.fov, camera.horizon, metre.scale, metre.from, land.kind, sun.elevation,...); values are plain JSON (numbers rounded by the writer).
export const LEDGER = { format: 'build-ledger/1', faultTwice: 'written again without a why', faultLocked: 'written after its owner locked it' };

const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
/** the scene's ledger (made on first use) */
export function ledgerOf(scene) { const R = (scene.recipes ??= {}); if (!Array.isArray(R.ledger)) R.ledger = []; return R.ledger; }
const lastOf = (L, key) => { for (let i = L.length - 1; i >= 0; i--) if (L[i].key === key) return L[i]; return null; };
const locks = (L) => { const m = new Map(); for (const e of L) if (e.lock) m.set(e.key, e.lock); return m; };

export function set(scene, key, value, by, why = null) {
  const L = ledgerOf(scene), prev = lastOf(L, key), owner = locks(L).get(key), e = { key, value: copy(value), by: String(by ?? 'unknown'), ...(why ? { why: String(why) } : {}), at: L.length };
  if (prev) e.was = copy(prev.value);
  if (owner && owner !== e.by) e.fault = LEDGER.faultLocked;
  else if (prev && !why && JSON.stringify(prev.value) !== JSON.stringify(e.value)) e.fault = LEDGER.faultTwice;
  L.push(e); return value;
}
export function get(scene, key, fallback = undefined) { const e = lastOf(scene?.recipes?.ledger ?? [], key); return e ? copy(e.value) : fallback; }
export function entry(scene, key) { const e = lastOf(scene?.recipes?.ledger ?? [], key); return e ? copy(e) : null; }
export function history(scene, key) { return (scene?.recipes?.ledger ?? []).filter((e) => e.key === key).map(copy); }
export function lock(scene, key, by) { const L = ledgerOf(scene), prev = lastOf(L, key); L.push({ key, value: copy(prev?.value), by: String(by), lock: String(by), why: 'locked by its owner', at: L.length }); }
export function faults(scene) { return (scene?.recipes?.ledger ?? []).filter((e) => e.fault).map((e) => ({ key: e.key, by: e.by, fault: e.fault, at: e.at })); }
export function keys(scene) { const seen = []; for (const e of scene?.recipes?.ledger ?? []) if (!seen.includes(e.key)) seen.push(e.key); return seen; }
export function snapshot(scene) { const o = {}; for (const k of keys(scene)) o[k] = get(scene, k); return o; }
export function diff(a, b, { only = null } = {}) {
  const A = snapshot(a), B = snapshot(b), out = [];
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { if (only && !only.some((p) => k === p || k.startsWith(p + '.'))) continue; if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) out.push({ key: k, a: A[k], b: B[k] }); }
  return out;
}
