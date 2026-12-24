// A small stochastic bracketed 3D L-system (the same family Houdini's own L-system SOP uses) that turns a rule set into a BRANCH GRAPH of curves: every '[' starts a child branch attached to the parent at the
// current arc length, and each branch is returned as a polyline. No geometry here: the recipe makes each branch a strand, the solver moves it, the sweep extrudes it.
//   F  forward one step     + -  yaw left / right     & ^  pitch down / up     / \  roll     [ ]  branch / return     w  a small random bend (the "noise" of a trunk)     ' shrink the step
//   Uppercase letters other than F are variables, rewritten by the preset's rules (stochastic: a rule may list weighted alternatives); ones left over after the last iteration are dropped.
import { v3, TAU } from './util.js';

export const PRESETS = {
  // the moor's trees: a long, slightly wandering, thin trunk with a small crown of fine branching twigs at the top
  stringy: { axiom: 'T', iterations: 3, angle: 30, roll: 72, decay: 0.62, jitter: 0.25, bend: 0.1, rules: { T: ['FwFwFwFwFwFC'], C: ['[&B]/[&B]/[&B]/[&B]/[&B]'], B: ['FwF[^-B][&+B]', 'FwF[&-B][^+B]'] } },
  // the bouquet: a trunk that splits into four, each of which splits into two (rolled 90 degrees apart), ending in the flowers of bouquet.js
  bouquet: { axiom: 'T', iterations: 3, angle: 27, roll: 90, decay: 0.72, jitter: 0.2, bend: 0.08, rules: { T: ['FFwFw[&B]/[&B]/[&B]/[&B]'], B: ['FwFw[&C]/[&C]'], C: ['FwF'] } },
  // branching coral: dichotomous, rolled by the golden angle at every fork
  coral: { axiom: 'A', iterations: 5, angle: 32, roll: 137.5, decay: 0.8, jitter: 0.2, bend: 0.0, rules: { A: ['F[&+A]/[&-A]'] } },
  // alien spiral: a trunk that corkscrews, throwing off arms that curl the same way
  spiral: { axiom: 'A', iterations: 5, angle: 20, roll: 120, decay: 0.7, jitter: 0.12, bend: 0.0, rules: { A: ['F+&A[/-&B]', 'F+&wA[\\-&B]'], B: ['F+&B'] } },
};

export function generate(preset, o = {}, rng) {
  const P = { ...PRESETS[preset] ?? PRESETS.stringy, ...o }, rules = P.rules;
  let s = P.axiom;
  for (let it = 0; it < P.iterations; it++) {
    let n = '';
    for (const c of s) { const r = rules[c]; n += r ? r[r.length === 1 ? 0 : Math.floor(rng() * r.length)] : c; if (n.length > 60000) break; }
    s = n;
  }
  const A = (P.angle * Math.PI) / 180, R = (P.roll * Math.PI) / 180, J = P.jitter, jit = () => 1 + (rng() * 2 - 1) * J;
  let st = { p: [0, 0, 0], H: [0, 1, 0], L: [-1, 0, 0], U: [0, 0, 1], step: 1, b: 0 };
  const branches = [{ pts: [[0, 0, 0]], parent: -1, attach: 0, level: 0, arc: 0 }], stack = [];
  const turn = (axis, a) => { const k = st[axis]; const rot = (v) => v3.rot(v, k, a); if (axis === 'U') { st.H = rot(st.H); st.L = rot(st.L); } else if (axis === 'L') { st.H = rot(st.H); st.U = rot(st.U); } else { st.L = rot(st.L); st.U = rot(st.U); } };
  for (const c of s) {
    const br = branches[st.b];
    if (c === 'F') { st.p = v3.add(st.p, v3.mul(st.H, st.step * jit())); br.arc += st.step; br.pts.push(st.p); }
    else if (c === '+') turn('U', A * jit()); else if (c === '-') turn('U', -A * jit());
    else if (c === '&') turn('L', A * jit()); else if (c === '^') turn('L', -A * jit());
    else if (c === '/') turn('H', R * jit()); else if (c === '\\') turn('H', -R * jit());
    else if (c === 'w') { turn('U', (rng() - 0.5) * 2 * P.bend); turn('L', (rng() - 0.5) * 2 * P.bend); }
    else if (c === "'") st.step *= 0.9;
    else if (c === '[') { stack.push({ ...st }); branches.push({ pts: [st.p], parent: st.b, attach: br.arc, attachIdx: br.pts.length - 1, level: br.level + 1, arc: 0 }); st = { ...st, b: branches.length - 1, step: st.step * P.decay }; }
    else if (c === ']') { st = stack.pop() ?? st; }
  }
  return branches;
}
void TAU;
