// build-tips.js: THE TIP PUFFS ROW OF A CARD. One fold, "Tip puffs": none / cotton / cumulus; closed to one row while it is none, else size, density, colour and how many. One shape for a single tree's card and a forest's layer member. tipRows({ P, setP(patch, label), live(k, v), done(k, v0, v1, label), open }) -> card rows P: the params (flat: tipPuffs, puffSize, puffDensity, puffColour, puffCount) hasTips(rec) -> true for an item with branch tips or one that already has puffs set
import { TIP_PUFF_SCHEMA as T } from '/sdk/src/recipes/tip-puffs.js';
const KINDS = [['none', 'None'], ['cotton', 'Cotton'], ['cumulus', 'Cumulus']];
export const hasTips = (r) => /tree|coral/i.test(String(r?.recipe ?? '') + ' ' + String(r?.preset ?? '')) || (!!r?.params?.tipPuffs && r.params.tipPuffs !== 'none');
export function tipRows({ P = {}, setP, live, done, foldId = 'tip-puffs' }) {
  const kind = P.tipPuffs ?? 'none', v = (k) => +(P[k] ?? T[k].default), rows = [{ kind: 'fold', foldId, label: 'Tip puffs', open: kind !== 'none' },
    { kind: 'choice', label: '', info: 'Cotton or cumulus puffs on the tips of the branches: cotton candy that light shines through, or small cauliflower clouds', value: kind, options: KINDS.map(([value, label]) => ({ value, label })), pick: (x) => setP({ tipPuffs: x }, 'tip puffs') }];
  if (kind === 'none') return rows;
  const rg = (k, label, info, step) => rows.push({ kind: 'range', label, info, value: v(k), min: T[k].min, max: T[k].max, step, input: (x) => live?.(k, x), change: (a, b) => done ? done(k, a, b, label) : setP({ [k]: b }, label) });
  rg('puffSize', 'Size', 'How big each puff is, against the gap between tips', 0.01); rg('puffDensity', 'Density', 'How solid each puff is', 0.01); rg('puffCount', 'Puffs', 'The most puffs one tree carries', 1);
  rows.push({ kind: 'colours', label: 'Colour', info: 'Puff colour (cumulus takes it as a tint over white)', items: [{ k: 'puffColour', name: 'Puff colour', hex: String(P.puffColour ?? T.puffColour.default) }], input: () => {}, change: (k, a, b) => setP({ puffColour: b }, 'puff colour') });
  return rows;
}
