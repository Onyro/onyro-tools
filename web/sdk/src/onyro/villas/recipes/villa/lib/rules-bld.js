// Phase 2 liveability rules as data. Metres and m². Typical-practice starting points (assumptions, not a regulation); every number here is also a knob in the schema's Buildings section where an artist would want to change it, and the checks (lib/checks-bld.js) read them from here.
export const BLD = {
  version: 1,
  source: 'buildings-phase2 brief §2 / §2b; typical residential and office practice (assumption, not verified against any code)',
  rooms: { double: 11.5, single: 7.5, livingBase: 13, livingPerBed: 2.5, bath: 3.5, wc: 1.2, kitchenRunGap: 1.2, storePerHome: 1.5 },
  homes: { studio: 37, 1: 50, 2: [61, 70], 3: [74, 95], 4: [90, 120] }, // the floor below which a home is not allowed
  heights: { home: [2.5, 2.7], luxury: 3.6, office: [2.7, 3.0], raisedFloor: 0.15, ceilingVoid: 0.6, shop: [3.5, 4.5] },
  daylight: { depthRatio: 2.5, deskToGlass: 7 }, // a habitable room no deeper than 2.5 x its height from a window; desks within 7 m of glass
  stairs: { rise: [0.15, 0.19], going: [0.25, 0.30], secondStairAbove: 8, travel: 30 }, // a second stair above 8 storeys; travel to a stair in m
  lifts: { above: 3 }, // lifts in any building over 3 storeys
  corridors: { home: 1.2, common: [1.5, 1.8] }, doors: { clear: [0.8, 0.9], entrance: 1.0 },
  structure: { officeGrid: [7.5, 9.0], balconySpan: 2.0, cantilever: 6.0 },
  privacy: { facingWindows: 18, streetFacing: 12 }, // rear windows facing each other at least 18 m apart; across a street (public faces) 12 m
  access: { turning: 1.5, bathMin: 2.2, bathArea: 5.0, commonCorridor: 1.5 }, // a 1.5 m turning circle in halls; an accessible bathroom at least 2.2 m both ways and 5 m²
  // §2b: what a flat size buys (defaults; flats are far more generous than the minimums)
  flats: { min: 100, max: 180, cap: 200, perFloor: [2, 4],
    buys: [ { to: 120, beds: 2, baths: 2, extras: ['utility', 'store'], label: 'a generous 2 bed with 2 bathrooms' },
            { to: 150, beds: 3, baths: 2, extras: ['utility', 'store'], label: 'a 3 bed with an en-suite and a utility room' },
            { to: 180, beds: 4, baths: 2, extras: ['study', 'utility', 'wc'], separateKitchen: true, label: 'a 3 to 4 bed with a separate kitchen-dining and a study' },
            { to: 1e9, beds: 4, baths: 3, extras: ['study', 'dressing', 'utility', 'wc'], separateKitchen: true, label: 'a 4 bed with two en-suites, a dressing room and a large terrace' } ],
    living: [25, 45], outdoor: [8, 15] },
  office: { plateMin: 400, plateMax: 1000, tenants: [1, 3], density: [10, 12], meetingPer: 15, focusPer: 10, kitchenettePer: 40 },
};
export function buysFor(area) { return BLD.flats.buys.find(b => area < b.to) || BLD.flats.buys.at(-1); }
