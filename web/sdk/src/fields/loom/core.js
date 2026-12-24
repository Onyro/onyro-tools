// core.js: Loom's shared pieces. Loom is our field graph engine under the Field contract (../field.js); Plain JS, no three.js. Param a live, animatable value: a GPU back-end maps it to a uniform, so changing.value never recompiles pv(x, d) a number or a Param's value LayerRef a cached 2D raster (heightfield, mask, simulation state) that fields can sample; the cached ops that fill it come later (reconcile step 6) typeOfValue 'float' | 'vec2' | 'vec3' | 'vec4' from a value
let nextParamId = 1;
export class Param {
  constructor(name, value) { this.id = nextParamId++; this.name = name; this._value = value; this.listeners = new Set(); }
  get value() { return this._value; }
  set value(v) { this._value = v; for (const l of this.listeners) l(v); }
  get type() { return typeOfValue(this._value); }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}
export const pv = (x, fallback = 0) => (x === undefined ? fallback : typeof x === 'number' ? x : x.value);

export class LayerRef {
  /** extent: the world rectangle [x0, z0, x1, z1] covered by the node-centred grid; cpu: a row-major Float32Array mirror or null; gpu: an adapter's handle */
  constructor(id, width, height, extent) { this.id = id; this.width = width; this.height = height; this.extent = extent; this.cpu = null; this.gpu = null; this.version = 0; }
}
export function typeOfValue(v) { return typeof v === 'number' ? 'float' : ['float', 'float', 'vec2', 'vec3', 'vec4'][v.length]; }
