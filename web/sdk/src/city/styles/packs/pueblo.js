// Adobe pueblo (Taos, Acoma), with Spanish-Pueblo revival echoes. Earth-plastered adobe rooms stacked in stepped
// terraces, flat roofs on projecting vigas, small deep windows, turquoise doors, ladders up to the upper terraces.
export default {
  id: 'pueblo', label: 'Adobe pueblo', region: 'USA, New Mexico', era: '13th century to today',
  description: 'Stepped earth-plastered terraces, flat roofs on projecting vigas, small deep windows, ladders.',
  types: ['house', 'church', 'shop'],
  proportions: { storeyHeight: [2.7, 3.0], plinth: 0.1, wallThickness: 0.6, bayWidth: [2.6, 3.4], margin: 0.9, windowWidth: 0.65, windowHeight: 0.85, sillHeight: 1.0,
    doorWidth: 0.9, doorHeight: 1.9, reveal: 0.35, parapet: [0.3, 0.5], lean: 0.5, jitter: 0.1 },
  massing: { storeys: [2, 3], footprintWidth: [12, 18], footprintDepth: [7, 10], cubes: 3 },
  roof: { forms: 'flat', covering: 'flat', ridgeSag: 0, chimneys: 1, gutters: 0 },
  openings: { window: 'casement', glazingCols: 2, glazingRows: 2, shutters: 0.2, shutterKind: 'plank', door: 'plank', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0, balconies: 0, beamEnds: 1, ladders: 0.8 },
  materials: { wall: 'earth', renderCover: 1, renderChance: 1, trimCover: 1, metal: 'iron', interior: 'home' },
  wear: { lichenAmount: 0.1, climate: 'arid' },
  palette: {
    wall: [[0.72, 0.56, 0.40], [0.76, 0.60, 0.44], [0.68, 0.52, 0.38]], masonry: [[0.62, 0.48, 0.34]], trim: [[0.72, 0.56, 0.40]],
    shutter: [[0.20, 0.55, 0.55], [0.15, 0.40, 0.55], [0.45, 0.28, 0.16]], frame: [[0.20, 0.55, 0.55], [0.40, 0.30, 0.20]], roof: [[0.70, 0.55, 0.40]], metal: [[0.1, 0.1, 0.1]], timber: [[0.46, 0.36, 0.26]],
  },
  street: { mix: [{ type: 'house', weight: 1 }], lane: 'earth', width: 6, gap: [1, 4], setback: [0, 2] },
  presets: { 'Adobe pueblo': { desc: 'Stepped earth terraces, vigas, ladders, turquoise doors.', knobs: {}, wear: { age: 0.6 } } },
};
