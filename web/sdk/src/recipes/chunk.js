// One build job: the strands of a few proxies, built and packed. The same function runs in a worker (worker.js) and, when workers are not available, on the main thread (stream.js).
import { mulberry, hashSeed } from './util.js';
import { packStrands } from './pack.js';

/**
 * recipe  a recipe module ({ build, styles, ... }); job: { params (validated), seed, q, S, proxies: [{ id, shape, pos, ... }], index0 (index of the first proxy in the whole field), budget }
 * returns { packed: { N, S, sd, rest, state, levels, sel, nProx }, infos: [{ bound, collide, glowPoints, ...whatever else the build returned except the strands }], ms }
 * `sel[k]` is the list of sorted strand indices style k of recipe.styles(params, S) draws (the worker runs select() so the main thread never needs the strand objects).
 */
export function buildChunk(recipe, job) {
  const t0 = performance.now(), { params: P, seed, q, S, proxies, index0 = 0, budget } = job, built = proxies.map((proxy, i) => recipe.build({ proxy, params: P, rng: mulberry(hashSeed(String(proxy.id ?? job.indices?.[i] ?? index0 + i), seed)), S, q, index: job.indices?.[i] ?? index0 + i, budget }));
  const strands = [], infos = [];
  built.forEach((b, i) => {
    const off = strands.length;
    for (const s of b.strands) strands.push({ ...s, proxy: i, parent: s.parent != null && s.parent >= 0 ? s.parent + off : -1, skin: s.skin ? s.skin.map((k) => ({ ...k, as: k.as + off, bs: k.bs + off })) : undefined });
    const { strands: _s, ...info } = b; infos.push(info);
  });
  const packed = packStrands(strands, S), sorted = packed.strands;
  packed.sel = recipe.styles(P, S).map((st) => { const out = []; for (let n = 0; n < sorted.length; n++) if (!st.select || st.select(sorted[n])) out.push(n); return Uint32Array.from(out); });
  packed.nProx = proxies.length; packed.strands = null; packed.remap = null;
  return { packed, infos, ms: performance.now() - t0 };
}
export const transferList = (packed) => [packed.sd.buffer, packed.rest.buffer, packed.state.buffer, ...packed.sel.map((a) => a.buffer)];
