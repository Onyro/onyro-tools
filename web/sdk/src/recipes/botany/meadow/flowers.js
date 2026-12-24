// flowers.js: the flower engine. One plant builder every species is written with, one material (TSL, one shader for
// every flower, real and Onyro), and createFlower for a single plant.
//
// Interface
//   createFlower({ THREE, TSL, species, seed, stage, knobs, colours, reducedMotion })
//       -> { group, set(knobs), update(dt, wind), setLight(dir, colour), stats, dispose() }
//       species: a key of SPECIES (flower-species.js). stage: 'bud' | 'open' | 'spent' | 'mixed' (a real plant: some
//       heads in bud, some open, some over). colours: { role: css colour } over DEFAULT_PALETTE. wind: { strength 0..1,
//       angle degrees }. The plant grows in over a second or two after creation (nothing appears all at once).
//   buildFlowerGeometry(THREE, species, { seed, stage, knobs, mid })  -> { geometry, tris, height }
//       mid: the simplified version for middle distance (a few dozen to a few hundred triangles).
//   makeFlowerUniforms(THREE, TSL, knobs, palette), flowerMaterial(THREE, TSL, U, { fade }), Wind, paletteVectors
//       the shared pieces flower-field.js builds a field from.
//
// Attributes: every one, with its standard name, is listed in ATTRIBUTES.md. In short:
//   per vertex  position (P), normal (N), cA (roleA, roleB, roleMix, shade), fx (wind, thinness, Ce, gloss),
//               fg (pearl, partSeed, heightFrac, spare), pv (curveu, across); cards: uv, cardTop
//   per instance one interleaved buffer, iA (P, pscale), iB (yaw, birth, seed, attention), iC (tint, wetness),
//               iD (snow, reserved ×3); see I and writeInstance below.
//
// Methods: petals and seed heads by phyllotaxis (Vogel 1979, golden angle); stems by parallel-transport tubes; all
// geometry generated in code. mulberry32 by Tommy Ettinger (public domain). Everything else our own (MIT, Onyro).

import { SPECIES } from './flower-species.js';
import { ROLES, DEFAULT_PALETTE, knobDefaults } from './flower-presets.js';
import { mulberry32Raw } from '../../../attrs/noise.js';

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const ROLE_INDEX = Object.fromEntries(ROLES.map((r, i) => [r, i]));
const TAU = Math.PI * 2;

export function rng(seed) {
	let a = (seed >>> 0) || 1;
	return mulberry32Raw(a);
}

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------------------------------------------------------------- the plant builder
// Every primitive is a grid of (u, v) samples placed through the current transform; normals are summed from the
// triangles at the end, so they are right after any squash or bend.
export class Plant {
	constructor(THREE, { detail = 1, mid = false } = {}) {
		this.T = THREE; this.mid = mid; this.q = detail;
		// JS rows the builder fills, one entry group per vertex (I: three per triangle), become the attributes in build():
		//   P: x, y, z (P, m, plant-local)   C: cA   F: fx (x filled in build)   G: fg (z filled in build)   V: pv
		this.P = []; this.C = []; this.F = []; this.G = []; this.I = []; this.V = []; this.swapUV = false;
		this.M = new THREE.Matrix4(); this.S = []; this.v = new THREE.Vector3();
		this.height = 0; this.swayScale = 1; this.swayFn = null; this.ph = 0;
	}
	n(near, min = 1) { return this.mid ? min : Math.max(min, Math.round(near * this.q)); }
	part(R) { this.ph = R(); }
	// a part's paint, as an 8-slot JS row read by grid():
	//   [0] roleA: palette role index (flower-presets ROLES), int 0..31   [1] roleB: second role index, int 0..31
	//   [2] roleMix: A->B, 0..1   [3] shade: brightness multiplier baked per vertex, 0..1.3
	//   [4] thinness: light through the part, 0..1   [5] Ce: inner glow strength, 0..1   [6] gloss: 0..1   [7] pearl: 0..1
	paint(a, b = a, t = 0, s = 1, thin = 0, glow = 0, gloss = 0, pearl = 0) { return [ROLE_INDEX[a], ROLE_INDEX[b], t, s, thin, glow, gloss, pearl]; }
	push(m) { this.S.push(this.M.clone()); this.M.multiply(m); }
	pop() { this.M = this.S.pop(); }
	at(m, f) { this.push(m); f(); this.pop(); }
	// local +X along `az` around +Y, tilted up by `elev`
	orient(p, az, elev, roll = 0) {
		const M = this.T.Matrix4, m = new M().makeRotationY(az).multiply(new M().makeRotationZ(elev));
		if (roll) m.multiply(new M().makeRotationX(roll));
		return m.setPosition(p[0], p[1], p[2]);
	}
	// local +Y along `dir`; local +X as close to `hint` as it can be
	frame(p, dir, hint = [1, 0, 0], spin = 0) {
		const Y = norm(dir); let X = [hint[0] - Y[0] * dot3(hint, Y), hint[1] - Y[1] * dot3(hint, Y), hint[2] - Y[2] * dot3(hint, Y)];
		if (Math.hypot(...X) < 1e-4) X = Math.abs(Y[2]) < 0.9 ? cross(Y, [0, 0, 1]) : cross(Y, [1, 0, 0]);
		X = norm(X); const Z = cross(X, Y);
		const m = new this.T.Matrix4().makeBasis(new this.T.Vector3(...X), new this.T.Vector3(...Y), new this.T.Vector3(...Z));
		if (spin) m.multiply(new this.T.Matrix4().makeRotationY(spin));
		return m.setPosition(p[0], p[1], p[2]);
	}
	// local +X along `dir`, local +Y as close to `up` as it can be (leaves, pinnae)
	aim(p, dir, up = [0, 1, 0]) {
		const X = norm(dir); let Z = cross(X, up);
		if (Math.hypot(...Z) < 1e-4) Z = cross(X, [1, 0, 0]);
		Z = norm(Z); const Y = cross(Z, X);
		return new this.T.Matrix4().makeBasis(new this.T.Vector3(...X), new this.T.Vector3(...Y), new this.T.Vector3(...Z)).setPosition(p[0], p[1], p[2]);
	}
	grid(nu, nv, pos, att, wrapU = false) {
		const cols = wrapU ? nu : nu + 1, base = this.P.length / 3, v = this.v, fixed = typeof att !== 'function';
		for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
			const u = i / nu, w = j / nv, p = pos(u, w);
			v.set(p[0], p[1], p[2]).applyMatrix4(this.M);
			this.P.push(v.x, v.y, v.z);
			const a = fixed ? att : att(u, w);
			this.C.push(a[0], a[1], a[2], a[3]);   /* cA.x roleA, cA.y roleB, cA.z roleMix, cA.w shade (written here, read by flowerMaterial) */
			this.F.push(0, a[4], a[5], a[6]);      /* fx.x wind (set in build), fx.y thinness, fx.z Ce, fx.w gloss */
			this.G.push(a[7], this.ph, 0, 0);      /* fg.x pearl, fg.y partSeed 0..1 (one per part, from part()), fg.z heightFrac (set in build), fg.w spare */
			// pv.x curveu: along the part 0..1 (blade: base to tip; tube, lathe, ellipsoid, disc: their v)
			// pv.y across: across the part −1..1 (blade: edge to edge; round parts: around, −1..1 once)
			if (this.swapUV) this.V.push(w, u * 2 - 1); else this.V.push(u, w * 2 - 1);
		}
		for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
			const a = base + j * cols + i, b = base + j * cols + (wrapU ? (i + 1) % cols : i + 1), c = a + cols, d = b + cols;
			this.I.push(a, b, d, a, d, c);
		}
	}
	// a stem line: start, direction, length, segments, bend (vector per metre, or (u, dir, p) => vector)
	path(p0, d0, len, segs, bend = [0, 0, 0]) {
		// pts rows: { p: [x, y, z] P on the stem line, m, plant-local; t: [x, y, z] unit tangent }
		let p = [...p0], d = norm(d0); const pts = [{ p: [...p], t: d }], ds = len / segs;
		for (let i = 1; i <= segs; i++) {
			const b = typeof bend === 'function' ? bend(i / segs, d, p) : bend;
			d = norm([d[0] + b[0] * ds, d[1] + b[1] * ds, d[2] + b[2] * ds]);
			p = [p[0] + d[0] * ds, p[1] + d[1] * ds, p[2] + d[2] * ds];
			pts.push({ p: [...p], t: d });
		}
		return pts;
	}
	tube(pts, r0, r1, radial, att) {
		// fr rows: [N, B] the tube's parallel-transport frame at each stem point (unit vectors, plant-local)
		const fr = []; let n = Math.abs(pts[0].t[1]) < 0.9 ? norm(cross(pts[0].t, [0, 1, 0])) : norm(cross(pts[0].t, [1, 0, 0]));
		for (const q of pts) { const t = q.t; n = norm([n[0] - t[0] * dot3(n, t), n[1] - t[1] * dot3(n, t), n[2] - t[2] * dot3(n, t)]); fr.push([n, cross(t, n)]); }
		const nv = pts.length - 1;
		this.swapUV = true;
		this.grid(radial, nv, (u, v) => {
			const j = Math.round(v * nv), [N, Bn] = fr[j], p = pts[j].p, r = r0 + (r1 - r0) * v, a = u * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r;
			return [p[0] + N[0] * c + Bn[0] * s, p[1] + N[1] * c + Bn[1] * s, p[2] + N[2] * c + Bn[2] * s];
		}, att, true);
		this.swapUV = false;
	}
	// a petal or leaf: base at the origin, along +X, width along Z, curling toward +Y
	blade(o) {
		const nu = o.nu ?? this.n(6, 2), nv = o.nv ?? this.n(4, 1), len = o.len, curl = o.curl || 0;
		const mx = [0], my = [0], th = [];
		for (let i = 0; i <= nu; i++) th.push(curl * (i / nu) ** 2);
		for (let i = 1; i <= nu; i++) { const a = (th[i] + th[i - 1]) / 2; mx.push(mx[i - 1] + Math.cos(a) * len / nu); my.push(my[i - 1] + Math.sin(a) * len / nu); }
		const cup = o.cup || 0, fold = o.fold || 0, ruf = o.ruffle || 0, rf = o.rf || 5, wave = o.wave || 0, ph = this.ph * 6.28, sh = o.shape || (() => 1);
		this.grid(nu, nv, (u, v) => {
			const i = Math.round(u * nu), s = v * 2 - 1, w = o.wid * 0.5 * sh(u);
			const off = (cup * s * s + fold * Math.abs(s)) * w + ruf * w * 0.25 * Math.sin(s * rf * 1.57 + u * 9 + ph) * u + wave * w * 0.3 * Math.sin(u * 9.4 + ph);
			return [mx[i] - Math.sin(th[i]) * off, my[i] + Math.cos(th[i]) * off, s * w];
		}, o.att);
	}
	ellipsoid({ rx, ry = rx, rz = rx, y = 0, nu = this.n(8, 4), nv = this.n(6, 2), att, deform }) {
		this.swapUV = true;
		this.grid(nu, nv, (u, v) => {
			const a = u * TAU, t = v * Math.PI, r = Math.sin(t);
			const p = [rx * r * Math.cos(a), -Math.cos(t) * ry + y, rz * r * Math.sin(a)];
			if (deform) deform(p, u, v);
			return p;
		}, att, true);
		this.swapUV = false;
	}
	// surface of revolution around +Y: prof(v) -> [radius, y]; mod(u, v) -> [radius factor, extra y]
	lathe({ nu = this.n(10, 4), nv = this.n(4, 1), prof, mod, att }) {
		this.swapUV = true;
		this.grid(nu, nv, (u, v) => {
			const [r, y] = prof(v), m = mod ? mod(u, v) : [1, 0], a = u * TAU;
			return [r * m[0] * Math.cos(a), y + m[1], r * m[0] * Math.sin(a)];
		}, att, true);
		this.swapUV = false;
	}
	// a flat-ish disc in XZ: R(angle) edge, lift(v, angle) height, v from centre to edge
	disc({ nu = this.n(12, 5), nv = this.n(3, 1), R, lift, att }) {
		this.swapUV = true;
		this.grid(nu, nv, (u, v) => {
			const a = u * TAU, r = R(a) * v;
			return [r * Math.cos(a), lift ? lift(v, a) : 0, r * Math.sin(a)];
		}, att, true);
		this.swapUV = false;
	}
	build() {
		const T = this.T, P = new Float32Array(this.P), N = new Float32Array(P.length), I = this.I;
		for (let t = 0; t < I.length; t += 3) {
			const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
			const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
			const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
			for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; }
		}
		let maxY = 0;
		for (let i = 0; i < P.length; i += 3) {
			const l = Math.hypot(N[i], N[i + 1], N[i + 2]);
			if (l > 1e-12) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else N[i + 1] = 1;
			maxY = Math.max(maxY, P[i + 1]);
		}
		const H = this.height || maxY || 1, F = new Float32Array(this.F), G = new Float32Array(this.G);
		for (let i = 0, k = 0; i < P.length; i += 3, k += 4) {
			const h = Math.min(1, Math.max(0, P[i + 1] / H));
			F[k] = this.swayFn ? this.swayFn(P[i], P[i + 1], P[i + 2]) : h ** 1.5 * this.swayScale;   /* fx.x wind: how far wind moves this vertex, 0..1 */
			G[k + 2] = h;   /* fg.z heightFrac: height up the plant / plant height, 0..1 (drives base darkening) */
		}
		const g = new T.BufferGeometry();
		g.setAttribute('position', new T.BufferAttribute(P, 3));
		g.setAttribute('normal', new T.BufferAttribute(N, 3));
		g.setAttribute('roles', new T.BufferAttribute(new Float32Array(this.C), 4));
		g.setAttribute('wind', new T.BufferAttribute(F, 4));
		g.setAttribute('pearl', new T.BufferAttribute(G, 4));
		g.setAttribute('pv', new T.BufferAttribute(new Float32Array(this.V), 2));
		g.setIndex(new T.BufferAttribute(P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1));
		return { geometry: g, tris: I.length / 3, verts: P.length / 3, height: H };
	}
}

export function buildFlowerGeometry(THREE, species, { seed = 1, stage = 'mixed', knobs = {}, mid = false } = {}) {
	const def = SPECIES[species];
	if (!def) throw new Error(`unknown species "${species}"`);
	const k = { ...knobDefaults('shape'), ...knobs };
	const B = new Plant(THREE, { detail: k.detail, mid });
	def.build(B, rng(seed * 9973 + 17), k, stage);
	return B.build();
}

// ---------------------------------------------------------------- palette, uniforms, wind
export function paletteVectors(THREE, palette = {}, out) {
	const c = new THREE.Color();
	return ROLES.map((r, i) => {
		c.set(palette[r] ?? DEFAULT_PALETTE[r]);   /* sRGB in, linear out (ColorManagement) */
		const v = out ? out[i] : new THREE.Vector3();
		return v.set(c.r, c.g, c.b);
	});
}

const LOOK_KEYS = ['translucency', 'backlightFocus', 'gloss', 'colourJitter', 'saturation', 'baseShade', 'glow', 'pearl', 'windBend', 'flutter', 'gust', 'veins'];

export function makeFlowerUniforms(THREE, TSL, knobs = {}, palette = {}) {
	const { uniform, uniformArray } = TSL, K = { ...knobDefaults(), ...knobs };
	const pal = paletteVectors(THREE, palette);
	// uniforms (struct fields of U), all read by flowerMaterial:
	//   palette: vec3 per role, linear RGB 0..1 (index = cA.x / cA.y)   veins: look knob 0..2
	//   sunDir, sunColor: kept for setLight() callers; the lighting now comes from the scene's lights
	//   windDir: unit vec2 (x, z) the wind blows toward; wind: strength 0..1; windTime: s, advanced by Wind
	//   grow: the growth clock, s; growDur: s a plant takes to grow; time: s (Onyro glow pulse)
	//   fadeStart, fadeEnd: m, the simple tier shrinks away between them; the rest are the look knobs
	const U = {
		palArray: pal, palette: uniformArray(pal, 'vec3'), veins: uniform(K.veins ?? 1),
		sunDir: uniform(new THREE.Vector3(0.3, 0.8, 0.5).normalize()), sunColor: uniform(new THREE.Color(3, 2.9, 2.75)),
		windDir: uniform(new THREE.Vector2(1, 0)), wind: uniform(0), windTime: uniform(0),
		grow: uniform(0), growDur: uniform(1.6), time: uniform(0),
		fadeStart: uniform(30), fadeEnd: uniform(42),
	};
	for (const k of LOOK_KEYS) U[k] = uniform(K[k]);
	U.setPalette = (p) => { paletteVectors(THREE, p, pal); };
	U.setLook = (k) => { for (const key of LOOK_KEYS) if (k[key] !== undefined) U[key].value = k[key]; };
	return U;
}

// Wind is smoothed hard (a few seconds to change), so gusts arrive and leave slowly; reduced motion nearly stills it.
export class Wind {
	constructor(U, reduced = false) { this.U = U; this.reduced = reduced; this.s = 0; this.x = 1; this.z = 0; }
	step(dt, wind = {}) {
		const U = this.U, a = 1 - Math.exp(-dt / 2.5), ang = ((wind.angle ?? 30) * Math.PI) / 180;
		this.s += ((wind.strength ?? 0.3) - this.s) * a;
		this.x += (Math.cos(ang) - this.x) * a * 0.5; this.z += (Math.sin(ang) - this.z) * a * 0.5;
		const l = Math.hypot(this.x, this.z) || 1;
		U.windDir.value.set(this.x / l, this.z / l);
		U.wind.value = this.s * (this.reduced ? 0.2 : 1);
		U.windTime.value += dt * (0.35 + 0.9 * this.s) * (this.reduced ? 0.04 : 1);
		U.time.value += dt * (this.reduced ? 0.05 : 1);
	}
}

// ---------------------------------------------------------------- the material (one shader for every flower)
// Sunlight through thin tissue is added in the lighting model, where three hands each light's colour over already
// shadowed, so a petal in shade stops glowing (the same hook three's SSS material uses).
function flowerLighting(THREE, TSL, thinNode, U) {
	const { dot, clamp, pow, select, normalView, positionViewDirection, diffuseColor } = TSL;
	return class extends THREE.PhysicalLightingModel {
		direct({ lightDirection, lightColor, reflectedLight }, builder) {
			super.direct({ lightDirection, lightColor, reflectedLight }, builder);
			const v = positionViewDirection, nf = select(dot(normalView, v).lessThan(0), normalView.negate(), normalView);
			const back = clamp(dot(nf, lightDirection).negate(), 0, 1);
			const toward = pow(clamp(dot(v.negate(), lightDirection), 0, 1), U.backlightFocus);
			const d = diffuseColor.rgb, deep = d.mul(d).mul(1.3).add(d.mul(0.25));
			reflectedLight.directDiffuse.addAssign(lightColor.mul(deep).mul(thinNode.mul(U.translucency).mul(back).mul(toward.mul(0.75).add(0.25)).mul(0.55)));
		}
	};
}

// opts.card = { side, top } textures: the simple tier as baked cards. opts.bake: unlit albedo for baking those cards.
export function flowerMaterial(THREE, TSL, U, { fade = false, card = null, bake = false } = {}) {
	const { Fn, attribute, vec2, vec3, float, int, mix, smoothstep, clamp, dot, normalize, length, sin, cos, fract, abs, pow, max,
		select, texture, bumpMap, mx_noise_float, positionGeometry, normalGeometry, normalLocal, positionWorld, normalWorld, cameraPosition, uv } = TSL;
	const m = bake ? new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
	// reads every geometry and instance attribute (meanings in ATTRIBUTES.md)
	const cA = attribute('roles', 'vec4'), fx = attribute('wind', 'vec4'), fg = attribute('pearl', 'vec4'), pv = attribute('pv', 'vec2');
	const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4');
	const tint = iC.xyz, wetness = iC.w, snow = iD.x;   /* per instance; defaults (1, 0, 0) change nothing */

	m.positionNode = Fn(() => {
		const grow = smoothstep(iB.y, iB.y.add(U.growDur), U.grow).toVar();
		const sc = iA.w.mul(grow).toVar();
		if (fade) sc.mulAssign(float(1).sub(smoothstep(U.fadeStart, U.fadeEnd, length(iA.xz.sub(cameraPosition.xz)))));
		const c = cos(iB.x).toVar(), s = sin(iB.x).toVar(), p = positionGeometry, n0 = normalGeometry;
		const pr = vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))).mul(sc).toVar();
		normalLocal.assign(vec3(n0.x.mul(c).add(n0.z.mul(s)), n0.y, n0.z.mul(c).sub(n0.x.mul(s))));
		// wind: a slow lean, waves of gust travelling downwind, and each plant's own sway (tall plants sway slower)
		const w = U.windDir, t = U.windTime;
		const ph = dot(iA.xz, w).mul(0.33).sub(t.mul(1.1));
		const gust = sin(ph).mul(0.5).add(sin(ph.mul(0.43).add(1.7)).mul(0.3)).add(sin(dot(iA.xz, vec2(w.y.negate(), w.x)).mul(0.17).add(t.mul(0.37))).mul(0.2));
		const osc = sin(t.mul(2.6).div(iA.w.max(0.2).sqrt().add(0.5)).add(iB.z.mul(6.283))).mul(0.2);
		const lean = U.wind.mul(gust.mul(U.gust).add(1).mul(0.55).add(osc));
		const disp = w.mul(lean.mul(U.windBend).mul(fx.x).mul(0.22).mul(sc)).toVar();
		const flut = sin(t.mul(9).add(fg.y.mul(6.283))).mul(U.wind).mul(U.flutter).mul(fx.y).mul(fx.x).mul(0.004).mul(sc);
		const d2 = dot(disp, disp);
		const y = pr.y.sub(d2.mul(0.6).div(pr.y.abs().add(0.05)));
		return vec3(pr.x.add(disp.x), y, pr.z.add(disp.y)).add(normalLocal.mul(flut)).add(iA.xyz);
	})();

	const j = vec3(fract(iB.z.mul(13.17)), fract(iB.z.mul(71.31)), fract(iB.z.mul(29.73))).sub(0.5).mul(U.colourJitter).add(1);
	const sat = (c) => mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, U.saturation);

	if (card) {
		// baked colour (already shaded by its own veins and base darkening), alpha-tested with alpha to coverage
		const top = attribute('cardTop', 'float');   /* 0 on the upright cards, 1 on the flat one */
		const sSide = texture(card.side, uv()), sTop = texture(card.top, uv());
		const s = mix(sSide, sTop, top);
		const snowUp = snow.mul(mix(float(0.35), float(1), top));
		m.colorNode = mix(sat(s.rgb.mul(j).mul(tint)).mul(float(1).sub(wetness.mul(0.35))), vec3(0.9, 0.92, 0.95), snowUp);
		// each card fades where it would be seen edge-on: the flat one looking across, the upright ones looking down
		const vy = abs(normalize(cameraPosition.sub(positionWorld)).y);
		m.opacityNode = s.a.mul(mix(float(1).sub(smoothstep(0.8, 0.95, vy)), smoothstep(0.2, 0.5, vy), top));
		m.alphaTest = 0.45; m.alphaToCoverage = true;
		m.roughnessNode = mix(float(0.6), float(0.12), wetness);
		m.emissiveNode = m.colorNode.mul(U.glow).mul(0.25);
		const LM = flowerLighting(THREE, TSL, fx.y, U);
		m.setupLightingModel = () => new LM();
		return m;
	}

	// veins and grain: petals get a fan of fine veins along their length, leaves a midrib and lateral veins
	const al = pv.x, ac = pv.y, nz = noiseTexture(THREE);
	const wob = texture(nz, vec2(al.mul(0.31), ac.mul(0.16)).add(fg.y.mul(vec2(3.1, 7.7)))).r.sub(0.5);
	const line = (x) => pow(float(1).sub(abs(sin(x))), 10);
	const petal = smoothstep(0.7, 0.9, fx.y), leafy = smoothstep(0.3, 0.42, fx.y).mul(float(1).sub(petal));
	const veinP = line(ac.mul(34).add(wob.mul(2))).mul(0.55).add(line(ac.mul(11).add(wob)).mul(0.45)).mul(float(1).sub(smoothstep(0.7, 1, al))).mul(smoothstep(0.0, 0.15, al).mul(0.6).add(0.4));
	const veinL = line(al.sub(abs(ac).mul(0.5)).mul(28).add(wob)).mul(smoothstep(0.08, 0.3, abs(ac))).mul(0.8).add(float(1).sub(smoothstep(0.0, 0.06, abs(ac))).mul(0.6));
	const gt = texture(nz, vec2(al.mul(4.4), ac.mul(1.9)).add(fg.y.mul(vec2(5.3, 1.7))));
	const grain = gt.g.sub(0.5).mul(1.4).add(texture(nz, vec2(al.mul(0.6), ac.mul(0.4)).add(fg.y.mul(vec2(2.2, 9.1)))).b.sub(0.5));
	const veins = veinP.mul(petal).add(veinL.mul(leafy)).mul(U.veins).toVar();
	const tone = float(1).sub(veinP.mul(petal).mul(U.veins).mul(0.3)).add(veinL.mul(leafy).mul(U.veins).mul(0.14)).add(grain.mul(0.11).mul(petal.add(leafy)).mul(U.veins));

	const base = mix(U.palette.element(int(cA.x)), U.palette.element(int(cA.y)), cA.z).mul(cA.w);
	const col0 = base.mul(j).mul(tone).mul(tint).max(0);
	const V = normalize(cameraPosition.sub(positionWorld)), N = normalWorld;
	const nv = dot(N, V), fres = float(1).sub(nv.abs());
	const rainbow = cos(vec3(0, 2.1, 4.2).add(fres.mul(5).add(fg.y.mul(2)))).mul(0.5).add(0.5);
	const col1 = sat(col0);
	const colP = mix(col1, col1.mul(0.6).add(rainbow.mul(0.42)), fg.x.mul(U.pearl).mul(fres.mul(0.7).add(0.3)));
	// wet tissue darkens; snow settles on the parts that face up
	const upY = select(nv.lessThan(0), N.y.negate(), N.y);
	const col = mix(colP.mul(float(1).sub(wetness.mul(0.35))), vec3(0.9, 0.92, 0.95), snow.mul(smoothstep(0.2, 0.75, upY))).toVar();
	const ao = mix(U.baseShade, float(1), smoothstep(0.0, 0.55, fg.z));
	m.colorNode = col.mul(ao);
	const pulse = sin(U.time.mul(0.7).add(fg.y.mul(6.283))).mul(0.12).add(0.88);
	const glow = mix(col, U.palette.element(ROLE_INDEX.glow), 0.5).mul(fx.z).mul(U.glow).mul(pulse);
	if (bake) { m.colorNode = col.mul(ao).add(glow.mul(0.3)); return m; }
	m.roughnessNode = mix(mix(float(0.62), float(0.16), clamp(fx.w.mul(U.gloss), 0, 1)).add(grain.mul(0.08)), float(0.12), wetness);
	m.normalNode = bumpMap(veins, U.veins.mul(0.0012).add(0.00001));
	m.emissiveNode = glow;
	const LM = flowerLighting(THREE, TSL, fx.y.mul(float(1).sub(veins.mul(0.5))), U);   /* veins block a little light */
	m.setupLightingModel = () => new LM();
	return m;
}

// a 128² tiling value noise in four channels, generated once (cheaper than procedural noise per pixel)
let NOISE = null;
function noiseTexture(THREE) {
	if (NOISE) return NOISE;
	const N = 128, F = 16, d = new Uint8Array(N * N * 4), R = rng(91);
	const lat = Array.from({ length: 4 }, () => Float32Array.from({ length: F * F }, R));
	for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) {
		const fx = x / N * F, fy = y / N * F, i = Math.floor(fx), j = Math.floor(fy);
		let tx = fx - i, ty = fy - j; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
		const L = lat[c], g = (a, b) => L[((b + F) % F) * F + ((a + F) % F)];
		const v = (g(i, j) * (1 - tx) + g(i + 1, j) * tx) * (1 - ty) + (g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx) * ty;
		d[(y * N + x) * 4 + c] = Math.round(v * 255);   /* r: vein wobble, g: fine grain, b: coarse grain, a: unused; all 0..1 value noise */
	}
	NOISE = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
	NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping; NOISE.magFilter = THREE.LinearFilter; NOISE.minFilter = THREE.LinearMipmapLinearFilter;
	NOISE.generateMipmaps = true; NOISE.needsUpdate = true;
	return NOISE;
}

// read a baked card back once and build its mip chain on the CPU: colour averaged by coverage (no dark fringes),
// alpha rescaled per level so the same share of each card survives the alpha test far away (thin stems don't vanish)
async function cardTexture(THREE, renderer, rt) {
	const w = rt.width, h = rt.height, raw = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
	const half = THREE.DataUtils.fromHalfFloat, f = new Float32Array(w * h * 4);
	// WebGPU reads back top row first; a DataTexture's first row is the bottom
	for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) { const r = raw[(h - 1 - y) * w * 4 + x]; f[y * w * 4 + x] = raw instanceof Uint16Array ? half(r) : r; }
	const enc = (x) => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
	const T = 0.45, cov0 = (() => { let c = 0; for (let i = 3; i < f.length; i += 4) c += f[i] > T; return c / (w * h); })();
	const levels = []; let cur = f, cw = w, ch = h;
	for (;;) {
		// scale alpha so the share above the threshold stays what it was at full size
		const al = []; for (let i = 3; i < cur.length; i += 4) al.push(cur[i]);
		al.sort((a, b) => b - a);
		const q = al[Math.min(al.length - 1, Math.floor(cov0 * al.length))] || 0, k = q > 1e-4 ? Math.min(6, Math.max(1, T / q)) : 1;
		const out = new Uint8Array(cw * ch * 4);
		for (let i = 0; i < cw * ch; i++) {
			const a = cur[i * 4 + 3], inv = a > 1e-4 ? 1 / a : 0;
			for (let c = 0; c < 3; c++) out[i * 4 + c] = enc(Math.min(1, cur[i * 4 + c] * inv));   /* rgb: Cd, unlit plant colour, sRGB bytes */
			// a: Alpha, coverage 0..1 (scaled per mip level, see above)
			out[i * 4 + 3] = Math.round(Math.min(1, a * k) * 255);
		}
		levels.push({ data: out, width: cw, height: ch });
		if (cw === 1 && ch === 1) break;
		const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1), nxt = new Float32Array(nw * nh * 4);
		for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
			const sx = Math.min(cw - 1, x * 2 + dx), sy = Math.min(ch - 1, y * 2 + dy), si = (sy * cw + sx) * 4, di = (y * nw + x) * 4;
			for (let c = 0; c < 4; c++) nxt[di + c] += cur[si + c] * 0.25;   /* premultiplied average */
		}
		cur = nxt; cw = nw; ch = nh;
	}
	const tex = new THREE.DataTexture(levels[0].data, w, h, THREE.RGBAFormat);
	tex.mipmaps = levels; tex.colorSpace = THREE.SRGBColorSpace;
	tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
	return tex;
}
export async function finishCard(THREE, renderer, card) {
	const [side, top] = await Promise.all([cardTexture(THREE, renderer, card.side), cardTexture(THREE, renderer, card.top)]);
	card.side.dispose(); card.top.dispose();
	card.sideTex = side; card.topTex = top;
	card.dispose = () => { side.dispose(); top.dispose(); card.geometry.dispose(); };
	return card;
}

// ---------------------------------------------------------------- cards for the simple tier
// Each plant variant is drawn once from the side and once from above (unlit colour, alpha), then shown as two
// crossed upright quads and one flat quad at flower height: 6 triangles instead of hundreds.
export function bakeCard(THREE, TSL, renderer, built, U, size = 256) {
	const geo = built.geometry; geo.computeBoundingBox();
	const bb = geo.boundingBox, hw = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z)) * 1.02 + 0.002;
	const y0 = Math.min(0, bb.min.y), y1 = bb.max.y * 1.02 + 0.002, H = y1 - y0;
	const g = instancedGeometry(THREE, geo, 1);
	writeInstance(g.userData.inst.array, 0, { birth: -10 }); g.instanceCount = 1;
	const mesh = new THREE.Mesh(g, flowerMaterial(THREE, TSL, U, { bake: true })); mesh.frustumCulled = false;
	const scene = new THREE.Scene(); scene.add(mesh);
	const mk = (w, h) => new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
	const hSide = Math.max(32, Math.round(size * Math.min(2, H / (2 * hw)))), side = mk(size, hSide), top = mk(size, size);
	const camS = new THREE.OrthographicCamera(-hw, hw, y1, y0, 0.01, 20); camS.position.set(0, 0, 10); camS.lookAt(0, 0, 0); camS.position.set(0, 0, 10);
	camS.top = y1; camS.bottom = y0; camS.updateProjectionMatrix();
	const camT = new THREE.OrthographicCamera(-hw, hw, hw, -hw, 0.01, y1 + 20); camT.up.set(0, 0, -1); camT.position.set(0, y1 + 10, 0); camT.lookAt(0, 0, 0); camT.updateProjectionMatrix();
	const prevRT = renderer.getRenderTarget(), prevCol = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
	const tm = renderer.toneMapping; 
	renderer.setClearColor(0x000000, 0);
	renderer.setRenderTarget(side); renderer.clear(); renderer.render(scene, camS);
	renderer.setRenderTarget(top); renderer.clear(); renderer.render(scene, camT);
	renderer.setRenderTarget(prevRT); renderer.setClearColor(prevCol, prevA); renderer.toneMapping = tm;
	mesh.material.dispose(); g.dispose();
	// card mesh: two crossed uprights + one flat quad at the height of the flowers
	let fy = 0, fn = 0; const P = geo.attributes.position.array, F = geo.attributes.wind.array;
	for (let i = 0, k = 0; i < P.length; i += 3, k += 4) if (F[k + 1] > 0.75) { fy += P[i + 1]; fn++; }
	const topY = fn ? fy / fn : y1 * 0.8;
	const pos = [], nrm = [], uvs = [], sel = [], idx = [];
	const quad = (a, b, c, d, n, s, uvq) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { nrm.push(...n); sel.push(s); } uvs.push(...uvq); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
	const up = [0, 0.55, 0.835];
	quad([-hw, y0, 0], [hw, y0, 0], [hw, y1, 0], [-hw, y1, 0], up, 0, [0, 0, 1, 0, 1, 1, 0, 1]);
	quad([0, y0, hw], [0, y0, -hw], [0, y1, -hw], [0, y1, hw], [0.835, 0.55, 0], 0, [0, 0, 1, 0, 1, 1, 0, 1]);
	quad([-hw, topY, hw], [hw, topY, hw], [hw, topY, -hw], [-hw, topY, -hw], [0, 1, 0], 1, [0, 0, 1, 0, 1, 1, 0, 1]);
	const cg = new THREE.BufferGeometry(), n = pos.length / 3, fx = new Float32Array(n * 4), fg = new Float32Array(n * 4);
	// cards carry the same fx / fg slots the shader reads: fx.x wind, fx.y thinness (0.55); fg.z heightFrac; the rest 0
	for (let i = 0; i < n; i++) { const h = Math.max(0, pos[i * 3 + 1] / (built.height || y1)); fx[i * 4] = Math.min(1, h) ** 1.5; fx[i * 4 + 1] = 0.55; fg[i * 4 + 2] = Math.min(1, h); }
	cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	cg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
	cg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));   /* uv: 0..1 into the side or top bake */
	cg.setAttribute('cardTop', new THREE.Float32BufferAttribute(sel, 1));   /* cardTop: 0 upright card (side bake), 1 flat card (top bake) */
	cg.setAttribute('wind', new THREE.BufferAttribute(fx, 4));
	cg.setAttribute('pearl', new THREE.BufferAttribute(fg, 4));
	cg.setIndex(idx);
	return { geometry: cg, tris: idx.length / 3, side, top, height: built.height, dispose() { side.dispose(); top.dispose(); cg.dispose(); } };
}

// One instance is INST floats in one interleaved buffer, read by the shader as four vec4 attributes (one vertex
// buffer for all four: a plant mesh already uses 6 for its geometry, and WebGPU allows 8). Layout in ATTRIBUTES.md.
export const INST = 16;
export const I = {
	Px: 0, Py: 1, Pz: 2, pscale: 3,      /* iA.xyz: P, instance position, m, world (field) or plant-local (createFlower); iA.w: pscale, uniform scale, ×, 0.5..1.5 */
	yaw: 4, birth: 5, seed: 6, attention: 7,  /* iB.x: yaw about +Y, rad, 0..2π; iB.y: birth, s on the field's growth clock; iB.z: seed, 0..1; iB.w: attention, 0..1, host-set, not read by the shader */
	tintR: 8, tintG: 9, tintB: 10, wetness: 11,  /* iC.xyz: tint, colour multiplier, linear, 0..2 (1 = none); iC.w: wetness, 0..1 (darker, glossier) */
	snow: 12, r1: 13, r2: 14, r3: 15,    /* iD.x: snow, 0..1 (white on up-facing parts); iD.yzw: reserved, 0 */
};
// writes one instance with the defaults that leave the plant exactly as designed
export function writeInstance(a, i, { x = 0, y = 0, z = 0, pscale = 1, yaw = 0, birth = 0, seed = 0.5, attention = 0, tint = [1, 1, 1], wetness = 0, snow = 0 } = {}) {
	const o = i * INST;
	a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = pscale;
	a[o + 4] = yaw; a[o + 5] = birth; a[o + 6] = seed; a[o + 7] = attention;
	a[o + 8] = tint[0]; a[o + 9] = tint[1]; a[o + 10] = tint[2]; a[o + 11] = wetness;
	a[o + 12] = snow; a[o + 13] = 0; a[o + 14] = 0; a[o + 15] = 0;
}
// an instanced copy of a plant geometry with room for `cap` instances
export function instancedGeometry(THREE, geometry, cap) {
	const g = new THREE.InstancedBufferGeometry();
	g.index = geometry.index;
	for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a);
	const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * INST), INST);
	buf.setUsage(THREE.DynamicDrawUsage);
	for (const [k, o] of [['iA', 0], ['iB', 4], ['iC', 8], ['iD', 12]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, o));
	g.instanceCount = 0; g.userData.cap = cap; g.userData.inst = buf;
	return g;
}

// ---------------------------------------------------------------- one plant
export function createFlower({ THREE, TSL, species, seed = 1, stage = 'mixed', knobs = {}, colours = {}, reducedMotion }) {
	const K = { ...knobDefaults(), ...knobs };
	const reduced = reducedMotion ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
	const U = makeFlowerUniforms(THREE, TSL, K, colours), wind = new Wind(U, reduced);
	const material = flowerMaterial(THREE, TSL, U);
	const group = new THREE.Group(); group.name = `flower:${species}`;
	const stats = { species, tris: 0, verts: 0, buildMs: 0, height: 0 };
	let mesh = null, built = null;
	const inst = { attention: 0, tint: [1, 1, 1], wetness: 0, snow: 0 };   /* the host's per-instance values, kept across rebuilds */
	function rebuild() {
		const t0 = performance.now();
		built?.geometry.dispose(); mesh?.geometry.dispose(); if (mesh) group.remove(mesh);
		built = buildFlowerGeometry(THREE, species, { seed, stage, knobs: K });
		const g = instancedGeometry(THREE, built.geometry, 1);
		writeInstance(g.userData.inst.array, 0, { ...inst, seed: (seed * 0.618034) % 1 }); g.instanceCount = 1;
		mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
		group.add(mesh);
		Object.assign(stats, { tris: built.tris, verts: built.verts, height: built.height, buildMs: performance.now() - t0 });
	}
	rebuild();
	U.setLook(K);
	if (reduced) U.grow.value = 1e6;
	return {
		group, stats, uniforms: U, material, get mesh() { return mesh; },
		set(k) {
			const shape = Object.keys(k).some(key => key in knobDefaults('shape') && k[key] !== K[key]);
			Object.assign(K, k); U.setLook(K);
			if (k.colours) U.setPalette(k.colours);
			if (shape) rebuild();
		},
		setLight(dir, colour) { U.sunDir.value.copy(dir).normalize(); U.sunColor.value.copy(colour); },
		update(dt, w) { wind.step(dt, w); U.grow.value += dt; },
		regrow() { U.grow.value = reduced ? 1e6 : 0; },
		// per-instance values (ATTRIBUTES.md): tint [r, g, b] 0..2, wetness 0..1, snow 0..1, attention 0..1; seed and age read only
		get instance() { const a = mesh.geometry.userData.inst.array; return { ...inst, tint: [...inst.tint], seed: a[I.seed], age: U.grow.value - a[I.birth], lod: 0 }; },
		setInstance(v) {
			Object.assign(inst, v, v.tint ? { tint: [...v.tint] } : {});
			const buf = mesh.geometry.userData.inst, a = buf.array;
			a[I.attention] = inst.attention; a[I.tintR] = inst.tint[0]; a[I.tintG] = inst.tint[1]; a[I.tintB] = inst.tint[2]; a[I.wetness] = inst.wetness; a[I.snow] = inst.snow;
			buf.needsUpdate = true;
		},
		dispose() { built?.geometry.dispose(); mesh?.geometry.dispose(); material.dispose(); },
	};
}
