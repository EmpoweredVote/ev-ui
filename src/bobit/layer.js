import { CFG } from './rig.js';
import { drawFigure, createSurface as defaultCreateSurface } from './draw.js';

const IDENTITY = [1, 0, 0, 1, 0, 0];

// target.setTransform(m x t): m a DOMMatrix-like {a..f}, t an [a, b, c, d, e, f] array or {a..f}.
function setProduct(target, m, t) {
  const [a, b, c, d, e, f] = Array.isArray(t) ? t : [t.a, t.b, t.c, t.d, t.e, t.f];
  target.setTransform(
    m.a * a + m.c * b, m.b * a + m.d * b,
    m.a * c + m.c * d, m.b * c + m.d * d,
    m.a * e + m.c * f + m.e, m.b * e + m.d * f + m.f,
  );
}

// A transform's uniform scale (figure units to CSS px): sqrt(|ad - bc|).
function transformScale(t) {
  const [a, b, c, d] = Array.isArray(t) ? t : [t.a, t.b, t.c, t.d];
  return Math.sqrt(Math.abs(a * d - b * c)) || 1;
}

/**
 * A shared offscreen layer for crowds (up to ~100 rimmed Bobits). Use this for crowds; `draw`
 * alone is for single figures. Call `begin()` every frame: it clears the queue and the layer
 * (when it may hold pixels), `add(joints, cfg, opts & { groundY })` queues a figure, and `end()` draws them
 * back to front (ascending `groundY`, stable for ties) onto the layer with `cutFirst: true`
 * and a default `rim` of 1 (an explicit `rim`, including 0, wins), then composites onto
 * `canvas` with one drawImage (none for an empty queue).
 * The layer's transform is copied from the main context at `end()`, so a dpr transform set
 * there applies. The layer follows `canvas.width/height`.
 *
 * `opts.transform` (optional): the figure's own transform, `[a, b, c, d, e, f]` or a
 * DOMMatrix-like `{a..f}`, in CSS px, applied on top of the layer's (main) transform. With it,
 * give joints in figure units (e.g. `computePose(pose)`); rims stay `rim` CSS px because
 * `scale` defaults to the transform's own scale, `sqrt(|ad - bc|)` (an explicit `scale` wins). Built-in props then draw at the figure's own scale, inside the layer.
 *
 * Shadows are the caller's job: draw them on the main canvas before `end()`.
 *
 * Without a usable offscreen surface (no DOM) figures draw straight onto the main context,
 * where rims erase what is beneath. A caller whose canvas is still empty when `end()` runs
 * can choose that on purpose (`createSurface: () => null`): no offscreen clear, no composite,
 * no flush. It then paints what lies behind the figures (shadows) after `end()` with
 * `globalCompositeOperation = 'destination-over'`, in reverse order, for the same picture.
 *
 * `createSurface(w, h) -> { canvas, ctx } | null` is injectable (tests, custom surfaces).
 */
export function createLayer(canvas, { createSurface = defaultCreateSurface } = {}) {
  let queue = [];
  let surface;   // undefined = not tried yet, null = unavailable
  let dirty = true;   // may the surface hold pixels? (an empty frame then skips its clear)

  function surfaceNow() {
    if (surface === undefined) surface = createSurface(canvas.width, canvas.height);
    if (surface && (surface.canvas.width !== canvas.width || surface.canvas.height !== canvas.height)) {
      surface.canvas.width = canvas.width;
      surface.canvas.height = canvas.height;
    }
    return surface;
  }

  function clear() {
    const s = surfaceNow();
    if (!s || !dirty) return;
    s.ctx.setTransform(...IDENTITY);
    s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
    dirty = false;
  }

  return {
    begin() {
      queue = [];
      clear();
    },
    add(joints, cfg = CFG, opts = {}) {
      queue.push({ joints, cfg, opts, n: queue.length });
    },
    end() {
      // Nothing queued: the surface is still clear, so there is nothing to composite.
      if (!queue.length) return;
      const main = canvas.getContext('2d');
      const s = surfaceNow();
      const target = s ? s.ctx : main;
      const m = main.getTransform();
      if (s) s.ctx.setTransform(m);
      queue.sort((a, b) => ((a.opts.groundY || 0) - (b.opts.groundY || 0)) || a.n - b.n);
      let moved = false;   // is target under a figure's own transform?
      for (const f of queue) {
        const t = f.opts.transform;
        if (t) { setProduct(target, m, t); moved = true; }
        else if (moved) { target.setTransform(m); moved = false; }
        const o = { ...f.opts, cutFirst: true, rim: f.opts.rim === undefined ? 1 : f.opts.rim };
        if (t && o.scale == null) o.scale = transformScale(t);
        drawFigure(target, f.joints, f.cfg, o);
      }
      if (moved) target.setTransform(m);
      queue = [];
      if (!s) return;
      dirty = true;
      main.save();
      main.setTransform(...IDENTITY);
      main.drawImage(s.canvas, 0, 0);
      main.restore();
    },
  };
}
