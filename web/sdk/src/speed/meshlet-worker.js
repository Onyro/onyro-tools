// meshlet-worker.js: THE CLUSTER WORKER. A module worker for sdk/src/speed/meshlet-cache.js. Two jobs, both off the page's main thread: 'build' the geometry's attributes arrive in slices (the page copies a few MB a task), the clusters are built (meshlet-cluster-core.js), passed through the disk form (so a fresh build and a cached one are the same bits), packed and gzipped for the server; the arrays are transferred back, nothing is copied 'load' fetch the saved file, gunzip, unpack, decode; { miss: true } for a missing, stale or unreadable file The meshoptimizer modules are loaded from the URLs the page resolved through its import map (a worker has no import map of its own).
import { buildClusterData, encodeClusters, decodeClusters, packFile, unpackFile, CLUSTER_FORMAT, foliageAutoKey } from './meshlet-cluster-core.js';
import { localGet, localPut } from '../lens/local-store.js';   /* the clusters are kept in this browser (IndexedDB), never written to the PC */
let M = null, mp = null; const jobs = new Map();
async function modules(urls) {
  mp ??= (async () => { const [c, s] = await Promise.all([import(urls.clusterizer), import(urls.simplifier)]); await Promise.all([c.MeshoptClusterizer.ready, s.MeshoptSimplifier.ready]); M = { Clusterizer: c.MeshoptClusterizer, Simplifier: s.MeshoptSimplifier }; })(); return mp;
}
const gz = async (u8, how) => { const s = new Blob([u8]).stream().pipeThrough(how === 'z' ? new CompressionStream('gzip') : new DecompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); };
const reply = (id, msg, transfer = []) => postMessage({ id, ...msg }, transfer);
const T = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array, u1: Uint8Array };
/* the content key of a geometry nobody named: two 32-bit lanes over every word of every array, in the plan's order (about 60 ms for a 750 k triangle tree, here in the worker) */
function contentKey(P, A) {
  let a = 0x811c9dc5, b = 0x9e3779b9 ^ P.count;
  for (const d of P.arrays) { const arr = A[d.name], u = new Uint32Array(arr.buffer, arr.byteOffset, arr.length * arr.BYTES_PER_ELEMENT / 4); a = Math.imul(a ^ u.length, 16777619); for (let i = 0; i < u.length; i++) { const w = u[i]; a = Math.imul(a ^ w, 16777619); b = Math.imul(b ^ w ^ (b >>> 15), 0x85ebca6b); } }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + '-' + P.count + '-' + P.arrays.map((d) => d.name + d.length).join('.').length;
}
const sendRaw = (id, raw, extra) => reply(id, { raw: { ...raw, structs: undefined }, ...extra }, [raw.vertexArray.buffer, raw.indexArray.buffer, raw.chunkArray.buffer].filter((b, i, a) => a.indexOf(b) === i));
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.op === 'begin') { jobs.set(m.id, { plan: m.plan, arrays: Object.fromEntries(m.plan.arrays.map((a) => [a.name, new T[a.type](a.length)])) }); return; }
    if (m.op === 'part') { const j = jobs.get(m.id); if (j) j.arrays[m.name].set(m.data, m.at); return; }
    if (m.op === 'cancel') { jobs.delete(m.id); return; }
    if (m.op === 'build') {
      const j = jobs.get(m.id); if (!j) return; jobs.delete(m.id); const P = j.plan, A = j.arrays; let local = m.local;
      if (P.auto) {   /* a geometry with no clusterKey is kept under its content: a hit is a load, a miss is built and kept (autoSave) */
        const th = performance.now(); local = 'mlc/auto-' + CLUSTER_FORMAT + '-r187-' + foliageAutoKey(P.foliage) + (P.levelsFrom > 0 ? 'f' + P.levelsFrom + '-' : '') + contentKey(P, A); const hashMs = Math.round(performance.now() - th);
        let L = null; try { L = await localGet(local); } catch { L = null; }
        if (L) { let u = L; const t1 = performance.now(); if (u[0] === 0x1f && u[1] === 0x8b) u = await gz(u, 'u'); const f = unpackFile(u); if (f) { const raw = decodeClusters(f.head, f.arrays); sendRaw(m.id, raw, { cached: true, kept: true, zipped: null, ms: { hash: hashMs, gunzip: Math.round(performance.now() - t1) }, bytes: u.length }); return; } }
        P.save = !!P.autoSave; P.key = local; if (!P.save) local = null;
      }
      await modules(m.urls); const t0 = performance.now();
      const src = { position: A.position, normal: A.normal, uv: A.uv ?? null, extras: P.extras.map((x) => ({ name: x.name, itemSize: x.itemSize, array: A['x:' + x.name] })), index: A.index ?? null, count: P.count, foliage: P.foliage ?? null, levelsFrom: P.levelsFrom | 0 };   /* foliage levels (meshlet-cluster-core.js FOLIAGE_TARGETS) */
      const raw0 = buildClusterData(src, M), t1 = performance.now(), enc = encodeClusters(raw0, P.key, P.fp), t2 = performance.now(), file = P.save ? packFile(enc.head, enc.arrays) : null, zipped = file ? await gz(file, 'z') : null, t3 = performance.now();
      const kept = zipped && local ? await localPut(local, zipped) : false;   /* kept in this browser by the worker itself; the file goes back to the page only for ?mlc=server */
      const raw = decodeClusters(enc.head, enc.arrays), t4 = performance.now();
      const out = { raw: { ...raw, structs: undefined }, zipped: kept && !m.toServer ? null : zipped, kept, ms: { build: Math.round(t1 - t0), encode: Math.round(t2 - t1), pack: Math.round(t3 - t2), decode: Math.round(t4 - t3) }, bytes: file ? file.length : 0 };
      reply(m.id, out, [raw.vertexArray.buffer, raw.indexArray.buffer, raw.chunkArray.buffer, ...(zipped ? [zipped.buffer] : [])].filter((b, i, a) => a.indexOf(b) === i)); return;
    }
    if (m.op === 'load') {
      let t0 = performance.now(), L = m.local ? await localGet(m.local) : null, r = null, legacy = false;   /* this browser's own copy first, then an existing file on the PC (a fallback for one release) */
      if (L) { let u = L; const t1 = performance.now(); if (u[0] === 0x1f && u[1] === 0x8b) u = await gz(u, 'u'); const t2 = performance.now(), f = unpackFile(u); if (f && (!m.fp || f.head.fp === m.fp)) { const raw = decodeClusters(f.head, f.arrays), t3 = performance.now(); reply(m.id, { raw: { ...raw, structs: undefined }, legacy: false, local: true, ms: { fetch: Math.round(t1 - t0), gunzip: Math.round(t2 - t1), decode: Math.round(t3 - t2) }, bytes: u.length }, [raw.vertexArray.buffer, raw.indexArray.buffer, raw.chunkArray.buffer].filter((b, i, a) => a.indexOf(b) === i)); return; } }
      r = await fetch(m.url, { cache: 'no-store' }); if (!r.ok && m.legacy) { await r.arrayBuffer().catch(() => 0); r = await fetch(m.legacy, { cache: 'no-store' }); legacy = r.ok; } if (!r.ok) { await r.arrayBuffer().catch(() => 0); reply(m.id, { miss: 'absent' }); return; }
      let u = new Uint8Array(await r.arrayBuffer()); const packed = u; const t1 = performance.now(); if (u[0] === 0x1f && u[1] === 0x8b) u = await gz(u, 'u'); const t2 = performance.now(), f = unpackFile(u);
      if (!f) { reply(m.id, { miss: 'unreadable' }); return; } if (m.fp && f.head.fp !== m.fp) { reply(m.id, { miss: 'stale' }); return; }
      const raw = decodeClusters(f.head, f.arrays), t3 = performance.now(); if (m.local && packed[0] === 0x1f) localPut(m.local, packed).catch(() => {});
      reply(m.id, { raw: { ...raw, structs: undefined }, legacy, ms: { fetch: Math.round(t1 - t0), gunzip: Math.round(t2 - t1), decode: Math.round(t3 - t2) }, bytes: u.length }, [raw.vertexArray.buffer, raw.indexArray.buffer, raw.chunkArray.buffer].filter((b, i, a) => a.indexOf(b) === i)); return;
    }
  } catch (err) { reply(m.id, { error: String(err?.message ?? err).slice(0, 200) }); }
};
