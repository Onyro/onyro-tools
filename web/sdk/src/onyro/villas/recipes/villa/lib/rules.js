// The planning rules of LIVABILITY-BRIEF.md as data. Dimensions in metres and m2; every value is a typical-practice
// starting point (assumption), not a legal minimum, and can be edited here or replaced by the scene (rulesProfile).
export const RULES = {
  version: 1,
  source: 'typical residential practice (assumption); tune per project; not verified against any regulation',
  netFactor: 0.92, // net usable area of a storey after walls
  // programme bands by net area
  bands: [
    { id: 'pavilion', max: 90, bedrooms: 1, ensuites: 0, familyBaths: 1, powder: 0, rooms: ['kitchen', 'living'] },
    { id: 'compact', max: 160, bedrooms: 2, ensuites: 1, familyBaths: 1, powder: 0, rooms: ['kitchen', 'living', 'dining', 'utility'] },
    { id: 'family', max: 260, bedrooms: 3, ensuites: 2, familyBaths: 1, powder: 1, rooms: ['kitchen', 'living', 'dining', 'utility', 'study'] },
    { id: 'villa', max: 420, bedrooms: 4, ensuites: 3, familyBaths: 1, powder: 1, rooms: ['kitchen', 'living', 'dining', 'scullery', 'utility', 'study', 'plant', 'store'] },
    { id: 'large-villa', max: 700, bedrooms: 5, ensuites: 5, familyBaths: 0, powder: 1, rooms: ['kitchen', 'living', 'dining', 'scullery', 'utility', 'study', 'library', 'gym', 'plant', 'store'] },
    { id: 'estate', max: 1e9, bedrooms: 6, ensuites: 6, familyBaths: 0, powder: 2, rooms: ['kitchen', 'living', 'dining', 'scullery', 'utility', 'study', 'library', 'gym', 'spa', 'plant', 'store'] },
  ],
  // room sizes: width along the band (min / preferred), depth (min), area (min / preferred)
  rooms: {
    master: { w: [3.6, 4.4], d: 3.6, a: [14, 20] }, bedroom: { w: [3.0, 3.6], d: 3.2, a: [10, 14] },
    ensuite: { w: [1.8, 2.4], d: 2.2, a: [3.6, 6] }, dressing: { w: [1.6, 2.2], d: 2.2, a: [3.5, 6] },
    bath: { w: [2.0, 2.6], d: 2.2, a: [4.5, 7] }, wc: { w: [1.0, 1.4], d: 1.6, a: [1.6, 2.4] },
    living: { w: [4.2, 6.5], d: 3.8, a: [20, 40] }, dining: { w: [3.0, 4.0], d: 3.0, a: [10, 18] }, kitchen: { w: [3.0, 4.2], d: 3.0, a: [10, 18] },
    scullery: { w: [1.8, 2.4], d: 2.0, a: [4, 7] }, utility: { w: [1.8, 2.4], d: 2.0, a: [4, 7] }, study: { w: [2.6, 3.2], d: 2.6, a: [7, 12], max: 4.5 }, lounge: { w: [3.4, 4.5], d: 2.6, a: [9, 16] },
    library: { w: [3.0, 4.0], d: 3.0, a: [10, 16] }, gym: { w: [3.0, 4.0], d: 3.0, a: [10, 18] }, spa: { w: [3.0, 4.0], d: 3.0, a: [10, 18] },
    plant: { w: [1.4, 2.0], d: 1.6, a: [3, 5] }, store: { w: [1.2, 1.8], d: 1.4, a: [2, 4] },
    hall: { w: [2.0, 3.0], d: 2.4, a: [6, 14] }, stair: { w: [3.8, 4.2], d: 2.4, a: [9, 12] }, landing: { w: [3.8, 4.2], d: 2.4, a: [9, 12] }, corridor: { d: 1.2 },
  },
  // the entrance foyer's width along its band (min / preferred) by programme band: arrival needs room (a bench, storage, a view through)
  foyer: { pavilion: [2.2, 2.8], compact: [2.6, 3.4], family: [3.4, 4.6], villa: [4.2, 5.8], 'large-villa': [4.8, 6.4], estate: [5.4, 7.2] },
  corridor: { min: 1.0, preferred: 1.2 },
  doors: { main: 1.0, room: 0.9, wet: 0.8, opening: 1.4 },
  // who may open into whom (access parents), in priority order; suite rooms open only from their own bedroom
  access: {
    bedroom: ['corridor', 'landing', 'hall', 'gallery'], master: ['corridor', 'landing', 'hall', 'gallery'],
    ensuite: ['@suite'], dressing: ['@suite'], bath: ['corridor', 'landing', 'hall'], wc: ['hall', 'corridor', 'landing'],
    utility: ['scullery', 'kitchen', 'hall', 'corridor', 'landing'], scullery: ['kitchen'], plant: ['utility', 'hall', 'corridor', 'scullery'], store: ['hall', 'corridor', 'landing', 'utility'],
    study: ['hall', 'corridor', 'landing', 'living'], library: ['hall', 'living', 'corridor'], gym: ['hall', 'corridor', 'living'], spa: ['hall', 'corridor', 'gym'],
    living: ['hall', 'corridor', 'dining'], dining: ['living', 'kitchen', 'hall'], kitchen: ['dining', 'living', 'hall'],
    stair: ['hall', 'landing', 'corridor', 'living'], landing: ['stair', 'corridor', 'hall'], corridor: ['hall', 'landing', 'corridor', 'stair'], hall: ['corridor', 'landing', 'living'],
  },
  // open edges (no wall): circulation runs into circulation, the shared rooms into each other
  open: [['living', 'dining'], ['dining', 'kitchen'], ['living', 'kitchen'], ['corridor', 'landing'], ['corridor', 'hall'], ['landing', 'hall'], ['corridor', 'corridor'], ['stair', 'hall'], ['stair', 'landing']],
  private: ['bedroom', 'master', 'ensuite', 'dressing', 'bath', 'wc'],
  habitable: ['bedroom', 'master', 'living', 'dining', 'kitchen', 'study', 'library', 'gym', 'lounge'],
  // adjacency scores: desirable +, avoid - (shared wall; doubled through a door)
  adjacency: { desirable: [['kitchen', 'scullery'], ['scullery', 'utility'], ['hall', 'wc'], ['hall', 'living'], ['living', 'dining'], ['dining', 'kitchen'], ['master', 'dressing'], ['dressing', 'ensuite'], ['bedroom', 'ensuite']],
    avoid: [['bedroom', 'kitchen'], ['master', 'kitchen'], ['bedroom', 'utility'], ['bedroom', 'plant'], ['master', 'plant'], ['living', 'plant'], ['bedroom', 'living'], ['master', 'living'], ['wc', 'dining'], ['wc', 'kitchen']] },
  glazing: { min: 0.10, preferred: 0.15 },
  weights: { adjacency: 3, privacy: 2, daylight: 2, circulation: 1.5, proportion: 1.5, indoorOutdoor: 1, acoustics: 1 },
  candidates: 12,
};
