// every constant is a knob, so the same form is a Mykonos caique (a double-ended fishing boat) at small knobs and a tanker or bulk carrier at large ones. Pure JavaScript on the hard kit's Part: a Worker, Node and the page. hullForm(P) -> { hbDeck(x), hbWL(x), hbBottom(x), deckY(x), deckSurfaceY(x, z), hbAt(x, y), stations(), bowX, sternX,... } ship-local metres: +x aft (the boat sails toward -x), +y up with the waterline at 0, +z to starboard hullLayout(P, F) -> { fittings: [{ part, params, at, rot, colour }], rails: [{ params, path }], pipes: [{ params, path }] } the deck kit placed by rules that scale with the boat hullInto(b, params, { labels: { topsides, bottom, boot, stripe, deck, fittings, rail, house, roof, glass, balc, water, boatHull,... the superstructure grammar rides on the same knobs: decks, windows, wheelhouse and wings, funnel, lifeboats, radar mast, railings, a tug's fender; hullLayout keeps the deck kit out of the house. sailing (kit/rig.js: masts, booms, standing rigging, sails set or furled; a fin keel and rudder; two hulls for a catamaran with a bridgedeck and a trampoline; members sloop, ketch, gulet, catamaran) and the ship's bow (kit/bow.js: anchor pockets, the name, mooring-deck openings; the band sweeping up at the bow).
import { Part, P as LAB, T as TM } from '../hard/kit.js';
import { kitInto } from './parts.js';
import { SUPER_SCHEMA, houseOf, superInto } from './superstructure.js';
import { RIG_SCHEMA, rigInto } from './rig.js';
import { bowInto } from './bow.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
const num = (d, desc, min, max, unit) => ({ type: 'number', default: d, min, max, desc, ...(unit ? { unit } : {}) });

export const HULL_SCHEMA = {
  length: num(290, 'length overall', 4, 420, 'm'), beam: num(45, 'beam', 1.2, 70, 'm'), draft: num(18, 'draft', 0.3, 26, 'm'), freeboard: num(6.7, 'deck height above the waterline amidships', 0.25, 16, 'm'),
  entrance: num(0.145, 'bow taper at the waterline, as a share of the length', 0.05, 0.5), run: num(0.234, 'stern taper at the waterline, as a share of the length', 0.05, 0.5),
  bowFull: num(1, 'bow fullness (1: a blunt Capesize nose, 0.3: a fine bow)', 0.25, 1.2), transom: num(0.45, 'stern width at the waterline over the beam (0: a canoe stern, double-ended)', 0, 1),
  flare: num(0.38, 'the deck fuller than the waterline at the ends', 0, 1), rake: num(0.012, 'stem rake: the bow at the waterline aft of the deck stem, as a share of the length', 0, 0.12),
  overhang: num(0.024, 'stern overhang above the waterline, as a share of the length', 0, 0.12), bilge: num(0.144, 'bilge radius over the smaller of half beam and draft', 0.05, 0.95),
  deadrise: num(0, 'rise of the bottom from the keel (0: flat, 0.6: a deep V)', 0, 0.9), keel: num(0, 'keel depth below the hull', 0, 2, 'm'), bulb: num(1, 'bulbous bow size (0: none)', 0, 1.5),
  sheer: num(0.9, 'deck rise at the bow', 0, 6, 'm'), sternSheer: num(0, 'deck rise at the stern', 0, 4, 'm'), camber: num(0.42, 'deck camber at the centre line', 0, 1.2, 'm'),
  forecastle: num(0.062, 'forecastle length, as a share of the length (0: none)', 0, 0.25), poop: num(0.152, 'poop deck length, as a share of the length (0: none)', 0, 0.35), step: num(2.6, 'forecastle and poop rise', 0, 6, 'm'),
  holds: { type: 'integer', default: 9, min: 0, max: 14, desc: 'cargo holds with hatch covers (0: none)' }, bulwark: num(1.2, 'bulwark height (the forecastle on a ship, all round on a boat)', 0, 2, 'm'),
  rails: { type: 'integer', default: 1, min: 0, max: 1, desc: 'railings along the deck edges (0 or 1)' }, stripe: num(0, 'a painted band below the sheer (0: none)', 0, 6, 'm'),
  boot: num(0.6, 'boot-topping band above the waterline', 0, 3, 'm'), mast: num(12, 'a pole mast at the bow (0: none)', 0, 30, 'm'),
  fine: num(-1, 'stem and stern drawn as fine raked lines (0: a ship\'s full ends, 1: a boat\'s; -1: automatic, fine on a small double-ended boat)', -1, 1),
  forefoot: num(-1, 'how far the keel sweeps up into the stem and sternpost (0: a ship\'s square forefoot; -1: automatic)', -1, 1),
  pipes: { type: 'integer', default: 1, min: 0, max: 1, desc: 'a ship without holds carries a tanker\'s cargo pipes along the deck (0 or 1)' },
  hulls: { type: 'integer', default: 1, min: 1, max: 2, desc: 'hulls: 1, or 2 for a catamaran (beam is then the overall beam)' }, net: { type: 'integer', default: 1, min: 0, max: 1, desc: 'a catamaran\'s trampoline net between the bows (0: the bridgedeck runs forward under the house instead, a fast ferry\'s)' }, demi: num(0.24, 'each hull\'s beam on a catamaran, as a share of the overall beam', 0.12, 0.45),
  fin: num(0, 'a fin keel with a bulb and a spade rudder, its depth below the hull (a sailing yacht; 0: none)', 0, 5, 'm'),
  sweep: num(0, 'the band under the sheer sweeps up toward the bow by', 0, 10, 'm'), anchors: { type: 'integer', default: 0, min: 0, max: 1, desc: 'anchor pockets in the bow with the anchors stowed (0 or 1)' },
  name: { type: 'integer', default: 0, min: 0, max: 12, desc: 'the ship\'s name in block letters on the bow (0: none; 1 to 12 from a list of island names)' },
  mooring: { type: 'integer', default: 0, min: 0, max: 4, desc: 'openings of the mooring deck in the bow, each side' },
  livery: { type: 'integer', default: 0, min: 0, max: 4, desc: 'a ferry line\'s name in big letters on the topsides (0: none; 1 to 4 from a list)' }, liveryAt: num(0.62, 'centre of the line\'s name, as a share of the length from the bow', 0.2, 0.85),
  port: { type: 'integer', default: 0, min: 0, max: 4, desc: 'the port of registry under the name at the stern (0: none; 1 to 4 from a list)' },
  bowPaint: num(0, 'the bow painted in the band\'s colour back to this share of the length, edged in the boot-topping\'s (0: none; a cruise ship\'s)', 0, 0.45),
  ramp: { type: 'integer', default: 0, min: 0, max: 2, desc: 'a stern door for vehicles: 0 none, 1 closed, 2 open with the ramp down' },
  ...SUPER_SCHEMA, ...RIG_SCHEMA,
};
/* five decks stepping in, the wheelhouse with wings to the side, the funnel on its casing aft, a lifeboat each side, the radar mast */
const HIS_HOUSE = { decks: 6, deckH: 2.9, houseAt: 0.89, houseLen: 0.062, houseW: 0.69, stepFore: 0.375, stepAft: 0.5, stepSide: 0.625, windows: 1, winPitch: 2.4, winW: 0.45, winH: 0.42, bridge: 1, bridgeLen: 0.62, wings: 1,
  funnel: 12, funnelAt: 0.8, funnelW: 0.168, funnels: 1, lifeboats: 1, boatDeck: 1, boatLen: 8.4, houseMast: 8, lip: 0.3 };
export const HULL_PRESETS = {
  caique: { length: 9.5, beam: 3.3, draft: 1.05, freeboard: 0.95, entrance: 0.4, run: 0.36, bowFull: 0.42, transom: 0, flare: 0.25, rake: 0.05, overhang: 0.05, bilge: 0.85, deadrise: 0.4, keel: 0.22, bulb: 0,
    sheer: 0.75, sternSheer: 0.4, camber: 0.07, forecastle: 0, poop: 0, step: 0, holds: 0, bulwark: 0.22, rails: 0, stripe: 0.14, boot: 0.12, mast: 4.2 },
  trawler: { length: 24, beam: 7, draft: 2.8, freeboard: 1.6, entrance: 0.3, run: 0.3, bowFull: 0.6, transom: 0.7, flare: 0.4, rake: 0.04, overhang: 0.02, bilge: 0.45, deadrise: 0.25, keel: 0.4, bulb: 0,
    sheer: 1.4, sternSheer: 0.3, camber: 0.15, forecastle: 0.16, poop: 0, step: 1.2, holds: 1, bulwark: 0.9, rails: 0, stripe: 0, boot: 0.3, mast: 8 },
  tanker: { length: 250, beam: 44, draft: 15, freeboard: 5.2, entrance: 0.16, run: 0.25, bowFull: 0.95, transom: 0.4, flare: 0.36, rake: 0.012, overhang: 0.024, bilge: 0.15, deadrise: 0, keel: 0, bulb: 1,
    sheer: 0.8, sternSheer: 0, camber: 0.4, forecastle: 0.06, poop: 0.15, step: 2.6, holds: 0, bulwark: 1.2, rails: 1, stripe: 0, boot: 0.5, mast: 11 },
  carrier: { ...Object.fromEntries(Object.entries(HULL_SCHEMA).map(([k, d]) => [k, d.default])), ...HIS_HOUSE },
  // one hull and one house grammar, four members
  ferry: { length: 112, beam: 19, draft: 4.6, freeboard: 5.6, entrance: 0.2, run: 0.22, bowFull: 0.5, transom: 0.85, flare: 0.45, rake: 0.035, overhang: 0.012, bilge: 0.16, deadrise: 0.05, keel: 0, bulb: 0.45,
    sheer: 1.3, sternSheer: 0.2, camber: 0.25, forecastle: 0.11, poop: 0, step: 2.6, holds: 0, pipes: 0, bulwark: 1.1, rails: 1, stripe: 1.4, boot: 0.6, mast: 7, fine: 0, forefoot: 0,
    decks: 5, deckH: 2.8, houseAt: 0.53, houseLen: 0.66, houseW: 0.97, stepFore: 2.6, stepAft: 5, stepSide: 0.25, rakeFore: 0.45, roundFore: 0.75, roundAft: 0.05, windows: 1, winPitch: 2.2, winW: 0.58, winH: 0.42,
    bridge: 1, bridgeLen: 0.32, wings: 1, funnel: 6.5, funnelAt: 0.3, funnelW: 0.2, funnelRake: 0.25, funnels: 1, lifeboats: 3, boatDeck: 1, boatLen: 7.6, houseMast: 6, lip: 0.35, railStyle: 0, ports: 1, portPitch: 2.2, portW: 0.5 },
  yacht: { length: 26, beam: 6.2, draft: 1.7, freeboard: 2, entrance: 0.46, run: 0.3, bowFull: 0.32, transom: 0.86, flare: 0.5, rake: 0.1, overhang: 0.008, bilge: 0.3, deadrise: 0.5, keel: 0, bulb: 0,
    sheer: 0.7, sternSheer: 0, camber: 0.12, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0, rails: 1, stripe: 0.45, boot: 0.14, mast: 0, fine: 1, forefoot: 0.45,
    decks: 2, deckH: 2.3, houseAt: 0.56, houseLen: 0.56, houseW: 0.84, stepFore: 2.6, stepAft: 2.2, stepSide: 0.3, rakeFore: 1, roundFore: 1.4, roundAft: 0.2, windows: 2, winPitch: 2.4, winW: 0.8, winH: 0.46,
    bridge: 0, wings: 0, funnel: 0, lifeboats: 0, houseMast: 2.4, lip: 0.5, railStyle: 1 },
  tug: { length: 30, beam: 10.5, draft: 4, freeboard: 1.7, entrance: 0.34, run: 0.32, bowFull: 0.78, transom: 0.62, flare: 0.5, rake: 0.04, overhang: 0.03, bilge: 0.45, deadrise: 0.18, keel: 0.5, bulb: 0,
    sheer: 1.7, sternSheer: 0.25, camber: 0.16, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0.95, rails: 0, stripe: 0, boot: 0.45, mast: 0, fine: 0, forefoot: 0,
    decks: 3, deckH: 2.5, houseAt: 0.4, houseLen: 0.36, houseW: 0.62, stepFore: 0.6, stepAft: 3.2, stepSide: 0.45, rakeFore: 0, roundFore: 0.25, roundAft: 0.1, windows: 1, winPitch: 1.5, winW: 0.42, winH: 0.4,
    bridge: 1, bridgeLen: 0.62, wings: 0, funnel: 3, funnelAt: 0.42, funnelW: 0.15, funnelRake: 0.12, funnels: 2, lifeboats: 0, houseMast: 4.6, lip: 0.22, railStyle: 0, fender: 0.36, tow: 1 },
  cruise: { length: 250, beam: 32, draft: 8, freeboard: 10.5, entrance: 0.22, run: 0.2, bowFull: 0.5, transom: 0.92, flare: 0.4, rake: 0.035, overhang: 0.025, bilge: 0.12, deadrise: 0.02, keel: 0, bulb: 0.8,
    sheer: 1.6, sternSheer: 0.3, camber: 0.3, forecastle: 0.09, poop: 0, step: 2.8, holds: 0, pipes: 0, bulwark: 1.2, rails: 1, stripe: 0, boot: 0.8, mast: 0, fine: 0, forefoot: 0,
    decks: 12, deckH: 2.9, houseAt: 0.53, houseLen: 0.8, houseW: 1, stepFore: 1.1, stepAft: 3, stepSide: 0, rakeFore: 0.3, roundFore: 0.9, roundAft: 0.1, windows: 3, winPitch: 3.4, winW: 0.86, winH: 0.62,
    bridge: 1, bridgeLen: 0.12, wings: 1, funnel: 11, funnelAt: 0.3, funnelW: 0.24, funnelRake: 0.2, funnels: 1, lifeboats: 9, boatDeck: 2, boatLen: 10, houseMast: 9, lip: 0.7, railStyle: 2, ports: 3, portPitch: 3.4, portW: 0.42 },
  // the same hull and house grammar with a rig (kit/rig.js)
  sloop: { length: 12, beam: 3.9, draft: 0.55, freeboard: 1.15, entrance: 0.42, run: 0.4, bowFull: 0.35, transom: 0.72, flare: 0.35, rake: 0.08, overhang: 0.04, bilge: 0.45, deadrise: 0.3, keel: 0, bulb: 0,
    sheer: 0.25, sternSheer: 0.05, camber: 0.1, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0.06, rails: 1, stripe: 0.12, boot: 0.1, mast: 0, fine: 1, forefoot: 0.3, fin: 1.5,
    decks: 1, deckH: 0.75, houseAt: 0.5, houseLen: 0.32, houseW: 0.6, stepFore: 0, stepAft: 0, stepSide: 0, rakeFore: 1.2, roundFore: 0.5, roundAft: 0.1, windows: 2, winPitch: 1.2, winW: 0.8, winH: 0.4,
    bridge: 0, wings: 0, funnel: 0, lifeboats: 0, houseMast: 0, lip: 0.05, railStyle: 1, roofRail: 0,
    masts: 1, mastH: 16, mastAt: 0.4, boom: 0.38, boomH: 0.95, fraction: 0.88, jib: 2, sails: 2, sheet: 18, spreaders: 2, spars: 0, heel: 14 },
  ketch: { length: 18, beam: 5, draft: 0.8, freeboard: 1.4, entrance: 0.42, run: 0.38, bowFull: 0.4, transom: 0.6, flare: 0.35, rake: 0.09, overhang: 0.06, bilge: 0.5, deadrise: 0.35, keel: 0, bulb: 0,
    sheer: 0.45, sternSheer: 0.12, camber: 0.12, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0.18, rails: 1, stripe: 0.16, boot: 0.12, mast: 0, fine: 1, forefoot: 0.35, fin: 1.9,
    decks: 1, deckH: 0.9, houseAt: 0.5, houseLen: 0.36, houseW: 0.6, stepFore: 0, stepAft: 0, stepSide: 0, rakeFore: 1, roundFore: 0.4, roundAft: 0.2, windows: 1, winPitch: 0.9, winW: 0.6, winH: 0.4,
    bridge: 0, wings: 0, funnel: 0, lifeboats: 0, houseMast: 0, lip: 0.06, railStyle: 1, roofRail: 0,
    masts: 2, mastH: 21, mastAt: 0.36, mizzenAt: 0.8, mizzenH: 0.68, boom: 0.33, boomH: 1.2, fraction: 1, jib: 2, sails: 2, sheet: 22, spreaders: 2, spars: 0, heel: 11 },
  gulet: { length: 26, beam: 6.8, draft: 2.2, freeboard: 1.5, entrance: 0.36, run: 0.3, bowFull: 0.45, transom: 0.55, flare: 0.4, rake: 0.1, overhang: 0.07, bilge: 0.55, deadrise: 0.35, keel: 0.4, bulb: 0,
    sheer: 1.6, sternSheer: 0.6, camber: 0.15, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0.55, rails: 0, stripe: 0.18, boot: 0.15, mast: 0, fine: 1, forefoot: 0.5,
    decks: 1, deckH: 1.8, houseAt: 0.55, houseLen: 0.36, houseW: 0.62, stepFore: 0, stepAft: 0, stepSide: 0, rakeFore: 0.1, roundFore: 0.3, roundAft: 0.1, windows: 1, winPitch: 1.3, winW: 0.55, winH: 0.4,
    bridge: 0, wings: 0, funnel: 0, lifeboats: 0, houseMast: 0, lip: 0.12, railStyle: 0,
    masts: 2, mastH: 22, mastAt: 0.3, mizzenAt: 0.66, mizzenH: 0.72, boom: 0.3, boomH: 1.6, fraction: 1, bowsprit: 4, jib: 1, sails: 1, spreaders: 1, spars: 1, awning: 0.22 },
  catamaran: { length: 14, beam: 7.6, hulls: 2, demi: 0.24, draft: 0.9, freeboard: 1.5, entrance: 0.45, run: 0.35, bowFull: 0.3, transom: 0.6, flare: 0.15, rake: 0.01, overhang: 0.01, bilge: 0.6, deadrise: 0.45, keel: 0.25, bulb: 0,
    sheer: 0.2, sternSheer: 0, camber: 0.04, forecastle: 0, poop: 0, step: 0, holds: 0, pipes: 0, bulwark: 0, rails: 1, stripe: 0.08, boot: 0.1, mast: 0, fine: 1, forefoot: 0.4,
    decks: 1, deckH: 1.9, houseAt: 0.56, houseLen: 0.4, houseW: 0.85, stepFore: 0, stepAft: 0, stepSide: 0, rakeFore: 0.5, roundFore: 0.25, roundAft: 0, windows: 2, winPitch: 2, winW: 0.8, winH: 0.45,
    bridge: 0, wings: 0, funnel: 0, lifeboats: 0, houseMast: 0, lip: 0.35, railStyle: 1, roofRail: 0,
    masts: 1, mastH: 18, mastAt: 0.42, boom: 0.4, boomH: 1.0, fraction: 0.9, jib: 1, sails: 2, sheet: 14, spreaders: 2, spars: 0, heel: 3 },
};
// a tall dark hull with a white strake under the sheer, the line's name amidships, a stern door, a yellow funnel with an emblem, the lifeboats under the deck above
Object.assign(HULL_PRESETS.ferry, { freeboard: 8.5, stripe: 2.6, anchors: 1, name: 1, mooring: 2, sweep: 3, frontGlaze: 1, livery: 1, ramp: 1, emblem: 1, boatRoof: 1 });
Object.assign(HULL_PRESETS.cruise, { anchors: 1, name: 6, mooring: 3, stripe: 1.1, sweep: 5, frontGlaze: 1 });
// both re-read from photos. A Greek ro-pax is 120 to 200 m by 20 to 30 m and 5 to 7 times longer than it stands above the water: the dark hull is the dominant mass, a white strake with a row of windows, three decks of white house over most of the length (a dark glass band, a deck of windows, the bridge deck with the lifeboats and the top house aft to the funnel), stepping down aft to open decks, one big swept funnel well aft, the line's name aft of amidships (Blue Star Delos, 145 m). A cruise ship: 272 m, a white hull with rows of small windows, a painted bow, a red line at the waterline; a continuous row of big orange lifeboats set into the lowest deck under seven balcony decks (each cabin a bay), the bridge deck with its wing cabs past the side, three dark-glass decks set well back above it, the pool deck, a slide, domes and a winged funnel; the balcony decks step back toward a rounded stern.
HULL_PRESETS.ferry = { ...HULL_PRESETS.ferry, length: 145, beam: 23.2, draft: 6.2, freeboard: 11.2, entrance: 0.26, run: 0.22, bowFull: 0.45, transom: 0.86, flare: 0.55, rake: 0.07, overhang: 0.01, bulb: 0.4,
  sheer: 2.2, sternSheer: 0.3, forecastle: 0, step: 0, stripe: 3, sweep: 2.5, boot: 0.8, mast: 4, fine: 0.4, forefoot: 0, name: 1, port: 1, livery: 1, liveryAt: 0.68,
  decks: 3, deckH: 3.1, houseAt: 0.575, houseLen: 0.81, houseW: 0.98, stepFore: 0.8, stepAft: 9, stepSide: 0, stepFrom: 3, stepForeTop: 0.2, stepAftTop: 30, rakeFore: 0.35, roundFore: 0.8, roundAft: 0.35,
  windows: 1, winPitch: 2, winW: 0.62, winH: 0.46, recess: 0.12, mullion: 1.6, band: 1, frontGlaze: 1, bridge: 0, bridgeDeck: 3, wings: 1, wingOut: 0.8,
  funnel: 9.5, funnelShape: 1, funnelLen: 17, funnelW: 0.32, funnelRake: 0.5, funnelAt: 0.253, exhausts: 5, emblem: 1,
  lifeboats: 2, boatDeck: 2, boatLen: 8.6, boatAt: 0.86, boatGap: 0.3, bay: 3.2, boatRoof: 0, houseMast: 7, lip: 0.3, railStyle: 0, ports: 1, portPitch: 2, portW: 0.5 };
HULL_PRESETS.cruise = { ...HULL_PRESETS.cruise, length: 272, beam: 35.5, draft: 8.2, freeboard: 11.5, entrance: 0.24, run: 0.22, bowFull: 0.5, transom: 0.9, flare: 0.42, rake: 0.05, overhang: 0.022, bulb: 0.8,
  sheer: 2.4, sternSheer: 0.4, forecastle: 0, step: 0, stripe: 0.4, sweep: 0, boot: 0.7, fine: 0.35, forefoot: 0, name: 6, port: 4, mooring: 3, bowPaint: 0.3,
  decks: 12, deckH: 2.9, houseAt: 0.565, houseLen: 0.81, houseW: 0.99, stepFore: 0.4, stepAft: 1.3, stepSide: 0, stepFrom: 10, stepForeTop: 9, stepAftTop: 8, rakeFore: 0.06, roundFore: 1, roundAft: 0.6,
  windows: 1, winPitch: 3.6, winW: 0.72, winH: 0.5, recess: 0.12, mullion: 2.2, bandTop: 3, balconies: 7, balcFrom: 2, balcDepth: 1.8, frontGlaze: 1, bridge: 0, bridgeDeck: 9, wings: 1, wingOut: 2.2,
  funnel: 17, funnelShape: 2, funnelLen: 0, funnelW: 0.2, funnelRake: 0.45, funnelAt: 0.215, exhausts: 2, emblem: 0,
  lifeboats: 13, boatDeck: 0, boatLen: 9.8, boatAt: 0.5, boatGap: 0.13, bay: 5.2, houseMast: 7, lip: 0.4, railStyle: 3, ports: 3, portPitch: 2.4, portW: 0.42, pool: 2, slide: 1, domes: 4 };
HULL_PRESETS.tanker = { ...HULL_PRESETS.tanker, ...HIS_HOUSE };
/*
 * variations of the members that are more than a recolour, as knobs (and paint as the Library's colour knobs): the Library lists them, the harvest page draws them (?vary=)
 * a wave-piercing high-speed catamaran: two slim hulls, the bridgedeck run forward under a long low house with a raked rounded nose,
 * dark window bands, a flat roof with a short upper deck and the wheelhouse, no rig
 */
export const VESSEL_VARIATIONS = {
  catamaran: { 'high-speed': { about: 'A wave-piercing high-speed catamaran, 86 m (Seajets photos): two slim hulls, the bridgedeck run forward under a long low house with a raked rounded nose, dark window bands, a flat roof with the upper deck and wheelhouse set back.',
    length: 86, beam: 24, demi: 0.2, draft: 3.4, freeboard: 4.6, entrance: 0.5, run: 0.3, bowFull: 0.3, transom: 0.9, flare: 0.12, rake: 0.06, overhang: 0.01, bilge: 0.5, deadrise: 0.5, keel: 0, sheer: 0.8, camber: 0.05,
    rails: 0, bulwark: 0, stripe: 0.9, boot: 0.35, fine: 1, forefoot: 0.3, net: 0, masts: 0, sails: 0, heel: 0,
    decks: 3, deckH: 3.1, houseAt: 0.555, houseLen: 0.85, houseW: 1, stepFore: 14, stepAft: 22, stepSide: 1.2, rakeFore: 1.4, roundFore: 1.9, roundAft: 0.12, windows: 2, winH: 0.38, frontGlaze: 1, recess: 0.08,
    bridge: 1, bridgeLen: 0.22, wings: 0, funnel: 0, lifeboats: 0, houseMast: 4, lip: 0.2, railStyle: 1, roofRail: 1,
    hullColour: '#f4f4f1', stripeColour: '#1f2f6b', bottomColour: '#2a2f35', houseColour: '#f4f4f1' } },
};
/** the vessel family's paint (boat.js colours): topsides, stripe, boot, bottom, deck, house, roof, glass, funnel, soot, lifeboat, fender, fittings, rail */
export const VESSEL_COLOURS = {
  ferry: { topsides: '#1b3474', stripe: '#f1f0eb', boot: '#b0302a', bottom: '#8a2a22', deck: '#5f6f68', house: '#f4f3ef', roof: '#b4bcb8', glass: '#151d24', funnel: '#f0b21c', soot: '#2b2d30', lifeboat: '#ef6b1d', boatHull: '#f1efe9', fittings: '#c9cbc6', rail: '#e8e8e4', finish: 'enamel' },
  yacht: { topsides: '#f4f3ef', stripe: '#2b3138', boot: '#2b3138', bottom: '#20262c', deck: '#a8865e', house: '#f4f3ef', roof: '#e9e7e1', glass: '#141b22', fittings: '#cfd3d6', rail: '#d7dadc', finish: 'gelcoat' },
  tug: { topsides: '#25282c', stripe: '#d8d8d2', boot: '#c23b2a', bottom: '#7a2420', deck: '#6f2d26', house: '#ecebe5', roof: '#8f948f', glass: '#1c2730', funnel: '#c23b2a', soot: '#16181a', fender: '#151515', fittings: '#8c918d', rail: '#d8d8d2' },
  cruise: { topsides: '#f3f3f0', stripe: '#1d2f5e', boot: '#b3262a', bottom: '#8a2422', deck: '#8a948f', house: '#f5f5f2', roof: '#9dbccb', glass: '#1d2a33', balc: '#3a5a6c', water: '#2aa5c8',
    funnel: '#c62a2f', soot: '#1d2f5e', lifeboat: '#ef6a1f', boatHull: '#f1f0eb', fittings: '#d4d6d2', rail: '#9a6a42', railFinish: 'timber', finish: 'enamel' },
  sloop: { topsides: '#f2f1ec', stripe: '#1d3a5f', boot: '#1d3a5f', bottom: '#22303d', deck: '#b89a6e', house: '#f2f1ec', roof: '#e6e2d8', glass: '#141b22', fittings: '#cfd3d6', rail: '#d7dadc', spar: '#c3c7ca', sail: '#f1ede2', seam: '#d8d0bd', cover: '#1f3550', finish: 'gelcoat' },
  ketch: { topsides: '#1f3a33', stripe: '#d9c27a', boot: '#e8e4da', bottom: '#7a2420', deck: '#b08d62', house: '#e9e5da', roof: '#d9d4c6', glass: '#141b22', fittings: '#cfd3d6', rail: '#c9c2b0', spar: '#b8bcbf', sail: '#efe9dc', seam: '#d5ccb8', cover: '#2a4a3c', finish: 'gelcoat' },
  gulet: { topsides: '#6e4126', stripe: '#e8e2d2', boot: '#e8e2d2', bottom: '#2c4f6b', deck: '#b08d62', house: '#7a4a2a', roof: '#b08d62', glass: '#1c2730', fittings: '#c9c2b0', rail: '#7a4a2a', spar: '#8a5a32', sail: '#efe9db', seam: '#d6cdb8', cover: '#d9ccb0', finish: 'timber' },
  catamaran: { topsides: '#f3f3f0', stripe: '#5b6770', boot: '#5b6770', bottom: '#2a2f35', deck: '#e6e4de', house: '#f3f3f0', roof: '#e9e8e3', glass: '#141b22', fittings: '#cfd3d6', rail: '#d7dadc', spar: '#c3c7ca', sail: '#ecebe6', seam: '#cfcabd', cover: '#4d555c', finish: 'gelcoat' },
};
export function validateHull(params = {}) {
  const out = {}; for (const [k, d] of Object.entries(HULL_SCHEMA)) { let v = +(params[k] ?? d.default); if (!Number.isFinite(v)) v = d.default; v = clamp(v, d.min, d.max); out[k] = d.type === 'integer' ? Math.round(v) : v; }
  out.beam = Math.min(out.beam, out.length * 0.6); out.draft = Math.min(out.draft, out.beam * 0.9); return out;
}
/** the wake a boat of these knobs leaves (sea.follow(obj, wakeOf(P))) */
export const wakeOf = (P) => ({ width: P.beam, length: P.length });

export function hullForm(params) {
  const P = validateHull(params), L = P.length, twin = P.hulls > 1, H = (twin ? P.beam * P.demi : P.beam) / 2, bowX = -L / 2, sternX = L / 2;      // a catamaran: the form is one hull's
  const boat = P.length < 40 && P.transom < 0.05, fine = P.fine < 0 ? (boat ? 1 : 0) : P.fine, foot = P.forefoot < 0 ? (boat ? 0.8 : 0) : P.forefoot;
  const wlTip = bowX + P.rake * L, wlEnd = sternX - P.overhang * L, entWL = P.entrance * L, runWL = P.run * L, entDk = entWL * (1 - 0.5 * P.flare), runDk = runWL * (1 - 1.2 * P.flare * (1 - P.transom * 0.3));
  const trDk = P.transom > 0 ? P.transom + (1 - P.transom) * P.flare * 1.6 : 0, e2 = 0.55 / P.bowFull, endR = Math.max(0.014 * L, P.transom > 0 ? 0.3 : 0.001);
  const fcsleEnd = bowX + P.forecastle * L, poopStart = sternX - P.poop * L, R = P.bilge * Math.min(H, P.draft);
  const sternRound = (x, end, hb) => (x > end - endR ? hb * Math.sqrt(Math.max(0, 1 - ((x - (end - endR)) / endR) ** 2)) : hb);
  const hbWL = (x) => {
    if (x <= wlTip || x >= wlEnd) return 0; let hb = H; const s = (x - wlTip) / entWL;
    if (s < 1) hb = H * Math.pow(1 - Math.pow(1 - s, 2.2), e2);
    const t = clamp((x - (wlEnd - runWL)) / runWL, 0, 1); if (t > 0) hb *= 1 - (1 - P.transom) * Math.pow(t, P.transom > 0 ? 1.8 : 1.3);
    return Math.max(0, sternRound(x, wlEnd, hb));
  };
  const hbDeck0 = (x) => {
    if (x <= bowX || x >= sternX) return 0; let hb = H; const s = (x - bowX) / entDk;
    if (s < 1) hb = H * Math.pow(1 - Math.pow(1 - s, 2.4), e2 * 0.91);
    const t = clamp((x - (sternX - runDk)) / runDk, 0, 1); if (t > 0) hb *= 1 - (1 - trDk) * Math.pow(t, trDk > 0 ? 2 : 1.3);
    return Math.max(0, sternRound(x, sternX, hb));
  };
  const botTip = wlTip + entWL * 0.18, botFore = entWL * 1.2, botAft = runWL * 1.35;
  const hbBottom = (x) => {
    if (x <= botTip) return 0; let hb = H; const s = (x - botTip) / botFore;
    if (s < 1) hb = H * Math.pow(1 - (1 - s) * (1 - s), 0.7);
    const t = clamp((x - (wlEnd - botAft)) / botAft, 0, 1); hb *= 1 - Math.pow(t, 1.5);
    return Math.max(0, hb);
  };
  const deckY = (x) => {
    let y = P.freeboard; const fb = clamp((0.1 * L - x) / (0.1 * L - bowX), 0, 1), fs = clamp((x - 0.1 * L) / (sternX - 0.1 * L), 0, 1);
    y += P.sheer * fb * fb + P.sternSheer * fs * fs;
    if (P.forecastle > 0) y += P.step * (1 - smooth(fcsleEnd - 0.25, fcsleEnd + 0.25, x));
    if (P.poop > 0) y += P.step * smooth(poopStart - 0.25, poopStart + 0.25, x);
    return y;
  };
  const deckSurfaceY = (x, z) => { const hb = Math.max(hbDeck(x), 0.01), f = clamp(Math.abs(z) / hb, 0, 1); return deckY(x) + P.camber * (1 - f * f); };
  // a boat's ends (fine > 0): the keel sweeps up into the stem and the sternpost (the forefoot), and above the water the stem rakes forward in a curve from the waterline to the stem head
  const footF = foot * 0.3 * L, footA = foot * 0.26 * L, dB = deckY(bowX), dS = deckY(sternX);
  const draftAt = (x) => { if (!(foot > 0)) return P.draft; const u = clamp((x - wlTip) / Math.max(footF, 1e-6), 0, 1), w = P.transom < 0.05 ? clamp((wlEnd - x) / Math.max(footA, 1e-6), 0, 1) : 1, k = Math.min(Math.sqrt(1 - (1 - u) ** 2), Math.sqrt(1 - (1 - w) ** 2)); return Math.max(P.draft * k, 0.002); };
  const stemX = (y) => wlTip + (bowX - wlTip) * (1 - Math.pow(1 - clamp(y / dB, 0, 1), 1.5)), sternPostX = (y) => wlEnd + (sternX - wlEnd) * (1 - Math.pow(1 - clamp(y / dS, 0, 1), 1.5));
  const endK = (x, y) => { if (!(fine > 0) || y < 0) return 1; const run = 0.035 * L, a = clamp((x - stemX(y)) / run, 0, 1), b2 = P.transom < 0.05 ? clamp((sternPostX(y) - x) / run, 0, 1) : 1; return 1 - fine + fine * Math.sqrt(Math.min(a, b2)); };
  const hbDeck = fine > 0 ? (x) => hbDeck0(x) * endK(x, deckY(x)) : hbDeck0;
  const inv = (g) => 1 - Math.pow(1 - clamp(g, 0, 1), 1 / 1.5), endY = (x) => (!(fine > 0) ? -Infinity : x < wlTip ? inv((x - wlTip) / (bowX - wlTip)) * dB : P.transom < 0.05 && x > wlEnd ? inv((x - wlEnd) / (sternX - wlEnd)) * dS : -Infinity);      // the stem line's height at x: a section there starts at it      // the deck edge follows the raked stem
  // the flare runs from the waterline to the sheer line without the forecastle and poop steps: above it the side stands straight
  const sheerY = (x) => { const fb = clamp((0.1 * L - x) / (0.1 * L - bowX), 0, 1), fs = clamp((x - 0.1 * L) / (sternX - 0.1 * L), 0, 1); return P.freeboard + P.sheer * fb * fb + P.sternSheer * fs * fs; };
  const hbAt = (x, y) => {
    if (y >= 0) { const f = clamp(y / sheerY(x), 0, 1); return (hbWL(x) + (hbDeck0(x) - hbWL(x)) * Math.pow(f, 0.8)) * endK(x, y); }
    const f = clamp(-y / draftAt(x), 0, 1); return hbWL(x) + (hbBottom(x) - hbWL(x)) * Math.pow(f, 1.6);
  };
  /** stations along the hull: dense at the ends and at the deck steps */
  const stations = (q = 1) => {
    const xs = []; let x = bowX;
    while (x < sternX) { xs.push(x); const u = Math.min(x - bowX, sternX - x) / L; x += Math.max(u < 0.03 ? L / 700 : u < 0.15 ? L / 260 : L / 100, 0.045) / q; }
    xs.push(sternX); for (const s of [P.forecastle > 0 ? fcsleEnd : null, P.poop > 0 ? poopStart : null]) if (s != null) xs.push(s - 0.3, s - 0.25, s, s + 0.25, s + 0.3);
    return [...new Set(xs.map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  };
  // the band under the sheer, sweeping up toward the bow (never into the deck edge)
  // with a sweep the band's top follows the deck edge (over the forecastle too) and its lower edge rises toward the bow, so a ferry's white strake meets the stem and a liner's band tapers there
  const stripeAt = (x) => { if (!(P.stripe > 0)) return null; if (!(P.sweep > 0)) return [Math.max(P.freeboard - 0.08 - P.stripe, P.boot + 0.05), P.freeboard - 0.08];
    const fb = clamp((0.1 * L - x) / (0.1 * L - bowX), 0, 1), hi = deckY(x) - 0.12; return [Math.min(Math.max(P.freeboard - 0.08 - P.stripe + P.sweep * fb * fb, P.boot + 0.05), hi - 0.15), hi]; };
  // a catamaran: two hulls off the centre line by `off`, the bridgedeck between them from forward of the house to the stern, a trampoline forward of it
  const off = twin ? P.beam / 2 - H : 0, bx0 = P.net === 0 && P.decks > 0 ? clamp(bowX + (P.houseAt - P.houseLen / 2) * L - 0.01 * L, bowX + 0.05 * L, sternX - 0.2 * L) : clamp(bowX + (P.decks > 0 ? P.houseAt - P.houseLen / 2 : 0.35) * L - 0.05 * L, bowX + 0.2 * L, sternX - 0.2 * L), bx1 = sternX - 0.03 * L;
  const hbPlan = twin ? (x) => { const h = hbDeck(x); return h > 0 ? off + h : 0; } : hbDeck;
  const topY = twin ? (x, z) => { const az = Math.abs(z), dz = az - off; if (Math.abs(dz) <= hbDeck(x)) return deckSurfaceY(x, dz); return x >= bx0 && x <= bx1 && az < off ? deckY(x) : deckY(x) - 0.15; } : deckSurfaceY;
  return { P, L, H, bowX, sternX, wlTip, wlEnd, fcsleEnd, poopStart, R, hbWL, hbDeck, hbBottom, deckY, deckSurfaceY, hbAt, stations, draftAt, endY, fine, foot, stripeAt, twin: off, hbPlan, topY, bridge: twin ? { x0: bx0, x1: bx1 } : null };
}

/** one half-section (z >= 0) from the deck edge to the keel; rows at the waterline, the boot top and the stripe so the paint lines are straight */
function profile(F, x, q) {
  const P = F.P, Dx = F.draftAt(x), Rx = F.R * Math.min(1, Dx / P.draft), top = F.deckY(x), yb = -Dx + Rx, n = Math.max(8, Math.round(22 * q)), ys = [];
  for (let i = 0; i <= n; i++) ys.push(top + (yb - top) * (i / n));
  const sb = F.stripeAt(x); for (const y of [0, P.boot, sb?.[1], sb?.[0]]) if (y != null && y < top - 0.02 && y > yb + 0.02) ys.push(y);
  ys.sort((a, b) => b - a);
  const pts = ys.map((y) => [Math.max(0, F.hbAt(x, y)), y]), zB = Math.max(0, F.hbAt(x, yb)), zc = zB - Rx;
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push([Math.max(0, zc + Rx * Math.cos(a)), yb - Rx * Math.sin(a)]); }
  const zf = Math.max(0, Math.min(zc, F.hbBottom(x))); for (let i = 1; i <= 3; i++) pts.push([zf * (1 - i / 3), -Dx]);
  if (P.deadrise > 0) for (const p of pts) if (p[1] < 0) p[1] += P.deadrise * p[0] * clamp(-p[1] / Dx, 0, 1) * 0.8;
  const yc = F.endY(x); if (yc > -Infinity) for (const p of pts) if (p[1] < yc) { p[1] = yc; p[0] = Math.max(0, F.hbAt(x, yc)); }      // beyond the waterline's ends the section starts at the stem line, so no flat panel stands on the centre line
  return pts;
}

/** the deck kit placed by rules that scale with the boat: a ship's fittings at full size, a small boat's cleats and samson post */
export function hullLayout(params, F = hullForm(params)) {
  const P = F.P, L = P.length, fit = [], rails = [], pipes = [], ship = L >= 60, k = clamp(L / 120, 0.35, 1), dy = (x, z) => F.deckSurfaceY(x, z);
  const put = (part, params2, x, z, ry = 0, colour = '#8c918d', y) => fit.push({ part, params: params2, at: [x, y ?? dy(x, z), z], rot: [0, ry, 0], colour });
  const edge = (x, inset) => Math.max(0, F.hbDeck(x) - inset);
  if (ship) {
    const a = F.fcsleEnd + 0.04 * L, b2 = F.poopStart - 0.02 * L, n = P.holds, pitch = n ? (b2 - a) / n : 0, wid = Math.min(0.45 * P.beam, P.beam - 6);
    for (let i = 0; i < n; i++) { const x = a + pitch * (i + 0.5), hz = Math.min(wid / 2, edge(x, 3)); put('hatchCover', { length: pitch * 0.66, width: hz * 2, coaming: 2.1 }, x, 0, 0, '#7d3429', F.deckY(x) - 0.15);
      for (const s of [-1, 1]) put('ladder', { height: 2.6, width: 0.45 }, x - pitch * 0.33 - 0.32, s * (hz - 2.5), -Math.PI / 2, '#b9b8b0'); }
    const cross = n ? Array.from({ length: n + 1 }, (_, i) => a + pitch * i) : ((m) => Array.from({ length: m }, (_, i) => a + ((b2 - a) * (i + 0.5)) / m))(Math.max(2, Math.round((b2 - a) / 24)));
    for (const [i, x] of cross.entries()) {
      if (x < F.fcsleEnd + 2 || x > F.poopStart - 2) continue; const W = edge(x, 2.5);
      for (const s of [-1, 1]) {
        put('mushroom', { height: 0.9, stem: 0.18, cap: 0.43 }, x + 1.8, s * W * 0.58, 0, '#d8d8d2'); put('gooseneck', {}, x + 0.4, s * W * 0.83, i * 1.7 + s, '#8c918d');
        put('hydrant', {}, x + 2.2, s * W * 0.16, 0, '#a33a2a'); put('hatch', { size: 1.2 }, x - 1.2, s * W * 0.29, 0, '#5f6d63');
      }
      if (i % 2 === 0) put('lightPost', { height: 4 }, x, 0, 0, '#d8d8d2');
    }
    const fc = Math.max(P.forecastle, 0.06) * L, fx = (u) => F.bowX + u * fc, bowW = (x) => edge(x, 1.2);
    if (n === 0 && P.pipes) { const y = (x) => F.deckY(x) + 1.4, xs = [a, b2], mid = (a + b2) / 2, W = edge(mid, 3);
      for (const z of [-1.8, -0.6, 0.6, 1.8].map((v) => v * k)) pipes.push({ params: { radius: 0.24 * k, supportEvery: 4, flangeEvery: 12 }, path: xs.map((x) => [x, y(x), z]) });
      for (const s of [-1, 1]) pipes.push({ params: { radius: 0.2 * k, supportEvery: 3, flangeEvery: 0 }, path: [[mid, F.deckY(mid), s * W * 0.85], [mid, y(mid) + 0.5, s * W * 0.85], [mid, y(mid) + 0.5, s * 2.6 * k], [mid + 2, y(mid), s * 2.6 * k]] }); }
    for (const s of [-1, 1]) {
      if (!F.twin) {      // a ship's forward mooring gear; a fast catamaran's bows are clean
        put('windlass', { size: k }, fx(0.64), s * 4 * k, s > 0 ? 0 : Math.PI, '#5f6d63'); put('winch', { length: 5.2 * k }, fx(0.84), s * bowW(fx(0.84)) * 0.6, Math.PI / 2, '#5f6d63');
        put('bollard', { radius: 0.28 * k, height: 0.8 * k, spacing: 1.2 * k }, fx(0.27), s * bowW(fx(0.27)) * 0.5, s * 0.9, '#8c918d'); put('fairlead', { width: 1.8 * k }, fx(0.13), s * bowW(fx(0.13)) * 0.45, s * 0.6, '#8c918d');
        put('mushroom', {}, fx(0.42), s * 1.6 * k, 0, '#d8d8d2');
      }
      const ax = F.sternX - 9 * k; put('winch', { length: 5.2 * k }, ax, s * edge(ax, 1) * 0.4, Math.PI / 2, '#5f6d63'); put('bollard', { radius: 0.28 * k, height: 0.8 * k, spacing: 1.2 * k }, ax + 4.5 * k, s * edge(ax + 4.5 * k, 1) * 0.65, -s * 0.8, '#8c918d');
      put('fairlead', { width: 1.8 * k }, ax + 7 * k, s * edge(ax + 7 * k, 1) * 0.5, -s * 0.3, '#8c918d'); put('liferaft', {}, F.poopStart + 0.25 * P.poop * L, s * edge(F.poopStart + 0.25 * P.poop * L, 2.6), 0, '#e8e6e0');
      put('bollard', { radius: 0.28 * k, height: 0.8 * k, spacing: 1.2 * k }, F.poopStart + 2.5, s * edge(F.poopStart + 2.5, 2), 0, '#8c918d');
    }
    if (P.mast > 0) fit.push({ part: 'lightPost', params: { height: P.mast, arm: 0, lamp: 0.4 }, at: [F.bowX + 4.2, dy(F.bowX + 4.2, 0), 0], rot: [0, 0, 0], colour: '#d8d8d2' });
    if (P.rails) { const x0 = P.forecastle > 0 ? F.fcsleEnd + 0.4 : F.bowX + 0.08 * L, cut = P.poop > 0 ? F.poopStart : Infinity, all = F.stations(0.5).filter((x) => x > x0 && x < F.sternX - 0.012 * L);
      for (const xs of [all.filter((x) => x < cut - 0.35), all.filter((x) => x > cut + 0.35)]) if (xs.length > 1) for (const s of [-1, 1]) rails.push({ params: { height: 1.1, rails: 3, postSpacing: 1.6 }, path: (s > 0 ? xs : [...xs].reverse()).map((x) => [x, F.deckY(x), s * (F.hbDeck(x) - 0.12)]) }); }
    if (P.bulwark > 0) { const x1 = P.forecastle > 0 ? F.fcsleEnd : F.bowX + 0.06 * L, xs = F.stations(0.6).filter((x) => x <= x1);
      rails.push({ params: { bulwark: P.bulwark, plate: 0.12 * k + 0.04, height: 0, stays: 1, postSpacing: 1.6 }, path: [...[...xs].reverse().map((x) => [x, F.deckY(x) - 0.05, -F.hbDeck(x)]), ...xs.slice(1).map((x) => [x, F.deckY(x) - 0.05, F.hbDeck(x)])] }); }
  } else {
    const c = (u, s) => { const x = F.bowX + u * L; put('cleat', { length: clamp(0.025 * L, 0.18, 0.45), height: clamp(0.01 * L, 0.08, 0.18) }, x, s * edge(x, 0.18 + P.bulwark * 0.3), s > 0 ? 0 : Math.PI, '#c8c2b4'); };
    for (const s of [-1, 1]) { c(0.12, s); c(0.82, s); }
    put('bollard', { posts: 1, radius: clamp(0.012 * L, 0.06, 0.2), height: clamp(0.045 * L, 0.3, 0.9), base: 0 }, F.bowX + 0.07 * L, 0, 0, '#c8c2b4');
    if (P.holds > 0) put('hatch', { size: clamp(0.12 * L, 0.6, 2.6), coaming: clamp(0.03 * L, 0.12, 0.6), dogs: 2 }, F.bowX + 0.55 * L, 0, 0, '#d9d4c8');
    if (P.mast > 0) fit.push({ part: 'lightPost', params: { height: P.mast, arm: 0, lamp: 0.16 }, at: [F.bowX + 0.3 * L, dy(F.bowX + 0.3 * L, 0), 0], rot: [0, 0, 0], colour: '#d9d4c8' });
    if (P.bulwark > 0) { const xs = F.stations(0.5).filter((x) => F.hbDeck(x) > 0.02);
      rails.push({ params: { bulwark: P.bulwark, plate: clamp(0.006 * L, 0.04, 0.12), height: 0, stays: 0, postSpacing: 1 }, path: [...[...xs].reverse().map((x) => [x, F.deckY(x) - 0.03, -F.hbDeck(x)]), ...xs.slice(1).map((x) => [x, F.deckY(x) - 0.03, F.hbDeck(x)])] }); }
    if (P.rails) for (const s of [-1, 1]) { const xs = F.stations(0.4).filter((x) => x > F.bowX + 0.15 * L && x < F.sternX - 0.1 * L); rails.push({ params: { height: 0.6, rails: 2, postSpacing: 1.2, ...(P.railStyle === 1 ? { style: 'tube', height: 0.75 } : L < 18 ? { style: 'timber', spacing: 0.16, barSize: 0.018 } : {}) }, path: (s > 0 ? xs : [...xs].reverse()).map((x) => [x, F.deckY(x), s * (F.hbDeck(x) - 0.1)]) }); }
  }
  if (P.tow) { const x = F.sternX - 0.2 * L; put('winch', { length: clamp(0.3 * P.beam, 1.2, 6) }, x, 0, Math.PI / 2, '#5f6d63'); put('bollard', { radius: clamp(0.012 * L, 0.1, 0.3), height: clamp(0.03 * L, 0.45, 1), spacing: clamp(0.06 * P.beam, 0.5, 1.4) }, F.sternX - 0.09 * L, 0, Math.PI / 2, '#5f6d63'); }
  // a catamaran: every fitting on both hulls, the railings along the outer sides only (the bridgedeck and the trampoline lie between)
  if (F.twin) { const o = F.twin, f2 = fit.flatMap((f) => [-1, 1].map((sg) => ({ ...f, at: [f.at[0], f.at[1], f.at[2] + sg * o] }))), r2 = [];
    for (const r of rails) { if (r.params.bulwark) continue; const sg = r.path.reduce((a, p) => a + p[2], 0) >= 0 ? 1 : -1; r2.push({ params: r.params, path: r.path.map((p) => [p[0], p[1], p[2] + sg * o]) }); }
    fit.splice(0, fit.length, ...f2); rails.splice(0, rails.length, ...r2); }
  // the house (kit/superstructure.js): no fitting, pipe or railing inside it; bulwarks belong to the hull and stay
  const H = houseOf(F);
  if (H) {
    const keep = fit.filter((f) => !H.covers(f.at[0], f.at[2], 0.4)), pk = pipes.filter((p) => !p.path.some((q) => H.covers(q[0], q[2], 0.3))), rk = [];
    for (const r of rails) { if (r.params.bulwark) { rk.push(r); continue; } let cur = []; for (const q of r.path) { if (H.covers(q[0], q[2], 0.5)) { if (cur.length > 1) rk.push({ params: r.params, path: cur }); cur = []; } else cur.push(q); } if (cur.length > 1) rk.push({ params: r.params, path: cur }); }
    return { fittings: keep, rails: rk, pipes: pk, house: H };
  }
  return { fittings: fit, rails, pipes };
}

/** the hull shell (both sides), the deck, the bulb and keel: into the Part, labelled by piece (cells classed by height: bottom, boot, stripe, topsides) */
function shellInto(b, F, labels, q) {
  const P = F.P, xs = F.stations(q), rings = xs.map((x) => profile(F, x, q)), M = rings[0].length, lb = (c) => { const y = c[1]; if (y < 0) return labels.bottom; if (y < P.boot) return labels.boot; const sb = F.stripeAt(c[0]); return sb && y > sb[0] && y < sb[1] ? labels.stripe : labels.topsides; };
  for (const oz of F.twin ? [-F.twin, F.twin] : [0]) { b.push(TM.move(0, 0, oz));
  for (const side of [1, -1]) b.grid(xs.length, M, (i, j) => [xs[i], rings[i][j][1], side * rings[i][j][0]], { part: (c) => lb(c.c), crease: 0.25, out: [0, P.freeboard * 0.3, 0], uv: [0, 0, 1, 1] });
  const nz = Math.max(6, Math.round(24 * q));
  b.grid(xs.length, nz + 1, (i, k) => { const hb = F.hbDeck(xs[i]), z = -hb + (2 * hb * k) / nz; return [xs[i], F.deckSurfaceY(xs[i], z) - 0.02, z]; }, { part: labels.deck, crease: 0.3, out: [0, -1e4, 0] });
  if (P.bulb > 0) { const s = P.bulb, r = [0.031 * P.length * s, 0.3 * P.draft * s, 0.1 * P.beam * s]; b.blob({ c: [F.wlTip + r[0] * 0.55, -0.64 * P.draft, 0], r, seg: Math.max(10, Math.round(28 * q)), part: labels.bottom }); }
  if (P.keel > 0 && F.foot > 0) {      // a keel that follows the forefoot up into the stem and the sternpost: a thin fin, deepest amidships
    const kw = clamp(0.03 * P.beam, 0.06, 0.4), ks = xs.filter((x) => F.draftAt(x) > 0.01), kd = (x) => P.keel * Math.min(1, F.draftAt(x) / P.draft) ** 2;
    for (const s of [1, -1]) b.grid(ks.length, 2, (i, k) => [ks[i], -F.draftAt(ks[i]) + 0.04 - k * (kd(ks[i]) + 0.04), s * kw / 2], { part: labels.bottom, out: [0, -P.draft, -s * 1e4], crease: 0.3 });
  }
  else if (P.keel > 0) { const x0 = F.wlTip + 0.04 * P.length, x1 = F.wlEnd - 0.03 * P.length, kw = clamp(0.03 * P.beam, 0.06, 0.4); b.box({ s: [x1 - x0, P.keel + 0.3, kw], c: [(x0 + x1) / 2, -P.draft - P.keel / 2 + 0.15 + P.deadrise * 0, 0], round: kw * 0.4, part: labels.bottom }); }
  if (P.fin > 0) {      // a sailing yacht's fin keel with its bulb, and a spade rudder aft
    const cT = clamp(0.13 * P.length, 0.5, 3.4), xk = F.bowX + 0.47 * P.length, yT = -F.draftAt(xk) + 0.06, yB = yT - P.fin - 0.06, sw = 0.28 * P.fin;
    foilInto(b, xk - cT / 2, yT, yB, cT, 0.62 * cT, sw, 0.11, labels.bottom, q);
    const bl = 0.85 * cT, br = clamp(0.09 * P.fin + 0.04, 0.08, 0.45); b.blob({ c: [xk - cT / 2 + sw + 0.31 * cT, yB + br * 0.3, 0], r: [bl / 2, br, br * 1.1], seg: Math.max(8, Math.round(16 * q)), part: labels.bottom });
    const xr = F.sternX - 0.11 * P.length, cr = clamp(0.065 * P.length, 0.3, 1.6), yr = -F.draftAt(xr) + 0.05; foilInto(b, xr - cr / 2, yr, yr - 0.75 * (P.fin + P.draft) + F.draftAt(xr) * 0.6, cr, 0.7 * cr, 0.1 * cr, 0.12, labels.bottom, q);
  }
  b.pop(); }
  if (F.twin) {      // the bridgedeck between the hulls, a crossbeam at the bows and the trampoline net from it to the bridgedeck
    const o = F.twin, br = F.bridge, xm = (br.x0 + br.x1) / 2, yt = F.deckY(xm) - 0.02, th = P.net === 0 ? Math.max(0.3, 0.45 * P.freeboard) : clamp(0.32 * P.freeboard, 0.3, 1.2), cv = labels.cover ?? labels.deck;
    b.box({ s: [br.x1 - br.x0, th, 2 * o], c: [xm, yt - th / 2, 0], round: Math.min(0.15, th / 3), part: labels.topsides });
    b.grid(2, 2, (i, j) => [i ? br.x1 : br.x0, yt + 0.005, (j ? 1 : -1) * o], { part: labels.deck, out: [xm, -1e4, 0] });
    if (P.net === 0) return;      // a fast ferry: the tunnel roof under the house, no crossbeam or net
    const xc = F.bowX + 0.1 * P.length, yc = F.deckY(xc) - 0.12, rb = clamp(0.008 * P.length, 0.05, 0.2);
    b.tube({ pts: [[xc, yc, -o], [xc, yc, o]], r: rb, sides: Math.max(6, Math.round(10 * q)), caps: true, part: labels.fittings });
    const nx = Math.max(4, Math.round(10 * q)), tz = (x) => Math.max(0.2, o - F.hbDeck(x) * 0.9);
    for (const flip of [false, true]) b.grid(nx + 1, 3, (i, j) => { const x = xc + ((br.x0 - xc) * i) / nx, z = (j - 1) * tz(x); return [x, yc - 0.06 * (1 - (j - 1) ** 2) * Math.sin((Math.PI * i) / nx), z]; }, { part: cv, out: null, flip, crease: 0.9 });
  }
}

/** a foil standing down from the hull: leading edge at x0 at the root, root and tip chords, swept aft by sweep, thickness over chord */
function foilInto(b, x0, yT, yB, cT, cB, sweep, th, part, q) {
  const m = Math.max(5, Math.round(10 * q)), half = (u) => 5 * th * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
  b.grid(3, 2 * m, (i, j) => { const t = i / 2, c = cT + (cB - cT) * t, xl = x0 + sweep * t, u = j <= m ? j / m : 2 - j / m, sd = j <= m ? 1 : -1; return [xl + u * c, yT + (yB - yT) * t, sd * half(Math.min(1, u)) * c]; }, { closed: true, part, crease: 0.5 });
}

/** everything into one Part: the shell by piece, the bulwarks and railings, the fittings */
export function hullInto(b, params = {}, o = {}) {
  const F = hullForm(params), q = [1, 0.6, 0.35][o.lod ?? 0] ?? 1, l = { topsides: LAB.body, bottom: LAB.accent, boot: LAB.trim, stripe: LAB.decal, deck: LAB.plate, fittings: LAB.metal, rail: LAB.frame,
    house: LAB.cabin, roof: LAB.interior, glass: LAB.head, funnel: LAB.tail, soot: LAB.indicator, lifeboat: LAB.beacon, fender: LAB.rubber, balc: LAB.glass, water: LAB.rotor, boatHull: LAB.shadow, spar: LAB.rim, sail: LAB.seat, seam: LAB.chrome, cover: LAB.tyre, ...(o.labels ?? {}) };
  shellInto(b, F, l, q);
  bowInto(b, F, l);
  if (o.house !== false) superInto(b, F, l, { q, lod: o.lod });
  if (o.rig !== false) rigInto(b, F, l, { q, lod: o.lod });
  if (o.fittings === false) return F;
  const lay = hullLayout(params, F);
  for (const p of lay.pipes) kitInto(b, 'pipe', p.params, { label: l.fittings, lod: o.lod, path: p.path });
  const bw = F.P.sweep > 0 && F.P.stripe > 0 ? l.stripe : l.topsides;      // a band up to the deck edge carries on up the bulwark (boat.js does the same)
  for (const r of lay.rails) kitInto(b, 'railing', r.params, { label: r.params.bulwark ? bw : l.rail, lod: o.lod, path: r.path });
  for (const f of lay.fittings) { b.push(rotTo(f.at, f.rot[1])); kitInto(b, f.part, f.params, { label: l.fittings, lod: o.lod }); b.pop(); }
  return F;
}
const rotTo = (p, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return [c, 0, s, p[0], 0, 1, 0, p[1], -s, 0, c, p[2]]; };
/** the hull as a finished mesh */
export function buildHull(params = {}, o = {}) { const b = new Part(); const F = hullInto(b, params, o); return { mesh: b.finish(), form: F }; }
