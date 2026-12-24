// The furniture recipes: a sofa, an armchair, chairs and benches (seats), rugs, coffee, side and cafe tables, cafe sets, market stalls, shelves, planters (with plants) and lamps (street lamps and lanterns too), street furniture (bollards, bins, sign posts, utility poles, bike racks), bikes and paving (a ground pattern over a patch or a drawn area), built on the hard-surface kit and dressed by role from the material library; things along a line (street lines: tram tracks and their wires, utility poles and cables, kerbs, crossings, rows) and the waterside (quays, canal bridges, mooring points, moored boats and houseboats, a harbour mole). FURNITURE[id] { meta, schema, build(params, lod), PRESETS, defaults(), validate(), variant(seed, base, amount), preset(name), materials(params) } for every family defaultsOf / validate / variant / preset / presetsOf / materialsOf the same contract as the strand and hard-surface recipes, by family id FURNITURE_WORDS words -> a family, a preset and overrides createFurniture(env, id, params, o) a three.js Group: one mesh per material role (the library's class materials), the plant of a planter, a light socket for a lamp (browser only) o.area (or params.area, kept with an Add item) [[x, z],...] paves that area (furniture-paving; the item's own metres, its centroid a good origin) o.line (or params.line) [[x, z],...] the line a family with meta.line follows (furniture-run, furniture-quay: quays, moored boats, a mole); else its route knob a role whose spec is { detail: the masonry spec's colours and size carry over (stoneMaterial(env, fromMasonry(masonrySpec(params, slot, palette), params, { kind, top, sun })), o.sun the scene's sun Vector3); a family with debrisOf(P, { line }) gets its crumbs and fallen stones at the foot (o.debris false: none); near lods only; o.copes false: the Part's own) a role whose spec is { shader: the Library's fern and tuft recipes, lod 0 only; o.joints false: none); its api.update(camera, now) (present when it has plants) culls them by distance: a host that ticks its items calls it every frame (without it they all draw) one with farOf(P, { line, ground }) is cut into cells of 12 m, each a THREE.LOD (the camera needs no tick): its own meshes, copes, crumbs, ferns and shrubs to 60 m (the near tier), then a ribbon with a comb of copes to 150 m, a smooth ribbon to 260 m, a coarse merged one beyond (boundary-far.js; o.far false: all near; o.farTiers { nearMax, combMax, coarseMax, cell, coarse, minPx }; api.far { tris, cells }) partToGeometries(THREE, mesh) the Part mesh split by material role: { role: BufferGeometry }
import sofa from './sofa.js';
import armchair from './armchair.js';
import dSofa from './designer/sofa.js';
import dBed from './designer/bed.js';
import { loungeFamily as dLounge, armchairFamily as dArmchair, diningFamily as dDining, taskFamily as dTask } from './designer/chairs.js';
import { diningTable as dDiningTable, coffeeTable as dCoffee, meetingTable as dMeeting, deskFamily as dDesk, benchFamily as dBench, receptionFamily as dReception } from './designer/tables.js';
import dStool from './designer/stools.js';
import { outSofa as dOutSofa, outLounge as dOutLounge, outDiningChair as dOutChair, outTable as dOutTable, outSide as dOutSide, daybed as dDaybed, lounger as dLounger, parasol as dParasol } from './designer/outdoor.js';
import { sideboardFamily as dSideboard, shelfFamily as dShelf, screenFamily as dScreen } from './designer/storage.js';
import table from './table.js';
import rug from './rug.js';
import shelf from './shelf.js';
import planter from './planter.js';
import lamp from './lamp.js';
import appliance from './appliance.js';
import seat from './seat.js';
import cafeSet from './cafe-set.js';
import stall from './stall.js';
import street from './street.js';
import bike from './bike.js';
import paving from './paving.js';
import run from './run.js';
import quay from './quay.js';
import boundary from './boundary.js';
import lane from './lane.js';
import well from './well.js';
import bottle from './bottle.js';
import { lineOf } from './kit.js';
import { masonryMaterial, masonrySpec } from '../kit/masonry.js';
import { stoneMaterial, fromMasonry, debrisAlong, debrisMesh } from '../../detail/index.js';
import { copeRow } from '../../detail/copes.js';
import { jointPlants } from '../../detail/plants.js';
import { farBoundary, splitGeometry } from './boundary-far.js';
import { snowCoat } from '../../city/snow.js';
import { photoStone, photoStoneMaterial } from './stone-photo.js';
import { woodMaterial } from '../../shading/wood.js';
import { FP, FP_NAME } from './kit.js';
export { FP, FP_NAME };

export const FURNITURE = { 'furniture-sofa': sofa, 'furniture-armchair': armchair, 'furniture-table': table, 'furniture-rug': rug, 'furniture-shelf': shelf, 'furniture-planter': planter, 'furniture-lamp': lamp, 'furniture-appliance': appliance, 'furniture-seat': seat, 'furniture-cafe-set': cafeSet, 'furniture-stall': stall, 'furniture-street': street, 'furniture-bike': bike, 'furniture-paving': paving, 'furniture-run': run, 'furniture-quay': quay, 'furniture-boundary': boundary, 'furniture-lane': lane, 'furniture-well': well, 'furniture-bottle': bottle, 'furniture-designer-sofa': dSofa, 'furniture-designer-lounge-chair': dLounge, 'furniture-designer-armchair': dArmchair, 'furniture-designer-dining-chair': dDining, 'furniture-designer-task-chair': dTask, 'furniture-designer-bed': dBed, 'furniture-designer-dining-table': dDiningTable, 'furniture-designer-coffee-table': dCoffee, 'furniture-designer-meeting-table': dMeeting, 'furniture-designer-desk': dDesk, 'furniture-designer-bench-desk': dBench, 'furniture-designer-reception-desk': dReception, 'furniture-designer-sideboard': dSideboard, 'furniture-designer-shelving': dShelf, 'furniture-designer-screen': dScreen, 'furniture-designer-bar-stool': dStool, 'furniture-designer-outdoor-sofa': dOutSofa, 'furniture-designer-outdoor-lounge-chair': dOutLounge, 'furniture-designer-outdoor-dining-chair': dOutChair, 'furniture-designer-outdoor-dining-table': dOutTable, 'furniture-designer-outdoor-side-table': dOutSide, 'furniture-designer-daybed': dDaybed, 'furniture-designer-sun-lounger': dLounger, 'furniture-designer-parasol': dParasol };
export const FURNITURE_IDS = Object.keys(FURNITURE);
export const defaultsOf = (id) => FURNITURE[id].defaults();
export const validate = (id, params) => FURNITURE[id].validate(params);
export const variant = (id, seed, base, amount) => FURNITURE[id].variant(seed, base, amount);
export const preset = (id, name) => FURNITURE[id].preset(name);
export const presetsOf = (id) => Object.keys(FURNITURE[id].PRESETS);
export const materialsOf = (id, params) => FURNITURE[id].materials(FURNITURE[id].validate(params));
export const jsonSchema = (id) => ({ title: FURNITURE[id].meta.label, type: 'object', properties: Object.fromEntries(Object.entries(FURNITURE[id].schema).map(([k, d]) => [k, { type: d.type === 'color' ? 'string' : d.type, ...(d.type === 'color' ? { format: 'color' } : {}), default: d.default, ...(d.min != null ? { minimum: d.min } : {}), ...(d.max != null ? { maximum: d.max } : {}), ...(d.enum ? { enum: d.enum } : {}), description: d.desc + (d.unit ? ` (${d.unit})` : '') }])) });

// ---------------------------------------------------------------- words -> a piece
const FAMILY_WORDS = {
  'furniture-sofa': ['sofa', 'sofas', 'couch', 'couches', 'settee', 'loveseat', 'sectional'], 'furniture-armchair': ['armchair', 'armchairs', 'lounge', 'lounger', 'recliner', 'pod', 'barrel'], 'furniture-seat': ['chair', 'chairs', 'bench', 'benches', 'seat', 'seats', 'pew'], 'furniture-table': ['table', 'tables', 'stool'],
  'furniture-rug': ['rug', 'rugs', 'carpet', 'carpets'], 'furniture-shelf': ['shelf', 'shelves', 'bookcase', 'bookshelf', 'sideboard', 'cabinet', 'ledge'], 'furniture-planter': ['planter', 'planters', 'pot', 'pots', 'plant', 'plants', 'flowerpot', 'vase'],
  'furniture-lamp': ['lamp', 'lamps', 'light', 'lights', 'pendant', 'chandelier', 'lantern', 'lanterns', 'lamppost', 'streetlight'], 'furniture-appliance': ['heat', 'pump', 'conditioner', 'purifier', 'appliance', 'hvac'],
  'furniture-cafe-set': ['cafe', 'set', 'parasol', 'parasols', 'terrace', 'bistro'], 'furniture-stall': ['stall', 'stalls', 'market', 'stand', 'stands', 'awning'],
  'furniture-street': ['bollard', 'bollards', 'bin', 'bins', 'litter', 'sign', 'signs', 'signpost', 'pole', 'poles', 'telegraph', 'utility', 'rack', 'racks'], 'furniture-bike': ['bike', 'bikes', 'bicycle', 'bicycles', 'cycle'],
  'furniture-paving': ['paving', 'pavement', 'paved', 'herringbone', 'setts', 'cobbles', 'cobblestones', 'cobbled', 'flagstones', 'flags', 'slabs', 'gravel', 'stepping'],
  'furniture-run': ['tram', 'trams', 'tracks', 'rails', 'wires', 'cables', 'tangled', 'tangle', 'catenary', 'overhead', 'kerb', 'kerbs', 'curb', 'curbs', 'gutter', 'crossing', 'zebra', 'row', 'rows', 'bikes', 'bollards'],
  'furniture-quay': ['quay', 'quays', 'quayside', 'canal', 'canals', 'bridge', 'bridges', 'mooring', 'moorings', 'bitt', 'houseboat', 'houseboats', 'barge', 'mole', 'breakwater', 'harbour', 'harbor', 'jetty', 'waterside', 'embankment'],
  'furniture-well': ['well', 'wells', 'wellhead', 'windlass'],
  'furniture-bottle': ['bottle', 'bottles', 'jar', 'jars', 'decanter', 'carafe', 'flacon', 'flask', 'amphora', 'wine', 'champagne', 'oil'],
  'furniture-lane': ['lane', 'lanes', 'track', 'path', 'paths', 'road', 'roads', 'bridleway', 'holloway', 'footpath', 'verge', 'verges', 'ford', 'cobbled', 'tarmac', 'boreen'],
  'furniture-designer-sofa': ['designer', 'luxury', 'boucle', 'chaise', 'sectional', 'modular', 'sofa'], 'furniture-designer-lounge-chair': ['lounge', 'sling', 'swivel', 'footstool'], 'furniture-designer-armchair': ['armchair', 'tub', 'club'],
  'furniture-designer-dining-chair': ['dining', 'carver', 'sled'], 'furniture-designer-task-chair': ['office', 'task', 'executive', 'swivel', 'ergonomic'], 'furniture-designer-bed': ['bed', 'beds', 'headboard', 'bedroom', 'duvet', 'mattress'],
  'furniture-designer-dining-table': ['dining', 'travertine', 'trestle', 'pedestal'], 'furniture-designer-coffee-table': ['coffee', 'side', 'nesting', 'occasional'], 'furniture-designer-meeting-table': ['meeting', 'boardroom', 'conference'],
  'furniture-designer-desk': ['desk', 'desks', 'executive', 'writing'], 'furniture-designer-bench-desk': ['desking', 'workstation', 'bench'], 'furniture-designer-reception-desk': ['reception', 'lobby', 'counter'],
  'furniture-designer-sideboard': ['sideboard', 'credenza', 'console', 'dresser', 'drawers', 'bedside'], 'furniture-designer-shelving': ['shelving', 'bookcase', 'shelves'], 'furniture-designer-screen': ['screen', 'partition', 'divider', 'acoustic'],
  'furniture-designer-bar-stool': ['stool', 'stools', 'barstool'], 'furniture-designer-outdoor-sofa': ['outdoor', 'garden', 'terrace'], 'furniture-designer-daybed': ['daybed', 'cabana'], 'furniture-designer-sun-lounger': ['sunbed', 'lounger', 'poolside', 'chaise'], 'furniture-designer-parasol': ['parasol', 'parasols', 'umbrella', 'sunshade'],
  'furniture-boundary': ['wall', 'walls', 'drystone', 'dry-stone', 'hedge', 'hedges', 'hedgerow', 'hedgerows', 'boundary', 'boundaries', 'gate', 'gates', 'gatepost', 'gateposts', 'stile', 'stiles', 'enclosure', 'coping', 'fence', 'fences', 'fencing', 'palings', 'fenceposts'],
};
const COLOURS = { white: '#eeebe4', cream: '#e8dfca', ivory: '#ebe4d2', beige: '#cdbf9f', sand: '#c8b48a', grey: '#8f9293', gray: '#8f9293', charcoal: '#3b3d40', black: '#1c1c1e', blue: '#2f5fa8', teal: '#2b6f82', turquoise: '#3aa0a6', green: '#4f7a52', sage: '#98a690', olive: '#6b7035', red: '#a8262a', terracotta: '#b9633f', pink: '#d9a7b0', blush: '#d7b3a8', rose: '#c0607a', purple: '#6a3f8f', lilac: '#b49ac4', yellow: '#d8b32e', mustard: '#c4a02a', orange: '#c8662a', brown: '#6b4a34', gold: '#c9a45c', silver: '#c9cacc' };
/** words -> { id, preset, overrides }: the family by its noun, a preset whose name shares the most words, colour words on the main colour of the family */
export function furnitureFromWords(text) {
  const ws = String(text).toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean), set = new Set(ws); let best = null;
  for (const [id, nouns] of Object.entries(FAMILY_WORDS)) { const n = nouns.reduce((a, w) => a + (set.has(w) ? 1 : 0), 0); if (n && (!best || n > best.n)) best = { id, n }; }
  if (!best) return null;
  const F = FURNITURE[best.id], names = Object.keys(F.PRESETS), score = (nm) => nm.toLowerCase().split(/[^a-z]+/).reduce((a, w) => a + (w.length > 2 && set.has(w) ? 1 : 0), 0), pick = names.map((nm) => [nm, score(nm)]).sort((a, b) => b[1] - a[1])[0];
  const overrides = {}, col = ws.map((w) => COLOURS[w]).find(Boolean), main = { 'furniture-sofa': 'colorFabric', 'furniture-armchair': 'colorFabric', 'furniture-table': 'colorTop', 'furniture-rug': 'colorRug', 'furniture-shelf': 'colorWood', 'furniture-planter': 'colorPot', 'furniture-lamp': 'colorShade', 'furniture-seat': 'colorSeat', 'furniture-cafe-set': 'colorCanopy', 'furniture-stall': 'colorCanopy2', 'furniture-street': 'colorBody', 'furniture-bike': 'colorFrame', 'furniture-paving': 'colorStone', 'furniture-run': 'colorBody', 'furniture-quay': 'colorHull', 'furniture-lane': 'surface', 'furniture-well': 'colorStone', 'furniture-boundary': 'colorStone', 'furniture-designer-sofa': 'colorFabric', 'furniture-designer-lounge-chair': 'colorFabric', 'furniture-designer-armchair': 'colorFabric', 'furniture-designer-dining-chair': 'colorFabric', 'furniture-designer-task-chair': 'colorFabric', 'furniture-designer-bed': 'colorFabric', 'furniture-designer-screen': 'colorFabric' }[best.id];
  if (col && main) overrides[main] = col;
  if (best.id === 'furniture-table') { for (const [w, v] of [['round', 'round'], ['oval', 'oval'], ['rectangular', 'rect'], ['pebble', 'pebble']]) if (set.has(w)) overrides.shape = v; for (const [w, v] of [['marble', 'marble'], ['glass', 'glass'], ['wooden', 'wood'], ['oak', 'wood'], ['walnut', 'wood']]) if (set.has(w)) overrides.topMat = v; }
  if (best.id === 'furniture-planter' && (set.has('puff') || set.has('puffs'))) overrides.plant = 'puff';
  return { id: best.id, preset: pick[1] > 0 ? pick[0] : names[0], overrides };
}

// ---------------------------------------------------------------- the Part mesh as three.js geometry, one per material role
/** Split a Part mesh (Part.finish()) by label: the roles that are present, each as its own BufferGeometry (positions, normals, index). */
export function partToGeometries(THREE, mesh) {
  const { pos, nrm, info, idx } = mesh, by = new Map();
  for (let t = 0; t < idx.length; t += 3) { const l = info[4 * idx[t]]; let a = by.get(l); if (!a) by.set(l, (a = [])); a.push(idx[t], idx[t + 1], idx[t + 2]); }
  const out = {}, N = pos.length / 3, nf = new Float32Array(N * 3); for (let v = 0; v < N; v++) { nf[3 * v] = nrm[4 * v] / 127; nf[3 * v + 1] = nrm[4 * v + 1] / 127; nf[3 * v + 2] = nrm[4 * v + 2] / 127; }
  for (const [l, tri] of by) {
    // compact: only the vertices this role uses
    const map = new Map(), P = [], Nn = [], I = new (N > 65535 ? Uint32Array : Uint16Array)(tri.length);
    for (let i = 0; i < tri.length; i++) { const v = tri[i]; let m = map.get(v); if (m === undefined) { m = map.size; map.set(v, m); P.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); Nn.push(nf[3 * v], nf[3 * v + 1], nf[3 * v + 2]); } I[i] = m; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Nn), 3)); g.setIndex(new THREE.BufferAttribute(I.length > 65535 && !(I instanceof Uint32Array) ? Uint32Array.from(I) : I, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    out[FP_NAME[l] ?? 'fabric'] = g;
  }
  return out;
}

const JOINT_ENV = new WeakMap();
/**
 * o.farOnly: a wall or a hedge a host knows will only ever be seen from far (past the near tier from where the camera can go): nothing but the ribbons (the comb from 0 m, the smooth ribbon, the coarse one),
 * no Part, no stones, copes, ferns or shrubs, so a field system's kilometres of boundary cost the ribbons only (about 5 triangles a metre of wall, 10 of hedge, built in milliseconds).
 * The same item with the near tier is createFurniture without farOnly; a host swaps them as the camera's reach changes. Returns the createFurniture result's shape (no sockets, mesh a bounds stub), or null if the family has no far spec.
 */
function createFarOnly(env, id, params, o) {
  const { THREE, TSL } = env, F = FURNITURE[id], P = F.validate(params), t0 = performance.now(), spec = F.farOf(P, { line: o.line ?? params?.line, ground: typeof o.ground === 'function' ? o.ground : null });
  if (!spec?.runs?.length) return null;
  const far = farBoundary({ THREE, TSL }, spec, { near: false, ...(o.farTiers ?? {}) }), group = new THREE.Group(); group.name = id; group.add(far.group);
  const lo = [1e18, 0, 1e18], hi = [-1e18, spec.height + 0.3, -1e18]; for (const r of spec.runs) for (const [x, z] of r.line) { lo[0] = Math.min(lo[0], x); hi[0] = Math.max(hi[0], x); lo[2] = Math.min(lo[2], z); hi[2] = Math.max(hi[2], z); }
  return { id, params: P, group, size: [hi[0] - lo[0], hi[1], hi[2] - lo[2]], bounds: [lo, hi], sockets: {}, mesh: { bounds: { min: lo, max: hi }, sockets: {}, tris: far.tris.comb }, tris: far.tris.comb, ms: +(performance.now() - t0).toFixed(1), plants: [], far: { tris: far.tris, cells: far.cells.size, material: far.material, farOnly: true },
    dispose() { far.dispose(); group.removeFromParent(); } };
}
/**
 * A piece of furniture as a three.js Group (browser, WebGPU). env: { THREE, TSL, lib (createMaterialLibrary), botany? (createBotany, for the botany plants of a planter) }.
 * o: { lod 0..2, castShadow, receiveShadow, materials (role -> { id, overrides } on top of the family's own) }
 * Returns { group, size: [w, h, d], sockets, mesh (the Part mesh), tris, ms, dispose() }. Lamps carry `bulbAt` (the world offset of the bulb) for the renderer's area light.
 */
/**
 * A family drawn by the lanes engine (furniture-lane always; furniture-boundary with engine 'lines'): the item is made at once as an empty group with its bounds from the line, the engine (lanes/live.js, three.js
 * and the shaders) is loaded the first time and fills the group when it arrives; `ready` is the promise. Everything else is the createFurniture result's shape: api.update(camera, now) each frame (the stones near
 * the camera are made then), api.setAttributes(name, value, { s0, s1 }) by the stretch (any ATTRS name or alias: moss, lichen, wear, damage, wetness, snow, age, tint), api.engine the engine's own handle.
 * env { lodService } is the shared LOD service (hedge cards and verge tufts become its kinds, the stones' reach follows its quality and budget); o { line, ground (x, z) -> y, lod, groundColour }.
 */
function createLive(env, id, F, P, params, o) {
  const { THREE } = env, group = new THREE.Group(), t0 = performance.now(), line = lineOf(P, { line: o.line ?? params?.line }), lane = F.liveKind === 'lane', pad = lane ? Math.max(3, (P.width ?? 3) + 2) : 0.5;
  group.name = id;
  const lo = [1e18, 0, 1e18], hi = [-1e18, lane ? 1.4 : (P.height ?? 1.5) + 0.6, -1e18];
  for (const [x, z] of line) { lo[0] = Math.min(lo[0], x - pad); hi[0] = Math.max(hi[0], x + pad); lo[2] = Math.min(lo[2], z - pad); hi[2] = Math.max(hi[2], z + pad); }
  const pending = []; let live = null;
  const api = { id, params: P, group, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], bounds: [lo, hi], sockets: {}, mesh: { bounds: { min: lo, max: hi }, sockets: {}, tris: 0 }, tris: 0, ms: 0, plants: [], live: true, engine: null,
    update() {}, setAttributes(...a) { if (live) live.setAttributes(...a); else pending.push(a); }, stats: () => (live ? live.stats() : {}),
    dispose() { live?.dispose(); group.removeFromParent(); } };
  api.ready = import('./lanes/live.js').then((M) => {
    live = lane ? M.buildLane(env, P, { line, ground: typeof o.ground === 'function' ? o.ground : undefined, lod: o.lod, groundColour: o.groundColour }) : M.buildBoundary(env, P, { line, ground: typeof o.ground === 'function' ? o.ground : undefined, lod: o.lod, groundColour: o.groundColour });
    group.add(live.group); api.engine = live; api.update = (camera, now) => live.update(camera, now); for (const a of pending.splice(0)) live.setAttributes(...a);
    api.ms = +(performance.now() - t0).toFixed(1); return api;
  });
  return api;
}
export function createFurniture(env, id, params = {}, o = {}) {
  if (o.farOnly && FURNITURE[id].farOf) { const r = createFarOnly(env, id, params, o); if (r) return r; }
  const { THREE, TSL, lib, botany } = env, F = FURNITURE[id], P = F.validate(params);
  if (F.liveOf?.(P)) return createLive(env, id, F, P, params, o);
  if (F.three) return F.three(env, P, o);   /* a family that draws itself (the bottles and jars: real glass, a label picture) */
  const t0 = performance.now(), mesh = F.build(P, o.lod ?? 0, { ...o, copeRow: !!F.copesOf && o.copes !== false && (o.lod ?? 0) < 2, area: o.area ?? params?.area, line: o.line ?? params?.line }), geos = partToGeometries(THREE, mesh), mats = { ...F.materials(P), ...(o.materials ?? {}) }, group = new THREE.Group(), dispose = [];
  group.name = id;
  // the far tiers (boundary-far.js, rr-wall-coping-far): a family with farOf(P, { line, ground }) (a wall, a hedge) is cut into cells of 12 m on the plan; each cell is a THREE.LOD whose near level (to 60 m) holds this item's
  // own meshes, copes, crumbs, ferns and shrubs of the cell, then a comb ribbon, a smooth ribbon, and beyond 260 m a coarse merged one (o.far false: all near, as before; o.farTiers: distances)
  const farSpec = F.farOf && o.far !== false ? F.farOf(P, { line: o.line ?? params?.line, ground: typeof o.ground === 'function' ? o.ground : null }) : null, far = farSpec?.runs?.length ? farBoundary({ THREE, TSL }, farSpec, o.farTiers ?? {}) : null, ownGeos = [];
  if (far) group.add(far.group);
  const here = (x, z) => far.cellFor(far.keyOf(x, z)), at = (c, x, z) => [x - c.c[0], z - c.c[1]];
  for (const [role, g] of Object.entries(geos)) {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); m.name = role; m.userData.role = role; m.castShadow = o.castShadow !== false && role !== 'glass' && role !== 'bulb'; m.receiveShadow = o.receiveShadow !== false;
    const spec = mats[role];
    if (role === 'bulb' || spec?.emissive) { const c = new THREE.Color(spec?.emissive ?? '#ffe2b4'), k = 6 * (spec?.glow ?? 1), bm = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false }); bm.colorNode = TSL.vec3(c.r * k, c.g * k, c.b * k); m.material = bm; m.castShadow = false; dispose.push(bm); }
    else if (spec?.detail) { const mp = spec.params ?? {}, ms = masonrySpec(mp, spec.slot ?? 'body', spec.palette ?? null), sm = stoneMaterial({ THREE, TSL }, fromMasonry(ms, mp, { kind: spec.detail, top: spec.top ?? mp.height ?? 1.4, sun: o.sun, ...(spec.options ?? {}) })), dm = snowCoat({ THREE, TSL }, spec.photo ? photoStone({ THREE, TSL }, sm, spec.photo) : sm); m.material = dm; dispose.push(dm); }
    else if (spec?.wood) { const wm = woodMaterial({ THREE, TSL }, { id: spec.wood, axis: spec.axis, top: spec.top, sun: o.sun, seed: spec.seed ?? 1, ...(spec.knobs ?? {}) }); m.material = wm; dispose.push(wm); }   // the weathered wood family: oak gatepost, fence rail, telegraph pole, fence pole
    else if (spec?.shader === 'masonry') { const mm = masonryMaterial({ THREE, TSL }, spec.params ?? {}, spec.slot ?? 'body', { palette: spec.palette ?? null }); m.material = mm; dispose.push(mm); }
    else if (spec?.photo) { const ov = spec.overrides ?? {}, pm = photoStoneMaterial({ THREE, TSL }, { ...spec.photo, color: ov.color, color2: ov.color2, color3: ov.color3, rough: ov.rough });
      // the library's class materials are lit by the scene's probe; a standard material is not, so this one takes the same probe (the paving was a half as bright without it)
      try { const env = lib.make(spec.id ?? 'concrete', ov)?.material?.envNode; if (env) pm.envNode = env; } catch { /* no library on this host: the scene's own lights */ }
      m.material = pm; dispose.push(pm); }   // paving, kerbs, joints: fitted colours with a photographed stone laid in (stone-photo.js)
    else if (spec?.id) lib.apply(m, spec.id, spec.overrides ?? {});
    else lib.apply(m, 'plastic-matte');
    if (far) { for (const [k, gg] of splitGeometry(THREE, g, far.keyOf)) { const cell = far.cellFor(k); gg.translate(-cell.c[0], 0, -cell.c[1]); gg.computeBoundingSphere(); gg.computeBoundingBox(); ownGeos.push(gg); const mm = new THREE.Mesh(gg, m.material); mm.name = role; mm.userData.role = role; mm.castShadow = m.castShadow; mm.receiveShadow = m.receiveShadow; cell.near.add(mm); } g.dispose(); m.geometry = null; }
    else group.add(m);
  }
  // crumbs and fallen stones where a stone wall meets the ground
  if (F.debrisOf && o.debris !== false) {
    const d = F.debrisOf(P, { line: o.line ?? params?.line });
    if (d?.lines?.length) {
      const ground = typeof o.ground === 'function' ? o.ground : undefined, inst = d.lines.map((ln) => debrisAlong(ln, { ...d, ground })), all = new Float32Array(inst.reduce((a, v) => a + v.length, 0)); let k = 0;
      for (const v of inst) { all.set(v, k); k += v.length; }
      if (!far) { const dm = debrisMesh({ THREE, TSL }, all, { c1: d.c1, c2: d.c2, age: P.age }); group.add(dm); dispose.push(dm.material, dm.geometry); }
      else {
        // with the tiers the crumbs go to their cell's near level, one instanced mesh a cell sharing the first one's material (8 floats an instance: x, y, z, size, yaw, pitch, roll, tone)
        const by = new Map(); for (let i = 0; i < all.length; i += 8) { const key = far.keyOf(all[i], all[i + 2]); let a = by.get(key); if (!a) by.set(key, (a = [])); a.push(...all.subarray(i, i + 8)); }
        let shared = null;
        for (const [key, a] of by) { const cell = far.cellFor(key), arr = Float32Array.from(a); for (let i = 0; i < arr.length; i += 8) { arr[i] -= cell.c[0]; arr[i + 2] -= cell.c[1]; }
          const dm = debrisMesh({ THREE, TSL }, arr, { c1: d.c1, c2: d.c2, age: P.age }); if (shared) { dm.material.dispose(); dm.material = shared; } else { shared = dm.material; dispose.push(shared); } dispose.push(dm.geometry); cell.near.add(dm); }
      }
    }
  }
  if (F.copesOf && o.copes !== false && (o.lod ?? 0) < 2) {
    const c = F.copesOf(P, { line: o.line ?? params?.line, ground: o.ground });
    if (c?.segs?.length) {
      const sp = c.spec, mp = sp.params ?? {}, ms = masonrySpec(mp, sp.slot ?? 'body', sp.palette ?? null), cs = stoneMaterial({ THREE, TSL }, fromMasonry(ms, mp, { kind: sp.detail, top: (sp.top ?? mp.height ?? 1.4) + 0.35, sun: o.sun, ...(sp.options ?? {}), frameAttr: 'frameN' })), cm = snowCoat({ THREE, TSL }, sp.photo ? photoStone({ THREE, TSL }, cs, sp.photo) : cs); dispose.push(cm);
      for (const sg of c.segs) {
        const r = copeRow({ THREE, TSL }, sg.line, { ...sg.o, material: cm }); dispose.push(r);
        if (!far) { group.add(r.group); continue; }
        // copeRow's cells are THREE.LODs that measure from their own origin (the item's), not the cell: set each at its cell and seat it in its cell's near level (which the tiers hide beyond the near tier)
        for (const lodObj of [...r.group.children]) {
          const c0 = lodObj.position.clone().add(lodObj.levels[0].object.position), cell = here(c0.x, c0.z); lodObj.position.set(c0.x - cell.c[0], 0, c0.z - cell.c[1]);
          for (const lv of lodObj.levels) lv.object.position.set(0, 0, 0); cell.near.add(lodObj);
        }
      }
    }
  }
  // the ferns in the joints and the tufts at the feet: the Library's fern and tuft recipes (gaps/), placed in the stone tile's own gaps; the botany behind them is made once per THREE and shared
  let joints = null;
  if (F.jointsOf && o.joints !== false && (o.lod ?? 0) < 1) {
    const j = F.jointsOf(P, { line: o.line ?? params?.line, ground: o.ground });
    if (j?.spots?.length) { if (!JOINT_ENV.has(THREE)) JOINT_ENV.set(THREE, { THREE, TSL, wind: env.wind }); const je = JOINT_ENV.get(THREE); if (!far) { joints = jointPlants(je, j.spots, { seed: j.seed }); je.botany?.materials?.refreshTables?.(); group.add(joints.group); dispose.push(joints); }
      else {
        // one set of plants a cell, seated in its near level (so the ferns of a far stretch are never drawn); the botany's tables refresh once after all
        const by = new Map(); for (const sp of j.spots) { const key = far.keyOf(sp.x, sp.z); let l = by.get(key); if (!l) by.set(key, (l = [])); l.push(sp); }
        const list = []; for (const [key, spots] of by) { const cell = far.cellFor(key), jp = jointPlants(je, spots, { seed: j.seed }); jp.group.position.set(-cell.c[0], 0, -cell.c[1]); cell.near.add(jp.group); list.push(jp); }
        je.botany?.materials?.refreshTables?.();
        joints = { count: list.reduce((n, q) => n + q.count, 0), tris: list.reduce((n, q) => n + q.tris, 0), cells: list.reduce((n, q) => n + (q.cells ?? 0), 0), update(camera, now) { for (const q of list) q.update(camera, now); }, dispose() { for (const q of list) q.dispose(); } }; dispose.push(joints);
      } }   // refreshTables: the new fern and tuft shapes go into the botany's shape table now, or the cards draw nothing until a host calls update
  }
  const sock = mesh.sockets ?? {}, ext = mesh.bounds, size = [ext.max[0] - ext.min[0], ext.max[1] - ext.min[1], ext.max[2] - ext.min[2]], plants = [];
  if (id === 'furniture-planter' && ['allium', 'lavender', 'geranium'].includes(P.plant) && botany?.flowers && sock.soil) {
    const sc = (P.radius / 0.16) * 1.1, pl = botany.flowers.plant(P.plant, { x: sock.soil.p[0], y: sock.soil.p[1], z: sock.soil.p[2], scale: sc, seed: P.seed }); group.add(pl.group); plants.push(pl);
  }
  // a family with plantsOf (the field boundaries: a hedge's shrubs, its hedgerow trees) grows them through the botany tree recipe: the Library's own plants, never a stand-in
  const bounds = [ext.min.slice(), ext.max.slice()];
  if (F.plantsOf && botany?.tree) for (const q of F.plantsOf(P, { line: o.line ?? params?.line })) {
    const y = (q.y ?? 0) + (typeof o.ground === 'function' ? o.ground(q.x, q.z) : 0), t = botany.tree(q.params, { x: q.x, y, z: q.z, yaw: q.yaw ?? 0, seed: q.seed, shadow: false }), r = Math.min(t.model.radius ?? 1, t.model.height * 0.6);
    if (far && q.role === 'hedge') { const cell = here(q.x, q.z); if (!cell.holder) { cell.holder = new THREE.Group(); cell.holder.position.set(-cell.c[0], 0, -cell.c[1]); cell.near.add(cell.holder); } cell.holder.add(t.group); } else group.add(t.group);   // the shrubs of a hedge belong to their cell's near level; the hedgerow trees stand at every distance
    plants.push(t);
    for (let k = 0; k < 3; k++) { const c = [q.x, y, q.z][k]; bounds[0][k] = Math.min(bounds[0][k], k === 1 ? y : c - r); bounds[1][k] = Math.max(bounds[1][k], k === 1 ? y + t.model.height : c + r); }
  }
  for (let k = 0; k < 3; k++) size[k] = bounds[1][k] - bounds[0][k];
  const api = { id, params: P, group, size, bounds, sockets: sock, mesh, tris: mesh.tris, ms: +(performance.now() - t0).toFixed(1), plants,
    dispose() { for (const m of group.children) { m.geometry?.dispose?.(); } for (const g of ownGeos) g.dispose(); far?.dispose(); for (const d of dispose) d.dispose?.(); for (const p of plants) p.dispose?.(); group.removeFromParent(); } };
  if (sock.bulb) api.bulbAt = sock.bulb.p;
  if (far) api.far = { tris: far.tris, cells: far.cells.size, material: far.material };
  if (joints) { api.joints = { count: joints.count, tris: joints.tris, cells: joints.cells }; api.update = (camera, now) => joints.update(camera, now); }
  return api;
}
