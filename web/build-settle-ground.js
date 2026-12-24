// build-settle-ground.js: A SETTLEMENT'S GROUND ON THE SCENE'S LAND. A settlement planned with a district layer's ground 'level' or 'own' (sdk/src/city/settle-ground.js) carries its strokes in plan.ground, in the plan's frame and heights; once the item is placed (its group has its addId) they go on the land through the land kit's stamp (web/build-add-land.js stamp: a landform entry the item owns, saved with the scene, the carpets, items and trees reseated by the land kit), moved to where the town stands. The item gone: unstamp. Planned again on the land it shaped, the same strokes come back and the stamp is kept (build-add-land.js sameStamp), so a reload changes nothing. Called from web/build-add-pad.js attachPad (a settlement has no pad of its own: it does not move after it is placed). The item's own update asks whether it is placed (no timer); the stamp belongs to the newest town of that id: when a knob makes it again the old one goes without taking the new ground with it. settleGround(h, rec, toast) -> h (h.groundInfo() -> { id, strokes, level, box } | { waiting } | { error })
const land = () => globalThis.BUILD?.addLand, OWNER = (globalThis.__groundOwner ??= new Map());

export function settleGround(h, rec, toast = null) {
  const G = h?.plan?.ground; if (!G?.strokes?.length || !globalThis.BUILD) return h;   /* its own ground mesh shows it there */
  let gone = false, told = false, sid = null, info = { waiting: true }, job = Promise.resolve(); const d0 = h.dispose?.bind(h), u0 = h.update?.bind(h);
  h.groundInfo = () => info; h.groundDone = () => job;
  const lay = async () => { if (gone) return;
    const L = land(); if (!L?.stamp) { info = { skipped: 'no land to stamp' }; return; }
    const p = h.group.position, ox = p.x, oz = p.z, oy = p.y, mv = (q) => [+(q[0] + ox).toFixed(2), +(q[1] + oz).toFixed(2)];
    const strokes = G.strokes.map((s) => ({ ...s, pts: s.pts.map(mv), ...(Number.isFinite(+s.level) ? { level: +(+s.level + oy).toFixed(3) } : {}), ...(Array.isArray(s.levels) ? { levels: s.levels.map((v) => +(v + oy).toFixed(3)) } : {}) }));
    const big = G.stats?.gentler ?? 0; if (big > 0 && !told && !L.sameStamp?.(sid, strokes)) toast?.(big === 1 ? 'Its largest building wants gentler land' : big + ' large buildings want gentler land', { sub: 'They stand on high bases here: a flatter spot suits this town', ms: 5200 });   /* once, when it is placed: not at every reload */
    const climb = G.stats?.climb ?? 0; if (G.mode === 'own' && climb > 15 && !told && !L.sameStamp?.(sid, strokes)) toast?.('Its streets climb steeply here', { id: 'climb-' + sid, sub: `Up to ${Math.round(climb)} degrees: a gentler spot, less relief or a wider edge eases them`, ms: 5200 });
    told = true;
    const r = await L.stamp(sid, strokes, { again: () => { job = lay().catch(fail); } }); if (r) info = r.error ? { error: r.error } : { id: sid, strokes: strokes.length, level: +(G.base + oy).toFixed(3), kept: !!r.kept, box: r.box ?? null, mode: G.mode, shape: G.shape };
  };
  const fail = (e) => { info = { error: String(e?.message ?? e) }; console.warn('settlement ground', e); };
  h.update = (...a) => { u0?.(...a); if (gone || sid || h.group?.userData?.addId == null) return; sid = 'ground-' + (rec.id ?? h.group.userData.addId); OWNER.set(sid, h); h.update = u0 ?? (() => {});
    job = lay().catch(fail); };
  h.dispose = () => { gone = true; if (sid && OWNER.get(sid) === h) { OWNER.delete(sid); Promise.resolve(land()?.unstamp?.(sid)).catch((e) => console.warn('settlement ground', e)); } d0?.(); };
  return h;
}
