// picture-rule.js: A PICTURE THAT IS NOT DRAWN IS NEVER SILENT. The one place that knows whether the last frame had its picture: nostall.js tells it of every full-screen quad it draws or leaves out, reveal-warm.js and load-hold.js ask it, web/build.js marks where the picture of a frame begins and ends. The finishing quad's shader is over nostall's 24,000 characters, so it is made in the background and its draw is left out while it is not ready: for a plant that is a gap, for this quad it is the whole picture. The same for a copy it reads: an empty full-size occlusion copy is a black picture though the last quad drew. globalThis.__picture = { ok, whole, why, kb, name, plain, since, left: [names], owed: [names] } ok a picture reached the canvas in the last frame (the full one or the plain copy) whole the full one, every quad it reads drawn too why 'compiling' | 'failed' | 'not drawn' while it is not whole, with the shader's KB and since when; null when whole plain the plain copy stands in owed one-shot quads (sky tables, environment maps) left out and not drawn since begin() / end() around the frame's picture (RenderPipeline.render): every quad inside is part of it note(ro, drew, { why, kb }) a quad drawn or left out owns(ro) is this quad (part of) the picture: made first, never given up (nostall.js pend watch) whole() may a cover lift: true when the last picture was whole, or when nothing here is watched (three draws everything itself)
const S = (globalThis.__pictureRule ??= { open: false, drew: 0, left: [], missed: 0, watched: new WeakSet(), mine: new WeakSet(), owed: new Map(), said: null });
export const PLAIN = 'plainPicture';
const quad = (ro) => ro?.object?.isQuadMesh === true, canvas = (ro) => !ro?.context?.renderTarget, plain = (ro) => ro?.material?.userData?.[PLAIN] === true;
const label = (ro) => String(ro?.material?.name || ro?.material?.type || 'a full-screen quad') + ' @' + (canvas(ro) ? 'canvas' : ro.context.renderTarget.texture?.name || ro.context.renderTarget.width + 'x' + ro.context.renderTarget.height);
const P = () => (globalThis.__picture ??= { ok: null, whole: null, why: null, kb: 0, name: null, plain: false, since: null, left: [], owed: [] });
const put = (whole, l) => { const p = P(), t = Math.round(performance.now()); p.whole = whole; p.ok = whole; p.plain = false; p.at = t; if (whole) { if (p.since != null) p.tookMs = t - p.since; p.why = null; p.name = null; p.since = null; p.left = []; S.said = null; return; }
  p.why = l?.why ?? 'not drawn'; p.kb = l?.kb ?? 0; p.name = l?.name ?? null; p.since ??= t; p.left = S.left.map((x) => x.name); const k = p.why + ' ' + p.name; if (S.said !== k) { S.said = k; console.warn('[picture] left out: ' + (p.name ?? 'the last quad') + ', ' + p.kb + ' KB, ' + p.why); } };
export const watch = (backend) => { if (backend) S.watched.add(backend); }, plainOf = (ro) => plain(ro), owns = (ro) => quad(ro) && (canvas(ro) || S.mine.has(ro.object));
export function note(ro, drew, o = {}) {
  if (!quad(ro)) return; if (plain(ro)) { if (drew) { const p = P(); p.ok = true; p.plain = true; } return; }
  if (S.open) S.mine.add(ro.object); const mine = owns(ro), name = label(ro);
  if (drew) { if (S.owed.delete(ro.object)) P().owed = [...S.owed.values()]; if (canvas(ro)) { S.drew++; if (!S.open) put(true); } return; }
  if (o.why === 'failed') { S.failed = (S.failed | 0) + 1; const H = globalThis.__loadHold; if (H) { const l = (H.failed ??= []); if (!l.includes(name)) l.push(name); } } else S.missed = (S.missed | 0) + 1;   /* a one-shot is not drawn again for it */ const l = { name, why: o.why ?? 'compiling', kb: Math.round(o.kb ?? 0) }; if (S.open) { if (!S.left.some((x) => x.name === name)) S.left.push(l); } else if (canvas(ro)) { S.left = [l]; put(false, l); } else if (!mine) { if (S.owed.size >= 40) S.owed.delete(S.owed.keys().next().value); S.owed.set(ro.object, name); P().owed = [...S.owed.values()]; }
}
/** a mesh left out by the big-shader rule counts too */
export const miss = () => { S.missed = (S.missed | 0) + 1; };
/** how many draws were left out so far: an owner of a one-shot picture compares it before and after its draw */
export const missed = () => S.missed | 0, failures = () => S.failed | 0;
/*
 * begin(rt) names the target the scene is drawn into; pass(rt) says a pass began on it
 * (nostall.js, backend.beginRender). A frame whose picture never drew the scene is not whole, whatever its quads did. No target named: judged by the quads alone, as before
 */
export const begin = (rt = null) => { S.open = true; S.drew = 0; S.left = []; S.rt = rt; S.scene = false; };
export const pass = (rt) => { if (S.open && rt && rt === S.rt) S.scene = true; };
export function end(backend) { S.open = false; if (!backend || !S.watched.has(backend)) { P().whole = null; P().ok = null; return true; } if (S.rt && !S.scene && !S.left.length) S.left.push({ name: 'the scene pass', why: 'not drawn', kb: 0 }); const w = S.drew > 0 && !S.left.length; put(w, S.left[0]); return w; }
export const whole = () => globalThis.__picture?.whole !== false;
