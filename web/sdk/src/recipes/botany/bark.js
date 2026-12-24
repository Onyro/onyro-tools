// The bark table: one solid-noise bark shader (materials.js) reads a row of numbers per bark kind. Kinds are rows, never shaders. A row: ridge frequency (1/m, round the branch), ridge depth, stretch (how much longer the features run along the branch than across), noise scale; lenticel amount, patch amount, patch scale, crack amount; colour A (the ridge top), colour B (the groove or the second patch colour), roughness; band / ring amount, ring frequency, polish, lichen (how much lichen the kit's bark grows: sdk/src/shading). REAL SIZES. The first five texels are noise frequencies; four more hold a bark as it is measured on a trunk, in metres, read by bark-real.js (0 everywhere: the row draws as before): plates { amount, wide, high (metres of one plate), crack (its share that is furrow), flakeWide, flakeHigh (the small flakes a plate is made of), fresh (the share of flakes that broke off and show new bark), depth (metres), ragged (how torn the edges are), freshA, freshB (new bark, and old new bark), pale (the lichen-pale flakes) } lines { amount, wide, gap (metres between two rows), foot (black, cracked bark: 0 none; most at the foot, some diamonds above), peel (thin curls), colour }
import { hex } from './math.js';

export const BARKS = [];
const byName = new Map();
export function defineBark(name, o) {
  if (byName.has(name)) return byName.get(name);
  const b = { name, ridgeFreq: 8, ridgeDepth: 0.5, stretch: 0.12, scale: 1, lenticel: 0, patch: 0, patchScale: 0.7, crack: 0, a: '#6b5a4a', b: '#3a2f27', rough: 0.9, ring: 0, ringFreq: 6, polish: 0, lichen: 0, plates: null, lines: null, ...o };
  b.id = BARKS.length; BARKS.push(b); byName.set(name, b.id); return b.id;
}
export const barkId = (name) => byName.get(name) ?? 0;
export const BARK_W = 9, BARK_H = 80;
const lin = (c) => c.map((v) => Math.pow(v, 2.2));
const PL = { grey: 0.85, wide: 0.065, high: 0.26, crack: 0.05, flakeWide: 0.026, flakeHigh: 0.05, fresh: 0.13, depth: 0.0075, ragged: 1, freshA: '#a4694a', freshB: '#74402f', pale: 0.3 }, LI = { wide: 0.021, gap: 0.0078, foot: 1, peel: 0.8, colour: '#75695c' };
/** a row's plates as the shader reads them, four vec4 (barkTableData's texels 5 to 8). share: the broken-off flakes' colours as shares of the tree's own bark colour (0.3 grey = that colour), for the grove, whose trunks take their colour from the tree */
export const plateTexels = (r, share = false, set = false) => { const p = { ...PL, ...r }; if (p.net) return netTexels(p, share, set); const [fa, fb] = share && r.share ? r.share : [p.freshA, p.freshB]; return [[Math.max(0.01, p.grey), p.wide, p.high, p.crack], [p.flakeWide, p.flakeHigh, p.fresh, p.depth], [...lin(hex(fa)), p.ragged], [...lin(hex(fb)), p.pale]]; };
/** a net row: [wander, wide, high, crack], [flakeWide, flakeHigh, -1 - twist, depth], [cross, far, swell, ragged], [its own colour (0: the tree's), pale]. set: the tree's bark was coloured by hand, so it keeps that colour */
const netTexels = (p, share, set) => { const c = !p.base || set ? [0, 0, 0] : lin(hex(p.base)), d = share && p.of ? lin(hex(p.of[0])).map((v, i) => v * p.of[1][i] / 0.3) : [1, 1, 1]; return [[p.wander, p.wide, p.high, p.crack], [p.flakeWide, p.flakeHigh, -1 - (p.twist ?? 0), p.depth], [p.cross, p.far, p.swell, p.ragged], [...c.map((v, i) => v / d[i]), p.pale]]; };
/* the rows stand twice in both tables: */
export const SET_ROWS = 20, setBark = (c) => typeof c === 'string' && !/^#?f{3}(f{3})?$/i.test(c);
/*
 * THE BARKS AT REAL SIZES. One list for both tree engines, values only, never a shader
 * a tree. net: ridges between furrows instead of plates (bark-real.js); base: the bark's own colour, measured on photos of the tree in plain daylight, for a tree whose bark nobody coloured; of: what the grove would have drawn it in (palette, species tint), so the row can say it as a share. Which tree wears which: KIT_REAL and GROVE_REAL below; a tree in neither keeps its bark
 */
export const REAL_BARKS = {
  birch: { lines: { wide: 0.03, gap: 0.0135, colour: '#6b5f53' } },
  aleppo: { plates: { pale: 0.16, share: ['#b0866a', '#8f6a56'] } },
  stone: { plates: { wide: 0.13, high: 0.42, crack: 0.075, flakeWide: 0.05, flakeHigh: 0.12, fresh: 0.42, depth: 0.012, ragged: 0.6, grey: 0.6, freshA: '#a87456', freshB: '#96583a', pale: 0.18, share: ['#b8907a', '#a87a62'] } },
  oak: { plates: { net: 1, wide: 0.032, high: 0.2, crack: 0.055, wander: 1.4, flakeWide: 0.04, flakeHigh: 0.07, cross: 0.85, depth: 0.011, ragged: 0.9, swell: 0.12, pale: 0.25, far: 0.61, base: '#6f685e', of: ['#6d6457', [1, 1, 1]] } },
  scots: { plates: { wide: 0.07, high: 0.24, crack: 0.06, flakeWide: 0.03, flakeHigh: 0.06, fresh: 0.14, depth: 0.012, ragged: 0.65, freshA: '#b3927b', freshB: '#a47a64', pale: 0.25 } },
  /* a spruce: thin round scales, two or three centimetres, grey with a little red brown */
  scales: { plates: { wide: 0.044, high: 0.062, crack: 0.05, flakeWide: 0.024, flakeHigh: 0.03, fresh: 0.06, depth: 0.006, ragged: 1.1, grey: 0.5, freshA: '#7d5a49', freshB: '#65483c', pale: 0.2, share: ['#97806f', '#8c7566'] } },
  /* a lime, an ash, a sweet chestnut, a jacaranda: long ridges in a net, in the tree's own colour */
  ridges: { plates: { net: 1, wide: 0.03, high: 0.24, crack: 0.048, wander: 1.4, flakeWide: 0.034, flakeHigh: 0.09, cross: 0.5, depth: 0.01, ragged: 1, swell: 0.1, pale: 0.12, far: 0.62 } },
  /* an olive: old and twisted, hollows and swellings, few and small plates */
  knots: { plates: { net: 1, wide: 0.11, high: 0.5, crack: 0.03, wander: 2.5, flakeWide: 0.04, flakeHigh: 0.08, cross: 0.3, depth: 0.015, ragged: 1.7, swell: 0.55, pale: 0.35, far: 0.7, base: '#77766c', of: ['#7d7366', [1.12, 1.1, 1.08]] } },
  /* a yew, a strawberry tree: thin strips up the trunk, a little red where one came off */
  strips: { plates: { wide: 0.027, high: 1.1, crack: 0.11, flakeWide: 0.014, flakeHigh: 0.17, fresh: 0.1, depth: 0.007, ragged: 0.45, grey: 0.5, freshA: '#9a6a50', freshB: '#7a5442', pale: 0.12, share: ['#a98a78', '#9c7d6c'] } },
  /* a plane tree, the oriental one of Greece: no cracks, thin sheets larger than a hand, tan where one fell, grey brown where it has not, close in tone */
  patches: { plates: { wide: 0.22, high: 0.3, crack: 0.014, flakeWide: 0.09, flakeHigh: 0.12, fresh: 0.85, depth: 0.0022, ragged: 0.9, grey: 0.8, freshA: '#b59f80', freshB: '#9c866c', pale: 0.04 } },
  /* a hawthorn: an oak's ridges, narrower and shallower */
  blocks: { plates: { net: 1, wide: 0.034, high: 0.21, crack: 0.05, wander: 1.3, flakeWide: 0.042, flakeHigh: 0.075, cross: 0.85, depth: 0.009, ragged: 0.8, swell: 0.12, pale: 0.4, far: 0.66, base: '#837f71', of: ['#6d6457', [1, 1, 1]] } },
  /* a cherry: long pale dashes round a smooth stem, no black foot */
  cherry: { lines: { wide: 0.05, gap: 0.02, foot: 0, peel: 0.5, colour: '#a88a70' } },
  /* an alder: broad ridges, short furrows, angular plates */
  alder: { plates: { net: 1, wide: 0.038, high: 0.34, crack: 0.06, wander: 1.6, flakeWide: 0.05, flakeHigh: 0.09, cross: 0.8, depth: 0.013, ragged: 1, swell: 0.15, pale: 0.45, far: 0.65, base: '#84816f', of: ['#6d6457', [0.68, 0.68, 0.7]] } },
  /* a cypress: fibres longer than a man, leaning a little round the trunk, grey over red brown */
  fibres: { plates: { net: 1, twist: 0.13, wide: 0.026, high: 0.3, crack: 0.042, wander: 3.4, flakeWide: 0.02, flakeHigh: 0.2, cross: 0.6, depth: 0.005, ragged: 3.4, swell: 0.1, pale: 0.14, far: 0.5, base: '#857d74' } },
  /* a willow: narrow grey ridges that cross */
  willow: { plates: { net: 1, twist: 0.04, wide: 0.044, high: 0.32, crack: 0.062, wander: 2.2, flakeWide: 0.045, flakeHigh: 0.09, cross: 0.7, depth: 0.013, ragged: 2.4, swell: 0.1, pale: 0.2, far: 0.62, base: '#77766e' } },
  /* a Greek fir: smooth and pale grey; small plates on an old trunk only (cross below 0) */
  fir: { plates: { net: 1, wide: 0.045, high: 0.13, crack: 0.065, wander: 3.6, flakeWide: 0.05, flakeHigh: 0.045, cross: -1, depth: 0.005, ragged: 0.6, swell: 0.15, pale: 0.3, far: 0.78, base: '#8b8a82', of: ['#6d6457', [0.8, 0.78, 0.76]] } },
  /* a kermes oak: grey, finely cracked */
  kermes: { plates: { net: 1, wide: 0.026, high: 0.12, crack: 0.04, wander: 1.3, flakeWide: 0.03, flakeHigh: 0.045, cross: 0.7, depth: 0.006, ragged: 0.8, swell: 0.12, pale: 0.25, far: 0.6, base: '#807c72', of: ['#6d6457', [0.85, 0.8, 0.72]] } },
  /* the new oak: the oak's bark with the second, larger size of furrow (pale + 1: bark-real.js), which reads as furrowed from across a clearing. New rows go last: a row's number is in saved tiles */
  oak2: { plates: { net: 1, wide: 0.032, high: 0.2, crack: 0.055, wander: 1.4, flakeWide: 0.04, flakeHigh: 0.07, cross: 0.85, depth: 0.011, ragged: 0.9, swell: 0.12, pale: 1.25, far: 0.61, base: '#6f685e', of: ['#6d6457', [1, 1, 1]] } },
};
Object.values(REAL_BARKS).forEach((r, i) => { r.row = i + 1; });
/** by species, never by bark kind alone: a stone pine and an Aleppo pine share the kind 'pine' and look nothing alike. KIT_REAL: our engine's trees; GROVE_REAL: the grove's; GROVE_KIND: a grove tree not named takes its bark kind's */
export const KIT_REAL = { birch: 'birch', 'aleppo-pine': 'aleppo', 'stone-pine': 'stone', cherry: 'cherry', spruce: 'scales', willow: 'willow', linden: 'ridges', jacaranda: 'ridges', cypress: 'fibres', plane: 'patches' };
export const GROVE_REAL = { oak2: 'oak2', stonepine: 'stone', aleppo: 'aleppo', spruce2: 'scales', ash: 'ridges', alder: 'alder', chestnut: 'ridges', hawthorn: 'blocks', jacaranda2: 'ridges', olive: 'knots', 'greek-fir': 'fir', 'kermes-oak': 'kermes', yew: 'strips', arbutus: 'strips' }, GROVE_KIND = { fissured: 'oak', pine: 'scots' };
/** the kit's table rows start after REAL_ROW; a stem carries its row in its vertices (build.js, aWind.w), 0 where it is too thin to hold plates or dashes: the bark as it was. The grove's trees carry theirs beside the bark kind (trees.js, kind + 32 x row) */
/** a grove trunk's bark as one number: its kind + 32 x its row. A tree known by its kind only (an oak) takes the kind's own row until its bark is coloured by hand */
export const groveCode = (species, kind, slices, set) => (kind ? barkId(kind) : slices - 1) + slices * (groveRow(species, set) || (set && GROVE_KIND[kind] ? REAL_BARKS[GROVE_KIND[kind]].row + SET_ROWS : 0));
export const REAL_ROW = 31, REAL_GIRTH = [0.045, 0.09], own1 = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? REAL_BARKS[o[k]] : null);
export const realCode = (species, r, set = false) => { const R = own1(KIT_REAL, species); return !R || r < REAL_GIRTH[R.lines ? 0 : 1] ? 0 : R.row + (set ? SET_ROWS : 0); }, groveRow = (species, set = false) => { const r = own1(GROVE_REAL, species)?.row ?? 0; return r && set ? r + SET_ROWS : r; };
/* what the real bark adds to a plant's picture, as text: for the key of a baked tile, so a bark change bakes only the trees that wear it. BARK_LOOK goes up by hand when bark-real.js draws differently, or the moss that lies on these barks (grove/trees.js realMoss, dryMoss). Node reads this file alone. '' for a tree without one */
export const BARK_LOOK = 2, barkPictureKey = (name, groveKind = null) => { const r = own1(KIT_REAL, name) ?? own1(GROVE_REAL, name) ?? own1(GROVE_KIND, groveKind); return r ? 'bark' + BARK_LOOK + JSON.stringify(r.plates ?? r.lines) : ''; };
export function barkTableData() {
  const t = new Float32Array(BARK_W * BARK_H * 4);
  for (const b of BARKS) { const o = b.id * BARK_W * 4; t.set([b.ridgeFreq, b.ridgeDepth, b.stretch, b.scale, b.lenticel, b.patch, b.patchScale, b.crack, ...lin(hex(b.a)), b.rough, ...lin(hex(b.b)), 0, b.ring, b.ringFreq, b.polish, b.lichen], o);
  }
  for (const b of Object.values(REAL_BARKS)) for (const set of [false, true]) { const o = (REAL_ROW + b.row + (set ? SET_ROWS : 0)) * BARK_W * 4 + 20;
    if (b.plates) t.set(plateTexels(b.plates, false, set).flat(), o); else { const l = { ...LI, ...b.lines }; t.set([-1, l.wide, l.gap, l.foot, l.peel, 0, 0, 0, ...lin(hex(l.colour)), 0], o); } }
  return t;
}

defineBark('fissured', { lichen: 0.85, ridgeFreq: 9, ridgeDepth: 0.75, stretch: 0.07, crack: 0.5, a: '#5e5145', b: '#2b231d', rough: 0.95 });                  // oak, elm: deep long furrows
defineBark('smooth', { lichen: 0.35, ridgeFreq: 4, ridgeDepth: 0.15, stretch: 0.2, a: '#8a7e70', b: '#645a4e', rough: 0.8, polish: 0.3 });                    // maple, lime, jacaranda
defineBark('plane', { lichen: 0.15, ridgeFreq: 3, ridgeDepth: 0.2, stretch: 0.5, patch: 0.95, patchScale: 0.55, a: '#c9c4a0', b: '#7d7c58', rough: 0.85, crack: 0.1 });   // plane tree: cream and olive camouflage
defineBark('birch', { lichen: 0.12, ridgeFreq: 3, ridgeDepth: 0.12, stretch: 0.3, lenticel: 1.0, patch: 0.32, patchScale: 0.35, crack: 0.22, a: '#f2efe6', b: '#1e1a18', rough: 0.65 });   // silver birch, whiter, black lenticels and dark peeling bands (crack)
defineBark('palm', { ridgeFreq: 5, ridgeDepth: 0.35, stretch: 0.3, ring: 0.95, ringFreq: 9, crack: 0.2, a: '#8a7456', b: '#4b3b2a', rough: 0.95 });   // leaf-base scars in diamonds
defineBark('palmfan', { ridgeFreq: 4, ridgeDepth: 0.15, stretch: 0.35, ring: 0.55, ringFreq: 14, a: '#9a8c78', b: '#6a5c4c', rough: 0.9 });
defineBark('eucalypt', { lichen: 0.1, ridgeFreq: 3, ridgeDepth: 0.15, stretch: 0.025, patch: 0.8, patchScale: 0.45, crack: 0.25, a: '#d6d0c0', b: '#8a8470', rough: 0.75, polish: 0.4 });
defineBark('pine', { lichen: 0.25, ridgeFreq: 4.5, ridgeDepth: 0.8, stretch: 0.28, patch: 0.6, patchScale: 2.2, crack: 0.9, a: '#94705c', b: '#33231c', rough: 0.95 });   // stone pine: orange-red plates between dark cracks
defineBark('olive', { lichen: 0.5, ridgeFreq: 7, ridgeDepth: 0.55, stretch: 0.1, crack: 0.45, ring: 0.25, ringFreq: 3, a: '#7a7366', b: '#35302a', rough: 0.95 });
defineBark('cherry', { lichen: 0.2, ridgeFreq: 4, ridgeDepth: 0.1, stretch: 0.3, lenticel: 0.85, a: '#7a4c42', b: '#3a2420', rough: 0.55, polish: 0.5 });
defineBark('willow', { lichen: 0.45, ridgeFreq: 8, ridgeDepth: 0.7, stretch: 0.06, crack: 0.4, a: '#6a6048', b: '#2f2a20', rough: 0.95 });
defineBark('citrus', { lichen: 0.3, ridgeFreq: 5, ridgeDepth: 0.3, stretch: 0.15, a: '#7d725f', b: '#4a4034', rough: 0.85 });
defineBark('twig', { lichen: 0.2, ridgeFreq: 3, ridgeDepth: 0.1, stretch: 0.25, a: '#6f6850', b: '#4a4636', rough: 0.8 });
defineBark('stem', { ridgeFreq: 14, ridgeDepth: 0.12, stretch: 0.06, a: '#5f8a3e', b: '#3f6a2a', rough: 0.55 });                                     // green flower stems: fine lengthwise fibres
defineBark('pot', { lichen: 0.15, ridgeFreq: 2, ridgeDepth: 0.08, stretch: 1, ring: 0.5, ringFreq: 3, a: '#b4623a', b: '#8a4528', rough: 0.85, patch: 0.5, patchScale: 2.5 });   // terracotta
defineBark('dead', { lichen: 0.75, ridgeFreq: 10, ridgeDepth: 0.4, stretch: 0.05, a: '#8a7a52', b: '#4a3f28', rough: 0.95 });
defineBark('beech', { lichen: 0.6, ridgeFreq: 3, ridgeDepth: 0.06, stretch: 0.35, patch: 0.35, patchScale: 0.9, a: '#a7a49a', b: '#6f6d64', rough: 0.7, polish: 0.25 });   // beech: smooth elephant-grey with paler lichen patches
defineBark('ash', { lichen: 0.55, ridgeFreq: 12, ridgeDepth: 0.45, stretch: 0.12, crack: 0.3, a: '#8e8b80', b: '#4f4c45', rough: 0.9 });                         // ash: pale grey, a net of shallow diamond fissures
defineBark('hawthorn', { lichen: 0.6, ridgeFreq: 8, ridgeDepth: 0.6, stretch: 0.09, crack: 0.6, a: '#6b6155', b: '#2c2620', rough: 0.95 });                    // hawthorn: dark, scaly, fluted
/* eight jungle kinds, ids 19 to 26. Rows for the botany table, TILE_M and the relief; the grove maps its jungle species onto them */
defineBark('jbuttress', { lichen: 0.5, ridgeFreq: 4, ridgeDepth: 0.2, stretch: 0.3, patch: 0.5, patchScale: 0.6, crack: 0.2, a: '#a39d90', b: '#6a645a', rough: 0.85 });   // kapok, dipterocarp, samauma: smooth grey plank-like trunks
defineBark('jfig', { lichen: 0.4, ridgeFreq: 3, ridgeDepth: 0.6, stretch: 0.2, crack: 0.5, a: '#8a8070', b: '#3f382e', rough: 0.9 });   // strangler fig: fused root lattice
defineBark('jmoss', { lichen: 0.9, ridgeFreq: 6, ridgeDepth: 0.3, stretch: 0.1, patch: 0.7, patchScale: 0.4, crack: 0.3, a: '#5a5a3c', b: '#2c2e20', rough: 0.95 });   // wet mossy under-canopy trunks
defineBark('jpalmfibre', { ridgeFreq: 5, ridgeDepth: 0.3, stretch: 0.3, ring: 0.9, ringFreq: 8, crack: 0.2, a: '#8a7650', b: '#4a3a24', rough: 0.95 });   // rattan, acai, buriti, inaja, spiny palm: ringed fibre
defineBark('jliana', { lichen: 0.3, ridgeFreq: 7, ridgeDepth: 0.4, stretch: 0.5, crack: 0.3, a: '#6e5c46', b: '#3a2e22', rough: 0.9 });   // woody liana rope
defineBark('jtreefern', { ridgeFreq: 10, ridgeDepth: 0.5, stretch: 0.2, patch: 0.5, patchScale: 0.3, crack: 0.2, a: '#4e3e2c', b: '#241c14', rough: 0.98 });   // tree fern: matted fibre, frond scars
defineBark('jfruit', { lichen: 0.4, ridgeFreq: 7, ridgeDepth: 0.5, stretch: 0.1, patch: 0.4, patchScale: 0.5, crack: 0.5, a: '#7a6a56', b: '#3a3026', rough: 0.95 });   // durian, mango, tonka: rough scaly
defineBark('jepiphyte', { lichen: 1, ridgeFreq: 6, ridgeDepth: 0.5, stretch: 0.15, patch: 0.8, patchScale: 0.5, crack: 0.4, a: '#6a6a50', b: '#2f3322', rough: 0.95 });   // limb under moss, lichen and root threads
