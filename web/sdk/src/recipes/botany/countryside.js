// countryside.js: the English and Greek countryside's trees and shrubs as botany species. Each row is drawn by the grove engine (grove/country-trees.js: its record, leaf tile and near form) and made from a species we already had (base: its dials for the old paths), so every one is a botany-tree preset: Add, the brush, a carpet layer (a bare species id: the grove backend on the new engine's cells), a recipe cluster, the playground, search by common and Latin names and places. COUNTRY_ROWS id -> { base, grove, label, latin, height, crownR, autumn, leaf: [colour, lit], flower, tags, note } (species.js makes the SPECIES entries) COUNTRY_NAMES words -> [species, overrides] (species.js NAMES: speciesRecipe('a holly hedge') finds them) COUNTRY_VARIANTS id -> [{ key, label, heightScale, knobs, words, line }] COUNTRY_SIZES id -> the planner's spacing size (carpet-layers.js SIZE_OF reads the species height; these are for its Inbox line)
const EN = ['english', 'england', 'british', 'countryside'], GR = ['greek', 'greece', 'mediterranean', 'aegean'];
const HEDGE = ['english hedgerow', 'hedgerow', 'hedge', 'field edge', 'lane'], WOOD = ['woodland', 'english woodland', 'wood'], MAQUIS = ['maquis', 'macchia', 'greek hillside', 'scrub'], PHRYGANA = ['phrygana', 'garrigue', 'greek hillside', 'dry hillside', 'rocky slope'];

export const COUNTRY_ROWS = {
  'sweet-chestnut': { base: 'oak', grove: 'chestnut', label: 'Sweet chestnut', latin: 'Castanea sativa', height: 24, crownR: 9, autumn: 0.4, leaf: ['#3c5c22', '#7a9234'], flower: '#e6d99a',
    tags: ['sweet chestnut', 'spanish chestnut', 'chestnut', 'castanea', 'castanea sativa', 'tree', 'deciduous', 'spiral bark', 'catkins', ...WOOD, 'coppice', 'parkland', 'greek mountain', 'mountain village', ...EN, ...GR],
    note: 'A broad old tree whose deep bark furrows twist round the bole, long glossy toothed leaves and cream catkins in July; coppiced in English woods, a village tree in the Greek mountains.' },
  holly: { base: 'oak', grove: 'holly', label: 'Holly', latin: 'Ilex aquifolium', height: 9, crownR: 2.6, autumn: -1, leaf: ['#1e3a1c', '#3c6430'], flower: '#c8181a',
    tags: ['holly', 'ilex', 'ilex aquifolium', 'tree', 'evergreen', 'spiny', 'glossy', 'red berries', 'christmas', 'understorey', ...WOOD, ...HEDGE, ...EN],
    note: 'A dark glossy evergreen of spiny waved leaves and smooth grey bark, red berries in winter: the understorey of beech and oak woods and a hedgerow tree.' },
  yew: { base: 'oak', grove: 'yew', label: 'Yew', latin: 'Taxus baccata', height: 14, crownR: 6, autumn: -1, leaf: ['#1a2e18', '#34502a'], flower: '#d01e28',
    tags: ['yew', 'english yew', 'taxus', 'taxus baccata', 'tree', 'conifer', 'evergreen', 'churchyard', 'red bark', 'dark', 'ancient', ...WOOD, 'chalk', 'downs', ...EN],
    note: 'A broad dark dome of flat needles on a fluted red-brown bole that peels in flakes, a few red berries: the churchyard and chalk-down tree that lives for a thousand years.' },
  'strawberry-tree': { base: 'hawthorn', grove: 'arbutus', label: 'Strawberry tree', latin: 'Arbutus unedo', height: 7, crownR: 3, autumn: -1, leaf: ['#2c4a22', '#5a7a34'], flower: '#d8361c',
    tags: ['strawberry tree', 'arbutus', 'arbutus unedo', 'koumaria', 'tree', 'shrub', 'evergreen', 'red bark', 'peeling bark', 'red fruit', ...MAQUIS, ...GR, 'ireland'],
    note: 'A small evergreen tree of the maquis: red-brown bark peeling from the twisting stems, glossy toothed leaves and round red warty fruit with the white bells of next year.' },
  'greek-fir': { base: 'spruce', grove: 'greek-fir', label: 'Greek fir', latin: 'Abies cephalonica', height: 24, crownR: 3.6, autumn: -1, leaf: ['#1c3424', '#3a5a40'], flower: '#4a6a3a',
    tags: ['greek fir', 'cephalonian fir', 'fir', 'abies', 'abies cephalonica', 'tree', 'conifer', 'evergreen', 'greek mountain', 'mountain', 'mountain forest', 'mount ainos', 'pindus', 'taygetos', ...GR],
    note: 'A dark cone of stiff sharp needles on level branches: the fir forests of the Greek mountains above the oak and the maquis.' },
  gorse: { base: 'box', grove: 'gorse', label: 'Gorse', latin: 'Ulex europaeus', height: 1.8, crownR: 1.1, autumn: -1, leaf: ['#2c4220', '#4e6a30'], flower: '#f2c418',
    tags: ['gorse', 'furze', 'whin', 'ulex', 'ulex europaeus', 'shrub', 'spiny', 'yellow flowers', 'heath', 'common', 'moor', 'cliff top', ...HEDGE, ...EN],
    note: 'A dense mound of dark green spines smothered in coconut-scented yellow pea flowers: the heath, the cliff top and the rough common.' },
  myrtle: { base: 'box', grove: 'myrtle', label: 'Myrtle', latin: 'Myrtus communis', height: 3, crownR: 1.2, autumn: -1, leaf: ['#24401e', '#4c6a30'], flower: '#f5f1e4',
    tags: ['myrtle', 'common myrtle', 'myrtus', 'myrtus communis', 'shrub', 'evergreen', 'glossy', 'white flowers', 'fragrant', ...MAQUIS, ...GR],
    note: 'A dense aromatic shrub of small glossy pointed leaves and white flowers full of stamens, blue-black berries after: the maquis by the sea.' },
  'kermes-oak': { base: 'box', grove: 'kermes-oak', label: 'Kermes oak', latin: 'Quercus coccifera', height: 2.5, crownR: 1.3, autumn: -1, leaf: ['#3a4c2c', '#6a7a4a'], flower: '#8a7a4a',
    tags: ['kermes oak', 'prickly oak', 'quercus coccifera', 'pournari', 'oak', 'shrub', 'evergreen', 'spiny', 'holly-leaved', 'grazed', ...MAQUIS, ...PHRYGANA, ...GR],
    note: 'A low dense scrub oak with small stiff holly-like leaves, grey-green and spiny, grazed by goats into hummocks: the commonest shrub of Greek hillsides.' },
  blackthorn: { base: 'hawthorn', grove: 'blackthorn', label: 'Blackthorn', latin: 'Prunus spinosa', height: 3.5, crownR: 1.6, autumn: 0.5, leaf: ['#2e4c24', '#5a7432'], flower: '#f6f4ee',
    tags: ['blackthorn', 'sloe', 'prunus spinosa', 'shrub', 'deciduous', 'thorny', 'white blossom', 'sloes', 'spring', ...HEDGE, ...WOOD, ...EN],
    note: 'A thicket of dark thorny stems white with blossom in March before the leaves, blue-black sloes in autumn: the hedgerow and the wood edge.' },
  elder: { base: 'hazel', grove: 'elder', label: 'Elder', latin: 'Sambucus nigra', height: 6, crownR: 2.4, autumn: 0.3, leaf: ['#355a26', '#6a8a38'], flower: '#f0ead0',
    tags: ['elder', 'elderflower', 'elderberry', 'sambucus', 'sambucus nigra', 'shrub', 'deciduous', 'cream flowers', 'flat flower heads', ...HEDGE, ...WOOD, ...EN],
    note: 'Arching corky stems, leaves of five leaflets and flat cream plates of elderflower in June, black berries in drooping bunches in September.' },
  'dog-rose': { base: 'hazel', grove: 'dog-rose', label: 'Dog rose', latin: 'Rosa canina', height: 2.5, crownR: 1.4, autumn: 0.6, leaf: ['#36562a', '#6a8a3e'], flower: '#f2b6c6',
    tags: ['dog rose', 'wild rose', 'briar', 'rosa canina', 'rose', 'shrub', 'deciduous', 'pink flowers', 'hips', 'arching', 'thorny', ...HEDGE, ...EN],
    note: 'Long arching thorny canes scrambling through the hedge, pale pink five-petalled flowers in June and red hips in autumn.' },
  blackberry: { base: 'hazel', grove: 'blackberry', label: 'Blackberry', latin: 'Rubus fruticosus', height: 1.4, crownR: 1.5, autumn: 0.7, leaf: ['#2e4a24', '#5a7234'], flower: '#2a1426',
    tags: ['blackberry', 'bramble', 'rubus', 'rubus fruticosus', 'shrub', 'thorny', 'arching', 'berries', 'tangle', 'mound', ...HEDGE, ...WOOD, ...EN],
    note: 'A thorny mound of arching canes rooting where they touch down, leaves of three to five leaflets, black berries ripening from red: the hedge bottom and the wood edge.' },
  honeysuckle: { base: 'hazel', grove: 'honeysuckle', label: 'Honeysuckle', latin: 'Lonicera periclymenum', height: 2.2, crownR: 1.2, autumn: 0.2, leaf: ['#3a5a30', '#6a8a48'], flower: '#f4dc9c',
    tags: ['honeysuckle', 'woodbine', 'lonicera', 'lonicera periclymenum', 'climber', 'scrambler', 'shrub', 'cream flowers', 'fragrant', 'twining', ...HEDGE, ...WOOD, ...EN],
    note: 'A scrambling tangle of twining stems through the hedge with cream and yellow trumpet flowers, sweetest at dusk.' },
  cistus: { base: 'box', grove: 'cistus', label: 'Cistus', latin: 'Cistus creticus', height: 1.0, crownR: 0.7, autumn: -1, leaf: ['#4a5a3a', '#7a866a'], flower: '#e88cb6',
    tags: ['cistus', 'rock rose', 'rockrose', 'cistus creticus', 'cistus incanus', 'shrub', 'evergreen', 'grey', 'pink flowers', 'crumpled petals', ...PHRYGANA, ...MAQUIS, ...GR],
    note: 'A rounded grey-green shrub of soft wavy leaves covered in crumpled pink rock roses each spring: the Greek hillside after the fires.' },
  'greek-sage': { base: 'thyme', grove: 'greek-sage', label: 'Greek sage', latin: 'Salvia fruticosa', height: 0.8, crownR: 0.6, autumn: -1, leaf: ['#7a8470', '#a8b098'], flower: '#b8a2d8',
    tags: ['greek sage', 'sage', 'salvia fruticosa', 'faskomilo', 'shrub', 'herb', 'grey', 'silver', 'aromatic', 'lilac flowers', ...PHRYGANA, ...GR],
    note: 'A soft grey-white aromatic cushion of felted leaves with lilac flower whorls: the mountain tea of Greek hillsides.' },
  'spiny-burnet': { base: 'thyme', grove: 'spiny-burnet', label: 'Spiny burnet', latin: 'Sarcopoterium spinosum', height: 0.5, crownR: 0.55, autumn: -1, leaf: ['#4a5a34', '#7a8650'], flower: '#b8402a',
    tags: ['spiny burnet', 'thorny burnet', 'sarcopoterium', 'sarcopoterium spinosum', 'poterium', 'shrub', 'cushion', 'thorny', 'grazed', ...PHRYGANA, ...GR],
    note: 'A low dense cushion of intricate thorny twigs with tiny leaves and red fruit: the thorny hummocks of grazed Greek phrygana.' },
};

export const COUNTRY_NAMES = {
  'sweet chestnut': ['sweet-chestnut'], 'spanish chestnut': ['sweet-chestnut'], chestnut: ['sweet-chestnut'], castanea: ['sweet-chestnut'],
  holly: ['holly'], ilex: ['holly'], yew: ['yew'], taxus: ['yew'], 'strawberry tree': ['strawberry-tree'], arbutus: ['strawberry-tree'], 'greek fir': ['greek-fir'], 'cephalonian fir': ['greek-fir'],
  gorse: ['gorse'], furze: ['gorse'], whin: ['gorse'], myrtle: ['myrtle'], 'kermes oak': ['kermes-oak'], 'prickly oak': ['kermes-oak'], blackthorn: ['blackthorn'], sloe: ['blackthorn'],
  elder: ['elder'], elderflower: ['elder'], 'dog rose': ['dog-rose'], 'wild rose': ['dog-rose'], briar: ['dog-rose'], blackberry: ['blackberry'], bramble: ['blackberry'], honeysuckle: ['honeysuckle'], woodbine: ['honeysuckle'],
  cistus: ['cistus'], 'rock rose': ['cistus'], 'greek sage': ['greek-sage'], 'spiny burnet': ['spiny-burnet'], 'thorny burnet': ['spiny-burnet'],
};

const V = (key, label, heightScale, knobs, words, line) => ({ key, label, heightScale, knobs, words, line });
const YOUNG = (line) => V('young', 'Young', 0.45, { age: 0.15, broken: 0, deadWood: 0.02, fullness: 0.75, girth: 0.85, gnarl: 0.7 }, ['young', 'sapling', 'slim'], line);
const ANCIENT = (line) => V('ancient', 'Ancient', 1.08, { age: 0.95, broken: 0.75, deadWood: 0.55, gnarl: 1.45, girth: 1.5, gaps: 1.3, crown: 1.12, moss: 0.62 }, ['ancient', 'veteran', 'old', 'gnarled', 'hollow'], line);
const OLD = (line) => V('old', 'Old', 1.1, { age: 0.85, deadWood: 0.35, gnarl: 1.3, girth: 1.3, gaps: 1.15 }, ['old', 'leggy', 'gnarled', 'overgrown'], line);
const SMALL = (line) => V('young', 'Young', 0.55, { age: 0.2, deadWood: 0, fullness: 0.8, gnarl: 0.8 }, ['young', 'small', 'new'], line);
export const COUNTRY_VARIANTS = {
  'sweet-chestnut': [YOUNG('a slim young tree, the bark still smooth'), ANCIENT('a veteran pollard: a vast spiral-fissured bole, broken limbs, dead wood in the crown'),
    V('coppice', 'Coppiced', 0.4, { age: 0.3, fullness: 0.85, girth: 0.7, gnarl: 0.8, blossomAmount: 0 }, ['coppice', 'coppiced', 'poles', 'underwood'], 'cut to the stool and regrown as straight poles')],
  holly: [YOUNG('a narrow young cone of spiny leaves'), ANCIENT('an old woodland holly: a fluted grey trunk and a ragged dark crown'),
    V('berried', 'Berried', 1, { blossomAmount: 2 }, ['berries', 'berried', 'christmas', 'winter', 'female'], 'a female tree heavy with red berries in winter')],
  yew: [YOUNG('a dense young dome of dark needles'), ANCIENT('a churchyard yew a thousand years old: a hollow fluted bole and a vast low crown'),
    V('churchyard', 'Churchyard', 0.8, { age: 0.8, girth: 1.6, gnarl: 1.3, crown: 1.25, blossomAmount: 0.5 }, ['churchyard', 'graveyard', 'village'], 'a squat broad churchyard yew')],
  'strawberry-tree': [SMALL('a young bush of glossy leaves'), OLD('an old twisting tree, its red bark peeling in curls'),
    V('fruiting', 'In fruit', 1, { blossomAmount: 2 }, ['fruit', 'fruiting', 'autumn', 'red fruit'], 'in autumn, hung with red and orange fruit')],
  'greek-fir': [YOUNG('a narrow young cone, branches to the ground'), ANCIENT('an old mountain fir: a flat top, broken limbs and lichen')],
  gorse: [SMALL('a low young clump'), OLD('a tall leggy old bush, bare and woody at the base'),
    V('out-of-flower', 'Out of flower', 1, { blossomAmount: 0.15 }, ['summer', 'green', 'spiny', 'no flowers'], 'a dark green mound of spines with only a few flowers')],
  myrtle: [SMALL('a small rounded bush'), OLD('an old twisted shrub with peeling bark')],
  'kermes-oak': [SMALL('a low grazed hummock'), V('tree', 'Tree form', 2.4, { age: 0.75, gnarl: 1.2, girth: 1.3 }, ['tree', 'ungrazed', 'old'], 'left ungrazed it grows into a small round-headed tree')],
  blackthorn: [SMALL('a young thorny clump'), OLD('an old dense thicket'),
    V('sloes', 'With sloes', 1, { blossomColor: '#3a3a5c' }, ['sloes', 'autumn', 'fruit', 'berries'], 'in autumn, blue-black sloes along the thorny stems')],
  elder: [SMALL('a young bush'), OLD('an old elder: corky stems leaning out, half of them dead'),
    V('berries', 'In berry', 1, { blossomColor: '#2a1a2c', blossomAmount: 1.2 }, ['elderberries', 'berries', 'autumn', 'fruit'], 'in September, drooping bunches of black berries')],
  'dog-rose': [SMALL('a young clump of canes'), OLD('an old briar arching high over the hedge'),
    V('hips', 'With hips', 1, { blossomColor: '#c8281a', blossomAmount: 0.8 }, ['hips', 'rose hips', 'autumn', 'fruit', 'red'], 'in autumn, hung with red hips')],
  blackberry: [SMALL('a young low patch'), OLD('an old thicket rooting into the next one'),
    V('flowering', 'In flower', 1, { blossomColor: '#f2dce4', blossomAmount: 1.2 }, ['flowering', 'flowers', 'summer', 'white', 'pink'], 'in July, white and pale pink flowers')],
  honeysuckle: [SMALL('a few young twining stems'), OLD('an old woody tangle')],
  cistus: [SMALL('a small young bush'), OLD('an old woody bush, sprawling')],
  'greek-sage': [SMALL('a small new cushion'), OLD('an old woody sprawling bush')],
  'spiny-burnet': [SMALL('a small new cushion'), V('grazed', 'Grazed', 0.7, { age: 0.8, gnarl: 1.2, deadWood: 0.3 }, ['grazed', 'goats', 'hummock', 'bare'], 'grazed by goats into a tight grey hummock')],
};

export const COUNTRY_ORDER = Object.keys(COUNTRY_ROWS);
