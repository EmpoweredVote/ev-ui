import { describe, it, expect } from 'vitest';
import { CFG, REST, computePose } from './rig.js';
import { rec } from './testRecorder.js';
import { drawFigure } from './draw.js';
import { createLayer } from './layer.js';

const j = computePose(REST);

function setup(w = 200, h = 100) {
  const main = rec();
  const canvas = { width: w, height: h, getContext: () => main };
  const surf = rec();
  const sc = { width: w, height: h };
  surf.canvas = sc;
  surf.log.length = 0;
  const made = [];
  const createSurface = (cw, ch) => { made.push([cw, ch]); sc.width = cw; sc.height = ch; return { canvas: sc, ctx: surf }; };
  return { main, canvas, surf, sc, made, layer: createLayer(canvas, { createSurface }) };
}

const colorsDrawn = (log) => log.filter((l) => l.startsWith('strokeStyle=')).map((l) => l.slice(12)).filter((c) => c !== '"#000"');

describe('createLayer', () => {
  it('draws figures back to front by groundY (stable for ties)', () => {
    const { layer, surf } = setup();
    layer.begin();
    layer.add(j, CFG, { color: '#c', groundY: 50 });
    layer.add(j, CFG, { color: '#a', groundY: 10 });
    layer.add(j, CFG, { color: '#b', groundY: 50 });
    layer.add(j, CFG, { color: '#z', groundY: 5 });
    layer.end();
    const seq = colorsDrawn(surf.log).filter((c, i, a) => c !== a[i - 1]);
    expect(seq.slice(0, 4).map((c) => JSON.parse(c))).toEqual(['#z', '#a', '#c', '#b']);
  });

  it('end() composites with exactly one drawImage at identity, inside save/restore', () => {
    const { layer, main, sc } = setup();
    layer.begin();
    layer.add(j, CFG, { groundY: 1 });
    layer.add(j, CFG, { groundY: 2 });
    layer.end();
    expect(main.log.filter((l) => l.startsWith('drawImage')).length).toBe(1);
    expect(main.log.filter((l) => l !== 'getTransform()')).toEqual(['save()', 'setTransform(1.000,0.000,0.000,1.000,0.000,0.000)', 'drawImage(' + JSON.stringify(sc) + ',0.000,0.000)', 'restore()']);
  });

  it('defaults rim to 1 and honours an explicit rim (including 0)', () => {
    const ref = (rim) => { const r = rec(); drawFigure(r, j, CFG, { cutFirst: true, rim }); return r.log; };
    const run = (opts) => {
      const { layer, surf } = setup();
      layer.begin(); layer.add(j, CFG, { groundY: 0, ...opts }); layer.end();
      return surf.log.filter((l) => !/^(clearRect|setTransform)/.test(l));
    };
    expect(run({})).toEqual(ref(1));
    expect(run({ rim: 3 })).toEqual(ref(3));
    expect(run({ rim: 0 })).toEqual(ref(0));
  });

  it('begin() clears the offscreen at identity and end() copies the main transform', () => {
    const { layer, surf } = setup();
    layer.begin();
    expect(surf.log.slice(0, 2)).toEqual(['setTransform(1.000,0.000,0.000,1.000,0.000,0.000)', 'clearRect(0.000,0.000,200.000,100.000)']);
    layer.add(j, CFG, { groundY: 0 });
    layer.end();
    expect(surf.log.some((l) => l.startsWith('setTransform({'))).toBe(true);
  });

  it('begin() drops anything queued before', () => {
    const { layer, surf } = setup();
    layer.begin(); layer.add(j, CFG, { color: '#old', groundY: 0 });
    layer.begin(); layer.end();
    expect(colorsDrawn(surf.log)).toEqual([]);
  });

  it('resizes the offscreen when the main canvas size changes', () => {
    const { layer, canvas, sc } = setup(200, 100);
    layer.begin(); layer.end();
    canvas.width = 400; canvas.height = 300;
    layer.begin();
    expect([sc.width, sc.height]).toEqual([400, 300]);
  });

  it('falls back to drawing on the main context when no surface can be made', () => {
    const main = rec();
    const layer = createLayer({ width: 10, height: 10, getContext: () => main }, { createSurface: () => null });
    layer.begin(); layer.add(j, CFG, { groundY: 0 }); layer.end();
    expect(main.log.length).toBeGreaterThan(0);
    expect(main.log.some((l) => l.startsWith('drawImage'))).toBe(false);
  });
});
