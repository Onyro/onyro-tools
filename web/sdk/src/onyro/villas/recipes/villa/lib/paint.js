// Interior paint schemes (PAINT-BRIEF.md): the quiet layer that makes the fixed materials sit together. Pure and seeded. Colours are Lab values, converted to sRGB hex; LRV is the luminance Y x 100. No paint brand names.
import { stream, hash } from './rng.js';
const r1 = x => +x.toFixed(1);
function lab2hex(L, a, b) {
  let y = (L + 16) / 116, x = a / 500 + y, z = y - b / 200; const f = t => t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787;
  x = 0.95047 * f(x); y = f(y); z = 1.08883 * f(z);
  const lin = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z];
  const s = lin.map(c => { c = Math.max(0, Math.min(1, c)); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; });
  return { hex: '#' + s.map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join(''), LRV: r1(y * 100) };
}
const LCh = (L, C, h) => { const r = h * Math.PI / 180; return { L: r1(L), C: r1(C), h: Math.round(h), ...lab2hex(L, C * Math.cos(r), C * Math.sin(r)) }; };
// the house's fixed materials push the undertone: warm (travertine, oak, brass, terracotta) or cool (concrete, basalt, steel)
const WARM = /travertine|oak|teak|walnut|cedar|brass|bronze|terracotta|sandstone|limestone|clay|render-lime/, COOL = /concrete|basalt|slate|steel|zinc|granite|aluminium|nero/;
export function paintScheme(plan, k) {
  const R = stream(hash('paint', plan.seed)), lux = k.interiorStyle !== 'minimal';
  const mats = [k.wallMat, k.slabMat, plan.entrance?.pave, k.fixtureFamily].join(' ') + ' ' + plan.volumes.map(v => v.mat).join(' ');
  const warm = (mats.match(new RegExp(WARM, 'g')) || []).length, cool = (mats.match(new RegExp(COOL, 'g')) || []).length, tilt = warm > cool ? 1 : cool > warm ? -1 : 0;
  // language families, the seed varies within them
  const base = lux ? { L: 82 + R.f() * 4, C: 5 + R.f() * 2.5, h: 82 } : { L: 90 + R.f() * 2, C: 2.5 + R.f() * 1.5, h: 88 };
  base.h += tilt > 0 ? -6 : tilt < 0 ? 14 : 0; base.C += tilt > 0 ? 1 : tilt < 0 ? -1 : 0;
  const env = lux ? [{ L: 30, C: 10, h: 105 }, { L: 28, C: 9, h: 40 }, { L: 27, C: 7, h: 250 }][Math.floor(R.f() * 3)] : [{ L: 58, C: 7, h: 125 }, { L: 62, C: 9, h: 58 }][Math.floor(R.f() * 2)];
  // roles: the hall is the calmest; shared rooms a step warmer; bedrooms softer; one enveloping room (study, library, media,
  // else the powder room)
  const envRoom = plan.rooms.find(r => ['study', 'library', 'cinema', 'lounge'].includes(r.type)) || plan.rooms.find(r => r.type === 'wc');
  const rooms = {};
  for (const r of plan.rooms) { if (r.type === 'void') continue;
    let role = 'base', c = { ...base };
    if (r === envRoom) { role = 'enveloping'; c = { ...env }; }
    else if (['living', 'dining', 'kitchen', 'gallery'].includes(r.type)) { role = 'secondary'; c.h -= 4; c.C += 0.8; c.L -= 1.5; }
    else if (['bedroom', 'master', 'dressing'].includes(r.type)) { role = 'secondary'; c.C = Math.max(1.5, c.C - 1); c.L -= 2.5; }
    else if (['bath', 'ensuite', 'wc', 'spa'].includes(r.type)) { c.C = Math.max(1.5, c.C - 1); }
    if (!r.lit && role !== 'enveloping') { c.L += 2; c.h -= 4; } // low daylight: lighter and warmer
    const walls = LCh(Math.min(c.L, 93), c.C, c.h), ceiling = LCh(Math.min(96, c.L + (role === 'enveloping' ? 0 : 7)), role === 'enveloping' ? c.C : c.C / 2, c.h);
    const joinery = role === 'enveloping' ? walls : lux ? LCh(c.L - 22, c.C + 1, c.h) : walls;
    rooms[r.id] = { role, walls, ceiling, joinery, finish: ['bath', 'ensuite', 'wc', 'spa'].includes(r.type) ? 'moisture-rated matt' : ['hall', 'kitchen', 'corridor'].includes(r.type) ? 'eggshell' : 'matt' }; }
  return { language: lux ? 'modern luxury: layered neutrals' : 'minimal: warm whites', undertone: tilt > 0 ? 'warm' : tilt < 0 ? 'cool' : 'neutral', base: LCh(base.L, base.C, base.h), enveloping: envRoom ? envRoom.id : null, rooms,
    checks: { ceilingLighter: Object.values(rooms).every(x => x.ceiling.LRV >= x.walls.LRV - 0.1), envelopingRooms: Object.values(rooms).filter(x => x.role === 'enveloping').length } };
}
