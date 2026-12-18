import { describe, it, expect } from 'vitest';
import { DEG, EASE, clamp, lerp, smooth, track, timeMap, spring, ik } from './motion.js';

describe('motion tools', () => {
  it('exports small helpers with the expected values', () => {
    expect(DEG).toBeCloseTo(Math.PI / 180, 12);
    expect(clamp(5, 0, 1)).toBe(1);
    expect(lerp(2, 4, 0.5)).toBe(3);
    expect(EASE.lin(0.25)).toBe(0.25);
    expect(smooth(0)).toBe(0);
    expect(smooth(1)).toBe(1);
  });

  describe('track', () => {
    const keys = [
      [0, { x: 0 }],
      [0.5, { x: 3 }],
      [1, { x: 4 }],
      [2, { x: 10 }],
    ];

    it('passes through every key value exactly at its time', () => {
      const tr = track(keys);
      for (const [t, p] of keys) expect(tr.get('x', t)).toBeCloseTo(p.x, 9);
    });

    it('is monotone between increasing keys (no overshoot)', () => {
      const tr = track(keys);
      let prev = -Infinity;
      for (let i = 0; i <= 200; i++) {
        const v = tr.get('x', (i / 200) * 2);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(10 + 1e-9);
        prev = v;
      }
    });

    it('reports channels and end time', () => {
      const tr = track(keys);
      expect(tr.channels).toEqual(['x']);
      expect(tr.end).toBe(2);
      expect(tr.at(2)).toEqual({ x: 10 });
    });

    it("[t, 'hold'] pins every channel at its previous value mid-track", () => {
      const tr = track([
        [0, { x: 0 }],
        [1, { x: 5 }],
        [2, 'hold'],
        [3, { x: 9 }],
      ]);
      expect(tr.get('x', 2)).toBe(5);
      // Without the hold key the spline from 5 (t=1) to 9 (t=3) would be above 5 here.
      expect(tr.get('x', 1.5)).toBe(5);
      expect(tr.get('x', 3)).toBe(9);
    });

    it('uses an explicit ease name for the segment arriving at that key', () => {
      const tr = track([
        [0, { x: 0 }],
        [1, { x: 10 }, 'io'],
      ]);
      // ease-in-out is slow at the start: at the halfway time it is still at the midpoint
      expect(tr.get('x', 0.5)).toBeCloseTo(5, 9);
      expect(tr.get('x', 0.25)).toBeCloseTo(10 * EASE.io(0.25), 9);
      expect(tr.get('x', 0.25)).toBeLessThan(2.5);
    });
  });

  describe('timeMap', () => {
    const tm = timeMap([{ t: 1.28, hold: 0.08 }]);

    it('freezes animation time during a hold', () => {
      expect(tm.toAnim(1.30)).toBe(1.28);
    });

    it('resumes after the hold, shifted by the hold length', () => {
      expect(tm.toAnim(1.40)).toBeCloseTo(1.32, 9);
    });

    it('is identity before the first stop and reports total extra time', () => {
      expect(tm.toAnim(0.5)).toBe(0.5);
      expect(tm.extra).toBeCloseTo(0.08, 12);
      expect(tm.toReal(1.5)).toBeCloseTo(1.58, 9);
    });
  });

  describe('ik', () => {
    const S = { x: 0, y: 0 };
    const a = 30, b = 30;

    it('stretches at most 12% when the target is out of reach', () => {
      const T = { x: 0, y: 500 };
      const { e } = ik(S, T, a, b, 1);
      const reach = Math.hypot(e.x - S.x, e.y - S.y);
      expect(reach).toBeLessThanOrEqual(1.12 * (a + b) + 1e-6);
      expect(reach).toBeGreaterThan(a + b); // it did stretch, not just clamp to rest
    });

    it('flipping sign moves the knee to the other side', () => {
      const T = { x: 0, y: a + b - 10 }; // leg pointing down (y is positive downward)
      const plus = ik(S, T, a, b, 1).j;
      const minus = ik(S, T, a, b, -1).j;
      expect(Math.sign(plus.x)).toBe(-Math.sign(minus.x));
      expect(plus.x).toBeCloseTo(-minus.x, 9);
      expect(plus.y).toBeCloseTo(minus.y, 9);
    });

    it('with sign=-1 a leg pointing straight down bends the knee to +x', () => {
      const T = { x: 0, y: a + b - 10 };
      expect(ik(S, T, a, b, -1).j.x).toBeGreaterThan(0);
      expect(ik(S, T, a, b, 1).j.x).toBeLessThan(0);
    });

    it('keeps the knee at the upper-bone length from the shoulder', () => {
      const T = { x: 20, y: 40 };
      const { j, e } = ik(S, T, a, b, -1);
      expect(Math.hypot(j.x - S.x, j.y - S.y)).toBeCloseTo(a, 6);
      expect(Math.hypot(e.x - j.x, e.y - j.y)).toBeCloseTo(b, 6);
    });
  });

  describe('spring', () => {
    it('settles to the track value well after the last key', () => {
      const tr = track([
        [0, { x: 0 }],
        [0.3, { x: 10 }],
      ]);
      const s = spring(tr, 'x', 3);
      expect(Math.abs(s(2.9) - 10)).toBeLessThan(0.05);
    });

    it('returns a function of time that starts near the track start', () => {
      const tr = track([
        [0, { x: 0 }],
        [0.3, { x: 10 }],
      ]);
      const s = spring(tr, 'x', 1);
      expect(s(0)).toBeCloseTo(0, 9);
    });
  });
});
