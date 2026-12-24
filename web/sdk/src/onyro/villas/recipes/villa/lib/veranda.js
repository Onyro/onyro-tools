// The veranda: the terrace of a villa is grown from the house footprint and the pool outline, and the poolside furniture is laid out on it by rules, never by chance. Pure (no three.js), seeded, in the house's frame. growVeranda({ plan, k, R, extras, fz, top }) -> null | { terrace, pool, mat, border, beds, bedRects, steps, slots, kitchen, pots, deck, notes } The terrace is the house's front strip joined with the pool's outline grown by its walkways (and the lounger zone on the chosen long side), an even border band inside its edge, planting beds along its outer edges (a gap where the steps come down), and steps where the terrace stands above the ground. The layout puts the furniture on what is left: loungers in pairs along the long side of the pool, foot to the water, a side table between the two of a pair, an umbrella beside the pairs, a daybed on the other long side or at the pool's end, the dining table with room round it at one end by the outdoor kitchen. Every piece is a footprint rectangle that must sit inside the free part of the terrace, clear of the walls, the pool and every other piece (a gap, not a touch); a piece that finds no place is left out and noted. The seed varies side, spacing, ends, material and border, so two villas differ and the same villa is always the same.
const r2 = (v) => +v.toFixed(2);
export const VERANDA_STYLES = {
  classic: { mat: 'paving', border: 0.35, beds: true },
  deck: { mat: 'deck', border: 0.2, beds: true },
  stone: { mat: 'travertine', border: 0.6, beds: false },
  minimal: { mat: 'concrete', border: 0.12, beds: false },
};
const MAT_KEY = { paving: 'paving', deck: 'paving', travertine: 'g:stone-travertine', concrete: 'g:concrete-fair-faced' };
export const potSpots = (T, k) => { const n = k.planters ?? 3, o = []; for (let i = 0; i < n; i++) o.push({ x: T.x0 + 0.6 + i * (T.x1 - T.x0 - 1.2) / Math.max(1, n - 1), z: T.z0 + 0.6, r: i % 2 ? 0.35 : 0.5 }); return o; };
const gapRR = (a, b) => Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.z0 - b.z1, b.z0 - a.z1, 0));
const overlap = (a, b, m = 0) => a.x0 < b.x1 - m && a.x1 > b.x0 + m && a.z0 < b.z1 - m && a.z1 > b.z0 + m;
const rot = (x, z, w, d, yaw) => { const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2; return { x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd }; };

export function growVeranda({ plan, k, R, extras, fz, top }) {
  const B = plan.bounds, notes = [], has = (t) => extras.some((e) => e.kind === t);
  /* the style: a named look (knob verandaStyle; auto = a seeded pick, mostly classic) with the three single knobs over it */
  const sname = k.verandaStyle && k.verandaStyle !== 'auto' ? k.verandaStyle : R.named('style').pick(['classic', 'classic', 'classic', 'deck', 'stone']), S0 = VERANDA_STYLES[sname] ?? VERANDA_STYLES.classic;
  const mat = k.verandaMat && k.verandaMat !== 'auto' ? k.verandaMat : S0.mat, bw = k.verandaBorder > 0 ? k.verandaBorder : S0.border, bedsOn = k.verandaBeds === 'off' ? false : k.verandaBeds === 'on' ? true : S0.beds, bedW = 0.9;
  const Rl = R.named('layout');
  /* the pools: the automatic one from the knobs, and any the preset set; the main pool is the biggest one that stands in front of the house at ground level */
  const cand = [];
  if (k.pool !== 'none' && !has('pool')) cand.push({ auto: true, e: null, x: k.poolX, z: fz + k.poolZ, w: k.poolW, d: k.poolD, shape: k.pool, nl: k.loungers });
  for (const e of extras) if (e.kind === 'pool' && !(e.y > 0.05)) cand.push({ auto: false, e, x: e.x, z: e.z, w: e.w, d: e.d, shape: e.kv.shape || 'rect', nl: parseFloat(e.kv.loungers || 0) });
  const main = cand.filter((p) => p.z - p.d / 2 > fz - 1 && p.z - p.d / 2 < fz + k.terraceD + 16).sort((a, b) => b.w * b.d - a.w * a.d)[0] ?? null;
  const axisX = !main || main.w >= main.d, nl = main ? Math.max(0, Math.round(main.nl)) : 0;
  /* which long side takes the loungers: the garden side (+) or the house side (-), by the seed; the house side needs a 4 m strip between the wall and the water, so a preset's pool too close to the wall sends them to the garden side */
  let side = Rl.chance(0.62) ? 1 : -1;
  if (main && axisX) { const gap = main.z - main.d / 2 - fz; if (!main.auto && gap < 3.9) side = 1; }
  const wantDaybed = k.verandaDaybed !== false, wantDining = k.verandaDining !== false && !extras.some((e) => e.kind === 'slot' && e.kv.type === 'outdoor-dining'), wantUmbrella = k.verandaUmbrella !== false && !extras.some((e) => e.kind === 'slot' && e.kv.type === 'parasol');
  /* an automatic pool keeps its distance from the wall: 4 m when the loungers lie between the house and the water, 3 m for a walkway and the daybed otherwise (a preset's pool stays where it was put) */
  if (main?.auto && axisX) { const need = side < 0 && nl > 0 ? 5.1 : 3.9; main.z = Math.max(main.z, fz + need + main.d / 2); }
  const P = main ? { x0: main.x - main.w / 2, x1: main.x + main.w / 2, z0: main.z - main.d / 2, z1: main.z + main.d / 2, cx: main.x, cz: main.z } : null;
  const diningEnd = Rl.chance(0.5) ? 1 : -1;
  /* the terrace: the house's strip, joined with the pool grown by its margins */
  const ext = bw + (bedsOn ? bedW + 0.25 : 0.12), COPE = 0.35, LOUNG = COPE + 0.4 + 2.7 + 0.9, OTHER = COPE + 0.4 + 1.5 + 1.1, END = COPE + 1.4, DINE = COPE + 3.5;
  const T = { x0: B.x0 - 0.6, x1: B.x1 + 0.6, z0: fz - 0.02, z1: fz + k.terraceD };
  if (P) {
    const mu = [END, END]; if (wantDining) mu[diningEnd > 0 ? 1 : 0] = DINE;
    const long = [nl > 0 ? (side < 0 ? LOUNG : OTHER) : OTHER, nl > 0 ? (side > 0 ? LOUNG : OTHER) : OTHER]; /* margins on the - and + side of the pool across its long axis */
    if (axisX) { T.x0 = Math.min(T.x0, P.x0 - mu[0] - ext); T.x1 = Math.max(T.x1, P.x1 + mu[1] + ext); T.z1 = Math.max(T.z1, P.z1 + long[1] + ext); }
    else { T.x0 = Math.min(T.x0, P.x0 - long[0] - ext); T.x1 = Math.max(T.x1, P.x1 + long[1] + ext); T.z1 = Math.max(T.z1, P.z1 + mu[1] + ext); }
  }
  for (const key of ['x0', 'x1', 'z1']) T[key] = r2(T[key]);
  const F = { x0: T.x0 + ext, x1: T.x1 - ext, z0: T.z0, z1: T.z1 - ext };
  /* the obstacles: the house, the pool with its coping, a preset's own pieces, the pots along the wall, the kitchen run */
  const placed = [], fixed = (r, c, tag) => placed.push({ r, c, tag, g: null });
  for (const v of plan.volumes) if (v.kind !== 'post' && v.h > 0.3 && (v.y ?? 0) < 2.5 && (v.int || v.kind === 'box' || v.kind === 'glass')) fixed(rot(v.x, v.z, v.w, v.d, v.rot || 0), 0.55, 'house');
  if (P) fixed({ x0: P.x0 - COPE, x1: P.x1 + COPE, z0: P.z0 - COPE, z1: P.z1 + COPE }, 0.35, 'pool');
  for (const e of extras) if (e.kind === 'slot' && e.kv.type !== 'tree') fixed(rot(e.x, e.z, e.w, e.d, e.rot || 0), 0.3, 'preset');
  for (const p of potSpots(T, k)) fixed({ x0: p.x - p.r, x1: p.x + p.r, z0: p.z - p.r, z1: p.z + p.r }, 0.25, 'pot');
  const kitchen = (k.outdoorKitchen ?? true) && T.z1 - T.z0 > 3 ? { x0: diningEnd > 0 ? F.x1 - 3.2 : F.x0, x1: diningEnd > 0 ? F.x1 : F.x0 + 3.2, z: r2(F.z1 - 0.4) } : null;
  if (k.pergola && k.terraceD > 2) fixed({ x0: B.x0, x1: B.x0 + Math.min(6, (B.x1 - B.x0) / 2), z0: fz, z1: fz + Math.min(k.terraceD, 4) }, 0.2, 'pergola');
  if (kitchen) fixed({ x0: kitchen.x0, x1: kitchen.x1, z0: kitchen.z - 0.4, z1: kitchen.z + 0.4 }, 0.9, 'kitchen');
  const inF = (r) => r.x0 >= F.x0 - 1e-6 && r.x1 <= F.x1 + 1e-6 && r.z0 >= F.z0 - 1e-6 && r.z1 <= F.z1 + 1e-6;
  const fits = (r, c, g) => inF(r) && placed.every((o) => (g && o.g === g ? !overlap(r, o.r, -0.04) : gapRR(r, o.r) >= Math.max(c, o.c) - 1e-6 && !overlap(r, o.r)));
  const slots = [], add = (type, x, z, yaw, w, d, h, words, c, g, extra = {}) => { const r = rot(x, z, w, d, yaw); placed.push({ r, c, tag: type, g }); slots.push({ type, position: [r2(x), top, r2(z)], yaw: r2(yaw), size: { w: [w * 0.95, w], d: [d * 0.95, d], h: [h * 0.9, h] }, words, rect: r, ...extra }); };
  /* the pool frame: u along the long axis, v across it (a long side is +v or -v); x z from u v */
  const toXZ = (u, v) => (axisX ? [u, v] : [v, u]), rectUV = (u, v, wu, wv) => { const [x, z] = toXZ(u, v); return axisX ? rot(x, z, wu, wv, 0) : rot(x, z, wv, wu, 0); };
  let dropped = 0;
  if (P) {
    const pu = axisX ? main.x : main.z, pv = axisX ? main.z : main.x, hl = (axisX ? main.w : main.d) / 2, hs = (axisX ? main.d : main.w) / 2, faceYaw = (s) => (axisX ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2);
    /* loungers in pairs on the chosen long side, foot to the water, a side table between the two */
    const LW = 1.95, LD = 2.7, TW = 0.6, pairW = 2 * LW + TW + 0.2, vL = hs + COPE + 0.4 + LD / 2, vT = hs + COPE + 0.4 + LD - TW / 2, gap = Rl.range(0.9, 1.7);
    let left = nl, pairsAt = []; const pairsWanted = Math.ceil(nl / 2), fitPairs = Math.max(1, Math.floor((2 * hl + gap) / (pairW + gap)));
    for (const s of side > 0 ? [1, -1] : [-1, 1]) {
      const want = Math.min(left, 2 * (s === side ? Math.min(pairsWanted, fitPairs) : fitPairs)); if (want <= 0) continue;
      const np = Math.ceil(want / 2), total = np * pairW + (np - 1) * gap, slack = Math.max(0, 2 * hl - total - 0.8), c0 = pu + Rl.range(-slack / 2, slack / 2) - (total - pairW) / 2;
      for (let i = 0; i < np && left > 0; i++) {
        const n = Math.min(2, left), cu0 = c0 + i * (pairW + gap), grp = `pair-${s}-${i}`; let done = false;
        for (const off of [0, 0.3, -0.3, 0.6, -0.6, 1.0, -1.0, 1.5, -1.5]) {
          const cu = cu0 + off, list = n === 2 ? [[cu - (LW + TW) / 2 - 0.1, 'L'], [cu, 'T'], [cu + (LW + TW) / 2 + 0.1, 'L']] : [[cu - (LW + TW) / 2 - 0.1, 'L'], [cu, 'T']];
          const rs = list.map(([u, t]) => (t === 'L' ? rectUV(u, pv + s * vL, LW, LD) : rectUV(u, pv + s * vT, TW, TW)));
          if (!rs.every((r, j) => fits(r, list[j][1] === 'L' ? 0.25 : 0.15, grp))) continue;
          for (const [u, t] of list) { const [x, z] = toXZ(u, pv + s * (t === 'L' ? vL : vT)); if (t === 'L') add('lounger', x, z, faceYaw(s), axisX ? LW : LW, LD, 0.4, ['outdoor', 'minimal', 'white'], 0.25, grp, { pair: grp }); else add('side-table', x, z, 0, TW, TW, 0.5, ['outdoor', 'garden', 'terrace', 'side table'], 0.15, grp, { pair: grp }); }
          pairsAt.push({ s, cu, n }); left -= n; done = true; break;
        }
        if (!done) { dropped += n; left -= n; notes.push(`a pair of loungers found no place on side ${s}`); }
      }
    }
    /* an umbrella beside the loungers: at the head end of a pair, in line with the loungers */
    if (wantUmbrella && pairsAt.length) {
      let ok = false;
      for (const pr of pairsAt) { for (const du of [pairW / 2 + 0.7, -(pairW / 2 + 0.7)]) { const u = pr.cu + du, v = pv + pr.s * (hs + COPE + 0.4 + LD - 0.15), [x, z] = toXZ(u, v), r = rot(x, z, 0.4, 0.4, 0);
        if (fits(r, 0.35, null)) { add('parasol', x, z, 0, 0.5, 0.5, 2.3, ['outdoor', 'parasol', 'white'], 0.35, null); ok = true; break; } } if (ok) break; }
      if (!ok) notes.push('no place for the umbrella beside the loungers');
    }
    /* the daybed: the other long side, along the pool edge, facing the water; else at an end of the pool */
    if (wantDaybed) {
      const DW = 2.7, DD = 1.3, jit = Rl.range(-0.2, 0.2) * hl, tries = [];
      for (const s of [-side, side]) for (const off of [0, 1.2, -1.2, 2.4, -2.4, 3.6, -3.6]) { const u = pu + jit + off, v = pv + s * (hs + COPE + 0.4 + DD / 2); tries.push({ u, v, wu: DW, wv: DD, yaw: faceYaw(s) }); }
      for (const e of [-diningEnd, diningEnd]) for (const dv of [0, 0.8, -0.8, 1.6, -1.6]) tries.push({ u: pu + e * (hl + COPE + 0.4 + DD / 2), v: pv + dv, wu: DD, wv: DW, yaw: axisX ? (e > 0 ? -Math.PI / 2 : Math.PI / 2) : (e > 0 ? Math.PI : 0) });
      const t = tries.find((q) => fits(rectUV(q.u, q.v, q.wu, q.wv), 0.35, null));
      if (t) { const [x, z] = toXZ(t.u, t.v); add('outdoor-sofa', x, z, t.yaw, DW, DD, 0.7, ['outdoor', 'daybed', 'white'], 0.35, null); } else notes.push('no place for the daybed');
    }
  }
  /* the dining table: at the kitchen end, near the kitchen, with a metre of room round it for the chairs */
  if (wantDining) {
    const zone = P ? (axisX ? [diningEnd > 0 ? P.x1 + COPE + 0.4 : F.x0, diningEnd > 0 ? F.x1 : P.x0 - COPE - 0.4] : [F.x0, F.x1]) : [F.x0, F.x1], zx = (zone[0] + zone[1]) / 2, az = kitchen ? kitchen.z - 2.2 : (F.z0 + F.z1) / 2;
    let best = null;
    for (const [w, d, yaw] of [[1.2, 2.7, 0], [1.2, 2.7, Math.PI / 2]]) for (let x = zone[0]; x <= zone[1]; x += 0.2) for (let z = F.z0; z <= F.z1; z += 0.2) { const r = rot(x, z, w, d, yaw); if (r.x0 < zone[0] - 1e-6 || r.x1 > zone[1] + 1e-6 || !fits(r, 1.0, null)) continue; const sc = Math.abs(x - zx) + Math.abs(z - az) + (yaw ? 0.6 : 0); if (!best || sc < best.sc) best = { sc, x, z, w, d, yaw }; }
    if (best) add('outdoor-dining', best.x, best.z, best.yaw, best.w, best.d, 0.75, ['outdoor', 'teak', 'minimal'], 1.0, null); else notes.push('no place for the dining table');
  }
  /* the steps where the terrace stands above the ground: on the garden edge, where the landing is free of furniture */
  let steps = null;
  if (top >= 0.1) {
    const n = Math.max(1, Math.ceil(top / 0.17)), w = 2.4, d = n * 0.36, pref = (P ? (axisX ? main.x : (T.x0 + T.x1) / 2) : (B.x0 + B.x1) / 2) + Rl.range(-1.5, 1.5);
    for (const off of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6]) { const x = pref + off, land = { x0: x - w / 2 - 0.2, x1: x + w / 2 + 0.2, z0: T.z1 - ext - 1.0, z1: T.z1 };
      if (x - w / 2 - 0.2 < T.x0 + bw || x + w / 2 + 0.2 > T.x1 - bw) continue; if (placed.some((o) => o.tag !== 'house' && overlap(land, o.r))) continue; steps = { x: r2(x), z: r2(T.z1 + d / 2), w, d: r2(d), y: 0, rise: top, n, dir: 'front', mat: 'paving' }; break; }
    if (!steps) notes.push('no clear landing for the steps');
  }
  /* the beds: along the garden edge (a gap for the steps) and both ends from a little way out from the house wall; each is a kerbed bed with a planting slot */
  const bedRects = [];
  if (bedsOn) {
    const gapX = steps ? [steps.x - steps.w / 2 - 0.3, steps.x + steps.w / 2 + 0.3] : null, y0 = T.z1 - bw - bedW, y1 = T.z1 - bw, xa = T.x0 + bw + bedW, xb = T.x1 - bw - bedW;
    const far = gapX ? [[xa, Math.min(gapX[0], xb)], [Math.max(gapX[1], xa), xb]] : [[xa, xb]];
    for (const [a, b] of far) if (b - a > 1.2) bedRects.push({ x0: r2(a), x1: r2(b), z0: r2(y0), z1: r2(y1), where: 'far' });
    const ez0 = T.z0 + 1.6; if (y1 - ez0 > 1.5) { bedRects.push({ x0: r2(T.x0 + bw), x1: r2(T.x0 + bw + bedW), z0: r2(ez0), z1: r2(y1), where: 'left' }); bedRects.push({ x0: r2(T.x1 - bw - bedW), x1: r2(T.x1 - bw), z0: r2(ez0), z1: r2(y1), where: 'right' }); }
  }
  /* the deck: the whole terrace in timber, or the end by the kitchen */
  const deck = [];
  if (mat === 'deck' || (k.deck !== false && P && k.verandaStyle !== 'minimal' && mat !== 'travertine' && mat !== 'concrete')) {
    const x0 = T.x0 + bw, x1 = T.x1 - bw, z0 = T.z0 + 0.05, z1 = T.z1 - bw;
    if (mat === 'deck') { if (P) { const ph = { x0: P.x0 - COPE, x1: P.x1 + COPE, z0: P.z0 - COPE, z1: P.z1 + COPE }; for (const q of [[x0, z0, ph.x0, z1], [ph.x1, z0, x1, z1], [ph.x0, z0, ph.x1, ph.z0], [ph.x0, ph.z1, ph.x1, z1]]) if (q[2] - q[0] > 0.2 && q[3] - q[1] > 0.2) deck.push(q.map(r2)); } else deck.push([x0, z0, x1, z1].map(r2)); }
    else if (P && axisX) { const a = diningEnd > 0 ? P.x1 + COPE + 0.1 : x0, b = diningEnd > 0 ? x1 : P.x0 - COPE - 0.1; if (b - a > 1.5) deck.push([a, z0, b, z1].map(r2)); }
  }
  return { style: sname, terrace: T, bounds: F, pool: main ? { x: r2(main.x), z: r2(main.z), w: main.w, d: main.d, auto: main.auto } : null, mainExtra: main?.e ?? null, auto: !!main?.auto, axis: axisX ? 'x' : 'z', side, diningEnd, mat, matKey: MAT_KEY[mat] ?? 'paving', border: bw, beds: bedsOn, bedRects, steps, slots, kitchen, deck, dropped, notes };
}
