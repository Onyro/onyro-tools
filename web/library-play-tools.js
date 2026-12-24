// library-play-tools.js: THE ONE TOOLSET ON EVERY STAGE. Mounted once from the shell for every stage: Carpets and effectors, the Grid in the bar (library-play-grid.js), Displace (library-play-displace.js). The view modes (web/app/view-auto.js) and the stage light come with every renderer and host already. A stage hands over what it has; the tools read the element through `subject()` each time, so an element switched in place is followed. const T = mountTools({ THREE, TSL, scene, camera, renderer, canvas?, controls?, onTick?, subject: () => Object3D, ground?: () => Object3D | null, bar?, grid: true, carpets: true, displace: true }) T.host the host object the tools see ({..., group (the element, live), ground }) T.grid the Grid (mountGrid's api) or null; T.fx Promise<the carpet and effector api | null>; T.displace Promise<api | null> T.attach(id, preset) an item opened: its own saved carpets and effectors come back; T.copyTo(id) a new element keeps them window.LPTOOLS the mounts on this page, for the checks: { stage, grid, fx, displace }
import { mountGrid } from './library-play-grid.js';

export function mountTools(o) {
  const { THREE, TSL } = o, ticks = [], empty = new THREE.Group();
  /* a stage without a per-frame hook gets one: the tools' handles and the carpet's culling follow the camera */
  let onTick = o.onTick; if (!onTick) { const loop = (t) => { for (const f of ticks) f(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); onTick = (f) => ticks.push(f); }
  const host = { THREE, TSL, scene: o.scene, camera: o.camera, renderer: o.renderer, canvas: o.canvas ?? o.renderer?.domElement, controls: o.controls ?? null, onTick,
    get group() { return o.subject?.() ?? empty; }, get ground() { return o.ground?.() ?? null; } };
  const grid = o.grid !== false && o.bar ? mountGrid({ THREE, TSL, scene: o.scene, camera: o.camera, bar: o.bar, subject: () => { const g = o.subject?.(); return g ? [g] : null; }, extent: o.extent }) : null;
  if (grid) window.LPGRID = grid;
  const fx = o.carpets === false ? Promise.resolve(null) : import('./library-play-effectors.js').then((m) => m.mountPlayFx({ H: host })).catch((e) => { console.warn('[library-play] effectors:', e?.message ?? e); return null; });
  const displace = o.displace === false ? Promise.resolve(null) : import('./library-play-displace.js').then((m) => m.mountDisplace({ H: host })).catch((e) => { console.warn('[library-play] displace:', e?.message ?? e); return null; });
  const T = { host, grid, fx, displace, attach: (id, preset) => fx.then((f) => f?.attach(id, preset)), copyTo: async (id) => (await fx)?.copyTo(id) ?? false };
  window.LPTOOLS = { stage: o.stage ?? 'stage', grid: !!grid, fx: null, displace: null }; fx.then((f) => { window.LPTOOLS.fx = !!f; }); displace.then((d) => { window.LPTOOLS.displace = d !== null; });
  return T;
}
