// land-masks.js: THE CPU TWIN OF THE KLEIN LAND'S EIGHT LAYER MASKS. grass, dirt, rock, moss, snow, broken rock (steep), rubble (mid slope) and scree aprons (the foot of a cliff). Every number below is that file's own formula, line by line (the "SLOPE BANDS" block and the large-variation zones it reads), so a row on the page reads the weight the pixel under it shows. carpet-land-follow.js is the older twin (rock by 1 - ny, rounds 1 and 2: grass and moss only); it knows nothing of the slope bands, so the loose layers are only here. Pure JS (Node, a worker or the page). The noise is MaterialX Perlin (three's mx_noise_float), ported exactly in carpet-land-follow.js (mxPerlin3). values() the live knobs, seed, picked); knobs / seed the same as plain data (a node test, a saved scene) have { broken, rubble, scree, snow } 0 or 1: whether the land picked that layer's set (the shader's haveX / haveS); unset: scree + rubble + broken + 0.6 x bare rock (the stones the picture shows lying on the land) M.slope(x, z) { deg, ny, fx, fz } the ground's slope from its own heights (fx, fz: the unit fall direction on the ground) Not mirrored: the coast (a sea level's beach and shingle are drawn over these weights; rocks keep out of the water by the carpets' own water rule).
import { mxPerlin3 } from '../recipes/carpet-land-follow.js';

/* the knobs the masks read, with the shader's own defaults */
export const KNOB_DEF = {
  dirt: 0.5, moss: 0.4, rock: 1, patch: 24, vary: 1, varyScale: 455, grassMax: 38, rockCover: 0.75, cliffAt: 55, steepAt: 35, midAt: 20, bBroken: 1, bRubble: 1, bScree: 0.8,
  snow: 0.9, snowLine: 99999, snowBand: 87, snowUp: 0.55, snowShed: 90, snowSoft: 1, snowDrift: 0, snowWind: 45,
};
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
const RAD = 57.29578;

export const LAND_TWIN = {
  klein: null, means: null,
  set(K) { this.klein = K ?? null; this.means = null; },
  clear(K) { if (!K || this.klein === K) { this.klein = null; this.means = null; } },
  /** the rock layers' mean colours (linear rgb) once the texture-set index is read: { rock, broken, rubble, scree, dirt, grass } */
  setMeans(m) { this.means = m ?? null; },
};

export function createLandMasks(o = {}) {
  const H = o.heightAt ?? (() => 0), e = o.e ?? 1, kv = o.klein?.values?.() ?? o.knobs ?? {}, K = { ...KNOB_DEF, ...kv };
  const seed = +(o.klein?.seed ?? o.seed ?? 0) || 0, sd = (seed * 17.31) % 97, pk = o.klein?.picked ?? null;
  const have = { broken: o.have?.broken ?? (pk ? (pk.broken ? 1 : 0) : 1), rubble: o.have?.rubble ?? (pk ? (pk.rubble ? 1 : 0) : 1), scree: o.have?.scree ?? (pk ? (pk.scree ? 1 : 0) : 1), snow: o.have?.snow ?? (pk ? (pk.snow ? 1 : 0) : 1) };
  const nz = mxPerlin3, vs = K.varyScale;
  const W = { grass: 0, dirt: 0, rock: 0, moss: 0, snow: 0, broken: 0, rubble: 0, scree: 0, ny: 1, ang: 0, y: 0 };
  let lx = NaN, lz = NaN;
  function weights(x, z, out = W) {
    if (out === W && x === lx && z === lz) return W;
    if (out === W) { lx = x; lz = z; }
    const y = H(x, z), dx = (H(x + e, z) - H(x - e, z)) / (2 * e), dz = (H(x, z + e) - H(x, z - e)) / (2 * e), ny = 1 / Math.sqrt(1 + dx * dx + dz * dz), nx = -dx * ny, nzz = -dz * ny;
    const pnx = x + sd, pnz = z + sd * 1.7;
    /* the slope angle, broken by two noises (the edges wander, never a contour line) and the bands */
    const ang = Math.acos(cl(ny, 0, 1)) * RAD + nz(pnx / 23, 0, pnz / 23) * 5 + nz(pnx / 6.5, 0, pnz / 6.5) * 2;
    const bCliff = ss(K.cliffAt - 3, K.cliffAt + 3, ang), sUp = ss(K.steepAt - 3, K.steepAt + 3, ang), bSteep = sUp * (1 - bCliff), bMid = ss(K.midAt - 3, K.midAt + 3, ang) * (1 - sUp);
    /* grass holds the slopes: under grassMax, and on the ledges (strips by altitude) up to near the cliff angle */
    const gHold = 1 - ss(K.grassMax - 5, K.grassMax + 8, ang), gLedge = ss(0.52, 0.76, nz(x / 17 + sd, y / 1.9, z / 17 + sd * 0.7) * 0.5 + 0.5) * (1 - ss(K.cliffAt - 8, K.cliffAt + 2, ang)) * 0.9, gKeep = Math.max(gHold, gLedge), gMul = 1 - gKeep;
    const wRock0 = Math.min(1, bCliff * K.rock * K.rockCover * (1 - gKeep * 0.6)), rockish = Math.min(1, (bCliff + bSteep) * K.rock * K.rockCover * gMul);
    /* the fall line and the scree's tongues down it */
    let fdx = nx + 1e-4, fdz = nzz; const fl = Math.hypot(fdx, fdz) || 1; fdx /= fl; fdz /= fl;
    const fu = pnx * fdx + pnz * fdz, fv = pnx * -fdz + pnz * fdx, fan = nz(fu / 70, 0.37, fv / 10) * 0.5 + 0.5;
    /* the large-variation zones (altitude stands in for a cliff above) */
    const vpx = x + sd * 3.1, vpy = y * 1.6, vpz = z + sd * 1.3, zn = (a, b, c, sc, ox, oy, oz) => cl(nz(a / sc + ox, b / sc + oy, c / sc + oz) * 0.5 * 1.9 + 0.5, 0, 1);
    const z2 = zn(vpx, vpy, vpz, vs * 0.63, 17.3, 3.1, 9.7), z4 = zn(vpx, vpy, vpz, vs * 1.7, 41, 7, 3), vMoss = Math.max(1 + (z4 - 0.5) * 2 * K.vary, 0), cliffNear = 0.35 + ss(0.35, 0.65, z2) * 0.65;
    const wBroken0 = bSteep * K.rock * K.rockCover * gMul * K.bBroken * have.broken;
    const rubP = ss(0.38, 0.62, nz(pnx / (K.patch * 0.55) + 13, 0, pnz / (K.patch * 0.55) + 29) * 0.5 + 0.5), wRubble0 = bMid * rubP * K.bRubble * have.rubble * (1 - bCliff);
    const wScree0 = ss(5, 11, ang) * (1 - ss(27, 36, ang)) * ss(0.52, 0.72, fan) * cliffNear * K.bScree * have.scree;
    /* snow: by height (the line wobbles), by up-facing, by the lee of the wind */
    const wob = (nz(pnx / 37, 0, pnz / 37) * (K.snowBand * 0.45) + nz(pnx / 9, 0, pnz / 9) * (K.snowBand * 0.12)) * K.snowSoft, wr = K.snowWind * 0.0174533, lee = (fdx * Math.sin(wr) + fdz * Math.cos(wr)) * ss(3, 14, ang) * K.snowDrift;
    const line = K.snowLine - lee * K.snowBand * 1.5, hS = ss(line, line + K.snowBand * (0.5 + K.snowSoft * 0.5), y + wob), snowUpT = K.snowUp - lee * 0.3, shed = 1 - ss(K.snowShed - 14, K.snowShed, ang);
    const up = ss(snowUpT - 0.12, snowUpT + 0.14, ny), thin = ss(0.05, 0.4, ny - snowUpT), wSnow0 = hS * up * shed * K.snow * have.snow, wSnow = wSnow0 * (0.55 + thin * 0.45), wRock = wRock0 * (1 - wSnow);
    const nD = (nz(pnx / K.patch, 0, pnz / K.patch) * 0.5 + 0.5) * 0.75 + (nz(pnx / (K.patch * 0.31), 0, pnz / (K.patch * 0.31)) * 0.5 + 0.5) * 0.25, nM = nz(pnx / (K.patch * 0.45) + 31, 0, pnz / (K.patch * 0.45) + 7) * 0.5 + 0.5;
    const th = 1 - K.dirt * 0.5, wDirt = ss(th - 0.12, th + 0.06, nD) * (1 - rockish), wMoss = Math.min(1, ss(0.55, 0.78, nM) * K.moss * vMoss) * (1 - rockish) * (1 - wDirt) * Math.max(ny, 0);
    const rest = 1 - wSnow, sumX = wBroken0 + wRubble0 + wScree0, restX = 1 - cl(sumX, 0, 1), wGrass = cl(1 - wRock - wDirt - wMoss, 0, 1), wsum = Math.max(wGrass + wDirt + wRock + wMoss, 1e-4);
    const thru = wRock0 * wSnow * (1 - thin) * 0.5, rx = rest * restX, wsx = Math.max(cl(sumX, 0, 1), 1e-4), wsx2 = Math.max(sumX, 1e-4);
    out.grass = (wGrass / wsum) * rx; out.dirt = (wDirt / wsum) * rx; out.rock = (wRock / wsum) * rx + thru; out.moss = (wMoss / wsum) * rx; out.snow = wSnow - thru;
    out.broken = (wBroken0 / wsx2) * wsx * rest; out.rubble = (wRubble0 / wsx2) * wsx * rest; out.scree = (wScree0 / wsx2) * wsx * rest;
    out.ny = ny; out.ang = ang; out.y = y; return out;
  }
  const loose = (x, z) => { const w = weights(x, z); return Math.min(1, w.scree + w.rubble + w.broken + 0.6 * w.rock); };
  /** the ground's own slope there (heights at +-e, the mesh's grid): degrees, the normal's y, the unit fall direction */
  function slope(x, z) { const dx = (H(x + e, z) - H(x - e, z)) / (2 * e), dz = (H(x, z + e) - H(x, z - e)) / (2 * e), g = Math.hypot(dx, dz) || 1e-9; return { deg: Math.atan(g) * RAD, ny: 1 / Math.sqrt(1 + g * g), fx: -dx / g, fz: -dz / g }; }
  return { K, seed, have, key: JSON.stringify([K, seed, have]), weights: (x, z) => ({ ...weights(x, z, {}) }), weightsInto: (x, z, out) => weights(x, z, out), loose, slope };
}
