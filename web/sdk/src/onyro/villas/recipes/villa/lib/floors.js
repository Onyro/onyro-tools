// floors.js: multi-unit floors for apartment blocks, offices and mixed use. Per storey of a block: a core (stair, lifts above 3 storeys, a lobby; washrooms for offices; a second stair in tall blocks) as a band across the plate, and units around it (1 to 4: left/right, split front/back). Inside a flat: an entrance hall at the core, a corridor spine, a day row on one facade and a night row on the other (single-aspect flats put the wet rooms on the inner side); a programme bought by the flat's area (rules-bld.js). Inside a tenancy: reception at the core, meeting and focus rooms and a kitchenette in the inner band, open plan along the glass. Ground-floor shops: a sales floor on the street with a store and a WC behind. Coordinates are volume-local metres; the street is -z (the back face), the garden +z. Pure and seeded.
import { BLD, buysFor } from './rules-bld.js';
const R2 = x => +x.toFixed(2), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const OPEN = [['living', 'kitchen'], ['living', 'dining'], ['dining', 'kitchen'], ['hall', 'corridor'], ['corridor', 'corridor'], ['lobby', 'lobby'], ['lobby', 'stair'], ['lobby', 'landing'], ['open', 'open'], ['reception', 'open'], ['shop', 'shop']];
const isOpen = (a, b) => OPEN.some(([p, q]) => (a === p && b === q) || (a === q && b === p));
const W = { living: [5.0, 7.5], dining: [3.4, 4.2], kitchen: [3.4, 4.4], study: [3.0, 3.6], master: [3.9, 4.6], bedroom: [3.2, 3.8], ensuite: [2.0, 2.5], bath: [2.4, 2.9], utility: [1.8, 2.2], store: [1.3, 1.6], wc: [1.3, 1.5], dressing: [1.9, 2.3] };
const PRIO = { living: 10, kitchen: 9.5, master: 9, bedroom: 8, bath: 8.5, ensuite: 8.2, dining: 6, study: 5, utility: 4.5, wc: 4, dressing: 3.5, store: 3 };

// allocate items along a run of length L: drop the lowest priority until the minimums fit, then share the rest
function alloc(items, L) {
  let list = items.slice(); const dropped = [];
  while (list.length && list.reduce((s, i) => s + i.w[0], 0) > L) { const lo = list.reduce((m, i) => (i.prio < m.prio ? i : m)); dropped.push(lo); list = list.filter(i => i !== lo); }
  const minS = list.reduce((s, i) => s + i.w[0], 0), span = list.reduce((s, i) => s + i.w[1] - i.w[0], 0) || 1, rest = Math.max(0, L - minS);
  let ws = list.map(i => i.w[0] + Math.min(i.w[1] - i.w[0], rest * (i.w[1] - i.w[0]) / span));
  const left = L - ws.reduce((s, x) => s + x, 0), g = list.findIndex(i => i.grow);
  if (left > 0.01 && list.length) { if (g >= 0) ws[g] += left; else if (left >= 1.2) { list = [...list, { type: 'store', w: [left, left], prio: 0 }]; ws = [...ws, left]; } else ws[ws.length - 1] += left; } // spare length: the growing room takes it, else a store
  return { list, ws, dropped };
}

export function planFloors(plan, spaces, k, R, { fitRoom, addOpening, faceFrame }) {
  const T = [], units = [], links = [], notes = [], wcs = [];
  const mk = (sp, type, x0, x1, z0, z1, o = {}) => { const r = { type, sp, x0: R2(Math.min(x0, x1)), x1: R2(Math.max(x0, x1)), z0: R2(Math.min(z0, z1)), z1: R2(Math.max(z0, z1)), ...o }; if (r.x1 - r.x0 > 0.6 && r.z1 - r.z0 > 0.6) T.push(r); return r; };
  const bldStoreys = new Set(spaces.map(s => Math.round((s.v.y + s.y) * 2) / 2)).size; // storeys of the whole building, across stacked blocks
  const vols = [...new Set(spaces.map(s => s.v))].sort((a, b) => b.w * b.d - a.w * a.d || a.y - b.y), jit = ((plan.seed * 9301 + 49297) % 233280) / 233280;
  const above = (v, s) => s < v.st - 1 || plan.volumes.some(o => o !== v && o.int && Math.abs(o.y - (v.y + v.h)) < 0.6 && Math.abs(o.x - v.x) < (o.w + v.w) / 2 - 1 && Math.abs(o.z - v.z) < (o.d + v.d) / 2 - 1);
  for (const v of vols) { const sps = spaces.filter(s => s.v === v).sort((a, b) => a.s - b.s), S = v.st;
    for (const sp of sps) {
      const use = sp.s === 0 && v.gf ? v.gf : v.prog === 'house' ? (k.programme === 'house' ? 'flats' : k.programme) : v.prog; // the ground storey can have its own use (shops, a lobby, offices)
      const office = use === 'office' || use === 'cafe';
      const access = v.access || (use === 'flats' ? k.access : null);
      if (use === 'flats' && (access === 'corridor' || access === 'deck')) { accessFloor(sp, v, access); continue; } // corridor and deck (gallery) access blocks
      const X0 = sp.x0, X1 = sp.x1, Z0 = sp.z0, Z1 = sp.z1, Wd = X1 - X0, D = Z1 - Z0;
      // the core band: where it sits along the plate follows the split between units
      const isPH = !above(v, sp.s) && v.st === 1 && v.w * v.d < 0.85 * Math.max(...vols.map(o => o.w * o.d)); // a set-back penthouse storey: at most two dual-aspect flats
      const n = use === 'shops' ? Math.max(1, k.shopsPerFloor || 2) : office ? clamp(k.tenantsPerFloor || 1, 1, 3) : clamp(isPH ? Math.min(2, k.flatsPerFloor || 2) : k.flatsPerFloor || 2, 1, 4);
      const split = office ? String(k.tenantSplit || '50/30/20').split('/').map(Number).filter(x => x > 0) : [];
      let cw = office || v.prog === 'office' ? clamp(Wd * 0.16, 8, 11) : 7.2; if (plan._core0 && plan._core0.cw !== cw && plan._core0.x0 - v.x >= X0 - 0.01 && plan._core0.x0 - v.x + plan._core0.cw <= X1 + 0.01) cw = plan._core0.cw; /* a narrower or wider plate above takes the building's first core */ let one = n === 1 && !(use === 'shops');
      const leftShare = office && n >= 2 ? (split[0] || 50) / split.slice(0, n).reduce((s, x) => s + x, 0) : 0.5 + (one ? -0.5 : (jit - 0.5) * 0.16);
      let cx0 = one ? X0 : R2(clamp(X0 + (Wd - cw) * leftShare, X0 + 5, X1 - cw - 5));
      const key = Math.round(cw * 10); plan._core0 ??= { cw, x0: v.x + cx0 }; if (plan._coreX?.[key] != null && plan._coreX[key] - v.x >= X0 - 0.01 && plan._coreX[key] - v.x + cw <= X1 + 0.01) cx0 = R2(plan._coreX[key] - v.x); else (plan._coreX ??= {})[key] ??= v.x + cx0; // one core position per building: every storey and block stacks on it
      if (one && cx0 > X0 + 0.5) one = false; // a core held mid-plate by the storeys below: the single unit's floor is used on both sides
      const cx1 = R2(cx0 + cw);
      const lift = bldStoreys > BLD.lifts.above || office, second = bldStoreys > BLD.stairs.secondStairAbove, top = !above(v, sp.s);
      const st = (x0, z0, x1, z1) => mk(sp, top ? 'landing' : 'stair', x0, x1, z0, z1, { core: true });
      // stair, lifts and their lobby
      st(cx0, Z1 - 5.6, cx0 + 3.2, Z1);
      if (lift) { const L1 = mk(sp, 'lift', cx0 + 3.2, cx1, Z1 - 2.9, Z1, { core: true }), LL = mk(sp, 'lobby', cx0 + 3.2, cx1, Z1 - 5.6, Z1 - 2.9, { core: true }); links.push([L1, LL, 'lift']); }
      else mk(sp, 'lobby', cx0 + 3.2, cx1, Z1 - 5.6, Z1, { core: true });
      let lz0 = Z0, lz1 = Z1 - 5.6, lx0 = cx0;
      if (office) { const ww = Math.min(2.8, cw * 0.28), w1 = mk(sp, 'wc', cx0, cx0 + ww, lz1 - 3.2, lz1, { core: true, role: 'washroom' }), w2 = mk(sp, 'wc', cx0 + ww, cx0 + 2 * ww, lz1 - 3.2, lz1, { core: true, role: 'washroom' }), wl = mk(sp, 'lobby', cx0 + 2 * ww, cx1, lz1 - 3.2, lz1, { core: true }); /* both washrooms on one side: the lobby keeps the other core edge for tenancy doors */ wcs.push(w1, w2); lz1 -= 3.2; }
      if (second) { st(cx0, Z0, cx0 + 3.2, Z0 + 5.6); mk(sp, 'lobby', cx0 + 3.2, cx1, Z0, Z0 + 5.6, { core: true }); lz0 = Z0 + 5.6; }
      const lobby = mk(sp, 'lobby', cx0, cx1, lz0, lz1, { core: true, main: true }), ldz = (lobby.z0 + lobby.z1) / 2;
      if (sp.s === 0 && v !== vols[0] && !v.rot && v.y < (plan.base || 0) + 0.6 && !vols.slice(0, vols.indexOf(v)).some(o => o.y < (plan.base || 0) + 0.6 && Math.abs(o.x - v.x) < 0.5 && Math.abs(o.z - v.z) < 0.5)) faceDoor(sp, v, lobby.z0 <= Z0 + 0.05 ? lobby : T.filter(t => t.sp === sp && t.type === 'lobby' && t.z0 <= Z0 + 0.05).pop() || lobby, 'back', 1.2, { wing: true }); // a second block on the ground: its core gets its own street door
      for (const w of wcs.splice(0)) { const L = lobbyFor(w); if (L) links.push([w, L.o, null, L.at]); }
      // units: left and right of the core, split front/back when needed
      const regions = [];
      if (use === 'shops') { // ground-floor shops on the street face, with the residents' or offices' lobby in the core
        for (const [a, b] of [[X0, cx0], [cx1, X1]]) { if (b - a < 4) continue; const m = n >= 2 ? 1 : 1; regions.push({ x0: a, x1: b, z0: Z0, z1: Z1, side: a < cx0 ? -1 : 1, kind: 'shop' }); } }
      else if (use === 'hall') { for (const [a, b] of [[X0, cx0], [cx1, X1]]) if (b - a >= 4) regions.push({ x0: a, x1: b, z0: Z0, z1: Z1, side: a < cx0 ? -1 : 1, kind: 'hall' }); } // a vehicle hall either side of the core (fire and rescue stations)
      else { const L = !one, splitL = n === 4 || (office && n === 3 && false), splitR = n >= 3;
        const zs = office && n === 3 ? Z0 + D * ((split[1] || 30) / ((split[1] || 30) + (split[2] || 20))) : (Z0 + Z1) / 2;
        if (L) { if (splitL) { regions.push({ x0: X0, x1: cx0, z0: zs, z1: Z1, side: -1 }, { x0: X0, x1: cx0, z0: Z0, z1: zs, side: -1 }); } else regions.push({ x0: X0, x1: cx0, z0: Z0, z1: Z1, side: -1 }); }
        if (splitR) regions.push({ x0: cx1, x1: X1, z0: zs, z1: Z1, side: 1 }, { x0: cx1, x1: X1, z0: Z0, z1: zs, side: 1 }); else regions.push({ x0: cx1, x1: X1, z0: Z0, z1: Z1, side: 1 }); }
      for (const rg of regions.filter(rg => { const ok = (rg.x1 - rg.x0) * (rg.z1 - rg.z0) >= 40 || rg.kind === 'shop'; if (!ok) notes.push(`storey ${sp.s} of block ${v.id}: a ${Math.round((rg.x1 - rg.x0) * (rg.z1 - rg.z0))} m² strip beside the core left as terrace`); return ok; })) { const uid = units.length, U = { id: uid, kind: rg.kind || (office ? 'tenancy' : 'flat'), vol: v.id, st: sp.s, x0: R2(rg.x0), x1: R2(rg.x1), z0: R2(rg.z0), z1: R2(rg.z1), rooms: [] }; units.push(U);
        const before = T.length;
        if (U.kind === 'flat') layFlat(sp, rg, U, { Z0, Z1, X0, X1, lobby, ldz }); else if (U.kind === 'tenancy') layTenancy(sp, rg, U, { Z0, Z1, lobby, ldz, office }); else if (U.kind === 'hall') layHall(sp, rg, U); else layShop(sp, rg, U, { Z0, Z1, lobby });
        for (let i = before; i < T.length; i++) { T[i].unit = uid; } }
    } }

  // ---- corridor and deck access floors ----
  // corridor: the core (stair, lifts, lobby) at one end, a second escape stair at the other, a 1.6 m common corridor the
  // length of the plate, single-aspect flats both sides entered from it. deck: the core at one end, an open access deck
  // along the street face (massing slabs), dual-aspect flats the full depth with their front doors on the deck.
  function accessFloor(sp, v, access) {
    const X0 = sp.x0, X1 = sp.x1, Z0 = sp.z0, Z1 = sp.z1, D = Z1 - Z0, top = !above(v, sp.s), lift = bldStoreys > BLD.lifts.above;
    const stair = (x0, z0, x1, z1) => mk(sp, top ? 'landing' : 'stair', x0, x1, z0, z1, { core: true });
    const cx1 = X0 + 7.2; stair(X0, Z1 - 5.6, X0 + 3.2, Z1);
    if (lift) { const L1 = mk(sp, 'lift', X0 + 3.2, cx1, Z1 - 2.9, Z1, { core: true }), LL = mk(sp, 'lobby', X0 + 3.2, cx1, Z1 - 5.6, Z1 - 2.9, { core: true }); links.push([L1, LL, 'lift']); }
    else mk(sp, 'lobby', X0 + 3.2, cx1, Z1 - 5.6, Z1, { core: true });
    const lobby = mk(sp, 'lobby', X0, cx1, Z0, Z1 - 5.6, { core: true, main: true });
    const n = clamp(v.fpf || k.flatsPerFloor || (access === 'deck' ? 6 : 8), 1, 12);
    if (v.rot && sp.s === 0 && v.y < (plan.base || 0) + 0.6) faceDoor(sp, v, lobby, 'left', 1.2, { wing: true }); // a turned wing: its own residents' door on its street end
    if (access === 'corridor') {
      const zc = (Z0 + Z1) / 2, ex1 = X1 - 3.4; stair(ex1, zc - 2.8, X1, zc + 2.8); // the escape stair at the far end of the corridor
      const esc = T[T.length - 1]; for (const [a, b] of [[Z0, zc - 2.8], [zc + 2.8, Z1]]) if (b - a > 1.2) { const r = mk(sp, 'store', ex1, X1, a, b, { core: true, role: 'riser' }); links.push([r, esc]); } // riser cupboards off the escape stair
      const cor = mk(sp, 'corridor', cx1, ex1, zc - 0.8, zc + 0.8, { core: true, common: true }); links.push([cor, lobby, 'wide']);
      const per = Math.max(1, Math.ceil(n / 2)), cov = v.cov === 'front' ? 1 : v.cov === 'back' ? -1 : 0, cl = Math.min(X0 + (v.cl || 0), ex1 - 6); // an L's wing: the main bar covers the knuckle on one side
      for (const side of [1, -1]) { const xs = side === cov && cl > cx1 + 0.6 ? cl : cx1, uw = (ex1 - xs) / per;
        if (xs > cx1) { const z0 = side > 0 ? zc + 0.8 : Z0, z1 = side > 0 ? Z1 : zc - 0.8, r = mk(sp, 'store', cx1, xs, z0, z1, { core: true, role: sp.s === 0 ? 'bike-store' : 'store' }); links.push([r, cor]); } // the blind knuckle: stores off the corridor
        for (let i = 0; i < per; i++) { const rg = { x0: xs + i * uw, x1: xs + (i + 1) * uw, z0: side > 0 ? zc + 0.8 : Z0, z1: side > 0 ? Z1 : zc - 0.8 }; unitAt(sp, v, rg, { entry: side > 0 ? 'z0' : 'z1', to: cor, facade: side > 0 ? 'front' : 'back' }); } }
      for (const s of T.filter(t => t.sp === sp && t.type === 'stair' && t.x0 >= ex1 - 0.01)) links.push([s, cor]);
    } else { // deck
      const uw = (X1 - cx1) / n, g = Math.round((v.y - (plan.base || 0) + sp.y) / 3.15), key = `${v.id}.${sp.s}`, up = spaces.find(q => q.v === v && q.s === sp.s + 1), M = plan._maisUp ??= new Set();
      if (k.maisonettes && M.has(key)) return; // the upper floor of the maisonettes below: laid with them, no deck here
      plan._decks = (plan._decks || 0) + 1;
      const um = Math.max(9, (k.flatTarget || 150) / (1.84 * (Z1 - Z0))), nm = Math.max(1, Math.floor((X1 - cx1) / um)), wm = (X1 - cx1) / nm; /* two floors make the flat: half the footprint each, 9 m at least (hall, stair, kitchen) */
      if (k.maisonettes && g >= 1 && (g - 1) % 2 === 0 && up && wm >= 9) { M.add(`${v.id}.${up.s}`); for (let i = 0; i < nm; i++) maisonette(sp, up, v, { x0: cx1 + i * wm, x1: cx1 + (i + 1) * wm, z0: Z0, z1: Z1 }); }
      else for (let i = 0; i < n; i++) unitAt(sp, v, { x0: cx1 + i * uw, x1: cx1 + (i + 1) * uw, z0: Z0, z1: Z1 }, { entry: 'z0', to: null, facade: 'both', deck: true });
      deckDoor(sp, v, lobby); }
  }
  // a two-storey maisonette off a deck: day floor on the deck (hall, its own stair, WC, kitchen, living and dining across
  // the garden face), night floor above (landing over the stair, bathroom, bedrooms on both faces, the master with an en-suite)
  function maisonette(sp, up, v, rg) {
    const uid = units.length, before = T.length, D = rg.z1 - rg.z0, W0 = rg.x1 - rg.x0, eb = clamp(D * 0.34, 2.8, 3.6), c0 = rg.z0 + eb, c1 = c0 + 1.2, x = rg.x0;
    const U = { id: uid, kind: 'flat', access: 'deck', maisonette: true, vol: v.id, st: sp.s, x0: R2(rg.x0), x1: R2(rg.x1), z0: R2(rg.z0), z1: R2(rg.z1), rooms: [] }; units.push(U);
    const hall = mk(sp, 'hall', x, x + 2.4, rg.z0, c0, { role: 'hall', deckEntry: true }), st = mk(sp, 'stair', x + 2.4, x + 6.2, rg.z0, c0, { role: 'flatstair' });
    const hasWc = W0 >= 10.6, wc = hasWc ? mk(sp, 'wc', x + 6.2, x + 7.6, rg.z0, c0, { role: 'wc' }) : null, kit = mk(sp, 'kitchen', x + (hasWc ? 7.6 : 6.2), rg.x1, rg.z0, c0, { role: 'kitchen' }), cor = mk(sp, 'corridor', x, rg.x1, c0, c1);
    const din = W0 >= 10.5 ? mk(sp, 'dining', rg.x1 - 3.8, rg.x1, c1, rg.z1, { role: 'dining' }) : null, liv = mk(sp, 'living', x, din ? rg.x1 - 3.8 : rg.x1, c1, rg.z1, { role: 'living' });
    const land = mk(up, 'landing', x + 2.4, x + 6.2, rg.z0, c0, { role: 'flatlanding' }), bath = mk(up, 'bath', x, x + 2.4, rg.z0, c0, { role: 'bath' }), bd2 = mk(up, 'bedroom', x + 6.2, rg.x1, rg.z0, c0, { role: 'bedroom' });
    const cor2 = mk(up, 'corridor', x, rg.x1, c0, c1), ens = mk(up, 'bath', rg.x1 - 2.4, rg.x1, c1, rg.z1, { role: 'ensuite' }), mid = (x + rg.x1 - 2.4) / 2;
    const mas = mk(up, 'bedroom', mid, rg.x1 - 2.4, c1, rg.z1, { role: 'master' }), bd3 = mk(up, 'bedroom', x, mid, c1, rg.z1, { role: 'bedroom' });
    links.push([hall, cor], [st, hall], ...(wc ? [[wc, cor]] : []), [kit, cor, 'soft'], [liv, cor, 'wide'], ...(din ? [[din, cor]] : []), [land, cor2], [bath, cor2], [bd2, cor2], [mas, cor2], [bd3, cor2], [ens, mas]);
    deckDoor(sp, v, hall); for (let i = before; i < T.length; i++) T[i].unit = uid;
    U.rooms = T.slice(before); U.area = R2(U.rooms.reduce((s2, r) => s2 + (r.x1 - r.x0) * (r.z1 - r.z0), 0)); U.buys = 'a three-bed maisonette over two floors'; }
  function unitAt(sp, v, rg, o) {
    const uid = units.length, U = { id: uid, kind: 'flat', access: o.deck ? 'deck' : 'corridor', vol: v.id, st: sp.s, x0: R2(rg.x0), x1: R2(rg.x1), z0: R2(rg.z0), z1: R2(rg.z1), rooms: [] }; units.push(U);
    const before = T.length; layBandFlat(sp, v, rg, U, o); for (let i = before; i < T.length; i++) T[i].unit = uid; }
  // a flat entered on its long side: an entry band (hall at the door, then kitchen and wet rooms), a corridor, a facade band
  function layBandFlat(sp, v, rg, U, o) {
    const dz = o.entry === 'z0' ? 1 : -1, ez = o.entry === 'z0' ? rg.z0 : rg.z1, fz = o.entry === 'z0' ? rg.z1 : rg.z0, depth = Math.abs(fz - ez), W0 = rg.x1 - rg.x0;
    const area = W0 * depth * 0.92, buy = buysFor(area); U.area = R2(area); U.buys = buy.label;
    const eb = clamp(depth * 0.32, 2.6, 3.6), cz0 = ez + dz * eb, cz1 = cz0 + dz * 1.2; // entry band, then the flat's corridor
    const cor = mk(sp, 'corridor', rg.x0, rg.x1, cz0, cz1);
    const entryItems = [{ type: 'hall', w: [2.2, 2.6], prio: 20 }, { type: 'kitchen', w: [3.2, 4.2], prio: 9.5 }, { type: 'bath', w: [2.3, 2.8], prio: 8.5 }, ...(buy.baths > 1 ? [{ type: 'ensuite', w: [2.0, 2.4], prio: 6 }] : []), ...buy.extras.filter(e => ['utility', 'store'].includes(e)).map(e => ({ type: e, w: W[e], prio: PRIO[e] }))];
    if (o.deck) entryItems.splice(2, 0, { type: 'bedroom', w: [3.0, 3.4], prio: 7.5 }); // on a deck the entry side is a facade too: a small bedroom can face it
    const nb = buy.beds, facItems = [{ type: 'living', w: W.living, prio: 10, grow: true }, { type: 'master', w: W.master, prio: 9 }, ...Array.from({ length: Math.max(0, nb - 1 - (o.deck ? 1 : 0)) }, () => ({ type: 'bedroom', w: W.bedroom, prio: 8 - 0.1 * R.f() }))];
    const made = [], put = (items, z0, z1, band) => { const al = alloc(items, W0); for (const d of al.dropped) notes.push(`unit ${U.id}: no room for ${d.type}`); let x = rg.x0;
      al.list.forEach((it, j) => { const t = it.type === 'master' ? 'bedroom' : it.type === 'ensuite' ? 'bath' : it.type, r = mk(sp, t, x, x + al.ws[j], z0, z1, { role: it.type, band }); made.push(r); x += al.ws[j]; }); };
    put(entryItems, ez, cz0, 'entry'); put(facItems, cz1, fz, 'facade');
    const hall = made.find(r => r.type === 'hall');
    if (hall) { if (o.to) links.push([hall, o.to, 'entrance', (hall.x0 + hall.x1) / 2]); else if (o.deck) { hall.deckEntry = true; deckDoor(sp, v, hall); } links.push([cor, hall]); }
    for (const r of made) { if (r === hall) continue; if (r.role === 'ensuite') { const m = made.find(q => q.role === 'master' && touches(q, r)); if (m) { links.push([r, m]); continue; } } links.push([r, cor, r.type === 'living' ? 'wide' : null]); }
    U.rooms = [cor, ...made];
  }
  // an exterior door on the street face of storey sp, onto the deck (or the ground at storey 0), at the room's middle
  function deckDoor(sp, v, room) { faceDoor(sp, v, room, 'back', 1.0, { deck: true }); }
  /* an exterior door in face f of storey sp at the room's middle: the windows it overlaps go */
  function uOn(v, f, room) { const F = faceFrame(v, f); return f === 'front' || f === 'back' ? ((room.x0 + room.x1) / 2 - F.O[0]) * F.U[0] : ((room.z0 + room.z1) / 2 - F.O[2]) * F.U[2]; }
  function faceDoor(sp, v, room, f, dw, extra = {}) { if (!addOpening || !faceFrame) return; const u = uOn(v, f, room), t = v.t[f] || 0.3;
    plan.openings = plan.openings.filter(q => !(q.vol === v.id && q.face === f && (q.st || 0) === sp.s && !q.sts && q.u1 > u - dw / 2 - 0.4 && q.u0 < u + dw / 2 + 0.4 && !q.passage && !q.door)); plan.openings.forEach((q, i) => q.id = i);
    addOpening(plan, { vol: v.id, face: f, st: sp.s, u0: R2(u - dw / 2), u1: R2(u + dw / 2), v0: R2(sp.y), v1: R2(sp.y + 2.3), t, depth: t * 0.5, kind: 'door', panels: dw > 1.2 ? 2 : 1, sill: false, door: true, ...extra }); }

  const CS = ['left', 'right'].includes(k.cornerSide) ? k.cornerSide : null;
  // ---- shop doors: each sales floor gets a glazed double door in its shopfront, the corner shop a second one on the side
  // street; the storey's curtain wall is split around the doors (a transom of glass over each)
  for (const r of T) { if (!r.shopfront) continue; const v = r.sp.v, faces = ['back', ...(CS && (CS === 'right' ? r.x1 >= r.sp.x1 - 0.05 : r.x0 <= r.sp.x0 + 0.05) ? [CS] : [])];
    for (const f of faces) { if (v.faces[f] !== 'glass') continue; const u = uOn(v, f, r), dw = 2.0, d0 = R2(u - dw / 2), d1 = R2(u + dw / 2);
      const q = plan.openings.find(o => o.vol === v.id && o.face === f && (o.st || 0) === r.sp.s && o.kind === 'curtain' && o.u0 <= d0 - 0.6 && o.u1 >= d1 + 0.6); if (!q || q.transom) continue; const dh = Math.min(2.6, q.v1 - q.v0 - 0.4);
      plan.openings = plan.openings.filter(o => o !== q); const seg = (u0, u1, v0, v1) => addOpening(plan, { ...q, u0: R2(u0), u1: R2(u1), v0: R2(v0), v1: R2(v1), panels: Math.max(1, Math.round((u1 - u0) / (v.pw || 2.4))), split: true });
      seg(q.u0, d0, q.v0, q.v1); seg(d1, q.u1, q.v0, q.v1); seg(d0, d1, q.v0 + dh, q.v1).transom = true;
      addOpening(plan, { vol: v.id, face: f, st: r.sp.s, u0: d0, u1: d1, v0: q.v0, v1: R2(q.v0 + dh), t: 0, depth: 0.06, kind: 'sliding', panels: 2, sill: false, door: true, shop: true });
      plan.openings.forEach((o, i) => o.id = i); r.doors = (r.doors || 0) + 1; } }
  for (const U of units) if (U.kind === 'shop') U.doors = U.rooms.reduce((s, r) => s + (r.doors || 0), 0);

  // ---- per-flat balconies: off each flat's living room on its facade, sized from the flat (BLD.flats.outdoor). The ground
  // floor has its garden, a set-back penthouse its terrace; a deck flat's street face is the deck, so it looks to the garden.
  plan._balconies = [];
  const maxA = Math.max(...vols.map(o => o.w * o.d));
  if (k.balconies !== false && k.balconyType !== 'strip') for (const U of units) { if (U.kind !== 'flat') continue;
    const liv = U.rooms.find(r => r.type === 'living'); if (!liv) continue; const sp = liv.sp, v = sp.v;
    if (v.y + sp.y < (plan.base || 0) + 1.5) { U.outdoor = { kind: 'garden' }; continue; }
    if (!above(v, sp.s) && v.st === 1 && v.w * v.d < 0.85 * maxA) { U.outdoor = { kind: 'terrace' }; continue; }
    const cs = CS, onSide = cs && v.faces[cs] && !['solid', 'open'].includes(v.faces[cs]) && (cs === 'right' ? liv.x1 >= sp.x1 - 0.05 : liv.x0 <= sp.x0 + 0.05); /* a corner flat's balcony turns to the side street */
    const f = onSide ? cs : liv.z1 >= sp.z1 - 0.05 ? 'front' : liv.z0 <= sp.z0 + 0.05 && U.access !== 'deck' ? 'back' : null; if (!f) { notes.push(`unit ${U.id}: living room off the facade, no balcony`); continue; }
    const side = f === 'left' || f === 'right', [o0, o1] = BLD.flats.outdoor, want = o0 + (o1 - o0) * clamp(((U.area || 100) - 100) / 100, 0, 1), lw = side ? liv.z1 - liv.z0 : liv.x1 - liv.x0;
    const w = R2(clamp(want / BLD.structure.balconySpan, 2.4, Math.max(2.4, lw - 0.5))), dep = R2(clamp(want / w, 1.5, BLD.structure.balconySpan));
    const sg = f === 'front' || f === 'right' ? 1 : -1, b = side ? { unit: U.id, vol: v.id, st: sp.s, face: f, x: R2(v.x + sg * (v.w / 2 + dep / 2)), z: R2(v.z + (liv.z0 + liv.z1) / 2), w: dep, d: w, y: R2(v.y + sp.y), area: R2(w * dep), type: k.balconyType || 'projecting' }
      : { unit: U.id, vol: v.id, st: sp.s, face: f, x: R2(v.x + (liv.x0 + liv.x1) / 2), z: R2(v.z + sg * (v.d / 2 + dep / 2)), w, d: dep, y: R2(v.y + sp.y), area: R2(w * dep), type: k.balconyType || 'projecting' };
    if (v.rot) { const c = Math.cos(v.rot), sn = Math.sin(v.rot), lx = b.x - v.x, lz = b.z - v.z, N = { front: [0, 1], back: [0, -1], right: [1, 0], left: [-1, 0] }[f], hx = c * N[0] + sn * N[1], hz = -sn * N[0] + c * N[1]; /* a turned wing: into house axes */
      b.x = R2(v.x + c * lx + sn * lz); b.z = R2(v.z - sn * lx + c * lz); if (Math.abs(sn) > 0.5) [b.w, b.d] = [b.d, b.w]; b.face = Math.abs(hx) > 0.5 ? (hx > 0 ? 'right' : 'left') : (hz > 0 ? 'front' : 'back'); }
    { const ext = o => { const q = Math.abs(Math.sin(o.rot || 0)) > 0.5; return { x0: o.x - (q ? o.d : o.w) / 2, x1: o.x + (q ? o.d : o.w) / 2, z0: o.z - (q ? o.w : o.d) / 2, z1: o.z + (q ? o.w : o.d) / 2 }; }, hit = (a, c, m) => a.x0 < c.x1 + m && a.x1 > c.x0 - m && a.z0 < c.z1 + m && a.z1 > c.z0 - m, e = ext(b);
      if (vols.some(o => o !== v && b.y > o.y + 0.3 && b.y < o.y + o.h - 0.3 && hit(e, ext(o), 0.4)) || plan._balconies.some(c => c.st === b.st && Math.abs(c.y - b.y) < 0.5 && hit(e, ext(c), 0.6))) { notes.push(`unit ${U.id}: a balcony here would clash with the next block at the knuckle; none`); U.outdoor = null; continue; } } /* an L's inner corner */
    plan._balconies.push(b); U.outdoor = { kind: 'balcony', area: b.area, w, d: dep }; faceDoor(sp, v, liv, f, Math.min(1.8, w - 0.6), { kind: 'sliding', panels: 2, balcony: true }); }

  // ---- a flat: hall at the core, corridor spine, day row and night row ----
  function layFlat(sp, rg, U, C) {
    const dir = rg.side, ex = dir > 0 ? rg.x0 : rg.x1, far = dir > 0 ? rg.x1 : rg.x0, len = Math.abs(far - ex), frontF = Math.abs(rg.z1 - C.Z1) < 0.05, backF = Math.abs(rg.z0 - C.Z0) < 0.05, dual = frontF && backF;
    const area = (rg.x1 - rg.x0) * (rg.z1 - rg.z0) * 0.92, buy = buysFor(area); U.area = R2(area); U.buys = buy.label;
    // spine position: dual aspect splits the depth (day row toward the garden), single aspect keeps a deep facade row
    const D = rg.z1 - rg.z0; let dz;
    if (dual) dz = rg.z0 + D * 0.46; else if (frontF) dz = D >= 8 ? rg.z1 - clamp(D - 3.6, 4.2, 5.6) - 0.6 : rg.z0 + 0.6; else dz = D >= 8 ? rg.z0 + clamp(D - 3.6, 4.2, 5.6) + 0.6 : rg.z1 - 0.6;
    // the hall strip along the core wall: the entrance hall around the door, the utility and the store either side of it
    const hw = 2.2, dzE = clamp(C.ldz, Math.max(rg.z0, C.lobby.z0) + 0.6, Math.min(rg.z1, C.lobby.z1) - 0.6), hz0 = clamp(Math.min(dzE - 1.2, dz - 0.6), rg.z0, rg.z1 - 2.4), hz1 = clamp(Math.max(dzE + 1.2, dz + 0.6, hz0 + 2.4), hz0 + 2.4, rg.z1); /* the hall reaches from the door to the corridor */
    const hall = mk(sp, 'hall', ex, ex + dir * hw, hz0, hz1, { flatHall: true }); { const L = lobbyFor(hall); links.push([hall, L ? L.o : C.lobby, 'entrance', L && !(dzE > L.o.z0 + 0.5 && dzE < L.o.z1 - 0.5) ? L.at : dzE]); }
    const strip = [[rg.z0, hz0], [hz1, rg.z1]].filter(([a, b]) => b - a >= 1.3), stripRooms = [];
    const wantStrip = ['utility', 'store', 'wc'].filter(t => buysFor(area).extras.includes(t));
    for (const [a, b] of strip) { const t = wantStrip.shift() || 'store', r = mk(sp, t, ex, ex + dir * hw, a, b, { role: t }); stripRooms.push(r); }
    const c0 = ex + dir * hw, cor = mk(sp, 'corridor', c0, far, dz - 0.6, dz + 0.6); links.push([cor, hall]);
    const rowA = { z0: dz + 0.6, z1: rg.z1, facade: frontF }, rowB = { z0: rg.z0, z1: dz - 0.6, facade: backF }; // A: garden side, B: street side
    const beds = buy.beds, baths = buy.baths, ex2 = buy.extras, sepK = buy.separateKitchen && area > 150;
    const day = ['living', sepK ? 'dining' : null, 'kitchen', ex2.includes('study') ? 'study' : null].filter(Boolean);
    const night = ['master', 'ensuite', ...(ex2.includes('dressing') ? ['dressing'] : []), ...Array.from({ length: beds - 1 }, () => 'bedroom'), 'bath', ...(baths > 2 ? ['ensuite'] : [])]; // utility, store and wc live in the hall strip
    const it = t => ({ type: t, w: W[t], prio: PRIO[t] - (t === 'bedroom' ? 0.1 * R.f() : 0), grow: t === 'living' });
    let rowsPlan;
    if (dual) rowsPlan = [[rowA, day.map(it)], [rowB, night.map(it)]];
    else { const fac = frontF ? rowA : rowB, inner = frontF ? rowB : rowA, hab = new Set(['living', 'dining', 'study', 'master', 'bedroom']); // single aspect: the kitchen sits in the inner row, open to the corridor (borrowed light, a soft note in the checks)
      const endF = Math.abs(far - C.X1) < 0.05 || Math.abs(far - C.X0) < 0.05, all = [...day, ...night], habs = all.filter(t => hab.has(t)), wet = all.filter(t => !hab.has(t));
      const innerBed = endF && inner.z1 - inner.z0 >= 3.0 && habs.filter(t => t === 'bedroom').length ? 'bedroom' : null; if (innerBed) habs.splice(habs.lastIndexOf('bedroom'), 1); // a corner flat's end facade lights one more bedroom
      rowsPlan = [[fac, habs.map(it), 'fac']]; if (inner.z1 - inner.z0 >= 1.9) rowsPlan.push([inner, [...wet, ...(innerBed ? [innerBed] : [])].map(it), 'inner']); }
    const made = [];
    if (dual) { const nightL = len - hw, ns = rowsPlan[1][1], need = ns.reduce((t, i) => t + i.w[0], 0); // bedrooms the night row can't hold move to the day row, the living room shrinking toward its minimum
      let over = need - nightL; while (over > 0.05) { const bi = ns.map(i => i.type).lastIndexOf('bedroom'); if (bi < 0) break; const [b] = ns.splice(bi, 1); rowsPlan[0][1].push(b); over -= b.w[0]; } }
    for (const [row, items, role] of rowsPlan) { if (row.z1 - row.z0 < 1.9) continue;
      const order = items.slice(); if (row === rowA && dual || role === 'fac') order.reverse(); // the living room at the far (end) facade, wet rooms near the hall
      const al = alloc(order, len - hw); for (const d of al.dropped) notes.push(`unit ${U.id}: no room for ${d.type}`);
      let x = c0; al.list.forEach((i, j) => { const w = al.ws[j], r = mk(sp, i.type === 'master' ? 'bedroom' : i.type === 'ensuite' ? 'bath' : i.type, x, x + dir * w, row.z0, row.z1, { role: i.type, facadeRow: row.facade }); made.push(r); x += dir * w; }); }
    // access: rooms open off the corridor; an ensuite opens from the master beside it; the living room opens wide
    for (let i = 0; i < made.length; i++) { const r = made[i];
      if (r.role === 'ensuite' || r.role === 'dressing') { const m = made.find((o, j) => o.role === 'master' && Math.abs(j - i) <= 2 && touches(o, r)); if (m) { links.push([r, m]); continue; } }
      if (['kitchen', 'dining'].includes(r.type) && made.some(o => o.type === 'living' && touches(o, r))) { links.push([r, cor, 'soft']); continue; }
      links.push([r, cor, r.type === 'living' ? 'wide' : null]); }
    for (const r of stripRooms) links.push([r, touches(r, hall) ? hall : cor]);
    U.rooms = [hall, cor, ...stripRooms, ...made];
  }
  // reception at the core, an inner band of rooms, open plan along the glass ----
  function layTenancy(sp, rg, U, C) {
    const dir = rg.side, ex = dir > 0 ? rg.x0 : rg.x1, far = dir > 0 ? rg.x1 : rg.x0, band = 4.4, D = rg.z1 - rg.z0;
    const oa = Math.max(rg.z0 + 2.3, C.lobby.z0 + 0.7), ob = Math.min(rg.z1 - 2.3, C.lobby.z1 - 0.7), rz = oa <= ob ? clamp(C.ldz, oa, ob) : clamp(C.ldz, rg.z0 + 2.3, rg.z1 - 2.3), /* reception where the tenancy meets the lobby */ rec = mk(sp, 'reception', ex, ex + dir * band, rz - 2.3, rz + 2.3); { const L = lobbyFor(rec); links.push([rec, L ? L.o : C.lobby, 'entrance', L && !(rz > L.o.z0 + 0.6 && rz < L.o.z1 - 0.6) ? L.at : rz]); }
    const openA = (Math.abs(far - ex) - band) * D, heads = Math.round(openA / ((k.deskDensity || 11))), U2 = U; U2.area = R2((rg.x1 - rg.x0) * D * 0.92); U2.headcount = heads;
    const want = ['kitchenette', ...Array.from({ length: Math.max(1, Math.round(heads / BLD.office.meetingPer)) }, () => 'meeting'), ...Array.from({ length: Math.max(1, Math.round(heads / BLD.office.focusPer / 2)) }, () => 'focus')];
    const segs = [[rg.z0, rec.z0], [rec.z1, rg.z1]], made = [];
    for (const [a, b] of segs) { let z = a; while (want.length && b - z >= 2.6) { const t = want.shift(), d = t === 'meeting' ? Math.min(4.2, b - z) : t === 'kitchenette' ? Math.min(3.6, b - z) : Math.min(2.6, b - z); const r = mk(sp, t, ex, ex + dir * band, z, z + d, { role: t }); made.push(r); z += d; }
      if (b - z >= 1.4) made.push(mk(sp, 'store', ex, ex + dir * band, z, b, { role: 'store' })); else if (b - z > 0.01) { const last = made.filter(r => Math.abs(r.z1 - z) < 0.01).pop(); if (last) last.z1 = R2(b); } } // a sliver too short for a door joins the room before it
    const ox0 = ex + dir * band; let L = Math.abs(far - ox0), hall = null;
    if (k.townHall !== false && heads >= 40 && L > 20) { const tw = R2(clamp(heads * 0.9 / D, 6, Math.min(10, L * 0.25))); /* an all-hands room at the end facade for a large tenant (about 0.9 m² a head standing, the depth of the plate) */
      hall = mk(sp, 'meeting', far - dir * tw, far, rg.z0, rg.z1, { role: 'townhall' }); L -= tw; U.townHall = R2(tw * D); }
    const nOpen = Math.max(1, Math.ceil(L / 28)), opens = [];
    for (let i = 0; i < nOpen; i++) opens.push(mk(sp, 'open', ox0 + dir * L * i / nOpen, ox0 + dir * L * (i + 1) / nOpen, rg.z0, rg.z1, { role: 'open' }));
    if (hall) links.push([hall, opens[opens.length - 1], 'wide']);
    links.push([opens[0], rec, 'wide']); for (const r of made) links.push([r, opens.find(o => touches(o, r)) || rec]);
    // the structural grid: columns on one building-wide grid (BLD.structure.officeGrid), those standing in the open plan
    const G = plan._grid ??= (() => { const g = (BLD.structure.officeGrid[0] + BLD.structure.officeGrid[1]) / 2, nx = Math.max(1, Math.round(sp.v.w / g)), nz = Math.max(1, Math.round(sp.v.d / g)); return { sx: sp.v.w / nx, sz: sp.v.d / nz, nx, nz, vw: sp.v.w, vd: sp.v.d, vx: sp.v.x, vz: sp.v.z }; })();
    for (const o of opens) { o.columns = []; for (let i = 1; i < G.nx; i++) for (let j = 1; j < G.nz; j++) { const x = R2(G.vx - sp.v.x - G.vw / 2 + i * G.sx), z = R2(G.vz - sp.v.z - G.vd / 2 + j * G.sz); if (x > o.x0 + 0.8 && x < o.x1 - 0.8 && z > o.z0 + 0.8 && z < o.z1 - 0.8) o.columns.push([x, z]); } }
    U.grid = [R2(G.sx), R2(G.sz)]; U.clear = R2(sp.h - BLD.heights.raisedFloor - BLD.heights.ceilingVoid);
    U.rooms = [rec, ...made, ...opens, ...(hall ? [hall] : [])];
  }
  // ---- a ground-floor shop: sales floor on the street, store and WC behind ----
  // a vehicle hall: one bay floor the depth of the plate, entered by the roller doors on the street face and from the core
  function layHall(sp, rg, U) { const r = mk(sp, 'garage', rg.x0, rg.x1, rg.z0, rg.z1, { role: 'vehicle-hall', shopfront: true }); const L = lobbyFor(r); if (L) links.push([r, L.o, null, L.at]); U.rooms = [r]; U.area = R2((rg.x1 - rg.x0) * (rg.z1 - rg.z0)); U.bays = Math.max(1, Math.floor((rg.x1 - rg.x0) / 4.5)); }
  function layShop(sp, rg, U, C) {
    const D = rg.z1 - rg.z0, n = Math.max(1, Math.min(3, Math.round(Math.abs(rg.x1 - rg.x0) / 7))), w = (rg.x1 - rg.x0) / n; U.area = R2((rg.x1 - rg.x0) * D * 0.92);
    const rooms = []; for (let i = 0; i < n; i++) { const a = rg.x0 + i * w, b = a + w, sales = mk(sp, 'shop', a, b, rg.z0, rg.z0 + D * 0.72, { role: 'shop', shopfront: true }), back = mk(sp, 'store', a, b - 1.6, rg.z0 + D * 0.72, rg.z1, { role: 'store' }), wc = mk(sp, 'wc', b - 1.6, b, rg.z0 + D * 0.72, rg.z1, { role: 'wc' });
      links.push([back, sales]); links.push([wc, back]); rooms.push(sales, back, wc); }
    U.rooms = rooms; U.shops = n;
  }
  // the core lobby piece a room actually borders (the longest shared edge), and the middle of that edge
  function lobbyFor(r) { let best = null, bl = 0; for (const o of T) { if (o.sp !== r.sp || !o.core || o.type !== 'lobby') continue; const e = edge(r, o); if (e && e.len > bl) { bl = e.len; best = { o, at: e.along === 'z' ? (e.z0 + e.z1) / 2 : (e.x0 + e.x1) / 2 }; } } return best; }
  function touches(a, b) { const sx = Math.abs(a.x1 - b.x0) < 0.05 || Math.abs(b.x1 - a.x0) < 0.05, sz = Math.abs(a.z1 - b.z0) < 0.05 || Math.abs(b.z1 - a.z0) < 0.05;
    return a.sp === b.sp && ((sx && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.5) || (sz && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5)); }
  function edge(a, b) { if (Math.abs(a.x1 - b.x0) < 0.05 || Math.abs(b.x1 - a.x0) < 0.05) { const x = Math.abs(a.x1 - b.x0) < 0.05 ? a.x1 : a.x0, s0 = Math.max(a.z0, b.z0), s1 = Math.min(a.z1, b.z1); return s1 - s0 > 0.3 ? { x0: x, z0: s0, x1: x, z1: s1, len: s1 - s0, along: 'z' } : null; }
    if (Math.abs(a.z1 - b.z0) < 0.05 || Math.abs(b.z1 - a.z0) < 0.05) { const z = Math.abs(a.z1 - b.z0) < 0.05 ? a.z1 : a.z0, s0 = Math.max(a.x0, b.x0), s1 = Math.min(a.x1, b.x1); return s1 - s0 > 0.3 ? { x0: s0, z0: z, x1: s1, z1: z, len: s1 - s0, along: 'x' } : null; } return null; }

  // ---- commit: rooms, walls (with doors on access links), fixtures and slots ----
  const idOf = new Map(), start = plan.rooms.length;
  for (const r of T) { const room = { id: plan.rooms.length, type: r.type, vol: r.sp.v.id, st: r.sp.s, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y: r.sp.y, h: r.sp.h, row: r.z1 > (r.sp.z0 + r.sp.z1) / 2 ? 'front' : 'back', lit: R.f() < k.windowsLit, prog: r.sp.v.prog || 'flats' };
    if (r.role && r.role !== r.type) room.role = r.role; if (r.unit != null) { room.unit = r.unit; room.suite = `${r.sp.v.id}.${r.sp.s}.${r.unit}`; } if (r.core) room.core = true; if (r.shopfront) room.shopfront = true; if (r.deckEntry) room.deckEntry = true; if (r.common) room.common = true; if (r.columns?.length) room.columns = r.columns;
    plan.rooms.push(room); idOf.set(r, room); }
  const linkOf = new Map(); for (const [a, b, kind, at] of links) { linkOf.set(a, { b, kind, at }); }
  const seen = new Set();
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i], b = T[j]; if (a.sp !== b.sp) continue; const e = edge(a, b); if (!e) continue;
    const la = linkOf.get(a), lb = linkOf.get(b), link = la && la.b === b ? la : lb && lb.b === a ? lb : null;
    const sameUnit = a.unit != null && a.unit === b.unit, open = !link && (sameUnit && isOpen(a.type, b.type) || (a.core && b.core && isOpen(a.type, b.type)));
    if (open) continue;
    const doors = []; if (link && link.kind !== 'soft') { const dw = link.kind === 'lift' ? 1.1 : link.kind === 'entrance' ? BLD.doors.entrance : link.kind === 'wide' ? 1.4 : ['bath', 'wc', 'ensuite'].includes(a.type) || ['bath', 'wc', 'ensuite'].includes(b.type) ? 0.8 : 0.9;
      let at = link.at != null ? clamp(link.at - (e.along === 'z' ? e.z0 : e.x0), dw / 2 + 0.1, e.len - dw / 2 - 0.1) : e.len / 2; if (e.len >= dw + 0.2) doors.push({ at: R2(at), w: dw }); }
    else if (link && link.kind === 'soft' && e.len >= 1.4) doors.push({ at: R2(e.len / 2), w: 1.4 });
    const party = a.unit !== b.unit || (a.core !== b.core);
    plan.walls.push({ vol: a.sp.v.id, st: a.sp.s, x0: R2(e.x0), z0: R2(e.z0), x1: R2(e.x1), z1: R2(e.z1), y: a.sp.y, h: a.sp.h, ra: idOf.get(a).id, rb: idOf.get(b).id, doors, t: party ? 0.22 : 0.12 }); }
  for (const r of T) { const room = idOf.get(r), real = room.type, as = { lobby: 'hall', lift: 'core', kitchenette: 'kitchen', focus: 'study', shop: 'reception' }[real];
    if (as) room.type = as; try { fitRoom(plan, r.sp.v, r.sp, room, k, R); } catch (e) { notes.push(`fit ${real}: ${e.message}`); } room.type = real; }
  plan.units = units.map(u => ({ ...u, rooms: u.rooms.map(r => idOf.get(r)?.id).filter(x => x != null) }));
  plan.audit = { planner: 'floors/1', rules: BLD.version, candidates: 1, passed: 1, chosen: 0, fails: [], soft: [], notes, rooms: T.length, units: units.length,
    bedrooms: plan.rooms.slice(start).filter(r => r.type === 'bedroom').length, bathrooms: plan.rooms.slice(start).filter(r => ['bath', 'ensuite'].includes(r.type) || r.role === 'ensuite').length };
  return true;
}
