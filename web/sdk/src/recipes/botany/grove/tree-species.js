// tree-species.js: the members of the tree engine, as data. Swap the member, keep the system: every species, shrub and hedge plant is one of these records fed to the same grower (trees.js). everything else is relative to the plant's height H. crown the volume the branches grow into (space colonisation attractors) base/top where the crown starts and ends, as a fraction of H width crown radius at its widest, fraction of H peak height of the widest point inside the crown (0 bottom.. 1 top) round outline exponent: < 1 boxy and flat-topped, 1 rounded, > 1 pointed irregular how far the outline wanders round the tree (0 a clean solid of revolution) shell how much the growth hugs the outside of the crown (leaves live in the outer metre or two) lobes/lobeSize/clump clumps of foliage: how many, how big, how strongly growth gathers into them holes/holeScale sky holes: fraction of the crown left empty, and the size of the gaps attractors how much growth the crown asks for (more = more, finer branches) trunk radius (fraction of H at the base), leader (how far the main stem runs into the crown), leaders/splitAt/leaderAngle (forked or multi-stemmed trunks), stems/stemSpread (m) (shrubs from the ground), lean, sweep (a bow in the stem), flare/flareLobes (root buttresses), lumps (burrs and hollows), twist (olive) grow step (fraction of H), influence and kill (in steps), tropism (+ up, - down), gnarl (random kinks) twig splits (how many times each tip forks again), length (m), angle (rad), radius (m) cards leaf sprays: size (m), perTwig, droop, up (how much they face the sky), cross (needle tufts get a second card) bark scale (m per pattern repeat), furrow (0 smooth.. 1 deep), plates, upper (height above which barkUpper shows) tint leaf and bark colour shift applied on top of the outside palette (1 = the palette as given)

export const LEAF_TILES = ['oak', 'maple', 'beech', 'ash', 'olive', 'pine', 'stonepine', 'cypress', 'hawthorn', 'hazel', 'box', 'bramble'];

const broad = {
  crown: { base: 0.3, top: 1, width: 0.45, peak: 0.45, round: 0.7, irregular: 0.3, shell: 0.55, lobes: 9, lobeSize: 0.15, clump: 0.55, holes: 0.35, holeScale: 0.12, attractors: 2400 },
  trunk: { radius: 0.03, leader: 0.25, leaders: 1, splitAt: 0, leaderAngle: 0.35, stems: 1, stemSpread: 0, lean: 0.03, sweep: 0.05, flare: 0.45, flareLobes: 5, lumps: 0.12, twist: 0 },
  grow: { step: 0.026, influence: 7, kill: 1.6, tropism: 0, gnarl: 0.3, maxIter: 170 },
  twig: { splits: 2, length: 0.24, angle: 0.55, radius: 0.0045 },
  cards: { size: 0.42, perTwig: 8, droop: 0.2, up: 0.35, cross: false },
  bark: { scale: 0.22, furrow: 0.7, plates: 0.35, upper: 2 },
  tint: { leaf: [1, 1, 1], bark: [1, 1, 1] },
};

const merge = (base, over) => {
  const out = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(over)])) {
    const b = base[k], o = over[k];
    out[k] = (b && o && typeof b === 'object' && !Array.isArray(b)) ? { ...b, ...o } : (o !== undefined ? o : b);
  }
  return out;
};

export const SPECIES = {
  oak: merge(broad, {
    label: 'English oak', group: 'broadleaf', height: 18, leaf: 'oak', gloss: 0.12,
    crown: { base: 0.26, width: 0.56, peak: 0.42, round: 0.6, irregular: 0.42, shell: 0.7, lobes: 12, lobeSize: 0.16, clump: 0.85, holes: 0.42, attractors: 3600 },
    trunk: { radius: 0.042, leader: 0.12, lumps: 0.22, flare: 0.55 },
    grow: { tropism: -0.12, gnarl: 0.5 },
    cards: { size: 0.46, perTwig: 8.5 },
    bark: { furrow: 0.85, plates: 0.45 },
  }),
  maple: merge(broad, {
    label: 'Field maple', group: 'broadleaf', height: 13, leaf: 'maple', gloss: 0.1,
    crown: { base: 0.24, width: 0.42, peak: 0.5, round: 0.85, irregular: 0.22, lobes: 8, clump: 0.45, holes: 0.28, attractors: 2300 },
    trunk: { radius: 0.03, leader: 0.3 },
    grow: { tropism: 0.05, gnarl: 0.3 },
    cards: { size: 0.34, perTwig: 13 },
    bark: { furrow: 0.55, plates: 0.6, scale: 0.16 },
    tint: { leaf: [1.02, 1.03, 0.95] },
  }),
  beech: merge(broad, {
    label: 'Beech', group: 'broadleaf', height: 24, leaf: 'beech', gloss: 0.3,
    crown: { base: 0.2, width: 0.48, peak: 0.45, round: 0.75, irregular: 0.25, shell: 0.55, lobes: 13, clump: 0.5, holes: 0.13, attractors: 4200 },
    trunk: { radius: 0.026, leader: 0.35, flare: 0.35, lumps: 0.05 },
    grow: { tropism: 0.14, gnarl: 0.22 },
    twig: { splits: 3, length: 0.22, angle: 0.5 },
    cards: { size: 0.5, perTwig: 14, up: 0.62 },
    bark: { furrow: 0.08, plates: 0.05, scale: 0.4 },
    tint: { leaf: [1.0, 1.04, 0.92], bark: [1.12, 1.12, 1.16] },
  }),
  ash: merge(broad, {
    label: 'Ash', group: 'broadleaf', height: 21, leaf: 'ash', gloss: 0.12,
    crown: { base: 0.36, width: 0.38, peak: 0.55, round: 0.7, irregular: 0.35, shell: 0.5, lobes: 8, lobeSize: 0.13, clump: 0.75, holes: 0.45, attractors: 2400 },
    trunk: { radius: 0.024, leader: 0.4 },
    grow: { tropism: 0.3, gnarl: 0.22 },
    twig: { splits: 1, length: 0.32, angle: 0.5, radius: 0.007 },
    cards: { size: 0.56, perTwig: 10, droop: 0.45, up: 0.25 },
    bark: { furrow: 0.6, plates: 0.2, scale: 0.12 },
    tint: { leaf: [1.0, 1.02, 1.0], bark: [1.1, 1.1, 1.12] },
  }),
  /*
 * ALDER: the tree of wet ground and river banks. A straight leader through a narrow, oval to conical crown, dark glossy
 * round leaves (the hazel spray: soft, round, toothed), dark grey fissured bark; it grows where its roots stand in water
 */
  alder: merge(broad, {
    label: 'Alder', group: 'broadleaf', height: 16, leaf: 'hazel', gloss: 0.32,
    crown: { base: 0.22, width: 0.34, peak: 0.42, round: 0.62, irregular: 0.28, shell: 0.55, lobes: 9, lobeSize: 0.13, clump: 0.55, holes: 0.3, attractors: 2600 },
    trunk: { radius: 0.026, leader: 0.6, flare: 0.5, lumps: 0.1 },
    grow: { tropism: 0.22, gnarl: 0.28 },
    cards: { size: 0.4, perTwig: 11, up: 0.4 },
    bark: { furrow: 0.72, plates: 0.4, scale: 0.15 },
    tint: { leaf: [0.84, 0.94, 0.86], bark: [0.68, 0.68, 0.7] },
  }),
  field: merge(broad, {
    label: 'Lone field tree', group: 'broadleaf', height: 15, leaf: 'oak', gloss: 0.12,
    crown: { base: 0.12, width: 0.78, peak: 0.36, round: 0.55, irregular: 0.32, shell: 0.6, lobes: 14, lobeSize: 0.13, clump: 0.6, holes: 0.34, attractors: 3200 },
    trunk: { radius: 0.05, leader: 0.08, leaders: 3, splitAt: 0.14, leaderAngle: 0.65, flare: 0.6, lumps: 0.25 },
    grow: { tropism: -0.16, gnarl: 0.4 },
    cards: { size: 0.42, perTwig: 10 },
    bark: { furrow: 0.85, plates: 0.45 },
  }),
  cypress: merge(broad, {
    label: 'Italian cypress', group: 'conifer', height: 16, leaf: 'cypress', gloss: 0.1,
    crown: { base: 0.03, width: 0.11, peak: 0.28, round: 1.25, irregular: 0.18, shell: 0.85, lobes: 16, lobeSize: 0.05, clump: 0.5, holes: 0.06, holeScale: 0.05, lumps: 0.2, attractors: 3200 },
    trunk: { radius: 0.018, leader: 0.94, flare: 0.25, flareLobes: 7, lumps: 0.05, lean: 0.01, sweep: 0.02 },
    grow: { step: 0.02, influence: 6, tropism: 0.7, gnarl: 0.18 },
    twig: { splits: 2, length: 0.2, angle: 0.45, radius: 0.004 },
    cards: { size: 0.52, perTwig: 16, droop: 0, up: 0.85 },
    bark: { furrow: 0.5, plates: 0.1, scale: 0.12 },
    tint: { leaf: [0.82, 0.9, 0.86], bark: [1.1, 0.95, 0.85] },
  }),
  pine: merge(broad, {
    label: 'Scots pine', group: 'conifer', height: 20, leaf: 'pine', gloss: 0.2,
    crown: { base: 0.52, width: 0.36, peak: 0.66, round: 0.38, irregular: 0.55, shell: 0.6, lobes: 8, lobeSize: 0.11, lobeFlat: 0.42, clump: 0.94, holes: 0.42, holeScale: 0.07, attractors: 2400 },
    trunk: { radius: 0.022, leader: 0.65, lean: 0.035, sweep: 0.06, flare: 0.3, lumps: 0.06 },
    grow: { tropism: -0.14, gnarl: 0.38 },
    twig: { splits: 2, length: 0.2, angle: 0.6, radius: 0.006 },
    cards: { size: 0.4, perTwig: 13, droop: 0, up: 0.85, cross: true },
    bark: { furrow: 0.75, plates: 0.7, scale: 0.2, upper: 0.42 },
    tint: { leaf: [0.85, 0.95, 0.95], bark: [1.0, 0.9, 0.85] },
  }),
  stonepine: merge(broad, {
    label: 'Stone pine', group: 'conifer', height: 14, leaf: 'stonepine', gloss: 0.2,
    crown: { base: 0.58, width: 0.55, peak: 0.6, round: 0.28, irregular: 0.25, shell: 0.75, lobes: 13, lobeSize: 0.1, clump: 0.55, holes: 0.24, holeScale: 0.09, attractors: 2500 },
    trunk: { radius: 0.035, leader: 0.5, leaders: 4, splitAt: 0.34, leaderAngle: 0.5, lean: 0.05, sweep: 0.08, flare: 0.35, lumps: 0.08 },
    grow: { tropism: 0.12, gnarl: 0.28 },
    twig: { splits: 2, length: 0.24, angle: 0.55, radius: 0.007 },
    cards: { size: 0.44, perTwig: 9, droop: 0, up: 0.8, cross: true },
    bark: { furrow: 0.7, plates: 0.8, scale: 0.28 },
    tint: { leaf: [0.92, 1.0, 0.92], bark: [1.05, 0.92, 0.85] },
  }),
  olive: merge(broad, {
    label: 'Olive', group: 'mediterranean', height: 6.5, leaf: 'olive', gloss: 0.25,
    crown: { base: 0.28, width: 0.62, peak: 0.5, round: 0.65, irregular: 0.5, shell: 0.5, lobes: 10, lobeSize: 0.17, clump: 0.6, holes: 0.5, holeScale: 0.14, attractors: 2100 },
    trunk: { radius: 0.075, leader: 0.1, leaders: 3, splitAt: 0.16, leaderAngle: 0.6, lean: 0.08, sweep: 0.1, flare: 0.5, flareLobes: 4, lumps: 0.7, twist: 1.4 },
    grow: { step: 0.03, tropism: 0.05, gnarl: 0.55 },
    twig: { splits: 2, length: 0.2, angle: 0.6, radius: 0.004 },
    cards: { size: 0.26, perTwig: 12, droop: 0.15, up: 0.3 },
    bark: { furrow: 0.8, plates: 0.3, scale: 0.12 },
    tint: { leaf: [0.92, 0.97, 0.98], bark: [1.12, 1.1, 1.08] },
  }),

  // shrubs: several stems from the ground, no bole
  hazel: merge(broad, {
    label: 'Hazel bush', group: 'shrub', height: 4.5, leaf: 'hazel', gloss: 0.08,
    crown: { base: 0.08, width: 0.5, peak: 0.55, round: 0.8, irregular: 0.35, shell: 0.6, lobes: 7, lobeSize: 0.2, clump: 0.5, holes: 0.3, holeScale: 0.15, attractors: 1500 },
    trunk: { radius: 0.012, leader: 0.6, stems: 8, stemSpread: 0.5, leaderAngle: 0.3, flare: 0, lumps: 0.02, lean: 0, sweep: 0.08 },
    grow: { step: 0.035, tropism: 0.2, gnarl: 0.3 },
    twig: { splits: 2, length: 0.2, angle: 0.5, radius: 0.003 },
    cards: { size: 0.28, perTwig: 4 },
    bark: { furrow: 0.15, plates: 0.05, scale: 0.15 },
  }),
  hawthorn: merge(broad, {
    label: 'Hawthorn', group: 'shrub', height: 5, leaf: 'hawthorn', gloss: 0.2,
    crown: { base: 0.15, width: 0.5, peak: 0.5, round: 0.7, irregular: 0.45, shell: 0.6, lobes: 9, lobeSize: 0.16, clump: 0.6, holes: 0.32, holeScale: 0.12, attractors: 1700 },
    trunk: { radius: 0.03, leader: 0.2, stems: 3, stemSpread: 0.25, leaderAngle: 0.4, flare: 0.2, lumps: 0.3, lean: 0.05, sweep: 0.12 },
    grow: { step: 0.032, tropism: -0.05, gnarl: 0.55 },
    twig: { splits: 2, length: 0.18, angle: 0.7, radius: 0.003 },
    cards: { size: 0.24, perTwig: 4 },
    bark: { furrow: 0.6, plates: 0.4, scale: 0.1 },
  }),
  box: merge(broad, {
    label: 'Box bush', group: 'shrub', height: 1.6, leaf: 'box', gloss: 0.4,
    crown: { base: 0.06, width: 0.55, peak: 0.45, round: 0.6, irregular: 0.2, shell: 0.85, lobes: 9, lobeSize: 0.22, clump: 0.45, holes: 0.12, holeScale: 0.2, attractors: 1400 },
    trunk: { radius: 0.02, leader: 0.4, stems: 6, stemSpread: 0.2, leaderAngle: 0.4, flare: 0, lumps: 0.05, lean: 0, sweep: 0.05 },
    grow: { step: 0.045, tropism: 0.1, gnarl: 0.35 },
    twig: { splits: 2, length: 0.08, angle: 0.6, radius: 0.002 },
    cards: { size: 0.14, perTwig: 4, up: 0.5 },
    bark: { furrow: 0.2, plates: 0.1, scale: 0.08 },
    tint: { leaf: [0.9, 0.96, 0.9] },
  }),
};

export const SPECIES_ORDER = ['oak', 'maple', 'beech', 'ash', 'alder', 'field', 'cypress', 'pine', 'stonepine', 'olive', 'hazel', 'hawthorn', 'box'];

// leaf spray drawings for the atlas: one 512 px tile each (trees.js draws them on a canvas)
// layout: alternate | palmate | pinnate | needles | frond | cluster | trifoliate
// shape:  ovate | lobed | lance | palm | hawthorn | serrate
export const SPRAYS = {
  oak: { layout: 'cluster', shape: 'lobed', count: 16, len: 0.24, width: 0.5, under: 0.15 },
  maple: { layout: 'palmate', shape: 'palm', count: 6, len: 0.32, width: 0.95, under: 0.15 },
  beech: { layout: 'cluster', shape: 'ovate', count: 18, len: 0.2, width: 0.62, under: 0.2, serrate: 0.03 },
  ash: { layout: 'pinnate', shape: 'lance', count: 2, len: 0.2, width: 0.32, under: 0.15, serrate: 0.04 },
  olive: { layout: 'cluster', shape: 'lance', count: 18, len: 0.24, width: 0.17, under: 0.45 },
  pine: { layout: 'needles', count: 120, len: 0.28, width: 0.012, under: 0.1 },
  stonepine: { layout: 'needles', count: 150, len: 0.42, width: 0.012, under: 0.1 },
  cypress: { layout: 'frond', count: 4, len: 0.9, width: 0.05, under: 0.05 },
  hawthorn: { layout: 'cluster', shape: 'hawthorn', count: 16, len: 0.18, width: 0.8, under: 0.15 },
  hazel: { layout: 'cluster', shape: 'ovate', count: 12, len: 0.27, width: 0.85, under: 0.2, serrate: 0.05 },
  box: { layout: 'cluster', shape: 'ovate', count: 30, len: 0.12, width: 0.55, under: 0.2 },
  bramble: { layout: 'trifoliate', shape: 'ovate', count: 3, len: 0.3, width: 0.62, under: 0.2, serrate: 0.07 },
};
