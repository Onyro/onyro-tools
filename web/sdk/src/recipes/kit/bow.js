// What makes a ship's ends read as a ship's and not a blank white wall: anchor pockets with the anchor stowed in them, the name along the bow and again at the stern over the port of registry, the openings of the mooring deck under the forecastle, a ro-pax ferry's big hull lettering, its stern ramp and a cruise ship's painted bow. Everything sits on the hull's own surface (kit/hull.js hullForm hbAt), corner by corner, so it follows the flare and the curve of the bow and the round of the stern. the lettering is kit/letters.js (a geometric sans, upper and lower case) instead of 5 x 7 blocks, which read as a toy; overlays stand off the plating in proportion to the ship, so a 270 m hull's paint does not flicker at 300 m. Pure JavaScript on the hard kit's Part. bowInto(b, F, labels) labels { stripe (the letters, the bow paint), boot (its edge line), soot (the dark recesses), fittings (anchors, hinges), deck (the ramp) } knobs anchors, name, port, mooring, livery, liveryAt, bowPaint, ramp (HULL_SCHEMA) bowPlan(F) -> { anchor, mooring, name, sternName, line, boxes } where they go (cached per form); the hull's window rows keep clear of the boxes SHIP_NAMES, LINE_NAMES, PORTS what the `name`, `livery` and `port` knobs pick (1..); never a real company's mark onHull(F, x, y, side, off) -> { p, n, t } a point on the plating (side +1 starboard, -1 port), stood off by off, with its outward normal and the tangent toward the reading direction overlayOff(F) how far painted overlays stand off the plating (the hull windows and letters stand a step further)
import { T as TM } from '../hard/kit.js';
import { textInto, textLen as fontLen } from './letters.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const SHIP_NAMES = ['', 'NAXOS', 'PAROS', 'AEGEAN', 'ARTEMIS', 'POSEIDON', 'ODYSSEUS', 'KALLISTI', 'SEA STAR', 'HELIOS', 'ATHENA', 'DELOS', 'MELINA'];
export const LINE_NAMES = ['', 'Aegean Lines', 'Island Star', 'Hellas Ferries', 'Cyclades Line'];
export const PORTS = ['', 'ΠΕΙΡΑΙΕΥΣ', 'PIRAEUS', 'SYROS', 'VALLETTA'];
export const overlayOff = (F) => 0.02 + 0.0004 * F.P.length;
const NAME_FONT = { weight: 0.16, track: 0.2 }, LINE_FONT = { weight: 0.15, track: 0.1 }, textLen = (s, h, o) => fontLen(s, h, o);

/** a point on the plating at (x, y) on one side, stood off by off, with its outward normal and the tangent that reads bow to stern on starboard, stern to bow on port */
export function onHull(F, x, y, side, off = 0) {
  const hb = F.hbAt(x, y), e = 0.25, hx = (F.hbAt(x + e, y) - F.hbAt(x - e, y)) / (2 * e), hy = (F.hbAt(x, y + e) - F.hbAt(x, y - e)) / (2 * e);
  const nl = Math.hypot(hx, hy, 1), n = [-hx / nl, -hy / nl, side / nl], tl = Math.hypot(n[2], n[0]) || 1, t = [n[2] / tl, 0, -n[0] / tl];
  return { p: [x + n[0] * off, y + n[1] * off, side * hb + n[2] * off], n, t, hb };
}
/** a flat patch laid on the plating: corners each found on the hull, so it bends with the bow */
function patch(b, F, x0, x1, y0, y1, side, off, part) {
  const nx = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 1.5)), ny = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 1.5));
  b.grid(ny + 1, nx + 1, (i, j) => onHull(F, x0 + ((x1 - x0) * j) / nx, y0 + ((y1 - y0) * i) / ny, side, off).p, { part, out: [(x0 + x1) / 2, (y0 + y1) / 2, 0], crease: 0.6 });
}
/** the first x at or aft of x where the plating at height y stands out (the raked stem: forward of it there is no hull at that height) */
function aftOfStem(F, x, y) {
  if (F.hbAt(x, y) >= 0.05) return x; let a = x, c = x + 0.15 * F.L; if (F.hbAt(c, y) < 0.05) return c;
  for (let k = 0; k < 24; k++) { const m = (a + c) / 2; if (F.hbAt(m, y) >= 0.05) c = m; else a = m; } return c;
}

export function bowInto(b, F, l) {
  const P = F.P, L = P.length, B = bowPlan(F); if (!B) return;
  const off = overlayOff(F);
  if (P.bowPaint > 0) bowPaintInto(b, F, l, off);
  // anchor pockets: a dark recess each side where the bow is still full, the stowed anchor's crown and shank in it, a rust-dark hawse lip above
  if (B.anchor) {
    const { x: xa, y, w, h } = B.anchor;
    for (const side of [-1, 1]) {
      patch(b, F, xa - w / 2, xa + w / 2, y - h / 2, y + h / 2, side, off, l.soot);
      const { p, n, t } = onHull(F, xa, y, side, off * 2.2);
      b.push([t[0], 0, n[0], p[0], t[1], 1, n[1], p[1], t[2], 0, n[2], p[2]]);
      b.box({ s: [0.13 * w, 0.62 * h, 0.08 * w], c: [0, 0.08 * h, 0], round: 0.02 * w, part: l.fittings });
      b.box({ s: [0.62 * w, 0.12 * h, 0.1 * w], c: [0, -0.28 * h, 0], round: 0.03 * w, part: l.fittings });
      for (const sg of [-1, 1]) b.at(TM.chain(TM.move(sg * 0.27 * w, -0.17 * h, 0), TM.rotZ(sg * 0.5)), () => b.box({ s: [0.1 * w, 0.26 * h, 0.09 * w], c: [0, 0, 0], round: 0.02 * w, part: l.fittings }));
      b.pop();
      patch(b, F, xa - w * 0.18, xa + w * 0.18, y + h / 2, y + h / 2 + 0.12 * h, side, off, l.soot);
    }
  }
  // the mooring deck's openings under the forecastle: a row of dark rounded slots each side, just aft of the anchors
  for (const m of B.mooring) for (const side of [-1, 1]) patch(b, F, m.x - m.w / 2, m.x + m.w / 2, m.y - m.h / 2, m.y + m.h / 2, side, off * 1.4, l.soot);
  // the ship's name at the bow and at the stern quarter over its port of registry, in the band's colour; a ferry line's name big aft of amidships
  for (const t of [B.name, B.sternName, B.port, B.line]) if (t) lettersInto(b, F, t.text, t.x0, t.yTop, t.h, off * 1.5, l.stripe, t.font);
  if (P.ramp > 0) rampInto(b, F, l, off);
}

const PLAN = new WeakMap();
/** where the bow's pieces go (anchor pocket, mooring openings, the names, the line's lettering), and their boxes [x0, x1, y0, y1]: the hull's window rows keep clear of them (superstructure.js) */
export function bowPlan(F) {
  if (PLAN.has(F)) return PLAN.get(F);
  const P = F.P, L = P.length, H = F.H; let B = null;
  if (!F.twin && L >= 30) {
    B = { anchor: null, mooring: [], name: null, sternName: null, port: null, line: null, boxes: [] };
    if (P.anchors > 0) { const w = clamp(0.02 * L, 0.9, 5), h = 0.78 * w, x0 = F.bowX + Math.max(0.05 * L, w * 1.4), y = clamp(0.62 * P.freeboard, P.boot + h, P.freeboard - 0.2), x = x0 + (F.hbAt(x0, y) < 0.35 * H ? 0.02 * L : 0);
      B.anchor = { x, y, w, h }; B.boxes.push([x - w / 2, x + w / 2, y - h / 2, y + h / 2 + 0.12 * h]); }
    if (P.mooring > 0) {      // one row at the forecastle deck's height, and only under the forecastle when there is one (aft of its end the deck is a step lower)
      const w = clamp(0.011 * L, 0.8, 3), h = clamp(0.006 * L, 0.55, 1.5), x0 = F.bowX + Math.max(0.06 * L, 2.2 * w), y = F.deckY(x0) - 0.45 - 0.004 * L - h / 2, xEnd = P.forecastle > 0 ? F.fcsleEnd - 0.5 : Infinity;
      for (let k = 0; k < P.mooring; k++) { const x = x0 + k * w * 1.45; if (x + w / 2 > xEnd || F.hbAt(x, y) < 0.4 * H) continue; B.mooring.push({ x, y, w, h }); B.boxes.push([x - w / 2, x + w / 2, y - h / 2, y + h / 2]); } }
    // the name: small, under the band, on the bow aft of the anchor, and again near the stern over the port of registry
    const name = SHIP_NAMES[P.name] ?? '', under = (x, h) => { const band = F.stripeAt?.(x); return band && band[1] > band[0] ? Math.min(band[0] - 0.4 * h, F.deckY(x) - 0.6 * h) : F.deckY(x) - 0.6 * h; };
    if (name) { const h = clamp(0.0085 * L, 0.45, 2.4), len = textLen(name, h, NAME_FONT), x0 = Math.max(F.bowX + clamp(0.1 * L, 3, 40), P.forecastle > 0 ? F.fcsleEnd + 1 : -Infinity, B.anchor ? B.anchor.x + B.anchor.w : -Infinity), yTop = under(x0 + len / 2, h);
      if (yTop - h > P.boot + 0.4) { B.name = { text: name, x0, yTop, h, font: NAME_FONT }; B.boxes.push([x0, x0 + len, yTop - h, yTop]); }
      if (L >= 60) { const x1 = F.sternX - clamp(0.05 * L, 3, 20), x0s = x1 - len, yS = under(x0s + len / 2, h), port = PORTS[P.port] ?? '';
        if (yS - h > P.boot + 0.4) { B.sternName = { text: name, x0: x0s, yTop: yS, h, font: NAME_FONT }; B.boxes.push([x0s, x1, yS - h, yS]);
          if (port) { const hp = 0.62 * h, lp = textLen(port, hp, NAME_FONT), xp = x1 - (len + lp) / 2, yp = yS - 1.5 * h; if (yp - hp > P.boot + 0.4) { B.port = { text: port, x0: xp, yTop: yp, h: hp, font: NAME_FONT }; B.boxes.push([xp, xp + lp, yp - hp, yp]); } } } } }
    // the line's name: big, between the boot-topping and the band, centred liveryAt along the hull
    const line = LINE_NAMES[P.livery] ?? '';
    if (line) { const xc = F.bowX + P.liveryAt * L, band = F.stripeAt?.(xc), top = band && band[1] > band[0] ? band[0] : F.deckY(xc) - 0.5, room = top - P.boot - 0.8, h = Math.min(clamp(0.024 * L, 1, 5.5), room * 0.62), len = textLen(line, h, LINE_FONT), x0 = clamp(xc - len / 2, F.bowX + 0.12 * L, F.sternX - 0.06 * L - len);
      if (h > 0.6) { const yTop = P.boot + 0.4 + (room + h) / 2; B.line = { text: line, x0, yTop, h, font: LINE_FONT }; B.boxes.push([x0, x0 + len, yTop - h, yTop]); } }
  }
  PLAN.set(F, B); return B;
}

/** letters on the plating from x0 aft, top at yTop, cap height h (kit/letters.js); each side reads left to right to whoever looks at it */
function lettersInto(b, F, text, x0, yTop, h, off, part, font = NAME_FONT) {
  const len = textLen(text, h, font), y0 = yTop - h;
  for (const side of [-1, 1]) {
    const xOf = (u) => (side > 0 ? x0 + u : x0 + len - u);
    textInto(b, text, (u, v) => onHull(F, xOf(u), y0 + v, side, off).p, { h, ...font, part, maxSeg: Math.max(0.4, h * 0.35), out: (u, v) => [xOf(u), y0 + v, 0] });
  }
}

/*
 * a cruise ship's painted bow: from the stem back to bowPaint of the length, the boot-topping up to just under the sheer forward, its top edge sweeping down
 * to the waterline aft; edged with a line in the boot-topping's colour
 */
function bowPaintInto(b, F, l, off) {
  const P = F.P, L = P.length, xb = F.bowX + P.bowPaint * L, xa = F.bowX + 0.42 * P.bowPaint * L, y0 = P.boot - 0.02, edge = clamp(0.0012 * L, 0.12, 0.45);
  const yTop = (x) => { const t = clamp((x - xa) / (xb - xa), 0, 1), s = t * t * (3 - 2 * t); return y0 + (F.deckY(x) - 0.35 - 0.003 * L - y0) * (1 - s); };
  const nx = Math.max(12, Math.ceil((xb - F.bowX) / 1.6)), ny = 6, xs = Array.from({ length: nx + 1 }, (_, j) => F.bowX + ((xb - F.bowX) * j) / nx);
  for (const side of [-1, 1]) {
    const at = (x, y, o2) => onHull(F, aftOfStem(F, x, y), y, side, o2).p;
    b.grid(ny + 1, nx + 1, (i, j) => { const x = xs[j], yt = Math.max(y0 + 0.01, yTop(x) - edge * 0.5); return at(x, y0 + ((yt - y0) * i) / ny, off * 0.7); }, { part: l.stripe, out: [F.bowX + 0.5 * P.bowPaint * L, P.freeboard * 0.4, 0], crease: 0.6, skip: (c) => yTop(xs[c.j]) - y0 < edge * 0.6 });
    b.grid(2, nx + 1, (i, j) => { const x = xs[j], yt = yTop(x); return at(x, Math.max(y0, yt - edge * 0.5 + i * edge), off * 0.85); }, { part: l.boot ?? l.soot, out: [F.bowX + 0.5 * P.bowPaint * L, P.freeboard * 0.4, 0], crease: 0.6, skip: (c) => yTop(xs[c.j]) - y0 < edge * 0.6 });
  }
}

/** the stern's plating at (z, y): where the hull's half-breadth comes down to |z| near the aft end (bisection along x); null where the hull is narrower */
function sternAt(F, z, y, off) {
  let a = F.sternX - Math.max(0.1 * F.L, 2), c = F.sternX + 0.01; if (F.hbAt(a, y) < Math.abs(z)) return null;
  for (let k = 0; k < 28; k++) { const m = (a + c) / 2; if (F.hbAt(m, y) >= Math.abs(z)) a = m; else c = m; }
  return [a + off, y, z];
}
/** a ro-pax stern door: closed, its frame and hinges on the plating; open, the dark mouth of the car deck and the ramp lowered aft */
function rampInto(b, F, l, off) {
  const P = F.P, w = clamp(0.36 * P.beam, 3.5, 14), y0 = Math.max(P.boot + 0.6, 1.2), y1 = y0 + clamp(Math.min(0.62 * P.freeboard, 6.2), 2.6, 7), fw = clamp(0.012 * w, 0.06, 0.16);
  const g = (z0, z1, ya, yb, o2, part) => { const n = Math.max(2, Math.ceil(Math.abs(z1 - z0) / 1.2)), pts = []; for (let i = 0; i <= 1; i++) for (let j = 0; j <= n; j++) { const p = sternAt(F, z0 + ((z1 - z0) * j) / n, i ? yb : ya, o2); if (!p) return; pts.push(p); }
    b.grid(2, n + 1, (i, j) => pts[i * (n + 1) + j], { part, out: [F.sternX - 10, (ya + yb) / 2, 0], crease: 0.6 }); };
  if (!sternAt(F, w / 2, y0, 0) || !sternAt(F, w / 2, y1, 0)) return;
  if (P.ramp === 1) {
    g(-w / 2, w / 2, y1 - fw, y1, off, l.soot); g(-w / 2, -w / 2 + fw, y0, y1, off, l.soot); g(w / 2 - fw, w / 2, y0, y1, off, l.soot); g(-w / 2, w / 2, y0, y0 + fw, off, l.soot);
    for (const z of [-0.36 * w, 0.36 * w]) { const p = sternAt(F, z, y0 + 0.05, off * 3); if (p) b.box({ s: [0.5, 0.35, 0.7], c: p, round: 0.06, part: l.fittings });
      const q = sternAt(F, z, y1 + 0.6, off * 4); if (q) b.tube({ pts: [q, [q[0] + 0.05, y1 + 2.2, z]], r: 0.12, sides: 8, caps: true, part: l.fittings }); }
  } else {
    g(-w / 2, w / 2, y0, y1, off, l.soot);
    const p = sternAt(F, 0, y0, 0), rl = 0.85 * (y1 - y0), dn = 0.18, x = p[0];
    b.at(TM.chain(TM.move(x, y0, 0), TM.rotZ(-dn)), () => b.box({ s: [rl, 0.35, w * 0.96], c: [rl / 2, -0.18, 0], round: 0.05, part: l.deck ?? l.fittings }));      // hinged at the sill, down aft
  }
}
