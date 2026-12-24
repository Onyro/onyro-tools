// walk-step.js: THE WALK STEP. One press of W / S (or the up / down arrows) is one step of a fixed length, eased in and out (the speed ramps up and down, never a jump); holding the key chains steps at a steady pace and stops on a whole step when it is let go; Shift held makes the steps longer and quicker (a run). Pure: no DOM, no three.js, one per camera. const ws = createWalkStep() ws.press(+1 | -1) on a key going down (not a repeat) const d = ws.update(dt, { fwd, back, run, scale, instant }) each frame: metres to move along the view's level forward this frame (negative = back) ws.moving ws.reset() ws.spec(run, scale) -> { step, speed, accel } scale multiplies the step and the speed (the wheel's walk speed); instant (reduced motion) moves each step at once and holds a steady pace while held.
export const WALK_STEP = { walk: { step: 1.5, speed: 2, accel: 5.4 }, run: { step: 4, speed: 6, accel: 18 } };

export function createWalkStep(o = {}) {
  const P = { walk: { ...WALK_STEP.walk, ...(o.walk || {}) }, run: { ...WALK_STEP.run, ...(o.run || {}) } };
  const S = { pos: 0, vel: 0, goal: 0, anchor: 0, dir: 0, held: 0, pend: 0, len: 0 };   /* len: the step length of the key last held (Shift let go in the same frame as W keeps a run step) */
  const spec = (run, scale = 1) => { const p = run ? P.run : P.walk, k = Math.max(0.05, scale); return { step: p.step * k, speed: p.speed * k, accel: p.accel * k }; };
  /** a key went down: one more step that way (a reversal starts from where the eye is now) */
  function press(dir) { S.pend += dir > 0 ? 1 : -1; }
  function startStep(dir, sp) {
    if (S.dir !== dir || Math.abs(S.goal - S.pos) < 1e-6 && Math.abs(S.vel) < 1e-6) { S.anchor = S.dir === dir ? S.goal : S.pos; S.goal = S.anchor; S.dir = dir; }
    S.goal += dir * sp.step; S.len = sp.step;
  }
  /** round the goal up to a whole step past where the eye can stop (never brakes harder than accel) */
  function roundGoal(sp) { if (!S.dir) return; const stop = S.pos + Math.sign(S.vel) * (S.vel * S.vel) / (2 * sp.accel), need = Math.max(Math.abs(S.goal - S.anchor), (stop - S.anchor) * S.dir); const L = S.len || sp.step; S.goal = S.anchor + S.dir * Math.max(1, Math.ceil(need / L - 1e-4)) * L; }
  function update(dt, { fwd = false, back = false, run = false, scale = 1, instant = false } = {}) {
    dt = Math.min(Math.max(dt, 0), 0.1); const sp = spec(run, scale), before = S.pos;
    while (S.pend) { const d = Math.sign(S.pend); S.pend -= d; startStep(d, sp); }
    const hold = fwd === back ? 0 : fwd ? 1 : -1;
    if (hold && hold === S.dir) { const lead = (sp.speed * sp.speed) / (2 * sp.accel) + sp.speed * dt; if ((S.goal - S.pos) * S.dir < lead) S.goal = S.pos + S.dir * lead; }
    else if (hold && !S.dir) startStep(hold, sp);   /* held with no press seen (the key went down before the page had focus) */
    if (S.held && S.held !== hold) roundGoal(sp); else if (hold) S.len = sp.step;
    S.held = hold;
    if (instant) { if (hold && hold === S.dir) S.goal = S.pos + S.dir * sp.speed * dt; S.pos = S.goal; S.vel = 0; S.dir = hold === S.dir ? S.dir : 0; return S.pos - before; }
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (let i = 0; i < n; i++) {
      const rem = S.goal - S.pos, ar = Math.abs(rem), want = Math.sign(rem) * Math.min(sp.speed, Math.sqrt(2 * sp.accel * ar)), slow = Math.abs(want) < Math.abs(S.vel) || want * S.vel < 0;
      const lim = (slow && ar > 1e-6 && rem * S.vel > 0 ? Math.max(sp.accel, (S.vel * S.vel) / (2 * ar)) : sp.accel) * h;   /* braking for the goal ahead may go past accel (Shift let go mid-run), so it never overshoots */
      S.vel += Math.max(-lim, Math.min(lim, want - S.vel)); S.pos += S.vel * h;
      if (Math.abs(S.goal - S.pos) < 5e-4 && Math.abs(S.vel) < 0.05) { S.pos = S.goal; S.vel = 0; break; }
    }
    if (S.pos === S.goal && !S.vel && !hold) S.dir = 0;
    return S.pos - before;
  }
  return { press, update, spec, reset() { Object.assign(S, { pos: 0, vel: 0, goal: 0, anchor: 0, dir: 0, held: 0, pend: 0, len: 0 }); }, get moving() { return S.vel !== 0 || S.pos !== S.goal || !!S.pend; }, get state() { return { ...S }; } };
}
