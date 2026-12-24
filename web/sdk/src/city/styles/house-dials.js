// House types as dials (pure data, no imports). The building recipe's presets (sdk/src/recipes/building.js PRESET_DEFS) and the settlement fill (sdk/src/lens/settlement.js) read the same values, so a house improved here is improved in the Recipe lab, in Add and in every settled town at once (C12: one part, many users). FITTINGS are what a house is dressed with; a settled town keeps its own shape, roof and colour per row.
export const HOUSE_FITTINGS = {
  // the old town's facade (old-facade.js: arched openings, an uneven rhythm, a door and a shop arch below, deep eaves on rafters), shutters on most windows (closed, open or one leaf left), no balconies, no awnings, almost no units; old, sun-baked, modest
  'tuscan-hill-house': { facade: 'old', accent: 'green', shutters: 0.8, balconies: 'none', railing: 'iron', awnings: 0, acUnits: 0.04, age: 0.62, wealth: 0.42, wet: 0.15, climate: 'hot' },
  // a Sienese town palace: tall storeys of bare brick, fewer shutters, no balconies, well kept but very old
  'siena-palazzo': { facade: 'old', accent: 'green', shutters: 0.45, balconies: 'none', awnings: 0, acUnits: 0, age: 0.7, wealth: 0.8, wet: 0.15, climate: 'hot' },
};
