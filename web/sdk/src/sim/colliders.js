// colliders.js: the collider kinds every member of the simulation system shares: the ground from heightAt, spheres, capsules, oriented boxes and one optional SDF, as one signed distance (dist) and its normal for the liquid, grains and rigid bodies, and as plain sphere and capsule uniforms Weave's final pass reads (Weave has no box or heightfield-union path; it samples its own ground). Merged into what exists (C14, never beside it): the recipes' interaction colliders (sdk/src/sim/colliders.js createColliders: Rapier bodies, the walking camera, the cursor) are the scene's colliders. Pass that object as `follow` (or call follow(recipeColliders)) and every frame sync() copies its list in, so the cursor, the walker and a thrown ball push cloth, strands, grains and liquid exactly as they push the grass. Both list shapes are accepted by set(): ours: { p: [x, y, z], q?: [x, y, z], r } (a sphere, or a capsule when q differs from p) the sim's: { type: 'sphere', center, radius } | { type: 'capsule', a, b, radius } | { type: 'box', center, half: [hx, hy, hz], rotation: [x, y, z, w], round } `sdf` is an optional TSL Fn(p) -> distance added to the union (fountain basins, islands, anything).
import { toV } from './util.js';

export const HN = 256; // heightfield samples per side
const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;

/** one collider list in the sim's shape, from either shape (ours { p, q, r } or the sim's typed items) */
export function normColliders(list = []) {
	const out = [];
	for (const c of list || []) {
		if (!c) continue;
		if (c.type) { out.push(c); continue; }
		if (c.p && c.r != null) { const p = toV(c.p), q = c.q ? toV(c.q) : p; out.push(near(p, q) ? { type: 'sphere', center: p, radius: c.r } : { type: 'capsule', a: p, b: q, radius: c.r }); }
	}
	return out;
}

export function createSimColliders({ THREE, TSL, heightAt = null, sdf = null, fields = [], bounds = [-10, -10, 10, 10], list = [], follow = null }) {
	const { Fn, uniform, uniformArray, instancedArray, vec3, float, Loop, clamp, floor, fract, mix, length, max, min, abs, dot, cross, normalize } = TSL;
	const MAX = 8;
	// collider uniforms (set() writes them from the host's list; dist / normal read them in every solver):
	//   sph[i].xyz centre, m . .w radius, m                                    (nSph of them, <= 8)
	//   capA[i].xyz end a, m . .w radius, m; capB[i].xyz end b, m . .w unused    (nCap)
	//   boxC[i].xyz centre, m . .w round (corner radius, m); boxH[i].xyz half size minus round, m . .w unused; boxQ[i] orient, quaternion xyzw (nBox)
	//   hOrigin: heightfield corner (x, z), m . hCell: heightfield spacing, m . groundOn: 1 when heightAt was given
	const U = {
		nSph: uniform(0, 'int'), sph: uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4()), 'vec4'),
		nCap: uniform(0, 'int'), capA: uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4()), 'vec4'), capB: uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4()), 'vec4'),
		nBox: uniform(0, 'int'), boxC: uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4()), 'vec4'), boxH: uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4()), 'vec4'), boxQ: uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, 1)), 'vec4'),
		hOrigin: uniform(new THREE.Vector2(bounds[0], bounds[1])), hCell: uniform((bounds[2] - bounds[0]) / (HN - 1)), groundOn: uniform(heightAt ? 1 : 0),
	};
	const cell = (bounds[2] - bounds[0]) / (HN - 1), hData = new Float32Array(HN * HN);
	if (heightAt) for (let z = 0; z < HN; z++) for (let x = 0; x < HN; x++) hData[z * HN + x] = heightAt(bounds[0] + x * cell, bounds[1] + z * cell);
	else hData.fill(-1e3);
	const hgt = instancedArray(hData, 'float'); // groundelevation (terrain y, m): heightAt sampled on a 256 x 256 grid, row z*256 + x, -1000 when no ground; read by dist
	const listeners = new Set(); let items = [], followed = follow, lastSeen = null;
	const fieldItems = (fields || []).slice();   /* each a field or { field, friction, thickness } (colliderOf); fixed at creation for dist(), which is a built kernel */

	function set(list = []) {
		items = normColliders(list);
		let ns = 0, nc = 0, nb = 0;
		for (const c of items) {
			if (c.type === 'sphere' && ns < MAX) { const p = toV(c.center); U.sph.array[ns++].set(p[0], p[1], p[2], c.radius); }
			if (c.type === 'capsule' && nc < MAX) { const a = toV(c.a), b = toV(c.b); U.capA.array[nc].set(a[0], a[1], a[2], c.radius); U.capB.array[nc++].set(b[0], b[1], b[2], 0); }
			if (c.type === 'box' && nb < MAX) {
				const p = toV(c.center), h = toV(c.half), q = c.rotation ? (Array.isArray(c.rotation) ? c.rotation : [c.rotation.x, c.rotation.y, c.rotation.z, c.rotation.w]) : [0, 0, 0, 1];
				const r = c.round || 0;
				U.boxC.array[nb].set(p[0], p[1], p[2], r); U.boxH.array[nb].set(h[0] - r, h[1] - r, h[2] - r, 0); U.boxQ.array[nb++].set(q[0], q[1], q[2], q[3]);
			}
		}
		U.nSph.value = ns; U.nCap.value = nc; U.nBox.value = nb;
		for (const fn of listeners) fn(items);
	}
	set(list);
	/** the scene's own colliders (sim/colliders.js): the list it was last given is copied in by sync(), merged with this object's own `extra` items */
	let extra = normColliders(list);
	const follow_ = (rc, more = extra) => { followed = rc; extra = normColliders(more); lastSeen = null; sync(); };
	function sync() { if (!followed) return false; const l = followed.last ?? []; if (l === lastSeen) return false; lastSeen = l; set([...extra, ...normColliders(l)]); return true; }

	// rotate v by the inverse of unit quaternion q
	const invRot = Fn(([q, v]) => { const u = q.xyz.negate(), t = cross(u, v).mul(2); return v.add(t.mul(q.w)).add(cross(u, t)); });
	const groundH = Fn(([xz]) => {
		const g = xz.sub(U.hOrigin).div(U.hCell), gx = clamp(g.x, 0, HN - 1.001), gz = clamp(g.y, 0, HN - 1.001);
		const ix = floor(gx).toInt(), iz = floor(gz).toInt(), fx = fract(gx), fz = fract(gz);
		const i0 = iz.mul(HN).add(ix);
		const h00 = hgt.element(i0), h10 = hgt.element(i0.add(1)), h01 = hgt.element(i0.add(HN)), h11 = hgt.element(i0.add(HN + 1));
		return mix(mix(h00, h10, fx), mix(h01, h11, fx), fz);
	});
	// union of all colliders (distance > 0 outside)
	const dist = Fn(([p]) => {
		const d = float(1e4).toVar();
		if (heightAt) d.assign(p.y.sub(groundH(p.xz)).mul(0.9)); // 0.9: stays a lower bound on gentle slopes
		Loop(U.nSph, ({ i }) => { const s = U.sph.element(i); d.assign(min(d, length(p.sub(s.xyz)).sub(s.w))); });
		Loop(U.nCap, ({ i }) => {
			const a = U.capA.element(i), ab = U.capB.element(i).xyz.sub(a.xyz);
			const t = clamp(dot(p.sub(a.xyz), ab).div(dot(ab, ab).max(1e-9)), 0, 1);
			d.assign(min(d, length(p.sub(a.xyz.add(ab.mul(t)))).sub(a.w)));
		});
		Loop(U.nBox, ({ i }) => {
			const c = U.boxC.element(i), h = U.boxH.element(i).xyz;
			const q = abs(invRot(U.boxQ.element(i), p.sub(c.xyz))).sub(h).toVar();
			d.assign(min(d, length(max(q, 0)).add(min(max(q.x, max(q.y, q.z)), 0)).sub(c.w)));
		});
		if (sdf) d.assign(min(d, sdf(p)));
		for (const c of fieldItems) d.assign(min(d, (c.field ?? c).sdf(p)));   /* distance fields (sdk/src/fields/sdf): the liquid, grains and rigid bodies read them here; Weave reads them itself, with friction and thickness per collider */
		return d;
	});
	// distance and outward normal (tetrahedral gradient, 4 more evaluations)
	const k1 = vec3(1, -1, -1), k2 = vec3(-1, -1, 1), k3 = vec3(-1, 1, -1), k4 = vec3(1, 1, 1);
	const normal = Fn(([p, e]) => normalize(k1.mul(dist(p.add(k1.mul(e)))).add(k2.mul(dist(p.add(k2.mul(e))))).add(k3.mul(dist(p.add(k3.mul(e))))).add(k4.mul(dist(p.add(k4.mul(e))))).add(vec3(0, 1e-7, 0))));
	if (follow) follow_(follow, list);
	return {
		U, set, dist, normal, groundH, hgt, heightAt, sdf, bounds, MAX,
		get items() { return items; },
		/** Weave (and anything with its own uniforms) listens: fn(items) on every set */
		onSet(fn) { listeners.add(fn); fn(items); return () => listeners.delete(fn); },
		follow: follow_, sync, fields: fieldItems,
	};
}

// ===== THE INTERACTION COLLIDERS ===== Interaction hooks. A handful of external colliders (spheres and capsules) fed from the outside every frame: - Rapier bodies (web/build-physics.js): colliders.fromBodies([{ body, radius }]) reads each body's translation - the walking camera: a capsule from the feet to the head - the cursor: a sphere at the point the pointer ray hits the ground / the nearest recipe Every solver in the recipes reads them (strands in core.js, mushroom caps, swarm bells): a particle inside a collider is moved out along the line to its centre, the same frame. Because the solver is position-based, the move IS the velocity: the collider drags the grass, tendril or balloon with it, and the rest-shape spring and pressure bring it back. One-way by design (soft bodies react to rigid bodies); for a push back, read pool.stats / the particle positions and add an impulse to the Rapier body yourself. They are plain uniforms (2 vec4 per collider: [p.xyz, radius] [q.xyz, enabled]), so they cost no storage binding. Pass the object as env.colliders BEFORE creating the fields.
export function createColliders(THREE, TSL, K = 8) {
  const { uniform, float, max, dot, clamp, mix, length } = TSL, U = Array.from({ length: K * 2 }, () => uniform(new THREE.Vector4(0, 0, 0, 0))), data = U.map((u) => u.value);   // plain uniforms (a uniform array was not refreshed between compute dispatches)
  /** project the TSL point x out of every enabled collider (spheres: p = q). margin in metres. */
  const apply = (x, margin = 0) => {
    let out = x;
    for (let j = 0; j < K; j++) {
      const a = U[j * 2], b = U[j * 2 + 1], ab = b.xyz.sub(a.xyz), t = clamp(dot(out.sub(a.xyz), ab).div(max(dot(ab, ab), 1e-6)), 0, 1), c = a.xyz.add(ab.mul(t)), d = out.sub(c), l = max(length(d), 1e-5), r = a.w.add(margin);
      out = mix(out, c.add(d.div(l).mul(r)), float(l.lessThan(r)).mul(b.w));
    }
    return out;
  };
  const api = {
    K, apply,
    /** list: [{ p: [x, y, z], q?: [x, y, z] (a capsule's other end), r }]; fewer than K is fine, the rest are switched off */
    set(list) { api.last = list; for (let j = 0; j < K; j++) { const c = list[j]; if (c) { const q = c.q ?? c.p; data[j * 2].set(c.p[0], c.p[1], c.p[2], c.r); data[j * 2 + 1].set(q[0], q[1], q[2], 1); } else { data[j * 2].set(0, -1e4, 0, 0); data[j * 2 + 1].set(0, -1e4, 0, 0); } } },
    /** Rapier: bodies = [{ body, radius }] (a ball each); read at call time */
    fromBodies(bodies, extra = []) { api.set([...bodies.map(({ body, radius }) => { const t = body.translation(); return { p: [t.x, t.y, t.z], r: radius }; }), ...extra]); },
    /** the walking camera as a capsule: feet at camera - height, head at the camera */
    camera(cam, height = 1.6, r = 0.3) { return { p: [cam.position.x, cam.position.y - height + r, cam.position.z], q: [cam.position.x, cam.position.y - r * 0.5, cam.position.z], r }; },
  };
  api.set([]);
  return api;
}
