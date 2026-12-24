// Materials by role: a recipe asks the Library for a material by its role instead of holding the stack itself, so improving the Library's material improves every recipe that asks for it. The data is generated from the Library. material('bark:oak') the layer stack of the Library's current approved version (or the version this page's scene pins), with.variation: the ranges every instance picks its own values from, by its seed, age and wet, through uniforms and attributes only. Pilot: the botany bark. setPins({ 'oak-bark': 1 }) the versions a saved scene uses; a page also reads them from its address: ?pins=oak-bark:1,rock-granite:2 pinsFor({ savedAt, pins }) the versions a saved scene used: v } (the Scene viewer reads it from the frame: window.__living.used()) improved(used) the parts with a newer approved version: [{ id, name, role, from, to, before, after, label }] Unknown roles return null, so a recipe keeps its own stack as the fallback: material('bark:oak') ?? STACKS.bark.
import { ROLES } from './roles-data.js';
import { compileStack } from './stack.js';

// one record per page, shared by every copy of this module a page loads (web/shading and web/sdk/src/shading are two instances)
const PINS = {}, USED = (globalThis.__livingUsed ??= {});
try {
  const q = globalThis.location ? new URLSearchParams(globalThis.location.search).get('pins') : null;
  if (q) for (const kv of q.split(',')) { const [id, v] = kv.split(':'); if (id && +v > 0) PINS[id] = +v; }
} catch { /* no page */ }

export const roles = () => ROLES;
export const pins = () => ({ ...PINS });
export function setPins(p = {}) { for (const k of Object.keys(PINS)) delete PINS[k]; Object.assign(PINS, p); }
const versionOf = (r, v) => r.versions.find((x) => x.v === v) ?? r.versions.find((x) => x.v === r.current);

export function material(role, o = {}) {
  const r = ROLES[role]; if (!r) return null;
  const ver = versionOf(r, o.v ?? PINS[r.id] ?? r.current); USED[r.id] = ver.v; return { ...ver.stack, variation: ver.variation ?? null };
}
export const used = () => ({ ...USED });

export function pinsFor(scene = {}) {
  const out = {}, at = scene.savedAt ? Date.parse(scene.savedAt) : NaN;
  for (const r of Object.values(ROLES)) {
    if (scene.pins?.[r.id]) { out[r.id] = scene.pins[r.id]; continue; }
    if (Number.isNaN(at)) continue;
    const then = r.versions.filter((v) => v.v <= r.current && Date.parse(v.at) <= at).at(-1) ?? r.versions[0];
    out[r.id] = then.v;
  }
  return out;
}

export function improved(usedMap = USED) {
  const out = [];
  for (const [role, r] of Object.entries(ROLES)) {
    const from = usedMap[r.id]; if (from == null || from >= r.current) continue;
    const a = versionOf(r, from), b = versionOf(r, r.current);
    out.push({ id: r.id, name: r.name, category: r.category, role, from, to: r.current, before: a.render, after: b.render, label: b.label });
  }
  return out;
}

// ---------------------------------------------------------------- every family by role resolveRole('stone:dry-wall') the role that answers: its own Library material, else its fallback (ROLE_FALLBACK), else null (the recipe keeps its own look) roleOfId('material-windmill-plaster') the role a Library id answers for: its own role, or the root it was merged into, else null swatch('plaster:white') [r, g, b] (sRGB, 0..1): the stack's typical colour (base, then each colour layer: a ramp at its mean, a single colour as a thin feature, 15 % cover multiplied, 30 % mixed), for shaders that cannot afford a stack (the facade's palettes, far strips). Changing the Library's material changes it. roleSurface(env, role, o) compileStack over the role's Library stack, this instance's values inside the role's ranges through uniforms. o: compileStack's options ({ p, n, toView, inputs, attr, base }) plus seed (a 0..1 node; default the instance's or object's origin, hashed), tint (a colour multiplied in: a painted slot), reshape(stack) (the same layers with other numbers, e.g. weatheredRole). Null when the role has no material yet. roleMaterial(env, role, o) a MeshStandardNodeMaterial from roleSurface, one per role, tint and key on the page; o.material: extra material params plaster:coloured the whitewash-plaster stack painted per instance: the paint arrives as attributes, never as a new shader. A mesh carries aTint (vec3, linear), aAge and aCare (0..1), written by paintGeometry (palette.js), or an instanced attribute of the same names; or pass o.tint / o.age / o.care as nodes or numbers. The stack's pits, stains and cracks stay; the paint fades towards a chalky light with age and chips to the bare lime where care is low. Wall and trim are two meshes of one material.
export const ROLE_FALLBACK = { 'stone:dry-wall': 'stone:limestone', 'timber:painted': 'paint:weathered', 'metal:painted': 'paint:weathered', 'plaster:coloured': 'plaster:white' };
// a painted role is another role's material painted per instance (the palette: sdk/src/shading/palette.js): the Library's plaster, its colour from a `tint` attribute, faded by `age`, chipped where `care` is low
const PAINTED = new Set(['plaster:coloured']);
const LUMA = [0.2126, 0.7152, 0.0722], lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const SMALL = { hue: 0.03, value: 0.06, roughness: 0.05, wet: [0, 0.1] };
export function resolveRole(role) { let r = role; for (let i = 0; r && !ROLES[r] && i < 4; i++) r = ROLE_FALLBACK[r] ?? null; return r && ROLES[r] ? r : null; }
export function roleOfId(id) { for (const [role, r] of Object.entries(ROLES)) if (r.id === id || r.merged?.includes(id)) return role; return null; }
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const isHex = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
export function swatch(role, o = {}) {
  const r = resolveRole(role), st = r && material(r, o); if (!st) return null;
  let c = hex(isHex(st.base?.color) ? st.base.color : '#808080');
  for (const L of st.layers ?? []) {
    if (L.target !== 'color') continue;
    const cs = isHex(L.color) ? [hex(L.color)] : Array.isArray(L.ramp) ? L.ramp.map((x) => x[1]).filter(isHex).map(hex) : []; if (!cs.length) continue;
    const t = [0, 1, 2].map((i) => cs.reduce((s, x) => s + x[i], 0) / cs.length), k = Math.min(1, typeof L.amount === 'number' ? L.amount : 1) * (L.ramp ? 1 : L.blend === 'multiply' ? 0.15 : 0.3);
    c = c.map((v, i) => (L.blend === 'multiply' ? v * (1 - k + k * t[i]) : v + (t[i] - v) * k));
  }
  return c;
}
export function roleSurface(env, role, o = {}) {
  const r = resolveRole(role), base = r && material(r, { v: o.v }); if (!base) return null;
  const { THREE, TSL } = env, { uniform, float, vec3, fract, dot, mix, clamp, max, varying, instanceIndex, modelPosition } = TSL;
  const painted = PAINTED.has(role), { seed, tint, age: ageIn, care: careIn, reshape, v, key, material: _m, ...co } = o, vr = { ...SMALL, ...(base.variation ?? {}) }, st = reshape ? reshape(base) : base;
  const VA = uniform(new THREE.Vector4(vr.hue ?? 0, vr.value ?? 0, vr.roughness ?? 0, 0)), VW = uniform(new THREE.Vector2(vr.wet?.[0] ?? 0, vr.wet?.[1] ?? 0));
  let sd = seed;
  if (!sd) { const q0 = fract(modelPosition.mul(0.1031).add(varying(float(instanceIndex)).mul(0.6180339))).toVar(), q = q0.add(dot(q0, q0.yzx.add(33.33))); sd = fract(q.x.add(q.y).mul(q.z)); }
  const s = float(sd).toVar('roleSeed'), rnd = (k) => fract(s.mul(k).add(k * 0.37));
  const wetOwn = mix(VW.x, VW.y, rnd(97.19)), attr = (name) => { const a = co.attr?.(name) ?? null; return name === 'wet' ? (a ? max(a, wetOwn) : wetOwn) : a; };
  const S = compileStack(env, st, { ...co, attr });
  const tilt = rnd(17.13).mul(2).sub(1).mul(VA.x), lift = float(1).add(rnd(31.71).mul(2).sub(1).mul(VA.y));
  let color = S.color ? vec3(S.color).mul(vec3(float(1).add(tilt), float(1), float(1).sub(tilt))).mul(lift) : null;
  let chip = null;
  if (painted && color) {
    const { attribute, smoothstep, mx_noise_float, positionWorld } = TSL, nd = (x, d, t) => (x == null ? attribute(d, t) : x.isNode ? x : t === 'vec3' ? uniform(new THREE.Color(x)) : float(x));
    const T0 = nd(tint, 'aTint', 'vec3').toVar('paintTint'), age = clamp(nd(ageIn, 'aAge', 'float'), 0, 1), care = clamp(nd(careIn, 'aCare', 'float'), 0, 1), W = vec3(...LUMA);
    const sw = swatch(role), plasterL = sw ? sw.reduce((a, c, i) => a + lin(c) * LUMA[i], 0) : 0.7, detail = color.div(float(plasterL));
    const faded = mix(vec3(dot(T0, W)), vec3(0.8, 0.8, 0.8), 0.5), paint = mix(T0, faded, age.mul(0.6)), lack = clamp(float(1).sub(care).sub(0.2), 0, 1), k = lack.mul(lack.sqrt()).mul(0.9);
    const pp = (co.p ?? positionWorld).add(s.mul(41.7)), n = mx_noise_float(pp.mul(1.3)).mul(0.75).add(mx_noise_float(pp.mul(4.1)).mul(0.25)).mul(0.5).add(0.5), e0 = float(0.78).sub(k);
    chip = smoothstep(e0, e0.add(0.05), n);
    color = mix(paint, mix(vec3(0.7, 0.66, 0.6), T0, 0.12), chip).mul(detail);
  } else if (color && tint) color = color.mul(tint.isNode ? tint : uniform(new THREE.Color(tint)));
  let roughness = S.roughness ? clamp(S.roughness.add(rnd(13.57).mul(2).sub(1).mul(VA.z)), 0.03, 1) : null;
  if (roughness && chip) roughness = mix(roughness, float(0.96), chip);
  return { ...S, color, roughness, stack: S, role: r, variation: { VA, VW } };
}
/** a recipe's stack by role: the Library's (with this instance's variation) when the role has a material, else the recipe's own stack as written: stackByRole(env, 'stone:granite', STACKS['rock-granite'], o) */
export const stackByRole = (env, role, own, o = {}) => roleSurface(env, role, o) ?? compileStack(env, own, o);
const MATS = new WeakMap();
export function roleMaterial(env, role, o = {}) {
  const r = resolveRole(role); if (!r) return null;
  const { THREE } = env, ver = o.v ?? PINS[ROLES[r].id] ?? ROLES[r].current, k = [role, ver, o.key ?? '', o.tint ?? ''].join('|');
  let C = MATS.get(THREE); if (!C) MATS.set(THREE, (C = new Map())); if (C.has(k)) { USED[ROLES[r].id] = versionOf(ROLES[r], ver).v; return C.get(k); }
  const R = roleSurface(env, role, o), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, ...(o.material ?? {}) });
  m.name = 'role-' + role.replace(':', '-'); if (R.color) m.colorNode = R.color; if (R.roughness) m.roughnessNode = R.roughness; if (R.metalness) m.metalnessNode = R.metalness;
  if (R.emissive) m.emissiveNode = R.emissive; if (R.normalView) m.normalNode = R.normalView; if (R.output) m.outputNode = R.output;
  m.userData.stack = R.stack; m.userData.role = role; C.set(k, m); return m;
}

if (globalThis.window) globalThis.window.__living = { used, pins, improved, roles };
