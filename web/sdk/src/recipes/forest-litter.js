// forest-litter.js: THE FLOOR UNDER EVERY FOREST CARPET. Pure data: one ground layer of litter patches (botany/grove/understorey-litter.js: fallen leaves, twigs, bark, wood; each patch a solid crown on meshlets) appended to the forest presets' layer lists. The planner places them like any member (carpet-layers.js FLOOR_PLACED: a species under 1.2 m is placed one by one), so a forest carpet is no longer bare floor between its plants; no engine file knows of it but the one line that calls withLitter. The layer sits in the understorey role (the jungle carpets' own ground rows do), tag 'litter'; a canopy thins it by shade as it thins every understorey layer, so its density is set for the shaded floor. LITTER_KINDS kind -> the mix and the density of its layer litterKindOf(id) which kind a forest preset takes (jungle-*, the temperate woods, the conifers, the dry woods), null for none (a hillside of shrubs) litterLayer(kind, k) the layer (k: a variation's density factor) withLitter(presets) the presets with their litter layer appended (in place), each once
import { LITTER_SPECIES } from './botany/under-canopy-litter.js';
const M = (id, ratio) => ({ id, ratio, size: LITTER_SPECIES[id].height, crown: LITTER_SPECIES[id].crownR });
export const LITTER_KINDS = {
  jungle: { density: 0.16, mix: [M('leaf-litter-tropical', 0.34), M('leaf-litter-broad', 0.22), M('leaf-litter-palm', 0.05), M('twig-litter', 0.1), M('bark-litter', 0.09), M('fallen-wood', 0.2)] },
  broadleaf: { density: 0.12, mix: [M('leaf-litter-forest', 0.5), M('leaf-litter-oak', 0.12), M('leaf-litter-maple', 0.1), M('twig-litter', 0.1), M('bark-litter', 0.06), M('fallen-wood', 0.12)] },
  oak: { density: 0.12, mix: [M('leaf-litter-oak', 0.45), M('leaf-litter-forest', 0.2), M('twig-litter', 0.1), M('bark-litter', 0.07), M('fallen-wood', 0.18)] },
  cherry: { density: 0.1, mix: [M('leaf-litter-maple', 0.3), M('leaf-litter-forest', 0.4), M('twig-litter', 0.15), M('fallen-wood', 0.15)] },
  conifer: { density: 0.08, mix: [M('twig-litter', 0.42), M('bark-litter', 0.2), M('fallen-wood', 0.38)] },
  dry: { density: 0.05, mix: [M('twig-litter', 0.45), M('bark-litter', 0.2), M('fallen-wood', 0.2), M('leaf-litter-forest', 0.15)] },
};
export function litterKindOf(id) {
  if (/^forest-(jungle|amazon|borneo|clearing|river|rainforest)/.test(id) || /jungle/.test(id)) return 'jungle';
  if (id === 'forest-oak') return 'oak'; if (id === 'forest-cherry') return 'cherry';
  if (id === 'forest-pine-spruce') return 'conifer'; if (id === 'forest-mediterranean') return 'dry';
  if (['forest-beech', 'forest-mixed-broadleaf', 'forest-birch', 'forest-waterside'].includes(id)) return 'broadleaf';
  return null;
}
/** a variation's density factor: a dense jungle is deeper in litter, a walkable one has the floor kept clear */
const FACTOR = { dense: 1.35, walkable: 0.8 };
export function litterLayer(kind, k = 1) { const K = LITTER_KINDS[kind]; return { role: 'understorey', tag: 'litter', density: +(K.density * k).toFixed(3), mix: K.mix.map((m) => ({ ...m })) }; }
export function withLitter(presets) {
  for (const P of presets) {
    const kind = litterKindOf(P.id); if (!kind || P.layers.some((L) => L.tag === 'litter')) continue;
    P.layers = [...P.layers, litterLayer(kind, FACTOR[P.variation ?? ''] ?? (/-(dense|walkable)$/.test(P.id) ? FACTOR[P.id.split('-').pop()] : 1))];
  }
  return presets;
}
