import { CFG } from './rig.js';
import { drawFigure, createSurface as defaultCreateSurface } from './draw.js';

const IDENTITY = [1, 0, 0, 1, 0, 0];

/**
 * A shared offscreen layer for crowds (up to ~100 rimmed Bobits). Use this for crowds; `draw`
 * alone is for single figures. `begin()` clears the queue and the layer, `add(joints, cfg,
 * opts & { groundY })` queues a figure, and `end()` draws them back to front (ascending
 * `groundY`, stable for ties) onto the layer with `cutFirst: true` and a default `rim` of 1
 * (an explicit `rim`, including 0, wins), then composites onto `canvas` with one drawImage.
 * The layer's transform is copied from the main context at `end()`, so a dpr transform set
 * there applies. The layer follows `canvas.width/height`.
 *
 * Shadows are the caller's job: draw them on the main canvas before `end()`.
 *
 * Without a usable offscreen surface (no DOM) figures draw straight onto the main context,
 * where rims erase what is beneath.
 *
 * `createSurface(w, h) -> { canvas, ctx } | null` is injectable (tests, custom surfaces).
 */
export function createLayer(canvas, { createSurface = defaultCreateSurface } = {}) {
  let queue = [];
  let surface;   // undefined = not tried yet, null = unavailable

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
    if (!s) return;
    s.ctx.setTransform(...IDENTITY);
    s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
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
      const main = canvas.getContext('2d');
      const s = surfaceNow();
      const target = s ? s.ctx : main;
      if (s) s.ctx.setTransform(main.getTransform());
      queue.sort((a, b) => ((a.opts.groundY || 0) - (b.opts.groundY || 0)) || a.n - b.n);
      for (const f of queue) {
        drawFigure(target, f.joints, f.cfg, { ...f.opts, cutFirst: true, rim: f.opts.rim === undefined ? 1 : f.opts.rim });
      }
      queue = [];
      if (!s) return;
      main.save();
      main.setTransform(...IDENTITY);
      main.drawImage(s.canvas, 0, 0);
      main.restore();
    },
  };
}
