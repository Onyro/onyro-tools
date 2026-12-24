// build-root-pivot.js: where an item's root is, so the move handles stand there. A tree, plant or stone has ONE root: the middle of its lowest vertices (the lowest 3 % of its height; the median when they are loose, as under a weeping tree). An item wider than two and a half times its height (a grove, a meadow, a patch of ground cover, a stretch of land) has no single root: it has its roots' footprint instead, the centre of its extent on the ground. the old handles stood at that origin. Nothing here moves a vertex: the offset from the item's origin to its root is measured once the item has grown, and the handles' adapter (web/build-add.js xfOf) adds it to what the handles show and takes it off again when they move the item, turning and scaling about the root. rootOf is pure (THREE passed in) so a check can run it on any group.
/** the root of a group in world space: { x, y, z, h, n, one } (one: a single root, else the footprint) or null. Sampled (at most 40000 points a mesh, 3000 instances). */
export function rootOf(THREE, group, o = {}) {
  group.updateWorldMatrix(true, true); const pts = [], v = new THREE.Vector3(), m = new THREE.Matrix4(), cap = o.cap ?? 40000;
  const take = (ob) => {
    const pos = ob.geometry?.attributes?.position; if (!pos || !pos.count) return;
    if (ob.isInstancedMesh && ob.count > 0) { const ni = Math.min(ob.count, 3000), is = Math.max(1, Math.floor(ob.count / ni)), vs = Math.max(1, Math.ceil(pos.count / 48));
      for (let i = 0; i < ob.count; i += is) { ob.getMatrixAt(i, m); m.premultiply(ob.matrixWorld); for (let k = 0; k < pos.count; k += vs) { v.fromBufferAttribute(pos, k).applyMatrix4(m); pts.push(v.x, v.y, v.z); } } return; }
    /*
 * a botany mesh places its copies through its own instance attributes (botany/geometry.js iPos x, y, z, scale and iAux.x yaw; the shader's O + rotY(p) * S), not a matrix:
 * reading only its template put every placed flower's root at the world origin, and the handles with it
 */
    const iP = ob.geometry.getAttribute?.('iPos'), iA = ob.geometry.getAttribute?.('iAux'), nI = ob.geometry.isInstancedBufferGeometry && iP ? Math.min(ob.geometry.instanceCount ?? 0, iP.count) : 0;
    if (nI > 0) { const ni = Math.min(nI, 3000), is = Math.max(1, Math.floor(nI / ni)), vs = Math.max(1, Math.ceil(pos.count / Math.max(48, Math.floor(cap / ni))));
      for (let i = 0; i < nI; i += is) { const ox = iP.getX(i), oy = iP.getY(i), oz = iP.getZ(i), S = iP.getW(i) || 1, yaw = iA ? iA.getX(i) : 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
        for (let k = 0; k < pos.count; k += vs) { const px = pos.getX(k), py = pos.getY(k), pz = pos.getZ(k); v.set(ox + (px * cy + pz * sy) * S, oy + py * S, oz + (pz * cy - px * sy) * S).applyMatrix4(ob.matrixWorld); pts.push(v.x, v.y, v.z); } } return; }
    const step = Math.max(1, Math.ceil(pos.count / cap)); m.copy(ob.matrixWorld); for (let k = 0; k < pos.count; k += step) { v.fromBufferAttribute(pos, k).applyMatrix4(m); pts.push(v.x, v.y, v.z); }
  };
  const walk = (ob, any) => { if (!any && ob.visible === false) return; if ((ob.isMesh || ob.isPoints) && !ob.userData?.gizmoSkip) take(ob); for (const c of ob.children) walk(c, any); };
  walk(group, false); if (!pts.length) walk(group, true);   /* a copy's own mesh is an unseen proxy box: used when nothing else is drawn */
  if (!pts.length) return null;
  let lo = Infinity, hi = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 3) { const y = pts[i + 1]; if (!Number.isFinite(y)) continue; if (y < lo) lo = y; if (y > hi) hi = y; x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
  if (!Number.isFinite(lo)) return null; const H = hi - lo, ext = Math.max(x1 - x0, z1 - z0);
  /* the pivot of move, turn and scale is the item's BOTTOM CENTRE for every kind: the centre of its footprint (its world box), at its base. */
  if (o.root !== 'lowest' || (ext > 2.5 * H && ext > 6)) {   /* wider than two and a half times its height: no single root (a grove, a meadow, a stretch of land): its footprint, the centre of its extent, on the lowest point near that centre */
    const fx = (x0 + x1) / 2, fz = (z0 + z1) / 2, rr = Math.max(1, 0.05 * ext); let fy = Infinity; for (let i = 0; i < pts.length; i += 3) if (Math.hypot(pts[i] - fx, pts[i + 2] - fz) <= rr && pts[i + 1] < fy) fy = pts[i + 1];
    const wide = ext > 2.5 * H && ext > 6; return { x: fx, y: wide && Number.isFinite(fy) ? fy : lo, z: fz, h: H, n: pts.length / 3, one: !wide }; }   /* an item: the base of its box; a stretch of land: the lowest point near its centre */
  const lim = lo + Math.max(0.03, 0.03 * H), xs = [], zs = []; let sx = 0, sz = 0, sy = 0;   /* the lowest vertices: the lowest 3 % of the height */
  for (let i = 0; i < pts.length; i += 3) if (pts[i + 1] <= lim) { xs.push(pts[i]); zs.push(pts[i + 2]); sx += pts[i]; sy += pts[i + 1]; sz += pts[i + 2]; }
  const n = xs.length; if (!n) return null; const mx = sx / n, mz = sz / n; let s2 = 0; for (let k = 0; k < n; k++) s2 += (xs[k] - mx) ** 2 + (zs[k] - mz) ** 2;
  if (Math.sqrt(s2 / n) <= Math.max(0.25, 0.1 * H)) return { x: mx, y: sy / n, z: mz, h: H, n, one: true };   /* one tight knot: its middle */
  const med = (A) => A.slice().sort((p, q) => p - q)[A.length >> 1], cx = med(xs), cz = med(zs), d = xs.map((x, k) => Math.hypot(x - cx, zs[k] - cz)), r2 = 2 * med(d) + 1e-6; let ax = 0, az = 0, k2 = 0;   /* loose (a flare, hanging strands or blossoms, a few low leaves): the middle of those within twice the median distance of the median, so a ring of strands gives its centre and stray low leaves do not pull */
  for (let k = 0; k < n; k++) if (d[k] <= r2) { ax += xs[k]; az += zs[k]; k2++; }
  return { x: ax / k2, y: sy / n, z: az / k2, h: H, n, one: true };
}
/** the offset from the item's origin X { x, y, z, yaw, s } to its root, in the item's own frame (undone for the turn and the scale), so it can be laid on again at any turn and scale */
export function rootOffset(THREE, group, X, o = {}) {
  const r = rootOf(THREE, group, o); if (!r) return null; const s = X.s || 1, c = Math.cos(X.yaw || 0), si = Math.sin(X.yaw || 0), dx = r.x - X.x, dz = r.z - X.z;
  return { x: (dx * c - dz * si) / s, y: (r.y - X.y) / s, z: (dx * si + dz * c) / s, h: r.h / s, one: r.one };
}
/** the offset laid on at a turn and a scale: the world offset from the origin to the root */
export function laid(off, yaw, s) { const c = Math.cos(yaw || 0), si = Math.sin(yaw || 0); return { x: (off.x * c + off.z * si) * s, y: off.y * s, z: (-off.x * si + off.z * c) * s }; }

// the PIVOT. An item's origin is where its recipe put 0,0,0, often not its base: a lean (Follow the slope, the rotate handles) turns it about that point, so its foot slides or lifts. rec.pivot [x, y, z] is the bottom centre of the item's own bounding box, in its own frame, measured once; the item's place (x, y, z) is then where that base stands. Saved with the scene; a record without it keeps the old origin.
/** the bottom centre of a group's content in the group's own frame: [x, y, z] (3 decimals) or null when it draws nothing. Hidden parts and gizmoSkip parts are left out. */
export function baseLocal(THREE, group) {
  group.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), box = new THREE.Box3(), b = new THREE.Box3(), m = new THREE.Matrix4();
  const walk = (ob, any) => { if (!any && ob !== group && ob.visible === false) return; const g = ob.geometry;
    if ((ob.isMesh || ob.isPoints) && g?.attributes?.position?.count && !ob.userData?.gizmoSkip) { if (ob.isInstancedMesh) { if (ob.count > 0) { ob.computeBoundingBox(); b.copy(ob.boundingBox); } else b.makeEmpty(); } else { if (!g.boundingBox) g.computeBoundingBox(); b.copy(g.boundingBox); }
      if (!b.isEmpty()) { m.multiplyMatrices(inv, ob.matrixWorld); box.union(b.applyMatrix4(m)); } }
    for (const c of ob.children) walk(c, any); };
  walk(group, false); if (box.isEmpty()) walk(group, true);   /* a shared copy draws elsewhere: its own unseen proxy box is its shape (as rootOf) */
  if (box.isEmpty() || ![box.min.x, box.min.y, box.max.x].every(Number.isFinite)) return null; const r = (v) => +v.toFixed(3);
  return [r((box.min.x + box.max.x) / 2), r(box.min.y), r((box.min.z + box.max.z) / 2)];
}
/** lay a pivot on an object: its matrix becomes T(position) R S T(-pivot), so the pivot point stands at its position and every turn, lean and scale is about it; null takes it off (the old origin) */
export function pinPivot(THREE, obj, P) {
  if (!obj) return; if (!P || !P.some((v) => Math.abs(v) > 1e-4)) { delete obj.updateMatrix; delete obj.userData.basePivot; obj.updateMatrix(); return; }
  const T = new THREE.Matrix4().makeTranslation(-P[0], -P[1], -P[2]); obj.userData.basePivot = P.slice();
  obj.updateMatrix = function () { this.matrix.compose(this.position, this.quaternion, this.scale).multiply(T); this.matrixWorldNeedsUpdate = true; }; obj.updateMatrix();
}
/** where the pivot P (own frame) is in the world for a place X { x, y, z, yaw, s, up }: the shift to add to X so the item stays put when the pivot goes on */
export function pivotShift(THREE, P, X) { const q = quatOf(THREE, X.yaw || 0, X.up ?? null), v = new THREE.Vector3(P[0], P[1], P[2]).multiplyScalar(X.s || 1).applyQuaternion(q); return { x: v.x, y: v.y, z: v.z }; }
// ---------------------------------------------------------------- the rotation an item stands with: a turn (yaw) about up, then the lean (up), exactly as web/build-add-make.js orient(); any 3D rotation is one of these
const _Y = [0, 1, 0];
export function quatOf(THREE, yaw, up, out = new THREE.Quaternion()) { out.setFromAxisAngle(new THREE.Vector3(..._Y), yaw || 0); if (up) out.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(..._Y), new THREE.Vector3(up[0], up[1], up[2]).normalize())); return out; }
/** a rotation back to { yaw, up } (up null when it stands plumb within 0.06 degrees) */
export function yawUpOf(THREE, q) {
  const u = new THREE.Vector3(..._Y).applyQuaternion(q).normalize(), lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(..._Y), u), tw = lean.invert().multiply(q), yaw = 2 * Math.atan2(tw.y, tw.w);
  const w = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  return { yaw: +w(yaw).toFixed(5), up: Math.hypot(u.x, u.z) > 1e-3 ? [+u.x.toFixed(5), +u.y.toFixed(5), +u.z.toFixed(5)] : null };
}
/** true when an item's own group carries its place (the group stands at X), so a pivot can go on it; an item that places its parts in the world itself (a botany object) is left alone */
export function carriesPlace(h) { const g = h?.group, X = h?.X; return !!(g && X && Number.isFinite(X.x) && Math.abs(g.position.x - X.x) < 1e-3 && Math.abs(g.position.z - X.z) < 1e-3 && Math.abs(g.position.y - (X.y ?? 0)) < 1e-3); }
