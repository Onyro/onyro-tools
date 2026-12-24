// water-lake.js: lakes. Still water that mirrors its shores when calm; wind ripples that grow with the open water upwind and leave the lee of a shore glassy; cat's paws (gust patches) racing downwind; wavelets lapping the shore; reeds and lily pads; mist lying on the water at dawn. The water itself is the one water (water-river.js waterMaterial), extended through its `surface` hooks: no second water shader. What it does - createLake(env, { level, heightAt, bounds, seed, knobs, tier }): bakes the shore field (shoreline.js) for the basin connected to `seed` below `level` (any ground: the shoreline follows heightAt), crops to the water, builds a grid mesh over the water and a little under the shore (the edge fades by depth, so there is no hard line), and gives it the one water in the wind frame (ripples run downwind, crests across it). - The ripple height follows the wind (0 = a perfect mirror), the fetch (metres of open water upwind: calm in the lee, `shelter`) and the gusts (two drifting noise layers, `gusts` and `gustSize`: dark patches of ripples between calm). Small wavelets (`lap`) run in toward the shore and break into a thin foam line, more on rock. - Reflections: a lake is one plane, so the planar mirror is exact: lakes drop SSR and render the mirror sharper (TIERS.lakeMirrorScale: 0.5 desktop, 0.75 high). Phones keep the sky only. - Members: reeds (clumps in the shallows, swaying with the wind and its gusts; some bulrush heads) and lily pads (in calm, sheltered shallows; a few flowers), each one merged geometry (one draw call each). - Mist: one pass (the back faces of a box round the lake) that ray-marches a slab over the water (`mistHeight`), thickest low down and over the water, drifting with the wind, lit by the sun with forward scattering (it glows toward a low sun). Off (not drawn) when `mist` is 0. Interface createLake(env, { level, heightAt, bounds: [minX, minZ, sizeX, sizeZ], seed: [x, z], knobs, tier, debug, sources, tierOverride }) (tierOverride merges over the water tier, e.g. { mirror: 'sky' } for a small or far lake: no mirror pass; the seed must lie under `level`, and `level` a little below the basin's spill point, or the flood leaks out) (sources = how many impact lines, e.g. a waterfall landing: setSource(i, { a: [x, z], b: [x, z], r, power }) makes the water boil, foam, glow with bubbles, drift outward and send out rings there; `boil` scales it) -> { group, setSource, mesh, water, shore, nodes (shoreNodes), reeds, lilies, members ({ reeds, lilies }: per stem / pad slots: count, position(i), seed(i), tint(i), setTint(i, [r, g, b]); rebuilt when the reeds or lilies knob changes), mist, samples, level, swash(p) -> TSL metres the lapping reaches above the level (for groundMaterial), set(knobs), update(camera, { dt }), rebuildMembers(), dispose() } env as in waterMaterial. The mist and the lily pads stay out of the planar mirror (markMirror false). Draw order: water 10 (opaque), mist 30 (transparent, a box round the lake drawn from inside; warm it by drawing a frame, never compileAsync). Credits: fetch-limited wind waves (the lee stays calm): JONSWAP / Hasselmann et al. 1973 (method). Mist phase function: Henyey & Greenstein 1941. Code:

import * as THREE from 'three';
import { createGridChunks } from '../../speed/view-grid.js';
import { heartbeat } from '../../speed/view-water.js';
import {
	Fn, Loop, uniform, sqrt, log, screenCoordinate, vec2, vec3, vec4, float, int, mix, smoothstep, clamp, max, min, exp, sin, cos, abs, sign, pow, dot,
	normalize, length, texture, attribute, positionGeometry, cameraPosition, cameraWorldMatrix, cameraProjectionMatrixInverse,
	screenUV, viewportDepthTexture, getViewPosition, hash, fract, positionWorld, normalWorld, mx_noise_float,
} from 'three/tsl';
import { step } from 'three/tsl';
import { waterMaterial } from './water-river.js';
import { markMirror, effectDepth } from './water-mirror.js';
import { bakeShore, shoreNodes } from './shoreline.js';
import { TIERS, knobsFor } from './water-knobs.js';
import { HASHES, noise2 as noise2S } from '../../attrs/noise.js';

function rng(seed) {
	let s = seed >>> 0 || 1;
	return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296);
}
const CITYK = HASHES.cityK();
function vnoise(x, z, s = 1) { return noise2S(x, z, CITYK, s); }
const windVec = (U) => { const a = U.windDir.mul(Math.PI / 180); return vec2(sin(a), cos(a)); };

export function createLake(env, { level, heightAt, bounds, seed, knobs: kIn, tier: tierName = 'desktop', debug = false, sources = 0, tierOverride = {} }) {
	if (!(heightAt(seed[0], seed[1]) < level)) throw new Error(`createLake: the seed (${seed}) is not under the water (ground ${heightAt(seed[0], seed[1]).toFixed(2)} m, level ${level} m)`);
	// impact sources (a waterfall landing): line segments a-b with a radius and a power, set later with setSource()
	// SRC[i].ab: .x .y = a (x, z), .z .w = b (x, z): the impact line's ends, m, world, written by setSource, read by the lake surface hooks
	// SRC[i].rp: .x = r, impact radius, m, 0.5..10; .y = power (new), impact strength, 0..3 (0 = off), written by setSource, read by the lake surface hooks
	const SRC = Array.from({ length: sources }, () => ({ ab: uniform(new THREE.Vector4(0, 0, 0, 0)), rp: uniform(new THREE.Vector2(1, 0)) }));
	const knobs = Object.assign(knobsFor('alpine'), kIn);
	const tier = TIERS[tierName];
	// ---- the shore: a coarse pass finds the water, a fine pass over the water and its shores
	/* the coarse shore keeps 256 cells across a big lake, never finer than the fine bake's 0.5 m (a small lake asked 65,000 heights at 16 cm) */
	const coarse = bakeShore({ heightAt, level, bounds, cell: Math.max(0.5, Math.max(bounds[2], bounds[3]) / 256), seed });
	const e = coarse.extent, pad = 36;
	if (!isFinite(e.minX)) throw new Error('createLake: no water found round the seed at this level');
	const fb = [e.minX - pad, e.minZ - pad, e.maxX - e.minX + 2 * pad, e.maxZ - e.minZ + 2 * pad];
	coarse.dispose();
	const shore = bakeShore({ heightAt, level, bounds: fb, cell: Math.max(0.5, Math.max(fb[2], fb[3]) / 384), seed });
	shore.fetch(knobs.windDir);
	let fetchDir = knobs.windDir;

	// ---- the water: the one material, in the wind frame, with the lake's hooks
	let nodes = null;
	const surface = (U) => {
		nodes = shoreNodes(shore, U);
		const wv = windVec(U);
		let windAt = null, lapAt = null;
		const lap = (C) => lapAt ??= nodes.lapping(C, U.lap.mul(U.wind.div(6).add(0.4)));
		const wind = (C) => windAt ??= (() => {
				const w = U.wind;
				const base = clamp(w.div(3.5), 0, 3).pow(0.85);
				// cat's paws: two layers of patches drifting downwind (q.x runs along the wind)
				const drift = C.time.mul(w.mul(0.55).add(0.25));
				const gq = vec2(C.q.x.sub(drift), C.q.y.mul(0.6)).div(U.gustSize);
				const n = C.detail.sample(gq.mul(0.37)).level(0).a.mul(0.62).add(C.detail.sample(gq.mul(1.17).add(vec2(0.41, 0.13)).sub(vec2(C.time.mul(0.004), 0))).level(0).a.mul(0.38));
				const g = smoothstep(0.44, 0.72, n);
				const gust = mix(float(1), g.mul(1.8).add(0.03), U.gusts);
				// the lee: ripples need open water upwind to grow
				const F = nodes.at(C.wp).fetch;
				const lee = mix(float(1), smoothstep(3, w.mul(14).add(25), F), U.shelter);
				return base.mul(gust).mul(lee).add(0.012).toVar();
			})();
		// impacts: distance to each source line, the direction away from it, and how hard it lands
		let impAt = null;
		const imp = (C) => impAt ??= (() => {
			let boil = float(0), radial = vec2(0), near = float(0), ring = vec2(0), rough = float(0);
			for (const S of SRC) {
				const A = S.ab.xy, B = S.ab.zw, ab = B.sub(A), t = clamp(dot(C.wp.xz.sub(A), ab).div(dot(ab, ab).max(1e-4)), 0, 1);
				const off = C.wp.xz.sub(A.add(ab.mul(t))), d = length(off).toVar(), r = S.rp.x, pw = S.rp.y.mul(U.boil);
				const dir = off.div(d.max(1e-3));
				const close = exp(d.negate().div(r.mul(1.3))).toVar();
				boil = boil.add(pw.mul(close.add(exp(d.negate().div(r.mul(4))).mul(0.4))));
				radial = radial.add(dir.mul(pw.mul(exp(d.negate().div(r.mul(5)))).mul(1.4)));
				near = near.add(pw.mul(close));
				// rings running out from the impact (1.2 m waves, deep-water speed), broken up
				const kk = 2 * Math.PI / 1.2, ww = Math.sqrt(9.81 * kk);
				const a = pw.mul(0.05).mul(exp(d.negate().div(r.mul(7)))).mul(smoothstep(0, r, d));
				ring = ring.add(dir.mul(a.mul(kk).mul(cos(d.mul(kk).sub(C.time.mul(ww)).add(C.macro.mul(5))))));
				rough = rough.add(pw.mul(close).mul(0.02));
			}
			return { boil: boil.toVar(), radial: radial.toVar(), near: near.toVar(), ring: ring.toVar(), rough };
		})();
		const has = SRC.length > 0;
		return {
			dir: wv, skyMix: 3,
			amp: (C) => has ? wind(C).add(imp(C).boil.mul(2.2)) : wind(C),
			// sub-pixel ripples (Cox & Munk 1954: slope variance 0.003 + 0.00512 U) blur and smear the reflection
			rough2: (C) => float(0.00512).mul(U.wind).add(0.003).mul(wind(C).min(1.5)).mul(0.6).add(has ? imp(C).rough : 0),
			streak: (C) => sqrt(float(0.00512).mul(U.wind).add(0.003).mul(wind(C).min(1.5))).mul(0.09),
			drift: (C) => { const d = vec2(U.wind.mul(0.03).add(0.3), 0).mul(smoothstep(0.05, 0.6, U.wind)); if (!has) return d; const r = imp(C).radial; return d.add(vec2(dot(r, C.T), dot(r, C.Nn))); },
			slope: (C) => has ? lap(C).slope.add(imp(C).ring) : lap(C).slope,
			foam: (C) => has ? lap(C).foam.add(imp(C).boil.mul(smoothstep(0.25, 0.75, C.detail.sample(C.wp.xz.div(3.1).add(C.time.mul(0.03))).level(0).a.add(imp(C).near.mul(0.3))))) : lap(C).foam,
			// the bubble plume under the impact: pale turquoise light from inside the water
			emit: has ? (C) => vec3(0.55, 0.82, 0.8).mul(C.light).mul(imp(C).near.min(2)).mul(0.22) : undefined,
		};
	};
	const water = waterMaterial(env, knobs, {
		tier: tierName, frame: 'wind', surface, debug,
		tierOverride: { ssr: false, mirror: tier.lakeMirror, mirrorScale: tier.lakeMirrorScale, ...tierOverride },
	});
	const U = water.uniforms;

	// ---- the mesh: a grid over the water and a margin under the shore
	const step = Math.max(0.75, Math.min(3, Math.max(fb[2], fb[3]) / 220));
	const nx = Math.ceil(fb[2] / step) + 1, nz = Math.ceil(fb[3] / step) + 1;
	const pos = new Float32Array(nx * nz * 3), dep = new Float32Array(nx * nz), keepV = new Uint8Array(nx * nz);
	for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
		const x = fb[0] + i * step, z = fb[1] + j * step, n = j * nx + i, s = shore.sample(x, z);
		pos[n * 3] = x; pos[n * 3 + 1] = level; pos[n * 3 + 2] = z;
		dep[n] = level - heightAt(x, z); keepV[n] = s && s.sdf < 2.5 ? 1 : 0;
	}
	/* the grid is blocks of about 48 m (sdk/src/speed/view-grid.js), each its own mesh with three levels, drawn only inside the widened frustum; ?viewwater=0 = one whole grid */
	const quadKeep = (i, j) => { const a = j * nx + i; return (keepV[a] | keepV[a + 1] | keepV[a + nx] | keepV[a + nx + 1]) === 1; };
	const chunked = createGridChunks({ pos, attrs: { aDepth: { array: dep, item: 1 } }, nx, nz, step, keep: quadKeep, attach: (m) => water.attach(m), name: 'lake-water' });
	const group = new THREE.Group(); group.add(chunked.group);
	const mesh = heartbeat(THREE, chunked.chunks[0].geo, (m) => water.attach(m), 'lake-water-tick'); group.add(mesh);   /* the update hook rides on this mesh (web/landscape.js hookTick) */
	const cx = (e.minX + e.maxX) / 2, cz = (e.minZ + e.maxZ) / 2;
	const samples = [{ x: cx, y: level, z: cz, nx: 0, ny: 1, nz: 0 }];

	// ---- members
	const membersGroup = new THREE.Group(); group.add(membersGroup);
	const memberMats = makeMemberMaterials(U, level);
	let reeds = null, lilies = null;
	function rebuildMembers() {
		for (const m of [reeds, lilies]) if (m) { membersGroup.remove(m); m.geometry.dispose(); }
		reeds = buildReeds(shore, heightAt, level, water.knobs.reeds, memberMats.reed);
		lilies = buildLilies(shore, level, water.knobs.lilies, memberMats);
		if (reeds) membersGroup.add(reeds);
		if (lilies) { membersGroup.add(lilies); markMirror(lilies, false); }
	}
	rebuildMembers();

	// ---- mist
	const mist = makeMist(U, nodes, level, tier.mistSteps, fb);
	group.add(mist); markMirror(mist, false);
	mist.visible = water.knobs.mist > 0;

	const swash = (p) => U.lap.mul(U.wind.div(6).add(0.4)).mul(sin(U.time.mul(2.6).add(mx_noise_float(p.xz.mul(0.4)).mul(6))).mul(0.5).add(0.5));
	return {
		group, mesh, water, shore, nodes, get reeds() { return reeds; }, get lilies() { return lilies; },
		get members() { return { reeds: memberSlots(reeds), lilies: memberSlots(lilies) }; }, mist, samples, level, swash,
		knobs: water.knobs, bank: {
			wet: (p) => nodes.wet(p, swash(p)),
			// the light a glowing lake gives its shores (Onyro waters): falls off with distance from the water and height above it
			glow: (p) => { const s = nodes.at(p); return U.glowColor.mul(U.glow).mul(exp(max(s.sdf, 0).negate().div(U.glowReach))).mul(exp(max(p.y.sub(level), 0).negate().div(U.glowReach.mul(0.6)))); },
		},
		set(k) {
			water.set(k);
			if (k.windDir !== undefined && Math.abs(k.windDir - fetchDir) > 1.5) { shore.fetch(k.windDir); fetchDir = k.windDir; }
			if (k.mist !== undefined) mist.visible = k.mist > 0;
			if (k.reeds !== undefined || k.lilies !== undefined) rebuildMembers();
		},
		update(camera, { dt } = {}) { chunked.pick(camera); water.update({ dt, camera, samples }); },
		setSource(i, { a, b, r = 1, power = 1 }) { SRC[i].ab.value.set(a[0], a[1], b[0], b[1]); SRC[i].rp.value.set(r, power); },
		rebuildMembers,
		dispose() { chunked.dispose(); mesh.geometry.dispose(); water.material.dispose(); water.mirror?.dispose(); shore.dispose(); reeds?.geometry.dispose(); lilies?.geometry.dispose(); mist.geometry.dispose(); },
	};
}

// ---------------------------------------------------------------- members: reeds and lily pads

function makeMemberMaterials(U, level) {
	const wv = windVec(U);
	// reeds bend downwind with the wind and its gusts, and flutter; aBase = the stem's foot, aH = 0 foot .. 1 tip
	const reed = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.75 });
	{
		const base = attribute('aBase', 'vec3'), hgt = attribute('aH', 'float'), id = attribute('aId', 'float');
		const gust = mx_noise_float(vec3(base.x.mul(0.06), base.z.mul(0.06), U.time.mul(0.35))).mul(0.5).add(0.5);
		const push = clamp(U.wind.div(9), 0, 1.4).mul(gust.mul(0.8).add(0.35));
		const flutter = sin(U.time.mul(id.mul(1.7).add(2.3)).add(id.mul(40))).mul(0.06).mul(smoothstep(0.3, 4, U.wind).add(0.25));
		const bend = push.mul(0.45).add(flutter).mul(hgt.mul(hgt)).mul(attribute('aLen', 'float'));
		const side = vec2(wv.y.negate(), wv.x).mul(flutter.mul(0.6));
		reed.positionNode = positionGeometry.add(vec3(wv.x.mul(bend).add(side.x), bend.mul(bend).mul(-0.25), wv.y.mul(bend).add(side.y)));
		const tone = fract(id.mul(7.13));
		const green = mix(vec3(0.16, 0.24, 0.07), vec3(0.3, 0.33, 0.12), tone);
		const straw = mix(vec3(0.48, 0.4, 0.22), vec3(0.36, 0.28, 0.15), tone);
		const head = attribute('aHead', 'float');
		const col = mix(mix(green, straw, smoothstep(0.55, 1, hgt).mul(tone.mul(0.6).add(0.2))), vec3(0.24, 0.13, 0.06), head);
		// darker and wetter where it stands in the water
		reed.colorNode = col.mul(attribute('tint', 'vec3')).mul(mix(float(0.55), float(1), smoothstep(level - 0.05, level + 0.15, positionWorld.y)));
	}
	const pad = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
	{
		const kind = attribute('aKind', 'float'), id = attribute('aId', 'float'), r = attribute('aR', 'float');
		const tone = fract(id.mul(3.7));
		const leaf = mix(vec3(0.09, 0.2, 0.05), vec3(0.2, 0.3, 0.07), tone).mul(sin(r.mul(30)).mul(0.04).add(0.98));
		const veins = smoothstep(0.85, 1, cos(attribute('aA', 'float').mul(22)).mul(0.5).add(0.5)).mul(0.06);
		const petal = mix(vec3(0.95, 0.75, 0.85), vec3(0.97, 0.95, 0.92), step01(fract(id.mul(5.1)), 0.5));
		const centre = vec3(0.95, 0.75, 0.15);
		pad.colorNode = mix(leaf.add(veins).mul(mix(float(1), float(0.6), smoothstep(0.85, 1, r))), mix(petal, centre, smoothstep(0.3, 0.1, r)), kind).mul(attribute('tint', 'vec3'));
		pad.roughnessNode = mix(float(0.35), float(0.6), kind);
	}
	return { reed, pad };
}
const step01 = (x, e) => smoothstep(e - 0.01, e + 0.01, x);

// Per-member slots over a merged reeds or lilies mesh (one entry per stem or pad): read its seed and position, read and set
// its tint. Merged meshes keep the draw count at one; each member owns a contiguous vertex range.
function memberSlots(mesh) {
	if (!mesh) return null;
	const R = mesh.userData.ranges, g = mesh.geometry, tint = g.attributes.tint, seed = g.attributes.aId;
	return {
		count: R.length,
		position: (i) => [R[i][2], R[i][3]],
		seed: (i) => seed.getX(R[i][0]),
		tint: (i) => [tint.getX(R[i][0]), tint.getY(R[i][0]), tint.getZ(R[i][0])],
		setTint(i, [r, gg, b]) { const [s, n] = R[i]; for (let k = s; k < s + n; k++) tint.setXYZ(k, r, gg, b); tint.needsUpdate = true; },
	};
}

function buildReeds(shore, heightAt, level, density, mat) {
	if (density <= 0.001) return null;
	const r = rng(91), clumps = [];
	const { W, H, cell, bounds: b } = shore;
	/* the clumps by the water's size (a 30 m lake had 260 clumps, about 5,000 stems): about 2 per 10 m of shore, at most 260 */
	let wetCells = 0; for (let k = 0; k < shore.water.length; k++) wetCells += shore.water[k] ? 1 : 0;
	const want = Math.round(density * Math.min(260, 8 + Math.sqrt(wetCells) * shore.cell * 2.2));
	for (let n = 0; n < 40000 && clumps.length < want; n++) {
		const x = b.x + r() * b.z, z = b.y + r() * b.w, s = shore.sample(x, z);
		if (!s || s.depth < -0.15 || s.depth > 0.85 || s.steep > 0.4) continue;
		if (vnoise(x / 18, z / 18, 5) < 0.55 - density * 0.15) continue;
		clumps.push([x, z]);
	}
	void W; void H; void cell;
	const P = [], B = [], Hh = [], L = [], I = [], Hd = [], idx = [], ranges = [];
	let v = 0;
	const seg = 5;
	const stem = (x, z, y0, len, w, lean, ang, id, head) => {
		const ca = Math.cos(ang), sa = Math.sin(ang);
		const start = v;
		for (let k = 0; k <= seg; k++) {
			const t = k / seg, ww = w * (1 - t * 0.85), dx = lean * t * t * ca, dz = lean * t * t * sa, y = y0 + len * t;
			for (let c = 0; c < 3; c++) {
				const a = c / 3 * Math.PI * 2;
				P.push(x + dx + Math.cos(a) * ww, y, z + dz + Math.sin(a) * ww); B.push(x, y0, z); Hh.push(t); L.push(len); I.push(id); Hd.push(0); v++;
			}
		}
		for (let k = 0; k < seg; k++) for (let c = 0; c < 3; c++) {
			const a = start + k * 3 + c, b2 = start + k * 3 + (c + 1) % 3, cc = a + 3, d = b2 + 3;
			idx.push(a, b2, cc, b2, d, cc);
		}
		if (head) {   // a bulrush head: a short thick brown cylinder below the tip
			const hs = v, t0 = 0.72, t1 = 0.86;
			for (const t of [t0, t1]) for (let c = 0; c < 5; c++) {
				const a = c / 5 * Math.PI * 2, dx = lean * t * t * ca, dz = lean * t * t * sa;
				P.push(x + dx + Math.cos(a) * w * 2.6, y0 + len * t, z + dz + Math.sin(a) * w * 2.6); B.push(x, y0, z); Hh.push(t); L.push(len); I.push(id); Hd.push(1); v++;
			}
			for (let c = 0; c < 5; c++) { const a = hs + c, b2 = hs + (c + 1) % 5; idx.push(a, b2, a + 5, b2, b2 + 5, a + 5); }
		}
		ranges.push([start, v - start, x, z]);
	};
	let id = 0;
	for (const [cx, cz] of clumps) {
		const count = 8 + Math.floor(r() * 22 * (0.5 + density));
		for (let k = 0; k < count; k++) {
			const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (0.5 + r() * 0.9);
			const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, g = heightAt(x, z);
			if (level - g > 1.0) continue;
			const len = (level - g) + 0.9 + r() * 1.3;
			stem(x, z, g - 0.05, len, 0.006 + r() * 0.006, (r() - 0.3) * 0.35, r() * 6.28, (id++ % 997) / 997, r() < 0.18);
		}
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
	// aBase: rest (Houdini), the stem's foot, m, world (x, y, z), written here, read by the reed shader (gust noise lookup)
	// aH: curveu (Houdini), 0 at the foot .. 1 at the tip, read by the reed shader (bend grows with aH², colour)
	// aLen: length (new), stem length, m, 0.9..~3.2, read by the reed shader (bend scale)
	// aId: seed (ours), per stem, 0..1, read by the reed shader (flutter phase, tone); exposed through lake.members.reeds
	// aHead: head (new), 1 on a seed head's vertices, 0 on the stem, read by the reed shader (brown head)
	// tint: tint (ours), per stem colour multiplier (r, g, b), 0..2, default 1, set by lake.members.reeds.setTint, read by the reed shader
	geo.setAttribute('aBase', new THREE.Float32BufferAttribute(B, 3));
	geo.setAttribute('aH', new THREE.Float32BufferAttribute(Hh, 1));
	geo.setAttribute('aLen', new THREE.Float32BufferAttribute(L, 1));
	geo.setAttribute('aId', new THREE.Float32BufferAttribute(I, 1));
	geo.setAttribute('aHead', new THREE.Float32BufferAttribute(Hd, 1));
	geo.setAttribute('tint', new THREE.Float32BufferAttribute(new Float32Array(v * 3).fill(1), 3));
	geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
	const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.name = 'reeds'; m.frustumCulled = false;
	m.userData.count = id; m.userData.ranges = ranges;
	return m;
}

function buildLilies(shore, level, density, mats) {
	if (density <= 0.001) return null;
	const r = rng(57), P = [], K = [], I = [], R = [], A = [], idx = [], ranges = [];
	const b = shore.bounds;
	let v = 0, pads = 0;
	/*
 * a few colonies, each round a sheltered shallow spot (little open water upwind, 0.4 to
 * 1.6 m deep, near a shore), the pads thick at the colony's heart and thinning out; their number by the water's area, so a small lake has two or three, a big one more
 */
	const F = shore.fetch(200, { write: false });
	let wetCells = 0; for (let k = 0; k < shore.water.length; k++) wetCells += shore.water[k] ? 1 : 0;
	const area = wetCells * shore.cell * shore.cell, nCol = Math.max(1, Math.min(9, Math.round(density * (1 + Math.sqrt(area) / 14)))), cols = [];
	for (let n = 0; n < 6000 && cols.length < nCol; n++) {
		const x = b.x + r() * b.z, z = b.y + r() * b.w, i = Math.floor((x - b.x) / shore.cell), j = Math.floor((z - b.y) / shore.cell), s = shore.sample(x, z);
		if (!s || !s.water || s.depth < 0.4 || s.depth > 1.6 || s.sdf < -9) continue;
		if (F[j * shore.W + i] > 25 + n / 150) continue;
		if (cols.some((q) => Math.hypot(q[0] - x, q[1] - z) < 7)) continue;
		cols.push([x, z, 1.4 + r() * 2.6 * Math.min(1.5, density * 2)]);
	}
	const want = Math.round(cols.reduce((a, q) => a + q[2] * q[2] * 3.2, 0));
	for (let n = 0; n < 60000 && pads < want && cols.length; n++) {
		const q = cols[Math.floor(r() * cols.length)], ga = r() * Math.PI * 2, gd = q[2] * Math.sqrt(-2 * Math.log(Math.max(1e-4, r()))) * 0.6, x = q[0] + Math.cos(ga) * gd, z = q[1] + Math.sin(ga) * gd;
		const s = shore.sample(x, z);
		if (!s || !s.water || s.depth < 0.3 || s.depth > 2.2) continue;
		const rad = 0.13 + r() * 0.22, rot = r() * Math.PI * 2, notch = 0.32, seg = 14;
		const y = level + 0.018 + r() * 0.004, tilt = (r() - 0.5) * 0.04, id = (pads++ % 991) / 991;
		const cv = v;
		P.push(x, y, z); K.push(0); I.push(id); R.push(0); A.push(0); v++;
		for (let k = 0; k <= seg; k++) {
			const a = rot + notch / 2 + (Math.PI * 2 - notch) * k / seg, rr = rad * (1 + 0.04 * Math.sin(k * 2.3 + id * 9));
			P.push(x + Math.cos(a) * rr, y + Math.cos(a) * rr * tilt, z + Math.sin(a) * rr); K.push(0); I.push(id); R.push(1); A.push(a - rot); v++;
		}
		for (let k = 0; k < seg; k++) idx.push(cv, cv + 2 + k, cv + 1 + k);
		if (r() < 0.1) {   // a flower: two rings of pointed petals and a gold centre
			const fv = v, fy = y + 0.03;
			P.push(x, fy + 0.02, z); K.push(1); I.push(id); R.push(0); A.push(0); v++;
			for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 8; k++) {
				const a = (k + ring * 0.5) / 8 * Math.PI * 2, rr = 0.07 - ring * 0.02, lift = 0.02 + ring * 0.03;
				const b0 = v;
				P.push(x + Math.cos(a - 0.18) * 0.012, fy, z + Math.sin(a - 0.18) * 0.012, x + Math.cos(a) * rr, fy + lift, z + Math.sin(a) * rr, x + Math.cos(a + 0.18) * 0.012, fy, z + Math.sin(a + 0.18) * 0.012);
				K.push(1, 1, 1); I.push(id, id, id); R.push(0.4, 1, 0.4); A.push(0, 0, 0); v += 3;
				idx.push(b0, b0 + 2, b0 + 1);
			}
			void fv;
		}
		ranges.push([cv, v - cv, x, z]);
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
	// aKind: kind (new), 0 leaf pad, 1 flower, read by the pad shader
	// aId: seed (ours), per pad (its flower shares it), 0..1, read by the pad shader (tone, petal colour); exposed through lake.members.lilies
	// aR: radius (new), share of the pad's radius, 0 centre .. 1 rim (petals 0.4..1), read by the pad shader (rim darkening, flower centre)
	// aA: angle (new), angle around the pad from its notch, rad, 0..2π, read by the pad shader (veins)
	// tint: tint (ours), per pad colour multiplier (r, g, b), 0..2, default 1, set by lake.members.lilies.setTint, read by the pad shader
	geo.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1));
	geo.setAttribute('aId', new THREE.Float32BufferAttribute(I, 1));
	geo.setAttribute('aR', new THREE.Float32BufferAttribute(R, 1));
	geo.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1));
	geo.setAttribute('tint', new THREE.Float32BufferAttribute(new Float32Array(v * 3).fill(1), 3));
	geo.setIndex(idx); geo.computeVertexNormals();
	geo.computeBoundingSphere();
	const m = new THREE.Mesh(geo, mats.pad); m.receiveShadow = true; m.castShadow = false; m.name = 'lilies'; m.userData.count = pads; m.userData.ranges = ranges;
	return m;
}

// ---------------------------------------------------------------- mist

function makeMist(U, nodes, level, steps, fb) {
	// drawn as the back faces of a box round the lake and its slab, so only pixels that can see the mist pay for it
	const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide });
	mat.colorNode = Fn(() => {
		const d = effectDepth().sample(screenUV).x;
		const pv = getViewPosition(screenUV, d, cameraProjectionMatrixInverse);
		const pw = cameraWorldMatrix.mul(vec4(pv, 1)).xyz;
		const ro = cameraPosition, toP = pw.sub(ro), tScene = length(toP).toVar(), rd = toP.div(tScene).toVar();
		const top = float(level).add(U.mistHeight.mul(2.5));
		const dy = sign(rd.y).mul(max(abs(rd.y), 1e-4)).add(step0(rd.y).mul(1e-4));
		const t0 = float(level).sub(ro.y).div(dy), t1 = top.sub(ro.y).div(dy);
		const tin = max(min(t0, t1), 0).toVar(), tout = min(min(max(t0, t1), tScene), tin.add(450)).toVar();
		const seg = max(tout.sub(tin), 0).toVar();
		const n = int(float(steps)).mul(int(seg.greaterThan(0.01))).toVar();
		const dt = seg.div(float(steps)).toVar();
		const wv = windVec(U), drift = wv.mul(U.time.mul(U.wind.mul(0.25).add(0.15)));
		const sunD = env_sun_dir(U), sunC = env_sun_col(U), amb = env_amb(U);
		const cosT = dot(rd, sunD);
		const g = 0.6, hg = (gg) => float(1 - gg * gg).div(pow(float(1 + gg * gg).sub(cosT.mul(2 * gg)), 1.5)).mul(1 / (4 * Math.PI));
		const phase = hg(g).mul(0.7).add(hg(-0.2).mul(0.3));
		const sunUp = smoothstep(-0.04, 0.12, sunD.y);
		const light = U.mistColor.mul(amb).mul(0.95).add(sunC.mul(phase).mul(sunUp).mul(5)).toVar();
		// the height profile exp(-h / H) integrates in closed form along the ray; the footprint over the water and the
		// drifting noise are averaged over the samples, weighted by that profile
		const y0 = ro.y.add(rd.y.mul(tin)).sub(level);
		const kk = rd.y.div(U.mistHeight), ks = kk.mul(seg);
		const od = exp(y0.negate().div(U.mistHeight)).mul(mix(exp(ks.negate()).oneMinus().div(kk.add(step0(kk).mul(1e-6))), seg, step(abs(ks), 1e-3)));
		// samples placed at equal shares of that profile along the ray (importance sampling): they sit where the mist
		// is and move smoothly from pixel to pixel, so a few of them average without bands
		const span = exp(ks.negate()).oneMinus();
		const mSum = float(0).toVar();
		Loop({ start: int(0), end: n, type: 'int', condition: '<' }, ({ i }) => {
			const q = float(i).add(0.5).div(float(steps));
			const sExp = log(float(1).sub(q.mul(span)).max(1e-6)).negate().div(kk.add(step0(kk).mul(1e-6)));
			const t = tin.add(mix(sExp, q.mul(seg), step(abs(ks), 1e-3)).clamp(0, seg));
			const p = ro.add(rd.mul(t));
			const hgt = p.y.sub(level);
			const over = smoothstep(26, -14, nodes.sdfAt(p));
			const nA = U.__detail.sample(p.xz.sub(drift).div(46)).level(0).a, nB = U.__detail.sample(p.xz.sub(drift.mul(1.6)).div(13).add(vec2(hgt.mul(0.07), 0.3))).level(0).a;
			mSum.addAssign(over.mul(nA.mul(0.6).add(nB.mul(0.4)).sub(0.3).mul(2.2).clamp(0.05, 1.6)));
		});
		const wSum = float(steps);
		const T = exp(od.mul(mSum.div(wSum)).mul(U.mist).mul(0.07).negate());
		const L = light.mul(T.oneMinus());
		const alpha = T.oneMinus();
		return vec4(L.div(max(alpha, 1e-4)), alpha);
	})();
	const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat);
	m.position.set(fb[0] + fb[2] / 2, level - 0.5, fb[1] + fb[3] / 2);
	m.scale.set(fb[2] + 40, 1, fb[3] + 40);
	m.onBeforeRender = () => { m.scale.y = U.mistHeight.value * 2.5 + 1; };
	m.frustumCulled = false; m.renderOrder = 30; m.name = 'mist';
	return m;
}
const step0 = (x) => float(1).sub(abs(sign(x)));
// the mist reads the light the water uses (waterMaterial keeps env's nodes on U.__env)
const env_sun_dir = (U) => U.__env.sunDir, env_sun_col = (U) => U.__env.sunColor, env_amb = (U) => U.__env.ambient;
