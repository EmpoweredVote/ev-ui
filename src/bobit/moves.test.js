import { describe, it, expect } from 'vitest';
import { CFG, REST, computePose } from './rig.js';
import { LOOPS } from './poses.js';
import { ACTS, actJoints } from './acts.js';
import { STILLS } from './stills.js';
import { getMove, stillTime, stillJoints } from './moves.js';

describe('STILLS', () => {
  it('has an entry for every loop', () => {
    for (const n of Object.keys(LOOPS)) expect(STILLS[n], n).toBeTypeOf('number');
  });
  it('has an act:<name> entry for every act', () => {
    for (const n of Object.keys(ACTS)) expect(STILLS['act:' + n], n).toBeTypeOf('number');
  });
  it('has no entries for moves that do not exist', () => {
    const names = new Set([...Object.keys(LOOPS), ...Object.keys(ACTS).map((n) => 'act:' + n)]);
    for (const k of Object.keys(STILLS)) expect(names.has(k), k).toBe(true);
  });
  it('acts read their still time from STILLS (one source of truth)', () => {
    for (const n of Object.keys(ACTS)) expect(ACTS[n].still).toBe(STILLS['act:' + n]);
  });
  it('act still times fall inside the act', () => {
    for (const n of Object.keys(ACTS)) {
      expect(STILLS['act:' + n]).toBeGreaterThan(0);
      expect(STILLS['act:' + n]).toBeLessThan(ACTS[n].real);
    }
  });
});

describe('getMove', () => {
  it('loops win for a plain name', () => {
    expect(getMove('greet').kind).toBe('loop');
    expect(getMove('shrug').kind).toBe('loop');   // shared with an act: the loop wins
    expect(getMove('jump').kind).toBe('loop');
  });
  it('returns the loop with its flags and still', () => {
    const m = getMove('read');
    expect(m.frame).toBe(LOOPS.read.frame);
    expect(m.book).toBe(true);
    expect(m.still).toBe(STILLS.read);
  });
  it('reaches acts under act:<name>', () => {
    const m = getMove('act:wave');
    expect(m.kind).toBe('act');
    expect(m.sample).toBe(ACTS.wave.sample);
    expect(m.still).toBe(STILLS['act:wave']);
  });
  it('returns null for unknown names', () => {
    expect(getMove('nope')).toBe(null);
    expect(getMove('act:nope')).toBe(null);
    expect(getMove(undefined)).toBe(null);
  });
});

describe('stillTime', () => {
  it('reads STILLS for loops and acts', () => {
    expect(stillTime('greet')).toBe(STILLS.greet);
    expect(stillTime('act:jump')).toBe(STILLS['act:jump']);
  });
  it('is null for unknown names', () => {
    expect(stillTime('nope')).toBe(null);
  });
});

describe('stillJoints', () => {
  it('unknown names give REST joints and never throw', () => {
    expect(stillJoints('nope')).toEqual(computePose(REST));
    expect(stillJoints(undefined)).toEqual(computePose(REST));
    const o = { x: 10, y: 20 };
    expect(stillJoints('nope', CFG, o)).toEqual(computePose(REST, CFG, o));
  });
  it('loops: the frame at the still time', () => {
    const o = { x: 5, y: 7 };
    expect(stillJoints('greet', CFG, o)).toEqual(computePose(LOOPS.greet.frame(STILLS.greet), CFG, o));
  });
  it('acts: the sampled keys at the still time', () => {
    const a = ACTS.jump;
    expect(stillJoints('act:jump')).toEqual(actJoints(a.sample(STILLS['act:jump']), a, CFG, { x: 0, y: 0 }));
  });
  it('honours a custom cfg', () => {
    const thin = { ...CFG, R: 28, armW: 10.5 };
    expect(stillJoints('act:wave', thin).H).toEqual(actJoints(ACTS.wave.sample(STILLS['act:wave']), ACTS.wave, thin).H);
  });
});
