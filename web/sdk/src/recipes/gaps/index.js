// The gap recipes: gap-tower giant fibre towers 10 to 40 m (wave, fan, column) fibre-tower.js strand pool (tube bundles, fibre streak layer, frayed fringe) gap-tendrils long thin tendril clumps, curling at the top, + an instance variant tendrils.js strand pool gap-moss-hang hanging moss, garlands, draped roots; hangFrom(host) hanging-moss.js strand pool gap-bubble-moss mounds of small spheres bubble-moss.js one instanced mesh gap-fern bracken, tree ferns, maidenhair clumps, wall ferns fern.js botany cards (the botany card shader) gap-tuft one grass tuft placed by itself (wall joints, paving) tuft.js the fern's strips, botany cards gap-rock stacked-slab rock outcrops and cliffs with strata rock.js one mesh type, one strata material; mossable by growth gap-hay-bale round and square hay bales, raked windrows hay-bale.js one static mesh per bale, one material a form gap-botany-tree a botany species as a gap (a tree you can put on top of anything) botany-gap.js compose(...) layers of any of these on the sockets of any of these compose.js Every gap: { meta, schema, defaults(preset), validate, variant, PRESETS, create(env, { params, seed, tier, placements }) -> field } and field.sockets(kind).
import tendrils from './tendrils.js';
import tower from './fibre-tower.js';
import hangingMoss, { hangFrom, edgeAnchors } from './hanging-moss.js';
import bubbleMoss from './bubble-moss.js';
import fern from './fern.js';
import tuft from './tuft.js';
import rock, { mossOver } from './rock.js';
import lane from './lane.js';
import classicTendril from './classic-tendril.js';   /* the classic Onyro tendril */
import hayBale from './hay-bale.js';   /* round and square bales and windrows of cut hay */

export const GAPS = { 'gap-tower': tower, 'gap-tendrils': tendrils, 'gap-moss-hang': hangingMoss, 'gap-bubble-moss': bubbleMoss, 'gap-fern': fern, 'gap-tuft': tuft, 'gap-rock': rock, 'gap-lane': lane, 'gap-classic-tendril': classicTendril, 'gap-hay-bale': hayBale };
export const registerGap = (g) => { GAPS[g.meta.id] = g; return g; };
export { hayBale, classicTendril, tendrils, tower, hangingMoss, bubbleMoss, fern, tuft, rock, lane, hangFrom, edgeAnchors, mossOver };
export { makeGap } from './kit.js';
import { composer, setGaps } from './compose.js';
GAPS['gap-compose'] = composer; setGaps(GAPS);
export { compose, attachOnTop, composeCombo, COMBOS, resolveGap, createFollower, botanyTree, botanyFlower, coreGap, composer, layersOf, paramsOfCombo, nominalOf } from './compose.js';

/* every preset of every gap, as [{ id, gap, name, label, description, tags, params }] */
export function allPresets() {
  const out = [];
  for (const [gid, g] of Object.entries(GAPS)) for (const [name, p] of Object.entries(g.PRESETS)) out.push({ id: `preset-${gid}-${name}`, gap: gid, name, label: p.label, description: p.description, tags: p.tags ?? [], params: g.preset(name) });
  return out;
}
/** Which gap do these words ask for? [[id, score], ...] best first (the same scoring as recipeForPrompt) */
export function gapForPrompt(text) {
  const ws = String(text).toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean), out = [];
  for (const [id, g] of Object.entries(GAPS)) { let sc = 0; for (const w of ws) { if (g.meta.tags?.includes(w)) sc += 2; if (g.meta.roles?.includes(w)) sc += 3; if (w === id || w === g.meta.label.toLowerCase()) sc += 3; } if (sc) out.push([id, sc]); }
  return out.sort((a, b) => b[1] - a[1]);
}

/*
 * The gaps as recipe FAMILIES for a role mapper (the image-grounded planner, scene-map.js): class -> the gap recipes that may grow there, with the preset words that pick among them (the same shape as scene-map.js CLASS_MAP:
 * { recipe, words, share }) and the proxy each class expects. `gapForRole(words)` scores any list of words against the roles, tags and preset tags of every gap.
 */
export const GAP_CLASS_MAP = {
  'giant-tower': [{ recipe: 'gap-tower', words: ['tower', 'column', 'pillar', 'giant', 'fibre'], share: 0.4 }, { recipe: 'gap-tower', words: ['wave', 'sheet', 'curl'], share: 0.3 }, { recipe: 'gap-tower', words: ['fan', 'frill', 'pleated'], share: 0.3 }],   // a tall proxy, 10 to 40 m
  'tower-ghost': [{ recipe: 'gap-tower', words: ['ghost', 'pale', 'haze', 'distant'], share: 1 }],
  'tower-stub': [{ recipe: 'gap-tower', words: ['stub', 'short', 'platform'], share: 1 }],             // a 12 m column, the host of a tree on top
  'tendril-tall': [{ recipe: 'gap-tendrils', words: ['tall', 'teal', 'copper', 'curl'], share: 0.7 }, { recipe: 'gap-tendrils', words: ['crook', 'giant', 'arch'], share: 0.3 }],
  'tendril-fill': [{ recipe: 'gap-tendrils', words: ['fill', 'instance', 'light'], share: 1 }],         // between objects and in the middle ring: hundreds, the light variant
  'moss-hanging': [{ recipe: 'gap-moss-hang', words: ['moss', 'hanging', 'drape', 'green'], share: 0.7 }, { recipe: 'gap-moss-hang', words: ['beard', 'grey', 'old'], share: 0.3 }],   // from an edge: a rim, a lip, a ledge
  'roots-draped': [{ recipe: 'gap-moss-hang', words: ['roots', 'thick', 'brown', 'tree'], share: 1 }],
  'moss-bubble': [{ recipe: 'gap-bubble-moss', words: ['bubble', 'moss', 'green', 'carpet'], share: 0.7 }, { recipe: 'gap-bubble-moss', words: ['pearl', 'pale'], share: 0.3 }],       // a mound on the ground or round a base
  fern: [{ recipe: 'gap-fern', words: ['bracken', 'fern', 'undergrowth'], share: 0.5 }, { recipe: 'gap-fern', words: ['maidenhair', 'delicate'], share: 0.3 }, { recipe: 'gap-fern', words: ['sword', 'upright'], share: 0.2 }],
  'fern-tree': [{ recipe: 'gap-fern', words: ['tree fern', 'trunk', 'crown'], share: 1 }],
  'rock-outcrop': [{ recipe: 'gap-rock', words: ['outcrop', 'rock', 'strata', 'ledge'], share: 0.7 }, { recipe: 'gap-rock', words: ['teal', 'copper', 'verdigris'], share: 0.3 }],
  cliff: [{ recipe: 'gap-rock', words: ['cliff', 'wall', 'long', 'layered'], share: 1 }],
  'rock-pillar': [{ recipe: 'gap-rock', words: ['pillar', 'hoodoo', 'spire'], share: 1 }],
  'tree-on-top': [{ recipe: 'gap-compose', words: ['tree', 'tower', 'roots', 'crown'], share: 1 }],         // a composite: the combo 'tree-crowned-tower'
  'tendril-blossoms': [{ recipe: 'gap-compose', words: ['tendril', 'blossom', 'flower'], share: 1 }],
};
/** the proxy each class expects (a cylinder or a box): [radius, height] ranges in metres */
export const GAP_PROXY = { 'giant-tower': { shape: 'cylinder', radius: [2, 5], height: [14, 40] }, 'tower-ghost': { shape: 'cylinder', radius: [2.5, 4.5], height: [26, 42] }, 'tower-stub': { shape: 'cylinder', radius: [2.5, 3.5], height: [9, 14] }, 'tendril-tall': { shape: 'cylinder', radius: [0.2, 0.6], height: [2, 6.5] },
  'tendril-fill': { shape: 'cylinder', radius: [0.2, 0.5], height: [1.5, 3] }, 'moss-hanging': { shape: 'cylinder', radius: [0.6, 5], height: [1, 40] }, 'roots-draped': { shape: 'cylinder', radius: [1.5, 5], height: [8, 40] }, 'moss-bubble': { shape: 'cylinder', radius: [1, 5], height: [0.3, 1.8] },
  fern: { shape: 'cylinder', radius: [0.3, 0.9], height: [0.5, 1.6] }, 'fern-tree': { shape: 'cylinder', radius: [1, 2.5], height: [3, 7] }, 'rock-outcrop': { shape: 'cylinder', radius: [1.5, 6], height: [2, 8] }, cliff: { shape: 'box', w: [10, 30], d: [3, 8], h: [8, 20] }, 'rock-pillar': { shape: 'cylinder', radius: [1, 2.5], height: [7, 14] } };
/** Which gap and preset do these words ask for? words: a string or an array. -> [{ gap, preset, score }] best first (empty when nothing matches). */
export function gapForRole(words) {
  const ws = (Array.isArray(words) ? words.join(' ') : String(words)).toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean), out = [];
  for (const [gid, g] of Object.entries(GAPS)) for (const [name, p] of Object.entries(g.PRESETS)) {
    let sc = 0; const tags = new Set([...(p.tags ?? []), name, ...name.split('-')]);
    for (const w of ws) { if (g.meta.roles?.includes(w)) sc += 3; if (tags.has(w)) sc += 2; if (g.meta.tags?.includes(w)) sc += 1; if (w === gid.replace('gap-', '')) sc += 3; }
    if (sc) out.push({ gap: gid, preset: name, id: `preset-${gid}-${name}`, score: sc });
  }
  return out.sort((a, b) => b.score - a.score);
}
