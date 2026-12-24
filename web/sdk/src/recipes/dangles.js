// Dangles. A SHARED building block for any recipe: makeDangles({ anchors, rng, S, length, density, glueProb, sag,... }) -> strands anchors [{ p: [x,y,z] world rest position, parent: index of the strand it hangs from (a child strand: it rides that curve), attachU (0..S along the parent), level (parent level + 1) }] Each kept anchor gets a line pinned at its start (the parent's pose moves it). With probability `glueProb` the END is glued to the nearest OTHER anchor within reach: the line becomes a swag between two points, a catenary of the given `sag` (the solver's pinned-both-ends mode); otherwise it hangs free and swings under gravity, drag and the shared wind. Sweep them as thin tendril tubes or as flat translucent ribbons (`group: 'dangle'`; styles in the recipe).
import { TAU, v3 } from './util.js';

export function makeDangles({ anchors, rng, S, length = 0.5, density = 0.5, glueProb = 0.4, sag = 0.3, reach = 2.2, group = 'dangle', windK = 1.1, stiff = 0.012, net = 0, rscale = 1 }) {
  const out = [], kept = anchors.filter(() => rng() < density);
  kept.forEach((a, i) => {
    const L = length * (0.6 + 0.8 * rng()), rest = new Float32Array((S + 1) * 4); let end = null, bd = L * reach;
    if (rng() < glueProb) for (let j = 0; j < kept.length; j++) { if (j === i) continue; const d = v3.len(v3.sub(kept[j].p, a.p)); if (d > 0.05 * L && d < bd) { bd = d; end = v3.sub(kept[j].p, a.p); } }
    if (end) {                                                                        // glued: a catenary-like swag between the two points
      const dl = v3.len(end), sg = sag * Math.max(dl, L * 0.5);
      for (let k = 0; k <= S; k++) { const u = k / S; rest.set([end[0] * u, end[1] * u - 4 * sg * u * (1 - u), end[2] * u, 0], k * 4); }
    } else {                                                                          // free: hangs down with a little drift and a slow S
      const ph = rng() * TAU, dr = 0.12 * L;
      for (let k = 0; k <= S; k++) { const u = k / S; rest.set([Math.cos(ph) * dr * u * u + Math.sin(ph + u * 4) * dr * 0.3 * u, -L * u * (1 - 0.12 * u), Math.sin(ph) * dr * u * u], k * 4); }
    }
    out.push({ root: a.p, rest, level: a.level ?? 1, parent: a.parent, attachU: a.attachU ?? S, group, rand: rng(), phase: rng() * TAU, rank: Math.min(0.98, (a.rank ?? 0) + 0.01 + 0.5 * rng()), stiff: end ? 0.05 : stiff, windK, gravity: end ? 0.02 : 0.12, damp: 0.965, wobble: 0.8 + rng(), pinEnd: !!end, net, rscale, sideAng: rng() * TAU, axis: [a.p[0], a.p[2]] });
  });
  return out;
}
