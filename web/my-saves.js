// my-saves.js: what you save stays in this browser. The playgrounds ask a small save service at /_saves; this file answers those requests from IndexedDB, so nothing leaves your computer.
//   ready                      resolves once your saves are read
//   list() -> [item]           everything you saved, newest first      get(id), remove(id)
//   toFile() -> string         all your saves as one JSON text         fromFile(text) -> how many were added
// An item is { id, name, words, source, base, client, kind, knobs, thumb, at }, and for a plant or a building also row: the preset the gallery shows.
const DB = 'onyro-tools', PRE = '/_saves', DATA = { items: new Map(), shapes: new Map(), palettes: new Map() };
const open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { for (const s of Object.keys(DATA)) r.result.createObjectStore(s, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db = null;
const run = (store, mode, fn) => new Promise((ok, no) => { if (!db) return ok(null); const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result ?? null); t.onerror = () => no(t.error); });
const put = (store, v) => { DATA[store].set(v.id, v); return run(store, 'readwrite', (s) => s.put(v)); };
const del = (store, id) => { DATA[store].delete(id); return run(store, 'readwrite', (s) => s.delete(id)); };
export const ready = (async () => { try { db = await open(); for (const s of Object.keys(DATA)) for (const v of (await run(s, 'readonly', (o) => o.getAll())) ?? []) DATA[s].set(v.id, v); } catch (e) { console.warn('[saves] this browser keeps nothing between visits:', e?.message ?? e); } })();

export const list = () => [...DATA.items.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)));
export const get = (id) => DATA.items.get(id) ?? null;
export const remove = (id) => del('items', id);
export const toFile = () => JSON.stringify({ format: 'onyro-tools-saves/1', items: list(), shapes: [...DATA.shapes.values()], palettes: [...DATA.palettes.values()] }, null, 1);
const ID = /^[a-z0-9][a-z0-9-]{0,99}$/, okThumb = (t) => (typeof t === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t) && t.length < 2e6 ? t : '');
export async function fromFile(text) {
  const j = JSON.parse(text); if (j?.format !== 'onyro-tools-saves/1') throw new Error('This is not a file saved from these tools'); let n = 0;
  for (const v of Array.isArray(j.items) ? j.items : []) if (ID.test(v?.id ?? '') && typeof v.name === 'string' && v.knobs && typeof v.knobs === 'object') { await put('items', { ...v, name: clean(v.name), thumb: okThumb(v.thumb) }); n++; }
  for (const k of ['shapes', 'palettes']) for (const v of Array.isArray(j[k]) ? j[k] : []) if (ID.test(v?.id ?? '') && typeof v.name === 'string') await put(k, { ...v, name: clean(v.name) });
  return n;
}

const clean = (t) => String(t ?? '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const slug = (t) => clean(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'one';
const fresh = (map, stem) => { let id = stem; for (let i = 2; map.has(id); i++) id = stem + '-' + i; return id; };
const nameTaken = (map, name, self) => [...map.values()].some((v) => v.id !== self && v.name.toLowerCase() === name.toLowerCase());
const freeOf = (map, name) => { let n = name; for (let i = 2; nameTaken(map, n); i++) n = `${name} (${i})`; return n; };

// a plant or a building is kept as a preset row of its own gallery, made from the preset it began as
const FILES = ['botany', 'gaps', 'components', 'buildings', 'villas', 'settlements', 'towns'];
async function presetOf(id) { const top = String(id).split('~')[0], mine = get(top); if (mine?.row) return mine.row; for (const f of [...FILES, 'ours']) { const j = await raw('/presets/' + f + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null), hit = j?.presets?.find((p) => p.id === top); if (hit) return hit; } return null; }
const assetOf = (v) => ({ id: v.id, name: v.name, category: 'component', kind: 'component', description: v.words, tags: [], createdBy: { experiment: 'playground' }, parentId: v.source, lineage: { parent: v.source }, variations: {},
  ...(v.row ? { preset: { recipe: v.row.recipe, params: v.row.params, seed: v.row.seed } } : { playground: { from: v.source, preset: v.base, knobs: v.knobs, kind: v.kind } }) });

async function answer(method, path, body) {
  await ready;
  if (path === '/recipes/names') return { names: [...DATA.items.values()].map((v) => ({ id: v.id, name: v.name })) };
  if (path === '/recipes/element') {
    const old = body.update ? get(body.update) : null, name = clean(body.name) || 'Mine'; if (body.update && !old) return { saved: false, error: 'It is not saved here any more' };
    if (!old && nameTaken(DATA.items, name)) return { saved: false, taken: true, free: freeOf(DATA.items, name), error: 'That name is taken' };
    const src = get(body.source)?.source ?? body.source, v = { ...(old ?? { id: fresh(DATA.items, 'my-' + slug(name)), name }), words: String(body.words ?? ''), source: src, base: body.base ?? null, client: body.client ?? null, kind: body.kind ?? null, knobs: body.knobs ?? {}, thumb: okThumb(body.thumb) || (old?.thumb ?? ''), at: new Date().toISOString() };
    if (body.client === 'plants' || body.client === 'buildings') { const p = await presetOf(body.source); if (!p) return { saved: false, error: 'What it began as was not found' }; const { seed, ...params } = v.knobs; v.row = { ...p, id: v.id, name: v.name, params: { ...params }, seed: seed ?? p.seed ?? 1, variations: undefined }; }
    await put('items', v); return { saved: true, id: v.id, name: v.name, undo: { id: v.id, before: old } };
  }
  if (path === '/recipes/unsave') { const u = body.undo; if (!u?.id) return { saved: false, error: 'Nothing to undo' }; if (u.before) await put('items', u.before); else await remove(u.id); return { saved: true }; }
  if (path === '/recipes/ready') return { saved: true };
  if (path === '/recipes/bottle-shapes') return { shapes: [...DATA.shapes.values()] };
  if (path === '/recipes/bottle-shape') { const name = clean(body.name); if (nameTaken(DATA.shapes, name)) return { saved: false, taken: true, free: freeOf(DATA.shapes, name), error: 'That name is taken' }; const v = { id: fresh(DATA.shapes, 'mine-' + slug(name)), name, shape: body.shape }; await put('shapes', { ...body.shape, ...v }); return { saved: true, id: v.id, name }; }
  if (path === '/recipes/bottle-shape/rename') { const v = DATA.shapes.get(body.id); if (!v) return { saved: false, error: 'It is not saved here any more' }; await put('shapes', { ...v, name: clean(body.name) }); return { saved: true, id: v.id, name: clean(body.name) }; }
  if (path === '/recipes/bottle-shape/delete') { await del('shapes', body.id); return { saved: true, deleted: true }; }
  if (path === '/recipes/label') return okThumb(body.data) ? { saved: true, id: 'label', url: body.data } : { saved: false, error: 'That picture could not be read' };
  if (path === '/palettes') return { palettes: [...DATA.palettes.values()] };
  if (path === '/library') return { assets: list().map(assetOf) };
  if (method === 'GET' && path.startsWith('/library/')) { const id = decodeURIComponent(path.slice(9)), v = get(id); if (v) return assetOf(v); if (id === 'family-bottle') return { id, name: 'Bottle maker', category: 'recipe-preset' }; return !id.startsWith('mine-') ? null : await raw('/library/recipe-preset/' + path.slice(9) + '/asset.json').then((r) => (r.ok ? r.json() : null)).catch(() => null); }
  return null;
}
const raw = globalThis.fetch.bind(globalThis), reply = (o) => new Response(JSON.stringify(o), { status: o == null ? 404 : 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input?.url ?? String(input), location.href); if (url.origin !== location.origin) return raw(input, init);
  if (url.pathname.startsWith(PRE + '/') || url.pathname === PRE) { let b = {}; try { b = init.body ? JSON.parse(init.body) : {}; } catch { /* no body */ } return reply(await answer((init.method ?? 'GET').toUpperCase(), url.pathname.slice(PRE.length), b)); }
  if (url.pathname === '/presets/mine.json') { await ready; const ours = await raw('/presets/ours.json').then((r) => (r.ok ? r.json() : null)).catch(() => null); return reply({ presets: [...(ours?.presets ?? []), ...list().filter((v) => v.row).map((v) => ({ ...v.row, picture: v.thumb }))] }); }
  return raw(input, init);
};
