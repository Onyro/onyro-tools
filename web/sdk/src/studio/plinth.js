// @part job: the studio's plinths (a polished white Carrara marble block from the villa material library) that any subject stands on plinth.js: THE STUDIO'S PLINTHS, a block the subject stands on (stage.js setPlinth). The marble is the villa material library's own Statuario / Carrara (sdk/src/onyro/villas/shaders/materials.js CATALOG 'marble-statuario': cool white, fine soft grey veins), box-mapped in the block's own space, polished, under a satin clearcoat, with a faint light held in the stone near its edges (a little subsurface feel). One material a page (its knobs are the catalog's uniforms). PLINTHS { marble: { label, material: 'marble-statuario', polish, veinScale, coat, glow }, none } createPlinth({ THREE, TSL }, kind) -> { mesh, fit(subjectBox) -> { top, floor, w, h, d }, setKind(kind), kind, dispose() } fit: the block sized to the subject (its foot well inside the top) plinthMaterial({ THREE, TSL }, kind) -> the shared material (wgslNote: its size is reported by the playground check)
import { CATALOG, uniformsFor } from '../onyro/villas/shaders/materials.js';
import { makeKit } from '../onyro/villas/shaders/lib-kit.js';
import { bumpNormal } from '../onyro/villas/shaders/villa-bump.js';
import { liveCausticsOn, lensReceiver } from '../recipes/sea/water-caustics.js';

export const PLINTHS = {
  marble: { label: 'Marble block', note: 'A polished white Carrara block', material: 'marble-statuario', polish: 0.92, veinScale: 0.22, veinAngle: 28, coat: 0.55, coatRough: 0.06, glow: 0.05 },
  none: { label: 'No block', note: 'The item on the floor' },
};
const MADE = new WeakMap();
export function plinthMaterial(env, kind = 'marble') {
  const { THREE, TSL } = env, spec = PLINTHS[kind]; if (!spec?.material) return null;
  let per = MADE.get(TSL); if (!per) MADE.set(TSL, (per = {})); if (per[kind]) return per[kind];
  const lib = CATALOG[spec.material], K = makeKit(THREE, TSL, { map: 'box' }), U = uniformsFor(THREE, TSL, spec.material);
  if (U.polish) U.polish.value = spec.polish; if (U.veinScale) U.veinScale.value = spec.veinScale; if (U.veinAngle) U.veinAngle.value = spec.veinAngle; if (U.slabW) U.slabW.value = 3.2; if (U.slabH) U.slabH.value = 3.2;   /* one slab: no joints on a block */
  const o = lib.build(K, U), m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, clearcoat: spec.coat, clearcoatRoughness: spec.coatRough });
  const col = TSL.vec3(o.c).toVar('plinthCol');
  m.colorNode = col; m.roughnessNode = TSL.clamp(o.r, 0.04, 1); if (o.h) m.normalNode = bumpNormal(THREE, TSL, o.h);
  /* the stone's own glow at grazing view: light scattered back out of the first millimetres of a white marble (a fake of its subsurface, kept small) */
  const ndv = TSL.abs(TSL.dot(TSL.normalView, TSL.positionView.normalize().negate()));
  m.emissiveNode = col.mul(TSL.float(1).sub(ndv).pow(2).mul(spec.glow));
  /* the light a bottle's liquid focuses on the block, in its colour, shaped by its profile, moving with its surface (water-caustics.js lensShadow; the key's own shadow term) */
  if (liveCausticsOn()) { const R = lensReceiver(); m.colorNode = R.prime(m.colorNode); m.receivedShadowNode = R.receivedShadowNode; m.userData.liveCaustics = true; }
  m.name = 'plinth-' + kind; m.userData.albedoHint = [0.74, 0.74, 0.73]; m.roughness = 0.18; m.userData.roughHint = 0.18;   /* what the ray/path tracer bounces off it (photo.js reads plain values) */
  return (per[kind] = m);
}
export function createPlinth(env, kind = 'marble') {
  const { THREE } = env; let cur = PLINTHS[kind] ? kind : 'marble', geo = null, dims = null;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), plinthMaterial(env, cur === 'none' ? 'marble' : cur)); mesh.name = 'studio-plinth'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = cur !== 'none';
  /* the block sits off its own origin by O: the marble's box map in object space has a slab joint at 0, which drew a cross through every face */
  const O = 1.1;
  let RBG = null; const rbg = import('three/addons/geometries/RoundedBoxGeometry.js').then((m) => (RBG = m.RoundedBoxGeometry)).catch(() => null);
  const rounded = (w, h, d) => (RBG ? new RBG(w, h, d, 4, Math.min(w, h, d) * 0.035) : new THREE.BoxGeometry(w, h, d));
  /** the block for a subject's box: about 2.3 times its footprint wide (at least 1.3 times its radius), 0.55 of that high, 0.8 deep (at once; the rounded edges follow when their module is in) */
  function fit(box) {
    const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z, sy = box.max.y - box.min.y, R = Math.max(sx, sy, sz) / 2, w = Math.max(Math.max(sx, sz) * 2.3, R * 1.3, 0.06), h = w * 0.55, d = w * 0.8;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, top = box.min.y;
    const key = [w, h, d].map((v) => v.toFixed(4)).join(); if (!dims || dims.key !== key) { const g = rounded(w, h, d).translate(O, O, O); geo?.dispose(); geo = g; mesh.geometry = g; if (!RBG) rbg.then(() => { if (dims?.key === key && RBG) { const r = rounded(w, h, d).translate(O, O, O); geo?.dispose(); geo = r; mesh.geometry = r; } }); }
    mesh.position.set(cx - O, top - h / 2 - O, cz - O); dims = { key, top, w, h, d, floor: top - h }; return dims;
  }
  return { mesh, fit, get dims() { return dims; }, get kind() { return cur; }, setKind(k) { cur = PLINTHS[k] ? k : 'none'; mesh.visible = cur !== 'none'; if (cur !== 'none') mesh.material = plinthMaterial(env, cur); }, dispose() { geo?.dispose(); mesh.removeFromParent(); } };
}
