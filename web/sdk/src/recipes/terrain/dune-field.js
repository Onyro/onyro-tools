// dune-field.js: THE DUNE LAB HEIGHT FIELD AS A LAND BASE. 2012; the 110 surveyed dunes averaged 4.7 m high at 134.1 m spacing) with an artistic taller variant (Namib, 1.65x). Crescents join along linked crests, horns taper into flat pans, a long stoss ramp climbs to a short slip face, side lobes break the windward face. This file is that function, line for line, made ours: same hash, same value noise, same numbers; Pure JS, no three.js: the land brush reads it as a SHAPE style (land-brush.js SHAPES), so the land tiles, the carpets, the physics walk, the pads and Burrow all read the same height through landBrush.heightAt. No second terrain engine and no far panels: our land tiles stream it near to far. No raw LiDAR was imported, no outside code (Sand Sim Racing is an idea only).
const sm = (x, a, b) => { if (x <= a) return 0; if (x >= b) return 1; const t = (x - a) / (b - a); return t * t * (3 - 2 * t); };
const imul = Math.imul;

/* a hash of two ints and a seed, -1.. 1 */
export function landHash(i, j, seed) {
  let h = imul(i, 1597334677) ^ imul(j, 3812015801) ^ seed;
  h = imul(h ^ (h >>> 16), 0x7feb352d); h = imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
export function field(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z);
  let a = x - i, b = z - j; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b);
  return (1 - b) * ((1 - a) * landHash(i, j, seed) + a * landHash(i + 1, j, seed)) + b * ((1 - a) * landHash(i, j + 1, seed) + a * landHash(i + 1, j + 1, seed));
}

/* the two presets: 1.65x, another seed, the oblique secondary ridges) */
export const DUNE_PRESETS = {
  'white-sands': { name: 'White Sands', style: 0, spacing: 134.1, skew: 0.43, horn: 24, join: 0.07, joinGain: 0.79, relief: 0.34, scale: 1 },
  namib: { name: 'Namib tall crescents', style: 1, spacing: 134.1, skew: 0.43, horn: 17, join: 0.52, joinGain: 0.44, relief: 0.34, scale: 1.65 },
};
const K = (key, label, min, max, step, unit, desc, words) => ({ key, label, min, max, step, ...(unit ? { unit } : {}), desc, words });
/* the knobs: A key left out takes the preset's own. */
export const DUNE_KNOBS = [
  K('relief', 'Dune height', 0.05, 1, 0.005, '', 'how tall the dunes stand (the terrain relief; 0.34 is the surveyed 4.7 m average)', ['taller dunes', 'lower dunes', 'bigger dunes']),
  K('angle', 'Wind angle', -180, 180, 1, 'deg', 'turns the whole dune field (0 is the default wind: crests run across a wind from the north-west)', ['wind direction', 'turn the dunes']),
  K('spacing', 'Spacing', 60, 260, 0.5, 'm', 'the distance from one dune row to the next (134 m on the surveyed field)', ['dunes closer together', 'dunes further apart']),
  K('skew', 'Crest skew', 0, 0.9, 0.01, '', 'how far each crescent leans along its crest', ['lopsided dunes', 'symmetrical dunes']),
  K('horn', 'Horn length', 6, 44, 0.5, 'm', 'how far the horns of a crescent reach down the wind', ['long horns', 'short horns']),
  K('join', 'Joining', 0, 1, 0.01, '', 'how much neighbouring crescents run together into linked crests rather than standing apart', ['linked crests', 'separate dunes']),
  K('seed', 'Seed', 0, 999, 1, '', 'another field of the same kind (0 is the first)', ['another desert']),
];
const DEFAULTS = (preset) => ({ preset: DUNE_PRESETS[preset] ? preset : 'white-sands' });
/* the knobs of a land record resolved against a preset: a number inside its range or the preset's own; angle and seed default to 0 */
export function duneKnobs(src = {}, presetId = 'white-sands') {
  const P = DUNE_PRESETS[src.preset ?? presetId] ?? DUNE_PRESETS['white-sands'], o = { ...DEFAULTS(src.preset ?? presetId) }, pick = (k, d) => { const s = DUNE_KNOBS.find((q) => q.key === k), v = src['dune' + k[0].toUpperCase() + k.slice(1)] ?? src[k]; return Number.isFinite(+v) && v !== null && v !== '' ? Math.min(s.max, Math.max(s.min, +v)) : d; };
  o.relief = pick('relief', P.relief); o.angle = pick('angle', 0); o.spacing = pick('spacing', P.spacing); o.skew = pick('skew', P.skew); o.horn = pick('horn', P.horn); o.join = pick('join', P.join); o.seed = Math.round(pick('seed', 0));
  return o;
}
export const duneKey = (k) => [k.preset, k.relief, k.angle, k.spacing, k.skew, k.horn, k.join, k.seed].join('|');

export function duneHeight(knobs = {}) {
  const o = knobs.preset && knobs.spacing != null && knobs.join != null ? knobs : duneKnobs(knobs), P = DUNE_PRESETS[o.preset], style = P.style, relief = o.relief, scale = P.scale, SP = o.spacing, JG = P.joinGain;
  const a = (o.angle * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), turned = o.angle !== 0;
  const k = style * 1013 + o.seed * 7919;
  return function dune(x, z) {
    let wx = -0.8 * x + 0.6 * z, cx = 0.6 * x + 0.8 * z;
    if (turned) { const w = wx * ca - cx * sa, c = wx * sa + cx * ca; wx = w; cx = c; }
    const wind = wx / scale, cross = cx / scale;
    // Broad corridors of sand. Drift changes smoothly across several adjacent dunes.
    const corridor = field(wind / 404, cross / 272, k + 74);
    const axis = wind + field(wind / 358, cross / 193, k + 1) * 30 + 11 * corridor;
    const drift = cross + field(wind / 201, cross / 187, k + 105) * 17;
    const row = Math.round(axis / SP);
    let sand = 0;
    for (let r = row - 1; r <= row + 1; r++) {
      const front = SP * r + 39 * landHash(r, 5, k + 17);
      const local = axis - front;
      if (local < -155 || local > 91) continue;
      // Connected crescents. Jittered horn stations are shared by neighbouring arcs.
      const length = 93 + 25 * landHash(r, 6, k + 19);
      const along = drift / length + landHash(r, 7, k + 23);
      let j = Math.floor(along);
      const station = (i) => i + 0.22 * landHash(r, i, k + 29);
      if (along < station(j)) j--; else if (along >= station(j + 1)) j++;
      const left = station(j), right = station(j + 1);
      const t = (along - left) / (right - left), s = t * t * (3 - 2 * t);
      const ha = landHash(r, j, k + 31), hb = landHash(r, j + 1, k + 31);
      const joinWeight = sm(Math.min(t, 1 - t), 0, 0.25);
      const c = t < 0.5 ? j : j + 1;
      const varied = (seed) => landHash(r, c, seed + 7) * (1 - joinWeight) + landHash(r, j, seed) * joinWeight;
      const skew = o.skew * varied(k + 106);
      const u = 2 * (t + skew * t * (1 - t)) - 1, arc = 1 - u * u;
      const horn = (o.horn + 10 * varied(k + 37) + 4 * corridor) * Math.min(1, length * (right - left) / 86);
      const wander = field(r * 81, cross / 154, k + 41);
      const curl = field(r * 17, cross / 38, k + 109) * 4.5 + field(r * 13, cross / 17, k + 113) * 1.23;
      const end = arc < 0.45 ? arc / 0.45 : 1;
      const roundArc = arc * end * (2 - end);
      const slip = 16 * wander + 18 * (ha + (hb - ha) * s) + 24 - horn * roundArc + curl;
      const alongSlope = (18 * (hb - ha) * 6 * t * (1 - t) + 4 * horn * u * (1 + skew * (1 - 2 * t)) * (4 * end - 3 * end * end)) / (length * (right - left));
      const dist = local - slip;
      // Long shallow stoss ramp, short lee slope. Taper along the horns into a flat pan.
      const height = Math.max(2.1, 5.6 + 1.67 * varied(k + 43) + 1.15 * wander + 0.85 * field(r * 71, cross / 54, k + 11));
      const join = o.join + JG * sm(field(r * 8, cross / 190, k + 47) + corridor * 0.38, -0.16, 0.83);
      const tip = join + (1 - join) * sm(arc, 0.055, 0.92);
      const gap = sm(field(r * 37, cross / 160, k + 53), -0.91, -0.44);
      const H = height * tip * gap * relief / 0.34 * (1 + 0.18 * corridor);
      if (H < 0.00001) continue;
      const ramp = Math.max(32, 79 + 20 * varied(k + 61) + 5 * (height - 4.7)) * (0.49 + 0.51 * tip) * (1 + 0.18 * u * skew * joinWeight);
      const lee = H * Math.sqrt(1 + Math.min(1.44, alongSlope * alongSlope) * 0.81) / 0.62487;
      // Round the brink and toe over a fraction of a metre.
      const f = Math.max(0, Math.min(1, 1 + dist / ramp));
      const stoss = H * f * f * (2.64 - 1.64 * f);
      const fall = H - dist * H / lee, soft = Math.min(0.48, H * 0.35);
      const crest = Math.min(stoss, fall) - Math.max(0, soft - Math.abs(stoss - fall)) ** 2 / (4 * soft);
      const h = dist < 0 ? Math.max(0, crest) : Math.max(0, crest) + Math.max(0, soft - Math.abs(crest)) ** 2 / (4 * soft);
      // Side lobes break a long windward face. Pinch them off at the horn stations.
      const spur = sm(arc, 0.18, 0.79) * sm(varied(k + 93), -0.65, 0.24);
      const lip = dist + 39 + 16 * varied(k + 87) - 11 * u * u;
      const height2 = H * 0.37 * spur;
      const spurHeight = lip < 0 ? height2 * Math.max(0, 1 + lip / 31) ** 2 : Math.max(0, height2 - 0.49 * lip / Math.sqrt(1 + alongSlope * alongSlope));
      const apron = sm(local, -155, -120) * (1 - sm(local, 73, 91));
      const dn = (h + spurHeight) * apron;
      const merge = Math.max(0, Math.min(0.8, dn, sand) - Math.abs(dn - sand));
      sand = Math.max(sand, dn) + 0.3 * merge * merge;
    }
    // In the taller variant, a secondary oblique wind builds large intersecting arms.
    if (style) {
      const fold = field(wind / 106, cross / 183, 1329 + o.seed * 7919);
      const p = (0.52 * axis + 0.855 * drift + 33 * fold) / 188;
      const t = p - Math.floor(p);
      const spine = sm(t, 0.04, 0.89) * (1 - sm(t, 0.89, 0.999));
      const strength = sm(field(wind / 336, cross / 417, 1457 + o.seed * 7919), -0.63, 0.48);
      sand += relief / 0.34 * strength * spine * (6.2 + 3.1 * fold);
    }
    return scale * (sand + 0.85 * field(x / 283, z / 241, k + 73) + 0.14 * field(x / 53, z / 61, k + 79));
  };
}
/*
 * the field as the land's base:
 * stands above the ground).
 */
export const duneLift = (presetId) => (DUNE_PRESETS[presetId] ?? DUNE_PRESETS['white-sands']).scale;
export const duneShape = (lfKnobs = {}, presetId = 'white-sands') => { const k = duneKnobs(lfKnobs, presetId), f = duneHeight(k), lift = duneLift(k.preset); return { heightAt: (x, z) => f(x, z) + lift }; };
