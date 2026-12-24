// ask-again.js: a file of ours that could not be read (the server restarting, the network gone, half a file) is asked for again with growing pauses, and never remembered as empty. Only 404 and 410 say there is none. askOnce(url, o) -> { ok, none, value } pauseOf(n) -> ms before try n + 1 askAgain(url, o) -> Promise of the value, or o.none when there is none; o.tries (default: until it comes): after so many it rejects, and the caller asks anew the next time it needs the file
export const ASK = { firstMs: 1000, maxMs: 60000 };
export const pauseOf = (n, A = ASK) => Math.min(A.maxMs, A.firstMs * 2 ** Math.max(0, n - 1));
export async function askOnce(url, { fetch: F = globalThis.fetch, init = undefined, none = null } = {}) {
  try { const r = await F(url, init); if (r.status === 404 || r.status === 410) return { ok: true, none: true, value: none }; if (!r.ok) return { ok: false, why: 'answered ' + r.status }; return { ok: true, none: false, value: await r.json() }; }
  catch (e) { return { ok: false, why: String(e?.message ?? e).slice(0, 120) }; }
}
export async function askAgain(url, o = {}) {
  const A = { ...ASK, ...o }, wait = o.wait ?? ((ms) => new Promise((res) => { const t = setTimeout(res, ms); t?.unref?.(); }));
  for (let n = 1; ; n++) { const a = await askOnce(url, o); if (a.ok) return a.value; if (n === 1) console.warn('[ask-again] could not read ' + url + ': ' + a.why); if (n >= (o.tries ?? Infinity)) throw new Error(url + ': ' + a.why); await wait(pauseOf(n, A)); }
}
