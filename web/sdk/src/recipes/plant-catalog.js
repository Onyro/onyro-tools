// plant-catalog.js: THE PLANTS SECTION'S CATALOGUE. Pure data: the playground's gallery, the Library and the node checks read the same answers. Every land plant the app can place lands in exactly ONE type, ONE place, ONE season and ONE height. A species is filed by name in the tables below; The corals, anemones and other seabed lives are the Reef's (living-makers), not here. TYPES, PLACES, SEASONS, HEIGHTS the gallery's tabs and chips, in plain words, in order; one name per meaning: a place is the Library's own tag where there is one (web/library-tags.js canonTag: tropical and rainforest are jungle), each type says the Library kind it is (web/library-kinds.js: tree, plant, flower) isPlantRow(row) does this Add row belong here classify(row, params) -> entry { id, name, family, recipe, species, type, place, season, height, sizeM, kind (its type in words), form, thumb, words, by: 'table' | 'words' } buildCatalog(rows, paramsOf), searchCatalog, filterCatalog, countsOf, similar(entries, entry, n) as building-catalog.js, over section-catalog.js
import { wordsOf, searchEntries, filterEntries, countsBy, distinctBy } from './section-catalog.js';

export const TYPES = [
  { id: 'trees', name: 'Trees', one: 'Tree', kind: 'tree', words: ['tree', 'trees', 'broadleaf'] },
  { id: 'conifers', name: 'Conifers', one: 'Conifer', kind: 'tree', words: ['conifer', 'conifers', 'pine', 'fir', 'tree'] },
  { id: 'palms', name: 'Palms', one: 'Palm', kind: 'tree', words: ['palm', 'palms'] },
  { id: 'shrubs', name: 'Shrubs and hedges', tab: 'Shrubs', one: 'Shrub', kind: 'plant', words: ['shrub', 'shrubs', 'bush', 'hedge', 'hedges', 'topiary'] },
  { id: 'climbers', name: 'Climbers', one: 'Climber', kind: 'plant', words: ['climber', 'climbers', 'vine', 'vines', 'creeper'] },
  { id: 'flowers', name: 'Flowers', one: 'Flower', kind: 'flower', words: ['flower', 'flowers', 'bloom', 'wildflower'] },
  { id: 'grasses', name: 'Grasses and crops', tab: 'Grasses', one: 'Grass', kind: 'plant', words: ['grass', 'grasses', 'crop', 'crops', 'cereal'] },
  { id: 'ferns', name: 'Ferns and mosses', tab: 'Ferns', one: 'Fern or moss', kind: 'plant', words: ['fern', 'ferns', 'moss', 'mosses', 'mushroom', 'fungus', 'lichen'] },
  { id: 'understorey', name: 'Under the canopy', tab: 'Undergrowth', one: 'Under the canopy', kind: 'plant', words: ['under canopy', 'undergrowth', 'forest floor', 'big leaves', 'litter'] },
  { id: 'water', name: 'Water plants', tab: 'Water', one: 'Water plant', kind: 'plant', words: ['water plant', 'pond', 'aquatic', 'reeds'] },
];
export const PLACES = [
  { id: 'english', name: 'English countryside', words: ['english', 'england', 'countryside', 'hedgerow'] },
  { id: 'mediterranean', name: 'Greece and the Mediterranean', words: ['greek', 'greece', 'mediterranean', 'aegean'] },
  { id: 'northern', name: 'Mountain and moor', words: ['mountain', 'moor', 'highland', 'alpine', 'nordic'] },
  { id: 'jungle', name: 'Jungle', words: ['jungle', 'rainforest', 'tropical'] },
  { id: 'garden', name: 'Garden and town', words: ['garden', 'street', 'park', 'pot', 'town'] },
  { id: 'farmland', name: 'Fields and farms', words: ['field', 'farm', 'arable', 'harvest'] },
  { id: 'worlds', name: 'Dream worlds', words: ['onyro', 'blossom river', 'glow grotto', 'dream'] },
];
export const SEASONS = [
  { id: 'spring', name: 'Spring', words: ['spring'] }, { id: 'summer', name: 'Summer', words: ['summer'] }, { id: 'autumn', name: 'Autumn', words: ['autumn', 'fall'] }, { id: 'winter', name: 'Winter', words: ['winter', 'bare'] },
  { id: 'all', name: 'All year', words: ['evergreen'] },
];
export const HEIGHTS = [
  { id: 'ground', name: 'Under the ankle', max: 0.3, words: ['ground cover', 'low'] }, { id: 'knee', name: 'To the waist', max: 1, words: ['short'] }, { id: 'head', name: 'To head height', max: 2.2, words: ['tall'] },
  { id: 'small', name: 'Small tree', max: 8, words: ['small tree'] }, { id: 'tall', name: 'Tree', max: 25, words: ['tall tree'] }, { id: 'giant', name: 'Giant', max: Infinity, words: ['giant', 'huge'] },
];
const FACETS = ['type', 'place', 'season', 'height'];
const list = (s) => s.trim().split(/\s+/);
/** species -> type */
const TYPE_OF = {
  trees: list(`field-tree alder hazel plane oak birch willow maple lemon bitter-orange loquat eucalyptus jacaranda cherry yoshino-cherry weeping-cherry serviceberry linden ash beech hawthorn olive sweet-chestnut elder kapok dipterocarp rainforest-hardwood cecropia strangler-fig cacao
    banyan brazil-nut tualang mahogany teak rubber-tree balsa african-tulip-tree copaia breadfruit durian mango samauma tonka tree-pair ivy-tree`),
  conifers: list('scots-pine cypress stone-pine aleppo-pine spruce yew greek-fir'),
  palms: list('coconut-palm oil-palm understory-fan-palm stilt-palm rattan date-palm fan-palm acai-palm buriti-palm inaja-palm spiny-palm pandanus cycad'),
  shrubs: list(`box hedge lentisk thyme oleander prickly-pear holly strawberry-tree gorse myrtle kermes-oak blackthorn dog-rose blackberry cistus greek-sage spiny-burnet rose-shrub bramble topiary-ball topiary-cone topiary-column topiary-tiers heather hydrangea piper psychotria`),
  climbers: list('honeysuckle climbing-philodendron liana jade-vine passionflower hoya rose-spray clematis clematis-cluster wisteria-hanging bougainvillea bougainvillea-mass flowering-ivy ivy creeper root-curtain'),
  flowers: list(`poppy rose tulip daisy sunflower lavender foxglove allium queen-annes-lace cow-parsley buttercup clover clover-white forget-me-not bluebell cornflower chicory cosmos peony geranium orchid gerbera lily muscari lupin radiosa allium-pompom
    allium-drumstick eremurus delphinium echinacea yarrow knautia mullein woodland-sage blazing-star masterwort russian-sage verbena primrose wood-anemone wild-garlic red-campion meadowsweet teasel spear-thistle dandelion nettle yellow-rattle gentian
    pearl-bloom lumen veil basil arrangement`),
  grasses: list('pampas feather-grass meadow-grass yorkshire-fog oilseed-rape tuft tuft-clump bamboo'),
  ferns: list('sword-fern jungle-fern tree-fern birds-nest-fern staghorn-fern basket-fern spikemoss slime-mold veiled-stinkhorn moss-hang bubble-moss'),
  understorey: list(`banana heliconia monstera elephant-ear bromeliad plank-buttress-roots rotting-log calathea torch-ginger pitcher-plant termite-mound anthurium forest-begonia spiral-ginger rafflesia dieffenbachia caladium seedling-bank twig-litter bark-litter
    fallen-wood leaf-litter-broad leaf-litter-oak leaf-litter-maple petal-litter leaf-litter-palm leaf-litter-tropical leaf-litter-forest rhipsalis air-plant epiphyte-limb-kit`),
  water: list('reeds'),
};
const TYPE_BY = new Map(Object.entries(TYPE_OF).flatMap(([t, l]) => l.map((s) => [s, t])));
/* what they are; their stones, corals, crystals and creatures are not plants */
const WORLD_OF = {
  trees: list('blossom-tree-component scatter-trees-component pink-tree lilac-tree far-tree umbrella-tree gold-tree crimson-tree white-willow mint-tree magenta-tree periwinkle-tree scatter-trees glow-trees glow-small'),
  shrubs: list('land-shrubs frost-shrubs feather-bushes sage-cushions olive-fronds'), climbers: list('boulder-vines rim-vines vine-leaves ceiling-roots'),
  flowers: list(`pom-pom succulents succulent-rosettes meadow meadow-2 pin-flowers pin-edge pin-field heather-field thrift daisy-caps lavender pink-sprigs pink-puffs gen-pins gen-daisy bluebells starflowers giant-bloom glass-bloom2 glass-bloom3 glass-bloom4 glass-tulip
    wall-bells violet-rosettes heather rim-flowers rim-bells gen-bells gen-rosette`),
  grasses: list('grass sedge bank-fringe iri-grass rim-grass rim-plumes gold-plumes gen-plume feather-fans'),
  ferns: list('ferns fronds fiddleheads rim-ferns rim-fiddles moss moss-cushions lichen-cups lichen-flakes hanging-moss cladonia toadstools ghost-caps puffballs shelf-fungi rock-mushrooms gen-toadstool gen-shelf'),
  understorey: list('canopy berries gen-sprig plants-component'), water: list('lily-pads reeds kelp'),
};
const WORLD_BY = new Map(Object.entries(WORLD_OF).flatMap(([t, l]) => l.map((s) => [s, t])));
/** species -> place; the rest is read from its own tags (jungle first), then its type */
const PLACE_OF = {
  english: list(`field-tree alder hazel oak birch willow maple linden ash beech hawthorn sweet-chestnut elder holly yew hedge blackthorn dog-rose blackberry honeysuckle poppy daisy foxglove cow-parsley queen-annes-lace buttercup clover clover-white forget-me-not bluebell cornflower chicory
    primrose wood-anemone wild-garlic red-campion meadowsweet teasel spear-thistle dandelion nettle yellow-rattle yorkshire-fog meadow-grass knautia yarrow leaf-litter-oak leaf-litter-maple leaf-litter-forest tree-pair ivy-tree creeper bracken bramble`),
  mediterranean: list('olive cypress stone-pine aleppo-pine lemon bitter-orange loquat greek-fir strawberry-tree myrtle kermes-oak cistus greek-sage spiny-burnet lentisk thyme oleander prickly-pear bougainvillea bougainvillea-mass lavender feather-grass fan-palm date-palm'),
  northern: list('scots-pine spruce gorse heather gentian grass-moor grass-moor-autumn grass-tufted-hair grass-tufted-hair-autumn'),
  farmland: list('oilseed-rape sunflower'),
  garden: list(`box plane cherry yoshino-cherry weeping-cherry jacaranda serviceberry eucalyptus rose tulip allium cosmos peony geranium orchid gerbera lily muscari lupin radiosa allium-pompom allium-drumstick eremurus delphinium echinacea mullein woodland-sage blazing-star masterwort russian-sage verbena pampas
    hydrangea clematis clematis-cluster rose-shrub rose-spray wisteria-hanging flowering-ivy ivy basil arrangement`),
  worlds: list('pearl-bloom lumen veil'), jungle: list('bamboo'),
};
const PLACE_BY = new Map(Object.entries(PLACE_OF).flatMap(([t, l]) => l.map((s) => [s, t])));
const CROP = /^grass-(wheat|barley|oats|stubble|timothy|cocksfoot)/;
const SPRING = new Set(list('tulip bluebell forget-me-not muscari primrose wood-anemone wild-garlic cherry yoshino-cherry weeping-cherry petal-litter serviceberry blackthorn hawthorn cow-parsley buttercup dandelion wisteria-hanging peony oilseed-rape gentian jacaranda')), AUTUMN = new Set(list('leaf-litter-oak leaf-litter-maple leaf-litter-forest pampas'));
const EVERGREEN = new Set(list(`olive lemon bitter-orange loquat eucalyptus box holly lentisk thyme oleander prickly-pear strawberry-tree myrtle kermes-oak gorse cistus greek-sage spiny-burnet topiary-ball topiary-cone topiary-column topiary-tiers ivy flowering-ivy ivy-tree bamboo tuft tuft-clump moss-hang bubble-moss orchid basil`));
const byId = (l, id) => l.find((x) => x.id === id);
export const typeName = (id) => byId(TYPES, id)?.name ?? id, placeName = (id) => byId(PLACES, id)?.name ?? id, seasonName = (id) => byId(SEASONS, id)?.name ?? id, heightName = (id) => byId(HEIGHTS, id)?.name ?? id;

/* the plant's own name in our code: */
export const speciesOf = (row, P = {}) => speciesIn(row, P);
function speciesIn(row, P = {}) {
  const r = row.recipe ?? '', id = String(row.id);
  if (r === 'botany-tree') return P.species ?? [...TYPE_BY.keys()].filter((k) => id.includes(k)).sort((a, b) => id.lastIndexOf(b) - id.lastIndexOf(a) || b.length - a.length)[0] ?? id.replace(/^botany-tree-/, '');   /* an old save without its knobs: the last species its id names */
  if (r === 'botany-flower') return ['tree-pair', 'ivy-tree', 'hedge', 'bramble', 'arrangement'].includes(row.kind) ? row.kind : P.flower ?? id.replace(/^botany-(flower|pot|climber|hanging)-/, '');
  if (r === 'gap-fern') return P.kind ?? id.replace(/^preset-gap-fern-/, '');
  if (row.family === 'grotto' || row.family === 'blossom') return id.replace(/^(grotto|blossom)-/, '').replace(/-still$/, '').replace(/-v\d+$/, '').replace(/^far-tree-\d+/, 'far-tree');
  if (r === 'gap-tendrils') return /reeds/.test(id) ? 'reeds' : null;
  if (r === 'grass') return 'tuft';
  return r.replace(/^(gap|component)-/, '');
}
const OURS = new Set(['botany-tree', 'botany-flower', 'gap-fern', 'gap-tuft', 'gap-moss-hang', 'gap-bubble-moss', 'gap-tendrils', 'component-tuft', 'component-tuft-clump', 'component-creeper', 'component-bougainvillea-mass']);
/** a whole meadow or a whole jungle is a carpet, not a plant: the Carpet maker's */
const NOT_ONE = new Set(['meadow-field', 'jungle']);
export function isPlantRow(row) {
  if (!row) return false; const id = String(row.id);
  if (row.family === 'grotto' || row.family === 'blossom') return WORLD_BY.has(speciesOf(row));
  if (row.recipe === 'gap-tendrils') return /reeds/.test(id);
  if (row.recipe === 'grass') return row.family === 'organic';
  if (NOT_ONE.has(row.kind)) return false;
  return OURS.has(row.recipe);
}
const heightOf = (h) => HEIGHTS.find((x) => h < x.max).id;
/** the words that say how a preset of a species differs (old, young, storm-bent ...), read off its id: 'botany-tree-oak-ancient' -> 'ancient' */
const FORMS = [['ancient', 'Ancient'], ['veteran', 'Veteran'], ['old', 'Old'], ['young', 'Young'], ['storm', 'After the storm'], ['windswept', 'Windswept'], ['autumn', 'Autumn'], ['ripe', 'Ripe'], ['seeding', 'Seeding'], ['flowering', 'In flower'], ['still', 'Still']];
/* Add calls every botany-tree a tree: here a shrub, a herb or a fern goes by its own name */
export const plantName = (n, type) => { let s = String(n); if (type !== 'trees' && type !== 'conifers' && !/strawberry tree$/i.test(s)) s = s.replace(/ tree$/i, ''); const m = /^In flower (.+)$/i.exec(s); if (m) s = m[1] + ' in flower'; return cap(s); };
/** the Library kind (web/library-kinds.js KINDS) this row should have, or null when it is not ours: 'tree' only for trees, conifers and palms (leaf litter, thyme and bramble are filed as trees there today) */
export function libraryKindOf(row, params = {}) { return isPlantRow(row) ? byId(TYPES, classify(row, params).type).kind : null; }
export function classify(row, params = {}) {
  const P = params ?? {}, id = String(row.id), sp = speciesOf(row, P), world = row.family === 'grotto' || row.family === 'blossom', tags = (row.tags ?? []).map((t) => String(t).toLowerCase()), text = [id.replace(/-/g, ' '), row.name, ...tags].join(' ').toLowerCase();
  let by = 'table', type = world ? WORLD_BY.get(sp) : TYPE_BY.get(sp) ?? (row.recipe === 'gap-fern' ? 'ferns' : /^grass-/.test(sp ?? '') ? 'grasses' : null);
  if (!type) { by = 'words'; type = /\bpalm\b/.test(text) ? 'palms' : /conifer|\bpine\b|\bfir\b/.test(text) ? 'conifers' : /\b(climber|vine|ivy)\b/.test(text) ? 'climbers' : /\b(fern|moss|fung|mushroom)/.test(text) ? 'ferns' : /\b(shrub|bush|hedge)\b/.test(text) ? 'shrubs' : /\bgrass\b|cereal|crop/.test(text) ? 'grasses' : row.recipe === 'botany-tree' ? 'trees' : 'flowers'; }
  if (row.kind === 'climber') type = 'climbers';
  const place = world ? 'worlds' : CROP.test(sp ?? '') ? 'farmland' : PLACE_BY.get(sp) ?? (/\b(jungle|rainforest|tropical)\b/.test(text) ? 'jungle' : /\bgreek|mediterranean\b/.test(text) ? 'mediterranean' : /\benglish|countryside\b/.test(text) ? 'english' : /\bmoor|mountain|alpine\b/.test(text) ? 'northern' : type === 'ferns' ? 'english' : 'garden');
  const season = /\bautumn|\bripe\b|stubble|harvest/.test(id.replace(/-/g, ' ')) || AUTUMN.has(sp) || (+P.autumn >= 0.75) || (P.turn > 0.5) ? 'autumn' : world || place === 'jungle' || type === 'conifers' || type === 'palms' || EVERGREEN.has(sp) || type === 'ferns' ? 'all' : SPRING.has(sp) ? 'spring' : 'summer';
  const h = world && ['1/0.6', '8/4'].includes(row.h + '/' + row.r) ? null : +(+row.h || 0).toFixed(2), height = h == null ? null : heightOf(h),   /* no height is said rather than a wrong one */
    T = byId(TYPES, type), pl = byId(PLACES, place), form = FORMS.find(([w]) => new RegExp('(^|-)' + w + '(-|$)').test(id))?.[1] ?? null;
  const w = new Set([row.name, sp, T.name, pl.name, form, seasonName(season), ...tags, ...T.words, ...pl.words, ...(byId(SEASONS, season)?.words ?? []), ...(byId(HEIGHTS, height)?.words ?? [])].filter(Boolean).flatMap((x) => wordsOf(String(x).replace(/-/g, ' '))));
  return { id, name: plantName(row.name ?? id, type), family: row.family, recipe: row.recipe, species: sp, type, place, season, height, sizeM: h == null ? null : [+(2 * (+row.r || 0)).toFixed(2), h], kind: form ? `${T.one}, ${form.toLowerCase()}` : T.one, form, thumb: row.thumb ?? null, words: [...w].sort(), by };
}
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s), plain = (s) => cap(String(s ?? '').replace(/-/g, ' '));
/** two cards never share a name: what a preset is (Ancient, Young), else its place, its size, its own last words */
const TELL = [(e) => (e.form && !e.name.toLowerCase().includes(e.form.toLowerCase()) ? e.form.toLowerCase() : ''), (e) => (e.place === 'worlds' ? (e.family === 'grotto' ? 'Glow Grotto' : 'Blossom River') : ''), (e) => { const t = e.id.match(/-v(\d+)/); return t ? `look ${+t[1] + 1}` : ''; }, (e) => typeName(e.type).toLowerCase(), (e) => (e.sizeM ? `${e.sizeM[1]} m` : ''), (e) => plain(e.id.split('-').slice(-2).join(' ')).toLowerCase()];
export function buildCatalog(rows, paramsOf = {}) {
  const out = rows.filter(isPlantRow).map((r) => classify(r, typeof paramsOf === 'function' ? paramsOf(r) : paramsOf[r.id] ?? {}));
  distinctBy(out, TELL); for (const e of out) for (const x of wordsOf(e.name)) if (!e.words.includes(x)) e.words.push(x);
  const at = (l, id) => l.findIndex((x) => x.id === id); return out.sort((a, b) => at(TYPES, a.type) - at(TYPES, b.type) || at(PLACES, a.place) - at(PLACES, b.place) || a.name.localeCompare(b.name));
}
export const searchCatalog = searchEntries, filterCatalog = (entries, f = {}) => filterEntries(entries, f, FACETS), countsOf = (entries) => countsBy(entries, FACETS);
/** a handful like it whose knobs fit it: the same recipe and type, the same species first */
export function similar(entries, e, n = 6) {
  if (!e) return []; const score = (x) => (x.species === e.species ? 5 : 0) + (x.place === e.place ? 3 : 0) + (x.season === e.season ? 1 : 0) + (x.height === e.height ? 1 : 0);
  return entries.filter((x) => x.id !== e.id && x.type === e.type && x.recipe === e.recipe).map((x) => [score(x), x]).sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).slice(0, n).map(([, x]) => x);
}
export { FACETS };
