// bodies.js: The skeleton, every clip (walk, stroll, stand, talk, browse, phone, sit, sit on the ground, cycle, walk and stand with an umbrella) baked to a bone-matrix texture, and the bodies (near and mid detail) with every clothing layer, plus the bicycle. Pure JS (no three.js) up to the geometry helpers, so the bake can be checked in Node. Frames: +z forward, +y up, +x the person's left. Metres. The root is on the ground between the feet. Methods only (no code taken): gait timing and joint ranges from clinical gait analysis (Perry, "Gait Analysis"), two-bone IK, linear blend skinning with a bone texture (vertex animation textures).

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const deg = Math.PI / 180;

// ---------------------------------------------------------------- vectors and quaternions (arrays)
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vlerp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const V = { add, sub, mul, dot, cross, len, norm, vlerp };

const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qax = (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; };
const qx = a => qax([1, 0, 0], a), qy = a => qax([0, 1, 0], a), qz = a => qax([0, 0, 1], a);
const Q0 = [0, 0, 0, 1];
function qrot(q, v) {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
function qslerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const bb = d < 0 ? (d = -d, b.map(v => -v)) : b;
  if (d > 0.9995) { const r = a.map((v, i) => lerp(v, bb[i], t)); const l = Math.hypot(...r); return r.map(v => v / l); }
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return a.map((v, i) => v * wa + bb[i] * wb);
}
function qmat(q) {
  const [x, y, z, w] = q;
  return [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
}
function matq(m) { /* rotation matrix (rows) to quaternion */
  const tr = m[0][0] + m[1][1] + m[2][2]; let x, y, z, w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (m[2][1] - m[1][2]) / s; y = (m[0][2] - m[2][0]) / s; z = (m[1][0] - m[0][1]) / s; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; w = (m[2][1] - m[1][2]) / s; x = s / 4; y = (m[0][1] + m[1][0]) / s; z = (m[0][2] + m[2][0]) / s; }
  else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; w = (m[0][2] - m[2][0]) / s; x = (m[0][1] + m[1][0]) / s; y = s / 4; z = (m[1][2] + m[2][1]) / s; }
  else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; w = (m[1][0] - m[0][1]) / s; x = (m[0][2] + m[2][0]) / s; y = (m[1][2] + m[2][1]) / s; z = s / 4; }
  const l = Math.hypot(x, y, z, w); return [x / l, y / l, z / l, w / l];
}
// rotation taking frame (dirA, sideA) to frame (dirB, sideB); side vectors are orthogonalised against dir
function qframes(dA, sA, dB, sB) {
  const f = (d, s) => { d = norm(d); s = norm(sub(s, mul(d, dot(s, d)))); return [d, s, cross(d, s)]; };
  const A = f(dA, sA), B = f(dB, sB);
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] = B[0][i] * A[0][j] + B[1][i] * A[1][j] + B[2][i] * A[2][j];
  return matq(m);
}
export const Qt = { qmul, qax, qx, qy, qz, qrot, qslerp };

// ---------------------------------------------------------------- skeleton
export const B = { PELVIS: 0, SPINE: 1, CHEST: 2, NECK: 3, HEAD: 4, THIGH_L: 5, SHIN_L: 6, FOOT_L: 7, TOE_L: 8, THIGH_R: 9, SHIN_R: 10, FOOT_R: 11, TOE_R: 12,
  UARM_L: 13, FARM_L: 14, HAND_L: 15, UARM_R: 16, FARM_R: 17, HAND_R: 18 };
export const NB = 19;
// keypoints baked after the bone matrices (for far cards and ground shadows)
export const KP = ['headC', 'neck', 'pelvis', 'kneeL', 'ankleL', 'toeL', 'kneeR', 'ankleR', 'toeR', 'elbowL', 'handL', 'elbowR', 'handR', 'shoulderL', 'shoulderR', 'hipL', 'hipR', 'headTop'];
export const NK = KP.length;
export const TEX_W = NB * 3 + NK;

// Rest joints of the adult (masculine) template, 1.76 m; mirrored for the right side (x < 0).
const BASE = {
  pelvis: [0, 0.975, 0], spine: [0, 1.085, -0.01], chest: [0, 1.27, -0.018], neck: [0, 1.485, -0.012], head: [0, 1.57, 0.0], headC: [0, 1.655, 0.018], headTop: [0, 1.76, 0.01],
  hip: [0.092, 0.925, 0.0], knee: [0.098, 0.505, 0.012], ankle: [0.102, 0.085, -0.028], heel: [0.102, 0.0, -0.078], ball: [0.108, 0.026, 0.122], toe: [0.11, 0.02, 0.19],
  shoulder: [0.184, 1.445, -0.018], elbow: [0.21, 1.162, -0.045], wrist: [0.226, 0.905, -0.01], hand: [0.229, 0.828, 0.0], handTip: [0.232, 0.725, 0.012],
};
const HEADPTS = ['head', 'headC', 'headTop'];
const SIDED = ['hip', 'knee', 'ankle', 'heel', 'ball', 'toe', 'shoulder', 'elbow', 'wrist', 'hand', 'handTip'];

// templates: 0 adult (masculine build), 1 adult (feminine build), 2 child (~8 years)
export const TEMPLATES = [
  { name: 'adult-m', height: 1.76, body: p => p, head: 1.0, shoulderX: 1.0, hipX: 1.0, girth: { torso: 1.0, chestF: 0, hipsF: 0, waist: 1.0 } },
  { name: 'adult-f', height: 1.645, body: p => mul(p, 0.935), head: 0.965, shoulderX: 0.9, hipX: 1.06, girth: { torso: 0.92, chestF: 1, hipsF: 1, waist: 0.86 } },
  { name: 'child', height: 1.22, body: p => mul(p, 0.66), head: 0.87, shoulderX: 0.95, hipX: 0.95, girth: { torso: 0.95, chestF: 0, hipsF: 0, waist: 1.02 } },
];

export function restJoints(ti) {
  const T = TEMPLATES[ti], R = {};
  for (const [k, p0] of Object.entries(BASE)) {
    let p = [...p0];
    if (k === 'shoulder' || k === 'elbow' || k === 'wrist' || k === 'hand' || k === 'handTip') p[0] *= T.shoulderX;
    if (k === 'hip' || k === 'knee' || k === 'ankle' || k === 'heel' || k === 'ball' || k === 'toe') p[0] *= T.hipX * (k === 'hip' ? 1 : 0.97 + 0.03 * T.hipX);
    R[k] = T.body(p);
  }
  // the head is scaled about the neck after the body
  const n = R.neck;
  for (const k of HEADPTS) R[k] = add(n, mul(sub(BASE[k], BASE.neck), T.head)); /* head size is absolute (children's heads are big) */
  for (const k of SIDED) { R[k + 'L'] = R[k]; R[k + 'R'] = [-R[k][0], R[k][1], R[k][2]]; }
  R.k = R.hip[1] / BASE.hip[1]; /* leg-length ratio to the adult template */
  R.thigh = len(sub(R.knee, R.hip)); R.shin = len(sub(R.ankle, R.knee));
  R.upper = len(sub(R.elbow, R.shoulder)); R.fore = len(sub(R.wrist, R.elbow));
  return R;
}

// ---------------------------------------------------------------- clips
// S: stride (two steps) per cycle in metres for the adult template (scaled by leg length), T: seconds per cycle.
// loco clips are advanced by distance (phase += speed / stride), so planted feet stay fixed on the ground.
export const CLIPS = [
  { name: 'walk', frames: 32, loco: true, S: 1.42, T: 1.06 },
  { name: 'stroll', frames: 32, loco: true, S: 1.12, T: 1.30 },
  { name: 'stand', frames: 24, T: 6 },
  { name: 'talk', frames: 32, T: 4.4 },
  { name: 'browse', frames: 16, T: 8 },
  { name: 'phone', frames: 16, T: 5 },
  { name: 'sit', frames: 16, T: 6 },
  { name: 'sitGround', frames: 16, T: 7 },
  { name: 'cycle', frames: 24, loco: true, T: 0.95 }, /* one crank turn; the bike's gearing sets the distance */
  { name: 'walkU', frames: 32, loco: true, S: 1.36, T: 1.04 },
  { name: 'standU', frames: 16, T: 6 },
];
// Walking styles (methods: gait variation by build, age and mood). Each multiplies or offsets the even walk; each is baked as its own
// walk and stroll clip with its own stride, so planted feet stay locked. S stride, lean/stoop degrees, arm swing, elbow bend,
// lag (arm swing delay), bob (vertical bounce), yaw/roll/sway (pelvis), counter (shoulder counter-turn), abd (arms out),
// width (step width), toe (toe-out), lift (knee lift in swing), head (chin up < 0 < down), headFwd (head carried forward).
export const STYLES = [
  { name: 'even' },
  { name: 'brisk', S: 1.06, lean: 2, arm: 1.25, elbow: 1.6, bob: 1.1, head: -1.5 },
  { name: 'loose', lean: -1.5, arm: 0.95, lag: 0.07, bob: 0.85, roll: 1.4, counter: 1.3, abd: 1.4, head: 2 },
  { name: 'swagger', yaw: 1.7, counter: 1.6, abd: 1.8, toe: 2, width: 1.35, arm: 1.1, bob: 0.9, head: -2 },
  { name: 'bouncy', S: 0.94, bob: 1.6, lift: 1.4, arm: 1.1, elbow: 1.3 },
  { name: 'older', S: 0.8, stoop: 9, headFwd: 8, arm: 0.5, elbow: 1.5, bob: 0.6, width: 1.3, toe: 1.6, lift: 0.7, head: 4 },
  { name: 'sway', roll: 1.9, sway: 1.35, width: 0.6, abd: 0.4, arm: 0.9, yaw: 0.9, head: -1 },
];
for (let i = 1; i < STYLES.length; i++) {
  const m = STYLES[i].S || 1;
  CLIPS.push({ name: 'walk' + i, frames: 32, loco: true, S: 1.42 * m, T: 1.06 * Math.sqrt(m), style: i, base: 'walk' }, { name: 'stroll' + i, frames: 32, loco: true, S: 1.12 * m, T: 1.30 * Math.sqrt(m), style: i, base: 'stroll' });
}
export const CLIP = Object.fromEntries(CLIPS.map((c, i) => [c.name, i]));
export const locoClips = st => st ? { walk: CLIP['walk' + st], stroll: CLIP['stroll' + st] } : { walk: CLIP.walk, stroll: CLIP.stroll };

export const ROWS_PER_TEMPLATE = CLIPS.reduce((a, c) => a + c.frames, 0);
CLIPS.reduce((row, c) => { c.row = row; return row + c.frames; }, 0);
export const SEAT_H = 0.45; /* seat height the sit clip is baked for (root on the ground) */
export const BIKE = { wheel: 0.34, bb: [0, 0.29, 0], rear: [0, 0.34, -0.42], front: [0, 0.34, 0.62], saddle: [0, 0.885, -0.215], crank: 0.17, gear: 2.4 };

// stride and period of a clip for a template (scaled by leg length; children step quicker)
const GAIT = new Map();
export function gait(ti, ci) {
  const key = ti * 64 + ci; let g = GAIT.get(key); if (!g) GAIT.set(key, g = gait0(ti, ci)); return g;
}
function gait0(ti, ci) {
  const c = CLIPS[ci], k = restJoints(ti).k;
  if (!c.loco) return { S: 0, T: c.T };
  if (c.name === 'cycle') return { S: TAU * BIKE.wheel * BIKE.gear * k, T: c.T };
  return { S: c.S * k, T: c.T * Math.sqrt(k) };
}

// ---------------------------------------------------------------- pose solver
// A pose spec: pelvis { p, q }, spine/chest/neck/head rotations (model space), legs { L, R } as { ankle, pitch, toe, yaw, pole },
// arms { L, R } as FK { flex, abd, elbow, wrist, twist } relative to the chest, or IK { target, pole, wrist }.
function ik2(A, T, l1, l2, pole) {
  let D = sub(T, A), d = len(D); const u = norm(D);
  d = clamp(d, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995);
  let v = sub(pole, mul(u, dot(pole, u))); if (len(v) < 1e-5) v = [0, 0, 1]; v = norm(v);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const K = add(A, add(mul(u, a), mul(v, h)));
  const E = add(A, mul(u, d));
  return { K, E, N: norm(cross(u, v)) };
}

export function solvePose(R, spec) {
  const P = new Array(NB), Qs = new Array(NB), kp = {};
  const place = (b, parent, restB, restParent) => add(P[parent], qrot(Qs[parent], sub(restB, restParent)));
  P[B.PELVIS] = spec.pelvis.p; Qs[B.PELVIS] = spec.pelvis.q;
  Qs[B.SPINE] = spec.spine; P[B.SPINE] = place(B.SPINE, B.PELVIS, R.spine, R.pelvis);
  Qs[B.CHEST] = spec.chest; P[B.CHEST] = place(B.CHEST, B.SPINE, R.chest, R.spine);
  Qs[B.NECK] = spec.neck; P[B.NECK] = place(B.NECK, B.CHEST, R.neck, R.chest);
  Qs[B.HEAD] = spec.head; P[B.HEAD] = place(B.HEAD, B.NECK, R.head, R.neck);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1, L = spec.legs[s];
    const T = s === 'L' ? B.THIGH_L : B.THIGH_R;
    const hip = add(P[B.PELVIS], qrot(Qs[B.PELVIS], sub(R['hip' + s], R.pelvis)));
    const { K, E, N } = ik2(hip, L.ankle, R.thigh, R.shin, L.pole || [0, 0, 1]);
    const restN = norm(cross(norm(sub(R['ankle' + s], R['hip' + s])), [0, 0, 1]));
    P[T] = hip; Qs[T] = qframes(sub(R['knee' + s], R['hip' + s]), restN, sub(K, hip), N);
    P[T + 1] = K; Qs[T + 1] = qframes(sub(R['ankle' + s], R['knee' + s]), restN, sub(E, K), N);
    P[T + 2] = E; Qs[T + 2] = qmul(qy(sg * (L.yaw ?? 6 * deg)), qx(-L.pitch));
    Qs[T + 3] = qmul(qy(sg * (L.yaw ?? 6 * deg)), qx(-(L.toe ?? L.pitch)));
    P[T + 3] = add(E, qrot(Qs[T + 2], sub(R['ball' + s], R['ankle' + s])));
    kp['hip' + s] = hip; kp['knee' + s] = K; kp['ankle' + s] = E; kp['toe' + s] = add(P[T + 3], qrot(Qs[T + 3], sub(R['toe' + s], R['ball' + s])));
    // arms
    const U = s === 'L' ? B.UARM_L : B.UARM_R, A = spec.arms[s];
    const sh = add(P[B.CHEST], qrot(Qs[B.CHEST], sub(R['shoulder' + s], R.chest)));
    P[U] = sh;
    if (A.target) {
      const { K: El, E: Wr, N: An } = ik2(sh, A.target, R.upper, R.fore, A.pole);
      const restA = norm(cross(norm(sub(R['wrist' + s], R['shoulder' + s])), [0, 0, -1]));
      Qs[U] = qframes(sub(R['elbow' + s], R['shoulder' + s]), restA, sub(El, sh), An);
      P[U + 1] = El; Qs[U + 1] = qframes(sub(R['wrist' + s], R['elbow' + s]), restA, sub(Wr, El), An);
      P[U + 2] = Wr; Qs[U + 2] = A.hand || qmul(Qs[U + 1], qx(-(A.wrist || 0)));
    } else {
      Qs[U] = qmul(Qs[B.CHEST], qmul(qx(-A.flex), qmul(qz(sg * A.abd), qy(sg * (A.twist || 0)))));
      P[U + 1] = add(sh, qrot(Qs[U], sub(R['elbow' + s], R['shoulder' + s])));
      Qs[U + 1] = qmul(Qs[U], qx(-A.elbow));
      P[U + 2] = add(P[U + 1], qrot(Qs[U + 1], sub(R['wrist' + s], R['elbow' + s])));
      Qs[U + 2] = qmul(Qs[U + 1], qmul(qx(-(A.wrist || 0)), qz(sg * (A.wristSide || 0))));
    }
    kp['shoulder' + s] = sh; kp['elbow' + s] = P[U + 1]; kp['hand' + s] = add(P[U + 2], qrot(Qs[U + 2], sub(R['hand' + s], R['wrist' + s])));
  }
  kp.headC = add(P[B.HEAD], qrot(Qs[B.HEAD], sub(R.headC, R.head)));
  kp.headTop = add(P[B.HEAD], qrot(Qs[B.HEAD], sub(R.headTop, R.head)));
  kp.neck = P[B.NECK]; kp.pelvis = P[B.PELVIS];
  // skin matrices S = [R | p - R rest]
  const rest = [R.pelvis, R.spine, R.chest, R.neck, R.head, R.hipL, R.kneeL, R.ankleL, R.ballL, R.hipR, R.kneeR, R.ankleR, R.ballR,
    R.shoulderL, R.elbowL, R.wristL, R.shoulderR, R.elbowR, R.wristR];
  const S = [];
  for (let b = 0; b < NB; b++) { const m = qmat(Qs[b]), t = sub(P[b], [dot(m[0], rest[b]), dot(m[1], rest[b]), dot(m[2], rest[b])]); S.push(m.map((r, i) => [...r, t[i]])); }
  return { S, kp, P, Q: Qs };
}

// ---------------------------------------------------------------- gait (walk, stroll, walk with umbrella)
// One leg's ankle target at cycle phase u (0 = heel strike). Stance 0..0.62: heel pivot (to 0.12), flat, ball pivot
// (heel off from 0.38). Points on the ground move back at exactly S per cycle in the body frame, so they are fixed in
// the world when the body moves forward S per cycle. Swing 0.62..1: Hermite path that leaves and lands at ground speed.
const ST = 0.62, FLAT0 = 0.12, HEELOFF = 0.38, THS = 13 * deg, TTO = 38 * deg;
function stanceFoot(R, s, u, S) {
  const heel = R['heel' + s], ball = R['ball' + s], ank = R['ankle' + s];
  const dAH = ank[2] - heel[2], zh0 = 0.255 * S - dAH; /* leading heel ~0.36 S ahead at heel strike, the other foot in heel-off behind */
  if (u < FLAT0) {
    const th = THS * (1 - smooth(u / FLAT0)), hp = [ank[0], 0, zh0 - S * u];
    return { ankle: add(hp, qrot(qx(-th), sub(ank, heel))), pitch: th, toe: th };
  }
  if (u < HEELOFF) return { ankle: [ank[0], ank[1], zh0 - S * u + dAH], pitch: 0, toe: 0 };
  const th = -TTO * smooth((u - HEELOFF) / (ST - HEELOFF)), bp = [ank[0], ball[1], zh0 + (ball[2] - heel[2]) - S * u];
  return { ankle: add(bp, qrot(qx(-th), sub(ank, ball))), pitch: th, toe: 0 };
}
function footAt(R, s, u, S, lift = 1) {
  if (u < ST) return { ...stanceFoot(R, s, u, S), stance: 1 };
  const a = stanceFoot(R, s, ST - 1e-6, S), b = stanceFoot(R, s, 0, S), t = (u - ST) / (1 - ST);
  const m = -S * (1 - ST); /* ground speed in the body frame, per unit of swing */
  const h00 = 2 * t ** 3 - 3 * t * t + 1, h10 = t ** 3 - 2 * t * t + t, h01 = -2 * t ** 3 + 3 * t * t, h11 = t ** 3 - t * t;
  const z = h00 * a.ankle[2] + h10 * m * 0.7 + h01 * b.ankle[2] + h11 * m * 0.7;
  const y = lerp(a.ankle[1], b.ankle[1], smooth(t)) + 0.062 * lift * Math.sin(Math.PI * Math.pow(t, 0.8)) * (S / 1.42 * 0.6 + 0.4);
  const x = a.ankle[0] * (1 - 0.06 * Math.sin(Math.PI * t));
  const pitch = lerp(-TTO, THS, smooth(t / 0.62));
  return { ankle: [x, y, z], pitch, toe: lerp(0, pitch, smooth(t / 0.25)) * 0.6 + pitch * 0.4, stance: 0 };
}

function walkPose(R, t, { S, lean = 3 * deg, arm = 16 * deg, umbrella = false, k = R.k, st = {} }) {
  const g = (key, d = 1) => st[key] ?? d;
  const sF = S / 1.42 / k / g('S'); /* stride factor (1 = brisk walk), before the style's stride change */
  const wid = g('width'), lift = g('lift'), bobA = 0.026 * g('bob'), yawA = 4 * deg * g('yaw'), rollA = 2.6 * deg * g('roll'), swayA = 0.016 * g('sway');
  lean = lean + (g('lean', 0) + g('stoop', 0)) * deg;
  const uL = t % 1, uR = (t + 0.5) % 1;
  const fL = footAt(R, 'L', uL, S, lift), fR = footAt(R, 'R', uR, S, lift);
  fL.ankle[0] *= wid; fR.ankle[0] *= wid;
  const yaw = -yawA * sF * Math.cos(TAU * t), roll = rollA * Math.sin(TAU * t) * (0.5 + 0.5 * sF);
  const pq = qmul(qy(yaw), qmul(qz(roll), qx(5 * deg + 1 * deg * Math.cos(2 * TAU * t))));
  const bob = -bobA * k * sF * Math.cos(2 * TAU * t), sway = swayA * k * Math.sin(TAU * t);
  // pelvis height: as high as the stance legs allow (near-straight at heel strike)
  const legL = (R.thigh + R.shin) * 0.988;
  let yb = R.pelvis[1];
  for (let i = 0; i < 24; i++) {
    const tt = i / 24, a = footAt(R, 'L', tt % 1, S, lift), b = footAt(R, 'R', (tt + 0.5) % 1, S, lift);
    a.ankle[0] *= wid; b.ankle[0] *= wid;
    const p = [swayA * k * Math.sin(TAU * tt), 0, 0], q = qmul(qy(-yawA * sF * Math.cos(TAU * tt)), qz(rollA * Math.sin(TAU * tt)));
    for (const [f, s] of [[a, 'L'], [b, 'R']]) {
      if (!f.stance) continue;
      const off = qrot(q, sub(R['hip' + s], R.pelvis)), d = sub(f.ankle, add(p, off));
      const need = Math.sqrt(Math.max(legL * legL - d[0] * d[0] - d[2] * d[2], 0)) + f.ankle[1] - off[1] + bobA * k * sF * Math.cos(2 * TAU * tt);
      yb = Math.min(yb, need);
    }
  }
  const pp = [sway, yb + bob, 0];
  const spine = qmul(qy(-yaw * 0.5), qmul(qz(-roll * 0.5), qx(lean * 0.5 + 5 * deg * 0.2)));
  const cyaw = -yaw * 0.4 * g('counter'), croll = -roll * 0.3 * (g('counter') - 1);
  const headQ = qmul(qy(0), qx(-lean * 0.4 + 1 * deg * Math.cos(2 * TAU * t + 0.6) + (g('head', 0) - g('headFwd', 0) * 0.6) * deg));
  const spineQ = qmul(pq, spine), chestW = qmul(qy(cyaw), qmul(qz(croll), qx(lean)));
  const neckQ = qmul(qslerp(chestW, headQ, 0.5), qx(g('headFwd', 0) * deg)); /* a head carried forward bends the neck, the head stays level */
  const lagged = TAU * (t - 0.04 - g('lag', 0));
  const swing = s => arm * g('arm') * sF * (s === 'L' ? -Math.cos(lagged) : Math.cos(lagged)) + 3 * deg;
  const armFK = s => { const f = swing(s); return { flex: f, abd: 5 * deg * g('abd'), elbow: (12 * deg + Math.max(f, 0) * 0.9) * g('elbow'), wrist: 4 * deg, twist: 0 }; };
  const arms = { L: armFK('L'), R: armFK('R') };
  if (umbrella) arms.R = { flex: 32 * deg, abd: 9 * deg, elbow: 96 * deg + 2 * deg * Math.sin(2 * TAU * t), wrist: -8 * deg, twist: -18 * deg, wristSide: -12 * deg };
  const yawToe = 6 * deg * g('toe');
  return {
    pelvis: { p: pp, q: pq }, spine: spineQ, chest: chestW, neck: neckQ, head: headQ,
    legs: { L: { ...fL, pole: [0.05, 0, 1], yaw: yawToe }, R: { ...fR, pole: [-0.05, 0, 1], yaw: yawToe } }, arms,
  };
}

// ---------------------------------------------------------------- standing, seated and riding clips
function standBase(R, t, { sway = 1, lean = 1.5 * deg, feet = 0.11 } = {}) {
  const k = R.k, w = Math.sin(TAU * t);
  const pq = qmul(qy(2 * deg * Math.sin(TAU * t + 1)), qmul(qz(1.6 * deg * w * sway), qx(4 * deg)));
  const breath = 0.7 * deg * Math.sin(2 * TAU * t);
  const chest = qmul(qy(-1 * deg * Math.sin(TAU * t + 1)), qx(lean + breath));
  const foot = s => ({ ankle: [(s === 'L' ? 1 : -1) * feet * k, R.ankle[1], -0.012 * k + (s === 'L' ? 0.02 : -0.02) * k], pitch: 0, toe: 0, yaw: 8 * deg, pole: [0, 0, 1] });
  return {
    pelvis: { p: [0.02 * k * w * sway, R.pelvis[1] - 0.014 * k - 0.004 * k * Math.abs(w), 0], q: pq }, spine: qmul(pq, qx(-2 * deg)), chest, neck: qslerp(chest, Q0, 0.5), head: qx(-1 * deg + breath),
    legs: { L: foot('L'), R: foot('R') },
    arms: { L: { flex: 2 * deg, abd: 4 * deg, elbow: 10 * deg, wrist: 3 * deg }, R: { flex: 2 * deg, abd: 4 * deg, elbow: 10 * deg, wrist: 3 * deg } },
  };
}

function talkPose(R, t) {
  const p = standBase(R, t, { sway: 0.7 });
  const g = s => s === 'R' ? smooth(Math.sin(Math.PI * clamp(t / 0.45, 0, 1)) * 1.6) : smooth(Math.sin(Math.PI * clamp((t - 0.52) / 0.38, 0, 1)) * 1.6);
  for (const s of ['L', 'R']) {
    const a = g(s), wig = Math.sin(TAU * t * 5 + (s === 'L' ? 1 : 0));
    p.arms[s] = { flex: lerp(2, 24 + 5 * wig, a) * deg, abd: lerp(4, 10, a) * deg, elbow: lerp(10, 78 + 10 * wig, a) * deg, wrist: lerp(3, -10, a) * deg, twist: lerp(0, -30, a) * deg };
  }
  p.head = qmul(qy(4 * deg * Math.sin(TAU * t)), qx(-2 * deg + 3 * deg * Math.max(0, Math.sin(3 * TAU * t))));
  p.chest = qmul(qy(3 * deg * Math.sin(TAU * t)), p.chest);
  return p;
}

function browsePose(R, t) {
  const p = standBase(R, t, { sway: 0.5, lean: 6 * deg }), k = R.k;
  p.head = qx(12 * deg + 2 * deg * Math.sin(TAU * t));
  // hands clasped behind the back
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    p.arms[s] = { target: [sg * 0.03 * k, R.pelvis[1] - 0.02 * k, -0.15 * k], pole: [sg * 0.8, -0.2, -0.6], wrist: 0 };
  }
  return p;
}

function phonePose(R, t) {
  const p = standBase(R, t, { sway: 0.4, lean: 4 * deg }), k = R.k;
  p.head = qx(28 * deg + 2 * deg * Math.sin(TAU * t));
  // elbows down by the sides, forearms up, the phone at chest height
  p.arms.R = { target: [-0.05 * k, R.chest[1] - 0.06 * k, 0.25 * k + 0.004 * Math.sin(TAU * t)], pole: [-0.35, -1, -0.25], wrist: 0 };
  p.arms.L = { target: [0.0 * k, R.chest[1] - 0.12 * k, 0.21 * k], pole: [0.35, -1, -0.25], wrist: 0 };
  return p;
}

function sitPose(R, t) {
  const k = R.k, breath = 0.8 * deg * Math.sin(2 * TAU * t), look = Math.sin(TAU * t);
  const hipY = SEAT_H + 0.085 * k, pz = -0.05 * k;
  const pq = qx(-9 * deg);
  const chest = qmul(qy(2 * deg * look), qx(4 * deg + breath));
  const foot = s => ({ ankle: [(s === 'L' ? 1 : -1) * 0.12 * k, R.ankle[1], 0.43 * k + (s === 'L' ? 0.03 : -0.02) * k], pitch: 0, toe: 0, yaw: 6 * deg, pole: [0, 0.4, 1] });
  const hand = s => { const sg = s === 'L' ? 1 : -1; return { target: [sg * 0.12 * k, hipY + 0.11 * k, 0.21 * k], pole: [sg * 0.7, -0.4, -0.5], wrist: 0, hand: qmul(qx(-60 * deg), qz(sg * 10 * deg)) }; };
  return { pelvis: { p: [0, hipY + (R.pelvis[1] - R.hip[1]), pz], q: pq }, spine: qmul(pq, qx(6 * deg)), chest, neck: qslerp(chest, Q0, 0.5), head: qmul(qy(5 * deg * look), qx(2 * deg + breath)),
    legs: { L: foot('L'), R: foot('R') }, arms: { L: hand('L'), R: hand('R') } };
}

function sitGroundPose(R, t) {
  const k = R.k, breath = 0.8 * deg * Math.sin(2 * TAU * t);
  const pq = qx(-24 * deg);
  const chest = qmul(qy(2 * deg * Math.sin(TAU * t)), qx(8 * deg + breath));
  const foot = s => ({ ankle: [(s === 'L' ? 1 : -1) * 0.14 * k, R.ankle[1], 0.37 * k + (s === 'L' ? 0.0 : 0.06) * k], pitch: 4 * deg, toe: 4 * deg, yaw: 10 * deg, pole: [0, 0.7, 0.7] });
  const hand = s => { const sg = s === 'L' ? 1 : -1; return { target: [sg * 0.23 * k, 0.04 * k, -0.30 * k], pole: [sg * 0.3, 0.2, -1], wrist: 0 }; };
  return { pelvis: { p: [0, 0.13 * k, -0.06 * k], q: pq }, spine: qmul(pq, qx(12 * deg)), chest, neck: qslerp(chest, Q0, 0.4), head: qx(-4 * deg + breath),
    legs: { L: foot('L'), R: foot('R') }, arms: { L: hand('L'), R: hand('R') } };
}

function cyclePose(R, t) {
  const k = R.k, th = TAU * t;
  const saddle = mul(BIKE.saddle, k), bb = mul(BIKE.bb, k), cr = BIKE.crank * k;
  const pq = qx(22 * deg);
  const pelvisP = [0, saddle[1] + (R.hip[1] - 0.925 * k) * 0 + 0.075 * k + (R.pelvis[1] - R.hip[1]), saddle[2] + 0.01 * k];
  const pedal = s => { const a = th + (s === 'L' ? 0 : Math.PI); return [(s === 'L' ? 1 : -1) * 0.105 * k, bb[1] + cr * Math.cos(a), bb[2] + cr * Math.sin(a)]; };
  const foot = s => { const p = pedal(s), a = th + (s === 'L' ? 0 : Math.PI), pitch = (-14 - 10 * Math.sin(a + 0.6)) * deg;
    return { ankle: add(p, qrot(qx(-pitch), [0, 0.07 * k, -0.075 * k])), pitch, toe: pitch, yaw: 2 * deg, pole: [0, 0.3, 1] }; };
  const chestQ = qx(32 * deg);
  // where the hands go: forward and down from the shoulders (the bike's bars are built to match)
  const bars = s => [(s === 'L' ? 1 : -1) * 0.21 * k, BIKE_BARS[1] * k, BIKE_BARS[2] * k];
  const sway = 1.2 * deg * Math.sin(th);
  return { pelvis: { p: pelvisP, q: qmul(qz(sway), pq) }, spine: qmul(pq, qx(4 * deg)), chest: qmul(qz(-sway), chestQ), neck: qx(5 * deg), head: qx(-12 * deg),
    legs: { L: foot('L'), R: foot('R') },
    arms: { L: { target: bars('L'), pole: [0.4, -0.5, -0.5], wrist: 0 }, R: { target: bars('R'), pole: [-0.4, -0.5, -0.5], wrist: 0 } } };
}
export const BIKE_BARS = [0.21, 1.0, 0.43];

function poseFor(ci, ti, t) {
  const R = restJoints(ti), c = CLIPS[ci];
  switch (c.name) {
    case 'walk': return walkPose(R, t, { S: gait(ti, ci).S });
    case 'stroll': return walkPose(R, t, { S: gait(ti, ci).S, lean: 1.5 * deg, arm: 11 * deg });
    case 'walkU': return walkPose(R, t, { S: gait(ti, ci).S, lean: 3 * deg, arm: 13 * deg, umbrella: true });
    case 'stand': return standBase(R, t);
    case 'standU': { const p = standBase(R, t, { sway: 0.6 }); p.arms.R = { flex: 32 * deg, abd: 9 * deg, elbow: 96 * deg, wrist: -8 * deg, twist: -18 * deg, wristSide: -12 * deg }; return p; }
    case 'talk': return talkPose(R, t);
    case 'browse': return browsePose(R, t);
    case 'phone': return phonePose(R, t);
    case 'sit': return sitPose(R, t);
    case 'sitGround': return sitGroundPose(R, t);
    case 'cycle': return cyclePose(R, t);
  }
  if (c.style) { const st = STYLES[c.style]; return c.base === 'walk' ? walkPose(R, t, { S: gait(ti, ci).S, st }) : walkPose(R, t, { S: gait(ti, ci).S, lean: 1.5 * deg, arm: 11 * deg, st }); }
}

// Bake every (template, clip, frame) into rows of TEX_W texels (RGBA float): 3 texels per bone (the skin matrix rows),
// then the keypoints (model-space xyz). Rows: template * ROWS_PER_TEMPLATE + clip.row + frame.
// animTex, read by every people.js material (written once here):
//   texel bone * 3 + r, r = 0..2 (bones 0..18): row r of the bone's 3x4 skin matrix (rest -> posed), xyz = rotation, w = translation, m
//   texel NB * 3 + k (k = 0..17, KP order): keypoint k posed, model space, xyz m, w = 1 (cards and ground shadows draw from these)
export function bake() {
  const rows = TEMPLATES.length * ROWS_PER_TEMPLATE, data = new Float32Array(TEX_W * rows * 4);
  const poses = [];
  for (let ti = 0; ti < TEMPLATES.length; ti++) {
    const R = restJoints(ti);
    for (let ci = 0; ci < CLIPS.length; ci++) {
      const c = CLIPS[ci];
      for (let f = 0; f < c.frames; f++) {
        const row = ti * ROWS_PER_TEMPLATE + c.row + f, pose = solvePose(R, poseFor(ci, ti, f / c.frames));
        poses[row] = pose;
        let o = row * TEX_W * 4;
        for (let b = 0; b < NB; b++) for (let r = 0; r < 3; r++) { data.set(pose.S[b][r], o); o += 4; }
        for (const k of KP) { data.set([...pose.kp[k], 1], o); o += 4; }
      }
    }
  }
  return { data, width: TEX_W, rows, poses };
}
export const rowOf = (ti, ci) => ti * ROWS_PER_TEMPLATE + CLIPS[ci].row;

// ---------------------------------------------------------------- body geometry
export const LAYER = { BODY: 0, HAIR: 1, HAIRLONG: 2, BUN: 3, BEARD: 4, HOOD: 5, BEANIE: 6, HAT: 7, SKIRT: 8, SKIRTLONG: 9, COAT: 10, COATLOWER: 11,
  COATLONG: 12, HOODDOWN: 13, SCARF: 14, UMBRELLA: 15, BAG: 16, BACKPACK: 17, PHONE: 18, COLLAR: 19 };
export const REGION = { SKIN: 0, TOP: 1, BOTTOM: 2, SHOES: 3, HAIR: 4, COAT: 5, EXTRA: 6, BAG: 7, DARK: 8, ARM: 9, LEG: 10, HOODSHELL: 11, FACE: 12, TORSO: 13, SOLE: 14, EYE: 15, LIDU: 16, LIDL: 17, NOSE: 18, EAR: 19 };

// Collects vertices: position, normal, sk (bone0, bone1, weight0, layer), pa (region, along, girth weight, ao), ax (girth axis / head pivot)
// (component meanings at personGeometry below and in ATTRIBUTES.md)
class Build {
  constructor() { this.P = []; this.N = []; this.S = []; this.A = []; this.X = []; this.I = []; }
  get n() { return this.P.length / 3; }
  v(p, n, sk, pa, ax) { this.P.push(...p); this.N.push(...n); this.S.push(...sk); this.A.push(...pa); this.X.push(...ax); return this.n - 1; }
  tri(a, b, c) {
    const P = this.P, N = this.N;
    const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
    const f = cross(e1, e2), nn = [N[a * 3] + N[b * 3] + N[c * 3], N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]];
    if (dot(f, nn) < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(b, d, c); }
  // a tube through stations [{ c, rx, ry, oy? }]; frame side s (rx) and front u (ry), orthogonalised per station.
  // attr(i, k, p, centre) -> { sk, pa, ax? }. Open ends unless cap0 / cap1. arc [a0, a1] makes an open sheet.
  // rad(i, k, a): extra radius (metres) at station i, angle a (0 = side s, PI/2 = front u), for sculpting; keep(i, k, a): skip quads (openings)
  tube(st, segs, { s = [1, 0, 0], u = [0, 0, 1], cap0 = false, cap1 = false, arc = null, attr, rad = null, keep = null }) {
    const rings = [], m = st.length, full = !arc, cols = full ? segs : segs + 1;
    for (let i = 0; i < m; i++) {
      const A = st[Math.max(i - 1, 0)].c, Bc = st[Math.min(i + 1, m - 1)].c, t = norm(sub(Bc, A));
      const ss = norm(sub(s, mul(t, dot(s, t)))); let U2 = norm(cross(t, ss)); if (dot(U2, u) < 0) U2 = mul(U2, -1);
      const { c, rx, ry = rx, oy = 0 } = st[i], ring = [];
      for (let k = 0; k < cols; k++) {
        const a = full ? k / segs * TAU : lerp(arc[0], arc[1], k / segs), ca = Math.cos(a), sa = Math.sin(a), yy = sa < 0 ? sa * (1 - oy) : sa;
        let p = add(c, add(mul(ss, ca * rx), mul(U2, yy * ry)));
        const n = norm(add(mul(ss, ca / Math.max(rx, 1e-4)), mul(U2, sa / Math.max(ry, 1e-4))));
        if (rad) p = add(p, mul(n, rad(i, k, a)));
        const at = attr(i, k, p, c);
        ring.push(this.v(p, n, at.sk, at.pa, at.ax || c));
      }
      rings.push(ring);
    }
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < (full ? segs : segs); k++) {
      const k1 = full ? (k + 1) % segs : k + 1;
      if (keep && !keep(i, k, full ? (k + 0.5) / segs * TAU : lerp(arc[0], arc[1], (k + 0.5) / segs))) continue;
      this.quad(rings[i][k], rings[i][k1], rings[i + 1][k], rings[i + 1][k1]);
    }
    for (const [i, on, dir] of [[0, cap0, -1], [m - 1, cap1, 1]]) {
      if (!on) continue;
      const c = st[i].c, t = norm(sub(st[Math.min(i + 1, m - 1)].c, st[Math.max(i - 1, 0)].c)), at = attr(i, 0, c, c);
      const ci = this.v(c, mul(t, dir), at.sk, at.pa, at.ax || c);
      for (let k = 0; k < segs; k++) this.tri(ci, rings[i][k], rings[i][(k + 1) % segs]);
    }
    return rings;
  }
  // a lat/long grid round a centre, radii from fn(lat, az) -> point; keep(lat, az) skips quads (face openings, hairlines)
  grid(nLat, nAz, latMax, point, attr, keep = null, lat0 = 0, warpLat = null, warpAz = null) {
    const idx = [];
    for (let i = 0; i <= nLat; i++) {
      const row = [];
      for (let j = 0; j < nAz; j++) {
        const az = warpAz ? warpAz(j / nAz) : j / nAz * TAU, lm = typeof latMax === 'function' ? latMax(az) : latMax, lat = warpLat ? warpLat(i / nLat) : lerp(lat0, lm, i / nLat);
        const { p, n } = point(lat, az), at = attr(p, lat, az);
        row.push(this.v(p, n, at.sk, at.pa, at.ax));
      }
      idx.push(row);
    }
    for (let i = 0; i < nLat; i++) for (let j = 0; j < nAz; j++) {
      const j1 = (j + 1) % nAz, lmA = typeof latMax === 'function' ? latMax(j / nAz * TAU) : latMax;
      if (keep && !keep(lerp(lat0, lmA, (i + 0.5) / nLat), (j + 0.5) / nAz * TAU)) continue;
      this.quad(idx[i][j], idx[i][j1], idx[i + 1][j], idx[i + 1][j1]);
    }
    return idx;
  }
  // an open patch: fn(u, v) -> { p, n } for u, v in 0..1; attr(p, u, v)
  sheet(nu, nv, fn, attr) {
    const idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const { p, n } = fn(i / nu, j / nv), at = attr(p, i / nu, j / nv); idx.push(this.v(p, n, at.sk, at.pa, at.ax)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; this.quad(idx[a], idx[a + 1], idx[a + nu + 1], idx[a + nu + 2]); }
  }
  // smooth normals from the triangles (area weighted), for vertices from `from` on: sculpted parts shade by their real shape
  smoothNormals(from = 0) {
    const P = this.P, I = this.I, n = new Float64Array(this.P.length);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2]; if (a < from && b < from && c < from) continue;
      const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]], f = cross(e1, e2);
      for (const v of [a, b, c]) { n[v * 3] += f[0]; n[v * 3 + 1] += f[1]; n[v * 3 + 2] += f[2]; }
    }
    for (let v = from; v < this.n; v++) { const l = Math.hypot(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); if (l > 1e-12) { this.N[v * 3] = n[v * 3] / l; this.N[v * 3 + 1] = n[v * 3 + 1] / l; this.N[v * 3 + 2] = n[v * 3 + 2] / l; } }
  }
  // a rounded box (8 corners pushed out), for bags and phones
  box(c, h, attr, rot = null) {
    const ve = [];
    for (let i = 0; i < 8; i++) { const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 4 ? 1 : -1; let d = [sx * h[0], sy * h[1], sz * h[2]]; if (rot) d = qrot(rot, d); const p = add(c, d); const at = attr(p); ve.push(this.v(p, norm(rot ? qrot(rot, [sx, sy, sz]) : [sx, sy, sz]), at.sk, at.pa, at.ax || c)); }
    for (const [a, b, cc, d] of [[0, 1, 2, 3], [4, 6, 5, 7], [0, 4, 1, 5], [2, 3, 6, 7], [0, 2, 4, 6], [1, 5, 3, 7]]) this.quad(a + ve[0], b + ve[0], cc + ve[0], d + ve[0]);
  }
}

// bone weights along a tube: spans [{ s, bone }] give where each bone starts (in station parameter s); blend width bw
function chain(spans, s, bw) {
  let i = 0; while (i < spans.length - 1 && s >= spans[i + 1].s) i++;
  const cur = spans[i].bone;
  const dPrev = i > 0 ? s - spans[i].s : 1e9, dNext = i < spans.length - 1 ? spans[i + 1].s - s : 1e9;
  if (dPrev < bw && dPrev <= dNext) return [cur, spans[i - 1].bone, 0.5 + 0.5 * smooth(dPrev / bw)];
  if (dNext < bw) return [cur, spans[i + 1].bone, 0.5 + 0.5 * smooth(dNext / bw)];
  return [cur, cur, 1];
}

// The person's body and every layer for a template. q: 1 near detail, 0 mid detail.
// legacy: the first near-detail body (tube limbs, mitten hands), kept for before/after comparisons
export function buildPerson(ti, q = 1, poses = null, legacy = false, faceLegacy = false) {
  const R = restJoints(ti), T = TEMPLATES[ti], G = T.girth, k = R.k, b = new Build();
  const hs = (R.headTop[1] - R.neck[1]) / (BASE.headTop[1] - BASE.neck[1]); /* head scale */
  const seg = (n1, n0) => Math.max(3, Math.round(q ? n1 : n0)), sculpt = q && !legacy;
  const SK = (b0, b1, w, layer) => [b0, b1, w, layer];
  const PA = (region, along = 0, gw = 0, ao = 1) => [region, along, gw, ao];
  const fem = G.chestF, hipsF = G.hipsF;
  const yk = y => R.pelvis[1] + (y - BASE.pelvis[1]) * k; /* a height on the adult template, for this template */

  // ---- torso: crotch to the base of the neck (pelvis, spine, chest)
  const torso = [
    [0.86, 0.105, 0.085], [0.905, 0.152 + 0.012 * hipsF, 0.105], [0.97, 0.162 + 0.018 * hipsF, 0.112], [1.04, 0.148 * G.waist + 0.01 * hipsF, 0.103],
    [1.1, 0.138 * G.waist, 0.1], [1.17, 0.145 * G.waist, 0.104 + 0.006 * fem], [1.24, 0.158, 0.112 + 0.018 * fem], [1.31, 0.168, 0.115 + 0.014 * fem],
    [1.37, 0.18, 0.11], [1.415, 0.19, 0.1], [1.448, 0.168, 0.088], [1.475, 0.118, 0.074], [1.5, 0.074, 0.064], [1.515, 0.062, 0.06],
  ];
  const torsoSt = (dy = 0, inf = 0, from = 0, to = torso.length) => torso.slice(from, to).map(([y, rx, ry]) => {
    const yy = R.pelvis[1] + (y - BASE.pelvis[1]) * k + dy;
    const z = (y > 1.2 ? -0.012 : 0) * k + (fem && y > 1.2 && y < 1.36 ? 0.006 : 0);
    return { c: [0, yy, z], rx: rx * k * (ti === 1 ? 0.95 : 1) + inf, ry: ry * k + inf };
  });
  const torsoSpans = [{ s: -9, bone: B.PELVIS }, { s: R.spine[1] - 0.02 * k, bone: B.SPINE }, { s: R.chest[1] - 0.02 * k, bone: B.CHEST }];
  const torsoAttr = (layer, region, gw = 1) => (i, kk, p, c) => {
    const [b0, b1, w] = chain(torsoSpans, p[1], 0.06 * k);
    const pit = Math.abs(p[0]) > 0.12 * k && p[1] > R.chest[1] && p[1] < R.shoulder[1] - 0.02 * k ? 0.72 : 1;
    const crotch = p[1] < 0.9 * R.pelvis[1] && Math.abs(p[0]) < 0.06 * k ? 0.75 : 1;
    const along = (p[1] - R.pelvis[1] - (0.86 - BASE.pelvis[1]) * k) / ((1.515 - 0.86) * k);
    return { sk: SK(b0, b1, w, layer), pa: PA(region, along, gw, pit * crotch), ax: [0, c[1], c[2]] };
  };
  if (!sculpt) b.tube(torsoSt(), seg(16, 9), { cap0: true, attr: torsoAttr(LAYER.BODY, REGION.TORSO) });

  // ---- neck
  const neckSt = [R.chest[1] + 0.17 * k, R.neck[1] + 0.02 * k, R.head[1] + 0.012 * hs].map((y, i) => ({ c: [0, y, R.neck[2] + 0.006 * i], rx: (0.06 - 0.004 * i) * k * (ti === 1 ? 0.88 : 1) * (ti === 2 ? 1.15 : 1), ry: (0.063 - 0.004 * i) * k * (ti === 2 ? 1.15 : 1) }));
  if (!sculpt) b.tube(neckSt, seg(10, 6), { attr: (i, kk, p, c) => { const [b0, b1, w] = chain([{ s: -9, bone: B.CHEST }, { s: R.neck[1] - 0.01, bone: B.NECK }, { s: R.head[1], bone: B.HEAD }], p[1], 0.03 * k);
    return { sk: SK(b0, b1, w, LAYER.BODY), pa: PA(REGION.SKIN, 0, 0, i === 2 ? 0.8 : 1), ax: R.head }; } });

  // ---- head: a lat/long grid round headC (az 0 = front), jaw tapered
  const hr = [0.077 * hs, 0.113 * hs, 0.097 * hs];
  const headPoint = inf => (lat, az) => {
    const d = [Math.sin(lat) * Math.sin(az), Math.cos(lat), Math.sin(lat) * Math.cos(az)];
    const low = smooth((lat - Math.PI * 0.5) / (Math.PI * 0.45)), front = Math.max(0, Math.cos(az));
    const f = 1 - 0.3 * low * (1 - 0.3 * front);
    const p = [d[0] * hr[0] * f, d[1] * hr[1], d[2] * hr[2] * (1 - 0.18 * low * (1 - front)) - 0.012 * hs * low * (1 - front)];
    if (!legacy && q) { /* sculpted heads only (the hair shells use the same shape, so hair still fits) */
      const gsh = (x, w) => Math.exp(-(x / w) * (x / w)), sd2 = Math.sin(az) ** 2, bk = Math.max(0, -Math.cos(az)) ** 2, fr2 = front * front;
      const k2 = 1 - 0.045 * sd2 * gsh(lat - 1.0, 0.45) + 0.05 * bk * gsh(lat - 1.75, 0.35) - 0.03 * fr2 * gsh(lat - 0.75, 0.3) - 0.07 * gsh(lat - 2.95, 0.22) * (0.4 + 0.6 * fr2);
      p[0] *= k2; p[1] *= k2; p[2] *= k2;
    }
    const pp = add(R.headC, mul(p, 1 + inf));
    const n = norm([d[0] / hr[0] / f, d[1] / hr[1], d[2] / hr[2]]);
    return { p: pp, n };
  };
  const headAttr = (layer, region, aoFn = null, along = 0) => (p, lat, az) => {
    const nape = smooth((lat - Math.PI * 0.8) / (Math.PI * 0.18)) * smooth(0.5 - Math.cos(az)); /* only the back of the skull's base blends into the neck */
    return { sk: SK(B.HEAD, B.NECK, 1 - 0.45 * nape, layer), pa: PA(region, along, 0, aoFn ? aoFn(lat, az) : 1), ax: R.head }; /* along 1 on a face = paint the eyes (no modelled eyes) */
  };
  if (!sculpt) b.grid(seg(11, 6), seg(16, 9), Math.PI * 0.98, headPoint(0), headAttr(LAYER.BODY, REGION.FACE, null, 1));
  // ================================================================ near detail: a sculpted body
  // Gaussian bumps on the tubes give the landmarks the eye reads at a few metres: buttocks, chest, shoulder blades, deltoids,
  // biceps and triceps, elbow points, quads, knees, calves, ankle bones; a face with sockets, brow, cheekbones, lips, chin.
  const gs = (x, w) => Math.exp(-(x / w) * (x / w));
  const ad = (a, c) => { let d = (a - c) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const FRONT = Math.PI / 2, BACK = -Math.PI / 2, kid = ti === 2 ? 0.4 : 1, musc = ti === 1 ? 0.7 : ti === 2 ? 0.5 : 1;
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  const interp = (tab, t) => { let i = 0; while (i < tab.length - 2 && t > tab[i + 1][0]) i++;
    const a = tab[Math.max(i - 1, 0)], b0 = tab[i], c = tab[i + 1], d = tab[Math.min(i + 2, tab.length - 1)], u = clamp((t - b0[0]) / (c[0] - b0[0]), 0, 1);
    return b0.map((_, j) => j === 0 ? t : cr(a[j], b0[j], c[j], d[j], u)); };
  // torso: the same profile with wider shoulders, sampled densely (rings either side of the waistband), sculpted
  const torsoTab = torso.map(r => [...r]); torsoTab[8][1] = 0.17; torsoTab[9][1] = 0.168; torsoTab[10][1] = 0.152; torsoTab[11][1] = 0.12; /* the shoulder's outline is the deltoid, not the ribcage */
  const torsoNear = (inf, layer, region, coat = false) => {
    const ts = []; for (let t = 0; t <= 1.0001; t += 1 / 24) ts.push(t); ts.push(0.238, 0.262, 0.3); ts.sort((a, c) => a - c);
    const top = coat ? 0.93 : 1, st = ts.filter(t => t <= top + 1e-6).map(t => { const yb = 0.86 + t * 0.655, [, rx, ry] = interp(torsoTab, yb);
      const z = (yb > 1.2 ? -0.012 : 0) * k + (fem && yb > 1.2 && yb < 1.36 ? 0.006 : 0);
      return { c: [0, yk(yb), z], rx: rx * k * (ti === 1 ? 0.95 : 1) + inf, ry: ry * k + inf, yb }; });
    const bump = (yb, a) => {
      let r = 0.022 * (1 + 0.4 * hipsF) * gs(yb - 0.93, 0.05) * (gs(ad(a, BACK - 0.5), 0.45) + gs(ad(a, BACK + 0.5), 0.45)) * kid; /* buttocks */
      r += 0.006 * (1 - fem) * gs(yb - 1.06, 0.05) * gs(ad(a, FRONT), 0.8) * kid; /* belly */
      r += (fem ? 0.021 : 0.009) * gs(yb - (fem ? 1.255 : 1.29), fem ? 0.045 : 0.05) * (gs(ad(a, FRONT - 0.55), 0.42) + gs(ad(a, FRONT + 0.55), 0.42)) * kid; /* chest */
      r += 0.008 * gs(yb - 1.34, 0.05) * (gs(ad(a, BACK - 0.65), 0.35) + gs(ad(a, BACK + 0.65), 0.35)) * kid; /* shoulder blades */
      r -= 0.004 * gs(ad(a, BACK), 0.12) * smooth((yb - 1.0) / 0.06) * smooth((1.42 - yb) / 0.06); /* the spine's groove */
      return r * k * (coat ? 0.6 : 1);
    };
    const attr = torsoAttr(layer, region);
    b.tube(st, 22, { cap0: !coat, attr: (i, kk, p, c) => {
      const at = attr(i, kk, p, c), ax2 = Math.abs(p[0]);
      // the top of the shoulders follows the arms a little
      const wa = 0.45 * smooth((ax2 - 0.12 * k) / (0.06 * k)) * smooth((p[1] - yk(1.36)) / (0.05 * k));
      if (wa > 0.01) at.sk = SK(B.CHEST, p[0] > 0 ? B.UARM_L : B.UARM_R, 1 - wa, layer);
      return at; },
      rad: (i, kk, a) => bump(st[i].yb, a),
      // an open coat shows the top beneath in a V from the collar down to the button
      keep: coat ? (i, kk, a) => !(st[i].yb > 1.17 && Math.abs(ad(a, FRONT)) < 0.04 + 0.5 * smooth((st[i].yb - 1.17) / 0.28)) : null });
  };
  if (sculpt) torsoNear(0, LAYER.BODY, REGION.TORSO);
  // neck
  if (sculpt) b.tube([R.chest[1] + 0.16 * k, R.chest[1] + 0.2 * k, R.neck[1] + 0.02 * k, R.head[1] - 0.01 * hs, R.head[1] + 0.012 * hs].map((y, i) => ({ c: [0, y, R.neck[2] + 0.004 * i],
    rx: (0.062 - 0.003 * i) * k * (ti === 1 ? 0.88 : 1) * (ti === 2 ? 1.15 : 1), ry: (0.064 - 0.003 * i) * k * (ti === 2 ? 1.15 : 1) })), 14, {
    attr: (i, kk, p, c) => { const [b0, b1, w] = chain([{ s: -9, bone: B.CHEST }, { s: R.neck[1] - 0.01, bone: B.NECK }, { s: R.head[1], bone: B.HEAD }], p[1], 0.03 * k);
      return { sk: SK(b0, b1, w, LAYER.BODY), pa: PA(REGION.SKIN, 0, 0, i === 4 ? 0.8 : 1), ax: R.head }; },
    rad: (i, kk, a) => 0.004 * k * gs(i - 2, 1.2) * (gs(ad(a, FRONT - 0.7), 0.3) + gs(ad(a, FRONT + 0.7), 0.3)) }); /* the neck's two front cords */
  // head: a denser grid, sculpted along its normal
  const face = (lat, az) => {
    let d = 0;
    for (const sg of [1, -1]) {
      d -= 0.0065 * gs(lat - 1.5, 0.11) * gs(ad(az, sg * 0.42), 0.2); /* eye sockets */
      d += (fem ? 0.0022 : 0.0042) * gs(lat - 1.31, 0.07) * gs(ad(az, sg * 0.36), 0.32); /* brow ridge */
      d += 0.004 * gs(lat - 1.68, 0.14) * gs(ad(az, sg * 0.78), 0.25); /* cheekbones */
      d += (fem ? 0.002 : 0.0045) * gs(lat - 2.15, 0.16) * gs(ad(az, sg * 1.12), 0.25); /* jaw angle */
      d -= 0.003 * gs(lat - 1.15, 0.2) * gs(ad(az, sg * 1.25), 0.25); /* temples */
    }
    d += 0.0032 * gs(lat - 2.0, 0.045) * gs(ad(az, 0), 0.26); /* upper lip */
    d += 0.0028 * gs(lat - 2.16, 0.045) * gs(ad(az, 0), 0.24); /* lower lip */
    d += 0.006 * gs(lat - 2.45, 0.12) * gs(ad(az, 0), 0.32); /* chin */
    d += 0.004 * gs(lat - 1.95, 0.25) * gs(ad(az, Math.PI), 0.6); /* back of the skull */
    if (!legacy) {
      const b0 = headPoint(0)(lat, az).p, x = (b0[0] - R.headC[0]) / hs, y = (b0[1] - R.headC[1]) / hs, fz = smooth(((b0[2] - R.headC[2]) / hs - 0.04) / 0.03), ax2 = Math.abs(x);
      const g2 = (dx, dy, w) => Math.exp(-(dx * dx + dy * dy) / (w * w));
      let e = -0.0012 * g2(x, y + 0.045, 0.0045) + 0.0006 * g2(ax2 - 0.0055, y + 0.045, 0.003); /* philtrum and its ridges */
      e += 0.0012 * g2(ax2 - 0.007, y + 0.0475, 0.008) + 0.001 * g2(ax2 - 0.006, y + 0.058, 0.009); /* fuller lips */
      e -= 0.0012 * g2(x, y + 0.069, 0.009) * smooth((0.02 - ax2) / 0.01); /* the groove under the lower lip */
      const t = clamp(((y + 0.035) / -0.022), 0, 1), lx = lerp(0.019, 0.029, t), ly = lerp(-0.035, -0.057, t);
      e += 0.0007 * g2(ax2 - lx - 0.004, y - ly, 0.004) - 0.0004 * g2(ax2 - lx + 0.001, y - ly, 0.0028); /* nasolabial folds (soft) */
      e -= (fem ? 0.0013 : 0.0024) * g2(ax2 - 0.042, y + 0.035, 0.012) * (ti === 2 ? 0.2 : 1); /* hollow under the cheekbone */
      e -= 0.0014 * g2(ax2 - 0.031, y - 0.021, 0.008); /* the fold above the lid */
      d += e * fz;
    }
    return d * hs * (ti === 2 ? 0.6 : 1);
  };
  const sculptedPoint = (lat, az) => { const h = headPoint(0)(lat, az); return { p: add(h.p, mul(h.n, face(lat, az))), n: h.n }; };
  if (sculpt && faceLegacy) b.grid(14, 26, Math.PI * 0.98, sculptedPoint, headAttr(LAYER.BODY, REGION.FACE, null, 1));
  if (sculpt && !faceLegacy) {
    // rows and columns gather on the face (about 6 mm apart round the eyes and mouth), so lips, lids and corners have vertices to move
    const warp = (lo, hi, dens) => { const N = 400, xs = [], c = [0]; for (let i = 0; i <= N; i++) xs.push(lo + (hi - lo) * i / N);
      for (let i = 1; i <= N; i++) c.push(c[i - 1] + dens((xs[i] + xs[i - 1]) / 2));
      return t => { const tg = t * c[N]; let i = 1; while (i < N && c[i] < tg) i++; return lerp(xs[i - 1], xs[i], (tg - c[i - 1]) / Math.max(c[i] - c[i - 1], 1e-9)); }; };
    const latW = warp(0, Math.PI * 0.98, l => 1 + 3.5 * smooth((l - 1.1) / 0.12) * smooth((2.62 - l) / 0.12)), azW = warp(0, TAU, a => 1 + 2.6 * gs(ad(a, 0), 0.85));
    b.grid(30, 40, Math.PI * 0.98, sculptedPoint, headAttr(LAYER.BODY, REGION.FACE), null, 0, latW, azW);
    // eyes: an eyeball in each socket, its front 4 mm proud of the socket; lids that meet at the corners. pa.y on a lid = how far
    // from its edge (radians), for lashes and the crease; ax = the eye's centre (the shader blinks the upper lid about it).
    const re = 0.0118 * hs;
    for (const sg of [1, -1]) {
      const sp = sculptedPoint(1.5, sg * 0.42).p, c = [sp[0], sp[1], sp[2] - (re - 0.0042 * hs)];
      const at = (region, al = 0) => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.BODY), pa: PA(region, al, 0, 1), ax: c });
      b.grid(9, 16, Math.PI * 0.62, (la, a) => { const d = [Math.sin(la) * Math.cos(a), Math.sin(la) * Math.sin(a), Math.cos(la)]; return { p: add(c, mul(d, re)), n: d }; }, () => at(REGION.EYE));
      const H = 1.25, eU = h => 0.38 - 0.45 * (h / H) ** 2, eL = h => -0.5 + 0.42 * (h / H) ** 2;
      const lid = (up) => b.sheet(16, 7, (u, v) => {
        const h = (u * 2 - 1) * H, e0 = up ? eU(h) : eL(h), e = up ? lerp(e0, 1.55, v * v) : lerp(e0, -1.4, v * v), off = Math.abs(e - e0);
        const r = re * (1.03 + 0.09 * smooth(off / 0.14)), d = [Math.sin(h) * Math.cos(e), Math.sin(e), Math.cos(h) * Math.cos(e)];
        return { p: add(c, mul(d, r)), n: d };
      }, (p, u, v) => { const h = (u * 2 - 1) * H, e0 = up ? eU(h) : eL(h), d = sub(p, c), e = Math.asin(clamp(d[1] / len(d), -1, 1)); return at(up ? REGION.LIDU : REGION.LIDL, Math.abs(e - e0)); });
      lid(true); lid(false);
    }
  }
  if (sculpt) { /* nose: root between the eyes, bridge, tip, wings, under the nose */
    const z0 = R.headC[2] + hr[2] * 0.9, y0 = R.headC[1];
    b.tube([[0.014, -0.01, 0.005, 0.004], [0.0, -0.003, 0.0068, 0.005], [-0.016, 0.003, 0.0085, 0.007], [-0.028, 0.008, 0.011, 0.0095], [-0.036, 0.004, 0.0135, 0.006], [-0.041, -0.002, 0.009, 0.003]]
      .map(([y, z, rx, ry]) => ({ c: [0, y0 + y * hs, z0 + z * hs], rx: rx * hs, ry: ry * hs })), 8, { s: [1, 0, 0], u: [0, 0, 1], cap1: true,
      attr: () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.BODY), pa: PA(REGION.NOSE), ax: [0, y0 + 0.012 * hs, z0 - 0.01 * hs] }) });
  }
  // arms: deltoid, biceps, triceps, elbow point, forearm; a flatter wrist; rings either side of each sleeve length
  const armTab = [[-0.07, .034, .04], [0.04, .049, .051], [0.15, .046, .047], [0.28, .042, .044], [0.42, .037, .036], [0.5, .036, .034], [0.6, .04, .036], [0.75, .029, .031], [0.9, .021, .026], [1.0, .019, .026]];
  const armNear = (s, inf, layer, region, endA = 1) => {
    const sg = s === 'L' ? 1 : -1, UA = s === 'L' ? B.UARM_L : B.UARM_R, out = sg > 0 ? 0 : Math.PI;
    const sh = R['shoulder' + s], el = R['elbow' + s], wr = R['wrist' + s];
    const st = [-0.07, -0.02, 0.04, 0.1, 0.17, 0.24, 0.288, 0.312, 0.38, 0.45, 0.5, 0.55, 0.62, 0.69, 0.708, 0.732, 0.8, 0.87, 0.94, 1.0].filter(a => a <= endA + 1e-6).map(a => {
      const [, rx, ry] = interp(armTab, a), c = a < 0 ? add(vlerp(sh, el, a / 0.5 * 0.4), [sg * 0.5 * a * k, -0.01 * k, 0]) : a < 0.5 ? vlerp(sh, el, a / 0.5) : vlerp(el, wr, (a - 0.5) / 0.5);
      return { c, rx: rx * k * (ti === 1 ? 0.88 : 1) + inf, ry: ry * k * (ti === 1 ? 0.88 : 1) + inf, a }; });
    b.tube(st, 12, { cap0: inf === 0, attr: (i) => {
      const a = st[i].a, [b0, b1, w] = a < 0.08 ? [UA, B.CHEST, 0.5 + 0.5 * smooth((a + 0.08) / 0.16)] : chain([{ s: 0, bone: UA }, { s: 0.5, bone: UA + 1 }, { s: 0.98, bone: UA + 2 }], a, 0.05);
      return { sk: SK(b0, b1, w, layer), pa: PA(region, Math.max(a, 0), a < 0.5 ? 0.7 : 0.5, a < 0.05 ? 0.85 : 1), ax: st[i].c }; },
      rad: (i, kk, an) => { const t = st[i].a;
        return k * kid * musc * (inf ? 0.5 : 1) * (0.01 * gs(t - 0.02, 0.08) * gs(ad(an, out), 1.0) + 0.005 * gs(t - 0.27, 0.07) * gs(ad(an, FRONT), 0.6) + 0.006 * gs(t - 0.22, 0.08) * gs(ad(an, BACK), 0.7)
          + 0.006 * gs(t - 0.5, 0.025) * gs(ad(an, BACK), 0.35) + 0.004 * gs(t - 0.6, 0.06) * gs(ad(an, out + sg * 0.6), 0.8)); } });
  };
  // hands: palm, four curled fingers, a thumb
  const handNear = s => {
    const sg = s === 'L' ? 1 : -1, H = s === 'L' ? B.HAND_L : B.HAND_R, wr = R['wrist' + s], tip = R['handTip' + s];
    const d = norm(sub(tip, wr)), pn = [-sg, 0, 0], L = len(sub(tip, wr)), kn = add(wr, mul(d, 0.53 * L));
    const at = () => ({ sk: SK(H, H, 1, LAYER.BODY), pa: PA(REGION.SKIN, 0, 0.1), ax: wr });
    b.tube([0, 0.3, 0.65, 1].map(t => ({ c: add(vlerp(wr, kn, t), mul(pn, -0.002 * k)), rx: lerp(0.017, 0.0125, t) * k, ry: lerp(0.026, 0.043, Math.min(1, t * 1.6)) * k })), 10, { s: [1, 0, 0], u: [0, 0, 1], cap0: true, cap1: true, attr: at });
    [[0.026, 0.95], [0.009, 1.06], [-0.009, 1.0], [-0.025, 0.8]].forEach(([z, lf], fi) => {
      let p = add(kn, [0, 0, z * k]); const st = [{ c: p, rx: 0.0092 * k, ry: 0.0086 * k }];
      [0.042, 0.026, 0.021].forEach((sl, j) => { const cu = [0.22, 0.58, 0.82][j] + 0.04 * fi, dir = norm(add(mul(d, Math.cos(cu)), mul(pn, Math.sin(cu))));
        p = add(p, mul(dir, sl * lf * k)); st.push({ c: p, rx: (0.0084 - 0.0009 * j) * k, ry: (0.008 - 0.0009 * j) * k }); });
      b.tube(st, 6, { s: [0, 0, 1], u: pn, cap1: true, attr: at });
    });
    let p = add(add(wr, mul(d, 0.2 * L)), add(mul(pn, 0.006 * k), [0, 0, 0.026 * k])); const st = [{ c: p, rx: 0.0118 * k, ry: 0.011 * k }];
    for (const [dd, ff, pp, sl] of [[0.55, 0.55, 0.45, 0.04], [0.75, 0.25, 0.55, 0.032]]) { p = add(p, mul(norm(add(add(mul(d, dd), [0, 0, ff]), mul(pn, pp))), sl * k)); st.push({ c: p, rx: 0.0098 * k, ry: 0.009 * k }); }
    b.tube(st, 6, { s: [0, 0, 1], u: pn, cap1: true, attr: at });
  };
  // legs: quads, inner thigh, hamstrings, kneecap, calf (inner head larger), ankle bones; rings either side of each trouser length
  const legTab = [[0, .088, .09], [0.12, .082, .083], [0.3, .068, .07], [0.44, .054, .057], [0.5, .05, .054], [0.58, .048, .056], [0.68, .048, .058], [0.8, .04, .044], [0.92, .031, .034], [1.0, .033, .036]];
  const legNear = s => {
    const sg = s === 'L' ? 1 : -1, TH = s === 'L' ? B.THIGH_L : B.THIGH_R, hip = R['hip' + s], knee = R['knee' + s], ank = R['ankle' + s];
    const med = sg > 0 ? Math.PI : 0, vm = sg > 0 ? 0.75 * Math.PI : 0.25 * Math.PI, cm = sg > 0 ? -0.75 * Math.PI : -0.25 * Math.PI, cl = sg > 0 ? -0.25 * Math.PI : -0.75 * Math.PI;
    const st = [0, 0.03, 0.08, 0.14, 0.2, 0.27, 0.34, 0.39, 0.418, 0.442, 0.48, 0.52, 0.56, 0.61, 0.66, 0.71, 0.76, 0.788, 0.812, 0.86, 0.91, 0.955, 1.0].map(a => {
      const [, rx, ry] = interp(legTab, a), c = a < 0.5 ? vlerp(hip, knee, a / 0.5) : vlerp(knee, ank, (a - 0.5) / 0.5);
      return { c: add(c, [sg * (a < 0.15 ? 0.008 : 0) * k, a < 0.05 ? 0.035 * k : 0, (a > 0.55 && a < 0.8 ? -0.01 : 0) * k]), rx: rx * k * (1 + 0.06 * hipsF * (a < 0.3)), ry: ry * k, a }; });
    b.tube(st, 14, { attr: (i) => {
      const a = st[i].a, [b0, b1, w] = a < 0.06 ? [TH, B.PELVIS, 0.55 + 0.45 * a / 0.06] : chain([{ s: 0, bone: TH }, { s: 0.5, bone: TH + 1 }], a, 0.06);
      return { sk: SK(b0, b1, w, LAYER.BODY), pa: PA(REGION.LEG, a, a < 0.5 ? 0.75 : 0.45, a < 0.04 ? 0.8 : 1), ax: st[i].c }; },
      rad: (i, kk, an) => { const t = st[i].a, m = k * kid;
        return m * (musc * (0.006 * gs(t - 0.22, 0.1) * gs(ad(an, FRONT), 0.7) + 0.006 * gs(t - 0.4, 0.05) * gs(ad(an, vm), 0.4) + 0.004 * gs(t - 0.25, 0.1) * gs(ad(an, BACK), 0.7))
          + 0.005 * gs(t - 0.12, 0.08) * gs(ad(an, med), 0.6) + 0.007 * gs(t - 0.5, 0.025) * gs(ad(an, FRONT), 0.4)
          + (0.85 + 0.15 * musc) * (0.012 * gs(t - 0.66, 0.06) * gs(ad(an, cm), 0.6) + 0.007 * gs(t - 0.64, 0.05) * gs(ad(an, cl), 0.5))
          + 0.005 * gs(t - 0.975, 0.02) * (gs(ad(an, 0), 0.4) + gs(ad(an, Math.PI), 0.4))); } });
  };
  // shoes: a sole (thicker at the heel) and an upper with a toe box and heel counter
  const shoeNear = s => {
    const sg = s === 'L' ? 1 : -1, TH = s === 'L' ? B.THIGH_L : B.THIGH_R, ank = R['ankle' + s], heel = R['heel' + s], ball = R['ball' + s], toe = R['toe' + s], x = ank[0] + sg * 0.004;
    const bones = p => { let [b0, b1, w] = chain([{ s: -9, bone: TH + 2 }, { s: ball[2] - 0.01, bone: TH + 3 }], p[2], 0.025 * k); if (b0 === TH + 3 && b1 === TH + 3) b1 = TH + 2; return SK(b0, b1, w, LAYER.BODY); };
    const soleTop = z => lerp(0.024, 0.014, clamp((z - heel[2]) / (toe[2] - heel[2]), 0, 1)) * k;
    b.tube([[heel[2] - 0.008, 0.031], [heel[2] + 0.03 * k, 0.039], [ank[2] + 0.055 * k, 0.033], [ball[2], 0.047], [toe[2] - 0.015 * k, 0.042], [toe[2] + 0.012, 0.022]]
      .map(([z, hw]) => ({ c: [x, soleTop(z) / 2, z], rx: hw * k, ry: soleTop(z) / 2, oy: 0.3 })), 14, { s: [1, 0, 0], u: [0, 1, 0], cap0: true, cap1: true,
      attr: (i, kk, p) => ({ sk: bones(p), pa: PA(REGION.SOLE, 0, 0), ax: ank }) });
    b.tube([[heel[2] - 0.004, 0.03, 0.074], [heel[2] + 0.025 * k, 0.037, 0.08], [ank[2] + 0.03 * k, 0.041, 0.084], [ank[2] + 0.075 * k, 0.044, 0.07], [ball[2] - 0.01 * k, 0.046, 0.051],
      [ball[2] + 0.03 * k, 0.043, 0.043], [toe[2] - 0.008 * k, 0.034, 0.036], [toe[2] + 0.006, 0.02, 0.029]].map(([z, hw, tp]) => {
      const bt = soleTop(z) - 0.002, hh = (tp * k - bt) / 1.2; return { c: [x, tp * k - hh, z], rx: hw * k, ry: hh, oy: 0.8 }; }), 14, { s: [1, 0, 0], u: [0, 1, 0], cap0: true, cap1: true,
      attr: (i, kk, p) => ({ sk: bones(p), pa: PA(REGION.SHOES, 0, 0), ax: ank }) });
  };
  if (sculpt) for (const s of ['L', 'R']) { legNear(s); shoeNear(s); armNear(s, 0, LAYER.BODY, REGION.ARM); handNear(s); }
  // hair: clumped strands, a parting, an uneven hairline; long hair as a curtain with a ragged hem
  function sculptedHair() {
    const line = az => Math.PI * (0.34 + 0.34 * (1 - Math.cos(az)) / 2 + 0.012 * Math.sin(5 * az + 1) + 0.008 * Math.sin(11 * az) - 0.025 * (gs(ad(az, 0.55), 0.18) + gs(ad(az, -0.55), 0.18)) - 0.09 * (gs(ad(az, 1.6), 0.32) + gs(ad(az, -1.6), 0.32))); /* and above the ears */
    const capInf = (lm, base) => (lat, az) => { const u = lat / lm(az), ridge = 0.5 + 0.5 * Math.sin(az * 15 + 2.5 * Math.sin(lat * 4));
      return base + 0.02 * (1 - u) + 0.018 * ridge * smooth((1 - u) * 4) - 0.025 * gs(ad(az, 0.4), 0.05) * (lat < Math.PI * 0.33 ? 1 : 0) - 0.045 * smooth((u - 0.85) / 0.15); };
    const shell = (layer, lm, base, nl = 10) => { const fi = capInf(lm, base);
      b.grid(nl, 30, lm, (lat, az) => headPoint(fi(lat, az))(lat, az), headAttr(layer, REGION.HAIR)); };
    shell(LAYER.HAIR, line, 0.07);
    const longLine = az => Math.PI * (0.36 + 0.46 * (1 - Math.cos(az)) / 2) + 0.03 * Math.sin(7 * az);
    shell(LAYER.HAIRLONG, longLine, 0.085);
    const st = [0, 0.2, 0.4, 0.6, 0.8, 1].map(a => ({ c: [0, lerp(R.headC[1] - 0.02 * hs, R.neck[1] - 0.1 * k, a), lerp(R.headC[2] - 0.035 * hs, R.neck[2] - 0.065 * k, a)], rx: lerp(0.088 * hs, 0.118 * k, a), ry: lerp(0.075 * hs, 0.045 * k, a), a }));
    const rings = b.tube(st, 22, { s: [1, 0, 0], u: [0, 0, 1], arc: [Math.PI * 1.02, Math.PI * 1.98], attr: (i) => {
      const a = st[i].a; return { sk: a < 0.4 ? SK(B.HEAD, B.NECK, 1 - a, LAYER.HAIRLONG) : SK(B.CHEST, B.NECK, 0.3 + 0.7 * a, LAYER.HAIRLONG), pa: PA(REGION.HAIR, 0, 0, 1), ax: R.head }; },
      rad: (i, kk, a) => 0.004 * k * (0.5 + 0.5 * Math.sin(a * 16 + i)) * st[i].a });
    rings[rings.length - 1].forEach((v, j) => { b.P[v * 3 + 1] += k * (0.025 * Math.sin(j * 1.9) + 0.015 * Math.sin(j * 4.3 + 1)); }); /* a ragged hem */
    const c = add(R.headC, [0, 0.062 * hs, -0.088 * hs]);
    b.grid(7, 16, Math.PI, (lat, az) => { const d = [Math.sin(lat) * Math.sin(az), Math.cos(lat), Math.sin(lat) * Math.cos(az)], r = 1 + 0.12 * Math.sin(az * 5 + lat * 3);
      return { p: add(c, [d[0] * 0.042 * hs * r, d[1] * 0.036 * hs * r, d[2] * 0.036 * hs * r]), n: d }; }, () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.BUN), pa: PA(REGION.HAIR), ax: R.head }));
    b.grid(6, 30, Math.PI * 0.86, (lat, az) => headPoint(0.03 + 0.014 * (0.5 + 0.5 * Math.sin(az * 19 + lat * 7)))(lat, az), headAttr(LAYER.BEARD, REGION.HAIR),
      (lat, az) => lat > Math.PI * 0.6 && (az < Math.PI * 0.42 || az > Math.PI * 1.58), Math.PI * 0.55);
  }
  // shirt collar: a stand and a turned-down leaf, open at the front (worn by some; layer COLLAR)
  if (!legacy) {
    const yb = R.neck[1] - 0.03 * k, at = (i) => ({ sk: i === 0 ? SK(B.CHEST, B.NECK, 0.85, LAYER.COLLAR) : SK(B.CHEST, B.NECK, 0.55, LAYER.COLLAR), pa: PA(REGION.TOP, 0, 0.4, 0.9), ax: R.neck });
    const arc = [Math.PI / 2 + 0.3, Math.PI / 2 - 0.3 + TAU];
    b.tube([{ c: [0, yb, -0.012 * k], rx: 0.084 * k, ry: 0.076 * k }, { c: [0, yb + 0.045 * k, -0.01 * k], rx: 0.07 * k, ry: 0.07 * k }], seg(22, 10), { arc, attr: at });
    b.tube([{ c: [0, yb + 0.046 * k, -0.01 * k], rx: 0.073 * k, ry: 0.073 * k }, { c: [0, yb + 0.004 * k, -0.012 * k], rx: 0.096 * k, ry: 0.088 * k }], seg(22, 10), { arc: [Math.PI / 2 + 0.22, Math.PI / 2 - 0.22 + TAU], attr: at });
  }

  if (q && legacy) {
    const nb = add(R.headC, [0, -0.012 * hs, hr[2] * 0.93]);
    b.tube([{ c: add(nb, [0, 0.026 * hs, -0.014 * hs]), rx: 0.006 * hs, ry: 0.004 * hs }, { c: add(nb, [0, 0.004 * hs, -0.002 * hs]), rx: 0.008 * hs, ry: 0.008 * hs }, { c: add(nb, [0, -0.012 * hs, 0.004 * hs]), rx: 0.011 * hs, ry: 0.009 * hs }, { c: add(nb, [0, -0.021 * hs, -0.004 * hs]), rx: 0.008 * hs, ry: 0.005 * hs }],
      6, { s: [1, 0, 0], u: [0, 0, 1], cap1: true, attr: () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.BODY), pa: PA(REGION.SKIN), ax: R.head }) });
  }
  if (sculpt) for (const sg of [1, -1]) {
    // in the ear's plane: U back (and a little in), V up (tilted back 15 degrees); the ear stands out more at the back
    const c = add(R.headC, [sg * hr[0] * 0.96, -0.014 * hs, -0.016 * hs]), U = norm([-0.12 * sg, 0, -1]), Vv = norm([0, 1, -0.27]), O = norm([sg, 0, 0.22]);
    const root = add(c, mul(O, -0.004 * hs));
    const at = () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.BODY), pa: PA(REGION.EAR, 0, 0, 0.9), ax: root });
    const P = (th, sc = 1, outA = 1) => { const u = Math.cos(th) * 0.0135 * sc + 0.004, v = Math.sin(th) * 0.03 * sc, out = (0.005 + 0.011 * Math.max(0, Math.cos(th))) * outA;
      return add(c, add(add(mul(U, u * hs), mul(Vv, v * hs)), mul(O, out * hs))); };
    const rim = []; for (let i = 0; i <= 14; i++) { const th = lerp(1.75, -1.6, i / 14); rim.push({ c: P(th), rx: (th < -0.9 ? 0.0055 : 0.004) * hs, ry: (th < -0.9 ? 0.0045 : 0.0032) * hs }); }
    b.tube(rim, 7, { s: O, u: Vv, cap0: true, cap1: true, attr: at });
    b.sheet(10, 4, (u, v) => { const th = lerp(1.65, -1.45, u), pr = P(th, 0.86, 1), pc = add(c, mul(O, 0.004 * hs)), p = vlerp(pr, pc, v * 0.8);
      return { p: add(p, mul(O, 0.0018 * hs * Math.sin(Math.PI * v) * (v < 0.5 ? 1 : -0.6))), n: O }; }, (p, u, v) => ({ ...at(), pa: PA(REGION.EAR, 0, 0, 0.95 - 0.5 * v) })); /* the bowl, with the antihelix ridge, shadowed toward its centre */
    b.tube([{ c: add(c, add(mul(U, -0.009 * hs), mul(O, 0.002 * hs))), rx: 0.004 * hs, ry: 0.003 * hs }, { c: add(c, add(mul(U, -0.0075 * hs), mul(O, 0.006 * hs))), rx: 0.0035 * hs, ry: 0.0025 * hs }], 6, { s: Vv, u: U, cap1: true, attr: at }); /* tragus */
  }
  if (q && !sculpt) {
    // ears
    for (const sg of [1, -1]) {
      const e = add(R.headC, [sg * hr[0] * 0.97, -0.008 * hs, -0.008 * hs]);
      b.tube([{ c: add(e, [0, 0.026 * hs, 0]), rx: 0.004, ry: 0.003 }, { c: add(e, [sg * 0.006, 0.006 * hs, -0.004]), rx: 0.015 * hs, ry: 0.006 * hs }, { c: add(e, [sg * 0.004, -0.022 * hs, 0]), rx: 0.008 * hs, ry: 0.004 }],
        6, { s: [0, 0, 1], u: [1, 0, 0], cap1: true, attr: () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.BODY), pa: PA(REGION.SKIN, 0, 0, 0.85), ax: R.head }) });
    }
  }

  // ---- legs: hip to ankle (thigh, shin); along 0 at the hip, 0.5 at the knee, 1 at the ankle
  if (!sculpt) for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1, TH = s === 'L' ? B.THIGH_L : B.THIGH_R;
    const hip = R['hip' + s], knee = R['knee' + s], ank = R['ankle' + s];
    const prof = [[0, 0.088, 0.09], [0.12, 0.08, 0.083], [0.3, 0.07, 0.07], [0.45, 0.055, 0.058], [0.5, 0.051, 0.054], [0.56, 0.05, 0.056], [0.7, 0.05, 0.058], [0.82, 0.04, 0.043], [0.94, 0.031, 0.034], [1.0, 0.033, 0.036]];
    const pts = prof.filter((_, i) => q || [0, 2, 4, 6, 8, 9].includes(i));
    const st = pts.map(([a, rx, ry]) => {
      const c = a < 0.5 ? vlerp(hip, knee, a / 0.5) : vlerp(knee, ank, (a - 0.5) / 0.5);
      return { c: add(c, [sg * (a < 0.15 ? 0.008 : 0) * k, a < 0.05 ? 0.035 * k : 0, (a > 0.55 && a < 0.8 ? -0.01 : 0) * k]), rx: rx * k * (1 + 0.06 * hipsF * (a < 0.3)), ry: ry * k, a };
    });
    b.tube(st, seg(10, 6), { attr: (i) => {
      const a = st[i].a, [b0, b1, w] = a < 0.06 ? [TH, B.PELVIS, 0.55 + 0.45 * a / 0.06] : chain([{ s: 0, bone: TH }, { s: 0.5, bone: TH + 1 }], a, 0.06);
      return { sk: SK(b0, b1, w, LAYER.BODY), pa: PA(REGION.LEG, a, a < 0.5 ? 0.75 : 0.45, a < 0.04 ? 0.8 : 1), ax: st[i].c };
    } });
    // shoe: heel to toe
    const heel = R['heel' + s], ball = R['ball' + s], toe = R['toe' + s];
    const sh = [[heel[2] - 0.005, 0.034, 0.04, 0.042], [heel[2] + 0.04 * k, 0.042, 0.052, 0.048], [ank[2] + 0.06 * k, 0.046, 0.044, 0.042], [ball[2], 0.049, 0.03, 0.03], [toe[2] - 0.02 * k, 0.04, 0.024, 0.024], [toe[2] + 0.008, 0.025, 0.016, 0.018]];
    b.tube(sh.map(([z, rx, ry, y]) => ({ c: [ank[0] + sg * 0.004, y * k, z], rx: rx * k, ry: ry * k, oy: 0.65 })), seg(8, 5), { s: [1, 0, 0], u: [0, 1, 0], cap0: true, cap1: true,
      // ax = the rest ankle (the shader turns a planted foot about it); toe-only vertices still name the foot bone second
      attr: (i, kk, p) => { let [b0, b1, w] = chain([{ s: -9, bone: TH + 2 }, { s: ball[2] - 0.01, bone: TH + 3 }], p[2], 0.025 * k); if (b0 === TH + 3 && b1 === TH + 3) b1 = TH + 2;
        return { sk: SK(b0, b1, w, LAYER.BODY), pa: PA(REGION.SHOES, 0, 0), ax: ank }; } });
  }

  // ---- arms: shoulder to wrist; hands
  const armTube = (s, inf, layer, region, endA = 1) => {
    const sg = s === 'L' ? 1 : -1, UA = s === 'L' ? B.UARM_L : B.UARM_R;
    const sh = R['shoulder' + s], el = R['elbow' + s], wr = R['wrist' + s];
    const prof = [[-0.06, 0.044, 0.05], [0.05, 0.05, 0.054], [0.25, 0.045, 0.045], [0.45, 0.037, 0.036], [0.5, 0.036, 0.037], [0.6, 0.038, 0.037], [0.85, 0.028, 0.024], [1.0, 0.025, 0.021]];
    const pts = prof.filter((_, i) => q || [0, 2, 4, 6, 7].includes(i)).filter(([a]) => a <= endA + 1e-6);
    const st = pts.map(([a, rx, ry]) => {
      const c = a < 0 ? add(sh, [sg * -0.03 * k, -0.005 * k, 0]) : a < 0.5 ? vlerp(sh, el, a / 0.5) : vlerp(el, wr, (a - 0.5) / 0.5);
      return { c, rx: rx * k * (ti === 1 ? 0.88 : 1) + inf, ry: ry * k * (ti === 1 ? 0.88 : 1) + inf, a };
    });
    b.tube(st, seg(8, 5), { cap0: inf === 0, attr: (i) => {
      const a = st[i].a, [b0, b1, w] = a < 0.08 ? [UA, B.CHEST, 0.5 + 0.5 * smooth((a + 0.08) / 0.16)] : chain([{ s: 0, bone: UA }, { s: 0.5, bone: UA + 1 }, { s: 0.98, bone: UA + 2 }], a, 0.05);
      return { sk: SK(b0, b1, w, layer), pa: PA(region, Math.max(a, 0), a < 0.5 ? 0.7 : 0.5, a < 0.05 ? 0.85 : 1), ax: st[i].c };
    } });
  };
  if (!sculpt) for (const s of ['L', 'R']) {
    armTube(s, 0, LAYER.BODY, REGION.ARM);
    const sg = s === 'L' ? 1 : -1, H = s === 'L' ? B.HAND_L : B.HAND_R, wr = R['wrist' + s], tip = R['handTip' + s];
    const hp = [[0, 0.018, 0.026], [0.3, 0.017, 0.042], [0.62, 0.014, 0.04], [0.85, 0.012, 0.032], [1, 0.006, 0.016]];
    b.tube(hp.map(([a, rx, ry]) => ({ c: add(vlerp(wr, tip, a), [sg * -0.004 * a, 0, 0.004 * a]), rx: rx * k, ry: ry * k })), seg(6, 4), { s: [1, 0, 0], u: [0, 0, 1], cap1: true,
      attr: () => ({ sk: SK(H, H, 1, LAYER.BODY), pa: PA(REGION.SKIN, 0, 0.1), ax: wr }) });
    if (q) b.tube([{ c: add(vlerp(wr, tip, 0.2), [sg * -0.008 * k, 0, 0.022 * k]), rx: 0.009 * k }, { c: add(vlerp(wr, tip, 0.5), [sg * -0.012 * k, 0, 0.034 * k]), rx: 0.0075 * k }], 5, { cap1: true,
      attr: () => ({ sk: SK(H, H, 1, LAYER.BODY), pa: PA(REGION.SKIN, 0, 0.1), ax: wr }) });
  }

  // ---- hair, hood, hats, beard (shells of the head grid)
  const headLayer = (layer, region, inf, latMax, keep = null, nl = 6, lat0 = 0) => b.grid(seg(nl, 3), seg(16, 9), latMax, headPoint(inf), headAttr(layer, region), keep, lat0);
  if (!sculpt) {
  headLayer(LAYER.HAIR, REGION.HAIR, 0.075, az => Math.PI * (0.34 + 0.34 * (1 - Math.cos(az)) / 2));
  headLayer(LAYER.HAIRLONG, REGION.HAIR, 0.085, az => Math.PI * (0.36 + 0.46 * (1 - Math.cos(az)) / 2), null, 6);
  {
    // long hair falls down the back to the shoulders
    const st = [0, 0.3, 0.65, 1].map(a => ({ c: [0, lerp(R.headC[1] - 0.02 * hs, R.neck[1] - 0.09 * k, a), lerp(R.headC[2] - 0.035 * hs, R.neck[2] - 0.06 * k, a)], rx: lerp(0.085 * hs, 0.11 * k, a), ry: lerp(0.07 * hs, 0.04 * k, a), a }));
    b.tube(st, seg(10, 5), { s: [1, 0, 0], u: [0, 0, 1], arc: [Math.PI * 1.05, Math.PI * 1.95], attr: (i) => {
      const a = st[i].a; return { sk: a < 0.4 ? SK(B.HEAD, B.NECK, 1 - a, LAYER.HAIRLONG) : SK(B.CHEST, B.NECK, 0.3 + 0.7 * a, LAYER.HAIRLONG), pa: PA(REGION.HAIR, 0, 0, 1), ax: R.head };
    } });
  }
  { /* bun */
    const c = add(R.headC, [0, 0.062 * hs, -0.088 * hs]);
    b.grid(seg(5, 3), seg(10, 6), Math.PI, (lat, az) => { const d = [Math.sin(lat) * Math.sin(az), Math.cos(lat), Math.sin(lat) * Math.cos(az)]; return { p: add(c, [d[0] * 0.042 * hs, d[1] * 0.036 * hs, d[2] * 0.036 * hs]), n: d }; },
      () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.BUN), pa: PA(REGION.HAIR), ax: R.head }));
  }
  headLayer(LAYER.BEARD, REGION.HAIR, 0.035, Math.PI * 0.86, (lat, az) => lat > Math.PI * 0.6 && (az < Math.PI * 0.42 || az > Math.PI * 1.58), 4, Math.PI * 0.55);
  } else sculptedHair();
  // hood up / headscarf: covers the head except the face, and falls round the neck onto the shoulders
  headLayer(LAYER.HOOD, REGION.HOODSHELL, 0.13, Math.PI * 0.9, (lat, az) => !(lat > Math.PI * 0.27 && lat < Math.PI * 0.95 && (az < Math.PI * 0.33 || az > Math.PI * 1.67)), 7);
  {
    const st = [0, 0.5, 1].map(a => ({ c: [0, lerp(R.headC[1] - 0.09 * hs, R.chest[1] + 0.12 * k, a), lerp(R.headC[2] - 0.01, R.chest[2] - 0.004, a)], rx: lerp(0.085 * hs, 0.17 * k, a * a), ry: lerp(0.088 * hs, 0.12 * k, a * a), a }));
    b.tube(st, seg(14, 8), { attr: (i) => ({ sk: st[i].a < 0.4 ? SK(B.HEAD, B.NECK, 0.6, LAYER.HOOD) : SK(B.CHEST, B.NECK, 0.5 + 0.5 * st[i].a, LAYER.HOOD), pa: PA(REGION.HOODSHELL, 0, 0.6), ax: R.head }) });
  }
  headLayer(LAYER.BEANIE, REGION.EXTRA, 0.11, az => Math.PI * (0.38 + 0.12 * (1 - Math.cos(az)) / 2), null, 5);
  { /* brimmed hat: crown and brim */
    const y0 = R.headC[1] + 0.045 * hs, c0 = [0, y0, R.headC[2] - 0.004];
    b.tube([0, 0.5, 1].map(a => ({ c: add(c0, [0, a * 0.085 * hs, 0]), rx: lerp(0.088, 0.078, a) * hs, ry: lerp(0.102, 0.088, a) * hs })), seg(14, 8), { cap1: true,
      attr: () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.HAT), pa: PA(REGION.EXTRA, 0, 0, 0.95), ax: R.head }) });
    b.tube([{ c: add(c0, [0, 0.003, 0]), rx: 0.088 * hs, ry: 0.102 * hs }, { c: add(c0, [0, -0.004, 0]), rx: 0.155 * hs, ry: 0.168 * hs }, { c: add(c0, [0, -0.014, 0]), rx: 0.165 * hs, ry: 0.178 * hs }], seg(16, 9), { s: [1, 0, 0], u: [0, 0, 1],
      attr: () => ({ sk: SK(B.HEAD, B.HEAD, 1, LAYER.HAT), pa: PA(REGION.EXTRA), ax: R.head }) });
  }

  // ---- skirts: waist to knee, knee to ankle (follow both thighs)
  const thighPair = (p, layer, top) => {
    const wl = smooth(0.5 + p[0] / (0.24 * k));
    if (p[1] > top) return { sk: SK(B.PELVIS, B.PELVIS, 1, layer) };
    return { sk: wl > 0.5 ? SK(B.THIGH_L, B.THIGH_R, wl, layer) : SK(B.THIGH_R, B.THIGH_L, 1 - wl, layer) };
  };
  const skirt = (layer, rows, region) => {
    const st = rows.map(([y, rx, ry]) => ({ c: [0, yk(y), 0.004], rx: rx * k * (1 + 0.05 * hipsF), ry: ry * k }));
    b.tube(st, seg(legacy ? 16 : 24, 9), { attr: (i, kk, p, c) => ({ ...thighPair(p, layer, yk(0.93)), pa: PA(region, 0, 0.8), ax: [0, c[1], 0] }),
      rad: (i, kk, a) => legacy ? 0 : i === st.length - 1 ? 0.011 * k * Math.sin(7 * a + 0.6) : i === st.length - 2 ? 0.004 * k * Math.sin(7 * a + 0.6) : 0 }); /* soft folds at the hem */
  };
  skirt(LAYER.SKIRT, [[1.05, 0.155, 0.112], [0.95, 0.178, 0.13], [0.75, 0.2, 0.155], [0.53, 0.222, 0.175]], REGION.BOTTOM);
  skirt(LAYER.SKIRTLONG, [[0.535, 0.222, 0.175], [0.33, 0.24, 0.198], [0.11, 0.258, 0.218]], REGION.BOTTOM);

  // ---- coat: torso shell with sleeves; lower (to above the knee) and long (to the ankle) parts
  const ci = 0.016 * k;
  if (!sculpt) b.tube(torsoSt(0, ci, 0, 13), seg(16, 9), { attr: torsoAttr(LAYER.COAT, REGION.COAT) }); else torsoNear(ci, LAYER.COAT, REGION.COAT, true);
  { const c = R.neck[1] - 0.015 * k; b.tube([{ c: [0, c - 0.03 * k, -0.004], rx: 0.088 * k, ry: 0.075 * k }, { c: [0, c + 0.02 * k, -0.01], rx: 0.07 * k, ry: 0.07 * k }], seg(12, 7), { attr: () => ({ sk: SK(B.CHEST, B.NECK, 0.6, LAYER.COAT), pa: PA(REGION.COAT, 0, 0.5), ax: R.neck }) }); }
  for (const s of ['L', 'R']) sculpt ? armNear(s, 0.014 * k, LAYER.COAT, REGION.COAT, 0.94) : armTube(s, 0.014 * k, LAYER.COAT, REGION.COAT, 0.94);
  const coatLow = (layer, rows) => {
    const st = rows.map(([y, rx, ry]) => ({ c: [0, yk(y), 0.004], rx: rx * k * (1 + 0.04 * hipsF) + ci, ry: ry * k + ci }));
    b.tube(st, seg(legacy ? 16 : 20, 9), { attr: (i, kk, p, c) => ({ ...thighPair(p, layer, yk(0.9)), pa: PA(REGION.COAT, 0, 0.8), ax: [0, c[1], 0] }),
      rad: (i, kk, a) => legacy ? 0 : i === st.length - 1 ? 0.007 * k * Math.sin(5 * a + 1.1) : 0 });
  };
  coatLow(LAYER.COATLOWER, [[0.88, 0.165, 0.112], [0.76, 0.188, 0.135], [0.58, 0.205, 0.15]]);
  coatLow(LAYER.COATLONG, [[0.585, 0.205, 0.15], [0.36, 0.225, 0.172], [0.13, 0.245, 0.195]]);
  { /* hood down: folded on the back */
    const c = add(R.neck, [0, -0.07 * k, -0.105 * k]);
    b.grid(seg(5, 3), seg(10, 6), Math.PI, (lat, az) => { const d = [Math.sin(lat) * Math.sin(az), Math.cos(lat), Math.sin(lat) * Math.cos(az)]; return { p: add(c, [d[0] * 0.105 * k, d[1] * 0.085 * k, d[2] * 0.045 * k]), n: d }; },
      () => ({ sk: SK(B.CHEST, B.CHEST, 1, LAYER.HOODDOWN), pa: PA(REGION.COAT, 0, 0.5, 0.9), ax: R.chest }));
  }
  { /* scarf: a roll round the neck and an end down the front */
    const y = R.neck[1] - 0.025 * k;
    b.tube([{ c: [0, y - 0.02 * k, -0.008], rx: 0.085 * k, ry: 0.08 * k }, { c: [0, y + 0.012 * k, -0.01], rx: 0.084 * k, ry: 0.079 * k }, { c: [0, y + 0.035 * k, -0.012], rx: 0.07 * k, ry: 0.068 * k }], seg(12, 7), { cap0: false,
      attr: () => ({ sk: SK(B.CHEST, B.NECK, 0.5, LAYER.SCARF), pa: PA(REGION.EXTRA, 0, 0.4), ax: R.neck }) });
    b.tube([0, 1].map(a => ({ c: [0.04 * k, lerp(y - 0.02 * k, R.chest[1] - 0.02 * k, a), lerp(0.098, 0.13, a) * k], rx: 0.03 * k, ry: 0.008 * k })), 6, { cap1: true,
      attr: () => ({ sk: SK(B.CHEST, B.CHEST, 1, LAYER.SCARF), pa: PA(REGION.EXTRA, 0, 0.4), ax: R.chest }) });
  }
  { /* bag on the left hip with a strap from the right shoulder; backpack */
    const bc = [0.2 * k, R.pelvis[1] - 0.03 * k, 0.02 * k];
    b.box(bc, [0.03 * k, 0.085 * k, 0.1 * k], () => ({ sk: SK(B.PELVIS, B.PELVIS, 1, LAYER.BAG), pa: PA(REGION.BAG, 0, 0.6), ax: [0, bc[1], 0] }));
    const strap = [[-0.15, R.shoulder[1] + 0.02 * k, 0.0], [-0.04, R.chest[1] + 0.05 * k, 0.122], [0.1, R.spine[1], 0.13], [0.2, bc[1] + 0.1 * k, 0.03]];
    b.tube(strap.map(([x, y, z]) => ({ c: [x * k, y, z * k], rx: 0.012 * k, ry: 0.004 * k })), 4, { s: [0, 0, 1], u: [1, 0, 0],
      attr: (i, kk, p) => ({ sk: p[1] > R.spine[1] ? SK(B.CHEST, B.SPINE, 0.8, LAYER.BAG) : SK(B.PELVIS, B.SPINE, 0.8, LAYER.BAG), pa: PA(REGION.BAG, 0, 0.9), ax: [0, p[1], 0] }) });
    b.box([0, R.chest[1] - 0.02 * k, -0.185 * k], [0.13 * k, 0.17 * k, 0.065 * k], () => ({ sk: SK(B.CHEST, B.CHEST, 1, LAYER.BACKPACK), pa: PA(REGION.BAG, 0, 0.8), ax: R.chest }));
  }

  // ---- umbrella and phone: designed in the pose where they are held, carried into the rest pose by the inverse skin matrix
  if (poses) {
    const inv = (S, p) => { const t = [p[0] - S[0][3], p[1] - S[1][3], p[2] - S[2][3]]; return [S[0][0] * t[0] + S[1][0] * t[1] + S[2][0] * t[2], S[0][1] * t[0] + S[1][1] * t[1] + S[2][1] * t[2], S[0][2] * t[0] + S[1][2] * t[1] + S[2][2] * t[2]]; };
    const invN = (S, n) => [S[0][0] * n[0] + S[1][0] * n[1] + S[2][0] * n[2], S[0][1] * n[0] + S[1][1] * n[1] + S[2][1] * n[2], S[0][2] * n[0] + S[1][2] * n[1] + S[2][2] * n[2]];
    const held = (row, build) => {
      const pose = poses[row], S = pose.S[B.HAND_R], start = b.n;
      build(pose.kp.handR);
      for (let i = start; i < b.n; i++) {
        const p = inv(S, [b.P[i * 3], b.P[i * 3 + 1], b.P[i * 3 + 2]]), n = invN(S, [b.N[i * 3], b.N[i * 3 + 1], b.N[i * 3 + 2]]);
        b.P.splice(i * 3, 3, ...p); b.N.splice(i * 3, 3, ...n); b.X.splice(i * 3, 3, ...R.wristR);
      }
    };
    const at = (layer, region) => () => ({ sk: SK(B.HAND_R, B.HAND_R, 1, layer), pa: PA(region), ax: R.wristR });
    held(rowOf(ti, CLIP.standU) + 0, h => {
      const top = add(h, [0, 0.86 * k, 0]), rr = 0.56 * Math.max(k, 0.8), ribs = seg(10, 5);
      b.tube([{ c: add(h, [0, -0.06, 0]), rx: 0.012 }, { c: add(h, [0, 0.02, 0]), rx: 0.013 }, { c: add(top, [0, 0.04, 0]), rx: 0.006 }], 5, { cap0: true, cap1: true, attr: at(LAYER.UMBRELLA, REGION.DARK) });
      // canopy: scalloped between ribs
      const st = [0, 0.35, 0.7, 1].map(a => ({ c: add(top, [0, -a * a * 0.22 * Math.max(k, 0.8), 0]), rx: a * rr + 0.004, ry: a * rr + 0.004 }));
      const rings = b.tube(st, ribs * 2, { attr: at(LAYER.UMBRELLA, REGION.EXTRA) });
      for (let j = 0; j < ribs * 2; j += 2) { const i = rings[3][j + 1]; b.P[i * 3 + 1] += 0.03; }
    });
    held(rowOf(ti, CLIP.phone) + 0, h => b.box(add(h, [0, 0.0, 0.02 * k]), [0.006, 0.036 * k, 0.017 * k], at(LAYER.PHONE, REGION.DARK), qx(-60 * deg)));
  }
  if (sculpt) b.smoothNormals(0);
  return b;
}

// three.js geometry: one interleaved vertex buffer, 21 floats per vertex, read by people.js's personMaterial (bikes: bikeMaterial).
// Written here once per template and level; the shader never writes them. Model space of the template, rest pose, metres.
//   position.xyz [P]       rest-pose position, m (y up, +Z forward, feet at y 0)
//   normal.xyz   [N]       rest-pose unit normal
//   sk.x         bone0     new: first skinning bone (bodies.js B index, 0..18); bikes: part (0 frame .. 6 fork and bars)
//   sk.y         bone1     new: second skinning bone (0..18); bikes: 0
//   sk.z         weight0   new: weight of bone0, 0..1 (bone1 gets 1 - weight0); bikes: 1
//   sk.w         layer     new: clothing/hair/prop layer (LAYER, 0..19): drawn only if that bit of the instance's iF.w is set; bikes: 0
//   pa.x         region    new: colour region (REGION, 0..19): picks the instance colour and shading; bikes: colour (0 paint .. 3 grips)
//   pa.y         [curveu]  along a limb, sleeve, leg or torso, 0 (root) .. 1 (tip), against the sleeve/leg thresholds; lids:
//                          angle from the lid's edge, rad; 0 elsewhere
//   pa.z         girth     new: how much the instance's girth (iD.x) widens this vertex about ax, 0..1
//   pa.w         [occlusion] baked ambient occlusion, 0 (dark) .. 1 (open); bikes: 1
//   ax.xyz       pivot     new: the point this vertex scales or turns about, m: the limb's axis (girth), the eye's centre (lids),
//                          the nose root, the ankle (foot lock), the ear; bikes: the part's axle or pivot
//   fw.x/y/z/w   face weights, new, 0..1, face vertices only (0 elsewhere): mouth corner, cheek, jaw, brow
// fw: how much a face vertex moves with the mouth's corners, cheeks, jaw and brows (baked, so the shader only multiplies)
export function faceWeights(b, ti) {
  const R = restJoints(ti), hs = (R.headTop[1] - R.neck[1]) / (BASE.headTop[1] - BASE.neck[1]), W = new Float32Array(b.n * 4);
  const g2 = (dx, dy, r) => Math.exp(-(dx * dx + dy * dy) / (r * r));
  for (let i = 0; i < b.n; i++) {
    if (b.A[i * 4] !== REGION.FACE) continue;
    const hx = (b.P[i * 3] - b.X[i * 3]) / hs, hy = (b.P[i * 3 + 1] - b.X[i * 3 + 1]) / hs, hz = (b.P[i * 3 + 2] - b.X[i * 3 + 2]) / hs, fx = Math.abs(hx);
    const front = smooth((hz - 0.03) / 0.04);
    W[i * 4] = g2(fx - 0.023, hy - 0.035, 0.011) * front; W[i * 4 + 1] = g2(fx - 0.034, hy - 0.058, 0.016) * front;
    W[i * 4 + 2] = smooth((0.033 - hy) / 0.007) * Math.exp(-((fx / 0.04) ** 2)) * front; W[i * 4 + 3] = g2(fx - 0.03, hy - 0.115, 0.016) * front;
  }
  return W;
}
export function personGeometry(THREE, b, ti = 0) {
  const n = b.n, st = 21, a = new Float32Array(n * st), W = faceWeights(b, ti);
  for (let i = 0; i < n; i++) {
    const o = i * st;
    a.set(b.P.slice(i * 3, i * 3 + 3), o); a.set(b.N.slice(i * 3, i * 3 + 3), o + 3); a.set(b.S.slice(i * 4, i * 4 + 4), o + 6); a.set(b.A.slice(i * 4, i * 4 + 4), o + 10); a.set(b.X.slice(i * 3, i * 3 + 3), o + 14);
    a.set(W.subarray(i * 4, i * 4 + 4), o + 17);
  }
  const ib = new THREE.InterleavedBuffer(a, st), g = new THREE.InstancedBufferGeometry();
  for (const [name, k, off] of [['position', 3, 0], ['normal', 3, 3], ['sk', 4, 6], ['pa', 4, 10], ['ax', 3, 14], ['fw', 4, 17]]) g.setAttribute(name, new THREE.InterleavedBufferAttribute(ib, k, off));
  g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(b.I, 1) : new THREE.Uint16BufferAttribute(b.I, 1));
  return g;
}

// ---------------------------------------------------------------- bicycle (one mesh; parts turn in the shader)
// sk.x = part: 0 frame, 1 rear wheel, 2 front wheel (and steer), 3 crank, 4 pedal L, 5 pedal R, 6 fork and bars (steer)
// pa.x = colour: 0 frame paint, 1 tyre, 2 metal, 3 saddle/grips; ax = the pivot the part turns about
export function buildBike(q = 1) {
  const b = new Build(), W = BIKE, sg = (n1, n0) => q ? n1 : n0;
  const part = (p, col, pivot) => () => ({ sk: [p, 0, 1, 0], pa: [col, 0, 0, 1], ax: pivot });
  const rod = (a, c, r, p, col, pivot = [0, 0, 0], n = sg(6, 4)) => b.tube([{ c: a, rx: r }, { c, rx: r }], n, { s: Math.abs(norm(sub(c, a))[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], u: [0, 0, 1], attr: part(p, col, pivot) });
  const head = [0, 0.86, 0.5], headLow = [0, 0.66, 0.555], seatTop = [0, W.saddle[1] - 0.06, W.saddle[2] + 0.02];
  // frame: down tube, seat tube, top tube, stays
  rod(W.bb, headLow, 0.018, 0, 0); rod(W.bb, seatTop, 0.016, 0, 0); rod(seatTop, head, 0.015, 0, 0);
  for (const x of [0.045, -0.045]) { rod(add(W.bb, [x * 0.6, 0, -0.02]), add(W.rear, [x, 0, 0]), 0.009, 0, 0); rod(add(seatTop, [x * 0.4, -0.03, -0.01]), add(W.rear, [x, 0, 0]), 0.008, 0, 0); }
  rod(seatTop, add(W.saddle, [0, -0.03, 0]), 0.011, 0, 2);
  b.box(add(W.saddle, [0, -0.015, 0.02]), [0.07, 0.022, 0.13], part(0, 3, [0, 0, 0]));
  // fork, stem and bars (steer about the head tube)
  const pv = head;
  rod(head, headLow, 0.02, 6, 0, pv); for (const x of [0.04, -0.04]) rod(add(headLow, [x * 0.6, 0, 0]), add(W.front, [x, 0, 0]), 0.01, 6, 2, pv);
  const stem = [0, BIKE_BARS[1] - 0.02, BIKE_BARS[2] - 0.03];
  rod(head, stem, 0.013, 6, 2, pv); rod([-0.25, stem[1] + 0.01, stem[2] + 0.02], [0.25, stem[1] + 0.01, stem[2] + 0.02], 0.011, 6, 2, pv);
  for (const x of [0.22, -0.22]) rod([x - 0.04, stem[1] + 0.01, stem[2] + 0.02], [x + 0.04, stem[1] + 0.01, stem[2] + 0.02], 0.016, 6, 3, pv);
  // wheels: tyre, rim and a few spokes
  for (const [c, p] of [[W.rear, 1], [W.front, 2]]) {
    const ring = (r, t, col) => b.tube(Array.from({ length: sg(25, 13) }, (_, i) => { const a = i / (sg(24, 12)) * TAU; return { c: add(c, [0, Math.cos(a) * r, Math.sin(a) * r]), rx: t, ry: t }; }), sg(6, 4), { s: [1, 0, 0], u: [0, 1, 0], attr: part(p, col, c) });
    ring(W.wheel - 0.016, 0.017, 1); ring(W.wheel - 0.04, 0.008, 2);
    for (let i = 0; i < (q ? 12 : 0); i++) { const a = i / 12 * TAU; rod(add(c, [i % 2 ? 0.02 : -0.02, 0, 0]), add(c, [0, Math.cos(a) * (W.wheel - 0.045), Math.sin(a) * (W.wheel - 0.045)]), 0.0018, p, 2, c, 3); }
    rod(add(c, [-0.05, 0, 0]), add(c, [0.05, 0, 0]), 0.018, p, 2, c);
  }
  // crank arms and pedals
  for (const [x, ph, pp] of [[0.075, 0, 4], [-0.075, Math.PI, 5]]) {
    const end = add(W.bb, [x, Math.cos(ph) * W.crank, Math.sin(ph) * W.crank]);
    rod(add(W.bb, [x, 0, 0]), end, 0.012, 3, 2, W.bb);
    b.box(add(end, [x > 0 ? 0.045 : -0.045, 0, 0]), [0.042, 0.01, 0.045], part(pp, 3, end));
  }
  b.tube([{ c: add(W.bb, [0.06, 0, 0]), rx: 0.09 }, { c: add(W.bb, [0.07, 0, 0]), rx: 0.09 }], sg(16, 8), { s: [0, 1, 0], u: [0, 0, 1], attr: part(3, 2, W.bb) });
  return b;
}
