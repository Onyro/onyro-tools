// flower-species.js: the members of the flower engine. Each is a plain description of how the plant grows, written
// with the builder in flowers.js (stems, blades, ellipsoids, lathes, discs); swap the member, keep the system.
//
// SPECIES[key] = { name, latin, height (m, typical), scale [min, max] per plant, speckle (colour role far away),
//                  speckleMass (share of ground a plant covers seen from far, default 0.08),
//                  kind: 'meadow' | 'garden' | 'onyro' | 'filler', build(B, R, k, stage) }
//   B: a Plant (flowers.js). R: seeded random 0..1. k: the shape knobs (size, stemBend, leafiness, heads, petalCup,
//   petalRuffle, budShare, spentShare, detail). stage: 'bud' | 'open' | 'spent' | 'mixed'.
//   B.mid is true for the middle-distance version: the same plant with far fewer triangles and no fine parts.
// Every colour is a palette role (flower-presets.js ROLES); nothing here is a fixed colour.
//
// Units are metres; plants stand on y = 0 and grow up +Y.
// Botany from field guides (sizes, petal counts, how heads are carried); phyllotaxis for discs, roses, clover heads
// and Onyro whorls. Our own code (MIT, Onyro).

import { GOLDEN_ANGLE as GOLD } from './flowers.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const fib = (i, n) => { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * GOLD; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
const hashf = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------------------------------------------------------------- shared growth habits
function pickStage(R, stage, k) {
	if (stage !== 'mixed') return stage;
	const r = R(); return r < k.budShare ? 'bud' : r < k.budShare + k.spentShare ? 'spent' : 'open';
}
const heads = (R, k, base, spread) => Math.max(1, Math.round((base + R() * spread) * k.heads));
const tipOf = (pts) => pts[pts.length - 1];
const pointAt = (pts, u) => pts[Math.min(pts.length - 1, Math.round(u * (pts.length - 1)))];
// leaf outlines, u = 0 at the base
const lance = (u) => Math.sin(Math.min(1, u * 1.05) * Math.PI) ** 0.7;
const ovate = (u) => Math.sin(Math.min(1, u * 1.08) * Math.PI) ** 0.8 * (1 - 0.25 * u);
const lobed = (lobes, depth, outline = lance) => (u) => outline(u) * (1 - depth * (0.5 + 0.5 * Math.cos(u * lobes * TAU)));
const roundTip = (u) => Math.sin(Math.min(1, u * 1.15) * Math.PI / 2) ** 0.55 * (1 - 0.35 * Math.max(0, (u - 0.72) / 0.28) ** 2);
const leafPaint = (B, role, thin = 0.45, gloss = 0) => (u, v) => {
	const s = Math.abs(v * 2 - 1);
	return B.paint(role, 'leafPale', s < 0.2 ? 0.22 : 0, 0.82 + 0.18 * s + 0.08 * u, thin, 0, gloss);
};

function stemTube(B, pts, r0, r1, role = 'stem', role2 = 'leafPale', t = 0.12) {
	B.tube(pts, r0, r1, B.n(5, 3), B.paint(role, role2, t, 1, 0.15));
}
// a leaf held out from a stem point
function leafAt(B, R, p, az, o) {
	B.part(R);
	B.at(B.orient(p, az, o.elev ?? 0.5), () => B.blade({
		len: o.len, wid: o.wid, nu: B.n(o.nu ?? 8, 2), nv: B.n(o.nv ?? 4, 1), shape: o.shape ?? lance,
		curl: o.curl ?? -0.6, cup: o.cup ?? 0.2, fold: o.fold ?? 0.3, ruffle: o.ruffle ?? 0.15, wave: o.wave ?? 0.1,
		att: o.att ?? leafPaint(B, o.role ?? 'leaf', o.thin ?? 0.45, o.gloss ?? 0),
	}));
}
function rosette(B, R, n, o) {
	if (B.mid) n = Math.min(n, 2);
	for (let i = 0; i < n; i++) {
		const az = i * GOLD + R() * 0.4, len = lerp(o.len[0], o.len[1], R());
		leafAt(B, R, [0, 0.004, 0], az, { ...o, len, wid: o.wid * (0.8 + R() * 0.4), elev: (o.elev ?? 0.5) + (R() - 0.5) * 0.3 });
	}
}
// a ring of petals around the head axis (+Y) of the current frame
function whorl(B, R, n, o) {
	for (let i = 0; i < n; i++) {
		const az = (o.az0 ?? 0) + i * TAU / n + (R() - 0.5) * (o.jitter ?? 0.1), r0 = o.r0 ?? 0;
		B.part(R);
		const L = o.len * (1 + (R() - 0.5) * (o.vary ?? 0.15));
		const curl = (o.curl ?? 0) + (R() - 0.5) * (o.curlJ ?? 0);
		B.at(B.orient([Math.cos(az) * r0, o.y ?? 0, -Math.sin(az) * r0], az, o.elev + (R() - 0.5) * (o.elevJ ?? 0.1)), () => B.blade({ ...o, len: L, curl }));
	}
}
function ring(B, r0, r1, y0, y1, role, teeth = 0) {   /* stamens: a fringed collar */
	B.lathe({ nu: B.n(20, 5), nv: 1, prof: v => [lerp(r0, r1, v), lerp(y0, y1, v)], mod: teeth ? (u, v) => [1 + 0.3 * v * Math.sin(u * TAU * teeth), 0] : null, att: B.paint(role) });
}
// a flowering stem: path from the base, a head on top
function flowerStem(B, R, k, { base = [0, 0, 0], az = R() * TAU, lean = 0.15, len, r0, r1, segs = 9, hook = 0 }) {
	const side = [Math.cos(az + 1.4), 0, Math.sin(az + 1.4)], kb = k.stemBend * (0.4 + R() * 1.1);
	return B.path(base, [Math.cos(az) * lean, 1, Math.sin(az) * lean], len, B.n(segs, 3), (u) => {
		const b = [side[0] * kb * 0.9 + Math.cos(az) * kb * 0.4, 0, side[2] * kb * 0.9 + Math.sin(az) * kb * 0.4];
		if (hook && u > 0.78) { b[0] += Math.cos(az) * hook; b[1] -= hook * 1.4; b[2] += Math.sin(az) * hook; }
		return b;
	});
}

// ---------------------------------------------------------------- heads
/* the pearl bloom's head and the lumen's lantern, for their second forms (pearlBloom2, lumen2) */
function pearlHead(B, R, k, s, st) {
	if (st === 'bud') { B.ellipsoid({ rx: 0.01 * s, ry: 0.02 * s, y: 0.017 * s, nu: B.n(10, 5), nv: B.n(6, 3), att: (u, v) => B.paint('pastelA', 'pearl', v, 1, 1, 0.4, 0.3, 1), deform: (p, u, v) => { if (v > 0.6) { const f = 1 - (v - 0.6) * 1.4; p[0] *= f; p[2] *= f; } } }); return; }
	const spent = st === 'spent';
	B.ellipsoid({ rx: 0.007 * s, y: 0.006 * s, nu: B.n(8, 4), nv: B.n(5, 2), att: B.paint('glow', 'pearl', 0.2, 1, 0.5, spent ? 0.4 : 1, 0, 0.3) });
	for (let w = 0; w < 3; w++) { const n = 5 + w * 2; whorl(B, R, B.mid ? 5 : n, { az0: w * GOLD, len: (0.06 - w * 0.013) * s, wid: (0.044 - w * 0.008) * s, r0: 0.004 * s, y: w * 0.0025 * s, elev: spent ? -0.5 : -0.12 + w * 0.46 + 0.2 * k.petalCup, elevJ: 0.2, curl: spent ? -0.3 : 0.45, curlJ: 0.35, cup: 0.4 * k.petalCup, fold: 0.1, ruffle: 0.2 * k.petalRuffle, nu: B.n(6, 2), nv: B.n(4, 1), shape: (u) => Math.sin(Math.min(1, u) * Math.PI) ** 0.55,
		att: (u) => B.paint(w === 0 ? 'pastelA' : 'pastelB', spent ? 'dry' : 'pearl', spent ? 0.4 : 0.3 + 0.5 * u, 1, 1, 0.12 + 0.3 * (1 - u) * (w / 2), 0.4, 1) }); }
}
function lanternHead(B, R, s, st) {
	const f = st === 'bud' ? 0.5 : 1, g = st === 'spent' ? 0.25 : 1;
	B.ellipsoid({ rx: 0.004 * s, y: 0.004 * s, nu: B.n(8, 4), nv: B.n(5, 2), att: B.paint('pastelB', 'glow', 0.5, 1, 0.6, 0.8 * g, 0, 0.5) });
	if (B.mid) { B.ellipsoid({ rx: 0.03 * s * f, y: 0.03 * s * f, nu: 7, nv: 4, att: B.paint('pastelB', 'glow', 0.4, 1, 1, 0.6 * g, 0, 0.7) }); return; }
	for (let i = 0, n = 44; i < n; i++) { const d = fib(i, n); if (d[1] < -0.6) continue; const c = [d[0] * 0.004 * s, 0.004 * s + d[1] * 0.004 * s, d[2] * 0.004 * s], L = 0.028 * s * f * (0.72 + R() * 0.45), e = add(c, d, L);
		B.tube([{ p: c, t: d }, { p: e, t: d }], 0.00035 * s, 0.0003 * s, 3, B.paint('pearl', 'pastelB', 0.3, 1, 0.8, 0.2 * g, 0, 0.6)); B.part(R);
		B.ellipsoid({ rx: (0.0017 + 0.0011 * R()) * s * f, nu: 6, nv: 4, att: B.paint('glow', 'pastelB', 0.3, 1, 0.5, g, 0, 0.5), deform: (p) => { p[0] += e[0]; p[1] += e[1]; p[2] += e[2]; } }); }
}
function poppyHead(B, R, k, st) {
	const s = k.size * (0.85 + R() * 0.3);
	if (st === 'bud') {
		B.part(R);
		B.ellipsoid({ rx: 0.0065 * s, ry: 0.0105 * s, rz: 0.006 * s, y: 0.009 * s, att: (u, v) => B.paint('stem', 'leafPale', 0.2 + v * 0.4, 0.9 + 0.1 * v, 0.3), deform: (p, u, v) => { p[0] += Math.sin(v * Math.PI) * 0.0009 * s * Math.sin(u * TAU * 2); } });
		if (!B.mid && R() < 0.5) B.ellipsoid({ rx: 0.0045 * s, ry: 0.004 * s, y: 0.0175 * s, nu: 6, nv: 3, att: B.paint('red', 'red', 0, 0.8, 1) });
		return;
	}
	const pod = st === 'spent' ? 1.35 : 1;
	B.ellipsoid({ rx: 0.0042 * s * pod, ry: 0.0055 * s * pod, y: 0.006 * s * pod, att: B.paint('leafGrey', st === 'spent' ? 'dry' : 'stem', st === 'spent' ? 0.45 : 0.25, 1, 0, 0, 0.3) });
	if (!B.mid) B.disc({ nu: 16, nv: 2, R: a => 0.0056 * s * pod * (1 + 0.15 * Math.cos(a * 8)), lift: v => (0.0115 - 0.001 * v) * s * pod, att: (u, v) => B.paint('blotch', 'leafGrey', 0.35 * (1 - Math.abs(Math.cos(u * Math.PI * 8))), 1) });
	if (st === 'spent') return;
	if (!B.mid) ring(B, 0.0045 * s, 0.009 * s, 0.004 * s, 0.0085 * s, 'anther', 23);
	const cup = k.petalCup;
	for (let i = 0; i < 4; i++) {
		const outer = i % 2 === 0, az = i * Math.PI / 2 + (R() - 0.5) * 0.25;
		B.part(R);
		B.at(B.orient([Math.cos(az) * 0.003 * s, (outer ? 0.003 : 0.0042) * s, -Math.sin(az) * 0.003 * s], az, 0.28 + 0.28 * cup + (outer ? 0 : 0.18)), () => B.blade({
			len: (outer ? 0.037 : 0.032) * s, wid: (outer ? 0.052 : 0.045) * s, nu: B.n(10, 2), nv: B.n(10, 1), shape: roundTip,
			curl: 0.45 * cup, cup: 0.22 * cup, ruffle: 0.55 * k.petalRuffle, rf: 3.2,
			att: (u, v) => B.paint('blotch', 'red', smooth(0.1, 0.2 + 0.05 * Math.cos(v * TAU * 2), u), 0.9 + 0.1 * Math.cos(v * 41) * u, 1, 0, 0),
		}));
	}
}

function buttercupHead(B, R, k, st) {
	const s = k.size * (0.85 + R() * 0.3);
	if (st === 'bud') { B.ellipsoid({ rx: 0.004 * s, ry: 0.0042 * s, y: 0.004 * s, nu: B.n(7, 4), nv: B.n(5, 2), att: (u, v) => B.paint('stem', 'yellow', v * v * 0.5, 1, 0.3) }); return; }
	if (st === 'spent') { B.ellipsoid({ rx: 0.0036 * s, ry: 0.0042 * s, y: 0.004 * s, att: B.paint('stem', 'seed', 0.2), deform: (p, u, v) => { const b = 1 + 0.12 * Math.sin(u * TAU * 7) * Math.sin(v * Math.PI * 6); p[0] *= b; p[2] *= b; } }); return; }
	whorl(B, R, 5, { len: 0.006 * s, wid: 0.004 * s, elev: -0.15, curl: -0.3, cup: 0.3, nu: B.n(3, 1), nv: 1, att: B.paint('stem', 'yellow', 0.3, 1, 0.4) });
	whorl(B, R, 5, {
		az0: 0.6, r0: 0.0012 * s, y: 0.001 * s, len: 0.0115 * s, wid: 0.0125 * s, elev: 0.38 + 0.32 * k.petalCup, curl: 0.55 * k.petalCup, cup: 0.32 * k.petalCup,
		ruffle: 0.1 * k.petalRuffle, nu: B.n(5, 2), nv: B.n(5, 1), shape: roundTip,
		att: (u) => B.paint('yellow', 'leafPale', (1 - smooth(0, 0.16, u)) * 0.45, 0.92 + 0.08 * u, 0.8, 0, 1),
	});
	if (B.mid) return;
	B.ellipsoid({ rx: 0.0024 * s, ry: 0.0018 * s, y: 0.0022 * s, nu: 8, nv: 3, att: B.paint('leafPale', 'stem', 0.3) });
	ring(B, 0.0022 * s, 0.0042 * s, 0.0016 * s, 0.0042 * s, 'disc', 17);
}

// a phyllotaxis disc: florets at the golden angle, each a small bump, the gaps darker
function phylloDisc(B, R0, dome, n, role, role2, centreMix = 0.25) {
	const F = []; for (let i = 0; i < n; i++) { const r = R0 * Math.sqrt((i + 0.5) / n), a = i * GOLD; F.push([Math.cos(a) * r, Math.sin(a) * r]); }
	const cell = R0 * Math.sqrt(1 / n) * 1.05;
	const near = (x, z) => { let d = 1e9; for (const f of F) d = Math.min(d, (f[0] - x) ** 2 + (f[1] - z) ** 2); return Math.sqrt(d) / cell; };
	B.disc({
		nu: B.n(30, 6), nv: B.n(9, 1), R: () => R0,
		lift: (v, a) => dome * (1 - v * v) + (B.mid ? 0 : Math.max(0, 1 - near(Math.cos(a) * v * R0, Math.sin(a) * v * R0) ** 2) * dome * 0.12),
		att: (u, v) => { const b = B.mid ? 0.5 : Math.max(0, 1 - near(Math.cos(u * TAU) * v * R0, Math.sin(u * TAU) * v * R0) ** 2); return B.paint(role, role2, (1 - smooth(0, 0.35, v)) * centreMix, 0.7 + 0.3 * b, 0.2); },
	});
}

function daisyHead(B, R, k, st) {
	const s = k.size * (0.85 + R() * 0.3);
	B.lathe({ nu: B.n(12, 5), nv: 1, prof: v => [lerp(0.0022, 0.0078, v) * s, lerp(-0.0045, 0, v) * s], att: B.paint('leafDark', 'stem', 0.5, 1, 0.3) });
	if (st === 'bud') {
		B.ellipsoid({ rx: 0.0068 * s, ry: 0.0045 * s, y: 0.0012 * s, att: (u, v) => B.paint('leafDark', 'leafPale', 0.3 + 0.4 * Math.abs(Math.sin(u * TAU * 8 + v * 6)), 1, 0.3) });
		if (!B.mid && R() < 0.55) whorl(B, R, 14, { len: 0.007 * s, wid: 0.003 * s, elev: 1.15, curl: 0.3, cup: 0.3, r0: 0.004 * s, y: 0.002 * s, nu: 3, nv: 1, att: B.paint('white', 'white', 0, 0.95, 1) });
		return;
	}
	const spent = st === 'spent';
	phylloDisc(B, 0.0085 * s, (spent ? 0.0055 : 0.0035) * s, B.mid ? 1 : 89, 'disc', spent ? 'seed' : 'leafPale', spent ? 0.9 : 0.3);
	const n = Math.round((21 + R() * 8) * (spent ? 0.45 : 1) * (B.mid ? 0.4 : 1));
	whorl(B, R, n, {
		len: (spent ? 0.015 : 0.02) * s, wid: 0.0044 * s, r0: 0.0075 * s, y: 0.0008 * s, jitter: 0.12, elevJ: 0.25,
		elev: spent ? -1.0 : 0.06 - 0.12 * (1 - k.petalCup), curl: spent ? -0.4 : -0.22, curlJ: 0.5, vary: 0.25, cup: 0.3 * k.petalCup, ruffle: 0.12 * k.petalRuffle,
		nu: B.n(6, 2), nv: B.n(2, 1), shape: u => (0.45 + 0.55 * Math.min(1, u * 3)) * (1 - 0.35 * Math.max(0, (u - 0.82) / 0.18) ** 1.5),
		att: (u) => B.paint('white', spent ? 'dry' : 'leafPale', spent ? 0.55 : (1 - smooth(0, 0.12, u)) * 0.35, 0.93 + 0.07 * u, 1),
	});
}

function cornflowerHead(B, R, k, st) {
	const s = k.size * (0.85 + R() * 0.3), spent = st === 'spent';
	B.ellipsoid({
		rx: 0.0045 * s, ry: 0.0068 * s, y: 0.0062 * s, nu: B.n(10, 4), nv: B.n(7, 2),
		deform: (p, u, v) => { if (v > 0.85) { p[0] *= 0.85; p[2] *= 0.85; } },
		att: (u, v) => { const f = (v * 7 + (Math.floor(u * 12) % 2) * 0.5) % 1; return B.paint('leafGrey', spent ? 'seed' : 'blotch', spent ? 0.5 : (f > 0.7 ? 0.45 : 0), 0.85 + 0.15 * f, 0.3); },
	});
	if (st === 'bud') { B.ellipsoid({ rx: 0.0022 * s, ry: 0.0015 * s, y: 0.0128 * s, nu: 6, nv: 2, att: B.paint('blue', 'leafGrey', 0.4) }); return; }
	if (spent) { B.ellipsoid({ rx: 0.003 * s, ry: 0.003 * s, y: 0.014 * s, nu: 6, nv: 2, att: B.paint('cream', 'dry', 0.4) }); return; }
	const n = B.mid ? 5 : 7 + Math.floor(R() * 4);
	for (let i = 0; i < n; i++) {
		const az = i * TAU / n + (R() - 0.5) * 0.3, el = 0.35 + R() * 0.45;
		const d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
		B.part(R);
		B.at(B.frame([Math.cos(az) * 0.003 * s, 0.0118 * s, Math.sin(az) * 0.003 * s], d), () => B.lathe({
			nu: B.n(15, 4), nv: B.n(6, 1), prof: v => [(0.0007 + 0.0042 * v ** 2.2) * s, 0.012 * s * v],
			mod: (u, v) => [1 + 0.25 * v ** 4 * Math.cos(u * TAU * 5), 0.0028 * s * v ** 5 * Math.max(0, Math.cos(u * TAU * 5))],
			att: (u, v) => B.paint('violet', 'blue', 0.3 + 0.7 * v, 0.88 + 0.12 * v, 1),
		}));
	}
	if (B.mid) return;
	for (let i = 0; i < 12; i++) {
		const a = i * GOLD, r = 0.0026 * s * Math.sqrt((i + 0.5) / 12);
		B.at(B.frame([Math.cos(a) * r, 0.012 * s, Math.sin(a) * r], [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]), () => B.lathe({ nu: 4, nv: 1, prof: v => [0.0006 * s, 0.006 * s * v], att: (u, v) => B.paint('violet', 'anther', v * 0.7, 1, 0.6) }));
	}
}

function umbel(B, R, k, st, big = 1) {
	const s = k.size * big * (0.85 + R() * 0.3), bud = st === 'bud', spent = st === 'spent';
	const nr = B.mid ? 5 : 8 + Math.floor(R() * 5);
	for (let r = 0; r < nr; r++) {
		const az = r * TAU / nr + (R() - 0.5) * 0.4, ang = (bud ? 0.15 : 0.3) + R() * (bud ? 0.3 : 0.65);
		const d = [Math.sin(ang) * Math.cos(az), Math.cos(ang), Math.sin(ang) * Math.sin(az)];
		const L = (bud ? 0.013 : spent ? 0.05 : 0.035 + R() * 0.018) * s;
		const ray = B.path([0, 0, 0], d, L, B.n(3, 1), [0, 6, 0]);
		B.tube(ray, 0.0005 * s, 0.0004 * s, 3, B.paint('stem'));
		const e = tipOf(ray).p;
		if (B.mid) { B.at(B.frame(e, [0, 1, 0]), () => B.disc({ nu: 6, nv: 1, R: () => (bud ? 0.003 : 0.0075) * s, lift: v => 0.001 * s * (1 - v), att: B.paint(bud ? 'leafPale' : 'white', 'cream', 0.4, 1, 0.9) })); continue; }
		const nf = 10 + Math.floor(R() * 7);
		for (let f = 0; f < nf; f++) {
			const q = Math.sqrt((f + 0.5) / nf), a2 = f * GOLD, el2 = 0.15 + 1.0 * q;
			const d2 = [Math.sin(el2) * Math.cos(a2), Math.cos(el2), Math.sin(el2) * Math.sin(a2)], p = add(e, d2, 0.0045 * s);
			if (bud) { B.ellipsoid({ rx: 0.0008 * s, y: 0, nu: 4, nv: 2, att: B.paint('leafPale', 'cream', 0.5), deform: (pp) => { pp[0] += p[0]; pp[1] += p[1]; pp[2] += p[2]; } }); continue; }
			if (spent) {
				B.at(B.frame(p, d2), () => B.ellipsoid({ rx: 0.0007 * s, ry: 0.0035 * s, y: 0.0035 * s, nu: 4, nv: 2, att: B.paint('stem', 'seed', 0.5) }));
				continue;
			}
			B.part(R);
			const rr = 0.0013 * s * (1 + 0.6 * q);
			B.at(B.frame(p, add(d2, [0, 1.5, 0])), () => B.disc({ nu: 5, nv: 1, R: () => rr, lift: v => 0.0004 * s * v * v, att: B.paint('white', 'cream', R() * 0.6, 1, 0.9) }));
		}
	}
}

function cloverHead(B, R, k, st) {
	const s = k.size * (0.85 + R() * 0.3);
	if (st !== 'open' || B.mid) {
		const r = st === 'bud' ? 0.0065 : 0.0105;
		B.ellipsoid({ rx: r * s, ry: r * 1.1 * s, y: r * s, att: (u, v) => st === 'open' ? B.paint('pink', 'white', (1 - v) * 0.35, 0.85 + 0.15 * v, 0.6) : st === 'bud' ? B.paint('stem', 'pink', v * 0.6, 1, 0.4) : B.paint('seed', 'dry', 0.4, 0.9), deform: (p, u, v) => { const b = 1 + 0.08 * Math.sin(u * TAU * 9) * Math.sin(v * Math.PI * 7); p[0] *= b; p[2] *= b; } });
		return;
	}
	B.ellipsoid({ rx: 0.005 * s, ry: 0.0055 * s, y: 0.006 * s, nu: 8, nv: 4, att: B.paint('leafPale', 'pink', 0.4) });
	const nf = 80;
	for (let i = 0; i < nf; i++) {
		const d = fib(i, nf * 1.25); if (d[1] < -0.45) continue;
		const up = norm([d[0], d[1] + 0.6, d[2]]), p = [d[0] * 0.005 * s, 0.006 * s + d[1] * 0.0055 * s, d[2] * 0.005 * s];
		B.at(B.frame(p, up), () => B.lathe({ nu: 3, nv: 1, prof: v => [(0.0016 - 0.0007 * v) * s, 0.0072 * s * v], att: (u, v) => B.paint('white', 'pink', 0.3 + 0.7 * v * (0.6 + 0.4 * (d[1] + 1) / 2), 0.9, 0.7) }));
	}
}

function trifoliate(B, R, p, az, s) {
	for (let l = 0; l < 3; l++) {
		const a = az + l * TAU / 3 + (R() - 0.5) * 0.25;
		leafAt(B, R, p, a, {
			len: 0.024 * s, wid: 0.014 * s, elev: 0.12 + R() * 0.25, curl: -0.25, cup: 0.15, fold: 0.3, nu: 6, nv: 4,
			shape: u => Math.sin(Math.min(1, u) * Math.PI) ** 0.55,
			att: (u, v) => { const x = Math.abs(v * 2 - 1); return B.paint('leaf', 'leafPale', Math.abs(u - (0.35 + 0.3 * x)) < 0.09 ? 0.55 : 0, 0.85 + 0.15 * x, 0.45); },
		});
	}
}

function bell(B, R, s, inner) {   /* foxglove bell along local +Y, the lower lip on local +X */
	const prof = v => [(0.0035 + 0.0088 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5) ** 0.7 + 0.0035 * v ** 8) * s, 0.042 * s * v];
	const mod = (u, v) => [1 + 0.05 * v ** 3 * Math.cos(u * TAU), 0.0028 * s * v ** 4 * Math.max(0, Math.cos(u * TAU))];
	B.part(R);
	B.lathe({ nu: B.n(16, 5), nv: B.n(8, 1), prof, mod, att: (u, v) => B.paint('mauve', 'pink', smooth(0.7, 1, v) * 0.45, 0.85 + 0.25 * v, 0.8) });
	if (!inner) return;
	B.lathe({
		nu: 18, nv: 9, prof: v => { const [r, y] = prof(v); return [r * 0.88, y - 0.0012 * s]; }, mod,
		att: (u, v) => { const low = Math.max(0, Math.cos(u * TAU)), spot = low > 0.25 && v > 0.3 && v < 0.92 && hashf(Math.round(u * 18), Math.round(v * 9)) > 0.55; return spot ? B.paint('spot', 'spot', 0, 1, 0.6) : B.paint('mauve', 'white', low * 0.75 * v, 1, 0.7); },
	});
}

function trumpet(B, R, s, st) {   /* gentian */
	if (st !== 'open') {
		B.ellipsoid({ rx: 0.0052 * s, ry: 0.016 * s, y: 0.016 * s, att: (u, v) => st === 'bud' ? B.paint('gentian', 'leafPale', 0.25 + 0.3 * Math.abs(Math.sin(u * TAU * 2.5 + v * 5)), 1, 0.7) : B.paint('dry', 'seed', 0.4), deform: (p, u, v) => { if (v > 0.8) { p[0] *= 0.7; p[2] *= 0.7; } } });
		return;
	}
	B.part(R);
	B.lathe({
		nu: B.n(20, 5), nv: B.n(7, 2), prof: v => [(0.004 + 0.0085 * v ** 1.6) * s, 0.045 * s * v],
		mod: (u, v) => [1 + 0.35 * v ** 6 * Math.max(0, Math.cos(u * TAU * 5)), 0.007 * s * v ** 6 * Math.cos(u * TAU * 5)],
		att: (u, v) => B.paint('leafPale', 'gentian', smooth(0.12, 0.5, v), 0.8 + 0.2 * v, 0.8, 0, 0.4),
	});
}

/* the second forms of three flowers this engine draws, beside the first (../forms2.js maps them) */
/* the gentian's trumpet with its mouth: five pointed lobes turned out from a pleated tube, a green calyx round its foot */
function trumpet2(B, R, k, s, st) {
	const q = st === 'open' ? 1 : 0.72, cup = k.petalCup;
	whorl(B, R, 5, { len: 0.017 * s, wid: 0.0055 * s, r0: 0.0026 * s, elev: 1.32, curl: -0.25, cup: 0.4, nu: B.n(4, 1), nv: B.n(2, 1), shape: lance, att: B.paint('leaf', 'leafDark', 0.4, 1, 0.3) });
	if (st !== 'open') { trumpet(B, R, s, st); return; }
	B.part(R);
	B.lathe({ nu: B.n(20, 5), nv: B.n(8, 2), prof: (v) => [(0.0036 + 0.0088 * v ** 1.5) * s, 0.044 * s * v * q], mod: (u, v) => [1 + 0.07 * Math.cos(u * TAU * 10) * v, 0],
		att: (u, v) => B.paint(v < 0.4 ? 'leafPale' : 'gentian', 'gentian', smooth(0.05, 0.45, v), 0.72 + 0.28 * v, 0.8, 0, 0.35) });
	whorl(B, R, 5, { len: 0.0145 * s, wid: 0.0165 * s, r0: 0.0108 * s, y: 0.0425 * s, az0: 0.3, elev: 0.55 + 0.5 * (cup - 1), elevJ: 0.12, curl: -0.95, curlJ: 0.3, cup: 0.22, fold: 0.16, ruffle: 0.2 * k.petalRuffle, nu: B.n(7, 2), nv: B.n(6, 2), shape: (u) => (1 - u ** 2.2) ** 0.8 * (0.9 + 0.35 * u), att: (u, v) => B.paint('gentian', 'gentian', 0, 0.9 + 0.1 * u, 0.85, 0, 0.35) });
}
function roseBloom(B, R, k, st) {
	const s = k.size * (0.85 + R() * 0.3);
	B.ellipsoid({ rx: 0.005 * s, ry: 0.006 * s, y: -0.002 * s, nu: B.n(8, 4), nv: B.n(4, 2), att: B.paint('stem', 'leaf', 0.3, 1, 0.2, 0, 0.4) });
	whorl(B, R, 5, { len: 0.02 * s, wid: 0.005 * s, elev: st === 'bud' ? 1.1 : -0.5, curl: -0.4, cup: 0.3, nu: B.n(4, 1), nv: 1, att: B.paint('leaf', 'leafDark', 0.4, 1, 0.3) });
	if (st === 'spent' && R() < 0.6) { B.ellipsoid({ rx: 0.008 * s, ry: 0.011 * s, y: 0.008 * s, att: B.paint('hip', 'hip', 0, 1, 0.2, 0, 0.7) }); return; }
	if (st === 'bud') { B.ellipsoid({ rx: 0.0075 * s, ry: 0.016 * s, y: 0.012 * s, att: (u, v) => B.paint('rose', 'leaf', (1 - v) * 0.5, 0.8 + 0.2 * v, 0.8), deform: (p, u, v) => { if (v > 0.7) { const f = 1 - (v - 0.7) * 1.5; p[0] *= f; p[2] *= f; } } }); return; }
	const n = B.mid ? 8 : 32, fade = st === 'spent';
	for (let i = 0; i < n; i++) {
		const q = i / (n - 1), az = i * GOLD, r0 = (0.0015 + 0.009 * Math.sqrt(q)) * s, L = (0.014 + 0.028 * q) * s;
		B.part(R);
		B.at(B.orient([Math.cos(az) * r0, 0.002 * s * (1 - q), -Math.sin(az) * r0], az, (fade ? 0.9 : 1.38) - (fade ? 1.4 : 1.05) * q ** 0.8), () => B.blade({
			len: L, wid: L * 1.15, nu: B.n(6, 2), nv: B.n(5, 1), shape: roundTip,
			curl: (0.9 - 1.9 * q) * k.petalCup, cup: (0.95 - 0.45 * q) * k.petalCup, ruffle: 0.3 * k.petalRuffle, rf: 4,
			att: (u) => B.paint('rose', fade ? 'seed' : 'rose', fade ? 0.4 : 0, 0.7 + 0.3 * u, 1, 0, 0.15),
		}));
	}
}

function geraniumUmbel(B, R, k, st) {
	const s = k.size * (0.9 + R() * 0.2);
	if (st === 'bud') {
		for (let i = 0; i < 8; i++) { const d = fib(i, 16), p = [d[0] * 0.008 * s, -0.004 * s - Math.abs(d[1]) * 0.006 * s, d[2] * 0.008 * s]; B.ellipsoid({ rx: 0.0028 * s, ry: 0.005 * s, nu: 5, nv: 2, att: B.paint('stem', 'scarlet', 0.45, 1, 0.5), deform: (pp) => { pp[0] += p[0]; pp[1] += p[1]; pp[2] += p[2]; } }); }
		return;
	}
	const n = B.mid ? 5 : 18 + Math.floor(R() * 8), spent = st === 'spent';
	for (let f = 0; f < n; f++) {
		if (spent && R() < 0.5) continue;
		const q = (f + 0.5) / n, el = Math.acos(1 - q * 1.05), a = f * GOLD;
		const d = [Math.sin(el) * Math.cos(a), Math.cos(el), Math.sin(el) * Math.sin(a)], p = add([0, 0, 0], d, 0.02 * s);
		if (!B.mid) B.tube([{ p: [0, 0, 0], t: d }, { p, t: d }], 0.0006 * s, 0.0005 * s, 3, B.paint('stem'));
		B.at(B.frame(p, d), () => whorl(B, R, 5, {
			len: 0.0125 * s, wid: 0.0115 * s, elev: spent ? -0.6 : 0.22, curl: 0.2, cup: 0.2, nu: B.n(4, 1), nv: B.n(2, 1), shape: roundTip, ruffle: 0.2,
			att: (u) => B.paint('scarlet', spent ? 'seed' : 'scarlet', spent ? 0.55 : 0, 0.82 + 0.18 * u, 0.9),
		}));
	}
}

// ---------------------------------------------------------------- the members
export const SPECIES = {
	poppy: {
		name: 'Poppy', latin: 'Papaver rhoeas', kind: 'meadow', height: 0.55, scale: [0.8, 1.2], speckle: 'red',
		build(B, R, k, stage) {
			const H = (0.42 + R() * 0.25) * k.size; B.height = H;
			rosette(B, R, Math.round((3 + R() * 3) * k.leafiness), { len: [0.07 * k.size, 0.13 * k.size], wid: 0.032 * k.size, shape: lobed(5, 0.55), nu: 14, elev: 0.55, curl: -1.2 });
			for (let h = 0, n = heads(R, k, 1, 2); h < n; h++) {
				const st = pickStage(R, stage, k), az = R() * TAU;
				const pts = flowerStem(B, R, k, { base: [Math.cos(az) * 0.01, 0, Math.sin(az) * 0.01], az, lean: h ? 0.25 : 0.08, len: H * (st === 'bud' ? 0.72 + R() * 0.2 : 0.85 + R() * 0.25), hook: st === 'bud' ? 30 : 0 });
				stemTube(B, pts, 0.0019 * k.size, 0.0013 * k.size);
				if (!B.mid && R() < 0.7 * k.leafiness) leafAt(B, R, pointAt(pts, 0.2 + R() * 0.2).p, R() * TAU, { len: 0.05 * k.size, wid: 0.016 * k.size, shape: lobed(3, 0.5), nu: 10, elev: 0.7 });
				const t = tipOf(pts); B.at(B.frame(t.p, t.t), () => poppyHead(B, R, k, st));
			}
		},
	},
	buttercup: {
		name: 'Meadow buttercup', latin: 'Ranunculus acris', kind: 'meadow', height: 0.6, scale: [0.8, 1.2], speckle: 'yellow',
		build(B, R, k, stage) {
			const H = (0.45 + R() * 0.3) * k.size, s = k.size; B.height = H;
			for (let i = 0, nl = Math.round((3 + R() * 3) * k.leafiness * (B.mid ? 0.4 : 1)); i < nl; i++) {
				const az = i * GOLD + R(), pet = B.path([0, 0, 0], [Math.cos(az) * 0.7, 1, Math.sin(az) * 0.7], (0.06 + R() * 0.08) * s, B.n(4, 1), [Math.cos(az) * 3, -4, Math.sin(az) * 3]);
				B.tube(pet, 0.0009 * s, 0.0007 * s, 3, B.paint('stem'));
				const e = tipOf(pet).p;
				for (let l = B.mid ? 1 : 0; l < (B.mid ? 4 : 5); l++) leafAt(B, R, e, az + (l - 2) * 0.6, { len: (l === 2 ? 0.032 : l % 4 ? 0.028 : 0.02) * s, wid: 0.016 * s, shape: lobed(3, 0.45), nu: 9, elev: 0.1, curl: -0.4, cup: 0.15 });
			}
			const main = flowerStem(B, R, k, { lean: 0.08, len: H, segs: 10 });
			stemTube(B, main, 0.0018 * s, 0.0011 * s);
			const tips = [tipOf(main)];
			for (let j = 0, nb = heads(R, k, 1, 2.5); j < nb; j++) {
				const u = 0.45 + R() * 0.4, q = pointAt(main, u), a = R() * TAU;
				const br = B.path(q.p, add(q.t, [Math.cos(a) * 0.8, 0.15, Math.sin(a) * 0.8]), H * (1 - u) * (0.8 + R() * 0.6) + 0.04 * s, B.n(5, 2), [0, 3, 0]);
				B.tube(br, 0.0011 * s, 0.0009 * s, B.n(4, 3), B.paint('stem'));
				tips.push(tipOf(br));
				if (!B.mid) for (let l = -1; l <= 1; l++) leafAt(B, R, q.p, a + l * 0.5, { len: 0.022 * s, wid: 0.005 * s, nu: 5, nv: 2, elev: 0.5 });
			}
			for (const t of tips) B.at(B.frame(t.p, t.t), () => buttercupHead(B, R, k, pickStage(R, stage, k)));
		},
	},
	daisy: {
		name: 'Oxeye daisy', latin: 'Leucanthemum vulgare', kind: 'meadow', height: 0.55, scale: [0.8, 1.2], speckle: 'white',
		build(B, R, k, stage) {
			const H = (0.35 + R() * 0.3) * k.size, s = k.size; B.height = H;
			const spoon = u => (u < 0.4 ? 0.22 + u * 0.3 : Math.sin(Math.min(1, (u - 0.25) / 0.8) * Math.PI) ** 0.6) * (1 - 0.14 * Math.abs(Math.sin(u * Math.PI * 7)));
			rosette(B, R, Math.round((5 + R() * 3) * k.leafiness), { len: [0.05 * s, 0.08 * s], wid: 0.02 * s, shape: spoon, nu: 12, elev: 0.6, curl: -1.1 });
			for (let h = 0, n = heads(R, k, 1, 1.6); h < n; h++) {
				const pts = flowerStem(B, R, k, { lean: h ? 0.2 : 0.06, len: H * (0.8 + R() * 0.3) });
				stemTube(B, pts, 0.0016 * s, 0.0011 * s);
				if (!B.mid) for (let l = 0; l < 4 * k.leafiness; l++) leafAt(B, R, pointAt(pts, 0.12 + l * 0.14).p, l * 2.4 + R(), { len: (0.035 - l * 0.006) * s, wid: 0.006 * s, shape: lobed(6, 0.3), nu: 8, nv: 2, elev: 0.75 });
				const t = tipOf(pts); B.at(B.frame(t.p, t.t), () => daisyHead(B, R, k, pickStage(R, stage, k)));
			}
		},
	},
	cornflower: {
		name: 'Cornflower', latin: 'Centaurea cyanus', kind: 'meadow', height: 0.6, scale: [0.8, 1.2], speckle: 'blue',
		build(B, R, k, stage) {
			const H = (0.45 + R() * 0.3) * k.size, s = k.size; B.height = H;
			rosette(B, R, Math.round(3 * k.leafiness), { len: [0.06 * s, 0.09 * s], wid: 0.008 * s, shape: lobed(3, 0.4), nu: 8, nv: 2, elev: 0.8, curl: -0.8, role: 'leafGrey' });
			const main = flowerStem(B, R, k, { lean: 0.06, len: H, segs: 10 });
			stemTube(B, main, 0.0013 * s, 0.0008 * s, 'leafGrey', 'stem', 0.4);
			const tips = [tipOf(main)];
			for (let j = 0, nb = heads(R, k, 0.6, 2); j < nb; j++) {
				const u = 0.4 + R() * 0.4, q = pointAt(main, u), a = R() * TAU;
				const br = B.path(q.p, add(q.t, [Math.cos(a) * 0.45, 0.3, Math.sin(a) * 0.45]), H * (1 - u) * (0.9 + R() * 0.5), B.n(5, 2), [0, 2, 0]);
				B.tube(br, 0.0009 * s, 0.0007 * s, 3, B.paint('leafGrey', 'stem', 0.4));
				tips.push(tipOf(br));
			}
			if (!B.mid) for (let u = 0.08; u < 0.75; u += 0.09 / k.leafiness) leafAt(B, R, pointAt(main, u).p, u * 31, { len: (0.07 - u * 0.04) * s, wid: 0.004 * s, nu: 6, nv: 2, elev: 0.55, curl: -0.5, role: 'leafGrey' });
			for (const t of tips) B.at(B.frame(t.p, t.t), () => cornflowerHead(B, R, k, pickStage(R, stage, k)));
		},
	},
	cowParsley: {
		name: 'Cow parsley', latin: 'Anthriscus sylvestris', kind: 'meadow', height: 1.1, scale: [0.85, 1.15], speckle: 'cream', speckleMass: 0.14,
		build(B, R, k, stage) {
			const H = (0.8 + R() * 0.45) * k.size, s = k.size; B.height = H;
			const fern = (p, az, len, elev) => {
				const rach = B.path(p, [Math.cos(az), Math.tan(elev), Math.sin(az)], len, B.n(8, 2), [0, -2.5, 0]);
				B.tube(rach, 0.0016 * s, 0.0008 * s, 3, B.paint('stem'));
				const np = B.mid ? 2 : 7;
				for (let j = 0; j < np; j++) {
					const u = 0.3 + 0.65 * j / np, q = pointAt(rach, u), f = 1 - u * 0.55;
					for (const side of [-1, 1]) {
						const sd = norm([-q.t[2] * side, 0, q.t[0] * side]);
						B.part(R);
						B.at(B.aim(q.p, add(sd, q.t, 0.5), [0, 1, 0]), () => B.blade({ len: 0.075 * f * len / 0.3, wid: 0.034 * f * len / 0.3, nu: B.n(12, 2), nv: B.n(3, 1), shape: lobed(5, 0.6), curl: -0.4, cup: 0.1, fold: 0.2, ruffle: 0.3, att: leafPaint(B, 'leaf', 0.5) }));
					}
				}
			};
			for (let i = 0, n = Math.round((2 + R() * 2) * k.leafiness); i < n; i++) fern([0, 0.01, 0], i * GOLD + R(), (0.22 + R() * 0.12) * s, 0.5 + R() * 0.3);
			const main = flowerStem(B, R, k, { lean: 0.05, len: H, segs: 12 });
			B.tube(main, 0.0032 * s, 0.0016 * s, B.n(6, 3), B.paint('stem', 'leafDark', 0.25, 1, 0.1));
			const tips = [{ t: tipOf(main), big: 1 }];
			for (let j = 0, nb = heads(R, k, 0.6, 2); j < nb; j++) {
				const u = 0.55 + R() * 0.3, q = pointAt(main, u), a = R() * TAU;
				const br = B.path(q.p, add(q.t, [Math.cos(a) * 0.6, 0.2, Math.sin(a) * 0.6]), H * 0.3 * (0.7 + R() * 0.5), B.n(6, 2), [0, 3, 0]);
				B.tube(br, 0.0016 * s, 0.0012 * s, 4, B.paint('stem'));
				tips.push({ t: tipOf(br), big: 0.8 });
				if (!B.mid && R() < 0.7 * k.leafiness) fern(q.p, a + 1.5, 0.1 * s, 0.4);
			}
			for (const { t, big } of tips) B.at(B.frame(t.p, t.t), () => umbel(B, R, k, pickStage(R, stage, k), big));
		},
	},
	clover: {
		name: 'Red clover', latin: 'Trifolium pratense', kind: 'meadow', height: 0.28, scale: [0.8, 1.25], speckle: 'pink',
		build(B, R, k, stage) {
			const H = (0.16 + R() * 0.15) * k.size, s = k.size; B.height = H;
			for (let i = 0, n = Math.round((2 + R() * 3) * k.leafiness * (B.mid ? 0.4 : 1)); i < n; i++) {
				const az = i * GOLD + R(), pet = B.path([0, 0, 0], [Math.cos(az) * 0.5, 1, Math.sin(az) * 0.5], (0.06 + R() * 0.08) * s, B.n(3, 1), [Math.cos(az) * 2, 0, Math.sin(az) * 2]);
				B.tube(pet, 0.0008 * s, 0.0007 * s, 3, B.paint('stem'));
				trifoliate(B, R, tipOf(pet).p, R() * TAU, s);
			}
			for (let h = 0, n = heads(R, k, 1.5, 2.5); h < n; h++) {
				const az = R() * TAU, pts = flowerStem(B, R, k, { az, lean: 0.5, len: H * (0.8 + R() * 0.4), segs: 7 });
				stemTube(B, pts, 0.0013 * s, 0.001 * s);
				if (!B.mid) trifoliate(B, R, pointAt(pts, 0.45).p, R() * TAU, s * 0.9);
				const t = tipOf(pts);
				if (!B.mid) trifoliate(B, R, add(t.p, [0, -0.003 * s, 0]), R() * TAU, s * 0.6);
				B.at(B.frame(t.p, t.t), () => cloverHead(B, R, k, pickStage(R, stage, k)));
			}
		},
	},
	lavender: {
		name: 'Lavender', latin: 'Lavandula angustifolia', kind: 'meadow', height: 0.65, scale: [0.85, 1.15], speckle: 'violet', speckleMass: 0.75,
		build(B, R, k, stage) {
			const s = k.size, H = (0.55 + R() * 0.15) * s, Rb = 0.32 * s; B.height = H;
			if (B.mid) B.ellipsoid({ rx: Rb, ry: 0.2 * s, rz: Rb * 0.95, y: 0.06 * s, nu: 9, nv: 4, att: (u, v) => B.paint('leafGrey', 'violet', smooth(0.45, 0.75, v) * 0.9, 1.05, 0.3), deform: (p, u, v) => { if (v < 0.5) { p[1] = Math.max(p[1], 0); p[0] *= 0.6; p[2] *= 0.6; } } });
			else {
				for (let i = 0; i < 5; i++) { const a = i * 1.3; B.tube(B.path([0, 0, 0], [Math.cos(a), 1.2, Math.sin(a)], 0.1 * s, 2), 0.006 * s, 0.003 * s, 4, B.paint('wood')); }
				for (let i = 0, ns = Math.round(60 * k.leafiness); i < ns; i++) {
					const a = i * GOLD, tilt = 0.2 + 0.95 * Math.sqrt((i + 0.5) / ns), d = [Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a)];
					const sh = B.path([Math.cos(a) * 0.04 * s, 0.03 * s, Math.sin(a) * 0.04 * s], d, (0.16 + R() * 0.1) * s, 3, [0, 1.5, 0]);
					B.tube(sh, 0.0018 * s, 0.0012 * s, 3, B.paint('leafGrey', 'wood', 0.3));
					for (let l = 1; l <= 8; l++) {
						const q = pointAt(sh, l / 8.5), side = norm([-q.t[2], 0, q.t[0]]);
						for (const sg of [-1, 1]) { B.part(R); B.at(B.aim(q.p, add(q.t, side, 0.9 * sg), [0, 1, 0]), () => B.blade({ len: 0.04 * s, wid: 0.0045 * s, nu: 3, nv: 1, curl: -0.4, fold: 0.4, att: B.paint('leafGrey', 'leafPale', 0.1 + 0.25 * R(), 1, 0.45) })); }
					}
				}
			}
			for (let i = 0, nf = Math.round((B.mid ? 30 : 85) * k.heads); i < nf; i++) {
				const a = i * GOLD * 2.1 + R(), tilt = 0.08 + 0.5 * Math.sqrt((i + 0.5) / nf), d = [Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a)];
				const st = pickStage(R, stage, k), len = (0.42 + R() * 0.15) * s;
				const pts = B.path([Math.cos(a) * 0.05 * s, 0.05 * s, Math.sin(a) * 0.05 * s], d, len, B.n(4, 2), [Math.cos(a) * k.stemBend, 0, Math.sin(a) * k.stemBend]);
				B.tube(pts, 0.0011 * s, 0.0009 * s, 3, B.paint('leafGrey', 'stem', 0.5));
				const [c1, c2, t] = st === 'bud' ? ['leafGrey', 'violet', 0.55] : st === 'spent' ? ['violet', 'dry', 0.6] : ['violet', 'violet', 0];
				const L = 0.065 * s * (0.85 + R() * 0.3), tp = tipOf(pts);
				B.part(R);
				B.at(B.frame(tp.p, tp.t), () => B.lathe({
					nu: B.n(6, 3), nv: B.n(14, 2), prof: v => [(B.mid ? 0.011 : 0.0075) * s * Math.sin(Math.min(1, v * 1.05 + 0.08) * Math.PI) ** 0.45 * (1 - 0.25 * v), L * v],
					mod: (u, v) => [1 + (B.mid ? 0 : 0.4 * Math.max(0, Math.cos(v * TAU * 6.5)) * (1 - 0.6 * v)) + 0.12 * Math.sin(u * TAU * 3 + v * 9), 0],
					att: (u, v) => B.paint(c1, c2, t, 0.72 + 0.28 * (B.mid ? 0.5 : Math.max(0, Math.cos(v * TAU * 6.5))) - 0.15 * v, 0.6),
				}));
			}
		},
	},
	foxglove: {
		name: 'Foxglove', latin: 'Digitalis purpurea', kind: 'meadow', height: 1.3, scale: [0.85, 1.15], speckle: 'mauve',
		build(B, R, k, stage) {
			const H = (1.0 + R() * 0.5) * k.size, s = k.size; B.height = H;
			rosette(B, R, Math.round((5 + R() * 3) * k.leafiness), { len: [0.16 * s, 0.26 * s], wid: 0.07 * s, shape: ovate, nu: 10, nv: 6, elev: 0.55, curl: -1.0, ruffle: 0.6, wave: 0.3, thin: 0.4 });
			for (let h = 0, n = Math.max(1, Math.round((0.8 + R() * 0.6) * k.heads)); h < n; h++) {
				const main = flowerStem(B, R, k, { lean: h ? 0.15 : 0.03, len: H * (h ? 0.8 : 1), segs: 14 });
				B.tube(main, 0.005 * s, 0.0025 * s, B.n(6, 3), B.paint('stem', 'leafGrey', 0.3, 1, 0.1));
				if (!B.mid) for (let l = 0; l < 5 * k.leafiness; l++) leafAt(B, R, pointAt(main, 0.05 + l * 0.07).p, l * 2.4, { len: (0.12 - l * 0.018) * s, wid: 0.035 * s, shape: ovate, elev: 0.7, curl: -0.6, nu: 8, nv: 4 });
				const nb = B.mid ? 10 : Math.round(30 + R() * 12), side = R() * TAU, u0 = 0.42;
				for (let b = 0; b < nb; b++) {
					const q = b / (nb - 1), pt = pointAt(main, u0 + (1 - u0) * q);
					const st = stage !== 'mixed' ? stage : q < 0.08 + 0.2 * k.spentShare ? 'spent' : q < 0.62 + 0.2 * (0.25 - k.budShare) ? 'open' : 'bud';
					const az = side + (R() - 0.5) * 1.8 + q * 0.5, out = [Math.cos(az), 0, Math.sin(az)];
					if (st === 'open') {
						const dir = norm(add(add(out, [0, -1, 0], 0.9), pt.t, 0.05)), pos = add(pt.p, out, 0.009 * s);
						if (!B.mid) B.tube([{ p: pt.p, t: out }, { p: pos, t: out }], 0.0008 * s, 0.0007 * s, 3, B.paint('stem'));
						B.at(B.frame(pos, dir, [0, -1, 0]), () => bell(B, R, s * (0.92 + R() * 0.16), !B.mid));
					} else {
						const f = st === 'bud' ? 1 - (q - 0.6) * 1.6 : 1, dir = norm(add(out, [0, st === 'bud' ? 0.4 : 1.5, 0]));
						B.at(B.frame(add(pt.p, out, 0.004 * s), dir), () => B.ellipsoid({
							rx: 0.004 * s * f, ry: (st === 'bud' ? 0.009 : 0.007) * s * f, y: 0.008 * s * f, nu: B.n(6, 4), nv: B.n(4, 2),
							att: st === 'bud' ? B.paint('mauve', 'leafPale', Math.min(1, (q - 0.55) * 2), 0.9, 0.6) : B.paint('stem', 'dry', 0.4),
						}));
					}
				}
			}
		},
	},
	gentian: {
		name: 'Trumpet gentian', latin: 'Gentiana acaulis', kind: 'meadow', height: 0.09, scale: [0.8, 1.3], speckle: 'gentian',
		build(B, R, k, stage) {
			const s = k.size; B.height = 0.09 * s;
			rosette(B, R, Math.round((7 + R() * 4) * k.leafiness), { len: [0.025 * s, 0.035 * s], wid: 0.013 * s, shape: ovate, nu: 6, elev: 0.12, curl: -0.2, cup: 0.3, role: 'leafDark', gloss: 0.6 });
			for (let h = 0, n = heads(R, k, 1, 1.3); h < n; h++) {
				const az = R() * TAU, pts = flowerStem(B, R, k, { az, base: [Math.cos(az) * 0.008 * s, 0, Math.sin(az) * 0.008 * s], lean: 0.25, len: (0.015 + R() * 0.02) * s, segs: 3 });
				stemTube(B, pts, 0.0015 * s, 0.0013 * s);
				const t = tipOf(pts); B.at(B.frame(t.p, t.t), () => trumpet(B, R, s * (0.9 + R() * 0.2), pickStage(R, stage, k)));
			}
		},
	},
	gentian2: {   /* a cushion of leaves smaller than the flowers, several trumpets standing out of it */
		name: 'Trumpet gentian', latin: 'Gentiana acaulis', kind: 'meadow', height: 0.09, scale: [0.8, 1.3], speckle: 'gentian',
		build(B, R, k, stage) {
			const s = k.size; B.height = 0.075 * s;
			for (let c = 0, nc = B.mid ? 1 : 3; c < nc; c++) { const az = c * GOLD + R(), off = c ? 0.018 * s : 0; B.at(new B.T.Matrix4().setPosition(Math.cos(az) * off, 0, Math.sin(az) * off), () => rosette(B, R, Math.round((6 + R() * 3) * k.leafiness), { len: [0.016 * s, 0.026 * s], wid: 0.0095 * s, shape: ovate, nu: 5, nv: 2, elev: 0.42, curl: -0.35, cup: 0.3, role: c === 1 ? 'leaf' : 'leafDark', gloss: 0.6 })); }
			for (let h = 0, n = heads(R, k, 2.4, 2.2); h < n; h++) {
				const az = h * GOLD + R() * 0.6, off = h ? 0.014 * s * Math.sqrt(h) : 0, pts = flowerStem(B, R, k, { az, base: [Math.cos(az) * off, 0, Math.sin(az) * off], lean: 0.18 + 0.18 * Math.min(1, h * 0.4), len: (0.01 + R() * 0.012) * s, r0: 0, segs: 3 });
				stemTube(B, pts, 0.0015 * s, 0.0013 * s);
				const t = tipOf(pts); B.at(B.frame(t.p, t.t), () => trumpet2(B, R, k, s * (0.88 + R() * 0.24), h === 0 && stage === 'mixed' ? 'open' : pickStage(R, stage, k)));
			}
		},
	},
	grass: {
		name: 'Meadow grass', latin: 'mixed meadow grasses', kind: 'filler', height: 0.5, scale: [0.7, 1.3], speckle: null,
		build(B, R, k) {
			const s = k.size; B.height = 0.6 * s;
			// a loose tuft: most blades short and arching outward, a few tall; the floor between is the ground's job
			for (let i = 0, nb = B.mid ? 4 : 12 + Math.floor(R() * 8); i < nb; i++) {
				const az = R() * TAU, r = R() * 0.05 * s, dry = R() * R(), tall = R() < 0.25;
				B.part(R);
				B.at(B.orient([Math.cos(az) * r, 0, -Math.sin(az) * r], az, (tall ? 1.25 : 0.85) + R() * 0.3), () => B.blade({
					len: (tall ? 0.3 + R() * 0.25 : 0.1 + R() * 0.2) * s, wid: 0.0035 * s, nu: B.n(5, 2), nv: 1, shape: u => (1 - u) ** 0.7, curl: -(0.4 + R() * 1.2) * (0.5 + k.stemBend), cup: 0.4, fold: 0.3,
					att: (u) => B.paint(dry > 0.5 ? 'dry' : 'leaf', 'leafPale', 0.2 + 0.35 * u * (1 - dry), 0.8 + 0.35 * u, 0.7),
				}));
			}
			if (B.mid) return;
			for (let i = 0, ns = R() < 0.55 ? 1 + Math.floor(R() * 2) : 0; i < ns; i++) {
				const pts = flowerStem(B, R, k, { lean: 0.15, len: (0.4 + R() * 0.25) * s, segs: 5 });
				B.tube(pts, 0.0009 * s, 0.0007 * s, 3, B.paint('stem', 'dry', 0.5));
				const t = tipOf(pts);
				B.at(B.frame(t.p, t.t), () => B.lathe({ nu: 4, nv: 4, prof: v => [0.0028 * s * Math.sin(v * Math.PI) ** 0.6, 0.055 * s * v], mod: (u, v) => [1 + 0.25 * Math.sin(v * 30), 0], att: B.paint('dry', 'seed', 0.3, 1, 0.6) }));
			}
		},
	},
	rose: {
		name: 'Garden rose', latin: 'Rosa (shrub rose)', kind: 'garden', height: 1.0, scale: [0.9, 1.1], speckle: 'rose',
		build(B, R, k, stage) {
			const H = (0.85 + R() * 0.3) * k.size, s = k.size; B.height = H;
			const leaf = (p, dir) => {
				const pet = B.path(p, dir, 0.06 * s, 2, [0, -2, 0]);
				B.tube(pet, 0.0012 * s, 0.0008 * s, 3, B.paint('stem'));
				const pairs = [[0.35, 0.036], [0.7, 0.042]];
				for (const [u, L] of pairs) {
					const q = pointAt(pet, u), sd = norm([-q.t[2], 0, q.t[0]]);
					for (const sg of [-1, 1]) leafAt2(B, R, q.p, add(sd, q.t, 0.3 * sg), L * s, sg);
				}
				const e = tipOf(pet); leafAt2(B, R, e.p, e.t, 0.048 * s, 1);
			};
			const tips = [];
			for (let c = 0, nc = Math.round((8 + R() * 4) * Math.min(1.5, k.heads)); c < nc; c++) {
				const az = c * GOLD + R(), cane = B.path([Math.cos(az) * 0.03, 0, Math.sin(az) * 0.03], [Math.cos(az) * 0.35, 1, Math.sin(az) * 0.35], H * (0.7 + R() * 0.35), B.n(8, 3), [Math.cos(az) * 0.5 * k.stemBend, -0.2, Math.sin(az) * 0.5 * k.stemBend]);
				B.tube(cane, 0.006 * s, 0.003 * s, B.n(5, 3), B.paint('wood', 'stem', 0.55));
				tips.push(tipOf(cane));
				for (let l = 0; l < 3; l++) {
					const u = 0.35 + R() * 0.45, q = pointAt(cane, u), a = R() * TAU;
					const lat = B.path(q.p, add(q.t, [Math.cos(a) * 0.8, 0.3, Math.sin(a) * 0.8]), (0.15 + R() * 0.15) * s, B.n(4, 2), [0, 2, 0]);
					B.tube(lat, 0.003 * s, 0.002 * s, B.n(4, 3), B.paint('stem', 'wood', 0.3));
					tips.push(tipOf(lat));
					if (!B.mid) for (let m = 0.15; m < 0.95; m += 0.2) { const qq = pointAt(lat, m), a2 = R() * TAU; leaf(qq.p, add(qq.t, [Math.cos(a2), 0, Math.sin(a2)])); }
				}
				const step = B.mid ? 0.2 : 0.045 / k.leafiness;
				for (let u = 0.3; u < 0.97; u += step) { const q = pointAt(cane, u), a2 = u * 23 + c; if (B.mid) leafAt(B, R, q.p, a2, { len: 0.07 * s, wid: 0.05 * s, shape: ovate, role: 'leafDark', elev: 0.3 }); else leaf(q.p, add(q.t, [Math.cos(a2), 0, Math.sin(a2)])); }
			}
			for (const t of tips) B.at(B.frame(t.p, t.t), () => roseBloom(B, R, k, pickStage(R, stage, k)));
		},
	},
	geranium: {
		name: 'Geranium in a pot', latin: 'Pelargonium × hortorum', kind: 'garden', height: 0.45, scale: [0.95, 1.05], speckle: 'scarlet',
		build(B, R, k, stage) {
			const s = k.size, top = 0.172 * s; B.height = 0.45 * s; B.swayFn = (x, y) => Math.max(0, (y - top) / (0.3 * s)) ** 1.5 * 0.7;
			const pts = [[0.085, 0], [0.12, 0.16], [0.13, 0.163], [0.131, 0.19], [0.119, 0.19], [0.113, 0.175]];
			const prof = v => { const f = v * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i; return [lerp(pts[i][0], pts[i + 1][0], t) * s, lerp(pts[i][1], pts[i + 1][1], t) * s]; };
			B.lathe({ nu: B.n(28, 8), nv: B.n(10, 5), prof, att: (u, v) => B.paint('terracotta', 'soil', v > 0.85 ? 0.25 : 0, 0.88 + 0.12 * Math.sin(u * 40) * 0.3 + 0.1 * v) });
			B.disc({ nu: B.n(16, 6), nv: 1, R: () => 0.113 * s, lift: () => top, att: B.paint('soil') });
			for (let i = 0, n = Math.round((11 + R() * 6) * k.leafiness); i < n; i++) {
				const az = i * GOLD + R() * 0.4, out = [Math.cos(az), 0, Math.sin(az)];
				const pet = B.path([out[0] * 0.015 * s, top, out[2] * 0.015 * s], add(out, [0, 1.3, 0]), (0.07 + R() * 0.09) * s, B.n(4, 2), [out[0] * 4, -3, out[2] * 4]);
				B.tube(pet, 0.0018 * s, 0.0013 * s, 3, B.paint('stem'));
				const e = tipOf(pet).p, R0 = (0.035 + R() * 0.02) * s, ruf = R() * 6;
				B.part(R);
				B.at(B.aim(e, add(out, [0, 0.25, 0]), [0, 1, 0]), () => B.at(new B.T.Matrix4().makeTranslation(R0 * 0.7, 0, 0), () => B.disc({
					nu: B.n(20, 6), nv: B.n(4, 1), R: a => R0 * (1 + 0.07 * Math.cos(a * 9)) * (1 - 0.35 * Math.max(0, Math.cos(a - Math.PI)) ** 8),
					lift: (v, a) => R0 * (0.35 * v * v * k.petalCup + 0.05 * v * Math.sin(a * 7 + ruf)),
					att: (u, v) => B.paint('leaf', 'wood', Math.abs(v - 0.55) < 0.14 ? 0.55 : 0, 0.88 + 0.12 * v, 0.4),
				})));
			}
			for (let f = 0, nf = Math.max(1, Math.round((3 + R() * 3) * k.heads)); f < nf; f++) {
				const az = f * GOLD * 1.7 + R(), st = pickStage(R, stage, k);
				const stalk = B.path([0, top, 0], [Math.cos(az) * 0.35, 1, Math.sin(az) * 0.35], (0.2 + R() * 0.1) * s, B.n(6, 2), (u) => st === 'bud' && u > 0.75 ? [Math.cos(az) * 20, -25, Math.sin(az) * 20] : [0, 0.5, 0]);
				B.tube(stalk, 0.0022 * s, 0.0017 * s, B.n(4, 3), B.paint('stem'));
				const t = tipOf(stalk); B.at(B.frame(t.p, t.t), () => geraniumUmbel(B, R, k, st));
			}
		},
	},
	bougainvillea: {
		name: 'Bougainvillea on a wall', latin: 'Bougainvillea glabra', kind: 'garden', height: 2.3, scale: [0.95, 1.05], speckle: 'bract', wall: true,
		build(B, R, k, stage) {
			// the wall is the local XY plane, the plant grows on its +Z face
			const s = k.size, W = 1.2 * s, Hh = 2.3 * s; B.height = Hh;
			B.swayFn = (x, y, z) => Math.min(1, Math.max(0, (z - 0.04 * s) / (0.25 * s))) * 0.45 * Math.min(1, y / (0.6 * s));
			const flat = (pts, z0) => { pts.forEach((q, i) => { q.p[2] = (z0 + 0.04 * Math.sin(i * 0.9 + z0 * 30)) * s; }); return pts; };
			const trunk = flat(B.path([0, 0, 0.06], [0.08, 1, 0], 1.3 * s, B.n(10, 4), u => [Math.sin(u * 9) * 0.6, 0, 0]), 0.06);
			B.tube(trunk, 0.022 * s, 0.01 * s, B.n(6, 4), B.paint('wood'));
			const branches = [];
			for (let i = 0, nb = Math.round((B.mid ? 10 : 24) * k.heads); i < nb; i++) {
				const from = i < 3 ? trunk : branches.length && R() < 0.4 ? branches[Math.floor(R() * branches.length)] : trunk;
				const q = pointAt(from, 0.3 + R() * 0.7), th = R() < 0.6 ? (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.9 : lerp(0.3, Math.PI - 0.3, R()), side = Math.cos(th) > 0 ? 1 : -1;
				const len = (0.8 + R() * 0.9) * s, wig = R() * 10;
				const br = flat(B.path(q.p, [Math.cos(th), Math.sin(th), 0], len, B.n(12, 4), u => [0, -0.35 - 0.6 * u, 0].map((c, j) => j === 0 ? Math.sin(u * 7 + wig) * 1.4 * side : j === 1 ? c + Math.cos(u * 6 + wig) * 0.6 : 0)), 0.08 + R() * 0.08);
				const keep = br.filter(q2 => Math.abs(q2.p[0]) < W && q2.p[1] > 0.1 && q2.p[1] < Hh);
				if (keep.length < 3) continue;
				branches.push(keep);
				B.tube(keep, 0.008 * s, 0.003 * s, B.n(5, 3), B.paint('wood', 'stem', 0.4));
			}
			const leafStep = B.mid ? 0.2 : 0.05 / k.leafiness, bractStep = B.mid ? 0.12 : 0.03;
			for (const br of branches) {
				let acc = 0;
				for (let i = 1; i < br.length; i++) {
					const q = br[i], u = i / (br.length - 1); acc += Math.hypot(q.p[0] - br[i - 1].p[0], q.p[1] - br[i - 1].p[1]);
					const nLeaf = Math.floor(acc / leafStep);
					for (let l = 0; l < nLeaf; l++) {
						const sd = (l + i) % 2 ? 1 : -1, dir = norm([-q.t[1] * sd + q.t[0] * 0.4, q.t[0] * sd + q.t[1] * 0.4, 0.8]);
						B.part(R);
						B.at(B.aim(q.p, dir, [0, 0, 1]), () => B.blade({ len: 0.05 * s, wid: 0.028 * s, nu: B.n(5, 2), nv: B.n(3, 1), shape: ovate, curl: -0.5, cup: 0.2, fold: 0.25, att: leafPaint(B, 'leaf', 0.4, 0.5) }));
					}
					if (nLeaf) acc -= nLeaf * leafStep;
					if (u < 0.2 || R() > 0.8) continue;
					const nc = 3 + Math.floor(R() * 5), stg = pickStage(R, stage, k);
					for (let c = 0; c < nc; c++) {
						const pos = [q.p[0] + (R() - 0.5) * 0.14 * s, q.p[1] + (R() - 0.5) * 0.14 * s, q.p[2] + (0.03 + R() * 0.1) * s];
						const dir = norm([(R() - 0.5) * 0.9, (R() - 0.3) * 0.9, 1]);
						B.at(B.frame(pos, dir), () => {
							const open = stg === 'open', bud = stg === 'bud';
							whorl(B, R, 3, {
								len: (bud ? 0.018 : 0.034) * s, wid: (bud ? 0.014 : 0.03) * s, elev: bud ? 1.2 : 0.55 + 0.25 * R(), curl: bud ? 0.5 : 0.35, cup: 0.35, ruffle: 0.35 * k.petalRuffle,
								nu: B.n(4, 1), nv: B.n(3, 1), shape: u => Math.sin(Math.min(1, u * 1.05) * Math.PI) ** 0.7 * (1 - 0.2 * u),
								att: (u, v) => B.paint('bract', stg === 'spent' ? 'dry' : bud ? 'leafPale' : 'bract', stg === 'spent' ? 0.5 : bud ? 0.4 : 0, 0.8 + 0.2 * Math.abs(Math.cos(v * TAU * 1.5)), 1),
							});
							if (open && !B.mid) B.lathe({ nu: 3, nv: 1, prof: v => [0.0012 * s, 0.014 * s * v], att: B.paint('cream', 'white', 0.5, 1, 0.6) });
						});
					}
				}
			}
		},
	},
	pearlBloom: {
		name: 'Pearl bloom', latin: 'Onyro floret', kind: 'onyro', height: 0.4, scale: [0.8, 1.25], speckle: 'pastelA',
		build(B, R, k, stage) {
			const H = (0.3 + R() * 0.18) * k.size, s = k.size; B.height = H;
			const pts = flowerStem(B, R, k, { lean: 0.12, len: H, segs: 10 });
			B.tube(pts, 0.002 * s, 0.0014 * s, B.n(5, 3), B.paint('pastelC', 'pearl', 0.3, 1, 0.5, 0.05, 0.3, 0.3));
			for (let l = 0; l < 2 * k.leafiness; l++) leafAt(B, R, pointAt(pts, 0.15 + l * 0.15).p, l * 2.7 + R(), { len: 0.07 * s, wid: 0.025 * s, shape: ovate, elev: 0.6, curl: -0.8, att: (u) => B.paint('pastelC', 'pearl', u * 0.5, 1, 0.7, 0.05, 0.3, 0.5) });
			const st = pickStage(R, stage, k), t = tipOf(pts);
			B.at(B.frame(t.p, t.t), () => {
				if (st === 'bud') { B.ellipsoid({ rx: 0.01 * s, ry: 0.02 * s, y: 0.017 * s, att: (u, v) => B.paint('pastelA', 'pearl', v, 1, 1, 0.4, 0.3, 1), deform: (p, u, v) => { if (v > 0.6) { const f = 1 - (v - 0.6) * 1.4; p[0] *= f; p[2] *= f; } } }); return; }
				const spent = st === 'spent';
				B.ellipsoid({ rx: 0.007 * s, y: 0.006 * s, nu: B.n(8, 4), nv: B.n(5, 2), att: B.paint('glow', 'pearl', 0.2, 1, 0.5, spent ? 0.4 : 1, 0, 0.3) });
				for (let w = 0; w < 3; w++) {
					const n = 5 + w * 2;
					whorl(B, R, B.mid ? Math.min(n, 5) : n, {
						az0: w * GOLD, len: (0.05 - w * 0.012) * s, wid: (0.04 - w * 0.008) * s, r0: 0.004 * s, y: w * 0.0025 * s,
						elev: spent ? -0.5 : 0.22 + w * 0.4 + 0.2 * k.petalCup, curl: spent ? -0.3 : 0.7, cup: 0.5 * k.petalCup, ruffle: 0.25 * k.petalRuffle,
						nu: B.n(6, 2), nv: B.n(5, 1), shape: u => Math.sin(Math.min(1, u) * Math.PI) ** 0.55,
						att: (u) => B.paint(w === 0 ? 'pastelA' : 'pastelB', spent ? 'dry' : 'pearl', spent ? 0.4 : 0.3 + 0.5 * u, 1, 1, 0.12 + 0.3 * (1 - u) * (w / 2), 0.4, 1),
					});
				}
			});
		},
	},
	lumen: {
		name: 'Lumen', latin: 'Onyro floret', kind: 'onyro', height: 0.35, scale: [0.8, 1.25], speckle: 'glow',
		build(B, R, k, stage) {
			const H = (0.25 + R() * 0.2) * k.size, s = k.size; B.height = H;
			const pts = flowerStem(B, R, k, { lean: 0.1, len: H, segs: 8 });
			B.tube(pts, 0.0015 * s, 0.0011 * s, B.n(5, 3), B.paint('pastelC', 'pearl', 0.4, 1, 0.5, 0.05, 0.3, 0.4));
			if (k.leafiness > 0.3) leafAt(B, R, pointAt(pts, 0.2).p, R() * TAU, { len: 0.06 * s, wid: 0.016 * s, elev: 0.7, curl: -0.9, att: B.paint('pastelC', 'pearl', 0.3, 1, 0.7, 0.05, 0.3, 0.5) });
			const st = pickStage(R, stage, k), t = tipOf(pts), f = st === 'bud' ? 0.5 : 1, g = st === 'spent' ? 0.25 : 1;
			B.at(B.frame(t.p, t.t), () => {
				B.ellipsoid({ rx: 0.004 * s, y: 0.004 * s, nu: B.n(8, 4), nv: B.n(5, 2), att: B.paint('pastelB', 'glow', 0.5, 1, 0.6, 0.8 * g, 0, 0.5) });
				if (B.mid) { B.ellipsoid({ rx: 0.03 * s * f, y: 0.03 * s * f, nu: 7, nv: 4, att: B.paint('pastelB', 'glow', 0.4, 1, 1, 0.6 * g, 0, 0.7) }); return; }
				for (let i = 0, n = 56; i < n; i++) {
					const d = fib(i, n); if (d[1] < -0.6) continue;
					const c = [d[0] * 0.004 * s, 0.004 * s + d[1] * 0.004 * s, d[2] * 0.004 * s], L = 0.028 * s * f * (0.9 + R() * 0.2), e = add(c, d, L);
					B.tube([{ p: c, t: d }, { p: e, t: d }], 0.00035 * s, 0.0003 * s, 3, B.paint('pearl', 'pastelB', 0.3, 1, 0.8, 0.2 * g, 0, 0.6));
					B.part(R);
					B.ellipsoid({ rx: 0.0022 * s * f, nu: 8, nv: 5, att: B.paint('glow', 'pastelB', 0.3, 1, 0.5, g, 0, 0.5), deform: (p) => { p[0] += e[0]; p[1] += e[1]; p[2] += e[2]; } });
				}
			});
		},
	},
	pearlBloom2: {   /* the same flower on an arching stem that forks once: a second bloom or a bud beside the first, both turned to be seen */
		name: 'Pearl bloom', latin: 'Onyro floret', kind: 'onyro', height: 0.4, scale: [0.8, 1.25], speckle: 'pastelA',
		build(B, R, k, stage) {
			const s = k.size, H = (0.3 + R() * 0.18) * s, az = R() * TAU; B.height = H;
			const main = B.path([0, 0, 0], [Math.cos(az) * 0.1, 1, Math.sin(az) * 0.1], H * 1.08, B.n(11, 3), (u) => { const b = (1.2 + 1.6 * k.stemBend) * (u > 0.45 ? 1.6 : 0.3) / Math.max(0.2, k.size); return [Math.cos(az) * b, 0, Math.sin(az) * b]; });
			B.tube(main, 0.0021 * s, 0.0012 * s, B.n(5, 3), B.paint('pastelC', 'pearl', 0.3, 1, 0.5, 0.05, 0.3, 0.3));
			for (let l = 0; l < 3 * k.leafiness; l++) leafAt(B, R, pointAt(main, 0.1 + l * 0.14).p, az + l * 2.4 + R(), { len: (0.075 - 0.012 * l) * s, wid: 0.024 * s, shape: ovate, elev: 0.7, curl: -1.0, att: (u) => B.paint('pastelC', 'pearl', u * 0.5, 1, 0.7, 0.05, 0.3, 0.5) });
			const tips = [[main, 1, null]];
			for (let h = 1, n = heads(R, k, 1.6, 1.2); h < n; h++) { const q = pointAt(main, 0.5 + 0.12 * h), a = az + (h % 2 ? 1 : -1) * (1.2 + R()), br = B.path(q.p, [Math.cos(a) * 0.75, 0.8, Math.sin(a) * 0.75], H * (0.34 - 0.06 * h), B.n(6, 2), [0, 1.5 / s, 0]); B.tube(br, 0.0013 * s, 0.0009 * s, B.n(5, 3), B.paint('pastelC', 'pearl', 0.35, 1, 0.5, 0.05, 0.3, 0.3)); tips.push([br, 0.72, h === 1 && R() < 0.6 ? 'bud' : null]); }
			for (const [pts, f, set] of tips) { const t = tipOf(pts); B.at(B.frame(t.p, t.t), () => pearlHead(B, R, k, s * f, set ?? (pts === main && stage === 'mixed' ? 'open' : pickStage(R, stage, k)))); }
		},
	},
	lumen2: {   /* three lanterns at three heights on fine arching stems from one root */
		name: 'Lumen', latin: 'Onyro floret', kind: 'onyro', height: 0.35, scale: [0.8, 1.25], speckle: 'glow',
		build(B, R, k, stage) {
			const s = k.size, H = (0.27 + R() * 0.17) * s, n = heads(R, k, 2.2, 1.4), a0 = R() * TAU; B.height = H;
			for (let l = 0; l < Math.round(3 * k.leafiness); l++) leafAt(B, R, [0, 0.003 * s, 0], a0 + l * 2.3 + R() * 0.5, { len: (0.075 + 0.03 * R()) * s, wid: 0.014 * s, elev: 1.0, curl: -1.3, att: B.paint('pastelC', 'pearl', 0.3, 1, 0.7, 0.05, 0.3, 0.5) });
			for (let h = 0; h < n; h++) { const az = a0 + h * GOLD, Hs = H * (h ? 0.55 + 0.38 * R() : 1.02), pts = B.path([Math.cos(az) * 0.003 * s, 0, Math.sin(az) * 0.003 * s], [Math.cos(az) * 0.22, 1, Math.sin(az) * 0.22], Hs, B.n(9, 3), (u) => { const b = (0.6 + 1.5 * k.stemBend) * (u > 0.5 ? 2.2 : 0.4) / Math.max(0.2, k.size); return [Math.cos(az) * b, 0, Math.sin(az) * b]; });
				B.tube(pts, 0.0015 * s, 0.0008 * s, B.n(4, 3), B.paint('pastelC', 'pearl', 0.4, 1, 0.5, 0.05, 0.3, 0.4));
				const t = tipOf(pts), st = pickStage(R, stage, k); B.at(B.frame(t.p, t.t), () => lanternHead(B, R, s * (h ? 0.66 + 0.2 * R() : 1), st)); }
		},
	},
	veil: {
		name: 'Veil bell', latin: 'Onyro floret', kind: 'onyro', height: 0.5, scale: [0.8, 1.2], speckle: 'pastelA',
		build(B, R, k, stage) {
			const H = (0.4 + R() * 0.2) * k.size, s = k.size; B.height = H;
			for (let l = 0; l < 2 * k.leafiness; l++) leafAt(B, R, [0, 0.003, 0], l * 2.9 + R(), { len: (0.18 + R() * 0.1) * s, wid: 0.012 * s, elev: 1.1, curl: -1.2, nu: 8, nv: 2, att: (u) => B.paint('pastelC', 'pearl', u * 0.4, 1, 0.7, 0.05, 0.3, 0.5) });
			const az = R() * TAU;
			const pts = B.path([0, 0, 0], [Math.cos(az) * 0.1, 1, Math.sin(az) * 0.1], H, B.n(10, 3), u => u > 0.7 ? [Math.cos(az) * 9, -7, Math.sin(az) * 9] : [Math.cos(az) * k.stemBend, 0, Math.sin(az) * k.stemBend]);
			B.tube(pts, 0.0017 * s, 0.0012 * s, B.n(5, 3), B.paint('pastelC', 'pearl', 0.3, 1, 0.5, 0.05, 0.3, 0.4));
			const st = pickStage(R, stage, k), t = tipOf(pts);
			B.at(B.frame(t.p, t.t), () => {
				if (st === 'bud') { B.ellipsoid({ rx: 0.008 * s, ry: 0.016 * s, y: 0.016 * s, att: (u, v) => B.paint('pearl', 'pastelA', v, 1, 1, 0.3, 0.3, 1) }); return; }
				const flare = st === 'spent' ? -1.1 : -0.55;
				for (let w = 0; w < 2; w++) whorl(B, R, 3, {
					az0: w * Math.PI / 3, len: (0.048 - w * 0.008) * s, wid: 0.022 * s, r0: 0.002 * s, elev: 1.25 - w * 0.12, curl: flare, cup: 0.45 * k.petalCup, ruffle: 0.2 * k.petalRuffle,
					nu: B.n(7, 2), nv: B.n(4, 1), shape: u => Math.sin(Math.min(1, u * 1.05) * Math.PI) ** 0.6,
					att: (u) => B.paint(w ? 'pastelB' : 'pastelA', 'pearl', u, 1, 1, 0.15, 0.3, 1),
				});
				if (B.mid) return;
				for (let i = 0; i < 3; i++) {
					const a = i * TAU / 3, d = norm([Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2]), e = add([0, 0, 0], d, 0.03 * s);
					B.tube([{ p: [0, 0, 0], t: d }, { p: e, t: d }], 0.0004 * s, 0.0003 * s, 3, B.paint('pearl', 'glow', 0.5, 1, 0.8, 0.3));
					B.ellipsoid({ rx: 0.002 * s, nu: 5, nv: 3, att: B.paint('glow', 'glow', 0, 1, 0.5, 1), deform: (p) => { p[0] += e[0]; p[1] += e[1]; p[2] += e[2]; } });
				}
			});
		},
	},
};

// a rose leaflet along `dir` (serrated, glossy)
function leafAt2(B, R, p, dir, len, sg) {
	B.part(R);
	B.at(B.aim(p, dir, [0, 1, 0]), () => B.blade({
		len, wid: len * 0.62, nu: B.n(6, 2), nv: B.n(4, 1), shape: u => ovate(u) * (1 - 0.12 * Math.abs(Math.sin(u * Math.PI * 9))),
		curl: -0.35, cup: 0.25, fold: 0.25 * sg, att: leafPaint(B, 'leaf', 0.4, 0.55),
	}));
}
