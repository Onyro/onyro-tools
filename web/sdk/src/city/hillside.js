// hillside.js: a village on a hillside. Rows of houses along the contours, lanes between the rows that climb in steps, each house a box that knows its own slope: the building recipe's hillGrade and hillFacing (sdk/src/recipes/building.js hillOf) lift it level on a stone base with a terrace in front. const V = hillsideLots({ x0, z0, x1, z1, heightAt, spacing, rowGap, seed, density, keep }) heightAt(x, z) the ground; keep(x, z) false where no house may stand (a road, water) V.lots [{ id, x, z, base, yaw, w, d, hillGrade, hillFacing }] one box each, the long side along the contour, its front to the downhill side; base = the ground at its centre V.lanes [{ line: [[x, z],...], width, kind: 'stairs' | 'lane' }] the contour lanes in front of each row and the stairs that climb between them (createTown streets, or our own paths) lotProxy(lot) the building recipe's proxy and params for a lot ({ id, shape: 'box', pos, w, d, h, yaw }, { hillGrade, hillFacing }) await hillsidePaths(env, V.lanes, heightAt) the lanes as paved strips and the stairs as stone steps (the masonry kit), one group Pure JS apart from hillsidePaths (no three.js). hillOfGround(heightAt, x, z, yaw) gives any box its hillGrade and hillFacing.
import { mulberry32 } from '../attrs/noise.js';
const TAU = Math.PI * 2;
function mulberry(a) { return mulberry32(a); }
const gradOf = (H, x, z, e = 1.5) => [(H(x + e, z) - H(x - e, z)) / (2 * e), (H(x, z + e) - H(x, z - e)) / (2 * e)];

/** a box's hillGrade (rise per metre) and hillFacing (degrees in the box's own frame, 0 = its +x) from the ground at its centre: what the building recipe needs to stand it on the slope */
export function hillOfGround(heightAt, x, z, yaw = 0) {
  const [gx, gz] = gradOf(heightAt, x, z), grade = Math.hypot(gx, gz);
  if (grade < 0.005) return { hillGrade: 0, hillFacing: 0 };
  const dx = -gx / grade, dz = -gz / grade, c = Math.cos(yaw), s = Math.sin(yaw), u = dx * c + dz * s, v = -dx * s + dz * c;      /* the downhill direction into the box's frame (local x = (c, s), local z = (-s, c)) */
  return { hillGrade: +Math.min(0.8, grade).toFixed(3), hillFacing: +(((Math.atan2(v, u) * 180) / Math.PI + 360) % 360).toFixed(1) };
}

/** rows of houses along the contours of a hillside, lanes in front of each row, stairs between */
export function hillsideLots({ x0, z0, x1, z1, heightAt, spacing = 11, rowGap = 13, seed = 1, density = 0.85, keep = () => true, minGrade = 0.03, maxGrade = 0.7, sizes = [[8, 6.5], [10, 7.5], [7, 6], [12, 8]] }) {
  const rnd = mulberry(seed * 9301 + 49297), lots = [], lanes = [], H = heightAt;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, [gx, gz] = gradOf(H, cx, cz, 6), g = Math.hypot(gx, gz) || 1e-6;
  const up = [gx / g, gz / g], along = [-up[1], up[0]], ext = Math.hypot(x1 - x0, z1 - z0) / 2;
  /* contour lines: from the middle, step up and down the slope by rowGap; each row follows the true contour (re-levelled point by point) */
  const nRows = Math.ceil(ext / rowGap), inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  for (let r = -nRows; r <= nRows; r++) {
    const ox = cx + up[0] * r * rowGap, oz = cz + up[1] * r * rowGap, level = H(ox, oz), line = [];
    for (let t = -ext; t <= ext; t += 4) {
      let x = ox + along[0] * t, z = oz + along[1] * t;
      for (let k = 0; k < 4; k++) { const [ax, az] = gradOf(H, x, z), gg = ax * ax + az * az; if (gg < 1e-8) break; const d = (H(x, z) - level) / gg; x -= ax * d; z -= az * d; }   /* Newton steps back onto the contour */
      if (inside(x, z)) line.push([+x.toFixed(2), +z.toFixed(2)]);
    }
    if (line.length < 3) continue;
    /* the lane runs along the row's downhill side; houses sit uphill of it, their fronts to the lane */
    lanes.push({ line, width: 2.6, kind: 'lane', row: r });
    let acc = rnd() * spacing;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], L = Math.hypot(bx - ax, bz - az); acc += L; if (acc < spacing) continue; acc = (rnd() - 0.5) * spacing * 0.35;
      if (rnd() > density) continue;
      const [w, d] = sizes[Math.floor(rnd() * sizes.length)], tx = (bx - ax) / L, tz = (bz - az) / L, [ux, uz] = (() => { const [qx, qz] = gradOf(H, bx, bz); const q = Math.hypot(qx, qz) || 1; return [qx / q, qz / q]; })();
      const x = bx + ux * (1.3 + d / 2 + 2.4), z = bz + uz * (1.3 + d / 2 + 2.4), yaw = Math.atan2(tz, tx) + (rnd() - 0.5) * 0.12;
      if (!inside(x, z) || !keep(x, z)) continue;
      const hg = hillOfGround(H, x, z, yaw); if (hg.hillGrade < minGrade * 0.3 || hg.hillGrade > maxGrade) continue;
      if (lots.some((o) => Math.hypot(o.x - x, o.z - z) < (Math.max(o.w, o.d) + Math.max(w, d)) / 2 * 0.85)) continue;
      lots.push({ id: 'hill-' + lots.length, x: +x.toFixed(2), z: +z.toFixed(2), base: +H(x, z).toFixed(2), yaw: +yaw.toFixed(3), w, d, ...hg, row: r });
    }
  }
  /* stairs: every few houses a flight climbs from one lane to the next, straight up the slope */
  for (let r = -nRows; r < nRows; r++) {
    const a = lanes.find((l) => l.row === r), b = lanes.find((l) => l.row === r + 1); if (!a || !b) continue;
    for (let k = 1; k < a.line.length - 1; k += 9) { const p = a.line[k]; let best = null, bd = 1e9; for (const q of b.line) { const dd = Math.hypot(q[0] - p[0], q[1] - p[1]); if (dd < bd) { bd = dd; best = q; } } if (best && bd < rowGap * 1.6 && !lots.some((o) => Math.hypot(o.x - (p[0] + best[0]) / 2, o.z - (p[1] + best[1]) / 2) < 4)) lanes.push({ line: [p, best], width: 1.8, kind: 'stairs' }); }
  }
  return { lots, lanes, up, along };
}

/** the building recipe's proxy and hill params for a lot (h: the house's height in metres) */
export const lotProxy = (lot, h = 7.5) => ({ proxy: { id: lot.id, shape: 'box', pos: [lot.x, lot.base + h / 2, lot.z], w: lot.w, d: lot.d, h, yaw: lot.yaw }, params: { hillGrade: lot.hillGrade, hillFacing: lot.hillFacing } });

/** the lanes and stairs as one stone mesh (three.js, async: the masonry kit's material): each lane a paved strip draped on the ground, each flight a run of stone steps with their risers.
 *  env: { THREE, TSL }; lanes: hillsideLots().lanes; heightAt(x, z). Returns a THREE.Group (lanes: setts, stairs: ashlar) */
export async function hillsidePaths(env, lanes, heightAt) {
  const { THREE } = env, M = await import('../recipes/kit/masonry.js'), group = new THREE.Group(); group.name = 'hillside-paths';
  const mk = (pos, nrm, idx, look) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); g.computeBoundingSphere(); const m = new THREE.Mesh(g, M.masonryMaterial(env, look, 'body')); m.receiveShadow = true; group.add(m); };
  const quad = (A, P, n) => { const v0 = A.pos.length / 3; for (const p of P) { A.pos.push(...p); A.nrm.push(...n); } A.idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); };
  const lane = { pos: [], nrm: [], idx: [] }, stair = { pos: [], nrm: [], idx: [] };
  for (const L of lanes.filter((l) => l.kind === 'lane')) {
    const pts = []; for (let i = 0; i < L.line.length - 1; i++) { const [ax, az] = L.line[i], [bx, bz] = L.line[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2)); for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
    pts.push(L.line[L.line.length - 1]); const w = L.width / 2;
    for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1, nx = -dz / len * w, nz = dx / len * w, y = (x, z) => heightAt(x, z) + 0.05;
      quad(lane, [[ax + nx, y(ax + nx, az + nz), az + nz], [bx + nx, y(bx + nx, bz + nz), bz + nz], [bx - nx, y(bx - nx, bz - nz), bz - nz], [ax - nx, y(ax - nx, az - nz), az - nz]], [0, 1, 0]); }
  }
  for (const S of lanes.filter((l) => l.kind === 'stairs')) {
    const [[ax, az], [bx, bz]] = S.line, ya = heightAt(ax, az), yb = heightAt(bx, bz), up = yb >= ya, [x0, z0, y0, x1, z1, y1] = up ? [ax, az, ya, bx, bz, yb] : [bx, bz, yb, ax, az, ya];
    const L = Math.hypot(x1 - x0, z1 - z0) || 1, tx = (x1 - x0) / L, tz = (z1 - z0) / L, w = S.width / 2, nx = -tz * w, nz = tx * w, n = Math.max(2, Math.ceil((y1 - y0) / 0.17)), run = L / n, rise = (y1 - y0) / n;
    for (let k = 0; k < n; k++) { const sx = x0 + tx * run * k, sz = z0 + tz * run * k, ex = sx + tx * run, ez = sz + tz * run, top = y0 + rise * (k + 1) + 0.04, bot = y0 + rise * k - 0.05;
      quad(stair, [[sx - nx, bot, sz - nz], [sx + nx, bot, sz + nz], [sx + nx, top, sz + nz], [sx - nx, top, sz - nz]], [-tx, 0, -tz]);      /* the riser */
      quad(stair, [[sx + nx, top, sz + nz], [sx - nx, top, sz - nz], [ex - nx, top, ez - nz], [ex + nx, top, ez + nz]], [0, 1, 0]); }   /* the tread */
  }
  if (lane.idx.length) mk(lane.pos, lane.nrm, lane.idx, { kind: 'coursed', hue: -0.5, tone: 0.42, unitScale: 1.4 });
  if (stair.idx.length) mk(stair.pos, stair.nrm, stair.idx, { kind: 'ashlar', hue: -0.6, tone: 0.4 });
  return group;
}
