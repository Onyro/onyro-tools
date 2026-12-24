// Imperial Rome, 1st–2nd century AD: brick-faced concrete insulae of four or five storeys over shops, rendered in
// ochre, red and white; single-storey courtyard houses; travertine and marble for the public monuments; terracotta
// tile roofs; Corinthian columns. Monuments: podium temples, arches, aqueducts, amphitheatres, rotundas.
export default {
  id: 'roman', label: 'Ancient Rome', region: 'Italy and the Roman world', era: '1st–2nd century AD',
  description: 'Brick insulae over shops, courtyard houses, travertine and marble monuments, tile roofs, Corinthian columns.',
  types: ['apartment', 'house', 'shop', 'romantemple', 'triumphalarch', 'aqueduct', 'amphitheatre', 'rotunda', 'tholos', 'civic'],
  ancient: { order: 'corinthian' }, lights: [2],
  proportions: { storeyHeight: [3.0, 3.4], groundStorey: [3.8, 4.4], plinth: 0.15, wallThickness: 0.5, bayWidth: [2.6, 3.4], margin: 0.6, windowWidth: [0.7, 1.0], windowHeight: [1.0, 1.4],
    sillHeight: [0.9, 1.1], doorWidth: [2.0, 2.6], doorHeight: [2.6, 3.0], reveal: 0.2, overhang: 0.5, rake: 0.3, pitch: [18, 24], parapet: 0.4, lean: 0, jitter: 0.03 },
  massing: { storeys: [1, 5], footprintWidth: [12, 24], footprintDepth: [12, 20], courtyard: [0, 1] },
  roof: { forms: ['gable', 'hip'], covering: 'coppi', ridgeSag: 0.02, chimneys: 0, gutters: 0 },
  openings: { window: 'casement', glazingCols: 1, glazingRows: 1, shutters: 0.9, shutterOpen: 0.35, shutterKind: 'plank', door: 'arched', lintel: 'brick' },
  elements: { quoins: 0, baseCourse: 0.3, stringCourse: 0.1, balconies: 0, balconyRun: 0, awnings: 0, signboard: [0, 1] },
  materials: { wall: 'brick', renderCover: [0.2, 0.8], renderChance: 0.7, trimCover: 0, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.6, weathering: 1.0, climate: 'temperate' },
  palette: {
    wall: [[0.82, 0.62, 0.42], [0.72, 0.38, 0.28], [0.9, 0.86, 0.76], [0.85, 0.72, 0.5]], masonry: [[0.66, 0.42, 0.30], [0.72, 0.5, 0.36]], trim: [[0.88, 0.85, 0.77], [0.84, 0.80, 0.70]],
    shutter: [[0.40, 0.28, 0.18]], frame: [[0.35, 0.25, 0.16]], roof: [[0.66, 0.36, 0.24], [0.60, 0.33, 0.22]], metal: [[0.3, 0.3, 0.3]], timber: [[0.38, 0.27, 0.17]],
  },
  city: { shops: 0.85, cornerShop: 0.9 },
  street: { mix: [{ type: 'apartment', weight: 3 }, { type: 'house', weight: 1 }], lane: 'setts', width: 6, gap: [0, 0.2], setback: [0, 0] },
  presets: { 'Roman insula': { type: 'apartment', desc: 'Brick insula over shops, tile roof.', knobs: {}, wear: { age: 0.5 } }, 'Roman temple': { type: 'romantemple', desc: 'Podium temple, Corinthian portico.', knobs: {}, wear: { age: 0.3 } } },
};
