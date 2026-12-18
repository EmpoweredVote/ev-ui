// Keyed acts: hand-keyed Stick-style tracks on the Leremy skeleton, with planted (IK) feet.
// Keys are the product-owner-approved round-2 looks from the merge playground. Do not retune.
import { CFG, computePose } from './rig.js';
import { track, timeMap, spring, ik } from './motion.js';
import { STILLS } from './stills.js';

// Rest keys (elbow/knee relative). Exported as ACT_REST_KEYS.
export const R0 = { x: 0, lean: 0, head: 0, hunch: 0, bob: 0, air: 0, aRU: 15, aRE: -4, aLU: -15, aLE: 4,
  lRU: 7, lRK: 4, lLU: -7, lLK: -4, fRx: 17, fRy: 0, fLx: -17, fLy: 0 };
export { R0 as ACT_REST_KEYS };

const PH = 112; // pelvis height above ground at rest (origin.y + PH = ground)

const toPose = (k) => ({ lean: k.lean, headTilt: k.head, bob: k.bob, hunch: k.hunch,
  armRU: k.aRU, armRF: k.aRU + k.aRE, armLU: k.aLU, armLF: k.aLU + k.aLE,
  legRU: k.lRU, legRF: k.lRU - k.lRK, legLU: k.lLU, legLF: k.lLU - k.lLK });

function shiftJ(J, dx, dy) {
  for (const v of Object.values(J)) if (v && typeof v === 'object' && 'x' in v) { v.x += dx; v.y += dy; }
  return J;
}

// FK legs with the lowest foot locked to the ground.
function jointsFK(k, act, cfg, origin) {
  if (act.knees === 'outward') k = { ...k, lLU: -14 - k.lLU, lLK: -8 - k.lLK };
  const J = computePose(toPose({ ...k, bob: 0 }), cfg, { x: origin.x + k.x, y: origin.y });
  const low = Math.max(J.fR.y, J.fL.y) + cfg.legW / 2;
  return shiftJ(J, 0, origin.y + PH - k.air - low);
}

// IK legs: pelvis placed by bob/air, feet are planted targets, knees solved by two-bone IK.
function jointsIK(k, act, cfg, origin) {
  const J = computePose(toPose(k), cfg, { x: origin.x + k.x, y: origin.y - k.air });
  const ground = origin.y + PH;
  for (const [s, fx, fy] of [['R', k.fRx, k.fRy], ['L', k.fLx, k.fLy]]) {
    const T = { x: origin.x + k.x + fx, y: ground - 3 - fy - k.air };
    const sign = s === 'L' && act.knees === 'outward' ? 1 : -1;
    const r = ik(J['hip' + s], T, cfg.thigh, cfg.shin, sign);
    J['k' + s] = r.j; J['f' + s] = r.e;
  }
  return J;
}

/** Joints for a Keys object; same shape as computePose, origin = pelvis at rest. */
export function actJoints(keys, act, cfg = CFG, origin = { x: 0, y: 0 }) {
  return act.legs === 'fk' ? jointsFK(keys, act, cfg, origin) : jointsIK(keys, act, cfg, origin);
}

const H = 'hold';
const DEFS = {
  wave: { leremy: 'friendly', dur: 4.8, knees: 'forward', legs: 'ik', springs: { head: [4, .3], hunch: [3, .4], aLU: [3, .35], aLE: [3, .35] }, keys: [
    [0, R0],
    [0.35, { bob: 2, aRU: 10, aRE: -6, head: 3, lean: 1, lRU: 9, lRK: 8, lLU: -5, lLK: 2 }, 'io'],
    [1.1, { bob: -1, aRU: 150, aRE: 22, head: -8, lean: -3, hunch: -4, aLU: -20, lRU: 5, lRK: 2, lLU: -9, lLK: -6 }, 'io'],
    // elbow stays bent the same way the whole wave (12..46 deg), never straightening or flipping
    [1.4, { aRE: 44 }], [1.72, { aRE: 12 }], [2.03, { aRE: 44 }], [2.34, { aRE: 12 }], [2.65, { aRE: 40 }], [2.95, { aRE: 22, head: -6 }],
    [3.75, { aRU: 15, aRE: -4, bob: 2, head: 3, lean: 0, hunch: 0, aLU: -15, lRU: 7, lRK: 4, lLU: -7, lLK: -4 }, 'io'],
    [4.05, { bob: 0, head: 0 }, 'out'], [4.8, H]] },
  jump: { leremy: 'jump', dur: 2.6, knees: 'outward', legs: 'ik', stops: [{ t: 1.28, hold: 0.08 }], springs: { head: [4, .3], hunch: [3.5, .4] }, keys: [
    [0, R0],
    [0.45, { bob: 24, hunch: -20, head: -8, aRU: -12, aRE: -14, aLU: -22, aLE: -10, lRU: 40, lRK: 72, lLU: 30, lLK: 70, fRx: 17, fRy: 0, fLx: -17, fLy: 0 }, 'io'],
    [0.62, { air: 0, bob: -6, hunch: -2, head: 5, aRU: 140, aRE: 8, aLU: -140, aLE: -8, lRU: 4, lRK: 0, lLU: -4, lLK: 0, fRx: 17, fRy: 0, fLx: -17, fLy: 0 }, 'snap'],
    [0.95, { air: 55, bob: -4, aRU: 148, aRE: 14, aLU: -148, aLE: -14, lRU: 54, lRK: 130, lLU: 6, lLK: -22, fRx: -3, fRy: 67, fLx: 27, fLy: 10 }, 'out'],
    [1.22, { lRU: 12, lRK: 12, lLU: -6, lLK: 6, fRx: 17, fRy: 0, fLx: -17, fLy: 0, aRU: 120, aLU: -120 }],
    [1.28, { air: 0 }, 'in'],
    [1.42, { bob: 22, hunch: -16, head: -7, aRU: 45, aRE: 30, aLU: -45, aLE: -30, lRU: 36, lRK: 64, lLU: 28, lLK: 64 }, 'out'],
    [1.85, { bob: -2, hunch: 2, head: 2, aRU: 15, aRE: -4, aLU: -15, aLE: 4, lRU: 6, lRK: 2, lLU: -6, lLK: -2 }, 'back'],
    [2.15, { bob: 0, hunch: 0, head: 0, lRU: 7, lRK: 4, lLU: -7, lLK: -4 }], [2.6, H]] },
  shrug: { leremy: 'shrug', dur: 3.8, knees: 'forward', legs: 'ik', springs: { head: [3.5, .3], aRE: [3, .38], aLE: [3, .38] }, keys: [
    [0, R0],
    [0.35, { bob: 2, head: -3, aRE: -8, aLE: 8 }, 'io'],
    [1.0, { bob: -5, hunch: -7, head: 14, aRU: 42, aRE: 100, aLU: -42, aLE: -100, lean: -1, lRU: 9, lLU: -5 }, 'io'],
    [1.9, { head: 10, bob: -4 }],
    [2.6, { bob: 1, hunch: 0, head: 0, aRU: 15, aRE: -4, aLU: -15, aLE: 4, lean: 0, lRU: 7, lLU: -7 }, 'io'],
    [2.9, { bob: 0 }, 'out'], [3.8, H]] },
};

function build(name, def) {
  const { keys, springs, stops = [], ...rest } = def;
  const tr = track(keys), tm = timeMap(stops), real = def.dur + tm.extra;
  const sp = {};
  for (const [c, [f, z]] of Object.entries(springs)) sp[c] = spring(tr, c, def.dur + 1, f, z);
  return {
    ...rest, real,
    /** Still pose time (real seconds); the table in stills.js is the source of truth. */
    still: STILLS['act:' + name],
    /** Keys at real (wall) time; loops modulo `real`. */
    sample(tReal) {
      const t = tm.toAnim(((tReal % real) + real) % real);
      const k = { ...R0, ...tr.at(t) };
      for (const c in sp) k[c] = sp[c](t);
      return k;
    },
  };
}

export const ACTS = Object.fromEntries(Object.entries(DEFS).map(([n, d]) => [n, build(n, d)]));
