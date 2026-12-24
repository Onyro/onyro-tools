// device-budget.js. Two things a page needs to stay inside a small card: 1. THE MEMORY READOUT: every device on the page counts the bytes of the buffers and textures it holds (made minus destroyed, minus the ones the garbage collector took), cheap: one add per creation. installGpuMem() before the renderer asks for its device; gpuMem() -> { mb, buffers, textures, bufMB, texMB, peakMB }. 2. THE SMALL-CARD TIER: the adapter's limits and name decide whether the heavy defaults come down (the carpet cap, the sun's shadow map, bake sizes). Auto by default; the Switches row "Small card tier" (web/app/switches.js) turns it off (?smallcard=0), ?smallcard=1 forces it on. pickTier is pure. const B = await readDeviceBudget({ adapter, query: location.search }) -> globalThis.__deviceBudget = { small, why, maxBufferMB, carpetCapM, shadowSize, bakeScale,... } The engines read globalThis.__deviceBudget at build time (carpet-budget.js, build-recipes.js shadows); nothing reads it per frame.
import { TIERS, TIER_ORDER, UNIFIED_BIG } from './tier-table.js';
export { TIER_ORDER };
export const BUDGET = {
  smallBelowMB: 4096,                                   /* a card whose biggest buffer is under 4 GB is a small card ... */
  bigCards: /nvidia|geforce|rtx|quadro/i,               /* ... unless it is a desktop NVIDIA card: Chrome on Windows caps every adapter at 2 GB a buffer (the 3090 reports 2 GB too), so the limit alone cannot tell */
  smallCards: /rdna-?1|gcn|radeon pro 5[0-9]{3}m|intel|apple|gen-?\d+|iris|uhd/i,   /* named small even when the limit says more: */
  /*
 * THE TIERS' BUDGETS are tier-table.js, the one table: small / medium / large, from the adapter (below), then a notch
 * down or up only when ?tierpace=1. The card's tier is a device fact, read once and stored.
 */
  tiers: TIERS,
  /*
 * frameM the tier's one frame budget;
 * residentMB the graphics memory a settled page should hold (the loops report against it; small 1.5 GB). THE CARD'S MEMORY is read, not guessed: WebGPU tells no card memory, so cardMB()
 * reads it from the card's name where the name says it, else from the biggest buffer it allows; the page may hold memShare of it (memMB, the memory guard's total), never above the tier's
 */
  memShare: 0.75,   /* the hard ceiling (the guard refuses loads past it; device lost lies beyond): a quarter of the card left to Chrome, the compositor and the OS; the settled target is residentMB */
  largeCards: /ampere|ada|lovelace|blackwell|rdna-?[34]/i,   /* a recent desktop card by its architecture; another NVIDIA card with no architecture named stays large (as before) */
  mediumCards: /turing|pascal|maxwell|rdna-?2|apple-m[1-9]?.*(pro|max|ultra)/i,
  /* Apple silicon is a medium card, not a small one. ?tierpace=1 still steps it down by frame time */
  appleCards: /apple|metal/i,
  bigBufferMB: 4096,   /* a biggest buffer of 4 GB or more is never a small card */
};
/* THE TIER BY HAND: Quality > This computer. 'auto' | 'small' (Light) | 'medium' (Standard) | 'large' (High); stored per device in localStorage; ?tier=small|medium|large overrides for the page */
export const TIER_KEY = 'gl.tierSetting.v1';
export const TIER_CHOICES = [['auto', 'Auto'], ['small', 'Light'], ['medium', 'Standard'], ['large', 'High']];
export const TIER_NAMES = { small: 'Light', medium: 'Standard', large: 'High' };
const asTier = (v) => (v === 'small' || v === 'medium' || v === 'large' ? v : 'auto');
/** the hand-set tier: ?tier= on the page, else the stored choice; 'auto' when none */
export function tierSetting(query = typeof location !== 'undefined' ? location.search : '', store = null) {
  const q = asTier(new URLSearchParams(query).get('tier')); if (q !== 'auto') return q;
  try { return asTier((store ?? globalThis.localStorage)?.getItem(TIER_KEY)); } catch { return 'auto'; }
}
/** stores the choice for this device (Auto clears it); it applies when the page reloads, since budgets are read as things are built */
export function setTierSetting(v, store = null) { try { const st = store ?? globalThis.localStorage, t = asTier(v); if (t === 'auto') st.removeItem(TIER_KEY); else st.setItem(TIER_KEY, t); return t; } catch { return null; } }
const getStore = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** the setting: 'auto' (default), 'on' (?smallcard=1) or 'off' (?smallcard=0, the Switches row) */
export function smallCardSetting(query = typeof location !== 'undefined' ? location.search : '') {
  const v = new URLSearchParams(query).get('smallcard'); return v === '0' || v === 'off' ? 'off' : v === '1' || v === 'on' ? 'on' : 'auto';
}

/** software drawing (SwiftShader, WARP, llvmpipe) or the adapter's own fallback flag: never stored as the card's fact */
export const isSoftware = (info = {}) => info.isFallbackAdapter === true || /swiftshader|llvmpipe|lavapipe|microsoft basic|\bwarp\b|software/i.test([info.vendor, info.architecture, info.description, info.device].filter(Boolean).join(' '));
/** limits only a desktop card reports together (the 3090 on Chrome Windows: 16384 textures, 1024 invocations, 32 KB workgroup memory, a 2 GB storage binding); read only when the card tells no name */
export const bigLimits = (l = {}) => (l.maxTextureDimension2D ?? 0) >= 16384 && (l.maxComputeInvocationsPerWorkgroup ?? 0) >= 1024 && (l.maxComputeWorkgroupStorageSize ?? 0) >= 32768 && (l.maxStorageBufferBindingSize ?? 0) >= 2147483644 && (l.maxBufferSize ?? 0) >= 2147483644;
/** pure: the tier from the adapter's limits and info. limits: { maxBufferSize, maxStorageBufferBindingSize }, info: { vendor, architecture, description } */
export function pickTier({ limits = {}, info = {}, query = '', deviceMemoryGB = undefined, tierSet = undefined, cores = undefined } = {}) {
  const setting = smallCardSetting(query), maxBufferMB = Math.round((limits.maxBufferSize ?? 0) / 1048576), maxStorageMB = Math.round((limits.maxStorageBufferBindingSize ?? 0) / 1048576);
  const name = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ');
  let auto = false, why = BUDGET.bigCards.test(name) ? 'an NVIDIA card' + (info.architecture ? ' (' + info.architecture + ')' : '') : BUDGET.largeCards.test(name) ? 'a recent desktop card (' + (info.architecture || name) + ')' : BUDGET.mediumCards.test(name) ? 'a mid card (' + (info.architecture || name) + ')' : name ? 'a card named ' + name : 'a card that tells no name';
  const apple = BUDGET.appleCards.test(name) && !/intel|amd|radeon|rdna/i.test(name), bigBuffer = maxBufferMB >= BUDGET.bigBufferMB;
  /*
 * software drawing (Chrome started before the graphics driver, or lost it) is never a card's fact; an unnamed card with a desktop card's
 * limits is a desktop card; no adapter at all says so instead of "a big card"
 */
  const soft = isSoftware(info), desk = !name && bigLimits(limits), none = !(limits.maxBufferSize > 0) && !name;
  if (soft) { auto = true; why = 'software drawing: Chrome found no graphics card (restart Chrome)'; }
  else if (none) { why = 'no graphics card answered (Standard until one does)'; }
  else if (desk) { why = 'an unnamed card with a desktop card\'s limits'; }
  else if (apple) { why = 'Apple silicon (' + (info.architecture || info.vendor || 'apple') + ')'; }
  else if (bigBuffer && !/rdna-?1|gcn|intel|iris|uhd/i.test(name)) { why = 'its biggest buffer is ' + maxBufferMB + ' MB'; }
  else if (BUDGET.smallCards.test(name)) { auto = true; why = 'a laptop or integrated card (' + (info.architecture || info.vendor || 'named') + ')'; }
  else if (maxBufferMB > 0 && maxBufferMB < BUDGET.smallBelowMB && !BUDGET.bigCards.test(name)) { auto = true; why = 'its biggest buffer is ' + maxBufferMB + ' MB'; }
  const small = setting === 'on' ? true : setting === 'off' ? false : auto;
  if (setting !== 'auto') why = 'set ' + setting + ' (auto would be ' + (auto ? 'on' : 'off') + ')';
  /* the tier: small as above; otherwise medium for an older or mid card (or an unnamed one that is not NVIDIA), large for a recent desktop card or any NVIDIA */
  /*
 * Apple silicon with a big unified memory (a Pro, Max or Ultra read as UNIFIED_BIG.fromMB or more:
 * a plain M chip (8 to 16 GB) stays Standard. Chrome hides the memory (deviceMemory caps at 8, the biggest buffer reads
 * 2 to 4 GB), so the core count or the chip's name reads it (cardMB).
 */
  const card = setting === 'on' ? { mb: 4096, from: 'pretend small card (the RDNA-1 laptop parts, 4 GB)' } : cardMB({ limits, info, deviceMemoryGB: deviceMemoryGB !== undefined ? deviceMemoryGB : globalThis.navigator?.deviceMemory ?? null, cores: cores !== undefined ? cores : globalThis.navigator?.hardwareConcurrency ?? null });
  const appleBig = apple && !soft && card.unified === true && card.mb >= UNIFIED_BIG.fromMB; if (appleBig && setting === 'auto') why = 'Apple silicon, ' + Math.round(card.mb / 1024) + ' GB for the GPU (' + card.from + ')';
  const autoTier = auto ? 'small' : desk ? 'large' : apple ? (appleBig ? 'large' : 'medium') : BUDGET.mediumCards.test(name) ? 'medium' : BUDGET.largeCards.test(name) || BUDGET.bigCards.test(name) ? 'large' : 'medium';
  const hand = asTier(tierSet !== undefined ? tierSet : tierSetting(query));
  let tier = small ? 'small' : autoTier === 'small' ? 'large' : autoTier;
  if (setting === 'auto' && hand !== 'auto') { tier = hand; why = 'set by hand: ' + TIER_NAMES[hand] + ' (auto would be ' + (auto ? 'small' : autoTier) + ')'; }
  const isSmall = tier === 'small';
  /* the memory: read from the card (cardMB); */
  const T = BUDGET.tiers[tier];
  /* read from the card; the tier's figure only when the card tells nothing */
  const memMB = card.mb ? Math.round(card.mb * BUDGET.memShare) : T.memMB, residentMB = card.mb ? Math.min(T.residentMB, Math.round(card.mb * 0.375)) : T.residentMB;
  /*
 * on unified memory (Apple silicon) the woods, the settled target and the
 * ceiling follow the memory read, never below the tier's table: the woods at 15 % of the card (at most 25 %), the settled target at 30 % (at most 37.5 %). A discrete or small card keeps its table.
 */
  /*
 * a big unified memory (UNIFIED_BIG.fromMB or more read) on Standard or High aims at UNIFIED_BIG.targetMB (residentMB) and never passes
 * UNIFIED_BIG.lineMB (memMB: the mem guard's line and room()), the woods UNIFIED_BIG.wholeMB inside it (tier-table.js). Light (small) keeps the small table and the S3 1.5 GB target, hand-set or not
 */
  const bigMem = card.unified === true && setting !== 'on' && card.mb >= UNIFIED_BIG.fromMB, scaled = !!card.mb && card.unified === true && setting !== 'on' && !isSmall, big = scaled && bigMem;   /* the 12 GB line holds on Light too */
  const wholeMB = big ? UNIFIED_BIG.wholeMB : scaled ? Math.min(Math.round(card.mb * 0.25), Math.max(T.wholeMB, Math.round(card.mb * 0.15))) : T.wholeMB;
  const residentOut = big ? UNIFIED_BIG.targetMB : scaled ? Math.min(Math.round(card.mb * 0.375), Math.max(T.residentMB, Math.round(card.mb * 0.3))) : residentMB;
  return { small: isSmall, hand, auto, setting, why, maxBufferMB, maxStorageMB, name, tier, autoTier, ...T, wholeMB, memMB: bigMem ? UNIFIED_BIG.lineMB : memMB, residentMB: residentOut, cardMB: card.mb, cardFrom: card.from, scaledToMemory: scaled, unifiedBig: big };
}
/** pure: the card's memory in MB from its name and limits, and how it was read: { mb, from } (mb null: unknown, the tier's figures stand) */
export function cardMB({ limits = {}, info = {}, deviceMemoryGB = null, cores = null } = {}) {
  const name = [info.vendor, info.architecture, info.description, info.device].filter(Boolean).join(' ').toLowerCase();
  const NAMED = [[/radeon pro 5300m|rx 5300m/, 4096], [/radeon pro 5500m|rx 5500m/, 4096], [/radeon pro 5600m/, 8192], [/radeon pro (5[0-9]{2}x?|vega)\b/, 4096], [/rtx 3090|rtx 4090/, 24576], [/rtx 4080|rtx 3080 ti/, 12288], [/rtx 3080/, 10240], [/rtx (30|40)[67]0/, 8192]];
  for (const [re, mb] of NAMED) if (re.test(name)) return { mb, from: 'its name' };
  /* integrated chips share the system's memory (navigator.deviceMemory, GB, the browser caps it at 8): a third of it */
  /* Apple silicon: one memory for both, the GPU may use about two thirds of it (Metal's recommended working set): */
  /*
 * the browser hides the real memory, so a Pro, Max or Ultra chip is read from its core count: 10 or more cores
 * are at least 32 GB, 20 or more (Ultra) at least 64 GB; the working set is three quarters of it (24 GB at 10 cores, 48 GB at 20: low and safe). Over plain http deviceMemory is hidden: the biggest buffer (about half the memory) stands
 */
  /* a chip that names itself is read from its name too: a Pro or Max 32 GB or more, an Ultra 64 GB or more */
  const named = /apple/.test(name) ? (/\bultra\b/.test(name) ? 49152 : /\b(pro|max)\b/.test(name) ? 24576 : 0) : 0;
  if (/apple/.test(name) && (deviceMemoryGB > 0 || limits.maxBufferSize > 0 || cores >= 10 || named > 0)) {
    const a = deviceMemoryGB > 0 ? Math.round(deviceMemoryGB * 1024 * 0.66) : 0, b = Math.round(((limits.maxBufferSize ?? 0) / 1048576) * 1.33), c = cores >= 20 ? 49152 : cores >= 10 ? 24576 : 0, m = Math.max(a, b, c, named);
    return { mb: m, unified: true, from: m === named && named > 0 && named > c ? 'Apple, its name says a Pro, Max or Ultra' : m === c && c > 0 ? 'Apple, ' + cores + ' cores (a Pro, Max or Ultra: 32 GB or more)' : m === b ? 'Apple, from its biggest buffer' : 'Apple shared memory (' + deviceMemoryGB + ' GB)' };
  }
  if (/intel|uhd|iris|gen-?\d+/.test(name) && deviceMemoryGB > 0) return { mb: Math.round((deviceMemoryGB * 1024) / 3), from: 'shared system memory' };
  if (/rdna-?1/.test(name)) return { mb: 4096, from: 'the RDNA-1 laptop parts (4 GB at the least)' };
  const mx = (limits.maxBufferSize ?? 0) / 1048576; if (mx > 2100) return { mb: Math.round(mx * 4), from: 'its biggest buffer x 4' };
  return { mb: null, from: 'unknown' };
}

/*
 * S12: THE DEVICE FACT, read ONCE from the adapter and stored (localStorage gl.deviceFact.v1), the same on every page.
 * What is stored is what the adapter said (its name, its two limits, the browser's deviceMemory, which some pages hide over plain http), so every later page runs the pure pickTier on the same facts and gets the
 * same tier and card memory; a page that cannot ask for an adapter (a playground, a worker) still has it. A different adapter (another card, a new driver) changes the key's fingerprint and is read afresh. The
 * ?smallcard switch still overrides the tier on that page, never the stored facts.
 */
export const FACT_KEY = 'gl.deviceFact.v1';
const LIMITS = ['maxBufferSize', 'maxStorageBufferBindingSize', 'maxTextureDimension2D', 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupStorageSize'];
export const factOf = (a, deviceMemoryGB) => { const i = a?.info ?? {}, l = a?.limits ?? {}; return { info: { vendor: i.vendor ?? '', architecture: i.architecture ?? '', description: i.description ?? '', device: i.device ?? '', isFallbackAdapter: !!(i.isFallbackAdapter ?? a?.isFallbackAdapter) }, limits: Object.fromEntries(LIMITS.map((k) => [k, l[k] ?? 0])), deviceMemoryGB: deviceMemoryGB ?? null, cores: globalThis.navigator?.hardwareConcurrency ?? null }; };
export const factPrint = (f) => [f.info.vendor, f.info.architecture, f.info.description, f.info.device, f.info.isFallbackAdapter ? 'soft' : '', ...LIMITS.map((k) => f.limits[k] ?? 0)].join('|');
/** the stored facts, or null */
export function readDeviceFact(store = getStore()) { try { const j = JSON.parse(store?.getItem(FACT_KEY) ?? 'null'); return j?.info && j?.limits ? j : null; } catch { return null; } }
/** reads the adapter once (or asks for one) and publishes the tier on globalThis.__deviceBudget; later pages reuse the stored facts; never throws. store: a localStorage-like { getItem, setItem } (tests pass one) */
export async function readDeviceBudget({ adapter = null, query = typeof location !== 'undefined' ? location.search : '', store = getStore() } = {}) {
  let B;
  try {
    /*
 * a page that can ask for an adapter always asks (a few ms), so a fact stored at a bad moment (software drawing before the driver
 * was up, a card that told no name) is checked against what the card says now and replaced; software drawing is used for this page only, never stored over a real card
 */
    let a = adapter; const saved0 = readDeviceFact(store), saved = saved0 && !isSoftware(saved0.info) ? saved0 : null;
    if (!a) { try { a = (await globalThis.navigator?.gpu?.requestAdapter?.()) ?? null; } catch { a = null; } }
    let fact = saved;
    if (a) { const now = factOf(a, globalThis.navigator?.deviceMemory); if (isSoftware(now.info)) fact = { ...now, at: Date.now() }; else if (!saved || factPrint(saved) !== factPrint(now)) { fact = { ...now, at: Date.now() }; try { store?.setItem(FACT_KEY, JSON.stringify(fact)); } catch { /* storage blocked: read again next page */ } } }
    B = fact ? pickTier({ limits: fact.limits, info: fact.info, query, deviceMemoryGB: fact.deviceMemoryGB, cores: fact.cores ?? undefined }) : pickTier({ query });
  } catch { B = pickTier({ query }); }
  B = stallStart(B); globalThis.__deviceBudget = B; return B;
}

/** the tier one notch down (-1) or up (+1), never above where the card started (B.startTier); publishes the new budgets on globalThis.__deviceBudget and returns them, or null at the end */
export function stepTier(B, d) {
  const start = B.startTier ?? B.tier, i = TIER_ORDER.indexOf(B.tier) + d, top = TIER_ORDER.indexOf(start); if (i < 0 || i > top || i === TIER_ORDER.indexOf(B.tier)) return null;
  const t = TIER_ORDER[i], N = { ...B, ...BUDGET.tiers[t], memMB: B.memMB ?? BUDGET.tiers[start].memMB, wholeMB: B.scaledToMemory ? B.wholeMB : BUDGET.tiers[t].wholeMB, residentMB: B.scaledToMemory ? B.residentMB : BUDGET.tiers[t].residentMB, tier: t, startTier: start, small: t === 'small', steps: (B.steps ?? 0) + 1 };   /* the card's memory does not change with the frame time: memMB stays the starting tier's */
  globalThis.__deviceBudget = N; return N;
}
/** what a new tier changes at once: the LOD services' triangle budget and the carpets' cap (both read live); apply(B) for the host's own (the stall guard and the tier pace share it) */
/* the tier one notch above B's ('small' -> 'medium' -> 'large'), or null at High: the way past a cap the tier set (cap-notice.js offers it in one click) */
export const nextTier = (B) => { const i = TIER_ORDER.indexOf(B?.tier); return i >= 0 && i < TIER_ORDER.length - 1 ? TIER_ORDER[i + 1] : null; };
/** sets Quality > This computer to `to` for this device and publishes its budgets at once (carpet cap and LOD budgets live; what is built next reads the rest); returns the new budget.
 *  it reads the stored adapter facts (store: tests pass one); the page's ?tier= still wins over the stored choice, as everywhere */
export function raiseTier(to, { g = globalThis, store = null, query = g.location?.search ?? '' } = {}) {
  const t = setTierSetting(to, store); if (!t || t === 'auto') return null; const f = readDeviceFact(store ?? getStore());
  const B = f ? pickTier({ limits: f.limits, info: f.info, query, deviceMemoryGB: f.deviceMemoryGB, cores: f.cores ?? undefined, tierSet: t }) : pickTier({ query, tierSet: t });
  g.__deviceBudget = B; applyTierLive(B, g); try { g.dispatchEvent?.(new CustomEvent('lens:tier', { detail: { tier: B.tier, hand: B.hand } })); } catch { /* no events */ } return B;
}
export function applyTierLive(B, g = globalThis, apply = null) { try { for (const L of g.__lodServices ?? []) if (L.__tierBudget !== false) L.setBudget?.({ triangles: B.tris }); } catch { /* none */ } try { g.__carpetBudget?.set?.({ cap: B.carpetCapM * 1e6 }); } catch { /* none */ } try { apply?.(B); } catch { /* none */ } }
/* sdk/src/speed/gpu-stall-guard.js writes the note (STALL_KEY) when it steps down or the device is lost; a hand-set tier always wins. */
export const STALL_KEY = 'gl.gpuStall.v1';
/*
 * the step is never permanent for a tab.
 * restart, so a note older than STALL_KEEP_MS is dropped; and a note is used for ONE load only: the load after it opens at the card's own tier again unless that load
 * stalled or lost its device too (the guard writes a fresh note). Quality > This computer shows the step and its reason with Back to High (web/build-draw-set.js, stallClear)
 */
export const STALL_KEEP_MS = 30 * 60 * 1000;
/** drops the stall note (Back to High) */
export function stallClear(store = null) { try { (store ?? globalThis.sessionStorage)?.removeItem(STALL_KEY); return true; } catch { return false; } }
export function stallStart(B, store = null) { try { const st = store ?? globalThis.sessionStorage, j = JSON.parse(st?.getItem(STALL_KEY) ?? 'null'); if (!j || !B || B.hand !== 'auto' || B.setting !== 'auto' || B.tier !== 'large') return B; if (j.used || Date.now() - (+j.at || 0) > STALL_KEEP_MS) { st.removeItem?.(STALL_KEY); return B; } try { st.setItem(STALL_KEY, JSON.stringify({ ...j, used: true })); } catch { /* storage blocked */ } const N = stepTier(B, -1); if (N) { N.why = 'one notch down after a GPU stall in this tab (' + (j.why ?? 'stall') + ')'; N.stallStart = j; } return N ?? B; } catch { return B; } }
/*
 * THE TIER PACE: once the scene has settled, the frame time is measured in windows of PACE.windowS; PACE.slowN slow windows in a row (median frame over the target by PACE.slow)
 * step the budgets one tier down, PACE.fastN quick windows (under PACE.fast of the target) step them back up, never above the card's own tier. What changes at once: the LOD service's triangle
 * budget and the carpets' cap (both read live); the rest (grass ring, whole woods, variants) apply as things are made next. window.__tierPace = { state, history }. ?tierpace=0 off
 */
export const PACE = { windowS: 4, slow: 1.3, fast: 0.6, slowN: 2, fastN: 4, targetFps: 30 };
export function startTierPace({ g = globalThis, apply = null } = {}) {
  /*
 * OFF unless ?tierpace=1. A tier is a fact of the card, not a guess from the frame time (a 3090 under a load spike stepped to small and refused every whole
 * wood); the one frame budget (frame-budget.js) holds the frame by its triangles instead
 */
  if (g.__tierPace || !/[?&]tierpace=1(&|$)/.test(g.location?.search ?? '') || typeof g.requestAnimationFrame !== 'function') return g.__tierPace ?? null;
  const st = { history: [], slow: 0, fast: 0, med: null }, d = []; let last = 0, t0 = 0;
  const live = (B) => applyTierLive(B, g, apply);
  const tick = (t) => {
    g.requestAnimationFrame(tick); if (g.__settled !== true || (g.__compileLock?.active ?? 0) > 0 || !!g.__loadBackground ||   /* background warms keep a page settled now; their slow frames never step the tier */   /* 'cap' (the settle gave up while still loading) is not settled: a 3090 stepped to the small tier mid-load */ (g.document && g.document.hidden)) { last = 0; d.length = 0; return; }
    if (last) d.push(t - last); last = t; if (!t0) t0 = t; if (t - t0 < PACE.windowS * 1000 || d.length < 8) return; t0 = t;
    const s = d.splice(0).sort((a, b) => a - b), med = s[s.length >> 1], want = 1000 / (g.__quality?.fps ?? PACE.targetFps); st.med = Math.round(med * 10) / 10;
    if (med > want * PACE.slow) { st.slow++; st.fast = 0; } else if (med < want * PACE.fast) { st.fast++; st.slow = 0; } else { st.slow = 0; st.fast = 0; }
    const B = g.__deviceBudget; if (!B || B.hand !== 'auto') return; let N = null;   /* a hand-set tier is never paced */
    if (st.slow >= PACE.slowN) { N = stepTier(B, -1); st.slow = 0; } else if (st.fast >= PACE.fastN) { N = stepTier(B, +1); st.fast = 0; }
    if (N) { st.history.push({ at: Math.round(t / 100) / 10, to: N.tier, medMs: st.med }); live(N); }
  };
  g.requestAnimationFrame(tick); g.__tierPace = { state: st, cfg: PACE }; return g.__tierPace;
}

// ------------------------------------------------------------------------------------------------ the memory readout
const BPP = { r8unorm: 1, r8snorm: 1, r8uint: 1, r8sint: 1, rg8unorm: 2, r16float: 2, r16uint: 2, r16sint: 2, depth16unorm: 2, r32float: 4, r32uint: 4, r32sint: 4, rg16float: 4, rgba8unorm: 4,
  'rgba8unorm-srgb': 4, bgra8unorm: 4, 'bgra8unorm-srgb': 4, rgb10a2unorm: 4, rg11b10ufloat: 4, depth24plus: 4, 'depth24plus-stencil8': 4, depth32float: 4, rg32float: 8, rgba16float: 8, rgba16uint: 8, rgba32float: 16, rgba32uint: 16 };
/** a texture's bytes, about: width x height x layers x bytes per texel, a third more with mips, times the samples */
export function textureBytes(d) {
  const z = d?.size ?? {}, sz = Array.isArray(z) ? z : [z.width, z.height ?? 1, z.depthOrArrayLayers ?? 1];
  return Math.round((sz[0] ?? 1) * (sz[1] ?? 1) * (sz[2] ?? 1) * (BPP[d?.format] ?? 4) * ((d?.mipLevelCount ?? 1) > 1 ? 1.34 : 1) * (d?.sampleCount || 1));
}
const M = { on: false, bytes: 0, buf: 0, tex: 0, nBuf: 0, nTex: 0, peak: 0 };
/*
 * WHO MADE THEM. With ?gpuwatch=1 or ?gpuwho=1 every buffer and texture is counted under its label, or, unlabelled, under
 * the first caller outside three and this file (one stack read a creation: a debug cost, never on by default); gpuWho(n) lists the top n by MB, live (a destroy or a collected object takes it back)
 */
const WHOK = Symbol('gpuWho'), WHO = { on: false, by: new Map() };
try { WHO.on = typeof location !== 'undefined' && /[?&]gpu(watch|who)=1(&|$)/.test(location.search ?? ''); } catch { /* no address */ }
export function whoOf(kind, desc, stack = null) {
  const lab = desc?.label; if (lab && !/^(storage|uniform|vertex|index|indirect|buffer|texture)?$/i.test(String(lab).trim())) return kind + ' ' + String(lab).replace(/\d+/g, '#').slice(0, 60);
  const s = String(stack ?? new Error().stack ?? '').split('\n').map((l) => l.trim()).filter((l) => l.startsWith('at ') && !/device-budget|node_modules\/three|three\.webgpu|three\.module|<anonymous>/.test(l));
  const m = s[0] ? /([\w.-]+\.m?js):(\d+)/.exec(s[0]) : null; const u = desc?.usage != null ? ' u' + (+desc.usage).toString(16) : '';   /* three makes most storage at the first draw (the caller is then the render loop): the usage (storage, vertex, index, uniform) says what kind */
  return kind + ' ' + (m ? m[1] + ':' + m[2] : 'unknown') + u;
}
/** the top n creators of what the card holds now, by MB: [{ who, n, mb }] (empty unless ?gpuwatch=1 or ?gpuwho=1) */
export const gpuWho = (n = 12) => [...WHO.by.entries()].map(([who, w]) => ({ who, n: w.n, mb: Math.round(w.bytes / 104857.6) / 10 })).sort((a, b) => b.mb - a.mb || b.n - a.n).slice(0, n);
export const _who = WHO;
const SIZE = Symbol('gpuMemBytes');
/*
 * LEAVING A PAGE FREES ITS CARD AT ONCE. the old page's device and everything on it (pool, carpets, land, post targets) lived on until
 * Chrome tore the old document down or the back-forward cache let it go, while the next scene was already filling the same card. Every device the page made is destroyed on pagehide
 * (one call frees every buffer and texture, whatever the part that made it: the registry is the device), so the next page starts from the baseline. A page restored from the back-forward
 * cache after that reloads. A page that saves on pagehide sets globalThis.__leaveOwned and calls releaseDevices() itself after its own pagehide work (web/build.js). ?leavefree=0 the old way.
 */
const DEVS = new Set(), LEAVE = { left: null, n: 0, on: true, watched: false };
export const LEAVE_KEY = 'gl.leave.v1';
/*
 * fix-devlost-3: THE LEAVE IS RECORDED. What the page held when it left (tracked MB, buffers, textures, live bind groups
 * from the census) and how many devices it destroyed go to sessionStorage; the next load of the tab reads it once (window.__lastLeave, and its age), so a reload that runs out can be read against what the
 * page before it still held and whether it let it go.
 */
export function leaveRecord(why, n, g = globalThis) { const L = { why, devices: n, mb: Math.round(M.bytes / 1048576), peakMB: Math.round(M.peak / 1048576), buffers: M.nBuf, textures: M.nTex, liveBindGroups: g.__gpuLive?.()?.live?.bindGroup ?? null, at: Date.now(), pageS: Math.round((g.performance?.now?.() ?? 0) / 1000) }; try { g.sessionStorage?.setItem(LEAVE_KEY, JSON.stringify(L)); } catch { /* no storage */ } return L; }
export function readLastLeave(g = globalThis) { try { const j = JSON.parse(g.sessionStorage?.getItem(LEAVE_KEY) ?? 'null'); g.sessionStorage?.removeItem(LEAVE_KEY); if (j) j.ageMs = Date.now() - (+j.at || 0); g.__lastLeave = j; return j; } catch { return null; } }
export function releaseDevices(why = 'pagehide') { if (LEAVE.left || !LEAVE.on) return 0; LEAVE.left = why; let n = 0; for (const d of DEVS) { try { d.destroy(); n++; } catch { /* gone already */ } } DEVS.clear(); LEAVE.n = n; leaveRecord(why, n); return n; }
export const leaveState = () => ({ ...LEAVE, devices: DEVS.size });
function watchLeave(g = globalThis) {
  if (LEAVE.watched || typeof g.addEventListener !== 'function') return; LEAVE.watched = true;
  try { LEAVE.on = new URLSearchParams(g.location?.search ?? '').get('leavefree') !== '0'; } catch { /* no address */ }
  g.__releaseDevices = releaseDevices; readLastLeave(g);   /* fix-devlost-3: what the page before this one held when it left */
  g.addEventListener('pagehide', () => { if (!g.__leaveOwned) releaseDevices('pagehide'); });
  g.addEventListener('pageshow', (e) => { if (e?.persisted && LEAVE.left) { try { g.location.reload(); } catch { /* none */ } } });
}
export function trackDevice(d, g = globalThis) { if (!d) return d; watchLeave(g); DEVS.add(d); try { d.lost?.then?.(() => DEVS.delete(d)); } catch { /* no lost promise */ } return d; }
/** wraps GPUAdapter.prototype.requestDevice once, so every device the page makes later is counted (call it before new WebGPURenderer) */
export function installGpuMem() {
  if (M.on || typeof GPUAdapter === 'undefined' || typeof GPUBuffer === 'undefined') return M; M.on = true; globalThis.__gpuMem = gpuMem; globalThis.__gpuWho = gpuWho;
  const reg = typeof FinalizationRegistry !== 'undefined' ? new FinalizationRegistry(([kind, b, key]) => take(kind, b, key)) : null;
  const take = (kind, b, key = null) => { M.bytes -= b; if (kind === 'buf') { M.buf -= b; M.nBuf--; } else { M.tex -= b; M.nTex--; } if (key != null) { const w = WHO.by.get(key); if (w) { w.n--; w.bytes -= b; if (w.n <= 0) WHO.by.delete(key); } } };
  const add = (o, kind, b, desc) => { o[SIZE] = b; M.bytes += b; if (kind === 'buf') { M.buf += b; M.nBuf++; } else { M.tex += b; M.nTex++; } if (M.bytes > M.peak) M.peak = M.bytes; const key = WHO.on ? whoOf(kind, desc) : null; if (key != null) { o[WHOK] = key; const w = WHO.by.get(key) ?? WHO.by.set(key, { n: 0, bytes: 0 }).get(key); w.n++; w.bytes += b; } reg?.register(o, [kind, b, key], o); };
  const rd = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...a) {
    const d = await rd.apply(this, a); trackDevice(d); const cb = d.createBuffer, ct = d.createTexture;
    d.createBuffer = function (desc) { const b = cb.call(this, desc); add(b, 'buf', desc?.size ?? 0, desc); return b; };
    d.createTexture = function (desc) { const t = ct.call(this, desc); add(t, 'tex', textureBytes(desc), desc); return t; };
    /*
 * THE CARD'S HEALTH, counted from its first error. Out-of-memory
 * errors (a buffer or texture the card could not hold: whatever drew from it reads garbage, the hex cells) and validation errors are tallied with the memory held at the first one, and a lost
 * device is kept with its reason; globalThis.__gpuHealth = { oom, validation, first, firstMB, lost, at }. The Drawing readout says it plainly (web/build-draw-set.js)
 */
    try { const G = (globalThis.__gpuHealth ??= { oom: 0, validation: 0, first: null, firstMB: null, lost: null, at: null });
      d.addEventListener('uncapturederror', (e) => { const er = e.error, oom = typeof GPUOutOfMemoryError !== 'undefined' && er instanceof GPUOutOfMemoryError; if (oom) G.oom++; else G.validation++; if (!G.first) { G.first = (oom ? 'out of memory: ' : '') + String(er?.message ?? er).slice(0, 160); G.firstMB = mb(M.bytes); G.at = Math.round(performance.now() / 1000); } });
      d.lost?.then?.((info) => { if (LEAVE.left && info?.reason === 'destroyed') return; G.lost = { reason: info?.reason ?? 'unknown', message: String(info?.message ?? '').slice(0, 160), mb: mb(M.bytes), at: Math.round(performance.now() / 1000) }; console.warn('[gpu] the device was lost', G.lost); }); } catch { /* no events */ }
    return d;
  };
  for (const [C, kind] of [[GPUBuffer, 'buf'], [GPUTexture, 'tex']]) {
    const o = C.prototype.destroy;
    C.prototype.destroy = function () { const b = this[SIZE]; if (b != null) { this[SIZE] = null; take(kind, b, this[WHOK] ?? null); reg?.unregister(this); } return o.call(this); };
  }
  return M;
}
const mb = (b) => Math.round(b / 104857.6) / 10;
/** what the page holds now: { on, mb, bufMB, texMB, buffers, textures, peakMB } */
export const gpuMem = () => ({ on: M.on, mb: mb(M.bytes), bufMB: mb(M.buf), texMB: mb(M.tex), buffers: M.nBuf, textures: M.nTex, peakMB: mb(M.peak) });
