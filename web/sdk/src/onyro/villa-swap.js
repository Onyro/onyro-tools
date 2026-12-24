// villa-swap.js: SWAPPING A PIECE INSIDE A VILLA. Pure, no browser. choicesFor(kind, { index, lib, lang, q }) the Library items that can stand in a slot: a recipe never grows past 1.15 of its own size) swapOf(choice) the saved record of a swap: a swapped piece at its own real size, fitted by the slot's FOOTPRINT; a swap changes only what stands in one placeholder, never where.
import { DESIGNER_KIND, ABO_KIND } from './villas.js';

/** the collection's product type for a slot kind (library assets of collection 'abo' carry type) */
export const COLLECTION_TYPE = { sofa: 'sofa', 'outdoor-sofa': 'sofa', armchair: 'chair', 'lounge-chair': 'chair', 'dining-chair': 'chair', 'office-chair': 'chair', 'desk-chair': 'chair', 'meeting-chair': 'chair', 'bar-stool': 'stool',
  'dining-table': 'table', 'coffee-table': 'table', 'side-table': 'table', bedside: 'table', nightstand: 'table', desk: 'table', 'meeting-table': 'table', console: 'cabinet', 'media-unit': 'cabinet', dresser: 'cabinet', shelf: 'shelf',
  bed: 'bed', ottoman: 'ottoman', rug: 'rug', 'floor-lamp': 'lamp', 'table-lamp': 'lamp', pendant: 'light fixture', chandelier: 'light fixture', 'wall-art': 'wall art', vase: 'decor', bowl: 'decor', tableware: 'decor', bedding: 'pillow' };
/** kinds that can stand in for each other (the second rank of the list) */
const GROUPS = [
  ['sofa', 'outdoor-sofa', 'armchair', 'lounge-chair', 'ottoman'],
  ['armchair', 'lounge-chair', 'dining-chair', 'office-chair', 'desk-chair', 'meeting-chair', 'bar-stool'],
  ['dining-table', 'meeting-table', 'desk', 'coffee-table'],
  ['coffee-table', 'side-table', 'bedside', 'nightstand', 'ottoman'],
  ['console', 'media-unit', 'dresser', 'shelf', 'desk'],
  ['floor-lamp', 'table-lamp', 'pendant', 'chandelier'],
  ['vase', 'bowl', 'tableware', 'plant-table'],
  ['pool-lounger', 'lounger', 'lounge-chair'],
];
export function closeKinds(kind) { const out = new Set(); for (const g of GROUPS) if (g.includes(kind)) for (const k of g) if (k !== kind) out.add(k); return [...out]; }
/** the words a kind answers to in the recipe index (its slot tag, its own kind, its plain word) */
const wordsOf = (kind) => { const dk = DESIGNER_KIND[kind] ?? kind, w = new Set([kind, dk, 'slot-' + dk, 'designer-' + dk]); const plain = { 'side-table': 'side table', 'coffee-table': 'coffee table', 'dining-table': 'dining table', 'dining-chair': 'dining chair', 'lounge-chair': 'lounge chair', 'bar-stool': 'stool', 'floor-lamp': 'floor lamp', 'table-lamp': 'table lamp', bedside: 'nightstand' }[kind]; if (plain) w.add(plain); return w; };
const recipeMatches = (p, kind) => { const W = wordsOf(kind); if (W.has(p.kind) || W.has(p.slot)) return true; for (const t of p.tags ?? []) if (W.has(t)) return true; return false; };
const SEATING_FAMILIES = new Set(['furniture', 'street-furniture', 'props', 'prop', 'lighting', 'decor']);
const qWords = (q) => String(q ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
const hay = (o) => (o.name + ' ' + (o.tags ?? []).join(' ') + ' ' + (o.type ?? '') + ' ' + (o.kind ?? '')).toLowerCase();

/*
 * choicesFor -> [{ key, id, source: 'recipe' | 'abo', name, sub, thumb, rank, kind, v, words }]
 * rank 0 = the same kind, 1 = a close kind; inside a rank the villa's design language first (the designer kit's names start with it), then recipes before collection models, then by name. q narrows by words.
 */
export function choicesFor(kind, { index = [], lib = [], langs = null, q = '', limit = 400, outdoor = /^(outdoor-|pool-|parasol|lounger)/.test(kind) } = {}) {
  const close = closeKinds(kind), out = [], seen = new Set(), L = (langs ?? []).map((s) => s.toLowerCase());
  const rankOfKind = (fn) => (fn(kind) ? 0 : close.some((k) => fn(k)) ? 1 : -1);
  for (const p of index) {
    if (!SEATING_FAMILIES.has(p.family) || seen.has(p.id)) continue; let rk = rankOfKind((k) => recipeMatches(p, k)); if (rk < 0) continue; seen.add(p.id);
    if (rk === 0 && /outdoor|pool|parasol/.test(p.id) !== outdoor) rk = 1;   /* an outdoor piece is a close kind for a room's slot, and a room's piece for a terrace's */
    const li = L.findIndex((l) => String(p.name).toLowerCase().startsWith(l));
    out.push({ key: 'r:' + p.id, id: p.id, source: 'recipe', name: p.name, sub: /designer/.test(p.id) ? 'Designer kit' : 'Recipe', thumb: p.thumb ?? null, rank: rk, lang: li < 0 ? 9 : li, kind: p.kind ?? kind, v: p.v ?? null, words: hay(p) });
  }
  const T = COLLECTION_TYPE[kind], closeT = new Set(close.map((k) => COLLECTION_TYPE[k]).filter(Boolean)); closeT.delete(T);
  for (const a of lib) {
    if (a.collection !== 'abo' || a.status === 'generating' || seen.has(a.id)) continue; const rk = a.type === T ? 0 : closeT.has(a.type) ? 1 : -1; if (rk < 0) continue; seen.add(a.id);
    out.push({ key: 'a:' + a.id, id: a.id, source: 'abo', name: a.name, sub: 'Collection · ' + a.type, thumb: a.thumb ? `library/f/${a.category ?? 'prop'}/${a.id}/${a.thumb}` : null, rank: rk, lang: 8, kind: a.type, v: a.version ?? a.v ?? null, words: hay(a), size: a.size_m ?? null });
  }
  const Q = qWords(q); const keep = Q.length ? out.filter((o) => Q.every((w) => o.words.includes(w))) : out;
  keep.sort((a, b) => a.rank - b.rank || a.lang - b.lang || (a.source === b.source ? 0 : a.source === 'recipe' ? -1 : 1) || String(a.name).localeCompare(String(b.name)));
  return keep.slice(0, limit);
}
/** the record a swap leaves in the scene save */
export const swapOf = (c) => (c ? { id: c.id, source: c.source, name: c.name, ...(c.v != null ? { v: c.v } : {}) } : null);
/* the fill entry for a swap (the villa's build1 reads source and pick): */
export const pickOf = (s) => (s.source === 'abo' ? { source: 'abo', pick: { id: s.id, name: s.name } } : { source: 'designer', pick: { id: s.id, name: s.name } });

/** applySwaps(plan, swaps): each planned fill with a swap takes it (f.swap = the record, f.fit = true); one without goes back to its original (f.orig). Returns the ids that changed. */
export function applySwaps(plan, swaps = {}) {
  const changed = [];
  for (const f of plan ?? []) {
    const s = swaps?.[f.id] ?? null;
    if (s) { f.orig ??= { source: f.source, pick: f.pick, why: f.why }; const p = pickOf(s); if (f.swap?.id === s.id && f.source === p.source) continue; f.source = p.source; f.pick = p.pick; f.swap = s; f.fit = true; f.why = 'swap: ' + s.name; changed.push(f.id); }
    else if (f.orig) { f.source = f.orig.source; f.pick = f.orig.pick; f.why = f.orig.why; delete f.orig; delete f.swap; delete f.fit; changed.push(f.id); }
  }
  return changed;
}
/** the slot's box (w, d, h): the placeholder's largest allowed size (its ranges' max), else its planned size */
export const slotBox = (f) => { const r = f.range; if (Array.isArray(r)) return r.map((x, i) => (Array.isArray(x) ? +x[1] : +x) || f.size[i]); return f.size; };
/**
 * fitScale([sx, sy, sz] the piece unrotated, [w, d, h] the slot box, source) -> s: the largest uniform scale that keeps the piece inside the box; a rug takes its footprint only; a recipe
 * (real-size) never grows past 1.15 or shrinks below 0.35 of itself, a collection model (any size) stays between 0.2 and 3.
 */
export function fitScale(size, box, source = 'recipe', kind = '') {
  const [sx, sy, sz] = size.map((v) => Math.max(1e-3, +v || 0)), [w, d, h] = box.map((v) => +v || 0);
  const fx = w > 0.02 ? w / sx : Infinity, fz = d > 0.02 ? d / sz : Infinity, fy = h > 0.02 && kind !== 'rug' ? h / sy : Infinity;
  let s = Math.min(fx, fz, fy); if (!Number.isFinite(s)) s = 1;
  return source === 'abo' ? Math.min(3, Math.max(0.2, s)) : Math.min(1.15, Math.max(0.35, s));
}
/*
 * fitScale squeezed a piece into the slot's box, so a bigger sofa shrank to the old one's size. A recipe is real size: it keeps its own proportions and size and only gives way to what is really there:
 * the room's walls (the wall-hung pieces of its room are on them; a wall-backed kind keeps its back on the slot's back line and grows into the room) and its floor neighbours (a piece that already
 * overlaps the slot, a chair tucked under its table, does not count). Shrinking stops at MIN_FIT (0.85): past it the piece stands at 0.85 and the result says tight (the card warns). A rug still
 * takes the slot's footprint; a collection model of no plausible size (largest side outside 5 cm..4.5 m) still fits the box as before; a table-top, wall or ceiling piece fits 1.25x its slot box.
 */
export const MIN_FIT = 0.85;
const BACKED = new Set(['sofa', 'outdoor-sofa', 'bed', 'console', 'media-unit', 'dresser', 'shelf', 'desk', 'bedside', 'nightstand']);
const rectOf = (cx, cz, hw, hd, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { cx, cz, ax: [c, -s], az: [s, c], hw, hd }; };   /* yaw as three's rotation.y: local x -> (cos, -sin), local z -> (sin, cos) */
const cornersOf = (r) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [r.cx + r.ax[0] * r.hw * a + r.az[0] * r.hd * b, r.cz + r.ax[1] * r.hw * a + r.az[1] * r.hd * b]);
/** two rotated rectangles overlap by more than tol (metres) on every axis (separating axes) */
export function rectsOverlap(A, B, tol = 0.02) {
  for (const ax of [A.ax, A.az, B.ax, B.az]) {
    const pa = A.cx * ax[0] + A.cz * ax[1], ra = A.hw * Math.abs(A.ax[0] * ax[0] + A.ax[1] * ax[1]) + A.hd * Math.abs(A.az[0] * ax[0] + A.az[1] * ax[1]);
    const pb = B.cx * ax[0] + B.cz * ax[1], rb = B.hw * Math.abs(B.ax[0] * ax[0] + B.ax[1] * ax[1]) + B.hd * Math.abs(B.az[0] * ax[0] + B.az[1] * ax[1]);
    if (Math.abs(pa - pb) >= ra + rb - tol) return false;
  }
  return true;
}
const ON_FLOOR = (f) => (f.anchor ?? 'floor') === 'floor' && f.kind !== 'rug' && f.source !== 'none' && !f.ground && !f.removed;   /* a deleted piece leaves its room */
/** the room around a slot: its floor neighbours (rectangles at their planned size) and its walls (a point and the normal into the room) */
export function roomOf(f, plan = []) {
  const same = (plan ?? []).filter((p) => p !== f && p.id !== f.id && p.room != null && p.room === f.room), own = rectOf(f.x, f.z, (f.size?.[0] ?? 0) / 2, (f.size?.[1] ?? 0) / 2, f.yaw ?? 0);
  const neighbours = []; for (const p of same) { if (!ON_FLOOR(p)) continue; const r = rectOf(p.move?.x ?? p.x, p.move?.z ?? p.z, (p.size?.[0] ?? 0) / 2, (p.size?.[1] ?? 0) / 2, p.move?.yaw ?? p.yaw ?? 0); if (r.hw < 0.05 || r.hd < 0.05 || rectsOverlap(own, r, 0)) continue; r.id = p.id; neighbours.push(r); }
  const walls = same.filter((p) => p.anchor === 'wall').map((p) => ({ p: [p.x, p.z], n: [Math.sin(p.yaw ?? 0), Math.cos(p.yaw ?? 0)], id: p.id }));
  return { neighbours, walls };
}
/**
 * fitInSlot([sx, sy, sz] the piece unrotated at its own size, f the plan entry, { plan, source }) -> { s, shift: [dx, dz] house frame, tight, mode, size: [w, h, d] as it stands, hit: what it gave way to }
 */
export function fitInSlot(native, f, { plan = [], source = f?.source ?? 'recipe' } = {}) {
  const [sx, sy, sz] = native.map((v) => Math.max(1e-3, +v || 0)), box = slotBox(f), kind = f.kind ?? '', yaw = f.yaw ?? 0;
  const out = (s, mode, shift = [0, 0], tight = false, hit = null) => ({ s: +s.toFixed(4), shift, tight, mode, hit, size: [sx * s, sy * s, sz * s].map((v) => +v.toFixed(3)) });
  if (kind === 'rug') return out(fitScale(native, box, source, 'rug'), 'rug: the slot footprint');
  const big = Math.max(sx, sy, sz); if (source === 'abo' && (big < 0.05 || big > 4.5)) return out(fitScale(native, box, source, kind), 'model of no real size: the slot box');
  const anchor = f.anchor ?? 'floor';
  if (anchor !== 'floor') { const [w, d, h] = box, k = Math.min(1, ...[[w, sx], [d, sz], [h, sy]].filter(([b]) => b > 0.02).map(([b, n]) => (b * 1.25) / n)); return k >= MIN_FIT ? out(k, anchor + ': its own size') : out(MIN_FIT, anchor + ': larger than its slot', [0, 0], true, 'slot'); }
  const { neighbours, walls } = roomOf(f, plan), fz = [Math.sin(yaw), Math.cos(yaw)], d0 = f.size?.[1] ?? box[1], backed = BACKED.has(kind);
  const wallsAll = backed ? [...walls, { p: [f.x - fz[0] * d0 / 2, f.z - fz[1] * d0 / 2], n: fz, id: 'its back' }] : walls;
  const at = (s) => { const hd = (sz * s) / 2, push = backed ? hd - d0 / 2 : 0, cx = f.x + fz[0] * push, cz = f.z + fz[1] * push; return { r: rectOf(cx, cz, (sx * s) / 2, hd, yaw), shift: [cx - f.x, cz - f.z].map((v) => +v.toFixed(3)) }; };
  const clash = (r) => { for (const w of wallsAll) for (const c of cornersOf(r)) if ((c[0] - w.p[0]) * w.n[0] + (c[1] - w.p[1]) * w.n[1] < -0.03) return w.id; for (const n of neighbours) if (rectsOverlap(r, n)) return n.id; return null; };
  for (let s = 1; s >= MIN_FIT - 1e-9; s -= 0.01) { const { r, shift } = at(s); if (!clash(r)) return out(s, s > 0.999 ? 'its own size' : 'gave way to its room', shift); }
  const { r, shift } = at(MIN_FIT); return out(MIN_FIT, 'larger than its place', shift, true, clash(r));
}

/*
 * Its style is its design language (the designer kit's four collections, the first words of its name) and its material and colour words. Every other slot of the villa
 * (or of one room) takes a same-kind Library item scored by that style: the lead language 10, each shared word 1; the best ones drawn by a seed, ONE pick per room and kind (six dining chairs match:
 * A slot where nothing shares the style keeps what it has. The result is a swap list (laid on the plan like any swap, saved as rec.swaps).
 */
export const LANGS = ['refined timber and bronze', 'milanese low modular', 'architectural sculptural', 'sculptural playful'];
export const STYLE_WORDS = ['oak', 'walnut', 'ash', 'teak', 'beech', 'elm', 'linen', 'wool', 'velvet', 'boucle', 'leather', 'suede', 'bronze', 'brass', 'blackened steel', 'chrome', 'aluminium', 'marble', 'travertine', 'stone', 'terrazzo', 'glass', 'rattan', 'cane', 'wicker', 'jute', 'sisal', 'ceramic', 'lacquer', 'plaster', 'concrete', 'white', 'black', 'cream', 'ivory', 'grey', 'beige', 'green', 'blue', 'rust', 'terracotta', 'ochre', 'natural', 'tubular', 'sculptural', 'modular', 'tufted', 'curved'];
const WORD_RE = STYLE_WORDS.map((w) => [w, new RegExp('(^|[^a-z])' + w + '([^a-z]|$)')]);
const hash01 = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
/** the style of a choice (or an add-index preset or a Library asset): { lang, words } */
export function styleOf(c) {
  if (!c) return { lang: null, words: new Set() }; const name = String(c.name ?? '').toLowerCase(), all = String(c.words ?? hay({ name: c.name ?? '', tags: c.tags, type: c.type, kind: c.kind })).toLowerCase();
  const lang = LANGS.find((l) => name.startsWith(l)) ?? null, words = new Set(); for (const [w, re] of WORD_RE) if (re.test(all)) words.add(w);
  return { lang, words };
}
export function styleScore(g, c) { let n = g.lang && c.lang === g.lang ? 10 : 0; for (const w of c.words) if (g.words.has(w)) n++; return n; }
const SKIP_KIND = /^(tree|hedge|shrub|bed-area|pot-plant|planter|vehicle|person|lawn|water|shade)/;
/*
 * refurnish(plan, { guide: a choice (or { lang, words }), guideFill, index, lib, room, seed, langs }) -> { swaps: { fillId: record }, picks: [{ fill, kind, room, id, name, score, lang }], kept: [fillId] }
 * swaps lists every slot that takes a new piece; kept = slots nothing in the style answers.
 */
/** the design languages in the order a guide reaches them: its own first, then by how many of its material words each language's pieces share (the designer kit has about one piece per language and kind, so the next press is the next language, not a shuffle) */
export function langOrder(g, index = []) {
  const sum = new Map(LANGS.map((l) => [l, [0, 0]]));
  for (const p of index) { if (p.family !== 'furniture' || !/designer/.test(p.id)) continue; const st = styleOf(p); if (!st.lang) continue; const a = sum.get(st.lang); for (const w of st.words) if (g.words.has(w)) a[0]++; a[1]++; }
  return LANGS.slice().sort((a, b) => (b === g.lang) - (a === g.lang) || sum.get(b)[0] / Math.max(1, sum.get(b)[1]) - sum.get(a)[0] / Math.max(1, sum.get(a)[1]) || a.localeCompare(b));
}
export function refurnish(plan, { guide = null, guideFill = null, index = [], lib = [], room = null, seed = 1, langs = null } = {}) {
  const g0 = guide?.words instanceof Set ? guide : styleOf(guide), order = langOrder(g0, index), lead = order[(Math.max(1, seed | 0) - 1) % order.length], swaps = {}, picks = [], kept = [], memo = new Map();
  const g = { lang: lead, words: g0.words };   /* press 1: the guide's own language; press 2: the language closest to its materials; and round */
  for (const f of plan ?? []) {
    if (f.source === 'none' || f.ground || f.removed || f.id === guideFill || SKIP_KIND.test(f.kind ?? '') || (room != null && f.room !== room)) continue;
    const key = (f.room ?? '') + ':' + f.kind; let pick = memo.get(key);
    if (pick === undefined) {
      /* a piece made for this very kind beats one that only answers to it */
      const plainKind = String(f.kind).replace(/-/g, ' '), exact = (c) => c.kind === f.kind || c.kind === 'designer-' + f.kind || String(c.name).toLowerCase().includes(plainKind) || (c.source === 'abo' && c.kind === COLLECTION_TYPE[f.kind]);
      const cands = choicesFor(f.kind, { index, lib, langs }).filter((c) => c.rank === 0).map((c) => { const st = styleOf(c), s = styleScore(g, st); return { c, lang: st.lang, score: s > 0 ? s + (exact(c) ? 3 : 0) : 0 }; });
      const best = cands.reduce((m, x) => Math.max(m, x.score), 0), top = cands.filter((x) => x.score > 0 && x.score >= best - 1).sort((a, b) => String(a.c.id).localeCompare(String(b.c.id)));
      pick = top.length ? top[Math.floor(hash01(key + ':' + seed) * top.length)] : null; memo.set(key, pick);
    }
    if (!pick) { kept.push(f.id); continue; }
    const orig = f.orig?.pick?.id ?? f.pick?.id; if (pick.c.id !== orig) swaps[f.id] = swapOf(pick.c);
    picks.push({ fill: f.id, kind: f.kind, room: f.room, id: pick.c.id, name: pick.c.name, score: pick.score, lang: pick.lang });
  }
  return { swaps, picks, kept, lang: lead };
}
/*
 * MOVE, TURN, DELETE A PIECE
 * rec.pieces[pieceId] = { x, y, z, yaw, up?, s?, removed? }: where the piece's bottom centre stands in the house's own frame, its facing (yaw as three's rotation.y), a lean (up, a unit vector),
 * a scale on its fitted size, and removed (deleted: the slot keeps its record). Laid on the plan
 * after the fill and the swaps (f.move, f.removed):
 */
const rnd = (v, k = 1000) => Math.round(+v * k) / k;
/** the saved record of one piece's overrides (null when nothing is left to keep) */
export function pieceRec(o) {
  if (!o) return null; const out = {};
  if (Number.isFinite(+o.x) && Number.isFinite(+o.z) && o.x !== null && o.z !== null) { out.x = rnd(o.x); out.y = rnd(o.y ?? 0); out.z = rnd(o.z); out.yaw = rnd(o.yaw ?? 0, 1e4); if (Array.isArray(o.up) && Math.hypot(o.up[0], o.up[2]) > 1e-3) out.up = o.up.map((v) => rnd(v, 1e5)); if (Number.isFinite(+o.s) && o.s !== null && Math.abs(o.s - 1) > 1e-4) out.s = rnd(o.s, 1e4); }
  if (o.removed) out.removed = true; return Object.keys(out).length ? out : null;
}
/** the pieces map with one piece changed: patch { x, y, z, yaw, up, s } moves it, { removed: true | false } deletes or brings it back, { move: null } puts it back in its slot, null forgets both */
export function withPiece(pieces, id, patch) {
  const all = { ...(pieces ?? {}) }; if (patch === null) { delete all[id]; return all; }
  const cur = { ...(all[id] ?? {}) }; if (patch.move === null) { for (const k of ['x', 'y', 'z', 'yaw', 'up', 's']) delete cur[k]; } const { move, ...rest } = patch;
  const n = pieceRec({ ...cur, ...rest }); if (n) all[id] = n; else delete all[id]; return all;
}
/** applyPieces(plan, pieces): f.move = { x, y, z, yaw, up, s } and f.removed laid on each planned fill; returns the ids that changed */
export function applyPieces(plan, pieces = {}) {
  const changed = [];
  for (const f of plan ?? []) {
    const o = pieces?.[f.id] ?? null, mv = o && Number.isFinite(o.x) ? { x: o.x, y: o.y ?? 0, z: o.z, yaw: o.yaw ?? 0, up: o.up ?? null, s: o.s ?? 1 } : null, rm = !!o?.removed;
    if (JSON.stringify(f.move ?? null) === JSON.stringify(mv) && !!f.removed === rm) continue;
    if (mv) f.move = mv; else delete f.move; if (rm) f.removed = true; else delete f.removed; changed.push(f.id);
  }
  return changed;
}
/** a piece's footprint [w, d] as it stands (its fitted size when swapped, else its slot's planned size) */
export const footOf = (f) => (f?.fitted?.size ? [f.fitted.size[0], f.fitted.size[2]] : [f?.size?.[0] ?? 0.5, f?.size?.[1] ?? 0.5]);
/*
 * moveClash(f, plan, at { x, z, yaw, s }, from { x, z, yaw, s }) -> null, or the id of the floor neighbour (same level, any room) the piece would run into at `at`; a neighbour it already touched at
 * A rug, a wall or ceiling piece and a table-top piece never clash. The house's walls
 * are tested by the page (villas.js wallBetween: rays against the house itself), not here.
 */
export function moveClash(f, plan, at, from) {
  if (!ON_FLOOR({ ...f, removed: false })) return null; const [w, d] = footOf(f), mk = (T) => rectOf(T.x, T.z, (w * (T.s ?? 1)) / 2, (d * (T.s ?? 1)) / 2, T.yaw ?? 0), A = mk(at), A0 = mk(from);
  for (const p of plan ?? []) {
    if (p === f || p.id === f.id || !ON_FLOOR(p) || Math.abs((p.move?.y ?? p.y ?? 0) - (from.y ?? f.y ?? 0)) > 1.2) continue;
    const [pw, pd] = footOf(p), ps = p.move?.s ?? 1, r = rectOf(p.move?.x ?? p.x, p.move?.z ?? p.z, (pw * ps) / 2, (pd * ps) / 2, p.move?.yaw ?? p.yaw ?? 0); if (r.hw < 0.05 || r.hd < 0.05) continue;
    if (rectsOverlap(A, r) && !rectsOverlap(A0, r)) return p.id;
  }
  return null;
}
/** the plain name of a slot kind for the card */
export const kindLabel = (k) => String(k ?? '').replace(/-free$/, '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
export { ABO_KIND };
