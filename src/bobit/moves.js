// One lookup over both kinds of move: Leremy loops (`frame(t)`) and keyed acts (`sample(t)`).
// A plain name is a loop (loops win for names they share with acts, so apps see no change);
// keyed acts are reached as `act:<name>` until the product owner approves a swap.
import { CFG, REST, computePose } from './rig.js';
import { LOOPS } from './poses.js';
import { ACTS, actJoints } from './acts.js';
import { STILLS } from './stills.js';

const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

/** `{ kind: 'loop', frame, still, ...flags }`, `{ kind: 'act', ...Act }`, or null. */
export function getMove(name) {
  if (has(LOOPS, name)) return { ...LOOPS[name], kind: 'loop', still: STILLS[name] ?? 0 };
  if (typeof name === 'string' && name.startsWith('act:')) {
    const n = name.slice(4);
    if (has(ACTS, n)) return { ...ACTS[n], kind: 'act' };
  }
  return null;
}

/** The move's still time in seconds, or null for an unknown name. */
export function stillTime(name) {
  return getMove(name) ? STILLS[name] ?? 0 : null;
}

/** Joints of the move's still pose (origin = pelvis at rest). Unknown names: REST. Never throws. */
export function stillJoints(name, cfg = CFG, origin = { x: 0, y: 0 }) {
  const m = getMove(name);
  if (!m) return computePose(REST, cfg, origin);
  if (m.kind === 'act') return actJoints(m.sample(m.still), m, cfg, origin);
  return computePose(m.frame(m.still), cfg, origin);
}
