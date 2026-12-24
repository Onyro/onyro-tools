// living/full.js: THE HALF OF THE REEF MAKER THAT ONLY A LIVING THING NEEDS: the growth, the skin, the worker's client and the maker's panel. index.js (the items, their knobs and sizes: what the menu, Add and the member table read) brings it in the first time one is opened, placed or grown (loadLiving). livingGeo(THREE, K, level) livingGeoAsync(...) kept by bytes (KEEP) livingMaterial(THREE, TSL, K, o) the shared alien skin (alien-sheets/material.js on materials/blocks/skin.js), nothing of its own but the current on the stage
import { alienMaterial } from '../alien-sheets/material.js';
import { sceneWind } from '../../fields/wind.js';
import { grow, STAGE } from './grow.js';
export { STAGE };
import { registerAdapters } from './adapters.js';
import { toGeometry, PART } from './contract.js';
import { flexNode } from './flex.js';
import { LOOK_KEYS, unflatten, resolveFlat } from './flat.js';
import { growLiving } from './client.js';
export { decorateReef } from './reef-ui.js';

registerAdapters();
const GEO = new Map();
export const shapeKey = (K, level) => level + '|' + JSON.stringify(Object.fromEntries(Object.entries(K).filter(([k]) => !LOOK_KEYS.includes(k))));
const dress = (THREE, m, K, level) => { const g = toGeometry(THREE, m, { recipe: 'living', level, lean: !!m.lean, cut: !!m.cut, avgLum: 0.4, lensRole: 'canopy', partRoles: { [PART.stem]: 'trunk', [PART.branch]: 'limbs', [PART.body]: 'canopy', [PART.holdfast]: 'trunk' }, masks: { glow: [PART.tip, PART.float, PART.polyp], edge: [PART.lip, PART.blade] } }); return g; };
/* what is kept is counted in bytes, the newest first: One that leaves gives its GPU buffers back too; if it is still on the stage three makes them again */
export const KEEP = { max: 72e6, bytes: 0 }; const bytesOf = (g) => { const B = new Set(); for (const a of Object.values(g.attributes)) B.add(a.isInterleavedBufferAttribute ? a.data.array : a.array); if (g.index) B.add(g.index.array); let n = 0; for (const b of B) n += b.byteLength; return n; };
const keep = (key, g) => { const old = GEO.get(key); if (old) { GEO.delete(key); KEEP.bytes -= old.bytes; } const e = { g, bytes: bytesOf(g) }; GEO.set(key, e); KEEP.bytes += e.bytes; for (const [k, x] of GEO) { if (KEEP.bytes <= KEEP.max || k === key) break; GEO.delete(k); KEEP.bytes -= x.bytes; if (/^(cut\||hero|draft)/.test(k)) x.g.dispose(); } return g; };
const kept = (key) => { const e = GEO.get(key); if (!e) return null; GEO.delete(key); GEO.set(key, e); return e.g; };
export function livingGeo(THREE, K0, level = 'hero') { /* no clock: the whole level */ const K = resolveFlat(K0), key = shapeKey(K, level), had = kept(key); if (had) return had; const g = dress(THREE, grow(unflatten(K), level), K, level); return globalThis.__rowCacheOff ? g : keep(key, g); }   /* a mesh lane's worker keeps no levels (mesh-off.js meshJob) */
/** the same off the page's thread (client.js: the growth worker, or 10 ms slices). o.clock: the maker's stage; what its clock cut is kept under a key of its own, where only the stage looks, so a level placed, saved or stored is always the whole one */
export async function livingGeoAsync(THREE, K0, level = 'hero', o = {}) {
  const K = resolveFlat(K0), key = shapeKey(K, level), cut = 'cut|' + key, had = kept(key) ?? (o.clock ? kept(cut) : null); if (had) return had;
  const g = dress(THREE, await growLiving(unflatten(K), level, { signal: o.signal, clock: o.clock, whole: o.whole }), K, level); if (globalThis.__rowCacheOff) return g; return g.userData.cut ? keep(level === 'draft' ? key : cut, g) : kept(key) ?? keep(key, g);
}

/** the skin every alien sheet and hybrid tree wears (lit through its thin parts, curvature, film, breakup), its knobs named the same. o.move: the stage's copy, in the current */
export function livingMaterial(THREE, TSL, K0, o = {}) {
  const K = resolveFlat(K0), H = K.size, m = alienMaterial(THREE, TSL, { ...K, height: H, throughBody: 1, poreSize: Math.max(0.01, H * 0.03), striation: 0.25, sway: 0, colTip: K.colTip, colGlow: K.colGlow },
    { name: 'living', round: 'reef', porous: K.pores > 0.02 ? [PART.body, PART.holdfast] : [], glow: [PART.float, PART.polyp, PART.tip, PART.lip], inside: [PART.throat], gloss: { [PART.holdfast]: 0.85, [PART.throat]: 0.6 }, ribs: Math.max(6, K.ribs || 12), bakedThick: o.bakedThick, still: true });
  if (!o.move) return m;
  const N = sceneWind().nodes(THREE, TSL), force = TSL.uniform(K.current), at = TSL.modelWorldMatrix.mul(TSL.vec4(0, 0, 0, 1)).xyz; m.positionNode = flexNode(TSL, N, { position: at, size: TSL.uniform(H), force }); m.name = 'living-stage'; m.userData.meshlet = false;   /* it moves: the stage's one copy is never offered to the meshlets */
  const b = m.userData.breakup, set0 = b.set; Object.defineProperty(m.userData, 'breakup', { enumerable: false, configurable: true, value: { ...b, U: { ...b.U, current: force }, set(k = {}) { set0(k); if (k.current !== undefined) force.value = +k.current; } } }); return m;
}

