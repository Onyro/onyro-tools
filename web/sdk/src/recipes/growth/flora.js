// The materials of the built (not shelled) growths. `o.gated` (Bloom 3, vine-gate.js): the reveal is read per vertex from the attribute `gst` (0..1, written by the CPU front of each vine) in place of the global grow uniform. One graph per material type; everything else is a uniform or a vertex attribute.
//   solid  stems, coral branches, tube sponges, barnacles, crystals   (kind picks the look: 'stem' | 'coral' | 'crystal')
//   leaf   cards cut into a leaf outline by an alpha test, fluttering in the wind (ivy, kelp-like fronds, sea lettuce)
//   fan    a flat net of ribs and cross-bars cut by an alpha test (sea fans)
//   brain  a blob wrapped in a reaction-diffusion labyrinth (brain coral)
// Vertex attributes every one of them reads (geometry is built once on the CPU in world space and merged, so each type is ONE draw call):
//   gpiv  vec3   the point a vertex scales about when it grows in (a ring centre, a leaf's base)
//   gm    vec4   x = along the structure (0 at the root .. 1, or metres for the ivy), y = phase, z = seed 0..1 (staggers the growth, varies colour), w = sway weight
//   gcol  vec3   a per-colony tint that multiplies the colour ramp
import { tslKit, validateParams } from './kit.js';
import { MOTION } from '../core.js';                                   // calm motion for everything that sways

const hexCol = (THREE, h) => new THREE.Color(h);

/** Common vertex program: grow-in by scaling about the pivot, then sway in the shared wind / current, then the colliders. Returns the position node and writes the varyings. */
function vertexProgram(env, u, vary, o = {}) {
  const { THREE, TSL, wind, colliders } = env, { Fn, attribute, positionGeometry, normalGeometry, float, vec3, mix, sin, cos, normalize, cross, dot, clamp } = TSL, K = tslKit(TSL), ss = K.ss;
  return Fn(() => {
    const pg = positionGeometry, ng = normalize(normalGeometry), piv = attribute('gpiv', 'vec3'), gm = attribute('gm', 'vec4').toVar();
    const stag = u.stagger, rev = o.gated ? clamp(attribute('gst', 'float'), 0, 1) : clamp(u.grow.mul(float(1).add(stag)).sub(gm.z.mul(stag)).sub(gm.x.div(u.span)).div(u.soft), 0, 1), rs = ss(0, 1, rev).toVar();
    const p = piv.add(pg.sub(piv).mul(rs)).toVar(), t = wind.U.time;
    // sway: a slow lean with the wind plus a little flutter, growing with the sway weight (the free end moves most)
    const w = wind.at(piv).mul(u.sway).mul(0.0022), fl = sin(t.mul(u.flutterHz).add(gm.y.mul(6.283))).mul(u.flutter).mul(gm.w);
    p.addAssign(vec3(w.x, w.y.mul(0.3), w.z).mul(gm.w.mul(gm.w).add(gm.w).mul(0.5)).mul(rs)); p.addAssign(vec3(fl, 0, fl.mul(0.7)).mul(0.02).mul(rs));
    if (colliders) p.assign(mix(p, colliders.apply(p, 0.02), ss(0.03, 0.2, gm.w.add(0.1))));
    vary.n.assign(ng); vary.g.assign(gm); vary.piv.assign(piv); vary.pos.assign(pg);
    return p;
  })();
}

function varyings(TSL, name) { const { varyingProperty } = TSL; return { n: varyingProperty('vec3', name + 'N'), g: varyingProperty('vec4', name + 'G'), piv: varyingProperty('vec3', name + 'P'), pos: varyingProperty('vec3', name + 'X'), tint: varyingProperty('vec3', name + 'T') }; }
function readers(TSL, name) { const { varyingProperty } = TSL; return { n: varyingProperty('vec3', name + 'N'), g: varyingProperty('vec4', name + 'G'), piv: varyingProperty('vec3', name + 'P'), pos: varyingProperty('vec3', name + 'X'), tint: varyingProperty('vec3', name + 'T') }; }

const commonUniforms = (TSL, THREE, P) => {
  const { uniform } = TSL;
  return { grow: uniform(0), span: uniform(P.span ?? 1), soft: uniform(0.14), stagger: uniform(0.7), sway: uniform((P.sway ?? 0.5) * MOTION.wind), flutter: uniform((P.flutter ?? 0.3) * MOTION.wobble), flutterHz: uniform((P.flutterHz ?? 1.6) * MOTION.wobbleHz),
    cA: uniform(hexCol(THREE, P.colorBase ?? '#333333')), cB: uniform(hexCol(THREE, P.colorMid ?? '#777777')), cC: uniform(hexCol(THREE, P.colorTip ?? '#cccccc')), glowC: uniform(hexCol(THREE, P.glowColor ?? '#ffffff')), glow: uniform(P.glow ?? 0), rim: uniform(P.rim ?? 0.3), polyp: uniform(P.polyp ?? 0), polypS: uniform(P.polypScale ?? 40), tint: uniform(P.tint ?? 0.3) };
};

/** a mesh from a built geometry with one of the solid looks. kind: 'stem' | 'coral' | 'crystal' | 'barnacle' */
export function createSolid(env, geo, kind, P, o = {}) {
  const { THREE, TSL } = env, { attribute, float, vec3, mix, normalize, dot, abs, positionView, normalViewGeometry: normalView, transformNormalToView, faceDirection, positionWorld, mx_noise_float } = TSL, K = tslKit(TSL), { ss, h31 } = K;
  const u = commonUniforms(TSL, THREE, P), crystal = kind === 'crystal';
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: crystal ? 0.12 : kind === 'stem' ? 0.8 : 0.62, metalness: 0, side: o.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
  const vy = varyings(TSL, 'sd' + kind), rd = readers(TSL, 'sd' + kind);
  mat.positionNode = vertexProgram(env, u, vy, o);
  const g = rd.g, gt = g.x.div(u.span), nn = normalize(rd.n).toVar();
  const ramp = mix(mix(u.cA, u.cB, ss(0, 0.45, gt)), u.cC, ss(0.45, 1, gt)).toVar(), tintC = attribute('gcol', 'vec3');
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))).toVar(), fres = float(1).sub(ndv).pow(crystal ? 2.2 : 3).toVar();
  let color = ramp.mul(mix(float(1), tintC, u.tint)).toVar(), emis = u.glowC.mul(u.glow).mul(ss(0.7, 1, gt)).add(u.cC.mul(u.rim).mul(fres)).toVar(), nrm = nn;
  if (kind === 'coral' || kind === 'barnacle') {   // polyps: a field of small bumps and darker pores
    const q = rd.pos.mul(u.polypS), cell = TSL.floor(q), f = TSL.fract(q).sub(0.5), d = TSL.length(f).toVar(), bump = float(1).sub(ss(0.1, 0.5, d)).toVar();
    nrm = normalize(nn.add(f.sub(nn.mul(dot(f, nn))).mul(bump.mul(u.polyp).mul(1.4))));
    color = color.mul(float(1).sub(float(1).sub(bump).mul(u.polyp).mul(0.28))).mul(float(0.85).add(h31(cell).mul(0.3))).toVar(); emis = emis.add(u.glowC.mul(u.glow).mul(bump.mul(0.25)).mul(ss(0.3, 0.9, gt)));
  }
  if (kind === 'stem') { const nz = mx_noise_float(rd.pos.mul(18)).mul(0.5).add(0.5); color = color.mul(float(0.75).add(nz.mul(0.5))).toVar(); }
  if (crystal) {   // a faceted, translucent look without refraction: the glow rises toward the tip and at grazing angles, a slow hue slides with the view angle
    const hue = vec3(0.5, 0.5, 0.5).add(TSL.cos(vec3(0, 2.1, 4.2).add(ndv.mul(4.5)).add(g.z.mul(6))).mul(0.5));
    color = mix(color, color.mul(hue), 0.35).toVar(); emis = emis.add(color.mul(float(0.25).add(ss(0.2, 1, gt).mul(0.55)))).add(hue.mul(fres).mul(0.35)); mat.roughness = 0.06;
  }
  mat.colorNode = color; mat.emissiveNode = emis; mat.normalNode = transformNormalToView(nrm).mul(faceDirection);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.growth = true; mesh.name = 'growth-' + kind; void positionWorld;
  return { mesh, material: mat, u, setParams(p) { setCommon(THREE, u, p); } };
}

export function setCommon(THREE, u, p) {
  const set = (k, v) => { if (v != null && u[k]) u[k].value = v; };
  if (p.colorBase) u.cA.value.set(p.colorBase); if (p.colorMid) u.cB.value.set(p.colorMid); if (p.colorTip) u.cC.value.set(p.colorTip); if (p.glowColor) u.glowC.value.set(p.glowColor);
  set('glow', p.glow); set('rim', p.rim); set('polyp', p.polyp); set('polypS', p.polypScale); set('sway', p.sway != null ? p.sway * MOTION.wind : null); set('flutter', p.flutter != null ? p.flutter * MOTION.wobble : null); set('flutterHz', p.flutterHz != null ? p.flutterHz * MOTION.wobbleHz : null); set('tint', p.tint);
}

/** leaf cards: geometry has gpiv, gm, guv (vec2: u across -1..1, v along 0..1), gaxis (vec3: the hinge the leaf flutters about), gcol */
export function createLeaf(env, geo, P, o = {}) {
  const { THREE, TSL, wind, colliders } = env, { Fn, attribute, positionGeometry, normalGeometry, float, vec2, vec3, mix, sin, cos, normalize, cross, dot, abs, clamp, fract, varyingProperty, transformNormalToView, faceDirection, positionView, normalViewGeometry: normalView } = TSL, K = tslKit(TSL), { ss, h31 } = K;
  const u = commonUniforms(TSL, THREE, { ...P, span: P.span ?? 1 }); u.shape = TSL.uniform(P.leafShape ?? 0); u.vein = TSL.uniform(P.vein ?? 0.5);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide, transparent: false });
  const vN = varyingProperty('vec3', 'lfN'), vG = varyingProperty('vec4', 'lfG'), vU = varyingProperty('vec2', 'lfU'), vT = varyingProperty('vec3', 'lfT');
  mat.positionNode = Fn(() => {
    const pg = positionGeometry, ng = normalize(normalGeometry), piv = attribute('gpiv', 'vec3'), gm = attribute('gm', 'vec4').toVar(), ax = normalize(attribute('gaxis', 'vec3')), uv = attribute('guv', 'vec2');
    const rev = o.gated ? clamp(attribute('gst', 'float'), 0, 1) : clamp(u.grow.mul(float(1).add(u.stagger)).sub(gm.z.mul(u.stagger)).sub(gm.x.div(u.span)).div(u.soft), 0, 1), rs = ss(0, 1, rev).toVar(), t = wind.U.time;
    const wv = wind.at(piv).length().mul(u.sway).mul(0.012).add(0.015).toVar(), ang = sin(t.mul(u.flutterHz).add(gm.y.mul(6.283))).mul(0.6).add(sin(t.mul(u.flutterHz.mul(2.7)).add(gm.y.mul(17))).mul(0.4)).mul(wv).mul(u.flutter.mul(3)).mul(uv.y.mul(0.8).add(0.2)).toVar();
    const c = cos(ang), s = sin(ang), rel = pg.sub(piv).toVar(), rot = rel.mul(c).add(cross(ax, rel).mul(s)).add(ax.mul(dot(ax, rel).mul(float(1).sub(c)))), nrot = ng.mul(c).add(cross(ax, ng).mul(s)).add(ax.mul(dot(ax, ng).mul(float(1).sub(c))));
    const p = piv.add(rot.mul(rs)).toVar(); if (colliders) p.assign(mix(p, colliders.apply(p, 0.03), 0.9));
    vN.assign(nrot); vG.assign(gm); vU.assign(uv); vT.assign(attribute('gcol', 'vec3')); return p;
  })();
  const rn = varyingProperty('vec3', 'lfN'), rg = varyingProperty('vec4', 'lfG'), ru = varyingProperty('vec2', 'lfU'), rt = varyingProperty('vec3', 'lfT');
  const uu = ru.x, vv = ru.y, hw = ss(0, 0.12, vv).mul(float(1).sub(ss(0.55, 1, vv).pow(1.6))).mul(float(1).add(cos(vv.mul(9.5)).mul(0.22).mul(float(1).sub(vv)))).mul(0.98).toVar(), shape = float(abs(uu).lessThan(hw)).toVar();
  mat.opacityNode = shape; mat.alphaTest = 0.5; mat.alphaToCoverage = true;
  const mid = float(1).sub(ss(0.0, 0.1, abs(uu))), side = float(1).sub(ss(0.0, 0.06, abs(fract(vv.mul(4.5).add(abs(uu).mul(1.8))).sub(0.5)).sub(0.04))).mul(ss(0.1, 0.3, vv)), veins = max(mid, side.mul(0.5)).mul(u.vein).toVar();
  const base = mix(mix(u.cA, u.cB, ss(0, 0.5, vv)), u.cC, ss(0.5, 1, vv)).toVar(), color = mix(base, base.mul(rt), u.tint).mul(float(0.8).add(h31(vec3(rg.z, rg.y, 1.7)).mul(0.4))).add(veins.mul(0.1)).toVar();
  const ndv = abs(dot(normalize(normalView), normalize(positionView.negate()))), fres = float(1).sub(ndv).pow(2);
  mat.colorNode = color; mat.emissiveNode = u.glowC.mul(u.glow).mul(ss(0.5, 1, vv)).add(color.mul(0.12)).add(u.cC.mul(u.rim).mul(fres)); mat.normalNode = transformNormalToView(normalize(rn)).mul(faceDirection);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.growth = true; mesh.name = 'growth-leaf';
  return { mesh, material: mat, u, setParams(p) { setCommon(THREE, u, p); } };
}
function max(a, b) { return a.max(b); }
export { validateParams };
