// Small shared helpers for the weather layer: a seeded random generator, the node-type memo, and hash / noise nodes.
import { mulberry32Raw } from '../attrs/noise.js';
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function mulberry(seed) { let a = seed >>> 0; return mulberry32Raw(a); }
export function hash1(n) { let x = Math.imul((n | 0) ^ 0x9E3779B9, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }

// three r170's node builder re-asks every node for its type at each reference: a deep graph with shared sub-expressions takes exponential time to build. Memoise per builder (same patch as shaders-world.js / city materials). r187 memoises it itself (Node.getNodeType keeps the type in the builder's node data and asks generateNodeType once), so there the memo is skipped: it only cost a WeakMap per node. What r187 gets instead is the INPUT GUARD below.
const DONE = new WeakSet();
export function cacheNodeTypes(THREE) {
  if (DONE.has(THREE)) return; DONE.add(THREE);
  guardNodeInputs(THREE);
  if (THREE.Node?.prototype && Object.prototype.hasOwnProperty.call(THREE.Node.prototype, 'generateNodeType')) return;
  for (const C of Object.values(THREE)) {
    const p = typeof C === 'function' ? C.prototype : null; if (!p || !Object.prototype.hasOwnProperty.call(p, 'getNodeType') || !(p instanceof THREE.Node || p === THREE.Node.prototype)) continue;
    const orig = p.getNodeType; p.getNodeType = function (builder, output) { if (output !== undefined || builder === undefined) return orig.call(this, builder, output); const m = (this.__nt ??= new WeakMap()); let t = m.get(builder); if (t === undefined) { t = orig.call(this, builder); m.set(builder, t); } return t; };
  }
}

/*
 * THE INPUT GUARD: an operator or math node whose input is a plain value (JS arithmetic on a node gives a string such as
 * "1[object Object]"; a number slips in through a raw constructor) throws at build time and the whole material is dropped. Before the node's type is first asked, each input that is not a node becomes
 * one: a number or boolean its constant, a numeric string its number, an array of 2 to 4 numbers its vector, anything else 0 (the material still draws). Each repair is listed once on
 * globalThis.__lensNodeRepairs with where the node was made (THREE.Node.captureStackTrace on, e.g. ?nodetrace=1) and warned once, so the cause is found and fixed where it is.
 */
const REPAIRED = new Set(), GUARDED = new WeakSet();
export function guardNodeInputs(THREE) {
  const T = THREE?.TSL; if (!T?.float || GUARDED.has(THREE)) return; GUARDED.add(THREE);
  try { if (THREE.Node && /[?&]nodetrace=1\b/.test(globalThis.location?.search ?? '')) THREE.Node.captureStackTrace = true; } catch { /* no location */ }
  const asNode = (v) => {
    if (typeof v === 'number') return T.float(v); if (typeof v === 'boolean') return T.bool(v);
    if (typeof v === 'string') { const n = Number(v); return Number.isFinite(n) && v.trim() !== '' ? T.float(n) : null; }
    if (Array.isArray(v) && v.length >= 2 && v.length <= 4 && v.every((x) => typeof x === 'number')) return [null, null, T.vec2, T.vec3, T.vec4][v.length](...v);
    if (v && typeof v === 'object') { try { const o = T.nodeObject(v); if (o?.isNode) return o; } catch { /* not convertible */ } }
    return null;
  };
  const fix = (node, keys) => {
    for (const k of keys) { const v = node[k]; if (v == null || v.isNode) continue;
      const st = node.stackTrace?.stack, n = asNode(v), where = (Array.isArray(st) ? st.map((f) => (f.fn ? f.fn + ' ' : '') + f.file + ':' + f.line) : String(st ?? '').split('\n')).filter((l) => l && !/util\.js|three\./.test(l)).slice(0, 3).map((l) => String(l).trim().replace(/^at /, '').replace(/https?:\/\/[^/]+/, '')).join(' < ');   /* r187: stack is a list of { fn, file, line } */
      node[k] = n ?? T.float(0);
      const key = (node.op ?? node.method) + ':' + k + ':' + String(v).slice(0, 60) + ':' + where;
      if (!REPAIRED.has(key)) { REPAIRED.add(key); const rec = { op: node.op ?? node.method, input: k, value: String(v).slice(0, 60), type: typeof v, as: n ? 'converted' : 'zero', where }; (globalThis.__lensNodeRepairs ??= []).push(rec);
        if (REPAIRED.size <= 20) console.warn('lens: a ' + rec.op + ' node had a plain ' + rec.type + ' input (' + rec.value + '), ' + (n ? 'converted' : 'drawn as 0') + (where ? ' at ' + where : ' (?nodetrace=1 says where)')); }
    }
  };
  for (const [name, keys] of [['OperatorNode', ['aNode', 'bNode']], ['MathNode', ['aNode', 'bNode', 'cNode']]]) {
    const p = THREE[name]?.prototype; if (!p) continue;
    for (const m of ['generateNodeType', 'getNodeType', 'setup', 'generate']) { if (!Object.prototype.hasOwnProperty.call(p, m) || p[m].__lensGuard) continue; const orig = p[m];
      const g = function (...a) { fix(this, keys); return orig.apply(this, a); }; g.__lensGuard = true; p[m] = g; }
  }
}

/** Hash and noise nodes, written once as WGSL functions (setLayout) and shared by every material that calls them: a call is a few bytes of shader, not a copy of the hash.
 *  h12 wraps world coordinates at 1024 (exact in float32 anywhere); hid hashes an instance index without wrapping. */
const KITS = new WeakMap();
export function nodeKit(TSL) {
  if (KITS.has(TSL)) return KITS.get(TSL);
  const { float, vec2, vec3, fract, floor, dot, mix, sin, clamp: cl, Fn } = TSL;
  const h12 = Fn(([p]) => { const q = fract(p.div(1024)).mul(1024), p3 = fract(vec3(q.x, q.y, q.x).mul(0.1031)), d = dot(p3, p3.yzx.add(33.33)), r = p3.add(d); return fract(r.x.add(r.y).mul(r.z)); }).setLayout({ name: 'wxH12', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
  const hid = Fn(([id, k]) => { const p3 = fract(vec3(id, k.mul(7.31), id.add(k.mul(3.77))).mul(vec3(0.1031, 0.1030, 0.0973))), d = dot(p3, p3.yzx.add(33.33)), r = p3.add(d); return fract(r.x.add(r.y).mul(r.z)); }).setLayout({ name: 'wxHid', type: 'float', inputs: [{ name: 'id', type: 'float' }, { name: 'k', type: 'float' }] });
  const vn2 = Fn(([p]) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3)); return mix(mix(h12(i), h12(i.add(vec2(1, 0))), u.x), mix(h12(i.add(vec2(0, 1))), h12(i.add(vec2(1, 1))), u.x), u.y); }).setLayout({ name: 'wxVn2', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
  const fbm2 = Fn(([p]) => vn2(p).mul(0.6).add(vn2(p.mul(2.07).add(vec2(5.2, 1.3))).mul(0.4))).setLayout({ name: 'wxFbm2', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
  const sstep = (a, b, x) => { const t = cl(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); };
  const kit = { h12, hid: (id, k) => hid(id, float(k)), vn2, fbm2, sstep, sin }; KITS.set(TSL, kit); return kit;
}
