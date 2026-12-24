// fall-land.js: WATERFALLS THAT RESHAPE THE LAND. Two points, top and bottom; the land answers: a rock lip at the top, a cut step and a small gorge face between them, a plunge pool at the bottom (a lake: sea/lake-land.js solves it, with its shelf, humps and erosion), a stream channel running out downstream, and a spray-wet zone near the fall (darker rock, moss). Pure JS (no three.js). The water is water-fall.js createWaterfall (styles: plunge -> plunge-fall, cascade -> rock-cascade, tropical -> tropical-falls); its pool boils at the impact (createLake setSource); the lip and gorge faces are the Library's cliff recipe (gaps/rock-face.js createCliff) and rock rows (gaps/rock-stones.js), drawn by sea/lake-draw.js. One record per fall: recipes.landscape.falls[] = { id, top: [x, z], bottom: [x, z], width, style, knobs: { drop, lip, gorge, pool, stream, spray } } drop the least height of the fall (m): where the ground falls less, the land is cut below the lip lip the rock ledge at the top (0 none.. 1 a proud ledge) gorge how deep and steep the cut between the two points is (0 an open slope.. 1 a slot) pool the plunge pool's size against the fall (0.5.. 2) stream how far the stream runs out downstream (0 none.. 1 about 30 m) spray the reach of the spray-wet zone (0.. 2) API (records never mutate) fallSpec({ id, top, bottom, width, style, knobs }) moveTop(f, [x, z]) / moveBottom(f, [x, z]) / setFall(f, { width, style, knobs }) fallLand(falls, baseAt) -> { heightAt, solved: [{ id, lip, lipY, dir, width, drop, poolId, poolLake, preset, bottom, box, sprayAt(x, z) }], poolLakes, update(f) -> { ms, dirty, poolLake }, sprayAt } fallLedger(scene, F, ledger) -> land.fall.<id> (from: fall <id>) FALL_STYLES, FALL_LAND_SCHEMA, fallStyleFor(words)
import { lakeSpec } from './lake-land.js';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const r2 = (v) => Math.round(v * 100) / 100;
export const FALL_STYLES = {
  plunge: { preset: 'plunge-fall', name: 'Plunge fall', words: ['waterfall', 'plunge', 'falls over a cliff', 'a tall waterfall'], drop: 6, faceRun: 0.12, steps: 0, knobs: {} },
  cascade: { preset: 'rock-cascade', name: 'Rock cascade', words: ['cascade', 'cascading', 'rock steps', 'tumbling stream', 'stepped falls'], drop: 4, faceRun: 1.4, steps: 4, knobs: { gorge: 0.4 } },
  tropical: { preset: 'tropical-falls', name: 'Tropical falls', words: ['tropical waterfall', 'jungle waterfall', 'turquoise pool', 'lagoon falls'], drop: 10, faceRun: 0.1, steps: 0, knobs: { pool: 1.4, spray: 1.5 } },
};
export const fallStyleFor = (w = '') => { const s = String(w).toLowerCase(); for (const [k, v] of Object.entries(FALL_STYLES)) if (v.words.some((x) => s.includes(x)) && k !== 'plunge') return k; return 'plunge'; };
const num = (def, min, max, desc, unit, words) => ({ type: 'number', default: def, min, max, desc, ...(unit ? { unit } : {}), words, tier: 'essential', group: 'fall-land', rebuilds: 'local' });
export const FALL_LAND_SCHEMA = {
  drop: num(0, 0, 40, 'the least height of the fall; 0 takes the style\'s own (plunge 6 m, cascade 4 m, tropical 10 m)', 'm', ['taller fall', 'higher waterfall', 'small drop']),
  lip: num(0.6, 0, 1, 'the rock ledge the water leaves at the top', '', ['rock lip', 'ledge', 'overhang']),
  gorge: num(0.5, 0, 1, 'how deep and steep the cut between the top and the pool is', '', ['gorge', 'ravine', 'slot', 'open slope']),
  pool: num(1, 0.5, 2, 'the plunge pool\'s size against the fall', '', ['big pool', 'small pool', 'plunge pool']),
  stream: num(0.6, 0, 1, 'how far the stream runs out downstream', '', ['stream', 'outflow', 'brook']),
  spray: num(1, 0, 2, 'how far the spray wets the rock and grows moss round the fall', '', ['spray', 'mossy', 'wet rock']),
};
/* a style by our key (plunge) or by its water preset */
export const styleKey = (s) => (FALL_STYLES[s] ? s : Object.keys(FALL_STYLES).find((k) => String(s ?? '').replace(/^preset-water-/, '') === FALL_STYLES[k].preset) ?? 'plunge');
const knobsOf = (f) => { const st = FALL_STYLES[styleKey(f.style)] ?? FALL_STYLES.plunge, o = {}; for (const [k, d] of Object.entries(FALL_LAND_SCHEMA)) { const v = f.knobs?.[k] ?? st.knobs[k]; o[k] = Number.isFinite(+v) ? Math.min(d.max, Math.max(d.min, +v)) : d.default; } if (!o.drop) o.drop = st.drop; return o; };

export const fallSpec = ({ id = 'fall-1', top = [0, 0], bottom = [0, 12], width = 4, style = 'plunge', knobs = {} } = {}) => ({ id: String(id), top: top.map(r2), bottom: bottom.map(r2), width: r2(width), style: styleKey(style), knobs: { ...knobs } });
export const moveTop = (f, xz) => ({ ...f, top: [r2(+xz[0]), r2(+xz[1])] });
export const moveBottom = (f, xz) => ({ ...f, bottom: [r2(+xz[0]), r2(+xz[1])] });
export const setFall = (f, o = {}) => ({ ...f, ...(o.width != null ? { width: r2(Math.max(0.5, +o.width)) } : {}), ...(o.style && FALL_STYLES[o.style] ? { style: o.style } : {}), knobs: { ...f.knobs, ...(o.knobs ?? {}) } });

/** solve one fall on the ground before it: the land's delta (lip bench, step face, gorge, run-out channel) on a local frame, and its pool lake */
export function solveFall(f, groundAt) {
  const K = knobsOf(f), st = FALL_STYLES[styleKey(f.style)] ?? FALL_STYLES.plunge, xz = (p) => (p.length >= 3 ? [p[0], p[2]] : p), [tx, tz] = xz(f.top), [bx, bz] = xz(f.bottom), L = Math.max(2, Math.hypot(bx - tx, bz - tz)), ux = (bx - tx) / L, uz = (bz - tz) / L, vx = -uz, vz = ux, W = Math.max(0.5, f.width);
  const hT = groundAt(tx, tz), hB0 = groundAt(bx, bz), lipY = Math.max(hT, hB0 + K.drop * 0.6), floorB = Math.min(hB0, lipY - K.drop), drop = lipY - floorB;
  const poolR = Math.max(W * 1.2, drop * 0.45, 3) * K.pool, faceRun = Math.max(0.6, drop * st.faceRun, st.steps ? L - poolR * 0.85 : 0), gorgeHalf = W / 2 + 1 + (1 - K.gorge) * 3, upLen = Math.max(6, W * 2.5), outLen = K.stream * 30;
  /* along a: 0 at the lip, L at the pool centre; across b */
  const frame = (x, z) => [(x - tx) * ux + (z - tz) * uz, (x - tx) * vx + (z - tz) * vz];
  const floorAt = (a) => {
    if (a <= 0) return lipY;
    if (a < faceRun) { if (st.steps) { const k = Math.min(st.steps - 1, Math.floor((a / faceRun) * st.steps)), t = (a / faceRun) * st.steps - k; return lipY - drop * ((k + sm(0.6, 1, t)) / st.steps); } return lipY - drop * sm(0, 1, a / faceRun); }
    return floorB;
  };
  const delta = (x, z, h0) => {
    const [a, b] = frame(x, z), ab = Math.abs(b);
    let h = h0;
    /* above the lip: a bench at the lip's height where the stream comes in (fades upstream and to the sides), and the lip itself a little proud */
    if (a > -upLen && a <= 0.3) { const w = (1 - sm(W * 0.6, W * 0.6 + 4, ab)) * (1 - sm(-upLen, -upLen * 0.4, -a)); const chan = lipY - 0.35 * (1 - sm(W * 0.35, W * 0.55, ab)); h += (Math.max(chan, Math.min(h, lipY + 0.4)) - h) * w; if (a > -1.2 && ab < W * 0.75) h = Math.max(h, lipY + K.lip * 0.35 * (1 - sm(W * 0.5, W * 0.75, ab)) * (1 - sm(-1.2, 0, -a))); }
    /* the step and the gorge: from the lip to the pool the ground is cut to the floor across the fall's width, walls rising steeply to the land either side */
    if (a > 0 && a < L + poolR * 0.4) { const fl = floorAt(a), wall = fl + Math.max(0, ab - gorgeHalf) * (0.9 + 2.6 * K.gorge), cut = Math.min(h, wall), fade = 1 - sm(L + poolR * 0.1, L + poolR * 0.4, a); h += (cut - h) * fade; }
    /* the run-out: a stream channel downstream of the pool, a little under the land, falling with it */
    if (outLen > 0 && a > L && a < L + poolR + outLen && ab < W * 1.4) { const t = (a - L - poolR * 0.6) / outLen, depth = 0.45 * (1 - sm(0.7, 1, t)), w = 1 - sm(W * 0.35, W * 0.7, ab); if (t > 0) h = Math.min(h, h - depth * w); }
    return h;
  };
  const m = Math.max(gorgeHalf + 6, poolR + 4), corners = [[-upLen - 2, -m], [-upLen - 2, m], [L + poolR + outLen + 2, -m], [L + poolR + outLen + 2, m]].map(([a, b]) => [tx + ux * a + vx * b, tz + uz * a + vz * b]);
  const box = { x0: Math.min(...corners.map((c) => c[0])), z0: Math.min(...corners.map((c) => c[1])), x1: Math.max(...corners.map((c) => c[0])), z1: Math.max(...corners.map((c) => c[1])) };
  const apply = (x, z, h) => (x < box.x0 || x > box.x1 || z < box.z0 || z > box.z1 ? h : delta(x, z, h));
  /* the pool: a lake at the foot (lake-land solves it after this, on the cut ground); its outlet faces downstream (the run-out channel is the lowest rim) */
  /* its outline: one node at the foot of the face (the pool reaches the rock, so the sheet lands in water), four round the bottom point, the downstream side longest */
  const footA = Math.min(L - 0.3, faceRun + 1.6), cx = bx + ux * poolR * 0.15, cz = bz + uz * poolR * 0.15, at = (a, b) => [r2(tx + ux * a + vx * b), r2(tz + uz * a + vz * b)], ca = L + poolR * 0.15;
  const outline = [at(Math.min(footA, ca - poolR * 0.7), 0), at(ca - poolR * 0.35, poolR * 0.95), at(ca + poolR * 0.75, poolR * 0.8), at(ca + poolR * 0.75, -poolR * 0.75), at(ca - poolR * 0.4, -poolR * 0.9)];
  const poolLake = { keepBanks: true, outletAt: at(ca + poolR * 1.5, 0), ...lakeSpec({ id: `fall-pool-${f.id}`, x: cx, z: cz, r: poolR, nodes: 5, seed: 7, preset: 'lake-meadow', knobs: { basinDepth: Math.min(8, 1 + drop * 0.3), shelf: 0.8, humps: 0.5, erosion: 0.6, berm: 0.2, outlet: 1, wetMargin: 0.5 } }), outline, level: r2(floorB - 0.05), fall: f.id };
  /* left to right looking downstream (water-fall.js), so the cliff recipe's face looks downstream too */
  const lip = [[tx - vx * W / 2, tz - vz * W / 2], [tx + vx * W / 2, tz + vz * W / 2]];
  const sprayAt = (x, z) => { const [a, b] = frame(x, z), da = Math.max(0, Math.abs(a - Math.min(L, faceRun + poolR * 0.3) / 2) - L / 2), db = Math.max(0, Math.abs(b) - W / 2), d = Math.hypot(da, db); return K.spray <= 0 ? 0 : Math.exp(-d / (2 + 3 * K.spray)); };
  return { id: f.id, knobs: K, style: styleKey(f.style), preset: st.preset, lip, lipY: r2(lipY), dir: [r2(ux), r2(uz)], width: W, drop: r2(drop), length: r2(L), top: [tx, tz], bottom: [bx, bz], poolId: poolLake.id, poolLake, poolR: r2(poolR), box, apply, sprayAt, faceRun: r2(faceRun), gorgeHalf: r2(gorgeHalf),
    cliffs: { face: [[-3, -(W / 2 + 3.2)], [-0.4, -(W / 2 + 1.3)], [0, 0], [-0.4, W / 2 + 1.3], [-3, W / 2 + 3.2]].map(([da, b]) => { const a = Math.min(faceRun, 1.2) + 0.15 + da; return [r2(tx + ux * a + vx * b), r2(tz + uz * a + vz * b)]; }), height: r2(drop + K.lip * 0.4), frame, walls: K.gorge > 0.15 ? [-1, 1].map((sg) => { const w = [[tx + vx * sg * gorgeHalf + ux * 0.5, tz + vz * sg * gorgeHalf + uz * 0.5], [tx + vx * sg * gorgeHalf + ux * (L - poolR * 0.6), tz + vz * sg * gorgeHalf + uz * (L - poolR * 0.6)]]; return sg > 0 ? w : w.reverse(); }) : [] } };
}

/*
 * boulders and blocks round a fall (the Library's rock recipe rows, gaps/rock-stones.js scatterRows): along the lip either side of the water, at the foot of the face and along the gorge walls'
 * feet, so the lip reads as broken rock and not a cut edge; sizes 0.3 to 1.8 m, jointed blocks and broken rock, clustered
 */
export function fallRockRows(F, heightAt, scatterRows) {
  if (!scatterRows) return [];
  const W = F.width, fr = Math.min(F.faceRun, 1.2), gh = F.gorgeHalf, frame = F.cliffs.frame;
  const density = (x, z) => { const [a, b] = frame(x, z), ab = Math.abs(b);
    if (a > -3 && a < 0.6 && ab > W / 2 + 0.3 && ab < W / 2 + 4) return 0.9;
    if (a > fr + 0.3 && a < fr + 3.5 && ab > 0.8 && ab < gh + 1) return 0.55;
    if (a > 0 && a < F.length - F.poolR * 0.5 && ab > gh - 1.2 && ab < gh + 0.6) return 0.45;
    return 0; };
  const rows = scatterRows({ x0: F.box.x0, z0: F.box.z0, x1: F.box.x1, z1: F.box.z1, heightAt, density, moisture: (x, z) => Math.min(1, 0.4 + F.sprayAt(x, z)), kinds: { block: 2, angular: 2, river: 0.5 } },
    { count: Math.round(120 + W * 25), sizeMin: 0.25, sizeMax: 1.1, sizeSkew: 1.8, clusters: 0.6, clusterSize: 2, spacing: 0.85, bury: 0.35, buryVar: 0.12, tiltToGround: 0.6, tiltRandom: 14, tufts: 0 }, 7331);
  for (const r of rows) r.from = `fall ${F.id}`;
  return rows;
}

/** the land with its falls (each on the ground before it). Their pools are lakes: put F.poolLakes into lakeLand after this (scene-fill.js rollingTerrain does). */
export function fallLand(falls, baseAt) {
  const list = (falls ?? []).filter((f) => f?.top && f?.bottom), solved = [];
  const upTo = (n) => (x, z) => { let h = baseAt(x, z); for (let i = 0; i < n; i++) h = solved[i].apply(x, z, h); return h; };
  for (let i = 0; i < list.length; i++) solved.push(solveFall(list[i], upTo(i)));
  const now = () => (globalThis.performance ?? Date).now();
  return {
    heightAt: (x, z) => { let h = baseAt(x, z); for (const S of solved) h = S.apply(x, z, h); return h; }, solved, list,
    get poolLakes() { return solved.map((S) => S.poolLake); },
    sprayAt: (x, z) => { let w = 0; for (const S of solved) w = Math.max(w, S.sprayAt(x, z)); return w; },
    /** after moving the top or the bottom (or a knob): re-solve this fall; then hand `poolLake` to the lakes' update(poolLake) so the pool follows */
    update(f) { const t0 = now(); let i = list.findIndex((q) => q.id === f.id); if (i < 0) { list.push(f); i = list.length - 1; solved.push(null); } const old = solved[i]?.box; list[i] = f; solved[i] = solveFall(f, upTo(i)); for (let k = i + 1; k < list.length; k++) solved[k] = solveFall(list[k], upTo(k)); const b = solved[i].box; return { ms: Math.round((now() - t0) * 100) / 100, dirty: old ? { x0: Math.min(old.x0, b.x0), z0: Math.min(old.z0, b.z0), x1: Math.max(old.x1, b.x1), z1: Math.max(old.z1, b.z1) } : b, poolLake: solved[i].poolLake }; },
  };
}
/* move a fall's point and re-solve the land and its pool on a terrain from rollingTerrain (T.falls, T.lakes): */
export function updateFall(T, f) { const r = T.falls.update(f), l = T.lakes?.update(r.poolLake); return { ms: r2(r.ms + (l?.ms ?? 0)), dirty: l ? { x0: Math.min(r.dirty.x0, l.dirty.x0), z0: Math.min(r.dirty.z0, l.dirty.z0), x1: Math.max(r.dirty.x1, l.dirty.x1), z1: Math.max(r.dirty.z1, l.dirty.z1) } : r.dirty, fall: f, pool: l?.solved ?? null }; }

export function fallLedger(scene, F, ledger) {
  return ledger.set(scene, `land.fall.${F.id}`, { from: `fall ${F.id}`, style: F.style, drop: F.drop, lipY: F.lipY, length: F.length, pool: F.poolId, gorge: F.knobs.gorge, box: { x0: r2(F.box.x0), z0: r2(F.box.z0), x1: r2(F.box.x1), z1: r2(F.box.z1) } }, 'land fall-land', `from: fall ${F.id}: a rock lip, a cut step and gorge, a plunge pool and a run-out stream`);
}
