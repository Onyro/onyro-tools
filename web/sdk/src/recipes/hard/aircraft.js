// Aircraft: plane (fuselage revolve, airfoil wings with taper, sweep and dihedral, tail, engines), helicopter (main and tail rotors that spin), drone (four rotors). Same labels and the same
// animation kinds as the road vehicles: the instance's `wheel` angle is the rotor phase (fleet.add({ wheel: phase })), so one shader flies them all. flightPath() gives the curves they fly along.
import { Part, P, ANIM, T, ramp, lerp, clamp, TAU } from './kit.js';
import { num, int, col, en, RES, impostor, lamp, defaultsOf, validateWith, variantWith } from './common.js';

const fam = (id, label, schema, build, PRESETS, tags) => {
  const defaults = () => defaultsOf(schema), validate = (p) => validateWith(schema, p), variant = (seed, base = defaults(), amount = 0.5) => validate(variantWith(schema, validate(base), seed, amount)), preset = (n) => validate({ ...PRESETS[n] });
  return { meta: { id, label, family: 'aircraft', tags, wheelR: () => 0.05 }, schema, build, PRESETS, defaults, validate, variant, preset };
};
const blades = (b, n, len, wid, thick, pivot, anim, part = P.metal) => { b.with({ anim: ANIM[anim], pivot }, () => { for (let k = 0; k < n; k++) b.at(T.chain(T.move(...pivot), anim === 'rotorY' ? T.rotY(TAU * k / n) : anim === 'rotorX' ? T.rotX(TAU * k / n) : T.rotZ(TAU * k / n)), () => b.with({ part, shade: 0.35 }, () => b.box(anim === 'rotorY' ? { c: [len / 2, 0, 0], s: [len, thick, wid], round: thick * 0.3, seg: 1 } : anim === 'rotorX' ? { c: [0, len / 2, 0], s: [thick, len, wid], round: thick * 0.3, seg: 1 } : { c: [len / 2, 0, 0], s: [len, wid, thick], round: thick * 0.3, seg: 1 }))); }); };
const disc = (b, r, pivot, anim, lod) => { if (lod >= 2) return; b.with({ part: P.rotor, anim: ANIM[anim], pivot }, () => b.at(T.chain(T.move(...pivot), anim === 'rotorX' ? T.rotZ(Math.PI / 2) : anim === 'rotorZ' ? T.rotX(Math.PI / 2) : T.rotY(0)), () => b.disc({ r, seg: 18, out: [0, -1, 0] }))); };

// ================================================================= plane
export const plane = (() => {
  const schema = {
    length: num(24, 6, 60, 'fuselage length', { unit: 'm', vary: 0.3 }), radius: num(1.9, 0.5, 3.4, 'fuselage radius', { unit: 'm', vary: 0.25 }), span: num(26, 8, 65, 'wing span', { unit: 'm', vary: 0.3 }), sweep: num(0.5, 0, 0.75, 'wing sweep', { unit: 'rad', vary: 0.4 }),
    taper: num(0.38, 0.2, 0.8, 'tip chord over root chord', { vary: 0.3 }), dihedral: num(0.05, -0.05, 0.14, 'wing dihedral', { unit: 'rad', vary: 0.4 }), wingLow: num(0.7, 0, 1, '1 = a low wing, 0 = a high wing', { vary: 0 }), engines: int(2, 0, 4, 'engines on the wings', { vary: 0 }), jet: num(1, 0, 1, '1 = jet nacelles, 0 = propellers', { vary: 0 }),
    tailH: num(0.2, 0, 1, 'how high the tailplane sits on the fin (1 = T-tail)', { vary: 0.3 }), colorBody: col('#eceae4', 'fuselage'), colorAccent: col('#1d6fa5', 'fin and engines'), livery: int(0, 0, 4, 'livery', { vary: 0 }),
  };
  function build(p, lod = 0) {
    const b = new Part(), L = p.length, R = p.radius, x0 = -L / 2, x1 = L / 2, seg = Math.max(8, RES[lod].ws - 4), rr = ramp([[0, 0.12], [0.1, 0.4], [0.3, 0.9], [0.42, 1], [0.86, 1], [0.95, 0.65], [1, 0.06]]);
    if (lod >= 3) { b.with({ part: P.body, shade: 0.5 }, () => { b.box({ c: [0, 0, 0], s: [L, R * 1.9, R * 1.9], round: R * 0.8, seg: 1 }); b.box({ c: [-L * 0.08, -R * 0.3, 0], s: [L * 0.14, 0.4, p.span], round: 0.1, seg: 1 }); b.box({ c: [-L * 0.44, R * 1.2, 0], s: [L * 0.1, R * 2, 0.4], round: 0.1, seg: 1 }); }); return b.finish(); }
    const wy = lerp(R * 0.55, -R * 0.55, p.wingLow);
    b.with({ part: P.body, shade: 0.5 }, () => b.revolve({ prof: Array.from({ length: lod === 0 ? 28 : 14 }, (_, i) => { const n = lod === 0 ? 28 : 14, t = i / (n - 1); return [lerp(x0, x1, t), R * rr(t)]; }), seg, axis: 'x', crease: 1.2 }));
    if (lod <= 1) {
      b.mirror((bb) => bb.quad([x0 + L * 0.46, R * 0.28, R * 0.955], [x0 + L * 0.84, R * 0.28, R * 0.955], [x0 + L * 0.84, R * 0.46, R * 0.9], [x0 + L * 0.46, R * 0.46, R * 0.9], { part: P.glass, shade: 1 }));         // the window strip
      b.with({ part: P.glass, shade: 1 }, () => b.blob({ c: [x1 - L * 0.07, R * 0.34, 0], r: [L * 0.05, R * 0.28, R * 0.62], seg: 8 }));                                                                          // cockpit
    }
    // wings: airfoil sections root to tip; the chord runs toward -x, so the wing is built in a turned frame
    const root = L * 0.2, tip = root * p.taper, hs = p.span / 2, wx = x0 + L * 0.58, nS = lod === 0 ? 8 : 3;
    b.mirror((bb) => bb.at(T.chain(T.move(wx, wy, 0), T.rotY(Math.PI)), () => bb.with({ part: P.body, shade: 0.5 }, () => bb.wing({ n: nS, ch: lod === 0 ? 10 : 5, span: (t) => [Math.tan(p.sweep) * hs * t, Math.tan(p.dihedral) * hs * t, hs * t * (t > 0 ? 1 : 1) + R * 0.3], chord: (t) => lerp(root, tip, t), thick: (t) => lerp(0.13, 0.09, t), twist: (t) => -0.04 * t }))));
    // tail: a fin and a tailplane
    const fh = R * 2.3, fx = x0 + L * 0.06;
    b.with({ part: P.accent, shade: 0.5 }, () => {
      b.at(T.chain(T.move(fx, R * 0.4, 0), T.rotX(-Math.PI / 2)), () => b.wing({ n: 3, ch: 6, span: (t) => [Math.tan(0.7) * fh * t * 0.9, 0, fh * t], chord: (t) => lerp(L * 0.16, L * 0.08, t), thick: () => 0.1 }));
    });
    const th = lerp(R * 0.3, R * 0.4 + fh * 0.97, p.tailH);
    b.mirror((bb) => bb.at(T.chain(T.move(fx + L * 0.012, th, 0), T.rotY(Math.PI)), () => bb.with({ part: P.body, shade: 0.5 }, () => bb.wing({ n: 3, ch: 6, span: (t) => [Math.tan(0.55) * R * 2.4 * t, 0, R * 2.4 * t + R * 0.15], chord: (t) => lerp(L * 0.1, L * 0.05, t), thick: () => 0.1 }))));
    // engines on the wings
    const ne = p.engines, zs = ne >= 4 ? [0.3, 0.55] : ne === 3 ? [0.32] : ne >= 2 ? [0.34] : [];
    for (const f of zs) {
      const z = hs * f + R * 0.3, ex = wx - Math.tan(p.sweep) * hs * f + L * 0.02, ey = wy + Math.tan(p.dihedral) * hs * f - R * 0.5, er = p.jet > 0.5 ? R * 0.42 : R * 0.18, el = p.jet > 0.5 ? L * 0.1 : L * 0.075;
      b.mirror((bb) => bb.at(T.move(ex, ey, z), () => {
        bb.with({ part: P.accent, shade: 0.5 }, () => bb.revolve({ prof: [[-el * 0.5, er * 0.7], [-el * 0.45, er * 0.95], [0, er], [el * 0.45, er * 0.92], [el * 0.5, er * 0.8]], seg: Math.max(8, seg - 4), axis: 'x', crease: 1 }));
        if (lod <= 1) { bb.with({ part: P.interior }, () => bb.revolve({ prof: [[el * 0.495, er * 0.8], [el * 0.495, er * 0.15]], seg: 10, axis: 'x', out: [-9, 0, 0] })); if (p.jet > 0.5) blades(bb, 8, er * 0.78, er * 0.12, 0.02, [el * 0.49, 0, 0], 'rotorX'); else { blades(bb, 3, er * 3.2, er * 0.45, 0.03, [el * 0.52, 0, 0], 'rotorX'); disc(bb, er * 3.2, [el * 0.52, 0, 0], 'rotorX', lod); } }
        bb.with({ part: P.metal }, () => bb.box({ c: [el * 0.1, er * 0.8, -z * 0 + 0], s: [el * 0.4, er * 0.7, er * 0.25], round: er * 0.08, seg: 1 }));
      }));
    }
    if (lod <= 1) b.with({ part: P.beacon, shade: 0.5 }, () => { b.blob({ c: [x0 + L * 0.02, R * 0.4 + fh, 0], r: [0.25, 0.2, 0.2], seg: 6 }); b.blob({ c: [wx - L * 0.02, wy - R * 0.9, 0], r: [0.25, 0.15, 0.2], seg: 6 }); });
    b.socket('nose', [x1, 0, 0]).socket('tail', [x0, R * 0.4, 0]).socket('wingL', [wx, wy, -hs]).socket('wingR', [wx, wy, hs]);
    return b.finish();
  }
  const PRESETS = { airliner: {}, regional: { length: 16, radius: 1.3, span: 17, sweep: 0.3, engines: 2, jet: 0, taper: 0.5, tailH: 1, colorAccent: '#c8302a', wingLow: 0.3 }, jumbo: { length: 44, radius: 3.0, span: 46, engines: 4, sweep: 0.6, colorAccent: '#2c6e8f' }, light: { length: 8.5, radius: 0.55, span: 11, sweep: 0, engines: 0, taper: 0.7, wingLow: 0, tailH: 0, dihedral: 0.03, colorAccent: '#c8302a' } };
  return fam('vehicle-plane', 'Planes', schema, build, PRESETS, ['plane', 'planes', 'airplane', 'aeroplane', 'aircraft', 'jet', 'airliner', 'flying', 'sky']);
})();

// ================================================================= helicopter
export const helicopter = (() => {
  const schema = {
    length: num(11, 5, 22, 'body length without the rotor', { unit: 'm', vary: 0.3 }), width: num(2.2, 1.2, 3.4, 'cabin width', { unit: 'm', vary: 0.2 }), rotor: num(5.6, 2.5, 11, 'main rotor radius', { unit: 'm', vary: 0.3 }), blades: int(4, 2, 5, 'main rotor blades', { vary: 0 }), boom: num(0.55, 0.3, 0.7, 'tail boom length share', { vary: 0.2 }),
    skids: num(1, 0, 1, 'skids (1) or wheels folded away (0)', { vary: 0 }), colorBody: col('#d9d8d0', 'body'), colorAccent: col('#c8302a', 'stripe'), livery: int(0, 0, 4, 'livery', { vary: 0 }),
  };
  function build(p, lod = 0) {
    const b = new Part(), L = p.length, W = p.width, x0 = -L / 2, x1 = L / 2, bl = L * p.boom, seg = Math.max(8, RES[lod].ws - 6), hubY = W * 1.25;
    if (lod >= 3) return impostor(b, { L: L + 1, W, H: W * 1.2, y0: 0.25, band: null, wheels: [], wheelR: 0.1 });
    b.with({ part: P.body, shade: 0.5 }, () => {
      b.blob({ c: [L * 0.1, W * 0.62, 0], r: [L * 0.34, W * 0.62, W * 0.52], seg: Math.max(10, seg), rings: Math.max(5, seg >> 1) });
      b.tube({ pts: [[-L * 0.12, W * 0.7, 0], [x0 + L * 0.02, W * 0.78, 0], [x0 - bl * 0.5 + L * 0.3, W * 0.85, 0]], r: (t) => lerp(W * 0.3, W * 0.1, t), sides: 8, sub: 3, caps: true });
    });
    if (lod <= 1) b.with({ part: P.glass, shade: 1 }, () => b.blob({ c: [L * 0.3, W * 0.78, 0], r: [L * 0.14, W * 0.38, W * 0.5], seg: 10 }));
    const tx = x0 - bl * 0.5 + L * 0.3;
    b.with({ part: P.accent, shade: 0.5 }, () => { b.at(T.chain(T.move(tx + 0.1, W * 0.85, 0), T.rotX(-Math.PI / 2)), () => b.wing({ n: 3, ch: 5, span: (t) => [0.5 * t, 0, W * 0.75 * t], chord: (t) => lerp(L * 0.12, L * 0.05, t), thick: () => 0.1 })); });
    b.with({ part: P.metal, shade: 0.4 }, () => { b.tube({ pts: [[0, W * 1.1, 0], [0, hubY, 0]], r: 0.1, sides: 6 }); b.blob({ c: [0, hubY + 0.05, 0], r: [0.28, 0.14, 0.28], seg: 8 }); });
    blades(b, p.blades, p.rotor, 0.34, 0.05, [0, hubY + 0.1, 0], 'rotorY'); disc(b, p.rotor, [0, hubY + 0.1, 0], 'rotorY', lod);
    blades(b, 2, W * 0.5, 0.16, 0.03, [tx - 0.3, W * 0.95, 0.2], 'rotorZ'); if (lod <= 1) { b.with({ part: P.rotor, anim: ANIM.rotorZ, pivot: [tx - 0.3, W * 0.95, 0.2] }, () => b.at(T.chain(T.move(tx - 0.3, W * 0.95, 0.2), T.rotX(Math.PI / 2)), () => b.disc({ r: W * 0.5, seg: 12, out: [0, -1, 0] }))); }
    if (p.skids > 0.5) b.with({ part: P.metal, shade: 0.4 }, () => b.mirror((bb) => { bb.tube({ pts: [[L * 0.36, 0.1, W * 0.55], [L * 0.12, 0.02, W * 0.55], [-L * 0.2, 0.02, W * 0.55], [-L * 0.28, 0.14, W * 0.55]], r: 0.045, sides: 5, sub: 2 }); for (const x of [L * 0.14, -L * 0.14]) bb.tube({ pts: [[x, 0.04, W * 0.55], [x, W * 0.28, W * 0.4]], r: 0.04, sides: 5 }); }));
    if (lod <= 1) b.with({ part: P.beacon, shade: 0.5 }, () => b.blob({ c: [tx, W * 1.0, 0], r: [0.12, 0.1, 0.1], seg: 6 }));
    b.socket('nose', [L * 0.4, W * 0.7, 0]).socket('rotor', [0, hubY, 0]);
    return b.finish();
  }
  const PRESETS = { light: {}, rescue: { colorBody: '#c8302a', colorAccent: '#f2f0ea', length: 12 }, heavy: { length: 17, width: 2.9, rotor: 9, blades: 5, boom: 0.5, colorBody: '#5a6a4a', colorAccent: '#2c2f24' }, news: { length: 9, rotor: 5, blades: 3, colorBody: '#2c6e8f', colorAccent: '#e9ba2c' } };
  return fam('vehicle-helicopter', 'Helicopters', schema, build, PRESETS, ['helicopter', 'helicopters', 'chopper', 'rotor', 'aircraft', 'flying', 'sky']);
})();

// ================================================================= drone
export const drone = (() => {
  const schema = {
    size: num(0.6, 0.25, 2.2, 'arm to arm', { unit: 'm', vary: 0.4 }), rotors: int(4, 3, 8, 'rotors (arms)', { vary: 0 }), propR: num(0.2, 0.08, 0.9, 'propeller radius', { unit: 'm', vary: 0.3 }), body: num(0.16, 0.06, 0.6, 'body size', { unit: 'm', vary: 0.3 }),
    camera: num(1, 0, 1, 'a camera gimbal under the body', { vary: 0 }), colorBody: col('#24272b', 'body'), colorAccent: col('#ff7a3a', 'front arms'), livery: int(0, 0, 4, 'livery', { vary: 0 }),
  };
  function build(p, lod = 0) {
    const b = new Part(), s = p.size, n = p.rotors, seg = RES[lod].tube + 2;
    if (lod >= 3) return impostor(b, { L: s * 1.4, W: s * 1.4, H: 0.2, y0: 0, band: null, wheels: [], wheelR: 0.05 });
    b.with({ part: P.body, shade: 0.5 }, () => b.blob({ c: [0, 0, 0], r: [p.body, p.body * 0.55, p.body * 0.8], seg: 10 }));
    for (let k = 0; k < n; k++) {
      const a = TAU * k / n + Math.PI / n, ax = Math.cos(a) * s / 2, az = Math.sin(a) * s / 2, front = Math.cos(a) > 0;
      b.with({ part: front ? P.accent : P.metal, shade: 0.4 }, () => b.tube({ pts: [[0, 0, 0], [ax, 0.01, az]], r: 0.012 + s * 0.012, sides: seg }));
      b.with({ part: P.trim, shade: 0.3 }, () => b.at(T.move(ax, 0.02, az), () => b.revolve({ prof: [[0, 0.03 + s * 0.02], [0.05 + s * 0.04, 0.03 + s * 0.02]], seg: 8, axis: 'y' })));
      blades(b, 2, p.propR, p.propR * 0.16, 0.006, [ax, 0.07 + s * 0.04, az], 'rotorY'); disc(b, p.propR, [ax, 0.07 + s * 0.04, az], 'rotorY', lod);
      if (lod <= 1) b.with({ part: front ? P.head : P.tail, shade: 0.5 }, () => b.blob({ c: [ax * 1.02, 0.0, az * 1.02], r: [0.02, 0.02, 0.02], seg: 4 }));
    }
    if (p.camera > 0.5 && lod <= 1) b.with({ part: P.trim, shade: 0.3 }, () => { b.blob({ c: [p.body * 0.5, -p.body * 0.62, 0], r: [p.body * 0.35, p.body * 0.3, p.body * 0.3], seg: 8 }); b.with({ part: P.glass, shade: 1 }, () => b.blob({ c: [p.body * 0.8, -p.body * 0.62, 0], r: [p.body * 0.1, p.body * 0.16, p.body * 0.16], seg: 6 })); });
    return b.finish();
  }
  const PRESETS = { quad: {}, mini: { size: 0.3, propR: 0.1, body: 0.08, camera: 0, colorBody: '#e8e6dc' }, cargo: { size: 1.7, propR: 0.6, body: 0.45, rotors: 6, colorBody: '#c9a227', colorAccent: '#16181b' }, racer: { size: 0.42, propR: 0.13, body: 0.09, colorAccent: '#e11d48' } };
  return fam('vehicle-drone', 'Drones', schema, build, PRESETS, ['drone', 'drones', 'quadcopter', 'uav', 'flying', 'sky']);
})();

// ================================================================= flying: curves above the city
/** A seeded flight path: pose(t) -> { x, y, z, yaw, pitch, roll, v } for a kind ('plane' | 'helicopter' | 'drone'), a circuit round (cx, cz). Planes fly a wide banked oval, helicopters a tighter circuit at a lower altitude, drones hop between hover points. */
export function flightPath(kind, seed, cx = 0, cz = 0) {
  const r = (n) => { let h = Math.imul(seed * 977 + n * 131 + 0x9e3779b9, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  if (kind === 'drone') { const pts = Array.from({ length: 6 }, (_, i) => [cx + (r(i) - 0.5) * 260, 18 + r(i + 9) * 45, cz + (r(i + 20) - 0.5) * 260]); return (t) => { const T0 = 7, k = Math.floor(t / T0) % pts.length, u = (t % T0) / T0, a = pts[k], b = pts[(k + 1) % pts.length], e = u * u * (3 - 2 * u), x = a[0] + (b[0] - a[0]) * e, y = a[1] + (b[1] - a[1]) * e + Math.sin(t * 1.3) * 0.15, z = a[2] + (b[2] - a[2]) * e, yaw = Math.atan2(b[2] - a[2], b[0] - a[0]), mv = Math.sin(u * Math.PI); return { x, y, z, yaw, pitch: -0.18 * mv, roll: Math.sin(t * 0.9) * 0.03, v: 6 * mv }; }; }
  const R = kind === 'plane' ? 520 + r(1) * 380 : 150 + r(2) * 160, Rz = R * (0.6 + r(3) * 0.3), v = kind === 'plane' ? 62 + r(4) * 20 : 24 + r(5) * 10, alt = kind === 'plane' ? 150 + r(6) * 90 : 70 + r(7) * 40, ph = r(8) * TAU, dir = r(9) < 0.5 ? 1 : -1, w = v / ((R + Rz) / 2) * dir;
  return (t) => { const a = ph + w * t, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * Rz, dx = -Math.sin(a) * R * w, dz = Math.cos(a) * Rz * w, sp = Math.hypot(dx, dz), curv = Math.abs(w) * 1.0; return { x, y: alt + Math.sin(a * 2) * 6, z, yaw: Math.atan2(dz, dx), pitch: kind === 'helicopter' ? -0.1 : Math.cos(a * 2) * 0.02, roll: Math.sign(w) * Math.min(0.5, sp * curv / 9.8), v: sp }; };
}
