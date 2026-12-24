// Architecture's material slots. A part of a building that is one material, not a facade with windows (a cornice, a pinnacle, a dome, a drum, a lantern, a whitewashed chapel), is written with wall kind 7 (KIND.mat, sdk/src/city/mesh.js) and one of these slots as its style; the facade shader (sdk/src/city/facade.js) draws the slot with the Library material of its role (sdk/src/shading/arch-surface.js), so improving the Library's material improves every building that uses it. Pure data: the city worker imports it with the grammar. Slots stay below 8 (the facade reads a style above 7 as a palette slot). slot role Library material what it is marble stone:marble white-marble aged white marble: veins, a soft sheen, grime in the joints marbleDark stone:marble white-marble, tinted the dark green-black band of Siena's Duomo lime plaster:white whitewash-plaster Cycladic lime-wash: lumpy, an uneven white renewed at different times copper metal:copper copper-verdigris copper sheet gone brown (patina low) verdigris metal:copper copper-verdigris the same copper gone green, with runs where the rain keeps it clean slate roof:slate slate-roof slate: purple and green greys, a fine cleft, pale lichen limeRed plaster:coloured whitewash-plaster lime paint, a weathered red (a Cycladic dome or door) limeBlue plaster:coloured whitewash-plaster lime paint, a weathered blue
export const ARCH = { marble: 0, marbleDark: 1, lime: 2, copper: 3, verdigris: 4, slate: 5, limeRed: 6, limeBlue: 7 };
export const ARCH_ROLES = { marble: 'stone:marble', marbleDark: 'stone:marble', lime: 'plaster:white', copper: 'metal:copper', verdigris: 'metal:copper', slate: 'roof:slate', limeRed: 'plaster:coloured', limeBlue: 'plaster:coloured' };
/*
 * the roof styles of the facade (sdk/src/city/facade.js) that draw with these materials: 2 slate, 10 copper, 11 verdigris, 12 painted red, 13 painted blue, 14 kawara, 15 stone slate, 16 coppi.
 * Three are roofs only, with no wall slot:
 * kawara       roof:kawara         kawara-roof        grey smoked kawara (ibushi): pan and roll tiles, a silver sheen, round end tiles at the eave, a stacked ridge
 * stoneSlate   roof:stone-slate    stone-slate-roof   Pennine stone slates: brown-grey sandstone flags in courses that diminish from the eave to the ridge, lichen and moss
 * coppi        roof:coppi          coppi-roof         Tuscan coppi: half-round terracotta, a cap over the joint of each two pans, mottled orange to burnt brown to lichen grey, lime mortar
 * at the ridge and the eave (a variation of terracotta-roof-tiles and of the kawara's rows, after Athenaion by Leon Lin, MIT; knobs: arch-fit.js)
 * All read the slope from fuv when the mesh writes it: fuv = (rise in metres from eave to ridge, 1 + t), t 0 at the eave and 1 at the ridge. fuv.y 0 (not written): even courses,
 * no eave tiles, no ridge band.
 */
export const ARCH_ROOFS = { slate: 2, copper: 10, verdigris: 11, limeRed: 12, limeBlue: 13, kawara: 14, stoneSlate: 15, coppi: 16 };
export const ARCH_ROOF_ROLES = { kawara: 'roof:kawara', stoneSlate: 'roof:stone-slate', coppi: 'roof:coppi' };
/*
 * stones by role with no facade slot: the masonry kit and any recipe ask for them by role (roleSurface); a fit's knobs reach them through roleSurface's reshape (arch-fit.js)
 * travertine   stone:travertine    travertine         Tuscan and Roman travertine: cream to honey, banded, pitted with holes along its beds, darker rain streaks, black lichen dots
 * (a variation of rock-limestone, after Athenaion's pitted travertine by Leon Lin, MIT)
 */
export const ARCH_STONE_ROLES = { travertine: 'stone:travertine' };
