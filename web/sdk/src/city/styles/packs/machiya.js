// Kyoto machiya (kyō-machiya), Edo to early Shōwa. Narrow street frontage of 3–4 ken (1 ken ≈ 1.82 m), deep plot
// ("eel's bed"), two storeys with a low upper floor, ridge parallel to the street, grey kawara tiles, a pent roof
// (hisashi) over the ground floor, koshi lattice on the ground floor, slatted mushiko windows above, earth plaster
// between dark timber posts, noren at the door. Proportions after published surveys of Kyoto townhouses.
export default {
  id: 'machiya', label: 'Kyoto machiya', region: 'Japan, Kyoto', era: 'Edo to early Shōwa',
  description: 'Narrow deep townhouses: koshi lattice fronts, low upper floor, grey kawara roofs with a pent roof over the street front, noren at the door.',
  types: ['terrace', 'shop', 'house', 'warehouse'],
  proportions: { storeyHeight: [2.2, 2.6], groundStorey: [3.0, 3.3], plinth: 0.12, wallThickness: 0.18, bayWidth: 1.82, margin: 0.2, windowWidth: 1.45,
    windowHeight: 0.75, sillHeight: 0.75, doorWidth: 1.6, doorHeight: 2.15, reveal: 0.06, pitch: [22, 27], overhang: [0.8, 1.0], rake: 0.3, lean: 0.25, jitter: 0 },
  massing: { storeys: 2, footprintWidth: [5.4, 7.3], footprintDepth: [13, 20], ridgeAcross: 0 },
  roof: { forms: 'gable', covering: 'kawara', ridge: 'kawara', ridgeSag: 0.02, chimneys: 0, gutters: 1, pentRoof: 0.85 },
  openings: { window: 'lattice', groundWindow: 'lattice', glazingCols: 3, glazingRows: 4, shutters: 0, door: 'sliding', lintel: 'none' },
  elements: { quoins: 0, baseCourse: 0.25, balconies: 0, noren: 1, lanterns: 0.25, signboard: [0, 1], ac: 0.6, wires: 1 },
  materials: { wall: 'timber-frame', frame: 'posts', renderCover: 1, renderChance: 1, metal: 'copper', interior: 'japanese' },
  wear: { lichenAmount: 0.8, climate: 'humid' },
  palette: {
    wall: [[0.76, 0.68, 0.54], [0.86, 0.84, 0.78], [0.66, 0.56, 0.43], [0.80, 0.74, 0.62]], masonry: [[0.52, 0.48, 0.42]], trim: [[0.55, 0.55, 0.53]],
    shutter: [[0.13, 0.17, 0.32], [0.10, 0.12, 0.22], [0.42, 0.14, 0.10], [0.18, 0.22, 0.20]], frame: [[0.28, 0.19, 0.13], [0.22, 0.15, 0.11]],
    roof: [[0.23, 0.24, 0.26], [0.28, 0.29, 0.31], [0.20, 0.21, 0.23]], metal: [[0.48, 0.32, 0.22]], timber: [[0.24, 0.15, 0.10], [0.30, 0.19, 0.12], [0.20, 0.13, 0.09]],
  },
  street: { mix: [{ type: 'terrace', weight: 4 }, { type: 'shop', weight: 1 }], lane: 'stone', width: 5, gap: [0, 0], setback: [0, 0] },
  presets: {
    'Kyoto machiya': { type: 'terrace', desc: 'Koshi lattice front, low upper floor with mushiko slats, kawara roof and pent roof, noren in the door.', knobs: {}, wear: { age: 0.5 } },
    'Kyoto machiya, ruined': { type: 'terrace', desc: 'An empty townhouse: tiles slipping, lattice broken, plaster fallen from the bamboo lath.', knobs: { ruin: 0.6, weathering: 1.6 }, wear: { age: 0.9 } },
    'Kyoto machiya, freshly restored': { type: 'terrace', desc: 'Restored: new bengara-red lattice, fresh earth plaster, clean tiles.', knobs: { fresh: 1, weathering: 0.25 }, wear: { age: 0.25 } },
  },
};
