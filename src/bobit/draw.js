// The one Bobit drawer: CTC's Leremy `draw` (props included) merged with the playground's rim
// rules (`drawRimmed`). A rim is a transparent gap cut with `destination-out` just before a
// part is filled, so it shows whatever background is behind the figure.
//
// Rim rules (approved in the merge playground):
// - Draw order (default 'rim'): far leg, far arm, torso, near leg, head, near arm. The arm
//   holding a prop (`opts.arm`, default 'R') is the near arm. `order: 'leremy'` keeps CTC's
//   order (head last) for parity.
// - Each part cuts a stroke `2e` wider than itself first; `e` = rim in figure units.
// - The torso never cuts (far limbs merge into it; a cut leaves slivers).
// - Near limbs never cut inside a disc of radius `torsoW/2 + limbW/2 + e` around the joint
//   where they meet the body (hip, shoulder).
// - A near-limb segment within 22° of the torso, or of the matching far-limb segment, skips
//   its cut (it would leave a sliver).
// - The first part drawn only cuts with `cutFirst` (a crowd layer, where it cuts the figures
//   behind it).
import { CFG } from './rig.js';
import { colors, colorScales } from '../tokens.js';
import {
  roundRectPath, drawPaddleball, drawCane, drawChair, drawDesk, drawSwirl, drawLaptop,
  drawBook, drawPhone, drawMegaphone,
} from './props.js';

export { roundRectPath };

/** Default figure colours: ev-ui's muted blue on light grounds, light blue on dark. */
export const DEFAULT_COLOR = { light: colors.evMutedBlue, dark: colors.evLightBlue };   // #00657C / #59B0C4

const MEGA_COLOR = colors.evYellow;          // '#FED12E' (CTC had #FFD426)
const SMOKE_COLOR = colors.textMuted;        // '#718096', nearest neutral token to CTC's #8A8F98
const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
// skyblue-950 #1E383D is the token nearest CTC's shadow ink rgb(23,43,77); same 10% alpha.
const SHADOW_COLOR = rgba(colorScales.skyblue['950'], 0.1);   // 'rgba(30,56,61,0.1)'

const D = Math.PI / 180;
const PARALLEL = 22 * D;

/**
 * Rim width in figure units: `rim` CSS px (default 2), never under one device px
 * (`1/dpr` CSS px), divided by the figure's scale. 0 when rims are off.
 */
export function rimUnits(opts = {}) {
  const rim = opts.rim == null ? 2 : opts.rim;
  if (!(rim > 0)) return 0;
  return Math.max(rim, 1 / (opts.dpr || 1)) / (opts.scale || 1);
}

const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
function parallel(a1, b1, a2, b2) {
  const d = Math.abs(ang(a1, b1) - ang(a2, b2)) % Math.PI;
  return Math.min(d, Math.PI - d) < PARALLEL;
}

function capsule(ctx, a, b, w) {
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawTorso(ctx, j, cfg) {
  // curved spine: rounded capsule bent through the mid-spine point
  ctx.lineCap = 'round';
  ctx.lineWidth = cfg.torsoW;
  ctx.beginPath();
  ctx.moveTo(j.P.x, j.P.y);
  ctx.quadraticCurveTo(j.M.x, j.M.y, j.shoulderC.x, j.shoulderC.y);
  ctx.stroke();
}

// Erase (destination-out) whatever `fn` draws, outside the given joint discs.
function cutRegion(g, cfg, rf, discs, lw, fn) {
  g.save();
  const r = cfg.torsoW / 2 + lw / 2 + rf;
  for (const q of discs) {
    g.beginPath();
    g.rect(-1e5, -1e5, 2e5, 2e5);
    g.moveTo(q.x + r, q.y);
    g.arc(q.x, q.y, r, 0, Math.PI * 2);
    g.clip('evenodd');
  }
  g.globalCompositeOperation = 'destination-out';
  g.strokeStyle = g.fillStyle = '#000';
  fn(g);
  g.restore();
}

/**
 * A stand-in context for cutting a rim around an arbitrary path-drawing function: every
 * stroke is `2e` wider, every fill is also stroked at `2e`, fillRect also strokeRects at `2e`.
 * Colour, alpha and composite-op changes are ignored so the cut stays destination-out black.
 * Everything else forwards to the real context.
 */
function cutContext(g, rf) {
  const e2 = 2 * rf;
  g.lineWidth = (typeof g.lineWidth === 'number' ? g.lineWidth : 1) + e2;
  const halo = (fn) => { g.save(); g.lineWidth = e2; fn(); g.restore(); };
  const over = {
    fill: (...a) => { g.fill(...a); halo(() => (a[0] && typeof a[0] === 'object' ? g.stroke(a[0]) : g.stroke())); },
    fillRect: (x, y, w, h) => { g.fillRect(x, y, w, h); halo(() => g.strokeRect(x, y, w, h)); },
  };
  const ignore = new Set(['strokeStyle', 'fillStyle', 'globalCompositeOperation', 'globalAlpha']);
  return new Proxy({}, {
    get(_, p) {
      if (Object.prototype.hasOwnProperty.call(over, p)) return over[p];
      if (p === 'lineWidth') return g.lineWidth - e2;
      const v = g[p];
      return typeof v === 'function' ? v.bind(g) : v;
    },
    set(_, p, v) {
      if (p === 'lineWidth') g.lineWidth = v + e2;
      else if (!ignore.has(p)) g[p] = v;
      return true;
    },
  });
}

const noCut = () => {};

/**
 * Draw one figure straight onto `g`, cuts included. Callers who need the rims to stay
 * transparent must give a context whose canvas holds only figures (a layer); `draw()` does
 * that for you.
 *
 * opts: CTC's DrawOpts (color, arm, mega, megaColor, book, phone, phoneRot, swirl, laptop,
 * chair, chairColor, desk, deskColor, screenColor, cane, paddle, time) plus
 * rim (CSS px, default 2; 0 = off), scale (figure units → CSS px, default 1), dpr (default 1),
 * order ('rim' | 'leremy'), cutFirst, and prop(g, e, cut): the app's own prop, called once
 * after the near arm's cut and before its fill. `e` is the rim in figure units (0 when off);
 * `cut(pathFn)` calls `pathFn(c)` with a cutting context `c` — draw the prop's path on `c`
 * and its rim is erased around it (a no-op when rims are off).
 */
export function drawFigure(g, j, cfg = CFG, opts = {}) {
  const color = opts.color || DEFAULT_COLOR.light;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = color;
  g.fillStyle = color;

  const rf = rimUnits(opts);
  const fr = opts.arm === 'L' ? 'L' : 'R', bk = fr === 'R' ? 'L' : 'R';
  let drawn = false;   // has any part been drawn yet? (the first part cuts only with cutFirst)

  const part = (fill, cutFn, discs = [], lw = 0) => {
    if (rf > 0 && (drawn || opts.cutFirst)) cutRegion(g, cfg, rf, discs, lw, cutFn);
    fill();
    drawn = true;
  };
  const propCut = (pathFn) => cutRegion(g, cfg, rf, [], 0, (x) => pathFn(cutContext(x, rf)));
  // a built-in prop: rimmed by re-running its own drawing on a cutting context
  const prop = (fn) => part(() => fn(g), (x) => fn(cutContext(x, rf)));

  const legW = cfg.legW, armW = cfg.armW;
  const leg = (s, w) => { capsule(g, j['hip' + s], j['k' + s], w); capsule(g, j['k' + s], j['f' + s], w); };
  const arm = (s, w) => { capsule(g, j['s' + s], j['e' + s], w); capsule(g, j['e' + s], j['h' + s], w); };
  const nearLegCut = () => {
    for (const [a, b, c, d] of [[j.hipR, j.kR, j.hipL, j.kL], [j.kR, j.fR, j.kL, j.fL]]) {
      if (!parallel(a, b, c, d)) capsule(g, a, b, legW + 2 * rf);
    }
  };
  const nearArmCut = () => {
    const segs = [[j['s' + fr], j['e' + fr], j['s' + bk], j['e' + bk]], [j['e' + fr], j['h' + fr], j['e' + bk], j['h' + bk]]];
    for (const [a, b, c, d] of segs) {
      if (!parallel(a, b, j.P, j.shoulderC) && !parallel(a, b, c, d)) capsule(g, a, b, armW + 2 * rf);
    }
  };
  const head = (r) => { g.beginPath(); g.arc(j.H.x, j.H.y, r, 0, Math.PI * 2); g.fill(); };

  const farLeg = () => part(() => leg('L', legW), () => leg('L', legW + 2 * rf));
  const farArm = () => part(() => arm(bk, armW), () => arm(bk, armW + 2 * rf));
  const torso = () => { drawTorso(g, j, cfg); drawn = true; };   // never cuts
  const nearLeg = () => part(() => leg('R', legW), nearLegCut, [j.hipR], legW);
  const headPart = () => part(() => head(cfg.R), () => head(cfg.R + rf));
  const nearArm = () => {
    if (rf > 0) cutRegion(g, cfg, rf, [j['s' + fr]], armW, nearArmCut);
    if (opts.prop) opts.prop(g, rf, rf > 0 ? propCut : noCut);
    arm(fr, armW);
    drawn = true;
  };

  // office chair sits BEHIND the figure (draw first so the body occludes it)
  if (opts.chair) prop((c) => drawChair(c, j, opts.chairColor || color));

  if (opts.order === 'leremy') {
    // CTC's order. CTC quirk kept for parity: with arm 'L' the right arm is not drawn at all.
    farLeg();
    if (fr !== 'L') farArm();
    torso();
    nearLeg();
    nearArm();
    headPart();
  } else {
    farLeg();
    farArm();
    torso();
    nearLeg();
    headPart();
    nearArm();
  }

  // built-in props, in CTC's order, all over the body
  if (opts.mega) {
    const hand = j['h' + fr], elb = j['e' + fr];
    prop((c) => drawMegaphone(c, hand, elb, j.H, opts.megaColor || MEGA_COLOR));
  }
  const mx = (j.hR.x + j.hL.x) / 2, my = (j.hR.y + j.hL.y) / 2;
  // open book between the hands, tilted for a reading perspective
  if (opts.book) prop((c) => drawBook(c, mx, my, color, -0.24));
  // smartphone cupped low in both hands (doomscrolling)
  if (opts.phone) prop((c) => drawPhone(c, mx, my, color, opts.phoneRot != null ? opts.phoneRot : -0.16));
  // Charlie Brown exhaustion swirl over the head
  if (opts.swirl) prop((c) => drawSwirl(c, j.H, cfg.R, color, opts.time || 0));
  // laptop resting on the knees
  if (opts.laptop) prop((c) => drawLaptop(c, j.kR, j.kL, color));
  // desk in FRONT of the figure (sits over the legs)
  if (opts.desk) prop((c) => drawDesk(c, j, opts.deskColor || color, opts.screenColor));
  // walking cane / paddleball in the right hand
  if (opts.cane) prop((c) => drawCane(c, j, color));
  if (opts.paddle) prop((c) => drawPaddleball(c, j, color, opts.time || 0));
}

// One offscreen surface per target canvas, reused across frames.
const SURFACES = new WeakMap();

/** Make an offscreen `{ canvas, ctx }` (OffscreenCanvas or a DOM canvas), or null with no DOM. */
export function createSurface(w, h) {
  try {
    let oc = null;
    if (typeof OffscreenCanvas !== 'undefined') oc = new OffscreenCanvas(w, h);
    else if (typeof document !== 'undefined') {
      oc = document.createElement('canvas');
      oc.width = w; oc.height = h;
    }
    const o = oc && oc.getContext('2d');
    return o ? { canvas: oc, ctx: o } : null;
  } catch { return null; }
}

function surfaceFor(ctx) {
  const cv = ctx.canvas;
  if (!cv || typeof cv !== 'object' || !(cv.width > 0) || !(cv.height > 0)) return null;
  if (typeof ctx.getTransform !== 'function') return null;
  let s = SURFACES.get(cv);
  if (s === undefined) {
    s = createSurface(cv.width, cv.height);
    SURFACES.set(cv, s);   // a failure is remembered too, so we don't retry every frame
  }
  if (!s) return null;
  if (s.canvas.width !== cv.width || s.canvas.height !== cv.height) {
    s.canvas.width = cv.width; s.canvas.height = cv.height;
  }
  return s;
}

/**
 * Draw a figure (CTC's signature). With rims on (`rim > 0`, the default) and no `cutFirst`,
 * the figure is drawn on an offscreen surface the size of `ctx.canvas` (with ctx's current
 * transform) and composited in one drawImage, so the rim gaps never erase the scene behind.
 * With `rim: 0`, or `cutFirst` (the caller's ctx is already a figures-only layer), it draws
 * straight onto ctx. If ctx has no real canvas or no surface can be made (no DOM, test
 * recorders), it also draws straight onto ctx, and the rims then erase what is beneath.
 */
export function draw(ctx, j, cfg = CFG, opts = {}) {
  if (rimUnits(opts) === 0 || opts.cutFirst) return drawFigure(ctx, j, cfg, opts);
  const s = surfaceFor(ctx);
  if (!s) return drawFigure(ctx, j, cfg, opts);
  const o = s.ctx;
  const m = ctx.getTransform();
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, s.canvas.width, s.canvas.height);
  o.setTransform(m);
  drawFigure(o, j, cfg, opts);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(s.canvas, 0, 0);
  ctx.restore();
}

/**
 * Batched figure draw (from CTC): legs, arms, torso and head as four paths instead of a
 * capsule per segment. Only for a plain monochrome figure with no rims; `canBatch()` is the
 * predicate. Not pixel-identical to `draw()` (round joins instead of overlapping caps), but
 * indistinguishable at crowd size.
 */
export function drawBatched(ctx, j, cfg = CFG, color = DEFAULT_COLOR.light) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  // legs
  ctx.lineWidth = cfg.legW;
  ctx.beginPath();
  ctx.moveTo(j.hipL.x, j.hipL.y); ctx.lineTo(j.kL.x, j.kL.y); ctx.lineTo(j.fL.x, j.fL.y);
  ctx.moveTo(j.hipR.x, j.hipR.y); ctx.lineTo(j.kR.x, j.kR.y); ctx.lineTo(j.fR.x, j.fR.y);
  ctx.stroke();

  // arms
  ctx.lineWidth = cfg.armW;
  ctx.beginPath();
  ctx.moveTo(j.sL.x, j.sL.y); ctx.lineTo(j.eL.x, j.eL.y); ctx.lineTo(j.hL.x, j.hL.y);
  ctx.moveTo(j.sR.x, j.sR.y); ctx.lineTo(j.eR.x, j.eR.y); ctx.lineTo(j.hR.x, j.hR.y);
  ctx.stroke();

  // torso
  ctx.lineWidth = cfg.torsoW;
  ctx.beginPath();
  ctx.moveTo(j.P.x, j.P.y);
  ctx.quadraticCurveTo(j.M.x, j.M.y, j.shoulderC.x, j.shoulderC.y);
  ctx.stroke();

  // head
  ctx.beginPath();
  ctx.arc(j.H.x, j.H.y, cfg.R, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Whether these draw options describe a plain monochrome figure that may take the batched
 * path. Every prop flag, `arm` and the app `prop` hook disqualify it, and so does an explicit
 * `rim > 0` (`drawBatched` never draws rims; an undefined rim keeps CTC's behaviour).
 */
export function canBatch(opts = {}) {
  if (typeof opts.rim === 'number' && opts.rim > 0) return false;
  return !(
    opts.mega || opts.book || opts.phone || opts.swirl || opts.laptop ||
    opts.chair || opts.desk || opts.cane || opts.paddle || opts.arm || opts.prop
  );
}

/**
 * A puff of smoke: soft blobs scattered around (x, y), growing with `spread` and fading with
 * `alpha`. Deterministic from `seed`; `t` (seconds) drifts the puffs. `color` (optional,
 * trailing) defaults to the `colors.textMuted` neutral.
 */
export function drawSmoke(ctx, x, y, spread, alpha, seed, t, color = SMOKE_COLOR) {
  if (!(alpha > 0) || !(spread > 0)) return;
  const N = 9;
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < N; i++) {
    const a = ((seed * 37 + i * 61) % 360) * D;          // deterministic angle
    const rad = 0.35 + (((seed * 13 + i * 29) % 100) / 100) * 0.65;
    const drift = Math.sin(t * (0.7 + i * 0.13) + i) * spread * 0.14;
    const px = x + Math.cos(a) * spread * rad + drift;
    const py = y - Math.abs(Math.sin(a)) * spread * rad * 0.85 - spread * 0.2;
    const pr = spread * (0.26 + rad * 0.3);
    ctx.globalAlpha = Math.min(1, alpha) * (0.4 + rad * 0.45);
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Ground shadow: a flat ellipse. Default colour is skyblue-950 at 10%. */
export function drawShadow(ctx, cx, groundY, w, color = SHADOW_COLOR) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, groundY, w, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
