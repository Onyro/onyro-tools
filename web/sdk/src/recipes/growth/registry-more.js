// the growths that are not shells
import { defaultsOfSchema, WHERE_SCHEMA } from './kit.js';
import { createIvy, ivySchema, ivyPresets } from './vines.js';
import { createCoral, coralSchema, coralPresets, createSponges, spongeSchema, spongePresets, createBarnacles, barnacleSchema, barnaclePresets, createFans, fanSchema, fanPresets, createBrain, brainSchema, brainPresets } from './coral.js';
import { createCrystals, crystalSchema, crystalPresets } from './crystals.js';
import { createKelp, createGrassOver, createCarpet, kelpSchema, kelpPresets, grassOver, carpetSchema, carpetPresets } from './strands.js';
import { createTower, towerSchema, towerPresets } from './tower.js';
import { createFilament, filamentSchema, filamentPresets } from './filament.js';
import { createBloom, bloomOver, bloomSchema, bloomPresets } from './bloom.js';

const built = (id, label, note, tags, schema, presets, create) => ({ id, label, kind: 'built', note, tags, schema, presets, defaults: { ...defaultsOfSchema(schema), ...(presets[id] ?? {}) }, create });
const grassSchema = { ...grassOver.schema, ...Object.fromEntries(Object.entries(WHERE_SCHEMA).map(([k, d]) => [k, { ...d, default: { atUp: 1, atCrevice: 0.2, atWall: 0, atGround: 0.2, gateSky: 0.3 }[k] ?? d.default }])) };
export const GROWTHS = {
  ivy:       built('ivy', 'Ivy', 'Vines climb from the ground along the surface, branch, and carry fluttering leaves.', ['ivy', 'vine', 'vines', 'climbing', 'creeper', 'leaves', 'overgrown'], ivySchema, ivyPresets, (env, skin, P, o) => createIvy(env, skin, P, o)),
  coral:     built('coral', 'Branching coral', 'Colonies grown by space colonization, placed in crevices, on ledges and edges.', ['coral', 'reef', 'branching', 'staghorn', 'colony', 'underwater', 'encrust'], coralSchema, coralPresets, (env, skin, P, o) => createCoral(env, skin, P, o)),
  sponges:   built('sponges', 'Tube sponges', 'Clusters of hollow tubes on walls and ledges.', ['sponge', 'sponges', 'tube', 'tubes', 'reef', 'underwater'], spongeSchema, spongePresets, (env, skin, P, o) => createSponges(env, skin, P, o)),
  barnacles: built('barnacles', 'Barnacles', 'Small ridged cones in crowds on edges, walls and wet corners.', ['barnacle', 'barnacles', 'shell', 'shells', 'crust', 'encrust', 'pier'], barnacleSchema, barnaclePresets, (env, skin, P, o) => createBarnacles(env, skin, P, o)),
  fans:      built('fans', 'Sea fans', 'Flat nets of forking ribs on walls, bending in the current.', ['fan', 'fans', 'gorgonian', 'seafan', 'net', 'reef', 'underwater'], fanSchema, fanPresets, (env, skin, P, o) => createFans(env, skin, P, o)),
  brain:     built('brain', 'Brain coral', 'Domes wrapped in a reaction-diffusion labyrinth, on upward faces.', ['brain', 'dome', 'labyrinth', 'coral', 'reef', 'underwater'], brainSchema, brainPresets, (env, skin, P, o) => createBrain(env, skin, P, o)),
  crystals:  built('crystals', 'Crystals', 'Clustered prisms on edges and upward faces.', ['crystal', 'crystals', 'ice', 'quartz', 'amethyst', 'gem', 'spikes', 'cave'], crystalSchema, crystalPresets, (env, skin, P, o) => createCrystals(env, skin, P, o)),
  kelp:      built('kelp', 'Kelp', 'Long fronds in a current, rooted on the surface.', ['kelp', 'seaweed', 'seagrass', 'frond', 'fronds', 'underwater'], kelpSchema, kelpPresets, (env, skin, P, o) => createKelp(env, skin, P, o)),
  grass:     built('grass', 'Grass', 'The grass recipe (blades, reeds, hooks, forks, seed heads) rooted on the surface of any mesh; cover: all makes fur.', ['grass', 'meadow', 'blades', 'reed', 'lawn', 'fur', 'overgrown'], grassSchema, grassOver.PRESETS, (env, skin, P, o) => createGrassOver(env, skin, P, o)),
  anemones:  built('anemones', 'Anemone carpet', 'Small anemones standing on upward faces.', ['anemone', 'anemones', 'carpet', 'polyp', 'tendrils', 'reef'], carpetSchema, carpetPresets, (env, skin, P, o) => createCarpet(env, skin, P, o)),
  'coral-tower': built('coral-tower', 'Coral tower', 'The rule that turns any tall, boxy thing into a reef tower: a terraced crust, a crown, wall growth.', ['tower', 'towers', 'coral', 'reef', 'building', 'buildings', 'skyscraper', 'underwater'], towerSchema, towerPresets, (env, skin, P, o) => createTower(env, skin, P, o)),
  filament:  built('filament', 'Filament wrap', 'Curved, branching strands that coil over every surface and draw its forms, with lights running along them (the Filament wrap Lens).', ['filament', 'filaments', 'thread', 'threads', 'strand', 'strands', 'wrap', 'wrapped', 'web', 'webs', 'silk', 'veins', 'neural', 'mycelium', 'fibres', 'fibers', 'tangle', 'abstract'], filamentSchema, filamentPresets, (env, skin, P, o) => createFilament(env, skin, P, o).ready),
  bloom:     { ...built('bloom', 'Bloom', 'Vines find their way over the surface, then leaves unfurl and flowers open along them in a wave, gathering into bouquets where stems meet.', ['bloom', 'blooming', 'blossom', 'blossoming', 'flowers', 'flower', 'floral', 'bouquet', 'bouquets', 'roses', 'rose', 'peony', 'peonies', 'wisteria', 'garland', 'garlands', 'climbing'], bloomSchema, bloomPresets, (env, skin, P, o) => createBloom(env, P, { ...o, target: o.target })),
    over: (meshes, params, opts) => bloomOver(meshes, params, opts) },
};
