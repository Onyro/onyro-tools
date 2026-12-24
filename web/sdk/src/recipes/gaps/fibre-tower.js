// Gap recipe 5: GIANT FIBRE TOWERS. The anemone sweep's construction (a spine, circles at stations, N points on each circle, lines through the stations, each swept as a tube) scaled to 40 m and made to HOLD UP there: - the lines are drawn as BUNDLES (the tube sweep's `bundle`: K fibres twisting round every line), so 90 solver lines read as 360 fibres; - a fibre STREAK layer in the shader (core.js `style.streak`: fine long streaks along each fibre) and per-fibre colour, so a big surface never reads smooth; - PLEATS: the section is fluted, deeper toward the top (a closed circle = a column, an open arc = a fan or a wave sheet); - a FRAYED FRINGE: every line tip carries a few dense short tendrils (child strands: they sway with the tip), as thick as the fibre where they leave it; - the four-stop gradient along the height: copper -> light copper -> teal -> white. One shader per type: the tube style of the recipes core (bundle variant), the same for every tower whatever its shape. The shape is data (the dials below).
import { N, I, C, makeGap, strandCreate, gapExtras, mulberry, TAU, v3, clamp } from './kit.js';
import { resample, mixHex } from '../util.js';

export const schema = {
  height:     N(24, 6, 60, 'height of the tower', 'shape', { unit: 'm', vary: 0.3 }),
  radius:     N(3.2, 0.6, 14, 'radius at the foot (half the width of a sheet)', 'shape', { unit: 'm', vary: 0.3 }),
  arc:        N(1, 0.15, 1, 'how much of the circle the section covers: 1 = a closed column, 0.3 = an open fan or wave sheet', 'shape', { vary: 0.25 }),
  flatten:    N(1, 0.12, 1.2, 'thickness of the section against its width (1 = round, 0.2 = a thin sheet)', 'shape', { vary: 0.2 }),
  waist:      N(0.78, 0.3, 1.2, 'radius at mid height as a share of the foot', 'shape', { vary: 0.25 }),
  flare:      N(1.7, 0.7, 3.6, 'how much the top flares out, against the waist', 'shape', { vary: 0.3 }),
  flareAt:    N(0.78, 0.45, 0.97, 'how high the flare starts (share of the height)', 'shape', { vary: 0.2 }),
  lip:        N(0.22, 0, 0.8, 'a rolled rim at the very top', 'shape', { vary: 0.3 }),
  lean:       N(0, -45, 45, 'lean of the whole body', 'shape', { unit: 'deg', vary: 0.4 }),
  curl:       N(0, 0, 150, 'the top rolls over, like a wave breaking', 'shape', { unit: 'deg', vary: 0.4 }),
  pleats:     I(14, 0, 40, 'flutes round the section', 'shape', { vary: 0.3 }),
  pleatDepth: N(0.09, 0, 0.35, 'how deep the flutes are (more toward the top)', 'shape', { vary: 0.3 }),
  fibres:     I(84, 24, 220, 'solver lines round the section; each is drawn as a bundle of fibres', 'detail', { vary: 0.2 }),
  bundle:     I(4, 1, 6, 'fibres twisting round every line (1 = a single tube)', 'detail', { vary: 0 }),
  cover:      N(1.22, 0.7, 1.5, 'line width against the gap between lines (1 = just touching, more = the bundles overlap and no light shows between them)', 'detail', { vary: 0 }),
  streak:     N(0.7, 0, 1.6, 'fibre streak layer: fine long streaks along every fibre', 'detail', { vary: 0.2 }),
  fray:       I(3, 0, 8, 'short tendrils at every line tip: the frayed top', 'detail', { vary: 0.3 }),
  frayLen:    N(0.07, 0.01, 0.25, 'fray length as a share of the height', 'detail', { vary: 0.3 }),
  frayThick:  N(0.03, 0.004, 0.12, 'fray tendril radius once it has left the fibre', 'detail', { unit: 'm', vary: 0.2 }),
  sway:       N(0.7, 0, 3, 'wind on the upper part and the fray', 'motion'),
  colorFoot:  C('#7e3818', 'copper, at the foot'),
  colorLow:   C('#c98a58', 'light copper'),
  colorMid:   C('#26908e', 'teal, in the middle'),
  colorTop:   C('#f4efe6', 'white, at the top and the fray'),
  glow:       N(0.35, 0, 3, 'a little light in the fray', 'light'),
  glowColor:  C('#fff1d8', 'colour of the glow', 'light'),
  rim:        N(0.25, 0, 2, 'back-light rim on the fibres', 'light'),
};
const S = 12, RAD = Math.PI / 180;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export const recipe = {
  meta: { id: 'gap-tower', label: 'Fibre tower', S, hideProxy: true, proxyTint: '#2a1a14', tags: ['tower', 'column', 'fan', 'wave', 'fibre', 'fiber', 'giant', 'pillar', 'sheet', 'frayed', 'anemone'], note: 'A 10 to 40 m fluted tower of fibres: copper to teal to white, frayed at the top.' },
  schema,
  build({ proxy, params: P, rng, q = 1 }) {
    const sc = proxy.scale ?? 1, H = P.height * sc, R0 = P.radius * sc, c = proxy.pos, origin = [c[0], c[1] - proxy.height / 2, c[2]], M = Math.max(16, Math.round(P.fibres * Math.sqrt(q))), closed = P.arc >= 0.999;
    const th = Number.isFinite(proxy.yaw) ? proxy.yaw : rng() * TAU, dv = [Math.cos(th), 0, Math.sin(th)], sv = [-Math.sin(th), 0, Math.cos(th)];
    // the spine in its plane (x along the lean, y up): heading from the vertical = lean * s + a curl that grows over the top third; integrated, then resampled to S + 1 stations
    const dense = [[0, 0]]; for (let i = 1; i <= 160; i++) { const s = (i - 0.5) / 160, a = P.lean * RAD * s + P.curl * RAD * Math.pow(smooth(0.45, 1, s), 1.25), p = dense[i - 1]; dense.push([p[0] + Math.sin(a) * H / 160, p[1] + Math.cos(a) * H / 160]); }
    const stn = resample(dense.map((p) => [p[0], p[1], 0]), S).pts, tan = stn.map((p, k) => { const a = stn[Math.max(k - 1, 0)], b = stn[Math.min(k + 1, S)]; return v3.norm([b[0] - a[0], b[1] - a[1], 0]); });
    const prof = (s) => { const r = (1 + (P.waist - 1) * smooth(0, 0.5, s)) * (1 + (P.flare - 1) * Math.pow(smooth(P.flareAt - 0.3, 1, s), 1.4)); return R0 * (r + P.lip * smooth(0.9, 0.975, s) * (1 - smooth(0.975, 1, s)) * 0.6 + (0.0)); };
    const W = (lx, ly, lz) => [origin[0] + dv[0] * lx + sv[0] * lz, origin[1] + ly, origin[2] + dv[2] * lx + sv[2] * lz];
    // the points of every circle: j round the section at station k
    const pts = [], wid = []; // pts[k][j] = world point, wid[k][j] = half width of the line there
    for (let k = 0; k <= S; k++) {
      const s = k / S, r = prof(s), pd = P.pleatDepth * (0.3 + 0.7 * smooth(0.08, 0.9, s)), row = [], nrm = [-tan[k][1], tan[k][0]];
      for (let j = 0; j < M; j++) {
        const u = closed ? j / M : j / (M - 1), ang = closed ? u * TAU : (u - 0.5) * P.arc * TAU, pl = 1 + pd * Math.cos(P.pleats * u * TAU) * (closed ? 1 : 1) + 0.025 * (hash(j, k) - 0.5), rr = r * pl, cx = Math.cos(ang) * rr, sy = Math.sin(ang) * rr * P.flatten;
        row.push(W(stn[k][0] + nrm[0] * sy, stn[k][1] + nrm[1] * sy, cx));
      }
      pts.push(row);
      wid.push(row.map((p, j) => { const o = row[closed ? (j + 1) % M : Math.min(j + 1, M - 1)], o2 = row[closed ? (j + M - 1) % M : Math.max(j - 1, 0)], d = Math.min(v3.len(v3.sub(o, p)) || 1e9, v3.len(v3.sub(o2, p)) || 1e9); return Math.max(d * 0.5 * P.cover, 0.004); }));
    }
    const out = [], rim = [], tips = [], along = [], base = [], lines = [];
    for (let j = 0; j < M; j++) {
      const root = pts[0][j], rest = new Float32Array((S + 1) * 4);
      for (let k = 0; k <= S; k++) rest.set([pts[k][j][0] - root[0], pts[k][j][1] - root[1], pts[k][j][2] - root[2], wid[k][j]], k * 4);
      const mid = pts[S >> 1][j], gi = out.length;
      out.push({ root, rest, level: 0, axis: [origin[0], origin[2]], around: M, sideAng: Math.atan2(mid[2] - origin[2], mid[0] - origin[0]) + Math.PI / 2, group: 'line', rand: rng(), phase: rng() * TAU, rank: rng() * 0.98, stiff: 0.12, windK: 0.55 * P.sway, damp: 0.94, wobble: 0.3, rscale: 1 });
      lines.push(gi);
    }
    // the frayed top: dense short tendrils from every line tip, leaning outward and curling over
    const tipN = (j) => { const t = pts[S][j], b = pts[S - 1][j], o = v3.norm(v3.sub(t, W(stn[S][0], stn[S][1], 0))); return { t: v3.norm(v3.sub(t, b)), out: o }; };
    for (let j = 0; j < M; j++) {
      const tp = pts[S][j], { t: tT, out: oo } = tipN(j), w0 = wid[S][j];
      for (let f = 0; f < P.fray; f++) {
        const len = P.frayLen * H * (0.35 + 0.9 * rng()), seg = len / S, rest = new Float32Array((S + 1) * 4), yaw = (rng() - 0.5) * 1.1, side = v3.norm(v3.cross(tT, oo)), curl = 0.1 + 0.35 * rng(), wt = P.frayThick, collar = Math.max(w0 * 0.9 - wt, 0);
        let dir = v3.norm(v3.add(v3.add(tT, v3.mul(oo, 0.35 + 0.4 * rng())), v3.mul(side, yaw))), p = [0, 0, 0]; rest[3] = wt + collar;
        for (let k = 1; k <= S; k++) { const t = k / S; dir = v3.norm(v3.add(dir, v3.add(v3.mul(oo, 0.14 * t), [0, -curl * t * t, 0]))); p = v3.add(p, v3.mul(dir, seg)); rest.set([p[0], p[1], p[2], wt * (0.25 + 0.75 * Math.pow(1 - t, 0.8)) + collar * (1 - smooth(0, 0.45, t))], k * 4); }
        const gi = out.length; out.push({ root: tp, rest, level: 1, parent: lines[j], attachU: S, axis: [origin[0], origin[2]], sideAng: rng() * TAU, group: 'fray', rand: rng(), phase: rng() * TAU, rank: 0.05 + 0.95 * rng(), stiff: 0.02 + 0.015 * rng(), windK: (0.9 + 0.8 * rng()) * P.sway, gravity: 0.04, damp: 0.96, wobble: 0.9 + rng(), rscale: 1 });
        if (f === 0 && j % 2 === 0) tips.push({ p: v3.add(tp, [rest[S * 4], rest[S * 4 + 1], rest[S * 4 + 2]]), up: v3.norm([rest[S * 4] - rest[(S - 1) * 4], rest[S * 4 + 1] - rest[(S - 1) * 4 + 1], rest[S * 4 + 2] - rest[(S - 1) * 4 + 2]]), scale: wt, rank: rng(), track: [[gi, 1]] });
      }
      rim.push({ p: tp, up: v3.norm(v3.add(tT, v3.mul(oo, 0.5))), n: oo, tan: tT, scale: w0, rank: rng(), track: [[lines[j], 1]] });
      if (j % 3 === 0) { const v = 0.15 + 0.7 * rng(), k = Math.max(1, Math.min(S, Math.round(v * S))), p = pts[k][j], o2 = v3.norm(v3.sub(p, W(stn[k][0], stn[k][1], 0))); along.push({ p, up: tan[k][0] || tan[k][1] ? [tan[k][0] * dv[0], tan[k][1], tan[k][0] * dv[2]] : [0, 1, 0], n: o2, scale: wid[k][j], rank: rng(), track: [[lines[j], k / S]] }); }
      if (j % 4 === 0) base.push({ p: pts[0][j], up: [0, 1, 0], n: v3.norm(v3.sub(pts[0][j], origin)), scale: R0, rank: rng() });
    }
    const topC = pts[S].reduce((a, p) => v3.add(a, p), [0, 0, 0]).map((x) => x / M), topUp = v3.norm([tan[S][0] * dv[0], tan[S][1], tan[S][0] * dv[2]]), rTop = pts[S].reduce((a, p) => Math.max(a, v3.len(v3.sub(p, topC))), 0);
    const step = Math.max(1, Math.floor(M / 8));
    return { strands: out, bound: Math.hypot(H * 0.7 + Math.abs(stn[S][0]), R0 * P.waist * P.flare * 1.6) + P.frayLen * H, sockets: { top: [{ p: topC, up: topUp, scale: rTop, rank: 0, track: Array.from({ length: 8 }, (_, i) => [lines[Math.min(i * step, M - 1)], 1]) }], rim, tips, along, base } };
  },
  styles(P) {
    const col = { a: P.colorFoot, b: P.colorLow, c: P.colorMid, d: P.colorTop, vary: 0.3, fade: 0.2 }, st = { widthFromRest: true, cover: 1.0 };
    return [
      { id: 'line', kind: 'tube', sides: 5, ...st, ...(P.bundle > 1 ? { bundle: { count: P.bundle, twist: 0.45, cover: 1 } } : {}), select: (s) => s.group === 'line', rings: S * 2, color: col, glow: { color: P.glowColor, start: 0.9, strength: P.glow * 0.2, pulse: 0.2, pulseHz: 0.3 }, rim: { color: P.colorTop, strength: P.rim, power: 3 }, surface: { roughness: 0.46 }, streak: { amount: P.streak, freq: 12 } },
      { id: 'fray', kind: 'tube', sides: 4, ...st, select: (s) => s.group === 'fray', rings: S * 2, color: { a: mixHex(P.colorMid, P.colorTop, 0.6), b: P.colorTop, c: P.colorTop, vary: 0.25, fade: 0 }, glow: { color: P.glowColor, start: 0.5, strength: P.glow, pulse: 0.3, pulseHz: 0.4 }, rim: { color: P.colorTop, strength: P.rim * 1.4, power: 2.4 }, surface: { roughness: 0.42 }, streak: { amount: P.streak * 0.5, freq: 9 } },
    ];
  },
  poolOpts: () => ({ wobble: 0.04, wobbleHz: 0.2 }),
  extras: gapExtras,
};

const PRESETS = {
  'wave-tower': { label: 'Wave tower', description: 'A 28 m fluted fibre sheet that sweeps up and breaks over at the top like a frozen wave: copper foot, teal middle, white frayed crest.', tags: ['wave', 'tower', 'sweep', 'sheet', 'curl', 'copper', 'teal', 'giant'],
    params: { height: 28, radius: 4.2, arc: 0.5, flatten: 0.22, waist: 0.8, flare: 1.9, flareAt: 0.7, lean: 14, curl: 105, pleats: 11, pleatDepth: 0.13, fibres: 96, fray: 3 } },
  'fan-tower': { label: 'Fan tower', description: 'A broad open fan of fibres on a narrow stalk, pleated, flaring wide at the frayed top.', tags: ['fan', 'tower', 'frill', 'pleated', 'sheet', 'giant', 'white', 'rose'],
    params: { height: 20, radius: 2.4, arc: 0.34, flatten: 0.18, waist: 0.55, flare: 3.1, flareAt: 0.45, lean: -6, curl: 28, pleats: 16, pleatDepth: 0.16, fibres: 90, lip: 0.4, fray: 4, colorFoot: '#8d4a2a', colorLow: '#d79b78', colorMid: '#9a8fb0', colorTop: '#fbf2ea', glowColor: '#ffe3d6' } },
  'column-tower': { label: 'Column tower', description: 'A 34 m column of dense fibres, fluted all the way up, with a flared, rolled and frayed crown.', tags: ['column', 'tower', 'pillar', 'trunk', 'fluted', 'giant', 'copper', 'teal'],
    params: { height: 34, radius: 3.6, arc: 1, flatten: 1, waist: 0.7, flare: 1.55, flareAt: 0.8, lean: 3, curl: 0, pleats: 20, pleatDepth: 0.1, fibres: 96, lip: 0.35, fray: 3 } },
  'stub-column': { label: 'Stub column', description: 'A short 12 m column, a stool of fibres for a tree or a pool of moss on top.', tags: ['column', 'stub', 'short', 'platform', 'low'],
    params: { height: 12, radius: 3, arc: 1, flatten: 1, waist: 0.82, flare: 1.35, flareAt: 0.72, pleats: 18, fibres: 72, bundle: 3, fray: 2, lip: 0.5 } },
  'ghost-fan': { label: 'Ghost fan', description: 'Pale, almost white sheets of fibres with a teal blush at the foot, for the haze at the back.', tags: ['pale', 'white', 'ghost', 'distant', 'haze'],
    params: { height: 32, radius: 3.4, arc: 0.4, flatten: 0.2, flare: 2.4, colorFoot: '#b0a090', colorLow: '#e6dccd', colorMid: '#bfd8d4', colorTop: '#ffffff', streak: 0.4, glow: 0.2 } },
};

export const tower = makeGap({
  id: 'gap-tower', label: 'Fibre tower', note: recipe.meta.note, tags: recipe.meta.tags, group: 'Towers', roles: ['tower', 'column', 'pillar', 'fan', 'wave', 'monolith', 'giant', 'spire', 'anemone-tower', 'sheet'],
  schema, presets: PRESETS, create: strandCreate(recipe, (P) => ({ radius: P.radius * P.flare * 0.8, height: P.height })),
});
tower.recipe = recipe;
export default tower;
