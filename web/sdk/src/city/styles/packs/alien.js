// Organic / alien: buildings grown, not built. Lobed pods lofted from cross-sections, bone ribs running up them,
// glowing membranes for windows, spines on top and roots at the foot, joined by tubes. Bioluminescent at night.
export default {
  id: 'alien', label: 'Organic or alien', region: 'Elsewhere', era: 'Unknown',
  description: 'Grown, lobed pods with bone ribs, glowing membranes for windows, spines and roots, joined by tubes.',
  types: ['alienspire', 'house', 'apartment', 'temple', 'tower', 'civic'],
  lights: [5, 7, 0],
  proportions: { storeyHeight: [3.2, 4.0], groundStorey: [3.5, 4.5], plinth: 0, wallThickness: 0.4, bayWidth: 3, margin: 1, parapet: 0, lean: 0, jitter: 0 },
  massing: { storeys: [2, 6], footprintWidth: [10, 22], footprintDepth: [10, 18], organic: 1 },
  roof: { forms: 'flat', covering: 'flat', chimneys: 0, gutters: 0 },
  openings: { window: 'picture', shutters: 0, door: 'arched' },
  elements: { quoins: 0, baseCourse: 0 },
  materials: { wall: 'earth', renderCover: 0.9, renderChance: 1, trimCover: 1, interior: 'hall' },
  wear: { lichenAmount: 1.5, weathering: 0.7, climate: 'humid' },
  palette: {
    wall: [[0.42, 0.46, 0.44], [0.50, 0.42, 0.48], [0.38, 0.48, 0.42], [0.58, 0.52, 0.44]], masonry: [[0.35, 0.34, 0.32]], trim: [[0.80, 0.76, 0.66], [0.72, 0.70, 0.62]],
    shutter: [[0.3, 0.3, 0.3]], frame: [[0.3, 0.3, 0.3]], roof: [[0.3, 0.3, 0.3]], metal: [[0.3, 0.3, 0.3]], timber: [[0.3, 0.3, 0.3]],
  },
  street: { mix: [{ type: 'house', weight: 3 }, { type: 'tower', weight: 1 }], lane: 'earth', width: 7, gap: [4, 10], setback: [2, 6] },
  presets: { 'Alien pods': { type: 'house', desc: 'Grown pods with bone ribs and glowing membranes.', knobs: {}, wear: { age: 0.4 } } },
};
