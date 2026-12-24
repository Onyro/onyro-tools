// em.js: electromagnetic-style procedural vector fields for Loom. Closed-form sources (monopole, dipole, line current, vortex) plus curl-noise disturbances, evaluated pointwise, so any point at any time can be sampled alone. Not a Maxwell solver. The one EM field of the reconcile plan; here only what the graph's emField op needs. spec = { base: [x, y, z], baseStrength, sources: [{ kind: 'monopole' | 'dipole' | 'line' | 'vortex', position, direction?, strength, softening?, radius?, orbit?: { radius, speed, phase? } }], turbulence?: { amount, freq, seed, drift }, disturbances?: [{ center, radius, amount, freq, seed }] } emFieldCPU(spec, p, t) -> [x, y, z]; sourcePosition(s, t); traceFieldLines(spec, seeds, o) -> polylines (RK2, for debug views and growth guides)
import { pv } from './core.js';
import { curl } from '../../attrs/noise.js';

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export function sourcePosition(s, t) {
  if (!s.orbit) return s.position;
  const a = (s.orbit.phase ?? 0) + t * s.orbit.speed;
  return [s.position[0] + Math.cos(a) * s.orbit.radius, s.position[1], s.position[2] + Math.sin(a) * s.orbit.radius];
}

export function emFieldCPU(spec, p, t) {
  const b = norm(spec.base), bs = pv(spec.baseStrength), out = [b[0] * bs, b[1] * bs, b[2] * bs];
  for (const s of spec.sources) {
    const c = sourcePosition(s, t), r = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], st = pv(s.strength), e2 = (s.softening ?? 0.25) ** 2;
    if (s.kind === 'monopole') {
      const d2 = r[0] * r[0] + r[1] * r[1] + r[2] * r[2] + e2, k = st / (d2 * Math.sqrt(d2));
      out[0] += r[0] * k; out[1] += r[1] * k; out[2] += r[2] * k;
    } else if (s.kind === 'dipole') {
      const m = norm(s.direction ?? [0, 1, 0]).map((x) => x * st), d2 = r[0] * r[0] + r[1] * r[1] + r[2] * r[2] + e2, d = Math.sqrt(d2);
      const mr = (m[0] * r[0] + m[1] * r[1] + m[2] * r[2]) / d2, k = 1 / (d2 * d);
      for (let i = 0; i < 3; i++) out[i] += (3 * mr * r[i] - m[i]) * k;
    } else {
      const a = norm(s.direction ?? [0, 1, 0]), ra = r[0] * a[0] + r[1] * a[1] + r[2] * a[2];
      const rp = [r[0] - a[0] * ra, r[1] - a[1] * ra, r[2] - a[2] * ra], d2 = rp[0] * rp[0] + rp[1] * rp[1] + rp[2] * rp[2];
      const k = s.kind === 'line' ? st / (d2 + e2) : st * Math.exp(-d2 / (s.radius ?? 1) ** 2) / Math.sqrt(d2 + e2);
      out[0] += (a[1] * rp[2] - a[2] * rp[1]) * k; out[1] += (a[2] * rp[0] - a[0] * rp[2]) * k; out[2] += (a[0] * rp[1] - a[1] * rp[0]) * k;
    }
  }
  if (spec.turbulence) {
    const tb = spec.turbulence, q = p.map((x, i) => x * tb.freq + (i === 0 ? t * tb.drift : 0)), cn = curl(q[0], q[1], q[2], tb.seed), am = pv(tb.amount);
    for (let i = 0; i < 3; i++) out[i] += cn[i] * am;
  }
  for (const d of spec.disturbances ?? []) {
    const r2 = (p[0] - d.center[0]) ** 2 + (p[1] - d.center[1]) ** 2 + (p[2] - d.center[2]) ** 2, w = Math.exp(-r2 / (d.radius * d.radius)) * pv(d.amount);
    const cn = curl(p[0] * d.freq + t * 0.05, p[1] * d.freq, p[2] * d.freq, d.seed);
    for (let i = 0; i < 3; i++) out[i] += cn[i] * w;
  }
  return out;
}

export function traceFieldLines(spec, seeds, o = {}) {
  const steps = o.steps ?? 80, h = o.step ?? 0.1, t = o.t ?? 0, B = o.bounds ?? 1e9;
  return seeds.map((s0) => {
    const line = [s0.slice()]; let p = s0.slice();
    for (let i = 0; i < steps; i++) {
      const v1 = norm(emFieldCPU(spec, p, t)), mid = p.map((x, k) => x + v1[k] * h * 0.5), v2 = norm(emFieldCPU(spec, mid, t));
      p = p.map((x, k) => x + v2[k] * h);
      if (Math.abs(p[0]) > B || Math.abs(p[1]) > B || Math.abs(p[2]) > B) break;
      line.push(p.slice());
    }
    return line;
  });
}
