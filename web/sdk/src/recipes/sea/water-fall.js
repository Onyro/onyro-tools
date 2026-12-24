// water-fall.js: waterfalls. The sheet of water that leaves a river's lip, the mist at its foot with a rainbow in it, spray, and the wet rock around it. The pool it lands in is a lake (water-lake.js) given the fall as an impact source, so the pool boils, foams, glows with bubbles and spreads rings: one water, no second pool shader. What it does - The sheet: for every point across the lip, a parcel is thrown off at the flow speed and followed under gravity until it reaches the pool (CPU, at build). Where the throw would pass inside the rock, it clings to the rock and slides (a cascade); off a cliff it falls free (a plunge). The ribbon through those paths carries each vertex's flight time, speed, how thin the water has become (the flow is conserved, so the sheet thins as it speeds up) and whether it is on rock. - Its shading: the pattern runs in flight time, not in metres (texture coordinate = time - flight time): every ripple travels down with its own parcel and stretches as the parcel speeds up, with no flow-map resets. Glassy and tinted near the lip (the frame behind, refracted, plus the sky's reflection); white as air is drawn in on the way down (`fallAir`); torn into strands and jets where it is thin (`fallBreak`), fraying at its edges; fixed ridges from the lip's bumps (`fallStreaks`); lit by the sun with a glow when the sun is behind it. - Mist: a cloud round the foot (a Gaussian in plan, falling off with height), integrated along each ray in closed form (erf), so it is smooth at any sample count; drifting noise at two points along the ray gives it texture. The rainbow: where the ray is 40.6°-42.4° from the point opposite the sun (the primary bow, red outside) and a faint secondary at 50°-53° (reversed), weighted by how much mist the ray crosses (`rainbow`). - Spray: billboards thrown up and out from the impact line, continuously, softened against the depth buffer. - wet(p): how wet the rock is near the fall (the curtain, the spray zone round the foot): darken and gloss with it. - fallsFromRiver(bed, minDrop): where a river's bed (water-river.js riverBed) drops by more than `minDrop` metres in a few metres, a lip to build a fall from. Interface createWaterfall(env, { lip: [[x, z],...], y, dir?: [dx, dz], poolLevel, heightAt, knobs, tier, water? }) -> { group, sheet, mist, spray, impacts: [{ x, z, power, r }], wet(p) -> float, height, width, update(dt), set(k), dispose() } `lip` runs across the river (left to right looking downstream); `y` is the water surface at the lip; `dir` the flow (default: perpendicular to the lip, to its right); `water` = the river's or pool's waterMaterial api, whose uniforms (time, knobs, light) the fall shares, so one `set` drives both. Draw order: sheet 11 (opaque, reads the frame behind like the water), spray 25, mist 31 (transparent: warm them by drawing a frame, never compileAsync). Credits: Henyey & Greenstein (1941) phase; rainbow angles from Descartes' minimum-deviation (textbook optics); erf approximation after Abramowitz & Stegun 7.1.26-style tanh fit (method). Code:

import * as THREE from 'three';
import {
	Fn, vec2, vec3, vec4, float, attribute, uniform, mix, smoothstep, clamp, max, min, exp, pow, sqrt, abs, dot, cross,
	normalize, length, sin, cos, fract, tanh, acos, step, positionWorld, normalWorld, cameraPosition, cameraWorldMatrix,
	cameraProjectionMatrixInverse, cameraViewMatrix, cameraNear, cameraFar, screenUV, viewportMipTexture,
	viewportDepthTexture, getViewPosition, perspectiveDepthToViewZ, positionView, mx_noise_float,
} from 'three/tsl';
import { sharedFrame, effectDepth } from './water-mirror.js';

const G = 9.81;
function rng(seed) {
	let s = seed >>> 0 || 1;
	return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296);
}
function vn1(x, s = 1) { const i = Math.floor(x), f = x - i, h = (n) => { let v = Math.imul(n, 374761393) + Math.imul(s, 668265263); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }; const t = f * f * (3 - 2 * f); return h(i) * (1 - t) + h(i + 1) * t; }

// ---------------------------------------------------------------- finding falls on a river

export function fallsFromRiver(bed, minDrop = 3) {
	const L = bed.line, out = [];
	for (let i = 0; i < L.length - 1; i++) {
		let j = i; while (j < L.length - 1 && L[j + 1].s - L[i].s < 8) j++;
		if (L[i].level - L[j].level < minDrop) continue;
		const q = L[i];
		out.push({ lip: [[q.x + q.nx * q.hw, q.z + q.nz * q.hw], [q.x - q.nx * q.hw, q.z - q.nz * q.hw]], y: q.level, dir: [q.tx, q.tz], poolLevel: L[j].level, s: q.s });
		i = j;
	}
	return out;
}

// ---------------------------------------------------------------- the sheet (CPU paths)

function throwPaths(lip, y, dir, v0, depth, poolLevel, heightAt, cols, seed) {
	const r = rng(seed), paths = [];
	// resample the lip polyline to `cols` points
	const cum = [0]; for (let i = 1; i < lip.length; i++) cum.push(cum[i - 1] + Math.hypot(lip[i][0] - lip[i - 1][0], lip[i][1] - lip[i - 1][1]));
	const width = cum[cum.length - 1];
	for (let c = 0; c < cols; c++) {
		const u = c / (cols - 1), s = u * width;
		let k = 0; while (k < lip.length - 2 && cum[k + 1] < s) k++;
		const f = (s - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]);
		const x0 = lip[k][0] + (lip[k + 1][0] - lip[k][0]) * f, z0 = lip[k][1] + (lip[k + 1][1] - lip[k][1]) * f;
		// the flow is slower at the banks and uneven across (the lip is never perfectly straight)
		const edge = Math.min(u, 1 - u) * 2, vv = v0 * (0.55 + 0.45 * Math.pow(Math.min(1, edge * 2.5), 0.5)) * (0.88 + 0.24 * vn1(u * 9, seed));
		const spread = (u - 0.5) * 0.18;   // the curtain widens a little as it falls
		let x = x0, z = z0, yy = y, vx = dir[0] * vv - dir[1] * spread, vz = dir[1] * vv + dir[0] * spread, vy = 0, t = 0, onRock = 0;
		const pts = [{ x, y: yy, z, t, v: vv, rock: 0 }];
		const dt = 1 / 90;
		while (t < 12) {
			vy -= G * dt; x += vx * dt; z += vz * dt; yy += vy * dt; t += dt;
			const g = heightAt(x, z);
			if (yy < g + 0.25) {   // on the rock (0.25 m clear: the terrain mesh can stand proud of heightAt on steep faces):
				// slide down it, gravity along the slope, some friction; ledges keep the momentum so it shoots off the next drop
				const e = 0.3, gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), s2 = gx * gx + gz * gz;
				vx += -G * gx / (1 + s2) * dt; vz += -G * gz / (1 + s2) * dt;
				vx *= 1 - 0.45 * dt; vz *= 1 - 0.45 * dt;
				const vh = Math.hypot(vx, vz); if (vh < 0.8) { vx += dir[0] * (0.8 - vh); vz += dir[1] * (0.8 - vh); }
				const prev = yy - vy * dt, ny = Math.min(g + 0.25, prev);   // water never climbs: a bank at the lip's ends holds it, it doesn't rise
				vy = (ny - prev) / dt; yy = ny; onRock = 1;
			} else onRock = Math.max(0, onRock - dt * 4);
			const sp = Math.hypot(vx, vy, vz);
			pts.push({ x, y: yy, z, t, v: sp, rock: onRock });   // path point: x y z = P (Houdini), m; t = age (Houdini), flight time, s; v = speed (new), m/s; rock (new), 1 sliding on rock / 0 in the air
			if (yy < poolLevel - 0.4 || (g < poolLevel - 0.2 && yy < poolLevel + 0.35)) break;   // in the pool
		}
		paths.push({ u, pts, v0: vv, depth: depth * (0.4 + 0.6 * Math.min(1, edge * 3)) });   // u = across (ours), 0..1 along the lip; v0 = speed at the lip, m/s; depth (ours), water depth at the lip, m (thinner at the edges)
	}
	return { paths, width };
}

function sheetGeometry(paths, rows) {
	const cols = paths.length, P = [], A = [], Bv = [], idx = [];
	for (let r = 0; r < rows; r++) for (const p of paths) {
		const T = p.pts[p.pts.length - 1].t, tt = Math.pow(r / (rows - 1), 1.35) * T;   // denser rows near the lip
		let k = 0; while (k < p.pts.length - 2 && p.pts[k + 1].t < tt) k++;
		const a = p.pts[k], b = p.pts[k + 1], f = Math.min(1, Math.max(0, (tt - a.t) / Math.max(1e-6, b.t - a.t)));
		const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f, v = a.v + (b.v - a.v) * f, rock = a.rock + (b.rock - a.rock) * f;
		P.push(x, y, z);
		// aFall.x: across (ours), position across the lip, 0..1, written here, read by the sheet shader (pattern, edge tearing)
		// aFall.y: age (Houdini), flight time since the lip, s, 0..fall time, read by the sheet shader (pattern moves with time - age)
		// aFall.z: speed (new; |v|), water speed at the vertex, m/s, 0.5..~25, read by the sheet shader (air entrainment, streaks)
		// aFall.w: thickness (new), sheet thickness, m (flow conserved: depth * v0 / v), 0..~1, read by the sheet shader (glass vs white, refraction)
		// aFall2.x: rock (new), 1 where the water slides on rock, 0 in free fall, read by the sheet shader (white water on rock)
		// aFall2.y: curveu (Houdini), row from lip 0 to foot 1, read by the sheet shader
		// aFall2.z, aFall2.w: unused (0)
		A.push(p.u, tt, v, p.depth * p.v0 / Math.max(v, 0.1));
		Bv.push(rock, r / (rows - 1), 0, 0);
	}
	for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
		const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
		idx.push(a, d, b, b, d, e);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
	g.setAttribute('aFall', new THREE.Float32BufferAttribute(A, 4));
	g.setAttribute('aFall2', new THREE.Float32BufferAttribute(Bv, 4));
	g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
	return g;
}

// ---------------------------------------------------------------- the waterfall

export function createWaterfall(env, { lip, y, dir = null, poolLevel, heightAt, knobs = {}, tier = 'desktop', water = null, seed = 3 }) {
	const k = Object.assign({ flow: 2, fallAir: 0.6, fallBreak: 0.5, fallStreaks: 1, fallMist: 1, rainbow: 0.7, spray: 1, depth: 0.6 }, knobs);
	if (!dir) { const ax = lip[lip.length - 1][0] - lip[0][0], az = lip[lip.length - 1][1] - lip[0][1], l = Math.hypot(ax, az); dir = [-az / l, ax / l]; }
	const U = water ? water.uniforms : { time: uniform(0) };
	for (const name of ['fallAir', 'fallBreak', 'fallStreaks', 'fallMist', 'rainbow', 'spray', 'glow', 'mist']) if (!U[name]) U[name] = uniform(k[name] ?? 0);
	if (!U.glowColor) U.glowColor = uniform(new THREE.Color(knobs.glowColor ?? '#9fe8ff'));
	const E = U.__env ?? { sunDir: env.sun.dir, sunColor: env.sun.color, ambient: env.ambient, sky: env.sky };
	const detail = U.__detail;
	const group = new THREE.Group();
	const tierCols = { phone: 24, laptop: 36, desktop: 48, high: 64 }[tier] ?? 48, rows = { phone: 40, laptop: 56, desktop: 72, high: 96 }[tier] ?? 72;
	let sheet = null, built = null;
	const across = uniform(new THREE.Vector3(1, 0, 0)), widthU = uniform(10), heightU = uniform(10);

	// ---- the sheet's material
	const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
	{
		const a = attribute('aFall', 'vec4'), b = attribute('aFall2', 'vec4');
		const u = a.x, tau = a.y, spd = a.z, thick = a.w, rock = b.x;
		const wp = positionWorld, V = normalize(cameraPosition.sub(wp)).toVar();
		const Ng = normalize(normalWorld), Nf = mix(Ng.negate(), Ng, step(0, dot(Ng, V))).toVar();   // the side facing the camera
		const ux = u.mul(widthU).toVar();
		const fp = max(length(wp.sub(cameraPosition)).mul(0.0012), 0.0005);
		const lod = clamp(fp.mul(400).log2(), 0, 6);
		// pattern coordinates: across in metres, along in flight time (moves with the water, stretches as it speeds up)
		const w = U.time.sub(tau).toVar();
		const n1 = detail.sample(vec2(ux.div(1.9), w.mul(0.55))).level(lod).b;
		const n2 = detail.sample(vec2(ux.div(0.7).add(0.31), w.mul(1.6))).level(lod).b;
		const n3 = detail.sample(vec2(ux.div(4.3).add(0.6), w.mul(0.23).add(0.2))).level(lod).a;
		const ridges = detail.sample(vec2(ux.div(0.45), 0.37)).level(lod).a.sub(0.5).mul(U.fallStreaks);   // fixed: the lip's bumps
		// air: the water whitens over its first half-second to a few seconds of flight; rock churns it white at once
		const airT = mix(float(3.0), float(0.45), U.fallAir);
		const air = clamp(float(1).sub(exp(tau.negate().div(airT))).add(rock.mul(0.6)).add(n1.sub(0.5).mul(0.6).mul(U.fallStreaks)).add(ridges.mul(0.35)), 0, 1).toVar();
		// tearing: thin water breaks into strands; the edges fray
		const thin = smoothstep(0.12, 0.012, thick);
		const edge = smoothstep(0.0, 0.07, u).mul(smoothstep(1.0, 0.93, u));
		// strands open up with fall time (the sheet stretches and thins), more where it is thin, never on rock
		const stretchT = smoothstep(0.25, 1.6, tau).mul(0.6).add(thin.mul(0.4));
		const tear = n2.mul(0.55).add(n3.mul(0.45)).sub(stretchT.mul(U.fallBreak).mul(0.55)).sub(edge.oneMinus().mul(0.5)).add(rock.mul(0.4)).add(0.18);
		mat.alphaTestNode = float(0.5);
		mat.opacityNode = smoothstep(0.1, 0.22, tear);
		// bumps: ridges across, rolls along
		const flowT = normalize(cross(Nf, across));
		const N = normalize(Nf.add(across.mul(ridges.mul(0.5))).add(flowT.mul(n1.sub(0.5).mul(0.6)))).toVar();
		// glassy part: the frame behind seen through the water, tinted by its depth, plus the sky's reflection
		const NdV = max(dot(N, V), 0).toVar();
		const behind = sharedFrame().sample(screenUV.add(N.xy.mul(thick.min(0.4)).mul(0.06))).level(1.5).rgb;
		const tint = mix(vec3(1), U.absorb ?? vec3(0.4, 0.75, 0.7), clamp(thick.mul(1.5), 0, 0.8));
		const R = normalize(V.negate().sub(N.mul(dot(V.negate(), N).mul(2))));
		const sky = E.sky ? E.sky(vec3(R.x, R.y.abs().max(0.02), R.z)) : vec3(0.6, 0.7, 0.85);
		const F = NdV.oneMinus().pow(5).mul(0.95).add(0.05);
		const glass = mix(behind.mul(tint), sky, F);
		// white water: lit foam, brighter where it faces the sun, glowing where the sun shines through it
		const L = E.sunDir, NdL = dot(N, L);
		const lit = E.sunColor.mul(NdL.mul(0.5).add(0.5).mul(0.55).mul(smoothstep(-0.05, 0.15, L.y))).add(E.ambient.mul(0.95));
		const through = E.sunColor.mul(pow(max(dot(V.negate(), L), 0), 6).mul(0.6)).mul(smoothstep(-0.05, 0.15, L.y));
		// lumpy white water: brighter crests, darker troughs between the rolls
		const lump = n2.mul(0.6).add(n1.mul(0.4));
		const foamC = lit.mul(lump.mul(0.6).add(0.35)).add(through.mul(air.mul(0.5).add(0.2)));
		const H = normalize(L.add(V)), spec = E.sunColor.mul(pow(max(dot(N, H), 0), 180).mul(4)).mul(air.oneMinus()).mul(smoothstep(-0.05, 0.15, L.y));
		const glowC = U.glowColor.mul(U.glowColor).mul(U.glow).mul(0.6);
		mat.colorNode = mix(glass.add(spec), foamC, smoothstep(0.15, 0.85, air)).add(glowC.mul(air.mul(0.6).add(0.4)));
		void spd; void step; void sin; void cos; void fract;
	}

	// ---- mist round the foot, with the rainbow
	const mistC = uniform(new THREE.Vector3()), mistR = uniform(8), mistH = uniform(8), mistY = uniform(poolLevel);
	const mm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide });
	{
		const erf = (x) => tanh(x.mul(1.128).add(x.mul(x).mul(x).mul(0.1009)));
		mm.colorNode = Fn(() => {
			const d = effectDepth().sample(screenUV).x;
			const pw = cameraWorldMatrix.mul(vec4(getViewPosition(screenUV, d, cameraProjectionMatrixInverse), 1)).xyz;
			const ro = cameraPosition, toP = pw.sub(ro), tS = length(toP).toVar(), rd = toP.div(tS).toVar();
			// density = D exp(-|xz - c|^2 / R^2) exp(-(y - y0) / H): the exponent is quadratic in t along the ray, so its
			// integral is a Gaussian times an erf difference
			const o = ro.sub(mistC), A = rd.x.mul(rd.x).add(rd.z.mul(rd.z)).div(mistR.mul(mistR)).max(1e-6);
			const B = o.x.mul(rd.x).add(o.z.mul(rd.z)).mul(2).div(mistR.mul(mistR)).add(rd.y.div(mistH));
			const C0 = o.x.mul(o.x).add(o.z.mul(o.z)).div(mistR.mul(mistR)).add(ro.y.sub(mistY).div(mistH));
			const sA = sqrt(A), tc = B.div(A.mul(2)).negate();   // where the integrand peaks along the ray
			const peak = exp(B.mul(B).div(A.mul(4)).sub(C0).min(30));
			const t1 = tS.min(4000);
			const integ = peak.mul(0.886).div(sA).mul(erf(sA.mul(t1.sub(tc))).sub(erf(sA.mul(tc.negate()))));
			// texture: drifting noise at the peak and a little before it
			const p1 = ro.add(rd.mul(clamp(tc, 0, t1))), p2 = ro.add(rd.mul(clamp(tc.sub(mistR.mul(0.6)), 0, t1)));
			const nz = (p) => detail.sample(p.xz.div(9).add(vec2(0, U.time.mul(0.05))).add(p.y.mul(0.03))).level(0).a;
			const tex = nz(p1).mul(0.6).add(nz(p2).mul(0.4)).sub(0.25).mul(1.8).clamp(0.15, 1.5);
			const tau = integ.mul(tex).mul(U.fallMist).mul(0.22).max(0).toVar();
			const T = exp(tau.negate());
			const sunD = E.sunDir, cosT = dot(rd, sunD), up = smoothstep(-0.04, 0.12, sunD.y);
			const hg = (g) => float(1 - g * g).div(pow(float(1 + g * g).sub(cosT.mul(2 * g)), 1.5)).mul(1 / (4 * Math.PI));
			const light = E.ambient.mul(0.95).add(E.sunColor.mul(hg(0.55).mul(0.75).add(hg(-0.25).mul(0.25)).mul(5).mul(up)));
			// the rainbow: angle from the antisolar point; primary 40.6-42.4 deg (violet inside, red outside), secondary
			// 50.4-53.4 deg reversed and fainter
			const ang = acos(clamp(dot(rd, sunD.negate()), -1, 1)).mul(180 / Math.PI);
			const spectrum = (x) => clamp(vec3(smoothstep(0.35, 0.85, x).mul(1.2).sub(smoothstep(0.92, 1.05, x)), float(1).sub(abs(x.sub(0.5)).mul(2.6)), smoothstep(0.55, 0.05, x)), 0, 1);
			const x1 = ang.sub(40.6).div(1.8), x2 = float(1).sub(ang.sub(50.4).div(3));
			const band = (x) => smoothstep(-0.12, 0.08, x).mul(smoothstep(1.12, 0.92, x));
			const bow = spectrum(x1).mul(band(x1)).add(spectrum(x2).mul(band(x2)).mul(0.35)).mul(E.sunColor).mul(up).mul(U.rainbow).mul(0.5);
			const alpha = T.oneMinus();
			// the bow's light comes from the mist's own droplets: it adds in proportion to how much mist the ray crosses
			return vec4(light.add(bow.mul(1.6)), alpha.mul(0.95));
		})();
	}
	const mist = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mm);
	mist.frustumCulled = false; mist.renderOrder = 31; mist.name = 'fall-mist';

	// ---- spray: billboards thrown up and out of the impact line, continuously
	let spray = null;
	function buildSpray(impacts, count) {
		if (spray) { group.remove(spray); spray.geometry.dispose(); }
		if (!count || !impacts.length) { spray = null; return; }
		const P = [], E4 = [], R4 = [], C2 = [], idx = []; let v = 0; const r = rng(17);
		for (let i = 0; i < count; i++) {
			const imp = impacts[Math.floor(r() * impacts.length)], rr = [r(), r(), r(), r()];
			// position: P (Houdini), the emitter (moved in the shader), m, world
			// aE.xyz: P (Houdini) of the emitter, the impact point just above the pool, m, world; aE.w: power (new), impact strength, 0..~2, read by the spray shader (throw speed)
			// aR.x: seed (ours), life phase, 0..1; aR.y: life (Houdini) as 0..1 (life = 0.8 + 1.2 aR.y s); aR.z: seed for the throw azimuth, 0..1 (× 2π); aR.w: seed for speed and size, 0..1
			// aC: uv (Houdini), the billboard corner, -1..1 (x, y), read to expand the quad and shape the disc
			for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(imp.x, poolLevel, imp.z); E4.push(imp.x, poolLevel + 0.1, imp.z, imp.power); R4.push(...rr); C2.push(cx, cy); }
			idx.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4;
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E4, 4));
		g.setAttribute('aR', new THREE.Float32BufferAttribute(R4, 4)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C2, 2)); g.setIndex(idx);
		const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
		const e = attribute('aE', 'vec4'), rn = attribute('aR', 'vec4'), cr = attribute('aC', 'vec2');
		const life = rn.y.mul(1.2).add(0.8), age = fract(U.time.div(life).add(rn.x)).mul(life).toVar();
		const ang = rn.z.mul(Math.PI * 2), sp = rn.w.mul(5).add(2).mul(e.w.sqrt());
		const a = age, drag = exp(a.mul(-1.4)).oneMinus().div(1.4);
		const c = vec3(e.x.add(cos(ang).mul(sp).mul(drag)), e.y.add(sp.mul(1.3).mul(drag)).sub(a.mul(a).mul(2.2)), e.z.add(sin(ang).mul(sp).mul(drag)));
		const size = a.mul(0.9).add(0.25).mul(rn.w.mul(0.6).add(0.7));
		const right = vec3(cameraViewMatrix.element(0).x, cameraViewMatrix.element(1).x, cameraViewMatrix.element(2).x);
		const upv = vec3(cameraViewMatrix.element(0).y, cameraViewMatrix.element(1).y, cameraViewMatrix.element(2).y);
		const live = smoothstep(0, 0.08, a).mul(smoothstep(life, life.mul(0.5), a)).mul(smoothstep(0, 0.2, U.spray));
		m.positionNode = c.add(right.mul(cr.x).add(upv.mul(cr.y)).mul(size));
		m.colorNode = Fn(() => {
			const disc = smoothstep(1, 0.1, length(attribute('aC', 'vec2')));
			const sceneZ = perspectiveDepthToViewZ(effectDepth().sample(screenUV).x, cameraNear, cameraFar);
			const soft = smoothstep(0, 1.5, positionView.z.sub(sceneZ));
			const toSun = dot(normalize(positionWorld.sub(cameraPosition)), E.sunDir).max(0);
			const lit = E.ambient.mul(0.95).add(E.sunColor.mul(pow(toSun, 8).mul(1.5).add(0.35)).mul(smoothstep(-0.05, 0.1, E.sunDir.y)));
			/* droplets scatter all colours alike, so the spray takes the light's brightness, not the warm sun's hue */
			const lum = dot(lit, vec3(0.2126, 0.7152, 0.0722)), light = vec3(lum).mul(vec3(0.98, 1.0, 1.04)).min(0.85);
			return vec4(light,disc.mul(live).mul(soft).mul(U.spray.min(1.5)).mul(0.3).mul(mx_noise_float(positionWorld.mul(1.7)).mul(0.4).add(0.8)));
		})();
		spray = new THREE.Mesh(g, m); spray.frustumCulled = false; spray.renderOrder = 25; spray.name = 'fall-spray';
		group.add(spray);
	}

	// ---- build (and rebuild when the flow or shape changes)
	const api = { group, mist, get sheet() { return sheet; }, get spray() { return spray; }, impacts: [], knobs: k, height: 0, width: 0 };
	function build() {
		if (sheet) { group.remove(sheet); sheet.geometry.dispose(); }
		const { paths, width } = throwPaths(lip, y, dir, k.flow, k.depth, poolLevel, heightAt, tierCols, seed);
		built = paths;
		sheet = new THREE.Mesh(sheetGeometry(paths, rows), mat);
		sheet.renderOrder = 11; sheet.name = 'fall-sheet'; sheet.castShadow = false;
		group.add(sheet);
		const ax = lip[lip.length - 1][0] - lip[0][0], az = lip[lip.length - 1][1] - lip[0][1], l = Math.hypot(ax, az) || 1;
		across.value.set(ax / l, 0, az / l); widthU.value = width; heightU.value = y - poolLevel;
		api.width = width; api.height = y - poolLevel;
		// impacts: where the paths reach the pool, every few columns. x, z = P (Houdini) xz, m; power (new), impact speed / 8 m/s, 0..2; r (new; radius), m, ≥ 0.8. Read by spray, wet(p) and the pool (lake.setSource)
		api.impacts = paths.filter((_, i) => i % 3 === 1).map(p => { const e = p.pts[p.pts.length - 1]; return { x: e.x, z: e.z, power: Math.min(2, e.v / 8), r: Math.max(0.8, width / paths.length * 3) }; });
		const cx = api.impacts.reduce((a, q) => a + q.x, 0) / api.impacts.length, cz = api.impacts.reduce((a, q) => a + q.z, 0) / api.impacts.length;
		const R = Math.max(5, width * 0.5 + api.height * 0.25);
		mistC.value.set(cx, poolLevel, cz); mistR.value = R; mistH.value = Math.max(3, api.height * 0.35);
		mist.position.set(cx, poolLevel - 0.5, cz); mist.scale.set(R * 5, api.height * 1.6 + 6, R * 5);
		api.centre = new THREE.Vector3(cx, poolLevel, cz);
		buildSpray(api.impacts, Math.round(({ phone: 150, laptop: 300, desktop: 500, high: 900 }[tier] ?? 500)));
	}
	build();
	group.add(mist); mist.visible = k.fallMist > 0;

	// wet rock near the fall: the face behind the curtain and a spray zone round the foot (TSL, for scene materials)
	const lipA = uniform(new THREE.Vector3(lip[0][0], y, lip[0][1])), lipB = uniform(new THREE.Vector3(lip[lip.length - 1][0], y, lip[lip.length - 1][1]));
	api.wet = (p) => {
		const ab = lipB.sub(lipA), t = clamp(dot(p.sub(lipA), ab).div(dot(ab, ab)), 0, 1);
		const q = lipA.add(ab.mul(t));
		const curtain = smoothstep(4, 0.5, length(p.xz.sub(q.xz))).mul(step(p.y, q.y.add(0.3)));
		const foot = exp(length(p.xz.sub(mistC.xz)).negate().div(mistR.mul(1.4))).mul(exp(max(p.y.sub(mistY), 0).negate().div(mistH.mul(1.2))));
		return clamp(curtain.add(foot.mul(U.fallMist.min(1.5)).mul(1.2)), 0, 1);
	};
	api.set = (next) => {
		Object.assign(k, next);
		for (const [n, v] of Object.entries(next)) if (U[n] && !water) { if (U[n].value?.isColor) U[n].value.set(v); else U[n].value = v; }
		if ('flow' in next || 'depth' in next) build();
		if ('fallMist' in next) mist.visible = k.fallMist > 0;
	};
	api.update = (dt) => { if (!water) U.time.value += globalThis.__lensFrozen ? 0 : dt * (env.reducedMotion ? 0.05 : 1); };
	api.paths = () => built;
	// the impact as one line source for createLake's setSource: from the first to the last impact, its width and power
	api.impactLine = () => { const I = api.impacts, a = I[0], b = I[I.length - 1]; return { a: [a.x, a.z], b: [b.x, b.z], r: Math.max(1, api.width / 12), power: I.reduce((s, q) => s + q.power, 0) / I.length }; };
	api.dispose = () => { sheet?.geometry.dispose(); mat.dispose(); mist.geometry.dispose(); mm.dispose(); spray?.geometry.dispose(); };
	return api;
}
