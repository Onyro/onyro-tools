// @part job: let a dropped drawing go from three's renderer: every object in its tree fires 'dispose' (three r187 holds a drawn object's render objects until then) drop-object.js. three r187 (renderers/common/RenderObjects.js) keeps every RenderObject it makes in a strong Set (_renderObjects), and each one listens on its material and on the lights node (both shared) until the OBJECT, its material or the lights node fires 'dispose'. A mesh that is only taken out of the scene, or whose geometry alone is disposed, keeps its render objects (one a pass: the shadow and depth passes too), their bind groups and uniform buffers, its geometry and its instance buffers for as long as the page lives. res-14: in 55 s of the fly three's geometries 1,038 -> 1,212 and the card's buffers 9,408 -> 11,078, nothing freed, the heap rising, then V8 out of memory. The carpet members' drawings (onyro/single.js instancers through recipe-members.js, the cells' flower and tree fields) are made a batch at a time as the cells come and go, and were dropped without that dispose. dropTree(root) takes root out of its parent and fires 'dispose' on every object in its tree (deepest first, the root last). Only the event: an object's own dispose() method is not called (some dispose shared geometry); geometries, materials and textures are left alone (shared). Once per object; returns how many objects it released renderObjectsOf(renderer) how many render objects three holds now (null when this three has no such count): the leak's own number, flat over a fly that comes back over the same ground DROP { on, trees, objects }: on false (a node test's "before") drops nothing but the parent link
export const DROP = { on: true, trees: 0, objects: 0 };
const DONE = new WeakSet();
try { globalThis.__drop = DROP; } catch { /* no global */ }   /* the rig's stage reads it */

export function dropTree(root) {
  if (!root || typeof root !== 'object') return 0;
  try { root.removeFromParent?.(); } catch { /* no parent */ }
  if (!DROP.on || DONE.has(root)) return 0;
  const list = []; if (typeof root.traverse === 'function') root.traverse((o) => { list.push(o); }); else list.push(root);
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) { const o = list[i]; if (DONE.has(o)) continue; DONE.add(o); if (typeof o.dispatchEvent !== 'function') continue; try { o.dispatchEvent({ type: 'dispose' }); n++; } catch (e) { /* a listener that throws must not stop the rest */ } }
  DROP.trees++; DROP.objects += n; return n;
}

export function renderObjectsOf(renderer) {
  const s = renderer?._objects?._renderObjects; return s && typeof s.size === 'number' ? s.size : null;
}
