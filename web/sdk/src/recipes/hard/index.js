// Hard-surface recipes: a small kit of part operations + families with parameters, presets and variations, shared GPU materials and a one-draw-per-type fleet. HARD[id] { meta, schema, build(params, lod), PRESETS, defaults(), validate(), variant(seed, base, amount), preset(name) } for every family defaultsOf / validate / variant / preset / presetsOf the same contract as the strand recipes, by family id createFleet(env, opts) instanced rendering of every vehicle type through two shared materials (fleet.js, materials.js) defineVehicle(fleet, name, familyId, params) register one concrete vehicle (a family + parameters) with a fleet under a name createTraffic(...) lanes from the city's road curves, cars that follow them, give way, park (traffic.js)
import * as cars from './cars.js';
import { truck, bus, tram } from './heavy.js';
import { bicycle, moto } from './twowheel.js';
import { plane, helicopter, drone, flightPath } from './aircraft.js';
import * as kit from './kit.js';
import { createFleet, FLEET_TIERS } from './fleet.js';
import { createVehicleMaterials, PART_STYLE } from './materials.js';
export { kit, createFleet, FLEET_TIERS, createVehicleMaterials, PART_STYLE };
export { P as PART, Part, T, ramp, ANIM } from './kit.js';

export const HARD = { 'vehicle-car': cars, 'vehicle-truck': truck, 'vehicle-bus': bus, 'vehicle-tram': tram, 'vehicle-bicycle': bicycle, 'vehicle-moto': moto, 'vehicle-plane': plane, 'vehicle-helicopter': helicopter, 'vehicle-drone': drone };
/** Every named vehicle the kit ships: { name: [family id, preset] }. */
export const VEHICLE_KINDS = Object.fromEntries(Object.entries(HARD).flatMap(([id, f]) => Object.keys(f.PRESETS).map((pn) => [`${id.replace('vehicle-', '')}:${pn}`, [id, pn]])));
export { HardLook } from './look.js';
export { flightPath };
export function registerHard(mod) { HARD[mod.meta.id] = mod; }

/** The parameters of a mix entry: a family's preset with the entry's overrides on top (what traffic.js CITY_MIXES lists). */
export const paramsFor = (t) => ({ ...HARD[t.fam].PRESETS[t.preset], ...(t.params ?? {}) });
export const defaultsOf = (id) => HARD[id].defaults();
export const validate = (id, params) => HARD[id].validate(params);
export const variant = (id, seed, base, amount) => HARD[id].variant(seed, base, amount);
export const preset = (id, name) => HARD[id].preset(name);
export const presetsOf = (id) => Object.keys(HARD[id].PRESETS);
/** The schema as plain JSON (for the SDK docs, an LLM tool definition, or a UI): the same shape as the strand recipes' jsonSchema. */
export const jsonSchema = (id) => ({ title: HARD[id].meta.label, type: 'object', properties: Object.fromEntries(Object.entries(HARD[id].schema).map(([k, d]) => [k, { type: d.type === 'color' ? 'string' : d.type, ...(d.type === 'color' ? { format: 'color' } : {}), default: d.default, ...(d.min != null ? { minimum: d.min } : {}), ...(d.max != null ? { maximum: d.max } : {}), ...(d.enum ? { enum: d.enum } : {}), description: d.desc + (d.unit ? ` (${d.unit})` : '') }])) });

/** Register a concrete vehicle with a fleet: a family plus parameters (a preset name, a params object, or both) under `name`. Returns the validated parameters. */
export function defineVehicle(fleet, name, familyId, params = {}, extra = {}) {
  const fam = HARD[familyId], P = fam.validate(typeof params === 'string' ? fam.PRESETS[params] : params), probe = fam.build(P, 3), b = probe.bounds, r = Math.hypot(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2;
  fleet.define(name, { build: (lod) => fam.build(P, lod), radius: r + 0.2, wheelR: fam.meta.wheelR?.(P) ?? 0.33, ...extra });
  const def = fleet.types.get(name); def.params = P; def.family = familyId; def.size = [b.max[0] - b.min[0], b.max[1] - Math.min(0, b.min[1]), b.max[2] - b.min[2]]; def.floor = Math.max(0, -b.min[1]); def.sockets = probe.sockets; return P;
}
