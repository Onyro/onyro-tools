// Material layers for every solid villa surface, one material per type, procedural (no textures). Each pattern returns
// colour, a height in metres (fed to the bump layer: mortar, joints, tie holes, board marks, grout, tiles) and roughness.
// render, concrete (board-formed), panel (Ando tie-hole panels), brick (glazed stretcher bond), stone (ashlar),
// timber (boards), paving (big slabs), trim (smooth stone), tile (mosaic), roof (membrane / clay / slate / metal by `kind`),
// interior: plaster, floor (oak / stone / terrazzo / concrete by `kind`), cabinet, worktop, white (ceramic), dark, metalInt,
// timberInt, trimInt, tileInt (large-format wall tiles), fabric (curtains), mirror.
// Colour comes from the per-object `tint`; exterior types take the wear layer; interior types take the lamp layer.
// Solid and opaque: no alpha (the dithered LOD fade is a mask, not blending).
import { objectUniforms, helpers, fadeMask } from './villa-objects.js';
import { wearLayer } from './villa-wear.js';
import { lampLayer, previewAO } from './villa-lamp.js';
import { bumpNormal } from './villa-bump.js';
import { villaClose } from './villa-close.js'; import { newLook } from '../../../shading/look-rounds.js'; import { shadowLean } from '../../../shading/detail-layers.js';
export const meta = { id: 'villa-surfaces', label: 'Villa surfaces', note: 'Render, concrete, panels, brick, stone, timber, paving, trim, tile, roofs, interior finishes; colour + relief + roughness.' };
export const schema = {
  boardH: { type: 'number', default: 0.15, min: 0.05, max: 0.4, step: 0.005, unit: 'm', section: 'Materials', desc: 'Board height of board-formed concrete.', words: ['wider boards'] },
  panelW: { type: 'number', default: 1.8, min: 0.6, max: 3.6, step: 0.05, unit: 'm', section: 'Materials', desc: 'Formwork panel width (concrete and panels).', words: ['bigger panels'] },
  panelH: { type: 'number', default: 0.9, min: 0.4, max: 2.4, step: 0.05, unit: 'm', section: 'Materials', desc: 'Formwork panel height.', words: [] },
  tieHoles: { type: 'number', default: 1, min: 0, max: 1, step: 1, section: 'Materials', desc: 'Show tie holes in concrete panels.', words: ['tie holes'] },
  brickW: { type: 'number', default: 0.24, min: 0.1, max: 0.5, step: 0.005, unit: 'm', section: 'Materials', desc: 'Brick length.', words: ['longer bricks'] },
  brickH: { type: 'number', default: 0.075, min: 0.04, max: 0.2, step: 0.005, unit: 'm', section: 'Materials', desc: 'Brick course height.', words: [] },
  slabW: { type: 'number', default: 1.2, min: 0.3, max: 3, step: 0.05, unit: 'm', section: 'Materials', desc: 'Paving slab length.', words: ['bigger paving'] },
  slabD: { type: 'number', default: 0.6, min: 0.3, max: 3, step: 0.05, unit: 'm', section: 'Materials', desc: 'Paving slab width.', words: [] },
  mottle: { type: 'number', default: 1, min: 0, max: 3, step: 0.01, section: 'Materials', desc: 'Colour mottling of every surface.', words: ['more patchy', 'even colour'] },
};
const cache = new WeakMap();
export function uniforms(THREE, TSL) { let u = cache.get(TSL); if (!u) { u = {}; for (const k in schema) u[k] = TSL.uniform(schema[k].default); cache.set(TSL, u); } return u; }
const EXTERIOR = ['render', 'concrete', 'panel', 'brick', 'stone', 'timber', 'paving', 'trim', 'tile', 'roof'];
const ROUGH = { render: 0.9, concrete: 0.86, panel: 0.58, brick: 0.42, stone: 0.82, timber: 0.72, paving: 0.74, trim: 0.55, tile: 0.22, roof: 0.72, plaster: 0.92, floor: 0.45, cabinet: 0.38, worktop: 0.22, white: 0.08, dark: 0.35, metalInt: 0.28, timberInt: 0.55, trimInt: 0.65, tileInt: 0.18, fabric: 0.95, mirror: 0.02 };
const METAL = { metalInt: 0.85, mirror: 1 };
export const TYPES = EXTERIOR.concat(['plaster', 'floor', 'cabinet', 'worktop', 'white', 'dark', 'metalInt', 'timberInt', 'trimInt', 'tileInt', 'fabric', 'mirror']);

function pattern(THREE, TSL, kind) {
  const { attribute, vec2, vec3, float, fract, floor, abs, min, max, smoothstep, step, mix, length, mx_noise_float, mx_fractal_noise_float, clamp, sin, cos, pow } = TSL;
  const U = objectUniforms(THREE, TSL), P = uniforms(THREE, TSL), { hash2 } = helpers(TSL), uv = attribute('uvm', 'vec2'), t = U.tint;
  const fbm = (s, o = 0, oct = 3) => mx_fractal_noise_float(vec3(uv.x.mul(s), uv.y.mul(s), U.seed.mul(7.3).add(o)), oct, 2.0, 0.5, 1.0).mul(0.5).add(0.5);
  const nz = (s, o = 0) => mx_noise_float(vec3(uv.x.mul(s), uv.y.mul(s), float(o).add(U.seed.mul(3.1))));
  const mott = (s, a) => float(1).add(fbm(s).sub(0.5).mul(a).mul(P.mottle));
  const line = (x, w) => smoothstep(0, w, min(x, float(1).sub(x))); // 0 on the joint, 1 in the field
  const R = (b, d) => float(ROUGH[kind]).add(d ?? 0);
  switch (kind) {
    case 'render': {
      const big = fbm(0.18, 5), trowel = fbm(2.2, 1, 4), fine = nz(55, 2);
      const h = trowel.sub(0.5).mul(0.0022).add(fine.mul(0.00035)).add(big.sub(0.5).mul(0.001));
      return { c: t.mul(mott(0.9, 0.05)).mul(big.sub(0.5).mul(0.06).add(1)).mul(trowel.sub(0.5).mul(0.025).add(1)), h, r: R().add(trowel.sub(0.5).mul(0.08)) };
    }
    case 'concrete': {
      const b = fract(uv.y.div(P.boardH)), row = floor(uv.y.div(P.boardH)), boardId = hash2(row, 4.4), board = line(b, 0.05);
      const grain = mx_noise_float(vec3(uv.x.mul(2.5).add(boardId.mul(30)), row.mul(3.1), 1)).mul(0.5).add(0.5);
      const pu = fract(uv.x.div(P.panelW.mul(1.333))), pv = fract(uv.y.div(P.panelH.mul(1.333))), seam = line(pu, 0.004).mul(line(pv, 0.008));
      const tu = fract(uv.x.div(0.6).add(0.5)).sub(0.5).mul(0.6), tv = fract(uv.y.div(0.6).add(0.25)).sub(0.5).mul(0.6), tr = length(vec2(tu, tv));
      const tie = smoothstep(0.011, 0.02, tr), tieM = mix(float(1), tie, P.tieHoles);
      const pores = step(0.8, nz(38, 6).mul(0.5).add(0.5)), bloom = fbm(0.6, 9);
      const h = float(1).sub(board).mul(0.0018).add(seam.sub(1).mul(0.003)).add(tieM.sub(1).mul(0.018)).sub(pores.mul(0.0015)).add(grain.sub(0.5).mul(0.0016)).add(fbm(3, 2).sub(0.5).mul(0.0015));
      const c = t.mul(mott(0.7, 0.14)).mul(boardId.sub(0.5).mul(0.05).add(1)).mul(grain.sub(0.5).mul(0.06).add(1)).mul(seam.mul(0.08).add(0.92)).mul(tieM.mul(0.5).add(0.5)).mul(float(1).sub(pores.mul(0.12))).mul(bloom.sub(0.5).mul(0.08).add(1));
      return { c, h, r: R().add(grain.sub(0.5).mul(0.08)).sub(bloom.sub(0.5).mul(0.05)) };
    }
    case 'panel': {
      const pu = fract(uv.x.div(P.panelW)), pv = fract(uv.y.div(P.panelH)), seam = line(pu, 0.006).mul(line(pv, 0.012));
      const hu = fract(pu.mul(3)).sub(0.5).mul(P.panelW.div(3)), hv = fract(pv.mul(2)).sub(0.5).mul(P.panelH.div(2)), r = length(vec2(hu, hv));
      const cone = smoothstep(0.008, 0.024, r), tie = mix(float(1), cone, P.tieHoles), pid = hash2(floor(uv.x.div(P.panelW)), floor(uv.y.div(P.panelH)));
      const h = seam.sub(1).mul(0.005).add(tie.sub(1).mul(0.022)).add(fbm(4, 3).sub(0.5).mul(0.0006));
      const c = t.mul(mott(0.5, 0.07)).mul(pid.mul(0.05).add(0.975)).mul(seam.mul(0.16).add(0.84)).mul(tie.mul(0.55).add(0.45)).mul(float(1).sub(smoothstep(0.024, 0.04, r).oneMinus().mul(0.05)));
      return { c, h, r: R().add(pid.sub(0.5).mul(0.08)) };
    }
    case 'brick': {
      const row = floor(uv.y.div(P.brickH)), off = fract(row.mul(0.5)).mul(P.brickW), bu = uv.x.add(off).div(P.brickW), id = hash2(floor(bu), row);
      const mu = line(fract(bu), 0.045), mv = line(fract(uv.y.div(P.brickH)), 0.14), mortar = mu.mul(mv);
      const face = fbm(9, 4).sub(0.5);
      const h = mortar.sub(1).mul(0.009).add(face.mul(0.0012).mul(mortar)).add(id.sub(0.5).mul(0.0015).mul(mortar));
      const brick = t.mul(id.mul(0.07).add(0.95)).mul(mott(1.2, 0.05)).mul(face.mul(0.04).add(1));
      return { c: mix(t.mul(vec3(0.74, 0.73, 0.7)), brick, mortar), h, field: mortar, r: mix(float(0.9), R().add(id.sub(0.5).mul(0.1)), mortar) };
    }
    case 'stone': {
      const row = floor(uv.y.div(0.32)), len = hash2(row, 3.1).mul(0.5).add(0.45), bu = uv.x.add(hash2(row, 7.7).mul(2)).div(len), id = hash2(floor(bu), row);
      const joint = line(fract(bu), 0.04).mul(line(fract(uv.y.div(0.32)), 0.06)), face = fbm(3.5, 2, 4);
      const h = joint.sub(1).mul(0.02).add(face.sub(0.5).mul(0.008).mul(joint)).add(id.sub(0.5).mul(0.006).mul(joint));
      return { c: mix(t.mul(0.5), t.mul(id.mul(0.25).add(0.82)).mul(mott(1.5, 0.12)).mul(face.sub(0.5).mul(0.12).add(1)), joint), h, r: R().add(face.sub(0.5).mul(0.1)) };
    }
    case 'timber': case 'timberInt': {
      const bw = kind === 'timber' ? 0.14 : 0.18, bu = uv.x.div(bw), id = hash2(floor(bu), 1.3), gap = line(fract(bu), 0.025);
      const grain = mx_noise_float(vec3(uv.x.mul(34), uv.y.mul(1.1).add(id.mul(9)), 2)).mul(0.5).add(0.5), ring = sin(uv.x.mul(90).add(nz(2, 7).mul(6))).mul(0.5).add(0.5);
      const h = gap.sub(1).mul(0.004).add(grain.sub(0.5).mul(0.0007));
      return { c: t.mul(id.mul(0.2).add(0.84)).mul(grain.mul(0.12).add(0.9)).mul(ring.mul(0.06).add(0.97)).mul(gap.mul(0.35).add(0.65)), h, r: R().add(grain.sub(0.5).mul(0.12)) };
    }
    case 'paving': {
      const su = fract(uv.x.div(P.slabW).add(fract(floor(uv.y.div(P.slabD)).mul(0.5)))), sv = fract(uv.y.div(P.slabD)), joint = line(su, 0.006).mul(line(sv, 0.012));
      const id = hash2(floor(uv.x.div(P.slabW).add(fract(floor(uv.y.div(P.slabD)).mul(0.5)))), floor(uv.y.div(P.slabD))), face = fbm(5, 6);
      const h = joint.sub(1).mul(0.005).add(face.sub(0.5).mul(0.0014)).add(id.sub(0.5).mul(0.002).mul(joint));
      return { c: t.mul(id.mul(0.07).add(0.965)).mul(mott(1.1, 0.07)).mul(face.sub(0.5).mul(0.05).add(1)).mul(joint.mul(0.22).add(0.78)), h, r: R().add(id.sub(0.5).mul(0.08)) };
    }
    case 'trim': case 'trimInt': { const f = fbm(4, 8); return { c: t.mul(mott(1.6, 0.05)).mul(f.sub(0.5).mul(0.03).add(1)), h: f.sub(0.5).mul(0.0009), r: R().add(f.sub(0.5).mul(0.06)) }; }
    case 'tile': case 'tileInt': {
      const gw = kind === 'tile' ? 0.05 : 0.6, gh = kind === 'tile' ? 0.05 : 0.3, tu = fract(uv.x.div(gw).add(kind === 'tile' ? 0 : fract(floor(uv.y.div(gh)).mul(0.5)))), tv = fract(uv.y.div(gh));
      const id = hash2(floor(uv.x.div(gw)), floor(uv.y.div(gh))), grout = line(tu, kind === 'tile' ? 0.08 : 0.006).mul(line(tv, kind === 'tile' ? 0.08 : 0.012));
      return { c: t.mul(id.mul(kind === 'tile' ? 0.18 : 0.04).add(kind === 'tile' ? 0.88 : 0.98)).mul(grout.mul(0.22).add(0.78)), h: grout.sub(1).mul(0.002), r: mix(float(0.8), R(), grout) };
    }
    case 'roof': { // kind: 0 membrane, 1 clay tile, 2 slate, 3 standing-seam metal
      const k = U.kind, ru = fract(uv.x.div(0.22)), rv = fract(uv.y.div(0.32)), tid = hash2(floor(uv.x.div(0.22)), floor(uv.y.div(0.32)));
      const clayH = sin(ru.mul(3.14159)).mul(0.022).add(rv.mul(0.01)), clay = t.mul(sin(ru.mul(3.14159)).mul(0.22).add(0.8)).mul(rv.mul(0.2).add(0.82)).mul(tid.mul(0.2).add(0.9)).mul(fbm(3, 5).mul(0.15).add(0.92));
      const sr = floor(uv.y.div(0.25)), su = fract(uv.x.div(0.3).add(fract(sr.mul(0.5)))), sj = line(su, 0.02).mul(line(fract(uv.y.div(0.25)), 0.05)), sid = hash2(floor(uv.x.div(0.3).add(fract(sr.mul(0.5)))), sr);
      const slateH = sj.sub(1).mul(0.006).add(fract(uv.y.div(0.25)).mul(0.005)).add(fbm(8, 3).sub(0.5).mul(0.0015)), slate = t.mul(sj.mul(0.3).add(0.7)).mul(sid.mul(0.18).add(0.88));
      const seamL = float(1).sub(line(fract(uv.x.div(0.5)), 0.03)), seamH = seamL.mul(0.025), seam = t.mul(seamL.mul(0.25).add(0.8)).mul(fbm(0.5, 2).mul(0.1).add(0.95));
      const memb = t.mul(mott(0.6, 0.1)), membH = fbm(1.5, 4).sub(0.5).mul(0.003);
      return { c: k.lessThan(0.5).select(memb, k.lessThan(1.5).select(clay, k.lessThan(2.5).select(slate, seam))), h: k.lessThan(0.5).select(membH, k.lessThan(1.5).select(clayH, k.lessThan(2.5).select(slateH, seamH))), r: k.lessThan(2.5).select(R(), float(0.35)) };
    }
    case 'floor': { // kind: 0 oak boards, 1 stone tiles, 2 terrazzo, 3 polished concrete
      const k = U.kind, bu = uv.x.div(0.2), id = hash2(floor(bu), floor(uv.y.div(1.8).add(hash2(floor(bu), 2.0))));
      const gx = line(fract(bu), 0.012), gy = line(fract(uv.y.div(1.8).add(hash2(floor(bu), 2.0))), 0.003), gap = gx.mul(gy);
      const grain = mx_noise_float(vec3(uv.x.mul(25), uv.y.mul(1.4).add(id.mul(11)), 3)).mul(0.5).add(0.5);
      const oak = t.mul(id.mul(0.22).add(0.84).add(grain.mul(0.08))).mul(gap.mul(0.3).add(0.7));
      const sj = line(fract(uv.x.div(0.9)), 0.004).mul(line(fract(uv.y.div(0.9)), 0.004)), stone = t.mul(sj.mul(0.12).add(0.88)).mul(hash2(floor(uv.x.div(0.9)), floor(uv.y.div(0.9))).mul(0.06).add(0.96)).mul(fbm(3, 1).mul(0.08).add(0.96));
      const chips = step(0.78, nz(60, 4).mul(0.5).add(0.5)), terr = t.mul(float(0.94).sub(chips.mul(0.25)).add(step(0.8, nz(45, 8).mul(0.5).add(0.5)).mul(0.12)));
      const conc = t.mul(mott(0.8, 0.12));
      return { c: k.lessThan(0.5).select(oak, k.lessThan(1.5).select(stone, k.lessThan(2.5).select(terr, conc))),
        h: k.lessThan(0.5).select(gap.sub(1).mul(0.0016).add(grain.sub(0.5).mul(0.0003)), k.lessThan(1.5).select(sj.sub(1).mul(0.002), float(0))),
        r: k.lessThan(0.5).select(R().add(grain.sub(0.5).mul(0.15)), k.lessThan(2.5).select(float(0.3), float(0.25))) };
    }
    case 'plaster': { const f = fbm(3, 2, 4); return { c: t.mul(f.sub(0.5).mul(0.02).add(1)), h: f.sub(0.5).mul(0.0007), r: R() }; }
    case 'fabric': { const w = sin(uv.x.mul(700)).mul(sin(uv.y.mul(700))), s = fbm(1.2, 3); return { c: t.mul(s.mul(0.08).add(0.95)).mul(w.mul(0.03).add(1)), h: w.mul(0.0002), r: R() }; }
    case 'worktop': { const v = fbm(2.5, 9, 4); return { c: t.mul(v.sub(0.5).mul(0.08).add(1)), h: null, r: R().add(v.sub(0.5).mul(0.06)) }; }
    /*
 * the plain kinds (cabinet, white, dark, metalInt, mirror) read their roughness from the material (the same ROUGH value, set in surfaceMaterial),
 * so they write one WGSL program instead of one each (villa-white and villa-dark were 33,251 chars apiece, identical but for the literal)
 */
    default: return { c: t, h: null, r: ROUGH[kind] === undefined ? R() : TSL.materialRoughness };
  }
}
/* the mean colour of each surface kind, for the bounce before the page has seen it (pathtrace/bvh.js ptMaterialOf reads userData.albedoHint) */
const HINT = { white: [0.8, 0.8, 0.78], dark: [0.07, 0.07, 0.07], plaster: [0.72, 0.7, 0.66], fabric: [0.5, 0.45, 0.4], cabinet: [0.45, 0.35, 0.26], worktop: [0.55, 0.53, 0.5], floor: [0.4, 0.3, 0.22], tileInt: [0.6, 0.6, 0.58], trimInt: [0.8, 0.79, 0.76], timberInt: [0.42, 0.3, 0.2], metalInt: [0.5, 0.5, 0.5] };
export function surfaceMaterial(THREE, TSL, kind) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: ROUGH[kind] ?? 0.7, metalness: METAL[kind] ?? 0 });
  const p = pattern(THREE, TSL, kind);
  let col = p.c, rough = p.r;
  if (EXTERIOR.includes(kind)) { const w = wearLayer(THREE, TSL, col, { chips: kind === 'render', moss: kind !== 'tile' }); col = w.color; rough = rough.add(w.rough); }
  else { m.emissiveNode = lampLayer(THREE, TSL, col); m.aoNode = previewAO(THREE, TSL); }
  const CL = !newLook('villas') ? { colour: col, rough, normal: p.h ? bumpNormal(THREE, TSL, p.h) : null } : villaClose(THREE, TSL, { id: kind, colour: col, height: p.h ?? null, bump: (h) => (h ? bumpNormal(THREE, TSL, h) : null), rough, emissive: m.emissiveNode ?? null, uv: TSL.attribute('uvm', 'vec2'), fp: TSL.max(TSL.length(TSL.fwidth(TSL.attribute('uvm', 'vec2'))), 1e-5), field: p.field ?? null, inside: EXTERIOR.includes(kind) ? null : 1 });   /* the surface up close and its rim (villa-close.js) */
  if (CL.normal) m.normalNode = CL.normal; if (CL.emissive) m.emissiveNode = CL.emissive;
  m.colorNode = CL.colour; m.roughnessNode = TSL.clamp(CL.rough, 0.02, 1); m.maskNode = fadeMask(THREE, TSL); m.name = 'villa-' + kind; shadowLean(TSL, m); if (HINT[kind]) m.userData.albedoHint = HINT[kind];
  return m;
}
export function create({ THREE, TSL, params = {} }) {
  const u = uniforms(THREE, TSL), set = p => { for (const k in p) if (u[k]) u[k].value = p[k]; }; set(params);
  const kind = params.kind || 'render', material = surfaceMaterial(THREE, TSL, kind);
  return { material, uniforms: u, set, dispose() { material.dispose(); } };
}
