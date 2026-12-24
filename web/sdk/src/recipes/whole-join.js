// @part job: the one join rule for a producer that adds copies to a shared meshlet kind: ask room first, nearest woods first, the rest stays on its cards with leaves whole-join.js. The page has one budget of copies x clusters on the meshlet path. A kind is taken once and shared by every wood that grows the same model; a later wood that adds its copies with no check spills past the budget onto the safety net (lod-solid.js add past room(): the id NONE, drawn by nothing). On test-forest-hills that was 811 of 51,137 trees, all from botany/treefield.js wholeBuild. The rule, for treefield.js and recipe-members.js alike: joinFits(handles, n) every kind the copies need (crown and bark; each part of a member) has room() for all n of them; else the whole group stays on its cards (leaves kept) byEye(list, eye, posOf) the list sorted nearest the eye first (a copy of the list; no eye: as it was) nearestTurn(Q, me, now) the shared queue of woods waiting to build: only the nearest one seen lately steps, so the eye's woods take the room before the far ones
export const joinFits = (handles, n) => handles.every((h) => !h || typeof h.room !== 'function' || h.room() >= n);

export function byEye(list, eye, posOf = (x) => x) {
  if (!eye) return list.slice();
  const d = new Map(list.map((x) => { const p = posOf(x); return [x, p ? (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 : Infinity]; }));
  return list.slice().sort((a, b) => d.get(a) - d.get(b));
}

/** the woods queue: Q.woods a Set of { eyeD, seen, mid, done }; a wood in the middle of a model always steps (once begun it is finished), else only the nearest seen within staleMs */
export function nearestTurn(Q, me, now = 0, staleMs = 1500) {
  if (me.mid) return true;
  let best = null; for (const w of Q.woods) { if (w.done || now - (w.seen ?? -Infinity) > staleMs) continue; if (w.mid) return w === me; if (!best || (w.eyeD ?? Infinity) < (best.eyeD ?? Infinity)) best = w; }
  return !best || best === me || (best.eyeD ?? Infinity) >= (me.eyeD ?? Infinity);
}
