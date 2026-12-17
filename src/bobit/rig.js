/**
 * Leremy Rig — articulated stick-figure engine.
 *
 * Ported from empowered.vote's `leremy-rig.js`, which is the source of truth for this
 * engine across EV products. A skeleton of joints (forward kinematics) rendered as thick
 * round-capped capsules plus a filled head, matching the "leremy" Noun Project pictogram
 * style. Poses are procedural functions of time, so every loop stays perfectly on-model.
 *
 * A pose is 12 numbers, angles in degrees relative to the torso's own lean, so leaning
 * naturally carries the limbs with it. 0° points straight down; +ve rotates toward the
 * viewer's right.
 *
 * Keep this file a faithful mirror of the landing page's rig so re-syncing stays a clean
 * overwrite. CTC-only additions (extra animations, the brand palette) live in `poses.js`.
 */

const D = Math.PI / 180;

export const CFG = {
  R: 30,          // head radius
  gap: 9,         // neck gap between head and torso
  torsoLen: 74,   // shoulder -> hip
  torsoW: 24,     // torso bar width (slim rounded capsule)
  neckW: 22,      // narrower at the neck (taper) — unused, kept for parity
  armW: 12,       // limb thickness
  upperArm: 42,
  foreArm: 40,
  legW: 14,
  thigh: 56,
  shin: 54,
  shoulderHalf: 5,  // limbs attach inside the torso capsule (no shoulder bumps)
  hipHalf: 4,
};

/**
 * REST pose. Convention: RIGHT limb (viewer-right) splays with +angle (rightward), LEFT
 * limb with -angle. Straight up is ±180.
 */
export const REST = {
  lean: 0, headTilt: 0, bob: 0, hunch: 0,
  armRU: 15, armRF: 11, armLU: -15, armLF: -11,
  legRU: 7, legRF: 3, legLU: -7, legLF: -3,
};

// angle convention: 0° points straight DOWN. +ve rotates toward the viewer's right
// (clockwise on screen). vec returns a unit direction.
function vec(a) { const r = a * D; return { x: Math.sin(r), y: Math.cos(r) }; }
function add(p, v, l) { return { x: p.x + v.x * l, y: p.y + v.y * l }; }

export function clonePose(p) { return { ...p }; }
export function wave(t, f, ph = 0) { return Math.sin(t * f * Math.PI * 2 + ph); }

/**
 * Compute all joint world positions from a pose. Pose angles are RELATIVE to the torso
 * lean, so leaning carries the limbs.
 */
export function computePose(pose, cfg = CFG, origin = { x: 0, y: 0 }) {
  const lean = pose.lean || 0;
  const hunch = pose.hunch || 0;             // forward spine curl (deg)
  const spineA = 180 + lean;                 // pelvis -> up
  const P = { x: origin.x, y: origin.y + (pose.bob || 0) };  // pelvis

  // curved spine: lower half curls a little, upper half curls fully
  const M = add(P, vec(spineA + hunch * 0.4), cfg.torsoLen * 0.55);  // mid spine
  const upA = spineA + hunch;                // upper-body direction
  const N = add(M, vec(upA), cfg.torsoLen * 0.45);          // neck
  const shoulderC = add(M, vec(upA), cfg.torsoLen * 0.35);
  const H = add(N, vec(upA + (pose.headTilt || 0)), cfg.gap + cfg.R); // head center

  const perpR = upA - 90, perpL = upA + 90;
  const sR = add(shoulderC, vec(perpR), cfg.shoulderHalf); // viewer-right shoulder
  const sL = add(shoulderC, vec(perpL), cfg.shoulderHalf); // viewer-left shoulder

  const ub = lean + hunch;                   // arms hang from the curled upper body
  const eR = add(sR, vec(ub + pose.armRU), cfg.upperArm);
  const hR = add(eR, vec(ub + pose.armRF), cfg.foreArm);
  const eL = add(sL, vec(ub + pose.armLU), cfg.upperArm);
  const hL = add(eL, vec(ub + pose.armLF), cfg.foreArm);

  const pperpR = spineA - 90, pperpL = spineA + 90;
  const hipR = add(P, vec(pperpR), cfg.hipHalf);
  const hipL = add(P, vec(pperpL), cfg.hipHalf);
  const kR = add(hipR, vec(lean + pose.legRU), cfg.thigh);
  const fR = add(kR, vec(lean + pose.legRF), cfg.shin);
  const kL = add(hipL, vec(lean + pose.legLU), cfg.thigh);
  const fL = add(kL, vec(lean + pose.legLF), cfg.shin);

  return { P, M, N, H, shoulderC, sR, sL, eR, hR, eL, hL, hipR, hipL, kR, kL, fR, fL, lean, spineA };
}



// lateral gait generator: legs scissor front/back in profile, hunch carries the upper body
export function makeGait(g) {
  return {
    label: g.label, mood: g.mood,
    frame(t) {
      const p = clonePose(REST);
      const sw = Math.sin(t * g.speed * Math.PI);
      p.bob = -Math.abs(sw) * g.bob + 2;
      p.lean = -2;
      p.hunch = g.hunch + wave(t, g.speed / 4) * 3;
      p.headTilt = g.head + wave(t, g.speed / 2) * 3;
      p.legRU = sw * g.stride;
      p.legLU = -sw * g.stride;
      p.legRF = p.legRU - Math.max(0, sw) * g.knee;   // knee bends as leg swings forward
      p.legLF = p.legLU - Math.max(0, -sw) * g.knee;
      p.armRU = 4 - sw * g.arm; p.armRF = 2 - sw * g.arm * 0.6;
      p.armLU = -4 + sw * g.arm; p.armLF = -2 + sw * g.arm * 0.6;
      return p;
    },
  };
}

/** The bend fraction (0 = upright, 1 = fully folded) `heave` reaches at a given t. */
export function heaveBend(t) {
  return Math.sin(Math.min(1, t / 1.2) * Math.PI);
}
