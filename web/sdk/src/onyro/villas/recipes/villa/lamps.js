// lamps.js: THE ROOM LAMPS AS REAL LIGHTS. The interior's light records (interior/kit.js light(): position, direction, shape, lumens, kelvin, switch group, in house space) become a few local lights a room (sdk/src/light/local-lights.js): the room's downlights one spot each, its other fittings (coves, strips, lamps, the fire, wall lights) by brightness, at most `perRoom` in all, each kept inside its room's box so no lamp shines through a wall. Weights by switch group. roomLamps(H, { perRoom }) -> [{ room, def }] def in house space (position, direction, uAxis, box), lumens x the group's weight; level is the caller's (day or dusk)
export const GROUP_W = { ambient: 1, cove: 0.35, lamps: 1, fire: 1, accent: 0.6, task: 0.4, reading: 0.7, mirror: 0.5 };   /* a cove's lumens mostly light the ceiling it hides behind: a third as a room light (the old preview pool's 0.35) */
import { LAMP_GI_OLD } from '../../../../light/local-lights.js';
import { fixtureLight } from '../../../../light/fixture-kinds.js';
const GW_OLD = { ...GROUP_W, ambient: 0.5 };
const SKIP = /underwater|stars|daylight/;
const r3 = (v) => Math.round(v * 1000) / 1000;

export function roomLamps(H, { perRoom = 4, offset = 0.08 } = {}) {
  if (!H?.lights?.length) return [];
  const cells = new Map((H.cells ?? []).map((c) => [c.id, c])), byRoom = new Map(), out = [];
  for (const L of H.lights) { if (SKIP.test(L.kind ?? '') || SKIP.test(L.group ?? '')) continue; const r = L.room ?? 'garden'; (byRoom.get(r) ?? byRoom.set(r, []).get(r)).push(L); }
  for (const [room, Ls] of byRoom) {
    const c = cells.get(room), box = c ? { centre: c.volume.min.map((v, i) => r3((v + c.volume.max[i]) / 2)), half: c.volume.min.map((v, i) => r3((c.volume.max[i] - v) / 2 + 0.05)), yaw: 0 } : null;
    const gw = (L) => (LAMP_GI_OLD ? GW_OLD : GROUP_W)[String(L.group ?? '').split('.').pop()] ?? 0.6, lm = (L) => (L.lumens ?? (L.candela ? L.candela * 4 * Math.PI : 600)) * gw(L);
    const at = (p, d) => [r3(p[0] + d[0] * offset), r3(p[1] + d[1] * offset), r3(p[2] + d[2] * offset)];
    const defs = [], downs = Ls.filter((L) => L.kind === 'downlight'), rest = Ls.filter((L) => L.kind !== 'downlight');
    /*
 * the beam keeps the fitting's own inner cone (full on its axis as its datasheet), only the spill (outer) widens; with local-lights spotSolidAngle the
 * lumens fill the cone the falloff covers, so a 650 lm 20/52 downlight is about 1,780 cd on its axis (before: 0.5 x 650 lm over the 52 degree cone, about 510 cd)
 */
    /* ONE SPOT PER DOWNLIGHT at its own fitting, its own cone (a little wider: a real trim's beam spills) and falloff, so each pools light under itself; the light budget is the registry's (local-lights LMAX 64, the brightest at the eye first, pack()) */
    if (!LAMP_GI_OLD) downs.forEach((L, i) => defs.push({ ...fixtureLight(L, { box, weight: gw(L), offset }), name: room + '.down' + i, g: String(L.group ?? '').split('.').pop() || 'ambient' }));
    else downs.forEach((L, i) => { const d = L.direction ?? [0, -1, 0], sh = L.shape ?? {}, outer = Math.min(120, Math.max(50, (sh.outer ?? 40) * 1.3));
      defs.push({ kind: 'spot', position: at(L.position, d), direction: d, lumens: lm(L), kelvin: L.kelvin ?? 2700, inner: Math.min(outer - 10, Math.max(18, (sh.inner ?? 20) * 1.3)), outer, soft: 0.12, name: room + '.down' + i, g: String(L.group ?? '').split('.').pop() || 'ambient' }); });
    /*
 * every fitting is the light its kind really is, from the one table (light/fixture-kinds.js): strips, soffits
 * and coves rectangles of light along their wall, a looped cove the ceiling panel it lights, lamps and candles small spheres; the downlights above as spots. ?lampgi=0 the old points
 */
    const others = LAMP_GI_OLD ? null : rest.map((L) => ({ ...fixtureLight(L, { box, weight: gw(L), offset }), name: L.id ?? room, g: String(L.group ?? '').split('.').pop() })).sort((a, b) => b.lumens - a.lumens);
    const othersOld = others ? null : rest.map((L) => {
      const d = L.direction ?? [0, -1, 0], t = L.shape?.type ?? 'point', base = { lumens: lm(L), kelvin: L.kelvin ?? 2700, name: L.id ?? room, g: String(L.group ?? '').split('.').pop() };
      if (L.shape?.loop && c) return { ...base, kind: 'point', position: [r3(box.centre[0]), r3(c.volume.max[1] - 0.35), r3(box.centre[2])], soft: 0.6 };
      if (t === 'area' && L.shape.size) return { ...base, kind: 'rect', position: at(L.position, d), direction: d, size: L.shape.size, soft: 0.05 };
      if (t === 'spot') return { ...base, kind: 'spot', position: at(L.position, d), direction: d, inner: L.shape.inner ?? 20, outer: L.shape.outer ?? 40, soft: 0.15 };
      return { ...base, kind: 'point', position: at(L.position, d), soft: t === 'line' ? Math.min(0.8, (L.shape.length ?? 1) / 3) : 0.15 };
    }).sort((a, b) => b.lumens - a.lumens);
    for (const o of (others ?? othersOld).slice(0, perRoom)) defs.push(o);
    for (const def of defs) out.push({ room, def: { ...def, box } });
  }
  return out;
}
