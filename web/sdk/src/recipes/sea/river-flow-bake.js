// river-flow-bake.js: THE RIVER FLOW BAKE, the numbers only. bakeFlowData(bed, stones, { cell, margin, seed }) -> { W, H, minX, minZ, cell, st, flow, wake, shape, flowB, shapeB } (Float32 RGBA grids; flowB and shapeB are the blurred ones). water-river.js bakeFlow wraps them in textures. The ground height under each cell near the water (bed.height: the land's heightAt plus the river's own cut) was the bake's cost: 4 to 5 us a call over ~half a million cells. It is a result that only the land and the river decide, so when bed.key (set by sea/river-land.js: the land's fingerprint + the river chain) is given, the heights are kept in the land cache (entry 'hg', saved with the scene) and a later open reads them back: bit-identical, because they are the same Float32 numbers the bake used (it reads them back through a Float32Array on both paths).
import { noise2 as noise2S } from '../../attrs/noise.js';
import { landCache, stableHash, f64Split } from '../terrain/land-cache.js';
import { sliceRun } from '../../speed/scheduler.js';
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash2(i, j, s) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, s = 1) { return noise2S(x, z, hash2, s); }

function* bakeFlowGen(bed, stones = [], params = {}) {
	const p = Object.assign({ cell: 0.5, margin: 6, seed: 5 }, params), bp = bed.params;
	let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
	const pad = bp.width * 0.75 + bp.banks * 3 + p.margin;
	for (const q of bed.line) { minX = Math.min(minX, q.x - pad); maxX = Math.max(maxX, q.x + pad); minZ = Math.min(minZ, q.z - pad); maxZ = Math.max(maxZ, q.z + pad); }
	// long rivers: coarsen the cell so the textures stay within 4096 texels a side and the bake within ~4 M cells
	p.cell = Math.max(p.cell, Math.max(maxX - minX, maxZ - minZ) / 4096, Math.sqrt((maxX - minX) * (maxZ - minZ) / 4e6));
	const W = Math.ceil((maxX - minX) / p.cell), H = Math.ceil((maxZ - minZ) / p.cell);
	const N = W * H, gkey = bed.key && landCache.on ? stableHash('rfb|' + bed.key + '|' + p.cell + '|' + W + 'x' + H + '|' + minX + '|' + minZ) : null, gHit = gkey ? landCache.get(gkey)?.hg : null, gOk = !!gHit && gHit.nz === 2, gCnt = gOk ? gHit.nx : 0, gArr = gOk ? gHit.d : [];
	let gi = 0;
	const flow = new Float32Array(N * 4), wake = new Float32Array(N * 4), shape = new Float32Array(N * 4);
	const meanDepth = bp.depth * 0.8;
	// stones that touch the flow: emergence 1 when the top breaks the surface, fading out 0.35 m under it
	const st = [];
	for (const s of stones) {
		const q = bed.at(s.x, s.z); if (!q || Math.abs(q.d) > q.hw * 1.05) continue;
		const y = s.y ?? bed.height(s.x, s.z), top = s.top ?? y + s.r;
		const e = sstep(-0.35, 0.05, top - q.level); if (e <= 0) continue;
		const ang = Math.atan2(q.tz, q.tx);
		// st rows: x, z P.x/P.z m; r pscale (wake radius) m; e emergence 0..1 (new: 1 = breaks the surface); ax, az flow
		// direction at the stone, unit; ang that direction as an angle, rad, -π..π; U speed per 1 m/s of flow (always 1 here).
		// Returned as fields.stones; read by the bake below and by the test page's views.
		st.push({ x: s.x, z: s.z, r: s.r * 0.9, e, ax: q.tx, az: q.tz, ang, U: 1 });
	}
	const sgrid = new Map(), sc = 6, skey = (i, j) => i * 92837111 ^ j * 689287499;
	for (const s of st) {
		const R = s.r * 14 + 2;
		for (let gx = Math.floor((s.x - R) / sc); gx <= Math.floor((s.x + R) / sc); gx++)
			for (let gz = Math.floor((s.z - R) / sc); gz <= Math.floor((s.z + R) / sc); gz++) {
				const k = skey(gx, gz); if (!sgrid.has(k)) sgrid.set(k, []); sgrid.get(k).push(s);
			}
	}
	const psi = (x, z) => vnoise(x / 7, z / 7, p.seed) + 0.5 * vnoise(x / 3.1, z / 3.1, p.seed + 1);
	for (let j = 0; j < H; j++) { yield; for (let i = 0; i < W; i++) {
		const n = (j * W + i) * 4, x = minX + (i + 0.5) * p.cell, z = minZ + (j + 0.5) * p.cell;
		const q = bed.at(x, z);
		if (!q) { shape[n] = -1e4; shape[n + 1] = 99; wake[n] = -60; wake[n + 1] = 60; continue; }
		const a = q.d / q.hw, ground = gOk && gi < gCnt ? (gi++, gArr[gi - 1] + gArr[gCnt + gi - 1]) : (gArr[gi++] = bed.height(x, z)), depth = q.level - ground;
		// shapeTex.r: surface height (new; water level), m, world y (-1e4 off the river), written by bakeFlow, read by waterMaterial
		// shapeTex.g: edgeDist (new), distance outside the wetted edge, m, negative inside, 99 off the river, read by waterMaterial (bank fade, foam lines)
		// shapeTex.b: depth (ours), water depth, m, 0..~3, read by waterMaterial (colour, refraction)
		// shapeTex.a: foam (ours), baked foam (pillows, collars, riffles), 0..1, written below, read by waterMaterial
		shape[n] = q.level; shape[n + 1] = Math.abs(q.d) - q.hw; shape[n + 2] = depth;
		if (Math.abs(a) > 1.3) { wake[n] = -60; wake[n + 1] = 60; continue; }
		// the main current: plug-like middle, slack edges, faster on the outside of a bend and over shallows
		const a0 = Math.max(-0.35, Math.min(0.35, -q.curv * q.hw * 2.2));
		const ua = (a - a0) / (a > a0 ? 1 - a0 : 1 + a0);
		const prof = Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(ua)), 2.2)), 0.45);
		// faster where the bed is steeper (slope = dlevel/ds, <= 0 downhill; 1.6x at a 4 % fall); a level river is unchanged
		const steep = Math.min(1, Math.max(0, -(q.slope ?? 0) / 0.04));
		const k = Math.max(0.7, Math.min(1.7, Math.sqrt(meanDepth / Math.max(0.15, q.depth)))) * (1 + 0.6 * steep);
		let vx = q.tx * prof * k, vz = q.tz * prof * k, ex = 0, ez = 0;
		let foam = 0;
		// back-eddies in the slack edges: a curl-noise swirl, strongest where the current is weakest
		const slack = sstep(0.55, 0.95, Math.abs(a)) * (1 - sstep(1.05, 1.25, Math.abs(a)));
		const e1 = 0.05, dpx = (psi(x + e1, z) - psi(x - e1, z)) / (2 * e1), dpz = (psi(x, z + e1) - psi(x, z - e1)) / (2 * e1);
		ex += dpz * 2.2 * slack; ez += -dpx * 2.2 * slack;
		foam += slack * sstep(0.5, 0.85, psi(x * 1.7, z * 1.7)) * 0.3;
		// stones: deflection, wake, eddy pair, pillow; and the wake texture's nearest-influence stone
		let best = null, bestW = 0.02, second = 0;
		for (const s of sgrid.get(skey(Math.floor(x / sc), Math.floor(z / sc))) || []) {
			const dx = x - s.x, dz = z - s.z, xl = dx * s.ax + dz * s.az, yl = -dx * s.az + dz * s.ax;
			const R = s.r, rho2 = Math.max(xl * xl + yl * yl, 1e-4), rho = Math.sqrt(rho2), U = prof * k * s.e;
			if (rho > R * 14 + 2) continue;
			const fall = Math.exp(-Math.max(0, rho - R) / (R * 4 + 0.5));
			// potential flow round a cylinder: the perturbation from the free stream, local frame
			let pu = -U * R * R * (xl * xl - yl * yl) / (rho2 * rho2), pv = -2 * U * R * R * xl * yl / (rho2 * rho2);
			if (rho < R) { pu = -U; pv = 0; }
			// wake deficit behind
			const ww = R * (1 + Math.max(0, xl) / (5 * R)), wk = xl > 0 ? Math.exp(-xl / (5 * R)) * Math.exp(-(yl * yl) / (ww * ww)) : 0;
			pu -= U * 0.8 * wk;
			vx += (pu * s.ax - pv * s.az) * fall; vz += (pu * s.az + pv * s.ax) * fall;
			// eddy pair: recirculating toward the stone along the wake axis
			let eu = 0, ev = 0;
			for (const sgn of [1, -1]) {
				const cx = xl - 1.4 * R, cy = yl - sgn * 0.65 * R, r2 = Math.max(cx * cx + cy * cy, (0.5 * R) ** 2);
				const G = -sgn * 2.4 * U * R;
				eu += G / (2 * Math.PI) * (-cy) / r2; ev += G / (2 * Math.PI) * cx / r2;
				foam += Math.exp(-(cx * cx + cy * cy) / (0.6 * R * R)) * 0.35 * s.e;
			}
			const efall = Math.exp(-rho / (3.5 * R));
			ex += (eu * s.ax - ev * s.az) * efall; ez += (eu * s.az + ev * s.ax) * efall;
			// foam: the pillow upstream and the white of the wake
			if (xl < 0) foam += sstep(-2 * R, -0.9 * R, xl) * (1 - sstep(-0.6 * R, 0, xl)) * Math.exp(-(yl * yl) / (R * R)) * 0.6 * s.e;
			foam += wk * 0.35 * s.e * sstep(0, R, xl);
			foam += Math.exp(-Math.max(0, rho - R) / (0.14 + 0.12 * R)) * 0.55 * s.e;   // the collar where water meets stone
			const infl = s.e * Math.exp(-Math.max(0, xl) / (12 * R + 2)) * Math.exp(-(yl * yl) / (2 * (R + 0.45 * Math.max(0, xl)) ** 2)) * (xl > -3 * R ? 1 : 0);
			if (infl > bestW) { second = bestW; bestW = infl; best = [xl, yl, R, s.ang]; } else second = Math.max(second, infl);
		}
		foam += q.riffle * sstep(0.4, 0.75, psi(x * 2.3, z * 2.3)) * 0.4;
		// fast water whitens in broken patches
		foam += sstep(1.3, 2.1, prof * k) * sstep(0.35, 0.7, psi(x * 1.3 + 3.1, z * 1.3)) * 0.35;
		// flowTex.r, .g  flow: the main current per 1 m/s of the `flow` knob, x and z, unitless (× flow = m/s), about -1.7..1.7
		// flowTex.b, .a  flow (swirl part): eddy-pair and back-eddy velocity per 1 m/s, x and z, × eddies × flow in the shader
		// written here; read by the water shader (fieldsAt), RapidsSim's foam pass, bakeRapids and fields.sample on the CPU
		flow[n] = vx; flow[n + 1] = vz; flow[n + 2] = ex; flow[n + 3] = ez;
		// wakeTex.r  along (stone frame): metres downstream of the owning stone, about -3R..30; -60 = no stone (new)
		// wakeTex.g  across (stone frame): metres to its side, signed; 60 = no stone
		// wakeTex.b  pscale: the stone's wake radius × ownership 0..1, m, 0..1.5 (0 = no waves)
		// wakeTex.a  orient (2D): the wake axis as an angle, rad, -π..π
		// written here; read by the water shader for standing V waves and the turbulent core
		// B = radius × ownership: where two stones' wakes meet, their (s, t) cannot be blended, so the waves fade out
		if (best) { wake[n] = best[0]; wake[n + 1] = best[1]; wake[n + 2] = best[2] * sstep(0, 0.6, (bestW - second) / bestW); wake[n + 3] = best[3]; }
		else { wake[n] = -60; wake[n + 1] = 60; }   // far from any stone, so blending into a stone's cells stays far
		// shapeTex.r  level: water surface height, m, world y (-1e4 = off the river)
		// shapeTex.g  edge (new): metres outside the water's edge, negative inside, about -20..99
		// shapeTex.b  depth: water depth here (level − bed), m, ≤ 0 on the banks
		// shapeTex.a  foam: where foam gathers, 0..1 (stone pillows, collars, wakes, eddy cores, slack edges)
		// written here; read by the water shader, the bank helpers (wetness, glow), RapidsSim and fields.sample
		shape[n + 3] = Math.min(1, foam);
	} }
	// one blur pass on velocity and foam (the bake grid is coarse; the shader's flow map should be smooth)
	const blurred = function* (src, chans) {
		const out = src.slice();
		// the nine taps written out in the same order and with the same weights (1 2 1 / 2 4 2 / 1 2 1, powers of two: every product exact), so the numbers are the old loop's to the last bit; no closure or channel list inside the cell loop (it was 230 ms of the reopen's 734 ms task)
		const row = W * 4;
		for (const c of chans) for (let j = 1; j < H - 1; j++) { yield; for (let i = 1, A = ((j - 1) * W + 1) * 4 + c; i < W - 1; i++, A += 4) {
			const B = A + row, C = B + row;
			out[B] = (0 + src[A - 4] + src[A] * 2 + src[A + 4] + src[B - 4] * 2 + src[B] * 4 + src[B + 4] * 2 + src[C - 4] + src[C] * 2 + src[C + 4]) / 16;
		} }
		return out;
	};
	const flowB = yield* blurred(flow, [0, 1, 2, 3]), shapeB = yield* blurred(shape, [3]);
	if (gkey && !gOk) landCache.put(gkey, { G: null, worn: [], floors: [], levels: [], hg: { x0: minX, z0: minZ, c: p.cell, nx: gi, nz: 2, d: f64Split(gArr.slice(0, gi)) } }, true);
	return { W, H, minX, minZ, cell: p.cell, st, flow, wake, shape, flowB, shapeB };
}

/** the numbers, the generator run to its end (what the node tests and the sync callers read; the same bits however it is sliced) */
export function bakeFlowData(bed, stones = [], params = {}) { const g = bakeFlowGen(bed, stones, params); let r; do { r = g.next(); } while (!r.done); return r.value; }
/* the same bake in slices between frames (scheduler.js sliceRun) */
export const bakeFlowDataAsync = (bed, stones = [], params = {}, sl = {}) => sliceRun(bakeFlowGen(bed, stones, params), { budgetMs: 8, ...sl });
