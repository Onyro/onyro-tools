// The bottles and jars as a furniture family, so Add, the paint brush, a carpet layer, a recipe cluster and every search place them like any prop: the recipe is sdk/src/recipes/bottle.js (the lathe), drawn by bottle-draw.js; createFurniture (index.js) hands a family with its own `three` maker the whole job. The panel's knobs here are the plain ones (numbers, choices, colours); the two curves and the label's Library file ride in the params (validate keeps them), edited in the playground (library.html?play=family-bottle).
import * as B from '../bottle.js';
import { createBottle } from '../bottle-draw.js';

/* the choices (lip, body, liquid, closure) are strings with an enum and stay; only the two curves and the label's Library file ride in the params alone */
export const schema = Object.fromEntries(Object.entries(B.schema).filter(([, d]) => d.type !== 'curve' && (d.type !== 'string' || d.enum)));
export const meta = { ...B.meta };
export const PRESETS = B.PRESETS;
export const defaults = B.defaults;
export const validate = B.validate;
export const variant = (seed, base, amount) => B.variant(seed, base, amount);
export const preset = B.preset;
export const materials = () => ({});
export const contract = B.contract;
/** the Part-mesh path is not used: a stand-in so the furniture tools that read build() get the bounds */
export const build = (P, lod = 0) => { const b = B.build(P, lod); return { pos: new Float32Array(0), nrm: new Int8Array(0), info: new Uint8Array(0), idx: new Uint32Array(0), bounds: b.bounds, sockets: {}, tris: b.tris }; };
/** the family's own maker: createFurniture calls it with its env and options */
export function three(env, P, o = {}) { return createBottle(env, P, { lod: o.lod ?? 0, levels: o.levels }); }
export default { schema, meta, PRESETS, defaults, validate, variant, preset, materials, build, three, contract, fullSchema: B.schema };
