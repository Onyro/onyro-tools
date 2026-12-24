// Classical buildings of the grammar. Built from what the grammar already has: the landmarks' parts (landmarks.js LM: frames, walls, the opening, gables), the kit's classical column (kit/detail.js column, written into the building's mesh by city/detail.js) and, for a ruin, the stone family's fallen blocks (kit/stones.js) round its foot. One system with swappable members: the temple first; a portico on a house front and a colonnade along a street next. temple a crepidoma of steps up to the stylobate, a peristyle of columns all round (columns on the front, the sides from the footprint at the same spacing), the cella inside with a porch of two columns between the antae and a great door, an entablature of architrave, a frieze of triglyphs and metopes, and a projecting cornice, a low gable roof with pediments. Knobs: columns (on the front: 4 tetrastyle, 6 hexastyle, 8 octastyle), order (the kit column's: doric, tuscan, ionic, corinthian), ruin (0 whole.. 1 a few columns standing: past a quarter the roof is gone (Paestum), past 0.3 columns break off with their capitals at their feet, the entablature only over whole columns, fallen blocks round the stylobate). Palette 7 (white) builds it of the Library's marble (the Hephaisteion); any other palette of the facade's blank stone (Paestum's limestone is sandstone). Masses at every level of detail (columns as octagonal shafts under a square abacus far off), triglyphs, the porch and the door at lod 0, the kit's columns and fallen stones only with the kit on. No Math.sin or Math.cos here: the endless city's chunks must hash the same on every machine.
import * as G from './parts.js';
import { KIND } from './mesh.js';
import { r2 } from './rng.js';
import { LM } from './landmarks.js';
import { kitOn, kitMesh, writeKit, seedOf, moodOf } from './detail.js';
import { ARCH } from '../shading/arch.js';
const { frameOf, edgesOf, rectPts, ringOf, E, ctx, wallOf, tri3, quad3, opening } = LM;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const R = (d, k, salt) => r2(d.at.lotId, k, salt);

/** the step's knobs with their defaults; a landmark dial of the building recipe (at.lm) other than 'style' / -1 wins */
function knobs(d, s, defs) { const lm = d.at.lm ?? {}, o = {}; for (const k in defs) { const dl = lm[k]; o[k] = dl !== undefined && dl !== 'style' && dl !== -1 ? dl : s[k] !== undefined ? d.val(s[k]) : defs[k]; } return o; }
const ORDERS = ['tuscan', 'doric', 'ionic', 'corinthian'];
// a column's height over its diameter, the entablature's (architrave, frieze, cornice) over the diameter, and whether the frieze carries triglyphs
const ORDER = { tuscan: { ratio: 7, arch: 0.5, frieze: 0.5, cor: 0.4, tri: 0 }, doric: { ratio: 5.3, arch: 0.8, frieze: 0.85, cor: 0.42, tri: 1 }, ionic: { ratio: 9, arch: 0.75, frieze: 0.7, cor: 0.45, tri: 0 }, corinthian: { ratio: 10, arch: 0.8, frieze: 0.75, cor: 0.55, tri: 0 } };
const DEF_T = { columns: 6, order: 'doric', ruin: 0, steps: 3, pitch: 0.24, mat: 'terracotta', cella: 1 };
const S8 = 0.38268343236508984, C8 = 0.9238795325112867;                                 // sin and cos of 22.5 degrees: an octagonal shaft far off

export function temple(d, s) {
  const K = knobs(d, s, DEF_T), F = frameOf(d.poly), X = ctx(d), mb = X.mb, lod0 = d.lod < 1, sd = X.sd, kit = kitOn(d), M = moodOf(d);
  const pal = s.pal !== undefined ? d.val(s.pal) : d.at.palette, marble = pal === 7, stoneI = marble ? G.inf(KIND.mat, ARCH.marble, sd) : X.d.info(KIND.blank, pal), cellaI = marble ? stoneI : wallOf(X, pal);
  // the roof: a marble temple is roofed in marble tiles (the Parthenon's, laid by the facade shader on the slope the gable writes) unless the recipe names a roof material; else the step's own
  const named = d.at.vn?.mat && d.at.vn.mat !== 'style', marbleRoof = K.mat === 'marble' || (marble && !named && K.mat === DEF_T.mat);
  const dark = G.accent(G.COL.dark, sd), roofI = marbleRoof ? G.inf(KIND.mat, ARCH.marble, sd) : G.roofInfo(K.mat === 'tile' && d.at.roofTone ? d.at.roofTone : K.mat, sd), ord = ORDERS.includes(K.order) ? K.order : 'doric', O = ORDER[ord], ruin = clamp(+K.ruin || 0, 0, 1);
  const nF = clamp(Math.round(K.columns), 4, 10), nSt = clamp(Math.round(K.steps), 1, 5), W0 = 2 * F.hv, L0 = 2 * F.hu;
  // ---- the proportions: the diameter from the front (2.5 diameters between axes, a margin of 0.65 at each end), the steps from the diameter
  const Dg = W0 / (2.5 * (nF - 1) + 1.3 + 2 * nSt * 0.38), sH = clamp(Dg * 0.33, 0.16, 0.6), tr = sH * 1.15, Wst = W0 - 2 * nSt * tr, Lst = L0 - 2 * nSt * tr;
  const a = (Wst - Dg * 1.3) / (nF - 1), D = a / 2.5, nS = Math.max(nF, Math.round((Lst - D * 1.3) / a) + 1), aS = (Lst - D * 1.3) / (nS - 1);
  const yS = nSt * sH, Hc = D * O.ratio, yC = yS + Hc, hA = O.arch * D, hF = O.frieze * D, hK = O.cor * D, pK = 0.35 * D, yE = yC + hA + hF, yK = yE + hK;
  const u0 = -Lst / 2 + 0.65 * D, v0 = -Wst / 2 + 0.65 * D, uOf = (i) => u0 + i * aS, vOf = (j) => v0 + j * a;
  // ---- the crepidoma: steps, the lowest going on below the ground (a slope never shows it floating)
  for (let k = 0; k < nSt; k++) G.obox(mb, F.cx, F.cz, F.ux, F.uz, L0 / 2 - k * tr, W0 / 2 - k * tr, k === 0 ? -0.6 : k * sH, (k + 1) * sH, stoneI);
  // ---- the peristyle: every column on the rectangle's edge; a ruin breaks some off (a hash per column) and leaves a few as stumps
  const cols = [], att = { age: M.age, wet: M.wet, damage: Math.max(M.damage, ruin * 0.6), care: M.care };
  for (let i = 0; i < nS; i++) for (let j = 0; j < nF; j++) {
    if (i > 0 && i < nS - 1 && j > 0 && j < nF - 1) continue;
    const h = R(d, i * 16 + j, 0x7e1), h2 = R(d, i * 16 + j, 0x7e2), gone = h < Math.max(0, ruin - 0.5) * 0.45, brk = h < Math.max(0, ruin - 0.3) * 0.9 ? (gone ? 0.08 : 0.2 + 0.7 * h2) : 0;
    cols.push({ i, j, u: uOf(i), v: vOf(j), brk });
  }
  const colH = (c) => (c.brk > 0 ? Hc * c.brk : Hc), whole = new Set(cols.filter((c) => !c.brk).map((c) => c.i + ',' + c.j));
  const kitCols = { body: stoneI, frame: stoneI, accent: stoneI, accent2: stoneI, metal: dark, glass: dark, stain: G.plain(5, sd) };
  const column = (u, v, brk, k) => {
    const p = F.P(u, v, 0);
    if (kit) { const mesh = kitMesh('column', { order: ord, height: Hc, diameter: D, drums: clamp(Math.round(Hc / 1.05), 1, 14), broken: brk, seed: seedOf(d, k, 0x5c), spread: 0, ...att }, d.at.fit >= 2 ? 0 : 1); writeKit(mb, mesh, [p[0], yS, p[2]], [F.ux, F.uz], [F.vx, F.vz], kitCols); return; }
    // far off, or the kit off: an octagonal shaft (two square ones turned by 45 degrees) under a square abacus
    const r = D * 0.44, top = brk > 0 ? yS + Hc * brk : yC - D * 0.32;
    G.obox(mb, p[0], p[2], F.ux, F.uz, r * C8, r * C8, yS, top, stoneI, { top: brk > 0 }); G.obox(mb, p[0], p[2], (F.ux - F.uz) * 0.7071, (F.uz + F.ux) * 0.7071, r * C8, r * C8, yS, top, stoneI, { top: brk > 0 }); void S8;
    if (!brk) { G.obox(mb, p[0], p[2], F.ux, F.uz, D * 0.5, D * 0.5, top, top + D * 0.14, stoneI); G.obox(mb, p[0], p[2], F.ux, F.uz, D * 0.58, D * 0.58, yC - D * 0.18, yC, stoneI); }
  };
  cols.forEach((c, k) => column(c.u, c.v, c.brk, k));
  // ---- the entablature over the columns' axes: architrave, frieze, cornice; a ruin keeps a span only where both its columns stand whole
  const span = (A, B) => whole.has(A) && whole.has(B), beams = [];
  const sides = [{ fixed: 'v', at: vOf(0), n: nS, pos: uOf, key: (i) => i + ',0', out: -1 }, { fixed: 'v', at: vOf(nF - 1), n: nS, pos: uOf, key: (i) => i + ',' + (nF - 1), out: 1 }, { fixed: 'u', at: uOf(0), n: nF, pos: vOf, key: (j) => '0,' + j, out: -1 }, { fixed: 'u', at: uOf(nS - 1), n: nF, pos: vOf, key: (j) => (nS - 1) + ',' + j, out: 1 }];
  for (const S of sides) {
    let run0 = null;
    for (let k = 0; k < S.n - 1; k++) {
      const ok = !ruin || span(S.key(k), S.key(k + 1));
      if (ok && run0 === null) run0 = k;
      if ((!ok || k === S.n - 2) && run0 !== null) { const k1 = ok ? k + 1 : k; if (k1 > run0) beams.push({ S, a: S.pos(run0) - (run0 === 0 ? D * 0.6 : D * 0.3), b: S.pos(k1) + (k1 === S.n - 1 ? D * 0.6 : D * 0.3) }); run0 = null; }
    }
  }
  const beamBox = (B, w, y0, y1, info, grow = 0) => { const c = (B.a + B.b) / 2, hl = (B.b - B.a) / 2 + grow, q = B.S.fixed === 'v' ? F.P(c, B.S.at, 0) : F.P(B.S.at, c, 0), [ux, uz] = B.S.fixed === 'v' ? [F.ux, F.uz] : [F.vx, F.vz]; G.obox(mb, q[0], q[2], ux, uz, hl, w / 2, y0, y1, info); };
  for (const B of beams) { beamBox(B, D * 1.0, yC, yC + hA, stoneI); beamBox(B, D * 0.94, yC + hA, yE, stoneI); beamBox(B, D * 1.0 + 2 * pK, yE, yK, stoneI, pK); }
  // triglyphs over every column and every intercolumniation, the metopes between them recessed (the frieze face is set 0.03 D back): lod 0, Doric only
  if (lod0 && O.tri) for (const B of beams) {
    const S = B.S, out = D * 0.47 + 0.035, [ux, uz] = S.fixed === 'v' ? [F.ux, F.uz] : [F.vx, F.vz], step = (S.n === nS ? aS : a) / 2, k0 = Math.ceil((B.a + D * 0.25 - S.pos(0)) / step - 1e-6), k1 = Math.floor((B.b - D * 0.25 - S.pos(0)) / step + 1e-6);
    for (let k = k0; k <= k1; k++) { const c = S.pos(0) + k * step, q = S.fixed === 'v' ? F.P(c, S.at + S.out * out, 0) : F.P(S.at + S.out * out, c, 0); G.obox(mb, q[0], q[2], ux, uz, D * 0.25, 0.04, yC + hA + 0.04, yE - 0.02, stoneI); }
    // the taenia and regulae: a thin band along the architrave's top
    beamBox(B, D * 1.0 + 0.08, yC + hA - 0.06, yC + hA, stoneI);
  }
  // ---- the cella: a walled room with a porch (pronaos) of two columns between the antae at the front (-u), a great door; a ruin lowers its walls
  const cv = Wst / 2 - a * 1.2, cu0 = uOf(0) + aS * 2.1, cu1 = uOf(nS - 1) - aS * 1.25, ante = uOf(0) + aS * 1.2, wallTop = yS + (yE - yS) * (1 - ruin * 0.85);
  if (K.cella && cv > D && cu1 - cu0 > 2 * D) {
    const es = edgesOf(F, rectPts(cu0, cu1, -cv, cv)), w = D * 0.9;
    for (const e of es) mb.wall(e.ax, e.az, e.bx, e.bz, yS, wallTop, e.L / X.bw, 0, X.fh, cellaI);
    mb.cap(ringOf(F, rectPts(cu0, cu1, -cv, cv)).p, wallTop, stoneI);
    for (const sg of [-1, 1]) G.obox(mb, ...xzOf(F.P((ante + cu0) / 2, sg * (cv - w / 2), 0)), F.ux, F.uz, (cu0 - ante) / 2 + 0.05, w / 2, yS, wallTop, cellaI);      // the antae: the side walls run on past the front wall
    if (lod0 && ruin < 0.5) { const ef = es[3]; opening(X, ef, ef.L / 2, yS, Math.min(ef.L * 0.32, D * 3.2), Math.min((wallTop - yS) * 0.7, D * 6.5), { kind: 'square', s: D * 0.28, t: 0.08, info: stoneI, fill: dark }); }
    if (ruin < 0.6) for (const sg of [-1, 1]) column(ante + D * 0.1, sg * cv / 3, 0, 100 + (sg > 0 ? 1 : 0));      // two columns in antis
  }
  // ---- the ceiling of the colonnade and the roof with its pediments; a ruin over a quarter loses them (Paestum stands open to the sky)
  const poly = ringOf(F, rectPts(-F.hu, F.hu, -F.hv, F.hv)); let top = yK;
  if (ruin < 0.25) {
    G.capDown(mb, ringOf(F, rectPts(uOf(0) - D * 0.5, uOf(nS - 1) + D * 0.5, vOf(0) - D * 0.5, vOf(nF - 1) + D * 0.5)).p, yE - 0.02, stoneI);
    const hu = Lst / 2 - 0.65 * D + D * 0.47, hv = Wst / 2 - 0.65 * D + D * 0.5 + pK, Fg = { ...F, hu, hv }, rise = hv * clamp(+K.pitch || 0.24, 0.12, 0.4);
    Fg.P = F.P; G.gable(mb, Fg, yK, rise, pK * 1.4, roofI, null); top = yK + rise;
    // the pediments: the tympanum set back in the frieze's plane, the raking cornice along both slopes
    for (const sg of [-1, 1]) {
      const uT = sg * hu;
      tri3(mb, F.P(uT, -hv + pK, yK), F.P(uT, hv - pK, yK), F.P(uT, 0, yK + rise * (1 - pK / hv) - hK * 0.2), [sg * F.ux, 0, sg * F.uz], stoneI, [0, 0], [0, 0], [0, 0]);
      for (const sv of [-1, 1]) { const A0 = F.P(sg * (hu + pK), sv * hv, yK), A1 = F.P(sg * (hu + pK), 0, yK + rise), B0 = F.P(sg * hu, sv * hv, yK), B1 = F.P(sg * hu, 0, yK + rise), dn = [0, -hK * 0.9, 0];
        quad3(mb, A0, A1, add3(A1, dn), add3(A0, dn), [sg * F.ux, 0, sg * F.uz], stoneI); quad3(mb, A0, B0, add3(B0, dn), add3(A0, dn), [sv * F.vx, -0.5, sv * F.vz], stoneI); quad3(mb, add3(A0, dn), add3(A1, dn), add3(B1, dn), add3(B0, dn), [0, -1, 0], stoneI); }
    }
  }
  // ---- a ruin's fallen blocks and drums round the stylobate: the stone family (kit/stones.js), in the temple's own stone
  if (kit && ruin > 0.15) for (let k = 0; k < 3; k++) {
    const side = k === 0 ? -1 : 1, q = k < 2 ? F.P(uOf(Math.floor(nS * (0.25 + 0.5 * R(d, k, 0x7e5)))), side * (W0 / 2 + D * 1.2), 0) : F.P(F.hu + D * 1.5, 0, 0);
    const st = kitMesh('stones', { size: 'fallen', kind: 'ashlar', radius: D * 3, scale: clamp(D * 1.8, 0.8, 3), density: 0.3 + ruin * 0.6, max: 24, buried: 0.25, tumble: 0.7, clump: 0.6, seed: seedOf(d, 40 + k, 0x5d), spread: 0.05, ...att }, d.at.fit >= 2 ? 0 : 1);
    writeKit(mb, st, [q[0], 0, q[2]], [F.ux, F.uz], [F.vx, F.vz], kitCols);
  }
  if (d.pending) d.ledge(); d.prism = { poly, y0: 0, y1: yK }; d.top = { poly, y: yK }; d.y = yK; d.height = Math.max(d.height ?? 0, top); d.rf = null; if (!d.first) d.first = poly;
}
const xzOf = (p) => [p[0], p[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const CLASSICAL_OPS = { temple };
/** the classical types every style has (the building recipe's dial landmark picks one) */
export const CLASSICAL_RULES = { 'lm.temple': [{ op: 'temple' }] };
