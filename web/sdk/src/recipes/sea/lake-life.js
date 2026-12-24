// lake-life.js: THE LAKE AS AN ECOSYSTEM: every part a switch with a density, on the lake's own record: recipes.landscape.lakes[].life = { rocks, fish, insects, swallows, reeds, lilies, mist }, each { on: true | false, density: 0..2 }. Pure JS (no three.js). It plans; the drawers draw: the rocks are the Library's rock recipe (gaps/rock-stones.js rows, drawn by createRockField), the reeds, lilies and mist are createLake's own members (water-lake.js knobs), the fish and insects are the ambient life's members (recipes.ambient, life/), fed this lake's water (isWater over the shallows). Nothing new is invented here. LAKE_LIFE_SCHEMA, lakeLifeOf(lake) -> { rocks: { on, density },... } (missing parts take the defaults) setLife(lake, part, { on, density }) -> a new record lakeRockRows(S, heightAt, life, scatterRows) -> rock rows (rock-stones.js rows) on the solved shelf: stones and pebbles under the clear shallows, a few boulders breaking the surface by the shore lakeWaterKnobs(life, knobs) -> createLake knob values for reeds, lilies and mist (0 when switched off) lakeWater(field) -> { isWater, isLake, shallows, waterHeight } for the ambient life (the fish and dragonflies keep to the shallows) lakeAmbient(ambient, lakes, field) -> recipes.ambient with members on and one `lakes` entry per lake ({ from: 'lake <id>',... }) swallowPasses(S, { density, seed }) -> { step(dt) -> { birds: [{ x, y, z, yaw, pass }], dips: [{ x, z, power, r }] } }: occasional low passes that skim and dip, each dip a ring source (createLake setSource)
import { mulberry, hashSeed } from '../util.js';

const part = (label, desc, words, on = true, density = 1) => ({ type: 'switch', label, desc, words, default: { on, density }, density: { min: 0, max: 2, step: 0.05 } });
export const LAKE_LIFE_SCHEMA = {
  rocks: part('Rocks in the shallows', 'stones and a few boulders on the shelf, seen through the clear shallows; some break the surface by the shore', ['rocks in the shallows', 'stony shore', 'boulders in the water', 'no rocks']),
  fish: part('Fish', 'a few fish in the shallows, darting, seen through the water', ['fish', 'minnows', 'trout', 'no fish']),
  insects: part('Bees and dragonflies', 'bees and dragonflies along the margin, by the reeds and flowers', ['dragonflies', 'bees by the water', 'insects', 'no insects']),
  swallows: part('Swallows', 'now and then a low pass that skims the water and dips, leaving a ring', ['swallows', 'swallows skimming', 'martins', 'no swallows']),
  reeds: part('Reeds', 'reeds and bulrushes in the shallows', ['reeds', 'rushes', 'bulrushes', 'no reeds']),
  lilies: part('Lily pads', 'lily pads in the calm shallows', ['lily pads', 'water lilies', 'no lilies']),
  mist: part('Mist', 'a low bank of mist lying on the water', ['mist', 'dawn mist', 'misty lake', 'no mist'], false, 1),
};
export const LAKE_LIFE_PARTS = Object.keys(LAKE_LIFE_SCHEMA);
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
export function lakeLifeOf(lake) {
  const L = lake?.life ?? {}, out = {};
  for (const [k, d] of Object.entries(LAKE_LIFE_SCHEMA)) { const v = L[k]; out[k] = { on: typeof v?.on === 'boolean' ? v.on : typeof v === 'boolean' ? v : d.default.on, density: Number.isFinite(+v?.density) ? cl(+v.density, 0, 2) : d.default.density }; }
  return out;
}
export function setLife(lake, k, v = {}) {
  if (!LAKE_LIFE_SCHEMA[k]) return lake; const cur = lakeLifeOf(lake)[k];
  return { ...lake, life: { ...(lake.life ?? {}), [k]: { on: typeof v.on === 'boolean' ? v.on : cur.on, density: Number.isFinite(+v.density) ? cl(+v.density, 0, 2) : cur.density } } };
}
/** the words that switch parts: "no fish", "dragonflies", "a misty lake" -> { fish: { on: false } ... } */
export function lifeFromWords(words = '') {
  const w = String(words).toLowerCase(), out = {};
  for (const [k, d] of Object.entries(LAKE_LIFE_SCHEMA)) for (const p of d.words) if (w.includes(p)) out[k] = { on: !p.startsWith('no ') };
  return out;
}

// ---------------------------------------------------------------- rocks: the Library's rock recipe on the solved shelf
/** rock rows (gaps/rock-stones.js scatterRows): density over the shelf (more near the shore, none in the deep), sizes rising toward the shore so the biggest break the surface, clusters (C10: varied, never chaos) */
export function lakeRockRows(S, heightAt, life, scatterRows) {
  const L = life?.rocks ?? { on: true, density: 1 }; if (!L.on || L.density <= 0 || !scatterRows) return [];
  const K = S.knobs, shelf = K.shelf, lv = S.level;
  const density = (x, z) => { const s = S.sdfAt(x, z), d = lv - heightAt(x, z); if (s > 0.8 || d > Math.max(0.9, K.basinDepth * 0.4)) return 0; return Math.max(0, Math.min(1, (s > 0 ? 0.35 : 1) * (1 - Math.max(0, -s - shelf) / (shelf + 1)))); };
  const sizeAt = (x, z) => { const s = S.sdfAt(x, z); return s > -1.2 && s < 0.4 ? 1.25 : 0.6; };
  const count = Math.round(S.perimeter * 2.2 * L.density);
  const rows = scatterRows({ x0: S.box.x0, z0: S.box.z0, x1: S.box.x1, z1: S.box.z1, heightAt, density, sizeAt, moisture: (x, z) => (heightAt(x, z) < lv + 0.05 ? 1 : 0.7), kinds: { river: 3, pebble: 4, angular: 0.8, block: 0.35 } },
    { count, sizeMin: 0.06, sizeMax: 1.3, sizeSkew: 2.6, clusters: 0.7, clusterSize: 2.5, spacing: 0.95, bury: 0.32, buryVar: 0.12, tiltToGround: 0.8, tiltRandom: 10, tufts: 0 }, hashSeed(String(S.id), 5) % 100000);
  for (const r of rows) { r.under = r.groundY < lv; r.breaks = r.groundY < lv && r.groundY + r.scale * 0.55 > lv; r.from = `lake ${S.id}`; }
  return rows;
}

// ---------------------------------------------------------------- the lake's own members (createLake knobs)
export function lakeWaterKnobs(life, knobs = {}) {
  const k = { ...knobs }, f = (p, base) => (life[p].on ? Math.min(1, base * life[p].density) : 0);
  k.reeds = f('reeds', knobs.reeds ?? 0.5); k.lilies = f('lilies', knobs.lilies ?? 0.25); k.mist = f('mist', knobs.mist ?? 0.45);
  return k;
}

// ---------------------------------------------------------------- the ambient life's water
/** callbacks for the ambient life (life/life.js isWater, waterHeight): isWater is the shallows (depth under `shallow` m), so fish and dragonflies keep to the margin; isLake is all the water */
export function lakeWater(field, { shallow = 1.1 } = {}) {
  const S = field.solved;
  const which = (x, z) => S.find((s) => s.inside(x, z, 0)) ?? null;
  return {
    isLake: (x, z) => !!which(x, z),
    isWater: (x, z) => { const s = which(x, z); return !!s && s.level - field.heightAt(x, z) < shallow && s.level - field.heightAt(x, z) > 0.12; },
    waterHeight: (x, z) => which(x, z)?.level ?? (S[0]?.level ?? 0),
  };
}
/* recipes.ambient with the lakes' life: members on, the water and insects dials from the switches, one `lakes` entry per lake (from: lake <id>) */
export function lakeAmbient(ambient, lakes) {
  const a = { ...(ambient ?? { v: 1, on: true }) }, list = [];
  let fish = 0, bugs = 0, sw = 0;
  for (const lake of lakes ?? []) { const L = lakeLifeOf(lake); list.push({ from: `lake ${lake.id}`, id: lake.id, fish: L.fish, insects: L.insects, swallows: L.swallows }); fish = Math.max(fish, L.fish.on ? L.fish.density : 0); bugs = Math.max(bugs, L.insects.on ? L.insects.density : 0); sw = Math.max(sw, L.swallows.on ? L.swallows.density : 0); }
  a.lakes = list;
  if (fish > 0 || bugs > 0) a.members = true;
  a.water = +(0.6 * fish).toFixed(2); a.rises = +(0.8 * fish).toFixed(2);
  if (bugs > 0) a.insects = Math.max(+(a.insects ?? 0), +(bugs).toFixed(2)); a.motion = Math.min(+(a.motion ?? 1), 0.8);
  if (sw > 0) a.skim = 'swallows';
  return a;
}

// ---------------------------------------------------------------- swallows: low passes that skim and dip
/** A few swallows, staggered: each waits a long random time (12 to 40 s, longer with less density), then flies one low pass across the lake (a gentle curve 1.5 to 3 m up), dips to the surface
 *  once or twice along it (each dip: a ring source, power falling smoothly), and climbs away. Positions are damped (critically damped toward the pass), so nothing jerks or starts at once. */
export function swallowPasses(S, { density = 1, seed = 1, count = 3 } = {}) {
  const R = mulberry(hashSeed(String(S.id), seed + 77)), n = Math.max(0, Math.round(count * density)), poly = S.outline, cx = S.seed[0], cz = S.seed[1], lv = S.level;
  const birds = Array.from({ length: n }, (_, i) => ({ i, wait: 6 + i * 9 + R() * 20, t: 0, dur: 0, path: null, x: cx, y: lv + 12, z: cz, vx: 0, vy: 0, vz: 0, yaw: 0, dips: [], pass: 0 }));
  const newPass = (b) => {
    const a = poly[(R() * poly.length) | 0], c = poly[(R() * poly.length) | 0], mx = (a[0] + c[0]) / 2 + (cx - (a[0] + c[0]) / 2) * 0.6, mz = (a[1] + c[1]) / 2 + (cz - (a[1] + c[1]) / 2) * 0.6, len = Math.hypot(c[0] - a[0], c[1] - a[1]) + 1;
    b.path = { a: [a[0] - (mx - a[0]) * 0.6, a[1] - (mz - a[1]) * 0.6], m: [mx, mz], c: [c[0] + (c[0] - mx) * 0.6, c[1] + (c[1] - mz) * 0.6], h: 1.5 + 1.5 * R() };
    b.dur = len / (9 + 3 * R()) * 2; b.t = 0; b.pass++; b.dips = Array.from({ length: R() < 0.55 ? 1 : 2 }, () => ({ at: 0.35 + 0.35 * R(), armed: false, done: false }));
    /* it comes in from where the pass starts, already moving along it (hidden while it waits) */
    const s0 = b.path.a, s1 = at(b.path, 0.02); b.x = s0[0]; b.z = s0[1]; b.y = lv + b.path.h + 10; b.vx = (s1[0] - s0[0]) / (0.02 * b.dur); b.vz = (s1[1] - s0[1]) / (0.02 * b.dur); b.vy = 0;
  };
  const at = (P, u) => { const q = 1 - u; return [q * q * P.a[0] + 2 * q * u * P.m[0] + u * u * P.c[0], q * q * P.a[1] + 2 * q * u * P.m[1] + u * u * P.c[1]]; };
  return {
    birds,
    step(dt) {
      const dips = [], k = 6, out = [];
      for (const b of birds) {
        let tx = b.x, ty = lv + 14, tz = b.z;
        if (!b.path) { b.wait -= dt; if (b.wait <= 0) newPass(b); }
        if (b.path) {
          b.t += dt; const u = Math.min(1, b.t / b.dur), p = at(b.path, u); tx = p[0]; tz = p[1];
          let y = lv + b.path.h + 10 * Math.pow(Math.abs(u - 0.5) * 2, 3);
          for (const d of b.dips) { const w = Math.exp(-Math.pow((u - d.at) / 0.06, 2)); y -= (y - (lv - 0.3)) * w; if (u >= d.at - 0.05) d.armed = true; }
          ty = y; if (u >= 1) { b.path = null; b.wait = (12 + 28 * R()) / Math.max(0.25, density); }
        }
        /* critically damped toward the target: no snap, no overshoot */
        for (const [p, v, t, kk] of [['x', 'vx', tx, k], ['y', 'vy', ty, 2.5 * k], ['z', 'vz', tz, k]]) { const a = kk * kk * (t - b[p]) - 2 * kk * b[v]; b[v] += a * dt; b[p] += b[v] * dt; }
        if (b.y < lv + 0.03) { b.y = lv + 0.03; b.vy = Math.max(0, b.vy); }
        /* the dip touches the water where the bird is: one ring per dip */
        for (const d of b.dips) if (d.armed && !d.done && b.y < lv + 0.15) { d.done = true; dips.push({ x: b.x, z: b.z, r: 0.6, power: 0.9 }); }
        if (Math.hypot(b.vx, b.vz) > 0.2) b.yaw = Math.atan2(b.vx, b.vz);
        out.push({ x: b.x, y: b.y, z: b.z, yaw: b.yaw, pass: b.pass, flying: !!b.path });
      }
      return { birds: out, dips };
    },
  };
}
