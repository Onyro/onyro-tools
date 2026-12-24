// wrap.js: a Loom graph as ONE Field of the contract. To everyone else it is loom.<name>@N: an id, a version, a migrate chain, a declared space, C18 attribute names and live params, like any field in../field.js. defineLoomField({ name, version, graph, params, domain, space, reads, writes, words, range, migrate }) graph a Loom Field (field.js) or its gl-field@1 JSON; every live Param in it must be named in `params` (the schema with ranges), and no other params the contract's schema; a param named like a graph Param drives it: number / int / vec3 are uniforms on the GPU (no new pipeline), as everywhere The JS twin sets the graph's Params from the resolved values and runs compileCPU; the TSL twin runs emitTSL with fieldNode's uniforms in place of the Params. ctx may carry normal, uv, time and attr (the binding) besides p; without them normal is (0, 1, 0), uv (0, 0), time 0, attributes 0.
import { defineField, registerField } from '../field.js';
import { Field, compileCPU, makeCtx, deserialize, collectParams, serialize } from './field.js';
import { emitTSL } from './emit.js';

const TYPE = { float: 'scalar', vec2: 'vec2', vec3: 'vec3', vec4: 'vec4' };

export function defineLoomField(o) {
  const graph = o.graph instanceof Field ? o.graph : deserialize(o.graph);
  const id = `loom.${o.name}@${o.version ?? 1}`, prm = collectParams(graph), byName = new Map(prm.map((p) => [p.name, p]));
  for (const p of prm) if (!o.params?.[p.name]) throw new Error(`${id}: the graph's Param "${p.name}" has no entry in params`);
  const cpu = compileCPU(graph);
  const setAll = (P) => { for (const [k, v] of Object.entries(P)) { const q = byName.get(k); if (q && q.value !== v) q.value = Array.isArray(v) ? [...v] : v; } };
  const def = registerField(defineField({
    id, version: o.version ?? 1, domain: o.domain ?? 'volume', space: o.space ?? 'object', type: TYPE[graph.type], range: o.range, reads: o.reads ?? ['P'], writes: o.writes, words: o.words ?? '',
    params: o.params ?? {}, migrate: o.migrate, kind: 'loom',
    js: ({ p, params: P, n, uv, t, attrs }) => { setAll(P); return cpu(makeCtx(p, { n, uv, t, attrs })); },
    tsl: ({ T, p, params: P, normal, uv, time, attr }) => {
      const binding = {
        position: T.vec3(p), normal: normal ?? T.vec3(0, 1, 0), uv: uv ?? T.vec2(0, 0), time: time ?? T.float(0), attr: attr ?? (() => T.float(0)),
        param: (q, as) => { const node = P[q.name]; if (node === undefined || typeof node !== 'object') return null; return as === 'int' ? T.int(node) : o.params[q.name].type === 'int' ? T.float(node) : node; },
      };
      return emitTSL(T, graph, binding);
    },
  }));
  return Object.assign(Object.create(null), { def, graph, json: () => serialize(graph) });
}
