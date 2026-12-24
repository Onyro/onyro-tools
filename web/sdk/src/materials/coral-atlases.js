// coral-atlases.js: THE CORAL LACE ATLASES, ONE PER KNOB SET. A book keeps a Map from the knob key to its own atlas (its own canvases, texture and card material), draws them ONE AT A TIME in the order asked (a job is never cancelled by another key; asking for a key that is drawing or drawn returns it), and flags the finished textures to the GPU at most `flagMB` a frame (always at least one, so a single 11.2 MB atlas is the one a frame; its mips come in the same upload, three has no per-level upload). Kinds retain and release an entry (users); the last release frees it (job cancelled, texture, canvases and material disposed); entries beyond `cap` (8) with no user are freed oldest first, one in use is never freed, and a drop never resolves `ready` as a ready atlas (state tells: wait, then check state === 'ready'). Pure of THREE: coral-look.js hands in the makers. atlasKey(knobs) -> string createAtlasBook({ make(key, knobs) -> { mb,... }, steps(knobs, entry) -> generator, pump(gen, onDone) -> { cancel }, flag(entry), dispose(entry), soon(fn), cap, flagMB }) book.get(knobs) -> entry { key, knobs, state: 'queued'|'drawing'|'flag'|'ready'|'dropped', ready: Promise<state> ('ready', or 'dropped' when freed first: never treat a dropped one as drawn), mb,...what make gave } book.stats { made, drawn, flags, flagMaxMB, dropped }
export const atlasKey = (knobs) => {
  const k = knobs ?? {}, net = k.cardNet === 'net';
  return JSON.stringify([net, k.seed, k.spread, k.cardSpread, k.cardDepth, k.cardFan, k.wind, k.forkBlend, k.ratio, k.third, k.curl, k.pipe,
    k.netLen, k.netRatio, k.netMinLen, k.netSplit, k.netCurl, k.netOpen, k.netJoin, k.netJoinChance, k.netPipe, k.cardLine, k.cardStem]);
};
const defaultSoon = (fn) => { let fired = false, t = null; const go = () => { if (fired) return; fired = true; if (t != null) clearTimeout(t); fn(); };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); t = setTimeout(go, 100); };   /* a covered or hidden window has no frames: the timer finishes it */
export function createAtlasBook(o) {
  const { make, steps, pump, flag = () => {}, dispose = () => {}, soon = defaultSoon, cap = 8, flagMB = 8 } = o;
  const map = new Map(), queue = [], flags = [], stats = { made: 0, drawn: 0, flags: 0, flagMaxMB: 0, dropped: 0 }; let cur = null;
  const next = () => {
    if (cur) return; let e; while ((e = queue.shift()) && e.state === 'dropped');
    if (!e) return; cur = e; e.state = 'drawing'; stats.drawn++;
    e.job = pump(steps(e.knobs, e), () => { e.job = null; if (cur === e) cur = null; if (e.state !== 'dropped') { e.state = 'flag'; flags.push(e); soon(drain); } next(); });
  };
  const drain = () => {
    let used = 0;
    while (flags.length) { const e = flags[0]; if (used && used + e.mb > flagMB) break; flags.shift(); if (e.state !== 'flag') continue; used += e.mb; e.state = 'ready'; stats.flags++; flag(e); e.done(e.state); }
    stats.flagMaxMB = Math.max(stats.flagMaxMB, used); if (flags.length) soon(drain);
  };
  /* an entry goes only when no kind uses it (users 0: retain/release), so a texture a mesh draws is never disposed; everything it owns is let go with it (texture, canvases, card material, clones: the dispose the maker hands in) */
  const drop = (e) => { if (e.state === 'dropped') return; e.state = 'dropped'; stats.dropped++; e.job?.cancel(); e.job = null; if (cur === e) { cur = null; } map.delete(e.key); dispose(e); e.done(e.state); next(); };
  return {
    stats, map,
    /** a kind starts using the atlas */ retain(e) { e.users++; return e; },
    /** a kind is let go; the last one frees the atlas (its job, texture, canvases, material): drop. -> true when freed */ release(e) { if (e.state === 'dropped' || --e.users > 0) return false; drop(e); return true; },
    get(knobs) {
      const key = atlasKey(knobs); let e = map.get(key); if (e) { map.delete(key); map.set(key, e); return e; }
      e = { ...make(key, knobs), key, knobs, state: 'queued', job: null, users: 0 }; e.mb ??= 0; e.ready = new Promise((r) => { e.done = r; });
      map.set(key, e); queue.push(e); stats.made++;
      for (const x of [...map.values()]) { if (map.size <= cap) break; if (x !== e && x.users === 0) drop(x); }   /* only unused ones: a scene with more knob sets than the cap keeps them all (stats.overCap) */
      if (map.size > cap) stats.overCap = Math.max(stats.overCap ?? 0, map.size);
      next(); return e;
    },
  };
}
