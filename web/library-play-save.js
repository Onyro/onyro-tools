// library-play-save.js: THE PLAYGROUND'S SAVE, on every stage, over the one save (app/save.js). the playground has the masters, a save is an extra. Nothing is written over by default; A variation is a Library item of its own (so Add, the brush, carpet layers and clusters have it) that knows its parent and its master and stands under them. The server writes the items it always wrote: /recipes/element (then /recipes/ready), /recipes/preset, /recipes/variation. playSaves({ A, anchor, stage }) -> { menu, run, forget } menu: what the bar's Save runs (library-play-bar.js acts.set); forget(): another item came on the stage stage: { info() -> { source, name, words, knobs, base, client, kind, look, thumb, from }, on(info) -> the id of the item on the stage, variation() -> { id, name, variation, category, scope } | null, path: 'element' | 'preset', saved(r, updated), undone(r), fromAddress() -> the words of the address it opened with that are the item's own (its knobs, its type), offline(name) -> result }
import { say } from './app/say.js'; import { keep, post, unsave, libraryLink, saveKeys } from './app/save.js'; import { isHis, knobWords, dayPart, dayName, playAddress } from './app/save-name.js'; import { placeInScene } from './app/save-place.js'; import { setReady } from './library-drafts.js'; import { paintBeforeSave } from './library-play-paint.js';
/** a stage's own name for a save in the card's words: "My oak" and "Oak (mine)" were the old automatic names; the card says what differs instead */
export function stageName(i, opened = null) {
  const auto = /^my\s|\(mine\)$/i.test(i.name) || i.client === 'cave', stem = i.name.replace(/( \(mine\))+$/i, '').replace(/^(my )+/i, '').replace(i.client === 'cave' ? /, .*$/ : /$^/, '').replace(/^./, (c) => c.toUpperCase());
  const w = auto && opened ? knobWords(opened, i.knobs) : []; return [stem, ...w].join(', ');
}
export function playSaves({ A, anchor, stage }) {
  const base = A.base, changed = (id) => dispatchEvent(new CustomEvent('library-changed', { detail: { id } })); let last = null;   /* last: { on, own }: what this item was last kept as */
  const paint = async (id) => { const m = { textContent: '' }; await paintBeforeSave(m, id ? { id } : undefined).catch(() => null); return m.textContent.replace(/: saving anyway$/, ''); };
  const shownAs = (r) => { const to = playAddress(location.search, r.id, stage.fromAddress?.() ?? []); if (to) history.replaceState(null, '', to); const t = document.querySelector('#lpbar .ttl'); if (!t || !r.id) return; t.textContent = r.name; t.title = r.name + ' (opens its page in the Library)'; t.href = '/library.html?id=' + encodeURIComponent(r.id); };
  async function ownOf(on) { if (last && on && last.on === on) return last.own; const v = stage.variation?.(); if (v) { const a = await A.asset(v.id).catch(() => null), by = a?.variations?.[v.variation]?.by; return { ...v, knobs: a?.variations?.[v.variation]?.knobs, ours: !(by == null || /^playground( \([^)]*\))?$/.test(by)) }; }
    if (!on) return null; try { const a = await A.asset(on); return isHis(a) ? { id: a.id, name: a.name } : null; } catch { return null; } }
  /** quiet: no card, the suggested name (the page tools' own door: LIBPLAY.saveElement) */
  async function run(quiet = false) {
    const i = await stage.info(), on = stage.on(i) ?? null, open = await ownOf(on), own = open?.ours ? null : open, was0 = last && on && last.on === on ? last : null, warn = paint(own?.id);
    const body = { words: i.words, knobs: i.knobs, base: i.base, client: i.client, kind: i.kind, look: i.look, element: i.element, thumb: i.thumb, ...(open?.id ? { parent: open.variation ? open.id + '~' + open.variation : open.id } : {}) };
    const done = async (r, was) => { if (r?.saved) { last = { on, own: was ?? { id: r.id, name: r.name }, knobs: { ...i.knobs } }; if (r.id) changed(r.id); if (!i.thumb) r.noPicture = true; const w = await Promise.race([warn, new Promise((ok) => setTimeout(ok, 300, ''))]); r.note = [r.note, w].filter(Boolean).join(' · ') || undefined; if (!was) shownAs(r); Promise.resolve(stage.saved?.(r, !!was)).catch((e) => console.warn('[save] the stage:', e?.message ?? e)); } return r; };
    const from = was0?.knobs ?? open?.knobs ?? null, differs = !from ? [] : (i.differ?.(from, 6) ?? []).concat(knobWords(from, i.knobs, 6)).slice(0, 6); if (open && from) i.name = [open.name.split(', ')[0], ...(differs.length ? differs.slice(0, 2) : ['another one'])].join(', ');
    const words = [...differs.slice(open ? 2 : 0), dayPart(), dayName()];
    const refused = async () => { let why = null; try { why = await i.canSave?.(); } catch (e) { why = e?.message ?? String(e); } return why ? { saved: false, error: String(why) } : null; };   /* the element's own word that a save could not be placed */
    const create = async (n) => { const no = await refused(); if (no) return no;
        let r = stage.path === 'preset' ? await post('/recipes/preset', { ...body, family: i.source, name: n, from: i.from, strict: true }, base) : await post('/recipes/element', { ...body, source: i.source, name: n, strict: true }, base);
        if (r.away && stage.offline) { r = await stage.offline(n); return r ? { ...r, saved: true, note: 'Kept in this browser: the app server does not answer' } : { saved: false, error: 'the app server does not answer' }; }
        if (!r.saved) return r; if (stage.path !== 'preset') setReady(A, r.id, true, { name: r.name, words: i.words, thumb: i.thumb }).then((rr) => { if (!rr.saved) say.set('ready', r.name + ' is kept as a draft: ' + (rr.error ?? 'could not mark it ready'), { err: true, ms: 9000 }); });   /* it is saved: joining Add, the menu and the lists takes some seconds and holds nobody */
        return done(r); };
    if (quiet) { const r = await create(i.name); return r?.taken && r.free ? create(r.free) : r; }
    return keep({ anchor: anchor(), always: true, own, words, suggest: i.name, place: (r) => placeInScene(r), picture: () => i.thumb || null, where: 'Library, Mine', link: libraryLink,
      create,
      update: async (o) => { const no = await refused(); if (no) return no;
        if (o.variation) { const r = await post('/recipes/variation', { ...body, component: o.id, category: o.category, name: o.variation, scope: o.scope, from: 'playground (' + i.client + ')', status: 'draft', update: true }, base); return done(r.saved ? { ...r, name: o.name } : r, o); }
        return done(await post(stage.path === 'preset' ? '/recipes/preset' : '/recipes/element', { ...body, family: i.source, update: o.id }, base), o); },
      undo: async (r) => { const u = await unsave(r, base); if (u.saved) { changed(r.id); await stage.undone?.(r); } return u; } });
  }
  const menu = { save: { title: 'One more variation, under its own name: ready in Add, the brush, carpets and clusters (Ctrl+S)', run: () => run() } };
  return { menu, run, forget: () => { last = null; } };
}
