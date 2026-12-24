// Noises and attributes, both ways. In: a layer reads an attribute as its mask or input ('@attr.wet'): compileStack's o.attr(name) returns the node (a varying the vertex stage read from the store). Out: The stack can read other attributes (the touch loop's 'trail'), so a derived attribute (wet = a damp pattern, or where a hand passed) stays one small kernel. const W = attributeWriter(env, store, stack, { pos: (i) => vec3 node, inputs }) W.run() (once, or when its inputs change); W.set(path, v) as compileStack; W.kernel The store must hold the row of what it writes (createAttributes rows: 'state' for wet, damage, stage, lens). Fragment-stage things (a bump, screen derivatives) do not exist here.
import { ATTRS } from '../recipes/attributes.js';
import { compileStack } from './stack.js';

export function attributeWriter(env, store, stack, o = {}) {
  const { TSL } = env, { Fn, If, instanceIndex, uint, vec3, vec4, float } = TSL;
  let S = null;
  const read = (i) => (name) => { const a = ATTRS[name]; if (!a) return float(0); if (store.slot[a.row] == null) return Array.isArray(a.def) ? vec3(...a.def) : float(a.def); const r = store.row(a.row, i, true); return a.at === 'xyzw' ? r : r[a.at]; };
  const kernel = Fn(() => {
    If(instanceIndex.lessThan(uint(store.count)), () => {
      const i = instanceIndex;
      // compiled ONCE: three may run this body more than once while it builds the kernel, and a second compile's uniforms (what S.set changes) would not be the shader's
      S ??= compileStack(env, stack, { p: vec3(o.pos ? o.pos(i) : store.centre(i, true)), n: vec3(0, 1, 0), attr: read(i), inputs: o.inputs });
      const rows = new Map();
      for (const [name, v] of Object.entries(S.attrs)) {
        const a = ATTRS[name]; if (!a) throw new Error('shading: no attribute named ' + name + ' (docs/ATTRIBUTES.md)'); if (store.slot[a.row] == null) throw new Error('shading: the store ' + store.name + ' has no ' + a.row + ' row for ' + name);
        let r = rows.get(a.row); if (!r) { r = { node: store.row(a.row, i, true), set: {} }; r.cur = vec4(r.node).toVar(); rows.set(a.row, r); }
        [...a.at].forEach((c, k) => { r.set[c] = a.at.length === 1 ? v : v[('xyzw')[k]]; });
      }
      for (const r of rows.values()) r.node.assign(vec4(...['x', 'y', 'z', 'w'].map((c) => r.set[c] ?? r.cur[c])));
    });
  })().compute(store.count);
  return { kernel, get stack() { return S; }, run() { env.renderer.compute(kernel); }, set: (path, v) => S?.set(path, v), get: (path) => S?.get(path) };
}
