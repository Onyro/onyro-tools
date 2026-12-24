// The shared vehicle materials (WebGPU, TSL). The rule that keeps shader compile time flat (measured: a new strand recipe field costs 13-37 s because every field builds its own 400 KB graph): ONE opaque shader and ONE blended shader serve every vehicle type, every LOD and every instance. What differs lives in - the vertex data: a part label per vertex (body, glass, tyre, rim, trim, lights...), an animation kind with a pivot (wheel, front wheel, rotor, fork...) - the instance data: its first frame builds a pipeline from the cached shader. Lighting is the city's: one `look` (CityLook-like: U.sunDir, sunCol, skyHor, skyTop, fogCol, fogK, amb, night, sh[9]) plus optional light = { shadows, lamps, ao }.
import { P } from './kit.js';

const NT_DONE = new WeakSet();
function cacheNodeTypes(THREE) {
  if (globalThis.__NO_NT) return;      // three's node builder asks a node for its type again on every reference; memoise it (the city materials do the same)
  if (NT_DONE.has(THREE)) return; NT_DONE.add(THREE);
  for (const C of Object.values(THREE)) {
    const p = typeof C === 'function' ? C.prototype : null; if (!p || !Object.prototype.hasOwnProperty.call(p, 'getNodeType') || !(p instanceof THREE.Node || p === THREE.Node.prototype)) continue;
    const orig = p.getNodeType; p.getNodeType = function (builder, output) { if (output !== undefined || builder === undefined) return orig.call(this, builder, output); const m = (this.__nt ??= new WeakMap()); let t = m.get(builder); if (t === undefined) { t = orig.call(this, builder); m.set(builder, t); } return t; };
  }
}

const srgb = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); };
export const toLinear = srgb;
/* The default look of every label: base colour, whether the instance's paint replaces it (inst), metalness, roughness, emissive, clearcoat. */
export const PART_STYLE = {
  [P.body]:      { c: '#ffffff', inst: 1, metal: 0.0, rough: 0.34, emi: 0, coat: 1 },
  [P.glass]:     { c: '#0b1418', inst: 0, metal: 0.0, rough: 0.04, emi: 0, coat: 0 },
  [P.tyre]:      { c: '#0b0b0c', inst: 0, metal: 0.0, rough: 0.92, emi: 0, coat: 0 },
  [P.rim]:       { c: '#9ea3a8', inst: 0, metal: 1.0, rough: 0.28, emi: 0, coat: 0 },
  [P.trim]:      { c: '#0e0e10', inst: 0, metal: 0.0, rough: 0.6, emi: 0, coat: 0 },
  [P.head]:      { c: '#e9edf2', inst: 0, metal: 0.0, rough: 0.08, emi: 0, coat: 0.6 },
  [P.tail]:      { c: '#6a0b08', inst: 0, metal: 0.0, rough: 0.12, emi: 0, coat: 0.6 },
  [P.indicator]: { c: '#c8620a', inst: 0, metal: 0.0, rough: 0.12, emi: 0, coat: 0.5 },
  [P.accent]:    { c: '#ffffff', inst: 1, metal: 0.0, rough: 0.34, emi: 0, coat: 1 },
  [P.chrome]:    { c: '#d6d9dd', inst: 0, metal: 1.0, rough: 0.1, emi: 0, coat: 0 },
  [P.interior]:  { c: '#0a0a0b', inst: 0, metal: 0.0, rough: 0.95, emi: 0, coat: 0 },
  [P.rotor]:     { c: '#101214', inst: 0, metal: 0.0, rough: 0.6, emi: 0, coat: 0 },
  [P.plate]:     { c: '#ffffff', inst: 0, metal: 0.0, rough: 0.4, emi: 0, coat: 0 },
  [P.decal]:     { c: '#ffffff', inst: 0, metal: 0.0, rough: 0.4, emi: 0, coat: 0 },
  [P.cabin]:     { c: '#ffd9a0', inst: 0, metal: 0.0, rough: 0.5, emi: 1.0, coat: 0 },
  [P.shadow]:    { c: '#000000', inst: 0, metal: 0.0, rough: 1, emi: 0, coat: 0 },
  [P.metal]:     { c: '#4a4d52', inst: 0, metal: 0.85, rough: 0.42, emi: 0, coat: 0 },
  [P.frame]:     { c: '#ffffff', inst: 1, metal: 0.55, rough: 0.3, emi: 0, coat: 0.6 },
  [P.seat]:      { c: '#1b1814', inst: 0, metal: 0.0, rough: 0.85, emi: 0, coat: 0 },
  [P.rubber]:    { c: '#09090a', inst: 0, metal: 0.0, rough: 0.9, emi: 0, coat: 0 },
  [P.beacon]:    { c: '#ff3b2a', inst: 0, metal: 0.0, rough: 0.2, emi: 0, coat: 0 },
};
export const N_LABELS = 24;

/** The instance attributes every vehicle mesh carries (each a vec4, one per instance). */
export const INSTANCE = ['iPos', 'iDyn', 'iLook', 'iState', 'iMisc'];

export function createVehicleMaterials(env, opt = {}) {
  const { THREE, TSL } = env; cacheNodeTypes(THREE);
  const { attribute, positionGeometry, positionWorld, cameraPosition, vec2, vec3, vec4, float, uniform, uniformArray, varying, select, mix, clamp, step, fract, floor, abs, max, min, pow, exp, sin, cos, dot, normalize, length, reflect, time, Fn, int, texture, smoothstep } = TSL;
  const look = opt.look, U = look.U, { shadows = null, lamps = null, ao = null } = opt.light ?? {};

  // ---------------------------------------------------------------- the label table
  const T1 = [], T2 = [];
  for (let i = 0; i < N_LABELS; i++) { const s = PART_STYLE[i] ?? PART_STYLE[P.trim], c = srgb(s.c); T1.push(new THREE.Vector4(c[0], c[1], c[2], s.inst)); T2.push(new THREE.Vector4(s.metal, s.rough, s.emi, s.coat)); }
  const tab1 = uniformArray(T1, 'vec4'), tab2 = uniformArray(T2, 'vec4');
  const setStyle = (style) => { for (const [k, s] of Object.entries(style)) { const i = typeof k === 'number' || /^\d+$/.test(k) ? +k : P[k]; if (i == null) continue; const a = T1[i], b = T2[i]; if (s.c != null) { const c = typeof s.c === 'string' ? srgb(s.c) : s.c; a.x = c[0]; a.y = c[1]; a.z = c[2]; } if (s.inst != null) a.w = s.inst; if (s.metal != null) b.x = s.metal; if (s.rough != null) b.y = s.rough; if (s.emi != null) b.z = s.emi; if (s.coat != null) b.w = s.coat; } };

  // ---------------------------------------------------------------- the trim sheet: plates (4 variants), a taxi checker, hazard chevrons, a destination board
  let sheet = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
    const text = ['ΥΖΑ 4821', 'ΙΚΒ 7305', 'LK21 ABC', '12-34']; let seed = 7;     // 0 and 1: Greek (white, blue EU strip, Greek capitals that look like Latin ones), 2: a British rear plate, 3: a Japanese plate
    for (let k = 0; k < 4; k++) {
      const y = 256 - (k + 1) * 32, bg = k === 2 ? '#e8c53a' : '#eceae2'; g.fillStyle = bg; g.beginPath(); g.roundRect(1, y + 1, 126, 30, 4); g.fill();
      if (k === 3) { g.strokeStyle = '#1f7a4a'; g.lineWidth = 2; g.strokeRect(4, y + 4, 120, 24); } else { g.fillStyle = '#1f4aa0'; g.fillRect(1, y + 1, 15, 30); g.fillStyle = '#f4d03f'; g.font = 'bold 8px sans-serif'; g.textBaseline = 'middle'; g.fillText(k === 2 ? 'GB' : 'GR', 4, y + 22); for (let s = 0; s < 8; s++) { g.beginPath(); g.arc(8.5 + Math.cos(s * 0.785) * 4.2, y + 10 + Math.sin(s * 0.785) * 4.2, 0.9, 0, 6.3); g.fill(); } }
      g.fillStyle = k === 3 ? '#1f7a4a' : '#16181b'; g.font = 'bold 20px ui-monospace, Consolas, monospace'; g.textBaseline = 'middle'; g.fillText(text[k], k === 3 ? 32 : 20, y + 17);
    }
    g.fillStyle = '#e9b92b'; g.fillRect(128, 128, 128, 32); g.fillStyle = '#111'; for (let i = 0; i < 16; i++) if (i % 2 === 0) { g.fillRect(128 + i * 8, 128, 8, 16); } else g.fillRect(128 + i * 8, 144, 8, 16);      // taxi checker (v 0.5 - 0.625 from the bottom -> canvas y 96..128 flipped)
    g.fillStyle = '#e9b92b'; g.fillRect(128, 96, 128, 32); g.fillStyle = '#111'; g.beginPath(); for (let i = -2; i < 12; i++) { g.moveTo(128 + i * 14, 128); g.lineTo(128 + i * 14 + 7, 128); g.lineTo(128 + i * 14 + 21, 96); g.lineTo(128 + i * 14 + 14, 96); } g.fill();
    g.fillStyle = '#10141a'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#ffb347'; g.font = 'bold 26px ui-sans-serif, Arial, sans-serif'; g.fillText('14  Central', 8, 26); g.fillText('', 0, 0);
    sheet = new THREE.CanvasTexture(cv); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4; sheet.magFilter = THREE.LinearFilter; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.generateMipmaps = true;
  } else { sheet = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); sheet.needsUpdate = true; }

  // ---------------------------------------------------------------- the vertex program: label, animation, body motion, yaw, place
  // (every value used more than once is a variable: three's WGSL writer pastes an expression's text at each use, which grows exponentially in a deep graph; the first version produced a 5.7 MB shader)
  const normalGeometry = attribute('nrm', 'vec4').xyz;
  const A = { info: attribute('info', 'vec4'), pa: attribute('pa', 'vec4'), uv: attribute('uv', 'vec2'), iPos: attribute('iPos', 'vec4'), iDyn: attribute('iDyn', 'vec4'), iLook: attribute('iLook', 'vec4'), iState: attribute('iState', 'vec4'), iMisc: attribute('iMisc', 'vec4') };
  const rot2 = (a, x, y) => { const c = cos(a).toVar(), s = sin(a).toVar(); return vec2(x.mul(c).sub(y.mul(s)), x.mul(s).add(y.mul(c))); };
  const animate = (isPos) => Fn(() => {        // local animation about the pivot, then the body's pitch / roll / bob (not for wheels), then yaw and the world position
    const kind = A.pa.w.toVar(), wheelA = A.iDyn.x, steer = A.iDyn.y, pitch = A.iDyn.z, bob = A.iDyn.w, roll = A.iMisc.y, yaw = A.iPos.w;
    const eq = (k) => step(k - 0.5, kind).mul(step(kind, k + 0.5)), isWheel = eq(1).add(eq(2)).toVar();
    const spinA = wheelA.mul(isWheel.negate().sub(eq(7).mul(0.6))).toVar();
    const ryA = steer.mul(eq(2).add(eq(6)).add(eq(8))).add(wheelA.mul(eq(3))).toVar();
    const rxA = wheelA.mul(eq(4)).toVar(), rzA = wheelA.mul(eq(5)).toVar();
    const v = (isPos ? positionGeometry : normalGeometry).toVar();
    const q = (isPos ? v.sub(A.pa.xyz) : v).toVar();
    const a1 = rot2(spinA, q.x, q.y).toVar(), q1 = vec3(a1.x, a1.y, q.z).toVar();
    const a2 = rot2(rxA, q1.y, q1.z).toVar(), q2 = vec3(q1.x, a2.x, a2.y).toVar();
    const a3 = rot2(rzA, q2.x, q2.y).toVar(), q3 = vec3(a3.x, a3.y, q2.z).toVar();
    const cs = cos(ryA).toVar(), sn = sin(ryA).toVar(), q4 = vec3(q3.x.mul(cs).add(q3.z.mul(sn)), q3.y, q3.z.mul(cs).sub(q3.x.mul(sn))).toVar();
    const q5 = (isPos ? q4.add(A.pa.xyz) : q4).toVar();
    const body = float(1).sub(isWheel).toVar(), pp = rot2(pitch.mul(body), q5.x, q5.y).toVar(), rr = rot2(roll.mul(body), pp.y, q5.z).toVar();
    const q6 = vec3(pp.x, isPos ? rr.x.add(bob.mul(body)) : rr.x, rr.y).toVar(), cy = cos(yaw).toVar(), sy = sin(yaw).toVar();
    return vec3(q6.x.mul(cy).sub(q6.z.mul(sy)), q6.y, q6.x.mul(sy).add(q6.z.mul(cy)));
  })();
  const worldNormal = varying(normalize(animate(false)), 'vN');
  const vertexPos = animate(true).add(vec3(A.iPos.x, A.iPos.y, A.iPos.z));
  const vLocal = varying(positionGeometry, 'vL');

  // ---------------------------------------------------------------- light (the city's): sky irradiance, the sun, an env lookup, aerial haze
  const S9 = U.sh, irr = (n) => S9[0].add(S9[1].mul(n.y)).add(S9[2].mul(n.z)).add(S9[3].mul(n.x)).add(S9[4].mul(n.x.mul(n.y))).add(S9[5].mul(n.y.mul(n.z))).add(S9[6].mul(n.z.mul(n.z).mul(3).sub(1))).add(S9[7].mul(n.x.mul(n.z))).add(S9[8].mul(n.x.mul(n.x).sub(n.y.mul(n.y))));
  const skyEnv = (r) => { const t = clamp(r.y, 0, 1), sd = max(dot(r, U.sunDir), 0).toVar(), up = mix(vec3(U.skyHor), vec3(U.skyTop), pow(t, 0.5)).add(vec3(U.sunCol).mul(pow(sd, 220).mul(0.25).add(pow(sd, 14).mul(0.03)))); return mix(up, vec3(U.gnd).mul(2.2).add(vec3(U.skyHor).mul(0.12)), smoothstep(float(0.02), float(-0.25), r.y)); };
  const fog = (col, p) => { const v = p.sub(cameraPosition).toVar(), d = length(v).toVar(), vd = v.div(d.max(0.001)).toVar(), hAvg = p.y.add(cameraPosition.y).mul(0.5).max(0), dens = U.fogK.mul(exp(hAvg.mul(-0.006)).mul(0.65).add(0.35)); const t = clamp(float(1).sub(exp(pow(d.mul(dens), 1.35).negate())), 0, 1), scat = vec3(U.sunCol).mul(pow(max(dot(vd, U.sunDir), 0), 5)).mul(0.05); return mix(col, vec3(U.fogCol).add(scat), t); };
  const h13 = (p) => { const p3 = fract(p.mul(0.1031)).toVar(), d = dot(p3, p3.yzx.add(33.33)).toVar(), r = p3.add(d).toVar(); return fract(r.x.add(r.y).mul(r.z)); };

  // ---------------------------------------------------------------- the fragment program
  const labelV = floor(A.info.x.mul(255).add(0.5));
  const shaded = (blended) => Fn(() => {
    const label = labelV.toVar(), isL = (k) => step(k - 0.5, label).mul(step(label, k + 0.5)), li = int(label).toVar();
    const Pw = positionWorld.toVar(), N = normalize(worldNormal).toVar(), V = normalize(cameraPosition.sub(Pw)).toVar(), nv = max(dot(N, V), 0.0001).toVar(), t1 = tab1.element(li).toVar(), t2 = tab2.element(li).toVar();
    const body = vec3(A.iLook.x, A.iLook.y, A.iLook.z).toVar(), flake = A.iLook.w, brake = A.iState.x, head = A.iState.y, ind = A.iState.z, dirt = A.iState.w, liv = A.iMisc.z, seed = A.iMisc.x;
    // colour: the table, or the instance paint; accent = a second paint chosen by livery (0 = the body colour, 1 = black roof, 2 = white roof, 3 = racing stripe, 4 = taxi band)
    const lv1 = step(0.5, liv).mul(step(liv, 1.5)), lv2 = step(1.5, liv).mul(step(liv, 2.5)), accentCol = mix(mix(body, vec3(0.02, 0.02, 0.025), lv1), vec3(0.8, 0.8, 0.78), lv2).toVar();
    const alb0 = mix(t1.xyz, mix(body, accentCol, isL(P.accent)), t1.w).toVar();
    const lz = vLocal.z, ly = vLocal.y.toVar(), stripe = step(abs(lz), 0.11).mul(step(2.5, liv)).mul(step(liv, 3.5)).mul(step(0.5, N.y));
    const occ = mix(float(0.16), float(1), clamp(A.info.y.mul(2.2), 0, 1)).toVar();
    // dirt: the lower part of the car, and the whole thing a little
    const dm = clamp(dirt.mul(float(1.15).sub(smoothstep(float(0.1), float(1.1), ly))), 0, 0.85).toVar(), rough = clamp(t2.y.add(dm.mul(0.5)), 0.02, 1).toVar(), metal = t2.x.mul(float(1).sub(dm)).toVar(), coat = t2.w.mul(float(1).sub(dm.mul(1.2))).toVar();
    // plates and the trim sheet
    const plateIx = floor(seed.mul(3.999)).toVar(), isTex = isL(P.plate).add(isL(P.decal)).toVar(), puv = vec2(A.uv.x, A.uv.y.add(plateIx.mul(0.125).mul(isL(P.plate)))), tex = texture(sheet, puv);
    const alb = mix(mix(mix(alb0, vec3(0.9, 0.9, 0.88), stripe.mul(t1.w).mul(0.9)), vec3(0.17, 0.145, 0.115), dm), tex.rgb, isTex).toVar();
    // metal flake: a sparkle in the paint
    const flk = pow(h13(vLocal.mul(150).floor().add(plateIx.mul(7.3))), 22).mul(flake).mul(0.5).mul(t1.w).toVar();
    // light
    const sh = (shadows ? shadows.visibility(Pw, N, cameraPosition) : float(1)).toVar(), aoK = (ao ? ao.node(Pw, cameraPosition) : float(1)).toVar(), nl = max(dot(N, U.sunDir), 0).toVar();
    const lampL = lamps ? lamps.at(Pw) : vec3(0), irrN = max(irr(N), 0).toVar();
    const F0 = mix(vec3(0.04), alb, metal).toVar(), fr5 = pow(float(1).sub(nv), 5).toVar(), Fr = F0.add(vec3(1).sub(F0).mul(fr5)).toVar(), R = reflect(V.negate(), N).toVar();
    const envR = mix(skyEnv(R), irrN.mul(0.5), clamp(rough.mul(rough).mul(1.6), 0, 1)).mul(aoK.mul(0.5).add(0.5)).toVar();
    const diff = alb.mul(float(1).sub(metal)).mul(irrN.mul(U.amb).mul(aoK).add(vec3(U.sunCol).mul(nl).mul(sh)).add(lampL)).toVar();
    const Hh = normalize(V.add(U.sunDir)).toVar(), nh = max(dot(N, Hh), 0), ex = float(2).div(rough.mul(rough).add(0.0025)).min(900).toVar(), sunSpec = pow(nh, ex).mul(ex.add(8).mul(0.04)).mul(nl).mul(sh).toVar();
    const coatF = float(0.04).add(float(0.96).mul(fr5)).mul(coat).toVar();
    const lit = diff.add(envR.mul(Fr)).add(vec3(U.sunCol).mul(sunSpec).mul(Fr.add(coatF))).add(envR.mul(coatF)).add(vec3(U.sunCol).mul(flk).mul(nl).mul(sh)).mul(occ).toVar();
    // lamps: head (on at night / when the car says so), tail + brake, indicators (blink), the cabin light of a bus
    const side = step(0, lz).mul(2).sub(1), blink = step(0.5, fract(time.mul(1.6))), indOn = max(clamp(ind.mul(side), 0, 1), step(1.5, ind.abs())).mul(blink);
    const emiHead = vec3(1.0, 0.95, 0.82).mul(head.mul(9)).mul(isL(P.head)), tailK = max(brake, head.mul(0.14)), emiTail = vec3(1, 0.05, 0.03).mul(tailK.mul(7)).mul(isL(P.tail));
    const emiInd = vec3(1, 0.5, 0.06).mul(indOn.mul(8).add(0.05)).mul(isL(P.indicator)), emiTab = t1.xyz.mul(t2.z).mul(float(0.25).add(U.night.mul(1.6))).mul(mix(float(1), step(0.5, fract(time.mul(2.2))).mul(2), isL(P.beacon)));
    const col = lit.add(emiHead).add(emiTail).add(emiInd).add(emiTab).toVar();
    // glass: dark tinted reflector, most reflective at grazing angles; rotor blur and the contact shadow are blended
    const gl = isL(P.glass), fres = pow(float(1).sub(nv), 4).toVar(), glassCol = mix(vec3(0.015, 0.025, 0.03), envR, clamp(fres.mul(0.9).add(0.12), 0, 1)).add(vec3(U.sunCol).mul(sunSpec).mul(0.25)).toVar(), glassA = clamp(float(0.4).add(A.info.y.mul(0.6)).add(fres.mul(0.25)).add(dirt.mul(0.1)), 0, 0.98);
    const shadowA = float(0.5).mul(pow(float(1).sub(A.uv.y.mul(A.uv.y)), 2)), rotA = float(0.16);
    const isR = isL(P.rotor), isS = isL(P.shadow), outCol = mix(mix(mix(col, glassCol, gl), vec3(0.06), isR), vec3(0.0), isS).toVar(), outA = mix(mix(mix(float(1), glassA, gl), rotA, isR), shadowA, isS);
    return blended ? vec4(fog(outCol, Pw), outA) : vec4(fog(mix(outCol, glassCol.mul(0.7), gl), Pw), 1);
  })();
  const mk = (extra) => new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: !!opt.tonemap, ...extra });
  const opaque = mk({ side: THREE.FrontSide }); opaque.positionNode = vertexPos; opaque.colorNode = shaded(false);
  const glass = mk({ transparent: true, depthWrite: false, side: THREE.FrontSide }); glass.positionNode = vertexPos; glass.colorNode = shaded(true);
  return { opaque, glass, setStyle, tab1, tab2, sheet, table: { T1, T2 } };
}
