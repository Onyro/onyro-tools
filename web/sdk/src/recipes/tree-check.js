// tree-check.js: DOES EVERY SLIDER OF THE TREE RECIPE CHANGE THE TREE? One knob at a time, set to its min and to its max over a base preset (the stringy tree's own params), the tree built the way the playground builds it (tree class proxy, 8 m, seed 3), and measured: measureCpu(params) -> { tris, verts, strands, box, mean, albedo, emissive, motion } in Node: the strands the recipe builds and a CPU copy of the sweep (core.js makeSweep: tube, bundle, card, blade) sweepCpu(base) -> rows [{ k, lo, hi, tris, size, shift, albedo, emissive, motion, verdict }] the Node table install({ envOf }) -> window.__stringyTest.run({ base }) the same, page side, on the GPU build: each knob's tree built by createField, grown, stepped, its particle state read back from the GPU (?stringytest=1) A slider "works" when min to max moves the shape (box size or mean position over 2% of the tree's height), the triangles (over 3%), the albedo or the glow (over 0.02), or the motion knobs (windK, stiff).
import tree from './tree.js';
import { proxyForStamp } from './brush.js';
import { mulberry, hashSeed } from './util.js';

const TAU = Math.PI * 2;
export const BASE = { preset: 'stringy', depth: 5, angle: 30, decay: 0.62, jitter: 0.25, bend: 0.1, crown: 1.5, thickness: 0.042, thicknessRel: 0, rootFlare: 0, foliage: 'cards', radDecay: 0.55, sway: 1, stiffness: 0.1, fibres: 10, fibreTwist: 1.4, tufts: 3,
  dangle: 0.35, dangleLen: 0.3, dangleGlue: 0.4, dangleSag: 0.3, dangleRibbon: 0, leaves: 1, leafSize: 0.07, colorBase: '#1b1424', colorMid: '#3b2c4c', colorTip: '#a58ad0', leafColor: '#2c9f86', glow: 1.2, glowColor: '#c8fff0', rim: 0.5 };
export const SEED = 3, HEIGHT = 8;
export const validate = (P) => { const out = {}; for (const [k, d] of Object.entries(tree.schema)) { let v = P[k] ?? d.default; if (d.type === 'number' || d.type === 'integer') { v = Math.min(d.max ?? Infinity, Math.max(d.min ?? -Infinity, +v)); if (d.type === 'integer') v = Math.round(v); } out[k] = v; } return out; };
export const proxyOf = () => proxyForStamp('tree', 'play', 0, 0, 0, HEIGHT, 0);
const hex = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) / 255);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the knobs a slider shows: every number and integer, and the colours (black to white) */
export const knobs = () => Object.entries(tree.schema).filter(([, d]) => d.type === 'number' || d.type === 'integer' || d.type === 'color').map(([k, d]) => ({ k, type: d.type, lo: d.type === 'color' ? '#000000' : d.min, hi: d.type === 'color' ? '#ffffff' : d.max }));

/** the strands and the sweep styles, as the field builds them (index.js createField: one proxy, the tier's q = 1) */
export function buildCpu(params, seed = SEED) {
  const P = validate(params), proxy = proxyOf(), S = tree.meta.S, b = tree.build({ proxy, params: P, rng: mulberry(hashSeed('play', seed)), S, q: 1, index: 0, budget: 160000 });
  return { P, S, strands: b.strands, styles: tree.styles(P, S) };
}
/** the sweep on the CPU: the same frame, radius, bundle, card and blade maths as core.js makeSweep, at rest (grown, no wind) */
export function measureCpu(params, seed = SEED, o = {}) {
  const { P, S, strands, styles } = buildCpu(params, seed);
  let tris = 0, verts = 0; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], sum = [0, 0, 0], alb = [0, 0, 0], emi = [0, 0, 0]; let n = 0, na = 0, gr = 0, ng = 0; const vx = [], vc = o.mesh ? [] : null, quads = o.mesh ? [] : null; let cur = [0, 0, 0]; const parts = {};
  const add = (p) => { vx.push(p[0], p[1], p[2]); vc?.push(cur[0], cur[1], cur[2]); for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], p[c]); mx[c] = Math.max(mx[c], p[c]); sum[c] += p[c]; } n++; };
  for (const st of styles) {
    const sel = strands.filter((s) => !st.select || st.select(s)); if (!sel.length) continue; const v0 = vx.length;
    const kind = st.kind, rings = st.rings ?? (kind === 'blade' ? S + 1 : Math.max(S * 2, 8)), cols = kind === 'tube' ? (st.sides ?? 6) : (st.cols ?? 2), nu = kind === 'tube' ? cols + 1 : kind === 'card' ? 2 : cols, nr = kind === 'card' ? 1 : rings;
    const rep = Math.max(1, st.bundle?.count ?? st.repeat ?? 1); tris += nr * (nu - 1) * 2 * sel.length * rep; verts += (nr + 1) * nu * sel.length * rep;
    const R = { r0: 0.02, tip: 0, taper: 0.6, swell: 0, swellEnd: 0.5, bulb: 0, ...(st.radius ?? {}) }, C = { a: '#335533', b: '#558844', c: '#aacc66', vary: 0.25, fade: 0.5, ...(st.color ?? {}) }, G = { color: '#ffffff', start: 0.8, strength: 0, ...(st.glow ?? {}) }, RM = { color: '#ffffff', strength: 0, power: 3, ...(st.rim ?? {}) };
    const ca = hex(C.a), cb = hex(C.b), cc = hex(C.c), gc = hex(G.color), rc = hex(RM.color), fresAvg = 1 / (RM.power + 1);
    const radiusAt = (t) => R.r0 * (R.tip + (1 - R.tip) * Math.pow(1 - t, R.taper)) * (1 + R.swell * Math.sin(Math.min(1, Math.max(0, t / R.swellEnd)) * Math.PI)) + R.bulb * smooth(0.82, 0.96, t) * (1 - smooth(0.97, 1, t));
    for (const s of sel) {
      const b0 = vx.length / 3;
      const pt = (v) => { const x = v * S, i = Math.min(Math.floor(x), S - 1), f = x - i; return [0, 1, 2].map((c) => s.root[c] + s.rest[i * 4 + c] * (1 - f) + s.rest[(i + 1) * 4 + c] * f); };
      const stations = kind === 'card' ? [1] : Array.from({ length: rings + 1 }, (_, r) => r / rings);
      for (const v of stations) {
        const P0 = pt(v), P1 = pt(Math.min(1, v + 0.02)), Pm = pt(Math.max(0, v - 0.02)), T0 = [P1[0] - Pm[0], P1[1] - Pm[1] + 1e-4, P1[2] - Pm[2]], tl = Math.hypot(...T0) || 1, T = T0.map((x) => x / tl);
        const side = [Math.cos(s.sideAng ?? 0), 0, Math.sin(s.sideAng ?? 0)], dt = side[0] * T[0] + side[2] * T[2]; let W = [side[0] - T[0] * dt + 1e-4, -T[1] * dt, side[2] - T[2] * dt + 1e-4]; const wl = Math.hypot(...W); W = W.map((x) => x / wl);
        if (kind === 'tube') { gr += radiusAt(v) * (s.rscale ?? 1); ng++; }
        const N = [T[1] * W[2] - T[2] * W[1], T[2] * W[0] - T[0] * W[2], T[0] * W[1] - T[1] * W[0]], rnd = s.rand ?? 0, r = radiusAt(v) * (s.rscale ?? 1);
        const t = v, base = ca.map((x, c) => x + (cb[c] - x) * smooth(0, 0.55, t)), body = base.map((x, c) => x + (cc[c] - x) * smooth(0.4, 1, t)), shade = (1 + (rnd - 0.5) * C.vary * 2) * ((1 - C.fade) + C.fade * smooth(0, 0.45, t));
        const g = G.strength * (kind === 'card' ? 1 : smooth(G.start, 1, t)); for (let c = 0; c < 3; c++) { alb[c] += body[c] * shade * rep; emi[c] += (gc[c] * g + rc[c] * RM.strength * fresAvg) * rep; } na += rep; cur = body.map((x, c) => x * shade + gc[c] * g);
        for (let k = 0; k < rep; k++) for (let a = 0; a < nu; a++) {
          let p;
          if (kind === 'tube') { const ang0 = a / cols * TAU, d = [0, 1, 2].map((c) => W[c] * Math.cos(ang0) + N[c] * Math.sin(ang0));
            if (st.bundle) { const K = st.bundle.count, sK = Math.sin(Math.PI / K) * (st.bundle.cover ?? 1), rho = r / (1 + sK), rf = rho * sK, ang = k / K * TAU + (st.bundle.twist ?? 1) * v * TAU + rnd * TAU; p = [0, 1, 2].map((c) => P0[c] + W[c] * Math.cos(ang) * rho + N[c] * Math.sin(ang) * rho + d[c] * rf); }
            else p = [0, 1, 2].map((c) => P0[c] + d[c] * r); }
          else if (kind === 'card') { const sz = (st.cardSize ?? 0.08) * (0.7 + rnd * 0.6), th = k * TAU / rep, Wc = [0, 1, 2].map((c) => W[c] * Math.cos(th) + N[c] * Math.sin(th)), uu = a ? 1 : -1; for (const tt of [0, 1]) add([0, 1, 2].map((c) => P0[c] + Wc[c] * uu * sz + T[c] * tt * sz * 1.6)); continue; }
          else { const uu = -1 + 2 * a / Math.max(nu - 1, 1); p = [0, 1, 2].map((c) => P0[c] + W[c] * uu * r); }
          add(p);
        }
      }
      if (quads) { if (kind === 'card') { for (let k = 0; k < rep; k++) { const q = b0 + k * 4; quads.push([q, q + 1, q + 2, q + 3]); } } else { const sd = rep * nu; for (let r = 0; r < stations.length - 1; r++) for (let k = 0; k < rep; k++) for (let a = 0; a < nu - 1; a++) { const i = b0 + r * sd + k * nu + a; quads.push([i, i + sd, i + 1, i + sd + 1]); } } }
    }
    parts[st.id] = [v0, vx.length];
  }
  const br = strands.filter((s) => s.group === 'branch'), avg = (f) => (br.length ? br.reduce((a, s) => a + f(s), 0) / br.length : 0);
  return { tris, verts, parts, sig: sigOf(styles, strands), vx: Float32Array.from(vx), ...(o.mesh ? { vc: Float32Array.from(vc), quads } : {}), girth: ng ? gr / ng : 0, strands: strands.length, box: { min: mn, max: mx, size: mx.map((x, c) => x - mn[c]) }, mean: sum.map((x) => x / Math.max(n, 1)), albedo: alb.map((x) => x / Math.max(na, 1)), emissive: emi.map((x) => x / Math.max(na, 1)), motion: { windK: avg((s) => s.windK ?? 0), stiff: avg((s) => s.stiff ?? 0) } };
}
/** what the sweeps draw that the strands' points do not show (the GPU check reads back only the points): the radii, the fibre twist, the card size, the strands' radius scale */
export const sigOf = (styles, strands) => { const br = strands.filter((s) => s.group === 'branch'); return { r0: styles.reduce((a, st) => a + (st.radius?.r0 ?? 0), 0), twist: styles.reduce((a, st) => a + (st.bundle?.twist ?? 0) + (st.twist ?? 0), 0), card: styles.reduce((a, st) => a + (st.cardSize ?? 0) * (st.repeat ?? 1), 0), rs: br.length ? br.reduce((a, x) => a + (x.rscale ?? 1), 0) / br.length : 0 }; };
const sigK = (a, b) => { if (!a || !b) return 0; let k = 0; for (const key of Object.keys(a)) k = Math.max(k, Math.abs(a[key] - b[key]) / Math.max(Math.abs(a[key]), Math.abs(b[key]), 1e-6)); return k; };
/** the largest ratio of one part's vertex count, min against max (tufts double the leaf cards: a small share of the whole tree, all of the crown's leaves) */
const partCount = (a, b) => { let best = 1; for (const id of new Set([...Object.keys(a.parts ?? {}), ...Object.keys(b.parts ?? {})])) { const x = a.parts?.[id], y = b.parts?.[id], n = x ? x[1] - x[0] : 0, m = y ? y[1] - y[0] : 0; if (n + m > 0) best = Math.max(best, Math.max(n, m) / Math.max(1, Math.min(n, m))); } return best; };
const partMove = (a, b) => { let best = null; for (const [id, [s0, s1]] of Object.entries(a.parts ?? {})) { const q = b.parts?.[id]; if (!q || q[1] - q[0] !== s1 - s0 || s1 === s0) continue; const m = meanMove(a.vx.subarray(s0, s1), b.vx.subarray(q[0], q[1])) * 100; if (best == null || m > best) best = m; } return best == null ? null : +best.toFixed(2); };
const meanMove = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 3) s += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]); return s / (a.length / 3); };
/** min against max of one measure: what changed, and the verdict */
export function compare(a, b, H = HEIGHT) {
  const dv = (x, y) => Math.hypot(...x.map((v, i) => v - y[i])), rel = (x, y) => Math.abs(x - y) / Math.max(1, Math.max(x, y));
  const r = { tris: [a.tris, b.tris], trisPct: +(100 * rel(a.tris, b.tris)).toFixed(1), size: +(dv(a.box.size, b.box.size) / H * 100).toFixed(2), shift: +(dv(a.mean, b.mean) / H * 100).toFixed(2), albedo: +dv(a.albedo, b.albedo).toFixed(3), emissive: +dv(a.emissive, b.emissive).toFixed(3),
    move: partMove(a, b), girth: [+(a.girth * 100).toFixed(2), +(b.girth * 100).toFixed(2)],
    motion: +(Math.abs(a.motion.windK - b.motion.windK) + Math.abs(a.motion.stiff - b.motion.stiff) * 10).toFixed(3) };
  const pk = partCount(a, b), gk = Math.max(a.girth, b.girth) / Math.max(1e-6, Math.min(a.girth, b.girth));
  let geo = r.size >= 2 || r.shift >= 2 || r.trisPct >= 3 || (r.move ?? 0) >= 2 || gk >= 1.3 || pk >= 1.25; const col = r.albedo >= 0.02 || r.emissive >= 0.02, mot = r.motion >= 0.05;
  const sk = sigK(a.sig, b.sig); r.style = +(sk * 100).toFixed(1); if (!geo && sk >= 0.05 && r.move == null) geo = true;
  const close = !geo && (r.move ?? 0) > 0 && (r.move ?? 0) >= 1.5 * Math.max(a.girth, b.girth) * 100;   /* a fine part (the twist of a 5 cm trunk's fibres) moved by more than its own thickness: seen up close, not from across the stage */
  r.verdict = geo || col || mot ? 'works' : close ? 'close up' : r.size >= 0.3 || r.shift >= 0.3 || (r.move ?? 0) >= 0.3 || gk > 1.05 || r.trisPct > 0 || r.albedo > 0.004 || r.emissive > 0.004 ? 'barely' : 'DEAD';
  r.what = [geo && 'shape', col && 'colour', mot && 'motion'].filter(Boolean).join('+') || '-';
  return r;
}
/** the Node table: every slider, min against max */
export function sweepCpu(base = BASE, seed = SEED) { return knobs().map(({ k, lo, hi }) => ({ k, lo, hi, ...compare(measureCpu({ ...base, [k]: lo }, seed), measureCpu({ ...base, [k]: hi }, seed)) })); }

// ---------------------------------------------------------------- page side: the same on the GPU build (?stringytest=1)
/** one tree built by createField, grown at once, stepped a few frames, its particle state read back: box, mean, the sweeps' triangles and colours */
async function measureGpu(env, I, params, seed) {
  const proxy = { ...proxyOf(), pos: [400, HEIGHT / 2, 400] }, field = I.createField(env, 'tree', [proxy], { params, seed, tier: 'desktop' }); if (field.ready) await field.ready;
  const cam = new env.THREE.PerspectiveCamera(40, 1, 0.1, 200); cam.position.set(400, HEIGHT * 0.5, 400 + HEIGHT * 2); cam.lookAt(400, HEIGHT * 0.5, 400); cam.updateMatrixWorld();   /* near, so every level of detail is full */
  field.grow(true, 0.01, -99); for (let i = 0; i < 30; i++) { field.update?.(cam, i / 60); field.step(1 / 60); }
  const pool = field.pool, buf = await env.renderer.getArrayBufferAsync(pool.bufs.stateA), st = new Float32Array(buf), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], sum = [0, 0, 0]; let n = 0;
  for (let i = 0; i < pool.P; i++) { const o = i * 8; if (!Number.isFinite(st[o])) continue; for (let c = 0; c < 3; c++) { const v = st[o + c] - (c === 1 ? 0 : 400); mn[c] = Math.min(mn[c], v); mx[c] = Math.max(mx[c], v); sum[c] += v; } n++; }
  let tris = 0; const alb = [0, 0, 0], emi = [0, 0, 0]; let w = 0;
  for (const sw of pool.sweeps) { if (!sw.tris) continue; tris += sw.tris; const u = sw.u, k = sw.tris; for (let c = 0; c < 3; c++) { const ch = ['r', 'g', 'b'][c]; alb[c] += (u.ca.value[ch] + u.cb.value[ch] + u.cc.value[ch]) / 3 * k; emi[c] += (u.gcol.value[ch] * u.gstr.value + u.rcol.value[ch] * u.rstr.value * 0.25) * k; } w += k; }
  const br = pool.strands.filter((s) => s.group === 'branch'), sig = sigOf(pool.sweeps.filter((sw) => sw.tris).map((sw) => sw.style), pool.strands); field.dispose();
  return { tris, verts: 0, girth: 0, parts: {}, vx: null, sig, strands: pool.N, box: { min: mn, max: mx, size: mx.map((x, c) => x - mn[c]) }, mean: sum.map((x) => x / Math.max(n, 1)), albedo: alb.map((x) => x / Math.max(w, 1)), emissive: emi.map((x) => x / Math.max(w, 1)),
    motion: { windK: br.length ? br.reduce((a, s) => a + (s.windK ?? 0), 0) / br.length : 0, stiff: br.length ? br.reduce((a, s) => a + (s.stiff ?? 0), 0) / br.length : 0 } };
}
export function install({ envOf }) {
  window.__stringyTest = {
    /** await __stringyTest.run(): every slider of the tree recipe, min against max, on this machine's GPU; run({ only: 'crown' }) for one */
    async run({ base = BASE, seed = SEED, only = '' } = {}) {
      const env = await envOf(), I = await import('./index.js'), rows = [], t0 = performance.now();
      for (const { k, lo, hi } of knobs().filter((x) => !only || x.k === only)) {
        const a = await measureGpu(env, I, { ...base, [k]: lo }, seed), b = await measureGpu(env, I, { ...base, [k]: hi }, seed);
        rows.push({ k, lo, hi, ...compare(a, b) });
      }
      const dead = rows.filter((r) => r.verdict !== 'works').map((r) => r.k + ' ' + r.verdict);
      const out = { gpu: (await import('../speed/device-tier.js').then((M) => M.deviceReady(env.renderer)).then((d) => [d.vendor, d.architecture, d.description].filter(Boolean).join(' ')).catch(() => '')) || navigator.userAgent,   /* r187 keeps no backend.adapter */ ms: Math.round(performance.now() - t0), works: rows.filter((r) => r.verdict === 'works').length, of: rows.length, dead, rows };
      console.table(rows.map(({ k, tris, size, shift, albedo, emissive, motion, verdict, what }) => ({ k, tris: tris.join(' > '), size, shift, albedo, emissive, motion, verdict, what }))); return out;
    },
  };
  return window.__stringyTest;
}
