// add-follow.js: A SAVED CARPET JOINS ADD A MOMENT AFTER ITS SAVE IS ANSWERED, and the open lists show it without a reload. The server answers once the carpet is on disk ({ adding: true }); Add's lists follow behind it, page open or not. This asks until they are there, then says 'add-ready' { id } (build-catalog.js, build-add.js and local-saves.js read their lists again). When the server could not write them it says so, with Try again; the carpet itself is safe either way. followAdd({ id, name, base }) one per id at a time -> Promise<'ready' | 'failed' | 'away'>
import { say } from './say.js';
const ON = new Map(), pause = (ms) => new Promise((r) => setTimeout(r, ms));
export function followAdd({ id, name = '', base, wait = pause, tries = 300 }) {
  if (ON.has(id)) return ON.get(id); const p = run({ id, name, base, wait, tries }).finally(() => ON.delete(id)); ON.set(id, p); return p;
}
async function run({ id, name, base, wait, tries }) {
  const row = 'add-' + id, again = { label: 'Try again', fn: () => { say.set(row, 'Adding ' + (name || 'it') + ' to Add', { live: true }); fetch(base + '/library/add-retry', { method: 'POST', body: '{}' }).then(() => followAdd({ id, name, base, wait, tries }), () => tell()); } };
  const tell = () => say.set(row, (name || 'It') + ' is saved, but not in Add yet', { sub: 'It is safe in your Library', warn: true, action: again });
  for (let i = 0; i < tries; i++) {   /* no answer is a server that restarts: it goes on with what it owed, so this waits for it */
    let s = null; try { const r = await fetch(base + '/library/add-state?id=' + encodeURIComponent(id), { cache: 'no-store' }); s = r.ok ? await r.json() : null; } catch { /* away */ }
    if (s && s.waiting === false) { say.clear(row); dispatchEvent(new CustomEvent('add-ready', { detail: { id } })); return 'ready'; }
    if (s?.failed) { console.warn('[add] ' + id + ' is saved, but Add could not list it:', s.error); tell(); return 'failed'; }
    await wait(i < 20 ? 1000 : 3000);
  }
  tell(); return 'away';
}
