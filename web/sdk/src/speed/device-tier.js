// device-tier.js. THE ONE DEVICE READ for every engine that picks its budgets by the card (the ledger's DEVICE_TIERS, the culling's caps, the LOD table, the screen cap, the checks' readouts). Here the adapter is asked once (navigator.gpu.requestAdapter, its info and limits kept on globalThis.__gpuFact; device-budget.js stores the same facts in localStorage gl.deviceFact.v1), and the class is read from the card's name first. classOf({ vendor, architecture, description, maxBufferMB, limits, override }) -> { cls: the kept fact, else the stored one, else the renderer's device) await deviceReady(renderer?) -> the same, asking the adapter once when nothing is kept The override: the Switches row "Graphics card class", for a card the name misreads.
import { readDeviceFact, factOf, isSoftware, bigLimits } from './device-budget.js';

export const DEVICE_CLASSES = { desktop: 'Desktop card', apple: 'Apple silicon', laptop: 'Laptop or integrated', other: 'Other' };
const LAPTOP = /rdna-?1|gcn|intel|iris|uhd|gen-?\d+|radeon pro 5[0-9]{3}m|\b[0-9]{4}m\b|mobile|laptop|max-q/i;
const DESKTOP = /nvidia|geforce|rtx|quadro|ampere|ada|lovelace|blackwell|turing|rdna-?[234]/i;
const asClass = (v) => (v && DEVICE_CLASSES[v] ? v : null);
/** pure: the card's class from its name, then its limits. d: { vendor, architecture, description, maxBufferMB, limits, override } */
export function classOf(d = {}) {
  const over = asClass(d.override); if (over) return { cls: over, why: 'set by hand' };
  const info = { vendor: d.vendor ?? '', architecture: d.architecture ?? '', description: d.description ?? '', isFallbackAdapter: !!d.soft }, name = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ');
  const bufMB = +d.maxBufferMB > 0 ? +d.maxBufferMB : (d.limits?.maxBufferSize ?? 0) / 1048576;
  if (isSoftware(info)) return { cls: 'other', why: 'software drawing' };
  if (/apple|metal/i.test(name) && !/intel|amd|radeon|rdna/i.test(name)) return { cls: 'apple', why: 'Apple silicon (' + (info.architecture || info.vendor) + ')' };
  if (LAPTOP.test(name)) return { cls: 'laptop', why: 'a laptop or integrated card (' + (info.architecture || info.vendor) + ')' };
  if (DESKTOP.test(name)) return { cls: 'desktop', why: 'a desktop card (' + [info.vendor, info.architecture].filter(Boolean).join(' ') + ')' };
  if (!name && d.limits && bigLimits(d.limits)) return { cls: 'desktop', why: 'an unnamed card with a desktop card\'s limits' };
  if (/amd|radeon/i.test(name) && bufMB >= 4000) return { cls: 'desktop', why: 'an AMD card with ' + Math.round(bufMB) + ' MB buffers' };
  return { cls: 'other', why: name ? 'a card we do not know (' + name + ')' : 'no card named' };
}
const overrideNow = () => { try { return asClass(new URLSearchParams(globalThis.location?.search ?? '').get('devicetier')); } catch { return null; } };
/** sync: the device as the engines read it; the adapter's kept or stored facts first (three r187 keeps no adapter), the renderer's device limits only when neither exists */
export function deviceNow(renderer = null) {
  const be = renderer?.backend, live = be?.adapter ? factOf(be.adapter) : null;
  let fact = live ?? globalThis.__gpuFact ?? null, from = live ? 'the renderer\'s adapter' : fact ? 'the adapter, asked once' : '';
  if (!fact) { const st = readDeviceFact(); if (st) { fact = st; from = 'the stored device fact'; } }
  const dl = be?.device?.limits ?? {}, L = fact?.limits ?? {}, i = fact?.info ?? {};
  const buf = L.maxBufferSize > 0 ? L.maxBufferSize : dl.maxBufferSize ?? 0, bind = L.maxStorageBufferBindingSize > 0 ? L.maxStorageBufferBindingSize : dl.maxStorageBufferBindingSize ?? 0;
  const d = { vendor: i.vendor ?? '', architecture: i.architecture ?? '', description: i.description ?? '', soft: !!i.isFallbackAdapter, maxBufferMB: buf / 1048576, maxBindingMB: bind / 1048576, limits: { ...dl, ...L }, override: overrideNow(), from: from || 'the renderer\'s device limits' };
  const c = classOf(d); d.cls = c.cls; d.why = c.why; globalThis.__deviceTier = { cls: d.cls, name: DEVICE_CLASSES[d.cls], why: d.why, from: d.from, hand: !!d.override }; return d;
}
let ASK = null;
/** async: asks the adapter once a page when nothing is kept, then deviceNow */
export async function deviceReady(renderer = null) {
  if (!globalThis.__gpuFact && !renderer?.backend?.adapter) { ASK ??= (async () => { try { const a = await globalThis.navigator?.gpu?.requestAdapter?.(); if (a) globalThis.__gpuFact = factOf(a, globalThis.navigator?.deviceMemory); } catch { /* no adapter: the stored fact or the device limits stand */ } })(); await ASK; }
  return deviceNow(renderer);
}
