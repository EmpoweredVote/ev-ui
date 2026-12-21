import { describe, it, expect, afterEach } from 'vitest';
import { CFG, REST, computePose } from './rig.js';
import { LOOPS } from './poses.js';
import { rec, logHash } from './testRecorder.js';
import golden from './fixtures/leremy-golden.json';
import {
  draw, drawFigure, drawShadow, drawSmoke, drawBatched, canBatch, roundRectPath, DEFAULT_COLOR,
} from './draw.js';

// CTC's old colours, passed explicitly so the goldens (made with CTC defaults) still match.
const OLD = { color: '#172B4D', megaColor: '#FFD426' };
const f3 = (n) => n.toFixed(3);
const pt = (p) => `${f3(p.x)},${f3(p.y)}`;

// Split a call log into destination-out "cut blocks". A clipped cut (and a prop's cut) is
// save()d: its block runs from that save() (so its joint-disc clips are included) to the
// restore() that closes it. An unclipped body cut has no save/restore: its block runs from
// the destination-out switch to the switch back. Strokes are listed by the lineWidth in
// force, tracking save/restore.
function cutBlocks(log) {
  const blocks = [];
  const saves = [];
  let cur = null;
  log.forEach((op, i) => {
    if (op === 'save()') saves.push(i);
    if (op === 'globalCompositeOperation="destination-out"' && !cur) {
      const prev = log[i - 1] || '';
      cur = prev === 'save()' || prev.startsWith('clip(')
        ? { start: saves.at(-1), depth: saves.length }
        : { start: i, open: true };
    } else if (cur && cur.open && op.startsWith('globalCompositeOperation=')) {
      blocks.push({ ops: log.slice(cur.start, i + 1), start: cur.start, end: i }); cur = null;
    }
    if (op === 'restore()') {
      saves.pop();
      if (cur && !cur.open && saves.length < cur.depth) { blocks.push({ ops: log.slice(cur.start, i + 1), start: cur.start, end: i }); cur = null; }
    }
  });
  for (const b of blocks) {
    b.strokes = [];
    const stack = [];
    let lw = null;
    for (const op of b.ops) {
      if (op === 'save()') stack.push(lw);
      if (op === 'restore()') lw = stack.pop();
      if (op.startsWith('lineWidth=')) lw = Number(op.slice(10));
      if (op === 'stroke()') b.strokes.push(lw);
    }
    b.clips = b.ops.filter((o) => o.startsWith('clip(')).length;
    b.fills = b.ops.filter((o) => o === 'fill()').length;
  }
  return blocks;
}

const run = (j, opts, fn = draw) => { const c = rec(); fn(c, j, CFG, opts); return c.log; };

describe('parity with CTC (rim 0, Leremy order, old colours)', () => {
  it('every golden draw key hashes to the stored SHA-1', () => {
    const keys = Object.keys(golden.draws).filter((k) => k.startsWith('draw|'));
    expect(keys.length).toBe(40);
    for (const key of keys) {
      const [, poseName, tStr, oStr] = key.split('|');
      const t = Number(tStr);
      const pose = poseName === 'REST' ? REST : LOOPS[poseName].frame(t);
      const opts = { ...JSON.parse(oStr), time: t, rim: 0, order: 'leremy', ...OLD };
      expect(logHash(run(computePose(pose), opts)), key).toBe(golden.draws[key]);
    }
  });

  it('drawShadow, drawSmoke and drawBatched match with the old colours passed', () => {
    const s = golden.drawInputs.drawShadow;
    let c = rec(); drawShadow(c, s.cx, s.groundY, s.w, s.color);
    expect(logHash(c.log)).toBe(golden.draws.drawShadow);
    c = rec(); drawShadow(c, s.cx, s.groundY, s.w, 'rgba(23,43,77,0.10)');
    expect(logHash(c.log)).toBe(golden.draws['drawShadow|defaultColor']);

    const m = golden.drawInputs.drawSmoke;
    c = rec(); drawSmoke(c, m.x, m.y, m.spread, m.alpha, m.seed, m.t, '#8A8F98');
    expect(logHash(c.log)).toBe(golden.draws.drawSmoke);

    c = rec(); drawBatched(c, computePose(REST), CFG, '#172B4D');
    expect(logHash(c.log)).toBe(golden.draws['drawBatched|REST']);
    c = rec(); drawBatched(c, computePose(LOOPS.greet.frame(0.7)), CFG, '#0A7');
    expect(logHash(c.log)).toBe(golden.draws['drawBatched|greet|0.7|#0A7']);
  });

  it('swaps the default colours for tokens', () => {
    expect(DEFAULT_COLOR).toEqual({ light: '#00657C', dark: '#59B0C4' });
    const log = run(computePose(REST), { rim: 0 });
    expect(log).toContain('strokeStyle="#00657C"');
    let c = rec(); drawBatched(c, computePose(REST));
    expect(c.log).toContain('strokeStyle="#00657C"');
    c = rec(); drawSmoke(c, 0, 0, 10, 1, 1, 0);
    expect(c.log).toContain('fillStyle="#718096"');   // colors.textMuted
    c = rec(); drawShadow(c, 0, 0, 10);
    expect(c.log).toContain('fillStyle="rgba(30,56,61,0.1)"');   // skyblue-950 at 10%
    c = rec(); drawFigure(c, computePose(REST), CFG, { rim: 0, mega: true });
    expect(c.log).toContain('fillStyle="#FED12E"');
  });

  it('canBatch: props and the app prop hook disqualify; card is gone', () => {
    expect(canBatch({})).toBe(true);
    expect(canBatch({ book: true })).toBe(false);
    expect(canBatch({ prop: () => {} })).toBe(false);
    expect(canBatch({ card: true })).toBe(true);
    expect(canBatch({ rim: 2 })).toBe(false);
    expect(canBatch({ rim: 0 })).toBe(true);
  });

  it('exports roundRectPath', () => {
    const c = rec(); roundRectPath(c, 0, 0, 10, 10, 2);
    expect(c.log[0]).toBe('beginPath()');
    expect(c.log.at(-1)).toBe('closePath()');
  });
});

describe('rims', () => {
  const restJ = computePose(REST);

  it('rim 2 at scale 1 issues destination-out cuts, never the torso', () => {
    const log = run(restJ, { rim: 2 });
    const blocks = cutBlocks(log);
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) {
      expect(b.ops.some((o) => o.startsWith('quadraticCurveTo('))).toBe(false);
      expect(b.strokes).not.toContain(CFG.torsoW + 4);
    }
  });

  it('at REST no near-limb cut is issued (every near segment hits the 22° skip)', () => {
    const blocks = cutBlocks(run(restJ, { rim: 2 }));
    // far arm (whole limb), head. The near leg's and near arm's cuts would stroke nothing, so
    // they are skipped outright: no save, no clip.
    expect(blocks.map((b) => [b.strokes, b.clips, b.fills])).toEqual([
      [[CFG.armW + 4, CFG.armW + 4], 0, 0],
      [[], 0, 1],
    ]);
    expect(run(restJ, { rim: 2 }).some((o) => o.startsWith('clip('))).toBe(false);
    // cutFirst adds only the far leg's cut in front
    const first = cutBlocks(run(restJ, { rim: 2, cutFirst: true }));
    expect(first[0].strokes).toEqual([CFG.legW + 4, CFG.legW + 4]);
    expect(first.slice(1).map((b) => b.strokes)).toEqual([[CFG.armW + 4, CFG.armW + 4], []]);
  });

  it('head cut is an arc of radius R + e', () => {
    const blocks = cutBlocks(run(restJ, { rim: 2 }));
    expect(blocks[1].ops).toContain(`arc(${pt(restJ.H)},${f3(CFG.R + 2)},0.000,${f3(Math.PI * 2)})`);
  });

  it('raised right arm: near-arm cut issued at armW + 2e where not parallel to the far arm', () => {
    // armRU 150 with a straight forearm lies within 22° of the far arm's line (165° apart),
    // so both segments skip; bend the forearm out and that segment's cut is issued.
    const straight = cutBlocks(run(computePose({ ...REST, armRU: 150, armRF: 150 }), { rim: 2 }));
    expect(straight.at(-1).strokes).toEqual([]);
    const j = computePose({ ...REST, armRU: 150, armRF: 100 });
    const blocks = cutBlocks(run(j, { rim: 2 }));
    const near = blocks.at(-1);
    expect(near.clips).toBe(1);
    expect(near.strokes).toEqual([CFG.armW + 4]);
    expect(near.ops).toContain(`moveTo(${pt(j.eR)})`);
    // the joint-disc exclusion radius is torsoW/2 + armW/2 + e
    expect(near.ops).toContain(`arc(${pt(j.sR)},${f3(CFG.torsoW / 2 + CFG.armW / 2 + 2)},0.000,${f3(Math.PI * 2)})`);
  });

  it('an opaque hex colour cuts without style swaps; any other colour cuts in #000', () => {
    const j = computePose({ ...REST, armRU: 150, armRF: 100 });
    const swaps = (color) => run(j, { rim: 2, color }).filter((o) => o === 'strokeStyle="#000"').length;
    expect(swaps('#00657C')).toBe(0);
    expect(swaps('#abc')).toBe(0);
    expect(swaps('rgba(0,101,124,0.5)')).toBeGreaterThan(0);
    // and every unclipped cut switches the composite op back to what it was
    const log = run(j, { rim: 2, color: 'rgba(0,101,124,0.5)' });
    const ops = log.filter((o) => o.startsWith('globalCompositeOperation='));
    expect(ops.filter((o) => o.endsWith('"source-over"')).length).toBe(ops.filter((o) => o.endsWith('"destination-out"')).length - 1);
  });

  it('rim 0 issues no cuts at all', () => {
    const log = run(computePose({ ...REST, armRU: 150, armRF: 100 }), { rim: 0, cutFirst: true, book: true });
    expect(log.some((o) => o.includes('destination-out'))).toBe(false);
  });
});

describe('rim width (Review Focus 1, 5)', () => {
  // half the extra width of the far-arm cut, in figure units
  const ext = (opts) => (cutBlocks(run(computePose(REST), opts))[0].strokes[0] - CFG.armW) / 2;

  it('is max(rim, 1/dpr) / scale in figure units', () => {
    expect(ext({ rim: 2, scale: 1 })).toBeCloseTo(2, 9);
    expect(ext({ rim: 1, scale: 0.5 })).toBeCloseTo(2, 9);
  });

  it('crowd scale 0.18, rim 1, dpr 1 still cuts 1 device px', () => {
    expect(ext({ rim: 1, scale: 0.18, dpr: 1 }) * 0.18 * 1).toBeCloseTo(1, 9);
  });

  it('scale 2, rim 2 is exactly 2 CSS px, not 4', () => {
    expect(ext({ rim: 2, scale: 2 }) * 2).toBeCloseTo(2, 9);
  });

  it('dpr 2 gives the same CSS width as dpr 1; sub-pixel rims floor at 1 device px', () => {
    expect(ext({ rim: 1, scale: 1, dpr: 2 })).toBeCloseTo(ext({ rim: 1, scale: 1, dpr: 1 }), 9);
    expect(ext({ rim: 0.25, scale: 1, dpr: 2 }) * 2).toBeCloseTo(1, 9);
  });
});

describe('draw order', () => {
  const j = computePose(REST);
  const headArc = `arc(${pt(j.H)},${f3(CFG.R)},0.000,${f3(Math.PI * 2)})`;

  it('default order draws the near arm after the head', () => {
    const log = run(j, { rim: 0 });
    expect(log.lastIndexOf(`moveTo(${pt(j.sR)})`)).toBeGreaterThan(log.indexOf(headArc));
    expect(log.indexOf(`moveTo(${pt(j.sL)})`)).toBeLessThan(log.indexOf(headArc));
  });

  it("order 'leremy' draws the head last", () => {
    const log = run(j, { rim: 0, order: 'leremy' });
    expect(log.indexOf(headArc)).toBe(log.length - 2);
    expect(log.at(-1)).toBe('fill()');
  });

  it("arm 'L' makes the left arm the near arm", () => {
    const log = run(j, { rim: 0, arm: 'L' });
    expect(log.lastIndexOf(`moveTo(${pt(j.sL)})`)).toBeGreaterThan(log.indexOf(headArc));
    expect(log.indexOf(`moveTo(${pt(j.sR)})`)).toBeLessThan(log.indexOf(headArc));
  });

  it('chair is drawn first, megaphone after the near arm', () => {
    const log = run(j, { rim: 0, chair: true, mega: true });
    const firstLimb = log.indexOf(`moveTo(${pt(j.hipL)})`);
    expect(log.indexOf('save()')).toBeLessThan(firstLimb);   // chair's save
    const nearArm = log.lastIndexOf(`moveTo(${pt(j.sR)})`);
    expect(log.indexOf('fillStyle="#FED12E"')).toBeGreaterThan(nearArm);
  });
});

describe('prop hook', () => {
  it('is called once, after the near arm cut and before its fill, with e > 0', () => {
    const j = computePose({ ...REST, armRU: 150, armRF: 100 });
    const calls = [];
    const c = rec();
    draw(c, j, CFG, { rim: 2, prop: (g, e, cut) => calls.push({ g, e, cut, at: g.log.length }) });
    expect(calls.length).toBe(1);
    const { g, e, at } = calls[0];
    expect(g).toBe(c);
    expect(e).toBeCloseTo(2, 9);
    const near = cutBlocks(c.log).at(-1);
    expect(near.clips).toBe(1);
    expect(near.end).toBeLessThan(at);
    expect(c.log.indexOf(`moveTo(${pt(j.sR)})`, at)).toBeGreaterThan(at);   // near arm fill after
  });

  it('cut() re-runs the path in destination-out, strokes widened by 2e, fills also stroked at 2e', () => {
    const j = computePose(REST);
    const c = rec();
    draw(c, j, CFG, {
      rim: 2,
      prop: (g, e, cut) => {
        const path = (x) => {
          x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.lineTo(10, 0); x.stroke();
          x.beginPath(); x.arc(0, 0, 5, 0, 1); x.fill();
        };
        cut(path);
        path(g);
      },
    });
    const b = cutBlocks(c.log).find((x) => x.ops.includes('arc(0.000,0.000,5.000,0.000,1.000)'));
    expect(b.strokes).toEqual([7, 4]);
    expect(b.fills).toBe(1);
    expect(b.ops).not.toContain('strokeStyle="#00657C"');
  });

  it('with rim 0 it gets e = 0 and a no-op cut', () => {
    const c = rec();
    let got;
    draw(c, computePose(REST), CFG, { rim: 0, prop: (g, e, cut) => { got = e; cut(() => { throw new Error('ran'); }); } });
    expect(got).toBe(0);
    expect(c.log.some((o) => o.includes('destination-out'))).toBe(false);
  });

  it("propLayer 'under' (default) and 'over': call position", () => {
    const j = computePose({ ...REST, armRU: 150, armRF: 100 });
    const at = (extra) => {
      const c = rec();
      let pos = -1, args = null;
      draw(c, j, CFG, { rim: 2, mega: true, ...extra, prop: (g, e, cut) => { pos = g.log.length; args = [g, e, cut]; } });
      return { log: c.log, pos, args, c };
    };
    const near = (log) => log.lastIndexOf(`moveTo(${pt(j.sR)})`);   // near arm fill (last limb)
    const head = (log) => log.lastIndexOf(`arc(${pt(j.H)},${f3(CFG.R)},0.000,6.283)`);
    const mega = (log) => log.indexOf('fillStyle="#FED12E"');

    for (const u of [at({}), at({ propLayer: 'under' })]) {
      expect(u.pos).toBeLessThan(near(u.log));
      expect(u.pos).toBeGreaterThan(head(u.log));   // rim order: head before near arm
    }
    const o = at({ propLayer: 'over' });
    expect(o.pos).toBeGreaterThan(near(o.log));
    expect(o.pos).toBeGreaterThan(head(o.log));
    expect(o.pos).toBeLessThan(mega(o.log));   // where built-in props start, before them
    expect(o.args[0]).toBe(o.c);
    expect(o.args[1]).toBeCloseTo(2, 9);
    expect(typeof o.args[2]).toBe('function');
    // 'over' cut erases against the finished figure
    const c = rec();
    draw(c, j, CFG, { rim: 2, propLayer: 'over', prop: (g, e, cut) => cut((x) => { x.beginPath(); x.arc(0, 0, 5, 0, 1); x.fill(); }) });
    const b = cutBlocks(c.log).at(-1);
    expect(b.ops).toContain('arc(0.000,0.000,5.000,0.000,1.000)');
    expect(b.start).toBeGreaterThan(near(c.log));
  });

  it('built-in props get rims (book page stroke widened by 2e)', () => {
    const blocks = cutBlocks(run(computePose(REST), { rim: 2, book: true }));
    const book = blocks.at(-1);
    expect(book.strokes).toContain(3.5 + 4);
    expect(book.fills).toBe(1);
  });
});

describe('offscreen surface', () => {
  afterEach(() => { delete globalThis.OffscreenCanvas; });

  it('rim > 0 on a real canvas draws to a reused offscreen surface and composites once', () => {
    const made = [];
    globalThis.OffscreenCanvas = class {
      constructor(w, h) { this.width = w; this.height = h; this.ctx = rec(); made.push(this); }
      getContext() { return this.ctx; }
    };
    const m = { a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 };
    const images = [];
    const target = {
      canvas: { width: 200, height: 100 },
      getTransform: () => m,
      setTransform() {}, save() {}, restore() {},
      drawImage: (...a) => images.push(a),
    };
    draw(target, computePose(REST), CFG, { rim: 2 });
    draw(target, computePose(REST), CFG, { rim: 2 });
    expect(made.length).toBe(1);
    expect(images.length).toBe(2);
    expect(images[0][0]).toBe(made[0]);
    const log = made[0].ctx.log;
    expect(log).toContain('setTransform({"a":2,"b":0,"c":0,"d":2,"e":10,"f":20})');
    expect(log).toContain('clearRect(0.000,0.000,200.000,100.000)');
    expect(log).toContain('globalCompositeOperation="destination-out"');
  });

  it('falls back to drawing directly when the context has no real canvas', () => {
    const c = rec();
    draw(c, computePose(REST), CFG, { rim: 2 });
    expect(c.log).toContain('globalCompositeOperation="destination-out"');
  });
});
