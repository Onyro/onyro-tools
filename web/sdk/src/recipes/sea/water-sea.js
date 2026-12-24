// water-sea.js: the sea. Wind waves from an FFT ocean on the GPU (by wind speed, direction and fetch), whitecaps where the crests fold, sun glitter that widens with distance, light through thin crests, and near a coast a swell that bends round the depth contours, steepens, breaks on the beach and washes up it. One mesh to the horizon. The water is the one water (water-river.js waterMaterial), extended through its `surface` hooks. What it does - OceanFFT: Tessendorf's method, every step in TSL compute. A JONSWAP spectrum (Hasselmann et al. 1973) for the wind and fetch with a cos^2s spread, built on the CPU per cascade (1-3 tiles of incommensurate size, each owning one band of wavelengths); each frame one pass evolves it in time and packs 8 real fields (height, choppy displacement x/z, slopes x/z, the three displacement derivatives) into 4 complex fields, a radix-2 Stockham inverse FFT runs 2 log2(N) passes over storage buffers, and a last pass writes two half-float storage textures (displacement + foam, slope + slope^2) whose mipmaps three builds: far water reads the right average and its lost slope variance (E[s^2] - E[s]^2) becomes roughness, so the glitter path widens to the horizon. Whitecaps: where the surface folds (Jacobian below a threshold set by `whitecaps` and the wind), foam is born; it decays over ~2.5 s in a buffer the FFT pass keeps, so it trails behind the crests. - The mesh: a polar grid round the camera (rings grow geometrically to 14 km), moved with the camera each frame. Vertices read the displacement at a mip level matched to their spacing, so far rings do not alias. - The coast (with `heightAt` and `coast` bounds): the shore field (shoreline.js, open sea outside) and a swell field baked on the CPU: the swell's phase from the eikonal |grad phi| = k(depth) (fast sweeping; k from the dispersion relation), so crests turn to meet the shore and close up in the shallows; shoaling (group velocity, Green's-law growth); shelter (open water up-swell, softened, so a harbour wall leaves calm water behind it and the swell bends round its end). In the shader the swell breaks where its height passes 0.78 of the depth: it is held to that, leans forward (a skewed, sawtooth-like profile) and turns white on its face and behind it; on the beach a sheet of water runs up and drains back (`runup`), wetting the sand above the line. Interface createSea(env, { level, heightAt?, coast?: [minX, minZ, sizeX, sizeZ], cell = 2, knobs, tier, debug }) -> { group, mesh, water, ocean, shore?, nodes?, swash(p) -> TSL metres the run-up reaches above level now (for groundMaterial), phaseAt(x, z) (CPU: the swell's phase there; spray uses it), omega, level, set(knobs), update(camera, { dt }), dispose() } new OceanFFT({ size, cascades, U }) -> { cascades: [{ L, disp, slope }], compute(renderer, dt), setSpectrum(knobs), hs (significant wave height, m), lambdaPeak } Draw order: the sea is opaque (renderOrder 10); the FFT runs in renderer.compute before the frame. Credits: Tessendorf, "Simulating Ocean Water" (2001), method only. JONSWAP spectrum: Hasselmann et al. (1973). Spreading: Mitsuyasu et al. (1975). Whitecaps from the Jacobian, foam persistence, mip-variance glitter: as in web-ocean (Noniv, MIT) and poseidon (owenyu, MIT): ideas, no code copied. Eikonal fast sweeping: Zhao (2005), method. Breaking at H/h = 0.78 (McCowan 1894). Shoaling from linear wave theory. Code:

import * as THREE from 'three';
import {
	Fn, uniform, vec2, vec3, vec4, float, uvec2, mix, smoothstep, clamp, max, min, exp, sin, cos, sqrt, pow, abs, dot,
	normalize, length, log2, fract, atan, asin, texture, instancedArray, instanceIndex, textureStore, varying, attribute,
	cameraViewMatrix, cameraWorldMatrix, cameraProjectionMatrixInverse, cameraNear, cameraFar, screenUV, viewportDepthTexture,
	getViewPosition, perspectiveDepthToViewZ, positionView, positionWorld, mx_noise_float,
	positionGeometry, modelWorldMatrix, cameraPosition, step,
} from 'three/tsl';
import { waterMaterial } from './water-river.js';
import { effectDepth } from './water-mirror.js';
import { bakeShore, shoreNodes } from './shoreline.js';
import { TIERS, knobsFor } from './water-knobs.js';

const G = 9.81, TAU = Math.PI * 2;
function rng(seed) {
	let s = seed >>> 0 || 1;
	return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296);
}

// ---------------------------------------------------------------- the spectrum (CPU)

// JONSWAP for wind U (m/s) over fetch F (m): S(omega), m^2 s
function jonswap(omega, U, F) {
	const wp = 22 * Math.pow(G * G / (U * F), 1 / 3), alpha = 0.076 * Math.pow(U * U / (F * G), 0.22), gamma = 3.3;
	const sig = omega <= wp ? 0.07 : 0.09, r = Math.exp(-((omega - wp) ** 2) / (2 * sig * sig * wp * wp));
	return alpha * G * G / omega ** 5 * Math.exp(-1.25 * (wp / omega) ** 4) * Math.pow(gamma, r);
}
export const peakOmega = (U, F) => 22 * Math.pow(G * G / (Math.max(U, 0.5) * F), 1 / 3);
// cos^2s((theta - theta_w) / 2), normalised over the circle; s falls away from the peak (Mitsuyasu), 8 at it
function spreadNorm(s) { let a = 0; for (let i = 0; i < 720; i++) { const t = (i + 0.5) / 720 * TAU - Math.PI; a += Math.pow(Math.abs(Math.cos(t / 2)), 2 * s) * TAU / 720; } return 1 / a; }
const NORMS = new Map();

// ---------------------------------------------------------------- OceanFFT (GPU)

export class OceanFFT {
	// cascades: [{ L, kMin, kMax }] metres per tile and the band of wave numbers (rad/m) each owns
	constructor({ size = 256, cascades, U }) {
		this.N = size; this.U = U; this.dt = uniform(1 / 60);
		const N = size, NN = N * N;
		this.cascades = cascades.map((c, ci) => {
			const r = rng(101 + ci * 31), xi = new Float32Array(NN * 4);
			for (let n = 0; n < NN * 4; n += 2) {   // Box-Muller gaussian pairs, fixed per cascade (the sea morphs, never reshuffles)
				const u = Math.max(1e-7, r()), v = r(), m = Math.sqrt(-2 * Math.log(u));
				xi[n] = m * Math.cos(TAU * v); xi[n + 1] = m * Math.sin(TAU * v);
			}
			// h0[k]: .xy = h0(k) (re, im), .zw = conj(h0(-k)) (re, im): the initial spectrum amplitudes, m, written by setSpectrum (CPU), read by pass 1
			// a0[k] / b0[k]: .xy = C0 = h + i Dx, .zw = C1 = Dz + i hx (complex, m and unitless slopes); a1 / b1: .xy = C2 = hz + i Dxx, .zw = C3 = Dzz + i Dxz;
			//   written by pass 1 (spectrum at time t) and the FFT passes (ping-pong a <-> b, ends in a), read by the unpack pass
			// foam[k]: foam (ours), persistent whitecap coverage at the texel, 0..1, decays with a 2.5 s time constant, written and read by the unpack pass
			const h0 = instancedArray(NN, 'vec4'), a0 = instancedArray(NN, 'vec4'), a1 = instancedArray(NN, 'vec4'),
				b0 = instancedArray(NN, 'vec4'), b1 = instancedArray(NN, 'vec4'), foam = instancedArray(NN, 'float');
			const mk = () => {
				const t = new THREE.StorageTexture(N, N);
				t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat;
				t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
				t.generateMipmaps = true; t.anisotropy = 4;
				return t;
			};
			return { ...c, xi, h0, a0, a1, b0, b1, foam, disp: mk(), slope: mk() };
		});
		this.nodes = [];
		for (const c of this.cascades) this.nodes.push(...this.passes(c));
	}
	passes(c) {
		const N = this.N, U = this.U, L = c.L, half = N / 2, out = [];
		// 1. the spectrum at this time, packed: C0 = h + i Dx, C1 = Dz + i hx, C2 = hz + i Dxx, C3 = Dzz + i Dxz
		out.push(Fn(() => {
			const id = instanceIndex;
			const x = float(id.mod(N)), z = float(id.div(N));
			const kx = x.sub(N / 2).mul(TAU / L), kz = z.sub(N / 2).mul(TAU / L);
			const kl = max(length(vec2(kx, kz)), 1e-6);
			const w = sqrt(kl.mul(G));
			const ph = fract(w.mul(U.time).div(TAU)).mul(TAU);
			const cs = cos(ph), sn = sin(ph);
			const h0 = c.h0.element(id);
			const hr = h0.x.mul(cs).sub(h0.y.mul(sn)).add(h0.z.mul(cs)).add(h0.w.mul(sn)).mul(U.waves).toVar();
			const hi = h0.x.mul(sn).add(h0.y.mul(cs)).sub(h0.z.mul(sn)).add(h0.w.mul(cs)).mul(U.waves).toVar();
			const ux = kx.div(kl), uz = kz.div(kl);
			const cm = (a, b) => vec2(hr.mul(a).sub(hi.mul(b)), hr.mul(b).add(hi.mul(a)));   // h * (a + i b)
			const C0 = cm(ux.add(1), 0), C1 = cm(kx.negate(), uz.negate()), C2 = cm(0, kz.add(ux.mul(kx))), C3 = cm(uz.mul(kz), ux.mul(kz));
			c.a0.element(id).assign(vec4(C0, C1));
			c.a1.element(id).assign(vec4(C2, C3));
		})().compute(N * N, [64]));
		// 2. inverse FFT: log2(N) passes along rows, then along columns, ping-ponging A <-> B (an even count ends in A)
		const stages = Math.log2(N);
		let src = [c.a0, c.a1], dst = [c.b0, c.b1];
		for (const vertical of [false, true]) for (let s = 0; s < stages; s++) {
			const p = 1 << s, S = src, D = dst;
			out.push(Fn(() => {
				const id = instanceIndex;
				const line = id.div(half), i = id.mod(half), k = i.mod(p);
				const at = (e) => vertical ? e.mul(N).add(line) : line.mul(N).add(e);
				const j = i.sub(k).mul(2).add(k);
				const ang = float(k).mul(Math.PI / p);
				const cw = cos(ang), sw = sin(ang);
				for (let q = 0; q < 2; q++) {
					const x0 = S[q].element(at(i)).toVar(), x1 = S[q].element(at(i.add(half))).toVar();
					const t = vec4(x1.x.mul(cw).sub(x1.y.mul(sw)), x1.x.mul(sw).add(x1.y.mul(cw)), x1.z.mul(cw).sub(x1.w.mul(sw)), x1.z.mul(sw).add(x1.w.mul(cw))).toVar();
					D[q].element(at(j)).assign(x0.add(t));
					D[q].element(at(j.add(p))).assign(x0.sub(t));
				}
			})().compute(N * N / 2, [64]));
			[src, dst] = [dst, src];
		}
		// 3. unpack (the centred spectrum leaves a (-1)^(x+z) sign), whitecaps, write the textures
		out.push(Fn(() => {
			const id = instanceIndex;
			const xi = id.mod(N), zi = id.div(N);
			const sg = float(1).sub(float(xi.add(zi).mod(2)).mul(2));
			const a = c.a0.element(id).mul(sg).toVar(), b = c.a1.element(id).mul(sg).toVar();
			const lam = U.choppy;
			const dxx = b.y.mul(lam), dzz = b.z.mul(lam), dxz = b.w.mul(lam);
			const J = dxx.add(1).mul(dzz.add(1)).sub(dxz.mul(dxz));
			const sx = a.w.div(max(dxx.add(1), 0.25)), sz = b.x.div(max(dzz.add(1), 0.25));
			const Jt = U.whitecaps.mul(0.45).add(0.4).min(0.93);   // never at 1: flat water would foam
			const fresh = clamp(Jt.sub(J).mul(2.5), 0, 1).mul(smoothstep(3.5, 8, U.wind));
			const f = max(c.foam.element(id).mul(exp(this.dt.negate().div(2.5))), fresh).toVar();
			c.foam.element(id).assign(f);
			// disp.r: P offset x (Houdini P, choppy), horizontal displacement, m; disp.g: height, wave height, m; disp.b: P offset z, m; disp.a: foam (ours), whitecaps, 0..1
			//   written here, read by createSea's vertex (displacement) and pixel (whitecaps); mips rebuilt by compute() (mean over a footprint)
			textureStore(c.disp, uvec2(xi, zi), vec4(a.y.mul(lam), a.x, a.z.mul(lam), f));
			// slope.r: slope x (ours), dh/dx of the choppy surface, unitless; slope.g: slope z; slope.b: slope x², slope.a: slope z²
			//   (mips of .ba minus mips of .rg squared = slope variance lost to filtering: becomes rough, the glitter width), read by createSea's pixel
			textureStore(c.slope, uvec2(xi, zi), vec4(sx, sz, sx.mul(sx), sz.mul(sz)));
		})().compute(N * N, [64]));
		return out;
	}
	// the initial spectrum h0(k) and conj(h0(-k)) per cascade for this wind, direction and fetch
	setSpectrum({ wind, windDir, fetch }) {
		const N = this.N, U = Math.max(0.6, wind), F = Math.max(1000, fetch * 1000), th = windDir * Math.PI / 180;
		const wdx = Math.sin(th), wdz = Math.cos(th), wp = peakOmega(U, F);
		let variance = 0;
		for (const c of this.cascades) {
			const dk = TAU / c.L, arr = c.h0.value.array, S = new Float32Array(N * N);
			for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
				const kx = (x - N / 2) * dk, kz = (z - N / 2) * dk, k = Math.hypot(kx, kz);
				if (k < c.kMin || k >= c.kMax || k < 1e-6) continue;
				const w = Math.sqrt(G * k), dwdk = G / (2 * w);
				const s = w < wp ? 8 * Math.pow(w / wp, 5) + 1 : 8 * Math.pow(w / wp, -2.5) + 1;
				const sq = Math.round(s * 2) / 2; if (!NORMS.has(sq)) NORMS.set(sq, spreadNorm(sq));
				const dth = Math.atan2(kx, kz) - th, D = NORMS.get(sq) * Math.pow(Math.abs(Math.cos(dth / 2)), 2 * sq);
				// 2-D density per (kx, kz): S(omega) domega/dk D(theta) / k; short waves damped (capillary cut-off)
				S[z * N + x] = jonswap(w, U, F) * dwdk * D / k * Math.exp(-((k * 0.01) ** 2));
				variance += S[z * N + x] * dk * dk;
			}
			for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
				const n = z * N + x, mx = (N - x) % N, mz = (N - z) % N, m = mz * N + mx;   // the index of -k
				const a = Math.sqrt(S[n] * dk * dk / 2) / Math.SQRT2, am = Math.sqrt(S[m] * dk * dk / 2) / Math.SQRT2;
				arr[n * 4] = c.xi[n * 4] * a; arr[n * 4 + 1] = c.xi[n * 4 + 1] * a;
				arr[n * 4 + 2] = c.xi[m * 4] * am; arr[n * 4 + 3] = -c.xi[m * 4 + 1] * am;   // conj(h0(-k))
			}
			c.h0.value.needsUpdate = true;
		}
		void wdx; void wdz;
		this.hs = 4 * Math.sqrt(variance); this.lambdaPeak = TAU * G / (wp * wp);
		return this.hs;
	}
	compute(renderer, dt) {
		this.dt.value = Math.max(dt, 1e-4); renderer.compute(this.nodes);
		// three r186 does not refill a storage texture's mip chain after a compute store here (far water read zeros):
		// rebuild it explicitly once the GPU texture exists
		// rebuild it explicitly once the GPU texture exists, alternating: slopes one frame, displacement + foam the next.
		// Only the mip levels (far water) lag a frame; level 0 is always current
		this.frame = (this.frame || 0) + 1;
		for (const c of this.cascades) { const t = (this.frame & 1) ? c.disp : c.slope; if (renderer.backend.get(t).texture) renderer.backend.generateMipmaps(t); }
	}
	dispose() { for (const c of this.cascades) { c.disp.dispose(); c.slope.dispose(); } }
}

// the cascades for a tier: tile sizes by the peak wavelength, bands split between them
function cascadesFor(n, size, lambdaPeak) {
	const L0 = Math.min(1100, Math.max(220, lambdaPeak * 2.2));
	// the second tile never above 50 m, so a storm's big first tile still leaves short, steep chop to the second
	const L1 = Math.min(L0 / 6.7, 50), Ls = n === 1 ? [L0] : n === 2 ? [L0, L1] : [L0, L1, L1 / 5.7];
	return Ls.map((L, i) => {
		const kMin = i === 0 ? 0 : TAU / (Ls[i - 1] / 24);   // each owns wavelengths down to ~1/24 of the bigger tile
		const kMax = i === Ls.length - 1 ? Math.PI * size / L : TAU / (L / 24);
		return { L, kMin, kMax };
	});
}

// ---------------------------------------------------------------- the coastal swell (CPU bake)

// wave number for angular frequency w in depth h (Eckart 1952, within ~5%)
const kOf = (w, h) => { const k0 = w * w / G; return h <= 0.02 ? k0 / Math.sqrt(Math.tanh(k0 * 0.02)) : k0 / Math.sqrt(Math.tanh(k0 * h)); };

function bakeSwell(shore, { dirDeg, period }) {
	const { W, H, cell, depth, water, sdf } = shore, N = W * H, b = shore.bounds;
	const w = TAU / period, k0 = w * w / G, a = dirDeg * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a);
	const kk = new Float32Array(N), phi = new Float64Array(N).fill(Infinity), fixed = new Uint8Array(N);
	for (let n = 0; n < N; n++) {
		// water carries the swell; land within 30 m of it carries the run-up's phase (as very shallow water)
		kk[n] = water[n] ? kOf(w, Math.max(0.05, depth[n])) : sdf[n] < 30 ? kOf(w, 0.08) : Infinity;
	}
	const X = (i) => b.x + (i + 0.5) * cell, Z = (j) => b.y + (j + 0.5) * cell;
	// sources: deep water on the edges the swell comes in from
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
		if (i > 0 && j > 0 && i < W - 1 && j < H - 1) continue;
		const n = j * W + i; if (!water[n] || depth[n] < 3) continue;
		const nx = i === 0 ? -1 : i === W - 1 ? 1 : 0, nz = j === 0 ? -1 : j === H - 1 ? 1 : 0;
		if (nx * dx + nz * dz >= 0) continue;
		phi[n] = k0 * (X(i) * dx + Z(j) * dz); fixed[n] = 1;
	}
	const upd = (i, j) => {
		const n = j * W + i; if (fixed[n] || kk[n] === Infinity) return;
		const A = Math.min(i > 0 ? phi[n - 1] : Infinity, i < W - 1 ? phi[n + 1] : Infinity);
		const B = Math.min(j > 0 ? phi[n - W] : Infinity, j < H - 1 ? phi[n + W] : Infinity);
		if (A === Infinity && B === Infinity) return;
		const f = kk[n] * cell; let v;
		if (Math.abs(A - B) >= f) v = Math.min(A, B) + f; else v = (A + B + Math.sqrt(2 * f * f - (A - B) ** 2)) / 2;
		if (v < phi[n]) phi[n] = v;
	};
	for (let it = 0; it < 3; it++) {
		for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) upd(i, j);
		for (let j = 0; j < H; j++) for (let i = W - 1; i >= 0; i--) upd(i, j);
		for (let j = H - 1; j >= 0; j--) for (let i = 0; i < W; i++) upd(i, j);
		for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) upd(i, j);
	}
	// shelter: open water up-swell (a harbour wall, a headland), softened over ~a quarter wavelength (diffraction)
	const lam0 = TAU / k0, F = shore.fetch((dirDeg + 360) % 360, { write: false, outside: 5000 });
	let ex = new Float32Array(N);
	for (let n = 0; n < N; n++) ex[n] = Math.min(1, Math.max(0, (F[n] - lam0 * 0.15) / (lam0 * 1.1)));
	const R = Math.max(1, Math.round(lam0 * 0.25 / cell));
	for (let pass = 0; pass < 2; pass++) {   // separable box blur (edges clamped), twice
		const t = new Float32Array(N), q = 1 / (2 * R + 1);
		for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let v = 0; for (let k = -R; k <= R; k++) v += ex[j * W + Math.min(W - 1, Math.max(0, i + k))]; t[j * W + i] = v * q; }
		for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let v = 0; for (let k = -R; k <= R; k++) v += t[Math.min(H - 1, Math.max(0, j + k)) * W + i]; ex[j * W + i] = v * q; }
	}
	// the texture: phase deviation from the deep-water plane wave, the phase gradient (the local wave vector), shoaling x shelter
	const out = new Float32Array(N * 4), cg0 = G / (2 * w), dev = new Float32Array(N);
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
		const n = j * W + i, plane = k0 * (X(i) * dx + Z(j) * dz);
		dev[n] = phi[n] === Infinity ? 0 : phi[n] - plane;
	}
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
		const n = j * W + i, ok = phi[n] !== Infinity;
		const p = (ii, jj) => { const m = Math.min(H - 1, Math.max(0, jj)) * W + Math.min(W - 1, Math.max(0, ii)); return phi[m] === Infinity ? null : phi[m]; };
		let gx = k0 * dx, gz = k0 * dz;
		if (ok) {
			const l = p(i - 1, j), r = p(i + 1, j), d = p(i, j - 1), u = p(i, j + 1);
			if (l !== null && r !== null) gx = (r - l) / (2 * cell); else if (r !== null) gx = (r - phi[n]) / cell; else if (l !== null) gx = (phi[n] - l) / cell;
			if (d !== null && u !== null) gz = (u - d) / (2 * cell); else if (u !== null) gz = (u - phi[n]) / cell; else if (d !== null) gz = (phi[n] - d) / cell;
		}
		const h = Math.max(0.05, depth[n]), k = kOf(w, h), kh = Math.min(20, k * h);
		const nn = 0.5 * (1 + 2 * kh / Math.sinh(2 * kh)), cg = nn * w / k, Ks = Math.min(2.4, Math.sqrt(cg0 / cg));
		// swellTex.r: phaseDev (new), swell phase lag behind a straight swell (refraction), rad, read by swellAt (crest bending)
		// swellTex.g: kx (new), local swell wave vector x, rad/m, read by swellAt (crest direction, wavelength shortening)
		// swellTex.b: kz (new), local swell wave vector z, rad/m
		// swellTex.a: swellGain (new), shoaling × shelter amplitude factor, 0..2.4 (0 = sheltered or dry), read by swellAt (height, breaking)
		out[n * 4] = dev[n]; out[n * 4 + 1] = gx; out[n * 4 + 2] = gz; out[n * 4 + 3] = ok ? Ks * ex[n] : 0;
	}
	const hlf = new Uint16Array(N * 4);
	for (let n = 0; n < N * 4; n++) hlf[n] = THREE.DataUtils.toHalfFloat(Math.max(-60000, Math.min(60000, out[n])));
	const tex = new THREE.DataTexture(hlf, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
	tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
	return {
		tex, k0, w, dx, dz, lam0,
		phaseAt(x, z) { const i = Math.floor((x - b.x) / cell), j = Math.floor((z - b.y) / cell); if (i < 0 || j < 0 || i >= W || j >= H) return k0 * (x * dx + z * dz); const n = j * W + i; return k0 * (x * dx + z * dz) + dev[n]; },
		ampAt(x, z) { const i = Math.floor((x - b.x) / cell), j = Math.floor((z - b.y) / cell); if (i < 0 || j < 0 || i >= W || j >= H) return 1; return out[(j * W + i) * 4 + 3]; },
		dispose() { tex.dispose(); },
	};
}

// ---------------------------------------------------------------- the sea

function polarGrid(rings, segs, rMax = 14000) {
	// r_i = a (e^{b i} - 1): ~0.25 m first ring, rMax at the last
	let lo = 1e-4, hi = 1;
	for (let it = 0; it < 80; it++) { const b = (lo + hi) / 2, a = 0.25 / (Math.exp(b) - 1); if (a * (Math.exp(b * rings) - 1) > rMax) hi = b; else lo = b; }
	const b = lo, a = 0.25 / (Math.exp(b) - 1);
	const pos = new Float32Array((rings * segs + 1) * 3), idx = [];
	for (let r = 1; r <= rings; r++) {
		const R = a * (Math.exp(b * r) - 1);
		for (let s = 0; s < segs; s++) { const t = (s + (r % 2) * 0.5) / segs * TAU, n = 1 + (r - 1) * segs + s; pos[n * 3] = Math.cos(t) * R; pos[n * 3 + 2] = Math.sin(t) * R; }
	}
	for (let s = 0; s < segs; s++) idx.push(0, 1 + (s + 1) % segs, 1 + s);
	for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) {
		const i0 = 1 + (r - 1) * segs + s, i1 = 1 + (r - 1) * segs + (s + 1) % segs, o0 = 1 + r * segs + s, o1 = 1 + r * segs + (s + 1) % segs;
		idx.push(i0, i1, o0, i1, o1, o0);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
	g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rMax);
	return { geo: g, growth: Math.exp(b) - 1 };
}

export function createSea(env, { level = 0, heightAt = null, coast = null, cell = 2, knobs: kIn, tier: tierName = 'desktop', debug = false, tierOverride = {} }) {
	const knobs = Object.assign(knobsFor('cove'), kIn);
	tierOverride = Object.assign({ ssr: TIERS[tierName].seaSSR }, tierOverride);
	const tier = Object.assign({}, TIERS[tierName], tierOverride), [N, nCasc] = tier.fft;
	// ---- the coast
	let shore = null, swell = null;
	if (heightAt && coast) {
		shore = bakeShore({ heightAt, level, bounds: coast, cell, open: true });
		shore.fetch(knobs.windDir, { outside: 5000 });
		swell = bakeSwell(shore, { dirDeg: knobs.swellDir, period: knobs.swellPeriod });
	}
	// ---- the ocean and the material
	let ocean = null, nodes = null;
	const mesh = new THREE.Mesh();
	const SW = {   // swell uniforms (re-baked fields change these)
		k0: uniform(swell?.k0 ?? (TAU / knobs.swellPeriod) ** 2 / G), w: uniform(TAU / knobs.swellPeriod),
		dir: uniform(new THREE.Vector2(Math.sin(knobs.swellDir * Math.PI / 180), Math.cos(knobs.swellDir * Math.PI / 180))),
	};
	const swellTex = texture(swell?.tex ?? new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType));
	const swB = uniform(shore?.bounds ?? new THREE.Vector4(0, 0, 1, 1));   // .x minX, .y minZ, .z sizeX, .w sizeZ: the coast field's footprint, m, read by coastAt (world xz to uv)
	let growth = 0.03;
	const SURF_N = { phone: 0, laptop: 220, desktop: 360, high: 480 }[tierName] ?? 360, SURF_HALF = { laptop: 90, desktop: 110, high: 130 }[tierName] ?? 110, SURF_STEP = SURF_HALF * 2 / Math.max(1, SURF_N);
	const WIN = { c: uniform(new THREE.Vector2()), half: uniform(0) };
	const surface = (U) => {
		const Lp = Math.max(30, TAU * G / peakOmega(knobs.wind, knobs.fetch * 1000) ** 2);
		ocean = new OceanFFT({ size: N, cascades: cascadesFor(nCasc, N, Lp), U });
		ocean.setSpectrum(knobs);
		ocean.hsNode = uniform(ocean.hs);
		if (shore) nodes = shoreNodes(shore, U);
		const wv = vec2(sin(U.windDir.mul(Math.PI / 180)), cos(U.windDir.mul(Math.PI / 180)));
		const casc = ocean.cascades.map(c => ({ L: c.L, d: texture(c.disp), s: texture(c.slope), texel: c.L / N }));
		// the coast at a point: depth, how much wind sea gets there, the swell's local state
		const coastAt = (xz) => {
			if (!shore) return { depth: float(200), windF: float(1), dev: float(0), kv: vec2(SW.dir.mul(SW.k0)), ks: float(1), inside: float(0) };
			const uv = xz.sub(swB.xy).div(swB.zw), inside = step(0, uv.x).mul(step(uv.x, 1)).mul(step(0, uv.y)).mul(step(uv.y, 1));
			const a = texture(shore.tex.a, uv).level(0), bb = texture(shore.tex.b, uv).level(0), sw = swellTex.sample(uv).level(0);
			const depth = mix(float(200), a.y, inside), fetchW = mix(float(5000), bb.y, inside);
			// wind sea: needs fetch to grow, and is depth-limited like the swell (its height at most ~0.6 of the depth)
			const windF = smoothstep(4, U.wind.mul(25).add(60), fetchW).mul(clamp(depth.mul(0.6).div(max(ocean.hsNode.mul(U.waves), 0.05)), 0, 1)).mul(0.92).add(0.08).mul(step(0.01, depth));
			return { depth, windF, dev: sw.x.mul(inside), kv: mix(SW.dir.mul(SW.k0), sw.yz, inside), ks: mix(float(1), sw.w, inside), inside, sdf: mix(float(-500), a.x, inside) };
		};
		// the swell: height, gradient, breaking 0..1, horizontal push, run-up sheet; same in vertex and fragment
		const swellAt = (xz, c, spacing = null, time = U.time) => {
			const A0 = U.swell.mul(0.5);
			const spatial = dot(xz, SW.dir).mul(SW.k0).add(c.dev);
			const th = fract(spatial.sub(SW.w.mul(time)).div(TAU)).mul(TAU).toVar();
			const groups = cos(spatial.div(8).sub(SW.w.mul(time).div(16))).mul(0.3).add(0.7);
			const Au = A0.mul(c.ks).mul(groups), Ab = max(c.depth, 0).mul(0.39);
			const brk = smoothstep(0.8, 1.15, Au.div(max(Ab, 1e-3))).mul(step(0.02, c.depth)).mul(clamp(U.breakers, 0, 1.5)).toVar();
			const A = min(Au, mix(Au, Ab, clamp(U.breakers, 0, 1))).toVar();
			// the profile skews toward a steep front as the wave shoals (kh small) and breaks
			const kl = max(length(c.kv), 1e-4), kh = kl.mul(max(c.depth, 0.05));
			let beta = clamp(brk.mul(0.45).add(smoothstep(1.2, 0.25, kh).mul(0.25).mul(c.inside)), 0.02, 0.6);
			// a vertex cannot draw a front sharper than its spacing: coarse rings get a gentler lean (pixels keep it)
			if (spacing) beta = beta.mul(clamp(float(TAU).div(kl).div(spacing.mul(24)), 0.1, 0.6)).max(0.02);
			beta = beta.toVar();
			const sb = sin(th), cb = cos(th);
			const f = atan(beta.mul(sb), beta.mul(cb).oneMinus()).div(asin(beta));
			const eta = A.mul(f).negate().add(A.mul(brk).mul(0.3));   // set-up: breaking raises the mean level in the surf
			const dfd = beta.mul(cb).sub(beta.mul(beta)).div(beta.mul(cb).mul(-2).add(1).add(beta.mul(beta))).div(asin(beta));
			const grad = c.kv.mul(A.mul(dfd).negate());
			let push = c.kv.div(kl).mul(A.mul(cb).mul(-0.55).mul(brk.oneMinus()));   // Gerstner crests while unbroken
			// the lip: as it breaks, the crest just behind the front pitches forward over it (a plunging breaker). Only a grid
			// finer than ~1 m can draw the overhang, so coarse vertices leave it out
			if (spacing) push = push.add(c.kv.div(kl).mul(A.mul(brk).mul(0.45).mul(smoothstep(TAU - 1.6, TAU - 0.3, th)).mul(smoothstep(TAU, TAU - 0.25, th))).mul(smoothstep(1.2, 0.6, spacing)));
			// run-up: after each front passes, a sheet climbs the beach and drains (u = share of the period since)
			const u = th.negate().div(TAU).add(1).fract();
			const sheet = smoothstep(0, 0.07, u).mul(pow(u.oneMinus(), 1.6));
			const lag = smoothstep(0, 0.07, u).mul(pow(u.oneMinus(), 0.5));
			const R = U.runup.mul(clamp(A0.mul(c.ks).mul(1.1), 0, 2)).mul(c.inside);
			const near = smoothstep(0.45, 0.04, c.depth).mul(c.inside);   // the swash zone only: the last metres of water and the beach above
			// the trailing white water behind a breaking front, and the front itself
			const behind = exp(u.negate().mul(3.2)).mul(smoothstep(0, 0.015, u));
			// white on the upper part of the front only (the plunging lip and the bore), not the whole face
			const face = smoothstep(0.85, 1, abs(dfd).mul(asin(beta)).div(beta.add(0.01)).min(1)).mul(brk).mul(smoothstep(-0.2, 0.6, f.negate()));
			return { eta, grad, brk, A, push, sheet: R.mul(sheet).mul(near), lag: R.mul(lag), behind, face, th, u, near };
		};
		// ---- the vertex: wind sea (FFT, mip matched to vertex spacing) + swell + run-up
		const baseW = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz, aSurf = attribute('aSurf', 'float');
		const vXZ = varying(baseW.xz, 'vSeaXZ');
		const position = Fn(() => {
			const xz = baseW.xz.toVar();
			const spacing = mix(max(length(xz.sub(cameraPosition.xz)).mul(growth), 0.25), float(SURF_STEP), aSurf);
			const c = coastAt(xz);
			let d = vec3(0);
			for (const k of casc) {
				const lod = clamp(log2(spacing.div(k.texel)), 0, 12);
				d = d.add(k.d.sample(xz.div(k.L)).level(lod).xyz.mul(smoothstep(k.L * 0.5, k.texel * 2, spacing)));
			}
			const s = swellAt(xz, c, spacing);
			const swellUp = max(s.eta, s.sheet);
			// the surface never dips below the seabed (a trough in shallow water would bare the sand), and rides the sand as a
			// thin film up to 30 cm above the waterline (the soft wet edge). Higher land keeps the sea below it: lifted onto the
			// ground, its long triangles would cut through hills and paint a film over every dry beach
			const wet = c.inside.mul(step(-0.3, c.depth));
			const up = max(d.y.mul(c.windF).add(swellUp), mix(float(-1e3), c.depth.sub(0.03).negate(), wet));
			const off = vec3(d.x.mul(c.windF).add(s.push.x), up, d.z.mul(c.windF).add(s.push.y));
			return positionGeometry.add(off);
		})();
		// ---- per pixel
		const S0vXZ = () => vXZ;
		let px = null;
		const P = (C) => px ??= (() => {
			const xz = vXZ, c = coastAt(xz);
			const s = swellAt(xz, c);
			let sl = vec2(0), mean2 = vec2(0), foam = float(0);
			for (const k of casc) {
				const t = k.s.sample(xz.div(k.L)), dd = k.d.sample(xz.div(k.L));
				sl = sl.add(t.xy); mean2 = mean2.add(t.zw.sub(t.xy.mul(t.xy)).max(0)); foam = max(foam, dd.w);
			}
			const slope = sl.mul(c.windF).add(s.grad).toVar();
			const varLost = mean2.x.add(mean2.y).mul(c.windF.mul(c.windF)).toVar();
			return { c, s, slope, varLost, whitecap: foam.mul(c.windF) };
		})();
		return {
			dir: wv, skyMix: 2.2, fogScale: 0.6, position, depth: float(20), foamScale: [1.4, 1.1],
			// SSR only where something can be mirrored: near water (cliffs, rocks, boats); the far sea mirrors the sky
			ssrNeed: (C) => smoothstep(140, 50, C.dist),
			amp: (C) => clamp(U.wind.div(6), 0.05, 1.6).mul(P(C).c.windF),
			drift: () => vec2(U.wind.mul(0.03).add(0.4), 0),
			slope: (C) => P(C).slope,
			rough: (C) => P(C).varLost.mul(0.5),
			rough2: (C) => P(C).varLost.mul(0.5).add(float(0.00512).mul(U.wind).add(0.003).mul(0.25)),
			streak: (C) => sqrt(P(C).varLost.add(0.004)).mul(0.08),
			emit: (C) => {   // light through thin crests: toward a low sun, on the high parts of waves
				const p = P(C), hgt = C.wp.y.sub(level);
				const toward = pow(clamp(dot(C.V.negate().mul(vec3(1, 0, 1)).normalize(), vec3(C.U.__env.sunDir.x, 0, C.U.__env.sunDir.z).normalize()), 0, 1), 3);
				const crest = smoothstep(0, max(p.s.A.add(ocean.hsNode.mul(0.4)), 0.2), hgt);
				const sss = U.sssColor.mul(C.light).mul(U.sss).mul(crest).mul(toward.mul(0.8).add(0.2)).mul(C.Tr.oneMinus().max(0.3)).mul(0.35);
				// the shallows glow, daylight turned turquoise by a sand bed 0.3 to 6 m down, strongest at about 1 m, gone over 8 m; none at the waterline itself (the foam is there)
				const sd = C.depthV, glow = smoothstep(0.02, 0.35, sd).mul(exp(sd.negate().div(2.4))).mul(smoothstep(9, 5, sd));
				return sss.add(vec3(0.02, 0.36, 0.34).mul(C.light).mul(glow).mul(0.42));
			},
			foam: (C) => {
				const p = P(C), s = p.s;
				const caps = smoothstep(0.15, 0.9, p.whitecap).mul(0.9);
				// surf and run-up foam break up along the crest (two noise scales) and thin out as they trail
				// smooth gradient noise (value noise thresholds drew angular 'mountains' up the steep breaker faces), in the
				// undisplaced plane so the pattern rides with the water, not up the face
				const xz0 = S0vXZ();
				const n1 = mx_noise_float(vec3(xz0.div(17), C.time.mul(0.08))).mul(0.5).add(0.5), n2 = C.detail.sample(vec2(xz0.x.mul(0.8).sub(xz0.y.mul(0.6)), xz0.x.mul(0.6).add(xz0.y.mul(0.8))).div(9.5)).level(0).a
					.add(C.detail.sample(vec2(xz0.x.mul(0.26).add(xz0.y.mul(0.97)), xz0.y.mul(0.26).sub(xz0.x.mul(0.97))).div(5.3).add(0.41)).level(0).a).mul(0.5).mul(0.75).add(n1.mul(0.25));   // two rotated taps: no axis-aligned contours
				const broken = smoothstep(0.25, 0.7, n1.mul(0.6).add(n2.mul(0.4)).add(s.face.mul(0.25)));
				const surf = s.brk.mul(s.behind.mul(smoothstep(0.1, 0.8, n2.add(s.behind.mul(0.4))).mul(0.7)).add(s.face.mul(smoothstep(0.2, 0.65, n2.add(n1.mul(0.5))).mul(0.9)))).mul(broken.mul(0.7).add(0.3));
				const run = s.near.mul(smoothstep(0.02, 0.12, s.sheet)).mul(smoothstep(0.45, 0.05, s.u)).mul(0.6).mul(broken);
				const sh = nodes ? nodes.lapping(C, U.lap.add(U.swell.mul(0.05))).foam : float(0);
				return caps.add(surf).add(run).add(sh.mul(U.shoreFoam.mul(0.3).add(0.4))).mul(C.edgeF.max(0.4));
			},
			_swellAt: swellAt, _coastAt: coastAt, _vXZ: vXZ, _casc: casc,
		};
	};
	const water = waterMaterial(env, knobs, { tier: tierName, frame: 'wind', surface, debug, tierOverride });
	const U = water.uniforms;
	// Two materials on the same nodes. The plain one (no alpha test) draws the sea whenever no surf patch is in view: an
	// alpha test makes every pixel of a whole screen of sea pay for it, which put the open sea over 3 ms. The cut one is
	// used only while the patch is on: the polar mesh leaves the patch to the fine grid (2 m of overlap, so no cracks) and
	// the fine grid keeps only the patch.
	const cutMat = new THREE.MeshBasicNodeMaterial();
	{
		cutMat.colorNode = water.material.colorNode; cutMat.positionNode = water.material.positionNode;
		cutMat.fog = false; cutMat.name = 'water-cut';
		const S0 = water.surface, xz = S0._vXZ, d = abs(xz.sub(WIN.c)), inside = (h) => step(d.x, h).mul(step(d.y, h));
		const surfA = attribute('aSurf', 'float');
		cutMat.opacityNode = mix(float(1).sub(inside(WIN.half.sub(2))), inside(WIN.half), surfA);
		cutMat.alphaTestNode = float(0.5);
	}
	const grid = polarGrid(tier.seaRings, tier.seaSegments);
	growth = grid.growth * 1.1;
	// position: P (Houdini), polar grid around the origin (moved under the camera each frame), m, y = 0
	// aSurf: lod (ours; a mesh flag), 0 on the polar sea grid, 1 on the fine surf patch, read by createSea's vertex (spacing) and cutMat (overlap)
	grid.geo.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(grid.geo.attributes.position.count), 1));
	mesh.geometry = grid.geo;
	water.attach(mesh);
	mesh.frustumCulled = false; mesh.name = 'sea';
	const group = new THREE.Group(); group.add(mesh);
	let surf = null, meshCut = null;
	if (shore && SURF_N) {
		const g = new THREE.PlaneGeometry(SURF_HALF * 2, SURF_HALF * 2, SURF_N, SURF_N); g.rotateX(-Math.PI / 2);
		g.deleteAttribute('normal'); g.deleteAttribute('uv');
		g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
		surf = water.attach(new THREE.Mesh(g)); surf.material = cutMat; surf.frustumCulled = false; surf.name = 'surf'; surf.visible = false;
		meshCut = water.attach(new THREE.Mesh(grid.geo)); meshCut.material = cutMat; meshCut.frustumCulled = false; meshCut.name = 'sea-cut'; meshCut.visible = false;
		group.add(surf, meshCut);
	}
	const samples = [{ x: 0, y: level, z: 0, nx: 0, ny: 1, nz: 0 }];
	const S = water.surface;
	// the run-up a ground material sees: the sheet's lagging height (fresh wet sand trails the water down)
	const swash = (p) => { const c = S._coastAt(p.xz); const s = S._swellAt(p.xz, c); return s.lag.mul(s.near.max(smoothstep(30, 0, c.sdf ?? float(99)))); };
	let pending = null;
	const api = {
		group, mesh, water, ocean, shore, nodes, swell, level, swash, samples, knobs: water.knobs, get surf() { return surf; }, get meshCut() { return meshCut; }, win: WIN, cutMat,
		warmMeshes: () => [meshCut, surf].filter(Boolean),
		omega: () => TAU / water.knobs.swellPeriod,
		phaseAt: (x, z) => swell ? swell.phaseAt(x, z) : SW.k0.value * (x * SW.dir.value.x + z * SW.dir.value.y),
		ampAt: (x, z) => swell ? swell.ampAt(x, z) : 1,
		set(k) {
			water.set(k);
			if ('wind' in k || 'windDir' in k || 'fetch' in k) { pending = pending || setTimeout(() => { ocean.setSpectrum(water.knobs); ocean.hsNode.value = ocean.hs; pending = null; }, 30); }
			if (shore && 'windDir' in k) shore.fetch(water.knobs.windDir, { outside: 5000 });
			if ('swellDir' in k || 'swellPeriod' in k) {
				const kn = water.knobs, w = TAU / kn.swellPeriod;
				SW.w.value = w; SW.k0.value = w * w / G; SW.dir.value.set(Math.sin(kn.swellDir * Math.PI / 180), Math.cos(kn.swellDir * Math.PI / 180));
				if (shore) { const old = swell; swell = bakeSwell(shore, { dirDeg: kn.swellDir, period: kn.swellPeriod }); swellTex.value = swell.tex; api.swell = swell; old.dispose(); }
			}
		},
		update(camera, { dt = 1 / 60, renderer = env.renderer } = {}) {
			mesh.position.set(camera.position.x, level, camera.position.z);
			if (surf && !api._noSurf) {   // the window: ahead of the camera, snapped to the grid step (no swimming), on only near surf
				const f = new THREE.Vector3(); camera.getWorldDirection(f); const fl = Math.hypot(f.x, f.z) || 1;
				const cx = Math.round((camera.position.x + f.x / fl * SURF_HALF * 0.75) / SURF_STEP) * SURF_STEP, cz = Math.round((camera.position.z + f.z / fl * SURF_HALF * 0.75) / SURF_STEP) * SURF_STEP;
				let near = false;
				for (let i = -2; i <= 2 && !near; i++) for (let j = -2; j <= 2 && !near; j++) { const q = shore.sample(cx + i * SURF_HALF * 0.45, cz + j * SURF_HALF * 0.45); if (q && q.water && q.depth < 8) near = true; }
				near = near && camera.position.y < level + 60;
				surf.visible = near; WIN.half.value = near ? SURF_HALF : 0; WIN.c.value.set(cx, cz); surf.position.set(cx, level, cz);
				api._cut = near;
			} else if (surf) { surf.visible = false; WIN.half.value = 0; api._cut = false; }
			// the polar sea: the plain material unless the patch is on (api._hideSea: the bench hides it)
			mesh.visible = !api._hideSea && !api._cut;
			if (meshCut) { meshCut.visible = !api._hideSea && !!api._cut; meshCut.position.copy(mesh.position); }
			const motion = (env.reducedMotion ? 0.05 : 1) * water.knobs.motion;
			water.update({ dt, camera, samples });
			if (dt * motion > 0 || !api._primed) { ocean.compute(renderer, dt * motion); api._primed = true; }
		},
		dispose() { grid.geo.dispose(); water.material.dispose(); cutMat.dispose(); water.mirror?.dispose(); ocean.dispose(); shore?.dispose(); swell?.dispose(); },
	};
	// spray off breaking crests (and spindrift off storm whitecaps), and the haze it leaves low over the water
	const sprayN = { phone: 0, laptop: 1500, desktop: 3000, high: 5000 }[tierName] ?? 3000;
	if (shore && sprayN) { api.surfSpray = surfSpray(api, U, WIN, SURF_HALF, sprayN); group.add(api.surfSpray); }
	api.haze = seaHaze(api, U, level); group.add(api.haze); api.haze.visible = water.knobs.seaHaze > 0;
	const set0 = api.set; api.set = (k) => { set0(k); if ('seaHaze' in k) api.haze.visible = k.seaHaze > 0; };
	return api;
}

// Billboards born on breaking fronts in the surf window: each particle has a cycle; at the start of each cycle it is
// placed at a new random point and asks the swell, at that moment, whether a breaking front is passing there; only then
// is it thrown (up and shoreward, then downwind). In strong wind, some are born on whitecaps instead and blown flat
// (spindrift). Analytic: no simulation, no state.
function surfSpray(sea, U, WIN, half, count) {
	const S = sea.water.surface, E = U.__env;
	const P = [], R = [], Cc = [], idx = []; let v = 0, seed = 11;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	for (let i = 0; i < count; i++) {
		const r = [rnd(), rnd(), rnd(), rnd()];
		// position: unused (0; placed in the shader); aR.x: seed (ours) for the cycle period, 1.6..3 s; aR.y: seed for the cycle phase and life (0.9..1.8 s); aR.z: seed for the birth point and upward speed; aR.w: seed for the birth point, forward speed and spindrift (> 0.5), all 0..1
		// aC: uv (Houdini), billboard corner, -1..1, read to expand the quad and shape the disc
		for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(0, 0, 0); R.push(...r); Cc.push(cx, cy); }
		idx.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4;
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 4));
	g.setAttribute('aC', new THREE.Float32BufferAttribute(Cc, 2)); g.setIndex(idx);
	const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
	const r = attribute('aR', 'vec4'), cr = attribute('aC', 'vec2');
	const period = r.x.mul(1.4).add(1.6), ph = r.y.mul(period);
	const cyc = U.time.add(ph).div(period).floor(), born = cyc.mul(period).sub(ph), age = U.time.sub(born).toVar();
	const h1 = fract(sin(cyc.mul(12.9898).add(r.z.mul(78.233))).mul(43758.5453)), h2 = fract(sin(cyc.mul(39.346).add(r.w.mul(11.135))).mul(24634.6345));
	const xz = WIN.c.add(vec2(h1, h2).sub(0.5).mul(WIN.half.mul(1.9))).toVar();
	const c = S._coastAt(xz), sw = S._swellAt(xz, c, null, born);
	const onFront = smoothstep(0.3, 0.6, sw.brk).mul(smoothstep(0.09, 0.0, sw.u)).mul(step(0.05, c.depth));
	let cap = float(0);
	for (const k of S._casc) cap = max(cap, k.d.sample(xz.div(k.L)).level(0).w);
	const drift = smoothstep(10, 20, U.wind).mul(smoothstep(0.4, 0.8, cap.mul(c.windF))).mul(step(0.5, r.w));   // spindrift
	const alive = onFront.max(drift).mul(smoothstep(0.02, 0.3, U.spray)).toVar();
	const kd = c.kv.div(max(length(c.kv), 1e-4)), wd = vec2(sin(U.windDir.mul(Math.PI / 180)), cos(U.windDir.mul(Math.PI / 180)));
	const life = r.y.mul(0.9).add(0.9), a = age.min(life), dragT = exp(a.mul(-1.6)).oneMinus().div(1.6);
	const up = r.z.mul(3).add(2.5).mul(sw.A.add(0.3).min(2)).mul(drift.oneMinus().mul(0.8).add(0.2));
	const fwd = kd.mul(r.w.mul(2.5).add(1.5)).mul(drift.oneMinus()).add(wd.mul(U.wind.mul(0.35).mul(drift)));
	const blow = wd.mul(U.wind.mul(0.09)).mul(a.mul(a));
	const base = vec3(xz.x, float(sea.level).add(sw.A.mul(0.6)).add(0.2), xz.y);
	const centre = base.add(vec3(fwd.x.mul(dragT).add(blow.x), up.mul(dragT).sub(a.mul(a).mul(3.2)), fwd.y.mul(dragT).add(blow.y)));
	const size = a.mul(1.4).add(0.35).mul(r.x.mul(0.7).add(0.6)).mul(drift.mul(0.6).add(1));
	const right = vec3(cameraViewMatrix.element(0).x, cameraViewMatrix.element(1).x, cameraViewMatrix.element(2).x);
	const upv = vec3(cameraViewMatrix.element(0).y, cameraViewMatrix.element(1).y, cameraViewMatrix.element(2).y);
	const live = alive.mul(smoothstep(0, 0.06, age)).mul(smoothstep(life, life.mul(0.45), age)).toVar();
	m.positionNode = centre.add(right.mul(cr.x).add(upv.mul(cr.y)).mul(size.mul(live.max(0.0001))));
	m.colorNode = Fn(() => {
		const disc = smoothstep(1, 0.1, length(attribute('aC', 'vec2')));
		const sceneZ = perspectiveDepthToViewZ(effectDepth().sample(screenUV).x, cameraNear, cameraFar);
		const soft = smoothstep(0, 1.2, positionView.z.sub(sceneZ));
		const toSun = dot(normalize(positionWorld.sub(cameraPosition)), E.sunDir).max(0);
		const light = E.ambient.mul(0.95).add(E.sunColor.mul(pow(toSun, 8).mul(1.5).add(0.35)).mul(smoothstep(-0.05, 0.1, E.sunDir.y)));
		return vec4(light, disc.mul(live).mul(soft).mul(U.spray.min(1.5)).mul(0.4).mul(mx_noise_float(positionWorld.mul(1.9)).mul(0.4).add(0.8)));
	})();
	const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 26; mesh.name = 'surf-spray';
	mesh.userData.noMirror = true;
	return mesh;
}

// Spray haze: a slab over the water round the camera, densest low down, streaked and racing downwind; the height profile
// is integrated in closed form along each ray (as the lake mist), the streaks sampled at three points.
function seaHaze(sea, U, level) {
	const E = U.__env, detail = U.__detail, nodes = sea.nodes;
	const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide });
	const Hh = uniform(6);
	mat.colorNode = Fn(() => {
		const d = effectDepth().sample(screenUV).x;
		const pw = cameraWorldMatrix.mul(vec4(getViewPosition(screenUV, d, cameraProjectionMatrixInverse), 1)).xyz;
		const ro = cameraPosition, toP = pw.sub(ro), tS = length(toP).min(1500).toVar(), rd = toP.div(length(toP)).toVar();
		const top = float(level).add(Hh.mul(3));
		const dy = rd.y.add(rd.y.sign().mul(1e-4)).add(step(abs(rd.y), 0).mul(1e-4));
		const t0 = float(level).sub(ro.y).div(dy), t1 = top.sub(ro.y).div(dy);
		const tin = max(min(t0, t1), 0), tout = min(max(t0, t1), tS), seg = max(tout.sub(tin), 0);
		const y0 = ro.y.add(rd.y.mul(tin)).sub(level), kk = rd.y.div(Hh), ks = kk.mul(seg);
		const od = exp(y0.negate().div(Hh)).mul(mix(exp(ks.negate()).oneMinus().div(kk.add(step(abs(kk), 0).mul(1e-6))), seg, step(abs(ks), 1e-3)));
		const wd = vec2(sin(U.windDir.mul(Math.PI / 180)), cos(U.windDir.mul(Math.PI / 180))), drift = wd.mul(U.time.mul(U.wind.mul(0.6)));
		let mSum = float(0);
		for (const q of [0.2, 0.5, 0.8]) {
			const p = ro.add(rd.mul(tin.add(seg.mul(q))));
			const along = vec2(dot(p.xz.sub(drift), wd), dot(p.xz, vec2(wd.y.negate(), wd.x)));
			const n = detail.sample(vec2(along.x.div(70), along.y.div(22))).level(0).a.mul(0.6).add(detail.sample(vec2(along.x.div(21), along.y.div(7)).add(0.4)).level(0).a.mul(0.4));
			const water = nodes ? smoothstep(20, -10, nodes.at(p).sdf) : float(1);
			mSum = mSum.add(n.sub(0.25).mul(2).clamp(0.1, 1.4).mul(water));
		}
		const tau = od.mul(mSum.div(3)).mul(U.seaHaze).mul(0.03).mul(smoothstep(6, 16, U.wind).mul(0.8).add(0.2));
		const T = exp(tau.negate());
		const cosT = dot(rd, E.sunDir), fwd = pow(cosT.max(0), 6).mul(0.5);
		const light = E.ambient.mul(0.9).add(E.sunColor.mul(fwd.add(0.08)).mul(smoothstep(-0.05, 0.1, E.sunDir.y)));
		return vec4(light, T.oneMinus());
	})();
	const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat);
	m.frustumCulled = false; m.renderOrder = 32; m.name = 'sea-haze'; m.userData.noMirror = true;
	m.onBeforeRender = (r, sc, cam) => { m.position.set(cam.position.x, level - 0.5, cam.position.z); m.scale.set(2400, Hh.value * 3 + 1, 2400); };
	return m;
}
