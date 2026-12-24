// shoreline.js: where water meets land, for lakes and the sea: the shore field (baked once from any ground), the lapping wavelets and the foam the water draws there, and the ground's side of it (sand, pebbles and rock that darken and shine above the waterline). What it does - bakeShore({ heightAt, level, bounds, cell, seed, open }): pure JS over a grid. Which cells hold water (below `level`; with `seed`, only the basin connected to that point, so a lake never floods another hollow), the signed distance to the waterline (exact Euclidean distance transform, metres, negative in the water), the water depth, the direction toward the shore and how steep the shore is there (sand vs rock). `fetch(deg)` sweeps the grid once to find, for every cell, how many metres of open water lie upwind (the lee of a shore stays calm; a harbour wall shelters what is behind it). Two half-float textures feed the shaders. - shoreNodes(shore, U): TSL helpers over that field: at(p) -> { sdf, depth, gx, gz, steep, fetch }; lapping(C, energy) -> { slope, foam, swash } for the water (wavelets running in toward the shore and the broken foam line where they reach it, more on steep rock); wet(p, swash) -> vec2(wet, fresh) for the ground. - groundMaterial(shore, U, opts): a MeshStandardNodeMaterial for any shore: sand (rippled under water), pebbles, rock on steep faces, soil and grass above; darkening and a fresh gloss above the waterline from wet(). Interface bakeShore(o) -> { W, H, cell, bounds: Vector4(minX, minZ, sizeX, sizeZ), level, water: Uint8Array, sdf, depth, steep: Float32Array, tex: { a: DataTexture (sdf, depth, gx, gz), b: DataTexture (steep, fetch, -, -) }, fetch(deg, { outside }) -> Float32Array (also written into tex.b.G), sample(x, z), extent: { minX, maxX, minZ, maxZ } of the water, dispose() } shoreNodes(shore, U) -> { at, lapping, wet } groundMaterial(shore, U, { swash, glow, extraColor }) -> THREE.MeshStandardNodeMaterial Credits: Wet-band and edge-foam ideas as in three-stylized-water (Matrix, MIT) and coastal-simulation (Techar, MIT): ideas only, no code copied. Code:

import * as THREE from 'three';
import {
	Fn, vec2, vec3, float, texture, mix, smoothstep, clamp, max, min, exp, sin, cos, step, dot, sqrt, abs, floor, fract,
	Loop, uniform, positionWorld, normalWorld, mx_noise_float, mx_fractal_noise_float, bumpMap,
} from 'three/tsl';

// the sea's coast look, two switches (1 on): the surf wash (a lacy foam band 1 to 3 m wide that creeps up and back slowly where the water meets the land) and the shallows glow (water-sea.js emit).

// ---------------------------------------------------------------- the bake

// 1-D squared distance transform (Felzenszwalb): f -> d[q] = min_p (q - p)^2 + f[p]
function dt1(f, n, d, v, z) {
	let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
	for (let q = 1; q < n; q++) {
		if (f[q] === Infinity) continue;
		if (f[v[k]] === Infinity) { v[k] = q; continue; }
		let s;
		while (true) {
			s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
			if (s <= z[k] && k > 0) k--; else break;
		}
		k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
	}
	k = 0;
	for (let q = 0; q < n; q++) {
		while (z[k + 1] < q) k++;
		const p = v[k]; d[q] = f[p] === Infinity ? Infinity : (q - p) * (q - p) + f[p];
	}
}
// distance (in cells) from every cell to the nearest cell where mask is 1
function edt(mask, W, H) {
	const g = new Float64Array(W * H), n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
	for (let i = 0; i < W * H; i++) g[i] = mask[i] ? 0 : Infinity;
	for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = g[y * W + x]; dt1(f, H, d, v, z); for (let y = 0; y < H; y++) g[y * W + x] = d[y]; }
	for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = g[y * W + x]; dt1(f, W, d, v, z); for (let x = 0; x < W; x++) g[y * W + x] = Math.sqrt(d[x]); }
	return g;
}

const half = THREE.DataUtils.toHalfFloat;
function dataTex(W, H, data) {
	const h = new Uint16Array(data.length);
	for (let n = 0; n < data.length; n++) h[n] = half(Math.max(-65000, Math.min(65000, data[n])));
	const t = new THREE.DataTexture(h, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
	t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
	return t;
}

export function bakeShore({ heightAt, level, bounds, cell = 1, seed = null, open = false }) {
	const [minX, minZ, SX, SZ] = bounds;
	const W = Math.ceil(SX / cell), H = Math.ceil(SZ / cell), N = W * H;
	const ground = new Float32Array(N);
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) ground[j * W + i] = heightAt(minX + (i + 0.5) * cell, minZ + (j + 0.5) * cell);
	let water = new Uint8Array(N);
	for (let n = 0; n < N; n++) water[n] = ground[n] < level ? 1 : 0;
	if (seed) {   // keep only the basin connected to the seed
		const keep = new Uint8Array(N), si = Math.floor((seed[0] - minX) / cell), sj = Math.floor((seed[1] - minZ) / cell);
		const stack = [sj * W + si];
		while (stack.length) {
			const n = stack.pop(); if (keep[n] || !water[n]) continue; keep[n] = 1;
			const i = n % W, j = (n - i) / W;
			if (i > 0) stack.push(n - 1); if (i < W - 1) stack.push(n + 1); if (j > 0) stack.push(n - W); if (j < H - 1) stack.push(n + W);
		}
		water = keep;
	}
	// signed distance to the waterline: + on land (distance to water), - in water (distance to land)
	const land = new Uint8Array(N); for (let n = 0; n < N; n++) land[n] = 1 - water[n];
	const toWater = edt(water, W, H), toLand = edt(land, W, H);
	const sdf = new Float32Array(N), depth = new Float32Array(N), steep = new Float32Array(N);
	for (let n = 0; n < N; n++) {
		sdf[n] = (water[n] ? -(toLand[n] - 0.5) : toWater[n] - 0.5) * cell;
		if (open && !isFinite(sdf[n])) sdf[n] = -9999;
		depth[n] = level - ground[n];
	}
	// the direction toward the shore (gradient of the distance) and the steepness of the ground near the waterline
	const A = new Float32Array(N * 4), B = new Float32Array(N * 4);
	const at = (i, j) => sdf[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
	const gh = (i, j) => ground[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
		const n = j * W + i;
		let gx = at(i + 1, j) - at(i - 1, j), gz = at(i, j + 1) - at(i, j - 1); const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
		const sx = (gh(i + 1, j) - gh(i - 1, j)) / (2 * cell), sz = (gh(i, j + 1) - gh(i, j - 1)) / (2 * cell);
		steep[n] = Math.min(1, Math.max(0, (Math.hypot(sx, sz) - 0.35) / 0.9));   // 0 a beach (< ~20°), 1 a rock face (> ~50°)
		// tex.a.r: sdf (new), signed distance to the waterline, m, -500..500 (negative in the water), written here, read by shoreNodes (lake, sea coastAt, groundMaterial)
		// tex.a.g: depth (ours), water depth = level - ground, m, negative on land, written here, read by shoreNodes and the sea's coastAt
		// tex.a.b: shoreDirX (new), x of the unit direction toward the shore (gradient of sdf), -1..1, written here, read by shoreNodes (lapping, foam drift)
		// tex.a.a: shoreDirZ (new), z of that direction, -1..1, written here, read by shoreNodes
		A[n * 4] = Math.max(-500, Math.min(500, sdf[n])); A[n * 4 + 1] = depth[n]; A[n * 4 + 2] = gx; A[n * 4 + 3] = gz;
	}
	// steepness spreads a few metres into the water (the foam at a rock face lives in the water beside it)
	const st2 = steep.slice(), R = Math.max(1, Math.round(3 / cell));
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
		let m = 0; for (let b = -R; b <= R; b += Math.max(1, R >> 1)) for (let a = -R; a <= R; a += Math.max(1, R >> 1)) {
			const ii = Math.min(W - 1, Math.max(0, i + a)), jj = Math.min(H - 1, Math.max(0, j + b)); m = Math.max(m, steep[jj * W + ii]);
		}
		st2[j * W + i] = m;
	}
	// tex.b.r: steep (new; Houdini-like slope), ground steepness near the waterline, 0 beach (< ~20°) .. 1 rock face (> ~50°), spread ~3 m into the water, written here, read by shoreNodes (foam at rock faces, groundMaterial kind)
	// tex.b.g: fetch (new), open water upwind, m, 0..999 (999 = not yet baked), written by shore.fetch(deg), read by shoreNodes (wave growth, shelter) and the sea's windF
	// tex.b.b, tex.b.a: unused (0)
	for (let n = 0; n < N; n++) { B[n * 4] = st2[n]; B[n * 4 + 1] = 999; }
	const tex = { a: dataTex(W, H, A), b: dataTex(W, H, B) };
	let ext = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (water[j * W + i]) {
		const x = minX + (i + 0.5) * cell, z = minZ + (j + 0.5) * cell;
		ext.minX = Math.min(ext.minX, x); ext.maxX = Math.max(ext.maxX, x); ext.minZ = Math.min(ext.minZ, z); ext.maxZ = Math.max(ext.maxZ, z);
	}
	const shore = {
		W, H, cell, level, open, bounds: new THREE.Vector4(minX, minZ, W * cell, H * cell), water, sdf, depth, steep: st2, ground, tex, extent: ext,
		// metres of open water upwind of every cell, the wind blowing toward `deg` (0 = +z, 90 = +x). One sweep in upwind
		// order: fetch(x) = fetch(x - 2 cells along the wind) + 2 cells, 0 on land; outside the grid counts as land
		// (a lake) or as `outside` metres of open sea.
		fetch(deg, { outside = open ? 5000 : 0, write = true } = {}) {
			const a = deg * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a), F = new Float32Array(N), order = new Uint32Array(N), key = new Float32Array(N);
			for (let n = 0; n < N; n++) { const i = n % W, j = (n - i) / W; key[n] = i * dx + j * dz; order[n] = n; }
			order.sort((p, q) => key[p] - key[q]);
			const c = 2;
			for (const n of order) {
				if (!water[n]) { F[n] = 0; continue; }
				const i = n % W, j = (n - i) / W, x = i - dx * c, y = j - dz * c;
				if (x < 0 || y < 0 || x > W - 1 || y > H - 1) { F[n] = outside + c * cell; continue; }
				const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
				const v = (F[y0 * W + x0] * (1 - fx) + F[y0 * W + x1] * fx) * (1 - fy) + (F[y1 * W + x0] * (1 - fx) + F[y1 * W + x1] * fx) * fy;
				F[n] = v + c * cell;
			}
			if (write) {
				const h = tex.b.image.data;
				for (let n = 0; n < N; n++) h[n * 4 + 1] = half(Math.min(60000, F[n]));
				tex.b.needsUpdate = true;
			}
			return F;
		},
		sample(x, z) {
			const i = Math.floor((x - minX) / cell), j = Math.floor((z - minZ) / cell);
			if (i < 0 || j < 0 || i >= W || j >= H) return null;
			const n = j * W + i; return { water: water[n], sdf: sdf[n], depth: depth[n], steep: st2[n], ground: ground[n] };
		},
		dispose() { tex.a.dispose(); tex.b.dispose(); },
	};
	return shore;
}

// ---------------------------------------------------------------- TSL over the field

export function shoreNodes(shore, U) {
	const tA = texture(shore.tex.a), tB = texture(shore.tex.b), b = uniform(shore.bounds), level = float(shore.level);
	const at = (p) => {
		const uv = p.xz.sub(b.xy).div(b.zw);
		const inside = step(0, uv.x).mul(step(uv.x, 1)).mul(step(0, uv.y)).mul(step(uv.y, 1));
		const a = tA.sample(uv).level(0), c = tB.sample(uv).level(0);
		// outside the field: open water far from any shore (the sea) or plain land (a lake's surroundings)
		return { uv, inside, sdf: mix(float(shore.open ? -500 : 500), a.x, inside), depth: mix(float(shore.open ? 200 : 0), a.y, inside),
			gx: a.z, gz: a.w, steep: c.x.mul(inside), fetch: mix(float(5000), c.y, inside) };
	};
	// the signed distance alone (one tap), for passes that only need where the water is
	const sdfAt = (p) => { const uv = p.xz.sub(b.xy).div(b.zw); return tA.sample(uv).level(0).x.max(float(-1e4)); };
	return {
		at, sdfAt, level,
		// wavelets running in toward the shore (lakes; the sea adds its breakers on top). energy: metres of lap height.
		lapping(C, energy) {
			const s = at(C.wp);
			const near = exp(s.sdf.div(1.3)).mul(step(s.sdf, 0.5)).toVar();   // ~1.3 m into the water
			const k = float(2 * Math.PI / 0.55), w = float(Math.sqrt(9.81 * 2 * Math.PI / 0.55));   // 0.55 m wavelets
			// they come in groups along the shore: patchy, never a regular set of rings
			const n1 = C.detail.sample(C.wp.xz.div(5.3)).level(0).a, n2 = C.detail.sample(C.wp.xz.div(1.9).add(0.37)).level(0).a;
			const breakup = smoothstep(0.35, 0.7, n1).mul(n2.mul(0.8).add(0.4));
			const ph = s.sdf.mul(k).sub(C.time.mul(w)).add(C.macro.mul(6)).add(n2.mul(4));
			const a = energy.mul(0.5).mul(near).mul(breakup).toVar();   // lap = wave height, so amplitude is half
			const slope = vec2(s.gx, s.gz).mul(a.mul(k).mul(cos(ph))).mul(smoothstep(0.25, 0.04, C.fp));
			const swash = energy.mul(sin(C.time.mul(w.mul(0.5)).add(C.macro.mul(9))).mul(0.5).add(0.5));
			// foam: a broken line where the water meets the shore, wider and whiter on rock
			const line = smoothstep(-0.9, -0.05, s.sdf).mul(smoothstep(0.6, -0.05, s.sdf));
			const rock = s.steep.mul(exp(s.sdf.div(1.5))).mul(smoothstep(0.5, -0.2, s.sdf));
			// the wash: the sheet of the last wave slides up and back (a 7 s breath, each stretch of shore on its own phase) as lace: broken by two noises, thick at its edge, thinning out to sea
			const reach = sin(C.time.mul(0.9).add(C.macro.mul(9))).mul(0.5).add(0.5).mul(1.5).add(0.9).toVar();
			const lace = smoothstep(0.34, 0.66, n1.mul(0.35).add(n2.mul(0.65))).toVar();
			const edgeW = smoothstep(reach.negate(), reach.mul(-0.25), s.sdf).mul(smoothstep(0.3, -0.12, s.sdf));
			const washF = edgeW.mul(lace.mul(0.75).add(smoothstep(-0.45, -0.02, s.sdf).mul(0.55)));
			const foam = line.mul(0.35).add(rock.mul(0.8)).mul(U.shoreFoam).mul(energy.mul(12).add(0.15).min(1.5)).add(washF.mul(U.shoreFoam.max(0.6)));
			return { slope, foam, swash, s };
		},
		// the ground's wet band above the waterline: swash = metres the water currently reaches above `level`
		wet(p, swash = float(0)) {
			const s = at(p), h = p.y.sub(level);
			const n = mx_noise_float(p.xz.mul(0.31)).mul(0.5).add(0.5);
			const top = U.wet.mul(n.mul(0.8).add(0.6)).add(swash.mul(1.4));
			const near = smoothstep(14, 2, s.sdf);
			const wet = smoothstep(top, swash.mul(0.5), h).pow(0.6).mul(near);
			const fresh = smoothstep(swash.add(0.03), swash.mul(0.4), h).mul(near);
			return vec2(wet, fresh);
		},
	};
}

// ---------------------------------------------------------------- the ground

// Voronoi with the cell's own random id: x = F1, y = F2, z = id (0..1)
const h2 = (v) => fract(sin(dot(v, vec2(127.1, 311.7))).mul(43758.5453));
export const voronoi = Fn(([p]) => {
	const i = floor(p), f = fract(p);
	const d1 = float(8).toVar(), d2 = float(8).toVar(), id = float(0).toVar();
	Loop({ start: -1, end: 2, name: 'gy' }, ({ gy }) => {
		Loop({ start: -1, end: 2, name: 'gx' }, ({ gx }) => {
			const g = vec2(float(gx), float(gy)), c = i.add(g);
			const r = g.add(vec2(h2(c), h2(c.add(17.3)))).sub(f);
			const d = dot(r, r);
			const closer = step(d, d1);
			d2.assign(mix(min(d2, d), d1, closer)); id.assign(mix(id, h2(c.add(5.1)), closer)); d1.assign(min(d1, d));
		});
	});
	return vec3(sqrt(d1), sqrt(d2), id);
});

// opts: swash (node or fn(p): metres the water reaches above level now), sand (vec3 node), rockTint, glow (fn(p) or
// vec3 node), beach ('sand' | 'pebbles' | 'mixed') or kind (fn(p) -> 0 sand .. 1 pebbles), grass (bool),
// wetExtra (fn(p) -> 0..1: more wetness, e.g. a waterfall's spray)
export function groundMaterial(shore, U, o = {}) {
	const N = shoreNodes(shore, U), m = new THREE.MeshStandardNodeMaterial();
	const p = positionWorld, nY = normalWorld.y, s = N.at(p), h = p.y.sub(N.level);
	const wet0 = N.wet(p, typeof o.swash === 'function' ? o.swash(p) : (o.swash ?? float(0)));
	// extra wetness from elsewhere (a waterfall's spray, a river's banks): 0..1
	const wx = o.wetExtra ? o.wetExtra(p) : null;
	const wet = wx ? vec2(max(wet0.x, wx), max(wet0.y, wx.mul(0.8))) : wet0;
	const n1 = mx_fractal_noise_float(p.xz.mul(0.09), 4).mul(0.5).add(0.5);
	const sandC = o.sand ?? vec3(0.78, 0.69, 0.53), sand = sandC.mul(mx_noise_float(p.xz.mul(0.7)).mul(0.1).add(0.95)).mul(mx_noise_float(p.xz.mul(19)).mul(0.06).add(0.97));
	// sand ripples under the water: crests along the shore, ~0.12 m apart
	const rip = sin(s.sdf.mul(48).add(mx_noise_float(p.xz.mul(0.8)).mul(5))).mul(0.5).add(0.5).mul(smoothstep(0.3, -0.6, h)).mul(smoothstep(-9, -2.5, h).oneMinus().mul(0.6).add(0.4));
	const peb = voronoi(p.xz.mul(vec2(10.5, 11.3))), cob = voronoi(p.xz.mul(vec2(3.6, 4.1)).add(5.7));
	const tone = (id) => mix(mix(vec3(0.2, 0.19, 0.18), vec3(0.5, 0.47, 0.42), id.fract()), mix(vec3(0.42, 0.33, 0.25), vec3(0.3, 0.33, 0.36), id.mul(7.3).fract()), id.mul(3.1).fract().mul(0.6));
	const shade = (v) => smoothstep(0.85, 0.0, v.x).mul(0.35).add(0.65).mul(smoothstep(0.0, 0.1, v.y.sub(v.x)).mul(0.55).add(0.45));
	const cobbly = smoothstep(0.45, 0.7, mx_noise_float(p.xz.mul(0.21)).mul(0.5).add(0.5));
	const pebbles = mix(tone(peb.z).mul(shade(peb)), tone(cob.z).mul(shade(cob)), cobbly).mul(0.82);
	const kind = o.kind ? o.kind(p) : o.beach === 'pebbles' ? float(1) : o.beach === 'sand' ? float(0) : smoothstep(0.35, 0.75, mx_noise_float(p.xz.mul(0.012).add(3.3)).mul(0.5).add(0.5));
	const rockC = mix(vec3(0.36, 0.34, 0.31), vec3(0.55, 0.52, 0.47), mx_fractal_noise_float(p.xyz.mul(0.25), 3).mul(0.5).add(0.5)).mul(o.rockTint ?? vec3(1));
	const grass = mix(vec3(0.15, 0.21, 0.07), vec3(0.3, 0.31, 0.12), n1).mul(mx_noise_float(p.xz.mul(1.7)).mul(0.15).add(0.92));
	const soil = mix(vec3(0.28, 0.22, 0.15), vec3(0.38, 0.33, 0.25), n1);
	const shoreN = mx_noise_float(p.xz.mul(0.37)).mul(0.6);
	const beachBand = smoothstep(2.2, 0.8, h.add(shoreN)).max(smoothstep(6, 2, s.sdf.add(shoreN.mul(4))));
	const beach = mix(sand.mul(rip.mul(0.12).add(0.94)), pebbles, kind);
	let col = o.grass === false ? soil : mix(grass, soil, smoothstep(0.9, 0.78, nY));
	col = mix(col, beach, beachBand);
	col = mix(col, rockC, smoothstep(0.72, 0.55, nY));
	// relief: pebbles domed, sand rippled; rock left to its geometry
	const relief = mix(rip.mul(0.25), mix(peb.x.mul(peb.x).oneMinus().mul(0.3), cob.x.mul(cob.x).oneMinus(), cobbly), kind).mul(beachBand).mul(smoothstep(0.55, 0.72, nY));
	m.normalNode = bumpMap(relief, 0.05);
	// wet: sand darkens most (0.45), pebbles and rock a little less; freshly wet glints
	const dark = mix(float(0.45), float(0.55), kind.max(smoothstep(0.72, 0.55, nY)));
	m.colorNode = col.mul(mix(float(1), dark, wet.x));
	m.roughnessNode = mix(mix(float(0.95), float(0.8), beachBand), float(0.35), wet.x).mul(mix(float(1), float(0.35), wet.y));
	if (o.glow) m.emissiveNode = (typeof o.glow === 'function' ? o.glow(p) : o.glow).mul(col);
	m.userData.shore = N;
	return m;
}
