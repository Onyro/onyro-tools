// jungle.js: one entry point for every jungle member (describePlant, createPlant). the layered stand that stood here (createJungle: giants, canopy, palms, ferns, lianas placed by light over an area) is retired; its six stands are forest carpets now (sdk/src/recipes/jungle-carpets.js), layers by height the carpet engine plans, paints and shows.
import { SPECIES } from './jungle-species.js';
import { createWorld, describeTree } from './trees.js';
import { describePalm } from './palms.js';
import { describeHerb, describeBamboo } from './big-leaves.js';
import { describeStrangler, describeEpiphyte } from './climbers.js';
import { describeCanopy } from './canopy-trees.js';   /* the canopy trees with prop roots or bee nests */
import { describeUnder } from './understorey.js';

export function describePlant({ species, seed = 1, height, K, x = 0, z = 0 }) {
  const g = SPECIES[species]?.group;
  if (!g) throw new Error(`unknown species ${species}`);
  if (species === 'fig') return describeStrangler({ seed, height, K, x, z });
  if (SPECIES[species].props || SPECIES[species].nests) return describeCanopy({ species, seed, height, K, x, z });
  if (g === 'palm') return describePalm({ species, seed, height, K, x, z });
  if (g === 'herb') return describeHerb({ species, seed, height, K, x, z });
  if (g === 'bamboo') return describeBamboo({ species, seed, height, K, x, z });
  if (g === 'epiphyte') return describeEpiphyte({ species, seed, height, K });
  if (g === 'under') return describeUnder({ species, seed, height, K, x, z });   /* the under-canopy members, understorey.js */
  return describeTree({ species, seed, height, knobs: K, x, z });
}

export function createPlant({ THREE, TSL, renderer = null, species, seed = 1, height, knobs = {}, colours, impostorRes = 2048, stand = null, service = null }) {
  const item = { x: 0, y: 0, z: 0, yaw: 0, scale: 1, phase: 0.3, make: K => describePlant({ species, seed, height, K }) };
  return createWorld({ THREE, TSL, renderer, colours, knobs, stand, items: [item], impostorRes, name: species, service });
}
