// bottle.js: THE BOTTLE AND JAR RECIPE, on the lathe (lathe.js, C14: vases, lamps and columns turn the same way). Two curves: the body's profile (radius and height as shares of the knobs radius and height, sharp or smooth points) and the closure's (cork, cap, stopper or lid, in neck radii above the lip). A hollow glass shell with a real wall (its inner face is the second surface real glass refracts through), a floor with a punt, a lip (plain, round, bead, flare), an optional liquid, an optional label (a band of the outer face at a height and a width, its picture an uploaded Library file or a plain paper label drawn in code). Pure JS: build(P, lod) returns plain arrays by part; bottle-draw.js makes the three.js group (materials, the label's texture). Deterministic. the lathe takes the editor curve exactly (no seed nudge). schema, PRESETS, defaults(), validate(p), variant(seed, base, amount), preset(name), meta, contract build(P, lod) -> { parts: { glass, liquid, label, closure: { positions, normals, uvs, index, tris } | null }, size: [w, h, d], bounds, neck: { r, y }, tris, liquid: { yFloor, yTop, rTop, rMax, meniscus, per_cm, ior, cloud, scatter, bubbles } | null } LIQUIDS, liquidOf(p): the liquids (colour by depth, IOR, cloud) behind the Liquid choice
import { num, int, col, en, rngOf, hash32, defaultsOf, variantWith } from './hard/common.js';
import { sampleProfile, shell, latheMesh, bandMesh, solidMesh, offsetProfile, clipLine, latheLod } from './lathe.js';
import { clampCurve } from './curve.js';

const curve = (def, desc, spec, o = {}) => ({ type: 'curve', default: def, desc, curve: spec, vary: 0, ...o });
/*
 * true, the editor draws the profile in the bottle's own proportions (x by the radius knob, y by
 * the height knob, one scale for both; web/recipes-curve.js), in a portrait drawing
 */
export const PROFILE_SPEC = { kind: 'path', lathe: true, title: 'Profile', x: [0, 1], y: [0, 1], min: 2, max: 16, axis: false, axes: ['radius', 'height'], true: ['radius', 'height'], portrait: 2 };
/* down to 5 neck radii under the lip, for a wine capsule over the whole neck */
export const CLOSURE_SPEC = { kind: 'path', lathe: true, title: 'Closure', x: [0, 2.5], y: [-5, 4], min: 2, max: 10, axis: false, axes: ['radius (neck radii)', 'above the lip'] };
const BORDEAUX = [[0.95, 0, 1], [1, 0.03], [1, 0.63], [0.82, 0.7], [0.42, 0.77], [0.34, 0.84], [0.33, 1]];
const CORK = [[0.8, -2.6, 1], [0.82, 0.35, 1], [0.86, 0.45], [0, 0.45, 1]];
/*
 * the liquids. per_cm, linear light left after 1 cm of travel (Beer-Lambert: after d cm, per_cm^d),
 * read off backlit photos: red wine ruby at a finger's depth and near black across a bottle, whisky gold at the rim and deep amber across a decanter, olive oil
 * golden-green; ior; cloud, how much of it scatters instead of letting light through (milk 1: opaque white), in its scatter colour; bubbles (champagne)
 */
export const LIQUIDS = {
  'red wine':   { per_cm: [0.55, 0.035, 0.07], ior: 1.345, cloud: 0, scatter: [0.2, 0.01, 0.02] },
  'white wine': { per_cm: [0.99, 0.975, 0.9], ior: 1.34, cloud: 0, scatter: [0.9, 0.85, 0.6] },
  'rosé':       { per_cm: [0.975, 0.86, 0.84], ior: 1.34, cloud: 0, scatter: [0.9, 0.5, 0.45] },
  whisky:       { per_cm: [0.939, 0.825, 0.62], ior: 1.36, cloud: 0, scatter: [0.7, 0.35, 0.1] },
  'olive oil':  { per_cm: [0.93, 0.925, 0.5], ior: 1.47, cloud: 0.04, scatter: [0.55, 0.55, 0.12] },
  water:        { per_cm: [0.997, 0.9992, 0.9992], ior: 1.333, cloud: 0, scatter: [1, 1, 1] },
  'clear spirit': { per_cm: [0.996, 0.997, 0.992], ior: 1.36, cloud: 0, scatter: [0.95, 0.95, 0.9] },   /* gin, vodka, a white rum or a clear cocktail: water-clear, a spirit's IOR */
  milk:         { per_cm: [0.02, 0.02, 0.02], ior: 1.35, cloud: 1, scatter: [0.93, 0.92, 0.88] },
  perfume:      { per_cm: [0.985, 0.95, 0.86], ior: 1.36, cloud: 0, scatter: [0.9, 0.75, 0.5] },
  champagne:    { per_cm: [0.99, 0.975, 0.86], ior: 1.34, cloud: 0, scatter: [0.9, 0.82, 0.5], bubbles: 1 },
};
const srgbLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** the liquid's optics from the knobs: a named liquid's own, or Custom's colour as seen through 5 cm (per_cm its fifth root) */
export function liquidOf(p) {
  const L = LIQUIDS[p.liquid]; if (L) return { name: p.liquid, bubbles: 0, ...L };
  const h = String(p.liquidColor ?? '#3a0710').replace('#', ''), c = [0, 2, 4].map((i) => srgbLin(parseInt(h.slice(i, i + 2), 16) / 255));
  return { name: 'custom', per_cm: c.map((v) => Math.pow(Math.max(0.001, v), 1 / 5)), ior: 1.36, cloud: 0, scatter: c, bubbles: 0 };
}
/*
 * THE SHAPES. A shape is the vessel alone: its two curves, its size, its glass's thickness (wall and floor),
 * punt, lip and closure; never its glass colour, liquid or label. Picking one in the Shape choice replaces those knobs (validate below), and the curves stay editable after.
 * shapes come in through validate's second argument.
 */
/* a shape also carries its closure's wood colour and seal band, and the coat sprayed on its glass (a coat is how the vessel is made, like its lip) */
export const SHAPE_KEYS = ['profile', 'closureShape', 'height', 'radius', 'wall', 'base', 'punt', 'lip', 'closure', 'closureMat', 'woodColor', 'seal', 'sealH', 'coat', 'coatColor', 'coatFinish', 'coatFrom', 'coatEdge'];
const SH = (label, o) => ({ label, knobs: { height: 0.3, radius: 0.0375, wall: 0.0035, base: 0.008, punt: 0.025, lip: 'bead', closure: 'cork', closureShape: CORK, closureMat: 'cork',
  woodColor: '#6b4a30', seal: 'none', sealH: 0.4, coat: 0, coatColor: '#232a5c', coatFinish: 'matte', coatFrom: 0.3, coatEdge: 'gold', ...o } });
export const SHAPES = {
  bordeaux: SH('Bordeaux', { profile: BORDEAUX }),
  burgundy: SH('Burgundy', { profile: [[0.95, 0, 1], [1, 0.03], [0.99, 0.45], [0.85, 0.6], [0.5, 0.72], [0.33, 0.82], [0.32, 1]], radius: 0.041 }),
  champagne: SH('Champagne', { profile: [[0.95, 0, 1], [1, 0.03], [1, 0.5], [0.86, 0.62], [0.45, 0.76], [0.33, 0.86], [0.36, 0.97], [0.34, 1]], height: 0.31, radius: 0.044, wall: 0.005, punt: 0.04,
    closureShape: [[0.8, -2.2, 1], [0.84, 0.4], [1.5, 0.9], [1.65, 1.8], [1.4, 2.4], [0, 2.5, 1]], closureMat: 'gold' }),
  hock: SH('Hock / Alsace', { profile: [[0.95, 0, 1], [1, 0.03], [1, 0.4], [0.9, 0.53], [0.62, 0.68], [0.38, 0.8], [0.31, 0.9], [0.3, 1]], height: 0.35, radius: 0.038, punt: 0.01 }),
  'whisky-decanter': SH('Whisky decanter', { profile: [[0.92, 0, 1], [1, 0.02, 1], [1, 0.55, 1], [0.62, 0.66], [0.3, 0.72], [0.28, 0.86], [0.36, 0.9, 1], [0.3, 1]], height: 0.25, radius: 0.06, wall: 0.006, base: 0.028, punt: 0, lip: 'flat',
    closure: 'stopper', closureMat: 'glass', closureShape: [[0.75, -2, 1], [0.8, 0.2], [1.7, 0.9], [2, 1.9], [1.5, 2.9], [0, 3.2, 1]] }),
  'olive-oil': SH('Olive oil', { profile: [[0.95, 0, 1], [1, 0.02], [1, 0.7], [0.62, 0.8], [0.3, 0.87], [0.28, 1]], height: 0.29, radius: 0.034, punt: 0.006, lip: 'round',
    closure: 'cap', closureMat: 'metal', closureShape: [[1.16, -1.7, 1], [1.16, 0.32], [1.05, 0.42, 1], [0, 0.42, 1]] }),
  apothecary: SH('Apothecary', { profile: [[0.85, 0, 1], [0.92, 0.03], [1, 0.2], [1, 0.72], [0.84, 0.8], [0.66, 0.85], [0.62, 0.96], [0.66, 1, 1]], height: 0.22, radius: 0.065, wall: 0.004, base: 0.012, punt: 0, lip: 'flare',
    closure: 'stopper', closureMat: 'glass', closureShape: [[0.95, -1.2, 1], [0.95, 0.15], [1.25, 0.25, 1], [1.2, 0.5], [0.4, 0.8], [0.45, 1.3], [0.9, 1.7], [0, 2.1, 1]] }),
  'mason-jar': SH('Mason jar', { profile: [[0.92, 0, 1], [1, 0.04], [1, 0.72], [0.92, 0.8], [0.86, 0.83, 1], [0.86, 1]], height: 0.145, radius: 0.043, wall: 0.003, base: 0.006, punt: 0, lip: 'round',
    closure: 'lid', closureMat: 'metal', closureShape: [[1.17, -1.1, 1], [1.17, 0.25], [1.1, 0.32, 1], [0, 0.32, 1]] }),
  'perfume-flacon': SH('Perfume flacon', { profile: [[0.9, 0, 1], [1, 0.06], [1, 0.45], [0.7, 0.62], [0.25, 0.7], [0.2, 0.8], [0.22, 1]], height: 0.1, radius: 0.04, wall: 0.006, base: 0.016, punt: 0, lip: 'flat',
    closure: 'cap', closureMat: 'gold', closureShape: [[1.6, -2.2, 1], [1.6, 2.4, 1], [0, 2.4, 1]] }),
  'milk-bottle': SH('Milk bottle', { profile: [[0.94, 0, 1], [1, 0.03], [1, 0.5], [0.8, 0.72], [0.6, 0.85], [0.58, 0.96], [0.62, 1]], height: 0.23, radius: 0.04, wall: 0.004, punt: 0.004,
    closure: 'cap', closureMat: 'white', closureShape: [[0.72, -0.25, 1], [0.72, 0.2], [0.66, 0.28, 1], [0, 0.28, 1]] }),
  amphora: SH('Amphora', { profile: [[0.3, 0, 1], [0.35, 0.05], [0.8, 0.35], [1, 0.55], [0.85, 0.75], [0.36, 0.86], [0.3, 0.95], [0.4, 1, 1]], height: 0.45, radius: 0.12, wall: 0.009, base: 0.014, punt: 0, lip: 'flare', closure: 'none' }),
  gin: SH('Gin (square shoulder)', { profile: [[0.96, 0, 1], [1, 0.02], [1, 0.8, 1], [0.94, 0.845], [0.36, 0.865, 1], [0.32, 0.9], [0.32, 1]], height: 0.26, radius: 0.045, wall: 0.005, base: 0.018, punt: 0, lip: 'flat',
    closureMat: 'wood', closureShape: [[0.78, -1.8, 1], [0.8, 0.2], [1.6, 0.25, 1], [1.6, 1.3, 1], [0, 1.35, 1]] }),
  'beer-longneck': SH('Beer longneck', { profile: [[0.95, 0, 1], [1, 0.03], [1, 0.5], [0.85, 0.6], [0.42, 0.72], [0.36, 0.8], [0.36, 0.96], [0.4, 1, 1]], height: 0.235, radius: 0.031, wall: 0.003, base: 0.006, punt: 0.004,
    closure: 'cap', closureMat: 'metal', closureShape: [[1.15, -0.6, 1], [1.18, 0.15], [1.05, 0.25, 1], [0, 0.25, 1]] }),
  carafe: SH('Carafe', { profile: [[0.9, 0, 1], [1, 0.05], [0.98, 0.28], [0.6, 0.5], [0.3, 0.68], [0.28, 0.88], [0.4, 1, 1]], height: 0.26, radius: 0.07, wall: 0.003, base: 0.008, punt: 0, lip: 'flare', closure: 'none' }),
  /* glass's height from the foot, of the widest radius); no brand, label or words. */
  'wine-tall-shoulder': SH('Tall wine, sloped shoulder', { profile: [[0.94, 0, 1], [1, 0.03], [0.995, 0.5], [0.87, 0.63], [0.62, 0.72], [0.4, 0.78], [0.35, 0.83], [0.35, 1]],
    height: 0.295, radius: 0.041, wall: 0.0035, base: 0.008, punt: 0.032, lip: 'plain', closure: 'cap', closureMat: 'black',
    closureShape: [[1.07, -4.1, 1], [1.07, 0.22], [1.0, 0.34, 1], [0, 0.34, 1]] }),
  'round-cocktail-flask': SH('Round cocktail flask', { profile: [[0.9, 0, 1], [0.99, 0.025], [1, 0.07], [1, 0.74], [0.95, 0.8], [0.76, 0.853], [0.47, 0.893], [0.37, 0.93], [0.37, 1]],
    height: 0.226, radius: 0.0432, wall: 0.004, base: 0.022, punt: 0.004, lip: 'plain', closure: 'cap', closureMat: 'black',
    closureShape: [[1.1, -0.45, 1], [1.1, 0.38], [1.05, 0.5, 1], [0, 0.5, 1]] }),
  'oil-decanter': SH('Oil decanter, wood stopper', { profile: [[0.96, 0, 1], [1, 0.015], [1, 0.63], [0.95, 0.675], [0.84, 0.725], [0.62, 0.775], [0.4, 0.81], [0.355, 0.84], [0.355, 1]],
    height: 0.231, radius: 0.0496, wall: 0.0045, base: 0.024, punt: 0, lip: 'bead', closure: 'stopper', closureMat: 'wood', woodColor: '#d2ae82', seal: 'black', sealH: 0.38,
    closureShape: [[0.78, -2, 1], [0.8, 0.06], [1.1, 0.1, 1], [1.12, 1.02], [1.06, 1.11, 1], [0, 1.11, 1]] }),
  'squat-flask-coat': SH('Squat flask, matte coat', { profile: [[0.88, 0, 1], [0.96, 0.025], [1, 0.08], [1, 0.618], [0.97, 0.678], [0.885, 0.738], [0.64, 0.798], [0.45, 0.82], [0.34, 0.857], [0.337, 1]],
    height: 0.184, radius: 0.0567, wall: 0.0045, base: 0.02, punt: 0.01, lip: 'bead', closure: 'stopper', closureMat: 'wood', woodColor: '#4a2f1d',
    closureShape: [[0.8, -1.8, 1], [0.82, 0.05], [1.15, 0.08, 1], [1.17, 0.78], [1.1, 0.86, 1], [0, 0.86, 1]],
    coat: 1, coatColor: '#262c5e', coatFinish: 'matte', coatFrom: 0.32, coatEdge: 'gold' }),
};
export const MINE_SHAPE = /^mine-[a-z0-9][a-z0-9-]{0,60}$/;
/* a shape's knobs by id: [{ id, name, shape: { knobs } }] as GET /recipes/bottle-shapes lists them) */
export function shapeOf(id, shapes = []) { if (SHAPES[id]) return SHAPES[id].knobs; const m = MINE_SHAPE.test(String(id)) ? shapes.find((s) => s.id === id) : null; return m?.shape ?? null; }
/** the vessel of a bottle's knobs (what Save shape keeps) */
export const shapeKnobsOf = (k) => Object.fromEntries(SHAPE_KEYS.map((q) => [q, Array.isArray(k[q]) ? k[q].map((p) => p.slice()) : k[q]]));

export const schema = {
  shape:     en('custom', ['custom', ...Object.keys(SHAPES)], 'the vessel\'s shape: picking one replaces the profile, the closure, the size and the thickness; the curves stay editable', { group: 'shape', tier: 'essential', plain: 'shape', vary: 0 }),
  profile:   curve(BORDEAUX, 'the body\'s profile: drag the points, Smooth or Sharp each, add or remove; it turns round the axis', PROFILE_SPEC, { plain: 'profile', group: 'shape' }),
  height:    num(0.3, 0.04, 0.8, 'the height to the lip', { unit: 'm', vary: 0.03, group: 'shape', tier: 'essential', plain: 'height' }),
  radius:    num(0.0375, 0.01, 0.2, 'the radius at the widest', { unit: 'm', vary: 0.03, group: 'shape', tier: 'essential', plain: 'radius' }),
  wall:      num(0.0035, 0.001, 0.012, 'the glass wall\'s thickness (shown in mm): thicker glass is darker and greener through, most at its edges', { unit: 'm', show: 'mm', vary: 0, group: 'glass', tier: 'essential', plain: 'wall thickness' }),
  base:      num(0.008, 0.002, 0.04, 'the floor\'s thickness (shown in mm): a heavy base reads deeper in colour', { unit: 'm', show: 'mm', vary: 0, group: 'glass', tier: 'essential', plain: 'base thickness' }),
  punt:      num(0.025, 0, 0.06, 'the punt: how high the floor kicks up inside', { unit: 'm', vary: 0.1, group: 'shape', tier: 'essential', plain: 'punt' }),
  lip:       en('bead', ['plain', 'round', 'bead', 'flare', 'flat'], 'the lip: plain, round, a bead ring, flared out, ground flat', { group: 'shape', tier: 'essential', plain: 'lip' }),
  body:      en('glass', ['glass', 'ceramic', 'terracotta', 'stoneware'], 'what it is made of: glass, or a glazed ceramic, terracotta or stoneware (a jar, a vase)', { group: 'glass', tier: 'essential', plain: 'made of' }),
  glassColor: col('#2f5a2c', 'the glass colour (or the glaze)', { group: 'glass', tier: 'essential', plain: 'glass colour' }),
  tint:      num(0.7, 0, 1, 'how deep the colour is: 0 clear, 1 dark', { vary: 0.05, group: 'glass', tier: 'essential', plain: 'tint' }),
  frost:     num(0, 0, 1, 'frosting: 0 clear, 1 acid-etched', { vary: 0, group: 'glass', tier: 'essential', plain: 'frost' }),
  ior:       num(1.5, 1.3, 1.8, 'how strongly the glass bends light (1.5 soda glass, 1.7 lead crystal)', { vary: 0, group: 'glass', tier: 'more', plain: 'refraction' }),
  abbe:      num(58, 15, 90, 'dispersion, as the Abbe number: low splits the colours more at the edges (58 soda glass, 32 lead crystal, 20 a strong flint)', { vary: 0, group: 'glass', tier: 'more', plain: 'dispersion (Abbe)' }),
  realGlass: int(1, 0, 1, 'real glass: light through the glass\'s own thickness, colour by path length, per-colour refraction; off, the lighter screen-space glass', { vary: 0, group: 'glass', tier: 'more', plain: 'real glass' }),
  fill:      num(0.72, 0, 1, 'how full it is: 0 empty, 1 up to the neck\'s top', { vary: 0.05, group: 'liquid', tier: 'essential', plain: 'fill' }),
  liquid:    en('red wine', [...Object.keys(LIQUIDS), 'custom'], 'the liquid: its colour by depth, how it bends light, how cloudy it is (Custom: the colour below)', { group: 'liquid', tier: 'essential', plain: 'liquid' }),
  liquidColor: col('#3a0710', 'a custom liquid\'s colour, as seen through 5 cm of it', { group: 'liquid', tier: 'more', plain: 'custom colour' }),
  closure:   en('cork', ['none', 'cork', 'cap', 'stopper', 'lid'], 'what closes it: none, a cork, a screw cap, a glass stopper, a lid', { group: 'closure', tier: 'essential', plain: 'closure' }),
  closureShape: curve(CORK, 'the closure\'s profile, in neck radii above the lip', CLOSURE_SPEC, { plain: 'closure shape', group: 'closure' }),
  closureMat: en('cork', ['cork', 'metal', 'gold', 'black', 'white', 'glass', 'wood'], 'the closure\'s material', { group: 'closure', tier: 'more', plain: 'closure material' }),
  woodColor: col('#6b4a30', 'a wooden closure\'s colour: pale beech to dark walnut', { group: 'closure', tier: 'more', plain: 'wood colour' }),
  seal:      en('none', ['none', 'black', 'gold', 'red', 'white'], 'a seal band round the closure\'s foot: a foil, paper or wax wrap', { group: 'closure', tier: 'more', plain: 'seal band' }),
  sealH:     num(0.4, 0.05, 1, 'how far up the closure the seal goes, as a share of its height above the lip', { vary: 0, group: 'closure', tier: 'more', plain: 'seal height' }),
  /* THE COAT, a sprayed or painted band over the glass from a height up to the lip (C14: any bottle, jar or vase), matte, satin or gloss, a thin line at its edge */
  coat:      int(0, 0, 1, 'a coat over the glass: paint from a height up to the lip, the glass clear below it', { vary: 0, group: 'glass', tier: 'essential', plain: 'coat' }),
  coatColor: col('#262c5e', 'the coat\'s colour', { group: 'glass', tier: 'essential', plain: 'coat colour' }),
  coatFinish: en('matte', ['matte', 'satin', 'gloss'], 'the coat\'s finish: matte, satin or gloss', { group: 'glass', tier: 'essential', plain: 'coat finish' }),
  coatFrom:  num(0.3, 0, 0.95, 'where the coat ends below, as a share of the height (it runs up to the lip)', { vary: 0, group: 'glass', tier: 'essential', plain: 'coat from' }),
  coatEdge:  en('gold', ['none', 'gold', 'silver', 'black'], 'a thin line at the coat\'s lower edge', { group: 'glass', tier: 'more', plain: 'coat edge' }),
  labelOn:   int(1, 0, 1, 'a label on the body', { vary: 0, group: 'label', tier: 'essential', plain: 'label' }),
  labelY:    num(0.36, 0.05, 0.95, 'the label\'s middle, as a share of the height', { vary: 0, group: 'label', tier: 'essential', plain: 'label height' }),
  labelH:    num(0.28, 0.04, 0.9, 'the label\'s height, as a share of the bottle\'s', { vary: 0, group: 'label', tier: 'essential', plain: 'label size' }),
  labelW:    num(0.42, 0.08, 1, 'how far round the label goes (1 all the way)', { vary: 0, group: 'label', tier: 'essential', plain: 'label width' }),
  labelUrl:  { type: 'string', default: '', desc: 'the label\'s picture: a Library file (label/<id>/<file>), uploaded in the playground; empty, a plain paper label', group: 'label', vary: 0 },
  labelColor: col('#efe6d2', 'the paper of a plain label', { group: 'label', tier: 'more', plain: 'paper' }),
  seed:      int(1, 1, 9999, 'which one of many: a nudge to the profile', { vary: 0, plain: 'variation' }),
};
const P = (o) => ({ ...defaultsOf(schema), ...o });
const at = (id, o = {}) => P({ ...SHAPES[id].knobs, shape: id, shapeAt: id, ...o });
export const PRESETS = {
  'wine bordeaux': at('bordeaux', { liquid: 'red wine', fill: 0.78 }),
  'wine burgundy': at('burgundy', { glassColor: '#4b5a24', tint: 0.62, liquid: 'white wine', fill: 0.8, labelY: 0.3, labelH: 0.24 }),
  'champagne': at('champagne', { glassColor: '#2b4a2a', tint: 0.8, liquid: 'champagne', liquidColor: '#e8cf82', fill: 0.84, labelY: 0.28, labelH: 0.16 }),
  'whisky decanter': at('whisky-decanter', { glassColor: '#f4f1ea', tint: 0.05, ior: 1.65, abbe: 32, liquid: 'whisky', liquidColor: '#9a4a12', fill: 0.62, labelOn: 0 }),
  'olive oil': at('olive-oil', { glassColor: '#5f6a1e', tint: 0.4, liquid: 'olive oil', liquidColor: '#a88a12', fill: 0.88, labelY: 0.4, labelH: 0.3, labelW: 0.36 }),
  'apothecary jar': at('apothecary', { glassColor: '#8c5a1c', tint: 0.55, fill: 0, labelY: 0.45, labelH: 0.32, labelW: 0.3 }),
  'mason jar': at('mason-jar', { glassColor: '#cfe3dc', tint: 0.15, fill: 0.6, liquid: 'custom', liquidColor: '#b8331f', labelY: 0.42, labelH: 0.3, labelW: 0.5 }),
  'perfume flacon': at('perfume-flacon', { glassColor: '#e7c6d2', tint: 0.25, ior: 1.6, abbe: 35, liquid: 'perfume', liquidColor: '#f2c27a', fill: 0.6, labelOn: 0 }),
  'milk bottle': at('milk-bottle', { glassColor: '#eef2f0', tint: 0.04, liquid: 'milk', liquidColor: '#f7f5ee', fill: 0.9, labelY: 0.32, labelH: 0.2, labelW: 0.4 }),
  'amphora jar': at('amphora', { body: 'terracotta', glassColor: '#b8653c', tint: 0.8, fill: 0, labelOn: 0 }),
  /* no label, since theirs are brands */
  'tall wine, sloped shoulder': at('wine-tall-shoulder', { glassColor: '#3d2e12', tint: 0.78, liquid: 'red wine', fill: 0.9, labelOn: 0 }),
  'round cocktail flask': at('round-cocktail-flask', { glassColor: '#9ed8c2', tint: 0.32, liquid: 'clear spirit', fill: 0.8, labelOn: 0 }),
  'oil decanter, wood stopper': at('oil-decanter', { glassColor: '#eef3ec', tint: 0.05, liquid: 'olive oil', liquidColor: '#a88a12', fill: 0.88, labelOn: 0 }),
  'squat flask, matte coat': at('squat-flask-coat', { glassColor: '#f2efe6', tint: 0.05, liquid: 'whisky', liquidColor: '#9a4a12', fill: 0.8, labelOn: 0 }),
};
export const meta = { id: 'furniture-bottle', label: 'Bottles and jars', family: 'furniture', tags: ['bottle', 'jar', 'glass', 'wine bottle', 'champagne', 'decanter', 'olive oil', 'apothecary', 'mason jar', 'perfume', 'milk bottle', 'amphora', 'vase', 'label', 'lathe', 'kitchen', 'table', 'shelf', 'product'],
  note: 'A bottle or a jar turned from a profile curve: real glass with a wall, a punt and a lip, a liquid, a closure and a label.', size_m: [0.08, 0.3, 0.08] };
export const contract = { format: 'recipe-contract/1', reads: ['seed'], writes: [], knobs: 'schema', materials: { glass: 'real-glass (glass-member real)', liquid: 'liquid (standard)', label: 'paper or the uploaded picture', closure: 'cork, metal, gold, glass, wood (its colour)', seal: 'foil or wax', coat: 'paint, matte to gloss, with an edge line' },
  parts: ['lathe'], size_m: [0.04, 0.8], detail: { far: null, low: 'lathe 14 x 2 (no inner face drawn past the low level)', mid: 'lathe 32 x 4', hero: 'lathe 64 x 8, the inner face and the liquid' } };

export const defaults = () => defaultsOf(schema);
export function validate(p = {}, o = {}) {
  const out = {};
  for (const [k, d] of Object.entries(schema)) {
    if (k === 'shape') continue;
    let v = p[k] ?? d.default;
    if (d.type === 'curve') { v = clampCurve(Array.isArray(v) ? v : d.default, d.curve); if (v.length < 2) v = d.default.map((q) => q.slice()); }
    else if (d.type === 'number' || d.type === 'integer') { v = +v; if (!Number.isFinite(v)) v = d.default; v = Math.max(d.min, Math.min(d.max, v)); if (d.type === 'integer') v = Math.round(v); }
    else if (d.enum) { if (!d.enum.includes(v)) v = d.default; }
    else if (d.type === 'color') { if (!/^#[0-9a-f]{6}$/i.test(String(v))) v = d.default; }
    else if (d.type === 'string') { v = String(v ?? ''); if (v && !/^[\w./-]{1,200}$/.test(v)) v = ''; }
    out[k] = v;
  }
  /* the Shape choice: a new pick (shape differs from shapeAt, the one last applied) replaces the vessel's knobs; */
  const sh = String(p.shape ?? 'custom'), known = sh === 'custom' || !!SHAPES[sh] || (MINE_SHAPE.test(sh) && !!shapeOf(sh, o.shapes)), shape = known || MINE_SHAPE.test(sh) ? sh : 'custom', was = typeof p.shapeAt === 'string' ? p.shapeAt : shape;
  if (shape !== was && shape !== 'custom') { const S = shapeOf(shape, o.shapes); if (S) { const v = validate({ ...out, ...S, shape: 'custom' }); for (const k of SHAPE_KEYS) out[k] = v[k]; } }
  return { shape, shapeAt: shape, ...out };
}
export const variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount));
export const preset = (name) => validate(PRESETS[name] ?? PRESETS['wine bordeaux']);

const pack = (m) => (m && m.tris ? m : null);
/*
 * THE GLASS'S OWN THICKNESS, a number a vertex (m) for the real-glass shader (real-glass.js realGlassThickNodes): how far it is
 * through the glass to the other face, the wall at the side, the floor at the foot, the lip between. The outline is the vessel's cross-section: its outer run (under the foot, up the
 * outside) and its inner run (down the inside, the floor); a vertex on one run is as thick as its distance to the other. A solid (a glass stopper) is negative: its diameter there.
 */
function segDist(L, r, y) { let d = Infinity; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], ur = b.r - a.r, uy = b.y - a.y, l2 = ur * ur + uy * uy || 1e-18, t = Math.max(0, Math.min(1, ((r - a.r) * ur + (y - a.y) * uy) / l2)); d = Math.min(d, Math.hypot(a.r + t * ur - r, a.y + t * uy - y)); } return d; }
export function wallThickness(S, positions) {
  const O = S.outline, near = (q) => { let k = 0, best = Infinity; O.forEach((p, i) => { const d = Math.hypot(p.r - q.r, p.y - q.y); if (d < best) { best = d; k = i; } }); return k; };
  const kO = near(S.outer[S.outer.length - 1]), kI = near(S.inner[S.inner.length - 1]), OUT = O.slice(0, kO + 1), IN = O.slice(kI), out = new Float32Array(positions.length / 3), cap = 4 * Math.max(S.wall, S.base);
  const memo = new Map();   /* a ring of the lathe shares its (r, y): one distance a profile vertex */
  for (let i = 0; i < out.length; i++) { const r = Math.hypot(positions[3 * i], positions[3 * i + 2]), y = positions[3 * i + 1], key = Math.round(r * 1e5) + ',' + Math.round(y * 1e5);
    let t = memo.get(key); if (t === undefined) { const dO = segDist(OUT, r, y), dI = segDist(IN, r, y); t = Math.max(0.0004, Math.min(cap, dO <= dI ? dI : dO)); memo.set(key, t); } out[i] = t; }
  return out;
}
const solidThickness = (positions) => { const out = new Float32Array(positions.length / 3); for (let i = 0; i < out.length; i++) out[i] = -Math.max(0.001, 2 * Math.hypot(positions[3 * i], positions[3 * i + 2])); return out; };
/*
 * a point's handles are offsets in the editor's shares, so they scale with the point (x by the radius, y by the height), else 0.02 read as 20 mm.
 * profileMetres: the profile as the lathe samples it, in metres: exactly the editor's curve (curve.js sampleCurve), scaled.
 */
const handlesScaled = (q, sx, sy) => (q.length >= 7 ? [q[2], q[3] * sx, q[4] * sy, q[5] * sx, q[6] * sy] : q.slice(2));
export const profileMetres = (p) => p.profile.map((q) => [q[0] * p.radius, q[1] * p.height, ...handlesScaled(q, p.radius, p.height)]);
/** the bottle as plain arrays by part (metres, the foot at y = 0 on the axis) */
export function build(P0, lod = 0) {
  const p = validate(P0), L = latheLod(lod);
  const prof = profileMetres(p);
  const outer = sampleProfile(prof, L.n, L.tol), glassy = p.body === 'glass';
  const S = shell({ outer, wall: p.wall, base: p.base, punt: p.punt, lip: p.lip === 'round' ? 'plain' : p.lip });
  const glass = latheMesh(S.outline, { seg: L.seg }); if (glass.tris && glassy) glass.thick = wallThickness(S, glass.positions);
  const top = S.outer.length ? S.outer[S.outer.length - 1] : { r: p.radius * 0.3, y: p.height }, innerTop = S.inner.length ? S.inner[S.inner.length - 1] : top;
  const neck = { r: top.r, ri: innerTop.r, y: top.y + (p.lip === 'flat' ? 0.15 : 0.9) * Math.abs(top.r - innerTop.r) / 2 };
  // the liquid: the glass's own inner face (the outer profile offset by the wall, lathe.js) moved 0.2 mm further in, over the floor and its punt, cut at the fill height, a meniscus where it meets the wall (a rise of up to 1.8 mm over 2.8 mm) and a flat top
  let liquid = null, liquidInfo = null;
  if (p.fill > 0.005 && S.inner.length > 1 && glassy) {
    const GAP = 0.0002, yF = S.base + GAP, corkAt = p.closure !== 'none' ? neck.y + Math.min(...p.closureShape.map((q) => q[1])) * neck.r : Infinity;
    const wallIn = offsetProfile(S.outer, S.wall + GAP), yMax = Math.min(S.inner[S.inner.length - 1].y - 0.002, corkAt - 0.003);
    const wall0 = clipLine(wallIn, yF, yMax);
    if (wall0.length > 1) {
      const top0 = wall0[wall0.length - 1].y, yTop = yF + Math.max(0.001, (top0 - yF) * p.fill - 0.0005);
      const rTop0 = clipLine(wallIn, yF, yTop).at(-1).r, mh = Math.min(0.0018, 0.08 * rTop0, Math.max(0, top0 - yTop)), mw = Math.min(0.0028, 0.35 * rTop0), wall = clipLine(wallIn, yF, yTop + mh);
      const rW = wall[wall.length - 1].r, ph = S.punt || 0, pr = Math.min(S.puntR || 0, wall[0].r - 0.0005), NP = 8, NM = lod === 0 ? 5 : 2;
      const line = [];
      if (ph > 0 && pr > 0) for (let k = 0; k < NP; k++) { const r = (k / NP) * pr; line.push({ r, y: yF + ph * Math.cos((r / (S.puntR || pr)) * Math.PI / 2), corner: k === 0 }); }
      else line.push({ r: 0, y: yF, corner: true });
      wall.forEach((q, i) => line.push({ ...q, corner: i === 0 || (q.corner && i < wall.length - 1) }));
      for (let k = 1; k <= NM; k++) { const s = k / NM; line.push({ r: rW - mw * s, y: yTop + mh * Math.pow(1 - s, 2.2), corner: false }); }
      line.push({ r: 0, y: yTop, corner: true });
      liquid = pack(latheMesh(line, { seg: L.seg }));
      let rMax = 0; for (const q of wall) rMax = Math.max(rMax, q.r);
      liquidInfo = { yFloor: yF, yTop, rTop: rW, rMax, punt: ph, meniscus: [mh, mw], ...liquidOf(p) };
    }
  }
  // the label: a band of the outer face, centred on the side the camera sees first (angle 0 faces +x; the band is centred on -z, toward the playground's camera)
  let label = null;
  if (p.labelOn) { const h = p.labelH * p.height, yc = p.labelY * p.height, y0 = Math.max(0.002, yc - h / 2), y1 = Math.min(p.height * 0.98, yc + h / 2), span = p.labelW * Math.PI * 2, mid = Math.PI / 2 * 3;
    label = pack(bandMesh(S.outer, { y0, y1, a0: mid - span / 2, a1: mid + span / 2, lift: 0.0006, seg: Math.max(6, Math.round(L.seg * p.labelW)), rows: Math.max(2, L.n * 2) })); }
  // the closure: its own profile in neck radii from the lip's top
  let closure = null;
  let seal = null; const cseg = Math.max(10, Math.round(L.seg * 0.75));
  if (p.closure !== 'none' && glassy) { const pts = p.closureShape.map((q) => [q[0] * neck.r, neck.y + q[1] * neck.r, ...handlesScaled(q, neck.r, neck.r)]), line = sampleProfile(pts, Math.max(2, L.n)); closure = pack(solidMesh(line, { seg: cseg })); if (closure) closure.thick = solidThickness(closure.positions);
    /* the seal band, the closure's own outside from the lip up a share of its height, lifted 0.4 mm (a foil or paper wrap over a bar-top) */
    if (closure && p.seal !== 'none') { const top = Math.max(...line.map((q) => q.y)), y1 = neck.y + p.sealH * Math.max(0, top - neck.y); seal = pack(latheMesh(clipLine(offsetProfile(line, -0.0004), neck.y, y1), { seg: cseg })); } }
  /* the coat, the outer face from coatFrom up to the lip lifted 0.3 mm (under a label's 0.6), and its edge line 1.2 mm tall lifted 0.5 mm */
  let coat = null, coatEdge = null;
  if (p.coat && glassy && S.outer.length > 1) { const y0 = Math.max(0, p.coatFrom * p.height), yTop = S.outer[S.outer.length - 1].y;
    if (yTop - y0 > 0.002) { coat = pack(latheMesh(clipLine(offsetProfile(S.outer, -0.0003), y0, yTop), { seg: L.seg }));
      if (p.coatEdge !== 'none') coatEdge = pack(latheMesh(clipLine(offsetProfile(S.outer, -0.0005), Math.max(0, y0 - 0.0006), y0 + 0.0006), { seg: L.seg })); } }
  let ymax = neck.y, rmax = 0; for (const q of S.outer) rmax = Math.max(rmax, q.r);
  if (closure) for (let i = 1; i < closure.positions.length; i += 3) ymax = Math.max(ymax, closure.positions[i]);
  const parts = { glass: pack(glass), liquid, label, closure, seal, coat, coatEdge }, tris = Object.values(parts).reduce((n, m) => n + (m?.tris ?? 0), 0);
  return { parts, size: [2 * rmax, ymax, 2 * rmax], bounds: { min: [-rmax, 0, -rmax], max: [rmax, ymax, rmax] }, neck, tris, glassy, params: p, liquid: liquidInfo, innerFace: S.inner, outerFace: S.outer, wall: S.wall, base: S.base };
}
