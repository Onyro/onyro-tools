// tree-presets.js: every knob as { type, default, min, max, step, group, desc, rebuild }, the presets, resolve(name), autoName(knobs).
// group shape/leaves rebuild the plant (≈0.1–0.5 s), look/wind/lod are live uniforms.
import { SPECIES, SPECIES_ORDER } from './tree-species.js';

const k = (group, def, min, max, step, desc, type = 'float') => ({ type, default: def, min, max, step, group, desc, rebuild: group === 'shape' || group === 'leaves' });

export const KNOBS = {
  // shape: rebuilds the branch graph
  age: k('shape', 0.55, 0, 1, 0.01, 'How old the tree is: young trees are slim and tidy, ancient ones thick, broken and hollow.'),
  /* a tree with a past (../lived.js); 0, or absent, the tree as it was (left out of knobDefaults and of the bake key) */
  history: k('shape', 0, 0, 1, 0.01, 'How much of a past the tree has: its lean, the wind\'s sweep, its reach for light, its drooping limbs and dead wood, each species its own way and every seed differently.'),
  /* absent, or at their old value, the tree as it was (left out of knobDefaults and of the bake key) */
  crownRound: k('shape', 1, 0.3, 3, 0.05, 'How round the crown\'s outline is: low is boxy and flat-topped, high a dome, then a point.'),
  branchLevels: k('shape', 0, -1, 2, 1, 'How many more times every shoot forks.'),
  crownWidth: k('shape', 1, 0.6, 1.6, 0.01, 'How wide the crown spreads compared with the species.'),
  crownBase: k('shape', 1, 0.4, 1.8, 0.01, 'How high the lowest branches start compared with the species.'),
  clumping: k('shape', 1, 0, 2, 0.01, 'How strongly the foliage gathers into separate clumps.'),
  gaps: k('shape', 1, 0, 2, 0.01, 'How many sky holes the crown has.'),
  gnarl: k('shape', 1, 0, 2.5, 0.01, 'How crooked and kinked the branches grow.'),
  lean: k('shape', 0, 0, 0.3, 0.005, 'How far the trunk leans, as a fraction of its height.'),
  leanDir: k('shape', 40, -180, 180, 1, 'Which way the trunk leans, in degrees round the compass.'),
  windBent: k('shape', 0, 0, 1, 0.01, 'How much years of one prevailing wind have swept the tree downwind.'),
  windBentDir: k('shape', 70, -180, 180, 1, 'Which way the prevailing wind blows, in degrees.'),
  broken: k('shape', 0.2, 0, 1, 0.01, 'How many limbs have snapped off, leaving stubs.'),
  deadWood: k('shape', 0.15, 0, 1, 0.01, 'How many bare dead twigs and limbs poke out of the crown.'),
  branchDensity: k('shape', 1, 0.4, 1.8, 0.01, 'How much branching the crown grows (more = finer, busier).'),
  fineTwigs: k('shape', 1, 0, 1.5, 0.01, 'How many times every branch tip forks again into finer twigs.'),
  trunkGirth: k('shape', 1, 0.5, 2, 0.01, 'How thick the trunk is compared with the species.'),
  detail: k('shape', 1, 0.5, 1.5, 0.01, 'How round the branches are near the camera (more sides).'),
  woodMin: k('shape', 0.007, 0, 0.02, 0.0005, 'The thinnest wood drawn as a branch at full detail, in metres; finer twigs are left to the leaf sprays, which draw their own stems.'),
  triBudget: k('shape', 0, 0, 400, 5, 'The most triangles the tree has at full detail, in thousands (0 = no cap): over it, fewer and larger leaf sprays.'),
  leafShare: k('leaves', 0.6, 0.2, 1, 0.01, 'The share of leaf sprays kept at full detail, each grown to cover the same area (1 = every spray).'),
  /* growth that reacts to space (trees.js colonise and limbSag); 0 = the old growth */
  seekLight: k('shape', 0, 0, 1, 0.01, 'How much the branches reach for open sky: each growing tip bends away from crowded wood (its own crown and any neighbouring trees) toward the light.'),
  limbDroop: k('shape', 0, 0, 1, 0.01, 'How much the long limbs sag under their own weight: a thin limb carrying much wood bows down toward its tips.'),
  // leaves: rebuilds the leaf cards
  leafSize: k('leaves', 1, 0.5, 1.8, 0.01, 'How big each leaf spray is.'),
  leafDensity: k('leaves', 1, 0.2, 2, 0.01, 'How many leaf sprays sit on each twig.'),
  leafCup: k('leaves', 0, 0, 1, 0.01, 'How cupped each leaf spray is near the camera (0 = flat cards; any cup doubles the near leaf triangles).'),
  tatter: k('leaves', 0.35, 0, 1, 0.01, 'How torn, holed and browned the big leaves and fronds are (storms, insects, age).'),
  /* the card-free crown (trees.js crownWanted, leaf-crown.js FORMS): 1 = real leaves of the species' own shape, no cards; the mid and far levels stay */
  cardFree: k('leaves', 0, 0, 1, 1, 'Draw the crown as real leaves of the species\' own shape instead of leaf cards (1 = card-free; the distant levels stay the same).', 'int'),
  // look: live
  selfShadow: k('look', 1, 0, 2.5, 0.01, 'How dark the inside of the crown is where leaves shade each other.'),
  ambient: k('look', 0.75, 0, 1, 0.01, 'How much the crown interior and trunk lose sky light.'),
  crownDepth: k('look', 0.6, 0, 1, 0.01, 'How much darker and cooler the leaves deep inside the crown are than the outer ones (the light inside the crown).'),
  softness: k('look', 0.35, 0, 1, 0.01, 'How far sunlight wraps round leaves facing away from the sun.'),
  translucency: k('look', 0.6, 0, 1.5, 0.01, 'How much sunlight glows through leaves seen against the sun.'),
  rim: k('look', 1, 0, 2, 0.01, 'How bright the crown\'s edge glows when the sun is behind it (the backlit rim of a tree against the light).'),
  transmission: k('look', 0.8, 0, 1.5, 0.01, 'How much sunlight passes through the leaves to their shaded side, from any view (a backlit crown glows green, not black).'),
  crownSmooth: k('look', 0.45, 0, 1, 0.01, 'How much the crown shades as one soft mass rather than leaf by leaf.'),
  leafTint: k('look', 0.6, 0, 1.5, 0.01, 'How much leaves vary in colour, from yellow-green to blue-green.'),
  barkContrast: k('look', 1, 0, 2, 0.01, 'How strongly the bark furrows show.'),
  barkKlein: k('look', 0, 0, 2, 1, 'Bark: 0 follows the scene Bark switch, 1 Klein-made bark per species, 2 the procedural bark (oak, beech, birch, pine, plane, olive, palm and the rest). Build time painting, no AI at runtime.'),
  barkDetail: k('look', 1, 0, 3, 0.01, 'Bark detail: how strongly the Klein bark\'s grain, furrows and relief show (1 as painted).'),
  glow: k('look', 0, 0, 1, 0.01, 'Soft light from within the foliage, for the dreamlike Onyro look (0 for photos).'),
  moss: k('look', 0.35, 0, 1, 0.01, 'How much moss and lichen cover the bark (wet forests: high).'),
  sheen: k('look', 1, 0, 2, 0.01, 'How glossy the leaves are: the soft highlight on waxy tropical leaves.'),
  standDensity: k('look', 0.85, 0, 1, 0.01, 'How much the surrounding canopy shades plants growing under it.'),
  // wind: live
  windResponse: k('wind', 1, 0, 2, 0.01, 'How much this tree answers the wind overall.'),
  trunkSway: k('wind', 1, 0, 2, 0.01, 'How far the trunk bends and sways.'),
  branchSway: k('wind', 1, 0, 2, 0.01, 'How far branches and twigs swing.'),
  flutter: k('wind', 1, 0, 2, 0.01, 'How much single leaves tremble.'),
  damping: k('wind', 0.75, 0, 1, 0.01, 'How heavy and slow the motion is (1 = slow, damped, underwater-calm).'),
  gustSpeed: k('wind', 6, 1, 20, 0.1, 'How fast gusts roll across a group of trees, in metres per second.'),
  motion: k('wind', 1, 0, 1, 0.01, 'Overall motion speed; 0.05 under reduced motion.'),
  // lod: live
  lodMid: k('lod', 32, 10, 150, 1, 'Distance where a 15 m tree swaps full detail for the simpler model, in metres.'),
  lodFar: k('lod', 80, 30, 400, 1, 'Distance where a 15 m tree becomes a flat impostor, in metres.'),
  fade: k('lod', 0.3, 0.05, 0.6, 0.01, 'How long the crossfade between detail levels is, as a fraction of the distance.'),
};

export const knobDefaults = () => Object.fromEntries(Object.entries(KNOBS).filter(([n]) => n !== 'history' && n !== 'crownRound' && n !== 'branchLevels').map(([n, d]) => [n, d.default]));

export const AGES = {
  young: { label: 'young', heightScale: 0.45, knobs: { age: 0.15, broken: 0, deadWood: 0.02, branchDensity: 0.75, trunkGirth: 0.85, gnarl: 0.7, crownBase: 0.85 } },
  mature: { label: 'mature', heightScale: 1, knobs: { age: 0.55, broken: 0.2, deadWood: 0.12 } },
  ancient: { label: 'ancient', heightScale: 1.08, knobs: { age: 0.95, broken: 0.75, deadWood: 0.55, gnarl: 1.45, trunkGirth: 1.5, gaps: 1.3, crownWidth: 1.12, lean: 0.03 } },
  windbent: { label: 'wind-bent', heightScale: 0.8, knobs: { age: 0.6, windBent: 0.85, windBentDir: 70, broken: 0.3, deadWood: 0.2, gnarl: 1.3, crownBase: 0.8 } },
};

// palettes: the outside colours
export const PALETTES = {
  summer: { label: 'English summer', bark: '#6d6457', leaf: '#28361a', leafLit: '#7e9a45', ground: '#55663a', sky: '#9fbcd8', horizon: '#dfe6e6' },
  mediterranean: { label: 'Mediterranean noon', bark: '#7d7366', leaf: '#2f3b26', leafLit: '#8c9a62', leafUnder: '#a8ad98', ground: '#9a8a66', sky: '#8fb2d6', horizon: '#ece6d8' },
  autumn: { label: 'Early autumn', bark: '#5f564c', leaf: '#3a3a1c', leafLit: '#b0973e', ground: '#6a6438', sky: '#a8bccc', horizon: '#e6e2d6' },
  onyro: { label: 'Onyro pastel', bark: '#b9a7c4', leaf: '#7f92b8', leafLit: '#f2d6e6', leafUnder: '#fff1f6', ground: '#c9c2dc', sky: '#c7d4f2', horizon: '#f6e8f0' },
};

// moss and lichen on the bark: damp English woods some, dry Mediterranean almost none; old trees far more
const MOSS = { summer: 0.18, mediterranean: 0.03, autumn: 0.22, onyro: 0.1 }, OLD_MOSS = { summer: 0.62, mediterranean: 0.12 };
const speciesPalette = s => (s === 'olive' || s === 'stonepine' || s === 'cypress') ? 'mediterranean' : 'summer';

// presets: every species × every age, with plain words; plus the shrubs, the hero pair, the hedgerow and the Onyro look
export const PRESETS = {};
for (const s of SPECIES_ORDER) {
  const sp = SPECIES[s];
  const ages = sp.group === 'shrub' ? { mature: AGES.mature, ancient: AGES.ancient } : AGES;
  for (const [a, age] of Object.entries(ages)) {
    const name = `${s}-${a}`;
    PRESETS[name] = {
      label: `${age.label[0].toUpperCase() + age.label.slice(1)} ${sp.label.toLowerCase()}`,
      species: s, height: +(sp.height * age.heightScale).toFixed(1), palette: speciesPalette(s),
      knobs: { moss: (a === 'ancient' ? OLD_MOSS : MOSS)[speciesPalette(s)], ...age.knobs },
    };
  }
}
PRESETS['hero-pair'] = {
  label: 'Two oaks grown together', palette: 'summer', knobs: { age: 0.7, broken: 0.3, deadWood: 0.18, moss: 0.3 },
  grove: [{ species: 'oak', x: -3.4, z: 0.4, h: 17, lean: 0.06 }, { species: 'oak', x: 3.6, z: -0.3, h: 15.5, lean: 0.07 }],
};
PRESETS['hero-pair-mixed'] = {
  label: 'Oak and beech sharing one crown', palette: 'summer', knobs: { age: 0.65, moss: 0.25 },
  grove: [{ species: 'oak', x: -3.2, z: 0, h: 16 }, { species: 'beech', x: 3.2, z: 0.5, h: 20 }],
};
PRESETS['hedgerow'] = { label: 'Laid hawthorn hedgerow', palette: 'summer', hedge: { length: 24, height: 2.1, width: 1.6, laid: 1 }, knobs: { moss: 0.18 } };
PRESETS['bramble'] = { label: 'Bramble patch', palette: 'summer', bramble: { radius: 1.6, height: 1.1 }, knobs: { moss: 0.1 } };
PRESETS['oak-ivy'] = { label: 'Ancient oak wrapped in ivy', species: 'oak', height: 19.4, palette: 'summer', ivy: 1, knobs: { ...AGES.ancient.knobs, moss: 0.62 } };

export function resolve(name) {
  const p = PRESETS[name];
  if (!p) throw new Error(`no preset ${name}`);
  return { ...p, knobs: { ...knobDefaults(), ...p.knobs }, colours: PALETTES[p.palette] };
}

// a plain-words name for any knob set:
export function autoName(knobs, species = 'oak') {
  const d = knobDefaults(), w = [];
  const v = n => knobs[n] ?? d[n];
  const compass = deg => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  w.push(v('age') < 0.3 ? 'young' : v('age') > 0.85 ? 'ancient' : v('age') > 0.7 ? 'old' : '');
  if (v('windBent') > 0.4) w.push('windswept');
  if (v('crownWidth') > 1.2) w.push('broad'); else if (v('crownWidth') < 0.8) w.push('narrow');
  if (v('gaps') > 1.4) w.push('gappy'); else if (v('gaps') < 0.5) w.push('dense');
  if (v('gnarl') > 1.6) w.push('gnarled');
  if (v('broken') > 0.6) w.push('storm-broken');
  if (v('glow') > 0.15) w.push('glowing');
  let s = w.filter(Boolean).join(', ') + ' ' + (SPECIES[species]?.label.toLowerCase() || species);
  if (v('lean') > 0.04) s += ` leaning ${compass(v('leanDir'))}`;
  if (v('windBent') > 0.4) s += `, bent by a ${compass(v('windBentDir') + 180)} wind`;
  return s.trim().replace(/^./, c => c.toUpperCase());
}
