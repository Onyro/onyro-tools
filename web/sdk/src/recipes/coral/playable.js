// playable.js: which Library items open in the playground. The list is coral/index.js CORAL_ELEMENTS' keys; an element made by Save as new element carries `playground.from` and plays too.
export const PLAYABLE = new Set(['component-fluted-anemone', 'component-disc-anemone', 'component-hybrid-tree-tideglass', 'component-coral-tree-bundle', 'component-hybrid-tree-weeping-tendril-willow', 'component-hybrid-tree-coral-tipped-spire', 'component-hybrid-tree-beaded-fan', 'component-hybrid-tree-frilled-candelabra', 'component-hybrid-tree-cilia-cloud', 'component-hybrid-tree-bulb-lantern', 'component-reef-maker', 'component-coral-studio', 'component-filament-cup', 'component-coral-bloom', 'component-alien-siphon-colony', 'component-alien-frilled-column', 'component-alien-anemone-flower', 'component-alien-petal-fungus', 'component-alien-wave-spire', 'component-anemone-real', 'component-anemone-alien', 'component-glass-stone', 'component-pearl-grass', 'component-moss-cushion', 'component-living-bull-kelp', 'component-living-bladder-wrack', 'component-living-sea-lettuce', 'component-living-posidonia', 'component-living-sea-whip', 'component-living-sea-pen', 'component-living-barrel-sponge', 'component-living-vase-sponge', 'component-living-feather-star', 'component-living-feather-duster', 'component-living-sea-squirts', 'component-living-carnation-coral', 'component-living-sargasso-gold', 'component-living-ember-chalice', 'component-living-orchid-tide', 'component-living-violet-oracle']);
/** true when the item opens in the playground (library.html?play=<id>) */
export const canPlay = (a) => !!a && (PLAYABLE.has(a.id) || (!!a.playground?.from && PLAYABLE.has(a.playground.from)));
/** the playground's address for an item, from any page */
export const playUrl = (id, preset) => '/play.html?play=' + encodeURIComponent(id) + (preset ? '&preset=' + encodeURIComponent(preset) : '');

/*
 * EVERY RECIPE PRESET opens on its family's stage with its knobs filled in. One generic rule: a preset's family is its parentId when that item has a stage, else the stage its recipe key names.
 * A family with no stage gets no button ("No playground yet") and the audit lists it as a stage to build. Data only; the Carpet maker is a Library tool, not a ?play= stage.
 */
export const CAVE_ID = /^cave-system$/, CLOUD_ID = /^(cloud-cumulus|clouds-[a-z]+)$/, MAKER_ID = 'maker-carpet';
export const MAKER_HREF = '/build.html?maker=carpet&autosave=0&life=0&phys=0&nogen=1&fresh=1';
/** recipe key (asset.json preset.recipe) -> the family item whose stage plays it */
/* the Buildings stage (web/library-play-buildings.js) plays every building style and type preset and the elements saved from it */
export const BUILDING_ID = 'family-building';
export const GROTTO_ID = 'family-glow-grotto';
/* the strands stage (web/library-play-strands.js) plays the family and every strands- preset */
export const STRANDS_ID = 'family-strands';
export const isStrands = (a) => !!a && (a.id === STRANDS_ID || /^strands-/.test(String(a.id)) || a.playground?.from === STRANDS_ID);
export const isGrotto = (a) => !!a && (a.id === GROTTO_ID || /^grotto-/.test(String(a.id)) || a.playground?.from === GROTTO_ID);
export const BLOSSOM_ID = 'family-blossom-river';
export const isBlossom = (a) => !!a && (a.id === BLOSSOM_ID || /^blossom-/.test(String(a.id)) || a.playground?.from === BLOSSOM_ID);
export const RECIPE_STAGE = { 'cloud-layer': 'cloud-cumulus', carpet: MAKER_ID, 'carpet-layers': MAKER_ID, building: BUILDING_ID };
/** index-only fallback (no asset.json loaded): the id names the family */
const ID_STAGE = [[/^clouds-/, 'cloud-cumulus'], [/^(forest|carpet)-/, MAKER_ID]];
const hasStage = (id) => !!id && (PLAYABLE.has(id) || CAVE_ID.test(id) || CLOUD_ID.test(id) || id === MAKER_ID || id === BUILDING_ID);
const isPreset = (a) => a?.category === 'recipe-preset' || a?.kind === 'recipe-preset';
/* the villas (every villa family and its presets), the settlements and the districts (towns) open on the Buildings stage too */
export const isBuildingItem = (a) => { const id = String(a?.id ?? ''), p = String(a?.parentId ?? a?.playground?.from ?? ''); return /^family-villa(-|$)/.test(id) || /^family-villa(-|$)/.test(p) || /^(family-settlement|family-town)$/.test(id) || /^settlement-/.test(id) || (/^district-/.test(id) && a?.category === 'arrangement') || /^(villa(-[a-z]+)?|settlement|town)$/.test(String(a?.preset?.recipe ?? '')); };   /* the last: an element saved from a villa, a settlement or a district */
/** the family id whose stage plays this recipe preset, or null */
export const familyOf = (a) => { if (!isPreset(a)) return null; if (hasStage(a.parentId)) return a.parentId; if (isBuildingItem(a)) return BUILDING_ID; const r = RECIPE_STAGE[a.preset?.recipe]; if (r) return r; for (const [rx, f] of ID_STAGE) if (rx.test(a.id)) return f; return null; };
/*
 * "anything that is procedural that can be placed on a ground or slope (not sure about environments
 * sun, atmosphere etc yet)"). playScope says whether an item is in that set; an in-scope item with no special stage opens on THE GENERAL STAGE (web/library-play-general.js). Works on an index row or a full asset.
 */
const OUT_WORDS = { model: 'a generated model, not procedural', look: 'a look, material or shader: it dresses other things', sky: 'sky, light or atmosphere ', water: 'water: it belongs to the land ',
  environment: 'a whole environment or land feature ', tool: 'a tool, brush, engine or layout rule, not an element' };
export function playScope(a) {
  if (!a?.id) return 'tool'; const id = String(a.id), c = a.category ?? '', k = a.kind ?? '', r = a.preset?.recipe ?? '';
  if (k === 'mesh') return 'model';
  if (k === 'texture' || /^(shader|material|palette|lens|ground-material)$/.test(c) || k === 'lens' || /^surface-/.test(id) || r === 'surface-materials') return 'look';
  if (c === 'sky' || c === 'backdrop' || CLOUD_ID.test(id) || /^(sky|light|weather|cloud|clouds|backdrop)-/.test(id) || /^(sky|light|weather)-system$/.test(id) || /^(sky-system|light-system|weather-system|cloud-layer|cloud-bank|horizon|atmosphere)$/.test(r) || /^preset-horizon-/.test(id)) return 'sky';
  if (c === 'water' || c === 'lake-shape' || /^(lake|shore|coast|sea|river|stream|pond)-/.test(id) || /^(preset-water|preset-stream|preset-river|family-water|family-stream|family-coast|family-shore)/.test(id) || /^(water|river|sea|lake-land|river-land|fall-land|coast)$/.test(r)) return 'water';
  if (c === 'landscape' || c === 'reference-scene' || CAVE_ID.test(id) || /^(land|island|scene|valley|alien-moor)-/.test(id) || /^(one-land|islands)$/.test(r) || /^family-(greek-islands|valley-mist|graph-land|ridge-layers|hydraulic-erosion|grooved-cliff|dirt-road|fieldsystem|country-road|ground-cover|land-.*)$/.test(id)) return 'environment';
  if (/^(reference-doc|engine|brush)$/.test(c) || (c === 'arrangement' && !r && !/^district-/.test(id)) || /^(engine|brush|doc)-/.test(id)) return 'tool';
  return 'in';
}
/** why an item is out of scope, in plain words */
export const outReason = (a) => OUT_WORDS[playScope(a)] ?? null;
/* the stage an item opens on: */
export function stageOf(a) {
  if (!a) return null; if (a.playground?.client === 'membrane') return 'membrane';   /* the membrane's three levels (web/library-play-membrane.js) */
  if (canPlay(a)) return 'coral'; if (isGrotto(a)) return 'grotto'; if (isStrands(a)) return 'strands'; if (isBlossom(a)) return 'blossom';
  if (a.id === BUILDING_ID || a.playground?.from === BUILDING_ID || isBuildingItem(a)) return 'buildings'; if (CAVE_ID.test(a.id) || a.playground?.from === 'cave-system') return 'cave'; if (CLOUD_ID.test(a.id)) return 'clouds';
  const f = familyOf(a); if (f) return f === MAKER_ID ? 'maker' : f === BUILDING_ID ? 'buildings' : f === 'cloud-cumulus' ? 'clouds' : CAVE_ID.test(f) ? 'cave' : 'coral';
  return playScope(a) === 'in' && !notYet(a) ? 'general' : null;
}
/** in scope, but no stage makes them as one element yet (they keep their Library card): carpet members (alien members, the living anemone, hummocks, the diffgrowth shapes) and climbers (they need a wall) */
export const notYet = (a) => { const id = String(a?.id ?? ''); if (PLAYABLE.has(id)) return null;   /* a playable element (the alien sheets are component-alien-*) has its stage */
  if (/^diffgrowth-|^family-diffgrowth$|^component-(alien-|living-anemone|hummock-bed|twig-litter|leaf-litter)/.test(id) || a?.member) return 'a carpet member: it grows as part of a carpet, not as one element on a stage yet';
  if (/^botany-climber-/.test(id)) return 'a climber grows on a wall: the stage has no wall yet';
  if (/^family-(livestock|ambient)$/.test(id)) return 'herds and birds are laid by a scene round its fields: no stage maker for one herd yet'; return null; };
/* true when the item plays: itself, a derived element, a recipe preset of a family with a stage, or any in-scope item on the general stage */
export const canPlayAny = (a) => !!stageOf(a);   /* the Buildings stage is in stageOf */
/** where a recipe preset opens: its family's stage with the preset's knobs as the start (&from= keeps the lineage for Save) */
export const presetUrl = (a) => {
  const f = familyOf(a); if (!f) return playUrl(a?.id);
  if (f === MAKER_ID) return MAKER_HREF + '&from=' + encodeURIComponent(a.id);
  const p = f === 'cloud-cumulus' ? (a.preset?.params?.preset ?? String(a.id).replace(/^clouds-/, '')) : a.id;
  return playUrl(f, p) + '&from=' + encodeURIComponent(a.id);
};

/*
 * a Recipes tile that comes only from the catalogue (web/recipes/catalog.json, kind "recipe") has no Library index row, so the click had nothing to read
 * the stage from and, when the app server was slow, fell to the old card. The catalogue row itself says what it is: this makes a routing stand-in from it, so one click always reaches its playground.
 */
const CATALOG_CATEGORY = { 'coral-element': 'component', 'grotto-element': 'foliage-clump' };
export const catalogAsset = (ci) => { if (!ci?.id) return null; const category = CATALOG_CATEGORY[ci.recipe] ?? 'recipe-preset';
  return { id: ci.id, name: ci.name, tags: ci.tags, category, kind: category === 'recipe-preset' ? 'recipe-preset' : category === 'component' ? 'component' : 'recipe', preset: { recipe: ci.recipe }, ...(ci.recipe === 'coral-element' ? { playground: { from: 'component-coral-tree-bundle' } } : {}) }; };
/** the category the item's own file lives under, from its catalogue row (so the file is asked for at once, not after a slow index) */
export const catalogCategory = (ci) => CATALOG_CATEGORY[ci?.recipe] ?? 'recipe-preset';
