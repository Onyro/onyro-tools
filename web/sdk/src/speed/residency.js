// @part job: which items stay resident near a memory limit, with hysteresis residency.js. Pure, no three.js, no DOM. One rule for every evictor that lets go of GPU or heap memory near the limit (carpet rings, woods, meshlet records, paint layers): over HIGH, evict down to LOW (not to just under the line): one decision, then quiet; what is VISIBLE is never evicted; off-screen items go first, smallest on screen first (screen area), then the oldest use; an item evicted in the last HOLD_MS is never brought back while the page is still over HIGH (no flip-flop); an item comes back only when it fits under HIGH with its own size, nearest (largest on screen) first. const R = createResidency({ limitMB, high, low, holdMs }) R.plan(items, usedMB, now) -> { evict: [id], admit: [id], over, usedAfterMB } items: [{ id, mb, visible, area, resident, lastUse }] (the caller does the evicting and admitting, then calls plan again later) R.state() -> { evictions, admits, held, flips: Map(id -> times evicted) }
export const HIGH = 0.88, LOW = 0.80, HOLD_MS = 10000;
export function createResidency({ limitMB, high = HIGH, low = LOW, holdMs = HOLD_MS } = {}) {
  const evictedAt = new Map(), S = { evictions: 0, admits: 0, held: 0, flips: new Map() };
  function plan(items, usedMB, now) {
    const hi = limitMB * high, lo = limitMB * low, over = usedMB > hi; let used = usedMB; const evict = [], admit = [];
    if (over) {
      const cands = items.filter((x) => x.resident && !x.visible).sort((a, b) => (a.area ?? 0) - (b.area ?? 0) || (a.lastUse ?? 0) - (b.lastUse ?? 0));
      for (const x of cands) { if (used <= lo) break; evict.push(x.id); used -= x.mb; evictedAt.set(x.id, now); S.evictions++; S.flips.set(x.id, (S.flips.get(x.id) ?? 0) + 1); }
    }
    const want = items.filter((x) => !x.resident && !evict.includes(x.id)).sort((a, b) => (b.visible ? 1 : 0) - (a.visible ? 1 : 0) || (b.area ?? 0) - (a.area ?? 0));
    for (const x of want) {
      const recent = now - (evictedAt.get(x.id) ?? -1e15) < holdMs;
      if (recent && (over || used > lo) && !x.visible) { S.held++; continue; }   /* evicted a moment ago and the page has not come back down: it stays out */
      if (used + x.mb > hi && !(x.visible && used + x.mb <= limitMB)) { S.held++; continue; }   /* only what fits under the high mark; a visible item may use the room up to the limit itself */
      admit.push(x.id); used += x.mb; S.admits++;
    }
    return { evict, admit, over, usedAfterMB: used };
  }
  return { plan, state: () => ({ evictions: S.evictions, admits: S.admits, held: S.held, flips: new Map(S.flips) }) };
}
