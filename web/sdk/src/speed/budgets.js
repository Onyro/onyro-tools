// budgets.js: THE CARPET MEMBER BUDGET. One table the gate reads and the fix pass tightens. Pure data, no imports. A carpet member is a detail ladder: NEAR (its own mesh, one draw for the whole carpet), MID (one billboard card of two triangles a row, from `cardFrom`), FAR (no triangles: its colours go into the ground tint map, carpet-far.js farPaletteOf). nearTris triangles of one near instance (m.tris); the carpet draws rows x this, so it is the number that scales with density midTris triangles of one mid card (2 = a quad); 0 or a missing card fails wgslKB the member's near + card shader (WGSL, vertex + fragment) built in Node; ceilings sit just above what most members measure, so the outliers are KNOWN_OVER, not the rule.
import { TIERS } from './tier-table.js';
export const CARPET_BUDGET = { nearTris: 2400, midTris: 4, wgslKB: 52, farColours: 1 };

// FAMILY ceilings, {prefix, nearTris, ...}: a member whose id starts with prefix takes these in place of CARPET_BUDGET for the keys given (none today: one table fits every member; add one only with a reason written here).
export const FAMILY_BUDGET = [];

// Members over budget today, with their numbers: the gate passes while a member stays at or under its line here and fails when it gets HEAVIER than the line (any of its numbers up) or when a member NOT listed is over the budget. The list is the fix pass's to-do: fix a member, delete its line, and the gate then holds it to CARPET_BUDGET. Keys: nearTris, midTris, wgslKB (rounded up to 0.1), farColours. every line's wgslKB +0.2: the carpet budget's card hand-over by screen size (carpet.js handOf, carpet-budget.js) adds about 0.2 KB to each member's shader. the list refreshed from --update. No member got heavier by itself: nearTris and farColours unchanged. Trimming the shared carpet shader back is the to-do that takes them off this list.
export const KNOWN_OVER = {
  'floor-anemone': { nearTris: 3342, midTris: 2, wgslKB: 46, farColours: 2 },
  'floor-spiral': { nearTris: 3118, midTris: 2, wgslKB: 46, farColours: 2 },
  'floor-coral': { nearTris: 5164, midTris: 2, wgslKB: 46, farColours: 2 },
  'floor-glow': { nearTris: 2718, midTris: 2, wgslKB: 49.2, farColours: 2 },
  'alien-cone-tall': { nearTris: 3014, midTris: 2, wgslKB: 46, farColours: 2 },
  'alien-cone-squat': { nearTris: 3342, midTris: 2, wgslKB: 46, farColours: 2 },
  'alien-cone-tufted': { nearTris: 4958, midTris: 2, wgslKB: 46, farColours: 2 },
  'alien-spiral-mouth': { nearTris: 3118, midTris: 2, wgslKB: 46, farColours: 2 },
  'alien-funnel-eye': { nearTris: 3770, midTris: 2, wgslKB: 46, farColours: 2 },
  'alien-coral-glow': { nearTris: 5164, midTris: 2, wgslKB: 46, farColours: 2 },
  'alien-glass': { nearTris: 2718, midTris: 2, wgslKB: 49.2, farColours: 2 },
  'alien-bulb-mossy': { nearTris: 3158, midTris: 2, wgslKB: 46, farColours: 2 },
  'component-tall-skirt-more-stalks-more-big-pearls-more-small-pearls': { nearTris: 2940, midTris: 2, wgslKB: 45.7, farColours: 1 },
};


// THE TREE CAPS: triangles a level may have, by kind class. A kind with many instances (a carpet or forest member, a coral bundle kind) and a single-placed hero tree get different ceilings; a coarse level stands between the mid level and the impostor, which takes over below impPx (the bound's size on screen). Applied at the source: coral bundles in bundle-worker.js (capParts -> simplify.js capTris, error-bounded folds until the level is under its cap); the gate holds every tree kind to it.
export const TREE_CAPS = {
  instanced: { full: 50000, mid: 10000, coarse: 2000, impPx: 150 },
  hero:      { full: 150000, mid: 20000, coarse: 4000, impPx: 120 },
};
// THE FRAME BUDGET: triangles drawn a frame the LOD service holds by pulling switch distances in (lod-service.js budgetTriangles, the screen-size bias):
export const FRAME_TRIANGLES = { desktop: TIERS.medium.tris, phone: TIERS.small.tris };   /* derived from the one tier table (was 10e6 and 3e6; the desktop figure is only read for ?tribudget=1 on a big card) */
// Tree kinds still over TREE_CAPS.instanced AFTER the cap: their tubes' UV seams are borders simplify.js holds, so the fold floors there; the gate fails a kind that gets heavier than its line here, or a kind not listed that is over the caps. To fix: weld seams by position for the topology test in simplify.js, then delete the line.
export const TREE_KNOWN_OVER = {
  'preset:ivory fan tree': { full: 56671, mid: 11430 },
};
