// building-catalog.js: THE BUILDINGS SECTION'S CATALOGUE. Pure data, no imports beyond plain word tables: Every building the app can place lands in exactly ONE gallery type, ONE region and ONE size. TYPES, REGIONS, SIZES the gallery's tabs and filter chips, in plain words, in order classify(row, params) -> entry row: an Add index row { id, name, recipe, family, kind, tags, h, r, thumb }; params: its preset's knobs (a building's style and type, a villa's typology) entry: { id, name, family, recipe, type, region, size, kind (the fine type in words), style, thumb, words, sizeM } plainName(row, params) a villa's plain name from what it is; other names are kept searchCatalog(entries, q) every word of q must start a word the entry answers to (plurals and "-ese" forms too) similar(entries, entry, n) the preset strip: the same recipe and type only, same region first heroPose(box, { aspect, fov, big }) the calm three-quarter view a building is shown and photographed from (centre, distance, yaw, pitch) STYLE_REGION, TYPE_GALLERY every style and every engine type, mapped
import { TYPE_ALIASES } from './building-type-words.js';
import { wordsOf as words, searchEntries, filterEntries, countsBy, heroPose as poseOf } from './section-catalog.js';   /* shared with the Plants section */
import { TYPES as ENGINE_TYPES } from '../city/buildings/building-types.js';

export const TYPES = [
  { id: 'villas', name: 'Villas', words: ['villa', 'villas', 'modern house', 'luxury house', 'contemporary'] },
  { id: 'houses', name: 'Houses', words: ['house', 'houses', 'home', 'cottage', 'farmhouse', 'barn', 'shop', 'hut'] },
  { id: 'apartments', name: 'Apartments and offices', words: ['apartment', 'apartments', 'flats', 'office', 'offices', 'tower block', 'skyscraper', 'block'] },
  { id: 'temples', name: 'Temples and shrines', words: ['temple', 'temples', 'shrine', 'church', 'cathedral', 'mosque', 'chapel', 'pagoda'] },
  { id: 'castles', name: 'Castles and towers', words: ['castle', 'castles', 'tower', 'towers', 'fort', 'wall', 'gate', 'keep'] },
  { id: 'landmarks', name: 'Landmarks', words: ['landmark', 'landmarks', 'monument', 'bridge', 'lighthouse', 'windmill', 'pyramid', 'obelisk'] },
  { id: 'towns', name: 'Villages and towns', words: ['village', 'villages', 'town', 'towns', 'city', 'district', 'street', 'settlement'] },
];
export const REGIONS = [
  { id: 'japanese', name: 'Japanese', words: ['japan', 'japanese', 'kyoto', 'tokyo'] },
  { id: 'chinese', name: 'Chinese and Korean', words: ['china', 'chinese', 'korea', 'korean', 'hong kong'] },
  { id: 'asian', name: 'Southeast and Central Asian', words: ['asia', 'asian', 'malay', 'mongolia', 'mongolian', 'stilt'] },
  { id: 'indian', name: 'Indian', words: ['india', 'indian', 'rajasthan', 'mughal'] },
  { id: 'middle-east', name: 'Middle Eastern', words: ['middle east', 'arab', 'arabic', 'persian', 'ottoman', 'turkish', 'islamic', 'gulf'] },
  { id: 'egyptian', name: 'Egyptian', words: ['egypt', 'egyptian', 'nile', 'pharaoh'] },
  { id: 'african', name: 'African', words: ['africa', 'african', 'moroccan', 'morocco', 'sahel', 'mali'] },
  { id: 'greek', name: 'Greek', words: ['greece', 'greek', 'cycladic', 'aegean', 'athens'] },
  { id: 'roman', name: 'Roman', words: ['rome', 'roman', 'ancient rome'] },
  { id: 'mediterranean', name: 'Italian and Mediterranean', words: ['italy', 'italian', 'tuscan', 'tuscany', 'venice', 'venetian', 'spain', 'spanish', 'mediterranean', 'amalfi'] },
  { id: 'french', name: 'French', words: ['france', 'french', 'paris', 'parisian'] },
  { id: 'british', name: 'British', words: ['britain', 'british', 'england', 'english', 'london', 'georgian', 'cotswold'] },
  { id: 'northern', name: 'Northern European', words: ['europe', 'european', 'dutch', 'german', 'nordic', 'scandinavian', 'alpine', 'swiss', 'medieval', 'gothic'] },
  { id: 'eastern', name: 'Russian and Eastern European', words: ['russia', 'russian', 'soviet', 'eastern europe'] },
  { id: 'american', name: 'The Americas', words: ['america', 'american', 'usa', 'new york', 'new england', 'brazil', 'mexico'] },
  { id: 'modern', name: 'Modern', words: ['modern', 'contemporary', 'minimal', 'concrete', 'glass'] },
  { id: 'future', name: 'Futuristic', words: ['future', 'futuristic', 'sci-fi', 'scifi', 'space', 'cyberpunk', 'alien', 'mars', 'moon'] },
];
export const SIZES = [{ id: 'small', name: 'Small', words: ['small', 'little', 'tiny'] }, { id: 'medium', name: 'Medium', words: ['medium'] }, { id: 'large', name: 'Large', words: ['large', 'big', 'huge', 'tall'] }];
/** the Add families the gallery holds */
export const FAMILIES = ['buildings', 'villa', 'settlement', 'town'];
const nameOf = (list, id) => list.find((x) => x.id === id)?.name ?? id;
export const typeName = (id) => nameOf(TYPES, id), regionName = (id) => nameOf(REGIONS, id), sizeName = (id) => nameOf(SIZES, id);

/** every style of the building recipe (the 16 city styles and the 64 style packs) -> its region */
export const STYLE_REGION = {
  'greek-island': 'greek', 'athens-polykatoikia': 'greek', 'italian-town': 'mediterranean', 'paris-haussmann': 'french', 'london-terrace': 'british', 'new-york': 'american', 'us-suburb': 'american',
  'dutch-canal': 'northern', 'nordic-wood': 'northern', 'tokyo-pencil': 'japanese', 'japanese-neighbourhood': 'japanese', 'japanese-post-town': 'japanese', 'middle-east-old-town': 'middle-east',
  'english-village': 'british', 'modern-glass': 'modern', favela: 'american',
  tuscan: 'mediterranean', english: 'british', cycladic: 'greek', machiya: 'japanese', minka: 'japanese', temple: 'japanese', shrine: 'japanese', pagoda: 'japanese', 'japan-modern': 'japanese',
  alpine: 'northern', nordic: 'northern', dutch: 'northern', fachwerk: 'northern', spanish: 'mediterranean', riad: 'african', kasbah: 'african', haussmann: 'french', georgian: 'british',
  gothic: 'northern', chinese: 'chinese', hanok: 'chinese', haveli: 'indian', newengland: 'american', pueblo: 'american', sahel: 'african', brutalist: 'modern', office: 'modern', villa: 'modern',
  amalfi: 'mediterranean', tokyo: 'japanese', panel: 'eastern', frontier: 'future', arcology: 'future', cyberpunk: 'future', megastructure: 'future', alien: 'future', corporate: 'modern',
  artdeco: 'american', gulf: 'middle-east', hongkong: 'chinese', utopia: 'future', roman: 'roman', greek: 'greek', egyptian: 'egyptian', ottoman: 'middle-east', persian: 'middle-east',
  mughal: 'indian', russian: 'eastern', nagara: 'indian', medieval: 'northern', vauban: 'french', fairground: 'modern', steppe: 'asian', nabataean: 'middle-east', cappadocia: 'middle-east',
  venetian: 'mediterranean', kampung: 'asian', shiro: 'japanese', imperial: 'chinese', hakka: 'chinese', orbital: 'future', lunar: 'future', martian: 'future',
};
const T = (type, ids) => Object.fromEntries(ids.split(' ').map((k) => [k, type]));
/** every building type of the engine (sdk/src/city/buildings/building-types.js, 130) -> its gallery type */
export const TYPE_GALLERY = {
  ...T('houses', 'house terrace shop barn kiosk glasshouse stilthouse houseboat yurt cavehouses cliffdwelling tulou watermill tithebarn domehab housebridge'),
  ...T('apartments', 'apartment warehouse supertall decotower glasstower twisttower diagridtower prismtower bundletower twintowers penciltower hkestate arcospire cybertower linkedtowers decktower megablock podtower gardentower construction sawtooth trainshed skybridge containers hangar'),
  ...T('temples', 'church temple greektemple romantemple tholos egtemple domechurch cathedral ottomanmosque byzantine iwanmosque onionchurch shikhara romanesque cloister templeofheaven rockchurch mesopyramid'),
  ...T('castles', 'tower castle starfort citywall greatwall walltower watchtower gatehouse motte towerhouse tenshu citygate gate'),
  ...T('landmarks', 'civic market markethall lighthouse windmill watertower spaceship landingpad controltower commsmast coolingtower reactor spaceelevator alienspire stoa theatre triumphalarch aqueduct amphitheatre rotunda obelisk pyramid capitol mughaltomb silos gasholder refinery portcrane dam torusstation oneill modularstation dockinghub lunarbase marsbase palacehall pavilion archbridge paifang moongate boardwalk gondola mooring oilrig rockfacade rockcolossi fairychimneys suspensionbridge cablestayed tensileroof bigtop marquee powerline pylon flowform wavefront observatory bridge'),
};
/** a city style's building of type auto: its landmark dial in words; the city styles whose buildings are blocks */
const CITY_LANDMARK = { church: 'Church', campanile: 'Campanile', cathedral: 'Cathedral', dome: 'Domed church', temple: 'Classical temple' };
const SACRED_PACK = new Set(['temple', 'shrine', 'pagoda']);
const CITY_BLOCK = new Set(['athens-polykatoikia', 'paris-haussmann', 'modern-glass', 'tokyo-pencil']);
/* VILLA_REGION and PLACE_REGION are exported: web/library-kinds.js reads this one table for the Library's Style and Type rows */
/** a villa style (the villa recipe's style families) -> its region; every other villa is Modern */
export const VILLA_REGION = { 'english-cottage': 'british', 'med-villa': 'mediterranean' };
/** the villa recipe's building kinds that are blocks, towers and offices, not one family's house */
const VILLA_BLOCK = /^(block|tower|office|mixed|corridor|gallery|corner|l-block)/;
/** a settlement or district's region from its words (name, tags, the preset it starts from), first match wins */
export const PLACE_REGION = [
  [/japan|kyoto|tokyo|minka|machiya/, 'japanese'], [/china|chinese|hong kong|shanghai|jiangnan|tulou|imperial|great wall|walled city/, 'chinese'], [/southeast|stilt|lagoon|kampung/, 'asian'],
  [/india|jaipur/, 'indian'], [/egypt|nile/, 'egyptian'], [/morocc|medina|djenn|west-africa|sahel/, 'african'], [/gulf|dubai|middle.eastern|jordan|rock-cut|persian|ottoman/, 'middle-east'],
  [/acropolis|greece|greek|cycladic/, 'greek'], [/roman|rome/, 'roman'], [/italy|italian|tuscan|amalfi|venice|mediterranean|spanish/, 'mediterranean'], [/paris|france|french|star fort/, 'french'],
  [/england|english|georgian|high street|market town/, 'british'], [/russia|soviet/, 'eastern'], [/usa|new england|manhattan|brazil|favela|american/, 'american'],
  [/alpine|alps|netherlands|dutch|nordic|medieval|castle|fachwerk|europe|german/, 'northern'], [/sci-fi|cyber|arcology|frontier|utopia|garden city|megacity|landing field|future/, 'future'],
  [/global|modern|metropolis|downtown|skyline|offshore|dam|concrete|glass|office|white/, 'modern'],
];
/* a villa part preset's plain name; the style families and design languages by what they are */
const VILLA_STYLE_NAME = { 'concrete-brutalist': 'Brutalist concrete villa', 'concrete-panel': 'Concrete panel villa', 'concrete-warm': 'Warm concrete villa', 'english-cottage': 'English cottage villa',
  farmhouse: 'Modern farmhouse', 'med-villa': 'Mediterranean villa', 'office-glass': 'Glass office villa', 'office-stone': 'Stone office villa', 'town-house': 'Modern town house',
  'white-brick': 'White brick villa', 'white-curved': 'Curved white villa', 'white-frame': 'White frame villa', 'white-monolith': 'White monolith villa', 'white-slab': 'White slab villa' };
/* the villa part presets by id */
const VILLA_PART_NAME = {
  'villa-facade-arched': 'Villa with arched French doors', 'villa-facade-classical': 'Villa with a cornice, quoins and string course', 'villa-facade-frame': 'Villa with a picture frame front',
  'villa-facade-portholes': 'Villa with porthole windows', 'villa-facade-sash': 'Villa with sash windows and lintels', 'villa-facade-shutters': 'Villa with casements and shutters',
  'villa-garden-infinity': 'Villa with an infinity pool', 'villa-garden-pool': 'Villa with a terrace and pool', 'villa-garden-walled': 'Villa with a walled garden and pergola',
  'villa-interior-closed': 'Villa with a separate kitchen and fireplace', 'villa-interior-house': 'Three-bedroom villa', 'villa-interior-office': 'Villa with office floors',
  'villa-light-day': 'Villa by day', 'villa-light-dusk': 'Villa at dusk, lamps on', 'villa-light-night': 'Villa at night, every room lit',
  'villa-massing-cantilever': 'Villa with a cantilevered upper box', 'villa-massing-sandwich': 'Villa of floating slabs', 'villa-massing-slope': 'Villa of bars on a slope', 'villa-massing-tartan': 'Villa of tartan boxes',
  'villa-roof-barrel': 'Villa with a metal barrel vault roof', 'villa-roof-gable': 'Villa with a clay-tile gable roof', 'villa-roof-hip': 'Villa with a slate hip roof', 'villa-roof-mansard': 'Villa with a slate mansard roof',
  'villa-roof-mono': 'Villa with a metal mono-pitch roof', 'villa-roof-parapet': 'Villa with a flat roof and parapet', 'villa-slots-villa': 'Villa with its furnishing slots shown',
  'villa-wear-new': 'Brand new villa', 'villa-wear-ruinous': 'Neglected villa', 'villa-wear-weathered': 'Villa twenty years on',
  'language-minimal': 'Villa with calm minimal interiors', 'language-modern-luxury': 'Villa with modern luxury interiors' };
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function plainName(row, params = {}) {
  const id = String(row?.id ?? ''), m = /^villa-style-(.+)$/.exec(id);
  if (m) return VILLA_STYLE_NAME[m[1]] ?? cap1(m[1].replace(/-/g, ' ')) + ' villa';
  return VILLA_PART_NAME[id] ?? String(row?.name ?? id);
}
/** the names a villa had before (kept as synonyms, so old words still find it) */
export const isRenamedVilla = (id) => /^villa-style-/.test(id) || id in VILLA_PART_NAME;

const sizeOfSpan = (span) => (span < 14 ? 'small' : span < 40 ? 'medium' : 'large');
/** one Add row -> its gallery entry (its preset's params tell a building's style and type, a villa's kind) */
export function classify(row, params = {}) {
  const P = params ?? {}, fam = row.family, recipe = row.recipe ?? '', id = String(row.id), text = [row.name, ...(row.tags ?? []), P.preset ?? ''].join(' ').toLowerCase();
  let type = null, region = null, kind = '', style = P.style ?? null, size = null, name = row.name ?? id;
  if (fam === 'buildings') {
    const t = P.type ?? 'house'; region = STYLE_REGION[style] ?? null;
    if (t === 'auto') { const lm = P.landmark && P.landmark !== 'none' ? P.landmark : null, vn = P.vernacular && P.vernacular !== 'style' ? P.vernacular : null;   /* a city style's building: its landmark or vernacular dial, else its district */
      if (lm) { type = lm === 'campanile' ? 'castles' : 'temples'; kind = CITY_LANDMARK[lm]; } else if (vn) { type = 'houses'; kind = cap1(vn); }
      else if (CITY_BLOCK.has(style) || (P.district === 'core' && style !== 'favela')) { type = 'apartments'; kind = 'Town block'; } else { type = 'houses'; kind = 'Town house'; } }
    else { type = TYPE_GALLERY[t] ?? null; kind = ENGINE_TYPES[t]?.label ?? cap1(t); }
    if (type === 'houses' && (style === 'villa' || /\bvilla\b/i.test(name))) type = 'villas';
    if (type === 'castles' && SACRED_PACK.has(style)) { type = 'temples'; if (style === 'pagoda' || /pagoda/i.test(name)) kind = 'Pagoda'; }   /* a pagoda or a torii gate belongs with its temple, not with the castles */
  } else if (fam === 'villa') {
    name = plainName(row, P); region = VILLA_REGION[P.style] ?? 'modern';
    if (recipe === 'villa-street') { type = 'towns'; kind = 'Street of villas'; }
    else if (recipe === 'villa-room') { type = 'villas'; kind = 'Room inside a villa'; size = 'small'; }
    else if (recipe === 'villa-office' || P.programme === 'office' || P.multiUnit || VILLA_BLOCK.test(String(P.typology ?? ''))) { type = 'apartments'; kind = P.programme === 'office' || /office/.test(String(P.typology ?? '')) ? 'Office' : 'Apartment block'; }
    else { type = 'villas'; kind = /^villa-[a-z]+-/.test(id) && !/^villa-[bcp]\d/.test(id) && !/^villa-style-/.test(id) ? 'Villa variation' : P.typology ? cap1(String(P.typology).replace(/-/g, ' ')) : 'Villa'; }
  } else if (fam === 'settlement' || fam === 'town') {
    type = 'towns'; size = 'large'; region = PLACE_REGION.find(([re]) => re.test(text))?.[1] ?? 'modern';   /* a town with no place words is Modern */
    kind = /\bcity\b|metropolis|downtown|skyline|megacity/.test(text) ? 'City' : /\btown\b/.test(text) || fam === 'town' ? 'Town' : 'Village';
  }
  if (!size) { const span = Math.max(2 * (+row.r || 0), +row.h || 0); size = sizeOfSpan(span); }
  const sizeM = [+(2 * (+row.r || 0)).toFixed(1), +(+row.h || 0).toFixed(1)];
  const w = new Set([...words(name), ...words(kind), ...(row.tags ?? []).flatMap(words), ...words(typeName(type)), ...words(regionName(region)), ...(TYPES.find((x) => x.id === type)?.words ?? []).flatMap(words), ...(REGIONS.find((x) => x.id === region)?.words ?? []).flatMap(words), ...(style ? words(String(style).replace(/-/g, ' ')) : []), ...(fam === 'buildings' ? (TYPE_ALIASES[P.type] ?? []).flatMap(words) : [])]);
  return { id, name, family: fam, recipe, type, region, size, kind, style, thumb: row.thumb ?? null, sizeM, words: [...w].sort() };
}
/** the whole catalogue from the Add index rows and each row's preset params ({ id: params }); rows of other families are left out */
export function buildCatalog(rows, paramsOf = {}) {
  return rows.filter((r) => FAMILIES.includes(r.family)).map((r) => classify(r, typeof paramsOf === 'function' ? paramsOf(r) : paramsOf[r.id] ?? {})).sort((a, b) => TYPES.findIndex((t) => t.id === a.type) - TYPES.findIndex((t) => t.id === b.type) || a.name.localeCompare(b.name));
}
const FACETS = ['type', 'region', 'size'];
/** every word of the query must start one of the entry's words (section-catalog.js) */
export const searchCatalog = searchEntries;
/** filters: { type, region, size, q } (each optional) */
export const filterCatalog = (entries, f = {}) => filterEntries(entries, f, FACETS);
/** the preset strip for one building: a handful like it (same type and region first), never itself */
export function similar(entries, e, n = 6) {
  if (!e) return [];
  const score = (x) => (x.type === e.type ? 4 : 0) + (x.region === e.region ? 3 : 0) + (x.kind && x.kind === e.kind ? 2 : 0) + (x.style && x.style === e.style ? 1 : 0) + (x.family === e.family ? 1 : 0);
  return entries.filter((x) => x.id !== e.id && x.type === e.type && (x.recipe ?? null) === (e.recipe ?? null)).map((x) => [score(x), x]).sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).slice(0, n).map(([, x]) => x);
}
/** counts per type, region and size (the tabs and chips show them) */
export const countsOf = (entries) => countsBy(entries, FACETS);
export function heroPose(box, o) { return poseOf(box, o); }   /* a function of its own, not 'export from': */
