// The coral tower rule: turn any tall, boxy thing (found by geometry alone: height, width and the share of vertical walls) into a reef tower.
// A thick terraced coral crust swells around its bounds, branching coral crowns its top and edges, sponges, fans and barnacles cling to its walls. All children are ordinary growths
// restricted to the selected objects (objectFilter), so the same rule works on any scene. skin.towerFilter(...) is the rule; pass your own filter(object) to choose by other means.
import { validateParams, REEF } from './kit.js';
import { createShell, shellPresets } from './shell.js';
import { createCoral, coralPresets, createSponges, createFans, createBarnacles, spongePresets, fanPresets } from './coral.js';

export const towerSchema = {
  minHeight: { type: 'number', default: 2.2, min: 0.5, max: 100, unit: 'm', desc: 'objects at least this tall (and boxy) become towers', group: 'rule' },
  minWall:   { type: 'number', default: 0.3, min: 0, max: 0.9, desc: 'share of the object that must be vertical walls', group: 'rule' },
  palette:   { type: 'string', default: 'warm', enum: Object.keys(REEF), desc: 'reef colours', group: 'colour' },
  crust:     { type: 'number', default: 0.42, min: 0.05, max: 1.5, unit: 'm', desc: 'thickness of the coral crust around the tower', group: 'shape', vary: 0.5 },
  terrace:   { type: 'number', default: 0.6, min: 0, max: 1, desc: 'how strongly the crust is ridged into terraces', group: 'shape' },
  terraceH:  { type: 'number', default: 0.6, min: 0.15, max: 3, unit: 'm', desc: 'height of one terrace', group: 'shape' },
  bulge:     { type: 'number', default: 0.35, min: 0, max: 2, desc: 'swelling toward the middle of the tower', group: 'shape' },
  crown:     { type: 'number', default: 1, min: 0, max: 3, desc: 'size of the coral crown on top (0 = none)', group: 'shape' },
  walls:     { type: 'number', default: 1, min: 0, max: 3, desc: 'how much grows on the walls (sponges, fans, barnacles)', group: 'shape' },
  encrust:   { type: 'number', default: 1, min: 0, max: 3, desc: 'how many corals grow from the crust', group: 'shape' },
};
export const towerPresets = { 'coral-tower': {}, cool: { palette: 'cool' }, violet: { palette: 'violet', crown: 1.4 }, gold: { palette: 'gold', terrace: 0.9 } };

export function createTower(env, skin, params, o = {}) {
  const { THREE } = env; let P = validateParams(towerSchema, params);
  const filter = o.objectFilter ?? skin.towerFilter({ minHeight: P.minHeight, minWall: P.minWall }), group = new THREE.Group(); group.name = 'growth-coral-tower'; group.userData.growth = true;
  const kids = []; let towers = 0; for (const ob of skin.objects) if (filter(ob)) towers++;
  const make = (pal) => {
    const R = REEF[pal], oo = { ...o, objectFilter: filter }, seed = o.seed ?? 1;
    kids.push(createShell(env, skin, { ...shellPresets.crust, thickness: P.crust, terrace: P.terrace, terraceH: P.terraceH, bulge: P.bulge, colorBase: R.a, colorMid: R.b, colorTip: R.c, atBase: 0.7, atWall: 0.7, atUp: 0.6, atCrevice: 0.5, atGround: 0.3, atEdge: 0.5, bare: 0.02, layers: 9, scale: 2.2, lumpiness: 1, strand: 0, density: 40, variation: 0.6, undercoat: 0.5, tint: 0.5, rim: 0.35 }, { ...oo, kind: 'moss', id: 'tower-crust' }));
    if (P.crown > 0) kids.push(createCoral(env, skin, { ...coralPresets.staghorn, size: 1.9 * P.crown, density: 1.3, spacing: 0.8, atBase: 0, atUp: 0.55, atSky: 0.9, gateSky: 0.7, atEdge: 0.9, atCrevice: 0, atWall: 0, atGround: 0, upBias: 0.9, colorBase: R.a, colorMid: R.b, colorTip: R.c, glowColor: R.glow, thickness: 0.055, tipThickness: 0.017, attractors: 140, width: 0.75, reach: 0.3 }, { ...oo, seed: seed + 5 }));
    if (P.encrust > 0) kids.push(createCoral(env, skin, { ...coralPresets.bush, size: 0.4, density: 1.1 * P.encrust, spacing: 0.34, atUp: 0.35, atWall: 0.45, atCrevice: 0.5, atEdge: 0.6, atGround: 0.1, upBias: 0.5, colorBase: R.a, colorMid: R.c, colorTip: R.b, glowColor: R.glow }, { ...oo, seed: seed + 9 }));
    if (P.walls > 0) {
      kids.push(createSponges(env, skin, { ...spongePresets.yellowTubes, density: 0.5 * P.walls, atWall: 0.8, atUp: 0.2, colorBase: R.a, colorMid: R.b, colorTip: R.c, glowColor: R.glow }, { ...oo, seed: seed + 3 }));
      kids.push(createFans(env, skin, { ...fanPresets.fans, density: 0.35 * P.walls, atWall: 1, atUp: 0, colorBase: R.a, colorMid: R.b, colorTip: R.c, glowColor: R.glow }, { ...oo, seed: seed + 4 }));
      kids.push(createBarnacles(env, skin, { density: 18 * P.walls, atWall: 0.7, atEdge: 0.6, atCrevice: 0.6 }, { ...oo, seed: seed + 6 }));
    }
    for (const k of kids) group.add(k.group);
  };
  make(P.palette);
  const api = { id: 'coral-tower', group, stats: { towers, children: kids.length }, params: P, time: 0, kids };
  Object.assign(api, {
    get tris() { return kids.reduce((a, k) => a + (k.tris ?? 0), 0); },
    update(camera, t) { api.time = t; for (const k of kids) k.update?.(camera, t); }, step(dt) { for (const k of kids) k.step?.(dt); }, grow(on = true, dur = 3, t = api.time) { for (const k of kids) k.grow?.(on, dur, t); },
    setParams(patch) { P = validateParams(towerSchema, { ...P, ...patch }); api.params = P; for (const k of kids) k.dispose(); kids.length = 0; make(P.palette); },
    dispose() { for (const k of kids) k.dispose(); group.removeFromParent(); },
  });
  return api;
}
