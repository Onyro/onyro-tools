// The superstructure grammar of the vessel family: stacked decks stepping back, window rows, a wheelhouse with bridge wings, a funnel on its casing, lifeboats on davits, a radar mast, railings round the open decks and a tug's fender. Pure JavaScript on the hard kit's Part: a Worker, Node and the page. a programme per deck instead of one style for all (a dark glass band, balcony decks, a bridge deck with closed wing cabs under decks set further back), steps that change from a chosen deck up, recessed bays (each balcony a bay with its glass rail and partitions; the lifeboat deck set in so a continuous row of boats hangs under the decks above), windows set into the wall with their reveals and mullions, real enclosed lifeboats (white hull, orange canopy, hatches), a swept funnel and a winged one with its exhausts, and a cruise ship's lido: pools, hot tubs, loungers, a slide and domes. SUPER_SCHEMA the knobs, merged into the hull family's (HULL_SCHEMA); decks 0 leaves a hull bare, as before houseOf(F) -> { tiers, covers(x, z, pad), topAt(x, z), casing } the house plan over a hull form (cached per form): hullLayout keeps the deck kit out of it superInto(b, F, labels, { q, lod }) labels { house, roof, glass, funnel, soot, lifeboat, boatHull, balc, water, deck, fender, fittings, rail }: everything into one Part Ship-local axes as the hull's: +x aft (the bow toward -x), +y up with the waterline at 0, +z to starboard.
import { T as TM } from '../hard/kit.js';
import { kitInto } from './parts.js';
import { onHull, bowPlan, overlayOff } from './bow.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const num = (d, desc, min, max, unit) => ({ type: 'number', default: d, min, max, desc, ...(unit ? { unit } : {}) });
const int = (d, desc, min, max) => ({ type: 'integer', default: d, min, max, desc });

/* the knobs; 0 keeps every older boat bare) */
export const SUPER_SCHEMA = {
  decks: int(0, 'decks of the superstructure, the wheelhouse included (0: none)', 0, 14), deckH: num(2.9, 'height of one deck (under 1.5 m: a yacht\'s coachroof)', 0.5, 4.5, 'm'),
  frontGlaze: int(0, 'the front of every deck glazed in one band, round the nose (a ferry\'s lounges; 0 or 1)', 0, 1), roofRail: int(1, 'railings round the open roofs (0 or 1)', 0, 1),
  houseAt: num(0.89, 'centre of the lowest deck along the hull, as a share of the length from the bow', 0.1, 0.95), houseLen: num(0.062, 'length of the lowest deck, as a share of the hull length', 0.02, 0.9),
  houseW: num(0.69, 'width of the lowest deck, as a share of the beam (1: side to side)', 0.2, 1),
  stepFore: num(0.4, 'each deck steps back from the one below at the front by', 0, 8, 'm'), stepAft: num(0.5, 'each deck steps in at the back by', 0, 8, 'm'), stepSide: num(0.6, 'each deck steps in at the sides by', 0, 4, 'm'),
  stepFrom: int(0, 'from this deck up (counted from 1 at the lowest) the steps are stepForeTop and stepAftTop instead (0: never)', 0, 14),
  stepForeTop: num(0, 'from stepFrom up, each deck steps back at the front by', 0, 40, 'm'), stepAftTop: num(0, 'from stepFrom up, each deck steps in at the back by', 0, 60, 'm'),
  rakeFore: num(0, 'the front leans back, metres per metre of height', 0, 1.5), roundFore: num(0, 'the front rounded in plan (0: square, 1: a half round, 2: a long nose)', 0, 3), roundAft: num(0, 'the back rounded in plan', 0, 2),
  windows: int(1, 'windows: 0 none, 1 rows of windows, 2 a continuous band, 3 a glass wall with dividers', 0, 3), winH: num(0.42, 'window height, as a share of the deck height', 0.15, 0.8),
  winPitch: num(2.4, 'window spacing (on balcony decks: the cabin width)', 0.8, 8, 'm'), winW: num(0.45, 'window width, as a share of the spacing', 0.15, 0.95),
  recess: num(0.1, 'windows set into the wall by (their reveals catch the light)', 0, 0.6, 'm'), mullion: num(0, 'mullions across a band of glass, their spacing (0: none)', 0, 6, 'm'),
  band: int(0, 'a deck (from 1 at the lowest) whose windows run as one dark glass band (0: none)', 0, 14), bandTop: int(0, 'the top decks (under a wheelhouse) whose windows run as one dark glass band', 0, 8),
  balconies: int(0, 'decks of balcony cabins from balcFrom up: each cabin a recessed bay with a glass rail, partitions and a glass door (0: none)', 0, 12),
  balcFrom: int(2, 'the lowest balcony deck, counted from 1', 1, 14), balcDepth: num(1.7, 'balcony depth', 0.6, 3.5, 'm'),
  bridge: int(1, 'the top deck is a wheelhouse: glazed all round, with wings (0 or 1)', 0, 1), bridgeLen: num(0.62, 'wheelhouse length, as a share of the deck under it', 0.15, 1),
  bridgeDeck: int(0, 'a deck (from 1) whose front is the bridge: glazed across, with wings (0: none; the decks above set back)', 0, 14),
  wings: num(1, 'bridge wings: their reach toward the ship\'s side (0: none, 1: to the side)', 0, 1), wingOut: num(0, 'closed bridge wing cabs reaching past the ship\'s side by', 0, 5, 'm'),
  funnel: num(0, 'funnel height (0: none)', 0, 30, 'm'), funnelAt: num(0.8, 'funnel position from the house centre, in house lengths (+ aft); off the house it stands on a casing', -0.6, 1.5),
  funnelW: num(0.168, 'funnel width, as a share of the beam', 0.04, 0.5), funnelRake: num(0, 'funnel rake, metres aft per metre of height', 0, 0.8), funnels: int(1, 'funnels side by side', 1, 2),
  funnelShape: int(0, 'funnel: 0 a stack, 1 swept (a raked front, a narrowing top with its exhausts), 2 swept with wings on top', 0, 2), funnelLen: num(0, 'a swept funnel\'s length at its base (0: automatic)', 0, 60, 'm'),
  exhausts: int(2, 'exhaust pipes standing out of a swept funnel\'s top', 0, 8),
  lifeboats: int(0, 'lifeboats on davits, each side', 0, 16), boatDeck: int(1, 'the deck the lifeboats hang beside (0: the lowest)', 0, 8), boatLen: num(8.4, 'lifeboat length', 2.5, 14, 'm'),
  boatAt: num(-1, 'centre of the row of lifeboats along their deck, as a share from its front (-1: automatic)', -1, 1), boatGap: num(0.35, 'gap between lifeboats, as a share of their length', 0.04, 1.5),
  bay: num(0, 'the lifeboat deck set in by this along the boats, so they hang inside the line of the decks above (0: none)', 0, 8, 'm'),
  boatRoof: int(0, 'the deck above runs out over the lifeboats, so they hang under it (a ferry\'s; 0 or 1)', 0, 1), emblem: int(0, 'an emblem on the funnel\'s sides in the hull colour: 0 none, 1 a star, 2 a disc', 0, 2),
  houseMast: num(0, 'a radar mast on the top roof, its height (0: none)', 0, 20, 'm'), lip: num(0.3, 'deck edges standing out of the walls', 0.05, 1.5, 'm'),
  railStyle: int(0, 'railings round the open decks: 0 stanchions, 1 stainless tube, 2 a solid bulwark, 3 glass panels', 0, 3),
  pool: int(0, 'pools on the top deck with hot tubs and loungers round them (a cruise ship\'s lido; 0: none)', 0, 3), slide: int(0, 'water slides on the top deck', 0, 2),
  domes: int(0, 'radar and satellite domes on the top roofs', 0, 6),
  fender: num(0, 'a rubber fender round the sheer, its radius (0: none; a tug\'s, thick at the bow)', 0, 1, 'm'), tow: int(0, 'towing gear aft: a winch and an H-bitt (0 or 1)', 0, 1),
  ports: int(0, 'rows of windows in the hull\'s sides, one deck apart (0: none)', 0, 6), portPitch: num(3, 'hull window spacing', 0.6, 8, 'm'), portW: num(0.5, 'hull window width, as a share of the spacing', 0.15, 0.9),
};

/* an enclosed lifeboat's size from its length */
const boatDims = (bl) => ({ H: 0.31 * bl, B: 0.34 * bl });

// ------------------------------------------------------------------------------------------------ the plan
const CACHE = new WeakMap();
/** how far a tier's walls stand in from its plan at x (a balcony deck's bays, a lifeboat bay), easing in and out over r */
const insAt = (T, x) => { const s = T.ins; if (!s) return 0; return s.d * sstep((x - (s.a - s.r)) / s.r) * (1 - sstep((x - s.b) / s.r)); };
/** the plan width of tier T at x and height y (the front leans back with the rake; the ends round off; never wider than the hull there); full: the deck's outline, not its set-in walls */
function wOf(H, T, x, y, full = false) {
  const P = H.P, a = T.x0 + P.rakeFore * (y - T.y0), b = T.x1 - (full ? 0 : T.aftIns ?? 0); if (x < a - 1e-6 || x > b + 1e-6) return 0;
  let w = Math.min(T.hw, H.clip(x)); const rn = Math.min((T.bridge ? 0.3 : 1) * P.roundFore * T.hw, (b - a) * 0.6), ra = Math.min(P.roundAft * T.hw, (b - a) * 0.4);
  if (rn > 1e-3) { const u = clamp((x - a) / rn, 0, 1); w *= Math.sqrt(1 - (1 - u) ** 2); }
  if (ra > 1e-3) { const u = clamp((b - x) / ra, 0, 1); w *= Math.sqrt(1 - (1 - u) ** 2); }
  if (!full && T.ins) w = Math.min(w, Math.max(0.4, w - insAt(T, x)));
  return Math.max(0, w);
}
/** the roof outline: the top ring stood out by the lip, its ends rounded by the lip (an open lifeboat bay on a top deck keeps its set-in line) */
function capW(H, T, x) {
  const a = T.x0t, b = T.x1, L = H.lip, f = !T.openBay;
  if (x < a) { const u = (a - x) / L; return u >= 1 ? 0 : (wOf(H, T, a, T.y1, f) + L) * Math.sqrt(1 - u * u); }
  if (x > b) { const u = (x - b) / L; return u >= 1 ? 0 : (wOf(H, T, b, T.y1, f) + L) * Math.sqrt(1 - u * u); }
  return wOf(H, T, x, T.y1, f) + L;
}

/** the house over a hull form: tiers bottom up, each { i, deck, x0, x0t (the front at the top), x1, hw, y0, y1, yc (the roof's top), wheel, bridge, band, balc, style, ins, boats } */
export function houseOf(F) {
  if (CACHE.has(F)) return CACHE.get(F);
  const P = F.P; let H = null;
  if (P.decks > 0) {
    const L = P.length, xc = F.bowX + P.houseAt * L, hl = Math.max(1.5, P.houseLen * L), margin = clamp(0.004 * L, 0.06, 0.6), lip = Math.max(0.05, P.lip * Math.min(1, P.deckH / 2.9));
    const a = Math.max(xc - hl / 2, F.bowX + 0.03 * L), b = Math.min(xc + hl / 2, F.sternX - 0.012 * L);
    let lo = Infinity, hi = -Infinity; for (let k = 0; k <= 16; k++) { const y = F.deckY(a + ((b - a) * k) / 16); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    H = { P, F, xc, hl, lip, lipT: clamp(0.06 * P.deckH, 0.04, 0.22), clip: (x) => Math.max(0, (F.hbPlan ?? F.hbDeck)(x) - margin), tiers: [], casing: null, base: hi };
    const plain = P.decks - (P.bridge === 1 ? 1 : 0), bd = boatDims(P.boatLen), bayDeck = P.lifeboats > 0 && P.bay > 0 ? Math.min(P.boatDeck, Math.max(0, plain - 1)) : -1;
    for (let i = 0; i < P.decks; i++) {
      const prev = H.tiers[i - 1], wheel = P.bridge === 1 && i === P.decks - 1, deck = i + 1, top = P.stepFrom > 0 && deck >= P.stepFrom, sF = top ? P.stepForeTop : P.stepFore, sA = top ? P.stepAftTop : P.stepAft;
      let x0, x1, hw;
      if (!prev) { x0 = a; x1 = b; hw = (P.houseW * P.beam) / 2; } else { x0 = prev.x0t + sF; x1 = prev.x1 - sA; hw = prev.hw - P.stepSide; }
      if (wheel) { const base = prev ?? { x0: a, x0t: a, x1: b, hw: (P.houseW * P.beam) / 2 }; x0 = prev ? prev.x0t + P.stepFore * 0.5 : a; x1 = x0 + Math.max(1.6, P.bridgeLen * (base.x1 - base.x0t)); hw = base.hw; }
      // a covered lifeboat bay is as tall as the boats and their davits; an open one on the top deck is a deck high
      const covered = i === bayDeck && i < plain - 1, h = covered ? Math.max(P.deckH, bd.H + 2.1 * Math.min(1, P.boatLen / 8.4)) : P.deckH * (wheel ? 1.07 : 1);
      const y0 = prev ? prev.y1 : lo - 0.05, y1 = hi + (prev ? prev.y1 - hi : 0) + h;
      const T0 = { i, deck, x0, x1, hw, y0, y1, wheel }; T0.x0t = x0 + P.rakeFore * (y1 - y0);
      if (x1 - T0.x0t < 1.2 || hw < 0.5) break;
      T0.yc = y1 + H.lipT;
      T0.bridge = !wheel && P.bridgeDeck === deck;
      T0.band = !wheel && !T0.bridge && (P.band === deck || (P.bandTop > 0 && deck > plain - P.bandTop));
      T0.balc = !wheel && !T0.bridge && !T0.band && P.balconies > 0 && deck >= P.balcFrom && deck < P.balcFrom + P.balconies;
      T0.style = T0.band ? 2 : P.windows;
      const len = x1 - T0.x0t;
      if (T0.balc) { const fore = P.frontGlaze > 0 ? clamp(0.07 * len, 4, 24) : 1.5; T0.ins = { d: Math.min(P.balcDepth, 0.4 * hw), a: T0.x0t + fore, b: x1 + 20, r: 1.2 }; T0.aftIns = T0.ins.d; }
      if (i === bayDeck) {      // the row of boats along this deck, and the walls set in behind it
        const n = P.lifeboats, gap = P.boatGap * P.boatLen, span = n * P.boatLen + (n - 1) * gap, at = P.boatAt >= 0 ? P.boatAt : n === 1 ? 0.72 : 0.5, xm = clamp(T0.x0t + len * at, T0.x0t + span / 2 + 1, x1 - span / 2 - 1);
        T0.boats = { x0: xm - span / 2, x1: xm + span / 2, xm, span, gap };
        T0.ins = { d: Math.min(P.bay, 0.45 * hw), a: T0.boats.x0 - 1.5, b: T0.boats.x1 + 1.5, r: 2.5 };
        T0.openBay = !covered;
      }
      H.tiers.push(T0);
    }
    if (!H.tiers.length) H = null;
  }
  if (H) {
    const T0 = H.tiers[0];
    /** inside the lowest deck's outline, grown by pad */
    H.covers = (x, z, pad = 0) => { if (x < T0.x0 - pad || x > T0.x1 + pad) return false; if (Math.abs(z) <= wOf(H, T0, clamp(x, T0.x0, T0.x1), T0.y0, true) + pad) return true;
      const c = H.casing; return !!c && Math.abs(x - c.x) <= c.l / 2 + pad && Math.abs(z) <= c.w / 2 + pad; };
    H.inTier = (T, x, z, pad = 0) => x >= T.x0 - pad && x <= T.x1 + pad && Math.abs(z) <= wOf(H, T, clamp(x, T.x0, T.x1), T.y0, !T.openBay) + pad;
    // past a tier's ends capW is 0, and |0| <= 0 answered the centre line there too (the tanker's funnel stood on air instead of its casing)
    H.topAt = (x, z) => { for (let i = H.tiers.length - 1; i >= 0; i--) { const T = H.tiers[i], c = capW(H, T, x); if (c > 0 && Math.abs(z) <= c) return T.yc; } return null; };
    if (P.funnel > 0) {      // the funnel's casing when it stands off the house
      const fw = P.funnelW * P.beam, xF = H.xc + P.funnelAt * H.hl, nh = H.tiers.filter((T) => !T.wheel).length;
      if (H.topAt(xF, 0) == null && nh >= 2) H.casing = { x: xF, l: fw * 1.25, w: fw * (P.funnels > 1 ? 2.3 : 1.75), y0: F.deckY(xF) - 0.05, y1: H.base + 0.9 * nh * P.deckH };
    }
  }
  CACHE.set(F, H); return H;
}

// ------------------------------------------------------------------------------------------------ the rings: columns at window edges, so one grid is wall and glass
/** a pattern along a run of length len: the window intervals for a style */
function windowsOn(len, style, P) {
  if (style === 0 || len < 0.8) return [];
  if (style === 2) { const e = Math.min(0.35, 0.1 * len); return [[e, len - e]]; }
  const p = P.winPitch, f = P.winW, e = Math.min(0.8, 0.12 * len), n = Math.floor((len - 2 * e) / p); if (n < 1) return [];
  const m = (len - n * p) / 2, out = []; for (let k = 0; k < n; k++) out.push([m + k * p + (p * (1 - f)) / 2, m + k * p + (p * (1 + f)) / 2]); return out;
}
/* window intervals joined where they meet or overlap */
const merge = (w) => { const out = []; for (const [u, v] of [...w].sort((a, c) => a[0] - c[0])) { const l = out[out.length - 1]; if (l && u <= l[1] + 0.25) l[1] = Math.max(l[1], v); else out.push([u, v]); } return out; };
/** the ring of a tier as columns { seg, t, s, len, glass (the cell from this column to the next), inner (inside a window's reveal), n (outward in plan) }, the windows per side and segPt(seg, t, y) */
function ringOf(H, T, q, rec) {
  const P = H.P, b = T.x1 - (T.aftIns ?? 0), ar = (y) => T.x0 + P.rakeFore * (y - T.y0), a0 = T.x0, run = Math.max(3 * P.rakeFore * (T.y1 - T.y0), 1e-3);
  // the sides' columns stand upright except near the raked front, where they lean with it
  const sx = (xt, y) => xt + P.rakeFore * (y - T.y0) * Math.max(0, 1 - (xt - a0) / run);
  const segPt = (seg, t, y) => {
    const a = ar(y);
    if (seg === 0) { const x = sx(a0 + (b - a0) * t, y); return [x, wOf(H, T, x, y)]; }
    if (seg === 1) return [b, wOf(H, T, b, y) * (1 - 2 * t)];
    if (seg === 2) { const x = sx(b - (b - a0) * t, y); return [x, -wOf(H, T, x, y)]; }
    return [a, -wOf(H, T, a, y) * (1 - 2 * t)];
  };
  const glazeFront = (P.frontGlaze > 0 || T.bridge) && P.windows > 0 && !T.wheel, style = (seg) => (T.wheel ? (seg === 1 ? 1 : 2) : seg === 3 && glazeFront ? 2 : T.style), cols = [], wins = [], dense = 160, e = rec > 0 ? 0.012 : 0;
  const nose = Math.min((T.bridge ? 0.3 : 1) * P.roundFore * T.hw, (b - T.x0) * 0.6) * 0.85 + 0.3;      // a bridge deck's front is flatter: one wide glazed face between its wing cabs      // a glazed front runs round the rounded nose onto the sides this far
  for (let seg = 0; seg < 4; seg++) {
    const ts = [], s = [0]; for (let k = 0; k <= dense; k++) ts.push(seg % 2 === 0 ? 0.5 - 0.5 * Math.cos((Math.PI * k) / dense) : k / dense);
    let prev = segPt(seg, ts[0], T.y0); for (let k = 1; k <= dense; k++) { const p = segPt(seg, ts[k], T.y0); s.push(s[k - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1])); prev = p; }
    const len = s[dense]; if (len < 0.02) continue;
    let win = windowsOn(len, style(seg), P); const ds = clamp(len / (24 * q), 0.3, T.ins ? 1.5 : 3), bps = new Set([0, len]);
    const sAtX = (x) => { let k = 0; const f = (j) => segPt(seg, ts[j], T.y0)[0]; if (seg === 0) { while (k < dense && f(k) < x) k++; } else { while (k < dense && f(k) > x) k++; } return s[k]; };
    if (glazeFront && (seg === 0 || seg === 2)) {      // the band round the nose: from the front corner to where the side runs straight
      const xn = ar(T.y0) + nose; if (seg === 0) { const sF = Math.min(sAtX(xn), len * 0.45); win = merge([[0.02, sF], ...win]); }
      else { const s0 = Math.max(sAtX(xn), len * 0.55); win = merge([...win, [s0, len - 0.02]]); }
    }
    if (T.ins && (seg === 0 || seg === 2)) for (const x of [T.ins.a - T.ins.r, T.ins.a, T.ins.b, T.ins.b + T.ins.r]) { const v = sAtX(x); if (v > 0.05 && v < len - 0.05) bps.add(v); }
    for (const [u, v] of win) { bps.add(u); bps.add(v); if (e && v - u > 4 * e) { bps.add(u + e); bps.add(v - e); } } for (let d = ds; d < len - ds * 0.3; d += ds) bps.add(d);
    const sorted = [...bps].sort((u, v) => u - v).filter((v, i, arr) => i === 0 || v - arr[i - 1] > 0.005);
    let j = 0; const tOf = (d) => { while (j < dense - 1 && s[j + 1] < d) j++; const f = clamp((d - s[j]) / (s[j + 1] - s[j] || 1e-9), 0, 1); return ts[j] + (ts[j + 1] - ts[j]) * f; };
    const inG = (d) => win.some(([u, v]) => (v - u > 4 * e ? d > u + e && d < v - e : d > u && d < v)), inner = (d) => !!e && win.some(([u, v]) => v - u > 4 * e && d >= u + e - 1e-4 && d <= v - e + 1e-4);
    for (let k = 0; k < sorted.length - 1; k++) { const mid = (sorted[k] + sorted[k + 1]) / 2; cols.push({ seg, t: tOf(sorted[k]), glass: inG(mid), inner: inner(sorted[k]), s: sorted[k], len }); }
    wins.push({ seg, win, len, tOf: (d) => { j = 0; return tOf(d); } });
  }
  for (const c of cols) { const d = 1e-3, p0 = segPt(c.seg, clamp(c.t - d, 0, 1), T.y0), p1 = segPt(c.seg, clamp(c.t + d, 0, 1), T.y0), dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz) || 1; c.n = [-dz / l, dx / l]; }
  return { cols, segPt, wins };
}

// ------------------------------------------------------------------------------------------------ the pieces
const rrect = (l, w, r, n) => { const out = [], c = [[l / 2 - r, w / 2 - r, 0], [-l / 2 + r, w / 2 - r, 1], [-l / 2 + r, -w / 2 + r, 2], [l / 2 - r, -w / 2 + r, 3]];
  for (const [cx, cz, k] of c) for (let i = 0; i <= n; i++) { const a = ((k + i / n) * Math.PI) / 2; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return out; };
/** a vertical prism of a plan ring from y0 to rows; label(cell) per row; a flat top */
function stack(b, ring, at, rows, label, topLabel, shift = () => 0) {
  b.grid(rows.length, ring.length, (i, j) => [at[0] + ring[j][0] + shift(rows[i]), rows[i], at[1] + ring[j][1]], { closed: true, part: label, crease: 0.7 });
  const yt = rows[rows.length - 1], sx = shift(yt);
  b.grid(2, ring.length, (i, j) => (i ? [at[0] + ring[j][0] + sx, yt, at[1] + ring[j][1]] : [at[0] + sx, yt, at[1]]), { closed: true, part: topLabel, out: [at[0], -1e4, at[1]] });
}
const railOf = (P, L) => (P.railStyle === 2 ? { params: { bulwark: 1.05, plate: 0.05, height: 0, stays: 0, postSpacing: 2 }, solid: true } : P.railStyle === 1 ? { params: { style: 'tube', height: 0.9, postSpacing: 1.4 } } : { params: { height: 1.05, rails: 3, postSpacing: Math.max(1.5, L / 160) } });
/** a glass rail along a path [[x, y, z], ...]: the panels and the handrail on top (balconies, a cruise ship's open decks) */
function glassRailInto(b, path, l, h = 1.02, up = 0) {
  if (path.length < 2) return; let cx = 0; for (const p of path) cx += p[0]; cx /= path.length;
  const ys = up > 0 ? [0, up, h - 0.06, h] : [0, h - 0.06, h], g = up > 0 ? 1 : 0;
  b.grid(ys.length, path.length, (i, j) => [path[j][0], path[j][1] + ys[i], path[j][2]], { part: (c) => (c.i === g ? l.balc ?? l.glass : c.i < g ? l.house : l.rail), out: [cx, path[0][1] + 0.5, 0], crease: 0.8 });
}

/** everything of the house into the Part */
export function superInto(b, F, l, o = {}) {
  const P = F.P, H = houseOf(F), q = o.q ?? 1, lod = o.lod ?? 0;
  if (P.fender > 0) fenderInto(b, F, l, q);
  if (P.ports > 0) portsInto(b, F, l);
  if (!H) return null;
  const s = P.deckH / 2.9, rail = railOf(P, P.length), rec = lod < 2 ? P.recess * Math.min(1, s * 1.2) : 0;
  for (const [n, T] of H.tiers.entries()) {
    const h = T.y1 - T.y0, tall = T.wheel || T.bridge, sill = tall ? T.y0 + 0.36 * h : T.balc ? T.y0 + H.lipT + 0.04 * h : T.y0 + h * (1 - P.winH) * 0.55, head = tall ? T.y0 + 0.86 * h : T.balc ? T.y0 + 0.82 * h : sill + P.winH * h, R = ringOf(H, T, q, rec);
    const e = rec > 0 ? 0.012 : 0, rows = e ? [T.y0, sill, sill + e, head - e, head, T.y1] : [T.y0, sill, head, T.y1], gRow = e ? 2 : 1;
    b.grid(rows.length, R.cols.length, (i, j) => { const c = R.cols[j], p = R.segPt(c.seg, c.t, rows[i]), d = e && (i === 2 || i === 3) && c.inner ? rec : 0; return [p[0] - c.n[0] * d, rows[i], p[1] - c.n[1] * d]; },
      { closed: true, crease: 0.6, part: (c) => (c.i === gRow && R.cols[c.j].glass ? l.glass : l.house) });
    if (P.mullion > 0 && T.band && lod < 2) mullionsInto(b, R, sill, head, rec, P.mullion, l);
    // balconies: each cabin a bay set into the deck, a partition between two, a glass rail at the slab's edge
    if (T.balc && lod < 2) balconiesInto(b, H, T, R, l);
    else if (P.windows === 3 && !T.wheel && lod < 2) for (const c of R.cols) if ((c.seg === 0 || c.seg === 2) && !c.glass && !c.inner && c.s > 0.3 && c.s < c.len - 0.3) {      // the old glass wall: a divider at every pier of the long sides
      const p = R.segPt(c.seg, c.t, T.y0), w = Math.abs(p[1]); if (w < T.hw * 0.85) continue; const sg = Math.sign(p[1]) || 1, d = H.lip * 0.9;
      b.box({ s: [0.08, h * 0.96, d], c: [p[0] + (P.winPitch * (1 - P.winW)) / 4, T.y0 + h * 0.48, sg * (w + d / 2)], round: 0.02, part: l.house });
    }
    // the roof: the top ring stood out by the lip, its edge band and its underside
    const xs = [], nx = Math.max(16, Math.round(56 * q)), xa = T.x0t - H.lip, xb = T.x1 + H.lip;
    for (let k = 0; k <= nx; k++) xs.push(xa + (xb - xa) * (0.5 - 0.5 * Math.cos((Math.PI * k) / nx)));
    const extra = [T.x0t, T.x1]; if (T.ins) extra.push(T.ins.a - T.ins.r, T.ins.a, T.ins.b, T.ins.b + T.ins.r);
    for (const x of extra) if (x > xa && x < xb && !xs.some((v) => Math.abs(v - x) < 1e-3)) xs.push(x); xs.sort((u, v) => u - v);
    const cw = xs.map((x) => capW(H, T, x)), ring = [...xs.map((x, k) => [x, cw[k]]), ...xs.map((x, k) => [x, -cw[k]]).reverse()], inner = [...xs.map((x) => [x, wOf(H, T, x, T.y1)]), ...xs.map((x) => [x, -wOf(H, T, x, T.y1)]).reverse()], cx = (T.x0t + T.x1) / 2;
    b.grid(xs.length, 2, (i, j) => [xs[i], T.yc, (j ? -1 : 1) * cw[i]], { part: l.roof, out: [cx, -1e4, 0] });
    b.grid(2, ring.length, (i, j) => [ring[j][0], i ? T.yc : T.y1, ring[j][1]], { closed: true, part: l.house, crease: 0.7, out: [cx, (T.y1 + T.yc) / 2, 0] });
    b.grid(2, ring.length, (i, j) => [(i ? ring : inner)[j][0], T.y1, (i ? ring : inner)[j][1]], { closed: true, part: l.house, out: [cx, 1e4, 0] });
    // railings round what is open of this roof, never through the deck above
    const up = H.tiers[n + 1];
    if (!T.wheel && lod < 3 && P.roofRail) {
      const path = xs.map((x, k) => [x, T.yc, cw[k] - 0.14]).filter((p) => p[2] > 0.25), loop = [...path, ...path.map(([x, y, z]) => [x, y, -z]).reverse()], cov = loop.map((p) => !!up && H.inTier(up, p[0], p[2], 0.8));
      const runs = []; if (!cov.some(Boolean)) runs.push([...loop, loop[0]]);
      else { const k0 = cov.indexOf(true); let cur = []; for (let k = 1; k <= loop.length; k++) { const i = (k0 + k) % loop.length; if (cov[i]) { if (cur.length > 1) runs.push(cur); cur = []; } else cur.push(loop[i]); } if (cur.length > 1) runs.push(cur); }
      for (const r of runs) { let d = 0; for (let k = 1; k < r.length; k++) d += Math.hypot(r[k][0] - r[k - 1][0], r[k][2] - r[k - 1][2]); if (d <= 1.5) continue;
        if (P.railStyle === 3) glassRailInto(b, r, l); else kitInto(b, 'railing', rail.params, { label: rail.solid ? l.house : l.rail, lod, path: r }); }
    }
    if ((T.wheel || T.bridge) && n > 0 && (P.wings > 0 || P.wingOut > 0)) wingsInto(b, H, T, H.tiers[n - 1], l, s);
  }
  if (P.funnel > 0) funnelInto(b, H, l, q);
  if (P.lifeboats > 0) boatsInto(b, H, l, q, lod);
  if (P.houseMast > 0) mastInto(b, H, l);
  if ((P.pool > 0 || P.slide > 0 || P.domes > 0) && lod < 3) lidoInto(b, H, l, q, lod);
  return H;
}

/** thin dark frames across a band of glass, set just proud of the recessed panes */
function mullionsInto(b, R, y0, y1, rec, pitch, l) {
  const mw = 0.09, d = Math.max(0, rec - 0.03);
  for (const W of R.wins) for (const [u, v] of W.win) { const n = Math.floor((v - u) / pitch); if (n < 2) continue; const step = (v - u) / n;
    for (let k = 1; k < n; k++) { const ta = W.tOf(u + k * step - mw / 2), tb = W.tOf(u + k * step + mw / 2), pa = R.segPt(W.seg, ta, y0), pb = R.segPt(W.seg, tb, y0), dx = pb[0] - pa[0], dz = pb[1] - pa[1], ll = Math.hypot(dx, dz) || 1, nx = -dz / ll, nz = dx / ll;
      b.grid(2, 2, (i, j) => { const p = j ? pb : pa; return [p[0] - nx * d, i ? y1 : y0, p[1] - nz * d]; }, { part: l.soot, out: [(pa[0] + pb[0]) / 2 - nx * 5, (y0 + y1) / 2, (pa[1] + pb[1]) / 2 - nz * 5] }); } }
}

/** a balcony deck's bays: a partition at every cabin boundary from the set-in wall to the slab's edge, and the glass rail along the edge, on both long sides */
function balconiesInto(b, H, T, R, l) {
  const P = H.P, y0 = T.y0 + H.lipT, h = T.y1 - y0, edge = (x) => wOf(H, T, x, T.y0, true) + H.lip * 0.55, d = T.ins.d;
  for (const W of R.wins) { if (W.seg !== 0 && W.seg !== 2) continue;
    for (let k = 0; k < W.win.length - 1; k++) {
      const sm = (W.win[k][1] + W.win[k + 1][0]) / 2, t = W.tOf(sm), p = R.segPt(W.seg, t, T.y0), x = p[0]; if (insAt(T, x) < 0.6 * d && x < T.x1 - d) continue;
      const q0 = R.segPt(W.seg, Math.max(0, t - 1e-3), T.y0), q1 = R.segPt(W.seg, Math.min(1, t + 1e-3), T.y0), tx = q1[0] - q0[0], tz = q1[1] - q0[1], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
      const zw = Math.abs(p[1]), Lp = Math.min(2.5 * d, Math.max(0, (edge(x) - zw) / Math.max(0.3, Math.abs(nz))) * 0.82); if (Lp < 0.3) continue;
      b.at(TM.chain(TM.move(p[0] + nx * Lp / 2, y0 + h / 2, p[1] + nz * Lp / 2), TM.rotY(Math.atan2(nx, nz))), () => b.box({ s: [0.07, h - 0.02, Lp], c: [0, 0, 0], round: 0, part: l.house }));
    }
  }
  const xa = T.ins.a - T.ins.r, xb = T.x1 + H.lip * 0.5, n = 160, xs = [];
  for (let k = 0; k <= n; k++) { const x = xa + (xb - xa) * (1 - Math.cos((Math.PI / 2) * (k / n))); if (insAt(T, x) > 0.15 * d || x > T.x1 - d) xs.push(x); }
  const side = xs.map((x) => [x, y0, edge(x)]).filter((p) => p[2] > 0.05), path = [...side, ...side.map(([x, y, z]) => [x, y, -z]).reverse()];
  glassRailInto(b, path, l, 1.05, 0.32);
}

/* bridge wings: a deck from the wheelhouse to the ship's side, a wall round it, struts under it; wingOut: closed glazed cabs past the side */
function wingsInto(b, H, T, below, l, s) {
  const P = H.P, F = H.F, wl = Math.min((T.x1 - T.x0) * 0.5, 4.2 * s), cab = P.wingOut > 0, xf = cab ? T.x0 + 0.5 * P.rakeFore * (T.y1 - T.y0) : T.x0, xm = xf + wl / 2, zIn = cab ? 0.62 * T.hw : wOf(H, T, xm, T.y0) - 0.05, zOut = zIn + P.wings * Math.max(0, (F.hbPlan ?? F.hbDeck)(xm) - 0.15 - zIn) + P.wingOut;
  if (!(zOut - zIn > 0.6)) return;
  const zB = wOf(H, below, xm, below.y0, true), y = T.y0, wd = zOut - zIn, h = T.y1 - T.y0;
  for (const sg of [-1, 1]) {
    if (P.wingOut > 0) {      // a closed cab
      b.box({ s: [wl, h * 0.98, wd], c: [xm, y + h * 0.49, sg * (zIn + wd / 2)], round: 0.06, part: l.house });
      b.box({ s: [0.06, h * 0.42, wd - 0.3], c: [xf - 0.02, y + h * 0.62, sg * (zIn + wd / 2 + 0.1)], round: 0, part: l.glass });
      b.box({ s: [wl - 0.5, h * 0.42, 0.06], c: [xm + 0.1, y + h * 0.62, sg * (zOut + 0.02)], round: 0, part: l.glass });
      b.box({ s: [wl + 0.3, 0.3, wd + 0.3], c: [xm, y + h + 0.05, sg * (zIn + wd / 2 + 0.1)], round: 0.08, part: l.house });
    } else {
      b.box({ s: [wl, 0.25 * s, wd], c: [xm, y + 0.1 * s, sg * (zIn + wd / 2)], round: 0.04, part: l.house });
      b.box({ s: [0.12, 1.2 * s, wd], c: [T.x0 + 0.06, y + 0.75 * s, sg * (zIn + wd / 2)], round: 0.03, part: l.house });
      b.box({ s: [wl, 1.2 * s, 0.12], c: [xm, y + 0.75 * s, sg * (zOut - 0.06)], round: 0.03, part: l.house });
      b.box({ s: [wl, 0.2 * s, Math.min(wd, 4 * s)], c: [xm, T.y1 - 0.1 * s, sg * (zIn + Math.min(wd, 4 * s) / 2)], round: 0.03, part: l.house });
      b.box({ s: [0.8 * s, 1.1 * s, 0.8 * s], c: [T.x0 + 1, y + 0.75 * s, sg * (zOut - 0.9 * s)], round: 0.06, part: l.fittings });
    }
    for (const f of [0.25, 0.6, 0.92]) { const z = zIn + wd * f; if (z - zB < 0.3) continue; b.tube({ pts: [[xm, y - Math.min(2.2 * s, (z - zB) * 1.2), sg * zB], [xm, y - 0.05, sg * z]], r: 0.07 * s, sides: 6, caps: true, part: l.fittings }); }
  }
}

/* the funnel on the house roof, or on a casing off the house; or swept, or swept with wings */
function funnelInto(b, H, l, q) {
  const P = H.P, F = H.F, n = Math.max(2, Math.round(4 * q)), xF = H.xc + P.funnelAt * H.hl, two = P.funnels > 1, fw = P.funnelW * P.beam * (two ? 0.62 : 1), fl = fw * 1.15, r = 0.22 * Math.min(fl, fw), ring = rrect(fl, fw, r, n);
  const zs = two ? [-fw * 0.62, fw * 0.62] : [0], c = H.casing;
  if (c) stack(b, rrect(c.l, c.w, Math.min(c.l, c.w) * 0.12, 2), [c.x, 0], [c.y0, c.y1], l.house, l.roof);
  for (const z of zs) {
    const yb = (c ? c.y1 : H.topAt(xF, z) ?? F.deckY(xF)) - 0.05;
    if (P.funnelShape > 0) { sweptInto(b, H, l, q, xF, z, yb, fw); continue; }
    const ht = P.funnel, rows = [yb, yb + 0.86 * ht, yb + ht], shift = (y) => P.funnelRake * (y - yb);
    stack(b, ring, [xF, z], rows, (cell) => (cell.i === 0 ? l.funnel : l.soot), l.soot, shift);
    const er = Math.max(0.05, 0.075 * fw), sx = shift(yb + ht);
    for (const dz of two ? [0] : [-0.19 * fw, 0.19 * fw]) b.tube({ pts: [[xF + sx + 0.07 * fl, yb + ht - 0.4, z + dz], [xF + sx + 0.07 * fl + P.funnelRake * 0.18 * ht, yb + ht * 1.09, z + dz]], r: er, sides: 8, caps: true, part: l.soot });
    if (P.emblem > 0) emblemInto(b, P, l, xF + shift(yb + 0.48 * ht), yb + 0.48 * ht, z, fw / 2 + 0.03, 0.3 * Math.min(fl, 0.8 * ht));
  }
}
/** the line's emblem on each flat side, in the hull's colour (a ferry's star on a yellow funnel) */
function emblemInto(b, P, l, cx, cy, z, half, R) {
  const N = P.emblem === 1 ? 10 : 16, at = (j) => { const a = Math.PI / 2 + (2 * Math.PI * j) / N, rr = P.emblem === 1 && j % 2 ? 0.42 * R : R; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; };
  for (const sg of [-1, 1]) { const zf = z + sg * half; b.grid(2, N, (i, j) => (i ? [...at(j), zf] : [cx, cy, zf]), { closed: true, part: l.topsides ?? l.funnel, out: [cx, cy, z], crease: 0.3 }); }
}
/* a swept funnel; shape 2 adds wings on top */
function sweptInto(b, H, l, q, xF, z, yb, fw) {
  const P = H.P, ht = P.funnel, fl = P.funnelLen > 0 ? P.funnelLen : 2.2 * fw, K = Math.max(14, Math.round(28 * q)), rk = P.funnelRake * ht, ts = [0, 0.3, 0.6, 0.86, 0.92, 1];
  const lenAt = (t) => fl * (1 - 0.5 * t), widAt = (t) => fw * (1 - 0.3 * t), aftAt = (t) => xF + fl / 2 + 0.35 * rk * t, cxAt = (t) => aftAt(t) - lenAt(t) / 2;
  const ring = (t) => { const L = lenAt(t), W = widAt(t), out = []; for (let k = 0; k < K; k++) { const a = (2 * Math.PI * k) / K, c = Math.cos(a), s = Math.sin(a), px = Math.sign(c) * Math.abs(c) ** 0.7, pz = Math.sign(s) * Math.abs(s) ** 0.7;
    out.push([cxAt(t) + (px * L) / 2, z + ((pz * W) / 2) * (1 - 0.32 * Math.max(0, -c))]); } return out; };
  const rings = ts.map(ring);
  b.grid(ts.length, K, (i, j) => [rings[i][j][0], yb + ts[i] * ht, rings[i][j][1]], { closed: true, part: (c) => (c.i >= 3 ? l.soot : l.funnel), crease: 0.55 });
  const top = rings[ts.length - 1]; b.grid(2, K, (i, j) => (i ? [top[j][0], yb + ht, top[j][1]] : [cxAt(1), yb + ht, z]), { closed: true, part: l.soot, out: [cxAt(1), -1e4, z] });
  const nE = P.exhausts, L1 = lenAt(1);
  for (let k = 0; k < nE; k++) { const u = nE === 1 ? 0.5 : 0.2 + (0.6 * k) / (nE - 1), x = cxAt(1) - L1 / 2 + u * L1, er = clamp(0.07 * fw, 0.12, 0.6), hgt = (0.1 + 0.05 * ((k * 7) % 3)) * ht;
    b.tube({ pts: [[x, yb + ht - 0.3, z + (k % 2 ? 0.25 : -0.25) * er], [x + 0.1 * hgt, yb + ht + hgt, z + (k % 2 ? 0.25 : -0.25) * er]], r: er, sides: 10, caps: true, part: l.fittings }); }
  if (P.emblem > 0) { const t = 0.45; emblemInto(b, P, l, cxAt(t) + 0.12 * lenAt(t), yb + t * ht, z, widAt(t) / 2 + 0.04, 0.26 * Math.min(lenAt(t), 0.7 * ht)); }
  if (P.funnelShape === 2) {      // wings: two swept foils from the funnel's head out and up, tapering, in the funnel's colour with dark ends
    const span = Math.max(1.6 * fw, 0.36 * P.beam), c0 = 0.75 * lenAt(0.9), c1 = 0.42 * c0, yr = yb + 0.9 * ht, M = Math.max(6, Math.round(12 * q)), S = 6;
    for (const sg of [-1, 1]) b.grid(S + 1, M, (i, j) => { const t = i / S, ch = c0 + (c1 - c0) * t, xl = cxAt(0.9) - c0 / 2 + 0.55 * span * t * t + 0.1 * c0 * t, y = yr + 0.32 * span * t ** 1.6, zz = z + sg * (widAt(0.9) * 0.3 + span * t), a = (2 * Math.PI * j) / M;
      return [xl + ch * (0.5 + 0.5 * Math.cos(a)), y + 0.09 * ch * Math.sin(a), zz]; }, { closed: true, part: (c) => (c.i >= S - 1 ? l.soot : l.funnel), crease: 0.6 });
  }
}

/* one enclosed lifeboat, bow toward -x, keel at y */
function lifeboatInto(b, x, y, z, bl, l, q) {
  const { H: bh, B: bb } = boatDims(bl), g = 0.42 * bh, ch = bh - g, nu = Math.max(8, Math.round(14 * q)), nv = Math.max(6, Math.round(10 * q)), hull = l.boatHull ?? l.house;
  const hwAt = (u) => (bb / 2) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * u) ** (u < 0 ? 2.2 : 3))), us = Array.from({ length: nu + 1 }, (_, i) => -0.5 + i / nu);
  b.grid(nu + 1, nv + 1, (i, j) => { const u = us[i], w = hwAt(u), a = (Math.PI * j) / nv, kk = 1 - 0.25 * Math.abs(2 * u) ** 2; return [x + u * bl, y + g - g * kk * Math.sin(a) ** 0.8, z + w * Math.cos(a)]; }, { part: hull, out: [x, y + g, z], crease: 0.9 });
  const cu = us.map((u) => u * 0.94);
  b.grid(nu + 1, nv + 1, (i, j) => { const u = cu[i], w = hwAt(u) * 0.97, a = (Math.PI * j) / nv, c = Math.cos(a), s = Math.sin(a), e = Math.sqrt(Math.max(0, 1 - Math.abs(2 * u / 0.96) ** 4));
    return [x + u * bl, y + g + ch * e * Math.abs(s) ** 0.45, z + w * Math.sign(c) * Math.abs(c) ** 0.6 * (1 - 0.12 * s)]; }, { part: l.lifeboat, out: [x, y + g, z], crease: 0.9 });
  b.box({ s: [bl * 1.0, 0.1 * bh, 0.06], c: [x, y + g, z + bb / 2], round: 0.02, part: l.fittings });
  b.box({ s: [bl * 1.0, 0.1 * bh, 0.06], c: [x, y + g, z - bb / 2], round: 0.02, part: l.fittings });
  for (const u of [-0.2, 0.22]) b.box({ s: [0.16 * bl, 0.12 * ch, 0.6 * bb], c: [x + u * bl, y + bh - 0.02 * ch, z], round: 0.04, part: hull });
}
/* lifeboats on gravity davits beside a deck; in a bay: a continuous row under the deck above */
function boatsInto(b, H, l, q, lod) {
  const P = H.P, list = H.tiers.filter((T) => !T.wheel), T = list[Math.min(P.boatDeck, list.length - 1)]; if (!T) return;
  const bl = P.boatLen, sc = bl / 8.4, { H: bh, B: bb } = boatDims(bl), n = P.lifeboats, gap = P.boatGap * bl, span = n * bl + (n - 1) * gap, len = T.x1 - T.x0t;
  const xm = T.boats ? T.boats.xm : T.x0t + len * (P.boatAt >= 0 ? P.boatAt : n === 1 ? 0.72 : 0.5), bay = !!T.boats, y = bay ? T.y0 + (T.openBay ? 0.55 : 1.0) * sc : T.y0 + 0.2 * P.deckH;
  for (let k = 0; k < n; k++) {
    const x = xm - span / 2 + bl / 2 + k * (bl + gap);
    for (const sg of [-1, 1]) {
      const zw = sg * wOf(H, T, clamp(x, T.x0, T.x1), T.y0), z = zw + sg * (bb / 2 + 0.45 * sc);
      lifeboatInto(b, x, y, z, bl, l, q);
      for (const dx of [-0.36 * bl, 0.36 * bl]) {      // the davit arms: from the deck behind the boat up and out over it, the falls down to its lifting hooks
        b.tube({ pts: [[x + dx, y - 0.6 * sc, zw], [x + dx, y + bh + 0.5 * sc, zw + (z - zw) * 0.35], [x + dx, y + bh + 0.9 * sc, z]], r: 0.15 * sc, sides: 6, caps: true, part: l.fittings, sub: 3 });
        b.tube({ pts: [[x + dx, y + bh + 0.9 * sc, z], [x + dx, y + bh - 0.05, z]], r: 0.025 * sc, sides: 4, part: l.fittings });
      }
    }
  }
  if (bay && !T.openBay && lod < 3) for (const sg of [-1, 1]) {      // the promenade's railing along the deck edge under the boats
    const xs = []; for (let k = 0; k <= 60; k++) xs.push(T.ins.a - T.ins.r + ((T.ins.b + T.ins.r - (T.ins.a - T.ins.r)) * k) / 60);
    const path = xs.map((x) => [x, T.y0 + 0.05, sg * (wOf(H, T, x, T.y0, true) - 0.25)]); kitInto(b, 'railing', { height: 1.05, rails: 3, postSpacing: 1.6 }, { label: l.rail, lod, path: sg > 0 ? path : path.reverse() });
  }
  if (P.boatRoof && !bay) {      // the deck above runs out over the boats, a cantilevered slab with a fascia
    const yR = Math.max(T.yc, y + bh + 0.6 * sc), th = Math.max(0.2, H.lipT * 1.6), x0 = xm - span / 2 - 0.4 * sc, x1 = xm + span / 2 + 0.4 * sc, wm = wOf(H, T, clamp(xm, T.x0, T.x1), T.y0), out = wm + bb * 1.25 + 0.4 * sc;
    for (const sg of [-1, 1]) {
      b.box({ s: [x1 - x0, th, out - wm + 0.3], c: [(x0 + x1) / 2, yR + th / 2, sg * (wm - 0.3 + out) / 2], round: th * 0.3, part: l.house });
      b.box({ s: [x1 - x0, th * 2.2, 0.08], c: [(x0 + x1) / 2, yR + th * 0.4, sg * (out - 0.04)], round: 0.03, part: l.house });
    }
  }
}

/* the radar mast on the top roof */
function mastInto(b, H, l) {
  const P = H.P, T = H.tiers[H.tiers.length - 1], hm = P.houseMast, s = hm / 8, xm = T.x0t + (T.x1 - T.x0t) * (P.bridgeDeck > 0 ? 0.15 : 0.66), y = T.yc, wmax = Math.max(0.6, T.hw * 1.6);
  b.tube({ pts: [[xm, y, 0], [xm, y + hm / 2, 0], [xm, y + hm, 0]], r: (t) => 0.17 * s * (1 - 0.4 * t), sides: 8, caps: true, part: l.fittings });
  b.box({ s: [0.4 * s, 0.22 * s, Math.min(6.5 * s, wmax)], c: [xm, y + 0.65 * hm, 0], round: 0.04 * s, part: l.fittings });
  b.box({ s: [Math.min(3.2 * s, T.x1 - T.x0t), 0.2 * s, Math.min(3.2 * s, wmax)], c: [xm, y + 0.33 * hm, 0], round: 0.04 * s, part: l.fittings });
  b.box({ s: [0.35 * s, 0.3 * s, Math.min(3.9 * s, wmax)], c: [xm, y + 0.33 * hm + 0.45 * s, 0], round: 0.08 * s, part: l.house });
  b.box({ s: [0.35 * s, 0.3 * s, Math.min(2.6 * s, wmax * 0.6)], c: [xm, y + 0.65 * hm + 0.4 * s, Math.min(1.6 * s, wmax * 0.3)], round: 0.08 * s, part: l.house });
  b.blob({ c: [xm, y + hm + 0.2 * s, 0], r: [0.25 * s, 0.25 * s, 0.25 * s], seg: 8, part: l.house });
  for (const z of [-1, 1]) { const zz = z * Math.min(2.4 * s, wmax / 2 - 0.1); b.tube({ pts: [[xm, y + 0.65 * hm, zz], [xm, y + 0.65 * hm + 2.4 * s, zz]], r: 0.04 * s, sides: 4, part: l.fittings });
    if (T.hw > 1.2 && !(P.domes > 0)) b.blob({ c: [T.x0t + 1.4 * s, y + 0.45 * s, z * Math.min(5 * s, T.hw * 0.7)], r: [0.45 * s, 0.45 * s, 0.45 * s], seg: 8, part: l.house }); }
}

/* a cruise ship's top deck: pools in a teak surround (the rail's piece: the teak of the handrails) with hot tubs and rows of loungers, a slide spiralling off a tower, white domes on pedestals */
function lidoInto(b, H, l, q, lod) {
  const P = H.P, T = H.tiers.filter((t) => !t.wheel).at(-1), len = T.x1 - T.x0t, y = T.yc, W = 2 * Math.max(1, wOf(H, T, (T.x0t + T.x1) / 2, T.y1, true)), xF = H.xc + P.funnelAt * H.hl, deck = l.rail ?? l.deck, water = l.water ?? l.glass, white = l.boatHull ?? l.house;
  const pools = [];
  for (let k = 0; k < P.pool; k++) {
    const pl = clamp(0.16 * len, 8, 22) * (k ? 0.7 : 1), pw = clamp(0.3 * W, 4, 12) * (k ? 0.8 : 1), x = T.x0t + len * [0.42, 0.24, 0.6][k], sx = pl + 9, sz = Math.min(W - 3, pw + 8);
    if (x + pl / 2 > xF - 4 && x - pl / 2 < xF + 4 && P.funnel > 0) continue; pools.push(x);
    b.box({ s: [sx, 0.08, sz], c: [x, y + 0.04, 0], round: 0, part: deck });
    b.box({ s: [pl + 0.8, 0.5, pw + 0.8], c: [x, y + 0.25, 0], round: 0.12, part: white });
    b.grid(2, 2, (i, j) => [x + (i - 0.5) * pl, y + 0.44, (j - 0.5) * pw], { part: water, out: [x, -1e4, 0] });
    for (const sg of [-1, 1]) { const tx = x + sg * (pl / 2 + 2.6), tr = 1.4;      // hot tubs at the pool's ends
      b.tube({ pts: [[tx, y, 0], [tx, y + 0.55, 0]], r: tr + 0.25, sides: 16, caps: true, part: white });
      b.at(TM.move(tx, y + 0.57, 0), () => b.disc({ r: tr, seg: 16, part: water })); }
    if (lod < 2) for (const sg of [-1, 1]) for (let u = -sx / 2 + 1; u <= sx / 2 - 1; u += 1.1) b.box({ s: [0.7, 0.32, 1.9], c: [x + u, y + 0.24, sg * (pw / 2 + 2.2)], round: 0.08, part: white });
  }
  for (let k = 0; k < P.slide; k++) {      // a slide tower beside the funnel, its tube spiralling down to the deck
    const sg = k ? -1 : 1, cx = (P.funnel > 0 ? xF : T.x1) - clamp(0.06 * len, 6, 14), cz = sg * (W / 2 - 4.5), ht = 9, R = 3.2, N = Math.max(24, Math.round(60 * q)), turns = 2.25;
    b.tube({ pts: [[cx, y, cz], [cx, y + ht + 1, cz]], r: 0.9, sides: 8, caps: true, part: l.fittings });
    b.tube({ pts: Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = 2 * Math.PI * turns * t * sg; return [cx + R * Math.cos(a), y + ht - (ht - 0.6) * t, cz + R * Math.sin(a)]; }), r: 0.55, sides: 10, caps: true, part: l.lifeboat, sub: 1 });
  }
  if (P.domes > 0) {      // radomes: white balls on short pedestals, in pairs athwartships, the first by the mast forward
    const top = H.tiers.at(-1);
    for (let k = 0; k < P.domes; k++) { const pair = Math.floor(k / 2), t = [0.14, 0.82, 0.5][pair] ?? 0.5, Tt = pair === 0 ? top : T, x = Tt.x0t + (Tt.x1 - Tt.x0t) * t, wz = wOf(H, Tt, x, Tt.y1, true), z = (k % 2 ? -1 : 1) * Math.min(wz - 2.5, 0.42 * wz + 2), r = clamp(0.045 * P.beam, 1, 2.2), yy = Tt.yc;
      b.tube({ pts: [[x, yy, z], [x, yy + 1.6 * r, z]], r: 0.25 * r, sides: 8, caps: true, part: l.fittings });
      b.blob({ c: [x, yy + 2.4 * r, z], r: [r, r, r], seg: Math.max(10, Math.round(16 * q)), part: white }); }
  }
}

/** windows in the hull's sides: rows one deck apart below the deck, only along the parallel body where the side is near flat; each a quad of glass just proud of the plating */
function portsInto(b, F, l) {
  const P = F.P, L = P.length, w = P.portPitch * P.portW, h = Math.min(w * 0.8, P.deckH * 0.42), x0 = F.bowX + 0.06 * L, x1 = F.sternX - 0.05 * L, n = Math.floor((x1 - x0) / P.portPitch), clear = bowPlan(F)?.boxes ?? [], off = overlayOff(F) * 1.2;
  // each corner found on the plating (kit/bow.js onHull), so the rows run on round the curve of the bow instead of stopping where the side stops being flat
  for (let r = 0; r < P.ports; r++) for (let k = 0; k <= n; k++) {
    const x = x0 + k * P.portPitch, sb = F.stripeAt?.(x), band = sb && sb[1] - sb[0] > 2.2 * h, y = (band ? (sb[0] + sb[1]) / 2 - 0.05 * h : P.freeboard - 0.55 * P.deckH) - r * P.deckH; if (y - h / 2 < P.boot + 0.4 || y + h / 2 > F.deckY(x) - 0.25) continue;
    if (F.hbAt(x - w / 2, y) < 0.3 * F.H || Math.abs(F.hbAt(x + 0.5, y) - F.hbAt(x - 0.5, y)) > 0.55) continue;
    if (clear.some(([a, c, d, e]) => x + w / 2 > a - 0.4 && x - w / 2 < c + 0.4 && y + h / 2 > d - 0.3 && y - h / 2 < e + 0.3)) continue;      // the bow's name, anchors and openings stay clear
    for (const s of [-1, 1]) b.grid(2, 2, (i, j) => onHull(F, x + (j - 0.5) * w, y + (i - 0.5) * h, s, off).p, { part: l.glass, out: [x, y, 0] });
  }
}

/** a tug's fender: a rubber band round the sheer, thick at the bow, across the transom */
function fenderInto(b, F, l, q) {
  const P = F.P, fr = P.fender, xs = F.stations(0.35 * q).filter((x) => F.hbDeck(x) > 0.05 && x < F.sternX - 0.01), yAt = (x) => F.deckY(x) - fr * 0.8 - 0.12, zAt = (x) => F.hbDeck(x) + fr * 0.45;
  const pts = [...[...xs].reverse().map((x) => [x, yAt(x), zAt(x)]), [F.bowX - fr * 0.3, yAt(F.bowX), 0], ...xs.map((x) => [x, yAt(x), -zAt(x)])];
  if (P.transom > 0.1) { const x = xs[xs.length - 1]; pts.push([x + fr * 0.2, yAt(x), 0], pts[0]); }
  const nb = xs.length + 1, total = pts.length - 1;
  b.tube({ pts, r: (t) => fr * (1 + 0.9 * Math.exp(-(((t * total - nb + 1) / (0.12 * nb)) ** 2))), sides: Math.max(6, Math.round(10 * q)), caps: true, part: l.fender, crease: 0.9 });
}
