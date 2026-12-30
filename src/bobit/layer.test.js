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

  it('opts.transform draws that figure under main x transform; plain figures stay at main', () => {
    const { layer, main, surf } = setup();
    main.getTransform = () => ({ a: 2, b: 0, c: 0, d: 2, e: 10, f: 0 });
    layer.begin();
    layer.add(j, CFG, { color: '#a', groundY: 1, transform: [-0.5, 0, 0, 0.5, 100, 40] });
    layer.add(j, CFG, { color: '#b', groundY: 2 });
    layer.add(j, CFG, { color: '#c', groundY: 3, transform: { a: 1, b: 0, c: 0, d: 1, e: 5, f: 6 } });
    layer.end();
    const tf = surf.log.filter((l) => l.startsWith('setTransform('));
    expect(tf).toEqual([
      'setTransform(1.000,0.000,0.000,1.000,0.000,0.000)',   // begin(): clear at identity
      'setTransform({"a":2,"b":0,"c":0,"d":2,"e":10,"f":0})', // end(): the main transform
      'setTransform(-1.000,0.000,0.000,1.000,210.000,80.000)',
      'setTransform({"a":2,"b":0,"c":0,"d":2,"e":10,"f":0})', // back to main for #b
      'setTransform(2.000,0.000,0.000,2.000,20.000,12.000)',
      'setTransform({"a":2,"b":0,"c":0,"d":2,"e":10,"f":0})', // and back to main at the end
    ]);
    // each figure is drawn after its own transform
    const at = (c) => surf.log.indexOf(`strokeStyle="${c}"`);
    expect(at('#a')).toBeGreaterThan(surf.log.indexOf(tf[2]));
    expect(at('#b')).toBeGreaterThan(surf.log.indexOf(tf[3], surf.log.indexOf(tf[2])));
    expect(at('#c')).toBeGreaterThan(surf.log.indexOf(tf[4]));
  });

  it('a transform without scale defaults scale to sqrt|det| (rim stays in screen px)', () => {
    const run = (opts) => {
      const { layer, surf } = setup();
      layer.begin(); layer.add(j, CFG, { groundY: 0, ...opts }); layer.end();
      return surf.log;
    };
    const widths = (log) => log.filter((l) => l.startsWith('lineWidth='));
    const ref = run({ transform: [0.18, 0, 0, 0.18, 5, 6], scale: 0.18 });
    expect(run({ transform: [0.18, 0, 0, 0.18, 5, 6] })).toEqual(ref);
    // mirrored, as a DOMMatrix-like object: same rim width
    expect(widths(run({ transform: { a: -0.18, b: 0, c: 0, d: 0.18, e: 5, f: 6 } }))).toEqual(widths(ref));
    // an explicit scale still wins
    expect(widths(run({ transform: [0.18, 0, 0, 0.18, 5, 6], scale: 1 }))).toEqual(widths(run({ scale: 1 })));
  });

    it('without a surface, transformed figures leave the main transform as it was', () => {
    const main = rec();
    main.getTransform = () => ({ a: 1.5, b: 0, c: 0, d: 1.5, e: 0, f: 0 });
    const layer = createLayer({ width: 10, height: 10, getContext: () => main }, { createSurface: () => null });
    layer.begin(); layer.add(j, CFG, { groundY: 0, transform: [2, 0, 0, 2, 3, 4] }); layer.end();
    const tf = main.log.filter((l) => l.startsWith('setTransform('));
    expect(tf).toEqual(['setTransform(3.000,0.000,0.000,3.000,4.500,6.000)', 'setTransform({"a":1.5,"b":0,"c":0,"d":1.5,"e":0,"f":0})']);
  });

  it('an empty layer skips the composite, and begin() skips a clear it does not need', () => {
    const { layer, main, surf } = setup();
    const clears = () => surf.log.filter((l) => l.startsWith('clearRect')).length;
    layer.begin(); layer.end();
    expect(main.log.some((l) => l.startsWith('drawImage'))).toBe(false);
    expect(clears()).toBe(1);   // the first begin() clears: the surface is new to us
    layer.begin(); layer.end();
    expect(clears()).toBe(1);   // nothing was drawn since, so no clear
    layer.begin(); layer.add(j, CFG, { groundY: 0 }); layer.end();
    expect(main.log.filter((l) => l.startsWith('drawImage')).length).toBe(1);
    layer.begin();
    expect(clears()).toBe(2);   // figures were drawn, so this one clears
  });

  it('falls back to drawing on the main context when no surface can be made', () => {
    const main = rec();
    const layer = createLayer({ width: 10, height: 10, getContext: () => main }, { createSurface: () => null });
    layer.begin(); layer.add(j, CFG, { groundY: 0 }); layer.end();
    expect(main.log.length).toBeGreaterThan(0);
    expect(main.log.some((l) => l.startsWith('drawImage'))).toBe(false);
  });
});
