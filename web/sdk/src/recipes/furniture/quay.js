// The waterside: one system for where a city meets its water, with shared attributes (the line of the edge, the drop to the water, the stone, the iron, the boats' paint, age, care, seed): quay a quay wall along a line: poured concrete as a pale ashlar) or a timber sheet-pile edge; a coping of granite, limestone, bricks on edge, timber or whitewash; mooring bitts, cleats, posts or rings; stone steps and iron ladders down to the water; a timber fender, chains or a railing on the edge; a paved strip behind; a band of algae at the waterline; boats moored along it (canal sloeps, rowing boats, caiques, Dutch barge houseboats, houseboat arks) on lines to its bitts, fenders between bridge a canal bridge from bank to bank: brick arches on piers with stone rings and cutwaters, a beam deck on stone piers, or a timber footbridge on piles; an iron railing or a masonry parapet; lanterns at the ends; the deck paved and humped; wing walls along both banks bollard one mooring point on a piece of coping: a cast-iron bitt, a double bitt, a horn cleat, a timber mooring post, an iron ring in the wall; a line looped on it and its coil mole a harbour mole along a line: a quay wall on the harbour side (+z of the line), armour stones down to the sea on the other, a parapet, a paved top, bitts, a harbour light at its head y = 0 is the top of the quay (the street); the water lies `drop` below it (a still surface when water is 'still'). The line: params.line [[x, z],...] or the route knob; the water is on its outside. Parts reused, not redrawn: the masonry wall and its shader, the kit's bollard, cleat, ladder, railing, window and door (sdk/src/recipes/kit), the hull family for the boats (kit/hull.js), paving, lanterns, planters and bikes from this family. Imperfection is realism: algae at the waterline, rust under the rings, settled coping, a boat listing, planks missing from an old footbridge.
import { Part, FP, T, TAU, lerp, clamp, num, int, en, col, rngOf, hash32, defaultsOf, validateWith, variantWith, lodOf, surface, mixHex, pillow, beam, routeKnob, lineOf, lineSampler, sweep, catenary, noise2 } from './kit.js';
import paving from './paving.js';
import lamp from './lamp.js';
import planter from './planter.js';
import bike from './bike.js';
import { paveStrip, strip } from './run.js';
import { kitInto } from '../kit/parts.js';
import { hullInto, HULL_PRESETS } from '../kit/hull.js';

export const schema = {
  kind:    en('quay', ['quay', 'bridge', 'bollard', 'mole'], 'what it is: a quay wall along a line, a canal bridge, one mooring point, a harbour mole'),
  route:   routeKnob([[-8, 0], [8, 0]], 'quay and mole: the edge in plan (metres), the water on its outside (+z along +x); a line drawn in the Builder takes its place'),
  drop:    num(1.3, 0.3, 4, 'the water below the top (canals 1 to 1.5 m, harbours 1.5 to 3 m)', { unit: 'm', vary: 0.1 }),
  wall:    en('brick', ['brick', 'coursed', 'ashlar', 'rubble', 'concrete', 'timber'], 'the face: the masonry wall (brick, coursed stone, ashlar, rubble), poured concrete, or a timber sheet-pile edge'),
  coping:  en('granite', ['granite', 'limestone', 'brick', 'timber', 'whitewash'], 'the edge on top (and the paved strip behind it: brick herringbone, setts, stretcher brick, slabs, whitewashed flagstones)'),
  edge:    en('none', ['none', 'fender', 'chain', 'railing'], 'along the edge: nothing, a timber fender at the waterline, chains between the bitts, an iron railing'),
  bitt:    en('single', ['single', 'double', 'cleat', 'post', 'ring'], 'mooring points: a cast-iron bitt, a double bitt, a horn cleat, a timber mooring post, an iron ring in the wall'),
  spacing: num(7, 1.5, 40, 'a mooring point every so many metres', { unit: 'm', vary: 0.1 }),
  steps:   int(1, 0, 3, 'quay: flights of stone steps down to the water', { vary: 0 }),
  ladders: int(1, 0, 4, 'quay and mole: iron ladders down the face', { vary: 0 }),
  deck:    num(2, 0, 8, 'quay: a paved strip behind the edge (0: none)', { unit: 'm', vary: 0.1 }),
  water:   en('still', ['none', 'still'], 'a still water surface (none when the scene brings its own water)'),
  boats:   int(0, 0, 12, 'quay and mole: boats moored along it', { vary: 0 }),
  boat:    en('mix', ['mix', 'sloep', 'rowing', 'caique', 'barge', 'ark'], 'which boats: a mix for the place, open canal boats, rowing boats, caiques, Dutch barge houseboats, houseboat arks'),
  span:    num(14, 4, 60, 'bridge: from bank to bank', { unit: 'm', vary: 0.1 }),
  width:   num(7, 1.5, 30, 'bridge: the deck; mole: the top', { unit: 'm', vary: 0.1 }),
  arches:  int(1, 1, 5, 'bridge: arches, or spans between piers', { vary: 0 }),
  rise:    num(0.7, 0, 3, 'bridge: how far the deck rises in the middle', { unit: 'm', vary: 0.15 }),
  style:   en('arch', ['arch', 'beam', 'timber'], 'bridge: brick arches on piers, a beam deck on stone piers, a timber footbridge on piles'),
  parapet: en('railing', ['railing', 'wall', 'none'], 'bridge and mole: an iron railing or a masonry parapet'),
  lamps:   int(2, 0, 4, 'bridge: lanterns at the ends (and the middle); mole: a harbour light at its head (any but 0)', { vary: 0 }),
  hue:     num(0, -1, 1, 'the masonry: cool and grey (-1) to warm (+1)', { vary: 0.2 }),
  tone:    num(0.5, 0, 1, 'the masonry: dark (0) to light (1)', { vary: 0.2 }),
  colorStone:  col('#6f6c66', 'the coping, steps, stone rings and armour stones'),
  colorBody:   col('#1e2120', 'the iron: bitts, rings, railings, ladders, chains, lanterns'),
  colorHull:   col('#2b3d36', 'the boats\' hulls (every other boat takes a second colour)'),
  colorAccent: col('#e6e1d3', 'the boats\' bands and houses'),
  age:     num(0.45, 0, 1, 'age: algae and rust, worn stone, weathered paint and timber', { vary: 0.4 }),
  care:    num(0.65, 0, 1, 'care: 1 kept, 0 let go (moss, a listing boat, planks missing, stones settled)', { vary: 0.3 }),
  seed:    int(1, 1, 999, 'which one of many', { vary: 0 }),
};
export const meta = { id: 'furniture-quay', label: 'Waterside', family: 'furniture', line: true, uses: ['detail:coursed-rubble', 'detail:rough-stone'], tags: ['quay', 'quay wall', 'canal', 'bridge', 'canal bridge', 'mooring', 'bollard', 'bitt', 'boats', 'houseboat', 'barge', 'mole', 'breakwater', 'harbour', 'amsterdam', 'mykonos'],
  note: 'Where a city meets its water: quay walls with copings, bitts, steps and moored boats and houseboats; canal bridges on arches, beams or piles; mooring points; a harbour mole with its light.' };

// ---------------------------------------------------------------- materials
const MAS = { brick: 'brick', coursed: 'coursed', ashlar: 'ashlar', rubble: 'rubble', concrete: 'ashlar', timber: 'brick' };
/* the masonry wall's knobs from the family's */
export const masonryOf = (p, extra = {}) => ({ kind: MAS[p.wall], unitScale: p.wall === 'concrete' ? 2.6 : 1, mortar: p.wall === 'concrete' ? 0.15 : 1, relief: p.wall === 'concrete' ? 0.15 : 1, hue: p.wall === 'concrete' ? clamp(p.hue - 0.7, -1, 1) : p.hue, tone: p.tone, colours: 'own', age: p.age, wet: 0, care: (1 - p.care) * 0.6, damage: 0, seed: p.seed, ...extra });
const deckPav = (p) => p.coping === 'whitewash' ? { pattern: 'flags', unit: 0.5, joint: 0.035, relief: 0.35, stoneMat: 'limestone', colorStone: '#67645d', colorStone2: '#7a766d', jointMat: 'whitewash', colorJoint: '#f1eee7' }
  : p.coping === 'limestone' ? { pattern: 'setts', unit: 0.13, joint: 0.012, relief: 0.55, stoneMat: 'granite', colorStone: '#5e5c58', colorStone2: '#4a4845', colorJoint: '#45403a' }
  : p.coping === 'brick' ? { pattern: 'stretcher', unit: 0.21, joint: 0.007, relief: 0.3, stoneMat: 'brick', colorStone: '#8c4630', colorStone2: '#6a3326', colorJoint: '#a09583' }
  : p.wall === 'concrete' || p.coping === 'timber' ? { pattern: 'slabs', unit: 0.5, joint: 0.006, relief: 0.05, stoneMat: 'concrete', colorStone: '#7a776f', colorStone2: '#6c6962', colorJoint: '#57544e' }
  : { pattern: 'herringbone', unit: 0.2, joint: 0.006, relief: 0.35, stoneMat: 'brick', colorStone: '#6e3527', colorStone2: '#4a2621', colorJoint: '#7f786b', angle0: 45 };
/** a mole's top: whitewashed flagstones (Cycladic) or big concrete slabs: an area of 200 m2 in brick would cost too much */
const topPav = (p) => (p.coping === 'whitewash' ? deckPav(p) : { pattern: 'slabs', unit: 0.7, joint: 0.008, relief: 0.08, stoneMat: 'concrete', colorStone: '#7d7a72', colorStone2: '#6e6b64', colorJoint: '#5a5751' });
const BOAT_COLOURS = ['#2b3d36', '#1f3550', '#5b2a26', '#2e2f31', '#3d5a48', '#e6e1d3', '#6b2f27', '#24456b'];
const lanternOf = (p, height = 3.2) => lamp.validate({ kind: 'street', height, shade: 'lantern', shadeR: 0.16, panes: 4, stemR: 0.05, flutes: 24, metalMat: 'iron', colorMetal: p.colorBody, colorShade: '#f6ead0', age: p.age, care: p.care });
const potOf = (p, plant = 'olive', seed = 1) => planter.validate({ kind: plant === 'olive' ? 'urn' : 'rimmed', finish: 'terracotta', radius: plant === 'olive' ? 0.26 : 0.18, height: plant === 'olive' ? 0.55 : 0.3, plant, stems: 9, reach: plant === 'olive' ? 1.1 : 0.45, colorPot: '#b4603c', colorLeaf: '#5d6a4c', age: p.age, care: p.care, seed });
const stoneKind = (p) => p.wall === 'rubble' || p.wall === 'coursed';
export const materials = (p) => {
  const r = rngOf(hash32('quay-colours', p.seed)), others = BOAT_COLOURS.filter((c) => c !== p.colorHull), second = others[Math.floor(r() * others.length)], D = paving.materials(paving.validate({ ...(p.kind === 'mole' ? topPav(p) : deckPav(p)), age: p.age, care: p.care }));
  const PL = planter.materials(potOf(p)), LM = lamp.materials(lanternOf(p)), cope = p.coping === 'limestone' ? mixHex('#bdb3a0', p.colorStone, 0.25) : p.colorStone;
  return { ceramic: PL.ceramic, soil: PL.soil, leaf: PL.leaf, wood: PL.wood, bloom: PL.bloom, shade: LM.shade, bulb: LM.bulb, pave: D.pave, pave2: D.pave2, pave3: D.pave3, joint: D.joint,
    // thin flat stones in recessed lime, soot and lichen; its copes are split rough stone.
    masonry: stoneKind(p) ? { detail: 'coursed-rubble', params: masonryOf(p), slot: 'body', top: p.drop + 0.9, options: { scale: p.wall === 'rubble' ? 1.1 : 0.9 } } : { shader: 'masonry', params: masonryOf(p), slot: 'body' },
    masonry2: stoneKind(p) ? { detail: 'rough-stone', params: masonryOf(p), slot: 'body', top: p.drop + 0.9 } : { shader: 'masonry', params: masonryOf(p, { coping: p.kind === 'bridge' || p.kind === 'mole' ? 'flat' : 'brick-on-edge' }), slot: 'coping' },
    kerb: p.coping === 'whitewash' ? surface('whitewash', '#f1eee7', p.age, p.care) : surface('stone', cope, p.age, p.care), stone: surface('stone', mixHex(p.colorStone, '#8b867c', 0.4), p.age, p.care), parapet: surface('whitewash', '#f2efe9', p.age, p.care),
    timber: surface('wood', '#6b5a45', Math.min(1, p.age + 0.2), p.care), frame: surface('iron', p.colorBody, p.age, p.care), rail: surface('iron', p.colorBody, p.age, p.care), metal: surface('steel', mixHex(p.colorBody, '#55595b', 0.5), p.age, p.care), grate: surface('iron', '#3a2a20', Math.min(1, p.age + 0.3), p.care * 0.5),
    stain: { id: 'concrete', overrides: { color: '#2d3a25', color2: '#1c2417', color3: '#3f4b2d', rough: 0.55, amount: 0.9, bump: 0.6 } }, water: { id: 'plastic-gloss', overrides: { color: '#1d2925', color2: '#1d2925', rough: 0.05 } },
    rope: { id: 'linen', overrides: { color: '#c2b28a', color2: '#9a8a64', color3: '#d9cca5', scale: 4, bump: 0.6 } }, fender: surface('rubber', '#22406e', 0, 1), cord: surface('rubber', '#151515', 0, 1),
    hull: surface('painted', p.colorHull, p.age, p.care), hull3: surface('painted', second, p.age, p.care), hull2: surface('painted', '#2a2421', Math.min(1, p.age + 0.2), p.care), accent: surface('painted', p.colorAccent, p.age, p.care),
    deck: surface('wood', '#9c8160', p.age, p.care), cabin: surface('painted', p.colorAccent, p.age, p.care), roof: surface('painted', '#3c403f', p.age, p.care), glass: { id: 'lacquer-black', overrides: { color: '#1a2228', color2: '#1a2228' } },
    asphalt: surface('stone', '#424345', p.age, p.care), sail: surface('fabric', '#24456b', p.age, p.care), bike: surface('iron', '#2c4a6e', p.age, p.care), seat: surface('leather', '#2a2018', p.age, p.care), crate: surface('rattan', '#a57f4c', p.age, p.care) };
};

// ---------------------------------------------------------------- the boats:
const BOATS = {
  sloep: { length: 6.6, beam: 2.25, draft: 0.45, freeboard: 0.55, entrance: 0.36, run: 0.3, bowFull: 0.55, transom: 0.62, flare: 0.3, rake: 0.07, overhang: 0.02, bilge: 0.55, deadrise: 0.2, keel: 0.05, bulb: 0, sheer: 0.22, sternSheer: 0.04, camber: 0.02, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0.06, rails: 0, stripe: 0.07, boot: 0.06, mast: 0, fine: 1, forefoot: 0.3, decks: 0 },
  rowing: { length: 4.2, beam: 1.45, draft: 0.3, freeboard: 0.42, entrance: 0.42, run: 0.4, bowFull: 0.4, transom: 0.45, flare: 0.35, rake: 0.1, overhang: 0.03, bilge: 0.6, deadrise: 0.3, keel: 0.04, bulb: 0, sheer: 0.18, sternSheer: 0.08, camber: 0, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0.04, rails: 0, stripe: 0.05, boot: 0.05, mast: 0, fine: 1, forefoot: 0.35, decks: 0 },
  caique: { ...HULL_PRESETS.caique },
  barge: { length: 17, beam: 4.3, draft: 0.9, freeboard: 0.85, entrance: 0.13, run: 0.14, bowFull: 1.1, transom: 0.85, flare: 0.12, rake: 0.02, overhang: 0.01, bilge: 0.25, deadrise: 0, keel: 0, bulb: 0, sheer: 0.55, sternSheer: 0.3, camber: 0.05, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0.12, rails: 0, stripe: 0.16, boot: 0.15, mast: 0, fine: 0, forefoot: 0.2,
    decks: 1, deckH: 2.0, houseAt: 0.52, houseLen: 0.62, houseW: 0.9, stepFore: 0, stepAft: 0, stepSide: 0, rakeFore: 0.1, roundFore: 0.1, roundAft: 0.05, windows: 1, winPitch: 1.5, winW: 0.62, winH: 0.5, bridge: 0, wings: 0, funnel: 0, lifeboats: 0, houseMast: 0, lip: 0.15 },
  ark: { length: 14, beam: 4.8 },
};
const LAB = (top) => ({ topsides: top, bottom: FP.hull2, boot: FP.hull2, stripe: FP.accent, deck: FP.deck, fittings: FP.metal, rail: FP.rail, house: FP.cabin, roof: FP.roof, glass: FP.glass, funnel: FP.cabin, soot: FP.metal, lifeboat: FP.accent, fender: FP.fender, spar: FP.timber, sail: FP.sail, seam: FP.sail, cover: FP.sail });
const DETAIL = { frame: FP.frame, body: FP.cabin, glass: FP.glass, metal: FP.metal, accent: FP.accent, accent2: FP.accent, stain: FP.grate };
const wear = (p) => ({ age: p.age, care: 1 - p.care });
/** a houseboat ark in boat-local metres (+x the length, +z across, the waterline at y = 0): a concrete pontoon with algae at the waterline, a timber-clad house with black windows and a glazed door, a roof terrace with a railing, a front deck with pots and a bike */
function ark(b, p, L, W, K, lod, rng) {
  const fb = 0.5, dr = 0.6, hx0 = -L / 2 + 0.6, hx1 = L / 2 - 1.8, hz = W / 2 - 0.45, hH = 2.5, y0 = fb;
  b.box({ c: [0, (fb - dr) / 2, 0], s: [L, fb + dr, W], round: 0.06, seg: 2, part: FP.stone, shade: 0.5 });
  b.box({ c: [0, 0.06, 0], s: [L + 0.012, 0.3, W + 0.012], round: 0.04, seg: 1, part: FP.stain, shade: 0.4 });
  // the house: vertical boards (each its own, a little proud or sunk), the roof slab with an overhang
  b.box({ c: [(hx0 + hx1) / 2, y0 + hH / 2, 0], s: [hx1 - hx0, hH, hz * 2], round: 0.02, seg: 1, part: FP.cabin, shade: 0.5 });
  if (lod < 2) for (const sd of [-1, 1]) for (let x = hx0 + 0.07; x < hx1 - 0.05; x += 0.14) b.box({ c: [x, y0 + hH / 2, sd * (hz + 0.012)], s: [0.11, hH - 0.04, 0.02 + 0.006 * rng()], round: 0.004, seg: 1, part: FP.cabin, shade: 0.5 });
  b.box({ c: [(hx0 + hx1) / 2, y0 + hH + 0.08, 0], s: [hx1 - hx0 + 0.5, 0.16, hz * 2 + 0.5], round: 0.03, seg: 1, part: FP.roof, shade: 0.5 });
  const nw = Math.max(2, Math.floor((hx1 - hx0) / 2.6));
  for (const sd of [-1, 1]) for (let i = 0; i < nw; i++) { const x = lerp(hx0 + 1.3, hx1 - 1.3, nw > 1 ? i / (nw - 1) : 0.5); b.at(T.chain(T.move(x, y0 + 0.75, sd * (hz + 0.02)), T.rotY(sd > 0 ? 0 : Math.PI)), () => kitInto(b, 'window', { width: 1.3, height: 1.35, style: 'casement', cols: 2, rows: 1, surround: 0, sill: 0.06, depth: 0.05, ...wear(p), seed: i + 1 }, { labels: DETAIL, lod: Math.max(lod, 1) })); }
  b.at(T.chain(T.move(hx1 + 0.02, y0, 0), T.rotY(Math.PI / 2)), () => kitInto(b, 'door', { width: 0.95, height: 2.1, style: 'glazed', surround: 0, step: 0, ...wear(p), seed: 3 }, { labels: DETAIL, lod: Math.max(lod, 1) }));
  // the roof terrace's railing, the front deck: planks, pots, a bike
  kitInto(b, 'railing', { style: 'tube', height: 0.95, rails: 2, postSpacing: 1.5, ...wear(p) }, { label: FP.rail, lod: Math.max(lod, 1), path: [[hx0, y0 + hH + 0.16, -hz - 0.2], [hx1, y0 + hH + 0.16, -hz - 0.2], [hx1, y0 + hH + 0.16, hz + 0.2], [hx0, y0 + hH + 0.16, hz + 0.2], [hx0, y0 + hH + 0.16, -hz - 0.2]] });
  for (let x = hx1 + 0.1; x < L / 2 - 0.1; x += 0.16) b.box({ c: [x, y0 + 0.02, 0], s: [0.14, 0.04, W - 0.2], round: 0.006, seg: 1, part: FP.deck, shade: 0.5 });
  const pots = [[L / 2 - 0.55, -W / 2 + 0.55, 'olive'], [L / 2 - 0.45, W / 2 - 0.5, 'leaves'], [hx1 + 0.45, W / 2 - 0.4, 'leaves']];
  for (const [i, [x, z, pl]] of pots.entries()) b.at(T.move(x, y0 + 0.04, z), () => planter.draw(b, potOf(p, pl, i + 2), Math.max(lod, 1)));
  if (lod < 2) b.at(T.chain(T.move(hx1 + 0.75, y0 + 0.04, -W / 2 + 0.45), T.rotY(Math.PI / 2 + 0.1)), () => bike.draw(b, bike.validate({ style: 'dutch', basket: 'crate', stand: 'kick', steer: 0.4, age: p.age, care: p.care, seed: 7 }), 1, { role: FP.bike, free: true }));
  return { bow: [L / 2 - 0.2, y0 + 0.1, 0], stern: [-L / 2 + 0.2, y0 + 0.1, 0], side: W / 2, deckY: y0 };
}
/** a boat of a kind at the current transform (its waterline at y = 0, its length along x); returns tie points and its half beam in boat-local metres */
function boatInto(b, p, kind, top, K, lod, rng) {
  const H = BOATS[kind];
  if (kind === 'ark') return ark(b, p, H.length * (0.9 + 0.2 * rng()), H.beam, K, lod, rng);
  const F = hullInto(b, H, { labels: LAB(top), lod: Math.max(1, lod) }), bx = F.bowX ?? -H.length / 2, sx = F.sternX ?? H.length / 2, dY = (x) => F.deckY?.(x) ?? H.freeboard;
  if (kind === 'sloep') { for (const sd of [-1, 1]) pillow(b, { c: [0.6, dY(0.6) + 0.12, sd * H.beam * 0.3], r: [1.5, 0.1, 0.22], e1: 0.4, e2: 0.5, seg: 16, rings: 6, part: FP.sail, shade: 0.5 }); b.box({ c: [sx - 0.7, dY(sx - 0.7) + 0.35, 0], s: [0.5, 0.7, 0.6], round: 0.08, seg: 2, part: FP.accent, shade: 0.5 }); }
  if (kind === 'rowing') { for (const x of [-0.6, 0.6]) b.box({ c: [x, dY(x) - 0.12, 0], s: [0.22, 0.04, H.beam * 0.8], round: 0.01, seg: 1, part: FP.timber, shade: 0.5 }); for (const sd of [-1, 1]) b.tube({ pts: [[-1.4, dY(0) - 0.05, sd * 0.32], [1.3, dY(0) - 0.08, sd * 0.25]], r: 0.022, sides: 5, part: FP.timber, shade: 0.5, caps: true }); }
  if (kind === 'barge' && lod < 2) for (const [i, x] of [bx + 1.6, bx + 2.6, sx - 1.2].entries()) b.at(T.move(x, dY(x) - 0.02, (i % 2 ? 1 : -1) * H.beam * 0.28), () => planter.draw(b, potOf(p, i === 1 ? 'olive' : 'leaves', i + 4), 1));
  return { bow: [bx + 0.35, dY(bx + 0.35) + 0.05, 0], stern: [sx - 0.3, dY(sx - 0.3) + 0.05, 0], side: H.beam / 2, deckY: dY(0) };
}

// ---------------------------------------------------------------- a quay edge (the quay, and the mole's harbour side): uF is where its face stands, the water beyond it
function quayEdge(b, p, ctx, uF, o = {}) {
  const { L, LS, len, K, lod, rng, letGo, g } = ctx, D = p.drop, T0 = 0.6, under = 0.9, yB = -(D + under), timber = p.wall === 'timber', cH = timber || p.coping === 'timber' ? 0.2 : p.coping === 'brick' ? 0.11 : 0.22;
  const S = LS.every(lod ? 1.2 : 0.6), steps = [], at = (s) => LS.at(clamp(s, 0, len));
  // flights of steps: stone blocks down to the water along the face, projecting into the water
  const nSt = Math.max(3, Math.round((D + 0.05) / 0.18)), Lf = nSt * 0.3;
  for (let i = 0; i < (o.steps ?? p.steps); i++) { const sa = clamp(len * (i + 0.5) / p.steps - Lf / 2 + (rng() - 0.5) * 2, 0.4, len - Lf - 0.4); if (len > Lf + 1) steps.push([sa, sa + Lf]); }
  const free = (s, m = 0.4) => !steps.some(([a, c]) => s > a - m && s < c + m);
  // the face
  if (timber) {
    for (let s = 0.11; s < len - 0.05; s += 0.22) { const st = at(s), tl = (rng() - 0.5) * 0.03 * (0.3 + letGo), top = -0.24 - rng() * 0.05 * letGo; b.at(T.chain(T.move(...LS.pos(st, uF - 0.04, 0)), T.rotY(LS.yaw(st)), T.rotX(tl)), () => b.box({ c: [0, (yB + top) / 2, 0], s: [0.205, top - yB, 0.06], round: 0.01, seg: 1, part: FP.timber, shade: 0.5 })); }
    for (let s = 0.7; s < len; s += 1.6) { const st = at(s), q = LS.pos(st, uF + 0.1, 0); b.tube({ pts: [[q[0], yB, q[2]], [q[0], 0.06, q[2]]], r: 0.1, sides: Math.max(6, K.tube), part: FP.timber, shade: 0.5, caps: true }); }
  } else kitInto(b, 'wall', masonryOf(p, { height: D + under - cH, thickness: T0, batter: 0.06, coping: p.coping === 'brick' ? 'brick-on-edge' : 'none', copingHeight: 0.11 }), { labels: { body: FP.masonry, frame: FP.masonry2 }, lod: Math.min(lod, 2), path: S.map((st) => LS.pos(st, uF - T0 / 2, yB)) });
  // the coping: stones a metre or so long with a rounded front arris, settling; or a timber waling
  if (p.coping === 'timber' || timber) sweep(b, S, [[0.05, -0.2], [0.05, 0], [-0.3, 0], [-0.3, -0.2]], { part: FP.timber, du: uF });
  else if (p.coping !== 'brick') { let s = 0; while (s < len - 0.02) { const l = Math.min(0.9 + 0.4 * rng(), len - s), n = Math.max(2, Math.ceil(l / 0.4)), St = [], dy = (rng() - 0.5) * 0.012 * (0.3 + letGo); for (let j = 0; j <= n; j++) St.push(at(lerp(s + 0.004, s + l - 0.004, j / n)));
      sweep(b, St, [[0.05, -cH], [0.05, -0.03 + dy], [0.036, -0.008 + dy], [0.015, dy], [-0.42, dy], [-0.42, -cH]], { part: FP.kerb, du: uF + (rng() - 0.5) * 0.008 * (0.3 + letGo) }); s += l; } }
  // algae at the waterline, higher where the water slaps and the stone stays wet
  b.grid(S.length, 3, (i, j) => { const n = noise2(S[i].s * 0.7, uF, p.seed), y = j === 0 ? -D - 0.2 : j === 1 ? -D + 0.06 : -D + (0.18 + 0.32 * g) * (0.6 + 0.8 * n); return LS.pos(S[i], uF + (timber ? 0.012 : 0.004), y); }, { part: FP.stain, shade: 0.5, out: null });
  // mooring points along the top (none on the steps)
  const moor = [], ns = Math.max(1, Math.round(len / p.spacing)), sOf = (k) => (len * (k + 0.5)) / ns;
  for (let k = 0; k < ns; k++) {
    const s = sOf(k); if (!free(s, 0.6)) continue; const st = at(s), seed = 1 + ((p.seed * 13 + k * 7) % 998), y = p.bitt === 'ring' ? -cH - 0.16 : 0;
    const q = LS.pos(st, uF + (p.bitt === 'ring' ? 0.02 : -0.22), y);
    b.at(T.chain(T.move(q[0], q[1], q[2]), T.rotY(LS.yaw(st))), () => {
      if (p.bitt === 'single' || p.bitt === 'double') kitInto(b, 'bollard', { posts: p.bitt === 'double' ? 2 : 1, spacing: 0.5, radius: 0.12, height: 0.42, base: 1, ...wear(p), seed }, { label: FP.frame, labels: { stain: FP.grate }, lod: Math.max(lod, 1) });
      else if (p.bitt === 'cleat') kitInto(b, 'cleat', { length: 0.42, height: 0.15, style: 'horn', ...wear(p), seed }, { label: FP.frame, labels: { stain: FP.grate }, lod: Math.max(lod, 1) });
      else if (p.bitt === 'post') { b.revolve({ prof: [[0, 0], [0, 0.14], [0.55, 0.13], [0.62, 0.135], [0.66, 0.11], [0.68, 0]], axis: 'y', seg: Math.max(10, K.seg >> 1), part: FP.timber, shade: 0.5 }); b.revolve({ prof: [[0.6, 0.142], [0.7, 0.142], [0.72, 0.09], [0.73, 0]], axis: 'y', seg: Math.max(10, K.seg >> 1), part: FP.frame, shade: 0.5 }); }
      else { b.box({ c: [0, 0.04, -0.01], s: [0.08, 0.06, 0.03], round: 0.008, seg: 1, part: FP.frame, shade: 0.5 }); const ring = []; for (let i = 0; i <= 18; i++) { const a = TAU * i / 18; ring.push([Math.sin(a) * 0.075, -0.04 - 0.075 * Math.cos(a) + 0.075, 0.035]); } b.tube({ pts: ring, r: 0.011, sides: 5, part: FP.frame, shade: 0.5 });
        if (g > 0.15) b.box({ c: [0, -0.28, -0.012], s: [0.05 + 0.04 * g, 0.4 + 0.3 * g, 0.004], round: 0.002, seg: 1, part: FP.grate, shade: 0.4 }); }
    });
    moor.push({ s, p: p.bitt === 'ring' ? LS.pos(st, uF + 0.06, y - 0.1) : LS.pos(st, uF - 0.22, p.bitt === 'cleat' ? 0.1 : p.bitt === 'post' ? 0.55 : 0.32) });
  }
  // along the edge: chains between the bitts, a timber fender at the waterline, an iron railing (open at the steps)
  if (p.edge === 'chain' && p.bitt !== 'ring') for (let k = 0; k + 1 < moor.length; k++) b.tube({ pts: catenary(moor[k].p, moor[k + 1].p, 0.22 + 0.1 * letGo, 16), r: 0.013, sides: 5, part: FP.frame, shade: 0.4 });
  if (p.edge === 'fender') { for (const y of D > 1.1 ? [-D + 0.3, -D + 0.85] : [-D + 0.35]) sweep(b, S, [[0.17, y - 0.1], [0.17, y + 0.1], [0, y + 0.1], [0, y - 0.1]], { part: FP.timber, du: uF }); for (let s = 0.5; s < len; s += 2) { const q = LS.pos(at(s), uF + 0.085, 0); b.box({ c: [q[0], (-D - 0.5 - cH - 0.04) / 2, q[2]], s: [0.15, D + 0.5 - cH - 0.04, 0.15], round: 0.02, seg: 1, part: FP.timber, shade: 0.5 }); } }
  if (p.edge === 'railing') { const cuts = [0, ...steps.flatMap(([a, c]) => [a - 0.1, c + 0.1]), len]; for (let j = 0; j + 1 < cuts.length; j += 2) { if (cuts[j + 1] - cuts[j] < 0.8) continue; const St = LS.every(1.2).filter((st) => st.s >= cuts[j] && st.s <= cuts[j + 1]); if (St.length < 2) St.splice(0, St.length, at(cuts[j]), at(cuts[j + 1])); kitInto(b, 'railing', { style: 'wrought', height: 1.0, rails: 2, postSpacing: 1.8, spacing: 0.13, finial: 1, scroll: 1, ...wear(p) }, { label: FP.rail, lod: Math.max(lod, 1), path: St.map((st) => LS.pos(st, uF - 0.2, 0)) }); } }
  // the steps
  for (const [sa, sc] of steps) for (let i = 0; i < nSt; i++) { const s0 = sa + i * 0.3, St = [at(s0 + 0.003), at(s0 + 0.297)], y = -(i + 1) * (D + 0.05) / nSt; sweep(b, St, [[1.0, yB], [1.0, y - 0.012], [0.985, y], [0, y], [0, yB]], { part: FP.kerb, du: uF + 0.002 }); }
  // ladders down the face, their stiles running on above the coping for a handhold
  for (let i = 0; i < (o.ladders ?? p.ladders); i++) { let s = clamp(len * (i + 0.5) / Math.max(1, p.ladders) + p.spacing * 0.5, 0.5, len - 0.5); if (!free(s, 0.8)) s = clamp(s + Lf + 1.6, 0.5, len - 0.5); const st = at(s), q = LS.pos(st, uF + 0.045, -D - 0.6); b.at(T.chain(T.move(q[0], q[1], q[2]), T.rotY(LS.yaw(st))), () => kitInto(b, 'ladder', { height: D + 0.6 - 0.05, width: 0.42, extend: 0.85, ...wear(p), seed: i + 1 }, { label: FP.frame, labels: { stain: FP.grate }, lod: Math.max(lod, 1) })); }
  return { moor, steps, S };
}
/** boats moored along a face at uF: along the line one after another, on lines to the nearest mooring points, fenders over the side */
function mooredBoats(b, p, ctx, uF, moor) {
  const { LS, len, K, lod, rng } = ctx, D = p.drop, kinds = p.boat !== 'mix' ? [p.boat] : p.coping === 'whitewash' || p.kind === 'mole' ? ['caique', 'rowing', 'caique', 'sloep'] : ['sloep', 'barge', 'rowing', 'sloep', 'ark'];
  let s = 0.6 + rng();
  for (let i = 0; i < p.boats; i++) {
    const kind = kinds[(i + p.seed) % kinds.length], Lb = BOATS[kind].length, Bb = BOATS[kind].beam; if (s + Lb > len - 0.3) break;
    const st = LS.at(s + Lb / 2), flip = rng() < 0.5, c = LS.pos(st, uF + Bb / 2 + 0.32 + (kind === 'ark' ? 0.3 : 0), -D), list = (rng() - 0.5) * 0.03 * (0.4 + (1 - p.care)), tie = [];
    b.at(T.chain(T.move(c[0], c[1] + (kind === 'ark' ? 0 : -0.01), c[2]), T.rotY(LS.yaw(st) + (flip ? Math.PI : 0)), T.rotX(list)), () => {
      const B = boatInto(b, p, kind, i % 2 ? FP.hull3 : FP.hull, K, lod, rng), sd = flip ? 1 : -1;   // the quay lies to the boat's -z, or +z when it is turned round
      tie.push(b.world(B.bow), b.world(B.stern));
      for (const x of [-0.3, 0.05, 0.35]) { const fx = x * Lb, y = B.deckY * 0.55; b.tube({ pts: [[fx, B.deckY + 0.02, sd * (B.side - 0.06)], [fx, y + 0.2, sd * (B.side + 0.1)]], r: 0.008, sides: 4, part: FP.rope, shade: 0.4 }); b.at(T.move(fx, y, sd * (B.side + 0.12)), () => pillow(b, { c: [0, 0, 0], r: [0.1, 0.24, 0.1], e1: 0.8, e2: 1, seg: 10, rings: 6, part: FP.fender, shade: 0.5 })); }
      if (kind === 'ark' || kind === 'barge') { const gx = kind === 'ark' ? Lb * 0.3 : 0; beam(b, [gx, B.deckY + 0.05, sd * (B.side - 0.1)], [gx, D + 0.02, sd * (B.side + 0.95)], { w: 0.55, d: 0.05, part: FP.timber, hint: [1, 0, 0] }); }
    });
    for (const q of tie) { if (!moor.length) break; const m = moor.reduce((a, x) => (Math.hypot(x.p[0] - q[0], x.p[2] - q[2]) < Math.hypot(a.p[0] - q[0], a.p[2] - q[2]) ? x : a)); b.tube({ pts: catenary(q, m.p, 0.12 + 0.1 * rng(), 12), r: 0.012, sides: 5, part: FP.rope, shade: 0.4 }); }
    s += Lb + 0.7 + rng() * 1.8;
  }
}

// ---------------------------------------------------------------- the bridge
function bridge(b, p, ctx) {
  const { K, lod, rng, letGo, g } = ctx, D = p.drop, Sx = p.span, Wd = p.width, A = 1.6, X = Sx / 2 + A, yB = -D - 0.6, yd = (x) => p.rise * Math.max(0, 1 - (x / X) ** 2), pe = p.parapet === 'wall' ? 0.32 : 0.1;
  const n = p.arches, pw = n > 1 ? Math.max(1.0, Sx * 0.07) : 0, a = (Sx - (n - 1) * pw) / n, arches = [];
  if (p.water !== 'none') b.grid(2, 2, (i, j) => [i ? Sx / 2 : -Sx / 2, -D, j ? Wd / 2 + 7 : -Wd / 2 - 7], { part: FP.water, shade: 0.5, out: [0, -50, 0] });
  // wing walls: the quay faces along both banks, so the bridge meets a canal, with their coping
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const z0 = sz * (Wd / 2 - 0.2), z1 = sz * (Wd / 2 + 5), x = sx * Sx / 2; kitInto(b, 'wall', masonryOf(p, { height: D + 0.9 - 0.22, thickness: 0.6, batter: 0.06, coping: 'none' }), { labels: { body: FP.masonry, frame: FP.masonry2 }, lod: Math.min(lod, 2), path: [[x + sx * 0.3, -D - 0.9, z0], [x + sx * 0.3, -D - 0.9, z1]] });
    const St = lineSampler([[x, z0], [x, z1]]).every(0.5), sec = [[0.05, -0.22], [0.05, -0.03], [0.015, 0], [-0.42, 0], [-0.42, -0.22]]; sweep(b, St, sx * sz > 0 ? sec : sec.slice().reverse(), { part: FP.kerb, pos: (st, u, y) => [x - sx * u, y, st.z] }); }
  if (p.style === 'arch') {
    for (let i = 0; i < n; i++) { const x0 = -Sx / 2 + i * (a + pw), xc = x0 + a / 2, ys = -D + 0.25, f = clamp(Math.min(a / 2, yd(xc) - 0.45 - ys), 0.3, a / 2), R = (a * a / 4 + f * f) / (2 * f), yc = ys + f - R; arches.push({ x0, x1: x0 + a, xc, ys, f, R, yc }); }
    const intr = (x) => { for (const q of arches) if (x > q.x0 && x < q.x1) return q.yc + Math.sqrt(Math.max(0, q.R * q.R - (x - q.xc) ** 2)); return null; };
    const xs = []; for (let x = -X; x <= X + 1e-6; x += lod ? 0.5 : 0.25) xs.push(x); for (const q of arches) for (let k = 0; k <= 24; k++) xs.push(lerp(q.x0, q.x1, k / 24)); xs.sort((u, v) => u - v);
    const cols = []; for (const x of xs) { const inA = arches.find((q) => x >= q.x0 - 1e-6 && x <= q.x1 + 1e-6); if (inA && (Math.abs(x - inA.x0) < 1e-6 || Math.abs(x - inA.x1) < 1e-6)) { const pier = [x, yB], arc = [x, inA.ys]; cols.push(...(Math.abs(x - inA.x0) < 1e-6 ? [pier, arc] : [arc, pier])); } else cols.push([x, intr(x) ?? yB]); }
    // the two faces, the vaults, the piers' sides inside the arches, the ends
    for (const sz of [-1, 1]) b.grid(2, cols.length, (i, j) => [cols[j][0], i ? yd(cols[j][0]) - 0.06 : cols[j][1], sz * Wd / 2], { part: FP.masonry, shade: 0.5, out: [0, 0, 0], crease: 0.9 });
    for (const q of arches) { b.grid(2, 33, (i, j) => { const x = lerp(q.x0, q.x1, j / 32); return [x, q.yc + Math.sqrt(Math.max(0, q.R * q.R - (x - q.xc) ** 2)), i ? Wd / 2 : -Wd / 2]; }, { part: FP.masonry, shade: 0.5, out: [q.xc, q.ys + q.f + 3, 0] });
      for (const [x, sg] of [[q.x0, 1], [q.x1, -1]]) b.grid(2, 2, (i, j) => [x, i ? q.ys : yB, j ? Wd / 2 : -Wd / 2], { part: FP.masonry, shade: 0.5, out: [x - sg, 0, 0] });
      // the ring of stones round each arch on both faces, a keystone proud at the crown
      const th0 = Math.atan2(q.ys - q.yc, q.x0 - q.xc), th1 = Math.atan2(q.ys - q.yc, q.x1 - q.xc), ns = Math.max(7, Math.round((Math.abs(th0 - th1) * q.R) / 0.32)) | 1;
      for (const sz of [-1, 1]) for (let k = 0; k < ns; k++) { const t0 = lerp(th0, th1, k / ns), t1 = lerp(th0, th1, (k + 1) / ns), key = k === (ns - 1) / 2, r0 = q.R, r1 = q.R + (key ? 0.52 : 0.4) + (k % 2) * 0.06, P = [[Math.cos(t0) * r0, Math.sin(t0) * r0], [Math.cos(t1) * r0, Math.sin(t1) * r0], [Math.cos(t1) * r1, Math.sin(t1) * r1], [Math.cos(t0) * r1, Math.sin(t0) * r1]].map(([u, v]) => [q.xc + u * 0.995 + (u > 0 ? -0.004 : 0.004), q.yc + v]);
        b.extrude({ poly: P, z0: sz > 0 ? Wd / 2 - 0.01 : -Wd / 2 - (key ? 0.06 : 0.035), depth: (key ? 0.07 : 0.045), bevel: 0.006, part: FP.kerb, shade: 0.5 }); }
      // cutwaters on the piers, both faces
      if (q.x1 < Sx / 2 - 0.1) for (const sz of [-1, 1]) { const xm = q.x1 + pw / 2, P = [[xm - pw / 2, sz * Wd / 2], [xm + pw / 2, sz * Wd / 2], [xm, sz * (Wd / 2 + pw * 0.6)]]; b.grid(4, 3, (i, j) => (i === 0 || i === 3 ? [xm, i ? q.ys + 0.2 : yB, sz * (Wd / 2 + pw * 0.2)] : [P[j][0], i === 1 ? yB : q.ys + 0.2, P[j][1]]), { closed: true, part: FP.masonry, shade: 0.5, out: [xm, q.ys - 0.5, sz * (Wd / 2 + pw * 0.2)] }); const cap = P.map(([x, z]) => [x + (x - xm) * 0.06, z + (z - sz * Wd / 2) * 0.06]); b.grid(4, 3, (i, j) => (i === 0 || i === 3 ? [xm, q.ys + (i ? 0.4 : 0.2), sz * (Wd / 2 + pw * 0.2)] : [cap[j][0], q.ys + (i === 1 ? 0.2 : 0.32), cap[j][1]]), { closed: true, part: FP.kerb, shade: 0.5, out: [xm, q.ys + 0.3, sz * (Wd / 2 + pw * 0.2)] }); }
    }
    for (const sx of [-1, 1]) b.grid(2, 2, (i, j) => [sx * X, i ? yd(sx * X) - 0.06 : yB, j ? Wd / 2 : -Wd / 2], { part: FP.masonry, shade: 0.5, out: [0, 0, 0] });
    // a stone string course along both faces under the deck edge
    const SC = lineSampler([[-X, 0], [X, 0]]).every(lod ? 0.6 : 0.3);
    const sc = [[0.07, -0.24], [0.07, -0.05], [0.05, -0.02], [-0.03, -0.02], [-0.03, -0.24]]; for (const sz of [-1, 1]) sweep(b, SC, sz > 0 ? sc : sc.slice().reverse(), { part: FP.kerb, pos: (st, u, y) => [st.x, yd(st.x) + y, sz * (Wd / 2 + u)] });
  } else if (p.style === 'beam') {
    const piers = []; for (let i = 1; i < n; i++) piers.push(-Sx / 2 + Sx * i / n);
    for (const x of piers) { const top = yd(x) - 0.55; b.box({ c: [x, (yB + top) / 2, 0], s: [0.9, top - yB, Wd + 0.4], round: 0.04, seg: 1, part: FP.masonry, shade: 0.5 }); b.box({ c: [x, top + 0.08, 0], s: [1.05, 0.16, Wd + 0.55], round: 0.03, seg: 1, part: FP.kerb, shade: 0.5 });
      for (const sz of [-1, 1]) b.grid(4, 3, (i, j) => { const P = [[x - 0.45, sz * (Wd / 2 + 0.2)], [x + 0.45, sz * (Wd / 2 + 0.2)], [x, sz * (Wd / 2 + 0.85)]]; return i === 0 || i === 3 ? [x, i ? top : yB, sz * (Wd / 2 + 0.4)] : [P[j][0], i === 1 ? yB : top, P[j][1]]; }, { closed: true, part: FP.masonry, shade: 0.5, out: [x, (yB + top) / 2, sz * (Wd / 2 + 0.4)] }); }
    for (const sx of [-1, 1]) b.box({ c: [sx * (Sx / 2 + A / 2), (yB - 0.55) / 2, 0], s: [A, -0.55 - yB, Wd + 0.4], round: 0.04, seg: 1, part: FP.masonry, shade: 0.5 });
    const SC = lineSampler([[-X + 0.3, 0], [X - 0.3, 0]]).every(lod ? 0.8 : 0.4);
    for (const z of [-Wd / 2 + 0.35, -Wd / 6, Wd / 6, Wd / 2 - 0.35]) sweep(b, SC, [[0.09, -0.5], [0.09, -0.47], [0.012, -0.47], [0.012, -0.09], [0.09, -0.09], [0.09, -0.06], [-0.09, -0.06], [-0.09, -0.09], [-0.012, -0.09], [-0.012, -0.47], [-0.09, -0.47], [-0.09, -0.5]], { part: FP.frame, caps: false, pos: (st, u, y) => [st.x, yd(st.x) + y, z + u] });
    const fa = [[0.06, -0.42], [0.06, 0.02], [-0.02, 0.02], [-0.02, -0.42]]; for (const sz of [-1, 1]) sweep(b, SC, sz > 0 ? fa : fa.slice().reverse(), { part: FP.frame, pos: (st, u, y) => [st.x, yd(st.x) + y, sz * (Wd / 2 + u)] });
    b.grid(SC.length, 2, (i, j) => [SC[i].x, yd(SC[i].x) - 0.06, j ? Wd / 2 : -Wd / 2], { part: FP.metal, shade: 0.5, out: [0, 50, 0] });
  } else {
    // a timber footbridge: pairs of piles every 3 m, headstocks, stringers, planks across (one gone now and then), simple timber railings
    const np = Math.max(1, Math.round(Sx / 3)), xs = []; for (let i = 0; i <= np; i++) xs.push(-Sx / 2 + Sx * i / np);
    for (const x of xs) { for (const sz of [-1, 1]) { const q = [x + (rng() - 0.5) * 0.06, sz * (Wd / 2 - 0.12)]; b.tube({ pts: [[q[0], yB, q[1]], [q[0] + (rng() - 0.5) * 0.04 * (0.3 + letGo), yd(x) - 0.2, q[1]]], r: 0.12, sides: Math.max(7, K.tube), part: FP.timber, shade: 0.5, caps: true }); } beam(b, [x, yd(x) - 0.27, -Wd / 2 - 0.05], [x, yd(x) - 0.27, Wd / 2 + 0.05], { w: 0.16, d: 0.2, part: FP.timber, hint: [1, 0, 0] }); }
    const SC = lineSampler([[-Sx / 2 - 0.5, 0], [Sx / 2 + 0.5, 0]]).every(0.5);
    for (const z of [-Wd / 2 + 0.15, 0, Wd / 2 - 0.15]) sweep(b, SC, [[0.07, -0.21], [0.07, -0.05], [-0.07, -0.05], [-0.07, -0.21]], { part: FP.timber, pos: (st, u, y) => [st.x, yd(st.x) + y, z + u] });
    for (let x = -Sx / 2 - 0.45; x < Sx / 2 + 0.45; x += 0.17) { if (letGo > 0.45 && rng() < (letGo - 0.45) * 0.12) continue; const sl = Math.atan2(yd(x + 0.05) - yd(x - 0.05), 0.1); b.at(T.chain(T.move(x, yd(x) - 0.025, 0), T.rotZ(sl + (rng() - 0.5) * 0.02 * letGo)), () => b.box({ c: [0, 0, 0], s: [0.15, 0.045, Wd - 0.04 + (rng() - 0.5) * 0.06], round: 0.006, seg: 1, part: FP.deck, shade: 0.5 })); }
  }
  // the deck: paved over arches and beams (in pieces that follow the hump, the pattern running on), planks on a footbridge
  // a carriageway of asphalt down the middle of a wide bridge, its pavements paved (a brick deck of 150 m2 would be 150,000 triangles)
  if (p.style !== 'timber') { const P0 = paving.validate({ ...deckPav(p), age: p.age, care: p.care }), seg = 1.2, cw = Wd >= 5 ? Wd / 2 - pe - 1.4 : 0; let acc = 0;
    for (let x = -X; x < X - 1e-6; x += seg) { const x1 = Math.min(X, x + seg), sl = Math.atan2(yd(x1) - yd(x), x1 - x), l = Math.hypot(x1 - x, yd(x1) - yd(x)), P = { ...P0, angle: deckPav(p).angle0 ?? 0, seed: p.seed }, bands = cw > 0 ? [[-Wd / 2 + pe, -cw], [cw, Wd / 2 - pe]] : [[-Wd / 2 + pe, Wd / 2 - pe]];
      b.at(T.chain(T.move(x, yd(x) - 0.035, 0), T.rotZ(sl), T.move(-acc, 0, 0)), () => { for (const [z0, z1] of bands) paving.draw(b, P, Math.max(lod, 1), { area: [[acc, z0], [acc + l + 0.004, z0], [acc + l + 0.004, z1], [acc, z1]] }); if (cw > 0) { b.grid(2, 2, (i, j) => [i ? acc + l + 0.004 : acc, 0.026, j ? cw : -cw], { part: FP.asphalt, shade: 0.5, out: [acc, -9, 0] }); for (const sz of [-1, 1]) b.box({ c: [acc + l / 2, 0.06, sz * (cw + 0.06)], s: [l + 0.004, 0.16, 0.12], round: 0.015, seg: 1, part: FP.kerb, shade: 0.5 }); } }); acc += l; } }
  // parapets: iron railings or masonry walls following the hump; lanterns at the ends
  const edge = (sz) => { const St = lineSampler([[-X, 0], [X, 0]]).every(1.0); return St.map((st) => [st.x, yd(st.x), sz * (Wd / 2 - (p.parapet === 'wall' ? 0.16 : 0.07))]); };
  if (p.parapet === 'railing' || p.style === 'timber' && p.parapet !== 'none') for (const sz of [-1, 1]) kitInto(b, 'railing', { style: p.style === 'timber' ? 'timber' : 'wrought', height: 1.05, rails: 2, postSpacing: 1.6, spacing: 0.12, finial: 1, scroll: 1, ...wear(p) }, { label: p.style === 'timber' ? FP.timber : FP.rail, lod: Math.max(lod, 1), path: edge(sz) });
  else if (p.parapet === 'wall') for (const sz of [-1, 1]) kitInto(b, 'wall', masonryOf(p, { height: 0.85, thickness: 0.32, batter: 0, coping: 'flat', copingHeight: 0.1 }), { labels: { body: FP.masonry, frame: FP.masonry2 }, lod: Math.min(lod, 2), path: edge(sz) });
  const L3 = lanternOf(p), at = [];
  if (p.lamps >= 1) at.push([-X + 0.35, -1], [X - 0.35, 1]); if (p.lamps >= 2) at.push([-X + 0.35, 1], [X - 0.35, -1]); if (p.lamps >= 3) at.push([0, -1], [0, 1]);
  for (const [x, sz] of at) b.at(T.move(x, yd(x), sz * (Wd / 2 - 0.25)), () => lamp.draw(b, L3, lod));
  b.socket('deck', [0, yd(0), 0]);
}

// ---------------------------------------------------------------- the mole
function mole(b, p, ctx) {
  const { L, LS, len, K, lod, rng, letGo, g } = ctx, D = p.drop, W2 = p.width / 2, S = LS.every(lod ? 1.2 : 0.6), slope = 2.2, foot = -D - 1.2, uT = -W2 - slope * (-foot);
  const E = quayEdge(b, p, ctx, W2, { steps: 0 });
  if (p.water !== 'none') { strip(b, S, LS, [[W2, -D], [W2 + 9, -D]], FP.water); strip(b, S, LS, [[uT - 6, -D], [-W2 - 0.5, -D]], FP.water); }
  // the top: paved from the parapet to the coping
  paveStrip(b, L, LS, { ...topPav(p), age: p.age, care: p.care }, -W2 + 0.55, W2 - 0.42, lod, 3, 0, len, -0.026);
  // the parapet on the sea side: whitewashed with a rounded top (Cycladic), or the masonry wall with a flat coping
  if (p.parapet !== 'none') { if (p.coping === 'whitewash') sweep(b, S, [[0.0, -0.2], [0.0, 0.85], [-0.06, 1.0], [-0.24, 1.06], [-0.42, 1.0], [-0.48, 0.85], [-0.48, -0.2]], { part: FP.parapet, du: -W2 + 0.5 });
    else kitInto(b, 'wall', masonryOf(p, { height: 1.0, thickness: 0.48, batter: 0, coping: 'flat', copingHeight: 0.1 }), { labels: { body: FP.masonry, frame: FP.masonry2 }, lod: Math.min(lod, 2), path: S.map((st) => LS.pos(st, -W2 + 0.26, 0)) }); }
  // the sea side: a sloping revetment under armour stones, each its own shape and lean
  b.grid(S.length, 2, (i, j) => LS.pos(S[i], j ? uT : -W2 + 0.02, j ? foot : -0.05), { part: FP.stone, shade: 0.5, out: null });
  const nb = Math.round(len * (lod ? 1.6 : 3) * (slope * (-foot)) / 3.2);
  for (let k = 0; k < nb; k++) { const s = rng() * len, t = Math.sqrt(rng()), u = lerp(-W2 - 0.25, uT + 0.4, t), y = lerp(-0.15, foot + 0.2, t), r = 0.35 + 0.35 * rng(), st = LS.at(s), q = LS.pos(st, u, y + r * 0.3), sd = rng() * 9;
    b.at(T.chain(T.move(q[0], q[1], q[2]), T.rotY(rng() * TAU), T.rotX((rng() - 0.5) * 0.6)), () => pillow(b, { c: [0, 0, 0], r: [r * (0.9 + 0.4 * rng()), r * (0.6 + 0.3 * rng()), r * (0.8 + 0.3 * rng())], e1: 0.55 + 0.3 * rng(), e2: 0.5 + 0.35 * rng(), seg: lod ? 8 : 12, rings: lod ? 5 : 7, part: FP.stone, shade: 0.5, mod: (x, yy, z) => 1 + 0.12 * (noise2(x * 3 + sd, z * 3 + yy * 2, 3) - 0.5) })); }
  // the head: a wall across the end, and the harbour light
  const end = LS.at(len), e0 = LS.pos(end, -W2 + 0.2, 0), e1 = LS.pos(end, W2, 0), push = [end.tx * 0.3, end.tz * 0.3];
  kitInto(b, 'wall', masonryOf(p, { height: D + 0.68, thickness: 0.6, batter: 0.06, coping: 'none' }), { labels: { body: FP.masonry, frame: FP.masonry2 }, lod: Math.min(lod, 2), path: [[e0[0] + push[0], -D - 0.9, e0[2] + push[1]], [e1[0] + push[0], -D - 0.9, e1[2] + push[1]]] });
  if (p.lamps > 0) { const c = LS.pos(LS.at(Math.max(0, len - 1.6)), 0, 0), seg = Math.max(12, K.seg >> 1);
    b.at(T.move(c[0], 0, c[2]), () => { b.revolve({ prof: [[0, 0], [0, 0.95], [0.25, 0.95], [0.3, 0.75], [4.4, 0.55], [4.4, 0]], axis: 'y', seg, part: FP.parapet, shade: 0.5 }); b.revolve({ prof: [[3.2, 0.6], [4.0, 0.565], [4.0, 0]], axis: 'y', seg, part: FP.accent, shade: 0.5, out: [0, 3.6, 0] });
      b.revolve({ prof: [[4.4, 0], [4.4, 0.85], [4.5, 0.85], [4.5, 0]], axis: 'y', seg, part: FP.frame, shade: 0.5 }); const ring = (y) => { const pts = []; for (let k = 0; k <= seg; k++) { const a = TAU * k / seg; pts.push([Math.sin(a) * 0.8, y, Math.cos(a) * 0.8]); } return pts; }; b.tube({ pts: ring(5.4), r: 0.02, sides: 5, part: FP.frame, shade: 0.5 });
      for (let k = 0; k < 8; k++) { const a = TAU * k / 8; b.tube({ pts: [[Math.sin(a) * 0.8, 4.5, Math.cos(a) * 0.8], [Math.sin(a) * 0.8, 5.4, Math.cos(a) * 0.8]], r: 0.015, sides: 4, part: FP.frame, shade: 0.5, caps: true }); }
      b.revolve({ prof: [[4.5, 0.36], [5.35, 0.36]], axis: 'y', seg, part: FP.shade, shade: 0.8, out: [0, 4.9, 0] }); b.revolve({ prof: [[5.3, 0.45], [5.42, 0.45], [5.75, 0.2], [5.9, 0.05], [5.95, 0]], axis: 'y', seg, part: FP.accent, shade: 0.5, out: [0, 5.0, 0] });
      b.blob({ c: [0, 4.92, 0], r: [0.14, 0.18, 0.14], seg: 10, part: FP.bulb, shade: 1 }); b.socket('bulb', [0, 4.92, 0]); }); }
  if (p.boats > 0) mooredBoats(b, p, ctx, W2, E.moor);
}

// ---------------------------------------------------------------- one mooring point on a piece of coping, a line looped on it and coiled beside it
function bollardKind(b, p, ctx) {
  const { K, lod } = ctx, seed = p.seed, ring = p.bitt === 'ring';
  b.box({ c: [0, -0.11, 0], s: [1.4, 0.22, 0.5], round: 0.02, seg: 2, part: FP.kerb, shade: 0.5 });
  if (ring) b.box({ c: [0, -0.6, 0.06], s: [1.4, 0.8, 0.4], round: 0.01, seg: 1, part: FP.masonry, shade: 0.5 });
  b.at(T.move(0, ring ? -0.4 : 0, ring ? 0.27 : 0), () => {
    if (p.bitt === 'single' || p.bitt === 'double') kitInto(b, 'bollard', { posts: p.bitt === 'double' ? 2 : 1, spacing: 0.5, radius: 0.12, height: 0.42, base: 1, ...wear(p), seed }, { label: FP.frame, labels: { stain: FP.grate }, lod });
    else if (p.bitt === 'cleat') kitInto(b, 'cleat', { length: 0.42, height: 0.15, style: 'horn', ...wear(p), seed }, { label: FP.frame, labels: { stain: FP.grate }, lod });
    else if (p.bitt === 'post') { b.revolve({ prof: [[0, 0], [0, 0.14], [0.55, 0.13], [0.62, 0.135], [0.66, 0.11], [0.68, 0]], axis: 'y', seg: K.seg >> 1, part: FP.timber, shade: 0.5 }); b.revolve({ prof: [[0.6, 0.142], [0.7, 0.142], [0.72, 0.09], [0.73, 0]], axis: 'y', seg: K.seg >> 1, part: FP.frame, shade: 0.5 }); }
    else { b.box({ c: [0, 0.04, -0.01], s: [0.08, 0.06, 0.03], round: 0.008, seg: 1, part: FP.frame, shade: 0.5 }); const pts = []; for (let i = 0; i <= 24; i++) { const a = TAU * i / 24; pts.push([Math.sin(a) * 0.075, 0.075 - 0.075 * Math.cos(a) - 0.04, 0.035]); } b.tube({ pts, r: 0.011, sides: 6, part: FP.frame, shade: 0.5 }); }
  });
  // the line: an eye round the post (or through the ring), led off and coiled flat on the stone beside it
  const yE = ring ? -0.44 : p.bitt === 'cleat' ? 0.1 : p.bitt === 'post' ? 0.5 : 0.3, rE = p.bitt === 'post' ? 0.16 : p.bitt === 'cleat' ? 0.06 : 0.14, eye = [];
  for (let i = 0; i <= 24; i++) { const a = TAU * i / 24; eye.push([(p.bitt === 'double' ? -0.25 : 0) + Math.sin(a) * rE, yE + 0.012 * Math.sin(a * 2), (ring ? 0.3 : 0) + Math.cos(a) * rE]); }
  if (!ring) b.tube({ pts: eye, r: 0.016, sides: 6, part: FP.rope, shade: 0.4 });
  const coil = [[(p.bitt === 'double' ? -0.25 : 0) + rE, yE, 0], [0.38, 0.05, 0.08]]; for (let i = 0; i <= 3 * 20; i++) { const a = TAU * i / 20, r = 0.06 + 0.012 * i / 20 * 3.2; coil.push([0.42 + Math.cos(a) * r, 0.016 + (i / 60) * 0.004, 0.1 + Math.sin(a) * r]); }
  b.tube({ pts: coil, r: 0.015, sides: 6, part: FP.rope, shade: 0.4 });
  b.socket('tie', [0, yE, 0]);
}

// ---------------------------------------------------------------- the entry
export function draw(b, p, lod = 0, o = {}) {
  const L = lineOf(p, o), LS = lineSampler(L), len = LS.length, K = lodOf(lod), rng = rngOf(hash32('quay', p.kind, p.seed)), letGo = 1 - p.care, g = clamp(p.age * (1.2 - 0.4 * p.care), 0, 1), ctx = { L, LS, len, K, lod, rng, letGo, g };
  if (p.kind === 'bridge') bridge(b, p, ctx);
  else if (p.kind === 'bollard') bollardKind(b, p, ctx);
  else if (p.kind === 'mole') mole(b, p, ctx);
  else {
    const E = quayEdge(b, p, ctx, 0);
    if (p.deck > 0) paveStrip(b, L, LS, { ...deckPav(p), age: p.age, care: p.care }, -p.deck - 0.42, -0.424, Math.max(lod, 1), 2, 0, len, -0.026);
    if (p.water !== 'none') strip(b, E.S, LS, [[0, -p.drop], [p.boats > 0 ? 8 : 4, -p.drop]], FP.water);
    if (p.boats > 0) mooredBoats(b, p, ctx, 0, E.moor);
  }
  if (p.kind !== 'bridge') { b.socket('start', LS.pos(LS.at(0), 0, 0)); b.socket('end', LS.pos(LS.at(len), 0, 0)); }
  return b;
}
export function build(p, lod = 0, o = {}) { return draw(new Part(), p, lod, o).finish(); }

export const PRESETS = {
  'quay, Amsterdam brick with granite': { kind: 'quay', wall: 'brick', coping: 'granite', bitt: 'single', edge: 'none', drop: 1.3, spacing: 7, steps: 1, ladders: 1, deck: 2.2, route: [[-9, 0], [9, 0]], hue: 0.1, tone: 0.4, age: 0.55, care: 0.6 },
  'quay, Amsterdam canal with boats': { kind: 'quay', wall: 'brick', coping: 'granite', bitt: 'ring', edge: 'none', drop: 1.2, spacing: 6, steps: 0, ladders: 1, deck: 2, boats: 3, boat: 'mix', route: [[-14, 0], [14, 0]], colorHull: '#2b3d36', colorAccent: '#e6e1d3', age: 0.5, care: 0.6, seed: 2 },
  'quay, houseboats on a curve': { kind: 'quay', wall: 'brick', coping: 'granite', bitt: 'post', edge: 'none', drop: 1.1, spacing: 9, steps: 0, ladders: 0, deck: 1.5, boats: 2, boat: 'ark', route: [[-16, 0], [0, 2.5], [16, 0]], colorAccent: '#5f5446', age: 0.45, care: 0.7, seed: 3 },
  'quay, timber edge with a fender': { kind: 'quay', wall: 'timber', coping: 'timber', bitt: 'post', edge: 'fender', drop: 0.9, spacing: 5, steps: 0, ladders: 1, deck: 0, route: [[-7, 0], [7, 0]], age: 0.7, care: 0.4, seed: 4 },
  'quay, Cycladic harbour': { kind: 'quay', wall: 'rubble', coping: 'whitewash', bitt: 'double', edge: 'none', drop: 1.0, spacing: 8, steps: 1, ladders: 0, deck: 2, boats: 2, boat: 'caique', route: [[-10, 0], [10, 0]], colorHull: '#eeebe4', colorAccent: '#2563a8', hue: -0.2, tone: 0.6, age: 0.4, care: 0.75, seed: 5 },
  'quay, concrete harbour with chains': { kind: 'quay', wall: 'concrete', coping: 'granite', bitt: 'double', edge: 'chain', drop: 2.2, spacing: 6, steps: 0, ladders: 2, deck: 0, route: [[-9, 0], [9, 0]], age: 0.5, care: 0.5, seed: 6 },
  'quay, stone with a railing': { kind: 'quay', wall: 'coursed', coping: 'limestone', bitt: 'cleat', edge: 'railing', drop: 1.6, spacing: 6, steps: 1, ladders: 0, deck: 2, route: [[-8, 0], [8, 0]], colorBody: '#1f2a26', age: 0.4, care: 0.7, seed: 7 },
  'canal bridge, brick arch': { kind: 'bridge', style: 'arch', arches: 1, span: 11, width: 8, rise: 0.8, drop: 1.4, wall: 'brick', coping: 'granite', parapet: 'railing', lamps: 2, hue: 0.1, tone: 0.45, age: 0.5, care: 0.65 },
  'canal bridge, three arches': { kind: 'bridge', style: 'arch', arches: 3, span: 20, width: 9, rise: 1.0, drop: 1.4, wall: 'brick', coping: 'granite', parapet: 'wall', lamps: 4, hue: 0.05, tone: 0.4, age: 0.55, care: 0.6, seed: 2 },
  'canal bridge, steel beams on stone piers': { kind: 'bridge', style: 'beam', arches: 2, span: 14, width: 7, rise: 0.25, drop: 1.4, wall: 'coursed', coping: 'granite', parapet: 'railing', lamps: 2, colorBody: '#2f4a3c', age: 0.4, care: 0.7, seed: 3 },
  'footbridge, timber on piles': { kind: 'bridge', style: 'timber', span: 9, width: 2.2, rise: 0.3, drop: 0.9, parapet: 'railing', lamps: 0, age: 0.7, care: 0.4, seed: 4 },
  'mooring bitt, cast iron': { kind: 'bollard', bitt: 'single', colorBody: '#1e2120', age: 0.6, care: 0.5 },
  'mooring bitt, double': { kind: 'bollard', bitt: 'double', colorBody: '#232526', age: 0.55, care: 0.55, seed: 2 },
  'mooring cleat': { kind: 'bollard', bitt: 'cleat', colorBody: '#3b3e3f', age: 0.4, care: 0.7, seed: 3 },
  'mooring post, timber': { kind: 'bollard', bitt: 'post', age: 0.7, care: 0.45, seed: 4 },
  'mooring ring in the wall': { kind: 'bollard', bitt: 'ring', colorBody: '#2a2624', age: 0.65, care: 0.5, seed: 5 },
  'harbour mole, Cycladic': { kind: 'mole', wall: 'rubble', coping: 'whitewash', parapet: 'wall', bitt: 'double', width: 7, drop: 1.4, spacing: 9, ladders: 1, lamps: 1, boats: 2, boat: 'caique', route: [[-16, 0], [4, -1.5], [16, -6]], colorHull: '#eeebe4', colorAccent: '#b8322a', colorStone: '#8d877b', hue: -0.15, tone: 0.6, age: 0.45, care: 0.7 },
  'harbour mole, stone breakwater': { kind: 'mole', wall: 'ashlar', coping: 'granite', parapet: 'wall', bitt: 'single', width: 8, drop: 2, spacing: 10, ladders: 1, lamps: 1, boats: 0, route: [[-18, 0], [18, 0]], colorAccent: '#2f7a4a', colorStone: '#7a776f', hue: -0.4, tone: 0.5, age: 0.6, care: 0.5, seed: 2 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => { const v = validateWith(schema, params); if (Array.isArray(params?.line)) v.line = params.line; return v; };
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('quay-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, PRESETS, defaults, validate, variant, preset, materials };
