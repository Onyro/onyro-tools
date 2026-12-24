/*
 * carpet-store.js: THE PAGE CARPET STORE. Pure (no three; thin-enlarge.js's JS twin only): node runs it.
 * Today every carpet reserves its own view ring of rows and cull lists (about 49 MB a different carpet, carpet.js memory(); 427 step 1), so the page's carpet memory follows the number of carpet KINDS.
 * The store is one fixed row space for the whole page: stream what is in view first;
 * nothing behind or outside the view before what is in it), the best granted until the space is full. Memory is the space, whatever the kinds and the items: flat by construction.
 * - rows keep carpet.js's row format (pos, shp and the tilt normal: up to 3 streams of 16 B), so the carpets' shaders read them unchanged once bound (step 2a's GPU half, after review);
 * the packed 16 B instance is a later step and changes only STORE.rowB.
 * - a cell takes exactly its rows (in pages of STORE.gran rows), not the tier's K: a thinned far cell costs what it holds.
 * - near cells (within STORE.nearM of the eye, in any direction) are never starved: they rank above every other cell.
 * - hysteresis: a resident cell ranks STORE.hyst x its own score, so two cells of about the same area never trade places frame to frame; a resident cell that left the view
 * stays until its room is needed, the longest unseen first to go.
 * - uploads are capped a frame (STORE.uploadMB): a granted cell over the cap waits for the next frame, in rank order; nothing is built while the user waits.
 * - the cull output is one page list (STORE.pairB a row of the space, 22.9 MB at 2,995,904 rows), made once on the device and shared by every carpet's culls: each cull (a member, a level or a card) holds one
 * contiguous range of it, re-split from the rows its carpet holds (createListSpace below; it retires the per-carpet takeLists and giveLists of the first binding).
 * - a cell holds only the rows that can draw at its distance (needOf: the carpet's own thinning, rows laid in rank order): far cells cost their thinned share.
 * - THE PRESSURE: when the view asks for more than the space, every cell past nearM keeps a smaller share (press, in steps of 1/16, down at once and up a step every 8 frames, like carpet-budget.js thinK: the far end
 * thins first, the rank order keeps the thinning even); near cells keep every row. The share is store.press, for the shader's thinning to follow (GPU half).
 * The switch (read once a load): ?carpetstore=0 (or Scene settings > Drawing > Switches, "Carpets share one store")
 * turns it off, and then nothing here is made and every carpet keeps its own ring. ?carpetstore=1 still reads as on.
 */

import { thinKeep } from './thin-enlarge.js';

export const STORE = { budgetMB: 160, pressMin: 0.25, pressMinList: 0.0625, farMinList: 0.3, pressBand: 6, inViewShare: 0.85, rowB: 48, pairB: 8, gran: 64, nearM: 16, far: 84, thin: { from: 26, to: 84, floor: 0.16, fade: 0.07, steps: 8 }, bucket: 32, hyst: 1.25, uploadMB: 6, margin: 1.2, fov: 60, aspect: 2.1, itemH: 0.6 };

const OFF_RX = /[?&]carpetstore=0(&|$)/;
let ON = null;
/** the page's one store (the binding's singleton: every carpet made with the switch on joins it) */
export const pageStore = () => (globalThis[Symbol.for('carpet.pageStore')] ??= createCarpetStore());

/** the switch, read once a load (every later call returns the first answer) */
export const storeOn = () => (ON ??= globalThis.__carpetStore === false ? false : globalThis.__carpetStore === true || !OFF_RX.test(globalThis.location?.search ?? ''));   /* on unless ?carpetstore=0 (__carpetStore false: a node test's off arm) */

/** the rows a cell must hold at dn m (its nearest edge from the eye): a carpet's rows thin by rank with distance (carpet.js aliveBase: alive while rank < keep + fade), so with the cell's rows laid
 *  in rank order its first share x rows are all that can draw there; the share in steps of 1/steps (a cell regrows only when it crosses a step) */
/*
 * the press a row at dn sees, 1 inside nearM, the page's press past nearM + pressBand, smooth between; carpet.js thins its rows by the same curve (survivors grow), and
 * a cell is held at its nearest point's press, never less than any of its rows asks
 */
export const pressAt = (dn, press, o = STORE) => { if (press >= 1 || dn <= o.nearM) return 1; if (dn >= o.nearM + o.pressBand) return press; const t = (dn - o.nearM) / o.pressBand, s = t * t * (3 - 2 * t); return 1 + (press - 1) * s; };
export function needOf(e, dn, o = STORE, press = 1) { const T = e.thin ?? o.thin, k = Math.min(1, thinKeep(dn, T) * pressAt(dn, press, o) + T.fade); return Math.ceil(e.rows * Math.min(1, Math.ceil(k * T.steps) / T.steps)); }

/** the store's fixed bill (MB): the row space and its page list; independent of carpets and items */
export function storeBill(o = STORE) {
  const rows = Math.floor((o.budgetMB * 2 ** 20) / (o.rowB + o.pairB) / o.gran) * o.gran;
  return { rows, rowsMB: +((rows * o.rowB) / 2 ** 20).toFixed(1), listMB: +((rows * o.pairB) / 2 ** 20).toFixed(1), totalMB: +((rows * (o.rowB + o.pairB)) / 2 ** 20).toFixed(1) };
}

/*
 * the screen area a cell of C m covers from the camera cam { x, y, z, fx, fz (the view direction on the ground, unit), fov (deg), aspect }: 0 behind or outside the view cone (with margin),
 * above every other cell within nearM; else the ground square's foreshortened area plus its standing items' (itemH m tall), over the distance squared.
 * base: the cone's half angle without the cell's own (coneBase(cam)); plan passes it once a frame: a cell inside the bare cone is in view without the acos
 */
export const coneBase = (cam, o = STORE) => { const b = Math.atan(Math.tan(((cam.fov ?? o.fov) * Math.PI) / 360) * (cam.aspect ?? o.aspect)) * o.margin; return { b, cos: Math.cos(Math.min(Math.PI, b)) }; };
export function cellScore(cam, x, z, C, o = STORE, base = null) {
  const dx = x - cam.x, dz = z - cam.z, dh = Math.hypot(dx, dz), d = Math.hypot(dh, cam.y ?? 0);
  if (dh < o.nearM + C * 0.71) { if (d < o.nearM + C * 0.71) return 1e6 - dh; return (C * C * Math.max(0.5, cam.y ?? 0) / d + C * o.itemH) / (d * d); }   /* the grass under the eye outranked every carpet): the near ring is near in 3D; under a high eye a tile is its screen area, whatever its heading */
  if (dh > o.far + C * 0.71) return 0;   /* past the ring the carpet draws (CARPET_TIERS desktop far; the meshlet patches carry the rest) */
  const cos = (dx * cam.fx + dz * cam.fz) / dh; if (cos <= 0) return 0;
  const B = base ?? coneBase(cam, o);
  if (cos < B.cos && Math.acos(Math.min(1, cos)) > B.b + Math.atan((C * 0.71) / dh)) return 0;
  return (C * C * Math.max(0.5, cam.y ?? 0) / d + C * o.itemH) / (d * d);
}

/*
 * THE PLACE KEYS ARE INJECTIVE in the supported domain, |x| and |z| under KEY_DOMAIN m (a bucket index under
 * 2^20 each way, STORE.bucket m a bucket); a place's key inside its bucket is its own eighth-metre offset there and its cell size's index (at most 64 sizes a page)
 */
export const KEY_DOMAIN = 2 ** 20 * 32;
const KB = 2 ** 20;
export const bucketKey = (bx, bz) => (bx + KB) * (2 * KB) + (bz + KB);

/** the space's pages (STORE.gran rows each): a free stack, so a cell takes exactly the pages its rows need wherever they are (no fragmentation; the cull walks a cell's rows through its page table) */
export function createPages(n) {
  const free = new Int32Array(n); for (let i = 0; i < n; i++) free[i] = n - 1 - i; let top = n;
  return {
    take(k) { if (k > top) return null; const out = new Int32Array(k); for (let i = 0; i < k; i++) out[i] = free[--top]; return out; },
    give(pages) { for (let i = 0; i < pages.length; i++) free[top++] = pages[i]; },
    get used() { return n - top; }, get free() { return top; },
  };
}

/*
 * THE PAGE LIST. One list of u32 entries for every carpet's culls on the page (made once on the device, carpet.js pageRowsOf), split
 * into contiguous ranges, one a cull (a member, its lower level, its card). A range follows the rows its carpet HOLDS in the store (not its ring, not the order carpets were made): a carpet made late
 * gets the same share as one made first, and none drops instances while the list has room.
 * - want: the most a cull can keep, its member's share of the carpet's held rows (meta.f: 1.5 x the share, as carpet.js listOf0) plus LIST.slack, never past meta.max (its own list length today),
 * at least LIST.floor; twice that for a twin cull (two halves, each floor(len / 2), cull.js); rounded up to LIST.gran entries.
 * - k: the share of every want the list can give (1 while it has room; less only when every carpet together asks for more than the list): need = want x k, target = need x LIST.grow.
 * - hysteresis: a range grows only when it is under its need (to its target) and shrinks only when it is over LIST.shrinkAt x its target (to its target): rows coming and going a little never move a range.
 * - spread over frames: at most LIST.moves changes a step (a frame), the most starved first; a change waits while its cull has a count under way (meta.canMove: the cull's two halves and its counts
 * stay one set until it is applied). Room: in place past the range's end, else the first gap that fits, else one range slides down to close a gap (compaction, one a step), else the range with the
 * most over its target gives its surplus (the pressure).
 * - every change calls meta.apply(base, len) (cull.js: the range uniforms, the shown and the counted counts zeroed on the GPU before the next draw, a re-count): base + len is checked here first.
 * - THE HARD FLOOR: the pressure k squeezes only the headroom above what a cull can ever keep. meta.keep (a fraction of its carpet's held rows: 1 for a solo carpet's
 * cull, the member's u band for a band member) gives hard = up((ceil(held x keep) + slack) x twin) <= want; need = up(hard + (want - hard) x k). Before, need = want x k left a solo cull k x held long,
 * so a view keeping every held row dropped (1 - k) of them at capHard. Only when the hard floors alone pass the room (a true shortage) are they scaled too (M.hardK < 1, counted as short).
 * createListSpace(total, opts) -> { total, join(own, meta) -> user { base, len, leave() }, step(heldOf), stats(), ranges() }
 */
/*
 * A MOVED RANGE AND ITS COUNT ARE PUBLISHED TOGETHER. A cull that says
 * meta.keepShown (one list, not twin: cull.js) keeps drawing its last count from its old range after a move; the old range stays HELD (no other cull is given it) until the cull shows a count made in
 * its new range and calls user.settle(). Moves before that keep the first hold (the range still drawn). A twin cull zeroes its counts on a move as before.
 * The shortage (M.hardK < 1) is reported per range: short = the rows its hard floor asks past its cap (user.short, stats().shortRows); the store (createCarpetStore) thins what it holds until it fits.
 */
/*
 * A MOVE NEVER SHOWS AN EMPTY FRAME. A twin cull used to zero both count words on every move
 * (cull.js apply: shrink, slide, grow), so a drawn carpet drew nothing for a frame whenever a newcomer squeezed the list. Now a drawn twin cull keeps its shown count and its old ids too (the old range is HELD,
 * as keepShown does for a one-list cull, until its new count shows and settles). ?storehold=0 gives the old behaviour (zero on every move) for before-and-after.
 */
export const STORE_HOLD = { on: !(typeof location !== 'undefined' && /[?&]storehold=0(&|$)/.test(location.search ?? '')) };
/** does a cull keep drawing its last count from its old range across a move? (one-list: always when drawn; twin: when the hold is on) */
export const keepsShown = (twin, drawn) => !!drawn && (!twin || STORE_HOLD.on);
/** does a move zero the cull's count words on the GPU (an empty carpet for a frame)? only a twin cull whose old range is not held (the hold is off, or it never drew) */
export const zeroesOnMove = (twin, held) => !!twin && !held;
export const LIST = { gran: 1024, floor: 1024, slack: 512, grow: 1.25, shrinkAt: 2, moves: 4, room: 0.97, holdSteps: 30 };   /* holdSteps: a held range no count has settled in this many steps (a cull that stopped running) is let go, its cull told (meta.unhold: it zeroes its counts, the old way) */
export function createListSpace(total, o = {}) {
  const L = { ...LIST, ...o }, G = L.gran, up = (v) => Math.max(G, Math.ceil(v / G) * G), users = new Set(), M = { moves: 0, grew: 0, shrank: 0, slid: 0, waited: 0, refused: 0, k: 1, starved: 0, steps: 0, held: 0, settled: 0, shortRows: 0, shortUsers: 0 };
  let order = [], dirty = false;   /* the ranges in use by base (and the held old ranges, as { base, len, of }), remade only after a change */
  const sorted = () => { if (dirty) { order = []; for (const u of users) { if (u.len > 0) order.push(u); if (u.hold) order.push(u.hold); } order.sort((a, b) => a.base - b.base); dirty = false; } return order; };
  const mine = (v, u) => v === u || v.of === u;
  const endOf = (u) => { let e = total; for (const v of sorted()) if (!mine(v, u) && v.base >= u.base + u.len) { e = v.base; break; } return e; };   /* where the next range starts: room to grow in place (its own held range is no bar) */
  const gapFor = (n, me) => { let at = 0; for (const v of sorted()) { if (mine(v, me)) continue; if (v.base - at >= n) return at; at = Math.max(at, v.base + v.len); } return total - at >= n ? at : -1; };
  const over = (base, len, v) => v.len > 0 && len > 0 && base < v.base + v.len && v.base < base + len;
  const move = (u, base, len) => { if (!(base >= 0 && len >= 0 && base + len <= total && Number.isInteger(base) && Number.isInteger(len))) { M.refused++; return false; }   /* risk 1: pageBase + len inside the list, checked in JS */
    if (u.meta.canMove && !u.meta.canMove()) { M.waited++; return false; }
    for (const v of users) if (v !== u && (over(base, len, v) || (v.hold && over(base, len, v.hold)))) { M.refused++; return false; }   /* never over another range, nor another cull's held (still drawn) range */
    if (!u.hold && u.len > 0 && (base !== u.base || len !== u.len) && (typeof u.meta.keepShown === 'function' ? u.meta.keepShown() : u.meta.keepShown)) { u.hold = { base: u.base, len: u.len, of: u, at: M.steps }; M.held++; }   /* fix 7: the drawn range stays until the new count shows */
    u.base = base; u.len = len; dirty = true; M.moves++; try { u.meta.apply?.(base, len); } catch { /* a cull gone */ } return true; };
  const wantOf = (u, held) => { const f = Math.max(0, Math.min(1, +(typeof u.meta.f === 'function' ? u.meta.f() : u.meta.f ?? 1) || 0)), w = Math.max(L.floor, Math.min(u.meta.max ?? Infinity, Math.ceil(held * f) + L.slack));
    return up(w * (u.meta.twin ? 2 : 1)); };
  const hardOf = (u, held, want) => { const kp = u.meta.keep, f = Math.max(0, Math.min(1, +(typeof kp === 'function' ? kp() : kp ?? 0) || 0)); if (!f) return 0;
    return Math.min(want, up(Math.min(u.meta.max ?? Infinity, Math.ceil(held * f) + L.slack) * (u.meta.twin ? 2 : 1))); };
  const api = {
    total,
    join(own, meta = {}) { const u = { own, meta, base: 0, len: 0, want: 0, need: 0, target: 0, hold: null, short: 0, leave() { if (!users.delete(u)) return; u.len = 0; u.hold = null; dirty = true; },
      /** the cull shows a count made in its current range: the old range it drew from goes back (fix 7) */
      settle() { if (u.hold) { u.hold = null; dirty = true; M.settled++; } } }; users.add(u); return u; },
    /** one step (once a drawn frame): wants from heldOf(carpet id), then at most LIST.moves changes */
    step(heldOf) {
      M.steps++; for (const u of users) if (u.hold && M.steps - u.hold.at > L.holdSteps) { u.hold = null; dirty = true; M.expired = (M.expired ?? 0) + 1; u.meta.unhold?.(u); }
      let sum = 0, hard = 0; for (const u of users) { const h0 = heldOf(u.own?.id ?? 0); u.want = wantOf(u, h0); u.hard = hardOf(u, h0, u.want); sum += u.want * L.grow; hard += u.hard; }
      const room = total * L.room, hk = (M.hardK = hard > room ? room / hard : 1), k = (M.k = sum <= room ? 1 : hk < 1 ? 0 : Math.max(0, Math.min(1, (room - hard) / Math.max(1, sum - hard)))); M.hardSum = hard; let budget = L.moves, starved = 0; M.short = hk < 1 ? 1 : 0;
      const lack = []; let shortRows = 0, shortUsers = 0; for (const u of users) { const h = hk < 1 ? u.hard * hk : u.hard; u.need = up(h + (u.want - h) * k); u.target = Math.max(u.need, up(h + (u.want * L.grow - h) * k)); if (u.len < u.need) lack.push(u);
        const cap = u.meta.twin ? Math.floor(u.len / 2) : u.len, hardRows = u.meta.twin ? Math.floor(u.hard / 2) : u.hard; u.short = Math.max(0, hardRows - cap); if (u.short) { shortRows += u.short; shortUsers++; } }   /* fix 7: the rows each range's floor asks past its cap, before this step's moves */
      M.shortRows = shortRows; M.shortUsers = shortUsers;
      /* over the hysteresis band: give back in place (the tail), the most over first */
      const over = [...users].filter((u) => u.len > u.target * L.shrinkAt).sort((a, b) => b.len / b.target - a.len / a.target);
      for (const u of over) { if (budget <= 0) break; if (move(u, u.base, u.target)) { M.shrank++; budget--; } }
      lack.sort((a, b) => a.len / a.need - b.len / b.need);
      for (const u of lack) {
        if (budget <= 0) { starved++; continue; }
        if (u.meta.canMove && !u.meta.canMove()) { M.waited++; starved++; continue; }
        const n = u.target, room = u.len > 0 ? endOf(u) - u.base : 0;
        if (u.len > 0 && room >= n) { if (move(u, u.base, n)) { M.grew++; budget--; } continue; }
        let at = gapFor(n, u), size = n; if (at < 0) { at = gapFor(u.need, u); size = u.need; }
        if (at < 0 && u.len > 0 && room >= u.need) { if (move(u, u.base, Math.max(u.need, room - (room % G)))) { M.grew++; budget--; } continue; }   /* in place, short of the target but over the need */
        if (at >= 0) { if (move(u, at, size)) { M.grew++; budget--; } continue; }
        starved++;
        /* no gap: slide the first range after a hole down onto it (compaction), else the range most over its target gives its surplus back */
        let freeAll = total; for (const v of users) freeAll -= v.len + (v.hold ? v.hold.len : 0); let done = false;
        if (freeAll + u.len >= u.need) { let at2 = 0; for (const v of sorted()) { if (v.base > at2 && v !== u && !v.of && !v.hold) { if (move(v, at2, v.len)) { M.slid++; budget--; done = true; } break; } at2 = Math.max(at2, v.base + v.len); } }   /* a held range never slides, nor a cull holding one */
        if (!done) { let rich = null; for (const v of users) if (v !== u && v.len > v.target && (!rich || v.len - v.target > rich.len - rich.target)) rich = v; if (rich && move(rich, rich.base, rich.target)) { M.shrank++; budget--; } }
      }
      M.starved = starved;
    },
    stats() { let used = 0, n = 0, held = 0; for (const u of users) { used += u.len; n++; if (u.hold) held += u.hold.len; } return { ...M, used, heldLen: held, users: n, total }; },
    /** the ranges in use, by base: [{ base, len, want, need, own, short }] (a held old range: held true) */
    ranges() { return sorted().map((u) => (u.of ? { base: u.base, len: u.len, held: true, id: u.of.own?.id ?? 0 } : { base: u.base, len: u.len, want: u.want, need: u.need, id: u.own?.id ?? 0, twin: !!u.meta.twin, short: u.short })); },
  };
  return api;
}

/*
 * the page store. Carpets register their cells (id, x, z, C, rows) and say which they want; plan(cam) once a drawn frame ranks the cells round the eye of every carpet by cellScore and returns what
 * to upload and what to let go. A cell's rows land in its pages (cells.get(key).pages, STORE.gran rows each, anywhere in the space); the carpet's cull reads them through that page table (GPU half, later).
 * - fix 8, BOUNDED PLANNING: the places in view are walked once (their cells' needs worked once at press 1, again only for far cells when the press is under 1); the cone test skips its acos inside the bare
 * cone; the near shrink (shrinkFor) visits at most S.work.shrink cells a frame, the grants at most S.work.grant (the rest wait for the next frame, best first: carry-over); keys are injective (bucketKey).
 * - fix 4, A GRANT NEVER PASSES THE UPLOAD CAP: a cell asks for at most the pages that fit in what is left of the frame's upload (the first grant of a frame too); it grows over the next frames.
 * - fix 7, THE LIST FEEDS THE PRESSURE: when the page list's hard floors pass its room (lists().hardK < 1), the store holds fewer rows (listK, down at once, up 1/16 every 8 frames while the floors stay
 * under 85 % of the room), far cells first, the survivors grown by the press (the coarse cover); in-view cells give back pages over their need at once while the list is short.
 */
export const STORE_WORK = { grant: 1024, shrink: 8192, unseen: 64 };
/** a cell of the store: its score, dn and seen are its place's (fix 8: no per-cell writes a frame; prototype getters keep every cell one shape) */
class Cell { constructor(key, id, ci, x, z, C, rows, thin) { this.key = key; this.id = id; this.ci = ci; this.x = x; this.z = z; this.C = C; this.rows = rows; this.thin = thin; this.pages = null; this.held = 0; this.need = 0; this.n1 = 0; this.place = null; this.bk = -1; this.up = 0; this.gone = false; }
  get score() { return this.place?.score ?? 0; } get dn() { return this.place?.dn ?? 0; } get seen() { return this.place?.seen ?? -1; } }
export function createCarpetStore(o = {}) {
  const S = { ...STORE, work: STORE_WORK, ...o }, B = storeBill(S), units = B.rows / S.gran - 1, R = createPages(B.rows / S.gran), cells = new Map(), carpets = new Map(), upCap = Math.floor((S.uploadMB * 2 ** 20) / S.rowB);
  const stats = { frames: 0, granted: 0, evicted: 0, deferred: 0, starvedNear: 0, grew: 0, shrank: 0, split: 0, workCut: 0, outside: 0, keyAlias: 0, listShortFrames: 0 };
  /* the cells by S.bucket m square, so a frame scores only the cells round the eye (its cost follows the view, not the page's items); the resident cells in the order they were last in view
   * by place (a Map re-inserted when seen: its first entries are the longest unseen; a place goes whole) */
  const buckets = new Map(), resident = new Map(), PS = 16, BX = Math.round(S.bucket * 8) + 2, CI = new Map();
  const bOf = (v) => { const b = Math.floor(v / S.bucket); if (b <= -KB || b >= KB) { stats.outside++; return Math.max(-KB + 1, Math.min(KB - 1, b)); } return b; };
  const cIdx = (C) => { let i = CI.get(C); if (i === undefined) { i = Math.min(63, CI.size); CI.set(C, i); } return i; };
  const localKey = (x, z, C, bx, bz) => ((Math.round(x * 8) - bx * S.bucket * 8 + 1) * BX + (Math.round(z * 8) - bz * S.bucket * 8 + 1)) * 64 + cIdx(C);   /* inside its bucket: < BX^2 x 64 */
  const placeOf = (e) => { const bx = bOf(e.x), bz = bOf(e.z), b = bucketKey(bx, bz), pk = localKey(e.x, e.z, e.C, bx, bz); return { b, pk }; };
  R.take(1);   /* page 0 is the zero page: every cull drops them), where a carpet's page table points for rows it does not hold */
  let nextId = 1, press = 1, listK = 1, farK = 1, shortRun = 0; const changed = new Set(), SO = { ...S };   /* SO: S with the ring the store holds to this frame (far x farK, fix 7) */
  /* no churn, F rules): plan's lists are kept and emptied each frame, not made anew */
  const PLC = [], NB = 256, BINS = Array.from({ length: NB }, () => []);
  /* THE PAGE LIST (2a binding): the cull lists' entries come from one budget, STORE.pairB / 4 entries a row of the space (S.listTotal: a smaller list, for the shortage test) */
  const LS = createListSpace(S.listTotal > 0 ? S.listTotal : Math.floor((B.rows * S.pairB) / 4), S.list);
  /* each carpet's held rows (the sum of its cells' held), kept as they change: the page list's ranges follow them */
  const hold = (e, v) => { const c = carpets.get(e.id); if (c) c.held += v - e.held; e.held = v; };
  const release = (e) => { R.give(e.pages); e.pages = null; hold(e, 0); changed.add(e); const P = e.place; if (P) { let any = false; for (const c of P.cells) if (c.pages) { any = true; break; } if (!any) resident.delete(P); } };
  /* a cell joins its place (made on first use) and leaves it (the place goes with its last cell) */
  const attach = (e) => { const { b, pk } = placeOf(e); let L = buckets.get(b); if (!L) buckets.set(b, (L = new Map()));
    let P = L.get(pk); if (P && (P.C !== e.C || Math.round(P.x * 8) !== Math.round(e.x * 8) || Math.round(P.z * 8) !== Math.round(e.z * 8))) { stats.keyAlias++; P = (L.alias ?? []).find((q) => q.C === e.C && Math.round(q.x * 8) === Math.round(e.x * 8) && Math.round(q.z * 8) === Math.round(e.z * 8)) ?? null; }   /* fix 8: never two places under one key (counted; 0 in the supported domain) */
    if (!P) { P = { x: e.x, z: e.z, C: e.C, cells: [], score: 0, dn: 0, seen: -1, k1: 1, kp: 1, lt: null, lv: 1 }; if (!L.has(pk)) L.set(pk, P); else (L.alias ??= []).push(P); }
    P.cells.push(e); e.place = P; if (e.pages && !resident.has(P)) resident.set(P, 1); };
  const detach = (e) => { const P = e.place; if (!P) return; const pc = P.cells, pi = pc.indexOf(e); if (pi >= 0) { pc[pi] = pc[pc.length - 1]; pc.pop(); } e.place = null;
    if (!pc.length) { const { b, pk } = placeOf(e), L = buckets.get(b); if (L) { if (L.get(pk) === P) L.delete(pk); else if (L.alias) { const ai = L.alias.indexOf(P); if (ai >= 0) L.alias.splice(ai, 1); } if (!L.size && !L.alias?.length) buckets.delete(b); } resident.delete(P); } };
  const api = {
    S, bill: B, cells, carpets, stats, get press() { return press; }, get listK() { return listK; }, /** the ring the store holds to now (m): STORE.far, less while the page list is short (fix 7) */ get ringM() { return S.far * farK; },
    /** the page list: its length in entries (u32), and a cull's range of it. listJoin(own, meta) -> a range user (own: { id } of the carpet, read at each step; meta: f () -> the member's share
     *  of the carpet's rows, max (its own list length today), twin, keepShown, apply(base, len), canMove()); user.leave() gives it back, user.settle() frees its old drawn range */
    listSpace: LS, listJoin: (own, meta) => LS.join(own, meta),
    lists() { const m = LS.stats(); return { total: LS.total, used: m.used, users: m.users, k: m.k, hardK: m.hardK ?? 1, starved: m.starved, moves: m.moves, shortRows: m.shortRows ?? 0, shortUsers: m.shortUsers ?? 0, heldLen: m.heldLen, listK, mb: +((m.used * 4) / 2 ** 20).toFixed(1), budgetMB: +((LS.total * 4) / 2 ** 20).toFixed(1) }; },
    /** a carpet joins (meta.thin: its own thinning, the carpet's tier T): returns its handle */
    register(name, meta = {}) { const id = nextId++; carpets.set(id, { id, name, meta, cells: new Set(), held: 0 }); return id; },
    /** a carpet leaves: its rows go back at once */
    unregister(id) { const c = carpets.get(id); if (!c) return; for (const k of [...c.cells]) api.drop(k); carpets.delete(id); },
    /** a cell of carpet id at x, z (its centre), C m across, holding rows rows (the cell fill knows its count: carpet.js MIR) */
    want(id, ci, x, z, C, rows) { const key = id + ':' + ci; let e = cells.get(key);
      if (!e) { e = new Cell(key, id, ci, x, z, C, rows, carpets.get(id)?.meta.thin ?? null); cells.set(key, e); carpets.get(id)?.cells.add(key); attach(e); }
      else { if (e.x !== x || e.z !== z || e.C !== C) { detach(e); e.x = x; e.z = z; e.C = C; attach(e); stats.moved = (stats.moved ?? 0) + 1; }   /* a carpet slot made again for another cell (carpet.js keys cells by slot) is scored where it now is, not where it was */
        e.rows = rows; hold(e, Math.min(e.held, rows)); } return e; },
    drop(key) { const e = cells.get(key); if (!e) return; if (e.pages) release(e); detach(e); e.gone = true; cells.delete(key); carpets.get(e.id)?.cells.delete(key); },
    /**
     * one drawn frame: score the cells round the eye, size what each needs at the page's pressure, let go the longest unseen when room is short, grant and grow within the upload cap.
     * -> { grant, evict, grew, shrank, deferred, resident, scored, rowsUsed, uploadRows, starvedNear, press, listK, work, plannedMs }
     */
    plan(cam) {
      const t0 = globalThis.performance?.now?.() ?? Date.now(), f = stats.frames, base = coneBase(cam, S); SO.far = S.far * farK;
      const reach = SO.far + S.bucket, b0x = bOf(cam.x - reach), b1x = bOf(cam.x + reach), b0z = bOf(cam.z - reach), b1z = bOf(cam.z + reach);
      /* the cells by place (carpets laid over each other share their cells' places): a place is scored once a frame */
      const places = PLC; places.length = 0; let inView = 0;
      const visit = (P) => { const sc = cellScore(cam, P.x, P.z, P.C, SO, base); if (sc <= 0) return; P.score = sc; P.dn = Math.max(0, Math.hypot(P.x - cam.x, P.z - cam.z) - P.C * 0.71); places.push(P);
        P.seen = f; if (resident.has(P)) { resident.delete(P); resident.set(P, 1); } inView += P.cells.length; };
      for (let bx = b0x; bx <= b1x; bx++) for (let bz = b0z; bz <= b1z; bz++) { const L = buckets.get(bucketKey(bx, bz)); if (!L) continue; for (const P of L.values()) visit(P); if (L.alias) for (const P of L.alias) visit(P); }
      /* the share a place's rows keep at press p (needOf's arithmetic once a place; a carpet with its own thinning works its own) */
      const shareOf = (dn, p, T) => Math.min(1, Math.ceil(Math.min(1, thinKeep(dn, T) * p + T.fade) * T.steps) / T.steps);
      /* one walk: each cell's need at press 1 (n1), and the near and far pages it asks */
      let nearP = 0, farP1 = 0;
      for (const P of places) { P.k1 = shareOf(P.dn, 1, S.thin); P.lt = null; const near = P.score >= 1e5;
        for (const e of P.cells) { const T = e.thin, k = !T ? P.k1 : T === P.lt ? P.lv : ((P.lt = T), (P.lv = shareOf(P.dn, 1, T))), n1 = (e.n1 = Math.ceil(e.rows * k)), u = Math.ceil(Math.max(1, n1) / S.gran); if (near) nearP += u; else farP1 += u; } }   /* a carpet with its own thinning: its share worked once a place (lt, lv) */
      /* the pressure: the share past nearM that lets the view's cells fit in the space (and, fix 7, in what the page list can hold: listK) less what near cells need; down at once, up slowly */
      const room = Math.floor(units * listK), pMin = listK < 1 ? S.pressMinList : S.pressMin, fit = farP1 > 0 ? Math.max(pMin, Math.min(1, ((room - nearP) * S.inViewShare) / farP1)) : 1, target = Math.max(pMin, Math.floor(fit * PS) / PS);   /* fix 7: a short list may thin the far rows past pressMin, to pressMinList (fewer, bigger survivors) */
      press = target < press ? target : target > press + 1 / PS && f % 8 === 0 ? press + 1 / PS : press;   /* down at once (room now), up a step every 8 frames (no churn) */
      let want = 0;
      for (const P of places) { const near = P.score >= 1e5, pp = press === 1 || near ? 1 : pressAt(P.dn, press, S); if (pp !== 1) { P.kp = shareOf(P.dn, pp, S.thin); P.lt = null; }
        for (const e of P.cells) { const T = e.thin; e.need = pp === 1 ? e.n1 : Math.ceil(e.rows * (!T ? P.kp : T === P.lt ? P.lv : ((P.lt = T), (P.lv = shareOf(P.dn, pp, T))))); want += Math.ceil(Math.max(1, e.need) / S.gran); } }
      /* in view first, best first: places binned by the log of the score (O(n)), a resident place STORE.hyst up; a place's cells go together */
      const bins = BINS; for (let b = 0; b < NB; b++) bins[b].length = 0; const bin = (P) => Math.max(0, Math.min(NB - 1, Math.floor((Math.log2(resident.has(P) ? P.score * S.hyst : P.score) + 60) * 3)));
      for (const P of places) bins[bin(P)].push(P);
      const grant = [], evict = []; let upload = 0, deferred = 0, grew = 0, shrank = 0, starvedNear = 0, split = 0; const W = { grant: S.work.grant, shrink: S.work.shrink, cut: 0 };
      /* a resident cell in view gives back the pages it no longer needs (no upload): at half its pages, or at once while the page list is short (fix 7) */
      const tight = listK < 1;
      for (const P of places) for (const e of P.cells) { if (!e.pages) continue; const u = Math.ceil(Math.max(1, e.need) / S.gran); if (tight ? u < e.pages.length && P.score < 1e5 : u * 2 <= e.pages.length) { R.give(e.pages.subarray(u)); e.pages = e.pages.slice(0, u); hold(e, Math.min(e.held, u * S.gran)); shrank++; changed.add(e); } }
      /* fix 7: while the list is short, cells out of view let their rows go first (their rows count in the list's floors though no cull keeps them), the longest unseen first, a bounded number a frame */
      if (tight) { let n = 0; for (const P of resident.keys()) { if (P.seen === f || n >= S.work.unseen) break; n++; resident.delete(P); for (const c of P.cells) if (c.pages) { release(c); evict.push(c); } } }
      const shrinkFor = (me, k, top, evict) => {
        for (const whole of [false, true]) for (let b = 0; b <= top && R.free < k; b++) for (const P of bins[b]) { if (P === me.place || R.free >= k) continue;
          for (const c of P.cells) { if (W.shrink <= 0) { W.cut++; return; } W.shrink--; if (!c.pages || R.free >= k || P.score >= 1e5) continue;
            if (!whole) { const u = Math.ceil(Math.max(1, c.need) / S.gran); if (u < c.pages.length) { R.give(c.pages.subarray(u)); c.pages = c.pages.slice(0, u); hold(c, Math.min(c.held, u * S.gran)); shrank++; changed.add(c); } }
            else { release(c); evict.push(c); } } } };
      grants: for (let bi = NB - 1; bi >= 0; bi--) for (const P of bins[bi]) for (const e of P.cells) {
        const u = Math.ceil(Math.max(1, e.need) / S.gran), have = e.pages ? e.pages.length : 0; if (have >= u) continue;
        if (W.grant <= 0) { W.cut++; deferred++; break grants; } W.grant--;   /* the cells that need pages, best first; the rest next frame */
        /* fix 4: at most the pages that fit in the frame's upload left (the first grant of a frame too); a cell asking more grows over the next frames */
        const left = upCap - upload; let u2 = u;
        if (Math.min(e.rows, u * S.gran) - e.held > left) { u2 = Math.min(u, Math.floor((left + e.held) / S.gran)); if (u2 <= have) { deferred++; continue; } split++; }   /* min(rows, u2 x gran) - held <= left */
        const rows = Math.min(e.rows, u2 * S.gran) - e.held;
        /* room: the longest unseen resident cells go first, never one in view this frame */
        while (R.free < u2 - have) { let gone = null; for (const r of resident.keys()) { if (r.seen !== f) gone = r; break; } if (!gone) break; resident.delete(gone); for (const c of gone.cells) if (c.pages) { release(c); evict.push(c); } }
        /* still short for a NEAR cell (a full, still view; review of 89ec51e04): cells in view past nearM give room, the lowest score first: first the pages over their need, then whole cells.
         * A carpet Added at the eye is granted at once; a cell past nearM waits for the pressure instead (no churn) */
        if (R.free < u2 - have && P.score >= 1e5) shrinkFor(e, u2 - have, bi, evict);
        const pg = R.take(u2 - have); if (!pg) { deferred++; continue; }
        if (have) { const all = new Int32Array(u2); all.set(e.pages); all.set(pg, have); e.pages = all; grew++; } else { e.pages = pg; grant.push(e); }
        if (!resident.has(e.place)) resident.set(e.place, 1); hold(e, Math.min(e.rows, u2 * S.gran)); upload += Math.max(0, rows); changed.add(e); }
      for (const P of places) if (P.score >= 1e5) for (const e of P.cells) if (e.held < Math.min(e.rows, e.need)) starvedNear++;
      /* each carpet writes what changed: its page table, and the rows of pages it gained (carpet.js storeSync) */
      for (const e of changed) { if (!e.gone) carpets.get(e.id)?.meta.sync?.(e); } changed.clear();
      LS.step((id) => carpets.get(id)?.held ?? 0);   /* the page list follows the rows each carpet now holds (a few moves a frame, with hysteresis) */
      /* fix 7: the list's shortage thins what the store holds (far first), down at once, back up slowly while the floors sit well inside the room */
      if (S.listFeed !== false) { const m = LS.stats(); shortRun = m.shortRows > 0 && LS.total * (S.list?.room ?? LIST.room) - m.used - (m.heldLen ?? 0) < m.shortRows * 2 ? shortRun + 1 : 0; const hk = Math.min(m.hardK ?? 1, shortRun > 8 ? 0.98 : 1); if (hk < 1) {   /* a floor its range cannot reach for 8 frames while the list has no room for it (not a range waiting on its cull) counts as short too */ listK = Math.max(0.05, listK * hk * 0.95); stats.listShortFrames++; if (press <= S.pressMinList) farK = Math.max(S.farMinList, farK * 0.92); }   /* thinned as far as it goes: the ring the store holds comes in (past it the far cover carries the ground) */
        else if (f % 8 === 0 && (m.hardSum ?? 0) < LS.total * (S.list?.room ?? LIST.room) * 0.85) { if (farK < 1) farK = Math.min(1, farK + 1 / PS); else if (listK < 1) listK = Math.min(1, listK + 1 / PS); } }
      Object.assign(stats, { frames: f + 1, granted: stats.granted + grant.length, evicted: stats.evicted + evict.length, deferred: stats.deferred + deferred, starvedNear: stats.starvedNear + starvedNear, grew: stats.grew + grew, shrank: stats.shrank + shrank, split: stats.split + split, workCut: stats.workCut + W.cut });
      return { grant, evict, grew, shrank, deferred, split, resident: resident.size, scored: places.length, inView, wantPages: want, rowsUsed: R.used * S.gran, uploadRows: upload, starvedNear, press, listK,
        ringM: SO.far, work: { grantLeft: W.grant, shrinkLeft: W.shrink, cut: W.cut }, plannedMs: +((globalThis.performance?.now?.() ?? Date.now()) - t0).toFixed(2) };
    },
    /** what the page holds for carpets: the fixed space (MB), however many carpets and items */
    memory() { return { ...B, listsMB: B.listMB, listsUsedMB: +((LS.stats().used * 4) / 2 ** 20).toFixed(1), carpets: carpets.size, cells: cells.size, residentPlaces: resident.size, rowsUsed: R.used * S.gran, press, listK }; },
  };
  return api;
}
