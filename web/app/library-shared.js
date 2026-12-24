// library-shared.js: ONE fetch of the Library list per page, shared by every panel that wants it. const ix = await libraryList(SAVE_URL, { wait: 2500 }) the parsed list ({ assets }); cached 5 minutes (until the page asks fresh: true); the fetch has a minute to come A caller's own wait never aborts the shared fetch: it only stops waiting (and rejects), the fetch goes on for the next caller. A failed fetch is forgotten, so the next ask tries again.
const KEY = '__libraryShared', MAX_AGE = 300000;
const norm = (u) => { try { return new URL(u, location.href).origin; } catch (e) { return String(u); } };   /* one entry per server, however the caller spelled its address */
export function libraryList(save, { wait = 0, fresh = false, maxAge = MAX_AGE } = {}) {
  save = norm(save); const C = (globalThis[KEY] ??= new Map()); let e = C.get(save);
  if (!e || fresh || Date.now() - e.at > maxAge) { e = { at: Date.now(), p: null }; C.set(save, e);
    (globalThis.__libraryFetchLog ??= []).push((new Error().stack.split(String.fromCharCode(10))[2] ?? '').trim().slice(-110)); e.p = fetch(save + '/library', { cache: 'no-store', signal: AbortSignal.timeout(60000) }).then((r) => { if (!r.ok) throw new Error('library ' + r.status); return r.json(); }).catch((err) => { if (C.get(save) === e) C.delete(save); throw err; }); }
  if (!wait) return e.p;
  return Promise.race([e.p, new Promise((_, rej) => setTimeout(() => rej(new Error('the Library list is still coming')), wait))]);
}
/* the open scene's library.json: ONE fetch per scene per page. A failed fetch is forgotten so the next ask tries again; nothing polls it */
export function sceneLibrary(save, id) {
  const C = (globalThis.__sceneLibShared ??= new Map()), k = norm(save) + '|' + id; let p = C.get(k);
  if (!p) { p = fetch(save + '/library/scene/' + encodeURIComponent(id)).then((r) => { if (!r.ok) throw new Error('scene library ' + r.status); return r.json(); }).catch((e) => { if (C.get(k) === p) C.delete(k); throw e; }); C.set(k, p); }
  return p;
}
