import { describe, it, expect } from 'vitest';
import { CFG, REST, computePose } from './rig.js';
import { ACTS, actJoints } from './acts.js';

const NAMES = ['wave', 'jump', 'shrug'];
const JOINTS = ['P', 'M', 'N', 'H', 'shoulderC', 'sR', 'sL', 'eR', 'hR', 'eL', 'hL', 'hipR', 'hipL', 'kR', 'kL', 'fR', 'fL'];
const GROUND = 112;
const rest = computePose(REST);
// IK rest legs differ from Leremy's FK rest legs (foot target is {+-17, ground-3}, FK rest foot lands elsewhere).
// Measured max deviation: knees 3.72, feet 3.35 (all other joints 0). Tolerances rounded up; keys/IK are approved, not retuned.
const TOL = { kR: 3.8, kL: 3.8, fR: 3.4, fL: 3.4 };
const r2 = (v) => typeof v === 'number' ? Math.round(v * 100) / 100 || 0
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r2(x)])) : v;

describe('keyed acts', () => {
  for (const n of NAMES) {
    it(`${n} starts and ends at rest`, () => {
      const a = ACTS[n];
      for (const t of [0, a.real]) {
        const J = actJoints(a.sample(t), a);
        for (const j of JOINTS) {
          const tol = TOL[j] ?? 0.5;
          expect(Math.abs(J[j].x - rest[j].x), `${n} ${j}.x @ ${t}`).toBeLessThanOrEqual(tol);
          expect(Math.abs(J[j].y - rest[j].y), `${n} ${j}.y @ ${t}`).toBeLessThanOrEqual(tol);
        }
      }
    });
    it(`${n} has act shape`, () => {
      const a = ACTS[n];
      expect(a.legs).toBe('ik');
      expect(a.still).toBeGreaterThan(0);
      expect(a.real).toBeGreaterThanOrEqual(a.dur);
    });
    it(`${n} snapshot`, () => {
      const a = ACTS[n];
      const out = {};
      for (const t of [0.5, 1, 1.5, 2]) out[t] = r2(actJoints(a.sample(t), a));
      expect(out).toMatchSnapshot();
    });
  }

  it('wave elbow stays bent 12..46', () => {
    const a = ACTS.wave;
    for (let t = 1.4; t <= 2.95; t += 0.01) {
      const e = a.sample(t).aRE;
      expect(e).toBeGreaterThanOrEqual(12 - 0.5);
      expect(e).toBeLessThanOrEqual(46);
    }
  });

  it('jump', () => {
    const a = ACTS.jump;
    expect(a.knees).toBe('outward');
    for (const t of [0.45, 0.62]) {
      const J = actJoints(a.sample(t), a);
      expect(Math.abs(J.fR.y - (GROUND - 3))).toBeLessThanOrEqual(0.5);
      expect(Math.abs(J.fL.y - (GROUND - 3))).toBeLessThanOrEqual(0.5);
    }
    expect(a.sample(0.95).air).toBeGreaterThan(40);
    const f0 = a.sample(1.28), f1 = a.sample(1.33);   // frozen (hit-stop) up to float noise from the loop modulo
    for (const c in f0) expect(f1[c], c).toBeCloseTo(f0[c], 9);
    expect(a.sample(1.40)).not.toEqual(a.sample(1.28));
  });

  it('origin offsets everything', () => {
    const a = ACTS.jump, k = a.sample(0.95);
    const A = actJoints(k, a), B = actJoints(k, a, CFG, { x: 10, y: 20 });
    expect(B.fR.x - A.fR.x).toBeCloseTo(10, 6);
    expect(B.fR.y - A.fR.y).toBeCloseTo(20, 6);
  });
});
