import { partModule } from './parts.js';
const M = partModule({ id: 'villa-light', label: 'Villa light', note: 'Room lamps, warm windows at night, soffit strips, lit pools.', sections: ['Light'], params: { night: 0.85, soffitLights: true, poolLight: 1 },
  presets: { dusk: { name: 'Dusk, lamps on', words: ['dusk'], knobs: { night: 0.6 } }, night: { name: 'Night, every room lit', words: ['night'], knobs: { night: 1, windowsLit: 1 } }, day: { name: 'Day', words: ['day'], knobs: { night: 0, soffitLights: false, poolLight: 0 } } } });
export const meta = M.meta, schema = M.schema, PRESETS = M.PRESETS, create = M.create;
export default M;
