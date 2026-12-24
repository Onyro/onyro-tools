// Layout genomes: how the streets of a district run and how big its blocks and lots are. Plain data; every key optional. The numbers are tuned by eye on the demo and by measurement on real cities (the OSM fit writes the same keys).
export const LAYOUTS = {
  // a rectangular grid turned by `angle`, long blocks, wide streets
  'ny-grid':    { name: 'Manhattan grid', field: { kind: 'grid', angle: 0.5, snap: 0.45 }, blocks: { maxLen: 170, maxArea: 15000, minArea: 1500, cutVar: 0.05, streets: [15, 12, 10], park: { core: 0.01, mid: 0.04, low: 0.08 } }, lots: { sidewalk: 3.8, minFront: 5, minWidth: 10, minDepth: 5, minArea: 80 } },
  'us-grid':    { name: 'American grid', field: { kind: 'grid', angle: 0.12, snap: 0.5 }, blocks: { maxLen: 130, maxArea: 11000, cutVar: 0.08, streets: [14, 12, 11], park: { core: 0.03, mid: 0.06, low: 0.1 } }, lots: { sidewalk: 3.4, minFront: 9, minWidth: 14, minDepth: 9, minArea: 160 } },
  // curving loop streets with big blocks and deep lots (the suburb)
  'suburb':     { name: 'Suburb', field: { kind: 'warp', warp: 1.15, snap: 0.62 }, blocks: { maxLen: 160, maxArea: 17000, cutVar: 0.3, streets: [11, 9, 8], park: { low: 0.12, mid: 0.1, rural: 0.4 } }, lots: { sidewalk: 2.4, minFront: 11, minWidth: 14, minDepth: 12, minArea: 220, courtyardMin: 500 } },
  // London: an organic grid, small blocks, squares
  'london':     { name: 'London', field: { kind: 'warp', warp: 0.55, snap: 0.6, tilt: 0.08 }, blocks: { maxLen: 88, maxArea: 6200, minArea: 700, cutVar: 0.3, streets: [12, 9, 7], park: { core: 0.03, mid: 0.11, low: 0.1, rural: 0.4 } }, lots: { sidewalk: 3.0, minFront: 4.8, minWidth: 12, minDepth: 4.8, minArea: 70 } },
  // Paris: boulevards radiate from hubs, courtyard blocks
  'paris':      { name: 'Paris', field: { kind: 'radial', hub: 760, snap: 0.55 }, blocks: { maxLen: 100, maxArea: 8200, minArea: 900, cutVar: 0.15, streets: [18, 11, 9], park: { core: 0.02, mid: 0.04, low: 0.06 }, plaza: { mid: 0.03 } }, lots: { sidewalk: 3.6, minFront: 8, minWidth: 10, minDepth: 8, courtyardMin: 150 } },
  // Athens: dense small blocks on a slightly skewed grid, narrow pavements
  'athens':     { name: 'Athens', field: { kind: 'grid', angles: [[0.28, 0.7], [1.0, 0.3]], snap: 0.5, tilt: 0.05 }, net: { classes: [{ name: 'major', hw: 10.5, p: 0.12 }, { name: 'collector', hw: 6.2, p: 0.3 }, { name: 'local', hw: 4.2, p: 0.58 }] }, blocks: { maxLen: 78, maxArea: 4800, minArea: 600, cutVar: 0.12, streets: [9, 6.8, 6.2], park: { core: 0.01, mid: 0.025, low: 0.05 }, plaza: { mid: 0.025 } }, lots: { sidewalk: 1.8, minFront: 7, minWidth: 10, minDepth: 7, minArea: 80 } },
  // Tokyo: big blocks cut by tiny lanes, almost no pavement
  'tokyo':      { name: 'Tokyo', field: { kind: 'warp', warp: 0.4, snap: 0.55, tilt: 0.04 }, blocks: { maxLen: 120, maxArea: 9500, minArea: 450, maxDepth: 5, cutVar: 0.25, streets: [15, 5.2, 3.4], park: { core: 0.01, mid: 0.02, low: 0.03 } }, lots: { sidewalk: 0.7, minFront: 3.6, minWidth: 8, minDepth: 3.6, minArea: 40, courtyardMin: 120 } },
  // an Italian hill town / Roman centre: winding, small blocks, piazzas
  'italian':    { name: 'Italian town', field: { kind: 'warp', warp: 1.3, slope: 0.65, snap: 0.5, tilt: 0.3 }, blocks: { maxLen: 56, maxArea: 2800, minArea: 300, maxDepth: 5, cutVar: 0.5, streets: [8, 5, 3.6], park: { mid: 0.015, low: 0.03, rural: 0.4 }, plaza: { core: 0.08, mid: 0.07, low: 0.04 } }, lots: { sidewalk: 0.7, minFront: 4.5, minWidth: 8, minDepth: 4.5, minArea: 45, courtyardMin: 100 } },
  // a Greek island village: white cubes on steps and alleys
  'island':     { name: 'Island village', field: { kind: 'warp', warp: 1.3, slope: 0.85, snap: 0.5, tilt: 0.35 }, blocks: { maxLen: 40, maxArea: 1500, minArea: 220, maxDepth: 5, cutVar: 0.5, streets: [6, 3.6, 2.6], park: { low: 0.04, rural: 0.5 }, plaza: { mid: 0.03, low: 0.02 } }, lots: { sidewalk: 0.3, minFront: 4, minWidth: 6, minDepth: 4, minArea: 36, courtyardMin: 90 } },
  // a Middle-Eastern old town: narrow shaded lanes, interior courtyards
  'medina':     { name: 'Old town', field: { kind: 'warp', warp: 1.45, snap: 0.45, tilt: 0.4 }, blocks: { maxLen: 46, maxArea: 2000, minArea: 260, maxDepth: 5, cutVar: 0.55, streets: [7, 3.8, 2.4], park: { low: 0.02 }, plaza: { core: 0.05, mid: 0.05, low: 0.03 } }, lots: { sidewalk: 0.1, minFront: 4, minWidth: 6, minDepth: 4, minArea: 40, courtyardMin: 70 } },
  // Dutch canal quarter: long thin blocks, narrow streets
  'dutch':      { name: 'Canal quarter', field: { kind: 'grid', angle: 0.05, snap: 0.5 }, blocks: { maxLen: 135, maxArea: 7000, minArea: 800, cutVar: 0.05, streets: [11, 7, 6], park: { mid: 0.03, low: 0.06 } }, lots: { sidewalk: 2.2, minFront: 4.4, minWidth: 12, minDepth: 4.4, minArea: 65 } },
  // a Nordic town: a loose grid, space between houses
  'nordic':     { name: 'Nordic town', field: { kind: 'warp', warp: 0.7, snap: 0.6, tilt: 0.1 }, blocks: { maxLen: 125, maxArea: 12000, cutVar: 0.25, streets: [10, 8, 7], park: { low: 0.14, mid: 0.08, rural: 0.5 } }, lots: { sidewalk: 1.8, minFront: 12, minWidth: 14, minDepth: 12, minArea: 200, courtyardMin: 400 } },
  // an English village: big blocks of fields, winding lanes
  'village':    { name: 'English village', field: { kind: 'warp', warp: 1.2, snap: 0.5, tilt: 0.25 }, blocks: { maxLen: 180, maxArea: 22000, minArea: 1500, cutVar: 0.4, streets: [7, 6, 5], park: { low: 0.34, mid: 0.2, rural: 0.65 } }, lots: { sidewalk: 1.2, minFront: 10, minWidth: 14, minDepth: 10, minArea: 160, courtyardMin: 400 } },
  // a glass downtown: wide streets, plazas
  'glass':      { name: 'Glass downtown', field: { kind: 'grid', angle: 0.2, snap: 0.5 }, blocks: { maxLen: 140, maxArea: 12000, cutVar: 0.05, streets: [18, 14, 12], park: { core: 0.01 }, plaza: { core: 0.1, mid: 0.04 } }, lots: { sidewalk: 4.5, minFront: 8, minWidth: 10, minDepth: 8 } },
  // a favela: lanes and stairs, houses crammed together
  'favela':     { name: 'Hill settlement', field: { kind: 'warp', warp: 1.5, slope: 1, snap: 0.4, tilt: 0.55 }, blocks: { maxLen: 30, maxArea: 1000, minArea: 150, maxDepth: 6, cutVar: 0.6, streets: [4.2, 2.4, 1.8], park: {}, plaza: { low: 0.006 } }, lots: { sidewalk: 0.08, minFront: 2.6, minWidth: 4, minDepth: 2.8, minArea: 24, courtyardMin: 60 } },
};
