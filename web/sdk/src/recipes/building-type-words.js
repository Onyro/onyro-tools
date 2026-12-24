// building-type-words.js: what every building type of the engine (sdk/src/city/buildings/building-types.js, 130 types) is called, so the planner, the menu and Add reach each one by name. TYPE_ALIASES: the phrases a person or a plan says for it (matched whole, lower case); TYPE_STYLE: the style pack it is drawn in when no pack lists the type (a lighthouse, a gasholder, a suspension bridge). Plain data.
/** a preset's name says what is drawn: the everyday types name their look (the type's label alone for the special ones, which are one thing in any style) */
export const TYPE_NAME = {
  house: 'Detached brick house', terrace: 'Georgian terrace house', apartment: 'Apartment block (Paris)', shop: 'Shop with a flat above', market: 'Market hall', barn: 'Stone farm barn', church: 'Village church',
  temple: 'Japanese temple hall', tower: 'Stone bell tower', civic: 'Town hall', warehouse: 'Brick warehouse', kiosk: 'Kiosk', gate: 'Stone wall with a gateway', bridge: 'Bridge house',
};
export const TYPE_ALIASES = {
  house: ['house', 'detached house', 'family house', 'home', 'cottage'], terrace: ['terrace', 'row house', 'terraced house', 'townhouse'], apartment: ['apartment block', 'apartments', 'flats', 'block of flats'],
  shop: ['shop', 'store', 'shopfront', 'corner shop'], market: ['market hall', 'covered market', 'market'], barn: ['barn', 'farm building', 'shed barn'], church: ['church', 'parish church', 'chapel with a spire'],
  temple: ['temple hall', 'shrine hall', 'buddhist temple'], tower: ['tower', 'bell tower', 'clock tower', 'campanile'], civic: ['town hall', 'school', 'civic building', 'city hall'],
  warehouse: ['warehouse', 'workshop', 'depot'], kiosk: ['kiosk', 'hut', 'booth', 'shed'], gate: ['gate', 'torii', 'gateway in a wall'], lighthouse: ['lighthouse', 'light house', 'beacon tower'],
  windmill: ['windmill', 'smock mill', 'wind mill'], glasshouse: ['glasshouse', 'greenhouse', 'conservatory', 'orangery', 'palm house'], watertower: ['water tower', 'water tank on legs'],
  spaceship: ['spaceship', 'landed ship', 'space ship', 'starship'], hangar: ['hangar', 'aircraft hangar'], landingpad: ['landing pad', 'helipad', 'launch pad'], controltower: ['control tower', 'air traffic tower'],
  domehab: ['dome habitat', 'geodesic dome', 'biodome'], commsmast: ['comms mast', 'radio mast', 'satellite dish', 'antenna mast'], coolingtower: ['cooling tower', 'cooling towers'],
  reactor: ['reactor', 'nuclear reactor', 'power plant'], containers: ['container stack', 'shipping containers', 'container homes'], skybridge: ['skybridge', 'sky bridge', 'bridge between towers'],
  supertall: ['supertall', 'tallest tower', 'burj', 'desert supertall'], decotower: ['art deco tower', 'setback skyscraper', 'deco skyscraper'], glasstower: ['glass tower', 'glass slab', 'modernist tower'],
  twisttower: ['twisting tower', 'twist tower', 'turning tower'], diagridtower: ['diagrid tower', 'gherkin', 'bullet tower'], prismtower: ['prism tower'], bundletower: ['bundled tube tower', 'bundled tubes'],
  twintowers: ['twin towers', 'petronas'], penciltower: ['pencil tower', 'slim tower', 'skinny tower'], hkestate: ['housing estate towers', 'estate towers', 'hong kong estate', 'public housing tower'],
  arcospire: ['arcology spire', 'arcology'], cybertower: ['cyberpunk tower', 'neon tower', 'cyberpunk skyscraper'], linkedtowers: ['linked towers', 'towers joined by bridges'], decktower: ['tower with landing decks', 'deck tower'],
  megablock: ['megablock', 'mega block', 'city block tower'], podtower: ['pod tower', 'hanging pods'], spaceelevator: ['space elevator', 'space-elevator base', 'tether station'], gardentower: ['garden tower', 'vertical forest', 'planted tower'],
  alienspire: ['alien spire', 'grown spire', 'alien tower'], greektemple: ['greek temple', 'parthenon', 'doric temple', 'peripteral temple'], romantemple: ['roman temple', 'maison carree', 'temple on a podium'],
  tholos: ['tholos', 'round temple'], stoa: ['stoa', 'colonnade'], theatre: ['greek theatre', 'ancient theatre', 'roman theatre'], triumphalarch: ['triumphal arch', 'arch of triumph', 'roman arch'],
  aqueduct: ['aqueduct', 'roman aqueduct'], amphitheatre: ['amphitheatre', 'colosseum', 'arena', 'stadium'], rotunda: ['rotunda', 'pantheon', 'domed rotunda'], egtemple: ['egyptian temple', 'karnak', 'temple of luxor'],
  obelisk: ['obelisk'], pyramid: ['pyramid', 'egyptian pyramid', 'step pyramid'], domechurch: ['domed church', 'st peter', 'baroque church with a dome', 'basilica with a dome'], capitol: ['capitol', 'domed capitol', 'parliament with a dome'],
  cathedral: ['cathedral', 'gothic cathedral', 'notre dame', 'minster'], ottomanmosque: ['mosque', 'ottoman mosque', 'mosque with minarets', 'blue mosque'], byzantine: ['byzantine basilica', 'hagia sophia', 'byzantine church'],
  iwanmosque: ['persian mosque', 'iwan mosque', 'four-iwan mosque', 'isfahan mosque'], mughaltomb: ['mughal tomb', 'taj mahal', 'marble tomb', 'mausoleum'], onionchurch: ['russian church', 'onion dome church', 'onion domes', 'orthodox church'],
  shikhara: ['hindu temple', 'nagara temple', 'shikhara'], citywall: ['town wall', 'city wall', 'ramparts'], greatwall: ['great wall', 'great wall of china'], walltower: ['wall tower', 'bastion tower', 'round tower'],
  watchtower: ['watchtower', 'watch tower'], gatehouse: ['gatehouse', 'castle gate', 'portcullis gate'], castle: ['castle', 'keep', 'fortress', 'medieval castle'], starfort: ['star fort', 'bastion fort', 'vauban fort', 'fort'],
  trainshed: ['train shed', 'railway station', 'station roof', 'train station'], silos: ['grain silos', 'silos', 'silo'], gasholder: ['gasholder', 'gas holder', 'gasometer'], sawtooth: ['sawtooth factory', 'factory', 'mill', 'industrial shed'],
  refinery: ['refinery', 'oil refinery', 'chemical plant'], portcrane: ['port crane', 'container crane', 'harbour crane', 'dock crane'], dam: ['dam', 'arch dam'], mesopyramid: ['mesoamerican pyramid', 'aztec pyramid', 'mayan pyramid', 'teotihuacan'],
  tenshu: ['japanese castle', 'castle keep', 'himeji', 'tenshu'], construction: ['building site', 'construction site', 'scaffolding'], torusstation: ['torus station', 'space station ring', 'stanford torus'],
  oneill: ["o'neill cylinder", 'oneill cylinder', 'space cylinder'], modularstation: ['modular station', 'space station', 'iss'], dockinghub: ['docking hub', 'space dock'], lunarbase: ['lunar base', 'moon base'],
  marsbase: ['mars base', 'martian colony', 'mars colony'], romanesque: ['romanesque church', 'norman church'], cloister: ['cloister', 'monastery cloister', 'abbey cloister'], motte: ['motte and bailey', 'motte'],
  towerhouse: ['tower house', 'san gimignano tower', 'family tower'], watermill: ['watermill', 'water mill', 'mill wheel'], housebridge: ['house bridge', 'ponte vecchio', 'bridge with houses'],
  markethall: ['market house', 'medieval market hall', 'timber market hall'], tithebarn: ['tithe barn', 'great barn'], palacehall: ['palace hall', 'forbidden city', 'imperial palace', 'chinese palace'],
  templeofheaven: ['temple of heaven', 'hall of prayer', 'round chinese temple'], citygate: ['chinese city gate', 'city gate tower'], tulou: ['tulou', 'round earth house', 'hakka roundhouse'], pavilion: ['garden pavilion', 'pavilion', 'chinese pavilion'],
  archbridge: ['stone arch bridge', 'arch bridge', 'humpback bridge'], paifang: ['paifang', 'memorial archway', 'chinese archway'], moongate: ['moon gate', 'moongate', 'round garden gate'], stilthouse: ['stilt house', 'house on stilts'],
  boardwalk: ['boardwalk', 'jetty', 'pier walk'], houseboat: ['houseboat', 'house boat'], gondola: ['gondola', 'venetian boat'], mooring: ['mooring poles', 'bricole', 'mooring posts'], oilrig: ['oil rig', 'offshore platform', 'drilling platform'],
  rockfacade: ['rock-cut temple', 'petra', 'treasury of petra', 'rock cut facade'], rockcolossi: ['rock-cut colossi', 'abu simbel', 'colossi'], cliffdwelling: ['cliff dwelling', 'mesa verde', 'cliff palace'],
  cavehouses: ['cave houses', 'cave dwellings', 'troglodyte houses'], fairychimneys: ['fairy chimneys', 'cappadocia', 'hoodoos with houses'], rockchurch: ['rock-hewn church', 'lalibela', 'rock church'],
  suspensionbridge: ['suspension bridge', 'golden gate', 'hanging bridge'], cablestayed: ['cable-stayed bridge', 'cable stayed bridge'], tensileroof: ['tensile canopy', 'tensile roof', 'stadium canopy', 'membrane roof'],
  bigtop: ['big top', 'circus tent', 'circus'], marquee: ['marquee', 'party tent', 'wedding tent'], yurt: ['yurt', 'ger', 'nomad tent'], powerline: ['power line', 'power lines', 'transmission line'], pylon: ['pylon', 'electricity pylon', 'lattice pylon'],
  flowform: ['free-form building', 'flowing building', 'zaha'], wavefront: ['undulating building', 'gaudi building', 'casa mila'], observatory: ['observatory', 'telescope dome'], bridge: ['bridge house', 'house over a stream'],
};
/*
 * the pack a type is drawn in: for an everyday type a neutral, representative one, the others through the style knob;
 * for a type no pack lists, the one that suits it
 */
export const TYPE_STYLE = {
  house: 'english', terrace: 'georgian', apartment: 'haussmann', shop: 'english', barn: 'tuscan', church: 'english', temple: 'temple', tower: 'tuscan', civic: 'georgian', warehouse: 'english', kiosk: 'english', gate: 'tuscan',
  market: 'medieval', lighthouse: 'english', windmill: 'dutch', glasshouse: 'english', watertower: 'newengland', skybridge: 'cyberpunk', spaceelevator: 'orbital', domechurch: 'roman', capitol: 'georgian', greatwall: 'chinese',
  watchtower: 'medieval', trainshed: 'english', silos: 'brutalist', gasholder: 'english', sawtooth: 'english', refinery: 'frontier', portcrane: 'frontier', dam: 'brutalist', mesopyramid: 'pueblo', construction: 'office',
  houseboat: 'dutch', gondola: 'venetian', mooring: 'venetian', oilrig: 'frontier', rockcolossi: 'egyptian', cliffdwelling: 'pueblo', suspensionbridge: 'office', cablestayed: 'office', tensileroof: 'office',
  powerline: 'panel', pylon: 'panel', flowform: 'utopia', wavefront: 'utopia', observatory: 'utopia', bridge: 'medieval',
};
