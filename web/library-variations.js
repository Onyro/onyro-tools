// library-variations.js: what an asset's `variations` are, in one shape, for every reader. No imports. An asset saves them as a list of names (older sheets), a map by name of knobs, or a map of { knobs?, about?, status?, thumb?, by?, at? }; the Library index row carries the short form [{ name, thumb, draft? }], Add lists the ones that carry knobs as items of their own, the Library draws each as a card after its parent.
const META = new Set(['about', 'status', 'thumb', 'by', 'at', 'key', 'name', 'scope', 'words', 'readyAt', 'draftAt', 'knobs', 'look', 'binnedAt']);
/** the variations of an asset as [{ name, thumb, draft, about, knobs }] (knobs: the object it saved, or the knob-like keys it holds directly; null for a bare name) */
export function variationList(V) {
  if (!V) return [];
  return Object.entries(V).map(([k, v]) => {
    if (typeof v === 'string') return { name: v, thumb: null, draft: false, about: '', knobs: null };
    const o = v && typeof v === 'object' ? v : {}, name = String(o.name ?? (Array.isArray(V) ? k : k)), own = o.knobs && typeof o.knobs === 'object' ? o.knobs : null;
    const flat = Object.fromEntries(Object.entries(o).filter(([q, x]) => !META.has(q) && ['number', 'string', 'boolean'].includes(typeof x)));
    const knobs = own ? { ...own } : Object.keys(flat).length ? flat : null;
    return { name, thumb: typeof o.thumb === 'string' ? o.thumb : null, draft: o.status === 'draft', about: String(o.about ?? ''), knobs };
  }).filter((v) => v.name);
}
/** the short form an index row carries */
export const variationRow = (V) => { const l = variationList(V).map((v) => ({ name: v.name, ...(v.thumb ? { thumb: v.thumb } : {}), ...(v.draft ? { draft: true } : {}) })); return l.length ? l : undefined; };
/** a variation's id as an Add and carpet item: its parent's, a tilde, its name as a slug */
export const variationId = (parentId, name) => `${parentId}~${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'variation'}`;
export const isVariationId = (id) => String(id ?? '').includes('~');
