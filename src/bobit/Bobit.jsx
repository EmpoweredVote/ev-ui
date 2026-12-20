import React, { useEffect, useRef } from 'react';
import { CFG, REST, computePose } from './rig.js';
import { draw, DEFAULT_COLOR } from './draw.js';
import { actJoints } from './acts.js';
import { getMove, stillJoints, stillTime } from './moves.js';
import { colors } from '../tokens.js';

// An ev-ui colour token name (a key of `colors` in tokens.js, e.g. "evMutedBlue") resolves to
// its value; anything else is used as a CSS colour.
const resolveColor = (c) => (Object.prototype.hasOwnProperty.call(colors, c) ? colors[c] : c);

// One fixed envelope for every move, in rig units (pelvis at the origin, y down), so a Bobit
// of a given `size` is always drawn at the same scale and its feet stay on the same baseline.
// Measured by sweeping every LOOPS and ACTS move over time (joint centres +/- limb half-width
// or head radius): x -96..104 (splayed, act:jump), y -211 (act:jump) .. +134 (elder). Padded
// for props: swirl above the head, megaphone, desk and monitor (x to ~135), chair castors.
// Seated loops are drawn lowered (see seatDrop below); they still fit the same envelope.
const ENV_X = 140;       // half-width: x from -140 to +140
const ENV_TOP = -220;
const ENV_BOTTOM = 140;
const ENV_H = ENV_BOTTOM - ENV_TOP;
const ASPECT = (2 * ENV_X) / ENV_H;   // canvas width / height

// Draw flags a move may carry (CTC DrawOpts props and staging).
const FLAGS = ['arm', 'mega', 'megaColor', 'book', 'phone', 'phoneRot', 'swirl', 'laptop',
  'chair', 'chairColor', 'desk', 'deskColor', 'screenColor', 'cane', 'paddle'];

// Seated loops (`seated: true`: sit, read, greetseat, witsend, fall) keep the pelvis at
// standing height, so their feet would hang in the air. They are lowered so the lowest thing
// drawn (a foot, the chair's castors, the desk's leg) sits on the standing baseline.
function lowest(j, mv) {
  const foot = Math.max(j.fR.y, j.fL.y);
  let low = foot + CFG.legW / 2;
  if (mv.chair) low = Math.max(low, j.P.y + 68);          // castors: P.y + 64, radius 4
  if (mv.desk) low = Math.max(low, foot + 6 + 2.5);       // desk leg: feet + 6, 5-unit stroke
  return low;
}
// The standing baseline: the REST pose's lowest foot edge, in rig units below the pelvis.
const GROUND = lowest(computePose(REST, CFG), {});
// The move's seat drop: how far its seated frames must come down, from the lowest point of
// its seated frames over 10 s. Frames more than 3 units below the still pose's lowest point
// (fall's stand-up) are not seated frames and are left out.
const DROPS = new Map();
function seatDrop(name, mv) {
  if (DROPS.has(name)) return DROPS.get(name);
  const ref = lowest(computePose(mv.frame(mv.still), CFG), mv);
  let low = ref;
  for (let t = 0; t < 10; t += 1 / 30) {
    const l = lowest(computePose(mv.frame(t), CFG), mv);
    if (l <= ref + 3) low = Math.max(low, l);
  }
  const d = Math.max(0, GROUND - low);
  DROPS.set(name, d);
  return d;
}
// The drop for one frame: the seat drop, but never pushing the figure below the baseline
// (fall being stood back up keeps its feet on the ground as its legs straighten).
function frameDrop(name, mv, j) {
  if (!mv || mv.kind !== 'loop' || !mv.seated) return 0;
  return Math.max(0, Math.min(seatDrop(name, mv), GROUND - lowest(j, mv)));
}

const warned = new Set();
function warnUnknown(name) {
  if (warned.has(name)) return;
  warned.add(name);
  const dev = typeof process === 'undefined' || !process.env || process.env.NODE_ENV !== 'production';
  if (dev && typeof console !== 'undefined') console.warn(`<Bobit>: unknown move "${String(name)}"; drawing the rest pose.`);
}

/**
 * A Bobit on a canvas. `move` is a loop name ("friendly") or a keyed act ("act:wave").
 * `size` is the canvas height in CSS px (the width follows the motion envelope's aspect ratio). Pauses when
 * off-screen or the tab is hidden, and under `prefers-reduced-motion` draws one still pose.
 */
export function Bobit({ move = 'friendly', color, dark = false, size = 120, rim = 2, className, label }) {
  const ref = useRef(null);
  const clock = useRef({ move: undefined, elapsed: 0 });
  const col = color ? resolveColor(color) : DEFAULT_COLOR[dark ? 'dark' : 'light'];

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const w = size * ASPECT;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const mv = getMove(move);
    if (!mv) warnUnknown(move);
    if (clock.current.move !== move) clock.current = { move, elapsed: 0 };
    const st = clock.current;

    const scale = size / ENV_H;
    const ox = w / 2;
    const oy = -ENV_TOP * scale;
    const flags = {};
    if (mv) for (const k of FLAGS) if (mv[k] !== undefined) flags[k] = mv[k];

    const paint = (joints, time) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const y0 = oy + frameDrop(move, mv, joints) * scale;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * y0);
      draw(ctx, joints, CFG, { ...flags, color: col, rim, scale, dpr, time });
    };
    const paintStill = () => paint(stillJoints(move), mv ? stillTime(move) : 0);
    const paintAt = (t) => paint(mv.kind === 'act' ? actJoints(mv.sample(t), mv, CFG) : computePose(mv.frame(t), CFG), t);

    const mql = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reduced = !!(mql && mql.matches);
    let visible = true;
    let raf = 0;
    let last = null;

    const tick = (now) => {
      raf = 0;
      last = last === null ? now : last;
      st.elapsed += Math.max(0, (now - last) / 1000);
      last = now;
      paintAt(st.elapsed);
      raf = requestAnimationFrame(tick);
    };
    const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } last = null; };
    const sync = () => {
      const running = !!mv && !reduced && visible && !(typeof document !== 'undefined' && document.hidden);
      if (running) {
        if (!raf) { last = null; paintAt(st.elapsed); raf = requestAnimationFrame(tick); }
      } else stop();
    };

    // First paint, then decide whether to loop.
    if (!mv) paint(computePose(REST, CFG), 0);
    else if (reduced) paintStill();
    sync();

    const onMotion = (e) => { reduced = e.matches; if (reduced) { stop(); if (mv) paintStill(); } else sync(); };
    const onVis = () => sync();
    if (mql) mql.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', onVis);
    let io = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((entries) => {
        const e = entries[entries.length - 1];
        if (e) { visible = e.isIntersecting; sync(); }
      });
      io.observe(canvas);
    }
    return () => {
      stop();
      if (mql) mql.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', onVis);
      if (io) io.disconnect();
    };
  }, [move, col, size, rim]);

  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' };
  return <canvas ref={ref} className={className} style={{ width: size * ASPECT, height: size }} {...a11y} />;
}

export default Bobit;
