// villas.js: THE HANDED-OVER VILLAS AS OURS. A procedural system for contemporary villas, houses, offices, streets and walk-in interiors (knobs and a seed -> a pure-data plan -> geometry per level -> shared material layers). Its code is theirs, ported as it is (injected THREE and TSL, relative imports only) into sdk/src/onyro/villas/ (recipes/villa, shaders; NOTES.md, READING.md, EXPORTS.md there). Credit: This file is the seam to our app, as organisms.js is for the organisms: VILLAS[id] { load(), label, size: [min, max] m, tris } the registry: the planner reads the same presetsOf(id), metaOf(id) the photo presets and the module's meta fillPlan(items, o) PURE: the house on the land, its plot pad with the pool and court holes, its placeholders filled from the Library as the camera comes near C: { THREE, TSL, renderer, gy, root, camera, wind, make(rec), index(), child(id, over), furn(), loadGlb(url) }; rec: { recipe, params, seed, x, y, z, yaw, s, up, preset }.
import * as VILLA from './villas/recipes/villa/villa.js';
import * as STREET from './villas/recipes/villa/street.js';
import * as PLOTS from './villas/recipes/villa/plots.js';
import * as OFFICE from './villas/recipes/villa/office.js';
import * as ROOM from './villas/recipes/villa/room.js';
import * as MASSING from './villas/recipes/villa/massing.js';
import * as ROOF from './villas/recipes/villa/roof.js';
import * as FACADE from './villas/recipes/villa/facade.js';
import * as INTERIOR from './villas/recipes/villa/interior.js';
import * as SLOTS from './villas/recipes/villa/slots.js';
import * as LIGHT from './villas/recipes/villa/light.js';
import * as GARDEN from './villas/recipes/villa/garden.js';
import * as WEAR from './villas/recipes/villa/wear.js';
import { applySwaps, applyPieces, fitInSlot, slotBox } from './villa-swap.js';
import { lodDrawn } from '../recipes/lod-drawn.js';
import { shadowNear } from '../light/cascades.js';   /* the camera inside the house asks the sun's cascades for a tight first cascade */   /* a piece the LOD service draws for it (a repeated chair) is still there to pick */
export const VILLAS = {
  villa: { label: 'Villa', load: async () => VILLA, size: [8, 60], tris: { hero: 12000, mid: 1600, low: 120, far: 80 }, interior: true },
  /* the typologies (houses, terraces, blocks, towers, offices, mixed use) are the villa recipe with its typology knob; villa-plots fills plot polygons with them */
  'villa-plots': { label: 'Buildings on plots', load: async () => PLOTS, size: [40, 600], tris: { hero: 60000, mid: 12000, low: 2400, far: 900 }, interior: true },
  'villa-street': { label: 'Villa street', load: async () => STREET, size: [60, 900], tris: { hero: 40000, mid: 9000, low: 1800, far: 800 }, interior: false },
  'villa-office': { label: 'Office', load: async () => OFFICE, size: [16, 80], tris: { hero: 14000, mid: 2700, low: 90, far: 50 }, interior: true },
  'villa-room': { label: 'Room', load: async () => ROOM, size: [3, 12], tris: { hero: 30000, mid: 30000, low: 30000, far: 30000 }, interior: true },
  /* the parts of the system, each its own recipe in the playground with its own sections (parts.js partModule) */
  'villa-massing': { label: 'Villa massing', load: async () => MASSING, size: [6, 40], tris: { hero: 8000, mid: 1200, low: 100, far: 60 }, interior: false },
  'villa-roof': { label: 'Villa roof', load: async () => ROOF, size: [6, 40], tris: { hero: 12000, mid: 1200, low: 100, far: 60 }, interior: false },
  'villa-facade': { label: 'Villa facade', load: async () => FACADE, size: [6, 40], tris: { hero: 12000, mid: 1200, low: 100, far: 60 }, interior: false },
  'villa-interior': { label: 'Villa interior', load: async () => INTERIOR, size: [6, 40], tris: { hero: 30000, mid: 1200, low: 100, far: 60 }, interior: true },
  'villa-slots': { label: 'Villa slots', load: async () => SLOTS, size: [6, 40], tris: { hero: 12000, mid: 1200, low: 100, far: 60 }, interior: true },
  'villa-light': { label: 'Villa light', load: async () => LIGHT, size: [6, 40], tris: { hero: 12000, mid: 1200, low: 100, far: 60 }, interior: true },
  'villa-garden': { label: 'Villa garden', load: async () => GARDEN, size: [6, 40], tris: { hero: 12000, mid: 1200, low: 100, far: 60 }, interior: false },
  'villa-wear': { label: 'Villa wear', load: async () => WEAR, size: [6, 40], tris: { hero: 12000, mid: 1200, low: 100, far: 60 }, interior: false },
};
export const isVilla = (recipe) => recipe in VILLAS;
const MOD = { villa: VILLA, 'villa-plots': PLOTS, 'villa-street': STREET, 'villa-office': OFFICE, 'villa-room': ROOM, 'villa-massing': MASSING, 'villa-roof': ROOF, 'villa-facade': FACADE, 'villa-interior': INTERIOR, 'villa-slots': SLOTS, 'villa-light': LIGHT, 'villa-garden': GARDEN, 'villa-wear': WEAR };
const HEX = /^#[0-9a-f]{6}$/i;
const tier = (d) => d.tier ?? 'more';

/** a recipe's schema in the menu's form; the recipe's own sections are the playground's groups (kebab-case), enum strings become enum with options, booleans stay, colours are 'color' */
function tableOf(schema) {
  const out = {};
  for (const [k, d] of Object.entries(schema)) {
    const group = String(d.section ?? 'Style').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const base = { default: d.default, desc: d.desc, tier: tier(d), group, ...(d.words?.length ? { words: d.words } : {}), ...(d.rebuilds ? { rebuilds: d.rebuilds } : {}) };
    if (d.type === 'color' || (d.type === 'string' && HEX.test(String(d.default ?? '')))) out[k] = { type: 'color', ...base };
    else if (d.type === 'boolean') out[k] = { type: 'boolean', ...base };
    else if ((d.type === 'number' || d.type === 'integer') && Number.isFinite(+d.min) && Number.isFinite(+d.max)) out[k] = { type: d.type, min: d.min, max: d.max, step: d.step ?? (d.type === 'integer' ? 1 : (d.max - d.min) / 100), ...(d.unit ? { unit: d.unit } : {}), ...base };
    else if (d.type === 'string' && Array.isArray(d.enum)) out[k] = { type: 'enum', options: d.enum.slice(), ...base };
    else if (d.type === 'string') out[k] = { type: 'string', ...base };
  }
  return out;
}
const TABLES = {};
export const knobTable = (id) => (TABLES[id] ??= tableOf(MOD[id]?.schema ?? {}));
export const VILLA_KNOBS = knobTable('villa'), STREET_KNOBS = knobTable('villa-street'), OFFICE_KNOBS = knobTable('villa-office'), ROOM_KNOBS = knobTable('villa-room');
export const presetsOf = (id) => MOD[id]?.PRESETS ?? {};
export const metaOf = (id) => MOD[id]?.meta ?? null;
export const stylesOf = () => VILLA.STYLES;

/** the size of one villa in metres (what the stage frames and settle uses), from its knobs: the footprint's longer side with the plot, the height */
export function heightOf(recipe, k = {}, plan = null) {
  if (recipe === 'villa-room') return 3;
  if (plan?.volumes?.length) { let top = 0; for (const v of plan.volumes) { const t = (v.y ?? 0) + (v.h ?? 0); if (Number.isFinite(t) && t > top) top = t; } if (top > 0) return Math.max(3, top - (plan.base ?? 0) + 1.2); }   /* a typology sets its own storeys (storeys 0 = the typology default: a tower 14 to 16), so the plan says the height */
  if (recipe === 'villa-street') return 9;
  return Math.max(3, (k.storeys ?? 2) * (k.storeyH ?? 3.4) + 1.2);
}

/* ---------------------------------------------------------------- PLACEHOLDERS -> THE LIBRARY (pure) */
/** the design language of a house: its interior style picks which designer presets answer (modern-luxury: refined timber and bronze, Milanese low modular; minimal: architectural sculptural, Milanese) */
export const LANG = { 'modern-luxury': ['refined timber and bronze', 'milanese low modular', 'sculptural playful'], minimal: ['architectural sculptural', 'milanese low modular', 'refined timber and bronze'] };
/** a placeholder's canonical slot kind to the designer kit's slot tag (the kit's presets carry `slot-<kind>` in the add index) */
export const DESIGNER_KIND = { sofa: 'sofa', armchair: 'armchair', 'lounge-chair': 'lounge-chair', 'dining-chair': 'dining-chair', 'dining-table': 'dining-table', 'coffee-table': 'coffee-table', 'side-table': 'side-table', bedside: 'side-table', bed: 'bed',
  'bar-stool': 'bar-stool', console: 'console', desk: 'desk', 'desk-chair': 'office-chair', 'office-chair': 'office-chair', 'pool-lounger': 'pool-lounger', lounger: 'pool-lounger', 'meeting-table': 'dining-table', 'meeting-chair': 'dining-chair', 'media-unit': 'console', screen: 'partition',
  nightstand: 'side-table', 'outdoor-sofa': 'sofa', 'outdoor-dining': 'dining-table', parasol: 'umbrella', 'desk-cluster': 'desk' };
/* what the Amazon collection answers: the placeholder kind to the product type */
export const ABO_KIND = { rug: 'rug', 'floor-lamp': 'lamp', 'table-lamp': 'lamp', pendant: 'light fixture', chandelier: 'light fixture', 'wall-art': 'wall art', vase: 'decor', bowl: 'decor', tableware: 'decor', bedding: 'pillow', towel: 'decor', toiletries: 'decor', 'plant-floor': 'decor', 'plant-table': 'decor', 'appliance-free': 'decor', 'mirror-free': 'decor' };
/** the garden: placeholder / slot kind to a plant or car family in the add index (matched by the slot's words) */
export const GARDEN_KIND = { 'tree-point': 'tree', tree: 'tree', 'hedge-line': 'hedge', 'shrub-row': 'hedge', shrub: 'shrub', 'bed-area': 'flower', 'pot-plant': 'planter', planter: 'planter', vehicle: 'car', person: 'person' };
/** the garden kinds that stand on the ground (a pot or a raised bed stands on its terrace or its bed, so it keeps the plan's height) */
export const GROUND_KIND = { 'tree-point': 1, tree: 1, 'hedge-line': 1, 'shrub-row': 1, shrub: 1, vehicle: 1 };
/** kinds that are notes for the planner and draw nothing: the lawn is the plot pad, the water edge and the shade note are guides */
export const NOTE_KIND = new Set(['lawn-area', 'lawn', 'water-edge', 'shade-note', 'dog', 'fire-bowl']);

const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const mid = (r) => (Array.isArray(r) ? (r[0] + r[1]) / 2 : +r || 0);
/**
 * fillPlan(items, { lang, index (the add index's presets), fills (fills.json), seed }) -> [{ id, kind, anchor, source: 'designer' | 'abo' | 'plant' | 'car' | 'none', pick: { id, ... }, x, y, z, yaw, size: [w, d, h], why }]
 * items: interiorData().placeholders ({ id, slot, anchor, position, facing, size: [[w], [d], [h]], words, room }) and the plan's garden slots ({ id, type, position, yaw, size: { w, d, h }, words }); positions are the house's own.
 */
export function fillPlan(items, { lang = 'modern-luxury', index = [], fills = null, seed = 1 } = {}) {
  const L = LANG[lang] ?? LANG['modern-luxury'], bySlot = new Map(), out = [];
  for (const p of index) { if (p.family !== 'furniture') continue; for (const t of p.tags ?? []) if (t.startsWith('slot-') && /designer/.test(p.id)) (bySlot.get(t.slice(5)) ?? bySlot.set(t.slice(5), []).get(t.slice(5))).push(p); }
  const plants = (kind) => index.filter((p) => p.family === 'botany' && (kind === 'tree' ? p.kind === 'tree' && (p.h ?? 5) >= 3 && (p.h ?? 5) <= 22 : kind === 'hedge' ? /hedge|box|yew|laurel|privet/.test(p.id) : kind === 'shrub' ? p.kind === 'shrub' || /shrub|bush/.test(p.id) : kind === 'flower' ? p.kind === 'flower' : kind === 'planter' ? /olive|bay|box|fern|palm/.test(p.id) && (p.h ?? 1) < 3 : false));
  const cars = index.filter((p) => p.family === 'vehicles' && /car-(sedan|suv|coupe|hatchback)/.test(p.id));
  for (const it of items) {
    const slot = it.slot ?? it.type, id = it.id, r = hash(id + ':' + seed);
    let size, pos, yaw, anchor = it.anchor ?? 'floor';
    if (Array.isArray(it.size)) { size = [mid(it.size[0]), mid(it.size[1]), mid(it.size[2])]; const f = it.facing ?? [0, 0, 1]; yaw = Math.atan2(f[0], f[2]); pos = it.position; }
    else { size = [mid(it.size?.w), mid(it.size?.d), mid(it.size?.h)]; yaw = it.yaw ?? 0; pos = it.position; }
    const base = { id, kind: slot, anchor, x: pos[0], y: pos[1], z: pos[2], yaw, size, range: Array.isArray(it.size) ? it.size : null, room: it.room ?? null, words: it.words, ground: !!GROUND_KIND[slot] && (it.roomType === 'garden' || it.room === -1) && anchor !== 'planter' };   /* ground = the plan's garden tree, hedge, shrub or car: it stands on the land under it, not on the plan's own slope */
    if (NOTE_KIND.has(slot)) { out.push({ ...base, source: 'none', why: 'a guide: the plot pad is the lawn' }); continue; }
    const dk = DESIGNER_KIND[slot];
    if (dk && bySlot.has(dk)) {
      const all = bySlot.get(dk), rank = (p) => { const n = String(p.name).toLowerCase(), i = L.findIndex((l) => n.startsWith(l)); return i < 0 ? 9 : i; };
      const out2 = /^(outdoor-|parasol)/.test(slot) || (anchor === 'floor' && it.room == null && /outdoor|garden|terrace/.test(String(it.words ?? ''))), pool = all.filter((p) => (/outdoor/.test(p.id) ? 1 : 0) === (out2 || /pool|lounger/.test(slot) ? 1 : 0));
      const use = (pool.length ? pool : all).slice().sort((a, b) => rank(a) - rank(b)), best = use.filter((p) => rank(p) === rank(use[0])), pickP = best[Math.floor(r * best.length)];
      out.push({ ...base, source: 'designer', pick: { id: pickP.id, recipe: pickP.recipe, name: pickP.name }, why: `designer kit slot-${dk}, ${L[rank(pickP)] ?? 'any language'}` }); continue;
    }
    const ak = ABO_KIND[slot];
    if (ak && fills?.abo?.[lang]?.[slot]?.length) { const c = fills.abo[lang][slot]; const pickP = c[Math.floor(r * Math.min(c.length, 4))]; out.push({ ...base, source: 'abo', pick: pickP, why: `Amazon Berkeley Objects ${ak}` }); continue; }
    const gk = GARDEN_KIND[slot];
    if (gk === 'car' && cars.length) { const p = cars[Math.floor(r * cars.length)]; out.push({ ...base, source: 'car', pick: { id: p.id, recipe: p.recipe, name: p.name }, why: 'a car from the vehicles kit' }); continue; }
    if (gk && gk !== 'car' && gk !== 'person') {
      const cand = plants(gk); if (cand.length) {
        const words = String(it.words ?? '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2), hmid = size[2], sc = (p) => (words.some((w) => p.id.includes(w) || (p.tags ?? []).includes(w)) ? -3 : 0) + (gk === 'tree' || gk === 'hedge' || gk === 'shrub' ? Math.abs((p.h ?? 3) - hmid) / Math.max(1, hmid) : 0) + hash(p.id + id) * 0.3;
        const pickP = cand.slice().sort((a, b) => sc(a) - sc(b))[0]; out.push({ ...base, source: 'plant', pick: { id: pickP.id, recipe: pickP.recipe, name: pickP.name, h: pickP.h }, why: `a ${gk} from the botany kit by the slot's words` }); continue;
      }
    }
    out.push({ ...base, source: 'none', why: gk === 'person' ? 'people wait for the people kit slot (not placed here)' : 'no Library item answers this kind yet' });
  }
  return out;
}

/* THE PAD UNDER THE FLOOR: the lawn pad and the land under it sit this far (m, at the house's scale) below the villa's ground floor, so a pool's water (0.12 m under its coping, which is level with the floor) and any sunken court stand above the land in the hole whatever the land's resolution, and the basin below is a bonus */
export const PAD_DROP = 0.25;

/* the interior's placeholders (once the interior is built) and the plan's garden slots (outdoor kinds only: the interior's are the placeholders) */
export function itemsOf(h) {
  const items = [], ID = h.interiorData?.();
  for (const p of ID?.placeholders ?? []) items.push(p);
  for (const s of h.slots?.() ?? []) { if (s.roomType !== 'garden' && s.room !== -1) continue; items.push(s); }
  return items;
}

/*
 * ---------------------------------------------------------------- THE BUILT PLOT
 * The plan's plot is a square lot round the house; the pool, terraces, steps and a wing can stand OUTSIDE it (Sea - Island: pools 14 to 27 m wide past a 40 m plot, a wing at x 20.9 of 20), so a pad and a clear zone cut to the plot left
 * land in the water and grass in the house. builtShapes(plan, margin) = every built thing in the house's frame as a rotated rect grown by margin: volumes, the plan's cuts (pool, sunken court), terrace, steps, plinth, pool, court, paving, pergola.
 * builtBox = their box (house frame) joined with the plot; shapeDist = the distance (house metres) to the nearest shape, 0 inside. Pure:
 */
const BUILT_GARDEN = new Set(['plinth', 'terrace', 'steps', 'pool', 'court', 'paving', 'pergola']);
export function builtShapes(plan, margin = 0.6, only = null) {
  const out = [], add = (cx, cz, w, d, rot = 0, why = '') => { if (only && !only.has(why)) return; if (!(w > 0 && d > 0) || !Number.isFinite(cx + cz)) return; out.push({ cx, cz, hw: w / 2 + margin, hd: d / 2 + margin, c: Math.cos(rot || 0), s: Math.sin(rot || 0), why }); };
  for (const v of plan?.volumes ?? []) add(v.x, v.z, v.w, v.d, v.rot, 'volume');
  for (const c of plan?.cuts ?? []) add(c.x, c.z, c.w, c.d, 0, 'cut ' + (c.why ?? ''));
  for (const g of plan?.garden ?? []) { if (!BUILT_GARDEN.has(g.type)) continue; if (g.x0 != null && g.x1 != null) add((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2, g.x1 - g.x0, g.z1 - g.z0, 0, g.type); else add(g.x, g.z, g.w, g.d, g.rot, g.type); }
  return out;
}
export function shapeDist(shapes, lx, lz) { let m = Infinity; for (const q of shapes) { const dx = lx - q.cx, dz = lz - q.cz, u = q.c * dx - q.s * dz, v = q.s * dx + q.c * dz, a = Math.max(Math.abs(u) - q.hw, 0), b = Math.max(Math.abs(v) - q.hd, 0), d = a || b ? Math.hypot(a, b) : 0; if (d < m) m = d; if (!m) break; } return m; }
export function builtBox(shapes, plot = null) { const b = plot ? { x0: plot.x0, x1: plot.x1, z0: plot.z0, z1: plot.z1 } : { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }; for (const q of shapes) { const ex = Math.abs(q.c) * q.hw + Math.abs(q.s) * q.hd, ez = Math.abs(q.s) * q.hw + Math.abs(q.c) * q.hd; b.x0 = Math.min(b.x0, q.cx - ex); b.x1 = Math.max(b.x1, q.cx + ex); b.z0 = Math.min(b.z0, q.cz - ez); b.z1 = Math.max(b.z1, q.cz + ez); } return b; }
export const HARD_MARGIN = 0.05, HARD_SOFT = 0.5, APRON_DEFAULT = 8, CLEAR_MARGIN = 0.6, CLEAR_SOFT = 1.2, PAD_BUILT_MARGIN = 3;
/** the pad's box in the house frame: the plot joined with everything built, each 3 m wider (the pool's basin needs its wall inside the pad) */
export const padPlotOf = (plan) => (plan?.plot ? builtBox(builtShapes(plan, PAD_BUILT_MARGIN), plan.plot) : null);

/*
 * ---------------------------------------------------------------- THE LEVEL PLOT
 * padStrokes({ plot, cuts }, level, toWorld, poolDepth) -> the flatten strokes of a land stamp (sdk/src/recipes/terrain/land-brush.js, feature 'flatten' with an absolute level):
 * ONE stroke that walks the plot in rows, its width scaled to the plot (flat to 0.55 of it, gone at 1.2 of it: a falloff of 0.65 r, 3 to 8 m), at the villa's ground; then one small stroke per pool or court hole, a basin poolDepth below. toWorld([x, z]) -> [x, z] puts the house's frame on the land.
 */
export function padStrokes({ plot, cuts = [] }, level, toWorld, poolDepth = 1.2, dh = 0) {
  const PL = plot ?? { x0: -20, x1: 20, z0: -20, z1: 20 }, w = PL.x1 - PL.x0, d = PL.z1 - PL.z0, W = Math.min(30, Math.max(Math.min(12, Math.max(4.5, Math.min(w, d) * 0.2)) * 0.65, 2.6 * dh)), r = W / 0.65, step = Math.min(0.7 * r, 9), lip = Math.max(0, (0.55 * r - 2) / 1.42), L = { x0: PL.x0 + Math.min(lip, w / 2), x1: PL.x1 - Math.min(lip, w / 2), z0: PL.z0 + Math.min(lip, d / 2), z1: PL.z1 - Math.min(lip, d / 2) };   /* the falloff W is a few metres on a gentle slope and widens with the height the land is moved (dh), so the bank stays under about 35 degrees; the flat reaches 2 m past the plot */
  const rows = (x0, x1, z0, z1, st) => { const nz = Math.max(1, Math.ceil((z1 - z0) / st)), pts = []; for (let i = 0; i <= nz; i++) { const z = z0 + (z1 - z0) * (nz ? i / nz : 0), nx = Math.max(1, Math.ceil((x1 - x0) / st)), row = []; for (let j = 0; j <= nx; j++) row.push([x0 + (x1 - x0) * j / nx, z]); if (i % 2) row.reverse(); pts.push(...row); } return pts; };
  const m = (p) => { const q = toWorld(p); return [+q[0].toFixed(2), +q[1].toFixed(2)]; };
  const out = [{ pts: rows(L.x0, L.x1, L.z0, L.z1, step).map(m), r: +r.toFixed(2), strength: 1, feature: 'flatten', level: +level.toFixed(3) }];
  for (const c of cuts) { if (c.shape && c.shape !== 'rect' && c.shape !== 'round') continue;
    /* a basin: its wall is as wide as the hole is (a falloff of 0.65 r, 1 to 2.6 m), the hole is cut to the plot less its own reach so the wall never leaves the plot, and the path sits half a wall inside the edge */
    const rr = Math.min(4, Math.max(1.4, Math.min(c.w, c.d) * 0.15)), reach = 1.7 * rr, ax = Math.max(c.x - c.w / 2, PL.x0 + reach), bx = Math.min(c.x + c.w / 2, PL.x1 - reach), az = Math.max(c.z - c.d / 2, PL.z0 + reach), bz = Math.min(c.z + c.d / 2, PL.z1 - reach);
    if (bx - ax < 0.5 || bz - az < 0.5) continue; const ins = 0.875 * rr, cx = (ax + bx) / 2, cz = (az + bz) / 2, hw = Math.max(0, (bx - ax) / 2 - ins), hd = Math.max(0, (bz - az) / 2 - ins);
    out.push({ pts: rows(cx - hw, cx + hw, cz - hd, cz + hd, rr * 0.7).map(m), r: +rr.toFixed(2), strength: 1, feature: 'flatten', level: +(level - (c.depth ?? poolDepth)).toFixed(3) }); }
  return out;
}

/* ---------------------------------------------------------------- THE BUILDER'S MAKER */
export async function makeVillaItem(C, rec) {
  const { THREE, TSL } = C, O = VILLAS[rec.recipe]; if (!O) throw new Error('no villa recipe ' + rec.recipe);
  const M = await O.load(), P = { ...(rec.preset?.knobs ?? rec.preset?.params ?? {}), ...(rec.params ?? {}) }; delete P.seed;
  /* THE NIGHT IS THE SCENE'S: a preset carries a night between 0 and 1 for its own picture (dusk, evening lamps) and the low and far blocks glow lampCol x lit x night, so every dusk preset lit its windows at noon. night 0 above 2 degrees, 1 below -8 (nightOf), written into the house when it is made and again when the sun moves; rec.params.nightFollowsScene false keeps the preset's own night. */
  const follow = rec.params?.nightFollowsScene !== false && !!C.getLook, nightOf = () => { const el = C.getLook?.()?.atmosphere?.sunElevation; if (!Number.isFinite(el)) return null; return Math.round(Math.min(1, Math.max(0, (2 - el) / 10)) * 100) / 100; };
  if (follow) { const n = nightOf(); if (n != null) P.night = n; }
  /* the room lamps follow the sun more gently than the windows: dimmed by day (the villa's lampDay), full from about 20 degrees down to dusk (villa.js setLampLight) */
  /*
 * the lamps were at 43 % there (20 deg down to dusk). A house turns its
 * lights on as the afternoon turns gold: full from 15 deg down, rising from 35 deg (lampDay above it)
 */
  const duskOf = () => { const el = C.getLook?.()?.atmosphere?.sunElevation; if (!Number.isFinite(el)) return null; const t = Math.min(1, Math.max(0, (35 - el) / 20)); return Math.round(t * t * (3 - 2 * t) * 100) / 100; };
  /*
 * every interior wall and floor
 * with no sun, no sky and no bounce still read 0.18 of its 0.22 (the plaster 0.30 of 0.37), the probes' light came in at 0.18 of itself, and the traced still (which cannot see an
 * emissive node) read 0.054. elsewhere as before
 */
  if (P.previewLight == null && globalThis.BUILD?.gi?.on === true) P.previewLight = false;
  const seed = Math.max(1, (rec.seed ?? rec.params?.seed ?? 1) | 0), wind = undefined;
  const h = M.create({ THREE, TSL, renderer: C.renderer, seed, params: { ...P, slotProxies: false }, wind });
  const outer = new THREE.Group(); outer.name = O.label; outer.add(h.object); C.root?.add(outer);
  const X = { x: rec.x, y: rec.y ?? 0, z: rec.z, yaw: rec.yaw ?? 0, s: rec.s ?? 1, up: rec.up ?? null }; let K = 0.02;
  const qa = new THREE.Quaternion(), up0 = new THREE.Vector3(0, 1, 0), upV = new THREE.Vector3();
  const apply = () => { outer.position.set(X.x, X.y, X.z); outer.quaternion.setFromAxisAngle(up0, X.yaw); if (X.up) { qa.setFromUnitVectors(up0, upV.set(X.up[0], X.up[1], X.up[2]).normalize()); outer.quaternion.premultiply(qa); }
    const s = X.s; outer.scale.set(s * (0.85 + 0.15 * K), s * Math.max(0.02, K), s * (0.85 + 0.15 * K)); }; apply();
  const camera = C.camera, lang = P.interiorStyle ?? h.knobs?.interiorStyle ?? 'modern-luxury';
  let inT = 0; const inBox = { b: new THREE.Box3(), n: -1, on: false, id: 'villa:' + Math.random().toString(36).slice(2) };
  const F = { group: new THREE.Group(), made: [], queue: null, plan: null, busy: false, done: false, kinds: {}, errors: [], gen: 0, freed: 0, asked: new Map(), back: new Map() }; F.group.name = 'villa-fills'; outer.add(F.group);
  const SW = { ...(rec.swaps ?? {}) };
  const PC = { ...(rec.pieces ?? {}) };   /* piece id -> { x, y, z, yaw, up, s, removed } (rec.pieces, villa-swap.js pieceRec), laid on after the swaps */
  /*
 * a moved piece: The LOD service follows
 * the source's world matrix (lod-service.js sync), so an adopted (instanced) piece moves with it; nothing else is built again
 */
  const Y1 = new THREE.Vector3(0, 1, 0), MU = new THREE.Vector3(), MQ = new THREE.Quaternion(), MQ2 = new THREE.Quaternion(), MM = new THREE.Matrix4(), MT = new THREE.Matrix4();
  const qOf = (yaw, up, out) => { out.setFromAxisAngle(Y1, yaw || 0); if (up) out.premultiply(MQ2.setFromUnitVectors(Y1, MU.set(up[0], up[1], up[2]).normalize())); return out; };
  function moveWrap(wrap, mv) {
    const b = wrap.userData.base;
    if (!mv || !b) { wrap.position.set(0, 0, 0); wrap.quaternion.identity(); wrap.scale.set(1, 1, 1); }
    else { const s = mv.s ?? 1; MM.makeTranslation(-b.x, -b.y, -b.z).premultiply(MT.makeRotationY(-b.yaw)).premultiply(MT.makeScale(s, s, s)).premultiply(MT.makeRotationFromQuaternion(qOf(mv.yaw, mv.up, MQ))).premultiply(MT.makeTranslation(mv.x, mv.y, mv.z)); MM.decompose(wrap.position, wrap.quaternion, wrap.scale); }
    wrap.updateMatrixWorld(true);
  }
  const RCF = new THREE.Raycaster(), PA = new THREE.Vector3(), PB = new THREE.Vector3(), PD = new THREE.Vector3();
  const opaque = (x) => lodDrawn(x.object) && ![].concat(x.object.material ?? []).some((m) => m?.transparent || m?.transmission > 0 || /glass/i.test(m?.name ?? ''));
  /** the first opaque surface of the house itself on the segment a -> b (house frame), or null */
  function houseHit(a, b) {
    outer.updateMatrixWorld(true); PA.set(a[0], a[1], a[2]); F.group.localToWorld(PA); PB.set(b[0], b[1], b[2]); F.group.localToWorld(PB); const len = PA.distanceTo(PB); if (len < 1e-4) return null;
    RCF.set(PA, PD.copy(PB).sub(PA).normalize()); RCF.near = 0; RCF.far = len; const hit = RCF.intersectObject(h.object, true).find(opaque) ?? null; if (!hit) return null;
    const q = F.group.worldToLocal(hit.point.clone()); return { point: [q.x, q.y, q.z], t: hit.distance / len, name: hit.object.name || hit.object.parent?.name || 'a wall' };
  }
  let fillsJson = null, idx = null, tFill = -1e9, disposed = false, goneT = 0;
  /* THE GROUND UNDER A FILL: the base goes on the higher of the land and the pad under the tree, found in world space through the house's matrix at full size (not the grow-in scale) and taken back into the house's frame. G.fn = the land, G.on = false puts the plan's height back */
  const padDrop = Number.isFinite(+rec.params?.padDrop) ? Math.max(0, +rec.params.padDrop) : PAD_DROP;
  const G = { fn: C.gy ?? null, on: true }, MF = new THREE.Matrix4(), MI = new THREE.Matrix4(), VW = new THREE.Vector3(), SF = new THREE.Vector3();
  const onPad = (lx, lz) => { if (!pad) return false; const PL = h.plan?.plot; if (PL && (lx < PL.x0 || lx > PL.x1 || lz < PL.z0 || lz > PL.z1)) return false; for (const c of h.cuts?.() ?? []) if (Math.abs(lx - c.x) < c.w / 2 && Math.abs(lz - c.z) < c.d / 2) return false; return true; };
  const groundLocalY = (lx, lz, ly) => {
    if (!G.fn) return ly; MF.compose(outer.position, outer.quaternion, SF.set(X.s, X.s, X.s)); MI.copy(MF).invert();
    VW.set(lx, ly, lz).applyMatrix4(MF); const wx = VW.x, wz = VW.z; let g = G.fn(wx, wz); if (!Number.isFinite(g)) return ly;
    if (onPad(lx, lz)) { VW.set(lx, 0.01 - padDrop, lz).applyMatrix4(MF); g = Math.max(g, VW.y); }
    return VW.set(wx, g, wz).applyMatrix4(MI).y;
  };
  const place = (obj, f, box) => {
    /* the fill is fitted to its placeholder: base on the surface it stands on (floor, table top, worktop), centred on the wall or hung from the ceiling; the product is scaled to the placeholder's size, a designer piece stays its own size */
    obj.updateMatrixWorld(true); const b = box ?? new THREE.Box3().setFromObject(obj), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    let s = 1; if (f.fit) { const ry = obj.rotation.y; obj.rotation.y = 0; obj.updateMatrixWorld(true); const b0 = new THREE.Box3().setFromObject(obj), z0 = b0.getSize(new THREE.Vector3()); obj.rotation.y = ry; obj.updateMatrixWorld(true); const native = [z0.x, z0.y, z0.z].map((v) => +v.toFixed(3)), fit = fitInSlot(native, f, { plan: F.plan ?? [], source: f.source }); f.fitted = { native, box: slotBox(f), ...fit }; s = fit.s; }   /* a swapped piece keeps its own size, fitted by the slot's footprint, giving way only to walls and neighbours (villa-swap.js fitInSlot) */
    else if (f.source === 'abo') { const w = Math.max(sz.x, sz.z, 1e-3), W = Math.max(f.size[0], f.size[1], 0.05); s = f.kind === 'rug' ? Math.min(f.size[0] / Math.max(sz.x, 1e-3), f.size[1] / Math.max(sz.z, 1e-3)) : Math.min(W / w, (f.size[2] || 9) / Math.max(sz.y, 1e-3)) * 1.0; s = Math.min(3, Math.max(0.2, s)); }
    obj.scale.multiplyScalar(s); obj.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(obj), c2 = b2.getCenter(new THREE.Vector3());
    let fy = f.y; if (f.ground && G.on) fy = groundLocalY(f.x, f.z, f.y);   /* the base on the land (or the plot pad) under it, whatever the slope, at the house's full size */
    let dy = f.anchor === 'wall' ? f.y - c2.y : f.anchor === 'ceiling' ? f.y - b2.max.y : fy - b2.min.y; if (!Number.isFinite(dy)) dy = fy;   /* an empty box (a tree still drawn by the LOD service) must not send it to NaN */
    const sh = f.fit ? f.fitted?.shift ?? [0, 0] : [0, 0];   /* a wall-backed piece deeper than its slot keeps its back on the slot's back line */
    obj.position.add(new THREE.Vector3(f.x + sh[0] - c2.x, dy, f.z + sh[1] - c2.z)); obj.updateMatrixWorld(true);
  };
  /* every piece's geometry, materials and textures (a collection model's BC7 maps) go back to the card when the villa drops its interior; the plan is read again on the next visit and the pieces are built again, nearest first. gen: a piece still loading when the interior drops is freed as it arrives. */
  const freeObj = (root, all) => root.traverse((o) => { o.geometry?.dispose?.(); if (!all) return; for (const m of [].concat(o.material ?? [])) { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose?.(); } });
  function releaseFills() { F.gen++; for (const m of F.made) { try { m.dispose?.(); if (m.glb) freeObj(m.wrap, true); } catch (e) { console.warn('villa fill release', e); } m.wrap.removeFromParent(); F.freed++; } F.made = []; F.plan = null; F.queue = null; F.done = false; F.kinds = {}; }
  /** gone(): the piece was given up while it loaded (another one was asked for in its slot since): what comes in late is freed, never shown */
  async function build1(f, gone = null) {
    const gen = F.gen; let obj = null, dispose = null, glb = false;
    if (f.source === 'designer' || f.source === 'plant' || f.source === 'car') {
      const hh = await C.child(f.pick.id, { yaw: 0 }); if (!hh) return null; hh.setGrow?.(1); obj = hh.group; obj.removeFromParent(); dispose = () => hh.dispose?.();
      if (f.source !== 'designer') { obj.rotation.y = f.yaw; } else obj.rotation.y = f.yaw;
    } else if (f.source === 'abo') {
      const g = await C.loadGlb(`${globalThis.BUILD?.saveUrl ?? ''}/library/f/prop/${f.pick.id}/Q1.glb`); if (!g) return null; obj = new THREE.Group(); obj.add(g.scene ?? g); obj.rotation.y = f.yaw; glb = true; dispose = () => (g.scene ?? g).traverse((o) => { o.geometry?.dispose?.(); });
    }
    if (!obj) return null; if (gen !== F.gen || disposed || gone?.()) { try { dispose?.(); if (glb) freeObj(obj, true); } catch (e) { /* freed */ } return null; }   /* the interior dropped while it loaded */
    obj.position.set(0, 0, 0); const wrap = new THREE.Group(); wrap.add(obj); wrap.userData.fill = f.id; wrap.userData.villaPiece = { fill: f.id, kind: f.kind, swap: f.swap?.id ?? null };
    wrap.updateMatrixWorld(true); place(obj, f);   /* placed while it hangs free, so its world box is the house's own frame; then it joins the fills */
    { const bb = new THREE.Box3().setFromObject(wrap), bc = bb.getCenter(new THREE.Vector3()), okB = !bb.isEmpty() && Number.isFinite(bc.x); wrap.userData.base = okB ? { x: bc.x, y: bb.min.y, z: bc.z, yaw: f.yaw ?? 0 } : { x: f.x, y: f.y, z: f.z, yaw: f.yaw ?? 0 }; }   /* where it stands in its slot, the point a move starts from */
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); F.group.add(wrap); moveWrap(wrap, f.move ?? null); F.made.push({ wrap, dispose, f, glb }); return wrap;
  }
  /* after 45 s it is told off (tell) and answers null, so an undo of a villa always ends */
  const built = (f, gone, tell) => { let tm = 0; return Promise.race([build1(f, gone), new Promise((r) => { tm = setTimeout(() => { tell(); F.errors.push(f.id + ': did not come'); r(null); }, 45000); })]).finally(() => clearTimeout(tm)); };
  const lp = new THREE.Vector3();
  const nearestFirst = () => { if (!F.queue?.length || !camera) return; outer.updateMatrixWorld(true); lp.copy(camera.position); outer.worldToLocal(lp); F.queue.sort((a, b) => Math.hypot(a.x - lp.x, a.z - lp.z) - Math.hypot(b.x - lp.x, b.z - lp.z)); };
  async function pump(dt, interior) {
    if (F.busy || disposed) return; F.busy = true;
    try {
      if (!F.plan) {
        fillsJson ??= await fetch('/sdk/src/onyro/villas/fills.json').then((r) => r.json()).catch(() => null); idx ??= [...(await C.index()).values()];
        const items = itemsOf(h); if (!items.length || (O.interior && !h.interiorData?.())) { if (!items.length && (!O.interior || h.interiorData?.())) F.done = true; F.busy = false; return; }   /* a built house with nothing to fill is done (the page's settle waits on F.done) */
        F.plan = fillPlan(items, { lang, index: idx, fills: fillsJson, seed }); applySwaps(F.plan, SW); applyPieces(F.plan, PC); F.queue = F.plan.filter((f) => f.source !== 'none' && !f.removed); for (const f of F.plan) F.kinds[f.source] = (F.kinds[f.source] ?? 0) + 1;
      }
      if (F.queue.length) { nearestFirst(); const batch = F.queue.splice(0, 4); await Promise.all(batch.map(async (f) => { try { await build1(f); } catch (e) { F.errors.push(f.id + ': ' + (e?.message ?? e)); } })); } else F.done = true;
    } finally { F.busy = false; }
  }
  const pad = (() => {
    const cuts = h.cuts?.() ?? [], pl = h.plan, PL = pl?.plot ?? { x0: -20, x1: 20, z0: -20, z1: 20 };
    if (!cuts.length || rec.recipe === 'villa-street' || rec.recipe === 'villa-room') return null;
    const sh = new THREE.Shape(); sh.moveTo(PL.x0, -PL.z0); sh.lineTo(PL.x1, -PL.z0); sh.lineTo(PL.x1, -PL.z1); sh.lineTo(PL.x0, -PL.z1); sh.closePath();   /* shape y is minus world z after rotateX */
    for (const c of cuts) { if (c.shape !== 'rect' && c.shape !== 'round' && c.shape) continue; const hp = new THREE.Path(), w = c.w / 2, d = c.d / 2; hp.moveTo(c.x - w, -(c.z - d)); hp.lineTo(c.x + w, -(c.z - d)); hp.lineTo(c.x + w, -(c.z + d)); hp.lineTo(c.x - w, -(c.z + d)); hp.closePath(); sh.holes.push(hp); }
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(P.lawnColour ?? '#7f8a63'), roughness: 1, metalness: 0 })); m.name = 'villa-plot-pad'; m.position.y = 0.01 - padDrop; m.receiveShadow = true; outer.add(m); return m;
  })();
  /* THE LEVEL PLOT: the villa's ground is a level pad on the land, its plot and a falloff; the land is stamped (C.land.stamp, web/build-add-land.js) when the villa is made, again when it moves (after 300 ms at rest, at the land's own height there), and taken out when it goes (undo of the place, delete) */
  const LAND = C.land ?? null, sid = String(rec.id ?? 'villa-' + rec.recipe + '-' + Math.round(X.x) + '-' + Math.round(X.z)), noPlot = rec.recipe === 'villa-street' || rec.recipe === 'villa-room' || rec.params?.levelPlot === false;
  const stampPlot = async () => {
    if (!LAND || noPlot || disposed) return null; const pl = padPlotOf(h.plan); if (!pl) return null;   /* the pad covers the whole built plot (padPlotOf), not only the plan's square lot */ outer.updateMatrixWorld(true); MF.compose(outer.position, outer.quaternion, SF.set(X.s, X.s, X.s));
    const toW = (p) => { VW.set(p[0], 0, p[1]).applyMatrix4(MF); return [VW.x, VW.z]; };
    /* the height the land is moved by: the villa's ground against the land on the plot's edge and 10 m past it (before the stamp is put in) */
    let dh = 0; if (C.gy) for (const o of [0, 10]) for (let i = 0; i < 24; i++) { const t = i / 24, u = t * 4 % 1, side = Math.floor(t * 4), q = side === 0 ? [pl.x0 - o + u * (pl.x1 - pl.x0 + 2 * o), pl.z0 - o] : side === 1 ? [pl.x1 + o, pl.z0 - o + u * (pl.z1 - pl.z0 + 2 * o)] : side === 2 ? [pl.x1 + o - u * (pl.x1 - pl.x0 + 2 * o), pl.z1 + o] : [pl.x0 - o, pl.z1 + o - u * (pl.z1 - pl.z0 + 2 * o)], w2 = toW(q), g = C.gy(w2[0], w2[1]); if (Number.isFinite(g)) dh = Math.max(dh, Math.abs(g - X.y)); }
    return LAND.stamp(sid, padStrokes({ plot: pl, cuts: rec.params?.poolBasin === false ? [] : h.cuts?.() ?? [] }, X.y - padDrop * X.s, toW, 1.2, dh));
  };
  /* THE CLEAR ZONE: every carpet row inside the plot is out (web/build-recipes.js clearZone), except where a stroke was painted after the villa was placed (allowances, kept in rec.grown so a save keeps them); a move remakes the zone, the villa going takes it away and the same rows come back */
  const zoneP = new THREE.Vector3(), allowOf = (g) => (g ?? []).map((a) => (a.length === 3 ? { x: a[0], z: a[1], r: a[2] } : { x0: a[0], z0: a[1], x1: a[2], z1: a[3] })), allow = allowOf(rec.grown), keepAllow = (a) => { const p = (v) => Math.round(v * 100) / 100; rec.grown = allow.map((o) => (o.r != null ? [p(o.x), p(o.z), p(o.r)] : [p(o.x0), p(o.z0), p(o.x1), p(o.z1)])); };
  /* the zone is what is BUILT (builtShapes: volumes, pool, terraces, steps, court, paving, each 0.6 m wider), not the square lot: inside it every carpet row is out, over CLEAR_SOFT beyond it the rows thin out (inside() is the clear amount 0 to 1, like city-ground's edge), and the lawn apron (knob apron, metres, 0 = off) shortens the blades round it (lawn(x, z) 0 to 1; the carpet engine caps the height to about 0.1 m). A stroke painted after the villa stays, soft edge and lawn too. Distances are in house metres times the house's scale. */
  const zoneSpec = () => { const pl = h.plan?.plot; if (!pl || !LAND?.clear || noPlot) return null; const SH = builtShapes(h.plan, CLEAR_MARGIN); if (!SH.length) return null; outer.updateMatrixWorld(true);
    const M = new THREE.Matrix4().compose(outer.position, outer.quaternion, new THREE.Vector3(X.s, X.s, X.s)), Mi = M.clone().invert(), apron = Math.max(0, Number.isFinite(+P.apron) ? +P.apron : APRON_DEFAULT), reach = (CLEAR_SOFT + apron) / Math.max(0.2, X.s), B = builtBox(SH, null), box = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    for (const [a, b] of [[B.x0 - reach, B.z0 - reach], [B.x1 + reach, B.z0 - reach], [B.x1 + reach, B.z1 + reach], [B.x0 - reach, B.z1 + reach]]) { zoneP.set(a, 0, b).applyMatrix4(M); box.x0 = Math.min(box.x0, zoneP.x); box.x1 = Math.max(box.x1, zoneP.x); box.z0 = Math.min(box.z0, zoneP.z); box.z1 = Math.max(box.z1, zoneP.z); }
    const q = new THREE.Vector3(), dW = (x, z) => { q.set(x, X.y, z).applyMatrix4(Mi); return shapeDist(SH, q.x, q.z) * X.s; };
    const HS = builtShapes(h.plan, HARD_MARGIN, new Set(['volume'])), dH = (x, z) => { q.set(x, X.y, z).applyMatrix4(Mi); return shapeDist(HS, q.x, q.z) * X.s; };   /* the HARD footprint is the house's volumes, walls to walls, with a 0.5 m soft edge outside; a stroke painted after the villa never wins over it unless Plants inside is on (rec.params.plantsInside) */
    return { box, allow, onAllow: keepAllow, shapes: SH.length, dist: dW, hard: HS.length ? (x, z) => { const d = dH(x, z); return d <= 0 ? 1 : d >= HARD_SOFT ? 0 : 1 - d / HARD_SOFT; } : null, open: () => rec.params?.plantsInside === true, ask: { name: () => 'this building', asked: () => rec.params?.plantsInside !== undefined, answer: (yes) => { rec.params = { ...(rec.params ?? {}), plantsInside: !!yes }; P.plantsInside = !!yes; clearZ(); } }, inside: (x, z) => { const d = dW(x, z); return d <= 0 ? 1 : d >= CLEAR_SOFT ? 0 : 1 - d / CLEAR_SOFT; }, lawn: apron > 0 ? (x, z) => { const d = dW(x, z); if (d >= apron) return 0; const t = Math.min(1, Math.max(0, (d - apron * 0.5) / (apron * 0.5))); return 1 - t * t * (3 - 2 * t); } : null }; };
  const clearZ = () => { try { const s = zoneSpec(); if (s) LAND.clear(sid, s); } catch (e) { console.warn('villa clear zone', e); } };
  clearZ();
  /* a saved level plot stands on its saved pad level from the first frame (LAND.savedLevel), so the villa does not hop when the stamp is checked 2 s later; the pin ends at the first move or after 8 s */
  let pinY = null; const pinUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 8000; { const lv = noPlot ? null : LAND?.savedLevel?.(sid); if (Number.isFinite(lv)) { pinY = lv; X.y = lv; apply(); } }
  let stampP = stampPlot()?.catch?.((e) => { console.warn('level plot', e); return null; }), mv = null, mvAt = [X.x, X.y, X.z, X.yaw, X.s];
  const restamp = () => { mv = null; clearZ(); mvAt = [X.x, X.y, X.z, X.yaw, X.s]; stampP = (async () => { await stampP; if (disposed || !LAND) return null; await LAND.unstamp(sid); const base = C.gy ? C.gy(X.x, X.z) : X.y; if (Number.isFinite(base)) { X.y = base; apply(); } return stampPlot(); })().catch((e) => { console.warn('level plot', e); return null; }); };
  let tick = 0, tNight = 0;
  const item = {
    group: outer, X, xf: { lift: true }, villa: h, params: P, fills: F, ground: G,
    heightM: () => heightOf(rec.recipe, h.knobs ?? P, h.plan),
    setGrow(g) { K = g; apply(); },
    setXform(p) { if (pinY != null) { if (('x' in p && p.x !== X.x) || ('z' in p && p.z !== X.z) || performance.now() > pinUntil) pinY = null; else if ('y' in p) p = { ...p, y: pinY }; } Object.assign(X, p); apply(); if (LAND && !noPlot && (X.x !== mvAt[0] || X.z !== mvAt[2] || X.yaw !== mvAt[3] || X.s !== mvAt[4])) { clearTimeout(mv); mv = setTimeout(restamp, 300); } },
    plotStamped: () => stampP ?? Promise.resolve(null), padPlot: () => padPlotOf(h.plan), clearInfo: () => { try { return zoneSpec(); } catch { return null; } }, builtShapes: () => builtShapes(h.plan, CLEAR_MARGIN),
    update(now, dt) {
      h.update(Math.min(0.1, dt || 0.016), camera); tick += dt || 0.016;
      if (follow && (tNight += dt || 0.016) > 1) { tNight = 0; const n = nightOf(); if (n != null && n !== P.night) { P.night = n; h.set?.({ night: n }); } const dk = duskOf(); if (dk != null) h.setLampLight?.(dk); }
      if (!F.done && tick > 0.25 && K > 0.95 && O.interior) { tick = 0; const st = h.stats(), near = st.level === 'hero' || st.level === 'mid'; if (near) { if (!h.interiorData?.() && st.dist < (h.knobs?.interiorNear ?? 42)) h.interiorNow?.(); else pump(dt); } }
      if (F.made.length && !h.interiorData?.()) { if ((goneT += dt || 0.016) > 1.5) { goneT = 0; releaseFills(); } } else goneT = 0;
      const st = F.group.visible; const want = !!h.interiorData?.() && h.stats().level === 'hero'; if (st !== want) F.group.visible = want;
      /*
 * while the camera stands inside this house with its rooms shown, the sun's first cascade ends 8 m out
 * (light/cascades.js shadowNear), so the furniture's sun shadows are drawn at under a centimetre a texel; checked twice a second, the box made again when the pieces change
 */
      if ((inT += dt || 0.016) > 0.5) { inT = 0; let inside = false;
        if (want && camera) { if (inBox.n !== F.made.length) { inBox.n = F.made.length; inBox.b.makeEmpty(); const g = h.groups?.().hero; if (g) inBox.b.setFromObject(g); } inside = !inBox.b.isEmpty() && inBox.b.containsPoint(camera.position); }
        if (inside !== inBox.on) { inBox.on = inside; shadowNear(inBox.id, inside ? 8 : 0); } }
    },
    /*
 * what this house is still building where the camera
 * is, or null: the interior's slices (walls, ceilings, lamps), then the furniture, while the camera is near enough for them (the update's own test).
 * (sdk/src/lens/settled.js builderSettled 'building') waits on it, so the settle, the still and Lamp shadows come only once the rooms stand
 */
    loading() {
      if (disposed || K < 0.95 || !O.interior) return null; const J = h._job?.(); if (J?.job || J?.pending) return 'interior';
      const st = h.stats(), near = st.level === 'hero' || st.level === 'mid'; if (!near || !h.interiorData?.() || F.done) return null;
      return 'furniture';
    },
    stats: () => ({ ...h.stats(), fills: { made: F.made.length, freed: F.freed, planned: F.plan?.length ?? 0, kinds: F.kinds, errors: F.errors.length } }),
    fillReport: () => ({ plan: F.plan, made: F.made.map((m) => m.f.id), errors: F.errors }),
    /*
 * THE PIECES. pieceAt(raycaster) is the nearest made fill under the ray that no wall of the
 * house hides (glass and hidden levels never hide it); piece(id) its plan entry and world box; swapPiece(id, swap | null) puts a Library item in its slot (built before the old one goes, so nothing blinks) or the original back
 */
    pieceAt(rc) {
      if (!F.group.visible || !F.made.length) return null; const hits = rc.intersectObjects(F.made.map((m) => m.wrap), true); if (!hits.length) return null;
      const shown = lodDrawn, hit = hits.find((x) => shown(x.object)); if (!hit) return null;   /* a repeated piece is drawn by the LOD service and hidden itself; it counts as shown */
      let w = hit.object; while (w && !w.userData?.villaPiece) w = w.parent; if (!w) return null;
      const far0 = rc.far; rc.far = Math.max(0, hit.distance - 0.04); let wall = null; try { wall = rc.intersectObject(h.object, true).find((x) => shown(x.object) && ![].concat(x.object.material ?? []).some((m) => m?.transparent || m?.transmission > 0 || /glass/i.test(m?.name ?? ''))) ?? null; } finally { rc.far = far0; }
      if (wall) return null; const f = F.plan?.find((p) => p.id === w.userData.villaPiece.fill) ?? null; return f ? { fill: f.id, kind: f.kind, room: f.room, dist: hit.distance, point: hit.point.clone(), f } : null;
    },
    piece(id) { const f = F.plan?.find((p) => p.id === id) ?? null, m = F.made.find((x) => x.f.id === id) ?? null; return f ? { f, made: !!m, wrap: m?.wrap ?? null, box: m ? new THREE.Box3().setFromObject(m.wrap) : null, swap: SW[id] ?? null, over: PC[id] ?? null } : null; },
    swaps: () => ({ ...SW }),
    async swapPiece(id, s) { const all = { ...SW }; if (s) all[id] = s; else delete all[id]; return item.setSwaps(all); },
    /*
 * the whole swap list at once (a refurnished room or villa, its undo, Original for all); every changed slot is built again, four at a time, each new piece before its old one goes.
 * step() after each piece (a sign of life); a slot asked for again while its piece loads belongs to the newer ask: the older one stops there. failed: the slots whose piece could not be built
 */
    async setSwaps(all, step = null) {   /* a piece that does not come in 45 s counts as not built; when it still comes it is freed (built) */
      for (const k of Object.keys(SW)) delete SW[k]; Object.assign(SW, all ?? {}); if (!F.plan) return { ok: true, later: true, changed: [] };
      const changed = applySwaps(F.plan, SW), ask = {}, failed = []; for (const fid of changed) F.asked.set(fid, ask);
      const one = async (fid) => {
        const gone = () => F.asked.get(fid) !== ask; if (gone()) return; const f = F.plan.find((p) => p.id === fid), old = F.made.find((x) => x.f.id === fid); if (!old) return;   /* not made yet: the queue builds the new one when the camera comes near */
        let w = null; let slow = false; try { w = await built(f, () => slow || gone(), () => { slow = true; }); } catch (e) { F.errors.push(fid + ': ' + (e?.message ?? e)); } step?.(); if (gone()) return;
        if (!w) { failed.push(fid); return; } const i = F.made.indexOf(old); if (i >= 0) F.made.splice(i, 1); try { old.dispose?.(); if (old.glb) freeObj(old.wrap, true); } catch (e) { console.warn('villa swap free', e); } old.wrap.removeFromParent();
      };
      for (let i = 0; i < changed.length; i += 4) await Promise.all(changed.slice(i, i + 4).map(one));
      return { ok: !failed.length, changed, failed };
    },
    /*
 * THE PIECES' PLACES. pieces() the overrides (rec.pieces); pieceXf(id) where the piece stands now in
 * the house frame ({ x, y, z, yaw, up, s } its bottom centre, facing, lean, scale; base: where its slot put it); previewPiece(id, mv) moves the made piece only (a drag, nothing saved);
 * setPieces(all) the whole list at once (a move, a delete, its undo, Original): a moved piece's wrap moves, a deleted one is freed, one brought back is built again; nothing else is touched.
 * floorAt(x, z, y0) the house's floor under a point (null: none within 0.6 m), wallBetween(a, b) the first opaque surface of the house on a segment (both in the house frame)
 */
    pieces: () => ({ ...PC }),
    pieceXf(id) {
      const f = F.plan?.find((p) => p.id === id) ?? null, m = F.made.find((x) => x.f.id === id) ?? null; if (!f) return null; const b = m?.wrap.userData.base ?? { x: f.x, y: f.y, z: f.z, yaw: f.yaw ?? 0 };
      const mv = f.move ?? { x: b.x, y: b.y, z: b.z, yaw: b.yaw, up: null, s: 1 }; return { ...mv, base: { ...b }, moved: !!f.move, removed: !!f.removed, made: !!m, anchor: f.anchor ?? 'floor', ground: !!f.ground };
    },
    previewPiece(id, mv) { const m = F.made.find((x) => x.f.id === id); if (!m) return false; moveWrap(m.wrap, mv); return true; },
    async setPieces(all, step = null) {
      for (const k of Object.keys(PC)) delete PC[k]; Object.assign(PC, all ?? {}); if (!F.plan) return { ok: true, later: true, changed: [] };
      const changed = applyPieces(F.plan, PC), ask = {}, failed = []; for (const fid of changed) F.back.set(fid, ask);
      for (const fid of changed) {
        const gone = () => F.back.get(fid) !== ask; if (gone()) continue; const f = F.plan.find((p) => p.id === fid), m = F.made.find((x) => x.f.id === fid);
        if (f.removed) { if (m) { F.made.splice(F.made.indexOf(m), 1); try { m.dispose?.(); if (m.glb) freeObj(m.wrap, true); } catch (e) { console.warn('villa piece free', e); } m.wrap.removeFromParent(); } if (F.queue) F.queue = F.queue.filter((q) => q.id !== fid); continue; }
        if (m) { moveWrap(m.wrap, f.move ?? null); continue; }
        if (f.source === 'none') continue; let w = null, slow = false; try { w = await built(f, () => slow || gone(), () => { slow = true; }); } catch (e) { F.errors.push(fid + ': ' + (e?.message ?? e)); } step?.(); if (!w && !gone()) failed.push(fid);   /* brought back: built again in its slot (or at its moved place) */
      }
      return { ok: !failed.length, changed, failed };
    },
    floorAt(x, z, y0, reach = 0.6) { const hit = houseHit([x, y0 + reach, z], [x, y0 - reach, z]); return hit ? hit.point[1] : null; },
    wallBetween: (a, b) => houseHit(a, b),
    dispose() { disposed = true; shadowNear(inBox.id, 0); clearTimeout(mv); try { LAND?.unclear?.(sid); } catch (e) { console.warn('villa clear zone', e); } if (LAND && !noPlot) { const p = stampP; (async () => { try { await p; await LAND.unstamp(sid); } catch (e) { console.warn('level plot', e); } })(); } for (const m of F.made) { m.dispose?.(); m.wrap.removeFromParent(); } pad?.geometry.dispose(); pad?.material.dispose(); h.dispose(); outer.removeFromParent(); },
  };
  outer.userData.villaItem = item;   /* the settle finds the handle of each villa in view (light/settle-members.js) */
  return item;
}
