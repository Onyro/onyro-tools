// library-play-fit.js: FIT FRAMES THE WHOLE ITEM IN THE FREE PART OF THE VIEW. The old Fit re-used the box the item was first framed with (often before the crown or the roots grew) and the orbit's 40 m limit cut tall trees. Now, on every Fit (button or F): 1. the box of what is drawn now: every visible mesh under the stage's group (instances counted, an empty or GPU-written box skipped), the meshlet path included (the hybrid draws the same objects); 2. the studio pose round that box (play-host frame(): the side away from the sun, its light), then 3. the camera slides and dollies, its heading kept, until the box's eight corners, projected, sit inside the free rectangle (right of the left panel, left of a right panel, below the bars) with a margin, and their middle is the rectangle's middle. Any height: a 0.3 m flower to a 60 m tree. fitWhole(H) -> { ok, box, rect, err } (also window.__fit for the page checks)
import * as THREE from 'three/webgpu';

const shown = (o, root) => { for (let a = o; a && a !== root.parent; a = a.parent) if (!a.visible) return false; return o.layers.mask !== 0; };
/** the world box of every visible mesh under root (instanced meshes by their instances) */
export function drawnBox(root) {
  const box = new THREE.Box3(), b = new THREE.Box3(); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !shown(o, root) || o.userData?.fitSkip || /shadow|grid|ground/i.test(o.name || '') || (o.isInstancedMesh && o.count === 0)) return;
    const g = o.geometry; if (!g?.attributes?.position) return;
    try {
      if (g.isInstancedBufferGeometry) {   /* the botany LOD service: one template drawn at every row of iPos (x, y, z, scale), turned by a yaw: the template's reach round its foot, at each row */
        const ip = g.attributes.iPos, n = Math.min(g.instanceCount ?? 0, ip?.count ?? 0); if (!ip || !n) return; if (!g.boundingBox) g.computeBoundingBox(); const tb = g.boundingBox; if (!tb || tb.isEmpty()) return;
        const reach = Math.max(Math.abs(tb.min.x), Math.abs(tb.max.x), Math.abs(tb.min.z), Math.abs(tb.max.z)), e = new THREE.Box3(), v = new THREE.Vector3();
        for (let i = 0; i < n; i++) { const s = ip.getW(i) || 1, x = ip.getX(i), y = ip.getY(i), z = ip.getZ(i); e.expandByPoint(v.set(x - reach * s, y + tb.min.y * s, z - reach * s)); e.expandByPoint(v.set(x + reach * s, y + tb.max.y * s, z + reach * s)); }
        b.copy(e);
      } else if (o.isInstancedMesh) { o.computeBoundingBox(); if (!o.boundingBox || o.boundingBox.isEmpty()) return; b.copy(o.boundingBox); }
      else { if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox || g.boundingBox.isEmpty()) return; b.copy(g.boundingBox); }
    } catch { return; }
    b.applyMatrix4(o.matrixWorld); if ([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite)) box.union(b);
  });
  return box;
}
/** the free rectangle of the window in pixels: what the eye sees of the stage, read from the page itself (each sample asks which element is on top: the canvas or a panel, a bar, a chip).
 *  The widest run of canvas across the middle rows gives left and right; down and up the middle of that run, the first and last canvas rows give top and bottom. */
export function freeRect(canvas = document.querySelector('canvas')) {
  const W = innerWidth, Hh = innerHeight, N = 160, isC = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === canvas || e.tagName === 'CANVAS'); };
  let best = [0, W, -1];
  for (const fy of [0.45, 0.55, 0.65]) { let run = -1; const y = Hh * fy, free = []; for (let i = 0; i <= N; i++) free.push(isC((i / N) * (W - 1), y));
    for (let i = 0; i <= N + 1; i++) { if (i <= N && free[i]) { if (run < 0) run = i; continue; } if (run >= 0) { const len = i - run; if (len > best[2]) best = [(run / N) * W, ((i - 1) / N) * W, len]; run = -1; } } }
  let [l, r] = best; if (best[2] < N * 0.2) { l = 0; r = W; }
  const cx = (l + r) / 2, col = (x) => { let t = 0, b = Hh; for (let y = Math.round(Hh / 2); y >= 0; y -= 4) if (!isC(x, y)) { t = y + 4; break; } for (let y = Math.round(Hh / 2); y < Hh; y += 4) if (!isC(x, y)) { b = y - 4; break; } return [t, b]; };
  const cols = [l + (r - l) * 0.2, cx, l + (r - l) * 0.8].map(col), t = Math.max(...cols.map((c) => c[0])), b = Math.min(...cols.map((c) => c[1]));
  return { l: Math.round(l), r: Math.round(r), t: b - t < Hh * 0.3 ? 0 : t, b: b - t < Hh * 0.3 ? Hh : b, W, H: Hh };
}
const CORNERS = (bx) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z));
/** the projected pixel box of the corners for the camera as it stands */
export function projected(camera, bx, W, Hh) {
  camera.updateMatrixWorld(true); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const v = new THREE.Vector3();
  for (const c of CORNERS(bx)) { v.copy(c).project(camera); const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * Hh; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
}
export function fitWhole(H, { margin = 0.07 } = {}) {
  const cam = H.controls?.object ?? H.camera, ctl = H.controls, root = H.group ?? H.scene;
  if (!cam || !root) return { ok: false };
  const box = drawnBox(root); if (box.isEmpty()) return { ok: false, why: 'nothing drawn' };
  H.frame(box, { minRad: 0.05, minY: Math.min(0.15, Math.max(0.01, (box.max.y - box.min.y) * 0.05)) });   /* the studio pose and its light round the box as it is now */
  const R = freeRect(), mx = (R.r - R.l) * margin, my = (R.b - R.t) * margin, F = { l: R.l + mx, r: R.r - mx, t: R.t + my, b: R.b - my };
  const dir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), ctr = box.getCenter(new THREE.Vector3()), tv = Math.tan((cam.fov * Math.PI) / 360);
  cam.getWorldDirection(dir); right.crossVectors(dir, cam.up).normalize(); up.crossVectors(right, dir).normalize();
  let p = null;
  for (let i = 0; i < 12; i++) {
    p = projected(cam, box, R.W, R.H); const bw = p.x1 - p.x0, bh = p.y1 - p.y0, s = Math.max(bw / (F.r - F.l), bh / (F.b - F.t));
    const dist = Math.max(0.05, ctr.clone().sub(cam.position).dot(dir)), px = (2 * dist * tv) / R.H;   /* world metres per pixel at the box's depth */
    const dx = ((p.x0 + p.x1) / 2 - (F.l + F.r) / 2) * px, dy = ((p.y0 + p.y1) / 2 - (F.t + F.b) / 2) * px;
    cam.position.addScaledVector(right, dx).addScaledVector(up, -dy);
    if (Number.isFinite(s) && s > 0) cam.position.addScaledVector(dir, dist - dist * s);   /* dolly: the apparent size goes as one over the distance */
    if (Math.abs(s - 1) < 0.01 && Math.abs(dx) < px && Math.abs(dy) < px) break;
  }
  p = projected(cam, box, R.W, R.H);
  const dist = ctr.clone().sub(cam.position).dot(dir), target = cam.position.clone().addScaledVector(dir, Math.max(0.05, dist));
  if (ctl) { ctl.maxDistance = Math.max(ctl.maxDistance ?? 40, dist * 2); ctl.minDistance = Math.min(ctl.minDistance ?? 0.05, dist * 0.1); ctl.target.copy(target); }
  cam.lookAt(target); ctl?.update?.();
  if (cam.far < dist + box.getSize(new THREE.Vector3()).length()) { cam.far = (dist + box.getSize(new THREE.Vector3()).length()) * 2; cam.updateProjectionMatrix(); }
  p = projected(cam, box, R.W, R.H);
  const fw = R.r - R.l, fh = R.b - R.t, err = { x: ((p.x0 + p.x1) / 2 - (R.l + R.r) / 2) / fw, y: ((p.y0 + p.y1) / 2 - (R.t + R.b) / 2) / fh }, inside = p.x0 >= R.l - 1 && p.x1 <= R.r + 1 && p.y0 >= R.t - 1 && p.y1 <= R.b + 1;
  const out = { ok: inside && Math.abs(err.x) <= 0.05 && Math.abs(err.y) <= 0.05, inside, err, rect: R, proj: p, height: +(box.max.y - box.min.y).toFixed(3), size: box.getSize(new THREE.Vector3()).toArray().map((x) => +x.toFixed(3)), dist: +dist.toFixed(2) };
  globalThis.__fit = out; return out;
}
