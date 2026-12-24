// water-caustics.js: light patterns on whatever lies under the water (bed, stones, sunken glass), generated in code, moving with the flow, softening and fading with depth, split slightly into colour. How: once at start-up, a periodic ripple height field refracts a dense grid of light rays down to a focal depth and the rays are splatted where they land (the light-ray method of Evan Wallace's WebGL Water, rebuilt from the description: no code taken). Two such patterns from two different surfaces go into one tileable half-float texture with mipmaps; a bubbly foam pattern and a low-frequency macro noise share the same texture (B and A), so the water shader samples one texture for caustics, foam and anti-tiling variation. In the water shader, the bed point under each pixel is known from the depth buffer, so the pattern is projected onto it along the refracted sun ray, advected with the flow by the two-phase flow-map scheme (Vlachos 2010, method only) and blurred by mip level as the water deepens. No extra pass: it costs 6 texture taps inside the water pass. Interface makeDetailTexture({ size = 256, seed = 7 }) -> THREE.DataTexture R,G caustic patterns (mean 1), B foam, A macro. causticsNode({ detail, bed, depth, flow, time, sun, size, strength, cycle }) -> vec3 TSL node: a multiplier for the light reaching the bed (1 = no change). `detail` is texture(makeDetailTexture()), `bed` the world position under the water, `depth` metres of water above it, `flow` world-space m/s, `sun` the direction toward the sun. Credits: Evan Wallace, WebGL Water (2011), method only. Alex Vlachos, "Water Flow in Portal 2" (SIGGRAPH 2010), method only. Code:

import * as THREE from 'three';
import { Fn, vec2, vec3, vec4, float, int, uniform, uniformArray, texture, normalize, dot, length, step, floor, pow, If, Loop, positionWorld, refract, fract, abs, sqrt, mix, sin, smoothstep, exp, clamp, log2, max } from 'three/tsl';

function rng(seed) {
	let s = seed >>> 0 || 1;
	return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296);
}

// a periodic height field on the unit tile as a list of waves with integer wave vectors
function waves(rand, count, kMin, kMax, slope) {
	const list = [];
	while (list.length < count) {
		const kx = Math.round((rand() * 2 - 1) * kMax), ky = Math.round((rand() * 2 - 1) * kMax), k = Math.hypot(kx, ky);
		if (k < kMin || k > kMax) continue;
		list.push({ kx, ky, a: Math.pow(k, -slope), p: rand() * Math.PI * 2 });
	}
	return list;
}

export function caustic(size, rand) {
	const W = waves(rand, 28, 2, 9, 1.6), out = new Float32Array(size * size), S = size * 2;
	// gradient of h at each ray origin, then normalise so the strongest focus lands near the tile's chosen depth
	const gx = new Float32Array(S * S), gy = new Float32Array(S * S);
	let rms = 0;
	/*
 * cos(a + b) = cos a cos b - sin a sin b with a along x (and the phase) and b along y, the
 * cosines and sines made once per row and per column; the same field to rounding (the half floats it lands in read the same)
 */
	const NW = W.length, CX = new Float64Array(NW * S), SX = new Float64Array(NW * S), CY = new Float64Array(NW * S), SY = new Float64Array(NW * S);
	for (let q = 0; q < NW; q++) { const w = W[q]; for (let i = 0; i < S; i++) { const a = 2 * Math.PI * w.kx * (i / S) + w.p, b = 2 * Math.PI * w.ky * (i / S); CX[q * S + i] = Math.cos(a); SX[q * S + i] = Math.sin(a); CY[q * S + i] = Math.cos(b); SY[q * S + i] = Math.sin(b); } }
	for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
		let ax = 0, ay = 0;
		for (let q = 0; q < NW; q++) { const w = W[q], c = (CX[q * S + i] * CY[q * S + j] - SX[q * S + i] * SY[q * S + j]) * w.a * 2 * Math.PI; ax += c * w.kx; ay += c * w.ky; }
		gx[j * S + i] = ax; gy[j * S + i] = ay; rms += ax * ax + ay * ay;
	}
	rms = Math.sqrt(rms / (S * S));
	const reach = 0.1 / rms;   // ray displacement per unit slope: tuned so cusps form but the pattern stays a net
	for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
		let x = (i + 0.5) / S - gx[j * S + i] * reach, y = (j + 0.5) / S - gy[j * S + i] * reach;
		x = (x - Math.floor(x)) * size - 0.5; y = (y - Math.floor(y)) * size - 0.5;
		const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
		const xa = (x0 + size) % size, xb = (x0 + 1 + size) % size, ya = (y0 + size) % size, yb = (y0 + 1 + size) % size;
		out[ya * size + xa] += (1 - fx) * (1 - fy); out[ya * size + xb] += fx * (1 - fy); out[yb * size + xa] += (1 - fx) * fy; out[yb * size + xb] += fx * fy;
	}
	// a one-texel blur (the sun is not a point), then mean 1
	const blur = new Float32Array(size * size);
	let sum = 0;
	for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
		let v = 0;
		for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) v += out[((j + dj + size) % size) * size + (i + di + size) % size] * (di === 0 ? 2 : 1) * (dj === 0 ? 2 : 1);
		blur[j * size + i] = v / 16; sum += v / 16;
	}
	const mean = sum / (size * size);
	for (let n = 0; n < blur.length; n++) blur[n] = Math.min(blur[n] / mean, 12);
	return blur;
}

// periodic Worley F1 on an n×n cell grid, 0 at a feature point
function worley(size, n, rand) {
	const pts = [];
	for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([(i + rand()) / n, (j + rand()) / n]);
	const out = new Float32Array(size * size);
	for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
		const x = (i + 0.5) / size, y = (j + 0.5) / size, ci = Math.floor(x * n), cj = Math.floor(y * n);
		let d = 9;
		for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
			const ii = (ci + a + n) % n, jj = (cj + b + n) % n, p = pts[jj * n + ii];
			const px = p[0] + (ci + a - ii) / n, py = p[1] + (cj + b - jj) / n;   // the wrapped neighbour, moved next door
			const ddx = x - px, ddy = y - py;
			d = Math.min(d, ddx * ddx + ddy * ddy);
		}
		out[j * size + i] = Math.sqrt(d) * n;
	}
	return out;
}

function valueNoise(size, n, rand) {
	const g = Array.from({ length: n * n }, rand), out = new Float32Array(size * size);
	for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
		const x = i / size * n, y = j / size * n, x0 = Math.floor(x), y0 = Math.floor(y);
		let fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
		const v = (a, b) => g[((b + n) % n) * n + (a + n) % n];
		out[j * size + i] = (v(x0, y0) * (1 - fx) + v(x0 + 1, y0) * fx) * (1 - fy) + (v(x0, y0 + 1) * (1 - fx) + v(x0 + 1, y0 + 1) * fx) * fy;
	}
	return out;
}

export function makeDetailTexture({ size = 256, seed = 7 } = {}) {
	const rand = rng(seed);
	const c1 = caustic(size, rand), c2 = caustic(size, rand);
	const big = worley(size, 6, rand), small = worley(size, 22, rand), tiny = worley(size, 48, rand);
	const m1 = valueNoise(size, 4, rand), m2 = valueNoise(size, 9, rand);
	const data = new Uint16Array(size * size * 4), h = THREE.DataUtils.toHalfFloat;
	for (let n = 0; n < size * size; n++) {
		// foam: clumps (big cells, bright at their centres) broken by bubbles (small cells, dark rims)
		const clump = 1 - Math.min(1, big[n] * 0.85), bub = Math.min(1, small[n] * 1.1), fine = Math.min(1, tiny[n] * 1.2);
		const foam = Math.max(0, Math.min(1, clump * 0.75 + bub * 0.3 + fine * 0.15 - 0.1));
		// detailTex.r caustic A (new "caustic"): light gathered on the bed, mean 1, 0..12, from surface field 1 detailTex.g caustic B: the same from a second surface; the shader blends A and B with time detailTex.b foam pattern (new "foamPattern"): 0..1 bubbles and clumps, thresholded by foam amount detailTex.a macro noise (new "macro"): 0..1 low-frequency variation (anti-tiling, edge breaks, wet-band wicking) written once at start-up; read by the water shader, causticsNode, the bank wetness and RapidsSim's shader pieces
		data[n * 4] = h(c1[n]); data[n * 4 + 1] = h(c2[n]); data[n * 4 + 2] = h(foam); data[n * 4 + 3] = h(m1[n] * 0.65 + m2[n] * 0.35);
	}
	const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
	t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
	return t;
}

/* one detail texture for every user on the page */
let SHARED = null;
export const sharedDetailTexture = () => (SHARED ??= makeDetailTexture({ size: 256, seed: 7 }));

// The two-phase flow map: two copies of a texture slide along the flow, each reset while the other is at full weight,
// so the pattern moves without ever stretching. Phase noise (`jitter`, 0..1 per region) hides the shared reset pulse.
export const advect2 = ({ tex, uv, flow, time, cycle, lod, jitter = float(0) }) => {
	const p0 = fract(time.div(cycle).add(jitter)).toVar(), p1 = fract(p0.add(0.5));
	const a = tex.sample(uv.sub(flow.mul(p0.sub(0.5).mul(cycle)))).level(lod);
	const b = tex.sample(uv.add(vec2(0.37, 0.61)).sub(flow.mul(p1.sub(0.5).mul(cycle)))).level(lod);
	const wa = abs(p0.mul(2).sub(1)).oneMinus();   // 0 at its reset, 1 halfway; wa + wb = 1
	// a, b: the texel of each flow-map phase (vec4); wa, wb: their weights, 0..1, wa + wb = 1
	return { a, b, wa, wb: wa.oneMinus() };
};

export const causticsNode = ({ detail, bed, depth, flow, time, sun, size, strength, cycle = float(2.4) }) => Fn(() => {
	const down = refract(sun.negate(), vec3(0, 1, 0), 1 / 1.333).toVar();
	// where the light that reaches this bed point crossed the surface: the pattern lives on the surface
	const entry = bed.xz.add(down.xz.mul(depth.div(down.y.min(-0.05)))).toVar();
	const uv = entry.div(size);
	const lod = clamp(log2(depth.mul(1.6).add(1)).mul(1.4), 0, 6);
	const boil = sin(time.mul(0.21)).mul(0.5).add(0.5);
	// dispersion: red and blue refract a little differently, so their patterns land a few millimetres apart per metre
	// of depth, along the light's direction (a local shift, never a scale about the world origin)
	const disp = down.xz.mul(depth.mul(0.012)).div(size);
	const chan = (shift) => {
		const s = advect2({ tex: detail, uv: uv.add(disp.mul(shift)), flow: flow.div(size), time, cycle, lod });
		const ca = mix(s.a.r, s.a.g, boil).sub(1), cb = mix(s.b.r, s.b.g, boil).sub(1);
		// variance-keeping blend, so the pattern does not dim halfway through each phase
		return ca.mul(s.wa).add(cb.mul(s.wb)).div(sqrt(s.wa.mul(s.wa).add(s.wb.mul(s.wb))));
	};
	const c = vec3(chan(-1), chan(0), chan(1));
	const focus = smoothstep(0.015, 0.3, depth).mul(exp(depth.mul(-0.22)));
	const sunUp = smoothstep(0.0, 0.18, sun.y);
	return clamp(c.mul(strength.mul(focus).mul(sunUp).mul(0.8)).add(1), 0.2, 5);
})();

// LIVE CAUSTICS IN MORE PLACES, no tracer, no extra pass. The same pattern (detail texture R, G) now also lights the villa pools' floor and walls, and a second, small table does the focused light of a round vessel (a bottle's liquid): its bright line on the surface behind it and its shimmer inside. Both act on the light of the scene's KEY (its brightest shadow-casting light) inside the material's own shadow term (material.receivedShadowNode), so they appear only where that light reaches, and three's own lighting does the rest; nothing is drawn twice. liveCausticsOn() -> false with ?livecaustics=0 (Switches row "Live caustics"): the materials build without these pieces (the before, and the cost A/B) causticClock() -> uniform float, seconds of caustic motion on the page clock; it holds while the motion is paused keyLight() -> { pos: vec4 uniform (xyz toward the light with w 0 for a sun; the light's position with w 1 for a lamp or softbox), E: vec4 uniform (rgb its irradiance near the subject, w its angular size in radians, which softens the focus), dirAt(p) -> vec3 node toward the light from p }: found in the frame's scene, kept until that light is gone shadowTimes(shadow, k) -> the shadow node times k (vec3) in the shadow's own type (float, vec3, or the cascades' vec4) lensTable() -> THREE.DataTexture 128 x 96 half float: R the light on a plane D radii behind a round vessel's axis at lateral s radii (1 = as if no vessel), G the mean path in radii lensCasters.register(mesh, info) / unregister(mesh): a vessel's liquid (bottle-draw.js); info = { radii: [8] local radii floor to top, yFloor, yTop, sigma: [3] per metre, glass: [3] the two walls' transmission, ior, casts: () -> boolean, strength }; at most 4 a page are drawn (the nearest the camera) lensReceiver() -> { prime(colorNode), receivedShadowNode } for a surface vessels stand on (studio/plinth.js): inside a vessel's light column the key's shadow factor becomes the light focused through it liquidGlow({ e, d, T, sigma, yTop, cloud, scale, invWorld }) -> vec3 emissive (bottle-draw.js liquidMaterial): the key's light focused on the liquid's far side, the glint looking back along it, and the moving net its surface throws down
export const liveCausticsOn = () => { try { return globalThis.__liveCaustics !== false && new URLSearchParams(globalThis.location?.search ?? '').get('livecaustics') !== '0'; } catch { return true; } };

let CLOCK = null, CLOCK_AT = 0;
export function causticClock() {
	if (CLOCK) return CLOCK;
	CLOCK = uniform(0).onFrameUpdate(() => {
		const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (CLOCK_AT || now)) / 1000)); CLOCK_AT = now;
		/* held while paused: a still scene shows one fixed pattern and nothing here changes */
		if (!globalThis.__lensFrozen) CLOCK.value += dt;
		return undefined;
	});
	CLOCK.name = 'causticClock'; (globalThis.__causticClocks ??= []).push(CLOCK);   /* the page checks read and step it */
	return CLOCK;
}

const KEYL = { light: null, at: -1e9, frame: 0, v: new THREE.Vector3(), t: new THREE.Vector3(), ref: null };
function findKey(scene) {
	let best = null, bs = -1;
	scene.traverse((o) => {
		if (!o.isLight || !o.visible || !o.castShadow || !(o.intensity > 0)) return;
		if (!(o.isDirectionalLight || o.isSpotLight || o.isRectAreaLight || o.isPointLight)) return;
		const s = (o.isDirectionalLight ? 1e6 : 0) + o.intensity * (o.isRectAreaLight ? o.width * o.height : 1);   /* a sun first, else the strongest */
		if (s > bs) { bs = s; best = o; }
	});
	return best;
}
let KEY = null;
export function keyLight() {
	if (KEY) return KEY;
	const pos = uniform(new THREE.Vector4(0.35, 0.8, 0.45, 0)), E = uniform(new THREE.Vector4(3, 3, 3, 0.012));
	pos.onFrameUpdate((frame) => {
		const sc = frame.scene, K = KEYL; K.frame++;
		const alive = (l) => { if (!l || !l.visible || !l.castShadow || !(l.intensity > 0)) return false; let o = l; while (o.parent) o = o.parent; return o === sc; };
		/* the scene is walked only when the light it had is gone, or every 600 frames while it is a lamp or a softbox (a sun is final) */
		if (sc?.isScene && (!alive(K.light) || (!K.light.isDirectionalLight && K.frame - K.at > 600))) { K.light = findKey(sc); K.at = K.frame; }
		const l = K.light; if (!l) return undefined;
		l.updateMatrixWorld(); const P = K.v.setFromMatrixPosition(l.matrixWorld);
		if (l.isDirectionalLight) {
			const tp = l.target ? K.t.setFromMatrixPosition(l.target.matrixWorld) : K.t.set(0, 0, 0), dx = P.x - tp.x, dy = P.y - tp.y, dz = P.z - tp.z, dl = Math.hypot(dx, dy, dz) || 1;
			pos.value.set(dx / dl, dy / dl, dz / dl, 0); E.value.set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, 0.012);
		} else {
			const ref = K.ref ?? (l.target ? K.t.setFromMatrixPosition(l.target.matrixWorld) : K.t.set(0, 0, 0));
			pos.value.set(P.x, P.y, P.z, 1);
			const d2 = Math.max(1e-4, P.distanceToSquared(ref)), dist = Math.sqrt(d2);
			/* irradiance near the subject: a softbox's luminance x its area / d^2, a lamp's candela / d^2; its angular size from there */
			const k = l.isRectAreaLight ? l.intensity * l.width * l.height / d2 : l.intensity / d2, ang = l.isRectAreaLight ? Math.sqrt(l.width * l.height) / dist : 0.03;
			E.value.set(l.color.r * k, l.color.g * k, l.color.b * k, Math.min(0.6, ang));
		}
		return undefined;
	});
	pos.name = 'causticKeyPos'; E.name = 'causticKeyE';
	const dirAt = (p) => normalize(mix(pos.xyz, pos.xyz.sub(p), pos.w));
	KEY = { pos, E, dirAt, state: KEYL, setReference: (v) => { KEYL.ref = v; } }; globalThis.__causticKey = KEY;
	return KEY;
}

/** the shadow node times k in its own type (float: by k's luminance; vec4: rgb only, alpha kept) */
export const shadowTimes = (shadow, k) => Fn((b) => {
	const t = shadow.getNodeType(b);
	if (t === 'float') return shadow.mul(dot(k, vec3(0.2126, 0.7152, 0.0722)));
	if (t === 'vec4') return vec4(shadow.xyz.mul(k), shadow.w);
	return vec3(shadow).mul(k);
})();

// ---- the round vessel's lens: a disc of index n (the liquid; a bottle's walls are thin and bend little) in parallel light, traced in 2D across the light (the horizontal section a sun
// sees, with the Bravais index for its height above the horizon applied in the shader). Each ray refracts in and out (Fresnel both ways) and lands on planes D radii behind the axis: the
// histogram over the lateral offset s is the light there (1 = as if no vessel), rays outside the disc passing straight. Built once, a few ms.
export const LENS = { S: 128, D: 96, sMax: 3, dMax: 12, n: 1.4 };
export const lensFocus = (n) => n / (2 * (n - 1));   /* the paraxial focal line, radii from the axis */
const fresnel = (c, eta) => { const s2 = (1 - c * c) * eta * eta; if (s2 >= 1) return 1; const ct = Math.sqrt(1 - s2), a = (eta * c - ct) / (eta * c + ct), b = (c - eta * ct) / (c + eta * ct); return 0.5 * (a * a + b * b); };
export function lensTableData({ S = LENS.S, D = LENS.D, sMax = LENS.sMax, dMax = LENS.dMax, n = LENS.n, rays = 6000 } = {}) {
	const I = new Float64Array(S * D), P = new Float64Array(S * D), ds = 2 * sMax / S, db = 2 * sMax / rays;
	for (let k = 0; k < rays; k++) {
		const b = -sMax + (k + 0.5) * db;
		if (Math.abs(b) >= 1) { const i = Math.floor((b + sMax) / ds); if (i >= 0 && i < S) for (let j = 0; j < D; j++) I[j * S + i] += db; continue; }
		const x0 = -Math.sqrt(1 - b * b), y0 = b, ci = -x0, eta = 1 / n, k1 = 1 - eta * eta * (1 - ci * ci);
		let tx = eta + (eta * ci - Math.sqrt(k1)) * x0, ty = (eta * ci - Math.sqrt(k1)) * y0; const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
		const u = -2 * (x0 * tx + y0 * ty), x1 = x0 + tx * u, y1 = y0 + ty * u, c2 = x1 * tx + y1 * ty, k2 = 1 - n * n * (1 - c2 * c2);
		const T1 = 1 - fresnel(ci, eta), T2 = k2 > 0 ? 1 - fresnel(c2, n) : 0;
		let ox = 0, oy = 0; if (k2 > 0) { ox = n * tx + (-n * c2 + Math.sqrt(k2)) * x1; oy = n * ty + (-n * c2 + Math.sqrt(k2)) * y1; const ol = Math.hypot(ox, oy); ox /= ol; oy /= ol; }
		for (let j = 0; j < D; j++) {
			const Dj = (j + 0.5) / D * dMax; let s, path, w;
			if (Dj < x1) { s = y0 + ty * (Dj - x0) / tx; path = (Dj - x0) / tx; w = T1; }   /* still inside: the far side seen from within */
			else { if (k2 <= 0 || ox <= 1e-4) continue; s = y1 + oy * (Dj - x1) / ox; path = u; w = T1 * T2; }
			const i = Math.floor((s + sMax) / ds); if (i < 0 || i >= S) continue;
			I[j * S + i] += w * db; P[j * S + i] += w * db * path;
		}
	}
	const out = new Float32Array(S * D * 2);
	for (let j = 0; j < D; j++) for (let i = 0; i < S; i++) {
		/* the sun is not a point: a small blur across, wider with distance (a softbox's size is the shader's mip level) */
		const r = 1 + Math.floor(j / 32); let a = 0, p = 0, ws = 0;
		for (let q = -r; q <= r; q++) { const ii = i + q; if (ii < 0 || ii >= S) continue; const wq = r + 1 - Math.abs(q); a += I[j * S + ii] * wq; p += P[j * S + ii] * wq; ws += wq; }
		out[(j * S + i) * 2] = Math.min(24, a / ws / ds); out[(j * S + i) * 2 + 1] = a > 0 ? p / a : 0;
	}
	return out;
}
let LENS_TEX = null;
export function lensTable() {
	if (LENS_TEX) return LENS_TEX;
	const f = lensTableData(), h = THREE.DataUtils.toHalfFloat, data = new Uint16Array(f.length * 2);
	for (let n = 0; n < f.length / 2; n++) { data[n * 4] = h(f[n * 2]); data[n * 4 + 1] = h(f[n * 2 + 1]); data[n * 4 + 2] = 0; data[n * 4 + 3] = h(1); }
	const t = new THREE.DataTexture(data, LENS.S, LENS.D, THREE.RGBAFormat, THREE.HalfFloatType);
	t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.name = 'lens-caustic-table';
	return (LENS_TEX = t);
}

// ---- the vessels a page has (a bottle's liquid): 13 vec4 each (centre and levels, sigma and casts, glass and ior, 8 radii, strength), written once a frame from their world matrices
const MAXC = 4, PER = 13;
const CAST = { list: new Map(), arr: null, count: null, v: new THREE.Vector3(), s: new THREE.Vector3(), q: new THREE.Quaternion() };
function casterUniforms() {
	if (CAST.arr) return CAST;
	globalThis.__lensCasters = CAST;   /* the page checks read its count and rows */
	CAST.arr = uniformArray(Array.from({ length: MAXC * PER }, () => new THREE.Vector4()), 'vec4');
	CAST.count = uniform(int(0)).onFrameUpdate((frame) => {
		const cam = frame.camera?.position, rows = [];
		for (const [mesh, info] of CAST.list) {
			/*
 * attached to a scene and shown (a level of a THREE.LOD is shown by the LOD each render, so its own flag is not read); the scene being drawn ranks first: a playground's
 * other bottles (thumbnails) live in scenes of their own. Round 3: requiring the drawn scene alone dropped the playground light's own bottle (0 drawn)
 */
			let o = mesh, ok = true, root = mesh; while (o) { if (!o.visible && !o.parent?.isLOD) { ok = false; break; } root = o; o = o.parent; } if (!ok || !root.isScene) continue;
			mesh.updateWorldMatrix(true, false); mesh.matrixWorld.decompose(CAST.v, CAST.q, CAST.s);
			rows.push({ info, x: CAST.v.x, y: CAST.v.y, z: CAST.v.z, k: CAST.s.y, d: (root === frame.scene ? 0 : 1e9) + (cam ? cam.distanceToSquared(CAST.v) : 0) });
		}
		rows.sort((a, b) => a.d - b.d);
		const A = CAST.arr.array, n = Math.min(MAXC, rows.length);
		for (let i = 0; i < n; i++) {
			const { info: f, x, y, z, k } = rows[i], b = i * PER;
			A[b].set(x, y + f.yFloor * k, z, y + f.yTop * k); A[b + 1].set(f.sigma[0], f.sigma[1], f.sigma[2], f.casts?.() ? 1 : 0); A[b + 2].set(f.glass[0], f.glass[1], f.glass[2], f.ior);
			for (let j = 0; j < 8; j++) A[b + 3 + j].set(Math.max(1e-4, f.radii[j] * k), 0, 0, 0);
			A[b + 11].set(f.strength ?? 1, 0, 0, 0);
		}
		if (n && KEY) { const r0 = rows[0]; (KEYL.refV ??= new THREE.Vector3()).set(r0.x, r0.y + (r0.info.yTop * r0.k) * 0.5, r0.z); KEY.setReference(KEYL.refV); }
		return n;
	});
	return CAST;
}
export const lensCasters = {
	register(mesh, info) { casterUniforms(); CAST.list.set(mesh, info); },
	unregister(mesh) { CAST.list.delete(mesh); },
	get size() { return CAST.list.size; },
};

/** the key's light at surface point p after the vessels between them: val (vec3, 1 where none is in the way), w (0..1, a vessel decided it), cast (that vessel casts a map shadow) */
function throughVessels(p) {
	const C = casterUniforms(), K = keyLight(), lut = texture(lensTable()), det = texture(sharedDetailTexture()), clk = causticClock();
	const L = K.dirAt(p).toVar('lvL'), lh = max(length(L.xz), 0.02).toVar('lvLh'), Lh = L.xz.div(lh).toVar('lvLhn');
	const val = vec3(1).toVar('lvVal'), wSum = float(0).toVar('lvW'), cast = float(0).toVar('lvCast');
	Loop(C.count, ({ i }) => {
		const b = i.mul(PER), c0 = C.arr.element(b), sg = C.arr.element(b.add(1)), gl = C.arr.element(b.add(2));
		const d = p.xz.sub(c0.xz), D = dot(d, Lh).negate().toVar(), s = d.x.mul(Lh.y).sub(d.y.mul(Lh.x)).toVar();
		const ys = p.y.add(L.y.mul(D.div(lh))).toVar(), h = ys.sub(c0.y).div(max(c0.w.sub(c0.y), 1e-4)).toVar();
		const hf = clamp(h, 0, 1).mul(6.999), j = int(floor(hf)), fr = fract(hf);
		const r = mix(C.arr.element(b.add(3).add(j)).x, C.arr.element(b.add(4).add(j)).x, fr).toVar();
		const n = gl.w, nb = sqrt(max(n.mul(n).sub(L.y.mul(L.y)), 1.0001)).div(lh), sc = float(lensFocus(LENS.n)).div(nb.div(nb.sub(1).mul(2)));   /* Bravais: the section's own index */
		const u = s.div(r).toVar(), v = D.div(r).mul(sc).toVar();
		const w = step(0, D).mul(smoothstep(0, 0.05, h)).mul(float(1).sub(smoothstep(0.95, 1, h))).mul(float(1).sub(smoothstep(2.6, 3, abs(u)))).mul(float(1).sub(smoothstep(10.5, 12, v))).toVar();
		If(w.greaterThan(0.001), () => {
			/* the key's size softens the focus: its angle x the distance, in table bins (6 radii over 128) */
			const lod = log2(max(K.E.w.mul(D).div(r).div(2 * LENS.sMax / LENS.S), 1));
			const tap = lut.sample(vec2(u.div(2 * LENS.sMax).add(0.5), v.div(LENS.dMax))).level(lod);
			const cosIn = sqrt(max(float(1).sub(L.y.mul(L.y).div(n.mul(n))), 0.05)), path = tap.g.mul(r).div(cosIn);
			const T = exp(sg.xyz.mul(path).negate()).mul(mix(vec3(1), gl.xyz, smoothstep(0, 0.05, tap.g)));
			/* the liquid's surface moving: the net drifts through the focused light, inside the vessel's own column */
			const m = advect2({ tex: det, uv: vec2(s.mul(3.1), ys.mul(1.7)), flow: vec2(0.02, 0.05), time: clk, cycle: float(3.3), lod: float(1.5) });
			const sh = clamp(mix(m.a.r, m.b.r, m.wb).sub(1).mul(0.22).mul(float(1).sub(smoothstep(0.9, 1.4, abs(u)))).add(1), 0.6, 1.8);
			const k = C.arr.element(b.add(11)).x;
			val.assign(mix(val, mix(vec3(1), T.mul(tap.r).mul(sh), k), w)); wSum.assign(max(wSum, w)); cast.assign(max(cast, sg.w.mul(w)));
		});
	});
	return { val, w: wSum, cast };
}
/*
 * for a surface vessels stand on: prime(colorNode) works the vessels out once at the top of the shader, and
 * receivedShadowNode turns the key's shadow factor, where its light passes through a vessel, into the light focused through it (that vessel's own map shadow replaced when it casts one,
 * the factor multiplied when it does not)
 */
export function lensReceiver() {
	const kv = vec3(1).toVar('lensK'), wv = float(0).toVar('lensW'), cv = float(0).toVar('lensC');
	const prime = (col) => Fn(() => { const r = throughVessels(positionWorld); kv.assign(r.val); wv.assign(r.w); cv.assign(r.cast); return col; })();
	const receivedShadowNode = (shadow) => Fn((b) => {
		const t = shadow.getNodeType(b), sv = t === 'float' ? shadow : shadow.x;
		const kk = mix(vec3(sv), kv.mul(mix(vec3(sv), vec3(1), cv)), wv);
		if (t === 'float') return dot(kk, vec3(0.2126, 0.7152, 0.0722));
		if (t === 'vec4') return vec4(kk, shadow.w);
		return kk;
	})();
	return { prime, receivedShadowNode };
}

/** the liquid's own caustic light (emissive), in the vessel's space: e the point on its far side where the view ray leaves, d that ray inside, T the view path's transmission, sigma per
 *  metre, yTop its surface, scale the object's scale, invWorld the inverse world matrix. The key's light focused by the round body on the far side (the table inside the disc), the glint
 *  where the view looks back along that light, and the net the moving surface throws down through it */
export function liquidGlow({ e, d, T, sigma, yTop, cloud, scale, invWorld, strength = float(1), netGain = 0.2 }) {
	const K = keyLight(), lut = texture(lensTable()), det = texture(sharedDetailTexture()), clk = causticClock();
	const Lw = K.dirAt(positionWorld), Ll = normalize(invWorld.mul(vec4(Lw, 0)).xyz).toVar('lgL');
	const lh = max(length(Ll.xz), 0.02), Lh = Ll.xz.div(lh), r = max(length(e.xz), 1e-4);
	const D = dot(e.xz, Lh).negate(), s = e.x.mul(Lh.y).sub(e.z.mul(Lh.x));
	const tap = lut.sample(vec2(s.div(r).div(2 * LENS.sMax).add(0.5), max(D.div(r), 0).div(LENS.dMax))).level(log2(max(K.E.w.mul(2).div(2 * LENS.sMax / LENS.S), 1)));
	const Tl = exp(vec3(sigma).mul(tap.g.mul(r).mul(scale)).negate());
	const back = smoothstep(-0.2, 0.5, D.div(r));
	const glint = pow(max(dot(d, Ll.negate()), 0), 10).mul(0.6);
	/* the surface's net: where the light that reaches e crossed the liquid's top (a key from above), the detail pattern advected on the caustic clock */
	const up = smoothstep(0.12, 0.55, Ll.y), entry = e.xz.add(Ll.xz.mul(yTop.sub(e.y).div(max(Ll.y, 0.12)))).mul(scale).mul(26);
	const m = advect2({ tex: det, uv: entry, flow: vec2(0.07, 0.04), time: clk, cycle: float(2.1), lod: float(0.5) });
	const net = mix(m.a.r, m.b.r, m.wb).sub(1).mul(up).mul(0.35);
	const lit = K.E.xyz.mul(1 / Math.PI).mul(T).mul(Tl).mul(float(1).sub(cloud));
	return lit.mul(tap.r.mul(back).mul(float(0.1).add(glint)).add(net.mul(netGain).mul(back.mul(0.6).add(0.4)))).mul(strength).max(vec3(0));
}
