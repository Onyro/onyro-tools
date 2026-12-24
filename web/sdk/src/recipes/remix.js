// remix.js: CROSS AND VARY FOR ANY RECIPE, AND THE REMIX SECTION OF THE ONE PLAYGROUND. Shared, not hybrid-only: any element whose knobs have a recipe schema (number, integer, color, enum) and a few member choices ("slots": a skeleton, a covering, a palette; an anemone family later) gets the same Remix view. crossKnobs(schema, A, B, t = 0.5, seed) a child of two knob sets: numbers blended at t; each colour and each choice taken from B with chance t (a colour keeps a little of the other parent's, in linear light), the seed from the nearer varyKnobs(schema, K, amount = 0.35, seed, { lock }) a sibling: every free number nudged by a share of its range, colours by a little hue and light, the choices kept (lock), a new seed. Varied, never chaos: at 0.35 a number moves about 6 % of its range remixClient(client, { slots, schema, fix, title }) turns a playground client's slot knobs into picture tiles in a first section ("Remix", open by default) and adds Cross and Vary under them. slots [{ key, plain, words, options: [[value, label]], thumb(value) -> url }]; fix(K) -> K after a cross or a vary (the element's own rule, e.g. the colours now belong to the palette). Cross pairs the knobs on the stage with any preset of the item; Vary makes a sibling. Each is ONE undo step (Ctrl+Z), and the bar's Save to Library keeps the result as a new Library item with its lineage, as for any knob change. No three.js, no imports: pages, workers and node checks use the same functions.
import { mulberry32Raw } from '../attrs/noise.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rngOf = (s) => { let a = (s >>> 0) || 1; return mulberry32Raw(a); };
const toLin = (h) => { const s = String(h ?? '#888888').replace('#', ''); return [0, 2, 4].map((i) => Math.pow((parseInt(s.slice(i, i + 2), 16) || 0) / 255, 2.2)); };
const toHex = (c) => '#' + c.map((x) => Math.round(255 * Math.pow(clamp(x, 0, 1), 1 / 2.2)).toString(16).padStart(2, '0')).join('');
/** hue, saturation, lightness of a #rrggbb (sRGB), and back */
function hsl(hex) { const n = parseInt(String(hex).replace('#', ''), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [((h * 60) + 360) % 360, s, l]; }
function fromHsl(h, s, l) { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round(255 * clamp(v + m, 0, 1)).toString(16).padStart(2, '0')).join(''); }

export function crossKnobs(schema, A, B, t = 0.5, seed = 1) {
  const rng = rngOf(seed * 2654435761 + 17), out = { ...A };
  for (const [k, d] of Object.entries(schema)) {
    const a = A[k], b = B[k]; if (b === undefined) continue; if (a === undefined) { out[k] = b; continue; }
    if (k === 'seed') { out[k] = t < 0.5 ? a : b; continue; }
    if (d.type === 'number') out[k] = clamp(lerp(+a, +b, t), d.min ?? -Infinity, d.max ?? Infinity);
    else if (d.type === 'integer') out[k] = Math.round(clamp(lerp(+a, +b, t), d.min ?? -Infinity, d.max ?? Infinity));
    else if (d.type === 'color') { const fromB = rng() < t, x = toLin(fromB ? b : a), y = toLin(fromB ? a : b), m = Math.min(t, 1 - t) * 0.5; out[k] = toHex([0, 1, 2].map((i) => lerp(x[i], y[i], m))); }   /* each colour from one parent, a little of the other's in it: two complementary palettes never average to grey */
    else out[k] = rng() < t ? b : a;
  }
  return out;
}

export function varyKnobs(schema, K, amount = 0.35, seed = 1, { lock = [] } = {}) {
  const rng = rngOf(seed * 40503 + 91), g = () => (rng() + rng() + rng() - 1.5) / 0.75, out = { ...K }, L = new Set(lock);
  for (const [k, d] of Object.entries(schema)) {
    if (L.has(k) || K[k] === undefined) continue;
    if (k === 'seed') { out[k] = 1 + Math.floor(rng() * 9998); continue; }
    if (d.type === 'number' || d.type === 'integer') { const span = (d.max ?? 1) - (d.min ?? 0), x = clamp(+K[k] + g() * amount * 0.18 * span, d.min ?? -Infinity, d.max ?? Infinity); out[k] = d.type === 'integer' ? Math.round(rng() < amount * 0.6 ? x : +K[k]) : x; }
    else if (d.type === 'color') { const [h, s, l] = hsl(K[k]); out[k] = fromHsl((h + g() * amount * 14 + 360) % 360, clamp(s + g() * amount * 0.08, 0, 1), clamp(l + g() * amount * 0.06, 0.02, 0.98)); }
  }
  return out;
}

const CSS = `.pg-remix { display: grid; gap: 6px; margin: 8px 0 4px; padding-top: 8px; border-top: 1px solid var(--pg-hair, rgba(255,255,255,.09)); }
.pg-remix .rx-row { display: grid; grid-template-columns: 1fr auto; gap: 6px; align-items: center; } .pg-remix select { min-width: 0; width: 100%; background: rgba(255,255,255,.06); color: inherit; border: 1px solid var(--pg-hair, rgba(255,255,255,.09)); border-radius: 6px; font: inherit; font-size: 12px; padding: 3px 6px; }
.pg-remix .rx-mix { display: grid; grid-template-columns: 44px 1fr 34px; gap: 6px; align-items: center; color: var(--pg-ink3, rgba(236,232,223,.45)); font-size: 12px; } .pg-remix .rx-mix output { text-align: right; font-variant-numeric: tabular-nums; }
.pg-remix input[type=range] { width: 100%; accent-color: #8ee0cf; } .pg-remix .rx-acts { display: flex; gap: 6px; } .pg-remix .rx-acts button { flex: 1; }`;

/** the playground's Remix section on a client (see the header). Returns the client. */
export function remixClient(client, o = {}) {
  const slots = o.slots ?? [], first = slots.map((s) => s.key), title = o.title ?? 'Remix';
  slots.forEach((s, i) => { client.schema[s.key] = { plain: s.plain, words: s.words ?? s.plain, type: 'choice', options: s.options, named: Object.fromEntries(s.options), group: 'remix', main: i, tiles: s.thumb ? { thumb: s.thumb } : undefined }; });
  /* the other knobs keep their order after the slots */
  let i = slots.length; for (const [k, s] of Object.entries(client.schema)) if (!first.includes(k) && s.main != null) s.main = i++;
  client.groups = [['remix', title], ...(client.groups ?? []).filter(([g]) => g !== 'remix')];
  const prev = client.groupExtra, pgOf = () => o.pg?.() ?? globalThis.PLAYGROUND ?? null, vary = { n: 0 };
  /** one undo step: the whole set shown, then the last slot committed (it redraws the panel and builds) */
  const apply = (next) => { const pg = pgOf(); if (!pg) return false; const b = pg.state, k = client.validate({ ...next }); if (same(b.k, k)) return false; const last = first[first.length - 1] ?? Object.keys(k)[0];
    pg.sync(k); pg.set(last, k[last], { commit: true, before: b }); return true; };
  client.remix = {
    cross(partner, t = 0.5) { const pg = pgOf(), P = client.presets[partner]; if (!pg || !P) return false; const A = pg.state.k, B = client.validate({ ...(P.knobs ?? {}), ...(P.look ?? {}) });
      let K = crossKnobs(o.schema ?? {}, A, B, t, (A.seed | 0) * 31 + (B.seed | 0) + Math.round(t * 100)); K = o.fix ? o.fix(K) : K; return apply(K); },
    vary(amount = 0.35) { const pg = pgOf(); if (!pg) return false; const A = pg.state.k; vary.n++; let K = varyKnobs(o.schema ?? {}, A, amount, (A.seed | 0) * 977 + vary.n, { lock: first }); K = o.fix ? o.fix(K) : K; return apply(K); },
  };
  client.groupExtra = (g, body, k) => {
    prev?.(g, body, k); if (g !== 'remix') return;
    if (!document.getElementById('pg-remix-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'pg-remix-css', textContent: CSS }));
    const names = Object.keys(client.presets ?? {}), pg = pgOf(), cur = pg?.state?.preset, pick = names.find((n) => n !== cur) ?? names[0], w = document.createElement('div'); w.className = 'pg-remix';
    const opts = names.map((n) => `<option value="${esc(n)}"${n === pick ? ' selected' : ''}>${esc(n)}</option>`).join('');
    w.innerHTML = `<div class="rx-row"><select aria-label="Cross with">${opts}</select></div><label class="rx-mix" title="How much of the other: 0 keeps this one, 1 takes the other"><span>Blend</span><input type="range" min="0" max="1" step="0.05" value="0.5" aria-label="Blend"><output>0.5</output></label>
<div class="rx-acts"><button type="button" class="ui-btn is-sm rx-cross" title="Blend these knobs with the chosen one: shapes and colours in between, each member from one or the other">Cross</button><button type="button" class="ui-btn is-sm rx-vary" title="A sibling of this one: the same members, every knob nudged a little, a new seed">Vary</button></div>`;
    const sel = w.querySelector('select'), rng = w.querySelector('input'), out = w.querySelector('output');
    rng.oninput = () => { out.textContent = (+rng.value).toFixed(2).replace(/0$/, ''); };
    w.querySelector('.rx-cross').onclick = () => client.remix.cross(sel.value, +rng.value);
    w.querySelector('.rx-vary').onclick = () => client.remix.vary(0.35);
    body.append(w);
  };
  return client;
}
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
