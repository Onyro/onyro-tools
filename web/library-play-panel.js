// library-play-panel.js: THE ONE PLAYGROUND PANEL ON EVERY STAGE. A stage with its own world keeps its own renderer and engine, and shows its knobs in the standard panel every coral and general item uses (sdk/src/recipes/playground.js createPlayground): the same head with its chips, sections that fold, the first fifteen knobs with the rest under More, the seed with its dice, Undo, Reset, the Light row and the stage's own actions in the actions row. The stage passes its rows; this makes them a client. stagePanel({ id, title, words, rows, apply(changes, k), tris(), fps(), actions, view, start, onReset }) -> pg (createPlayground's api, plus pg.act(label), pg.mirror(k)) rows: [{ key, label, kind: 'range' | 'color' | 'select', min, max, step, value, options: [[value, label]], desc, group, groupName, more (behind More) }] apply gets only what changed since the last call, as the knob moves (the stage's own engine debounces a reshape, as on its old panel). start: the knobs the item opened with; onReset replaces the panel's Reset (a stage whose rows change with a knob).
import { createPlayground } from '/sdk/src/recipes/playground.js';
import { randomPatch, newSeed } from '/sdk/src/recipes/randomize.js';

const num = (x, d) => (Number.isFinite(+x) ? +x : d);
/* the stage light is the panel's Light row; a stage's toggle action (Paint) reads pressed; the actions row wraps when a stage brings three */
const CSS = `body.lplay:has(.pg) .lplook { display: none !important; }
.pg .pg-acts { flex-wrap: wrap; } .pg .pg-acts .pg-act[aria-pressed="true"] { background: rgba(142,224,207,.16); border-color: rgba(142,224,207,.45); color: var(--ink, #ece8df); }`;

export function stagePanel(o) {
  if (!document.getElementById('lpstage-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'lpstage-css', textContent: CSS }));
  const rows = o.rows.filter((r) => r && r.key), schema = {}, groups = [], seen = new Set(), now = {}, MAIN = o.mainCount ?? 15, per = new Map(), nG = new Set(rows.filter((r) => !r.more && r.key !== 'seed').map((r) => r.group ?? 'main')).size, QUOTA = Math.max(2, Math.ceil(MAIN / Math.max(1, nG))); let m = 0;   /* every section shows its first knobs (at least two), the rest under More */
  for (const r of rows) {
    const g = r.group ?? 'main'; if (!seen.has(g)) { seen.add(g); groups.push([g, r.groupName ?? g]); }
    const s = r.kind === 'color' ? { type: 'colour', noun: String(r.label).toLowerCase() } : r.kind === 'select' ? { type: 'choice', options: r.options.map(([v, l]) => [String(v), l]) }
      : { range: [num(r.min, 0), num(r.max, 1)], int: num(r.step, 0) >= 1 && Number.isInteger(num(r.min, 0)) };
    Object.assign(s, { plain: r.label, words: r.desc ?? '', group: g, live: true });
    if (r.key !== 'seed' && !r.more && (per.get(g) ?? 0) < QUOTA) { per.set(g, (per.get(g) ?? 0) + 1); s.main = m++; }
    schema[r.key] = s; now[r.key] = r.kind === 'select' ? String(r.value ?? '') : r.value;
  }
  const base = { ...now }; if (o.start) for (const k of Object.keys(schema)) if (k in o.start) base[k] = schema[k].type === 'choice' ? String(o.start[k] ?? '') : o.start[k]; else if (schema[k].type === 'choice') base[k] = '';
  let applied = { ...now }, first = true;
  const diff = (k) => { const ch = {}; for (const [q, v] of Object.entries(k)) if (q in schema && v !== applied[q]) ch[q] = v; return ch; };
  const push = (k) => { const ch = diff(k); if (!Object.keys(ch).length) return; applied = { ...applied, ...ch }; o.apply(ch, { ...applied }); };
  const client = {
    id: o.id, title: o.title, schema, groups,
    presets: { [o.title]: { words: o.words ?? '', knobs: { ...base } } },
    validate(k) { const out = { ...base }; for (const [q, v] of Object.entries(k ?? {})) { const s = schema[q]; if (!s) continue; out[q] = s.range ? Math.max(s.range[0], Math.min(s.range[1], num(v, base[q]))) : v; } return out; },
    async build(k) { const f = first; first = false; return { apply: () => { if (!f) push(k); }, tris: o.tris?.() ?? 0 }; },   /* the first build is what the stage already shows */
    live(k) { push(k); },
    fps: () => o.fps?.() ?? 0,
  };
  const pg = createPlayground(client, { persist: false, pills: false, saved: false, saveButton: false, view: o.view ?? undefined, viewOut: true, bar: true, onReset: o.onReset ?? null, history: o.history, actions: (o.actions ?? []).map((a) => ({ label: a.label, title: a.title, fn: a.fn })), heading: { title: o.title } });
  pg.client = client;
  pg.act = (which) => { const L = [...pg.el.querySelectorAll('.pg-act')]; return (typeof which === 'number' ? L[which] : L.find((b) => b.textContent === which)) ?? null; };   /* by its place in actions, or its label */
  /** the stage set knobs itself (New seed, the knobs it opened with): the panel shows them, nothing is built again */
  pg.mirror = (k) => { const v = {}; for (const [q, x] of Object.entries(k)) if (q in schema) v[q] = schema[q].type === 'choice' ? String(x ?? '') : x; applied = { ...applied, ...v }; pg.sync({ ...pg.state.k, ...v }); };
  if (o.start) pg.mirror(now);
  /** the triangle chip after the stage rebuilt (a reshape lands later than the knob) */
  pg.tris = (n) => { const c = pg.el.querySelector('.pg-tris'); if (c) c.textContent = n > 0 ? (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : Math.round(n)) + ' tris' : ''; };
  pg.ready.then(() => pg.tris(o.tris?.() ?? 0));   /* the shared chip rounds below a thousand to 0k */
  return pg;
}

/*
 * THE SAME HISTORY FOR A STAGE WITH ITS OWN PANEL: the one top bar reads it like a playground's (panel.__history, the 'pg-history' event).
 * A slider drag is one step (its change event), a pick another; undo writes the exact knobs of before.
 * panelEdits(panel, { read: () => ({ ...knobs }), write: (knobs) => void, base: () => knobs, specs: () => randomize specs, seedKey? }) -> { mark(), clear(), undo, redo, reset, more }   mark(): the stage changed its knobs itself (a preset)
 * whole: base() is every knob; more: the stage's own roll; clear(): another subject stands on the stage, its history starts empty
 */
export function panelEdits(panel, { read, write, base, specs = () => [], seedKey = 'seed', whole = false, more = null }) {
  const opened = () => (whole ? { ...base() } : { ...read(), ...base() });
  const undo = [], redo = [], key = (k) => JSON.stringify(Object.entries(k).sort(([a], [b]) => (a < b ? -1 : 1))); let last = read();
  const tell = () => { try { panel.dispatchEvent?.(new CustomEvent('pg-history', { bubbles: true, detail: H })); } catch { /* Node */ } };
  const mark = () => { const now = read(); if (key(now) === key(last)) return; undo.push(last); if (undo.length > 60) undo.shift(); redo.length = 0; last = now; tell(); };
  const go = (k) => { last = { ...k }; write({ ...k }); tell(); };
  const H = { undo() { mark(); const k = undo.pop(); if (k) { redo.push(last); go(k); } }, redo() { const k = redo.pop(); if (k) { undo.push(last); go(k); } },
    reset() { mark(); const b = opened(); if (key(b) === key(last)) return; undo.push(last); redo.length = 0; go(b); },
    more() { mark(); if (more) { more(); mark(); return; } const n = newSeed(), p = randomPatch(specs().filter((s) => !panel._rz?.locks?.has(s.label)), { amount: 'subtle', seed: n }); if (seedKey in last) p[seedKey] = n; undo.push(last); redo.length = 0; go({ ...last, ...p }); },
    get canUndo() { return undo.length > 0; }, get canRedo() { return redo.length > 0; }, get opened() { return opened(); }, get changed() { return key(opened()) !== key(last); }, mark, clear() { undo.length = redo.length = 0; last = read(); tell(); } };
  panel.__history = H; /* many knobs put in at once (the kit's Randomize) are one step */
  let soon = false; panel.addEventListener('change', (e) => { if (!e.target?.dataset?.k || soon) return; soon = true; queueMicrotask(() => { soon = false; mark(); }); });
  globalThis.addEventListener?.('keydown', (e) => { if (panel.isConnected === false || !(e.ctrlKey || e.metaKey) || e.defaultPrevented || e.target?.closest?.('input[type=number], input[type=text], input[type=search], textarea, [contenteditable]')) return; const k = String(e.key).toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); H.undo(); } else if (k === 'y' || k === 'z') { e.preventDefault(); H.redo(); } });
  tell(); return H;
}

/*
 * THE HISTORY OF A STAGE WHOSE PANEL IS DRAWN AGAIN: kept by the stage, over its whole
 * knobs. { panel: () => the open stagePanel (history: false), read, write, base } -> panelEdits' own, and applied(changes, kindOf): call it from the stage's apply: a pick or a roll is a step at once, a slider or a colour when it is let go
 */
export function stageEdits({ panel, read, write, base }) {
  const E = panelEdits(document.body, { read, write, base, whole: true, more: () => panel()?.more() });
  document.addEventListener('change', (e) => { if (e.target?.closest?.('.pg')) E.mark(); });
  E.applied = (ch, kindOf) => { const ks = Object.keys(ch); if (ks.length > 1 || kindOf(ks[0]) === 'select') E.mark(); };
  return E;
}

/** the triangles an object draws (instances counted), for the panel's chip */
export function trisOf(obj) {
  let n = 0; const shown = (x) => { for (let y = x; y; y = y.parent) if (!y.visible) return false; return true; };
  obj?.traverse?.((x) => { if (!x.isMesh || !x.geometry || !shown(x)) return; const g = x.geometry; n += ((g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3) * (x.isInstancedMesh ? x.count : 1); });
  return Math.round(n);
}
/** frames per second from the stage's own loop: call tick() each frame */
export function fpsMeter() { const iv = []; let t0 = performance.now(); return { tick() { const t = performance.now(); iv.push(t - t0); t0 = t; if (iv.length > 40) iv.shift(); }, fps() { if (iv.length < 10) return 0; const s = [...iv].sort((a, b) => a - b); return 1000 / s[s.length >> 1]; } }; }
