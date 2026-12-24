// villa-close.js: THE VILLA'S SURFACES UP CLOSE. Every opaque library material (materials.js) and every surface kind (villa-surfaces.js) takes the shared close detail and view light (shading/view-light.js), each with its own family, depth and size: plaster a shallow 2 cm grain, travertine pits, leather beads, wood drawn out along its own boards. closeOf(id, cat) the class's starting numbers (null: nothing to add, a mirror or clear glass) villaClose(THREE, TSL, { id, cat, colour, normal, rough, emissive, metal, grain, map }) -> { colour, normal, rough, emissive } closeSet(TSL, { closeDetail, closeRelief, viewRim }) the villa's three sliders over every class at once (1 = as each class is made)
import { closeDetail, closeUniforms } from '../../../shading/close-detail.js';
import { viewLight, viewUniforms } from '../../../shading/view-light.js';
import { villaMarks, MARK_OF } from './villa-marks.js';

const c = (kind, size, relief, crease, rim = 0.18) => ({ closeKind: kind, closeSize: size, closeRelief: relief, closeCrease: crease, rim });
/** by category, then by material where one differs: [family, largest feature in cm, relief, creases, rim] */
/* flat paint, silicone render, marble, lacquer and solid surface take nothing: side by side at 12 cm the picture was the same, and the code cost a quarter of the shader */
export const CLOSE_CAT = {
  concrete: c('grain', 2.5, 0.05, 0.26), render: c('grain', 2.5, 0.075, 0.24), stone: c('pits', 2, 0.05, 0.3), brick: c('pits', 2, 0.11, 0.34), ceramic: c('grain', 1.2, 0.02, 0.14, 0.3),
  timber: c('grain', 1.6, 0.05, 0.36), metal: c('grain', 1.2, 0.015, 0.14, 0.3), finish: null, fabric: c('beads', 0.6, 0.16, 0.36, 0.5),
};
export const CLOSE_ID = {
  'concrete-polished': c('grain', 2, 0.012, 0.18, 0.25), microcement: c('grain', 3, 0.035, 0.22, 0.25), terrazzo: c('pits', 1, 0.015, 0.16, 0.25), 'concrete-exposed-aggregate': c('beads', 2, 0.16, 0.36), 'concrete-bush-hammered': c('pits', 2, 0.18, 0.36),
  'plaster-venetian': c('grain', 3, 0.02, 0.22, 0.3), 'plaster-clay': c('grain', 3, 0.12, 0.3), 'render-lime': c('grain', 3, 0.09, 0.28), 'concrete-board-formed': c('pits', 2, 0.07, 0.3), 'concrete-precast-white': c('grain', 1.2, 0.04, 0.2), 'paint-matte': null, 'render-white-silicone': null,
  'marble-calacatta': null, 'marble-statuario': null, 'marble-nero': null, 'stone-onyx': c('crease', 3, 0.01, 0.22, 0.35), 'stone-granite': c('beads', 0.8, 0.03, 0.3, 0.25),
  'stone-slate': c('crease', 4, 0.1, 0.34), 'stone-split-face': c('crease', 5, 0.2, 0.4), 'stone-sandstone': c('grain', 3, 0.12, 0.32), 'gravel-pea': c('grain', 0.8, 0.08, 0.28),
  'tile-terracotta': c('grain', 2.5, 0.06, 0.34), 'tile-zellige': c('grain', 3, 0.04, 0.2, 0.35), 'timber-charred': c('crease', 3, 0.16, 0.42), 'floor-pine-reclaimed': c('crease', 2, 0.08, 0.42),
  'steel-weathering': c('pits', 2.5, 0.1, 0.42), 'steel-blackened': c('grain', 3, 0.03, 0.34, 0.3), 'bronze-patinated': c('grain', 3, 0.04, 0.38, 0.35), 'brass-aged': c('grain', 2.5, 0.025, 0.32, 0.35), 'chrome-polished': null, 'lacquer-gloss': null,
  leather: c('beads', 0.8, 0.14, 0.42, 0.4), 'fabric-boucle': c('beads', 1.6, 0.26, 0.42, 0.6), 'fabric-velvet': c('grain', 1.5, 0.08, 0.26, 0.8),
  /* villa-surfaces.js kinds */
  render_: c('grain', 2.5, 0.075, 0.24), concrete_: c('pits', 2, 0.07, 0.3), panel: c('grain', 2.5, 0.05, 0.24), brick_: c('pits', 2, 0.11, 0.34), stone_: c('pits', 3, 0.12, 0.34), timber_: c('grain', 1.6, 0.05, 0.36), timberInt: c('grain', 1.2, 0.03, 0.3),
  paving: c('pits', 2.5, 0.08, 0.3), trim: c('grain', 1.5, 0.05, 0.22), trimInt: c('grain', 1.2, 0.03, 0.16), tile: c('grain', 1.2, 0.02, 0.16, 0.3), tileInt: c('grain', 1.2, 0.02, 0.14, 0.3), roof: c('pits', 3, 0.1, 0.34), plaster_: c('grain', 2.5, 0.06, 0.2),
  floor: c('grain', 1.5, 0.02, 0.26, 0.25), worktop: c('grain', 1.2, 0.01, 0.18, 0.3), fabric_: c('beads', 0.6, 0.16, 0.36, 0.5), cabinet: c('grain', 1.2, 0.02, 0.18), white: null, dark: null, metalInt: c('grain', 1.2, 0.015, 0.14, 0.3), mirror: null,
};
export const closeOf = (id, cat) => (id in CLOSE_ID ? CLOSE_ID[id] : cat ? CLOSE_CAT[cat] ?? null : CLOSE_ID[id + '_'] ?? null);

/** one set of uniforms a class, and the villa's three sliders over them all: kept a page, so a slider writes numbers and compiles nothing */
const sets = new WeakMap(), page = (TSL) => { let s = sets.get(TSL); if (!s) sets.set(TSL, s = { per: new Map(), k: { closeDetail: 1, closeRelief: 1, viewRim: 1 } }); return s; };
const write = (S, e) => { e.C.set({ closeDetail: S.k.closeDetail, closeRelief: (e.marks ? 0.2 : e.d.closeRelief) * S.k.closeRelief }); e.V.set({ viewRim: e.d.rim * S.k.viewRim }); };
export function closeSet(TSL, k = {}) { const S = page(TSL); let moved = false; for (const n in S.k) { const v = +k[n]; if (Number.isFinite(v) && v !== S.k[n]) { S.k[n] = v; moved = true; } } if (moved) for (const e of S.per.values()) write(S, e); return S.k; }
function setFor(TSL, id, cat) { const S = page(TSL), key = `${cat ?? 'kind'}:${id}`; let e = S.per.get(key); if (e) return e; const d = closeOf(id, cat); if (!d) return null; const { rim, ...def } = d; e = { d, marks: !!MARK_OF[cat ? id : 'kind:' + id], C: closeUniforms(TSL, {}, def), V: viewUniforms(TSL, {}, { viewRim: rim, viewFilm: 0.08, viewRimWidth: 4 }) }; S.per.set(key, e); write(S, e); return e; }

/* bump(h): the material's own bump of a height in metres (or null), so a mark's height and the material's go through one normal; height: the material's own */
export function villaClose(THREE, TSL, { id, cat = null, colour, height = null, bump, rough, emissive = null, grain = null, uv = null, fp = null, field = null, d = null, inside = null }) {
  const e = setFor(TSL, id, cat); if (!e) return { colour, normal: bump(height), rough, emissive };
  /* the walls, stones and clays draw their own marks (villa-marks.js); the shared relief stays on wood, leather, cloth, marble and metal, where it reads as what they are */
  /* inside a room (inside: 1) the rim takes none of the sun and a quarter of the sky: the emissive slot has no shadow to read, and a wall under a roof glowed at its edges like one outside */
  const room = inside == null ? {} : { sunK: TSL.float(1).sub(inside), skyK: TSL.float(1).sub(TSL.float(inside).mul(0.75)) }, mark = MARK_OF[cat ? id : 'kind:' + id];
  if (mark) { const m = villaMarks(THREE, TSL, { mark, uv, fp, field, d, amount: e.C.U.amount, relief: e.C.U.relief.mul(5) }), col = m.colour(colour).toVar('vlMarks'); return { colour: col, rough: TSL.clamp(TSL.float(rough).add(m.rough), 0.02, 1), normal: bump(height ? height.add(m.h) : m.h), emissive: (emissive ?? TSL.vec3(0)).add(viewLight(TSL, THREE, col, { U: e.V.U, ...room })) }; }
  const normal = bump(height);
  /* wood: read in the board's own frame (along the board, across it, the board's number), eight times longer along it; no bend there, since the frame of a herringbone turns from board to board: the grain is colour and sheen */
  const D = closeDetail(TSL, THREE, { U: e.C.U, upright: true, ...(grain ? { p: grain } : {}) }), col = D.colour(colour).toVar('vlClose');
  return { colour: col, rough: TSL.clamp(TSL.float(rough).add(D.rough), 0.02, 1), normal: grain ? normal : D.normalView(normal ?? TSL.normalize(TSL.normalViewGeometry)), emissive: (emissive ?? TSL.vec3(0)).add(viewLight(TSL, THREE, col, { U: e.V.U, h: D.h, ...room })) };
}
