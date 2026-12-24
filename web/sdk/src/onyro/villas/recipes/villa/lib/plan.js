// The plan: knobs + seed -> a pure-data description of one house (volumes, openings, rooms, walls, fixtures,
// slots, lamps, garden, ground cuts). No three.js here: safe in a Worker, testable in node.
// House coordinates: metres, origin at the plot centre on the ground, +Z = garden face, Y up.
import { stream, hash, clamp } from './rng.js';
import { planHouse } from './layout.js';
import { gardenData } from './garden2.js';
import { growVeranda } from './veranda.js';
import { entrance, entrancePath } from './entrance.js';
import { clearPlanting, clearPots } from './planting.js';
import { unreachable } from './reach.js';
import { paintScheme } from './paint.js';
import { planFloors } from './floors.js';
import { styleFor } from '../interior/style.js';

const FACES = ['front', 'back', 'left', 'right'];
const CODE = { g: 'glass', glass: 'glass', f: 'frame', frame: 'frame', r: 'ribbon', ribbon: 'ribbon', b: 'bays', bays: 'bays', p: 'punched', punched: 'punched', s: 'solid', solid: 'solid', o: 'open', open: 'open' };
const n2 = v => (Math.round(v * 100) / 100).toString();

// ---------- face frames (volume local: centre x/z = 0, base y = 0) ----------
export function faceFrame(v, f) {
  const w = v.w, d = v.d;
  if (f === 'front') return { O: [-w / 2, 0, d / 2], U: [1, 0, 0], N: [0, 0, 1], len: w };
  if (f === 'back') return { O: [w / 2, 0, -d / 2], U: [-1, 0, 0], N: [0, 0, -1], len: w };
  if (f === 'right') return { O: [w / 2, 0, d / 2], U: [0, 0, -1], N: [1, 0, 0], len: d };
  return { O: [-w / 2, 0, -d / 2], U: [0, 0, 1], N: [-1, 0, 0], len: d };
}
export const facePoint = (F, u, y, dep) => [F.O[0] + F.U[0] * u - F.N[0] * dep, F.O[1] + y, F.O[2] + F.U[2] * u - F.N[2] * dep];
export function toHouse(v, p) { const c = Math.cos(v.rot), s = Math.sin(v.rot); return [v.x + c * p[0] + s * p[2], v.y + p[1], v.z - s * p[0] + c * p[2]]; }

// ---------- archetypes: numeric knobs -> massing script ----------
const ARCH = {
  cantilever(k) {
    const S = k.storeys, gs = S >= 2 ? Math.max(1, S - 1) : 1, H = k.storeyH, W = k.width, D = k.depth, out = [];
    out.push(`box 0 0 ${n2(W)} ${n2(D)} ${n2(H * gs)} st=${gs} f=${k.frontType} b=${k.backType} l=${k.sideType} r=${k.sideType}`);
    if (S >= 2 && k.upperType !== 'none') {
      const uw = W * k.upperW, ud = D * k.upperD, us = S - gs;
      const kind = k.upperType === 'glass' ? 'glass' : 'box';
      out.push(`${kind} ${n2(k.upperShift)} ${n2(k.upperPush)} ${n2(uw)} ${n2(ud)} ${n2(H * us)} y=${n2(H * gs)} st=${us} rot=${k.upperRot} f=${k.upperType === 'frame' ? 'frame' : k.upperFront} b=${k.backType} l=${k.sideType} r=${k.sideType} rail=1`);
    }
    wings(k, out); return out.join(';\n');
  },
  sandwich(k) {
    const S = k.storeys, H = k.storeyH, W = k.width, D = k.depth, T = k.slabT, ov = k.overhang, out = [];
    const top = k.upperType === 'frame' && S >= 2 ? S - 1 : S;
    for (let s = 0; s < top; s++) {
      out.push(`slab 0 0 ${n2(W + 2 * ov)} ${n2(D + 2 * ov)} ${n2(T)} y=${n2(s * H)} taper=${s ? k.taper : 0} rad=${k.cornerR}`);
      out.push(`glass 0 0 ${n2(W - 2 * k.setback)} ${n2(D - 2 * k.setback)} ${n2(H - T)} y=${n2(s * H + T)}`);
    }
    if (top < S) out.push(`box ${n2(k.upperShift)} ${n2(k.upperPush)} ${n2(W * k.upperW)} ${n2(D * k.upperD)} ${n2(H)} y=${n2(top * H)} f=frame b=frame l=${k.sideType} r=${k.sideType} rail=1`);
    else out.push(`slab 0 0 ${n2(W + 2 * ov)} ${n2(D + 2 * ov)} ${n2(T)} y=${n2(S * H)} taper=${k.taper} rad=${k.cornerR}`);
    for (let i = 0; i < k.posts; i++) out.push(`post ${n2(-W / 2 + (i + 0.5) * W / k.posts)} ${n2(D / 2 + ov - 0.4)} 0.2 0.2 ${n2(top * H)}`);
    wings(k, out); return out.join(';\n');
  },
  frames(k) {
    const n = k.count, H = k.storeyH * k.storeys, W = k.width, D = k.depth, out = [];
    let x = -W / 2;
    if (k.posts > 0) { // glass pavilion first, roof on posts
      const pw = W * 0.35; out.push(`slab ${n2(x + pw / 2)} 0.5 ${n2(pw + 1)} ${n2(D + 1)} ${n2(k.slabT)} y=${n2(k.storeyH - k.slabT)}`);
      out.push(`glass ${n2(x + pw / 2)} 0 ${n2(pw)} ${n2(D - 1)} ${n2(k.storeyH - k.slabT)}`);
      for (let i = 0; i <= k.posts; i++) out.push(`post ${n2(x + i * pw / k.posts)} ${n2(D / 2)} 0.12 0.12 ${n2(k.storeyH - k.slabT)}`);
      out.push(`blade ${n2(x - 0.2)} 0 0.4 ${n2(D * 0.7)} ${n2(k.storeyH + 0.2)}`);
      x += pw; }
    const rest = W - (x + W / 2), wi = rest / n;
    for (let i = 0; i < n; i++) {
      const tall = i % 2 === 1, h = tall ? k.towerH : H;
      out.push(`box ${n2(x + wi / 2)} ${n2(tall ? -0.5 : 0.4)} ${n2(wi)} ${n2(D)} ${n2(h)} st=${Math.max(1, Math.round(h / k.storeyH))} f=frame fo=${k.openFrac} b=${k.backType} l=solid r=solid y=${i === n - 1 ? 0.9 : 0}`);
      x += wi; }
    return out.join(';\n');
  },
  pavilion(k) {
    const W = k.width, D = k.depth, H = k.storeyH, out = [];
    if (k.posts > 0) {
      out.push(`slab 0 0 ${n2(W + 2 * k.overhang)} ${n2(D + 2 * k.overhang)} ${n2(k.slabT)} y=${n2(H - k.slabT)} mat=slab`);
      out.push(`glass 0 0 ${n2(W)} ${n2(D)} ${n2(H - k.slabT)}`);
      for (let i = 0; i < k.posts; i++) out.push(`post ${n2(-W / 2 - k.overhang + 0.3 + i * 0.8)} ${n2(D / 2 + k.overhang - 0.3)} 0.1 0.1 ${n2(H - k.slabT)}`);
    } else out.push(`box 0 0 ${n2(W)} ${n2(D)} ${n2(H)} f=frame fo=${k.openFrac} b=${k.backType} l=solid r=solid`);
    wings(k, out); return out.join(';\n');
  },
  bars(k) {
    const W = k.width, D = k.depth, H = k.storeyH, out = [];
    out.push(`box 0 0 ${n2(W)} ${n2(D)} ${n2(H)} f=ribbon b=${k.backType} l=solid r=solid`);
    if (k.storeys >= 2) out.push(`box ${n2(k.upperShift)} ${n2(k.upperPush)} ${n2(W * k.upperW)} ${n2(D * k.upperD)} ${n2(H)} y=${n2(H)} rot=${k.upperRot} f=ribbon b=${k.backType} l=solid r=solid`);
    return out.join(';\n');
  },
  tartan(k) {
    const W = k.width, D = k.depth, H = k.storeyH, n = k.count, out = [];
    for (let i = 0; i < n; i++) out.push(`box ${n2((i - (n - 1) / 2) * W * 0.8)} ${n2((i - (n - 1) / 2) * -D * 0.55)} ${n2(W)} ${n2(D)} ${n2(H)} f=ribbon b=solid l=solid r=solid`);
    for (let i = 0; i < n - 1; i++) out.push(`box ${n2((i - (n - 2) / 2) * W * 0.8 + W * 0.3)} ${n2((i - (n - 2) / 2) * -D * 0.55 + D * 0.1)} ${n2(W * 1.6)} 4 ${n2(H * 0.9)} f=solid b=solid l=frame r=frame int=0`);
    return out.join(';\n');
  },
  curved(k) {
    const W = k.width, D = k.depth, H = k.storeyH, r = Math.max(0.6, k.cornerR), T = k.slabT, out = [];
    out.push(`slab 0 0.5 ${n2(W + 1)} ${n2(D + 1)} ${n2(T)} rad=${r}`);
    out.push(`glass 0 -0.5 ${n2(W - 2)} ${n2(D - 2)} ${n2(H - T)} y=${n2(T)} rad=${n2(r * 0.6)}`);
    out.push(`cyl ${n2(-W / 2 + 0.4)} ${n2(D / 2 - 0.2)} 1.2 1.2 ${n2(H - T)} y=${n2(T)}`);
    out.push(`slab 0 0 ${n2(W)} ${n2(D)} ${n2(T + 0.25)} y=${n2(H)} rad=${r}`);
    if (k.storeys >= 2) {
      out.push(`glass ${n2(k.upperShift)} ${n2(-D * (1 - k.upperD) / 2)} ${n2(W * k.upperW - 1.2)} ${n2(D * k.upperD - 1.2)} ${n2(H - T)} y=${n2(H + T + 0.25)} rad=${n2(r * 0.6)}`);
      out.push(`slab ${n2(k.upperShift)} ${n2(-D * (1 - k.upperD) / 2)} ${n2(W * k.upperW)} ${n2(D * k.upperD)} ${n2(T + 0.25)} y=${n2(2 * H + 0.25)} rad=${r} notch=${k.notch} nw=${n2(W * 0.3)} nx=${n2(-W * 0.05)}`);
    }
    return out.join(';\n');
  },
  cubes(k) {
    const W = k.width, D = k.depth, H = k.storeyH * k.storeys, out = [], n = k.count;
    for (let i = 0; i < n; i++) {
      const s = 1 - 0.18 * (i % 2), x = (i - (n - 1) / 2) * W * 0.96, z = (i % 2) * D * 0.25;
      out.push(`box ${n2(x)} ${n2(z)} ${n2(W * s)} ${n2(D * s)} ${n2(H * s)} st=${k.storeys} f=punched b=punched l=punched r=punched doors=${i < k.doors ? 1 : 0}`);
    }
    return out.join(';\n');
  },
  tower(k) {
    const W = k.width, D = k.depth, H = k.storeyH, out = [], th = Math.max(k.towerH, H * 3);
    out.push(`box 0 0 ${n2(W)} ${n2(D)} ${n2(H)} f=glass b=solid l=solid r=solid`);
    out.push(`box -0.6 -0.4 ${n2(W * 0.92)} ${n2(D * 0.9)} ${n2(th - H)} y=${n2(H)} st=${Math.max(1, Math.round((th - H) / H))} f=solid b=solid l=solid r=solid int=0`);
    out.push(`prism ${n2(W * 0.12)} ${n2(D * 0.45)} ${n2(W * 0.22)} ${n2(D * 0.3)} ${n2(th + 4)} cut=6`);
    out.push(`ramp ${n2(W * 0.75)} 0 ${n2(W * 0.6)} ${n2(D * 0.8)} ${n2(th * 0.35)}`);
    return out.join(';\n');
  },
  block(k) {
    const W = k.width, D = k.depth, H = k.storeyH, S = k.storeys, out = [];
    out.push(`box 0 0 ${n2(W)} ${n2(D)} ${n2(H * S + 0.3)} st=${S} f=${k.frontType} b=${k.backType} l=${k.sideType} r=${k.sideType} roof=${k.roofType}`);
    wings(k, out, k.roofType); return out.join(';\n');
  },
  office(k) {
    const W = k.width, D = k.depth, H = k.storeyH, S = Math.max(2, k.storeys), out = [];
    out.push(`box 0 0 ${n2(W + 2)} ${n2(D + 2)} ${n2(H * 1.25)} f=glass b=glass l=${k.sideType} r=${k.sideType} prog=office`);
    out.push(`box 0 0 ${n2(W)} ${n2(D)} ${n2(H * (S - 1))} y=${n2(H * 1.25)} st=${S - 1} f=${k.frontType} b=${k.frontType} l=${k.sideType} r=${k.sideType} prog=office`);
    out.push(`box ${n2(-W * 0.2)} ${n2(-D * 0.1)} ${n2(W * 0.3)} ${n2(D * 0.3)} 3 y=${n2(H * 1.25 + H * (S - 1))} f=solid b=solid l=solid r=solid int=0`);
    return out.join(';\n');
  },
};
function wings(k, out, roof = 'flat') {
  if (k.wing === 'none') return;
  const W = k.width, D = k.depth, H = k.storeyH, sides = k.wing === 'both' ? ['left', 'right'] : [k.wing];
  for (const s of sides) {
    const x = s === 'left' ? -(W + k.wingW) / 2 : s === 'right' ? (W + k.wingW) / 2 : 0;
    const z = s === 'back' ? -(D + k.wingD) / 2 : (D - k.wingD) / 2 - 0.6;
    const w = s === 'back' ? Math.min(W, k.wingW) : k.wingW;
    out.push(`box ${n2(x)} ${n2(z)} ${n2(w)} ${n2(k.wingD)} ${n2(H * k.wingStoreys)} st=${k.wingStoreys} f=${k.frontType} b=${k.backType} l=${k.sideType} r=${k.sideType} roof=${roof}`);
  }
}

// ---------- the script parser ----------
export function parseMassing(src, k) {
  const vols = [], extras = [];
  for (const raw of src.split(/[;\n]+/)) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const tok = line.split(/\s+/), kind = tok[0], nums = [], kv = {};
    for (const t of tok.slice(1)) { const i = t.indexOf('='); if (i > 0) kv[t.slice(0, i)] = t.slice(i + 1); else nums.push(parseFloat(t)); }
    let [x = 0, z = 0, w = 4, d = 4, h = 3] = nums;
    const S = k.archetype === 'script' ? { x: k.width / 16, z: k.depth / 10, y: k.storeyH / 3.4, t: k.frameT / 0.4, rec: k.recess / 1.2, pw: k.panelW / 2.4 } : null;
    if (S && kind === 'slot') { x *= S.x; z *= S.z; } // positions only: a tree keeps its size
    if (S && kind !== 'slot') { x *= S.x; w *= S.x; z *= S.z; if (kind !== 'fins') d *= S.z; if (kind === 'slab') h *= Math.sqrt(S.y); else if (!['court', 'pool', 'steps', 'fins'].includes(kind)) h *= S.y; else if (kind === 'fins') d *= S.y; }
    const SC = S ? { y: S.y, t: S.t, rec: S.rec, pw: S.pw } : {};
    const num = (key, def) => kv[key] !== undefined ? parseFloat(kv[key]) * (SC[key] || 1) : def;
    if (S && kv.fins !== undefined && k.fins > 0) kv.fins = String(k.fins);
    const base = { kind, x, z, w, d, h, y: num('y', 0), rot: num('rot', 0) * Math.PI / 180, r: num('rad', 0), kv, num };
    if (['box', 'glass', 'slab', 'post', 'cyl', 'blade', 'prism', 'ramp', 'plinth', 'hip'].includes(kind)) vols.push(base); else extras.push(base);
  }
  return { vols, extras };
}

// ---------- main ----------
// More room where the envelope is too small to live in: build once, and if the net area is under the target, build again
// with the plan scaled up (width, depth and panel widths together, so every count of the photo stays the same; heights
// grow half as much, so the proportions and the look hold). programmeFit: envelope keeps the photo's size exactly.
export function buildPlan(k, seed = 1) {
  if (k.programmeFit === 'envelope' || !k.interior || k._grown || k.programme === 'office' || (k.roomOnly && k.roomOnly !== 'none')) return buildPlanOnce(k, seed);
  const p0 = buildPlanOnce(k, seed), net = p0.audit?.programme?.net, target = k.netTarget ?? 300;
  if (!net || net >= target) return p0;
  const sP = Math.min(k.growMax ?? 1.15, Math.sqrt(target / net)), sH = Math.min(1.05, 1 + (sP - 1) / 3);   /* growth is capped at 1.15 in plan and 1.05 in storey height (was 1.35 and 1.17) */
  if (sP < 1.03) return p0;
  const p = buildPlanOnce({ ...k, width: k.width * sP, depth: k.depth * sP, panelW: k.panelW * sP, storeyH: k.storeyH * sH, _grown: sP }, seed);
  p.grow = { plan: +sP.toFixed(3), height: +sH.toFixed(3), netBefore: net }; return p;
}
function buildPlanOnce(k, seed = 1) { // a layout whose built rooms cannot all be reached is rejected and the next candidate tried
  let best = null;
  for (let t = 0, skip = []; t < 4; t++) { const plan = buildPlanTry(t ? { ...k, _skipCands: skip } : k, seed), u = plan.audit ? unreachable(plan).length : 0;
    if (!best || u < best.u) best = { plan, u }; if (!u || !plan.audit) break; skip = [...skip, plan.audit.chosen]; if (plan.audit.passed <= skip.length) break; }
  if (best.u && !k._noFoyer) { const p2 = buildPlanOnce({ ...k, _noFoyer: true }, seed), u2 = p2.audit ? unreachable(p2).length : 0; if (u2 < best.u) best = { plan: p2, u: u2 }; } // last resort: the standard hall
  if (best.u) { const p = best.plan, lost = unreachable(p), byVol = new Map(); for (const r of lost) byVol.set(r.vol, [...(byVol.get(r.vol) || []), r]);
    for (const [vid, rs] of byVol) { const v = p.volumes[vid]; if (v.y > (p.base ?? 0) + 0.6 || v.rot) continue; // a ground-level wing the house can't reach: its own garden door (a guest wing)
      const c = rs.find(r => (r.st || 0) === 0 && ['corridor', 'hall', 'landing'].includes(r.type)); if (!c) continue;
      for (const f of ['front', 'left', 'right', 'back']) { const t = v.t[f] || 0, on = f === 'back' ? Math.abs(c.z0 - (-v.d / 2 + t)) < 0.35 : f === 'front' ? Math.abs(c.z1 - (v.d / 2 - t)) < 0.35 : f === 'left' ? Math.abs(c.x0 - (-v.w / 2 + t)) < 0.35 : Math.abs(c.x1 - (v.w / 2 - t)) < 0.35;
        if (!on || !['solid', 'punched', 'frame'].includes(v.faces[f])) continue; const F = faceFrame(v, f), cc = [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2], u = (cc[0] - F.O[0]) * F.U[0] + (cc[1] - F.O[2]) * F.U[2];
        if (p.openings.some(o => o.vol === vid && o.face === f && (o.st || 0) === 0 && o.u1 > u - 0.7 && o.u0 < u + 0.7)) continue;
        addOpening(p, { vol: vid, face: f, st: 0, u0: u - 0.5, u1: u + 0.5, v0: v.floorT, v1: v.floorT + 2.3, t, depth: t * 0.5, kind: 'door', panels: 1, sill: false, door: true, garden: true });
        p.audit.notes.push(`block ${vid}: entered from the garden`); break; } }
    best.u = unreachable(p).length; }
  if (best.u) best.plan.warnings.push(`${best.u} rooms not reachable from the entrance in every layout tried`);
  return best.plan;
}
function buildPlanTry(k, seed = 1) {
  const R = stream(hash('villa', seed));
  const script = k.archetype === 'script' || !ARCH[k.archetype] ? (k.massing || ARCH.cantilever(k)) : ARCH[k.archetype](k);
  const plan = { k, seed, script, volumes: [], openings: [], walls: [], rooms: [], fixtures: [], slots: [], lamps: [], garden: [], cuts: [], holes: [], warnings: [], bounds: null };
  const { vols, extras } = parseMassing(script, k);
  const ground = (x, z) => k.slope * -z; // the ground rises toward the back
  for (const b of vols) makeVolume(plan, b, k, ground);
  bounds(plan);
  for (const v of plan.volumes) if (v.kind === 'box') for (const f of FACES) faceOpenings(plan, v, f, k, R.named('f' + v.id + f));
  for (const v of plan.volumes) if (v.kind === 'glass') glassOpenings(plan, v, k);
  if (k.multiUnit) hideCovered(plan); // windows that face into another block (an L's knuckle) are dropped
  if (k.planner === 'legacy' || (k.programme === 'office' && !k.multiUnit)) connectVolumes(plan, k); // the livable planner places its own passages
  if (k.interior) interiors(plan, k, R.named('interior'));
  if (k.interior) checkStairs(plan);
  if (plan._balconies?.length) balconies(plan, k, extras, ground); /* per-flat balconies from the floor planner */
  entrance(plan, k, { faceFrame, storeyV });; if (k.streetStores && plan.units?.length) streetStores(plan, k, extras); wingCanopies(plan); /* an L's wing door gets the canopy too */ /* bin and bike stores beside the residents' door */ // before voids and skylights: a recessed court reshapes the foyer they read
  if (k.interior && k.interiorStyle !== 'basic' && k.doubleHeight !== 'off' && !k.multiUnit) makeVoid(plan, k);
  if (k.interior && k.interiorStyle !== 'basic' && k.skylights !== 'off' && !k.multiUnit) skylights(plan, k);
  litOpenings(plan, k, R.named('lit'));
  garden(plan, k, extras, R.named('garden'), ground);
  if (k.soffitLights) soffits(plan);
  clearPlanting(plan);
  if (k.interiorStyle !== 'basic') plan.garden2 = gardenData(plan, k, styleFor(k, seed));
  if (plan.garden2) clearPots(plan, plan.garden2.placeholders);
  if (k.interior && k.interiorStyle !== 'basic') plan.paint = paintScheme(plan, k);
  return plan;
}

function makeVolume(plan, b, k, ground) {
  const kv = b.kv, ft = s => CODE[s] || s;
  const v = { id: plan.volumes.length, kind: b.kind, x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, rot: b.rot, r: b.r,
    st: Math.max(1, Math.round(b.num('st', b.kind === 'box' ? Math.max(1, Math.round(b.h / k.storeyH)) : 1))),
    int: b.num('int', b.kind === 'box' || b.kind === 'glass' ? 1 : 0) > 0, prog: kv.prog || k.programme,
    floorT: b.num('ft', Math.min(k.slabT, 0.4)), roofT: b.num('rt', k.slabT), roof: kv.roof || (b.kind === 'box' ? (k.parapetH > 0 ? 'parapet' : 'flat') : 'none'),
    mat: kv.mat || (['slab'].includes(b.kind) ? 'slab' : 'wall'), taper: b.num('taper', 0), notch: b.num('notch', 0), nw: b.num('nw', 4), nx: b.num('nx', 0),
    cut: b.num('cut', 0), T: b.num('t', k.frameT), rec: b.num('rec', k.recess), fo: b.num('fo', k.openFrac), fu: b.num('fu', 0.5), pw: b.num('pw', 0), pc0: b.num('pc0', -1), fins: b.num('fins', -1), finFrom: b.num('finsu', k.finFrom),
    rail: b.num('rail', 0) > 0, lining: kv.lin || null, gf: kv.gf || null, access: kv.acc || null, doors: b.num('doors', -1), pc: b.num('pc', -1), pe: b.num('pe', 0), pww: b.num('pww', 0), pwh: b.num('pwh', 0), pv: b.num('pv', 0), finMat: kv.finmat || null, cl: b.num('cl', 0), cov: kv.cov || null, fpf: b.num('fpf', 0), faces: {}, t: {},
    rx0: b.num('rx0', -b.w / 4), rx1: b.num('rx1', b.w / 4), rz: b.num('rz', 0), lean: b.num('lean', 0) };
  if (b.kind === 'hip') { v.int = false; v.floorT = 0; v.roofT = 0; if (!kv.mat) v.mat = 'g:zinc-standing-seam'; }
  if (b.kind === 'glass') { v.floorT = 0; v.roofT = 0; }
  // stand on the ground: base at the highest ground under the footprint plus the plinth; below it a plinth block
  // one base for the whole house: the ground at the garden edge of the first block (+ plinth); uphill the house digs in, downhill a plinth fills the gap
  plan.base ??= ground(0, b.z + b.d / 2) + k.plinth;
  const gz = [ground(0, b.z - b.d / 2), ground(0, b.z + b.d / 2)], gmin = Math.min(...gz);
  v.y = b.y + plan.base;
  if (b.y === 0 && v.y - gmin > 0.05 && !['post', 'cyl'].includes(b.kind)) plan.garden.push({ type: 'plinth', x: b.x, z: b.z, w: b.w + 0.02, d: b.d + 0.02, y0: gmin - 0.3, y1: v.y, rot: b.rot, mat: 'stone' });
  for (const f of FACES) {
    const key = { front: 'f', back: 'b', left: 'l', right: 'r' }[f];
    v.faces[f] = ft(kv[key] || (b.kind === 'box' ? { front: k.frontType, back: k.backType, left: k.sideType, right: k.sideType }[f] : 'solid'));
  }
  // wall thickness per face
  for (const f of FACES) {
    const ty = v.faces[f], across = f === 'front' || f === 'back' ? v.d : v.w;
    v.t[f] = b.kind !== 'box' ? 0 : ty === 'frame' ? Math.min(v.rec, across * 0.45) : ty === 'glass' || ty === 'open' ? 0 : ty === 'ribbon' ? Math.max(k.wallT, 0.45) : k.wallT;
  }
  if (Object.values(v.faces).includes('open')) v.int = false;
  if (v.w < 2.5 || v.d < 2.5) v.int = false;
  plan.volumes.push(v); return v;
}
function bounds(plan) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = 0;
  for (const v of plan.volumes) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = toHouse(v, [sx * v.w / 2, 0, sz * v.d / 2]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); y1 = Math.max(y1, v.y + v.h);
  }
  plan.bounds = { x0, x1, z0, z1, y1 };
}

// ---------- facade: openings on the bay grid ----------
function wallSpan(v, f) { // u range of a face's wall (side walls sit between the front and back walls)
  const F = faceFrame(v, f);
  if (f === 'right') return [v.t.front, F.len - v.t.back];
  if (f === 'left') return [v.t.back, F.len - v.t.front];
  return [0, F.len];
}
function storeyV(v, s) { const Hw = v.h - v.floorT - v.roofT; return [v.floorT + s * Hw / v.st, v.floorT + (s + 1) * Hw / v.st]; }
function addOpening(plan, o) { o.id = plan.openings.length; plan.openings.push(o); return o; }
function faceOpenings(plan, v, f, k, R) {
  const ty = v.faces[f], F = faceFrame(v, f), [ua, ub] = wallSpan(v, f), t = v.t[f], wallTop = v.h - v.roofT;
  const street = f === 'back', garden = f === 'front';
  if (ty === 'solid' || ty === 'open') {
    if (street && v.y < plan.base + 1.6 && v.doors < 0 && k.doors > 0 && v.id === plan.volumes.find(q => q.kind === 'box' && q.int)?.id && v.int) addDoor(plan, v, f, (ua + ub) / 2, t, k);
    return;
  }
  if (ty === 'glass') { // curtain wall: the whole face, one opening per storey
    for (let s = 0; s < v.st; s++) { const [a, b] = storeyV(v, s); addOpening(plan, { vol: v.id, face: f, st: s, u0: ua, u1: ub, v0: a, v1: b, t: 0, depth: 0.06, kind: 'curtain', panels: Math.max(1, Math.round((ub - ua) / (v.pw || k.panelW))), sill: false, rail: false }); }
    return;
  }
  if (ty === 'frame') {
    const len = ub - ua, fo = garden || v.fo < 1 ? v.fo : 1, hw = fo >= 0.999 ? len - 2 * v.T : len * fo;
    const c = Math.min(ub - v.T - hw / 2, Math.max(ua + v.T + hw / 2, ua + len * v.fu)), mt = Math.max(0, v.T - v.roofT), mb = Math.max(0, v.T - v.floorT);
    const o = addOpening(plan, { vol: v.id, face: f, st: 0, sts: v.st, u0: c - hw / 2, u1: c + hw / 2, v0: v.floorT + mb, v1: wallTop - mt, t, depth: Math.max(0.05, t - 0.08), kind: 'frameless', panels: Math.max(1, Math.round(hw / (v.pw || k.panelW))), sill: false, rail: v.rail && v.y > 1.5 ? k.railing : false, frame: true });
    const nf = v.fins >= 0 ? v.fins : (garden && v.id === plan.volumes.findIndex(q => q.kind === 'box') ? k.fins : 0);
    if (nf > 0) o.fins = { n: nf, from: v.finFrom, mat: v.finMat }; // finmat=metal: fins in the frame colour
    return;
  }
  for (let s = 0; s < v.st; s++) {
    const [a, b] = storeyV(v, s), H = b - a;
    if (ty === 'ribbon') {
      const rh = Math.min(k.ribbonH, H - 0.3), v0 = a + clamp(k.sill * 0.6, 0.1, H - rh - 0.1);
      addOpening(plan, { vol: v.id, face: f, st: s, u0: ua + v.T, u1: ub - v.T, v0, v1: v0 + rh, t, depth: t - 0.08, kind: 'frameless', panels: Math.max(1, Math.round((ub - ua - 2 * v.T) / (v.pw || k.panelW))), sill: false, rail: false });
    } else if (ty === 'bays') {
      const len = ub - ua, nb = Math.max(1, Math.round(len / k.bayW)), bw = len / nb, per = k.perBay;
      const ground = s === 0 && v.y < 1.6, door = ground && (street || garden) ? Math.floor(nb / 2) : -1;
      for (let i = 0; i < nb; i++) for (let j = 0; j < per; j++) {
        const ww = Math.min(bw * k.winW / per, bw / per - 0.3), cu = ua + bw * i + bw * (j + 0.5) / per;
        const french = k.windowKind === 'french' || k.windowKind === 'sliding';
        if (i === door && j === Math.floor(per / 2) && street) { addDoor(plan, v, f, cu, t, k, a); continue; }
        const sill = french && (garden || s > 0) ? 0.02 : k.sill, wh = french && (garden || s > 0) ? Math.min(H - 0.35, 2.4) : Math.min(k.winH, H - k.sill - 0.25);
        addOpening(plan, { vol: v.id, face: f, st: s, u0: cu - ww / 2, u1: cu + ww / 2, v0: a + sill, v1: a + sill + wh, t, depth: t * 0.35, kind: k.windowKind, panels: k.windowKind === 'sliding' ? 2 : 1, sill: k.sills && sill > 0.1, shutters: k.shutters && !['sliding', 'frameless'].includes(k.windowKind), lintel: k.lintels, rail: s > 0 && sill < 0.1 ? (k.railing === 'none' ? 'bars' : k.railing) : false });
      }
    } else if (ty === 'punched') {
      const len = ub - ua, n = v.pe > 0 ? Math.max(1, Math.round(len / v.pe)) : s === 0 && v.pc0 >= 0 ? v.pc0 : v.pc >= 0 ? v.pc : k.punchCount; /* pe: one window every pe metres of this face */
      const dn = s === 0 && v.y < 1.6 && (v.doors > 0 || (street && v.doors < 0 && k.doors > 0 && v.id === 0)) ? 1 : 0;
      const slots = n + dn;
      for (let i = 0; i < slots; i++) {
        const jit = (v._jit ??= {})[`${f}:${slots}:${i}`] ??= (R.f() - 0.5); // one offset per window column: storeys stay on one vertical grid
        const cu = ua + len * (i + 0.5) / slots + jit * len / slots * 0.3 * (k._vary || 0);
        if (i === Math.floor(slots / 2) && dn) { addDoor(plan, v, f, cu, t, k, a); continue; }
        const ww = Math.min(v.pww || k.punchW, len / slots - 0.4), wh = Math.min(v.pwh || k.punchH, H - 0.6), v0 = a + clamp(k.sill + 0.4, 0.3, H - wh - 0.2);
        if (ww < 0.25) continue;
        if (v.pv > 0) { const q = (v._sc ??= {})[`${f}:${s}:${i}`] ??= [R.f(), R.f()], sl = len / slots, s0 = Math.max(ua + 1.2, ua + sl * i + 0.3), s1 = Math.min(ub - 1.2, ua + sl * (i + 1) - 0.3), w2 = Math.min(ww * (1 - v.pv * 0.75 + v.pv * 1.2 * q[0]), s1 - s0), c2 = s0 + w2 / 2 + q[1] * Math.max(0, s1 - s0 - w2); if (w2 < 0.6) continue; /* each strip stays inside its own slot and 1.2 m clear of the corners */ if (q[0] < v.pv * 0.25) continue; // pv: scattered strips, each storey its own lengths and offsets, a few left out
          addOpening(plan, { vol: v.id, face: f, st: s, u0: c2 - w2 / 2, u1: c2 + w2 / 2, v0, v1: v0 + wh, t, depth: t * 0.6, kind: 'fixed', panels: 1, sill: false, shutters: false, lintel: false, rail: false }); continue; }
        addOpening(plan, { vol: v.id, face: f, st: s, u0: cu - ww / 2, u1: cu + ww / 2, v0, v1: v0 + wh, t, depth: t * 0.6, kind: k.windowKind === 'sliding' ? 'fixed' : k.windowKind, panels: 1, sill: k.sills, shutters: k.shutters, lintel: k.lintels, rail: false });
      }
    }
  }
}
function addDoor(plan, v, f, cu, t, k, a = v.floorT) {
  return addOpening(plan, { vol: v.id, face: f, st: 0, u0: cu - 0.5, u1: cu + 0.5, v0: a, v1: a + 2.3, t, depth: t * 0.5, kind: 'door', panels: 1, sill: false, door: true });
}
function glassOpenings(plan, v, k) {
  for (const f of FACES) {
    const F = faceFrame(v, f);
    addOpening(plan, { vol: v.id, face: f, st: 0, u0: 0, u1: F.len, v0: 0, v1: v.h, t: 0, depth: 0.04, kind: 'curtain', panels: Math.max(1, Math.round(F.len / (v.pw || k.panelW))), sill: false, rail: false, rounded: v.r > 0 });
  }
}

// openings whose middle, 0.3 m out from the wall, lies inside another interior block (any rotation): an L's knuckle
function hideCovered(plan) { const boxes = plan.volumes.filter(v => v.int && v.kind === 'box'); if (boxes.length < 2) return;
  const inside = (w, p) => { const c = Math.cos(w.rot), s = Math.sin(w.rot), dx = p[0] - w.x, dz = p[2] - w.z, lx = c * dx - s * dz, lz = s * dx + c * dz; return Math.abs(lx) < w.w / 2 - 0.05 && Math.abs(lz) < w.d / 2 - 0.05 && p[1] > w.y && p[1] < w.y + w.h; };
  const n0 = plan.openings.length; plan.openings = plan.openings.filter(o => { const v = plan.volumes[o.vol]; if (!v || v.kind !== 'box' || o.door) return true; const F = faceFrame(v, o.face), u = (o.u0 + o.u1) / 2, y = (o.v0 + o.v1) / 2;
    const p = toHouse(v, [F.O[0] + F.U[0] * u + F.N[0] * 0.3, y, F.O[2] + F.U[2] * u + F.N[2] * 0.3]); return !boxes.some(w => w !== v && inside(w, p)); }); plan._hidden = n0 - plan.openings.length; }
// doors between volumes that touch (same base, axis aligned): a passage through both walls
function connectVolumes(plan, k) {
  const boxes = plan.volumes.filter(v => v.kind === 'box' && v.int && v.rot === 0);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j]; if (Math.abs(a.y - b.y) > 0.3) continue;
    const ax = [a.x - a.w / 2, a.x + a.w / 2], bx = [b.x - b.w / 2, b.x + b.w / 2], az = [a.z - a.d / 2, a.z + a.d / 2], bz = [b.z - b.d / 2, b.z + b.d / 2];
    const ovz = [Math.max(az[0], bz[0]), Math.min(az[1], bz[1])], ovx = [Math.max(ax[0], bx[0]), Math.min(ax[1], bx[1])];
    let fa, fb, mid;
    if (Math.abs(ax[1] - bx[0]) < 0.08 && ovz[1] - ovz[0] > 1.6) { fa = 'right'; fb = 'left'; mid = (ovz[0] + ovz[1]) / 2; }
    else if (Math.abs(bx[1] - ax[0]) < 0.08 && ovz[1] - ovz[0] > 1.6) { fa = 'left'; fb = 'right'; mid = (ovz[0] + ovz[1]) / 2; }
    else continue;
    for (const [v, f] of [[a, fa], [b, fb]]) {
      if (v.faces[f] !== 'solid' && v.faces[f] !== 'punched') continue;
      const u = f === 'right' ? v.d / 2 - (mid - v.z) : (mid - v.z) + v.d / 2;
      addOpening(plan, { vol: v.id, face: f, st: 0, u0: u - 0.55, u1: u + 0.55, v0: v.floorT, v1: v.floorT + 2.2, t: v.t[f], depth: v.t[f] / 2, kind: 'passage', panels: 0, sill: false, door: true, passage: true });
    }
  }
}

// ---------- interiors ----------
const MINW = { living: 4.2, dining: 3, kitchen: 3, hall: 1.6, wc: 1.4, stair: 2.6, utility: 1.8, bedroom: 3, bath: 2.2, study: 2.6, open: 6, meeting: 3.2, reception: 4, core: 6, landing: 2.6, lounge: 3 };
function innerRect(v) {
  const g = 0.06, tF = v.t.front || g, tB = v.t.back || g, tL = v.t.left || g, tR = v.t.right || g;
  return { x0: -v.w / 2 + tL, x1: v.w / 2 - tR, z0: -v.d / 2 + tB, z1: v.d / 2 - tF };
}
function interiors(plan, k, R) {
  const spaces = [];
  for (const v of plan.volumes) {
    if (!v.int || !['box', 'glass'].includes(v.kind)) continue;
    const r = innerRect(v), inset = v.r > 0 ? v.r * 0.35 : 0;
    r.x0 += inset; r.x1 -= inset; r.z0 += inset; r.z1 -= inset;
    if (r.x1 - r.x0 < 2.2 || r.z1 - r.z0 < 2.2) continue;
    for (let s = 0; s < v.st; s++) {
      const [a, b] = v.kind === 'glass' ? [0, v.h] : storeyV(v, s);
      const hh = b - a - (s < v.st - 1 ? 0.25 : 0); if (hh < 2.2) continue; // a plinth or a glazed base too low to stand in has no rooms
      spaces.push({ v, s, ...r, y: a, h: hh, area: (r.x1 - r.x0) * (r.z1 - r.z0), ground: v.y + a < k.plinth + 1.2 });
    }
  }
  if (!spaces.length) return;
  if (k.roomOnly && k.roomOnly !== 'none') { const sp = spaces[0], room = { id: 0, type: k.roomOnly, vol: sp.v.id, st: sp.s, x0: sp.x0, x1: sp.x1, z0: sp.z0, z1: sp.z1, y: sp.y, h: sp.h, row: 'front', lit: true, prog: 'house' }; plan.rooms.push(room); fitRoom(plan, sp.v, sp, room, k, R); return; }
  if (k.multiUnit || spaces.some(s => ['flats', 'shops', 'tenancy'].includes(s.v.prog))) { planFloors(plan, spaces, k, R, { fitRoom, addOpening, faceFrame }); return; } // apartment blocks, offices, mixed use (lib/floors.js)
  const office = k.programme === 'office' || spaces.some(s => s.v.prog === 'office');
  if (!office && k.planner !== 'legacy' && planHouse(plan, spaces, k, R, { fitRoom, addOpening, faceFrame, facePoint })) return; // the livable planner (lib/layout.js)
  spaces.sort((p, q) => (q.ground - p.ground) || (q.area - p.area));
  const ups = spaces.filter(s => !s.ground);
  let beds = k.bedrooms;
  spaces.forEach((sp, i) => {
    let front, back = [];
    const deep = sp.z1 - sp.z0 >= 6.5, needStair = stairNeeded(sp, spaces);
    if (office) {
      front = sp.ground && i === 0 ? ['reception', 'open', 'meeting'] : ['open', 'meeting', 'open'];
      back = deep ? ['core'] : [];
      if (!deep) front.splice(1, 0, 'core');
    } else if (i === 0) {
      front = k.openPlan ? ['living', 'dining', 'kitchen'] : ['living', 'kitchen'];
      back = ['hall', 'wc', 'utility']; if (needStair) back.splice(1, 0, 'stair');
      if (!ups.length && beds > 0) { front.push('bedroom'); back.push('bath'); beds--; }
    } else {
      const fit = Math.max(1, Math.floor((sp.x1 - sp.x0) / 3.8));
      front = []; for (let b = 0; b < fit && beds > 0; b++, beds--) front.push('bedroom');
      if (!front.length) front = [sp.area > 30 ? 'lounge' : 'study'];
      back = front.includes('bedroom') ? ['bath', 'hall', 'bath'].slice(0, Math.min(3, front.length + 1)) : [];
      if (needStair || landingOver(sp, spaces)) back.splice(Math.min(1, back.length), 0, needStair ? 'stair' : 'landing');
    }
    if (!deep) { front = front.concat(back.filter(t => t !== 'utility')); back = []; }
    layoutSpace(plan, sp, front, back, k, R, office);
  });
}
// A stair must lead somewhere and every stair hole must have its stair under it: a stair with no room over its top
// becomes a hall (its steps and its hole go); a hole with no stair below it is closed.
function checkStairs(plan) {
  const H = r => { const v = plan.volumes[r.vol]; return { x0: v.x + r.x0, x1: v.x + r.x1, z0: v.z + r.z0, z1: v.z + r.z1, y0: v.y + r.y, y1: v.y + r.y + r.h }; };
  const ov = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.2 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.2;
  for (const r of plan.rooms.filter(r => r.type === 'stair')) { const hr = H(r);
    if (plan.rooms.some(o => o !== r && H(o).y0 - hr.y1 > -0.35 && H(o).y0 - hr.y1 < 1.25 && ov(H(o), hr))) continue; /* a slab between blocks may sit between the stair top and the floor above */
    r.type = 'hall'; r.steps = null; r.stairSteps = 0; plan.fixtures = plan.fixtures.filter(f => f.room !== r.id); plan.warnings.push(`stair ${r.id} led nowhere: made a hall`);
    plan.holes = plan.holes.filter(h => !(Math.abs(h.y - hr.y1 - 0.25) < 0.6 && ov(h.house, hr))); }
  plan.holes = plan.holes.filter(h => h.sky || h.void || plan.rooms.some(r => r.type === 'stair' && Math.abs(H(r).y1 + 0.25 - h.y) < 0.6 && ov(H(r), h.house)));
}
// Double height: the living room rises through the storey above, in its own block or in the block standing on it.
// Upper front rooms over it become void (no floor, no walls); rooms partly over it are trimmed back to the void behind
// a new wall. Where a back row stands upstairs, a gallery walk runs along it with a glass balustrade to the void. Where
// the upper storey is another block, the roof and floor slabs between them get a hole (plan.holes, like a stair's).
function makeVoid(plan, k) {
  const L = plan.rooms.find(r => r.type === 'living'); if (!L) return; const A = plan.volumes[L.vol]; if (A.rot || L.st !== A.st - 1 && L.st !== 0) return;
  const hx = r => { const v = plan.volumes[r.vol]; return [v.x + r.x0, v.x + r.x1, v.z + r.z0, v.z + r.z1, v.y + r.y]; };
  const [lx0, lx1, lz0, lz1, ly] = hx(L), lTop = ly + L.h;
  const over = r => { if (r === L || plan.volumes[r.vol].rot || r.type === 'stair' || r.type === 'landing') return false; const [x0, x1, z0, z1, y] = hx(r); return y > lTop - 0.1 && y < lTop + 0.9 && Math.min(x1, lx1) - Math.max(x0, lx0) > 0.3 && Math.min(z1, lz1) - Math.max(z0, lz0) > 0.3; };
  const front = plan.rooms.filter(r => over(r) && r.row === 'front'); if (!front.length) return;
  const U = front[0], B = plan.volumes[U.vol], st = U.st, same = B === A;
  const back = plan.rooms.filter(r => r.vol === U.vol && r.st === st && r.row === 'back' && Math.min(B.x + r.x1, lx1) - Math.max(B.x + r.x0, lx0) > 0.3);
  const ux0 = Math.min(...front.map(r => B.x + r.x0)), ux1 = Math.max(...front.map(r => B.x + r.x1)), uz0 = B.z + U.z0, uz1 = B.z + U.z1, gal = back.length ? 1.2 : 0;
  const X0 = Math.max(lx0, ux0), X1 = Math.min(lx1, ux1), Z0 = Math.max(lz0, uz0 + gal), Z1 = Math.min(lz1, uz1);
  if (X1 - X0 < 3 || Z1 - Z0 < 2.4 || Z1 < uz1 - 0.35) return; // the void must reach the upper rooms' front
  const bx0 = X0 - B.x, bx1 = X1 - B.x, voidIds = new Set(), sides = [];
  if (k.doubleHeight !== 'on' && front.some(r => r.x0 - B.x >= X0 - B.x - 0.15 - 1e9 && (bx0 - r.x0 < 0.15 && r.x1 - bx1 < 0.15) && ['bedroom', 'bath', 'dressing'].includes(r.type))) return; // auto: never void a bedroom or a bathroom
  const strips = [];
  for (const r of front) {
    const lw = bx0 - r.x0, rw = r.x1 - bx1;
    if (lw < 0.15 && rw < 0.15) { r.type = 'void'; voidIds.add(r.id); continue; }
    if (r.x1 <= bx0 + 0.3 || r.x0 >= bx1 - 0.3) continue;
    const left = lw >= rw, w = left ? lw : rw, edge = left ? bx0 : bx1;
    if (left) r.x1 = bx0; else r.x0 = bx1;
    if (w >= 1.8) { sides.push([edge, r]); if (r.x1 - r.x0 < 2.4 && r.type === 'bedroom') r.type = 'study'; }
    else { r.type = 'gallery'; r.edge = left ? 'right' : 'left'; strips.push(r); } // a narrow strip left over: a walk with a balustrade to the void
  }
  if (!voidIds.size) return;
  plan.slots = plan.slots.filter(sl => !strips.some(r => r.id === sl.room));
  plan.walls = plan.walls.filter(w => !(w.vol === U.vol && w.st === st && Math.abs(w.x1 - w.x0) < 1e-3 && w.x0 > bx0 - 0.65 && w.x0 < bx1 + 0.65 && w.z0 >= U.z0 - 0.05));
  let G = null;
  const strip = Z0 - B.z - U.z0; // the upper floor left between the upper rooms' back and the hole
  if (strip >= 0.6) { G = { id: plan.rooms.length, type: 'gallery', vol: U.vol, st, x0: bx0, x1: bx1, z0: U.z0, z1: Z0 - B.z, y: U.y, h: U.h, row: 'front', lit: U.lit, prog: 'house', edge: 'front' }; plan.rooms.push(G); }
  else if (strip > 0.05) plan.walls.push({ vol: U.vol, st, x0: bx0, z0: Z0 - B.z, x1: bx1, z1: Z0 - B.z, y: U.y - 0.25, h: U.h + 0.25, ra: null, rb: null, doors: [], t: 0.12 }); // too thin to walk: closed
  for (const [x, r] of sides) plan.walls.push({ vol: U.vol, st, x0: x, z0: U.z0, x1: x, z1: U.z1, y: U.y - 0.25, h: U.h + 0.25, ra: r.id, rb: G?.id, doors: gal ? [{ at: 0.6, w: 0.9 }] : [], t: 0.12 });
  const top = B.y + U.y + U.h;
  const onEdge = w => { const hz = Math.abs(w.z1 - w.z0) < 1e-3, c = hz ? w.z0 : w.x0, lo = hz ? Math.min(w.x0, w.x1) : Math.min(w.z0, w.z1), hi = hz ? Math.max(w.x0, w.x1) : Math.max(w.z0, w.z1);
    return hz ? (Math.abs(c - L.z0) < 0.1 || Math.abs(c - L.z1) < 0.1) && Math.min(hi, L.x1) - Math.max(lo, L.x0) > 0.2 : (Math.abs(c - L.x0) < 0.1 || Math.abs(c - L.x1) < 0.1) && Math.min(hi, L.z1) - Math.max(lo, L.z0) > 0.2; };
  for (const w of plan.walls) if (w.vol === L.vol && w.st === L.st && onEdge(w)) w.h = Math.max(w.h, B.y + U.y - A.y - w.y); // the living room's walls close up to the floor above
  L.lowH = L.h; L.h = top - (A.y + L.y); L.void = { x0: X0 - A.x, x1: X1 - A.x, z0: Z0 - A.z, z1: Z1 - A.z, gallery: !!G };
  if (!same) plan.holes.push({ vol: A.id, st: L.st, y: B.y + U.y - 0.05, house: { x0: X0, x1: X1, z0: Z0, z1: Z1 }, void: true });
  plan.slots = plan.slots.filter(sl => !voidIds.has(sl.room));
  plan.voids = [{ below: L.id, gallery: G?.id ?? null, house: { x0: X0, x1: X1, z0: Z0, z1: Z1, y0: ly + L.lowH, y1: B.y + U.y } }];
}
// Skylights: light wells through flat roofs over top-floor halls, stairs, landings, galleries, baths and spas (and
// bedrooms when on). A hole in the roof slab (plan.holes), a lined well inside, a glazed upstand on the roof outside.
function skylights(plan, k) {
  const pri = { hall: -1, stair: 0, landing: 0, gallery: 1, spa: 2, bath: 3, bedroom: 5, study: 4, lounge: 4 }, max = k.skylights === 'on' ? 5 : 3, out = [];
  const cand = plan.rooms.filter(r => pri[r.type] !== undefined && (k.skylights === 'on' || r.type !== 'bedroom')).sort((a, b) => pri[a.type] - pri[b.type]);
  for (const r of cand) { if (out.length >= max) break;
    const v = plan.volumes[r.vol]; if (v.rot || !['box', 'glass'].includes(v.kind) || r.st !== v.st - 1 || !['flat', 'parapet', 'none'].includes(v.roof) || v.roofT < 0.1) continue;
    const w = r.x1 - r.x0, d = r.z1 - r.z0; if (w < 1.4 || d < 1.4) continue;
    let rect; const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    if (['stair', 'landing', 'hall', 'gallery'].includes(r.type)) rect = w >= d ? [r.x0 + 0.5, cz - 0.45, r.x1 - 0.5, cz + 0.45] : [cx - 0.45, r.z0 + 0.5, cx + 0.45, r.z1 - 0.5];
    else if (r.type === 'spa') rect = [r.x0 + w * 0.2, r.z0 + d * 0.2, r.x1 - w * 0.2, r.z1 - d * 0.2];
    else { const s2 = Math.min(1.2, w - 0.8, d - 0.8) / 2; rect = [cx - s2, cz - s2, cx + s2, cz + s2]; }
    const [x0, z0, x1, z1] = rect; if (x1 - x0 < 0.5 || z1 - z0 < 0.5) continue;
    const H = { x0: v.x + x0, x1: v.x + x1, z0: v.z + z0, z1: v.z + z1 };
    if (plan.volumes.some(o => o !== v && o.y > v.y + v.h - 0.3 && o.y < v.y + v.h + 1 && Math.min(H.x1, o.x + o.w / 2) - Math.max(H.x0, o.x - o.w / 2) > 0 && Math.min(H.z1, o.z + o.d / 2) - Math.max(H.z0, o.z - o.d / 2) > 0)) continue; // something stands on the roof here
    if (plan.holes.some(h => h.y > v.y + v.h - 0.6 && h.y < v.y + v.h + 0.3 && Math.min(H.x1, h.house.x1) - Math.max(H.x0, h.house.x0) > 0 && Math.min(H.z1, h.house.z1) - Math.max(H.z0, h.house.z0) > 0)) continue;
    r.sky = { x0, z0, x1, z1 };
    plan.holes.push({ vol: v.id, st: r.st, y: v.y + v.h - 0.05, house: H, sky: true });
    out.push({ vol: v.id, room: r.id, x0, z0, x1, z1 });
  }
  plan.skylights = out;
}
function stairNeeded(sp, spaces) { return spaces.some(o => o !== sp && o.y + o.v.y > sp.y + sp.v.y + 1 && overlapXZ(sp, o) > 4); }
function landingOver(sp, spaces) { return spaces.some(o => o !== sp && o.y + o.v.y < sp.y + sp.v.y - 1 && overlapXZ(sp, o) > 4); }
function overlapXZ(a, b) { // footprint overlap in house coords (axis-aligned volumes only)
  if (a.v.rot || b.v.rot) return 0;
  const ax = [a.v.x + a.x0, a.v.x + a.x1], bx = [b.v.x + b.x0, b.v.x + b.x1], az = [a.v.z + a.z0, a.v.z + a.z1], bz = [b.v.z + b.z0, b.v.z + b.z1];
  return Math.max(0, Math.min(ax[1], bx[1]) - Math.max(ax[0], bx[0])) * Math.max(0, Math.min(az[1], bz[1]) - Math.max(az[0], bz[0]));
}
function splitRow(types, x0, x1, weightOf) {
  let list = types.slice();
  while (list.length > 1 && list.reduce((s, t) => s + MINW[t], 0) > x1 - x0) {
    const drop = ['utility', 'wc', 'study', 'lounge', 'meeting', 'dining', 'bath', 'hall'].find(t => list.includes(t)) ?? list[list.length - 1];
    list.splice(list.lastIndexOf(drop), 1);
  }
  const W = x1 - x0, mins = list.map(t => MINW[t]), wsum = list.reduce((s, t) => s + weightOf(t), 0), spare = W - mins.reduce((a, b) => a + b, 0);
  const out = []; let x = x0;
  list.forEach((t, i) => { const w = mins[i] + spare * weightOf(t) / wsum; out.push({ type: t, x0: x, x1: i === list.length - 1 ? x1 : x + w }); x += w; });
  return out;
}
function layoutSpace(plan, sp, front, back, k, R, office) {
  const v = sp.v, split = back.length ? sp.z0 + clamp((sp.z1 - sp.z0) * 0.36, 2.4, office ? 7 : 4.2) : sp.z0;
  const W = { living: 3, dining: 1.6, kitchen: 1.5, bedroom: 2, study: 1, lounge: 1.5, hall: 1, wc: 0.3, utility: 0.6, stair: 0.4, landing: 0.4, bath: 0.8, open: 4, meeting: 1, reception: 1.4, core: 0.6 };
  const openGroup = new Set(k.openPlan || office ? ['living', 'dining', 'kitchen', 'open', 'reception', 'lounge'] : []);
  const rows = [];
  const mk = (list, z0, z1, row) => splitRow(list, sp.x0, sp.x1, t => W[t]).map(r => {
    const room = { id: plan.rooms.length, type: r.type, vol: v.id, st: sp.s, x0: r.x0, x1: r.x1, z0, z1, y: sp.y, h: sp.h, row, lit: R.f() < k.windowsLit, prog: office ? 'office' : 'house' };
    plan.rooms.push(room); return room; });
  if (back.length) rows.push(mk(back, sp.z0, split, 'back'));
  rows.push(mk(front, split, sp.z1, 'front'));
  const thick = 0.12, wall = (x0, z0, x1, z1, a, b, doors) => plan.walls.push({ vol: v.id, st: sp.s, x0, z0, x1, z1, y: sp.y, h: sp.h, ra: a?.id, rb: b?.id, doors, t: thick, glass: office && (a?.type === 'meeting' || b?.type === 'meeting') });
  for (const row of rows) for (let i = 0; i < row.length - 1; i++) {
    const a = row[i], b = row[i + 1], z0 = a.z0, z1 = a.z1;
    if (openGroup.has(a.type) && openGroup.has(b.type)) continue;
    const pub = openGroup.has(a.type) || openGroup.has(b.type) || a.type === 'hall' || b.type === 'hall';
    wall(a.x1, z0, a.x1, z1, a, b, [{ at: row[0].row === 'front' ? (z1 - z0) - 1.0 : (z1 - z0) / 2, w: pub ? 1.0 : 0.9 }]);
  }
  if (rows.length === 2) { // the wall between the back strip and the front rooms, with a door per back room
    const doors = [];
    for (const b of rows[0]) {
      // open into a living or dining room where possible; into a kitchen only at the end of its wall, so its run stays whole
      const cands = rows[1].map(r => ({ r, o: Math.min(r.x1, b.x1) - Math.max(r.x0, b.x0) })).filter(c => c.o > 0.05).sort((p, q) => q.o - p.o);
      const f = cands.find(c => c.r.type !== 'kitchen' && c.o >= 1.0) || cands[0];
      if (!f) continue;
      const lo = Math.max(f.r.x0, b.x0), hi = Math.min(f.r.x1, b.x1);
      const at = (f.r.type === 'kitchen' ? (lo - f.r.x0 < f.r.x1 - hi ? lo + 0.6 : hi - 0.6) : (lo + hi) / 2) - sp.x0;
      doors.push({ at, w: b.type === 'stair' || b.type === 'landing' || b.type === 'core' ? 1.4 : b.type === 'hall' ? 1.2 : 0.9 });
    }
    wall(sp.x0, split, sp.x1, split, rows[0][0], rows[1][0], doors);
  }
  for (const row of rows) for (const room of row) fitRoom(plan, v, sp, room, k, R);
}

// fixed fixtures you build + furnishing slots
function fix(plan, room, mat, x0, y0, z0, x1, y1, z1, o = null) { plan.fixtures.push({ room: room.id, vol: room.vol, mat, b: [x0, room.y + y0, z0, x1, room.y + y1, z1], ...(o || {}) }); }
const STYLE_WORDS = { house: ['contemporary', 'minimal', 'warm neutral'], office: ['contract', 'minimal', 'durable'] };
function slot(plan, room, type, rule, pos, yaw, size, words) {
  const v = plan.volumes[room.vol], p = toHouse(v, [pos[0], room.y + (pos[1] || 0), pos[2]]);
  plan.slots.push({ id: `${type}-${plan.slots.length}`, type, room: room.id, roomType: room.type, rule, position: p.map(x => +x.toFixed(3)), yaw: +(yaw + v.rot).toFixed(4), size, words: words || STYLE_WORDS[room.prog] });
}
function fitRoom(plan, v, sp, room, k, R) {
  const w = room.x1 - room.x0, d = room.z1 - room.z0, cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2, H = room.h, P = Math.PI;
  const hasFrontWindow = room.row === 'front'; // the garden side is glazed in nearly every photo; slots face it
  const lampAt = [cx, H - 0.35, cz];
  switch (room.type) {
    case 'living': {
      const sw = Math.min(3.2, w * 0.55), sz = room.z0 + 0.55;
      slot(plan, room, 'sofa', 'sofa against the long back wall, facing the window', [cx, 0, sz], 0, { w: [sw - 0.4, sw], d: [0.9, 1.1], h: [0.7, 0.85] });
      slot(plan, room, 'coffee-table', 'coffee table centred in front of the sofa', [cx, 0, sz + 1.35], 0, { w: [1, 1.4], d: [0.6, 0.9], h: [0.3, 0.42] });
      slot(plan, room, 'rug', 'rug under the coffee table and sofa front legs', [cx, 0, sz + 1.2], 0, { w: [2.4, 3], d: [1.7, 2.2], h: [0.01, 0.02] });
      if (d > 4) { slot(plan, room, 'armchair', 'armchair facing the sofa, window side', [cx - sw * 0.35, 0, sz + 2.6], P, { w: [0.75, 0.9], d: [0.75, 0.9], h: [0.7, 0.85] }); slot(plan, room, 'armchair', 'armchair facing the sofa, window side', [cx + sw * 0.35, 0, sz + 2.6], P, { w: [0.75, 0.9], d: [0.75, 0.9], h: [0.7, 0.85] }); }
      slot(plan, room, 'floor-lamp', 'floor lamp beside the sofa end', [cx + sw / 2 + 0.35, 0, sz], 0, { w: [0.3, 0.5], d: [0.3, 0.5], h: [1.4, 1.8] });
      slot(plan, room, 'media-unit', 'low media unit on the side wall facing the sofa axis', [room.x0 + 0.25, 0, cz], P / 2, { w: [1.6, 2.4], d: [0.4, 0.5], h: [0.4, 0.6] });
      if (k.fireplace) { fix(plan, room, 'stone', room.x1 - 0.35, 0, cz - 0.9, room.x1, 1.2, cz + 0.9); fix(plan, room, 'dark', room.x1 - 0.36, 0.25, cz - 0.5, room.x1 - 0.1, 0.85, cz + 0.5); }
      lampAt[0] = cx + sw / 2 + 0.35; lampAt[1] = 1.5; lampAt[2] = sz; break; }
    case 'dining': {
      const tl = Math.min(2.6, w - 1.4), n = Math.max(2, Math.floor(tl / 0.62));
      slot(plan, room, 'dining-table', 'dining table centred, long side parallel to the window', [cx, 0, cz], 0, { w: [tl - 0.4, tl], d: [0.9, 1.05], h: [0.72, 0.76] });
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) slot(plan, room, 'dining-chair', 'chair at the dining table', [cx - tl / 2 + (i + 0.5) * tl / n, 0, cz + s * 0.75], s > 0 ? P : 0, { w: [0.45, 0.55], d: [0.5, 0.58], h: [0.78, 0.9] });
      slot(plan, room, 'pendant', 'pendant over the dining table', [cx, H - 1.0, cz], 0, { w: [0.4, 1.4], d: [0.3, 0.5], h: [0.2, 0.6] });
      lampAt[1] = H - 1.0; break; }
    case 'kitchen': {
      const run = Math.min(w - 0.3, 4.8), x0 = cx - run / 2, z0 = room.z0, isl = k.kitchenIsland !== 'none' && k.kitchenIsland !== false && d > 4.2 && w > 3.2 ? { cx, iz: z0 + 0.62 + 1.2, iw: Math.min(2.6, w - 1.6) } : null;
      kitchenRun(plan, room, x0, run, z0, H, isl);
      if (isl) for (let i = 0; i < 3; i++) slot(plan, room, 'bar-stool', 'stool at the island, facing the kitchen run', [isl.cx - isl.iw / 2 + (i + 0.5) * isl.iw / 3, 0, isl.iz + 1.3], P, { w: [0.38, 0.45], d: [0.38, 0.45], h: [0.65, 0.78] });
      lampAt[2] = z0 + 1.6; break; }
    case 'bedroom': {
      const bw = Math.min(1.8, w - 1.4);
      slot(plan, room, 'bed', 'bed with its head against the back wall, facing the window', [cx, 0, room.z0 + 1.1], 0, { w: [bw - 0.2, bw], d: [2, 2.2], h: [0.45, 1.1] });
      slot(plan, room, 'nightstand', 'nightstand left of the bed', [cx - bw / 2 - 0.3, 0, room.z0 + 0.25], 0, { w: [0.4, 0.55], d: [0.35, 0.45], h: [0.45, 0.6] });
      slot(plan, room, 'nightstand', 'nightstand right of the bed', [cx + bw / 2 + 0.3, 0, room.z0 + 0.25], 0, { w: [0.4, 0.55], d: [0.35, 0.45], h: [0.45, 0.6] });
      slot(plan, room, 'table-lamp', 'lamp on the right nightstand', [cx + bw / 2 + 0.3, 0.55, room.z0 + 0.25], 0, { w: [0.2, 0.35], d: [0.2, 0.35], h: [0.35, 0.55] });
      if (w > 3.4) wardrobe(plan, room, room.x1 - 0.62, room.z0 + 0.2, Math.min(room.z1 - 1.2, room.z0 + 2.6));
      if (hasFrontWindow) slot(plan, room, 'lounge-chair', 'reading chair by the window', [room.x0 + 0.7, 0, room.z1 - 0.9], P * 0.75, { w: [0.7, 0.85], d: [0.7, 0.85], h: [0.75, 0.95] });
      lampAt[0] = cx + bw / 2 + 0.3; lampAt[1] = 0.9; lampAt[2] = room.z0 + 0.3; break; }
    case 'study': case 'lounge': {
      fix(plan, room, 'timber', room.x0, 0, room.z0, room.x0 + Math.min(w - 0.4, 2.4), 2.2, room.z0 + 0.36);
      for (let s = 1; s < 6; s++) fix(plan, room, 'timber', room.x0 + 0.02, s * 0.4, room.z0 + 0.02, room.x0 + Math.min(w - 0.4, 2.4) - 0.02, s * 0.4 + 0.03, room.z0 + 0.36, { bevel: 0.003 });
      for (let x = room.x0 + 0.8; x < room.x0 + Math.min(w - 0.4, 2.4) - 0.1; x += 0.8) fix(plan, room, 'timber', x - 0.012, 0.02, room.z0 + 0.02, x + 0.012, 2.18, room.z0 + 0.36);
      slot(plan, room, room.type === 'study' ? 'desk' : 'sofa', room.type === 'study' ? 'desk by the window, facing it' : 'sofa facing the window', [cx, 0, room.z1 - 0.8], P, { w: [1.2, 1.8], d: [0.6, 0.9], h: [0.72, 0.8] });
      if (room.type === 'study') slot(plan, room, 'desk-chair', 'chair at the desk', [cx, 0, room.z1 - 1.4], 0, { w: [0.55, 0.65], d: [0.55, 0.65], h: [0.8, 1.1] });
      break; }
    case 'bath': case 'wc': bathroom(plan, room, room.type === 'wc' || w < 1.8 || d < 1.8); break;
    case 'stair': stair(plan, v, sp, room); lampAt[1] = H - 0.2; break;
    case 'landing': room.void = true; break;
    case 'hall': slot(plan, room, 'console', 'console table against the wall by the entrance', [cx, 0, room.z0 + 0.25], 0, { w: [0.9, 1.4], d: [0.3, 0.4], h: [0.75, 0.85] }); break;
    case 'open': { // desk clusters on a 1.6 x 3.2 grid, ceiling grid with light panels
      const nx = Math.max(1, Math.floor((w - 1.2) / 3.4)), nz = Math.max(1, Math.floor((d - 1.6) / 3.4));
      if (!(plan.k.interior && plan.k.multiUnit)) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = room.x0 + 1.0 + (i + 0.5) * (w - 2) / nx, z = room.z0 + 1.0 + (j + 0.5) * (d - 2) / nz;
        slot(plan, room, 'desk-cluster', 'four-desk cluster on the planning grid, long side to the window', [x, 0, z], 0, { w: [2.8, 3.2], d: [1.4, 1.6], h: [0.72, 1.2] }, ['contract', 'bench desk']);
        for (const sx of [-0.7, 0.7]) for (const sz of [-1, 1]) slot(plan, room, 'office-chair', 'task chair at the desk cluster', [x + sx, 0, z + sz * 1.05], sz > 0 ? P : 0, { w: [0.6, 0.7], d: [0.6, 0.7], h: [0.95, 1.15] });
      }
      ceilingGrid(plan, room); break; }
    case 'meeting': {
      const tl = Math.min(3.6, w - 1.4);
      slot(plan, room, 'meeting-table', 'meeting table centred in the room', [cx, 0, cz], 0, { w: [tl - 0.4, tl], d: [1.1, 1.3], h: [0.72, 0.76] });
      const n = Math.max(2, Math.floor(tl / 0.75)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) slot(plan, room, 'meeting-chair', 'chair at the meeting table', [cx - tl / 2 + (i + 0.5) * tl / n, 0, cz + s * 0.9], s > 0 ? P : 0, { w: [0.55, 0.65], d: [0.55, 0.65], h: [0.85, 1.0] });
      slot(plan, room, 'screen', 'wall screen on the end wall', [room.x0 + 0.1, 1.2, cz], P / 2, { w: [1.4, 2], d: [0.05, 0.1], h: [0.8, 1.2] });
      ceilingGrid(plan, room); break; }
    case 'reception': {
      fix(plan, room, 'stone', cx - 1.4, 0, room.z0 + 1.2, cx + 1.4, 1.05, room.z0 + 1.9);
      slot(plan, room, 'sofa', 'waiting sofa facing the reception desk', [cx, 0, room.z1 - 1.4], P, { w: [2, 2.6], d: [0.8, 1], h: [0.7, 0.85] }, ['lobby', 'contract']);
      slot(plan, room, 'planter', 'large plant beside the entrance', [room.x0 + 0.6, 0, room.z1 - 0.6], 0, { w: [0.6, 1], d: [0.6, 1], h: [1.4, 2.4] });
      ceilingGrid(plan, room); break; }
    case 'core': {
      const cw = Math.min(w - 0.4, 7), x0 = cx - cw / 2; // lifts + stair + wc block, solid walls
      fix(plan, room, 'plasterbox', x0, 0, room.z0 + 0.1, x0 + cw * 0.45, H, room.z1 - 0.6);
      fix(plan, room, 'metal', x0 + 0.4, 0, room.z1 - 0.62, x0 + 1.5, 2.3, room.z1 - 0.59); fix(plan, room, 'metal', x0 + 1.8, 0, room.z1 - 0.62, x0 + 2.9, 2.3, room.z1 - 0.59);
      stair(plan, v, sp, { ...room, x0: x0 + cw * 0.5, x1: x0 + cw, type: 'stair' }); break; }
  }
  if (!room.void) plan.lamps.push({ room: room.id, vol: room.vol, p: [lampAt[0], room.y + lampAt[1], lampAt[2]], power: (room.lit ? 1 : 0) * clamp(w * d / 14, 0.5, 3), area: w * d });
}
function kitchenRun(plan, room, x0, run, z0, H, isl) {
  const F = (m, a, b, c, d, e, f, o) => fix(plan, room, m, a, b, c, d, e, f, o), D = 0.6, n = Math.max(2, Math.round(run / 0.6)), mw = run / n;
  const tall = n >= 6 ? 2 : n >= 4 ? 1 : 0, sinkI = tall + Math.floor((n - tall) * 0.3), hobI = Math.min(n - 1, tall + Math.floor((n - tall) * 0.72)), xs = x0 + tall * mw;
  F('dark', xs, 0, z0, x0 + run, 0.1, z0 + D - 0.07); F('cabinet', xs, 0.1, z0, x0 + run, 0.86, z0 + D - 0.02);
  for (let i = 0; i < n; i++) { const a = x0 + i * mw, b = a + mw, m = (a + b) / 2;
    if (i < tall) { F('cabinet', a, 0, z0, b, 2.3, z0 + D - 0.02);
      if (i === 0) { F('cabinet', a + 0.002, 0.1, z0 + D - 0.02, b - 0.002, 2.29, z0 + D, { bevel: 0.003 }); F('metalInt', b - 0.06, 0.9, z0 + D, b - 0.04, 1.75, z0 + D + 0.03); }
      else { F('cabinet', a + 0.002, 0.1, z0 + D - 0.02, b - 0.002, 0.83, z0 + D, { bevel: 0.003 }); F('dark', a + 0.01, 0.85, z0 + D - 0.02, b - 0.01, 1.45, z0 + D + 0.012, { bevel: 0.004 });
        F('metalInt', a + 0.08, 1.37, z0 + D + 0.012, b - 0.08, 1.39, z0 + D + 0.042); F('cabinet', a + 0.002, 1.47, z0 + D - 0.02, b - 0.002, 2.29, z0 + D, { bevel: 0.003 }); }
      continue; }
    for (const [y0, y1] of i === hobI ? [[0.1, 0.33], [0.335, 0.58], [0.585, 0.85]] : [[0.1, 0.85]]) { F('cabinet', a + 0.002, y0, z0 + D - 0.02, b - 0.002, y1, z0 + D, { bevel: 0.003 }); F('metalInt', m - 0.16, y1 - 0.05, z0 + D, m + 0.16, y1 - 0.036, z0 + D + 0.028); }
    if (i !== hobI && H > 2.5) { F('cabinet', a, 1.5, z0, b, 2.2, z0 + 0.33); F('cabinet', a + 0.002, 1.502, z0 + 0.33, b - 0.002, 2.198, z0 + 0.35, { bevel: 0.003 }); F('lightpanel', a + 0.03, 1.494, z0 + 0.24, b - 0.03, 1.5, z0 + 0.29); }
  }
  const s0 = x0 + sinkI * mw + 0.07, s1 = s0 + Math.min(0.6, mw - 0.14), sz0 = z0 + 0.12, sz1 = z0 + 0.52, sc = (s0 + s1) / 2;
  F('worktop', xs - 0.005, 0.86, z0, x0 + run + 0.01, 0.9, z0 + D + 0.03, { hole: [s0, sz0, s1, sz1] });
  F('metalInt', s0, 0.68, sz0, s1, 0.9, sz1, { hole: [s0 + 0.012, sz0 + 0.012, s1 - 0.012, sz1 - 0.012] }); F('metalInt', s0, 0.68, sz0, s1, 0.692, sz1);
  F('metalInt', sc - 0.025, 0.9, z0 + 0.04, sc + 0.025, 1.22, z0 + 0.09, { cyl: true }); F('metalInt', sc - 0.013, 1.18, z0 + 0.06, sc + 0.013, 1.21, z0 + 0.3);
  const ha = x0 + hobI * mw; F('dark', ha + 0.03, 0.9, z0 + 0.06, ha + mw - 0.03, 0.906, z0 + 0.56, { bevel: 0.003 });
  for (const [fx, fz] of [[0.28, 0.17], [0.72, 0.17], [0.28, 0.42], [0.72, 0.42]]) F('metalInt', ha + fx * mw - 0.08, 0.906, z0 + 0.06 + fz - 0.08, ha + fx * mw + 0.08, 0.908, z0 + 0.06 + fz + 0.08, { cyl: true });
  if (H > 2.5) { F('metalInt', ha, 1.55, z0, ha + mw, 1.62, z0 + 0.5, { bevel: 0.004 }); F('metalInt', ha + mw / 2 - 0.15, 1.62, z0, ha + mw / 2 + 0.15, H - 0.01, z0 + 0.26); }
  F('trim', xs, 0.9, z0, x0 + run, 1.5, z0 + 0.012);
  if (isl) { const { cx, iz, iw } = isl, ix0 = cx - iw / 2, ix1 = cx + iw / 2, m = Math.max(2, Math.round(iw / 0.6));
    F('dark', ix0 + 0.06, 0, iz + 0.06, ix1 - 0.06, 0.1, iz + 0.84); F('cabinet', ix0, 0.1, iz, ix1, 0.88, iz + 0.9);
    for (let i = 0; i < m; i++) { const a = ix0 + i * iw / m, b = a + iw / m; F('cabinet', a + 0.002, 0.1, iz - 0.02, b - 0.002, 0.86, iz, { bevel: 0.003 }); F('metalInt', (a + b) / 2 - 0.12, 0.8, iz - 0.045, (a + b) / 2 + 0.12, 0.815, iz - 0.02); }
    F('worktop', ix0 - 0.05, 0.88, iz - 0.05, ix1 + 0.05, 0.92, iz + 1.2, { bevel: 0.003 }); F('worktop', ix0 - 0.05, 0, iz - 0.05, ix0 - 0.01, 0.88, iz + 1.2); F('worktop', ix1 + 0.01, 0, iz - 0.05, ix1 + 0.05, 0.88, iz + 1.2); }
}
function bathroom(plan, room, small) {
  const F = (m, a, b, c, d, e, f, o) => fix(plan, room, m, a, b, c, d, e, f, o), { x0, x1, z0, z1 } = room, w = x1 - x0, cx = (x0 + x1) / 2;
  F('tileInt', x0, 0.004, z0, x1, 0.012, z1);
  if (!small) {
    const bx1 = x0 + Math.min(1.7, w - 0.9);
    F('white', x0 + 0.02, 0, z0 + 0.02, bx1, 0.56, z0 + 0.78, { hole: [x0 + 0.09, z0 + 0.09, bx1 - 0.07, z0 + 0.71] }); F('white', x0 + 0.09, 0, z0 + 0.09, bx1 - 0.07, 0.16, z0 + 0.71);
    F('metalInt', x0 + 0.05, 0.56, z0 + 0.36, x0 + 0.1, 0.72, z0 + 0.43, { cyl: true }); F('metalInt', x0 + 0.06, 0.68, z0 + 0.37, x0 + 0.22, 0.71, z0 + 0.41);
    F('tileInt', x0, 0, z0, bx1 + 0.02, 1.25, z0 + 0.012);
    if (w > 2.6) { const s0 = x1 - 0.95; F('white', s0, 0, z0, x1, 0.035, z0 + 0.95, { bevel: 0.004 }); F('glass', s0 - 0.012, 0.035, z0 + 0.95, x1 - 0.12, 2.0, z0 + 0.962);
      F('tileInt', s0, 0, z0, x1, 2.1, z0 + 0.012); F('tileInt', x1 - 0.012, 0, z0, x1, 2.1, z0 + 0.95);
      F('metalInt', x1 - 0.5, 2.04, z0 + 0.27, x1 - 0.28, 2.06, z0 + 0.49, { cyl: true }); F('metalInt', x1 - 0.41, 2.05, z0 + 0.012, x1 - 0.37, 2.07, z0 + 0.38); F('metalInt', x1 - 0.48, 1.0, z0 + 0.012, x1 - 0.32, 1.1, z0 + 0.045, { bevel: 0.004 }); }
  }
  // the doorway is mid-front (z1): WC to its left, vanity to its right
  const lz = [x0 + 0.03, cx - 0.5], rz = [cx + 0.5, x1 - 0.03];
  if (lz[1] - lz[0] >= 0.5) { const wx = (lz[0] + lz[1]) / 2;
    F('tileInt', wx - 0.3, 0, z1 - 0.2, wx + 0.3, 1.1, z1, { bevel: 0.004 }); F('metalInt', wx - 0.12, 0.95, z1 - 0.212, wx + 0.12, 1.07, z1 - 0.2);
    F('white', wx - 0.18, 0.3, z1 - 0.74, wx + 0.18, 0.4, z1 - 0.2, { bevel: 0.05 }); F('white', wx - 0.19, 0.4, z1 - 0.75, wx + 0.19, 0.43, z1 - 0.22, { bevel: 0.015 }); }
  const vw = Math.min(0.6, rz[1] - rz[0]) / 2;
  if (vw >= 0.2) { const vc = (rz[0] + rz[1]) / 2, bw = Math.min(0.2, vw - 0.04);
    F('cabinet', vc - vw, 0.38, z1 - 0.46, vc + vw, 0.8, z1 - 0.01, { bevel: 0.003 });
    F('worktop', vc - vw - 0.01, 0.8, z1 - 0.48, vc + vw + 0.01, 0.83, z1 - 0.01, { hole: [vc - bw, z1 - 0.42, vc + bw, z1 - 0.1] });
    F('white', vc - bw, 0.7, z1 - 0.42, vc + bw, 0.84, z1 - 0.1, { hole: [vc - bw + 0.02, z1 - 0.4, vc + bw - 0.02, z1 - 0.12] }); F('white', vc - bw, 0.7, z1 - 0.42, vc + bw, 0.72, z1 - 0.1);
    F('metalInt', vc - 0.02, 0.83, z1 - 0.08, vc + 0.02, 1.0, z1 - 0.04, { cyl: true }); F('metalInt', vc - 0.012, 0.97, z1 - 0.18, vc + 0.012, 0.99, z1 - 0.05);
    F('mirror', vc - vw, 1.0, z1 - 0.012, vc + vw, 1.85, z1 - 0.004); F('lightpanel', vc - vw + 0.08, 1.9, z1 - 0.05, vc + vw - 0.08, 1.93, z1 - 0.01); F('tileInt', vc - vw - 0.05, 0.83, z1 - 0.01, vc + vw + 0.05, 1.0, z1); }
}
function wardrobe(plan, room, x, za, zb) {
  const F = (m, a, b, c, d, e, f, o) => fix(plan, room, m, a, b, c, d, e, f, o), n = Math.max(2, Math.round((zb - za) / 0.5)), dw = (zb - za) / n;
  F('cabinet', x, 0, za, room.x1, 2.3, zb);
  for (let i = 0; i < n; i++) { const a = za + i * dw, b = a + dw; F('cabinet', x - 0.02, 0.01, a + 0.002, x, 2.29, b - 0.002, { bevel: 0.003 }); const hz = i % 2 ? a + 0.05 : b - 0.05; F('metalInt', x - 0.045, 0.85, hz - 0.01, x - 0.02, 1.45, hz + 0.01); }
}
function ceilingGrid(plan, room) {
  const H = room.h, w = room.x1 - room.x0, d = room.z1 - room.z0;
  for (let x = room.x0 + 1.2; x < room.x1 - 0.6; x += 2.4) for (let z = room.z0 + 1.2; z < room.z1 - 0.6; z += 2.4) fix(plan, room, 'lightpanel', x - 0.3, H - 0.04, z - 0.6, x + 0.3, H - 0.02, z + 0.6);
  for (let x = room.x0 + 0.6; x < room.x1; x += 0.6) fix(plan, room, 'metal', x - 0.01, H - 0.05, room.z0, x + 0.01, H - 0.03, room.z1);
  if (w * d > 0) room.ceiling = 'grid';
}
function stair(plan, v, sp, room0) {
  // a stair room long in z runs its flight along z: plan it in swapped axes, then swap back
  const tz = (room0.z1 - room0.z0) > (room0.x1 - room0.x0) + 0.3, room = tz ? { ...room0, x0: room0.z0, x1: room0.z1, z0: room0.x0, z1: room0.x1 } : room0;
  const rise = 0.18, H = (sp.h + (sp.s < v.st - 1 ? 0.25 : v.roofT + 0.02)), n = Math.ceil(H / rise), r = H / n, go = 0.27;
  const w = room.x1 - room.x0, run = n * go, straight = run + 0.4 < w, fw = Math.min(1.1, (room.z1 - room.z0) / (straight ? 1.2 : 2.2));
  const steps = [];
  if (straight) for (let i = 0; i < n; i++) steps.push([room.x0 + 0.2 + i * go, room.z0 + 0.05, room.x0 + 0.2 + (i + 1) * go, room.z0 + 0.05 + fw, (i + 1) * r, 1]);
  else { const h = Math.ceil(n / 2);
    for (let i = 0; i < h; i++) steps.push([room.x0 + 0.1 + i * go, room.z0 + 0.05, room.x0 + 0.1 + (i + 1) * go, room.z0 + 0.05 + fw, (i + 1) * r, 1]);
    const lx = room.x0 + 0.1 + h * go; steps.push([lx, room.z0 + 0.05, lx + fw, room.z0 + 0.1 + 2 * fw, h * r, 0]);
    for (let i = 0; i < n - h; i++) steps.push([lx - (i + 1) * go, room.z0 + 0.1 + fw, lx - i * go, room.z0 + 0.1 + 2 * fw, (h + i + 1) * r, -1]); }
  if (tz) for (let i = 0; i < steps.length; i++) { const [a0, b0, a1, b1, top, dir] = steps[i]; steps[i] = [b0, a0, b1, a1, top, dir]; }
  for (const [x0, z0, x1, z1, top, dir] of steps) {
    fix(plan, room0, 'plasterbox', x0, Math.max(0, top - 0.55), z0, x1, top - 0.035, z1);
    fix(plan, room0, 'stairstep', x0 - (dir > 0 ? 0.03 : 0), top - 0.035, z0, x1 + (dir < 0 ? 0.03 : 0), top, z1, { bevel: 0.005 });
    if (dir) fix(plan, room0, 'white', dir > 0 ? x0 : x1 - 0.015, top - r, z0, dir > 0 ? x0 + 0.015 : x1, top - 0.035, z1);
  }
  for (let i = 0; i < steps.length; i += 4) { const g = steps.slice(i, i + 4); if (g[0][5] === 0) continue;
    const top0 = g[0][4], top1 = g[g.length - 1][4], zf = g[0][3] + 0.01, xa = Math.min(g[0][0], g[g.length - 1][0]), xb = Math.max(g[0][2], g[g.length - 1][2]);
    fix(plan, room0, 'glass', xa + 0.01, Math.min(top0, top1) - 0.03, zf, xb - 0.01, Math.max(top0, top1) + 0.95, zf + 0.012); }
  // the slab above gets a hole over the flight
  const xs = steps.map(s => [s[0], s[2]]).flat(), zs = steps.map(s => [s[1], s[3]]).flat();
  if (plan.k.stairType === 'curved') plan.holes.push({ vol: v.id, st: sp.s, y: v.y + room.y + H, house: { x0: v.x + room0.x0 + 0.05, x1: v.x + room0.x1 - 0.05, z0: v.z + room0.z0 + 0.05, z1: v.z + room0.z1 - 0.05 } }); // a curved stair turns through its whole room
  else plan.holes.push({ vol: v.id, st: sp.s, y: v.y + room.y + H, house: { x0: v.x + Math.min(...xs) - 0.1, x1: v.x + Math.max(...xs) + 0.1, z0: v.z + Math.min(...zs) - 0.1, z1: v.z + Math.max(...zs) + 0.1 } });
  room0.stairSteps = n; room0.steps = steps.map(st => st.map(x => +(+x).toFixed(4)));
}

// which openings light up at night: the room behind each one
function litOpenings(plan, k, R) {
  for (const o of plan.openings) {
    const v = plan.volumes[o.vol], F = faceFrame(v, o.face), c = facePoint(F, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, (o.t || 0) + 0.3);
    const room = plan.rooms.find(r => r.vol === o.vol && c[0] > r.x0 - 0.35 && c[0] < r.x1 + 0.35 && c[2] > r.z0 - 0.35 && c[2] < r.z1 + 0.35 && c[1] >= r.y - 0.3 && c[1] <= r.y + r.h + 0.6);
    o.room = room ? room.id : -1; o.lit = room ? (room.lit ? 1 : 0) : (R.f() < k.windowsLit * 0.6 ? 0.6 : 0);
  }
}

// ---------- garden and setting ----------
// bin and bike stores for a block (sized from the homes: about 1 bin bay and 1.5 bike spaces a home): slatted timber
// enclosures on a stone plinth either side of the residents' door, in the front setback, with their placeholders
function streetStores(plan, k, extras) {
  const E = plan.entrance; if (!E?.position) return; const v = plan.volumes[E.vol]; if (!v || E.face !== 'back') return;
  const homes = plan.units.filter(u => u.kind === 'flat').length || plan.units.length, zf = v.z - v.d / 2, ex = E.position[0];
  const bikeL = Math.min(14, Math.max(3, homes * 1.5 * 0.5 / 2)), binL = Math.min(10, Math.max(2.4, homes * 0.35)), d = 2.2, gap = 3.2, front = zf - 1.2 - d / 2;
  const half = v.w / 2 - 0.5, room = { [-1]: ex - gap - (v.x - half), [1]: v.x + half - (ex + gap) }, at = { [-1]: ex - gap, [1]: ex + gap };
  const put = (sx0, L, what) => { const sx = room[sx0] >= Math.min(L, 3) ? sx0 : -sx0; const x0 = at[sx], x1 = Math.max(Math.min(x0 + sx * L, v.x + half), v.x - half), w = Math.abs(x1 - x0); if (w < 1.6) return; at[sx] = x1 + sx * 0.8; room[sx] -= w + 0.8; const cx = (x0 + x1) / 2, yb = 0; /* the side with room; a second store follows the first */
    extras.push({ kind: 'wall', x: cx, z: front, w, d, h: 0.25, y: yb, rot: 0, r: 0, kv: { mat: 'g:stone-slate' }, num: (key, dd) => dd });
    for (const [zz, ww, dd] of [[front - d / 2 + 0.03, w, 0.06], [front + d / 2 - 0.03, w, 0.06]]) extras.push({ kind: 'fins', x: cx, z: zz, w, d: 1.9, h: Math.round(w / 0.11), y: 0.25, rot: 0, r: 0, kv: { mat: 'g:cedar-cladding', fd: '0.06', ft: '0.045', cap: '0' }, num: (key, q) => q });
    plan.volumes.push(Object.assign(makeSlabLike(plan, cx, front, w + 0.3, d + 0.3, 0.12, 2.15 - plan.base), { mat: "g:steel-blackened" }));
    plan.slots.push({ id: `${what}-${plan.slots.length}`, type: what, room: -1, roomType: 'street', rule: what === 'bike-store' ? 'bike stands in the store, about 1.5 spaces a home' : 'communal bins in the store, about 1 bay for 3 homes', position: [+cx.toFixed(2), 0.25, +front.toFixed(2)], yaw: 0, size: { w: [w * 0.8, w * 0.95], d: [1.6, 2.0], h: [1.0, 1.4] }, words: [what === 'bike-store' ? 'bike stands' : 'wheelie bins', 'communal'] }); };
  put(-1, bikeL, 'bike-store'); put(1, binL, 'bin-store');
}
// a turned wing's own residents' door (floors.js): a floating canopy over it, like the main entrance's
function wingCanopies(plan) { for (const o of plan.openings.filter(o => o.wing)) { const v = plan.volumes[o.vol], F = faceFrame(v, o.face), u = (o.u0 + o.u1) / 2, c = toHouse(v, [F.O[0] + F.U[0] * u + F.N[0] * 0.9, 0, F.O[2] + F.U[2] * u + F.N[2] * 0.9]), n = toHouse({ ...v, x: 0, z: 0, y: 0 }, [F.N[0], 0, F.N[2]]), alongX = Math.abs(n[2]) > 0.5;
  plan.volumes.push(Object.assign(makeSlabLike(plan, c[0], c[2], alongX ? 3.6 : 1.8, alongX ? 1.8 : 3.6, 0.14, v.y + o.v1 + 0.35 - plan.base), { mat: 'g:steel-blackened' })); } }
function makeSlabLike(plan, x, z, w, d, h, y) { const { vols } = parseMassing(`slab ${x.toFixed(2)} ${z.toFixed(2)} ${w.toFixed(2)} ${d.toFixed(2)} ${h} y=${(y).toFixed(2)}`, { archetype: 'none' }); const b = vols[0]; return { id: plan.volumes.length, kind: 'slab', x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, rot: 0, r: 0, st: 1, int: false, prog: null, floorT: 0, roofT: 0, roof: 'none', mat: 'wall', taper: 0, notch: 0, nw: 4, nx: 0, cut: 0, T: 0, rec: 0, fo: 0, fu: 0, pw: 0, pc0: -1, fins: -1, finFrom: 0, rail: false, lining: null, gf: null, access: null, doors: -1, pc: -1, pe: 0, faces: { front: 'solid', back: 'solid', left: 'solid', right: 'solid' }, t: { front: 0, back: 0, left: 0, right: 0 }, rx0: 0, rx1: 0, rz: 0, lean: 0, y: b.y + plan.base }; }
// per-flat balconies (lib/floors.js): a slab whose top is the storey floor, a glass rail on three sides; framed ones add
// side walls up to the storey above (a loggia look)
function balconies(plan, k, extras, ground) {
  for (const b of plan._balconies) { const side = b.face === 'left' || b.face === 'right', yr = b.y - plan.base, T = 0.2, skip = { front: '4', back: '0', right: '2', left: '6' }[b.face];
    const { vols } = parseMassing(`slab ${b.x} ${b.z} ${b.w} ${b.d} ${T} y=${(yr - T).toFixed(2)} mat=wall`, { archetype: 'none' }); makeVolume(plan, vols[0], k, ground);
    extras.push({ kind: 'rail', x: b.x, z: b.z, w: b.w, d: b.d, h: 1.05, y: yr, rot: 0, r: 0, kv: { loop: '1', inset: '0.06', skip }, num: (key, d) => d });
    if (b.type === 'framed') { const v = plan.volumes[b.vol], H = Math.min(3.0, v.y + v.h - plan.base - (yr - T)); for (const sx of [-1, 1]) extras.push({ kind: 'wall', x: side ? b.x : b.x + sx * (b.w / 2 + 0.1), z: side ? b.z + sx * (b.d / 2 + 0.1) : b.z, w: side ? b.w : 0.2, d: side ? 0.2 : b.d, h: H, y: yr - T, rot: 0, r: 0, kv: {}, num: (key, d) => d }); } }
}
function garden(plan, k, extras, R, ground) {
  const B = plan.bounds, fz = B.z1, g = plan.garden, top = plan.base ?? k.plinth;
  const has = t => extras.some(e => e.kind === t);
  // terrace in front of the house on the plinth: grown from the house and the pool by lib/veranda.js, which also lays out the poolside furniture, the beds and the steps
  const V = k.veranda !== false && k.terraceD > 0 ? growVeranda({ plan, k, R: R.named('veranda'), extras, fz, top }) : null; if (V) plan.veranda = V;
  const T = V ? V.terrace : { x0: B.x0 - 0.6, x1: B.x1 + 0.6, z0: fz - 0.02, z1: fz + k.terraceD }, terraceDEff = T.z1 - fz;
  if (k.terraceD > 0) g.push({ type: 'terrace', ...T, y: top, mat: 'paving', ...(V ? { border: V.border, baseKey: V.matKey, vmat: V.mat } : {}) });
  if (k.pool !== 'none' && !has('pool')) extras.push({ kind: 'pool', x: k.poolX, z: V?.auto ? V.pool.z : fz + k.poolZ, w: k.poolW, d: k.poolD, h: 1.4, y: 0, rot: 0, kv: { shape: k.pool }, num: (key, d) => d, auto: true });
  const isMain = (e) => !!V && (e.auto ? V.auto : e === V.mainExtra);
  for (const e of extras) {
    const shape = e.kv.shape || 'rect', y = isMain(e) ? top : e.auto ? (Math.abs(e.z - fz) < k.terraceD + e.d / 2 ? top : 0) : e.y + (e.kv.abs === '1' ? 0 : (e.y > 0.01 ? plan.base : 0));
    if (e.kind === 'pool') {
      g.push({ type: 'pool', shape, x: e.x, z: e.z, w: e.w, d: e.d, y, depth: e.h, r: shape === 'rounded' ? Math.min(1.5, e.d / 3) : parseFloat(e.kv.rad || 0), edge: e.kv.edge || (shape === 'infinity' ? 'front' : 'none'), lit: k.poolLight });
      if (y < 0.5) plan.cuts.push({ shape: shape === 'rounded' ? 'rounded' : 'rect', x: e.x, z: e.z, w: e.w + 0.6, d: e.d + 0.6, depth: e.h + 0.3, r: shape === 'rounded' ? Math.min(1.5, e.d / 3) : 0, why: 'pool' });
      const nl = isMain(e) ? 0 : e.auto ? k.loungers : parseFloat(e.kv.loungers || 0), side = e.z > fz ? -1 : 1;
      for (let i = 0; i < nl; i++) plan.slots.push({ id: `lounger-${plan.slots.length}`, type: 'lounger', room: -1, roomType: 'terrace', rule: 'sun lounger along the pool, foot to the water', position: [+(e.x - (nl - 1) * 0.6 + i * 1.2).toFixed(2), y, +(e.z + side * (e.d / 2 + 1.3)).toFixed(2)], yaw: side > 0 ? Math.PI : 0, size: { w: [0.65, 0.8], d: [1.9, 2.1], h: [0.3, 0.45] }, words: ['outdoor', 'minimal', 'white'] });
    } else if (e.kind === 'steps') {
      g.push({ type: 'steps', x: e.x, z: e.z, w: e.w, d: e.d, y: e.y, rise: e.h, n: Math.max(1, Math.round(e.num('n', e.h / 0.17))), dir: e.kv.dir || 'front', lit: e.kv.lit === '1', mat: e.kv.mat || 'stone' });
    } else if (e.kind === 'court') {
      g.push({ type: 'court', x: e.x, z: e.z, w: e.w, d: e.d, depth: e.h, pool: e.kv.pool === '1' });
      plan.cuts.push({ shape: 'rect', x: e.x, z: e.z, w: e.w, d: e.d, depth: e.h, r: 0, why: 'sunken court' });
      if (e.kv.pool === '1') g.push({ type: 'pool', shape: 'rect', x: e.x + e.w * 0.18, z: e.z, w: e.w * 0.55, d: e.d * 0.6, y: -e.h, depth: 1.2, r: 0, edge: 'none', lit: k.poolLight });
      plan.slots.push({ id: `outdoor-sofa-${plan.slots.length}`, type: e.kv.pool === '1' ? 'outdoor-sofa' : 'lounger', room: -1, roomType: 'court', rule: 'seating group in the sunken court', position: [e.x - e.w * 0.25, -e.h, e.z], yaw: 0, size: { w: [2, 3], d: [0.8, 2], h: [0.3, 0.8] }, words: ['outdoor', 'white'] });
    } else if (e.kind === 'fins') {
      g.push({ type: 'fins', x: e.x, z: e.z, w: e.w, h: e.d, n: Math.round(e.h), y: e.y, rot: e.rot, mat: e.kv.mat || null, depth: +(e.kv.fd || 0.4), thick: +(e.kv.ft || 0.14), cap: e.kv.cap !== '0', dir: e.kv.dir || 'v' }); // dir=h: horizontal louvres stacked up the height
    } else if (['roller', 'portholes', 'arcwall', 'arcade', 'pleats'].includes(e.kind)) { // set-4 façade parts: x z w height count (lib/build.js draws them)
      g.push({ type: e.kind, x: e.x, z: e.z, w: e.w, h: e.d, n: Math.max(1, Math.round(e.h)), y: e.y + plan.base, rot: e.rot, mat: e.kv.mat || null, depth: +(e.kv.fd || 0.4), rows: +(e.kv.rows || 1), r: +(e.kv.r || 0), sag: +(e.kv.sag || 0), t: +(e.kv.t || 0.3), spring: +(e.kv.spring || 0.6), flip: e.kv.flip === '1' });
    } else if (e.kind === 'rail') {
      if (e.kv.loop === '1') g.push({ type: 'rail', loop: true, x: e.x, z: e.z, w: e.w, d: e.d, h: e.h || 1.05, y: e.y + plan.base, rad: e.r, inset: +(e.kv.inset || 0.1), skip: (e.kv.skip || '').split(',').filter(Boolean).map(Number) });
      else g.push({ type: 'rail', x: e.x, z: e.z, w: e.w, h: e.d || 1.05, y: e.y + plan.base, rot: e.rot });
    } else if (e.kind === 'wall') {
      // a wall stands on the house's base like the blocks do; under a block it is that block's base (it stops at the block's
      // underside) and it runs down to the ground below it
      let top = e.y + plan.base + e.h; const over = plan.volumes.filter(v => v.y > e.y + plan.base + 0.1 && Math.abs(v.x - e.x) < (v.w + e.w) / 2 - 0.05 && Math.abs(v.z - e.z) < (v.d + e.d) / 2 - 0.05);
      if (over.length) top = Math.min(top, ...over.map(v => v.y));
      const y0 = Math.min(e.y + plan.base, ground(e.x, e.z + e.d / 2), ground(e.x, e.z - e.d / 2)) - (e.y === 0 ? 0.3 : 0);
      g.push({ type: 'wall', x: e.x, z: e.z, w: e.w, d: e.d, h: top - y0, y: y0, rot: e.rot, mat: e.kv.mat || 'wall' });
    } else if (e.kind === 'slot') {
      plan.slots.push({ id: `${e.kv.type || 'tree'}-${plan.slots.length}`, type: e.kv.type || 'tree', room: -1, roomType: 'garden', rule: e.kv.rule || 'placed by the preset', position: [e.x, e.y, e.z], yaw: e.rot, size: { w: [e.w * 0.8, e.w], d: [e.d * 0.8, e.d], h: [e.h * 0.8, e.h] }, words: (e.kv.words || 'garden').split(',') });
    }
  }
  // steps down from the plinth/terrace if raised
  if (V) { const r2 = (v) => +v.toFixed(2); /* the veranda's own: furniture, steps, beds */
    for (const s of V.slots) { const gardenRoom = s.type === 'side-table'; plan.slots.push({ id: `${s.type}-${plan.slots.length}`, type: s.type, room: gardenRoom ? null : -1, roomType: gardenRoom ? 'garden' : 'terrace', rule: 'veranda layout: on the terrace, aligned to the pool edge, clear of the house and of each other', position: s.position, yaw: s.yaw, size: s.size, words: s.words, group: s.pair || 'veranda' }); }
    if (V.steps) g.push({ type: 'steps', ...V.steps });
    for (const b of V.bedRects) { g.push({ type: 'vbed', ...b, y: top, h: 0.3 }); plan.slots.push({ id: `bed-area-${plan.slots.length}`, type: 'bed-area', room: -1, roomType: 'terrace', rule: 'planting bed along the terrace edge', position: [r2((b.x0 + b.x1) / 2), r2(top + 0.3), r2((b.z0 + b.z1) / 2)], yaw: 0, size: { w: [b.x1 - b.x0 - 0.2, b.x1 - b.x0 - 0.2], d: [b.z1 - b.z0 - 0.2, b.z1 - b.z0 - 0.2], h: [0.4, 0.9] }, words: ['lavender', 'grasses', 'low flowering'], group: 'veranda' }); }
  }
  else if (top > 0.22 && k.terraceD > 0 && !has('steps')) g.push({ type: 'steps', x: (B.x0 + B.x1) / 2, z: fz + k.terraceD + Math.ceil(top / 0.17) * 0.18, w: 3, d: Math.ceil(top / 0.17) * 0.36, y: 0, rise: top, n: Math.ceil(top / 0.17), dir: 'front', mat: 'paving' });
  // plot boundary, gate, driveway, pergola
  const pw = Math.max(k.plotW, Math.max(B.x1 - B.x0, T.x1 - T.x0 - 1.2) + 4), pd = Math.max(k.plotD, B.z1 - B.z0 + terraceDEff + 4), pz = (B.z0 + B.z1) / 2 + (k.plotD > B.z1 - B.z0 + 8 ? terraceDEff * 0.6 : 0);
  plan.plot = { x0: -pw / 2, x1: pw / 2, z0: pz - pd / 2, z1: pz + pd / 2 };
  const P = plan.plot, gw = 4, dx = B.x0 + (B.x1 - B.x0) * 0.25, EP = entrancePath(plan, k, P, k.driveway ? { x: dx, w: 3.2 } : null);
  const gx = k.driveway || !EP ? dx : EP.gateX; // the gate where the entrance path meets the street
  if (k.boundary !== 'none') {
    const runs = [[P.x0, P.z0, P.x0, P.z1], [P.x0, P.z1, P.x1, P.z1], [P.x1, P.z1, P.x1, P.z0], [P.x1, P.z0, gx + gw / 2, P.z0], [gx - gw / 2, P.z0, P.x0, P.z0]];
    for (const [ax, az, bx, bz] of runs) {
      if (k.boundary === 'hedge') plan.slots.push({ id: `hedge-${plan.slots.length}`, type: 'hedge', room: -1, roomType: 'boundary', rule: 'clipped hedge along the plot boundary', position: [(ax + bx) / 2, 0, (az + bz) / 2], yaw: Math.atan2(bz - az, bx - ax), size: { w: [Math.hypot(bx - ax, bz - az), Math.hypot(bx - ax, bz - az)], d: [0.6, 1.0], h: [k.boundaryH * 0.9, k.boundaryH] }, words: ['hedge', 'clipped', 'evergreen'] });
      else g.push({ type: k.boundary === 'wall' ? 'bwall' : 'fence', a: [ax, az], b: [bx, bz], h: k.boundaryH, ground: true });
    }
    if (k.gate) g.push({ type: 'gate', x: gx, z: P.z0, w: gw, h: Math.min(2, k.boundaryH + 0.2) });
  }
  if (k.driveway) g.push({ type: 'path', x0: gx - 1.6, x1: gx + 1.6, z0: P.z0, z1: B.z0, y: 0.02, mat: 'paving' });
  if (EP) { for (const r of EP.rects) g.push({ type: 'path', ...r, y: 0.02, mat: 'paving', entrance: true }); plan.entrance.path = EP.rects; }
  else if (!k.driveway) g.push({ type: 'path', x0: gx - 0.7, x1: gx + 0.7, z0: P.z0, z1: B.z0, y: 0.02, mat: 'paving' });
  if (k.driveway) plan.slots.push({ id: `vehicle-${plan.slots.length}`, type: 'vehicle', room: -1, roomType: 'driveway', rule: 'car parked on the driveway, nose to the house', position: plan.entrance?.motor ? [plan.entrance.motor.car[0], 0.03, plan.entrance.motor.car[1]] : [gx, 0, (P.z0 + B.z0) / 2], yaw: 0, size: { w: [1.8, 2.0], d: [4.3, 4.9], h: [1.25, 1.5] }, words: ['car', 'sports car', 'grey'] });
  if (k.pergola && k.terraceD > 2) g.push({ type: 'pergola', x0: B.x0, x1: B.x0 + Math.min(6, (B.x1 - B.x0) / 2), z0: fz, z1: fz + Math.min(k.terraceD, 4), y: top, h: 2.6 });
  // planting slots: trees around the garden away from house/pool/terrace, hedges along the terrace sides
  const busy = [[B.x0 - 2, B.z0 - 2, B.x1 + 2, fz + k.terraceD + 1]]; if (V) busy.push([T.x0 - 2.5, T.z0 - 2, T.x1 + 2.5, T.z1 + 3.5]);
  for (const e of g) if (e.type === 'pool' || e.type === 'court') busy.push([e.x - e.w / 2 - 2, e.z - e.d / 2 - 2, e.x + e.w / 2 + 2, e.z + e.d / 2 + 2]);
  busy.push([gx - 2.5, P.z0, gx + 2.5, B.z0]);
  for (const r of EP?.rects || []) busy.push([r.x0 - 2, r.z0 - 2, r.x1 + 2, r.z1 + 2]);
  if (plan.entrance) { const [ex, , ez] = plan.entrance.position; busy.push([ex - 3, ez - 3, ex + 3, ez + 3]); }
  // the first two trees frame the house: at opposite corners, one on the garden side and one on the street side
  const frame = [[B.x0 - 3.2, B.z1 + 1.5], [B.x1 + 3.2, B.z0 - 1.5]];
  for (let i = 0, tries = 0; i < k.trees && tries < 400; tries++) {
    const fr = i < 2 && tries < 2 + i * 3 ? frame[i] : null, x = fr ? clamp(fr[0] + R.range(-0.8, 0.8), P.x0 + 2, P.x1 - 2) : R.range(P.x0 + 2, P.x1 - 2), z = fr ? clamp(fr[1] + R.range(-0.8, 0.8), P.z0 + 2, P.z1 - 2) : R.range(P.z0 + 2, P.z1 - 2);
    if (busy.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3])) continue;
    busy.push([x - 3, z - 3, x + 3, z + 3]); i++;
    const h = R.range(6, 14);
    plan.slots.push({ id: `tree-${plan.slots.length}`, type: 'tree', room: -1, roomType: 'garden', rule: 'garden tree, clear of the house and pool', position: [+x.toFixed(2), +ground(x, z).toFixed(2), +z.toFixed(2)], yaw: R.range(0, 6.28), size: { w: [h * 0.4, h * 0.6], d: [h * 0.4, h * 0.6], h: [h * 0.9, h] }, words: ['tree', 'broadleaf', 'olive or pine'] });
  }
  if (k.hedges && k.terraceD > 0 && !(V && V.beds)) for (const sx of [-1, 1]) plan.slots.push({ id: `shrubs-${plan.slots.length}`, type: 'shrub-row', room: -1, roomType: 'terrace', rule: 'row of clipped shrubs along the terrace side', position: [+(sx < 0 ? T.x0 - 0.8 : T.x1 + 0.8).toFixed(2), 0, +(fz + terraceDEff / 2).toFixed(2)], yaw: Math.PI / 2, size: { w: [terraceDEff, terraceDEff], d: [0.8, 1.2], h: [0.6, 1.0] }, words: ['box', 'clipped', 'low hedge'] });
  plan.slots.push({ id: `lawn-${plan.slots.length}`, type: 'lawn', room: -1, roomType: 'garden', rule: 'lawn over the open plot', position: [0, 0, (P.z0 + P.z1) / 2], yaw: 0, size: { w: [pw, pw], d: [pd, pd], h: [0, 0.05] }, words: ['lawn', 'grass'] });
  if (k.terraceD > 3 && !V) plan.slots.push({ id: `outdoor-dining-${plan.slots.length}`, type: 'outdoor-dining', room: -1, roomType: 'terrace', rule: 'outdoor dining table on the terrace near the kitchen', position: [+(B.x1 - 3).toFixed(2), top, +(fz + 2).toFixed(2)], yaw: 0, size: { w: [2, 2.6], d: [0.9, 1.1], h: [0.72, 0.76] }, words: ['outdoor', 'teak', 'minimal'] });
}
function soffits(plan) { // light strips along the head of every frame opening and under slab edges
  for (const o of plan.openings) if (o.frame) o.soffit = true;
  for (const v of plan.volumes) if (v.kind === 'slab' && v.y > 1) v.soffit = true;
}

export const ARCHETYPES = Object.keys(ARCH);
export function scriptFor(k) { return ARCH[k.archetype] ? ARCH[k.archetype](k) : k.massing; }
