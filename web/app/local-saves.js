// local-saves.js: Their rows are not in the tracked lists; they are in the ignored presets/mine.json, and a page reads both here. A missing mine.json (the online site, a fresh clone) is no saves; a damaged one is read from its.bak, else the last good one stays, and it says so. ONE READ AT A TIME: whoever asks while a file is being read gets that answer, and nothing is kept once it is here; drop() lets go of a read that began before a save, and every place that drops its own copy after a save calls it (build-add.js, and the page's own 'library-changed'), so a save made a moment ago is in the next answer.
const FRESH = { cache: 'no-cache' }, get = (u) => fetch(u, FRESH).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const HOLD = new Map();
export const drop = () => HOLD.clear();
const once = (k, f) => { const h = HOLD.get(k); if (h) return h; const p = f().finally(() => { if (HOLD.get(k) === p) HOLD.delete(k); }); HOLD.set(k, p); return p; };
if (typeof addEventListener === 'function') { addEventListener('library-changed', drop); addEventListener('add-ready', drop); }
let LAST = null;   /* the last whole mine.json, only for when the next one is damaged */
const mine = () => once('mine', readMine);
async function readMine() {
  let r = null; try { r = await fetch('presets/mine.json', FRESH); } catch { return LAST; } if (!r.ok) return r.status === 404 ? null : LAST;
  try { return (LAST = await r.json()); } catch { const b = await get('presets/mine.json.bak'); console.warn('presets/mine.json is damaged: ' + (b ? 'local saves are read from its .bak' : LAST ? 'the last good list of local saves stays' : 'local saves cannot be listed')); return b ? (LAST = b) : LAST; }
}
const join = (list, more) => { const have = new Set(list.map((x) => x.id)); return [...list, ...more.filter((x) => !have.has(x.id))]; };
export const localRows = async () => (await mine())?.rows?.add ?? [];
export const addIndex = async () => { const [j, m] = await Promise.all([once('add', () => get('presets/add-index.json')), localRows()]); return join(j?.presets ?? [], m.map((p) => ({ ...p, local: true }))); };
export const menu = async () => { const [j, m] = await Promise.all([get('presets/menu.json'), mine()]); return { recipes: {}, ...j, items: join(j?.items ?? [], m?.rows?.menu ?? []) }; };
export const catalogRow = (p) => ({ id: p.id, name: p.name, kind: 'recipe', family: p.family, ...(p.section ? { section: p.section } : {}), sub: p.kind, tags: [...new Set((p.tags ?? []).slice(0, 10).filter(Boolean))], text: String(p.text ?? '').slice(0, 140), thumb: p.thumb ?? null, h: p.h, r: p.r, ...(p.object ? { object: p.object } : {}), recipe: p.recipe });
export const catalogRows = async () => (await localRows()).map(catalogRow);
/*
 * a renamed one is replaced in its place, a deleted one goes, a new one joins; everything else stays the same object.
 * had: the ids that came from here last time (a Set, kept by the caller, updated). -> the new list, or null when nothing changed
 */
export function syncRows(list, rows, had, make = (r) => r) {
  const now = new Map(rows.map((r) => [r.id, r])), out = [], seen = new Set(); let n = 0; for (const it of list) { if (it.kind !== 'recipe' || !had.has(it.id)) { if (it.kind === 'recipe') seen.add(it.id); out.push(it); continue; } const r = now.get(it.id); seen.add(it.id); if (!r) { n++; continue; } if (r.name === it.name && r.thumb === it.thumb && r.text === it.text && r.family === it.family && r.tags.join('|') === it.tags.join('|')) { out.push(it); continue; } n++; out.push(make(r)); }
  for (const r of rows) if (!seen.has(r.id)) { n++; out.push(make(r)); } const own = new Set([...had].filter((id) => now.has(id))); for (const r of rows) if (!seen.has(r.id)) own.add(r.id); had.clear(); for (const id of own) had.add(id); return n ? out : null;
}
