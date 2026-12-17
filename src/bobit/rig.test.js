import { describe, it, expect } from 'vitest';
import { CFG, computePose } from './rig.js';
import { LOOPS, ALL_ANIMATIONS, BOW_CYCLE } from './poses.js';
import golden from './fixtures/leremy-golden.json';

const r4 = (v) =>
  typeof v === 'number' ? (Math.round(v * 10000) / 10000) || 0  // || 0 folds -0 (JSON drops the sign)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r4(x)]))
  : v;

describe('Leremy rig', () => {
  it('has the same loop names as CTC', () => {
    expect(Object.keys(LOOPS).sort()).toEqual(Object.keys(golden.poses).sort());
    expect(ALL_ANIMATIONS).toBe(LOOPS);
    expect(BOW_CYCLE).toBeCloseTo(2.0, 10);
  });

  it('keeps CTC proportions', () => {
    expect(CFG.torsoLen).toBe(74);
  });

  it('matches CTC computePose for every loop over 20 s', () => {
    for (const [name, samples] of Object.entries(golden.poses)) {
      for (const [t, joints] of samples) {
        expect(r4(computePose(LOOPS[name].frame(t))), `${name} @ ${t}`).toEqual(joints);
      }
    }
  });
});
