// Two design languages for interiors and gardens. One knob (interiorStyle) re-styles a house and keeps its architecture;
// the seed picks among each language's alternatives so neighbours differ in finishes, never in language.
// Every value is a library material id (shaders/materials.js) or a design choice the room builders read.
import { stream, hash } from '../lib/rng.js';

export const LANGUAGES = {
  'modern-luxury': {
    words: ['modern luxury', 'book-matched marble', 'walnut', 'brass', 'fluted', 'cove lighting'],
    note: 'Honed and book-matched stone, fluted walnut, burnished brass, integrated lighting, monolithic stone islands, freestanding stone baths.',
    pick: {
      floorLiving: ['oak-herringbone', 'oak-wide-plank', 'stone-travertine'], floorKitchen: ['marble-statuario', 'stone-travertine', 'oak-herringbone'],
      floorBath: ['marble-calacatta', 'stone-travertine', 'marble-statuario'], floorBed: ['oak-smoked', 'oak-herringbone'], floorHall: ['marble-statuario', 'stone-travertine'],
      wall: ['plaster-venetian', 'paint-matte'], wallBath: ['marble-calacatta', 'marble-statuario', 'stone-travertine'], ceiling: ['paint-matte'],
      joinery: ['walnut', 'oak-smoked', 'lacquer-gloss'], joineryTall: ['lacquer-gloss', 'walnut'], worktop: ['marble-calacatta', 'stone-quartzite', 'marble-nero'], island: ['marble-nero', 'marble-calacatta', 'stone-quartzite'],
      splash: ['slab', 'slab', 'fluted-glass'], metal: ['brass-aged', 'bronze-patinated'], tap: ['brass-aged', 'chrome-polished'], vanityTop: ['marble-nero', 'marble-calacatta', 'stone-quartzite'],
      tub: ['solid-surface', 'stone-limestone'], fire: ['stone', 'suspended', 'linear', 'column'], fireStone: ['marble-nero', 'stone-travertine', 'marble-calacatta'],
      panel: ['walnut', 'oak-smoked'], panelling: ['fluted', 'boiserie', 'fluted'], ceilingDetail: ['cove', 'coffers', 'cove', 'timber'], headboard: ['upholstered'], upholstery: ['fabric-velvet', 'fabric-boucle', 'leather'],
      curtain: ['fabric-velvet', 'fabric-linen'], stair: ['floating', 'spiral', 'floating'], stairTread: ['oak-smoked', 'marble-statuario'], balustrade: ['glass', 'metal'],
      handles: ['bar', 'bar', 'knob'], islandType: ['waterfall', 'waterfall', 'cantilever'], extractor: ['hood', 'ceiling'], tileLayout: ['large', 'herringbone', 'large'], shower: ['walk-in'], bath: ['freestanding'], vanity: ['double', 'stone'], mirror: ['backlit', 'backlit', 'cabinet'],
      gardenPaving: ['stone-travertine', 'stone-limestone'], gardenWall: ['stone-split-face', 'render-lime'], deck: ['teak-decking'], edging: ['steel-weathering', 'bronze-patinated'], kelvin: [2700, 2700, 3000],
    },
  },
  'minimal': {
    words: ['minimal', 'calm', 'microcement', 'white oak', 'handleless', 'shadow gaps'],
    note: 'Microcement and pale oak, handleless matte joinery, blackened or brushed steel, slot lighting, wet rooms, built-in baths, nothing loud.',
    pick: {
      floorLiving: ['oak-white-rift', 'microcement', 'concrete-polished'], floorKitchen: ['microcement', 'oak-white-rift', 'terrazzo'],
      floorBath: ['microcement', 'porcelain-large-format', 'terrazzo'], floorBed: ['oak-white-rift'], floorHall: ['microcement', 'oak-white-rift'],
      wall: ['paint-matte', 'plaster-clay', 'paint-matte'], wallBath: ['microcement', 'porcelain-large-format', 'tile-stacked-gloss'], ceiling: ['paint-matte'],
      joinery: ['lacquer-matte', 'oak-white-rift', 'lacquer-matte'], joineryTall: ['lacquer-matte', 'oak-white-rift'], worktop: ['steel-stainless-brushed', 'microcement', 'terrazzo', 'concrete-fair-faced'], island: ['microcement', 'concrete-fair-faced', 'terrazzo'],
      splash: ['slab', 'zellige', 'slab'], metal: ['steel-blackened', 'steel-stainless-brushed'], tap: ['steel-stainless-brushed', 'steel-blackened'], vanityTop: ['microcement', 'solid-surface', 'terrazzo'],
      tub: ['microcement', 'solid-surface'], fire: ['linear', 'linear', 'column', 'suspended'], fireStone: ['concrete-fair-faced', 'microcement'],
      panel: ['oak-white-rift'], panelling: ['slats', 'none', 'slats'], ceilingDetail: ['slot', 'flat', 'slot'], headboard: ['slats', 'upholstered'], upholstery: ['fabric-linen', 'fabric-boucle'],
      curtain: ['fabric-linen'], stair: ['floating', 'solid', 'floating'], stairTread: ['oak-white-rift', 'microcement'], balustrade: ['glass', 'solid'],
      handles: ['handleless', 'handleless', 'push'], islandType: ['monolith', 'waterfall', 'seating'], extractor: ['ceiling', 'downdraft'], tileLayout: ['large', 'stacked', 'large'], shower: ['walk-in'], bath: ['built-in', 'freestanding'], vanity: ['floating', 'double'], mirror: ['backlit', 'plain'],
      gardenPaving: ['stone-limestone', 'stone-basalt', 'concrete-fair-faced'], gardenWall: ['render-white-silicone', 'concrete-board-formed'], deck: ['thermo-ash-cladding', 'teak-decking'], edging: ['steel-weathering', 'steel-blackened'], kelvin: [3000, 2700, 3000],
    },
  },
};
export const LANGUAGE_NAMES = Object.keys(LANGUAGES);
// resolve the language for one house: seeded picks, then any knob the artist set (knob 'auto' keeps the pick)
export function styleFor(k, seed) {
  const L = LANGUAGES[k.interiorStyle] || LANGUAGES['modern-luxury'], R = stream(hash('interior-style', k.interiorStyle, seed)), s = { name: k.interiorStyle in LANGUAGES ? k.interiorStyle : 'modern-luxury', words: L.words };
  for (const [key, list] of Object.entries(L.pick)) s[key] = R.named(key).pick(list);
  const over = { kitchenIsland: 'islandType', handles: 'handles', extractor: 'extractor', splashback: 'splash', showerType: 'shower', bathType: 'bath', vanityType: 'vanity', mirrorType: 'mirror', tileLayout: 'tileLayout', fireplace: 'fire', ceilingDetail: 'ceilingDetail', panelling: 'panelling', headboard: 'headboard', stairType: 'stair', balustrade: 'balustrade' };
  for (const [knob, key] of Object.entries(over)) if (typeof k[knob] === 'string' && k[knob] !== 'auto') s[key] = k[knob];
  for (const [knob, key] of Object.entries({ worktopMaterial: 'worktop', joineryMaterial: 'joinery' })) if (k[knob] && !['auto', 'marble-calacatta', 'lacquer-matte'].includes(k[knob])) s[key] = k[knob];
  const TL = { large: 'porcelain-large-format', herringbone: 'tile-marble-herringbone', stacked: 'tile-stacked-gloss', mosaic: 'mosaic-glass' };
  if (k.tileLayout && k.tileLayout !== 'auto') s.wallBath = TL[k.tileLayout]; else if (s.tileLayout && s.tileLayout !== 'large') s.wallBath = TL[s.tileLayout];
  if (k.wetRoom) { s.wallBath = 'microcement'; s.floorBath = 'microcement'; }
  return s;
}
