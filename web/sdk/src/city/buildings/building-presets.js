// building-presets.js: plain-word presets for each style, plus "ruined" and "freshly painted" variants,
// and autoName() which names any knob set in the same plain words (for auto-named user presets).
// A preset = { style, roof?, storeys?, desc, knobs (building, see building-styles.js), wear (town-wide, see wear.js) }.

import { listStyles, getStyle } from './building-styles.js';
// every preset of every registered pack: { name: { style, type?, climate?, desc, knobs, wear } }
export function allPresets() {
  const out = {};
  for (const { id } of listStyles()) for (const [name, p] of Object.entries(getStyle(id).presets || {})) out[name] = { style: id, ...p };
  return out;
}
export const presets = new Proxy({}, { get: (_, k) => allPresets()[k], ownKeys: () => Reflect.ownKeys(allPresets()), getOwnPropertyDescriptor: (_, k) => ({ enumerable: true, configurable: true, value: allPresets()[k] }) });
export const presetsFor = style => Object.entries(allPresets()).filter(([, p]) => p.style === style).map(([n]) => n);

// a plain-word name for any building knob set
export function autoName({ style, type, storeys = 2, roof, knobs = {}, wear = {} }) {
  const k = knobs, age = (wear.age ?? 0.55) * (k.weathering ?? 1) * (1 - 0.85 * (k.fresh ?? 0));
  const words = [];
  if ((k.ruin ?? 0) > 0.5) words.push('ruined');
  else if ((k.ruin ?? 0) > 0.2) words.push('half-derelict');
  else if (age < 0.25) words.push('freshly painted');
  else if (age > 0.75) words.push('weathered');
  else if (age > 0.5) words.push('lived-in');
  words.push(['one', 'one', 'two', 'three', 'four', 'five'][Math.min(5, storeys)] + '-storey');
  const pack = getStyle(style), typeWord = { house: '', terrace: 'terrace', apartment: 'apartment block', shop: 'shop', market: 'market hall', barn: 'barn', church: 'church',
    temple: 'hall', tower: 'tower', civic: 'civic building', warehouse: 'warehouse', kiosk: 'kiosk', gate: 'gate', bridge: 'bridge house' }[type] ?? '';
  words.push(((pack?.label || style || 'house') + (typeWord ? ' ' + typeWord : '')).replace(/ \/ .*?(?= |$)/, ''));
  const extras = [];
  const forms = pack?.roof?.forms, usual = Array.isArray(forms) ? forms : [forms];
  if (roof && !usual.includes(roof)) extras.push(`a ${roof} roof`);
  if ((k.tower ?? 0) > 0.6) extras.push('a tower');
  if ((k.shutterOpen ?? 0.5) > 0.8 && (k.shutters ?? 1) > 0.5) extras.push('shutters thrown open');
  else if ((k.shutterOpen ?? 0.5) < 0.2 && (k.shutters ?? 1) > 0.5) extras.push('shutters closed');
  if ((k.lean ?? 0.6) > 1.5) extras.push('a pronounced lean');
  return words.join(' ') + (extras.length ? ' with ' + extras.join(' and ') : '');
}
