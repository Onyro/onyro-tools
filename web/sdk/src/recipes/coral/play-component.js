// play-component.js: ANY COMPONENT GRAPH AS A PLAYGROUND CLIENT. The coral world's members and parts and any other component/1 graph: its knobs become the panel's schema (numbers and whole numbers as sliders with their ranges, colours, choices, curves when the page passes the curve editor), its variations the presets, every build in a Worker (component-worker.js: the pure-JS builder off the page's thread), the real element while a slider drags, drawn by createComponent with the graph's own materials (skin.js), the camera fitted round what was built. componentClient(H, graph, { variations, component, extraPresets }) -> client variations: { name: { knobs, about } } (CORAL_VARIATIONS[graph.id]); component: the Library id saves go to componentSchema(graph) -> the playground's schema from a graph's knobs
import { createComponent, validate, defaultsOf, knobsOf } from '../components/index.js';
import { DEFORM_KNOBS } from '../components/deform.js';
import { setSkinLight, loadSkinDetail } from '../components/skin.js';

/** a knob's short name from its words: the first clause, without its leading article, at most four words */
export const plainOf = (words, k) => { const w = String(words ?? '').split(/[:(;,]/)[0].replace(/^(the|how|a|an|from a)\s+/i, '').trim().split(/\s+/); return (w.length > 4 ? w.slice(0, 3) : w).join(' ') || k; };
const COLOURISH = /(tint|colou?r|low|mid|high|glow|warm|cool|blush|hue|light)$/i;
/** a graph's knobs as the playground's schema: plain words from the knob's own (plain, desc), its range, the first fifteen worded knobs first */
export function componentSchema(graph) {
  const out = {}; let main = 0;
  /* the shared deformers (deform.js: lift, twist) right after lean, on the main page whatever its count */
  const own = Object.entries(graph.knobs ?? {}), def = Object.entries(knobsOf(graph)).filter(([k]) => DEFORM_KNOBS[k] && !graph.knobs?.[k]), at = own.findIndex(([k]) => k === 'lean') + 1 || own.length;
  for (const [k, d] of [...own.slice(0, at), ...def, ...own.slice(at)]) {
    if (k === 'seed') continue;
    const words = d.desc ?? d.plain ?? k, plain = d.plain ?? plainOf(words, k), group = COLOURISH.test(k) || d.type === 'color' ? 'colour' : 'shape';
    let s = null;
    if (d.type === 'number' || d.type === 'integer') { if (d.min == null || d.max == null) continue; s = { plain, words, range: [d.min, d.max], int: d.type === 'integer', group, up: 'more ' + plain, down: 'less ' + plain }; }
    else if (d.type === 'color') s = { plain, words, type: 'colour', group: 'colour', noun: plain };
    else if (d.type === 'enum' || d.type === 'string') { const opts = d.options ?? d.enum; if (!opts?.length) continue; s = { plain, words, type: 'choice', options: opts.map((v) => [v, String(v)]), group }; }
    else if (d.type === 'curve' && d.curve) s = { plain, words, type: 'curve', curve: d.curve, group: 'shape' };
    if (!s) continue;
    if (d.norandom) s.norandom = true;
    if (d.plain && (main < 15 || DEFORM_KNOBS[k])) s.main = main++;
    out[k] = s;
  }
  return out;
}

const abortErr = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
function buildWorker() {
  let w = null, id = 0; const pend = new Map();
  const get = () => (w ??= (() => {
    const x = new Worker(new URL('./component-worker.js', import.meta.url), { type: 'module' });
    x.onmessage = (e) => { const p = pend.get(e.data.id); pend.delete(e.data.id); if (e.data.error) p?.rej(new Error(e.data.error)); else p?.res(e.data); };
    x.onerror = (e) => { for (const p of pend.values()) p.rej(new Error('worker: ' + (e.message ?? e))); pend.clear(); w = null; };
    return x;
  })());
  return { run(msg, signal) { return new Promise((res, rej) => { if (signal?.aborted) return rej(abortErr()); const i = ++id; pend.set(i, { res, rej });
    signal?.addEventListener('abort', () => { if (!pend.has(i)) return; w?.terminate(); w = null; for (const p of pend.values()) p.rej(abortErr()); pend.clear(); }, { once: true });
    get().postMessage({ id: i, ...msg }); }); } };
}

export function componentClient(H, graph, o = {}) {
  const { THREE, TSL, renderer, group, clear, light, SUN } = H, env = { THREE, TSL, renderer }, schema = componentSchema(graph), D = defaultsOf(graph);
  const presets = {};
  for (const [name, v] of Object.entries(o.variations ?? { [graph.name ?? graph.id]: { knobs: {} } })) presets[name] = { words: v.about ?? name, knobs: v.knobs ?? {}, component: o.component ?? null };
  Object.assign(presets, o.extraPresets ?? {});
  const groups = [['shape', 'Shape'], ['colour', 'Colour']];
  const ready = loadSkinDetail(THREE).then(() => setSkinLight([SUN.x, SUN.y, SUN.z]));
  const PW = buildWorker(), FW = buildWorker(); let cur = null, memo = null, pend = null, slow = 0;
  // the knobs only the graph's materials read (named nowhere in its parts, its derived values or the shared deformers): a change to one never rebuilds the mesh
  const shapeText = JSON.stringify([graph.parts ?? [], graph.derive ?? {}]), LOOK_ONLY = new Set(Object.keys(knobsOf(graph)).filter((x) => x !== 'seed' && !DEFORM_KNOBS[x] && !new RegExp('\\b' + x + '\\b').test(shapeText)));
  function frame(c) {
    const box = new THREE.Box3().setFromObject(c.group); if (box.isEmpty()) return;
    H.frame(box, { minRad: 0.05, minY: Math.max(0.02, box.min.y + (box.max.y - box.min.y) * 0.15) });
  }
  const client = {
    id: 'component:' + graph.id, title: graph.name ?? graph.id, schema, groups, presets,
    steps: [{ id: 'shape', title: 'Shape', words: graph.description ?? '', ins: [], keys: Object.keys(schema).filter((k) => schema[k].group === 'shape') },
      { id: 'look', title: 'Colour', words: 'the skin\'s colours and glow', ins: ['shape'], keys: Object.keys(schema).filter((k) => schema[k].group === 'colour') }],
    validate: (k) => ({ ...validate(graph, { ...D, ...k }), seed: k.seed ?? D.seed ?? 1 }),
    restore: (kn) => ({ ...D, ...kn }),
    live: () => {},
    // LIVE AND FAITHFUL WHILE DRAGGING: the old drag tier (lod 2) dropped three in four crust lines, tufts and tendrils. Now a drag builds the real element; when the last full build took over 150 ms a coarse pass first (res 2: every part, a coarser melt), the full one after unless a newer value waits (then it is stopped and the coarse pass stays). A knob only the materials read reuses the last mesh (no worker); release reuses the drag's build of the same knobs.
    async build(k, { preview = false, frame: doFrame = false, signal, stale, partial } = {}) {
      await ready;
      const P = validate(graph, k), kk = JSON.stringify(P), gk = JSON.stringify(Object.fromEntries(Object.entries(P).filter(([x]) => !LOOK_ONLY.has(x))));
      const wrap = (r) => ({ tris: r.B?.tris ?? 0, ms: r.ms, apply: () => {
        clear(); try { cur?.dispose?.(); } catch { /* a component without dispose */ }
        cur = createComponent(env, graph, P, { lod: 0, built: { ...r.B, knobs: P } }); group.add(cur.group); light.kind(false);
        if (doFrame) frame(cur);
      } });
      if (memo?.kk === kk || memo?.gk === gk) return wrap(memo.r);
      if (pend?.gk === gk) { try { return wrap(await pend.p); } catch (e) { if (e?.name !== 'AbortError') throw e; } }
      const W = preview ? PW : FW, ctl = new AbortController(), off = () => ctl.abort(); signal?.addEventListener('abort', off, { once: true });
      const poll = preview && stale ? setInterval(() => { if (stale()) ctl.abort(); }, 40) : 0;
      try {
        if (preview && slow > 150) { const c = await W.run({ graph, params: P, lod: 0, res: 2 }, ctl.signal); if (stale?.()) return wrap(c); partial?.(wrap(c)); }
        const p = W.run({ graph, params: P, lod: 0 }, ctl.signal); pend = { gk, p };
        const r = await p; memo = { kk, gk, r }; slow = r.ms; return wrap(r);
      } finally { clearInterval(poll); signal?.removeEventListener('abort', off); if (pend?.gk === gk) pend = null; }
    },
    reframe: () => { if (cur) frame(cur); },
  };
  return client;
}
