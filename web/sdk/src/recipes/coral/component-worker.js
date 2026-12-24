// The coral world's build worker: builds one member at one detail tier off the main thread with the component graph's pure-JS builder (sdk/src/recipes/components/index.js buildComponent: the field ops, no three.js), and hands back its meshes as transferable arrays. The page runs a few of these at once and keeps what they make in the browser's cache (IndexedDB), so the next open skips the build. Round 4: the worker writes the cache itself (when the page passes a key), so the copy of hundreds of megabytes of meshes into IndexedDB never runs on the page's thread (it was a stall of up to 1.2 s after the page had opened). postMessage -> { id, B (buildComponent's result), ms, cached } or { id, error }
import { buildComponent } from '../components/index.js';

let DB = null;
const db = () => (DB ??= new Promise((res) => { try { const r = indexedDB.open('coral-world', 1); r.onupgradeneeded = () => r.result.createObjectStore('built'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } }));
/*
 * placed components come here too (components/build-off.js). A message may carry refs (the part components a graph uses, loadRefs) and read: true, which answers from this browser's cache first (the
 * page never reads IndexedDB itself: a structured clone of a big mesh is a stall of its own); a hit answers cached: 'hit'
 */
const get = async (key) => { const d = await db(); if (!d) return null; return new Promise((res) => { try { const r = d.transaction('built', 'readonly').objectStore('built').get(key); r.onsuccess = () => res(r.result ?? null); r.onerror = () => res(null); } catch { res(null); } }); };
const put = async (key, v) => { const d = await db(); if (!d) return false; return new Promise((res) => { try { const t = d.transaction('built', 'readwrite'); t.objectStore('built').put(v, key); t.oncomplete = () => res(true); t.onerror = t.onabort = () => res(false); } catch { res(false); } }); };
/*
 * a cached build is keyed by the builder's CODE as well, so a change to any file buildComponent imports never serves an old mesh:
 * the import graph from components/index.js is walked once in this worker (the files are in the HTTP cache: the module loaded them), its text hashed. No version (no fetch, a file missing): no cache
 */
let CODE = null;
const codeVersion = () => (CODE ??= (async () => { try { const seen = new Set(), texts = [], walk = async (u) => { if (seen.has(u)) return; seen.add(u); const r = await fetch(u); if (!r.ok) throw new Error(u); const t = await r.text(); texts.push(u.replace(/^.*\/sdk\/src\//, ''), t); for (const m of t.matchAll(/(?:^|\n)\s*import[^'"]*['"](\.[^'"]+)['"]/g)) await walk(new URL(m[1], u).href); };
  await walk(new URL('../components/index.js', import.meta.url).href); let h = 2166136261, k = 5381; for (const s of texts) for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = Math.imul(h ^ c, 16777619); k = Math.imul(k, 33) ^ c; } return seen.size + '.' + (h >>> 0).toString(36) + (k >>> 0).toString(36); } catch { return null; } })());

self.onmessage = async (e) => {
  const { id, graph, params, lod, res, key, refs, read } = e.data, t0 = performance.now();
  try {
    const code = read && key ? await codeVersion() : null, ckey = read ? (code && key ? key + '|code:' + code : null) : key;
    const hit = read && ckey ? await get(ckey) : null;
    const B = hit ?? buildComponent(graph, params, { lod, res, ...(refs ? { refs } : {}) }), xfer = [], ms = Math.round(performance.now() - t0);
    const cached = hit ? 'hit' : ckey ? await put(ckey, B) : false;
    const walk = (nd) => { const m = nd.mesh; if (m) for (const k of ['pos', 'nrm', 'info', 'pa', 'uv', 'idx']) if (m[k]?.buffer) xfer.push(m[k].buffer); nd.children.forEach(walk); };
    walk(B.root);
    self.postMessage({ id, B, ms, cached }, xfer);
  } catch (err) { self.postMessage({ id, error: String(err?.message ?? err) }); }
};
