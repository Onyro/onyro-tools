// Deterministic WGSL for the recipe shaders, so the browser's shader cache (Dawn's in-memory object cache and Chrome's persistent GPU cache) can hit. three's WebGPU node builder leaks page-global state into the generated text, so two fields with exactly the same structure produced different shader text: 1. every storage binding is named after a GLOBAL counter (NodeBuffer_3481, NodeBuffer_3481Struct): the id of the StorageBufferNode, which shifts with every node any code has created; 2. Every field then paid the full driver compile again (13 to 37 s each in headless Chrome, page frozen) and a returning visitor never hit the disk cache. installShaderCache(renderer, THREE) idempotent; call after renderer.init(). createPool/createField call it for you. With THREE it also calls speedUpNodeBuilder. speedUpNodeBuilder(THREE) memoises three's type inference while it generates WGSL (see below), idempotent, safe to call early The other half of a field's cost was three's node builder itself, not the driver: building one recipe solver kernel took 0.9 s of main-thread JS. NodeBuilder asks every node for its type again for every use, and a TSL graph is a DAG whose shared sub-expressions are reached once per use, so the number of asks grows with the number of PATHS, not nodes. Memoising getNodeType per (builder, node) once the setup stage is over (types cannot change after it) and the string type helpers per type string makes the same graphs build in a fraction of the time with byte-identical WGSL. shaderCacheStats(renderer) { modules, hits, kb, kbSaved }: shader modules requested, how many had text identical to an earlier one
import { threeCompat } from './three-compat.js';
const KEY = Symbol.for('recipes.shadercache');
const NL = String.fromCharCode(10);

/*
 * a codes block that starts with a blank line gave an empty first part and the sort gave up, so two land programs differed only in
 * function order: two 576 KB modules and two ~20 s D3D12 compiles for one shader. Blank parts are dropped (blank lines only)
 */
const sortCodes = (code) => {
  const a = code.indexOf('// codes' + NL); if (a < 0) return code;
  const m = /\n@(compute|vertex|fragment)/.exec(code.slice(a)), b = m ? a + m.index : code.length;
  const head = code.slice(0, a + 9), body = code.slice(a + 9, b), tail = code.slice(b), parts = body.split(/\n(?=fn \w)/).filter((p) => p.trim()).map((p) => p.replace(/\s+$/, '') + NL), key = (p) => /^\s*fn (\w+)/.exec(p)?.[1] ?? '';
  if (parts.length < 2 || parts.some((p) => !key(p))) return code;
  parts.sort((x, y) => (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0)); return head + parts.join(NL) + tail;
};
/* workgroup arrays are named by node id too (WorkgroupArray_447833), so two copies of one kernel differed only there; numbered in order of appearance like the buffers */
export const normalizeWGSL = (code) => { const n = {}, map = new Map(); return sortCodes(code.replace(/(NodeBuffer|WorkgroupArray)_(\d+)/g, (_, w, id) => { const q = w + id; let k = map.get(q); if (k === undefined) { k = n[w] = (n[w] ?? -1) + 1; map.set(q, k); } return w + '_' + k; })); };

const MEMO = Symbol.for('recipes.nodetypes');
export function speedUpNodeBuilder(THREE) {
  threeCompat(THREE);
  const Node = THREE?.Node, NB = THREE?.NodeBuilder; if (!Node || Node[MEMO]) return false; Node[MEMO] = true;
  const caches = new WeakMap(), own = Object.prototype.hasOwnProperty;       // builder -> Map(node -> type)
  const wrap = (proto) => {
    const orig = proto.getNodeType; if (typeof orig !== 'function' || orig.__memo) return;
    const f = function (builder, output) {
      const st = builder?.buildStage; if (output !== undefined || (st !== 'generate' && st !== 'analyze')) return orig.call(this, builder, output);
      let m = caches.get(builder); if (!m) caches.set(builder, m = new Map());
      let t = m.get(this); if (t === undefined) { t = orig.call(this, builder, output); m.set(this, t); } return t;
    };
    f.__memo = true; proto.getNodeType = f;
  };
  for (const k of Object.keys(THREE)) { const C = THREE[k]; if (typeof C === 'function' && C.prototype && (C === Node || C.prototype instanceof Node) && own.call(C.prototype, 'getNodeType')) wrap(C.prototype); }
  if (NB) for (const name of ['getTypeLength', 'isMatrix', 'isVector', 'getComponentType', 'getVectorType', 'getElementType', 'getTypeFromLength']) {   // pure functions of strings: no regex twice
    const orig = NB.prototype[name]; if (typeof orig !== 'function') continue; const memo = new Map();
    NB.prototype[name] = function (a, b) { const key = b === undefined ? a : a + '|' + b; let v = memo.get(key); if (v === undefined) { v = orig.call(this, a, b); memo.set(key, v); } return v; };
  }
  return true;
}

export function installShaderCache(renderer, THREE) {
  if (THREE) speedUpNodeBuilder(THREE);
  const dev = renderer?.backend?.device; if (!dev || dev[KEY]) return dev?.[KEY] ?? null;
  const orig = dev.createShaderModule.bind(dev), seen = new Set(), st = { modules: 0, hits: 0, kb: 0, kbSaved: 0 };
  dev.createShaderModule = (desc) => {
    if (desc && typeof desc.code === 'string') { const code = normalizeWGSL(desc.code); desc = { ...desc, code }; st.modules++; st.kb += code.length / 1024; if (globalThis.RECIPE_SHADER_LOG) { let h = 2166136261; for (let i = 0; i < code.length; i++) { h ^= code.charCodeAt(i); h = Math.imul(h, 16777619); } (st.log ??= []).push((h >>> 0).toString(16)); } if (seen.has(code)) { st.hits++; st.kbSaved += code.length / 1024; } else seen.add(code); }
    return orig(desc);
  };
  dev[KEY] = st; return st;
}
export const shaderCacheStats = (renderer) => renderer?.backend?.device?.[KEY] ?? null;
