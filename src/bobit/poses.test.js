// Pose variants and semantic checks, ported from CTC's animations.test.ts, rigExtras.test.ts and
// trophyGrip.test.ts (deleted when the rig moved here). The golden parity tests only call
// `frame(t)`, so these are what cover the `vars` branches (`hand`, `hz`).
import { describe, it, expect } from 'vitest';
import { CFG, REST, computePose } from './rig.js';
import { ANIMATIONS, ALL_ANIMATIONS, EXTRA_ANIMATIONS, LOOPS } from './poses.js';

const O = { x: 0, y: 0 };
const joints = (name, t, vars) => computePose(ALL_ANIMATIONS[name].frame(t, vars), CFG, O);
const POSE_KEYS = ['lean', 'headTilt', 'bob', 'hunch', 'armRU', 'armRF', 'armLU', 'armLF',
  'legRU', 'legRF', 'legLU', 'legLF'];

describe('catalogue', () => {
  it('aliases walk to stroll', () => {
    expect(ANIMATIONS.walk).toBe(ANIMATIONS.stroll);
  });

  it('LOOPS is the full catalogue: the ported poses plus the extras', () => {
    expect(LOOPS).toBe(ALL_ANIMATIONS);
    expect(Object.keys(ALL_ANIMATIONS).length)
      .toBe(Object.keys(ANIMATIONS).length + Object.keys(EXTRA_ANIMATIONS).length);
  });

  it.each(Object.keys(ALL_ANIMATIONS))('%s: finite pose over a cycle, label and mood, REST untouched', (name) => {
    const a = ALL_ANIMATIONS[name];
    const before = { ...REST };
    for (let t = 0; t < 12; t += 0.25) {
      for (const vars of [undefined, { hand: 'R' }, { hand: 'L', hz: 2.2 }]) {
        const p = a.frame(t, vars);
        for (const k of POSE_KEYS) {
          if (p[k] !== undefined) expect(Number.isFinite(p[k]), `${name}.${k} at ${t}`).toBe(true);
        }
      }
    }
    expect(REST).toEqual(before);
    expect(typeof a.label).toBe('string');
    expect(a.label.length).toBeGreaterThan(0);
    expect(typeof a.mood).toBe('string');
  });
});

describe('hand variants', () => {
  it('greet waves the RIGHT arm by default and for hand R, the LEFT arm for hand L', () => {
    for (const t of [1.0, 1.5, 2.3]) {
      for (const r of [ANIMATIONS.greet.frame(t), ANIMATIONS.greet.frame(t, { hand: 'R' })]) {
        expect(r.armRU).toBeGreaterThan(110);
        expect(r.armLU).toBe(REST.armLU);
      }
      const l = ANIMATIONS.greet.frame(t, { hand: 'L' });
      expect(l.armLU).toBeLessThan(-110);
      expect(l.armRU).toBe(REST.armRU);
      // and on the joints: the waving hand is above the shoulder line
      expect(joints('greet', t, { hand: 'R' }).hR.y).toBeLessThan(joints('greet', t, { hand: 'R' }).sR.y);
      expect(joints('greet', t, { hand: 'L' }).hL.y).toBeLessThan(joints('greet', t, { hand: 'L' }).sL.y);
    }
  });

  it('greet: hz sets the wave rate', () => {
    const forearm = (hz) => [1.0, 1.1, 1.2, 1.3].map((t) => ANIMATIONS.greet.frame(t, { hz }).armRF);
    expect(forearm(1.6)).not.toEqual(forearm(3.2));
    expect(ANIMATIONS.greet.frame(1.2, {}).armRF).toBe(ANIMATIONS.greet.frame(1.2, { hz: 1.6 }).armRF);
  });

  it('greetseat waves the hand it is given', () => {
    expect(ANIMATIONS.greetseat.frame(1.5, { hand: 'R' }).armRU).toBeGreaterThan(110);
    expect(ANIMATIONS.greetseat.frame(1.5, { hand: 'L' }).armLU).toBeLessThan(-110);
  });

  it('highfive raises the RIGHT arm for hand R and the LEFT arm for hand L', () => {
    const r = ALL_ANIMATIONS.highfive.frame(0, { hand: 'R' });
    const l = ALL_ANIMATIONS.highfive.frame(0, { hand: 'L' });
    expect(r.armRU).toBeGreaterThan(110);
    expect(l.armLU).toBeLessThan(-110);
    // the other arm keeps its hang
    expect(r.armLU).toBe(REST.armLU);
    expect(l.armRU).toBe(REST.armRU);
  });

  it('highfive leans each partner toward the other', () => {
    const r = ALL_ANIMATIONS.highfive.frame(0, { hand: 'R' });
    const l = ALL_ANIMATIONS.highfive.frame(0, { hand: 'L' });
    expect(r.lean).not.toBe(0);
    expect(Math.sign(r.lean)).toBe(-Math.sign(l.lean));
  });

  it('carryGrip reaches inward with the hand it is given; the other arm keeps carry\'s hang', () => {
    for (const t of [0, 0.4, 1.0, 2.0]) {
      const carry = computePose(ANIMATIONS.carry.frame(t), CFG, O);
      const jR = joints('carryGrip', t, { hand: 'R' });
      const jL = joints('carryGrip', t, { hand: 'L' });
      expect(jR.hR.x).toBeGreaterThan(0);     // rear carrier reaches right, toward the lead
      expect(jL.hL.x).toBeLessThan(0);        // lead carrier reaches left, toward the rear
      expect(jR.hL).toEqual(carry.hL);        // idle arms: carry's own hang
      expect(jL.hR).toEqual(carry.hR);
    }
    // a caller that forgets the variant still grips with the right arm
    expect(ALL_ANIMATIONS.carryGrip.frame(0)).toEqual(ALL_ANIMATIONS.carryGrip.frame(0, { hand: 'R' }));
  });

  it('carryGrip: the two inner hands, 150 units apart, hold a level ~50-unit span', () => {
    for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.4, 2.0]) {
      const rear = joints('carryGrip', t, { hand: 'R' }).hR;
      const lead = joints('carryGrip', t, { hand: 'L' }).hL;
      expect(Math.abs(150 + lead.x - rear.x - 50)).toBeLessThanOrEqual(2);
      expect(Math.abs(rear.y - lead.y)).toBeLessThanOrEqual(CFG.armW / 2 + 2);
    }
  });
});

describe('clap', () => {
  it('brings the two hands together, measured on the joints, and parts them again', () => {
    const gap = (t) => { const j = joints('clap', t); return j.hR.x - j.hL.x; };
    const samples = [0, 0.04, 0.07, 0.11, 0.15, 0.22, 0.29].map(gap);
    expect(Math.min(...samples.map(Math.abs))).toBeLessThan(6);   // they meet
    expect(Math.max(...samples)).toBeGreaterThan(12);              // and part again
    expect(Math.min(...samples)).toBeGreaterThan(-6);              // never cross through
  });

  it('is not a T-pose: upper arms stay down, hands in front, left and right mirrored', () => {
    for (const t of [0, 0.07, 0.15, 0.22, 0.29, 0.5]) {
      const p = ALL_ANIMATIONS.clap.frame(t);
      expect(Math.abs(p.armRU)).toBeLessThan(60);
      expect(Math.abs(p.armLU)).toBeLessThan(60);
      expect(p.armRF).toBeCloseTo(-p.armLF, 5);
      expect(p.armRU).toBeCloseTo(-p.armLU, 5);
    }
  });
});
