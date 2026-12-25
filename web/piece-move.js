// piece-move.js: the few moves the stage asks for its letters (to, fromTo, killTweensOf over a list), so a downloaded page carries no animation library
const going = new Map(), EASE = { 'expo.out': (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)), 'power2.in': (t) => t * t * t };
function run(list, from, o) {
  going.get(list)?.(); let on = true; going.set(list, () => { on = false; }); const { duration = 0.5, ease, stagger = 0, delay = 0, onUpdate, ...to } = o, keys = Object.keys(to), F = EASE[ease] ?? ((t) => t), t0 = performance.now(), start = list.map((q) => Object.fromEntries(keys.map((k) => [k, from?.[k] ?? q[k]])));
  const step = () => { if (!on) return; const t = (performance.now() - t0) / 1000 - delay; list.forEach((q, i) => { const f = F(Math.min(1, Math.max(0, (t - i * stagger) / duration))); for (const k of keys) q[k] = start[i][k] + (to[k] - start[i][k]) * f; }); onUpdate?.(); if (t < duration + stagger * list.length) requestAnimationFrame(step); }; step();
}
globalThis.gsap ??= { to: (l, o) => run(l, null, o), fromTo: (l, a, o) => run(l, a, o), killTweensOf: (l) => going.get(l)?.() };
