// tier-table.js: THE ONE TABLE OF EVERY TIER'S BUDGET. Pure data and two readers, no imports: Before it the same numbers lived in four places that disagreed (device-budget tiers, frame-budget FRAME.tiers and frameM, budgets.js FRAME_TRIANGLES, and `small ? 450: 1800` style fallbacks in whole-woods.js, carpet-budget.js, treefield.js, recipe-members.js). A tier is a fact of the card (device-budget.js picks it once, stores it); what each tier may spend is only here. tris the LOD service's triangle budget a frame (0: off) carpetCapM the carpets' cap (M triangles) ring the grass ring viewRows the LOD-service rows the carpets in view may hold (view-woods.js; the service's own capacity caps it) wholeMB whole woods on meshlets, memory variants tree variants in a whole wood memMB the page's memory ceiling (the guard refuses loads past it) residentMB the memory a settled page should hold frameM the one frame budget, M triangles a settled frame (frame-budget.js) ml the meshlet error in pixels the frame budget may move within [low, high] minBias the LOD service's floor deep the carpet ring may come in while the frame is over shadowSize, bakeScale the sun's shadow map and the bake sizes crownTris, memberTris the card-free crown and the still member copy, front triangles a variant (whole woods)
export const TIERS = {
  small: { tris: 3e6, viewRows: 80000, carpetCapM: 1.5, ring: 'laptop', wholeMB: 450, variants: 1, memMB: 3000, shadowSize: 2048, bakeScale: 0.5, frameM: 8, residentMB: 1500, ml: [2, 3], minBias: 0.45, deep: true, crownTris: 45000, memberTris: 140000 },
  medium: { tris: 6e6, viewRows: 160000, carpetCapM: 2.0, ring: 'desktop', wholeMB: 900, variants: 2, memMB: 6000, shadowSize: 4096, bakeScale: 1, frameM: 16, residentMB: 3500, ml: [1, 2.5], minBias: 0.5, deep: true, crownTris: 90000, memberTris: 280000 },
  large: { tris: 0, viewRows: 240000, carpetCapM: 2.5, ring: 'desktop', wholeMB: 1800, variants: 2, memMB: 12000, shadowSize: 4096, bakeScale: 1, frameM: 32, residentMB: 8000, ml: [1, 2], minBias: 0.6, deep: false, crownTris: 90000, memberTris: 280000 },
};
/*
 * A BIG UNIFIED MEMORY on Standard or
 * High has a target and a line instead of shares of the memory read. targetMB: the settled page aims here (residentMB); past it the one frame budget, and the carpets' cap with it, start thinning
 * (frame-budget.js memScale). lineMB: the hard line (memMB: the mem guard's line and room()), never passed. Inside the line the whole woods get wholeMB: Sea - Island held 6.7 to 7.1 GB with its woods
 * full at 3,686 MB and 38 kinds sent back to cards (about 62 MB a crown, so about 6.1 GB wanted); 7 GB leaves a margin for Hill_Tree's crowns and 5 GB under the line for the rest (3.4 GB there).
 * Light (small) keeps its own table and the S3 1.5 GB target.
 */
export const UNIFIED_BIG = { fromMB: 16384, targetMB: 8192, lineMB: 12288, wholeMB: 7168 };
export const TIER_ORDER = ['small', 'medium', 'large'];
/** the tier name of a published device budget (globalThis.__deviceBudget): its own tier, else small when it only says small (a test's { small: true }), else large */
export const tierName = (B) => (B?.tier in TIERS ? B.tier : B?.small ? 'small' : 'large');
/** one figure for the page's tier: the published budget's own value first (the card's memory read, a live step), else this table's. tierValue('wholeMB') */
export const tierValue = (key, B = globalThis.__deviceBudget) => B?.[key] ?? TIERS[tierName(B)][key];
