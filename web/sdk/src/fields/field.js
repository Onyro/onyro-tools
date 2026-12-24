// field.js: THE FIELD CONTRACT. A Field is a value at a point: plain data plus two functions, no runtime graph. One definition serves the material and compute (tsl) and the planner and checks (js). defineField({ id, version, domain, space, type, params, tsl(ctx), js(ctx), migrate?(old), reads?, writes?, range?, words? }) a frozen definition id 'field.<family>.<name>@<version>' (or 'loom.<name>@<version>' for a Loom graph, loom/), stable and never reused: a schema change bumps the version, the old id stays registered domain 'surface' | 'image' | 'volume' | 'instance' what it is evaluated over space 'object' | 'world' | 'uv' | 'screen' | 'surface' the space of the coordinate it reads (ctx.p); the caller transforms into it type 'scalar' | 'vec2' | 'vec3' | 'vec4' | 'color' | 'label' the value it gives; range [lo, hi] for a scalar (default [0, 1]) params { name: { type: 'number' | 'int' | 'vec3' | 'enum' | 'bool', default, min?, max?, options? (enum), words? } } number, int and vec3 are LIVE (uniforms on the GPU: a new value is no new pipeline); enum and bool are STRUCTURAL (a new value builds a new shader) tsl(ctx) ctx = { T: the three/tsl module, p: the coordinate node in `space`, params: { name: node or constant } } -> a node of `type` js(ctx) ctx = { p: [x, y, z], params: resolved plain values } -> the same value as the node, within 1e-4 (proof A) migrate(old) params of version - 1 -> params of this version (the chain runs from any old version to the latest) reads / writes attribute names, canonical by sdk/src/attrs/registry.js; aliases resolve to the canonical name, an unknown name throws. Block identity (the id) is separate from attribute names: a field never names itself after an attribute. registerField(def) add to the registry (the same id twice must be the same definition, never a different one) getField(id) exact 'field.a.b@2', or 'field.a.b' for the latest version; null when absent listFields(), fieldVersions(base), latestId(base) resolveParams(def, p) defaults filled, numbers clamped to their range, enums checked; unknown names dropped migrateRef(ref) { field: 'field.a.b@1', params } -> the latest version's ref, params carried through each migrate describeField(def) the definition as plain JSON (no functions), for menus, the planner and saved scenes evalField(ref, p) the JS twin at a point: ref is { field, params } or a definition The GPU side (uniform wrapping, one node per ref) is field-tsl.js, so this file loads without three.js.
import { resolveAttr } from '../attrs/registry.js';

export const DOMAINS = ['surface', 'image', 'volume', 'instance'];
export const SPACES = ['object', 'world', 'uv', 'screen', 'surface'];
export const TYPES = ['scalar', 'vec2', 'vec3', 'vec4', 'color', 'label'];
export const NAMESPACES = ['field', 'loom'];
export const PARAM_TYPES = ['number', 'int', 'vec3', 'enum', 'bool'];
export const LIVE_PARAM_TYPES = ['number', 'int', 'vec3'];
const ID_RE = /^(field|loom)(\.[a-z][a-z0-9-]*)+@([1-9][0-9]*)$/;

/** 'field.noise.fractal@1' -> { base: 'field.noise.fractal', version: 1 }; null when not a field id */
export function parseFieldId(id) {
  const m = ID_RE.exec(String(id ?? '')); if (!m) return null;
  return { base: id.slice(0, id.lastIndexOf('@')), version: Number(m[3]), ns: m[1] };
}

const fail = (id, msg) => { throw new Error(`field ${id ?? '?'}: ${msg}`); };
function checkParam(id, name, s) {
  if (!PARAM_TYPES.includes(s.type)) fail(id, `param ${name} has type ${s.type} (${PARAM_TYPES.join(', ')})`);
  if (s.default === undefined) fail(id, `param ${name} has no default`);
  if (s.type === 'enum' && !(Array.isArray(s.options) && s.options.includes(s.default))) fail(id, `param ${name}: the default must be one of its options`);
  if (s.type === 'vec3' && !(Array.isArray(s.default) && s.default.length === 3)) fail(id, `param ${name}: a vec3 default is [x, y, z]`);
  if ((s.type === 'number' || s.type === 'int') && !(Number.isFinite(s.min) && Number.isFinite(s.max) && s.min <= s.default && s.default <= s.max)) fail(id, `param ${name}: a number needs min <= default <= max`);
  return Object.freeze({ ...s, live: LIVE_PARAM_TYPES.includes(s.type), ...(s.default && typeof s.default === 'object' ? { default: Object.freeze([...s.default]) } : {}) });
}
const canonAttrs = (id, list) => Object.freeze((list ?? []).map((n) => resolveAttr(n) ?? fail(id, `attribute "${n}" is not in sdk/src/attrs/registry.js (C18)`)));

/** a frozen field definition; throws on anything outside the contract */
export function defineField(spec) {
  const id = spec?.id, pid = parseFieldId(id);
  if (!pid) fail(id, `the id must look like field.family.name@1 or loom.name@1`);
  if (spec.version !== pid.version) fail(id, `version ${spec.version} does not match the id`);
  if (!DOMAINS.includes(spec.domain)) fail(id, `domain ${spec.domain} (${DOMAINS.join(', ')})`);
  if (!SPACES.includes(spec.space)) fail(id, `space ${spec.space} (${SPACES.join(', ')})`);
  if (!TYPES.includes(spec.type)) fail(id, `type ${spec.type} (${TYPES.join(', ')})`);
  if (typeof spec.tsl !== 'function' || typeof spec.js !== 'function') fail(id, 'needs both tsl(ctx) and js(ctx)');
  if (pid.version > 1 && typeof spec.migrate !== 'function') fail(id, 'a version above 1 needs migrate(old)');
  const params = {}; for (const [k, s] of Object.entries(spec.params ?? {})) params[k] = checkParam(id, k, s);
  return Object.freeze({
    id, base: pid.base, version: pid.version, domain: spec.domain, space: spec.space, type: spec.type,
    range: Object.freeze(spec.range ?? (spec.type === 'scalar' ? [0, 1] : null) ?? []), words: spec.words ?? '',
    params: Object.freeze(params), reads: canonAttrs(id, spec.reads), writes: canonAttrs(id, spec.writes),
    tsl: spec.tsl, js: spec.js, migrate: spec.migrate ?? null, kind: spec.kind ?? (pid.ns === 'loom' ? 'loom' : pid.base.split('.')[1]),
  });
}

// ------------------------------------------------------------------------------------------------ the registry
const REG = new Map();
export function registerField(def) {
  if (!def || !parseFieldId(def.id) || !Object.isFrozen(def)) throw new Error('registerField: pass a defineField() result');
  const had = REG.get(def.id);
  if (had && had !== def && JSON.stringify(describeField(had)) !== JSON.stringify(describeField(def))) throw new Error(`field ${def.id}: that id is taken by a different definition; bump the version`);
  if (!had) REG.set(def.id, def);
  return REG.get(def.id);
}
export const fieldVersions = (base) => [...REG.values()].filter((d) => d.base === base).map((d) => d.version).sort((a, b) => a - b);
export const latestId = (base) => { const v = fieldVersions(base); return v.length ? `${base}@${v[v.length - 1]}` : null; };
export function getField(id) {
  if (REG.has(id)) return REG.get(id);
  if (typeof id === 'string' && !id.includes('@')) { const l = latestId(id); return l ? REG.get(l) : null; }
  return null;
}
export const listFields = () => [...REG.keys()].sort();
const asDef = (x) => (typeof x === 'string' ? getField(x) : x?.id && x.tsl ? x : getField(x?.field)) ?? (() => { throw new Error(`no field ${typeof x === 'string' ? x : x?.field ?? x?.id}`); })();

// ------------------------------------------------------------------------------------------------ params, migration, description
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function resolveParams(defOrId, p = {}) {
  const def = asDef(defOrId), out = {};
  for (const [k, s] of Object.entries(def.params)) {
    const v = p[k];
    if (s.type === 'number') out[k] = Number.isFinite(v) ? clamp(v, s.min, s.max) : s.default;
    else if (s.type === 'int') out[k] = Number.isFinite(v) ? clamp(Math.round(v), s.min, s.max) : s.default;
    else if (s.type === 'vec3') out[k] = Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? [...v] : [...s.default];
    else if (s.type === 'enum') out[k] = s.options.includes(v) ? v : s.default;
    else out[k] = typeof v === 'boolean' ? v : s.default;
  }
  return out;
}
/** carry a saved { field, params } to the latest version of its base, through each version's migrate */
export function migrateRef(ref) {
  const pid = parseFieldId(ref?.field); if (!pid) throw new Error(`migrateRef: ${ref?.field} is not a field id`);
  const vs = fieldVersions(pid.base); if (!vs.length) throw new Error(`migrateRef: no field ${pid.base}`);
  let params = { ...(ref.params ?? {}) }, v = pid.version;
  for (const next of vs.filter((x) => x > pid.version)) {
    if (next !== v + 1) throw new Error(`migrateRef: ${pid.base}@${v + 1} is missing between @${v} and @${next}`);
    params = getField(`${pid.base}@${next}`).migrate(params); v = next;
  }
  const id = `${pid.base}@${v}`;
  return { field: id, params: resolveParams(id, params) };
}
/** plain JSON: everything but the functions (and whether a migrate exists) */
export const describeField = (defOrId) => {
  const d = asDef(defOrId);
  return { id: d.id, base: d.base, version: d.version, kind: d.kind, domain: d.domain, space: d.space, type: d.type, range: [...d.range], words: d.words, reads: [...d.reads], writes: [...d.writes], params: JSON.parse(JSON.stringify(d.params)), migrates: !!d.migrate };
};
/** the JS twin at one point p = [x, y, z] (in the field's space) */
export function evalField(ref, p) { const def = asDef(ref); return def.js({ p, params: resolveParams(def, ref?.tsl ? {} : ref?.params ?? {}) }); }
/** the same, for many points at once (a planner pass or a check): pts is [[x, y, z], ...] or a flat Float32Array / Float64Array of xyz */
export function evalFieldMany(ref, pts) {
  const def = asDef(ref), params = resolveParams(def, ref?.tsl ? {} : ref?.params ?? {}), flat = !Array.isArray(pts), n = flat ? pts.length / 3 : pts.length, out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = def.js({ p: flat ? [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]] : pts[i], params });
  return out;
}
