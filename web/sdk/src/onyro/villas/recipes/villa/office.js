// Offices by the same rules:
import { create as createVilla, schema } from './villa.js';
import { PRESETS as PHOTO } from './styles.js';
export const meta = { id: 'villa-office', label: 'Office', note: 'Office building from the villa rules: podium, floors, curtain wall or punched bays, cores, open plan, meeting rooms.', size_m: [16, 80], version: 1 };
export { schema };
export const PRESETS = {
  'office-glass': { name: 'Glass office block', words: ['curtain wall', 'office'], knobs: { style: 'office-glass' } },
  'office-stone': { name: 'Stone office with punched bays', words: ['stone office'], knobs: { style: 'office-stone' } },
  'monolith': { name: 'Monolith with a glass blade', words: ['tower', 'monolith'], knobs: PHOTO['p11-monolith-glass-blade'].knobs },
};
export function create(opts = {}) { return createVilla({ ...opts, params: { style: 'office-glass', programme: 'office', ...(opts.params || {}) } }); }
export default { meta, schema, PRESETS, create };
