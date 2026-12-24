// Interior v2 orchestrator: style -> every room fitted -> door leaves as movables -> cells with portals and probe points.
// Also the light presets as data (Morning, Golden hour, Evening, Night: switch groups and levels, the sun and sky meant).
import { House, Room } from './kit.js';
import { buildRoom } from './rooms.js';
import { styleFor } from './style.js';
import { stream, hash } from '../lib/rng.js';
import { toHouse, faceFrame, facePoint } from '../lib/plan.js';
import { doorSwingTester, proofBox } from './proofs.js';

export const LIGHT_PRESETS = {
  morning: { label: 'Morning', sun: { azimuth: 95, elevation: 14, kelvin: 5000 }, sky: 'clear morning', night: 0, groups: { '*.task': 0.5, '*.mirror': 0.6, '*.accent': 0.2 } },
  'golden-hour': { label: 'Golden hour', sun: { azimuth: 255, elevation: 6, kelvin: 3300 }, sky: 'golden hour', night: 0.25, groups: { '*.ambient': 0.2, '*.accent': 0.6, '*.cove': 0.5, '*.lamps': 0.6, '*.fire': 1, 'garden.*': 0.3, 'entrance.*': 0.5 } },
  evening: { label: 'Evening (lamps on)', sun: { azimuth: 275, elevation: -5, kelvin: 2500 }, sky: 'blue hour', night: 0.85, groups: { '*.ambient': 0.7, '*.accent': 1, '*.cove': 1, '*.task': 0.6, '*.lamps': 1, '*.fire': 1, '*.reading': 0.6, '*.mirror': 0.8, '*.stars': 0.5, 'garden.*': 1, 'entrance.*': 1 } },
  night: { label: 'Night (only lamps and integrated light)', sun: null, sky: 'night', night: 1, groups: { '*.ambient': 0.3, '*.accent': 0.8, '*.cove': 0.6, '*.lamps': 0.9, '*.fire': 1, '*.reading': 1, '*.mirror': 0.4, '*.stars': 1, 'garden.*': 0.7, 'entrance.*': 1 } },
};
export function groupLevel(preset, group) {
  const P = LIGHT_PRESETS[preset]; if (!P || !group) return 1; let lv = 0;
  for (const [pat, v] of Object.entries(P.groups)) { const [a, b] = pat.split('.'), [g0, g1] = [group.split('.')[0], group.split('.').pop()]; if ((a === '*' || a === g0) && (b === '*' || b === g1)) lv = Math.max(lv, v); }
  return lv;
}
// one room per step, so a walk-in can spread the build over frames (buildInteriorSteps), or all at once (buildInteriorData)
export function* buildInteriorSteps(plan, k, seed, lampOf) {
  const H = new House(plan, k, styleFor(k, seed), stream(hash('interior2', seed)), lampOf);
  for (const room of plan.rooms) { if (room.type === 'void' || room._out || room._shell) continue; /* _out: a floor outside the camera's band, _shell: the floors next to it, walls only */ buildRoom(H, room); yield room.type; while (H.later?.length) { H.later.shift()(); yield 'desks'; } } // a big room's repeated furniture in pieces
  yield* doorLeaves(H); yield 'doors'; yield* cells(H); // door leaves in slices too: a tower has hundreds
  return H;
}
export function buildInteriorData(plan, k, seed, lampOf) { const it = buildInteriorSteps(plan, k, seed, lampOf); let r; while (!(r = it.next()).done); return r.value; }
const MOULD = [[0, 0], [0.005, 0.002], [0.009, 0.007], [0.009, 0.013], [0.006, 0.018], [0, 0.022]];
const ARCH = [[0, 0], [0.013, 0], [0.017, 0.006], [0.02, 0.028], [0.017, 0.05], [0.011, 0.062], [0, 0.07]];
// a leaf in every partition doorway, hinged at one side, opening into room A
function* doorLeaves(H) {
  const plan = H.plan, test = doorSwingTester(H); H.doorNotes = []; let nW = 0;
  for (const w of plan.walls) { if (w.doors.length && ++nW % 3 === 0) yield 'doors';
    if (w.glass) continue; const v = plan.volumes[w.vol], alongX = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0), ra = plan.rooms[w.ra];
    for (const [i, d] of w.doors.entries()) {
      if (d.w > 1.05) continue;
      const c0 = (alongX ? w.x0 : w.z0) + d.at - d.w / 2 + 0.015, c1 = c0 + d.w - 0.03, fixed = alongX ? w.z0 : w.x0, y0 = w.y + 0.008, y1 = w.y + 2.135, t = 0.042;
      const mat = H.style.name === 'minimal' ? 'lacquer-matte' : H.style.joinery;
      const lux = H.style.name !== 'minimal', rb = plan.rooms[w.rb];
      // hang the leaf where its swing is clear: room A or room B, hinged at either end (the proof's own swing box)
      const sideOf = r => r && ((alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2) > fixed) ? 1 : -1, k = Math.min(1.2, d.w) * 0.85;
      const swing = (r, hinge, dir) => { const sg = sideOf(r), a0 = hinge, a1 = hinge + dir * k, b0 = fixed, b1 = fixed + sg * k, P = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => toHouse(v, alongX ? [a, 0, b] : [b, 0, a]));
        return proofBox(Math.min(...P.map(q => q[0])), v.y + y0 + 0.05, Math.min(...P.map(q => q[2])), Math.max(...P.map(q => q[0])), v.y + y1 - 0.05, Math.max(...P.map(q => q[2]))); };
      const opts = [[ra, c0, 1], [ra, c1, -1], [rb, c0, 1], [rb, c1, -1]].filter(o => o[0]).map(([r, hinge, dir]) => ({ r, hinge, dir, bl: test(r.rid || 'hall', swing(r, hinge, dir)) }));
      let pick = opts.find(o => !o.bl.length);
      if (!pick) for (const o of opts) { const rr = o.r, rv = plan.volumes[rr.vol], P = [[rr.x0, rr.z0], [rr.x1, rr.z1]].map(([a, b]) => toHouse(rv, [a, 0, b])), room = { x0: Math.min(P[0][0], P[1][0]), x1: Math.max(P[0][0], P[1][0]), z0: Math.min(P[0][2], P[1][2]), z1: Math.max(P[0][2], P[1][2]) };
        if (test.clear(rr.rid || 'hall', swing(rr, o.hinge, o.dir), room)) { o.bl = []; pick = o; break; } } // no clear hanging: move the loose furniture out of the way
      pick ??= opts.sort((a, b) => a.bl.length - b.bl.length)[0]; if (pick.bl.length) H.doorNotes.push(`${pick.r.rid}: door ${w.ra}-${w.rb} has no clear swing (${pick.bl.slice(0, 2).join(', ')})`);
      const hs = sideOf(pick.r), atC1 = pick.hinge === c1;
      const R = new Room(H, pick.r, pick.r.rid || 'hall');
      R.movable('door', `door.${w.ra}-${w.rb}.${i}`, { front: mat, handle: H.style.metal, box: mat }, B => {
        const bx = (a0, a1, yy0, yy1, b0, b1, key, bv) => alongX ? B.sbox(key, a0, yy0, b0, a1, yy1, b1, bv) : B.sbox(key, b0, yy0, a0, b1, yy1, a1, bv);
        bx(c0, c1, y0, y1, fixed - t / 2, fixed + t / 2, 'front', 0.003);
        const hy = w.y + 1.02, hu = atC1 ? c0 + 0.07 : c1 - 0.07; for (const s of [-1, 1]) { const z = fixed + s * (t / 2 + 0.045); B.tube('handle', alongX ? [[hu, hy, fixed + s * t / 2], [hu, hy, z], [hu - 0.13, hy, z]] : [[fixed + s * t / 2, hy, hu], [z, hy, hu], [z, hy, hu - 0.13]], 0.009, 10, null, true); }
        const P3 = (a, y, sg, dd = 0) => alongX ? [a, y, fixed + sg * (t / 2 + dd)] : [fixed + sg * (t / 2 + dd), y, a], Ua = alongX ? [1, 0, 0] : [0, 0, 1], Nn = sg => alongX ? [0, 0, sg] : [sg, 0, 0];
        for (const sg of [-1, 1]) B.tube('handle', [P3(hu, hy, sg), P3(hu, hy, sg, 0.009)], 0.026, 18, null, true); // roses
        if (lux) { // applied bolection mouldings, two fields a face; butt hinges where the leaf swings
          for (const sg of [-1, 1]) for (const [ya, yb] of [[y0 + 0.16, y0 + 0.96], [y0 + 1.12, y1 - 0.16]]) { const xa = c0 + 0.13, xb = c1 - 0.13;
            for (const [A, Bp, Y] of [[[xa, ya], [xb, ya], [0, 1, 0]], [[xa, yb], [xb, yb], [0, -1, 0]], [[xa, ya], [xa, yb], Ua], [[xb, ya], [xb, yb], Ua.map(x => -x)]]) B.sweep('front', P3(A[0], A[1], sg), P3(Bp[0], Bp[1], sg), Nn(sg), Y, MOULD, null); }
          for (const yy of [y0 + 0.22, y0 + 1.06, y1 - 0.24]) { const p = P3(atC1 ? c1 - 0.004 : c0 + 0.004, yy, hs, 0.004); B.cyl('handle', p[0], p[2], 0.0075, yy, yy + 0.1, 14, null); } }
      }, { pivot: alongX ? [pick.hinge, y0, fixed] : [fixed, y0, pick.hinge], axis: [0, 1, 0], travel: Math.PI / 2 * ((hs > 0) === alongX ? -1 : 1) * (atC1 ? -1 : 1) });
      // the frame: profiled architraves on both faces (luxury) or a flush lining with a shadow gap (minimal)
      { const wt = (w.t || 0.12) / 2, xl = c0 - 0.015, xr = c1 + 0.015, yt = w.y + 2.15, Pw = (a, y, sg) => alongX ? [a, y, fixed + sg * wt] : [fixed + sg * wt, y, a], Ua = alongX ? [1, 0, 0] : [0, 0, 1], Nn = sg => alongX ? [0, 0, sg] : [sg, 0, 0];
        const fr = R.p(`door.${w.ra}-${w.rb}.${i}.frame`, lux ? 'paint-matte' : 'dark');
        for (const sg of [-1, 1]) {
          if (lux) { fr.sweep('p', Pw(xl, w.y, sg), Pw(xl, yt + 0.07, sg), Nn(sg), Ua.map(x => -x), ARCH, null); fr.sweep('p', Pw(xr, w.y, sg), Pw(xr, yt + 0.07, sg), Nn(sg), Ua, ARCH, null); fr.sweep('p', Pw(xl - 0.07, yt, sg), Pw(xr + 0.07, yt, sg), Nn(sg), [0, 1, 0], ARCH, null); }
          else { const q = (a0, y0b, a1, y1b) => { const p0 = Pw(a0, y0b, sg), p1 = Pw(a1, y1b, sg); const n = Nn(sg); fr.box('p', Math.min(p0[0], p1[0]) - (alongX ? 0 : 0.0015), y0b, Math.min(p0[2], p1[2]) - (alongX ? 0.0015 : 0), Math.max(p0[0], p1[0]) + (alongX ? 0 : 0.0015), y1b, Math.max(p0[2], p1[2]) + (alongX ? 0.0015 : 0)); };
            q(xl - 0.012, w.y, xl - 0.004, yt + 0.008); q(xr + 0.004, w.y, xr + 0.012, yt + 0.008); q(xl - 0.012, yt + 0.004, xr + 0.012, yt + 0.012); } } }
    }
  }
}
// rooms as cells: their volume, portals to neighbours and outside, three probe points
function* cells(H) {
  const plan = H.plan, r3 = x => +x.toFixed(3); let nc = 0;
  for (const room of plan.rooms) { if (++nc % 16 === 0) yield 'cells';
    if (!room.rid) continue; const v = plan.volumes[room.vol], c = [(room.x0 + room.x1) / 2, room.y + room.h / 2, (room.z0 + room.z1) / 2];
    const corners = [[room.x0, room.y, room.z0], [room.x1, room.y + room.h, room.z1]].map(p => toHouse(v, p)), min = [0, 1, 2].map(i => Math.min(corners[0][i], corners[1][i])), max = [0, 1, 2].map(i => Math.max(corners[0][i], corners[1][i]));
    const portals = [];
    for (const w of plan.walls.filter(w => w.ra === room.id || w.rb === room.id)) for (const d of w.doors) { const other = plan.rooms[w.ra === room.id ? w.rb : w.ra], alongX = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0);
      const ah = d.w > 1.05 && (plan.k.arches === 'on' || (plan.k.arches !== 'off' && plan.k.interiorStyle === 'minimal')) && w.h - 0.16 - d.w / 2 >= 1.7 ? w.h - 0.1 : 2.15, ah2 = d.tall ? w.h - 0.02 : ah, pc0 = 0, pc = alongX ? [w.x0 + d.at, w.y + ah / 2, w.z0] : [w.x0, w.y + ah / 2, w.z0 + d.at]; portals.push({ to: other?.rid || null, kind: d.tall ? 'framed opening' : d.w > 1.05 ? (ah > 2.15 ? 'arch' : 'opening') : 'door', centre: toHouse(v, d.tall ? (alongX ? [w.x0 + d.at, w.y + ah2 / 2, w.z0] : [w.x0, w.y + ah2 / 2, w.z0 + d.at]) : pc).map(r3), size: [d.w, r3(ah2)], normal: alongX ? [0, 0, 1] : [1, 0, 0] }); }
    for (const o of plan.rooms) { if (o === room || o.vol !== room.vol || o.st !== room.st || !o.rid) continue; // open plan: touching rooms with no wall between
      const touchX = Math.abs(o.x0 - room.x1) < 0.02 || Math.abs(o.x1 - room.x0) < 0.02, ovz = Math.min(o.z1, room.z1) - Math.max(o.z0, room.z0); if (!touchX || ovz < 0.5) continue;
      const x = Math.abs(o.x0 - room.x1) < 0.02 ? room.x1 : room.x0, walled = plan.walls.some(w => w.vol === room.vol && w.st === room.st && Math.abs(w.x0 - x) < 0.02 && Math.abs(w.x1 - x) < 0.02);
      if (!walled) portals.push({ to: o.rid, kind: 'opening', centre: toHouse(v, [x, room.y + room.h / 2, (Math.max(o.z0, room.z0) + Math.min(o.z1, room.z1)) / 2]).map(r3), size: [r3(ovz), r3(room.h)], normal: [1, 0, 0] }); }
    if (room.sky) { const sk = room.sky; portals.push({ to: 'outside', kind: 'skylight', glass: 'clear', centre: toHouse(v, [(sk.x0 + sk.x1) / 2, v.h, (sk.z0 + sk.z1) / 2]).map(r3), size: [r3(sk.x1 - sk.x0), r3(sk.z1 - sk.z0)], normal: [0, 1, 0] }); }
    let mainWin = null;
    for (const o of plan.openings.filter(o => o.room === room.id && o.kind !== 'passage')) { const F = faceFrame(v, o.face), p = facePoint(F, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, 0), area = (o.u1 - o.u0) * (o.v1 - o.v0);
      const glass = ['bath', 'wc'].includes(room.type) && o.kind !== 'curtain' && !o.frame ? 'reeded' : o.door ? 'door' : 'clear';
      portals.push({ to: 'outside', kind: o.door ? 'glass door' : o.kind === 'curtain' || o.frame ? 'glazing' : 'window', glass, centre: toHouse(v, p).map(r3), size: [r3(o.u1 - o.u0), r3(o.v1 - o.v0)], normal: F.N });
      if (!mainWin || area > mainWin.area) mainWin = { p, n: F.N, area }; }
    const probes = [c.map(r3)];
    if (mainWin) probes.push(toHouse(v, [mainWin.p[0] - mainWin.n[0] * 1.0, room.y + 1.4, mainWin.p[2] - mainWin.n[2] * 1.0]).map(r3));
    const far = [[room.x0 + 0.5, room.z0 + 0.5], [room.x1 - 0.5, room.z0 + 0.5], [room.x0 + 0.5, room.z1 - 0.5], [room.x1 - 0.5, room.z1 - 0.5]].sort((a, b) => mainWin ? Math.hypot(b[0] - mainWin.p[0], b[1] - mainWin.p[2]) - Math.hypot(a[0] - mainWin.p[0], a[1] - mainWin.p[2]) : 0)[0];
    probes.push(toHouse(v, [far[0], room.y + 1.2, far[1]]).map(r3));
    for (const vd of plan.voids || []) { const other = room.id === vd.below ? plan.rooms[vd.gallery] : room.id === vd.gallery ? plan.rooms[vd.below] : null; if (!other?.rid) continue;
      const hh = vd.house; portals.push({ to: other.rid, kind: 'opening', centre: [(hh.x0 + hh.x1) / 2, (hh.y0 + hh.y1) / 2 + 0.6, hh.z0].map(r3), size: [r3(hh.x1 - hh.x0), r3(hh.y1 - hh.y0 + 1.2)], normal: [0, 1, 0] }); }
    H.cells.push({ id: room.rid, type: room.type, volume: { min: min.map(r3), max: max.map(r3) }, portals, probes });
  }
}
