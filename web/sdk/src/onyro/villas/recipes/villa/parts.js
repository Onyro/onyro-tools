// Part modules: each part of the system (massing, roof, facade, interior, slots, light, garden, wear) as its own recipe in
// the contract, so it opens in the playground with its own knobs. Each builds a whole villa (the parts depend on each other)
// focused on its part: its sections of the schema, presets that exercise it, and a level or view that shows it.
import { create as createVilla, schema as ALL } from './villa.js';
export function partModule({ id, label, note, sections, params = {}, presets = {}, after = null, size_m = [6, 40] }) {
  const schema = Object.fromEntries(Object.entries(ALL).filter(([, v]) => sections.includes(v.section)));
  const meta = { id, label, note, size_m, version: 1, part: true };
  const PRESETS = Object.fromEntries(Object.entries(presets).map(([k, v]) => [k, { name: v.name, words: v.words, knobs: { ...params, ...v.knobs } }]));
  function create(opts = {}) { const h = createVilla({ ...opts, params: { ...params, ...(opts.params || {}) } }); after?.(h); return h; }
  return { meta, schema, PRESETS, create };
}
