// Which tree stands where: a vegetation mix per style and city preset, as data. The street-tree shapes belong to foliage.js (the L-system species plane, olive, cypress, palm); a mix is a map of weights,
//   { plane: 6, olive: 1, none: 3 }      none = a place that gets no tree.      Names the library does not have yet are placeholders for the nearest species (maple and lime are planes, bitter orange is an olive,
// pine is a cypress) until the recipe street trees land; the name stays in the data, so nothing has to be rewritten then.
// The species of an instanced tree is a pure function of its 8-bit seed (foliage.js speciesOf), so a mix is applied by choosing the seed: treeSeed(mix, h).
import { speciesOf } from '../foliage.js';

export const ALIAS = { plane: 'plane', 'plane tree': 'plane', maple: 'plane', oak: 'plane', lime: 'plane', linden: 'plane', elm: 'plane', birch: 'plane', ginkgo: 'plane', cherry: 'plane', chestnut: 'plane', 'honey locust': 'plane', hawthorn: 'plane',
  olive: 'olive', 'bitter orange': 'olive', orange: 'olive', fig: 'olive', apricot: 'olive', cypress: 'cypress', pine: 'cypress', spruce: 'cypress', 'umbrella pine': 'cypress', palm: 'palm', 'date palm': 'palm', banana: 'palm' };
const ID = { plane: 0, olive: 1, cypress: 2, palm: 3 };
let TABLE = null;
const seedsOf = () => (TABLE ??= [0, 1, 2, 3].map((id) => { const l = []; for (let s = 0; s < 256; s++) if (speciesOf(s)[0] === id) l.push(s); return l; }));

/** A seed (0..255) for one tree of a mix, from a hash h (any integer); -1 when the mix says no tree here. An unknown or empty mix leaves the seed to the caller (returns h & 255). */
export function treeSeed(mix, h) {
  if (!mix) return h & 255;
  let tot = 0; for (const k in mix) tot += mix[k]; if (tot <= 0) return h & 255;
  const u = (((h >>> 0) % 9973) / 9973) * tot; let acc = 0, pick = null; for (const k in mix) { acc += mix[k]; if (u < acc) { pick = k; break; } }
  if (pick === null || pick === 'none') return -1;
  const sp = ALIAS[pick] ?? 'plane', list = seedsOf()[ID[sp]]; return list.length ? list[((h >>> 0) >>> 4) % list.length] : h & 255;
}
/** The seed of one named species (a lot tree of a rule): the canonical species of a name, or null for a shrub (a bush is geometry, not an instance). */
export function speciesSeed(name, h) { const sp = ALIAS[name]; if (!sp) return null; const list = seedsOf()[ID[sp]]; return list.length ? list[((h >>> 0) >>> 3) % list.length] : null; }
