// The livable planner (LIVABILITY-BRIEF.md). Inside the fixed envelope of a villa: a programme from its net area, zones
// by storey and block, a banded layout per storey (front rooms on the garden face, circulation behind, service and baths
// at the back), stairs stacked where storeys overlap with a landing above, doors from an access tree (who may open into
// whom), passages between touching blocks, then hard checks and a weighted score over N candidates. Pure JS, seeded.
import { RULES } from './rules.js';
import { mulberry32 } from '../../../../../attrs/noise.js';

const R2 = x => +x.toFixed(3);
const key2 = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const OPEN = new Set(RULES.open.map(([a, b]) => key2(a, b)));
const PRIVATE = new Set(RULES.private), HABITABLE = new Set(RULES.habitable);
const role = r => r.role || r.type;
const spec = t => RULES.rooms[t] || { w: [2.4, 3.2], d: 2.4, a: [6, 10] };

// ---------- programme ----------
export function programme(net, k) {
  const band = k.programmeBand && k.programmeBand !== 'auto' ? RULES.bands.find(b => b.id === k.programmeBand) || RULES.bands[0] : RULES.bands.find(b => net < b.max);
  const P = { band: band.id, net: R2(net), bedrooms: band.bedrooms, ensuites: band.ensuites, familyBaths: band.familyBaths, powder: band.powder, rooms: band.rooms.slice(), drops: [] };
  if (k.programmeFrom === 'knobs') { P.bedrooms = k.bedrooms; P.ensuites = Math.min(P.ensuites, P.bedrooms); }
  if (k.study === false) P.rooms = P.rooms.filter(r => r !== 'study');
  return P;
}

// ---------- geometry helpers ----------
const toH = (v, x, z) => { const c = Math.cos(v.rot || 0), s = Math.sin(v.rot || 0); return [v.x + c * x + s * z, v.z - s * x + c * z]; };
const toL = (v, X, Z) => { const c = Math.cos(v.rot || 0), s = Math.sin(v.rot || 0), dx = X - v.x, dz = Z - v.z; return [c * dx - s * dz, s * dx + c * dz]; };
// a room or rect of a (possibly rotated) block as an axis-aligned box in house space
const house = (v, r) => { const P = [toH(v, r.x0, r.z0), toH(v, r.x1, r.z0), toH(v, r.x1, r.z1), toH(v, r.x0, r.z1)]; return { x0: Math.min(...P.map(p => p[0])), x1: Math.max(...P.map(p => p[0])), z0: Math.min(...P.map(p => p[1])), z1: Math.max(...P.map(p => p[1])) }; };
const ovl = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
function shared(a, b) { // shared edge of two rooms in one space: { axis: 'x'|'z', c, s0, s1 }
  if (Math.abs(a.x1 - b.x0) < 0.02 || Math.abs(b.x1 - a.x0) < 0.02) { const s0 = Math.max(a.z0, b.z0), s1 = Math.min(a.z1, b.z1); if (s1 - s0 > 0.3) return { axis: 'z', c: Math.abs(a.x1 - b.x0) < 0.02 ? a.x1 : a.x0, s0, s1 }; }
  if (Math.abs(a.z1 - b.z0) < 0.02 || Math.abs(b.z1 - a.z0) < 0.02) { const s0 = Math.max(a.x0, b.x0), s1 = Math.min(a.x1, b.x1); if (s1 - s0 > 0.3) return { axis: 'x', c: Math.abs(a.z1 - b.z0) < 0.02 ? a.z1 : a.z0, s0, s1 }; }
  return null;
}
// lay a list of rooms along a band of length L: drop the lowest priority until the minimums fit, then share the rest
function alloc(items, L) {
  let list = items.slice();
  while (list.length > 1 && list.reduce((s, i) => s + i.w[0], 0) > L) { const drop = list.reduce((m, i) => (i.prio < m.prio ? i : m)); list = list.filter(i => i !== drop); }
  const mn = list.reduce((s, i) => s + i.w[0], 0), pf = list.reduce((s, i) => s + i.w[1], 0);
  let ws;
  if (L <= pf) { const t = pf > mn ? (L - mn) / (pf - mn) : 0; ws = list.map(i => i.w[0] + (i.w[1] - i.w[0]) * t); }
  else { const g = list.filter(i => i.grow), gs = g.reduce((s, i) => s + i.w[1], 0) || 1, extra = L - pf; ws = list.map(i => i.w[1] + (i.grow ? extra * i.w[1] / gs : (g.length ? 0 : extra / list.length)));
    // a room capped at a maximum width passes the excess to its neighbours that may grow, else keeps it (the caller may split)
    for (let it = 0; it < 3; it++) { let spare = 0; list.forEach((i, j) => { const mx = spec(i.type).max; if (mx && ws[j] > mx) { spare += ws[j] - mx; ws[j] = mx; } }); if (spare < 0.01) break; const free = list.map((i, j) => (!spec(i.type).max || ws[j] < spec(i.type).max - 0.01) && i.grow ? j : -1).filter(j => j >= 0); if (!free.length) { ws[ws.length - 1] += spare; break; } for (const j of free) ws[j] += spare / free.length; } }
  return { list, ws, dropped: items.filter(i => !list.includes(i)) };
}

// ---------- one candidate ----------
function candidate(ctx, c) {
  const { plan, k, spaces } = ctx, rnd = mulberry(c * 7919 + 17), rooms = [], notes = [], P = { ...ctx.prog, drops: ctx.prog.drops.slice() };
  const mk = (sp, type, u0, u1, d0, d1, extra = {}) => { const F = sp.frame; let x0, x1, z0, z1;
    if (F.axis === 'x') { x0 = sp.x0 + u0; x1 = sp.x0 + u1; z0 = F.front ? sp.z1 - d1 : sp.z0 + d0; z1 = F.front ? sp.z1 - d0 : sp.z0 + d1; }
    else { z0 = sp.z0 + u0; z1 = sp.z0 + u1; x0 = F.front ? sp.x1 - d1 : sp.x0 + d0; x1 = F.front ? sp.x1 - d0 : sp.x0 + d1; }
    const r = { cand: true, type, vol: sp.v.id, st: sp.s, x0: R2(x0), x1: R2(x1), z0: R2(z0), z1: R2(z1), y: sp.y, h: sp.h, row: d0 < 0.05 ? 'front' : 'back', sp, ...extra }; rooms.push(r); return r; };
  // zones: the main ground space is shared; other storeys and wings private; a lone single-storey block is split
  const ground = spaces.filter(s => s.level === 0), uppers = spaces.filter(s => s.level > 0), main = ground.slice().sort((a, b) => b.area - a.area)[0];
  const privateSpaces = uppers.length ? uppers.concat(ground.filter(s => s !== main && s.touch)) : ground.filter(s => s !== main && s.touch);
  const detached = ground.filter(s => s !== main && !s.touch && !uppers.includes(s)); ctx.detached = detached;
  const mixed = !privateSpaces.length && !detached.length;
  // stairs: for each storey above, a stair in the storey below inside their overlap, a landing over it
  const anchors = new Map(); // space -> { u0, u1, kind: 'stair'|'landing'|'both' }
  for (const U of uppers) { const G = U.below; if (!G) { notes.push(`storey over block ${U.v.id} has no stair: no block below overlaps it enough`); continue; }
    const ax = G.frame.axis, ov = U.ovl || { x0: Math.max(G.hx0, U.hx0), x1: Math.min(G.hx1, U.hx1), z0: Math.max(G.hz0, U.hz0), z1: Math.min(G.hz1, U.hz1) };
    const ox0 = ax === 'x' ? ov.x0 : ov.z0, ox1 = ax === 'x' ? ov.x1 : ov.z1, od0 = ax === 'x' ? ov.z0 : ov.x0, od1 = ax === 'x' ? ov.z1 : ov.x1;
    const prevA = anchors.get(G), kind = prevA ? prevA.kind : ox1 - ox0 >= 3.9 && od1 - od0 >= 2.2 ? 'dog' : ox1 - ox0 >= 5.8 && od1 - od0 >= 1.15 ? 'straight' : null, L = prevA ? prevA.L : kind === 'straight' ? 5.8 : Math.min(spec('stair').w[1], ox1 - ox0);
    if (!kind || ox1 - ox0 < L) { notes.push(`stair between blocks ${G.v.id} and ${U.v.id}: their overlap is too small for a stair`); continue; }
    const prev = anchors.get(G), pick = prev ? prev.hx0 : ox0 + (ox1 - ox0 - L) * [0.5, 0.15, 0.85][c % 3]; // stack over a stair below when there is one
    const hx0 = Math.min(Math.max(pick, ox0), ox1 - L);
    anchors.set(G, { ...(prev || {}), hx0, L, kind, od0, od1, up: true }); anchors.set(U, { ...(anchors.get(U) || {}), hx0, L, kind, od0, od1, down: true, from: G });
  }
  const anchorU = sp => { const a = anchors.get(sp); if (!a) return null; const g = a.from && anchors.get(a.from);
    if (g && g.stairRect && !a.up) { // the stair below as it really is, in this block's own coordinates
      const r = g.stairRect, G = a.from, P = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]].map(([x, z]) => toH(G.v, x, z)).map(([X, Z]) => toL(sp.v, X, Z)), xs = P.map(p => p[0]), zs = P.map(p => p[1]);
      const lx0 = Math.max(sp.x0, Math.min(...xs)), lx1 = Math.min(sp.x1, Math.max(...xs)), lz0 = Math.max(sp.z0, Math.min(...zs)), lz1 = Math.min(sp.z1, Math.max(...zs)), F = sp.frame;
      const u0 = F.axis === 'x' ? lx0 - sp.x0 : lz0 - sp.z0, u1 = F.axis === 'x' ? lx1 - sp.x0 : lz1 - sp.z0, dA = F.axis === 'x' ? (F.front ? [sp.z1 - lz1, sp.z1 - lz0] : [lz0 - sp.z0, lz1 - sp.z0]) : (F.front ? [sp.x1 - lx1, sp.x1 - lx0] : [lx0 - sp.x0, lx1 - sp.x0]);
      if (u1 - u0 > 1.2) return { ...a, u0, u1, dl: dA }; }
    const st = g && g.stairD; return { ...a, ...(st && !a.up ? { od0: st[0], od1: st[1] } : {}), u0: a.hx0 - sp.hu0, u1: a.hx0 - sp.hu0 + a.L }; };
  const noteStair = (sp, r) => { const a = anchors.get(sp); if (!a) return; const h = house(sp.v, r); a.stairD = sp.frame.axis === 'x' ? [h.z0, h.z1] : [h.x0, h.x1]; a.stairRect = { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 }; };
  // which band of a space (bands as [d0, d1] in its frame) overlaps a house d-range most
  const bandOf = (sp, bands, a) => { if (a.dl) { let best = bands.length - 1, bo = -1; bands.forEach(([d0, d1], i) => { const o = ovl(d0, d1, a.dl[0], a.dl[1]); if (o > bo + 0.05) { bo = o; best = i; } }); return best; } const toHd = d => sp.frame.axis === 'x' ? (sp.frame.front ? sp.hz1 - d : sp.hz0 + d) : (sp.frame.front ? sp.hx1 - d : sp.hx0 + d);
    let best = bands.length - 1, bo = -1; bands.forEach(([d0, d1], i) => { const h0 = Math.min(toHd(d0), toHd(d1)), h1 = Math.max(toHd(d0), toHd(d1)), o = ovl(h0, h1, a.od0, a.od1); if (o > bo + 0.05) { bo = o; best = i; } }); return best; };
  // ---- shared zone (main ground space, or the shared part of a mixed one)
  const fd = (sp, front) => Math.min(Math.max(sp.D * front, 3.8), Math.max(3.8, sp.D - 2.4));
  const layShared = (sp, u0, u1, hallEnd) => {
    const L = u1 - u0, D = sp.D, deep = D >= 6.2, f = deep ? fd(sp, 0.56 + (rnd() - 0.5) * 0.08) : D;
    const flip = c % 2 === 1, order = ['living', 'dining', 'kitchen'].filter(t => P.rooms.includes(t) || t === 'living'); if (flip) order.reverse();
    const fr = alloc(order.map(t => ({ type: t, w: spec(t).w, prio: t === 'living' ? 9 : t === 'kitchen' ? 8 : 4, grow: true })), L);
    const toBack = fr.dropped.filter(d => d.type === 'kitchen' || d.type === 'dining'); for (const d of fr.dropped) if (!toBack.includes(d)) P.drops.push(d.type);
    let u = u0; const front = fr.list.map((it, i) => { const r = mk(sp, it.type, u, u + fr.ws[i], 0, f); u += fr.ws[i]; return r; });
    if (!deep) { notes.push(`block ${sp.v.id}: too shallow for a back row; service rooms dropped`);
      const an0 = anchorU(sp); if (an0 && an0.up) { // the stair crosses the full depth at its anchor; the front rooms close up around it
        for (const r of front.splice(0)) rooms.splice(rooms.indexOf(r), 1);
        for (const [a, b] of [[u0, an0.u0], [an0.u1, u1]]) { if (b - a < 1.5) continue; const al = alloc(order.map(t => ({ type: t, w: spec(t).w, prio: t === 'living' ? 9 : t === 'kitchen' ? 8 : 4, grow: true })).filter(i => !front.some(r => r.type === i.type)), b - a); let x = a; al.list.forEach((it, i) => { front.push(mk(sp, it.type, x, x + al.ws[i], 0, D)); x += al.ws[i]; }); }
        const st = mk(sp, 'stair', an0.u0, an0.u1, 0, D); noteStair(sp, st); return { front, back: [st], hall: front.find(r => r.type === 'living') || st }; }
      return { front, back: [], hall: front[0] }; }
    // back row: a stair at its anchor, the hall beside it toward the living room, service behind the kitchen
    const an = anchorU(sp), back = [], living = front.find(r => r.type === 'living'), kitchen = front.find(r => r.type === 'kitchen');
    const want = ['hall', ...toBack.map(d => d.type), ...(P._sharedBath ? ['bath'] : []), 'wc', ...['scullery', 'utility', 'study', 'plant', 'store', 'library', 'gym'].filter(t => P.rooms.includes(t))];
    const cx = r => r ? (r.x0 + r.x1) / 2 - sp.x0 : L / 2;
    const target = { bath: hallEnd != null ? hallEnd + (hallEnd > L / 2 ? 1.6 : -1.6) : L / 2, kitchen: cx(living) + (flip ? -3 : 3), dining: cx(living) + (flip ? -2 : 2), hall: hallEnd != null ? hallEnd : cx(living), wc: cx(living) + 1.5, scullery: cx(kitchen), utility: cx(kitchen) + (flip ? -2 : 2), study: cx(front.find(r => r.type === 'dining') || living), plant: cx(kitchen) + (flip ? -3 : 3), store: cx(living) - 2, library: cx(living), gym: cx(living) };
    const inFront = an && an.up && bandOf(sp, [[0, f], [f, D]], an) === 0;
    if (inFront) { for (const r of front.splice(0)) rooms.splice(rooms.indexOf(r), 1); const items0 = fr.list.map(i => ({ ...i }));
      for (const [a, b] of [[u0, an.u0], [an.u1, u1]]) { if (b - a < 1.5) continue; const left = items0.filter(i => !front.some(r => r.type === i.type)); if (!left.length) break; const al = alloc(left, b - a); let x = a; al.list.forEach((it, i) => { front.push(mk(sp, it.type, x, x + al.ws[i], 0, f)); x += al.ws[i]; }); }
      noteStair(sp, front[front.push(mk(sp, 'stair', an.u0, an.u1, 0, f)) - 1]); }
    const segs = an && an.up && an.u0 >= u0 - 0.01 && an.u1 <= u1 + 0.01 ? [[u0, an.u0], [an.u1, u1]] : [[u0, u1]]; // the back row parts round the stair (or round the hall behind a front-row stair)
    if (segs.length === 2) { const r0 = mk(sp, inFront ? 'hall' : 'stair', an.u0, an.u1, f, D); back.push(r0); if (!inFront) noteStair(sp, r0); } // a front-row stair gets its hall right behind it
    // the hall goes in the segment nearest its target, the others share out by target order
    const items = want.filter(t => !(inFront && t === 'hall' && segs.length === 2)).map(t => ({ type: t, w: t === 'hall' && RULES.foyer[P.band] && c % 2 === 0 && !k._noFoyer ? [spec(t).w[0], RULES.foyer[P.band][1]] : spec(t).w, /* even candidates try the generous foyer */ prio: t === 'hall' ? 10 : t === 'bath' ? 9 : t === 'kitchen' ? 9.5 : t === 'dining' ? 6.5 : t === 'wc' ? 7 : t === 'scullery' ? 6 : t === 'utility' ? 5 : t === 'study' ? 4 : 2, grow: t === 'hall' || t === 'study', t: target[t] ?? L / 2 }));
    const bySeg = segs.map(() => []); for (const it of items) { let best = 0, bd = 1e9; segs.forEach(([a, b], i) => { const d = it.t < a ? a - it.t : it.t > b ? it.t - b : 0; if (b - a > 0.8 && d < bd) { bd = d; best = i; } }); bySeg[best].push(it); }
    if (segs.length === 2 && bySeg.some(g => g.some(i => i.type === 'hall'))) { const hs = bySeg.findIndex(g => g.some(i => i.type === 'hall')); for (const g of bySeg) g.sort((a, b) => a.t - b.t); // keep the hall against the stair
      const g = bySeg[hs]; const h = g.find(i => i.type === 'hall'); g.splice(g.indexOf(h), 1); if (hs === 0) g.push(h); else g.unshift(h); const w = g.find(i => i.type === 'wc'); if (w) { g.splice(g.indexOf(w), 1); g.splice(hs === 0 ? g.length - 1 : 1, 0, w); } }
    else bySeg[0].sort((a, b) => a.t - b.t);
    segs.forEach(([a, b], i) => { if (b - a < 0.8 || !bySeg[i].length) return; const al = alloc(bySeg[i], b - a); for (const d of al.dropped) P.drops.push(d.type); let x = a; al.list.forEach((it, j) => { back.push(mk(sp, it.type, x, x + al.ws[j], f, D)); x += al.ws[j]; }); });
    return { front, back, hall: back.find(r => r.type === 'hall') || front[0] };
  };
  // ---- private zone: bedroom suites on the front, a corridor, baths and support behind
  let bedsLeft = P.bedrooms, ensLeft = P.ensuites, famLeft = P.familyBaths, master = true;
  const layPrivate = (sp, u0, u1, share) => {
    const L = u1 - u0, D = sp.D, corridor = RULES.corridor.preferred, hasBack = D - corridor >= 3.4 + 2.2 - 0.05, f = hasBack ? Math.max(3.4, D - corridor - Math.max(2.2, Math.min(3.0, D * 0.3))) : D - corridor;
    const an = anchorU(sp), units = [], beds = Math.max(0, Math.round(bedsLeft * share)), bandOfPre = (sp2, a) => bandOf(sp2, hasBack ? [[0, f], [f, f + corridor], [f + corridor, D]] : [[0, f], [f, D]], a);
    for (let i = 0; i < beds; i++) { const m = master && i === 0, e = ensLeft > 0; units.push({ m, e, dress: m && L > 9 }); if (e) ensLeft--; }
    // fit: drop dressing, then en-suites (to the family bath), then bedrooms
    const need = u => (u.m ? spec('master').w[0] : spec('bedroom').w[0]) + (u.e ? spec('ensuite').w[0] : 0) + (u.dress ? spec('dressing').w[0] : 0);
    const frontSplit = an && (!hasBack || bandOfPre(sp, an) === 0), frontL = L - (frontSplit ? an.u1 - an.u0 : 0);
    const bathW = () => (!hasBack && !P._sharedBath && (units.some(u => !u.e) || famLeft > 0) ? spec('bath').w[0] : 0);
    while (units.length && units.reduce((s, u) => s + need(u), 0) + bathW() > frontL) { const d = units.find(u => u.dress) || units.slice().reverse().find(u => u.e && !u.m) || units.find(u => u.e) || null; if (d) { if (d.dress) d.dress = false; else { d.e = false; P.drops.push('ensuite'); ensLeft++; } } else { units.pop(); P.drops.push('bedroom'); } }
    let fam = units.some(u => !u.e) ? 1 : 0; fam = Math.max(fam, famLeft); famLeft = 0; if (P._sharedBath && sp === ctx.mainSpace) fam = 0; // every bedroom floor gets a bathroom
    bedsLeft -= units.length; if (units.length) master = master && !units[0].m;
    const items = []; units.forEach((u, i) => { const mirror = i % 2 === 1, g = u.m ? ['master', ...(u.dress ? ['dressing'] : []), ...(u.e ? ['ensuite'] : [])] : ['bedroom', ...(u.e ? ['ensuite'] : [])]; const seq = mirror ? g.slice().reverse() : g;
      for (const t of seq) items.push({ type: t === 'master' ? 'bedroom' : t === 'ensuite' ? 'bath' : t, role: t, unit: i, w: spec(t).w, prio: t === 'master' ? 9 : t.includes('bed') ? 8 : 3, grow: t === 'master' || t === 'bedroom' }); });
    if (!hasBack && fam > 0) { items.unshift({ type: 'bath', role: 'bath', w: spec('bath').w, prio: 8.5, grow: false }); fam--; }
    const segs = frontSplit ? [[u0, an.u0], [an.u1, u1]] : [[u0, u1]], fronts = [];
    if (!items.length && !hasBack) items.push({ type: 'study', role: 'study', w: spec('study').w, prio: 2, grow: true });
    // split the front items across the segments by length
    // whole suites go to a segment: fill each segment in turn with the next suites while their minimums fit
    const groups = []; for (const q of items) { const g = q.unit != null ? groups.find(g => g.unit === q.unit) : null; if (g) g.items.push(q); else groups.push({ unit: q.unit ?? null, items: [q] }); }
    const gmin = g => g.items.reduce((s, q) => s + q.w[0], 0); let gi = 0;
    segs.forEach(([a, b], si) => { const grp = []; let used = 0; while (gi < groups.length && (used + gmin(groups[gi]) <= b - a || (si === segs.length - 1 && !grp.length))) { grp.push(...groups[gi].items); used += gmin(groups[gi]); gi++; }
      if (!grp.length || b - a < 1) return; const al = alloc(grp, b - a); let x = a; al.list.forEach((q, j) => { fronts.push(mk(sp, q.type, x, x + al.ws[j], 0, f, { role: q.role, unit: q.unit })); x += al.ws[j]; }); });
    for (; gi < groups.length; gi++) for (const q of groups[gi].items) P.drops.push(q.role);
    // circulation: a corridor the full length (a landing at the anchor), then the back row
    const circ = [];
    const bandI = an ? bandOf(sp, hasBack ? [[0, f], [f, f + corridor], [f + corridor, D]] : [[0, f], [f, D]], an) : -1;
    if (an && bandI === 0 && hasBack) { const r0 = mk(sp, an.up ? 'stair' : 'landing', an.u0, an.u1, 0, f); circ.push(r0); if (an.up) noteStair(sp, r0); circ.push(mk(sp, 'corridor', u0, u1, f, f + corridor)); }
    else if (an) { const t = an.up ? 'stair' : 'landing'; if (hasBack) { if (an.u0 > u0 + 0.6) circ.push(mk(sp, 'corridor', u0, an.u0, f, f + corridor)); { const r0 = mk(sp, t, an.u0, an.u1, f, D); circ.push(r0); if (an.up) noteStair(sp, r0); } if (an.u1 < u1 - 0.6) circ.push(mk(sp, 'corridor', an.u1, u1, f, f + corridor)); }
      else { if (an.u0 > u0 + 0.6) circ.push(mk(sp, 'corridor', u0, an.u0, f, D)); { const r0 = mk(sp, t, an.u0, an.u1, 0, D); circ.push(r0); if (an.up) noteStair(sp, r0); } if (an.u1 < u1 - 0.6) circ.push(mk(sp, 'corridor', an.u1, u1, f, D)); } }
    else circ.push(mk(sp, 'corridor', u0, u1, f, f + corridor));
    const back = [];
    if (hasBack) { const want = []; for (let i = 0; i < fam; i++) want.push({ type: 'bath', role: 'bath', w: spec('bath').w, prio: 7 }); fam = 0;
      if (!P._laundryUp && P.rooms.includes('utility')) { want.push({ type: 'utility', role: 'utility', w: spec('utility').w, prio: 3 }); P._laundryUp = true; }
      want.push({ type: 'store', role: 'store', w: spec('store').w, prio: 1 }); if (P.rooms.includes('study') && !P._study) { want.push({ type: 'study', role: 'study', w: spec('study').w, prio: 2, grow: true }); }
      const backL = (an && bandI !== 0 ? (u1 - u0) - (an.u1 - an.u0) : (u1 - u0)), wantMin = want.reduce((s2, q) => s2 + q.w[1], 0); if (backL - wantMin > 3.4) want.push({ type: 'lounge', role: 'lounge', w: spec('lounge').w, prio: 2.5, grow: true }); // spare length upstairs: a family lounge
      const segs2 = an && bandI !== 0 ? [[u0, an.u0], [an.u1, u1]] : [[u0, u1]]; let w2 = want.slice();
      segs2.forEach(([a, b]) => { if (b - a < 1 || !w2.length) return; const al = alloc(w2, b - a); let x = a; al.list.forEach((q, j) => { back.push(mk(sp, q.type, x, x + al.ws[j], f + corridor, D, { role: q.role })); x += al.ws[j]; }); w2 = w2.filter(q => !al.list.includes(q)); });
      // leftover back length becomes walk-in storage so the corridor never faces a void
    }
    return { fronts, circ, back };
  };
  // ---- build the zones
  let entryHall = null;
  if (mixed) { // one ground space holds everything: shared at one end, private at the other, corridor meeting the hall
    const sp = main, L = sp.W, needS = Math.min(L * 0.62, Math.max(L * 0.45, 4.2 + 3 + 3)), shL = c % 4 < 2; P._sharedBath = sp.D - RULES.corridor.preferred < 3.4 + 2.2 + 0.05 && sp.D >= 6.2; // the shared row only exists in a deep space
    const us = shL ? needS : L - needS;
    const S = layShared(sp, shL ? 0 : us, shL ? us : L, shL ? us - 1.2 : us + 1.2); entryHall = S.hall;
    layPrivate(sp, shL ? us : 0, shL ? L : us, 1);
  } else {
    const t = ctx.touches.find(t => (t.a === main || t.b === main) && t.axis === main.frame.axis), hallEnd = t ? ((t.a === main) ? main.W - 1.3 : 1.3) : null;
    const S = layShared(main, 0, main.W, hallEnd); entryHall = S.hall;
    const tot = privateSpaces.reduce((s, p) => s + p.W, 0) || 1;
    privateSpaces.sort((a, b) => a.level - b.level || b.area - a.area).forEach((sp, i, arr) => layPrivate(sp, 0, sp.W, i === arr.length - 1 ? 1 : sp.W / tot / (1 - arr.slice(0, i).reduce((s, p) => s + p.W, 0) / tot || 1)));
    for (const sp of detached) { notes.push(`block ${sp.v.id} stands apart: a guest pavilion reached from the garden`); layPrivate(sp, 0, sp.W, 1); }
  }
  if (bedsLeft > 0) P.drops.push(...Array(bedsLeft).fill('bedroom'));
  return evaluate(ctx, { rooms, notes, P, entryHall, c });
}

// ---------- walls, access, checks, score ----------
function evaluate(ctx, cand) {
  const { rooms } = cand, walls = [], adj = new Map(rooms.map(r => [r, []]));
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) { const a = rooms[i], b = rooms[j]; if (a.sp !== b.sp) continue; const e = shared(a, b); if (!e) continue;
    const open = OPEN.has(key2(role(a), role(b))); adj.get(a).push({ r: b, e, open }); adj.get(b).push({ r: a, e, open }); if (!open) walls.push({ a, b, e, doors: [] }); }
  // vertical links: a stair reaches the landing or stair over it
  for (const s of rooms.filter(r => r.type === 'stair')) for (const o of rooms) { if (o === s || o.sp.level !== s.sp.level + 1) continue; const hs = house(s.sp.v, s), ho = house(o.sp.v, o);
    if (ovl(hs.x0, hs.x1, ho.x0, ho.x1) > 1 && ovl(hs.z0, hs.z1, ho.z0, ho.z1) > 1 && ['landing', 'stair'].includes(o.type)) { adj.get(s).push({ r: o, up: true, open: true }); adj.get(o).push({ r: s, up: true, open: true }); } }
  // passages between touching blocks at one level, where circulation or shared rooms meet across the wall
  const links = [];
  for (const L of ctx.touches) { const inA = rooms.filter(r => r.sp === L.a && !PRIVATE.has(role(r))), inB = rooms.filter(r => r.sp === L.b && !PRIVATE.has(role(r)));
    let best = null; for (const a of inA) for (const b of inB) { const ha = house(a.sp.v, a), hb = house(b.sp.v, b), o = L.axis === 'x' ? ovl(ha.z0, ha.z1, hb.z0, hb.z1) : ovl(ha.x0, ha.x1, hb.x0, hb.x1);
      const touch = L.axis === 'x' ? Math.abs((L.side > 0 ? ha.x1 : ha.x0) - L.ca) < 0.9 && Math.abs((L.side > 0 ? hb.x0 : hb.x1) - L.cb) < 0.9 : Math.abs((L.side > 0 ? ha.z1 : ha.z0) - L.ca) < 0.9 && Math.abs((L.side > 0 ? hb.z0 : hb.z1) - L.cb) < 0.9;
      const sc = (['corridor', 'hall', 'landing'].includes(a.type) ? 2 : 0) + (['corridor', 'hall', 'landing'].includes(b.type) ? 2 : 0) + o * 0.1; if (touch && o > 0.95 && (!best || sc > best.sc)) best = { a, b, o, sc, ha, hb }; }
    if (best) { adj.get(best.a).push({ r: best.b, link: L, open: true }); adj.get(best.b).push({ r: best.a, link: L, open: true }); links.push({ L, ...best }); } }
  // access tree from the entrance hall
  const parent = new Map(), entry = cand.entryHall || rooms[0]; if (entry) parent.set(entry, null);
  for (const sp of ctx.detached || []) { const c0 = rooms.find(r => r.sp === sp && ['corridor', 'landing', 'hall'].includes(r.type)); if (c0) { parent.set(c0, null); cand.notes.push(`block ${sp.v.id}: entered from the garden`); } }
  const suiteOf = r => r.unit != null && ['ensuite', 'dressing'].includes(role(r)) ? rooms.filter(o => o.sp === r.sp && o.unit === r.unit && o !== r) : null;
  const strictPass = () => { let changed = false;
    for (const r of rooms) { if (parent.has(r)) continue; const allow = RULES.access[role(r)] || ['hall', 'corridor', 'landing', 'living'];
      for (const want of allow) { const nb = adj.get(r).filter(n => parent.has(n.r) && (want === '@suite' ? suiteOf(r)?.includes(n.r) && ['master', 'bedroom', 'dressing'].includes(role(n.r)) : role(n.r) === want || n.r.type === want));
        const n = nb.sort((p, q) => (q.e ? q.e.s1 - q.e.s0 : 9) - (p.e ? p.e.s1 - p.e.s0 : 9))[0]; if (!n) continue;
        parent.set(r, n.r);
        if (!n.open && n.e) { const w = walls.find(w => (w.a === r && w.b === n.r) || (w.b === r && w.a === n.r)); const len = n.e.s1 - n.e.s0, wet = ['bath', 'wc', 'ensuite'].includes(role(r)) || ['bath', 'wc'].includes(r.type);
          const dw = ['living', 'hall', 'stair', 'corridor', 'landing', 'dining'].includes(role(r)) && ['hall', 'corridor', 'landing', 'living'].includes(role(n.r)) && len >= 1.9 ? RULES.doors.opening : wet ? RULES.doors.wet : RULES.doors.room;
          const framed = [r.type, n.r.type].includes('hall') && ['living', 'dining', 'gallery'].some(t => [r.type, n.r.type].includes(t)) && len >= 3.4; // the foyer opens on the living space: a wide, floor-to-ceiling framed opening (the glimpse through to the garden)
          if (framed) { w.doors.push({ at: R2(len / 2), w: R2(Math.min(3.2, len - 1.0)), a: r, b: n.r, tall: true }); changed = true; break; }
          if (len >= dw + 0.2) { const at = r.type === 'kitchen' || n.r.type === 'kitchen' ? Math.min(len - dw / 2 - 0.1, 0.5 + dw / 2) : len / 2; w.doors.push({ at: R2(at), w: dw, a: r, b: n.r }); } else { parent.delete(r); continue; } }
        changed = true; break; }
    }
    return changed; };
  const soft0 = [];
  const softPass = () => { let changed = false;
    for (const r of rooms) { if (parent.has(r) || ['ensuite', 'dressing'].includes(role(r))) continue;
      const n = adj.get(r).filter(n => parent.has(n.r) && !PRIVATE.has(role(n.r)) && (!PRIVATE.has(role(r)) || ['living', 'dining', 'hall', 'corridor', 'landing', 'stair', 'gallery', 'study'].includes(n.r.type))).sort((p, q) => (q.e ? q.e.s1 - q.e.s0 : 9) - (p.e ? p.e.s1 - p.e.s0 : 9))[0]; if (!n) continue;
      const len = n.e ? n.e.s1 - n.e.s0 : 9, dw = ['bath', 'wc'].includes(r.type) ? RULES.doors.wet : RULES.doors.room; if (!n.open && n.e && len < dw + 0.2) continue;
      parent.set(r, n.r); changed = true; soft0.push(`${role(r)} opens off the ${role(n.r)}`);
      if (!n.open && n.e) { const w = walls.find(w => (w.a === r && w.b === n.r) || (w.b === r && w.a === n.r)); w.doors.push({ at: R2(len / 2), w: dw, a: r, b: n.r }); } }
    return changed; };
  for (let it = 0; it < 40; it++) { if (strictPass()) continue; if (softPass()) continue; break; } // strict first; a fallback step only when strict is stuck
  // a ground-level block the tree never reached (no usable passage): it becomes a garden-entered wing rooted at its own
  // corridor, hall or landing, and the tree grows on from there
  for (let pass = 0; pass < 3; pass++) { const lostSp = [...new Set(rooms.filter(r => !parent.has(r) && (r.sp.s || 0) === 0).map(r => r.sp))].filter(sp => !rooms.some(r => r.sp === sp && parent.has(r)));
    const sp = lostSp.find(sp => rooms.some(r => r.sp === sp && ['corridor', 'landing', 'hall'].includes(r.type))); if (!sp) break;
    const c0 = rooms.find(r => r.sp === sp && ['corridor', 'landing', 'hall'].includes(r.type)); parent.set(c0, null); cand.notes.push(`block ${sp.v.id}: entered from the garden`); (ctx.detached = ctx.detached || []).push(sp);
    for (let it = 0; it < 40; it++) { if (strictPass()) continue; if (softPass()) continue; break; } }
  if (globalThis.__layoutDebug && cand.c === 0) for (const r of rooms.filter(r => !parent.has(r))) console.log('UNREACH', role(r), 'unit', r.unit, '->', adj.get(r).map(n => `${role(n.r)}(u${n.r.unit},${parent.has(n.r) ? 'in' : 'out'},${n.open ? 'open' : n.e ? (n.e.s1 - n.e.s0).toFixed(2) : 'v'})`).join(' '));
  // checks
  const fails = [], soft = soft0, P = cand.P;
  const unreach = rooms.filter(r => !parent.has(r)); if (unreach.length) fails.push(`unreachable: ${unreach.map(role).join(', ')}`);
  const via = rooms.filter(r => { let p = parent.get(r); while (p) { if (PRIVATE.has(role(p)) && !(r.unit != null && p.unit === r.unit && p.sp === r.sp)) return true; p = parent.get(p); } return false; });
  if (via.length) fails.push(`through a private room: ${via.map(role).join(', ')}`);
  const has = t => rooms.some(r => r.type === t);
  if (P.band !== 'pavilion' && (!has('kitchen') || !has('living'))) fails.push('no kitchen or living');
  const beds = rooms.filter(r => r.type === 'bedroom'); if (!beds.length) fails.push('no bedroom');
  for (const b of beds) { const ens = rooms.some(o => o.sp === b.sp && o.unit === b.unit && b.unit != null && role(o) === 'ensuite'); const fam = rooms.some(o => o.sp.level === b.sp.level && role(o) === 'bath' && o.type === 'bath' && o.role !== 'ensuite'); if (!ens && !fam) fails.push('a bedroom with no bathroom on its floor'); }
  for (const U of ctx.spaces.filter(s => s.level > 0)) if (!rooms.some(r => r.sp === U && ['landing', 'stair'].includes(r.type) && adj.get(r).some(n => n.up))) { if (rooms.some(r => r.sp === U)) fails.push(`no stair reaches block ${U.v.id} storey ${U.s}`); }
  // glazing of habitable rooms (from the facade openings of their storey)
  const glaz = r => { let a = 0; for (const o of ctx.openings) { if (o.vol !== r.vol || o.passage || o.door && !o.kind?.includes?.('curtain') && o.kind === 'door') continue; const p = o.c; if (p[0] > r.x0 - 0.4 && p[0] < r.x1 + 0.4 && p[2] > r.z0 - 0.4 && p[2] < r.z1 + 0.4 && p[1] >= r.y - 0.3 && p[1] <= r.y + r.h + 0.3) { const along = Math.abs(o.F.U[0]) > 0.5, u0 = along ? Math.max(o.a[0], r.x0) : Math.max(o.a[2], r.z0), u1 = along ? Math.min(o.b[0], r.x1) : Math.min(o.b[2], r.z1); a += Math.max(0, Math.abs(u1 - u0) > 0 ? Math.abs(u1 - u0) : 0) * (o.v1 - o.v0); } } return a; };
  let day = 0, nh = 0;
  for (const r of rooms) { if (!HABITABLE.has(role(r)) && !HABITABLE.has(r.type)) continue; const A = (r.x1 - r.x0) * (r.z1 - r.z0), g = glaz(r) / A; r.glazing = R2(g); nh++; day += Math.min(1, g / RULES.glazing.preferred); if (g < RULES.glazing.min) soft.push(`${role(r)} glazing ${Math.round(g * 100)}%`); }
  // score
  const W = RULES.weights; let adjS = 0, acou = 0;
  const pairs = new Set(); for (const r of rooms) for (const n of adj.get(r)) if (n.e) pairs.add(key2(role(r), role(n.r)) + (n.open ? ':o' : ':w'));
  for (const [a, b] of RULES.adjacency.desirable) if (rooms.some(r => role(r) === a && adj.get(r).some(n => role(n.r) === b))) adjS += 1;
  for (const [a, b] of RULES.adjacency.avoid) for (const r of rooms) if (role(r) === a) for (const n of adj.get(r)) if (role(n.r) === b) { adjS -= walls.some(w => w.doors.some(d => (d.a === r && d.b === n.r) || (d.b === r && d.a === n.r))) ? 2 : 1; acou -= 1; }
  const area = rooms.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0), corr = rooms.filter(r => ['corridor', 'landing'].includes(r.type)).reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
  const prop = rooms.reduce((s, r) => { const a = Math.max(r.x1 - r.x0, r.z1 - r.z0) / Math.max(0.1, Math.min(r.x1 - r.x0, r.z1 - r.z0)); return s + (['corridor', 'landing', 'stair'].includes(r.type) ? 1 : a <= 1.8 ? 1 : Math.max(0, 1 - (a - 1.8) / 2)); }, 0) / Math.max(1, rooms.length);
  const living = rooms.find(r => r.type === 'living'), io = living && living.row === 'front' ? 1 : 0;
  const priv = beds.filter(b => b.sp === ctx.mainSpace && b.row === 'back').length;
  const score = W.adjacency * adjS + W.daylight * 10 * (nh ? day / nh : 0) + W.circulation * 5 * (1 - corr / Math.max(1, area)) + W.proportion * 5 * prop + W.indoorOutdoor * 5 * io + W.acoustics * acou - W.privacy * priv - (P.drops.length * 0.5) - 4 * Math.max(0, P.bedrooms - beds.length) - 2 * Math.max(0, P.bedrooms + P.familyBaths - Math.min(P.ensuites, P.bedrooms) - rooms.filter(r => r.type === 'bath').length + Math.min(P.ensuites, P.bedrooms)); // housing the programme outweighs finesse
  const hallR = rooms.find(r => r.type === 'hall'), foyerA = hallR ? (hallR.x1 - hallR.x0) * (hallR.z1 - hallR.z0) : 0; // arrival: a generous foyer scores (up to the band's preferred size)
  return { ...cand, walls, adj, parent, links, fails, soft, score: R2(score + Math.min(foyerA, 30) * 0.25 + (hallR && rooms.some(r => r.type === 'stair' && r.sp === hallR.sp && (Math.abs(r.x0 - hallR.x1) < 0.05 || Math.abs(r.x1 - hallR.x0) < 0.05 || Math.abs(r.z0 - hallR.z1) < 0.05 || Math.abs(r.z1 - hallR.z0) < 0.05)) ? 3 : 0)), /* the stair seen from the foyer */ area: R2(area), foyer: R2(foyerA), beds: beds.length, baths: rooms.filter(r => r.type === 'bath').length };
}

// ---------- the planner ----------
export function planHouse(plan, spacesIn, k, R, { fitRoom, addOpening, faceFrame, facePoint }) {
  const spaces = spacesIn.map(s => { const h = house(s.v, s); return { ...s, W: s.x1 - s.x0, D: s.z1 - s.z0, hx0: h.x0, hx1: h.x1, hz0: h.z0, hz1: h.z1, hy: s.v.y + s.y }; });
  if (!spaces.length) return false;
  const tiny = s => (s.x1 - s.x0) * (s.z1 - s.z0) < 14; for (let i = spaces.length - 1; i >= 0; i--) if (tiny(spaces[i]) && spaces.length > 1) { spaces.splice(i, 1); }
  for (const s of spaces) s.level = null;
  // levels closer than 1.6 m count as one (plinths, steps)
  for (const s of spaces.slice().sort((a, b) => a.hy - b.hy)) s.level = spaces.filter(o => o.hy < s.hy - 1.6).reduce((m, o) => Math.max(m, (o.level ?? 0) + 1), 0);
  // touching ground blocks
  const touches = [], main0 = spaces.filter(s => s.level === 0).sort((a, b) => b.area - a.area)[0];
  for (const a of spaces) for (const b of spaces) { if (a === b || a.level !== b.level || Math.abs(a.hy - b.hy) > 0.6) continue;
    for (const [side, ca, cb, axis] of [[1, a.hx1, b.hx0, 'x'], [1, a.hz1, b.hz0, 'z']]) { const gap = cb - ca, o = axis === 'x' ? ovl(a.hz0, a.hz1, b.hz0, b.hz1) : ovl(a.hx0, a.hx1, b.hx0, b.hx1); if (gap > -0.8 && gap < 1.2 && o > 1.6) { touches.push({ a, b, side, ca, cb, axis }); a.touch = b.touch = true; } } }
  for (const s of spaces) if (s === main0) s.touch = true;
  // a block touching a touching block counts as connected too
  for (let i = 0; i < 3; i++) for (const t of touches) if (t.a.touch || t.b.touch) t.a.touch = t.b.touch = true;
  // each space's frame: bands run along its long side; the front is its more glazed long face. A storey over another
  // takes the frame of the one below (so their stair and landing line up)
  const area = f => (sp) => plan.openings.filter(o => o.vol === sp.v.id && o.face === f && o.v0 >= sp.y - 0.3 && o.v0 < sp.y + sp.h).reduce((s, o) => s + (o.u1 - o.u0) * (o.v1 - o.v0), 0);
  const setFrame = (s, axis, front) => { s.frame = { axis, front }; const X = s.x1 - s.x0, Z = s.z1 - s.z0; s.W = axis === 'x' ? X : Z; s.D = axis === 'x' ? Z : X; s.hu0 = axis === 'x' ? s.hx0 : s.hz0; s.hu1 = axis === 'x' ? s.hx1 : s.hz1; };
  // the block that will carry each upper storey's stair: the one below it with the most overlap
  for (const u of spaces) { const b = spaces.filter(o => o.level === u.level - 1).map(o => ({ o, a: Math.max(0, ovl(o.hx0, o.hx1, u.hx0, u.hx1)) * Math.max(0, ovl(o.hz0, o.hz1, u.hz0, u.hz1)) })).sort((p, q) => q.a - p.a)[0]; if (b && b.a >= 6) b.o.carries = true; }
  for (const s of spaces.slice().sort((a, b) => a.level - b.level)) {
    const below = spaces.filter(o => o.level === s.level - 1).map(o => ({ o, a: Math.max(0, ovl(o.hx0, o.hx1, s.hx0, s.hx1)) * Math.max(0, ovl(o.hz0, o.hz1, s.hz0, s.hz1)) })).sort((p, q) => q.a - p.a)[0];
    if (below && below.a >= 6 && below.o.frame) { const o = below.o; s.below = o; s.ovl = { x0: Math.max(o.hx0, s.hx0), x1: Math.min(o.hx1, s.hx1), z0: Math.max(o.hz0, s.hz0), z1: Math.min(o.hz1, s.hz1) }; setFrame(s, o.frame.axis, o.frame.front); continue; }
    const X = s.x1 - s.x0, Z = s.z1 - s.z0, carries = !!s.carries, tw = !carries && touches.find(t => (t.a === s || t.b === s) && s !== main0), axis = tw ? tw.axis : Z > X * 1.25 ? 'z' : 'x'; // a block that carries a storey keeps its long axis for the stair
    setFrame(s, axis, axis === 'x' ? area('front')(s) >= area('back')(s) * 0.8 : area('right')(s) >= area('left')(s) * 0.8); }
  const openings = plan.openings.map(o => { const v = plan.volumes[o.vol], F = faceFrame(v, o.face); return { ...o, F, c: facePoint(F, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, (o.t || 0) + 0.3), a: facePoint(F, o.u0, 0, 0), b: facePoint(F, o.u1, 0, 0) }; });
  if (globalThis.__layoutDebug) console.log(spaces.map(s => `v${s.v.id}.${s.s} L${s.level} hy${s.hy.toFixed(1)} axis${s.frame.axis} W${s.W.toFixed(1)} D${s.D.toFixed(1)} below:${s.below ? 'v' + s.below.v.id + '.' + s.below.s : '-'} touch:${!!s.touch}`).join('\n'));
  const net = spaces.reduce((s, sp) => s + sp.area, 0) * RULES.netFactor;
  const ctx = { plan, k, spaces, touches, openings, prog: programme(net, k), mainSpace: main0 };
  const N = Math.max(1, k.planCandidates ?? RULES.candidates), cands = [];
  for (let c = 0; c < N; c++) { try { cands.push(candidate(ctx, c)); } catch (e) { cands.push({ fails: ['error: ' + e.message], score: -1e9, rooms: [], walls: [], notes: [], P: ctx.prog, links: [] }); } }
  const skip = new Set(k._skipCands || []); // candidates the built plan showed unreachable rooms for (buildPlan retries)
  const ok = cands.filter(c => !c.fails.length && !skip.has(c.c)), pick = (ok.length ? ok : cands).slice().sort((a, b) => b.score - a.score)[0];
  // commit
  const idOf = new Map();
  for (const r of pick.rooms) { const room = { id: plan.rooms.length, type: r.type, vol: r.vol, st: r.st, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y: r.y, h: r.h, row: r.row, lit: R.f() < k.windowsLit, prog: 'house' };
    if (r.role && r.role !== r.type) room.role = r.role; if (r.unit != null) room.suite = `${r.sp.v.id}.${r.sp.s}.${r.unit}`; if (r.glazing != null) room.glazing = r.glazing; plan.rooms.push(room); idOf.set(r, room); }
  for (const w of pick.walls) { const a = idOf.get(w.a), b = idOf.get(w.b), e = w.e, sp = w.a.sp;
    const seg = e.axis === 'x' ? { x0: e.s0, z0: e.c, x1: e.s1, z1: e.c } : { x0: e.c, z0: e.s0, x1: e.c, z1: e.s1 };
    plan.walls.push({ vol: sp.v.id, st: sp.s, ...seg, y: sp.y, h: sp.h, ra: a.id, rb: b.id, doors: w.doors.map(d => ({ at: d.at, w: d.w })), t: 0.12 }); }
  // passages between blocks
  for (const l of pick.links) { for (const [r, sideFace, hr] of [[l.a, l.L.axis === 'x' ? (l.L.side > 0 ? 'right' : 'left') : (l.L.side > 0 ? 'front' : 'back'), l.ha], [l.b, l.L.axis === 'x' ? (l.L.side > 0 ? 'left' : 'right') : (l.L.side > 0 ? 'back' : 'front'), l.hb]]) {
    const v = r.sp.v, F = faceFrame(v, sideFace), mid = l.L.axis === 'x' ? (Math.max(l.ha.z0, l.hb.z0) + Math.min(l.ha.z1, l.hb.z1)) / 2 : (Math.max(l.ha.x0, l.hb.x0) + Math.min(l.ha.x1, l.hb.x1)) / 2;
    const p = l.L.axis === 'x' ? [0, 0, mid - v.z] : [mid - v.x, 0, 0], u = (p[0] - F.O[0]) * F.U[0] + (p[2] - F.O[2]) * F.U[2];
    if (!plan.openings.some(o => o.vol === v.id && o.face === sideFace && o.passage && Math.abs((o.u0 + o.u1) / 2 - u) < 1)) addOpening(plan, { vol: v.id, face: sideFace, st: r.sp.s, u0: u - 0.55, u1: u + 0.55, v0: r.sp.y, v1: r.sp.y + 2.2, t: v.t[sideFace], depth: v.t[sideFace] / 2, kind: 'passage', panels: 0, sill: false, door: true, passage: true }); } }
  // the entrance door into the hall: move the main block's door onto the hall's outer wall
  const hall = idOf.get(pick.entryHall), hv = hall && plan.volumes[hall.vol];
  if (hall && hv) { let doorO = plan.openings.find(o => o.vol === hv.id && o.kind === 'door' && !o.passage && o.v0 < hall.y + 0.5);
    if (!doorO) { const other = plan.openings.find(o => o.kind === 'door' && !o.passage && plan.volumes[o.vol].y < hv.y + 0.6), solid = ['back', 'left', 'right', 'front'].find(f => ['solid', 'punched'].includes(hv.faces[f]) && (f === 'back' ? Math.abs(hall.z0 - (-hv.d / 2 + hv.t.back)) < 0.3 : f === 'front' ? Math.abs(hall.z1 - (hv.d / 2 - hv.t.front)) < 0.3 : f === 'left' ? Math.abs(hall.x0 - (-hv.w / 2 + hv.t.left)) < 0.3 : Math.abs(hall.x1 - (hv.w / 2 - hv.t.right)) < 0.3));
      if (other && solid) { other.vol = hv.id; other.face = solid; other.t = hv.t[solid]; other.depth = hv.t[solid] * 0.5; other.v0 = hv.floorT; other.v1 = hv.floorT + 2.3; doorO = other; } } // the front door moves to the hall's block
    for (const f of ['back', 'front', 'left', 'right']) { const F = faceFrame(hv, f), on = f === 'back' ? Math.abs(hall.z0 - (-hv.d / 2 + hv.t.back)) < 0.3 : f === 'front' ? Math.abs(hall.z1 - (hv.d / 2 - hv.t.front)) < 0.3 : f === 'left' ? Math.abs(hall.x0 - (-hv.w / 2 + hv.t.left)) < 0.3 : Math.abs(hall.x1 - (hv.w / 2 - hv.t.right)) < 0.3;
      if (!on || !doorO || doorO.face !== f) continue; const c = [(hall.x0 + hall.x1) / 2, 0, (hall.z0 + hall.z1) / 2], u = (c[0] - F.O[0]) * F.U[0] + (c[2] - F.O[2]) * F.U[2], hw = (doorO.u1 - doorO.u0) / 2;
      doorO.u0 = R2(u - hw); doorO.u1 = R2(u + hw); doorO.movedToHall = true; break; } }
  // fixtures, slots and stairs of every room (the v1 fitter; the v2 interior builders read the rooms directly)
  for (const r of pick.rooms) { const room = idOf.get(r); fitRoom(plan, r.sp.v, r.sp, room, k, R); }
  plan.audit = { planner: 'livable/1', rules: RULES.version, programme: pick.P, candidates: cands.length, passed: ok.length, chosen: pick.c, score: pick.score, fails: pick.fails, soft: pick.soft, notes: pick.notes,
    rooms: pick.rooms.length, bedrooms: pick.beds, bathrooms: pick.baths, area: pick.area, links: pick.links.length, scores: cands.map(c => ({ c: c.c, score: c.score, fails: c.fails.length })) };
  return true;
}
function mulberry(a) { return mulberry32(a); }
