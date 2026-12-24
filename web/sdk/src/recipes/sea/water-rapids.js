// water-rapids.js: what fast water needs on top of the river: whitewater, foam that travels, a surface with real shape, drops and hydraulic jumps, eddies that peel off stones and drift, boils, spray and mist, splash-wet rocks, and sun glints that streak along the flow. Everything here is opt-in. createRiver(..., { rapids: { ledges, ledgeHeight } }) switches it on for one river; a river without `rapids` compiles exactly the shader it compiled before this module existed (checked by hashing the WGSL and by pixel-exact renders of every preset). What it does - bakeRapids(bed, fields, stones): from the river line's slope, finds drops (the glassy tongue) and the hydraulic jump at their foot; bakes two half-float textures on the flow grid: rapids R = foam made per second, G = air (whitewater) made per second, B = the surface's standing shape per (1 m/s)² of flow: pillows over rocks just under the surface, the hole behind them, the pressure bump in front of emergent stones and the trough behind; A = splash (how high stones and banks get wet); drops R = speed factor (water speeds up over a drop, slows after the jump), G = drop (0..1), B = jump strength, A = metres downstream of the last jump. It also lists the stones that shed eddies, where boils rise and where spray is thrown. - RapidsSim: two small GPU passes per frame on the river's own grid. `shed` draws the velocity of drifting vortices and boils (simulated as particles on the CPU: a von Kármán street behind every stone that breaks the surface, boils below jumps) into a texture; `foam` advects foam and air with the flow plus those vortices (semi-Lagrangian), adds what the bake makes, and lets foam fade slowly (it travels) and air quickly. - rapidsNodes(...): the TSL pieces the water material uses: flow (speed factor + drifting eddies), aeration, sim foam, the surface displacement for the vertex stage (with its slope passed to the fragment), the splash band. - Spray: GPU particles (compute) thrown from stones in fast water and from jumps, plus a little mist, lit with a forward-scattering phase so they glow against the sun. Off on the phone tier. Interface bakeRapids(bed, fields, stones) -> { rapidsTex, dropsTex, jumps, sheddingStones, boilSites, sprayEmitters, speedAt(x, z), dispose() } new RapidsSim(fields, rapids, { cell = 0.35 }) -> { foamTexture, shedTexture, build(uniforms), step(renderer, dt), warm(renderer, steps), dispose() } rapidsNodes({ U, rapids, sim, fieldUV }) -> { at(p), flow(fW, p), displace(), splash(p), aniso(...) } new Spray({ count, emitters, U, sun, sunColor, ambient }) -> { object (THREE.Sprite), update(renderer, dt), dispose() } Knobs (water-presets.js, group 'rapids'): whitewater, foamLife, waves, jumps, shedding, boils, spray, mist, splash, streak. Credits: semi-Lagrangian advection after Jos Stam, "Stable Fluids" (SIGGRAPH 1999; method). Vortex shedding at a Strouhal number of 0.2 and Rankine-style vortex cores, hydraulic-jump and stationary-wave relations: textbook fluid mechanics. Henyey–Greenstein phase function (1941). method). Code:

import * as THREE from 'three';
import {
	Fn, uniform, uniformArray, texture, instancedArray, instanceIndex, uv, vec2, vec3, vec4, float, int, Loop, If,
	mix, smoothstep, clamp, exp, max, min, abs, sin, cos, dot, length, normalize, step, fract, floor, hash, sqrt, pow,
	cross, cameraPosition, positionGeometry, attribute, varying, mx_noise_float,
} from 'three/tsl';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed) {
	let s = seed >>> 0 || 1;
	return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296);
}
const halfTex = (data, W, H) => {
	const h = new Uint16Array(data.length);
	for (let n = 0; n < data.length; n++) h[n] = THREE.DataUtils.toHalfFloat(Math.max(-65000, Math.min(65000, data[n])));
	const t = new THREE.DataTexture(h, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
	t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
	return t;
};

// ---------------------------------------------------------------- the bake

export function bakeRapids(bed, fields, stones = [], params = {}) {
	const pts = bed.line, n = pts.length, rand = rng(params.seed ?? 9);
	// drops: where the water falls faster than ~3 %; the jump sits where a drop ends
	const drop = pts.map(q => sstep(0.025, 0.085, -q.slope));
	const jumps = [];
	for (let i = 2; i < n - 3; i++) {
		if (drop[i] > 0.45 && drop[i + 3] < 0.3 && (!jumps.length || pts[i + 2].s - jumps[jumps.length - 1].s > 8)) {
			let m = 0; for (let k = Math.max(0, i - 12); k <= i; k++) m = Math.max(m, drop[k]);
			jumps.push({ s: pts[i + 2].s, i: i + 2, strength: m });   // s: along, m; i: bed.line row; strength: 0..1 (the steepest drop just above)
		}
	}
	const after = new Float32Array(n).fill(99), jstr = new Float32Array(n);
	for (const j of jumps) for (let i = Math.max(0, j.i - 2); i < n && pts[i].s - j.s < 30; i++) {
		const d = pts[i].s - j.s;
		if (Math.abs(d) < Math.abs(after[i])) { after[i] = d; jstr[i] = j.strength; }
	}
	const lineAt = (s) => { const f = Math.min(n - 1.001, Math.max(0, s / (pts[1].s - pts[0].s))), i = Math.floor(f), t = f - i; const L = (a) => a[i] + (a[i + 1] - a[i]) * t; return { drop: L(drop), after: L(after), jstr: L(jstr) }; };
	// the stones that matter here: every stone in the channel whose top is within 0.6 m of the surface
	const st = [];
	for (const s of stones) {
		const q = bed.at(s.x, s.z); if (!q || Math.abs(q.d) > q.hw * 1.05) continue;
		const sub = q.level - (s.top ?? s.y + s.r);   // > 0: under the surface
		if (sub > 0.6) continue;
		const smp = fields.sample(s.x, s.z), U = smp ? Math.hypot(smp.flow[0], smp.flow[1]) : 0.5;
		// x, z: P.x/P.z m; R: pscale m; sub (new): m of water over the top (< 0 = breaks the surface); e: emergence 0..1;
		// U: speed per 1 m/s of flow, 0.3..1.7; ax, az: flow direction, unit; level: water surface height, m
		st.push({ x: s.x, z: s.z, R: s.r * 0.9, sub, e: sstep(0.05, -0.05, sub), U: Math.max(0.3, U), ax: q.tx, az: q.tz, level: q.level });
	}
	const grid = new Map(), gc = 6, key = (i, j) => i * 92837111 ^ j * 689287499;
	for (const s of st) {
		const Rr = s.R * 6 + 2;
		for (let gx = Math.floor((s.x - Rr) / gc); gx <= Math.floor((s.x + Rr) / gc); gx++)
			for (let gz = Math.floor((s.z - Rr) / gc); gz <= Math.floor((s.z + Rr) / gc); gz++) { const k = key(gx, gz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
	}
	const [W, H] = fields.size, cell = fields.cell, b = fields.bounds;
	const A = new Float32Array(W * H * 4), D = new Float32Array(W * H * 4);
	for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
		const m = (j * W + i) * 4, x = b.x + (i + 0.5) * cell, z = b.y + (j + 0.5) * cell, q = bed.at(x, z);
		D[m] = 1; D[m + 3] = 99;
		if (!q) continue;
		const a = Math.abs(q.d) / q.hw;
		if (a > 1.7) continue;
		const L = lineAt(q.s), inW = 1 - sstep(0.9, 1.05, a);
		// the roller's front is not a ruled line: it bows downstream mid-channel (fastest water) and wanders
		const ragged = (Math.sin(x * 0.9 + z * 0.5) + Math.sin(x * 0.35 - z * 1.3)) * 0.6 - (1 - Math.min(1, a * a)) * 1.4;
		const across = 0.35 + 0.65 * (1 - Math.min(1, a * a));
		const jz = L.jstr * across * Math.exp(-Math.max(0, L.after + ragged) / 2.5) * sstep(-0.6, 0.4, L.after + ragged);   // the jump's white roller
		// dropsTex.r  speed factor (new "speedScale"): × flow, 0.7..2.1 (faster over a drop, slower after a jump)
		// dropsTex.g  drop (new): 0..1, how steeply the water falls here (glassy tongue)
		// dropsTex.b  jump (new): 0..1, strength of the hydraulic jump this cell belongs to (× across-channel weight)
		// dropsTex.a  after (new): m downstream of the jump front (curved and wandering), 99 = none
		// written here; read by the water shader (flow, ripples, displacement), RapidsSim's foam pass and speedAt()
		D[m] = 1 + 1.1 * L.drop - 0.3 * jz; D[m + 1] = L.drop; D[m + 2] = L.jstr * across * sstep(-1, 0, L.after) * (1 - sstep(25, 30, L.after)); D[m + 3] = L.after + ragged;
		let foam = jz * 1.4 * inW, air = jz * 3.2 * inW, hgt = 0, splash = jz * (1 - sstep(1.0, 1.5, a)) * 0.8;
		const fast = fields.sample(x, z); const u = fast ? Math.hypot(fast.flow[0], fast.flow[1]) : 0;
		const shallow = Math.max(0, Math.min(1, (0.4 - (q.level - bed.height(x, z))) / 0.3));
		foam += shallow * sstep(0.7, 1.3, u) * 0.35 * inW; air += shallow * sstep(0.8, 1.4, u) * 0.25 * inW;
		for (const s of grid.get(key(Math.floor(x / gc), Math.floor(z / gc))) || []) {
			const dx = x - s.x, dz = z - s.z, xl = dx * s.ax + dz * s.az, yl = -dx * s.az + dz * s.ax, R = s.R;
			const rho = Math.hypot(xl, yl); if (rho > R * 6 + 2) continue;
			const g = (cx, cy, rx, ry) => Math.exp(-((xl - cx) ** 2) / (rx * rx) - ((yl - cy) ** 2) / (ry * ry));
			const U2 = s.U * s.U;
			if (s.e < 0.5) {   // a rock just under the surface: a pillow over it, a hole behind, a small rebound
				const k = 0.5 * (1 - s.sub / 0.6) * U2 / 19.6;   // a share of the stagnation height v²/2g
				hgt += k * g(0.25 * R, 0, R * 1.1, R * 1.0) - 0.85 * k * g(1.9 * R, 0, R * 1.1, R * 0.9) + 0.3 * k * g(3.4 * R, 0, R, R);
				air += (1 - s.sub / 0.6) * g(1.8 * R, 0, R, R * 0.8) * 0.5 * s.U;   // the hole recirculates air
				foam += (1 - s.sub / 0.6) * g(1.9 * R, 0, R * 1.4, R * 0.9) * 0.5 * s.U;
			} else {           // a stone that breaks the surface: pressure bump in front, trough and white wake behind
				const k = 0.4 * U2 / 19.6;
				hgt += 0.7 * k * g(-1.15 * R, 0, R * 0.6, R * 0.9) - 0.6 * k * g(1.6 * R, 0, R * 1.2, R * 0.8);
				const collar = Math.exp(-Math.max(0, rho - R) / (0.15 + 0.12 * R));
				foam += collar * 0.7 * s.U + g(2.4 * R, 0, R * 2.2, R * 0.8) * 0.8 * s.U;
				air += collar * 0.3 * s.U + g(1.8 * R, 0, R * 1.6, R * 0.7) * 2.0 * s.U;
				splash += Math.exp(-Math.max(0, rho - R) / 0.6) * sstep(0.5, 1.3, s.U);
			}
		}
		// rapidsTex.r  foam (source): foam made per second, 0..~3 (× 0.1 in the sim); stones, jumps, shallows
		// rapidsTex.g  air (new, source): air made per second, 0..~4 (× 0.25 in the sim); jumps, holes, wakes, shallows
		// rapidsTex.b  height (surface shape, new "surfaceShape"): m per (1 m/s)² of flow, about -0.1..0.1; pillows, holes
		// rapidsTex.a  splash (new): 0..1, how high spray keeps stones and banks wet (× the splash knob, m)
		// written here; read by RapidsSim's foam pass, the vertex displacement and the bank wetness
		A[m] = foam; A[m + 1] = air; A[m + 2] = hgt; A[m + 3] = Math.min(1, splash);
	}
	// where things happen, for the CPU-side particles
	// sheddingStones: st rows + phase 0..1 (new: progress to the next shed vortex) and side ±1 (new: which side sheds next)
	// boilSites: { x, z: P.x, P.z, m; w: strength 0..1.4 }; sprayEmitters: { x, y, z: P, m; w: launch speed, m/s-ish
	// 0..2.5; dx, dz: flow direction, unit } (the 64 strongest). All read by RapidsSim and Spray.
	const sheddingStones = st.filter(s => s.e > 0.5).map(s => ({ ...s, phase: rand(), side: rand() < 0.5 ? 1 : -1 }));
	const boilSites = [];
	for (const j of jumps) for (let k = 0; k < 6; k++) {
		const q = pts[Math.min(n - 1, j.i + 2 + Math.floor(rand() * 6))], a = (rand() * 2 - 1) * 0.6;
		boilSites.push({ x: q.x + q.nx * q.hw * a, z: q.z + q.nz * q.hw * a, w: j.strength });
	}
	for (let k = 0; k < 16; k++) {   // and a few in the fast, deep middle
		const q = pts[Math.floor(rand() * n)];
		if (q.depth > 0.6) boilSites.push({ x: q.x, z: q.z, w: 0.4 });
	}
	const sprayEmitters = [];
	for (const s of st) if (s.e > 0.6) sprayEmitters.push({ x: s.x - s.ax * s.R * 0.9, y: s.level + 0.05, z: s.z - s.az * s.R * 0.9, w: s.U * Math.min(1, s.R * 1.6), dx: s.ax, dz: s.az });
	for (const j of jumps) for (let k = 0; k < 6; k++) {
		const q = pts[Math.min(n - 1, j.i + 1)], a = (k + 0.5) / 6 * 1.6 - 0.8;
		sprayEmitters.push({ x: q.x + q.nx * q.hw * a, y: q.level + 0.05, z: q.z + q.nz * q.hw * a, w: 0.8 + j.strength, dx: q.tx, dz: q.tz });
	}
	const rapidsTex = halfTex(A, W, H), dropsTex = halfTex(D, W, H);
	return {
		rapidsTex, dropsTex, jumps, sheddingStones, boilSites, sprayEmitters: sprayEmitters.sort((p, q) => q.w - p.w).slice(0, 64),
		speedAt(x, z) { const i = Math.floor((x - b.x) / cell), j = Math.floor((z - b.y) / cell); return i < 0 || j < 0 || i >= W || j >= H ? 1 : D[(j * W + i) * 4]; },
		dispose() { rapidsTex.dispose(); dropsTex.dispose(); },
	};
}

// ---------------------------------------------------------------- the GPU passes

// Catmull-Rom sampling in 9 bilinear taps (the classic optimisation): far less blur than bilinear when a field is
// advected every frame, so foam streaks keep their edges for their whole life
const catmullRom = (tex, uvIn, size) => {
	const sp = uvIn.mul(size), t1 = floor(sp.sub(0.5)).add(0.5), f = sp.sub(t1);
	const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).add(-0.5)), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1);
	const w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
	const w12 = w1.add(w2), t12 = t1.add(w2.div(w12)).div(size), t0 = t1.sub(1).div(size), t3 = t1.add(2).div(size);
	const xs = [[t0.x, w0.x], [t12.x, w12.x], [t3.x, w3.x]], ys = [[t0.y, w0.y], [t12.y, w12.y], [t3.y, w3.y]];
	let acc = null;
	for (const [y, wy] of ys) for (const [x, wx] of xs) {
		const v = tex.sample(vec2(x, y)).level(0).mul(wx.mul(wy));
		acc = acc ? acc.add(v) : v;
	}
	return acc;
};

const MAXV = 96;

export class RapidsSim {
	constructor(fields, rapids, { cell = 0.35 } = {}) {
		this.fields = fields; this.rapids = rapids;
		const b = fields.bounds;
		this.W = Math.ceil(b.z / cell); this.H = Math.ceil(b.w / cell);
		const rt = (w, h) => { const r = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); r.texture.minFilter = r.texture.magFilter = THREE.LinearFilter; return r; };
		this.a = rt(this.W, this.H); this.b = rt(this.W, this.H);
		this.shed = rt(Math.ceil(b.z / 0.5), Math.ceil(b.w / 0.5));
		this.foamNode = texture(this.a.texture);          // what the water reads; swapped to the newest each step
		this.shedNode = texture(this.shed.texture);
		// vort[i] (uniform array, written each frame by stepParticles, read by the shed pass):
		//   .x, .y  P.x, P.z of the vortex or boil, m, world
		//   .z      strength: circulation m²/s for a swirl (signed: + counter-clockwise from above), outflow m/s for a boil
		//   .w      pscale: core radius, m; NEGATIVE marks a boil
		this.vort = uniformArray(Array.from({ length: MAXV }, () => new THREE.Vector4()), 'vec4');
		this.vCount = uniform(0, 'int');
		this.vortices = [];
		this.boilClock = 0;
		this.rand = rng(23);
	}
	build(U) {
		this.U = U;
		const bounds = U.bounds, vort = this.vort, vCount = this.vCount;
		const flowT = texture(this.fields.flowTex), shapeT = texture(this.fields.shapeTex);
		const rapT = texture(this.rapids.rapidsTex), dropT = texture(this.rapids.dropsTex);
		this.dt = uniform(1 / 60); this.t = uniform(0);
		// drifting vortices (swirl) and boils (outflow, a smooth dome) → velocity, calm, dome
		const shedMat = new THREE.NodeMaterial();
		shedMat.fragmentNode = Fn(() => {
			const p = bounds.xy.add(uv().mul(bounds.zw)).toVar();
			const vel = vec2(0).toVar(), calm = float(0).toVar(), dome = float(0).toVar();
			Loop({ start: int(0), end: vCount, type: 'int', condition: '<' }, ({ i }) => {
				const v = vort.element(i), d = p.sub(v.xy), r2 = dot(d, d), rc = abs(v.w), rc2 = rc.mul(rc);
				const boil = step(v.w, 0);
				const swirl = vec2(d.y.negate(), d.x).mul(v.z.div(6.2832)).div(r2.add(rc2)).mul(exp(r2.negate().div(rc2.mul(9))));
				const out = d.div(rc).mul(v.z).mul(exp(r2.negate().div(rc2)));
				vel.addAssign(mix(swirl, out, boil));
				calm.addAssign(boil.mul(v.z).mul(exp(r2.negate().div(rc2.mul(1.5)))));
				dome.addAssign(boil.mul(v.z).mul(exp(r2.negate().div(rc2))));
			});
			// shed texture (render target, 0.5 m cells), read by the foam pass, the water shader (flow, calm) and displacement:
			//   .r, .g  v: velocity of drifting swirls and boils here, m/s, x and z
			//   .b      calm (new): 0..~1.5, how much a boil smooths the surface
			//   .a      dome (new): 0..~1.5, boil dome height (× 0.07 m in the displacement)
			return vec4(vel, calm, dome);
		})();
		// foam and air carried by the flow (semi-Lagrangian), made where the bake says, fading at their own rates
		this.prevNode = texture(this.a.texture);
		const foamMat = new THREE.NodeMaterial();
		foamMat.fragmentNode = Fn(() => {
			const q = uv().toVar(), p = bounds.xy.add(q.mul(bounds.zw));
			const fl = flowT.sample(q).level(0), dr = dropT.sample(q).level(0), sh = this.shedNode.sample(q).level(0);
			const vel = fl.xy.add(fl.zw.mul(U.eddies)).mul(U.flow).mul(dr.x).add(sh.xy).toVar();
			const prev = catmullRom(this.prevNode, q.sub(vel.mul(this.dt).div(bounds.zw)), vec2(this.W, this.H)).max(0);   // cubic: streaks stay sharp
			const src = rapT.sample(q).level(0);
			const cellN = mx_noise_float(vec3(p.mul(1.3), this.t.mul(1.7))).mul(0.5).add(0.5);   // smooth noise, moving in time
			const inject = smoothstep(0.5, 0.68, cellN).mul(2.2);   // patchy, so the foam comes out as streaks, not a sheet
			const life = U.foamLife.mul(mix(1.7, 1, smoothstep(0.2, 1.2, length(vel))));   // it lingers in slow water
			const water = smoothstep(0.3, -0.1, shapeT.sample(q).level(0).y);
			// rates set so foam settles near 0.3 in streaks after a source and air fills only the roller under a jump
			const foam = prev.x.mul(exp(this.dt.negate().div(life))).add(src.x.mul(this.dt).mul(inject).mul(0.1)).mul(water);
			const air = prev.y.mul(exp(this.dt.negate().div(1.6))).add(src.y.mul(this.dt).mul(cellN.add(0.5)).mul(0.25)).mul(water);
			// foam texture (ping-pong render target, 0.35 m cells), read by the water shader:
			//   .r  foam: foam carried by the flow, 0..2 (× foam knob × 0.75 → amount)
			//   .g  air (new): air in the water, 0..2 (× whitewater → whiteness)
			//   .b, .a  unused (0, 1)
			return vec4(min(foam, 2), min(air, 2), 0, 1);
		})();
		this.shedQuad = new THREE.QuadMesh(shedMat);
		this.foamQuad = new THREE.QuadMesh(foamMat);
		this.built = true;
	}
	// the CPU side: shed vortices from stones (Strouhal 0.2), raise boils below jumps, carry them with the flow
	stepParticles(dt) {
		const U = this.U, F = this.fields, flowK = U.flow.value, shed = U.shedding.value, boils = U.boils.value, r = this.rand;
		for (const s of this.rapids.sheddingStones) {
			const u = s.U * flowK; if (u < 0.25 || shed <= 0) continue;
			s.phase += dt * 0.2 * u / (2 * s.R) * 2;
			if (s.phase >= 1) {
				s.phase -= 1; s.side = -s.side;
				const ox = s.ax * 1.3 * s.R - s.side * s.az * 0.55 * s.R, oz = s.az * 1.3 * s.R + s.side * s.ax * 0.55 * s.R;
				// vortices rows (JS, host-readable as sim.vortices): x, z P m; g strength (circulation m²/s, signed, or boil
				// outflow); rc pscale (core radius) m; age s since birth; life s total; boil true/false (new)
				this.vortices.push({ x: s.x + ox, z: s.z + oz, g: s.side * 2.2 * u * s.R * shed, rc: 0.45 * s.R, age: 0, life: 6 + r() * 4, boil: false });
			}
		}
		this.boilClock += dt * boils * 1.4;
		while (this.boilClock > 1 && this.rapids.boilSites.length) {
			this.boilClock -= 1;
			const b = this.rapids.boilSites[Math.floor(r() * this.rapids.boilSites.length)];
			this.vortices.push({ x: b.x + (r() - 0.5) * 2, z: b.z + (r() - 0.5) * 2, g: (0.5 + b.w) * 0.6, rc: 0.7 + r() * 0.9, age: 0, life: 2.5 + r() * 1.5, boil: true });
		}
		const keep = [];
		for (const v of this.vortices) {
			v.age += dt; if (v.age > v.life) continue;
			const smp = F.sample(v.x, v.z); if (!smp || smp.edge > -0.2) continue;
			const sp = this.rapids.speedAt(v.x, v.z), ek = U.eddies.value;
			v.x += (smp.flow[0] + smp.eddy[0] * ek) * flowK * sp * dt * 0.85;
			v.z += (smp.flow[1] + smp.eddy[1] * ek) * flowK * sp * dt * 0.85;
			keep.push(v);
		}
		this.vortices = keep.slice(-MAXV);
		const arr = this.vort.array;
		this.vortices.forEach((v, i) => {
			const env = v.boil ? Math.sin(Math.PI * v.age / v.life) * boils : sstep(0, 0.4, v.age) * Math.exp(-1.5 * v.age / v.life);
			const rc = v.rc * (1 + (v.boil ? 0.4 : 0.25) * v.age);
			arr[i].set(v.x, v.z, v.g * env, v.boil ? -rc : rc);
		});
		this.vCount.value = this.vortices.length;
	}
	step(renderer, dt) {
		if (!this.built || dt <= 0) return;
		dt = Math.min(dt, 1 / 20);
		this.stepParticles(dt);
		this.dt.value = dt; this.t.value += dt;
		const prev = renderer.getRenderTarget();
		renderer.setRenderTarget(this.shed); this.shedQuad.render(renderer);
		this.prevNode.value = this.a.texture;
		renderer.setRenderTarget(this.b); this.foamQuad.render(renderer);
		renderer.setRenderTarget(prev);
		[this.a, this.b] = [this.b, this.a];
		this.foamNode.value = this.a.texture;
	}
	warm(renderer, steps = 300) { for (let i = 0; i < steps; i++) this.step(renderer, 1 / 30); }
	dispose() { this.a.dispose(); this.b.dispose(); this.shed.dispose(); }
}

// ---------------------------------------------------------------- the water material's pieces

export function rapidsNodes({ U, rapids, sim, fieldUV, flowT, time }) {
	const rapT = texture(rapids.rapidsTex), dropT = texture(rapids.dropsTex);
	const at = (p) => {
		const q = fieldUV(p);
		// rap = rapidsTex, drop = dropsTex, sim = foam texture, shed = shed texture, each at p (see their channel notes)
		return { rap: rapT.sample(q).level(0), drop: dropT.sample(q).level(0), sim: sim ? sim.foamNode.sample(q).level(0) : vec4(0), shed: sim ? sim.shedNode.sample(q).level(0) : vec4(0) };
	};
	// the surface's own shape (metres): pillows, holes, the jump's standing waves and roller, boil domes
	const height = (x, z) => {
		const A = at(vec3(x, 0, z));
		const fl = flowT.sample(fieldUV(vec3(x, 0, z))).level(0);
		const v = length(fl.xy).mul(U.flow).mul(A.drop.x);
		const shapeH = clamp(A.rap.z.mul(min(U.flow.mul(U.flow), 9)).mul(U.waves), -0.35, 0.45);
		const d = A.drop.w, lam = clamp(v.mul(v).mul(6.2832 / 9.81), 1.2, 4);
		const train = cos(d.mul(6.2832).div(lam).add(sin(time.mul(1.3)).mul(0.25))).mul(exp(d.negate().div(5))).mul(smoothstep(-0.2, 0.8, d)).mul(0.16);
		const roller = exp(d.mul(d).negate()).mul(0.1);
		const jump = A.drop.z.mul(U.jumps).mul(train.add(roller));
		const dome = A.shed.w.mul(0.07);
		return shapeH.mul(sin(time.mul(2.1).add(x.mul(0.7))).mul(0.12).add(1)).add(jump).add(dome);
	};
	const fade = smoothstep(0.05, 0.45, attribute('aDepth', 'float'));
	const e = 0.2;
	const displace = () => {
		const p = positionGeometry;
		return p.add(vec3(0, height(p.x, p.z).mul(fade), 0));
	};
	const slope = varying(Fn(() => {
		const p = positionGeometry, h0 = height(p.x, p.z);
		return vec2(height(p.x.add(e), p.z).sub(h0), height(p.x, p.z.add(e)).sub(h0)).div(e).mul(fade);
	})(), 'vRapidsSlope');
	return {
		at, displace, slope,
		// speed over drops, slowing after jumps, plus the drifting vortices and boils
		flow: (fW, p) => { const A = at(p); return fW.mul(A.drop.x).add(A.shed.xy); },
		splash: (p) => at(p).rap.w,
		// GGX with the highlight drawn out along the flow
		aniso: ({ N, H, fW, a2, speed }) => {
			const t0 = vec3(fW.x, 0, fW.y).add(vec3(1e-4, 0, 0));
			const t = normalize(t0.sub(N.mul(dot(N, t0)))), b = cross(N, t);
			const a = sqrt(a2), ax = a.mul(U.streak.mul(clamp(speed.mul(1.2), 0, 4)).add(1)), ay = a;
			const ht = dot(H, t).div(ax), hb = dot(H, b).div(ay), hn = dot(N, H);
			const k = ht.mul(ht).add(hb.mul(hb)).add(hn.mul(hn));
			return float(1).div(ax.mul(ay).mul(k).mul(k).mul(Math.PI));
		},
	};
}

// ---------------------------------------------------------------- spray and mist

export class Spray {
	constructor({ count = 6144, emitters = [], U, sun, sunColor, ambient }) {
		count = Math.ceil(count / 64) * 64;
		const mistFrom = count - 256;
		this.count = count;
		// per particle (storage buffers, written by the compute passes, read by the sprite material; host-readable as
		// spray.pos / spray.vel):
		//   pos.xyz  P: world position, m;  pos.w  lifeLeft (new): seconds of life remaining, ≤ 0 = dead (age is not kept)
		//   vel.xyz  v: velocity, m/s;      vel.w  pscale: sprite size, m (0.02..0.065 droplet, 1.2..2.6 mist)
		//   mist or droplet is fixed by index (the last 256 are mist); the random seed is hash(index + frame)
		const pos = instancedArray(count, 'vec4'), vel = instancedArray(count, 'vec4');
		this.pos = pos; this.vel = vel;
		const em = uniformArray(Array.from({ length: 64 }, () => new THREE.Vector4()), 'vec4');
		const emD = uniformArray(Array.from({ length: 64 }, () => new THREE.Vector4()), 'vec4');
		// em[i]: .xyz P of the emitter (m), .w launch speed; emD[i]: .xy flow direction (unit x, z), .zw unused
		emitters.slice(0, 64).forEach((e, i) => { em.array[i].set(e.x, e.y, e.z, e.w); emD.array[i].set(e.dx, e.dz, 0, 0); });
		const eCount = uniform(Math.min(64, emitters.length), 'int');
		this.dt = uniform(0); this.seed = uniform(0);
		const dt = this.dt, seed = this.seed;
		const isMist = (i) => step(float(mistFrom), float(i));
		this.init = Fn(() => {
			pos.element(instanceIndex).assign(vec4(0, -1000, 0, hash(instanceIndex).mul(-1.5)));
			vel.element(instanceIndex).assign(vec4(0));
		})().compute(count);
		this.updateNode = Fn(() => {
			const i = instanceIndex, P = pos.element(i), Vv = vel.element(i), mist = isMist(i);
			const life = P.w.sub(dt).toVar();
			If(life.lessThanEqual(0).and(eCount.greaterThan(0)), () => {
				const h = (k) => hash(float(i).add(seed.mul(7919)).add(k * 104729));
				const k = int(floor(h(1).mul(float(eCount)))).min(eCount.sub(1));
				const e = em.element(k), d = emD.element(k);
				const dir = vec3(d.x, 0, d.y);
				const jit = vec3(h(2).sub(0.5), h(3).mul(0.2), h(4).sub(0.5));
				const dropV = dir.mul(e.w.mul(0.6)).add(vec3(h(2).sub(0.5).mul(1.4), h(3).mul(2.6).add(1.0).mul(e.w.min(2).mul(0.5).add(0.5)), h(4).sub(0.5).mul(1.4)));
				const mistV = dir.mul(e.w.mul(0.35)).add(vec3(0, h(5).mul(0.25).add(0.1), 0));
				P.assign(vec4(e.xyz.add(jit.mul(mix(0.6, 3.0, mist))), mix(h(6).mul(0.9).add(0.45), h(6).mul(3).add(3), mist)));
				Vv.assign(vec4(mix(dropV, mistV, mist), mix(h(7).mul(0.045).add(0.02), h(7).mul(1.4).add(1.2), mist)));
			}).Else(() => {
				const g = vec3(0, float(-9.8).mul(mist.oneMinus()), 0);
				const v = Vv.xyz.add(g.mul(dt)).mul(float(1).sub(dt.mul(mix(0.5, 0.15, mist))));
				Vv.assign(vec4(v, Vv.w));
				P.assign(vec4(P.xyz.add(v.mul(dt)), life));
			});
		})().compute(count);
		const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
		const pA = pos.toAttribute(), vA = vel.toAttribute();
		const mistA = isMist(instanceIndex);
		const fadeL = smoothstep(0, mix(0.25, 1.5, mistA), pA.w);
		mat.positionNode = pA.xyz;
		mat.scaleNode = vA.w.mul(step(0, pA.w));
		const view = normalize(pA.xyz.sub(cameraPosition));
		const g = 0.6, cosT = dot(view, sun);
		const phase = float(1 - g * g).div(pow(float(1 + g * g).sub(cosT.mul(2 * g)), 1.5));   // forward scattering: glows against the sun
		mat.colorNode = sunColor.mul(max(sun.y, 0).mul(phase).mul(0.22)).add(ambient.mul(0.7)).add(U.glowColor.mul(U.glow).mul(0.5));
		const disc = smoothstep(0.5, 0.15, length(uv().sub(0.5)));
		mat.opacityNode = disc.mul(fadeL).mul(mix(U.spray.mul(0.55), U.mist.mul(0.05), mistA));
		this.object = new THREE.Sprite(mat);
		this.object.count = count;
		this.object.frustumCulled = false;
		this.object.renderOrder = 20;
		this.object.name = 'river-spray';
		this.material = mat;
		this.inited = false;
	}
	update(renderer, dt) {
		if (!this.inited) { renderer.compute(this.init); this.inited = true; }
		this.dt.value = Math.min(dt, 1 / 20); this.seed.value = (this.seed.value + 1) % 100000;
		if (this.object.visible) renderer.compute(this.updateNode);
	}
	dispose() { this.material.dispose(); }
}
