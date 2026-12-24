// field-tsl.js: the GPU side of the Field contract (field.js). One call turns a field ref into a TSL node whose LIVE params are uniforms,
// so a slider moving a number, an int or a vec3 changes a uniform's value and builds no new pipeline (proof A: 0 new pipelines on value changes).
// STRUCTURAL params (enum, bool) are constants baked into the node: changing one returns { rebuild: true } and the caller makes a new node.
//
//   const F = fieldNode({ field: 'field.noise.fractal@1', params: { frequency: 2 } }, { p: positionLocal })
//   F.node            the TSL node (feed it to a material's colorNode, a compute kernel, a mask)
//   F.set({ gain })   -> { rebuild: false } when only live params changed (the uniforms take the new values), { rebuild: true } otherwise
//   F.uniforms        { name: uniform node, or [ux, uy, uz] for a vec3 } for a panel to bind
//   F.params          the resolved values now
// The same node graph serves a material and a compute kernel: build it once per consumer with that consumer's p.
import * as T from 'three/tsl';
import { getField, resolveParams } from './field.js';

export function fieldNode(ref, ctx = {}) {
  const def = typeof ref === 'string' ? getField(ref) : ref?.tsl ? ref : getField(ref?.field);
  if (!def) throw new Error(`fieldNode: no field ${ref?.field ?? ref}`);
  let params = resolveParams(def, ref?.tsl ? {} : ref?.params ?? {});
  const uniforms = {}, nodes = {};
  for (const [k, s] of Object.entries(def.params)) {
    if (s.type === 'number') nodes[k] = uniforms[k] = T.uniform(params[k]);
    else if (s.type === 'int') nodes[k] = uniforms[k] = T.uniform(params[k], 'int');
    else if (s.type === 'vec3') { const u = params[k].map((v) => T.uniform(v)); uniforms[k] = u; nodes[k] = T.vec3(u[0], u[1], u[2]); }
    else nodes[k] = params[k];
  }
  const p = ctx.p ?? (def.space === 'world' ? T.positionWorld : def.space === 'uv' ? T.vec3(T.uv(), 0) : def.space === 'screen' ? T.vec3(T.screenUV, 0) : T.positionLocal);
  const node = def.tsl({ ...ctx, T, p, params: nodes });
  function set(next = {}) {
    const r = resolveParams(def, { ...params, ...next });
    for (const [k, s] of Object.entries(def.params)) if (!s.live && r[k] !== params[k]) { params = r; return { rebuild: true }; }
    for (const [k, s] of Object.entries(def.params)) {
      if (s.type === 'vec3') uniforms[k].forEach((u, i) => { u.value = r[k][i]; });
      else if (s.live) uniforms[k].value = r[k];
    }
    params = r; return { rebuild: false };
  }
  return { def, node, uniforms, set, get params() { return { ...params }; } };
}
