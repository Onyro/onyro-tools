// frame-pose.js: WHERE THE PLAYGROUND'S CAMERA STANDS round a box. The studio rule as it was: the subject's height fills about four fifths of the frame (or its width the room beside the panel), the camera on the side away from the sun, a little BELOW the middle (elev -0.1 rad) for a tree or a bundle. A landform or a patch of ground seen from there is a sliver on the horizon, so a stage may ask for an elevation: frame(box, { elev }) in radians above the horizon (the general stage passes 30 degrees for land, a wood and a carpet). Nothing else changed: the same distance, the same side, the same floor under the camera (minY). framePose({ min, max, fov, room, sun, elev, minY }) -> { pos: [x, y, z], target: [x, y, z], d, elevDeg } min, max: the box's corners [x, y, z]; fov: the camera's vertical field (deg); room: width over height of the room beside the panel; sun: [x, z] of the studio sun; elev: radians (default -0.1); minY: the camera never lower
export const DEFAULT_ELEV = -0.1;
export function framePose({ min, max, fov = 50, room = 1.4, sun = [0.6, 0.8], elev = DEFAULT_ELEV, minY = 0.15 }) {
  const ctr = [0, 1, 2].map((i) => (min[i] + max[i]) / 2), size = [0, 1, 2].map((i) => max[i] - min[i]), tv = Math.tan((fov * Math.PI) / 360), r = Math.max(0.4, room);
  const d = Math.max(size[1] / 2 / tv, Math.max(size[0], size[2]) / 2 / (tv * r)) * 1.2 + Math.max(size[0], size[2]) / 2;
  const sl = Math.hypot(sun[0], sun[1]) || 1, sx = sun[0] / sl, sz = sun[1] / sl;   /* toward the sun, flat; the camera stands on the other side */
  const pos = [ctr[0] - sx * d * Math.cos(elev), Math.max(minY, ctr[1] + d * Math.sin(elev)), ctr[2] - sz * d * Math.cos(elev)];
  const hd = Math.hypot(pos[0] - ctr[0], pos[2] - ctr[2]), elevDeg = (Math.atan2(pos[1] - ctr[1], hd) * 180) / Math.PI;
  return { pos, target: ctr, d, elevDeg };
}
