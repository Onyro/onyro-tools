// water-river.js: the river: its bed, its flow, and the water material the flowing, fast, glowing and still-lake members of the one water compile (each its own shader by role). WATER_MEMBERS, createWater, the pond member; water-knobs.js the one knob vocabulary). Ours on top: o.glow (false compiles the glow out: only the glowing member and glowing presets pay for it), o.auto (the mirror's driver node: hosts that never call update() each frame still get the clock and the mirror), o.order (the draw order: ours draws after the glass members, water.js WATER_ORDER). What it does - riverBed(line, heightAt, params): pure JS. Resamples the polyline, lets the water level follow the ground down the line without ever running uphill, varies width and depth (riffles where it runs shallow) and answers at(x, z) -> { d, s, level, hw, depth,... } (d = metres across from the centre line, left positive; s = metres along; level = water surface height there) and height(x, z) = the ground with the channel and banks cut in. - bakeFlow(bed, stones, params): bakes three small textures over the river's footprint (0.5 m cells): flow RG = the main current per 1 m/s of `flow` (fast middle, slack edges, faster outside bends and over shallows, deflected round stones, slowed in their wakes); BA = the swirl (an eddy pair behind each stone, back-eddies in the slack edges), scaled by the `eddies` knob in the shader; wake R,G = metres downstream / across from the nearest stone that leaves a wake, B = its radius, A = the angle of its wake axis: the shader draws the V of standing waves from these analytically; shape R = water level, G = metres outside the water's edge (negative inside), B = depth, A = foam that gathers (stone pillows, wakes, eddy cores, slack edges). - waterMaterial(env, knobs, o): the one water. `o.frame` 'stream' samples the ripples in the river's own (along, across) frame so they stretch across the flow; 'world' serves lakes, ponds, puddles, the sea and glass. Without flow textures (`o.fields` absent) it is still water: the flow is zero and the ripples are wind ripples. One shader: flow-mapped ripples (two phases, three taps, footprint-faded so far water is a clean mirror), standing V waves behind stones and riffles over shallows, depth-correct refraction of the frame behind, Beer- Lambert absorption per channel plus scattering toward the deep colour and silt, caustics on whatever lies under the water (water-caustics.js), screen-space reflections + planar fallback + sky (water-mirror.js), Fresnel, the sun's glitter, foam (edge, stones, eddies), a soft edge, an emissive glow and a pearly sheen. - createRiver(env, { line, heightAt, bed? }, params): all of the above as one object to add to a scene. Interface waterMaterial(env, knobs, o) -> { material, uniforms, knobs, set(knobs), update({ sky, sun, light, dt, camera }), mirror, fitPlane, mirrorRules, markMirror, attach(mesh), +bank } env = { renderer, scene, sky: Fn(dir)->vec3 (optional), sun: { dir: uniform vec3 toward the sun, color: uniform color }, ambient: uniform color (sky light), fog: { color: uniform color, density: uniform float } (optional), reducedMotion: bool } o = { tier: 'stream'|'world'|'wind', halfWidth, +fields (from bakeFlow), +debug (compile in the debug views; uniforms.debug 1 flow, 2 foam, 3 normal, 4 depth/path/edge, 5 caustics, 6 reflection, 7 refraction), +tierOverride (merged over the tier, e.g. a lake's sharper mirror), +surface (U, T) -> hooks: how lakes and the sea extend this same water without a second shader: { dir: vec2 (frame 'wind': ripples run along it, crests across), depth: float (replaces aDepth), position: vec3 (material.positionNode, local space: the sea's waves), amp(c) -> float ripple height multiplier (wind, fetch, cat's paws), drift(c) -> vec2 m/s in the frame, slope(c) -> vec2 world height gradient added to the ripples, rough(c) -> float unresolved slope variance, emit(c) -> vec3 added under the surface (light through wave crests), foam(c) -> float foam amount, streak(c) -> float screen-height smear of the planar mirror (wind roughness, grazing), rough2(c) -> float variance that only blurs reflections and widens glitter (sub-pixel ripples, e.g. Cox-Munk), skyMix: number (rough water trades the mirrored banks for the sky above them), ssrNeed(c) -> float 0..1 scales how far SSR marches (0: none; the sea marches only near the camera), foamScale: [along, across] metres per foam tile (the river streaks foam, the sea less), fogScale: number (the sea wants far thinner fog than a valley) } c = { wp, q, T, Nn, fp, dist, V, macro, U, time, detail, ripple } (+ depthV, edgeF for foam, emit) } The mesh carries aDepth; a stream also aFlow (vec2, the line's direction), aAlong (m), aAcross (m; U.halfWidth = 1). createRiver(env, { line, heightAt, bed? }, params) -> { group, heightAt, bed, update(camera, { sky, sun }), dispose(), +water, +fields, +stones, +bank, +lights, +samples } params = { knobs, tier, stones: [{ x, z, r }], cell = 0.5, seed, +rapids: { ledges, ledgeHeight } (fast water, water-rapids.js; absent = the river exactly as before) }; with rapids it also returns +rapids, +sim, +spray + bank (on both): TSL helpers for the scene's own materials: bank.wet(worldPos) -> vec2(wet 0..1, freshly lapped 0..1): darken albedo, lower roughness; bank.glow(worldPos) -> vec3 light the water gives its banks (liquid light); add as emissive * albedo; bank.under(worldPos) -> float 1 under the water surface. + lights: a THREE.Group of point lights along the river that carry the glow to anything (off unless glow > 0). Draw order: the water mesh is opaque, renderOrder 10, drawn after the opaque scene; it reads that frame and its depth (viewportMipTexture / viewportDepthTexture), never a second render. Warm it with compileAsync (it is opaque). Credits: flow maps after Alex Vlachos, "Water Flow in Portal 2" (2010), method only. Standing-wave angle and wavelength from shallow-water / stationary-wave theory (textbook). Cylinder potential flow and Rankine vortices (textbook). Depth-based absorption and edge foam as in three-stylized-water (Matrix, MIT) and tideglass-cove / coastal-simulation (Techar, MIT): ideas, no code copied. Code:

import { revOf } from '../../speed/depth-mode.js';
import * as THREE from 'three';
import {
	Fn, uniform, texture, attribute, fract, screenCoordinate, vec2, vec3, vec4, float, int, mix, smoothstep, clamp, exp, log, log2, sqrt, pow, abs,
	sin, cos, max, min, dot, normalize, length, reflect, refract, fwidth, step, sign, select,
	positionWorld, positionView, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cameraProjectionMatrix,
	cameraProjectionMatrixInverse, screenUV, viewportMipTexture, viewportDepthTexture, getViewPosition,
	getScreenPosition,
} from 'three/tsl';
import { makeDetailTexture, causticsNode, advect2 } from './water-caustics.js';
import { ssrNode, PlanarMirror, mirrorRules, markMirror, skyNode, sharedFrame, sharedDepth, WaterDriverNode } from './water-mirror.js';
import { skyView } from '../../light/reflect-env.js';
import { KNOBS, TIERS, knobsFor } from './water-knobs.js';
import { VIEW_WATER, levelFor, pprOf, guardRadius, createPark, createTurnRate, createGrave, heartbeat, chunkSpans, gridIndex, viewWaterOff } from '../../speed/view-water.js';
import { bakeRapids, RapidsSim, rapidsNodes, Spray } from './water-rapids.js';
import { noise2 as noise2S } from '../../attrs/noise.js';
import { bakeFlowData, bakeFlowDataAsync } from './river-flow-bake.js';
import { paceFlowTextures } from './flow-pace.js';   /* the flow textures on the pacer's rate lane */
import { yieldTask } from '../../speed/scheduler.js';

// ---------------------------------------------------------------- small JS helpers

function rng(seed) {
	let s = seed >>> 0 || 1;
	return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296);
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash2(i, j, s) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, s = 1) { return noise2S(x, z, hash2, s); }

// ---------------------------------------------------------------- the bed

export function riverBed(line, heightAt, params = {}) {
	const p = Object.assign({ width: 12, depth: 1.5, banks: 3, sink: 0.5, spacing: 1, seed: 3 }, params);
	// smooth the line (Chaikin, twice) and resample it every `spacing` metres
	let L = line.map(([x, z]) => [x, z]);
	for (let k = 0; k < 2; k++) {
		const n = [L[0]];
		for (let i = 0; i < L.length - 1; i++) {
			const [ax, az] = L[i], [bx, bz] = L[i + 1];
			n.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
		}
		n.push(L[L.length - 1]); L = n;
	}
	const cum = [0];
	for (let i = 1; i < L.length; i++) cum.push(cum[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
	const length = cum[cum.length - 1], count = Math.max(2, Math.ceil(length / p.spacing) + 1), pts = [];
	for (let k = 0, j = 0; k < count; k++) {
		const s = Math.min(length, k * p.spacing);
		while (j < L.length - 2 && cum[j + 1] < s) j++;
		const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
		// bed.line[i] (public, read by createRiver, fallsFromRiver and hosts): s = curveu (Houdini, in m along the line); x, z = P (Houdini) xz, m;
		//   tx, tz = flow (ours), unit downstream direction; nx, nz = N (Houdini) in xz, unit, left of the flow; curv = curvature (Houdini), 1/m, + turning left;
		//   riffle (new), 0..1, a shallow fast run; hw (new), half width, m; depth (ours), centre depth, m; level (new; water surface height), m, never rising downstream;
		//   slope (ours), change of the water-surface height per metre downstream, unitless, ≤ 0
		pts.push({ s, x: L[j][0] + (L[j + 1][0] - L[j][0]) * f, z: L[j][1] + (L[j + 1][1] - L[j][1]) * f });
	}
	for (let i = 0; i < count; i++) {
		const a = pts[Math.max(0, i - 2)], b = pts[Math.min(count - 1, i + 2)], q = pts[i];
		const tl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
		q.tx = (b.x - a.x) / tl; q.tz = (b.z - a.z) / tl; q.nx = -q.tz; q.nz = q.tx;   // n = left of the flow
	}
	for (let i = 0; i < count; i++) {   // curvature: + turning left
		const a = pts[Math.max(0, i - 4)], b = pts[Math.min(count - 1, i + 4)], ds = Math.max(1e-3, b.s - a.s);
		pts[i].curv = (a.tx * b.tz - a.tz * b.tx) / ds;
	}
	// width and depth along the river: gentle variation plus riffles (short shallow runs) every ~55 m
	const r = rng(p.seed), ph1 = r() * 6, ph2 = r() * 6, ph3 = r() * 6;
	for (const q of pts) {
		const rif = Math.pow(0.5 + 0.5 * Math.sin(q.s * 2 * Math.PI / 55 + ph3), 6);
		q.riffle = rif;
		q.hw = p.width / 2 * (1 + 0.12 * Math.sin(q.s / 29 + ph1) + 0.07 * Math.sin(q.s / 11 + ph2) + 0.1 * rif);
		q.depth = p.depth * (1 - 0.62 * rif) * (1 + 0.15 * Math.sin(q.s / 17 + ph2));
	}
	// the level: the ground along the line, sunk, never rising downstream, smoothed, never rising again
	let lv = pts.map(q => heightAt(q.x, q.z) - p.sink);
	for (let i = 1; i < count; i++) lv[i] = Math.min(lv[i], lv[i - 1]);
	const win = Math.max(1, Math.round(8 / p.spacing));
	lv = lv.map((_, i) => { let a = 0, n = 0; for (let k = i - win; k <= i + win; k++) { a += lv[Math.min(count - 1, Math.max(0, k))]; n++; } return a / n; });
	for (let i = 1; i < count; i++) lv[i] = Math.min(lv[i], lv[i - 1]);
	pts.forEach((q, i) => { q.level = lv[i]; });
	if (p.ledges > 0) {   // fast water (water-rapids.js): steps in the river's fall, each over a few metres
		const r2 = rng(p.seed + 101), drops = [];
		for (let k = 0; k < p.ledges; k++) drops.push({ s0: length * (0.12 + 0.76 * (k + 0.5) / p.ledges) + (r2() - 0.5) * 14, h: (p.ledgeHeight ?? 0.6) * (0.6 + 0.8 * r2()), len: 3 + r2() * 3 });
		for (const q of pts) for (const d of drops) q.level -= d.h * sstep(d.s0, d.s0 + d.len, q.s);
	}
	for (let i = 0; i < count; i++) {   // the water's slope down the line, for the surface normal and the mirror fit
		const a = pts[Math.max(0, i - 3)], b = pts[Math.min(count - 1, i + 3)];
		pts[i].slope = (b.level - a.level) / Math.max(1e-3, b.s - a.s);
	}
	// spatial hash of segments for nearest-point queries
	const reach = p.width * 0.8 + p.banks * 4 + 12, cell = 8, grid = new Map();
	const key = (i, j) => i * 73856093 ^ j * 19349663;
	for (let i = 0; i < count - 1; i++) {
		const a = pts[i], b = pts[i + 1];
		const x0 = Math.floor((Math.min(a.x, b.x) - reach) / cell), x1 = Math.floor((Math.max(a.x, b.x) + reach) / cell);
		const z0 = Math.floor((Math.min(a.z, b.z) - reach) / cell), z1 = Math.floor((Math.max(a.z, b.z) + reach) / cell);
		for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
			const k = key(gx, gz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
		}
	}
	const lerp = (a, b, f) => a + (b - a) * f;
	function at(x, z) {
		const list = grid.get(key(Math.floor(x / cell), Math.floor(z / cell)));
		if (!list) return null;
		let best = null, bd = Infinity;
		for (const i of list) {
			const a = pts[i], b = pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez || 1;
			const f = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / l2));
			const px = a.x + ex * f, pz = a.z + ez * f, dd = (x - px) ** 2 + (z - pz) ** 2;
			if (dd < bd) { bd = dd; best = [i, f]; }
		}
		const [i, f] = best, a = pts[i], b = pts[i + 1];
		const tx = lerp(a.tx, b.tx, f), tz = lerp(a.tz, b.tz, f), tl = Math.hypot(tx, tz) || 1;
		const px = lerp(a.x, b.x, f), pz = lerp(a.z, b.z, f);
		const d = (x - px) * (-tz / tl) + (z - pz) * (tx / tl);
		// at(x, z) → { d: across, m, signed, + left of the flow, about -40..40 (ours: across, in metres); s: along, m;
		//   level, hw, depth, tx, tz, curv, riffle, slope: as the bed.line rows, interpolated; px, pz: P.x, P.z of the
		//   nearest centre-line point, m } or null far from the river. Read by height(), bakeFlow, bakeRapids, test page.
		return {
			d, s: lerp(a.s, b.s, f), level: lerp(a.level, b.level, f), hw: lerp(a.hw, b.hw, f), depth: lerp(a.depth, b.depth, f),
			tx: tx / tl, tz: tz / tl, curv: lerp(a.curv, b.curv, f), riffle: lerp(a.riffle, b.riffle, f), slope: lerp(a.slope, b.slope, f),
			px, pz,
		};
	}
	// the ground with the channel and banks cut in
	const smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };
	function height(x, z) {
		const g = heightAt(x, z), q = at(x, z);
		if (!q) return g;
		const ad = Math.abs(q.d), u = ad / q.hw;
		const bump = (vnoise(x * 0.9, z * 0.9, 11) - 0.5) * 0.12 + (vnoise(x * 0.23, z * 0.23, 12) - 0.5) * 0.25;
		if (u < 1) {
			const inner = q.level - q.depth * (1 - Math.pow(u, 2.4)) + bump * (1 - u * u) * Math.min(1, q.depth);
			return Math.min(inner, g - 0.05);
		}
		const bank = q.level + (ad - q.hw) * (1.2 / p.banks) + bump * 0.3 * sstep(0, 2, ad - q.hw);
		let h = smin(g, bank, 0.8);
		if (ad < q.hw + p.banks * 3) h = Math.max(h, q.level + 0.02 + (ad - q.hw) * 0.06);   // a low levee where the ground falls away
		return h;
	}
	// bed.line rows (JS objects, one every `spacing` m), written here; read by bakeFlow, bakeRapids, createRiver, the
	// mirror fit (via createRiver's samples) and the test page's views:
	//   q.s       along: distance down the river line, m, 0..length (new; Houdini curveu normalised to metres)
	//   q.x, q.z  P.x, P.z: centre-line position, m, world
	//   q.tx, q.tz flow (direction): unit vector downstream, -1..1
	//   q.nx, q.nz side: unit vector to the left of the flow, -1..1 (new)
	//   q.curv    curvature: 1/m, + turns left, about -0.1..0.1
	//   q.riffle  riffle: 0..1, how much this stretch is a shallow riffle (new)
	//   q.hw      halfWidth: half the water's width, m, 0.5..20 (new)
	//   q.depth   depth: water depth in the middle, m, 0..6
	//   q.level   level: water surface height, m, world y (new; never rises downstream)
	//   q.slope   slope: dlevel/ds, m/m, ≤ 0 (signed along the flow)
	// Ledge rows (only with params.ledges, fast water): d.s0 start along, m; d.h drop height, m; d.len drop length, m.
	return { line: pts, length, params: p, at, height, levelAt: (x, z) => at(x, z)?.level };
}

// ---------------------------------------------------------------- the flow bake

const halfOf = (data, h = new Uint16Array(data.length), a = 0, b = data.length) => { for (let n = a; n < b; n++) h[n] = THREE.DataUtils.toHalfFloat(Math.max(-65000, Math.min(65000, data[n]))); return h; };
/* the same bake with no long task: the numbers in slices (river-flow-bake.js), the half floats of each texture in chunks of 256 k with the page drawing between; the textures are the sync bakeFlow's bit for bit */
export async function bakeFlowAsync(bed, stones = [], params = {}) {
	const D = await bakeFlowDataAsync(bed, stones, params), halves = new Map();
	for (const data of [D.flowB, D.wake, D.shapeB]) { const h = new Uint16Array(data.length); for (let a = 0; a < data.length; a += 262144) { halfOf(data, h, a, Math.min(data.length, a + 262144)); await yieldTask(); } halves.set(data, h); }
	/*
 * arm A19: a river's three flow textures, rgba16float 530 x 4096 each (17.4 MB), went to the card whole in one
 * second, 51.3 MB at t 70 s, the open's texture spike; the other two rivers 22.6 and 21.2 MB): on a page with the one upload pacer the textures are made EMPTY on the card
 * (renderer.initTexture with the data held back, upload-pace.js lazyTexture) and their rows go up in bands on the pacer's RATE lane (12 MB a second, one band a step a texture); the water binds
 * them only when all three have landed (fields.ready; waterMaterial keeps its zero texture till then), never a half-written field on screen. A band the pacer gives up on: three uploads that
 * texture whole, as before. No pacer (a test page, node): as before. fields.up { paced, bands, fails }
 */
	const R = params.renderer ?? globalThis.BUILD?.renderer ?? globalThis.lensHost?.renderer ?? null; let UP = null;
	if (R && params.paced !== false) { try { UP = params.pacer ?? await import('../../lens/paint/upload-pace.js'); } catch (e) { UP = null; } }
	const F = flowFields(D, (data) => halves.get(data), !!UP);
	if (UP) paceFlowTextures(F, { W: D.W, H: D.H, list: [[F.flowTex, halves.get(D.flowB), 'flow'], [F.wakeTex, halves.get(D.wake), 'wake'], [F.shapeTex, halves.get(D.shapeB), 'shape']] }, R, UP);
	return F;
}
export function bakeFlow(bed, stones = [], params = {}) { return flowFields(bakeFlowData(bed, stones, params), halfOf); }
function flowFields({ W, H, minX, minZ, cell, st, wake, shape, flowB, shapeB }, half, lazy = false) {
	const p = { cell };   // the numbers are river-flow-bake.js; this wraps them in textures
	const tex = (data) => {
		const h = half(data);
		const t = new THREE.DataTexture(h, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
		t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; if (lazy) t.source.dataReady = false;
		return t;
	};
	return {
		flowTex: tex(flowB), wakeTex: tex(wake), shapeTex: tex(shapeB), bounds: new THREE.Vector4(minX, minZ, W * p.cell, H * p.cell),
		size: [W, H], cell: p.cell, stones: st,
		// CPU lookups, for the scene (stone wetness on the CPU, debugging): sample(x, z) → { flow: [x, z] main current per
		// 1 m/s, eddy: [x, z] swirl per 1 m/s, wake: [along, across, pscale, angle], level m, edge m, depth m, foam 0..1 }
		// (the texel's values, unfiltered) or null outside; read by RapidsSim's vortex particles and bakeRapids
		sample(x, z) { const i = Math.floor((x - minX) / p.cell), j = Math.floor((z - minZ) / p.cell); if (i < 0 || j < 0 || i >= W || j >= H) return null; const n = (j * W + i) * 4; return { flow: [flowB[n], flowB[n + 1]], eddy: [flowB[n + 2], flowB[n + 3]], wake: [wake[n], wake[n + 1], wake[n + 2], wake[n + 3]], level: shape[n], edge: shape[n + 1], depth: shape[n + 2], foam: shapeB[n + 3] }; },
		dispose() { this.disposed = true; this.flowTex.dispose(); this.wakeTex.dispose(); this.shapeTex.dispose(); },
	};
}

// ---------------------------------------------------------------- the ripple field

// Two independent periodic ripple height fields, stored as slopes (RG = field A, BA = field B, RMS slope 1 each).
//   rippleTex.r, .g  slope of field A: dh/dx, dh/dy on the tile, unitless, RMS 1 (about -4..4) (new "rippleSlope")
//   rippleTex.b, .a  slope of field B, the same; the shader blends A and B with cos/sin of time so the field evolves
//   written once at start-up; read only by the water shader's ripple taps
// Integer wave vectors keep the tile seamless; 10 crests per tile at the dominant scale.
export function makeRippleTexture({ size = 256, seed = 11 } = {}) {
	const r = rng(seed), out = new Float32Array(size * size * 4);
	for (const off of [0, 2]) {
		const W = [];
		while (W.length < 64) {
			const kx = Math.round((r() * 2 - 1) * 22), ky = Math.round((r() * 2 - 1) * 22), k = Math.hypot(kx, ky);
			if (k < 4 || k > 22) continue;
			W.push({ kx, ky, a: Math.pow(k, -1.85) * (0.6 + 0.8 * r()), p: r() * Math.PI * 2 });
		}
		const tab = new Float32Array(size), cosT = new Float32Array(1024);
		for (let n = 0; n < 1024; n++) cosT[n] = Math.cos(n / 1024 * Math.PI * 2);
		let rms = 0;
		for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
			let gx = 0, gy = 0;
			for (const w of W) {
				const ph = (w.kx * i + w.ky * j) / size + w.p / (Math.PI * 2);
				const c = cosT[Math.floor((ph - Math.floor(ph)) * 1024) & 1023] * w.a * 2 * Math.PI;
				gx += c * w.kx; gy += c * w.ky;
			}
			const n = (j * size + i) * 4 + off; out[n] = gx; out[n + 1] = gy; rms += gx * gx + gy * gy;
		}
		rms = Math.sqrt(rms / (size * size));
		for (let n = 0; n < size * size; n++) { out[n * 4 + off] /= rms; out[n * 4 + off + 1] /= rms; }
		void tab;
	}
	const h = new Uint16Array(out.length);
	for (let n = 0; n < out.length; n++) h[n] = THREE.DataUtils.toHalfFloat(out[n]);
	const t = new THREE.DataTexture(h, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
	t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
	t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
	return t;
}

let _shared = null;
const sharedTextures = () => (_shared ??= (() => { const t = { ripple: makeRippleTexture(), detail: makeDetailTexture() }; t.detailNode = texture(t.detail); return t; })());

// ---------------------------------------------------------------- the material

const isColor = (name) => !!KNOBS[name]?.color;

export function waterMaterial(env, knobs = knobsFor(), o = {}) {
	const tier = Object.assign({}, TIERS[o.tier || 'desktop'], o.tierOverride), frame = o.frame || 'world';
	if (knobs?.ssr === 0) { tier.ssr = false; tier.ssrSteps = 0; }   // the ssr knob 0 leaves the screen-space march out (the planar mirror alone; a river that stays near one plane)
	const k = Object.assign(knobsFor(), knobs);
	const U = {};
	for (const name of Object.keys(KNOBS)) U[name] = uniform(isColor(name) ? new THREE.Color(k[name]) : k[name]);
	U.time = uniform(0); U.debug = uniform(0); U.halfWidth = uniform(o.halfWidth ?? 6); U.ssrSteps = uniform(tier.ssrSteps, 'int');
	const { ripple, detail } = sharedTextures();
	const rippleT = texture(ripple), detailT = texture(detail);
	const F = o.fields;
	const zero = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); zero.wrapS = zero.wrapT = THREE.ClampToEdgeWrapping; zero.magFilter = zero.minFilter = THREE.LinearFilter; zero.needsUpdate = true;   /* the flow textures' own sampler, so the swap below changes only the texture */
	const later = !!F?.ready, flowT = texture(!later && F?.flowTex || zero), wakeT = texture(!later && F?.wakeTex || zero), shapeT = texture(!later && F?.shapeTex || zero);
	if (later) F.ready.then(() => { if (F.disposed) return; flowT.value = F.flowTex; wakeT.value = F.wakeTex; shapeT.value = F.shapeTex; });   /* paced fields are bound once all three landed (bakeFlowAsync) */
	U.bounds = uniform(F?.bounds ?? new THREE.Vector4(0, 0, 1, 1));   // .x minX, .y minZ, .z sizeX, .w sizeZ: the flow textures' footprint, m, written by bakeFlow, read to map world xz to texture uv
	const sun = env.sun?.dir ?? uniform(new THREE.Vector3(0.3, 0.8, 0.2).normalize());
	const sunColor = env.sun?.color ?? uniform(new THREE.Color(3, 2.9, 2.7));
	const ambient = env.ambient ?? uniform(new THREE.Color(0.5, 0.6, 0.75));
	const sky = env.sky ?? skyNode({ zenith: uniform(new THREE.Color(0.18, 0.36, 0.75)), horizon: uniform(new THREE.Color(0.7, 0.8, 0.9)),
		ground: uniform(new THREE.Color(0.2, 0.2, 0.18)), sun, sunColor });
	const fogC = env.fog?.color ?? uniform(new THREE.Color(0.7, 0.8, 0.9)), fogD = env.fog?.density ?? uniform(0);
	U.__env = { sunDir: sun, sunColor, ambient, sky, fogC, fogD };   // shared with the lake's mist and the sea's spray
	U.__detail = detailT; U.__ripple = rippleT;
	const mirror = tier.mirror === 'planar' ? new PlanarMirror({ scale: tier.mirrorScale }) : null;
	const S = o.surface ? o.surface(U, { ripple, detail, rippleT, detailT }) : {};
	U.mirrorOn = uniform(mirror ? 1 : 0);
	/*
 * THE MOUTH. A stream that runs into a lake (o.mouth = { s, len, knobs }, frame 'stream' only) takes the lake's
 * water over its last `len` metres down to `s` (along, m, where it meets the lake): the same absorption, scatter, depth tint, silt and silver, and the lake's sky-only reflection (no mirror, no SSR),
 * so the two meet in one colour; a broken foam line lies where the current meets the still water. U.mouthS, U.mouthLen m; U.mix* the lake's colour knobs (live: lake-draw.js sets them)
 */
	const MO = frame === 'stream' && o.mouth ? o.mouth : null;
	if (MO) {
		U.mouthS = uniform(MO.s ?? 1e9); U.mouthLen = uniform(Math.max(1, MO.len ?? 10));
		const mk = Object.assign({}, k, MO.knobs);
		for (const name of ['absorb', 'deep', 'silt']) U['mix_' + name] = uniform(new THREE.Color(mk[name]));
		for (const name of ['depthTint', 'turbidity', 'clarity', 'silver']) U['mix_' + name] = uniform(mk[name]);
	}

	const fieldUV = (p) => p.xz.sub(U.bounds.xy).div(U.bounds.zw);
	const fieldsAt = (p) => {
		const uv = fieldUV(p);
		const inside = step(0, uv.x).mul(step(uv.x, 1)).mul(step(0, uv.y)).mul(step(uv.y, 1)).mul(F ? 1 : 0);
		// { uv: 0..1 on the flow grid; inside: 1 over the baked footprint; flow, wake, shape: the texels above }
		return { uv, inside, flow: flowT.sample(uv).level(0), wake: wakeT.sample(uv).level(0), shape: shapeT.sample(uv).level(0) };
	};
	// fast water (water-rapids.js): compiled in only when the river asks for it
	const rp = o.rapids ? rapidsNodes({ U, rapids: o.rapids.rapids, sim: o.rapids.sim, fieldUV, flowT, time: U.time }) : null;
	const rot = (v, a) => vec2(v.x.mul(Math.cos(a)).sub(v.y.mul(Math.sin(a))), v.x.mul(Math.sin(a)).add(v.y.mul(Math.cos(a))));

	const colorNode = Fn(() => {
		const wp = positionWorld.toVar();
		const toEye = cameraPosition.sub(wp).toVar();
		const dist = length(toEye).toVar();
		const V = toEye.div(dist).toVar();
		// ---- the water's own frame
		let T, q, depthA;
		if (frame === 'stream') {
			const af = attribute('aFlow', 'vec2');
			T = af.div(max(length(af), 1e-4)).toVar();
			q = vec2(attribute('aAlong', 'float'), attribute('aAcross', 'float').mul(U.halfWidth)).toVar();
		} else if (frame === 'wind') {
			T = S.dir.div(max(length(S.dir), 1e-4)).toVar();
			q = vec2(dot(wp.xz, T), dot(wp.xz, vec2(T.y.negate(), T.x))).toVar();
		} else {
			T = vec2(1, 0); q = wp.xz.toVar();
		}
		depthA = (S.depth ?? attribute('aDepth', 'float')).toVar();
		/* the mouth (MO): 0 upstream, 1 where the stream meets the lake; the water's colour knobs and its reflection go over to the lake's (mc) */
		const mixK = MO ? smoothstep(U.mouthS.sub(U.mouthLen), U.mouthS, q.x).toVar() : null;
		const mc = (name) => (MO ? mix(U[name], U['mix_' + name], mixK) : U[name]);
		const Nn = vec2(T.y.negate(), T.x);
		const fp = max(length(fwidth(q)), 1e-4).toVar();   // metres per pixel on the water
		const C = { wp, q, T, Nn, fp, dist, V, U, time: U.time, detail: detailT, ripple: rippleT };
		// ---- the flow here
		const f = fieldsAt(wp);
		const fW0 = f.flow.xy.add(f.flow.zw.mul(U.eddies)).mul(U.flow).mul(f.inside);
		const fW = (rp ? rp.flow(fW0, wp) : fW0).toVar();   // world m/s
		const rA = rp ? rp.at(wp) : null;
		const speed = length(fW).toVar();
		const rel = speed.div(max(U.flow, 0.05));
		const fF = vec2(dot(fW, T), dot(fW, Nn)).toVar();   // in the frame
		const macro = detailT.sample(q.div(37)).level(0).a.toVar();
		const aer0 = rp ? clamp(rA.sim.y.mul(U.whitewater), 0, 1) : null;   // air in the water: whitewater
		// broken into crests and streaks by an advected bubble pattern, so it is never a uniform white sheet
		const aer = rp ? (() => {
			const sc = vec2(1.6, 0.7), wp2 = advect2({ tex: detailT, uv: q.div(sc).add(0.21), flow: fF.div(sc), time: U.time, cycle: float(2.3), lod: clamp(log2(fp.div(0.7).mul(256)), 0, 8), jitter: macro });
			const ap = wp2.a.b.mul(wp2.wa).add(wp2.b.b.mul(wp2.wb));
			return smoothstep(0.18, 0.9, aer0.mul(ap.mul(1.2).add(0.4)));
		})().toVar() : null;
		C.macro = macro;
		if (S.drift) fF.addAssign(S.drift(C));
		// ---- the wake of the nearest stone: standing V waves (stationary), a rough turbulent core
		const ws = f.wake.x, wt = f.wake.y, wR = max(f.wake.z, 0.05), has = smoothstep(0.02, 0.12, f.wake.z).mul(f.inside);
		const wAx = vec2(cos(f.wake.w), sin(f.wake.w)), wPe = vec2(sin(f.wake.w).negate(), cos(f.wake.w));
		const Fr = speed.div(sqrt(max(depthA, 0.05).mul(9.81)));
		const sinT = clamp(float(1).div(max(Fr, 0.1)), 0.34, 0.8), cosT = sqrt(sinT.mul(sinT).oneMinus()), tanT = sinT.div(cosT);
		const kw = clamp(float(9.81).div(max(speed.mul(speed), 0.05)), 5, 22);   // stationary wave: phase speed = flow
		const armD = abs(wt).sub(wR.mul(0.8).add(max(ws, 0).mul(tanT)));
		// the V hugs its stone: a few metres long, fading out across the river
		const decay = smoothstep(wR.negate(), 0.2, ws).mul(exp(max(ws, 0).negate().div(wR.mul(3.5).add(0.6)))).mul(exp(abs(wt).negate().div(wR.mul(2).add(0.6))));
		const wid = max(ws, 0).mul(0.08).add(0.22);
		const shimmer = sin(U.time.mul(0.9).add(ws.mul(1.3))).mul(0.35);
		const aw = armD.div(wid), e1 = exp(aw.mul(aw).negate()).mul(decay), s1 = sin(kw.mul(cosT).mul(armD).add(shimmer)).negate();
		const e2 = smoothstep(0.3, -0.6, armD).mul(decay).mul(exp(max(ws, 0).negate().div(wR.mul(2).add(0.3)))), s2 = sin(kw.mul(ws).add(shimmer)).negate().mul(0.55);
		const vS = s1.mul(e1).mul(tanT.negate()).mul(step(0, ws)).add(s2.mul(e2));
		const vT = s1.mul(e1).mul(sign(wt));
		const standG = wAx.mul(vS).add(wPe.mul(vT)).mul(U.standing.mul(0.2).mul(has)).mul(smoothstep(0.1, 0.5, speed)).toVar();
		const tw = wt.div(wR), core = exp(tw.mul(tw).negate()).mul(smoothstep(-0.3, 0.2, ws.div(wR))).mul(exp(max(ws, 0).negate().div(wR.mul(4)))).mul(has);
		// ---- riffles: shallow, fast water
		const rif = U.riffle.mul(smoothstep(0.55, 0.1, depthA)).mul(smoothstep(0.35, 1.3, speed)).toVar();
		// ---- ripples: flow-mapped, three taps, faded by the pixel's footprint
		const calm = mix(float(1), mix(0.28, 1.2, smoothstep(0.08, 0.9, rel)), smoothstep(0.02, 0.2, U.flow));
		const amp00 = U.ripple.mul(MO ? mixK.mul(-0.6).add(1) : 1).mul(calm).mul(macro.mul(0.9).add(0.55)).mul(rif.mul(0.8).add(1)).mul(core.mul(1.6).add(1)).mul(S.amp ? S.amp(C) : 1);
		// fast water: rougher where aerated, glassy on the tongue of a drop, calm inside a boil
		const amp0 = (rp ? amp00.mul(aer.mul(1.3).add(1)).mul(rA.drop.y.mul(-0.65).add(1)).mul(clamp(rA.shed.z.mul(-0.8).add(1), 0.2, 1)) : amp00).toVar();
		const G = vec2(0).toVar(), unres = float(0).toVar();
		const str = frame === 'world' ? float(1) : U.stretch;
		const taps = [[1, 0, 1, [0, 0]], [2.9, 0.4, 0.55, [0.31, 0.77]], [0.42, -0.55, 0.42, [0.63, 0.19]]].slice(0, tier.rippleTaps);
		for (const [sc, ang, w, off] of taps) {
			const Lk = U.rippleSize.mul(sc), tile = Lk.mul(10);
			const qs = rot(vec2(q.x, q.y.div(str)), ang), fs = rot(vec2(fF.x, fF.y.div(str)), ang);
			const lod = clamp(log2(fp.div(tile).mul(256)), 0, 8);
			const s = advect2({ tex: rippleT, uv: qs.div(tile).add(vec2(...off)), flow: fs.div(tile), time: U.time, cycle: float(1.7 + sc * 0.3), lod, jitter: macro.mul(0.6) });
			const b = U.time.mul(0.35 / Math.sqrt(sc));   // the field itself slowly changes (variance-keeping)
			const ga = s.a.xy.mul(cos(b)).add(s.a.zw.mul(sin(b))), gb = s.b.xy.mul(cos(b)).add(s.b.zw.mul(sin(b)));
			const g = ga.mul(s.wa).add(gb.mul(s.wb)).div(sqrt(s.wa.mul(s.wa).add(s.wb.mul(s.wb))));
			const fade = smoothstep(Lk.mul(0.35), Lk.mul(0.06), fp);
			const a = amp0.mul(w * 0.11);
			const gq = rot(g, -ang);   // back to the frame (rotation is orthonormal)
			G.addAssign(vec2(gq.x, gq.y.div(str)).mul(a).mul(fade));
			unres.addAssign(a.mul(fade.oneMinus()).pow(2));
		}
		// riffle chop: a stationary, strongly stretched field (standing waves over the shallows)
		{
			const Lr = U.rippleSize.mul(2.2), tile = Lr.mul(10);
			const qs = vec2(q.x, q.y.div(str.mul(2.5))).div(tile);
			const lod = clamp(log2(fp.div(tile).mul(256)), 0, 8);
			const sm = rippleT.sample(qs.add(vec2(0.11, 0.53))).level(lod), b = U.time.mul(0.6);
			const g = sm.xy.mul(cos(b)).add(sm.zw.mul(sin(b)));
			const fade = smoothstep(Lr.mul(0.35), Lr.mul(0.06), fp);
			G.addAssign(vec2(g.x, g.y.div(str.mul(2.5))).mul(rif.mul(0.12)).mul(fade));
			unres.addAssign(rif.mul(0.12).mul(fade.oneMinus()).pow(2));
		}
		const Gw0 = vec2(T.x, T.y).mul(G.x).add(Nn.mul(G.y)).add(standG.mul(smoothstep(0.5, 0.03, fp)));
		const Gw = (rp ? Gw0.add(rp.slope) : Gw0).toVar();   // + the slope of the displaced surface
		if (S.slope) Gw.addAssign(S.slope(C));
		if (S.rough) unres.addAssign(S.rough(C));
		const N = normalize(vec3(Gw.x.negate(), 1, Gw.y.negate())).toVar();
		// ---- what lies under: depth-correct refraction of the frame behind
		const frameT = sharedFrame(), depthT = sharedDepth();
		const bedAt = (uv) => getViewPosition(uv, depthT.sample(uv).level(0).x, cameraProjectionMatrixInverse);
		const pv = positionView.toVar(), surfLen = length(pv);
		const bed0 = bedAt(screenUV).toVar();
		const path0 = max(length(bed0).sub(surfLen), 0).toVar();
		const depth0 = max(wp.y.sub(cameraWorldMatrix.mul(vec4(bed0, 1)).y), 0);
		/* the soft edge reads the deeper of the depth-buffer depth and the mesh's own depth (aDepth, 0 only at the real shore), so a shallow stream stays whole at any eye distance and only its very edge fades */
		const edgeF = smoothstep(0, U.edge, max(depth0, depthA)).toVar();
		const Nb = normalize(mix(vec3(0, 1, 0), N, U.bend.mul(edgeF)));
		// follow the refracted ray down to the depth of the bed seen straight through (the bed is locally level)
		const Tw = refract(V.negate(), Nb, 1 / 1.333);
		const Pb = wp.add(Tw.mul(min(depth0.div(max(Tw.y.negate(), 0.2)), 30)));
		const uvR0 = getScreenPosition(cameraViewMatrix.mul(vec4(Pb, 1)).xyz, cameraProjectionMatrix);
		const bedR = bedAt(uvR0);
		const ok = step(surfLen.add(0.01), length(bedR)).mul(step(0.001, uvR0.x)).mul(step(uvR0.x, 0.999)).mul(step(0.001, uvR0.y)).mul(step(uvR0.y, 0.999));
		const uvR = mix(screenUV, uvR0, ok).toVar();
		const bedV = mix(bed0, bedR, ok);
		const pathV = length(bedV.sub(pv)).toVar();   // surface to bed, along the ray actually taken
		const bedW = cameraWorldMatrix.mul(vec4(bedV, 1)).xyz.toVar();
		const depthV = max(wp.y.sub(bedW.y), 0).toVar();
		// ---- absorption and scattering
		const turb = mc('turbidity').mul(mix(1.6, 0.8, smoothstep(0.05, 0.9, rel))).toVar();   // silt settles in slow water
		const sigA = log(max(mc('absorb'), vec3(0.02))).negate().div(mc('clarity'));
		const sigS = turb.mul(turb).mul(9).add(turb.mul(1.5));
		const Lw = pathV.add(depthV);
		const Tr = exp(sigA.add(sigS).mul(Lw).negate()).toVar();
		const sunUp = smoothstep(-0.05, 0.25, sun.y);
		const light = sunColor.mul(max(sun.y, 0).mul(0.55)).add(ambient.mul(0.9)).toVar();
		/* the sky over the water (the bounce field's heights, reflect-env.js): x open sky, y cover (a crown, a roof); light, glitter and the sky it mirrors dim under it */
		const svw = skyView()(wp).toVar();
		light.mulAssign(mix(float(1), float(0.4), svw.y));
		const scatAlb = mix(mc('deep').mul(mc('depthTint')), mc('silt'), clamp(turb.mul(1.6), 0, 1));
		const inscat = scatAlb.mul(light).mul(Tr.oneMinus()).mul(0.5);
		// the bed softens with depth (forward scattering) and with turbidity
		const blur = clamp(turb.mul(Lw).mul(2.5).add(Lw.mul(0.22)).add(log2(fp.mul(30).add(1)).mul(0.3)), 0, 6);
		let bedCol = frameT.sample(uvR).level(blur).rgb;
		if (tier.caustics) {
			bedCol = bedCol.mul(causticsNode({ detail: detailT, bed: bedW, depth: depthV, flow: fW, time: U.time, sun, size: U.causticSize,
				strength: rp ? U.caustics.mul(0.9).mul(smoothstep(30, 8, dist)).mul(aer.oneMinus()) : U.caustics.mul(0.9).mul(smoothstep(30, 8, dist)) }));
		}
		// glow from the body of the water: more where it is thick, a little at the skin; its colour saturates with depth
		const glowE = o.glow === false ? vec3(0) : U.glowColor.mul(U.glowColor).mul(U.glow).mul(Tr.oneMinus().mul(0.42).add(0.05));
		const under0 = bedCol.mul(Tr).add(inscat).add(glowE);
		// whitewater: air bubbles scatter all light back, so aerated water turns white and stops being see-through
		const under = (rp ? mix(under0, sunColor.mul(max(sun.y, 0).mul(0.6)).add(ambient.mul(0.95)).add(U.glowColor.mul(U.glow).mul(0.4)).mul(macro.mul(0.25).add(0.72)), aer.mul(aer.sqrt()).mul(0.88)) : under0).toVar();
		C.depthV = depthV; C.edgeF = edgeF; C.light = light; C.Tr = Tr;
		if (S.emit) under.addAssign(S.emit(C));
		// ---- reflection: SSR, then the planar mirror, then the sky
		if (S.rough2) unres.addAssign(S.rough2(C));
		const R0 = reflect(V.negate(), N);
		const R = normalize(vec3(R0.x, max(R0.y, 0.015), R0.z)).toVar();
		const NdV = max(dot(N, V), 0).toVar();
		const roughL = (rp ? U.rough.mul(5).add(sqrt(unres).mul(18)).add(aer.mul(4)) : U.rough.mul(5).add(sqrt(unres).mul(18))).toVar();
		const Fr0p = NdV.oneMinus().pow(5).mul(0.98).add(0.02).add(mc('silver').mul(0.1));
		// unresolved ripples tilt the reflection up as much as down; below the horizon they hit the banks (the mirror),
		// above it they reach higher, darker sky: the mean sky reflection rises with the unresolved slope (cat's paws read dark)
		const skyC0 = sky(normalize(vec3(R.x, R.y.add(sqrt(unres).mul(0.9)), R.z))).toVar();
		/*
 * THE SKY A STREAM SEES. It lies in a channel, so a low reflected ray meets the far bank before the
 * sky: below the bank's elevation (bank height over the run to it along the ray, across the channel at the ray's angle) it mirrors the bank, taken from the frame just below the water
 * (blurred: the grass and the bed around it, lit as drawn, so it dims in shade); under a crown it mirrors the crown's dark underside. Lakes and the sea keep their sky (frame 'stream' only);
 * at a mouth it goes over to the lake's sky with the rest of the lake's look
 */
		let skyC = skyC0;
		if (frame === 'stream') {
			const bankL = frameT.sample(screenUV.add(vec2(0, 0.012))).level(3.5).rgb.mul(0.78).toVar();
			const toEdge = max(f.shape.y.negate(), 0.3).mul(f.inside).add(f.inside.oneMinus().mul(3));
			const sinPhi = max(abs(dot(R.xz.div(max(length(R.xz), 1e-4)), Nn)), 0.12), horiz = min(toEdge.mul(2).div(sinPhi), 40);
			const tanE = clamp(depthA.mul(0.5).add(0.35), 0.3, 1.2).div(horiz), seeSky = smoothstep(tanE.mul(0.5), tanE.mul(1.6), R.y);
			const ch = mix(bankL, mix(skyC0, bankL.mul(0.7), svw.y), seeSky);
			skyC = (MO ? mix(ch, skyC0, mixK) : ch).toVar();
		}
		let scene = skyC;
		if (mirror) {
			const mOff = Gw.mul(0.5).div(dist.mul(0.04).add(1));
			const muv = screenUV.add(vec2(mOff.x, mOff.y.negate()));
			let mc;
			if (S.streak) {   // wind-roughened water smears a reflection up and down (anisotropic at grazing angles)
				const sv = S.streak(C).mul(NdV.oneMinus()).toVar();
				mc = mirror.node(muv.add(vec2(0, sv.mul(-1.5))), roughL.mul(0.6)).rgb.add(mirror.node(muv.add(vec2(0, sv.mul(-0.5))), roughL.mul(0.6)).rgb)
					.add(mirror.node(muv.add(vec2(0, sv.mul(0.5))), roughL.mul(0.6)).rgb).add(mirror.node(muv.add(vec2(0, sv.mul(1.5))), roughL.mul(0.6)).rgb).mul(0.25);
			} else mc = mirror.node(muv, roughL.mul(0.6)).rgb;
			// rough water mirrors less of the banks and more of the sky above them (S.skyMix: how fast, per unit rms slope)
			if (S.skyMix) mc = mix(mc, skyC, clamp(sqrt(unres).mul(S.skyMix), 0, 0.85));
			/* a stream's planar mirror is fitted to the whole river and drawn from a few texels, so a ribbon a few pixels wide samples the dark bank beside it; with distance the mirror gives way to the sky, which a grazing narrow stream really does mirror (Fresnel) */
			scene = mix(skyC, mc, frame === 'stream' ? U.mirrorOn.mul(smoothstep(110, 25, dist)) : U.mirrorOn);
		}
		if (tier.ssr) {
			const Ns = normalize(mix(vec3(0, 1, 0), N, 0.45));
			const Rs = reflect(V.negate(), Ns);
			const Rsv = normalize(cameraViewMatrix.mul(vec4(Rs.x, max(Rs.y, 0.02), Rs.z, 0)).xyz);
			const need = Fr0p.mul(U.surround).mul(8).mul(S.ssrNeed ? S.ssrNeed(C) : 1);   // full march once the reflection shows at ~12% or more
			const ssr = ssrNode({ frame: frameT, depth: depthT, posView: pv, dirView: Rsv, steps: U.ssrSteps, maxDist: float(90), lod: roughL, need, minSteps: S.ssrNeed ? 0 : 3 });
			scene = mix(scene, ssr.rgb, ssr.a);
		}
		if (MO) scene = mix(scene, skyC, mixK);   /* the lake mirrors the sky alone (no mirror pass, no SSR): so does the stream as it reaches it */
		const refl = mix(skyC, scene, U.surround).toVar();
		// the pearl: a thin-film sheen that shifts with angle and ripple
		const film = cos(vec3(0, 2.1, 4.2).add(NdV.mul(9)).add(Gw.x.mul(14))).mul(0.5).add(0.5);
		const reflP = mix(refl, refl.mul(film.mul(0.7).add(0.55)).add(film.mul(light).mul(0.12)), U.pearl.mul(NdV.oneMinus()));
		// ---- Fresnel, glitter
		const Fr0 = NdV.oneMinus().pow(5).mul(0.98).add(0.02);
		const Fres = Fr0.add(Fr0.oneMinus().mul(mc('silver')).mul(NdV.oneMinus().pow(3))).add(U.pearl.mul(0.08)).mul(edgeF).toVar();
		/*
 * a stream far off is rough below the pixel, so its mirror is weaker at a glancing look (the mean over its ripples) and its own tint shows; flow streaks drift
 * down it (an advected long, thin pattern on the Fresnel), so mid and far water reads as moving
 */
		if (frame === 'stream') {
			const sc2 = vec2(6, 0.8), st = advect2({ tex: detailT, uv: q.div(sc2).add(0.37), flow: fF.div(sc2), time: U.time, cycle: float(2.7), lod: clamp(log2(fp.div(0.8).mul(256)), 0, 8), jitter: macro });
			const sp = st.a.b.mul(st.wa).add(st.b.b.mul(st.wb)), far = smoothstep(0.02, 0.2, fp), cap = MO ? mix(mix(float(1), float(0.62), far), float(1), mixK) : mix(float(1), float(0.62), far);
			Fres.assign(Fres.mul(cap).mul(sp.sub(0.5).mul(0.35).mul(smoothstep(0.02, 0.12, fp)).add(1)).min(1));
		}
		const H = normalize(sun.add(V));
		const a2 = clamp(roughL.mul(0.012).add(0.0025), 0.0025, 0.2).pow(1).toVar();
		const NdH = max(dot(N, H), 0);
		const D = rp ? rp.aniso({ N, H, fW, a2, speed }) : a2.div(NdH.mul(NdH).mul(a2.sub(1)).add(1).pow(2).mul(Math.PI));
		const spec = sunColor.mul(min(D.mul(0.25).mul(Fr0), 60)).mul(U.glitter).mul(sunUp).mul(step(0, dot(N, sun))).mul(edgeF).mul(svw.y.mul(-0.85).add(1));
		// ---- foam: the edge line (lapping), stones and eddies (baked), advected bubbles
		const lapT = sin(U.time.mul(1.7).add(q.x.mul(0.6)).add(macro.mul(5))).mul(0.5).add(0.5);
		const broken = smoothstep(0.35, 0.75, detailT.sample(q.div(9).add(0.3)).level(0).a);   // the edge line comes and goes
		const edgeFoam = smoothstep(U.lap.mul(lapT).add(0.1), 0.0, depthV).mul(smoothstep(0, 0.01, depthV)).mul(broken);
		/*
 * WHITE WATER on a stream, from the flow and the bed, in the shader: a band along both edges (wider and whiter the faster it runs),
 * the stones' baked collars, pillows and wakes at full strength (not squared), broken white where the bed steepens (aSlope), and a foam line where it meets the lake; all of it drawn through the
 * advected bubble pattern below, so it streams with the current; the calm lake (frame 'wind') gets none of it
 */
		const stoneF = frame === 'stream' ? f.shape.w.mul(0.85) : f.shape.w.mul(f.shape.w);
		let white = float(0);
		if (frame === 'stream') {
			const run = smoothstep(0.05, 0.6, U.flow), edgeS = f.shape.y, bandW = run.mul(0.2).add(0.25);
			const band = smoothstep(bandW.negate(), bandW.mul(-0.25), edgeS).mul(smoothstep(0.12, -0.01, edgeS)).mul(f.inside).mul(run.mul(0.4).add(0.6));
			const steep = smoothstep(0.012, 0.05, attribute('aSlope', 'float')).mul(smoothstep(0.25, 0.7, macro.add(rif.mul(0.4))));
			white = band.mul(0.9).add(steep.mul(0.6));
			if (MO) white = white.add(smoothstep(U.mouthS.sub(3.2), U.mouthS.sub(2.2), q.x).mul(smoothstep(U.mouthS.sub(0.9), U.mouthS.sub(1.6), q.x)).mul(0.5).mul(run.mul(0.6).add(0.4)));
		}
		/* the white water reads the foam knob gently (a calm clear river's foam 0.3 still whitens its edges; 0 leaves half) */
		const amount0 = clamp(stoneF.mul(f.inside).add(edgeFoam.mul(0.55)).add(core.mul(0.35)).add(rif.mul(0.12)).mul(U.foam).add(white.mul(U.foam.mul(0.5).add(0.5).min(1.5))).add(S.foam ? S.foam(C) : 0), 0, 1);
		const amount = (rp ? max(amount0, clamp(rA.sim.x.mul(U.foam).mul(0.75).add(aer.mul(0.3)), 0, 1)) : amount0).toVar();   // + foam carried by the flow
		// streaks: the bubble pattern is drawn out along the flow (2.5 m along, 0.9 m across per tile)
		const fsc = vec2(...(S.foamScale ?? [2.5, 0.9]));   // metres per foam tile along / across the frame
		const fs = advect2({ tex: detailT, uv: q.div(fsc), flow: fF.div(fsc), time: U.time, cycle: float(3.1), lod: clamp(log2(fp.div(0.9).mul(256)), 0, 8), jitter: macro });
		const pat = fs.a.b.mul(fs.wa).add(fs.b.b.mul(fs.wb)).toVar();
		const foam = smoothstep(amount.oneMinus().mul(0.9).add(0.12), amount.oneMinus().mul(0.9).add(0.32), pat).mul(amount.mul(0.55).add(0.2)).mul(edgeF.mul(0.6).add(0.4)).toVar();
		const foamC = sunColor.mul(max(sun.y, 0).mul(0.6)).add(ambient.mul(0.95)).add(U.glowColor.mul(U.glow).mul(0.3)).mul(pat.mul(0.3).add(0.62));
		// ---- together
		const fogF = exp(fogD.mul(S.fogScale ?? 1).mul(dist).pow(2).negate()).oneMinus();
		const bedW8 = Tr.x.add(Tr.y).add(Tr.z).div(3).mul(Fres.oneMinus()).mul(foam.oneMinus());   // already fogged in the frame
		const surf = mix(mix(under, reflP, Fres).add(spec), foamC, foam);
		/* the bed seen through it is already in that air */
		const AIR1 = globalThis.__air?.U, fogged = AIR1?.over ? mix(AIR1.over(surf, positionWorld, cameraPosition), surf, bedW8) : mix(surf, fogC, fogF.mul(bedW8.oneMinus()));
		const behind = frameT.sample(screenUV).level(0).rgb.mul(frame === 'stream' ? mix(float(0.62), float(1), smoothstep(0, 1, edgeF)) : float(1));   /* a stream's waterline is wet, darker bed and bank */
		const out = mix(behind, fogged, edgeF.max(foam.mul(smoothstep(0, 0.01, depth0)))).toVar();
		// debug views (U.debug): 1 flow (R speed, G swirl, B standing waves), 2 foam amount, 3 normal, 4 depth & path,
		// 5 caustics alone, 6 reflection alone, 7 refraction alone
		// compiled in only with o.debug, so the shipped shader carries none of it
		if (!o.debug) return out;
		const dv = (n, c) => out.assign(mix(out, c, step(abs(U.debug.sub(n)), 0.5)));
		dv(1, vec3(speed.div(2), length(f.flow.zw).mul(U.eddies).mul(U.flow).mul(2), abs(standG.x).add(abs(standG.y)).mul(4)));
		dv(2, vec3(amount));
		dv(3, N.mul(0.5).add(0.5));
		dv(4, vec3(depthV.div(3), pathV.div(10), edgeF));
		dv(5, tier.caustics ? causticsNode({ detail: detailT, bed: bedW, depth: depthV, flow: fW, time: U.time, sun, size: U.causticSize, strength: U.caustics }).mul(0.4) : vec3(0.4));
		dv(6, refl);
		dv(7, under);
		if (rp) { dv(8, vec3(aer0, aer, 0)); dv(9, vec3(rA.sim.x, rA.shed.z, length(rA.shed.xy))); }
		return out;
	})();

	const material = new THREE.MeshBasicNodeMaterial();
	const meshes = [];
	// o.auto: the clock and the mirror run from the render itself (WaterDriverNode), for hosts that never call update(); o.auto.samples() the mirror's fit, o.auto.hide() what it leaves out
	const driver = o.auto ? new WaterDriverNode({ mirror, samples: () => o.auto.samples?.() ?? [], hide: () => [...meshes, ...(o.auto.hide?.() ?? [])], rate: () => k.mirrorRate ?? 1,
		tick: (dt) => { U.time.value += globalThis.__lensFrozen ? 0 : dt * (env.reducedMotion ? 0.05 : 1) * k.motion; o.auto.tick?.(dt); } }) : null;
	material.colorNode = driver ? colorNode.add(driver) : colorNode;
	if (S.position) material.positionNode = S.position;
	/* a river that runs into another (o.meet): its sheet dissolves pixel by pixel into the other's over aMeet, so neither ends in an edge; only that river's shader has it */
	if (o.meet) material.maskNode = attribute('aMeet', 'float').greaterThan(fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))))).mul(0.98).add(0.01));
	material.fog = false;
	material.name = 'water';
	if (rp) material.positionNode = rp.displace();

	const api = {
		material, uniforms: U, knobs: k, mirror, mirrorRules, markMirror,
		set(next) {
			Object.assign(k, next);
			for (const [name, v] of Object.entries(next)) {
				if (!U[name]) continue;
				if (isColor(name)) U[name].value.set(v); else U[name].value = v;
			}
		},
		update({ dt = 1 / 60, camera, renderer = env.renderer, scene = env.scene, samples } = {}) {
			const motion = (env.reducedMotion ? 0.05 : 1) * k.motion;
			U.time.value += globalThis.__lensFrozen ? 0 : dt * motion;
			if (mirror && camera && renderer && scene) {
				const size = renderer.getDrawingBufferSize(new THREE.Vector2());
				mirror.setSize(size.x, size.y);
				if (samples) mirror.fitPlane(camera, samples);
				mirror.render(renderer, scene, camera, meshes);
			}
		},
		fitPlane: (camera, samples) => mirror?.fitPlane(camera, samples),
		attach(mesh) { mesh.material = material; mesh.renderOrder = o.order ?? 10; meshes.push(mesh); markMirror(mesh, false); return mesh; },
		driver,
		bank: bankNodes(U, fieldsAt, rp),
		surface: S,
	};
	return api;
}

// Helpers for the scene's own materials: the wet band, the water's glow on its banks, under-water.
function bankNodes(U, fieldsAt, rp = null) {
	// at(p) → { h: height (above the water surface), m, negative under it; edge: m outside the water's edge; inside 0/1 }
	const at = (p) => { const f = fieldsAt(p); return { h: p.y.sub(f.shape.x), edge: f.shape.y, inside: f.inside }; };
	// returned TSL nodes, read by the scene's materials (the test page's terrain, stones and trees):
	//   wet(p).x  wetness: 0..1, the dark wet band and everything under water
	//   wet(p).y  fresh (new): 0..1, the glossy strip just lapped by a wave
	//   glow(p)   Ce (emission): rgb light the water gives its banks, linear, 0..~6 (liquid light)
	//   under(p)  under (new): 1 below the water surface, 0 above
	return {
		wet: (p) => {
			const { h, edge, inside } = at(p);
			const lapA = U.lap.mul(sin(U.time.mul(1.7).add(p.x.mul(0.6)).add(p.z.mul(0.9))).mul(0.5).add(0.5)).toVar();
			const near = smoothstep(4, 1, edge).mul(inside);
			// the band's top wicks up unevenly (macro noise ±40%) and the band darkens toward the water
			const n = sharedTextures().detailNode.sample(p.xz.div(3.3)).level(0).a;
			const top0 = U.wet.mul(n.mul(0.8).add(0.6));
			const top = rp ? top0.add(rp.splash(p).mul(U.splash)) : top0;   // fast water throws itself higher up stones and banks
			const wet = smoothstep(lapA.add(top), lapA, h).pow(0.6).mul(near);
			const fresh = smoothstep(lapA.add(0.025), lapA.mul(0.5), h).mul(near);
			return vec2(wet, fresh);
		},
		glow: (p) => {
			const { h, edge, inside } = at(p);
			return U.glowColor.mul(U.glow).mul(exp(max(edge, 0).negate().div(U.glowReach))).mul(exp(max(h, 0).negate().div(U.glowReach.mul(0.6)))).mul(inside);
		},
		under: (p) => { const { h, inside } = at(p); return step(h, 0).mul(inside); },
		at,   // { h: metres above the water level, edge: metres outside the water's edge, inside: 1 over the river }
	};
}

// ---------------------------------------------------------------- the river

// finer rows for a displaced surface: each segment of the line split into k (rows carry s, x, z, tx, tz, nx, nz, level,
// hw with the bed.line meanings, linearly interpolated)
function subdivide(pts, k) {
	const out = [];
	for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < k; j++) {
		const a = pts[i], b = pts[i + 1], t = j / k, q = {};
		for (const key of ['s', 'x', 'z', 'tx', 'tz', 'nx', 'nz', 'level', 'hw', 'slope']) q[key] = a[key] + (b[key] - a[key]) * t;
		out.push(q);
	}
	out.push(pts[pts.length - 1]);
	return out;
}

export function createRiver(env, { line, heightAt, bed }, params = {}) {
	const knobs = Object.assign(knobsFor(), params.knobs);
	const R = params.rapids;   // fast water: { ledges, ledgeHeight } (water-rapids.js); absent = exactly the river as before
	bed = bed || riverBed(line, heightAt, R ? { width: knobs.width, depth: knobs.depth, banks: knobs.banks, sink: knobs.sink, ledges: R.ledges ?? 0, ledgeHeight: R.ledgeHeight }
		: { width: knobs.width, depth: knobs.depth, banks: knobs.banks, sink: knobs.sink });
	const height = bed.height;
	// stones in: { x, z: P.x, P.z, m; r: pscale (radius), m; rise: top height ÷ r, unitless (new, default 1.25) }
	// stones out (+): y: P.y, the ground under the stone, m; top: height (world y) of the stone's top, m; read by both bakes
	const stones = (params.stones || []).map(s => { const y = height(s.x, s.z); return { ...s, y, top: y + s.r * (s.rise ?? 1.25) }; });
	const fields = params.fields ?? bakeFlow(bed, stones, { cell: params.cell ?? 0.5 });   // params.fields, baked a task before (sea/water.js), so the bake and the build are two tasks
	const tierR = TIERS[params.tier || 'desktop'];
	const rapids = R ? bakeRapids(bed, fields, stones) : null;
	const sim = rapids ? new RapidsSim(fields, rapids) : null;
	const water = waterMaterial(env, knobs, { tier: params.tier, frame: 'stream', halfWidth: 1, fields, debug: params.debug, tierOverride: params.tierOverride, rapids: rapids ? { rapids, sim } : undefined, glow: params.glow, auto: params.auto, order: params.order, mouth: params.mouth, meet: !!bed.meet });
	if (sim) sim.build(water.uniforms);
	// the ribbon: across from -1 to 1 of the half width plus an overlap that runs under the banks
	const pts = bed.line, AC = R ? 64 : 24, rowPts = R ? subdivide(pts, 4) : pts, rows = rowPts.length, pos = [], dep = [], flo = [], alo = [], acr = [], slo = [], met = [], idx = [];
	for (const q of rowPts) {
		const over = q.hw + Math.max(0.8, bed.params.banks * 0.45);
		for (let c = 0; c <= AC; c++) {
			const a = c / AC * 2 - 1, d = a * over, x = q.x + q.nx * d, z = q.z + q.nz * d;
			// position: P (Houdini), on the water surface, m, world space
			// aDepth: depth (ours), water depth under the vertex, m, can be < 0 under the banks, written here, read by waterMaterial
			// aFlow: flow (ours), unit downstream direction of the centre line (x, z), -1..1, read by waterMaterial (stream frame)
			// aAlong: curveu (Houdini; in metres, not 0..1), distance along the centre line, m, 0..river length, read by waterMaterial
			// aAcross: across (ours), signed distance from the centre line, m, -(half width + overlap)..+, read by waterMaterial
			// aMeet: how much of this sheet shows where the river runs into another (bed.meet, river-land.js), 1..0; only that river carries it
			const mt = bed.meet?.(x, z, d, q.s, q.hw, q.level), y = mt ? mt.y : q.level; if (mt) met.push(mt.a);
			pos.push(x, y, z); dep.push(y - height(x, z)); flo.push(q.tx, q.tz); alo.push(q.s); acr.push(d); slo.push(Math.max(0, -(q.slope ?? 0)));
		}
	}
	for (let r = 0; r < rows - 1; r++) for (let c = 0; c < AC; c++) {
		const a = r * (AC + 1) + c, b = a + AC + 1;
		idx.push(a, a + 1, b, a + 1, b + 1, b);
	}
	// the ribbon is CHUNKS of about 48 m of river, each its own mesh with its own vertex slice and three index levels (full, half, quarter: the floor, always resident); update(camera) draws a chunk only inside the frustum widened by the guard band, at the level its cell size on screen asks for, and lets the full levels' GPU buffers go after 6 s out of view. The CPU keeps every level, so a turn uploads a chunk in the same frame. ?viewwater=0 draws the one whole ribbon as before. A coarser level only skips rows and columns of the same lattice (flat water: no crack, the shared edge is a line).
	const VW = VIEW_WATER, W1 = AC + 1, whole = viewWaterOff();
	const A = { position: new Float32Array(pos), aDepth: new Float32Array(dep), aFlow: new Float32Array(flo), aAlong: new Float32Array(alo), aSlope: new Float32Array(slo), aAcross: new Float32Array(acr), ...(bed.meet ? { aMeet: new Float32Array(met) } : null) };
	const ITEM = { position: 3, aDepth: 1, aFlow: 2, aAlong: 1, aSlope: 1, aAcross: 1, aMeet: 1 };
	const spans = whole ? [{ a: 0, b: rows - 1 }] : chunkSpans(rowPts.map((q) => q.s), VW.chunkM);
	const group = new THREE.Group(), chunks = [];
	for (const sp of spans) {
		const nR = sp.b - sp.a + 1, geo = new THREE.BufferGeometry();
		for (const k in A) geo.setAttribute(k, new THREE.BufferAttribute(A[k].slice(sp.a * W1 * ITEM[k], (sp.b + 1) * W1 * ITEM[k]), ITEM[k]));
		const cpu = whole ? [Uint32Array.from(idx)] : [Uint32Array.from(gridIndex(nR, AC, 1, 1)), Uint32Array.from(gridIndex(nR, AC, 2, 2)), Uint32Array.from(gridIndex(nR, AC, 4, AC >= 48 ? 16 : 6))];
		const mesh = water.attach(new THREE.Mesh(geo)); mesh.name = 'river-water';
		const c = { mesh, geo, cpu, gpu: new Array(cpu.length).fill(null), level: -1, a: sp.a, b: sp.b, drawn: whole };
		const lastQ = rowPts[sp.b], firstQ = rowPts[sp.a]; let wsum = 0; for (let r = sp.a; r <= sp.b; r++) wsum += (rowPts[r].hw + Math.max(0.8, bed.params.banks * 0.45)) * 2 / AC;
		c.cellW = wsum / nR; c.cellL = Math.max(0.05, (lastQ.s - firstQ.s) / Math.max(1, nR - 1));
		geo.computeBoundingSphere(); c.sph = geo.boundingSphere.clone();
		c.gpu[0] = new THREE.BufferAttribute(cpu[0], 1); geo.setIndex(c.gpu[0]); c.level = 0;   /* until the first update(camera) a chunk draws whole, culled by three as the one ribbon was (a river nobody updates still shows) */
		group.add(mesh); chunks.push(c);
	}
	const mesh = heartbeat(THREE, chunks[0].geo, (m) => water.attach(m), 'river-water-tick'); group.add(mesh);   /* web/landscape.js hooks the update on this mesh's onBeforeRender: it must always be drawn */
	const park = createPark(VW.parkMs), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp3 = new THREE.Sphere(), VWS = { id: line.length, chunks: chunks.length, shown: 0, tris: 0, levels: [0, 0, 0], parked: 0, uploads: 0, floorTris: chunks.reduce((s, c) => s + c.cpu[c.cpu.length - 1].length / 3, 0), totalTris: idx.length / 3, msLast: 0, whole, mid: [pts[pts.length >> 1].x, pts[pts.length >> 1].level, pts[pts.length >> 1].z], bytes: () => { let vert = 0, idx = 0; for (const c of chunks) { if (!c.drawn) continue; for (const k in c.geo.attributes) vert += c.geo.attributes[k].array.byteLength; for (const a of c.gpu) if (a) idx += a.array.byteLength; } return { vert, idx }; } };
	let lastKey = '', nextPark = 0; const turnRate = createTurnRate(), grave = createGrave();
	function pick(camera) {
		if (whole) return;
		grave.sweep();
		const t0 = performance.now(), key = camera.matrixWorld.elements.join() + camera.projectionMatrix.elements[5] + (camera.view?.fullHeight ?? ''), omega = turnRate.update(camera.matrixWorld.elements, t0);
		if (key === lastKey && t0 < nextPark) return;
		lastKey = key; nextPark = t0 + 1000;
		pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm, THREE.WebGPUCoordinateSystem, revOf(camera));
		const cp = camera.position, ppr = pprOf(camera.fov ?? 50, camera.view?.fullHeight || globalThis.innerHeight || 1080);
		VWS.shown = 0; VWS.tris = 0; VWS.levels = [0, 0, 0];
		chunks.forEach((c, i) => {
			const d = Math.max(0.01, Math.hypot(c.sph.center.x - cp.x, c.sph.center.y - cp.y, c.sph.center.z - cp.z) - c.sph.radius);
			sp3.center.copy(c.sph.center); sp3.radius = c.sph.radius + guardRadius(d, omega, VW);
			if (!fr.intersectsSphere(sp3)) { c.mesh.visible = false; return; }
			park.seen(i, t0);
			const L = levelFor(Math.min(c.cellW, c.cellL), d, ppr, VW.levels, VW.cellPx);
			if (!c.gpu[L]) { c.gpu[L] = new THREE.BufferAttribute(c.cpu[L], 1); VWS.uploads++; }
			if (c.level !== L) { c.geo.setIndex(c.gpu[L]); c.level = L; }
			c.mesh.visible = true; c.drawn = true; VWS.shown++; VWS.levels[L]++; VWS.tris += c.cpu[L].length / 3;
		});
		const last = chunks[0].cpu.length - 1;
		for (const i of park.due(t0)) {   /* unseen for parkMs: the full levels' GPU index buffers are let go (the floor stays); the CPU rows stay */
			const c = chunks[i]; park.forget(i);
			if (c.level !== last) { c.gpu[last] ??= new THREE.BufferAttribute(c.cpu[last], 1); c.geo.setIndex(c.gpu[last]); c.level = last; }
			for (let L = 0; L < last; L++) if (c.gpu[L]) { const a = c.gpu[L]; grave.bury(() => a.dispose?.()); c.gpu[L] = null; VWS.parked++; }
		}
		VWS.msLast = performance.now() - t0;
	}
	(globalThis.__viewWater ??= new Set()).add(VWS);
	// lights that carry the glow to anything in the scene (liquid light); intensity follows the glow knob
	const lights = new THREE.Group();
	for (let i = 0; i < 6; i++) {
		const q = pts[Math.floor((i + 0.5) / 6 * (pts.length - 1))];
		const l = new THREE.PointLight(0xffffff, 0, 0, 1.6); l.position.set(q.x, q.level + 0.6, q.z); lights.add(l);
	}
	// the lights join the scene only while the water glows: six point lights at intensity 0 still enter every lit material's shader (the coral valley fell to 10 fps)
	if (knobs.glow > 0) group.add(lights);
	// spray and mist from stones in fast water and from jumps (not on phones)
	const spray = rapids && tierR.caustics ? new Spray({ emitters: rapids.sprayEmitters, U: water.uniforms, sun: env.sun?.dir, sunColor: env.sun?.color, ambient: env.ambient }) : null;
	if (spray) { spray.object.userData.noMirror = true; group.add(spray.object); }
	if (sim && env.renderer) sim.warm(env.renderer, 300);   // foam trails already laid down at the first frame
	const samples = pts.filter((_, i) => i % 3 === 0).map(q => {
		const n = new THREE.Vector3(-q.tx * q.slope, 1, -q.tz * q.slope).normalize();
		return { x: q.x, y: q.level, z: q.z, nx: n.x, ny: n.y, nz: n.z };   // P (m, on the water surface) and N (unit); read by PlanarMirror.fitPlane
	});
	function syncLights() {
		const c = new THREE.Color(water.knobs.glowColor);
		for (const l of lights.children) { l.color.copy(c); l.intensity = water.knobs.glow * 3; l.distance = water.knobs.glowReach * 3; }
		if (water.knobs.glow > 0 && !lights.parent) group.add(lights); else if (!(water.knobs.glow > 0) && lights.parent) group.remove(lights);
	}
	syncLights();
	return {
		group, heightAt: height, bed, water, fields, stones, bank: water.bank, lights, samples, mesh, chunks, view: VWS, rapids, sim, spray,
		set(k) { water.set(k); syncLights(); },
		update(camera, { dt = 1 / 60 } = {}) {
			pick(camera);
			water.update({ dt, camera, samples });
			if (sim || spray) {
				const m = (env.reducedMotion ? 0.05 : 1) * water.knobs.motion;
				sim?.step(env.renderer, dt * m);
				spray?.update(env.renderer, dt * m);
			}
		},
		dispose() { for (const c of chunks) c.geo.dispose(); mesh.geometry.dispose(); globalThis.__viewWater?.delete(VWS); water.material.dispose(); water.mirror?.dispose(); fields.dispose(); rapids?.dispose(); sim?.dispose(); spray?.dispose(); },
	};
}
