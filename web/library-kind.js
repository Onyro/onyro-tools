// library-kind.js: the ONE name and tags of each playground kind. Every other playground opens its own asset, whose name already is its kind (Disc anemone, Fluted anemone, Fan...), so its stem stays the asset's name. kindOf({ client, preset, knobs, assetName, kind }) -> { key, name, tags, drop } key: the stable kind id kept in playground.kind; name: the stem of a save; tags: added; drop:
export const LBUNDLE_KINDS = {
  'coral-tree': { name: 'Coral tree', tags: ['tree', 'coral tree'] },
  'tendrils': { name: 'Tendrils', tags: ['tendrils', 'anemone'] },
  'seaweed-ribbons': { name: 'Seaweed ribbons', tags: ['seaweed', 'ribbons'] },
  'seaweed-pearl-flame': { name: 'Seaweed, pearl flame', tags: ['seaweed'] },
  'ivory-fan-tree': { name: 'Ivory fan tree', tags: ['tree', 'ivory fan tree'] },
  'flow-fan': { name: 'Flow fan', tags: ['fan', 'flow fan'] },
  'spire-fold-lines': { name: 'Spire fold lines', tags: ['spire'] },
  'siphon-head-lines': { name: 'Siphon head lines', tags: ['siphon'] },
  'veil-cap': { name: 'Veil cap', tags: ['veil cap'] },
};
const BY_PRESET = { 'coral tree': 'coral-tree', 'tendrils': 'tendrils', 'seaweed ribbons': 'seaweed-ribbons', 'seaweed ribbons, peach': 'seaweed-ribbons', 'seaweed, pearl flame': 'seaweed-pearl-flame', 'ivory fan tree': 'ivory-fan-tree', 'flow fan': 'flow-fan', 'spire fold lines': 'spire-fold-lines', 'siphon head lines': 'siphon-head-lines', 'veil cap': 'veil-cap' };
/** every family tag some kind owns (the shared component carries them all): a save keeps only its own kind's */
const FAMILY_TAGS = [...new Set([...Object.values(LBUNDLE_KINDS).flatMap((k) => k.tags), 'tree', 'coral tree', 'tendrils', 'seaweed', 'anemone'])];
export const knownPreset = (p) => !!BY_PRESET[String(p ?? "").toLowerCase().trim()];
export const LBUNDLE_KEYS = Object.keys(LBUNDLE_KINDS);
/* the kind kept on the asset it came from, else the base preset's name, else what the knobs say */
export function lbundleKey({ preset, knobs, kind } = {}) {
  if (kind && LBUNDLE_KINDS[kind]) return kind;
  const p = BY_PRESET[String(preset ?? '').toLowerCase().trim()]; if (p) return p;
  const c = knobs?.canopy; return c === 'none' ? 'tendrils' : 'coral-tree';
}
export function kindOf({ client, preset, knobs, assetName, kind } = {}) {
  if (client === 'lbundle') { const key = lbundleKey({ preset, knobs, kind }), k = LBUNDLE_KINDS[key]; return { key, name: k.name, tags: k.tags, drop: FAMILY_TAGS.filter((x) => !k.tags.includes(x)) }; }
  return { key: kind ?? null, name: String(assetName ?? ''), tags: [] };
}
export const stemOf = (kind, words, fallback) => `${kind.name}, ${words?.length ? words.join(', ') : fallback}`.slice(0, 66);
