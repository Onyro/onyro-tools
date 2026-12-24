// alien-sheets/anemone.js: THE ANEMONE ENGINE. Real anemones are built from the forms we already had, the alien crosses add the sheets' blocks (frilled skirts, folded petals, beads, porous bases, bulbous columns). Parts (each a group of sliders): column (a bent lathe: foot, waist, bulb, ribs, warts), disc (collar, dome or funnel, lobes, mouth), crown (the tentacles: count, rows, rings, length, curl, spread, wave, bulbous tips, bands), frills (a ruffled skirt, ribbon petals), beads (acrorhagi round the collar, warts), base (a porous mound, root tendrils), colour. ANEMONE_SCHEMA (every knob carries its part as `group`), ANEMONE_REAL, ANEMONE_ALIEN (families of presets), ANEMONE_PRESETS (both, names prefixed by nothing: each preset has.family) anemoneKnobs(k) -> knobs clamped and CROSSED (crossWith: another preset's name, cross 0..1: numbers and colours blended, counts rounded) anemoneMesh(K, level) -> finish() arrays
import { livingLike } from '../../shading/living-skin.js'; import { roundRows } from '../../shading/look-rounds.js';   /* the living skin's four sliders */
import { avoidOverlaps, overlapPairs } from '../components/avoid.js';
import { mesh, latheSpine, makeFrameAt, lathePoint, profileOf, sweep, slab, ribbon, beads, mound, finish, spineBezier, rngOf, hex, mix3, sstep, clamp, lerp, curvShade, knobsOf, num, int, colr, TAU, V } from './blocks.js';

const G = (d, group) => ({ ...d, group });
export const ANEMONE_SCHEMA = {
  // the crown: the tentacles round the top of the head
  tentacles: G(int(120, 0, 600, 'tentacles', 'tentacle count'), 'crown'),
  rows: G(int(4, 1, 8, 'rows of tentacles from the rim inward', 'rows'), 'crown'),
  tentLength: G(num(0.4, 0.05, 3, 'tentacle length, as a share of the disc width', 'tentacle length'), 'crown'),
  tentThick: G(num(0.035, 0.005, 0.15, 'tentacle radius at the root, as a share of the disc width', 'tentacle thickness'), 'crown'),
  taper: G(num(0.8, 0, 0.97, 'how much a tentacle thins to its tip', 'taper'), 'crown'),
  curl: G(num(0.8, -1, 2.5, 'how far the tips curl over (below 0 they curl up and in)', 'curl'), 'crown'),
  spread: G(num(0.7, 0, 1.6, 'how far the tentacles lean out (above 1 they hang down)', 'spread'), 'crown'),
  wave: G(num(0.3, 0, 1.5, 'how wavy each tentacle is', 'wave'), 'crown'),
  lengthVar: G(num(0.3, 0, 1, 'how much the lengths differ', 'length variation'), 'crown'),
  innerRing: G(num(0, 0, 1, 'a second, shorter inner ring (a tube anemone\'s), as a share of the length', 'inner ring'), 'crown'),
  spacing: G(num(0.7, 0, 1, 'how firmly the tentacles are kept from passing through one another (0 off, 1 widest berth)', 'spacing', { tier: 'essential' }), 'crown'),
  tipBulb: G(num(0, 0, 3, 'bulbous tips, as a share of the tentacle radius', 'bulb tips'), 'crown'),
  bands: G(int(0, 0, 10, 'colour bands along each tentacle', 'bands'), 'crown'),
  // column
  height: G(num(0.08, 0.02, 8, 'how tall it stands, foot to the disc (m)', 'height'), 'column'),
  width: G(num(0.35, 0.05, 1.2, 'the column\'s width, as a share of its height', 'column width'), 'column'),
  waist: G(num(0.85, 0.3, 1.3, 'the column at its waist, as a share of its width', 'waist'), 'column'),
  waistAt: G(num(0.45, 0.2, 0.8, 'how high the waist sits', 'waist height'), 'column'),
  flare: G(num(1.35, 1, 3, 'how far the foot (pedal disc) spreads', 'foot spread'), 'column'),
  bulge: G(num(0, 0, 1.5, 'how much the column swells into a bulb', 'bulb'), 'column'),
  bulgeAt: G(num(0.6, 0.2, 0.9, 'where the bulb is widest', 'bulb height'), 'column'),
  ribs: G(int(24, 0, 80, 'ribs or flutes round the column', 'ribs'), 'column'),
  ribDepth: G(num(0.02, 0, 0.15, 'how deep the ribs are', 'rib depth'), 'column'),
  twist: G(num(0, -2, 2, 'how far the ribs and crown turn (radians)', 'twist'), 'column'),
  lean: G(num(0.03, 0, 0.4, 'how far it leans, as a share of its height', 'lean'), 'column'),
  warts: G(int(0, 0, 400, 'warts (verrucae) on the column', 'warts'), 'beads'),
  wartSize: G(num(0.05, 0.01, 0.15, 'wart size, as a share of the column width', 'wart size'), 'beads'),
  // disc
  discWidth: G(num(1.15, 0.6, 5, 'the oral disc, as a share of the column\'s width', 'disc width'), 'disc'),
  dome: G(num(0.1, -1, 1, 'the disc\'s shape: below 0 a funnel, above 0 a dome', 'disc shape'), 'disc'),
  collar: G(num(0.3, 0, 1, 'the collar (parapet) rolling over at the top', 'collar'), 'disc'),
  lobes: G(int(0, 0, 9, 'lobes of the disc (a plumose crown)', 'disc lobes'), 'disc'),
  lobeDepth: G(num(0.3, 0, 0.6, 'how deep the lobes are', 'lobe depth'), 'disc'),
  mouth: G(num(0.12, 0.02, 0.4, 'the mouth, as a share of the disc', 'mouth'), 'disc'),
  // frills
  frill: G(num(0, 0, 1.5, 'a ruffled skirt round the column under the disc, as a share of the disc width', 'skirt'), 'frills'),
  frillAt: G(num(0.8, 0.2, 1, 'how high the skirt sits', 'skirt height'), 'frills'),
  frillN: G(int(10, 3, 24, 'ruffles round the skirt', 'skirt ruffles'), 'frills'),
  frillDroop: G(num(0.4, -0.5, 1.5, 'how far the skirt hangs down', 'skirt droop'), 'frills'),
  petals: G(int(0, 0, 14, 'ribbon petals from the rim', 'petals'), 'frills'),
  petalLength: G(num(1, 0.3, 3, 'petal length, as a share of the disc width', 'petal length'), 'frills'),
  petalCurl: G(num(1, 0, 2.5, 'how far the petals curl over', 'petal curl'), 'frills'),
  // beads
  collarBeads: G(int(0, 0, 120, 'beads (acrorhagi) round the collar', 'collar beads'), 'beads'),
  beadSize: G(num(0.06, 0.01, 0.2, 'collar bead size, as a share of the column width', 'bead size'), 'beads'),
  // base
  base: G(num(0, 0, 1.5, 'a porous mound it grows from, as a share of the height', 'porous base'), 'base'),
  baseWidth: G(num(2, 1, 5, 'the base\'s width, as a share of the column width', 'base width'), 'base'),
  rootsOn: G(int(1, 0, 1, 'the root tendrils over the ground: off builds none (no triangles, no cost)', 'roots on', { toggle: true }), 'base'),
  roots: G(int(0, 0, 24, 'root tendrils over the ground', 'roots', { when: { rootsOn: 1 } }), 'base'),
  rootLength: G(num(1.2, 0.3, 4, 'root length, as a share of the column width', 'root length', { when: { rootsOn: 1 } }), 'base'),
  // colour
  colColumn: G(colr('#8a1a22', 'the column', 'column'), 'colour'), colColumnTop: G(colr('#a4232c', 'the column\'s top', 'column top'), 'colour'),
  colDisc: G(colr('#9c2430', 'the oral disc', 'disc'), 'colour'), colMouth: G(colr('#3a0a10', 'the mouth', 'mouth'), 'colour'),
  colTentacle: G(colr('#b02a36', 'the tentacles', 'tentacles'), 'colour'), colTip: G(colr('#d85a64', 'the tentacle tips', 'tips'), 'colour'),
  colBand: G(colr('#f2e8dc', 'the tentacle bands', 'bands'), 'colour'), colBead: G(colr('#3a7bd5', 'the beads', 'beads'), 'colour'),
  colFrill: G(colr('#e88aa0', 'the skirt and petals', 'frills'), 'colour'), colBase: G(colr('#c8552c', 'the porous base and roots', 'base'), 'colour'),
  colValley: G(colr('#1c0408', 'deep in the folds', 'valleys'), 'colour'),
  curvShade: G(num(0.6, 0, 1, 'how strongly the surface bend shades it', 'curvature shading'), 'colour'),
  gloss: G(num(0.6, 0, 1, 'how glossy it is', 'gloss'), 'colour'), sheen: G(num(0.4, 0, 1, 'soft sheen', 'sheen'), 'colour'),
  through: G(num(1.2, 0, 3, 'light through the tentacles', 'light through'), 'colour'), throughBody: G(num(0, 0, 2, '0 a thin sheet, 1 a thick body, 2 a far wrap', 'light body'), 'colour'),
  ...roundRows('anemones', () => livingLike({ group: 'colour' })),
  pores: G(num(0.8, 0, 1, 'pores on the base', 'pores'), 'colour'), poreSize: G(num(0.02, 0.003, 0.4, 'pore size (m)', 'pore size'), 'colour'),
  striation: G(num(0.3, 0, 1, 'fine lines along the column', 'striation'), 'colour'), glow: G(num(0, 0, 1, 'glow of the tips and beads', 'glow'), 'colour'),
  sway: G(num(0, 0, 1, 'sway (0 = the still variation, the one meshlets and carpets draw)', 'sway'), 'colour'),
  // cross and vary
  crossWith: G({ type: 'enum', options: [], default: 'none', desc: 'another anemone to cross this one with', plain: 'cross with' }, 'cross'),
  cross: G(num(0, 0, 1, 'how far toward the other anemone (0 this one, 1 the other)', 'cross'), 'cross'),
  seed: G(int(7, 1, 99999, 'seed: each value a new individual (Vary)', 'seed'), 'cross'),
};
const MAIN = ['tentacles', 'tentLength', 'taper', 'curl', 'spread', 'tentThick', 'height', 'width', 'waist', 'flare', 'ribs', 'discWidth', 'dome', 'collar', 'collarBeads', 'crossWith', 'cross'];   /* the knobs shown first (play-mesh reads d.main): the crown, the body, Cross; the rest behind More */
MAIN.forEach((k, i) => { ANEMONE_SCHEMA[k].main = i; });
const C = (o) => o;
/** SET 1, REAL SPECIES: true proportions and colours (sizes are the animals' own: a beadlet 5 cm, a carpet anemone 80 cm across) */
export const ANEMONE_REAL = {
  'Beadlet': C({ height: 0.04, width: 1.25, waist: 1.08, waistAt: 0.55, flare: 1.15, ribs: 0, dome: 0.15, collar: 0.5, discWidth: 1.05, tentacles: 190, rows: 6, tentLength: 0.35, tentThick: 0.03, curl: 0.6, spread: 0.85, wave: 0.15, collarBeads: 24, beadSize: 0.09, colColumn: '#7a1218', colColumnTop: '#a01c24', colDisc: '#8e1820', colTentacle: '#b3222c', colTip: '#c8424a', colBead: '#2e6fd0', gloss: 0.8 }),
  'Snakelocks': C({ height: 0.06, width: 0.55, flare: 1.4, ribs: 18, ribDepth: 0.03, discWidth: 1.3, tentacles: 180, rows: 5, tentLength: 2.2, tentThick: 0.03, taper: 0.85, curl: 0.4, spread: 0.9, wave: 1.1, lengthVar: 0.4, colColumn: '#5e5a38', colColumnTop: '#6f7a40', colDisc: '#6e8a42', colTentacle: '#7fae4c', colTip: '#b4589e', colMouth: '#2e2a14', glow: 0.15 }),
  'Plumose': C({ height: 0.3, width: 0.32, waist: 0.9, flare: 1.4, collar: 0.9, discWidth: 2.6, dome: -0.1, lobes: 5, lobeDepth: 0.4, tentacles: 520, rows: 8, tentLength: 0.12, tentThick: 0.008, taper: 0.7, curl: 0.5, spread: 0.6, wave: 0.2, colColumn: '#efe7da', colColumnTop: '#f6efe4', colDisc: '#f2ebe0', colTentacle: '#f8f3ea', colTip: '#ffffff', colMouth: '#d9a088', through: 1.8, throughBody: 1 }),
  'Dahlia': C({ height: 0.08, width: 0.9, waist: 1, flare: 1.2, ribs: 0, discWidth: 1.2, dome: 0, collar: 0.4, tentacles: 80, rows: 4, tentLength: 0.45, tentThick: 0.07, taper: 0.6, curl: 0.5, spread: 0.8, bands: 3, warts: 160, wartSize: 0.06, colColumn: '#8c2e3a', colColumnTop: '#5f7a3c', colDisc: '#a43a46', colTentacle: '#c8505c', colTip: '#d87a80', colBand: '#f2e2d6', colBead: '#7a8a3e' }),
  'Giant green': C({ height: 0.15, width: 0.75, waist: 0.95, flare: 1.2, discWidth: 1.6, dome: -0.05, collar: 0.3, tentacles: 260, rows: 6, tentLength: 0.16, tentThick: 0.03, taper: 0.4, curl: 0.2, spread: 0.55, warts: 120, wartSize: 0.04, colColumn: '#3e6a3a', colColumnTop: '#4f8a4a', colDisc: '#5aa86a', colTentacle: '#6cc07c', colTip: '#9fe0a8', colBead: '#5a8a4c', colMouth: '#2a4a2a', glow: 0.2 }),
  'Carpet': C({ height: 0.05, width: 1.6, flare: 1.05, discWidth: 4, dome: -0.08, collar: 0.15, lobes: 3, lobeDepth: 0.15, tentacles: 600, rows: 8, tentLength: 0.06, tentThick: 0.012, taper: 0, curl: 0, spread: 0.3, wave: 0, tipBulb: 1.6, colColumn: '#c8b080', colColumnTop: '#c8b080', colDisc: '#3e8a8a', colTentacle: '#4ea2a0', colTip: '#8a5ab4', colMouth: '#2c4a4a' }),
  'Tube': C({ height: 0.4, width: 0.12, waist: 1, flare: 1, ribs: 40, ribDepth: 0.06, discWidth: 1.4, dome: 0, collar: 0.2, tentacles: 160, rows: 2, tentLength: 2.2, tentThick: 0.018, taper: 0.9, curl: 1.2, spread: 1.05, wave: 0.4, innerRing: 0.3, bands: 4, colColumn: '#5a4030', colColumnTop: '#6a4c38', colDisc: '#7a4a8a', colTentacle: '#a882c4', colTip: '#f0e6f6', colBand: '#4a2a5a', colMouth: '#2a1a2a' }),
};
/** SET 2, ALIEN CROSSES: the real forms crossed with the sheets' blocks; each a different animal by its shape first (bulbs, skirts, petals, plumes, mounds, roots), colour second */
export const ANEMONE_ALIEN = {
  'Lantern polyp': C({ height: 2.4, width: 0.4, waist: 0.6, bulge: 1.1, bulgeAt: 0.6, ribs: 32, ribDepth: 0.05, discWidth: 0.8, dome: 0.4, tentacles: 60, rows: 2, tentLength: 0.5, tentThick: 0.04, curl: 1.4, colColumn: '#e8803c', colColumnTop: '#f6b880', colDisc: '#ffd8a8', colTentacle: '#ffcf8a', colTip: '#fff2d0', glow: 0.7, through: 2, throughBody: 1 }),
  'Skirted beadlet': C({ height: 1.6, width: 0.7, flare: 1.3, collar: 0.6, frill: 0.9, frillAt: 0.7, frillN: 14, frillDroop: 0.7, tentacles: 150, rows: 5, tentLength: 0.35, collarBeads: 40, beadSize: 0.08, colColumn: '#5a1a6a', colColumnTop: '#8a2a9a', colDisc: '#a03ab0', colTentacle: '#c45ad0', colTip: '#f0a0f8', colFrill: '#f07ab4', colBead: '#5ae0e0', glow: 0.3 }),
  'Plume tower': C({ height: 5.5, width: 0.16, waist: 0.8, flare: 1.8, ribs: 48, ribDepth: 0.06, twist: 1.2, lean: 0.08, collar: 0.9, discWidth: 3.6, lobes: 6, lobeDepth: 0.45, tentacles: 560, rows: 8, tentLength: 0.14, tentThick: 0.008, colColumn: '#2a4a8a', colColumnTop: '#6a8ad8', colDisc: '#a0c0f8', colTentacle: '#e0ecff', colTip: '#ffffff', through: 2, throughBody: 1, glow: 0.3 }),
  'Siphon snake': C({ height: 2.2, width: 0.3, waist: 0.55, bulge: 1.3, bulgeAt: 0.7, ribs: 36, ribDepth: 0.05, discWidth: 0.9, tentacles: 90, rows: 3, tentLength: 2.6, tentThick: 0.03, wave: 1.3, curl: 0.3, spread: 1.0, colColumn: '#2c5136', colColumnTop: '#e5803f', colDisc: '#f8c9a0', colTentacle: '#79a36c', colTip: '#e5803f' }),
  'Petal crown': C({ height: 1.4, width: 0.5, discWidth: 1.6, petals: 9, petalLength: 1.8, petalCurl: 1.4, tentacles: 60, rows: 2, tentLength: 0.5, tentThick: 0.02, spread: 0.2, curl: -0.2, tipBulb: 2, colColumn: '#5c0a30', colColumnTop: '#8a1a4a', colDisc: '#5c0a30', colFrill: '#e04a7a', colTentacle: '#8f1a55', colTip: '#ff9aa8', through: 1.8 }),
  'Mound carpet': C({ height: 0.6, width: 0.6, discWidth: 4, dome: -0.1, lobes: 4, lobeDepth: 0.2, tentacles: 600, rows: 8, tentLength: 0.07, tentThick: 0.015, taper: 0, curl: 0, spread: 0.3, wave: 0, tipBulb: 1.8, base: 0.9, baseWidth: 3.5, colColumn: '#c63b22', colDisc: '#2a6a7a', colTentacle: '#3aa0b0', colTip: '#ffe070', colBase: '#d4512b', glow: 0.4 }),
  'Rooted dahlia': C({ height: 1.8, width: 0.85, flare: 1.6, warts: 260, wartSize: 0.05, discWidth: 1.3, tentacles: 90, rows: 4, tentLength: 0.55, tentThick: 0.07, taper: 0.6, bands: 4, roots: 14, rootLength: 2.2, colColumn: '#3a2a6a', colColumnTop: '#7a4ab0', colDisc: '#2a8a8a', colTentacle: '#3ac0b0', colBand: '#f8e870', colTip: '#f8f0a0', colBead: '#a070e0', colBase: '#e4ddc4' }),
  'Chandelier tube': C({ height: 4, width: 0.1, ribs: 60, ribDepth: 0.08, discWidth: 2, tentacles: 200, rows: 2, tentLength: 3, tentThick: 0.012, taper: 0.9, curl: 2.2, spread: 1.4, wave: 0.6, innerRing: 0.25, tipBulb: 2.2, colColumn: '#1a2a3a', colColumnTop: '#2a4a6a', colDisc: '#4a8ab0', colTentacle: '#8ad0f0', colTip: '#e8fcff', glow: 0.8 }),
  'Fluted bell': C({ height: 2, width: 0.35, waist: 0.6, ribs: 40, ribDepth: 0.1, discWidth: 2.4, dome: -0.9, collar: 0.8, tentacles: 240, rows: 2, tentLength: 0.12, tentThick: 0.012, spread: 1.1, curl: 1, colColumn: '#14246a', colColumnTop: '#3e57c4', colDisc: '#d58ad8', colTentacle: '#e2f1ff', colTip: '#f3b8dc', glow: 0.4, through: 1.8 }),
  'Spiral crown': C({ height: 1.2, width: 0.45, ribs: 20, ribDepth: 0.08, twist: 2, discWidth: 1.5, tentacles: 70, rows: 2, tentLength: 1.4, tentThick: 0.04, curl: 2.2, spread: 0.8, wave: 0, colColumn: '#4a1a5a', colColumnTop: '#8a3a9a', colDisc: '#ff5a3c', colTentacle: '#ff8a5a', colTip: '#ffd2a6' }),
  'Bead cluster': C({ height: 0.9, width: 0.8, dome: 0.8, discWidth: 1, tentacles: 40, rows: 2, tentLength: 0.15, tentThick: 0.06, taper: 0, tipBulb: 1.8, collarBeads: 110, beadSize: 0.08, warts: 200, wartSize: 0.06, colColumn: '#1f6a5a', colColumnTop: '#2f8a6e', colDisc: '#3d5f9c', colTentacle: '#3f9c6c', colTip: '#f0e8cc', colBead: '#f0e8cc' }),
  'Ribbon whip': C({ height: 1, width: 0.5, discWidth: 1.2, tentacles: 9, rows: 1, tentLength: 4, tentThick: 0.09, taper: 0.7, curl: 0.6, spread: 0.6, wave: 1.5, bands: 6, colColumn: '#20202a', colColumnTop: '#40405a', colDisc: '#ff2f9a', colTentacle: '#ff2f9a', colBand: '#ffd0ec', colTip: '#ffe0f4', glow: 0.3 }),
  'Parasol': C({ height: 3, width: 0.12, flare: 2.2, ribs: 24, discWidth: 7, dome: 0.6, collar: 0.6, tentacles: 300, rows: 2, tentLength: 0.25, tentThick: 0.012, spread: 1.55, curl: 0.3, wave: 0.5, colColumn: '#e4ddc4', colColumnTop: '#c0b0d8', colDisc: '#9a7ad0', colTentacle: '#d8c8f8', colTip: '#ffffff', roots: 8, colBase: '#e4ddc4', through: 2 }),
  'Pom-pom': C({ height: 0.7, width: 0.25, discWidth: 2.2, dome: 0.9, tentacles: 600, rows: 8, tentLength: 0.55, tentThick: 0.012, taper: 0.5, curl: 0, spread: 1.2, wave: 0.1, tipBulb: 1.4, colColumn: '#9be22b', colColumnTop: '#9be22b', colDisc: '#16420f', colTentacle: '#c8f060', colTip: '#f4ffb0', glow: 0.3 }),
  'Wart pillar': C({ height: 3.5, width: 0.3, waist: 0.9, warts: 400, wartSize: 0.08, ribs: 0, discWidth: 1.1, dome: 0.3, tentacles: 40, rows: 1, tentLength: 0.3, tentThick: 0.04, colColumn: '#6e2306', colColumnTop: '#ffa51f', colDisc: '#ffa51f', colTentacle: '#fff0b8', colBead: '#ffd060', colTip: '#ffffff' }),
  'Twin-ring trumpet': C({ height: 2.6, width: 0.18, flare: 1.3, ribs: 36, discWidth: 2.4, dome: -0.6, petals: 7, petalLength: 0.9, petalCurl: 0.6, tentacles: 220, rows: 2, tentLength: 1.2, tentThick: 0.014, innerRing: 0.4, curl: 0.8, spread: 1.1, colColumn: '#063a4a', colColumnTop: '#12b5a8', colDisc: '#a8fff0', colFrill: '#12b5a8', colTentacle: '#a8fff0', colTip: '#ffffff', glow: 0.5 }),
  'Lobed reef plate': C({ height: 0.5, width: 0.9, discWidth: 4.5, dome: -0.2, collar: 0.5, lobes: 7, lobeDepth: 0.5, tentacles: 380, rows: 6, tentLength: 0.1, tentThick: 0.02, taper: 0.3, spread: 0.4, base: 0.6, baseWidth: 2.5, colColumn: '#7a1236', colDisc: '#ff5a3c', colTentacle: '#ffd2a6', colTip: '#ffffff', colBase: '#7a1236' }),
  'Coral cup': C({ height: 1.1, width: 0.5, discWidth: 2.2, dome: -1, collar: 1, collarBeads: 90, beadSize: 0.07, tentacles: 50, rows: 1, tentLength: 0.2, tentThick: 0.02, base: 1, baseWidth: 3, ribs: 60, ribDepth: 0.05, colColumn: '#1f6a5a', colColumnTop: '#2f8a6e', colDisc: '#7a6cc0', colBead: '#f0e8cc', colTentacle: '#3f9c6c', colBase: '#3d5f9c' }),
  'Tasselled lantern': C({ height: 2.8, width: 0.35, waist: 0.5, bulge: 1.4, bulgeAt: 0.45, ribs: 28, discWidth: 0.7, tentacles: 36, rows: 1, tentLength: 2.6, tentThick: 0.02, curl: 1.8, spread: 1.3, wave: 0.3, tipBulb: 3, colColumn: '#2e0f6e', colColumnTop: '#a24bff', colDisc: '#f0d6ff', colTentacle: '#a24bff', colTip: '#f0d6ff', glow: 0.9, through: 2.2 }),
  'Flame': C({ height: 1.5, width: 0.4, discWidth: 1.3, tentacles: 220, rows: 6, tentLength: 2, tentThick: 0.025, taper: 0.95, curl: -0.6, spread: 0.15, wave: 0.6, lengthVar: 0.6, colColumn: '#4e0808', colColumnTop: '#8a1206', colDisc: '#c02a06', colTentacle: '#ff5a1f', colTip: '#ffe070', glow: 0.6 }),
  'Root walker': C({ height: 2, width: 0.45, lean: 0.25, flare: 1.1, discWidth: 1.4, tentacles: 100, rows: 3, tentLength: 0.6, roots: 22, rootLength: 3.5, colColumn: '#e4ddc4', colColumnTop: '#d8a0b0', colDisc: '#c05a7a', colTentacle: '#e88aa0', colTip: '#ffe0e8', colBase: '#e4ddc4' }),
  'Petal bulb': C({ height: 2.5, width: 0.35, waist: 0.6, bulge: 1.2, bulgeAt: 0.55, ribs: 30, discWidth: 1.2, petals: 6, petalLength: 2.4, petalCurl: 1.8, tentacles: 30, rows: 1, tentLength: 0.6, tipBulb: 2, colColumn: '#2c5136', colColumnTop: '#79a36c', colDisc: '#5c0a30', colFrill: '#f7b58f', colTentacle: '#d93f74', colTip: '#ff9aa8' }),
  'Spiny star': C({ height: 0.4, width: 0.6, discWidth: 1.8, dome: 0.5, tentacles: 260, rows: 4, tentLength: 1.2, tentThick: 0.02, taper: 0.97, curl: 0, spread: 1.0, wave: 0, lengthVar: 0.1, colColumn: '#08155e', colColumnTop: '#2f6bff', colDisc: '#2f6bff', colTentacle: '#c8e0ff', colTip: '#ffffff', glow: 0.4 }),
  'Glass bell': C({ height: 1.8, width: 0.3, waist: 0.7, discWidth: 2.2, dome: -0.7, collar: 0.9, frill: 0.5, frillAt: 0.95, frillN: 18, frillDroop: 1.2, tentacles: 40, rows: 1, tentLength: 1.5, tentThick: 0.008, curl: 1.6, spread: 1.2, colColumn: '#a8d8e0', colColumnTop: '#d8f4f8', colDisc: '#e8fcff', colFrill: '#c8ecf4', colTentacle: '#ffffff', colTip: '#ffffff', through: 2.6, throughBody: 1, gloss: 0.9 }),
  'Ruffled stack': C({ height: 3, width: 0.25, ribs: 40, discWidth: 1.6, frill: 1.2, frillAt: 0.45, frillN: 16, frillDroop: 0.2, petals: 0, tentacles: 120, rows: 3, tentLength: 0.4, colColumn: '#4e0838', colColumnTop: '#ff2f9a', colDisc: '#ff2f9a', colFrill: '#ffd0ec', colTentacle: '#ff7ac0', colTip: '#ffe0f4' }),
  'Mushroom anemone': C({ height: 1.4, width: 0.3, flare: 1.8, discWidth: 4, dome: 0.7, collar: 0.4, tentacles: 260, rows: 2, tentLength: 0.6, tentThick: 0.015, spread: 1.6, curl: 0.4, wave: 0.6, roots: 10, colColumn: '#e8e0d0', colColumnTop: '#b8e0a0', colDisc: '#3a8a2a', colTentacle: '#9ae07a', colTip: '#e8ffd0', colBase: '#e8e0d0', glow: 0.5 }),
};
export const ANEMONE_FAMILIES = { 'Real species': ANEMONE_REAL, 'Alien crosses': ANEMONE_ALIEN };
const ALL = { ...ANEMONE_REAL, ...ANEMONE_ALIEN };
ANEMONE_SCHEMA.crossWith.options = ['none', ...Object.keys(ALL)];
export const ANEMONE_DEFAULTS = Object.fromEntries(Object.entries(ANEMONE_SCHEMA).map(([k, d]) => [k, d.default]));
const NEUTRAL = Object.fromEntries(Object.entries(ANEMONE_DEFAULTS).filter(([k]) => k !== 'seed' && k !== 'crossWith' && k !== 'cross'));
/* each preset complete against the neutral defaults, so it is the same animal whatever element it opens on */
const presetsOf = (fam) => Object.fromEntries(Object.entries(fam).map(([n, k]) => [n, { knobs: { ...NEUTRAL, ...k }, about: n, family: Object.keys(ANEMONE_FAMILIES).find((f) => ANEMONE_FAMILIES[f] === fam) }]));
export const ANEMONE_REAL_PRESETS = { ...presetsOf(ANEMONE_REAL), 'Swaying': { knobs: { ...NEUTRAL, ...ANEMONE_REAL.Snakelocks, sway: 0.6 }, about: 'the moving variation (off meshlets)', family: 'Real species' } };
export const ANEMONE_ALIEN_PRESETS = { ...presetsOf(ANEMONE_ALIEN), 'Swaying': { knobs: { ...NEUTRAL, ...ANEMONE_ALIEN['Siphon snake'], sway: 0.6 }, about: 'the moving variation (off meshlets)', family: 'Alien crosses' } };
export const ANEMONE_ROLES = { column: '#8a1a22', disc: '#9c2430', tentacles: '#b02a36', beads: '#3a7bd5' };
export const ANEMONE_PARTS = ['foot', 'column', 'collar', 'disc', 'tentacle', 'tip', 'bead', 'frill', 'petal', 'base', 'root'];
/** parts a preset may leave out (no tentacles, no skirt, no petals, no beads, no base, no roots) */
export const anemoneOptional = (K, part) => ({ collar: true /* at mid and far it melts into the column */, tentacle: !K.tentacles, tip: !K.tentacles || !K.tipBulb, bead: !K.collarBeads && !K.warts, frill: !K.frill, petal: !K.petals, base: !K.base, root: !K.roots })[part] ?? false;
export const ANEMONE_LEVELS = [
  { name: 'full', perRib: 3, rings: 64, sides: 48, tSides: 5, tSegs: 8, share: 1, bR: 3, bS: 5, fS: 6, fM: 64, pAlong: 22, pAcross: 8, mR: 10, mS: 24 },
  { name: 'mid', perRib: 1.2, rings: 26, sides: 20, tSides: 3, tSegs: 4, share: 0.4, bR: 2, bS: 4, fS: 3, fM: 28, pAlong: 9, pAcross: 4, mR: 5, mS: 12 },
  { name: 'far', perRib: 0.5, rings: 12, sides: 10, tSides: 3, tSegs: 2, share: 0.1, bR: 2, bS: 3, fS: 2, fM: 12, pAlong: 4, pAcross: 2, mR: 3, mS: 7 },
];

/** the knobs clamped, then CROSSED with crossWith by cross (numbers lerped, counts rounded, colours mixed in sRGB) */
export function anemoneKnobs(k = {}) {
  const K = knobsOf(ANEMONE_SCHEMA, k); K.crossWith = ANEMONE_SCHEMA.crossWith.options.includes(k.crossWith) ? k.crossWith : 'none';
  if (K.crossWith === 'none' || !(K.cross > 0)) return K;
  const O = knobsOf(ANEMONE_SCHEMA, ALL[K.crossWith]), t = K.cross, toHex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join(''), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  for (const [key, d] of Object.entries(ANEMONE_SCHEMA)) {
    if (key === 'seed' || key === 'cross' || key === 'crossWith' || key === 'sway') continue;
    if (d.type === 'color') K[key] = toHex(rgb(K[key]).map((x, i) => lerp(x, rgb(O[key])[i], t)));
    else if (d.type === 'number') K[key] = key === 'height' ? Math.exp(lerp(Math.log(K[key]), Math.log(O[key]), t)) : lerp(K[key], O[key], t);   /* sizes cross on a log scale (a 5 cm beadlet and a 5 m tower meet at 50 cm) */
    else if (d.type === 'integer') K[key] = Math.round(lerp(K[key], O[key], t));
  }
  return K;
}

export function anemoneMesh(K0, level = 0, opt = {}) {
  const K = anemoneKnobs(K0), LV = ANEMONE_LEVELS[clamp(level | 0, 0, ANEMONE_LEVELS.length - 1)], R = rngOf(K.seed * 8191 + 11), B = mesh(), H = K.height, w = H * K.width * 0.5, dR = w * K.discWidth;
  const la = R() * TAU, lv = [Math.cos(la), 0, Math.sin(la)], lx = K.lean * H, ph = Array.from({ length: 6 }, () => R() * TAU);
  const sp = spineBezier([0, 0, 0], [0, H * 0.4, 0], [lv[0] * lx * 0.4, H * 0.75, lv[2] * lx * 0.4], [lv[0] * lx, H, lv[2] * lx], 32), frameAt = makeFrameAt(sp);
  // ---- the column and disc: one bent lathe, foot -> waist -> bulb -> collar -> disc -> mouth
  const cl = w * (0.08 + 0.25 * K.collar), domeY = (r) => K.dome * dR * 0.35 * (1 - Math.pow(r / dR, 2)), mR = Math.max(w * 0.05, dR * K.mouth);
  const Cp = [[w * K.flare, -0.01 * H, 0], [w * lerp(K.flare, 1, 0.6), H * 0.06, 0], [w * lerp(1, K.waist, 0.5), H * 0.2, 1], [w * K.waist, H * K.waistAt, 1]];
  if (K.bulge > 0) Cp.push([w * (1 + K.bulge), H * K.bulgeAt, 1]);
  Cp.push([w, H * 0.94, 1], [w * (1 + 0.15 * K.collar), H - cl * 0.3, 2], [w * (1 + 0.12 * K.collar) + Math.max(0, dR - w) * 0.15, H + cl * 0.4, 2], [Math.max(w * 0.9, dR * 0.97), H + cl * 0.2 + domeY(dR * 0.97), 3], [dR * 0.6, H + domeY(dR * 0.6), 3], [mR * 1.3, H + domeY(mR * 1.3), 3], [mR, H + domeY(mR) - mR * 0.4, 3], [mR * 0.6, H + domeY(mR) - mR * 1.6, 3]);
  Cp.sort((a, b) => (a[2] < 3 ? 0 : 1) - (b[2] < 3 ? 0 : 1) || (a[2] < 3 ? a[1] - b[1] : 0));
  const prof = profileOf(Cp, LV.rings), N = K.ribs, M = Math.max(LV.sides, Math.round(N * LV.perRib));
  for (const p of prof) { p.along = p.part <= 1 ? clamp(p.y / H, 0, 1) : p.part === 2 ? 1 : clamp(1 - p.r / dR, 0, 1); p.thick = p.part <= 1 ? 0.7 : 0.5; p.fs = Math.max(0.002, Math.PI * Math.max(w, p.r) / Math.max(6, N) * 2); }
  const discW = (k) => (prof[k].part >= 2 ? sstep(0.3, 1, prof[k].r / Math.max(dR, w)) : 0);
  const rad = (k, th) => { const p = prof[k], yn = clamp(p.y / H, 0, 1), g = N ? Math.pow(Math.abs(Math.sin(N * (th + K.twist * yn) * 0.5)), 0.8) : 0.6, e = p.part === 0 ? Math.pow(Math.max(0, 1 - p.y / (H * 0.08)), 1.5) : 0;
    let m = 1 + K.ribDepth * (p.part <= 1 ? 1 : 0.3) * (g - 0.6) * 2; if (K.lobes) m *= 1 + K.lobeDepth * discW(k) * (Math.cos(K.lobes * th + ph[0]) * 0.5 - 0.25); m *= 1 - 0.12 * e * Math.sin(5 * th + ph[1]) ** 2; return m * (1 + 0.02 * Math.sin(th * 2 + ph[2] + yn * 4)); };
  const lift = (k, th) => (K.lobes ? K.lobeDepth * dR * 0.25 * discW(k) * Math.sin(K.lobes * th + ph[0]) : 0);
  latheSpine(B, prof, sp, M, rad, { lift, seed: R() });
  const at = (r, th, y, l = 0) => lathePoint(frameAt, r, th, y, l).p;
  const surf = (part, pick) => { const ks = prof.map((p, i) => [p, i]).filter(([p]) => p.part === part); return ks.length ? ks[Math.floor(pick * ks.length) % ks.length][1] : 0; };
  // ---- beads: acrorhagi round the collar, warts down the column
  const bl = [];
  for (let i = 0; i < K.collarBeads; i++) { const th = (i + R() * 0.4) / K.collarBeads * TAU, k = surf(2, 0.3 + R() * 0.4), p = prof[k], br = w * K.beadSize * (0.8 + 0.4 * R()); bl.push({ p: at(p.r * rad(k, th) + br * 0.5, th, p.y, lift(k, th)), r: br, part: 6, seed: R(), thick: 0.4 }); }
  const nw = Math.round(K.warts * Math.max(0.2, LV.share));
  for (let i = 0; i < nw; i++) { const th = R() * TAU, k = surf(1, R()), p = prof[k], br = w * K.wartSize * (0.6 + 0.8 * R()) * (LV.share < 1 ? 1.4 : 1); bl.push({ p: at(p.r * rad(k, th) + br * 0.2, th, p.y), r: br, part: 6, seed: R(), thick: 0.8, squash: 0.7 }); }
  // ---- tentacles: rows from the rim inward (and an inner ring), each a swept tube along a curling spine, bulbous tips as beads
  const T = Math.round(K.tentacles * LV.share), rows = K.rows, tr0 = dR * K.tentThick * 2 * (LV.share < 1 ? 1 / Math.sqrt(LV.share) * 0.7 : 1), L0 = dR * 2 * K.tentLength;
  const rings = K.innerRing > 0 ? [[0, 1 - Math.min(0.5, K.innerRing)], [1, K.innerRing]] : [[0, 1]];
  let made = 0; const TT = [], m0 = {};
  for (const [ri, lenK] of rings) {
    const nT = ri === 0 ? (K.innerRing > 0 ? Math.round(T * 0.65) : T) : T - made;
    /* even rows: with spacing, tentacles are shared between the rows by circumference and stand evenly round each, so their roots do not overlap (the draws are still taken, the stream is the same) */
    const rowsN = ri === 1 ? 1 : rows, rowR = (r) => (ri === 1 ? mR * 1.6 + (dR - mR) * 0.15 : lerp(dR * 0.95, Math.max(mR * 1.8, dR * 0.35), rowsN <= 1 ? 0 : r / (rowsN - 1))), evenly = K.spacing > 0;
    const plan = { row: [], k: [], cnt: new Array(rowsN).fill(0) }; if (evenly) { const wts = Array.from({ length: rowsN }, (_, r) => rowR(r)), tw = wts.reduce((x, y) => x + y, 0); let left = nT; for (let r = 0; r < rowsN; r++) { const c = r === rowsN - 1 ? left : Math.min(left, Math.round(nT * wts[r] / tw)); plan.cnt[r] = c; left -= c; } let r = 0, k = 0; for (let i = 0; i < nT; i++) { while (r < rowsN - 1 && k >= plan.cnt[r]) { r++; k = 0; } plan.row.push(r); plan.k.push(k++); } }
    for (let i = 0; i < nT; i++) {
      const rowD = rows <= 1 ? 0 : Math.floor(R() * rows), row = evenly && ri === 0 ? plan.row[i] : rowD, rr = ri === 1 ? mR * 1.6 + (dR - mR) * 0.15 : lerp(dR * 0.95, Math.max(mR * 1.8, dR * 0.35), rows <= 1 ? 0 : row / (rows - 1)), outer = rows <= 1 ? 1 : 1 - row / (rows - 1);
      const th = (evenly ? (plan.k[i] + 0.5 * (row % 2) + (R() - 0.5) * 0.5 * (1 - 0.7 * K.spacing)) / Math.max(1, plan.cnt[evenly && ri === 0 ? row : 0]) : (i + 0.5 * (row % 2) + (R() - 0.5) * 0.5) / Math.max(1, nT)) * TAU, k0 = surf(3, 0), y = H + domeY(rr), root = at(rr * (1 + (K.lobes ? K.lobeDepth * (Math.cos(K.lobes * th + ph[0]) * 0.5 - 0.25) * sstep(0.3, 1, rr / dR) : 0)), th, y, K.lobes ? K.lobeDepth * dR * 0.25 * sstep(0.3, 1, rr / dR) * Math.sin(K.lobes * th + ph[0]) : 0);
      void k0;
      const f = frameAt(y), o = V.norm(V.add(V.scl(f.N, Math.cos(th)), V.scl(f.B, Math.sin(th)))), sd = V.norm(V.cross(f.T, o)), len = L0 * (ri === 1 ? lenK : 1) * (1 - 0.15 * (1 - outer)) * (1 + K.lengthVar * (R() - 0.5) * 1.2);
      const a0 = K.spread * (0.15 + 0.85 * outer) * (0.85 + 0.3 * R()) * (ri === 1 ? 0.3 : 1), cu = K.curl * (0.75 + 0.5 * R()), wph = R() * TAU, wf = 1 + R() * 1.5, pts = [root], G2 = LV.tSegs;
      for (let s = 1; s <= G2; s++) { const t = (s - 0.5) / G2, a = a0 * 1.25 + cu * 1.6 * Math.pow(t, 1.4), b = K.wave * 0.6 * Math.sin(t * Math.PI * wf + wph), dir = V.norm(V.add(V.add(V.scl(o, Math.sin(a) * Math.cos(b)), V.scl(sd, Math.sin(a) * Math.sin(b))), V.scl(f.T, Math.cos(a)))); pts.push(V.add(pts[s - 1], V.scl(dir, len / G2))); }
      const r0u = tr0 * (0.85 + 0.3 * R()) * (ri === 1 ? 0.8 : 1), r0 = evenly ? Math.min(r0u, 0.42 * TAU * rr / Math.max(1, plan.cnt[ri === 0 ? row : 0])) : r0u, s0 = R();
      TT.push({ pts, r0, s0 });
      made++;
    }
  }
  // ---- spacing: the tentacles keep clear of one another (components/avoid.js, roots fixed); the sweeps and tip bulbs are built from the relaxed lines
  const G2n = LV.tSegs; 
  const tRad = (t, u) => Math.max(t.r0 * 0.05, t.r0 * (1 - K.taper * Math.pow(u, 1.15))), tipR = (t) => (K.tipBulb > 0 ? Math.max(t.r0 * 0.4, t.r0 * (1 - K.taper) * 1.2) * K.tipBulb : 0);
  const tNets = TT.map((t) => ({ pts: t.pts, parent: t.pts.map((_, s) => s - 1), rad: t.pts.map((_, s) => Math.max(tRad(t, s / G2n), s === G2n ? tipR(t) : 0)), fixed: (s) => s === 0 }));
  if (K.spacing > 0 && TT.length > 1) { const mr = TT.reduce((a, t) => a + t.r0, 0) / TT.length; m0.spacing = avoidOverlaps(tNets, { gap: mr * 0.5 * K.spacing, strength: 0.5 + 0.5 * K.spacing, rounds: 8 }); }
  if (opt.count && !(K.spacing > 0 && TT.length > 1)) { const n = overlapPairs(tNets, { gap: 0 }); m0.spacing = { before: n, after: n, ms: 0, moved: 0 }; }
  for (const t of TT) {
    sweep(B, t.pts, (u) => tRad(t, u), { sides: LV.tSides, part: 4, close: !(K.tipBulb > 0), closeOut: t.r0 * 0.2, seed: t.s0, along: (u) => u, thick: () => 0.25, fs: () => t.r0 * 2 });
    if (K.tipBulb > 0) bl.push({ p: t.pts[G2n], r: tipR(t), part: 5, seed: t.s0, thick: 0.2 });
  }
  // ---- the skirt: a ruffled ring slab round the column, drooping, waved
  if (K.frill > 0) {
    const yF = H * K.frillAt, rc = w * 0.9, FW = dR * 2 * K.frill * 0.5, S = LV.fS, Mf = LV.fM;
    slab(B, S, Mf, (k, j) => { const u = k / S, th = (j % Mf) / Mf * TAU, rr = rc + FW * u, wv = Math.sin(K.frillN * th + ph[3]) * FW * 0.25 * u * u, y = yF - K.frillDroop * FW * 0.6 * u * u + wv;
      return { p: at(rr * (1 + 0.04 * Math.sin(th * 3 + ph[4])), th, y), part: 7, along: u, thick: lerp(0.5, 0.15, u), seed: 0, t: Math.max(w * 0.04, FW * 0.025) * lerp(1.4, 0.6, u), u: j / Mf, v: u, fs: FW / K.frillN }; }, { wrap: true, edges: ['rows'] });
  }
  // ---- petals: ribbons from the rim, rising and curling over
  for (let i = 0; i < K.petals; i++) {
    const th = (i + R() * 0.3) / K.petals * TAU, y = H + domeY(dR * 0.9), f = frameAt(y), o = V.norm(V.add(V.scl(f.N, Math.cos(th)), V.scl(f.B, Math.sin(th)))), sd = V.norm(V.cross(f.T, o)), len = dR * 2 * K.petalLength, pts = [at(dR * 0.85, th, y - w * 0.1)];
    for (let k = 1; k <= LV.pAlong; k++) { const t = (k - 0.5) / LV.pAlong, a = 0.3 + 0.4 * t + K.petalCurl * 1.8 * Math.pow(t, 3); pts.push(V.add(pts[k - 1], V.scl(V.norm(V.add(V.scl(o, Math.sin(a)), V.scl(f.T, Math.cos(a)))), len / LV.pAlong))); }
    const W = dR * 1.1 * (0.8 + 0.4 * R()), s0 = R();
    ribbon(B, { spine: pts, side: () => sd, width: (t) => W * (0.3 + 0.8 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.03))) , M: LV.pAcross, cup: 0.5, ribs: 7, ribDepth: 0.04, ruffle: 0.2, edgeCurl: 0.3, phase: s0 * 5, seed: s0, thick: () => W * 0.04, part: () => 8, along: (t) => t, thin: (t) => lerp(0.6, 0.1, t) });
  }
  // ---- the base: a porous mound round the foot, root tendrils over the ground
  if (K.base > 0) mound(B, { c: [0, 0, 0], rx: w * K.baseWidth, rz: w * K.baseWidth * (0.8 + 0.3 * R()), h: H * K.base * 0.35, lumps: 0.6, scale: Math.max(0.005, w * 0.5), rings: LV.mR, segs: LV.mS, part: 9, seed: K.seed, seed01: R(), lobes: 3, lobeDepth: 0.2, round: 0.9, thick: 1 });
  const nr = K.roots && K.rootsOn >= 1 ? Math.max(3, Math.round(K.roots * (LV.share < 1 ? 0.6 : 1))) : 0, rr2 = w * 0.12;
  for (let i = 0; i < nr; i++) { const a = (i + R() * 0.7) / nr * TAU, o = [Math.cos(a), 0, Math.sin(a)], sd = [-o[2], 0, o[0]], L = w * K.rootLength * (0.6 + 0.7 * R()), y0 = H * 0.08 * (0.5 + R()), wv = (R() - 0.5);
    const pts = []; for (let s = 0; s <= LV.tSegs; s++) { const t = s / LV.tSegs, d = w * K.flare * 0.8 + L * t; pts.push([o[0] * d + sd[0] * L * 0.2 * wv * Math.sin(t * 3), Math.max(-rr2 * 0.3, y0 * Math.pow(1 - t, 2.2)), o[2] * d + sd[2] * L * 0.2 * wv * Math.sin(t * 3)]); }
    sweep(B, pts, (u) => rr2 * (1 - 0.8 * u), { sides: LV.tSides, part: 10, close: true, closeOut: rr2 * 0.1, seed: R(), along: (u) => u, thick: () => 0.5, fs: () => rr2 * 2 }); }
  beads(B, bl, { rings: LV.bR, segs: LV.bS });
  // ---- colour
  const cC = hex(K.colColumn), cCt = hex(K.colColumnTop), cD = hex(K.colDisc), cM = hex(K.colMouth), cT = hex(K.colTentacle), cTp = hex(K.colTip), cBd = hex(K.colBand), cB = hex(K.colBead), cF = hex(K.colFrill), cBs = hex(K.colBase), cV = hex(K.colValley);
  const m = finish(B, (v, c) => {
    const p = c.part; let Cc, o = 1;
    if (p <= 2) { Cc = mix3(cC, cCt, sstep(0.2, 1, c.y / Math.max(1e-6, H))); Cc = curvShade(Cc, c.curv, cV, K.curvShade, 0.4); o = lerp(0.5, 1, sstep(0, H * 0.12, c.y)); }
    else if (p === 3) { Cc = mix3(cD, cM, sstep(1 - K.mouth * 1.6, 1, c.along)); Cc = curvShade(Cc, c.curv, cV, K.curvShade * 0.6, 0.3); o = lerp(1, 0.4, sstep(0.8, 1, c.along)); }
    else if (p === 4) { Cc = mix3(cT, cTp, sstep(0.3, 1, c.along)); if (K.bands) Cc = mix3(Cc, cBd, sstep(0.55, 0.8, 0.5 + 0.5 * Math.sin((c.along + 0.13) * Math.PI * K.bands * 2))); o = lerp(0.6, 1, c.along); }
    else if (p === 5) Cc = cTp;
    else if (p === 6) Cc = mix3(cB, mix3(cB, cCt, 0.3), c.seed * 0.5);
    else if (p === 7 || p === 8) { Cc = mix3(mix3(cF, cCt, 0.4), cF, c.along); Cc = curvShade(Cc, c.curv, cV, K.curvShade * 0.7, 0.4); }
    else { Cc = curvShade(cBs, c.curv, cV, K.curvShade, 0.3); o = 0.85; }
    const j = (c.seed - 0.5) * 0.1; return { c: [Cc[0] * (1 + j), Cc[1], Cc[2] * (1 - j * 0.5)], o };
  }, ANEMONE_PARTS);
  m.level = LV.name; m.K = K; m.spacing = m0.spacing ?? null; return m;
}
