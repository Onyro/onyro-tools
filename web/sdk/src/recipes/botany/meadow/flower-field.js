// flower-field.js: a field of flowers from one engine. Drifts and clumps rather than an even sprinkle, a height ladder
// (grass floor, low clover, mid daisies, tall cow parsley and foxgloves), and three distances:
//   near  full plants (hundreds to thousands of triangles each), within `nearDist`
//   mid   cards baked from the full plants (6 triangles; or simplified meshes without a renderer), out to `midDist`,
//         shrinking away over its last 28%
//   far   a painted speckle the ground shader adds (field.groundNode), from the same colour drifts
//
// Interface
//   createFlowerField({ THREE, TSL, region, mix, density, heightAt, knobs, palette, layout, seed, camera, shadows,
//                       reducedMotion })
//     region   { x0, z0, x1, z1 } metres. mix { species: weight }. density: plants per m² (overrides knobs.density).
//     heightAt (x, z) -> ground y. layout: null | { type: 'rows', spacing, along, angle (deg), width }.
//     camera:  the camera that picks what is near (also settable with field.camera = cam).
//     avoid:   optional (x, z) -> true where nothing should grow (paths, a plant placed by hand).
//     renderer: optional; given, the simple tier is baked cards (6 triangles a plant) instead of simplified meshes.
//   -> { group, set(knobs), update(dt, wind), stats, dispose(),
//        groundNode(positionWorld) -> vec4(rgb, amount): mix it over the terrain colour,
//        setLight(dir, colour), regrow(), uniforms }
//
// The plan of the field lives on the CPU: a 1 m grid of species weights (seeded value noise, stretched along a drift
// direction), and 6 m tiles of plants planted lazily the first time the camera comes near. Each frame the camera
// moved or turned, the plants of the visible tiles are sorted into near and mid by distance and written to the
// instance buffers (one draw per species variant and distance). A still camera costs nothing on the CPU.
//
// Our own code (MIT, Onyro). Clumping is a Neyman–Scott cluster process (method only).

import { revOf } from '../../../speed/depth-mode.js';
import { buildFlowerGeometry, makeFlowerUniforms, flowerMaterial, instancedGeometry, writeInstance, INST, I, bakeCard, finishCard, Wind, rng, paletteVectors, ROLE_INDEX } from './flowers.js';
import { SPECIES } from './flower-species.js';
import { knobDefaults } from './flower-presets.js';
import { noise2l as noise2lS } from '../../../attrs/noise.js';

const VARIANTS = 3, TILE = 6, REC = 8, MAXSPECIES = 24, GRASS_DIST = 30;

function ihash(i, j, s) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, s) { return noise2lS(x, z, ihash, s); }
const fbm = (x, z, s) => (vnoise(x, z, s) * 0.5 + vnoise(x * 2.03 + 5.2, z * 2.03 + 1.3, s + 1) * 0.3 + vnoise(x * 4.1 + 9.1, z * 4.1 + 7.7, s + 2) * 0.2);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createFlowerField({ THREE, TSL, region = { x0: -80, z0: -80, x1: 80, z1: 80 }, mix = {}, density, heightAt = () => 0, knobs = {}, palette = {}, layout = null, seed = 1, camera = null, renderer = null, shadows = true, avoid = null, reducedMotion }) {
	const K = { ...knobDefaults(), ...knobs };
	if (density != null) K.density = density;
	const reduced = reducedMotion ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
	const U = makeFlowerUniforms(THREE, TSL, K, palette);
	U.setLook(K);
	U.speckle = TSL.uniform(K.speckle); U.nearDist = TSL.uniform(K.nearDist);
	const wind = new Wind(U, reduced);
	const matNear = flowerMaterial(THREE, TSL, U), matMid = flowerMaterial(THREE, TSL, U, { fade: true });
	const Ubake = makeFlowerUniforms(THREE, TSL, K, palette); Ubake.grow.value = 1e6;
	let cardMats = [];
	const group = new THREE.Group(); group.name = 'flowerField';
	const field = { group, uniforms: U, camera, stats: {}, meshes: [] };
	let pal = { ...palette }, curMix = { ...mix }, curLayout = layout;
	let flowers = [], all = [], protos = [], meshes = [], tiles = new Map(), map = null, counts = [];
	// speckle colours: vec3 per flower species index (the mix texture's r / g), linear RGB from the species' speckle role
	const speckleCols = Array.from({ length: MAXSPECIES }, () => new THREE.Vector3());
	const speckleU = TSL.uniformArray(speckleCols, 'vec3');
	// speckle mass: float per species index, share of ground one plant covers seen from far, 0..1
	const massVals = Array.from({ length: MAXSPECIES }, () => 0.08), massU = TSL.uniformArray(massVals, 'float');
	const mapData = { tex: null };
	let dirty = true, lastPos = new THREE.Vector3(1e9, 0, 0), lastDir = new THREE.Vector3();
	const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(), fwd = new THREE.Vector3();
	const tilesX = Math.ceil((region.x1 - region.x0) / TILE), tilesZ = Math.ceil((region.z1 - region.z0) / TILE);
	const timing = { protosMs: 0, bakeMs: 0, rebuildMs: 0, plantMs: 0 };

	function setFade() { U.fadeEnd.value = K.midDist; U.fadeStart.value = K.midDist * 0.72; U.nearDist.value = K.nearDist; }
	function setSpeckleColours() {
		const v = paletteVectors(THREE, pal);
		flowers.forEach((sp, i) => { speckleCols[i].copy(v[ROLE_INDEX[SPECIES[sp].speckle] ?? ROLE_INDEX.leaf]); massVals[i] = SPECIES[sp].speckleMass ?? 0.08; });
	}

	// ------------------------------------------------------------ plants: prototypes and meshes
	function buildProtos() {
		const t0 = performance.now();
		for (const p of protos) for (const v of p) { v.near.geometry.dispose(); v.mid.geometry.dispose(); v.card?.dispose(); }
		for (const m of cardMats) m.dispose(); cardMats = [];
		Ubake.setPalette(pal); Ubake.setLook(K);
		protos = all.map((sp, si) => Array.from({ length: VARIANTS }, (_, v) => {
			const o = { seed: seed * 31 + si * 101 + v * 7 + 1, stage: 'mixed', knobs: K };
			return { near: buildFlowerGeometry(THREE, sp, o), mid: buildFlowerGeometry(THREE, sp, { ...o, mid: true }), card: null };
		}));
		timing.protosMs = performance.now() - t0;
		for (const m of meshes) group.remove(m);
		meshes = []; counts = [];
		protos.forEach((p, si) => p.forEach((v, vi) => {
			for (const lod of [0, 1]) {
				const g = instancedGeometry(THREE, (lod ? v.mid : v.near).geometry, 512);
				const m = new THREE.Mesh(g, lod ? matMid : matNear);
				m.frustumCulled = false; m.castShadow = shadows && lod === 0; m.receiveShadow = true;
				m.name = `${all[si]}#${vi}:${lod ? 'mid' : 'near'}`;
				m.userData.tris = (lod ? v.mid : v.near).tris; m.userData.base = (lod ? v.mid : v.near).geometry;
				meshes.push(m); counts.push(0); group.add(m);
			}
		}));
		field.meshes = meshes;
		dirty = true;
		if (renderer) upgradeCards(++bakeVersion);
	}
	// the simple tier starts as simplified meshes and switches to baked cards when the bakes have been read back
	let bakeVersion = 0;
	async function upgradeCards(ver) {
		const t0 = performance.now();
		/* two cards (8 render passes with their clears) a frame, two on a desktop card, in the grove's queue; every kind's three variants were baked in one go (up to 288 passes) */
		const { queueRows } = await import('../grove/trees.js'), { missedDraws } = await import('../../../speed/really-drawn.js'), left = () => missedDraws(renderer), jobs = protos.flatMap((p, si) => p.map((v, vi) => ({ v, mi: (si * VARIANTS + vi) * 2 + 1, size: all[si] === 'grass' ? 128 : 256, card: null }))), rows = [];
		let again = 0; for (let i = 0; i < jobs.length; i += 2) { const row = () => { if (ver !== bakeVersion) return; const l0 = left(); for (const j of jobs.slice(i, i + 2)) { j.card?.dispose(); j.card = bakeCard(THREE, TSL, renderer, j.v.near, Ubake, j.size); }
			if (left() > l0 && again++ < 200) rows.push(row); };   /* a pipeline still being made left a hole: these two again, after the others */ rows.push(row); }
		await queueRows(rows); if (ver !== bakeVersion || jobs.some((j) => !j.card)) { for (const j of jobs) j.card?.dispose(); return; }
		const done = await Promise.all(jobs.map(j => finishCard(THREE, renderer, j.card)));
		if (ver !== bakeVersion) { done.forEach(c => c.dispose()); return; }
		jobs.forEach(({ v, mi, card }) => {
			v.card = card;
			const m = meshes[mi], old = m.geometry, g = instancedGeometry(THREE, card.geometry, old.userData.cap);
			g.userData.inst.array.set(old.userData.inst.array);
			const mat = flowerMaterial(THREE, TSL, U, { fade: true, card: { side: card.sideTex, top: card.topTex } }); cardMats.push(mat);
			// a new mesh rather than a changed one, so a compile still in flight never sees a mixed material/geometry pair
			const nm = new THREE.Mesh(g, mat); nm.name = m.name; nm.frustumCulled = false; nm.receiveShadow = true;
			Object.assign(nm.userData, { base: card.geometry, tris: card.tris });
			group.remove(m); group.add(nm); meshes[mi] = nm;
		});
		timing.cardsMs = performance.now() - t0;
		dirty = true;
	}

	// ------------------------------------------------------------ the plan: colour drifts, coverage, rows
	const rowsOf = () => curLayout?.type === 'rows' ? curLayout : null;
	function rowMask(x, z) {
		const L = rowsOf(); if (!L) return 1;
		const a = (L.angle || 0) * Math.PI / 180, across = -Math.sin(a) * x + Math.cos(a) * z;
		const d = Math.abs(across - Math.round(across / L.spacing) * L.spacing);
		return 1 - sstep(L.width * 0.35, L.width * 0.55, d);
	}
	function bakeMaps() {
		const t0 = performance.now();
		const W = Math.ceil(region.x1 - region.x0) + 2, H = Math.ceil(region.z1 - region.z0) + 2, nS = flowers.length;
		// the plan on a 1 m grid (row-major from region.x0, z0):
		//   w[cell * nS + s]: weight of flower species s (mix weight × its drift), 0..mix weight
		//   cov[cell]: flower coverage 0..1 (0 = grassy gap)   birth[cell]: growth wave 0..1 (× growTime = birth, s)
		const w = new Float32Array(W * H * Math.max(1, nS)), cov = new Float32Array(W * H), birth = new Float32Array(W * H);
		const da = ihash(seed, 3, 9) * Math.PI, ca = Math.cos(da), sa = Math.sin(da), drift = K.drift, pc = K.patchiness;
		for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
			const x = region.x0 + i, z = region.z0 + j, o = j * W + i;
			// drifts are longer than wide, along one direction for the whole field
			const u = (ca * x + sa * z) / (drift * 1.8), v = (-sa * x + ca * z) / drift;
			const wu = u + (fbm(u * 0.7, v * 0.7, seed + 50) - 0.5) * 0.9, wv = v + (fbm(u * 0.7 + 3, v * 0.7, seed + 60) - 0.5) * 0.9;
			for (let s = 0; s < nS; s++) {
				const n = fbm(wu + s * 17.3, wv - s * 9.1, seed + 100 + s * 7);
				const patch = sstep(0.5 - 0.5 / pc, 0.5 + 0.5 / pc, n);
				w[o * nS + s] = (curMix[flowers[s]] || 0) * (0.05 + 0.95 * patch);
			}
			const c = fbm(wu * 0.6 + 40, wv * 0.6 - 20, seed + 300);
			cov[o] = K.bareness <= 0 ? 1 : sstep(K.bareness - 0.1, K.bareness + 0.12, c);
			birth[o] = fbm(x / 14 + 11, z / 14 - 3, seed + 400);
		}
		map = { W, H, w, cov, birth, nS };
		// the far speckle reads a finer map: dominant species, second species, its share, flower amount
		const res = Math.max(0.25, Math.max(region.x1 - region.x0, region.z1 - region.z0) / 1024);
		const TW = Math.ceil((region.x1 - region.x0) / res), TH = Math.ceil((region.z1 - region.z0) / res);
		const data = new Uint8Array(TW * TH * 4), pr = new Float32Array(nS), dens = Math.min(1.4, 0.3 + K.density / 14);
		for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
			const x = region.x0 + (i + 0.5) * res, z = region.z0 + (j + 0.5) * res, c = probsAt(x, z, pr);
			let a = -1, b = -1;
			for (let s = 0; s < nS; s++) { if (a < 0 || pr[s] > pr[a]) { b = a; a = s; } else if (b < 0 || pr[s] > pr[b]) b = s; }
			const o = (j * TW + i) * 4, pb = b >= 0 ? pr[b] / Math.max(1e-6, pr[a] + pr[b]) : 0;
			// the far speckle's mix texture, RGBA8 at `res` m per texel, read by groundNode:
			//   r: dominant flower species index, int   g: second species index, int
			//   b: the second's share of the two, 0..1 (/255)   a: density, flower amount 0..1 (/255)
			data[o] = Math.max(0, a); data[o + 1] = Math.max(0, b); data[o + 2] = Math.round(pb * 255); data[o + 3] = Math.round(Math.min(1, c * rowMask(x, z) * dens) * 255);
		}
		if (mapData.tex && (mapData.tex.image.width !== TW || mapData.tex.image.height !== TH)) { mapData.tex.dispose(); mapData.tex = null; }
		if (!mapData.tex) {
			mapData.tex = new THREE.DataTexture(data, TW, TH, THREE.RGBAFormat, THREE.UnsignedByteType);
			mapData.tex.magFilter = mapData.tex.minFilter = THREE.NearestFilter; mapData.tex.generateMipmaps = false;
			if (texNode) texNode.value = mapData.tex;
		} else mapData.tex.image.data.set(data);
		mapData.tex.needsUpdate = true;
		timing.bakeMs = performance.now() - t0;
	}
	// species probabilities at a point (bilinear on the 1 m grid); returns the flower coverage 0..1
	function probsAt(x, z, out) {
		const { W, H, w, cov, nS } = map;
		const fx = Math.min(W - 1.001, Math.max(0, x - region.x0)), fz = Math.min(H - 1.001, Math.max(0, z - region.z0));
		const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
		const o00 = j * W + i, o10 = o00 + 1, o01 = o00 + W, o11 = o01 + 1;
		const k00 = (1 - tx) * (1 - tz), k10 = tx * (1 - tz), k01 = (1 - tx) * tz, k11 = tx * tz;
		let sum = 0;
		for (let s = 0; s < nS; s++) { const v = w[o00 * nS + s] * k00 + w[o10 * nS + s] * k10 + w[o01 * nS + s] * k01 + w[o11 * nS + s] * k11; out[s] = v; sum += v; }
		for (let s = 0; s < nS; s++) out[s] /= sum || 1;
		return cov[o00] * k00 + cov[o10] * k10 + cov[o01] * k01 + cov[o11] * k11;
	}
	const birthAt = (x, z) => { const { W, H, birth } = map; const i = Math.min(W - 1, Math.max(0, Math.round(x - region.x0))), j = Math.min(H - 1, Math.max(0, Math.round(z - region.z0))); return birth[j * W + i]; };
	function choose(pr, r) { let a = 0; for (let s = 0; s < pr.length; s++) { a += pr[s]; if (r <= a) return s; } return pr.length - 1; }

	// ------------------------------------------------------------ planting a tile
	function plantTile(tx, tz) {
		const t0 = performance.now();
		const R = rng(Math.floor(ihash(tx, tz, seed) * 4294967295)), x0 = region.x0 + tx * TILE, z0 = region.z0 + tz * TILE;
		const recs = [], pr = new Float32Array(flowers.length), nS = flowers.length, grassIdx = all.indexOf('grass');
		const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R());
		const inside = (x, z) => x >= x0 && x < x0 + TILE && z >= z0 && z < z0 + TILE && x < region.x1 && z < region.z1;
		const put = (si, x, z, growK = 1) => {
			if (avoid && avoid(x, z)) return;
			const def = SPECIES[all[si]], sc = def.scale[0] + (def.scale[1] - def.scale[0]) * R();
			const b = (0.7 * birthAt(x, z) + 0.3 * R()) * K.growTime * growK;
			// recs: REC = 8 floats per plant: P.x, P.y, P.z (m), pscale, yaw (rad), birth (s), seed (0..1), key (species × VARIANTS + variant)
			recs.push(x, heightAt(x, z), z, sc, R() * 6.2832, b, R(), si * VARIANTS + Math.floor(R() * VARIANTS));
		};
		const L = rowsOf();
		if (nS && L) {
			const a = (L.angle || 0) * Math.PI / 180, ax = Math.cos(a), az = Math.sin(a), cx = -Math.sin(a), cz = Math.cos(a);
			const corners = [[x0, z0], [x0 + TILE, z0], [x0, z0 + TILE], [x0 + TILE, z0 + TILE]];
			const acr = corners.map(([x, z]) => cx * x + cz * z), alg = corners.map(([x, z]) => ax * x + az * z);
			for (let k = Math.floor(Math.min(...acr) / L.spacing); k <= Math.ceil(Math.max(...acr) / L.spacing); k++)
				for (let m = Math.floor(Math.min(...alg) / L.along); m <= Math.ceil(Math.max(...alg) / L.along); m++) {
					const jx = (R() - 0.5) * 0.12, jz = (R() - 0.5) * 0.12, A = m * L.along + jx, C = k * L.spacing + jz;
					const x = ax * A + cx * C, z = az * A + cz * C;
					if (!inside(x, z)) continue;
					probsAt(x, z, pr); put(choose(pr, R()), x, z);
				}
		} else if (nS) {
			const n = K.density * TILE * TILE, cs = 1 + K.clumping * 11, sigma = 0.18 + 0.55 * K.clumping;
			for (let p = 0, np = Math.floor(n / cs + R()); p < np; p++) {
				const px = x0 + R() * TILE, pz = z0 + R() * TILE;
				probsAt(px, pz, pr); const sp = choose(pr, R());
				for (let c = 0, nc = Math.max(1, Math.round(cs * (0.4 + R() * 1.2))); c < nc; c++) {
					const clumped = R() < K.clumping;
					const x = clumped ? px + gauss() * sigma : x0 + R() * TILE, z = clumped ? pz + gauss() * sigma : z0 + R() * TILE;
					if (!inside(x, z)) continue;
					const cov = probsAt(x, z, pr) * rowMask(x, z);
					if (R() > cov) continue;
					put(clumped && pr[sp] > 0.03 ? sp : choose(pr, R()), x, z);
				}
			}
		}
		if (grassIdx >= 0) for (let g = 0, ng = Math.floor(K.grass * TILE * TILE + R()); g < ng; g++) {
			const x = x0 + R() * TILE, z = z0 + R() * TILE;
			if (inside(x, z)) put(grassIdx, x, z, 0.45);
		}
		// grouped by species variant, already in the instance layout, so a whole tile is copied with one set() per group
		let ymin = 1e9, ymax = -1e9; const byKey = new Map();
		for (let i = 0; i < recs.length; i += REC) { ymin = Math.min(ymin, recs[i + 1]); ymax = Math.max(ymax, recs[i + 1]); byKey.set(recs[i + 7], (byKey.get(recs[i + 7]) || 0) + 1); }
		// g.r: INST floats per plant in the GPU instance layout (flowers.js I / ATTRIBUTES.md), host values at their defaults
		const groups = [...byKey].map(([key, n]) => ({ key, n, r: new Float32Array(n * INST), f: 0 }));
		const gi = new Map(groups.map(g => [g.key, g]));
		for (let i = 0; i < recs.length; i += REC) { const g = gi.get(recs[i + 7]); writeInstance(g.r, g.f++, { x: recs[i], y: recs[i + 1], z: recs[i + 2], pscale: recs[i + 3], yaw: recs[i + 4], birth: recs[i + 5], seed: recs[i + 6] }); }
		timing.plantMs += performance.now() - t0;
		return { groups, n: recs.length / REC, ymin: recs.length ? ymin : 0, ymax: recs.length ? ymax : 0 };
	}
	function tileAt(tx, tz) { const key = tx * 100003 + tz; let t = tiles.get(key); if (!t) { t = plantTile(tx, tz); tiles.set(key, t); } return t; }

	// ------------------------------------------------------------ choosing what is drawn
	function grow(mi, need) {
		const m = meshes[mi], old = m.geometry, cap = Math.max(need, old.userData.cap * 2);
		const g = instancedGeometry(THREE, m.userData.base, cap);
		g.userData.inst.array.set(old.userData.inst.array);
		m.geometry = g;   /* the old one is left to the garbage collector: disposing it would free the shared plant buffers */
	}
	function rebuild(cam) {
		const t0 = performance.now();
		cam.updateMatrixWorld();
		pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm, undefined, revOf(cam));
		const cx = cam.position.x, cz = cam.position.z, mid = K.midDist, near = K.nearDist, mid2 = mid * mid, near2 = near * near, g2 = Math.min(mid, GRASS_DIST) ** 2;
		const grassKey0 = all.indexOf('grass') * VARIANTS;
		counts.fill(0);
		const t0x = Math.max(0, Math.floor((cx - mid - region.x0) / TILE)), t1x = Math.min(tilesX - 1, Math.floor((cx + mid - region.x0) / TILE));
		const t0z = Math.max(0, Math.floor((cz - mid - region.z0) / TILE)), t1z = Math.min(tilesZ - 1, Math.floor((cz + mid - region.z0) / TILE));
		for (let tz = t0z; tz <= t1z; tz++) for (let tx = t0x; tx <= t1x; tx++) {
			const x0 = region.x0 + tx * TILE, z0 = region.z0 + tz * TILE;
			const nx = Math.max(x0, Math.min(cx, x0 + TILE)) - cx, nz = Math.max(z0, Math.min(cz, z0 + TILE)) - cz, dmin2 = nx * nx + nz * nz;
			if (dmin2 > mid2) continue;
			const fx = Math.max(Math.abs(x0 - cx), Math.abs(x0 + TILE - cx)), fz = Math.max(Math.abs(z0 - cz), Math.abs(z0 + TILE - cz)), dmax2 = fx * fx + fz * fz;
			const t = tileAt(tx, tz); if (!t.n) continue;
			box.min.set(x0, t.ymin - 0.3, z0); box.max.set(x0 + TILE, t.ymax + 2.6, z0 + TILE);
			if (!frustum.intersectsBox(box)) continue;
			const whole = dmax2 < near2 ? 0 : dmin2 >= near2 ? 1 : -1;   /* the whole tile is near, mid, or it straddles */
			for (const g of t.groups) {
				if (grassKey0 >= 0 && g.key >= grassKey0 && dmin2 > g2) continue;
				if (whole >= 0) {
					const mi = g.key * 2 + whole, c = counts[mi];
					if (c + g.n > meshes[mi].geometry.userData.cap) grow(mi, c + g.n);
					meshes[mi].geometry.userData.inst.array.set(g.r, c * INST); counts[mi] = c + g.n;
					continue;
				}
				for (let i = 0; i < g.n; i++) {
					const o = i * INST, dx = g.r[o + I.Px] - cx, dz = g.r[o + I.Pz] - cz, dd = dx * dx + dz * dz;
					if (dd > mid2) continue;
					const mi = g.key * 2 + (dd < near2 ? 0 : 1), c = counts[mi];
					if (c >= meshes[mi].geometry.userData.cap) grow(mi, c + 1);
					meshes[mi].geometry.userData.inst.array.set(g.r.subarray(o, o + INST), c * INST);
					counts[mi] = c + 1;
				}
			}
		}
		let nearN = 0, midN = 0, tris = 0, draws = 0;
		meshes.forEach((m, mi) => {
			const g = m.geometry, c = counts[mi];
			g.instanceCount = c;
			const buf = g.userData.inst; buf.clearUpdateRanges(); buf.addUpdateRange(0, Math.max(INST, c * INST)); buf.needsUpdate = true;
			if (mi % 2) midN += c; else nearN += c;
			tris += c * m.userData.tris; if (c) draws++;
		});
		timing.rebuildMs = performance.now() - t0;
		Object.assign(field.stats, { near: nearN, mid: midN, plants: nearN + midN, tris, draws, tiles: tiles.size });
		lastPos.copy(cam.position); cam.getWorldDirection(lastDir); dirty = false;
	}

	// ------------------------------------------------------------ far speckle (for the ground shader)
	let texNode = null;
	field.groundNode = (p) => {
		const { Fn, vec2, vec3, vec4, float, int, texture, floor, fract, length, smoothstep, step, mix: tmix, clamp, max, fwidth, hash, cameraPosition } = TSL;
		if (!texNode) texNode = texture(mapData.tex);
		const rx0 = region.x0, rz0 = region.z0, rw = region.x1 - region.x0, rh = region.z1 - region.z0;
		return Fn(([pw]) => {
			const uv = pw.xz.sub(vec2(rx0, rz0)).div(vec2(rw, rh));
			// fade out over the last 8 m of the region instead of stopping at a line
			const edge = vec2(rw, rh).mul(uv.min(uv.oneMinus())).min(vec2(1e4)), inside = smoothstep(0, 8, edge.x.min(edge.y));
			const s = texNode.sample(uv.clamp(0, 1));   /* mix texture: r, g species indices, b second share, a density */
			const q = pw.xz.div(0.11), ci = floor(q), f = fract(q);
			const h1 = hash(ci.x.add(2048).add(ci.y.add(2048).mul(1777))).toVar();
			const h2 = fract(h1.mul(37.71)), h3 = fract(h1.mul(91.37)), h4 = fract(h1.mul(17.93)), h5 = fract(h1.mul(53.11));
			const cov = s.a.mul(U.speckle).mul(0.9);
			const r = h4.mul(0.15).add(0.2), fw = max(fwidth(q.x), fwidth(q.y));
			const dotM = float(1).sub(smoothstep(r.sub(fw), r.add(fw), length(f.sub(vec2(h2, h3).mul(0.5).add(0.25))))).mul(step(h1, cov));
			const far = smoothstep(0.35, 1.2, fw);
			const mass = tmix(massU.element(int(s.r.mul(255).add(0.5))), massU.element(int(s.g.mul(255).add(0.5))), s.b);
			const amount = tmix(tmix(dotM, step(h1, cov.mul(mass).mul(3)), mass.sub(0.08).mul(2).clamp(0, 1)), clamp(cov, 0, 1).mul(mass), far);
			const cA = speckleU.element(int(s.r.mul(255).add(0.5))), cB = speckleU.element(int(s.g.mul(255).add(0.5)));
			const col = tmix(tmix(cA, cB, step(h5, s.b)), tmix(cA, cB, s.b), far).mul(tmix(h4.mul(0.3).add(0.85), 0.8, far));
			const dist = length(pw.xz.sub(cameraPosition.xz));
			// the speckle stands for flowers smaller than a pixel: it starts past the full plants, half strength under
			// the simple ones, full where they have shrunk away
			const fadeIn = smoothstep(U.nearDist, U.nearDist.mul(2), dist).mul(0.5).add(smoothstep(U.fadeStart.mul(0.85), U.fadeEnd, dist).mul(0.5));
			return vec4(col, amount.mul(fadeIn).mul(inside));   /* xyz: Cd of the speckle, linear; w: Alpha, how much to lay it over the ground 0..1 */
		})(p);
	};

	// ------------------------------------------------------------ set up
	function setupSpecies() {
		flowers = Object.keys(curMix).filter(k => SPECIES[k] && curMix[k] > 0 && SPECIES[k].kind !== 'filler').slice(0, MAXSPECIES);
		all = K.grass > 0 ? [...flowers, 'grass'] : [...flowers];
	}
	function replant() { tiles.clear(); timing.plantMs = 0; bakeMaps(); field.regrow(); dirty = true; }
	field.regrow = () => { U.grow.value = reduced ? 1e6 : 0; };

	setupSpecies();
	buildProtos();
	bakeMaps();
	setFade();
	field.regrow();

	field.set = (k) => {
		const changed = (key) => key in k && k[key] !== K[key];
		const defs = knobDefaults('shape'), fdefs = knobDefaults('field');
		const shape = Object.keys(k).some(key => key in defs && changed(key));
		const grassToggle = 'grass' in k && (k.grass > 0) !== (K.grass > 0);
		const plant = Object.keys(k).some(key => key in fdefs && changed(key)) || 'mix' in k || 'layout' in k;
		Object.assign(K, k);
		if (k.mix) curMix = { ...k.mix };
		if ('layout' in k) curLayout = k.layout;
		if (k.palette) { pal = { ...k.palette }; U.setPalette(pal); setSpeckleColours(); if (renderer && !shape && !k.mix) buildProtos(); }
		U.setLook(K); U.speckle.value = K.speckle; setFade();
		if ('nearDist' in k || 'midDist' in k) dirty = true;
		if (k.mix || grassToggle) { setupSpecies(); setSpeckleColours(); buildProtos(); }
		else if (shape) buildProtos();
		if (plant || k.mix) replant();
	};
	field.setLight = (dir, colour) => { U.sunDir.value.copy(dir).normalize(); U.sunColor.value.copy(colour); };
	field.update = (dt, w) => {
		wind.step(dt, w);
		U.grow.value += dt;
		const cam = field.camera; if (!cam) return;
		cam.getWorldDirection(fwd);
		if (dirty || cam.position.distanceToSquared(lastPos) > 0.16 || fwd.dot(lastDir) < 0.9992) rebuild(cam);
	};
	field.refresh = () => { dirty = true; };
	// Per-instance values for the host (ATTRIBUTES.md). fn gets a view of each plant in the box (default: the region),
	// planting tiles that weren't planted yet. Settable: tint [r, g, b] 0..2, wetness 0..1, snow 0..1, attention 0..1.
	// Read only: P [x, y, z] m, pscale, yaw rad, seed 0..1, species, variant, age s (growth clock − birth), lod
	// (0 full, 1 simple/card, 2 speckle only, by the same distances the re-sort uses; −1 past the speckle's reach).
	field.forEachInstance = (fn, { x0 = region.x0, z0 = region.z0, x1 = region.x1, z1 = region.z1 } = {}) => {
		const cam = field.camera, cx = cam?.position.x ?? 0, cz = cam?.position.z ?? 0;
		for (let tz = Math.max(0, Math.floor((z0 - region.z0) / TILE)); tz <= Math.min(tilesZ - 1, Math.floor((z1 - region.z0) / TILE)); tz++)
			for (let tx = Math.max(0, Math.floor((x0 - region.x0) / TILE)); tx <= Math.min(tilesX - 1, Math.floor((x1 - region.x0) / TILE)); tx++)
				for (const g of tileAt(tx, tz).groups) for (let i = 0; i < g.n; i++) {
					const r = g.r, o = i * INST, x = r[o + I.Px], z = r[o + I.Pz];
					if (x < x0 || x > x1 || z < z0 || z > z1) continue;
					const d = Math.hypot(x - cx, z - cz);
					fn({
						P: [x, r[o + I.Py], z], pscale: r[o + I.pscale], yaw: r[o + I.yaw], seed: r[o + I.seed],
						species: all[Math.floor(g.key / VARIANTS)], variant: g.key % VARIANTS, age: U.grow.value - r[o + I.birth],
						lod: d < K.nearDist ? 0 : d < K.midDist ? 1 : d < K.midDist * 4 ? 2 : -1,
						get tint() { return [r[o + I.tintR], r[o + I.tintG], r[o + I.tintB]]; }, set tint(c) { r[o + I.tintR] = c[0]; r[o + I.tintG] = c[1]; r[o + I.tintB] = c[2]; dirty = true; },
						get wetness() { return r[o + I.wetness]; }, set wetness(v) { r[o + I.wetness] = v; dirty = true; },
						get snow() { return r[o + I.snow]; }, set snow(v) { r[o + I.snow] = v; dirty = true; },
						get attention() { return r[o + I.attention]; }, set attention(v) { r[o + I.attention] = v; dirty = true; },
					});
				}
	};
	// the same values for every plant in a box: field.setInstances({ wetness: 0.6 }, { x0, z0, x1, z1 })
	field.setInstances = (v, box) => field.forEachInstance(p => { for (const k of ['tint', 'wetness', 'snow', 'attention']) if (k in v) p[k] = v[k]; }, box);
	field.timing = timing;
	field.cards = () => protos.flat().map(v => v.card).filter(Boolean);
	field.dispose = () => {
		bakeVersion++;   /* cards still waiting their turn in the queue are not baked */
		for (const p of protos) for (const v of p) { v.near.geometry.dispose(); v.mid.geometry.dispose(); }
		for (const p of protos) for (const v of p) v.card?.dispose();
		for (const m of cardMats) m.dispose();
		matNear.dispose(); matMid.dispose(); mapData.tex?.dispose(); tiles.clear();
	};
	Object.defineProperty(field, 'knobs', { get: () => K });
	Object.defineProperty(field, 'species', { get: () => [...all] });
	setSpeckleColours();
	return field;
}

