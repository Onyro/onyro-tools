// util.js: the small helpers every member of the simulation system shares: knob defaults, the seeded random (mulberry32), the GPU integer hash (PCG, O'Neill 2014), 64-aligned dispatch sizes and the vector reader. One copy here; weave.js, solvers.js, fluid.js, granular.js and rigid.js import it.
import { mulberry32 as _mulberry32 } from '../attrs/noise.js';
export const knobDefaults = (spec) => { const o = {}; for (const k in spec) o[k] = spec[k].default; return o; };
export const mulberry32 = (a) => _mulberry32(a);
export const pad64 = (n) => Math.max(64, Math.ceil(n / 64) * 64);
export const toV = (v) => (Array.isArray(v) ? v : [v.x, v.y, v.z]);

/** GPU-side integer hash (PCG, O'Neill 2014) to [0, 1) */
export function makeHash(TSL) {
	const { Fn, uint, float } = TSL;
	const pcg = Fn(([v]) => {
		const s = uint(v).mul(uint(747796405)).add(uint(2891336453)).toVar();
		const w = s.shiftRight(s.shiftRight(uint(28)).add(uint(4))).bitXor(s).mul(uint(277803737)).toVar();
		return w.shiftRight(uint(22)).bitXor(w);
	});
	const rnd = Fn(([a, b]) => float(pcg(pcg(uint(a)).add(uint(b)))).mul(1 / 4294967296));
	return { pcg, rnd };
}
