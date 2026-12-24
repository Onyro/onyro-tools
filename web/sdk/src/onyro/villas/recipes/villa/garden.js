import { partModule } from './parts.js';
const M = partModule({ id: 'villa-garden', label: 'Villa garden', note: 'Plot boundary, gate, paths, driveway, terrace, pool, pergola; planting as slots.', sections: ['Garden'], params: { slotProxies: true },
  presets: { pool: { name: 'Terrace and pool', words: ['pool'], knobs: { pool: 'rect', terraceD: 6 } }, infinity: { name: 'Infinity pool', words: ['infinity'], knobs: { pool: 'infinity', poolW: 18, poolD: 4 } }, walled: { name: 'Walled garden with pergola', words: ['wall', 'pergola'], knobs: { boundary: 'wall', boundaryH: 2.2, pergola: true } } } });
export const meta = M.meta, schema = M.schema, PRESETS = M.PRESETS, create = M.create;
export default M;
