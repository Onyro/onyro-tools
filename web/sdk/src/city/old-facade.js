// The old town's facade (wall kind 4, 'old'): where an opening is in each cell of the facade grid, as plain numbers. The facade shader (sdk/src/city/facade.js) draws the same openings from the same integers, so the kit's frames, shutters and doors (ops.js) land on the shader's holes: change a number here and change it there too. Read from Siena and the Tuscan hill towns: narrow openings about twice as tall as wide, an uneven rhythm (each window shifted a little, sills at different heights, a blank bay here and there), round heads on some houses (all windows, or only the piano nobile), a ground floor of a door, a shop arch, small barred windows high up and blank wall, never shop glass. cx, cy: the facade cell (floor(fuv)): cx counts the bays along the wall from the wall's own offset, cy the floors from the ground (0). s: the building's seed byte (0..255). bayW, fh: the shader's bay width and floor height (bayOf / floorOf of the vertex codes). Lengths in metres of the shader's cell frame (x from the cell centre, y from the floor); `dx` shifts the opening sideways.
import { r2 } from './rng.js';
import { bayOf, bayCode, floorOf, floorCode } from './mesh.js';

/** a % n for the small non-negative integers here (the shader's floor-based mod gives the same) */
const md = (a, n) => ((a % n) + n) % n;
/** the opening of one cell: { none, arch, ground, kind: 'door-arch' | 'window' | 'small' | 'blank', dx, w, h, sill } */
export function oldCell(s, cx, cy, bayW, fh) {
  const ground = cy < 0.5, nob = cy === 1, archMode = md(s, 3);
  if (ground) {
    const g = md(cx * 3 + s * 7, 5);
    if (g === 0) return { none: false, arch: true, ground, kind: 'door-arch', dx: 0, w: Math.min(bayW * 0.5, 1.5), h: fh * 0.78, sill: 0 };
    if (g <= 2) return { none: false, arch: false, ground, kind: 'small', dx: 0, w: bayW * 0.26, h: fh * 0.26, sill: fh * 0.5 };
    return { none: true, arch: false, ground, kind: 'blank', dx: 0, w: 0, h: 0, sill: 0 };
  }
  const blind = md(cx * 5 + cy * 11 + s * 3, 7) === 0, dx = (md(cx * 7 + cy * 3 + s * 5, 5) - 2) * 0.07, dy = (md(cx * 3 + cy * 7 + s, 4) - 1.5) * 0.06;
  return { none: blind, arch: archMode === 2 || (archMode === 1 && nob), ground, kind: blind ? 'blank' : 'window', dx, w: bayW * (nob ? 0.36 : 0.33), h: fh * (nob ? 0.58 : 0.5), sill: fh * (nob ? 0.2 : 0.24) + dy };
}
/** the shader's bay width and floor height for a building (the vertex codes round them) */
export const shaderGrid = (at) => ({ bayW: bayOf(bayCode(at.bayW)), fh: floorOf(floorCode(at.floorH)) });
/** the first facade cell of a wall: the offset the grammar's walls() wrote into fuv.x (Deriver.walls: r2(lot, edge, y0 * 4, 0x44)) */
export const wallU0 = (at, edgeI, y0) => Math.floor(r2(at.lotId, edgeI, Math.round(y0 * 4), 0x44) * 64);
/**
 * Every opening of one edge on one floor, in the edge's own metres: [{ k, c (along the edge), y0 (world), w, h, cell }]. `e` an edge of edgesOf, `prismY0` the wall's base, `f` the floor of the prism.
 * The cell sizes are the shader's, stretched to the edge's own bay length (the shader's cell spans e.L / e.bays).
 */
export function oldOpenings(d, e, prismY0, f) {
  const at = d.at, { bayW, fh } = shaderGrid(at), fOff = at.fOff || 0, bl = e.L / e.bays, k0 = wallU0(at, e.i, prismY0), sx = bl / bayW, sy = at.floorH / fh;     // the mesh's fuv.y is y / at.floorH
  const cy = Math.floor((prismY0 + (f + 0.5) * at.floorH) / at.floorH + fOff), yb = (cy - fOff) * at.floorH, out = [];
  for (let k = 0; k < e.bays; k++) { const cell = oldCell(at.seed8 | 0, k0 + k, cy, bayW, fh); out.push({ k, c: (k + 0.5) * bl + cell.dx * sx, y0: yb + cell.sill * sy, w: cell.w * sx, h: cell.h * sy, cell, cy }); }
  return out;
}
/** the bay of the main front that takes the door: a shop arch nearest the middle, else a blank bay, else the middle (ops.door and ops.frames agree on it) */
export function oldDoorBay(d, e, prismY0) {
  const row = oldOpenings(d, e, prismY0, 0), mid = (e.bays - 1) / 2, best = (want) => row.filter((q) => q.cell.kind === want).sort((a, b) => Math.abs(a.k - mid) - Math.abs(b.k - mid))[0];
  return (best('door-arch') ?? best('blank') ?? row[Math.floor(mid)] ?? row[0]);
}
