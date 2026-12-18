import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { rec } from './testRecorder.js';

// Count draws by spying on the module's `draw` (wrapping the real one).
vi.mock('./draw.js', async (importOriginal) => {
  const orig = await importOriginal();
  return { ...orig, draw: vi.fn(orig.draw) };
});
import { draw } from './draw.js';
import { Bobit } from './Bobit.jsx';
import { stillTime, getMove } from './moves.js';

let rafQueue, rafCalls, cancelCalls, nextId, now;
let mqlListeners, reduced, ioCb, recorder;

function setReduced(v) {
  reduced = v;
  mqlListeners.forEach((l) => l({ matches: v }));
}
function step(ms) {
  now += ms;
  const q = [...rafQueue.entries()];
  rafQueue.clear();
  for (const [, cb] of q) cb(now);
}

beforeEach(() => {
  rafQueue = new Map(); rafCalls = 0; cancelCalls = 0; nextId = 1; now = 1000;
  mqlListeners = new Set(); reduced = false; ioCb = null;
  vi.stubGlobal('requestAnimationFrame', (cb) => { rafCalls++; rafQueue.set(nextId, cb); return nextId++; });
  vi.stubGlobal('cancelAnimationFrame', (id) => { cancelCalls++; rafQueue.delete(id); });
  window.matchMedia = vi.fn(() => ({
    get matches() { return reduced; },
    addEventListener: (_, l) => mqlListeners.add(l),
    removeEventListener: (_, l) => mqlListeners.delete(l),
  }));
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb) { ioCb = cb; }
    observe() {} disconnect() {} unobserve() {}
  });
  recorder = rec();
  HTMLCanvasElement.prototype.getContext = vi.fn(() => recorder);
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  draw.mockClear();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const timeOf = (i) => draw.mock.calls[i][3].time;

describe('<Bobit>', () => {
  it('renders an aria-hidden canvas, or role=img with a label', () => {
    const { container, rerender } = render(<Bobit move="friendly" />);
    const c = container.querySelector('canvas');
    expect(c.getAttribute('aria-hidden')).toBe('true');
    expect(c.getAttribute('role')).toBeNull();
    rerender(<Bobit move="friendly" label="A waving figure" />);
    const c2 = container.querySelector('canvas');
    expect(c2.getAttribute('role')).toBe('img');
    expect(c2.getAttribute('aria-label')).toBe('A waving figure');
    expect(c2.getAttribute('aria-hidden')).toBeNull();
  });

  it('sizes the canvas by size and dpr, and passes scale/dpr/rim/colour to draw', () => {
    window.devicePixelRatio = 2;
    const { container } = render(<Bobit move="friendly" size={100} rim={3} dark />);
    const c = container.querySelector('canvas');
    expect(c.style.height).toBe('100px');
    expect(c.height).toBe(200);
    const o = draw.mock.calls[0][3];
    expect(o.dpr).toBe(2);
    expect(o.rim).toBe(3);
    expect(o.color).toBe('#59B0C4');
    expect(o.scale).toBeGreaterThan(0.3);
    expect(o.scale).toBeLessThan(0.4);
    window.devicePixelRatio = 1;
  });

  it('animates with rAF and passes move flags and time', () => {
    render(<Bobit move="read" />);
    expect(draw.mock.calls[0][3].book).toBe(true);
    step(16); step(16);
    expect(draw.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(timeOf(2)).toBeGreaterThan(timeOf(1));
  });

  it('draws acts through sample()', () => {
    expect(getMove('act:wave')).toBeTruthy();
    render(<Bobit move="act:wave" />);
    step(16);
    expect(draw.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('reduced motion: no rAF, one still draw, redraw on colour change', () => {
    reduced = true;
    const { rerender } = render(<Bobit move="friendly" />);
    expect(rafCalls).toBe(0);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(timeOf(0)).toBe(stillTime('friendly'));
    rerender(<Bobit move="friendly" color="#123456" />);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(draw.mock.calls[1][3].color).toBe('#123456');
    expect(rafCalls).toBe(0);
  });

  it('reduced motion toggled on mid-loop cancels the loop and draws one still; off resumes', () => {
    render(<Bobit move="friendly" />);
    step(16);
    draw.mockClear();
    act(() => setReduced(true));
    expect(rafQueue.size).toBe(0);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(timeOf(0)).toBe(stillTime('friendly'));
    step(16);
    expect(draw).toHaveBeenCalledTimes(1);
    act(() => setReduced(false));
    expect(rafQueue.size).toBe(1);
    step(16);
    expect(draw.mock.calls.length).toBeGreaterThan(1);
  });

  it('hidden tab: no frames; resume continues the clock without a jump', () => {
    render(<Bobit move="friendly" />);
    step(16); step(500); step(500);
    const before = timeOf(draw.mock.calls.length - 1);
    let hidden = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(rafQueue.size).toBe(0);
    const n = draw.mock.calls.length;
    now += 60000;
    step(16);
    expect(draw.mock.calls.length).toBe(n);
    const rafBefore = rafCalls;
    hidden = false;
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(rafQueue.size).toBe(1);
    step(16); step(16);
    const after = timeOf(draw.mock.calls.length - 1);
    expect(after).toBeGreaterThanOrEqual(before);
    expect(after - before).toBeLessThan(0.2);
    expect(rafCalls).toBeGreaterThan(rafBefore);
  });

  it('off-screen: no frames until visible again', () => {
    render(<Bobit move="friendly" />);
    step(16);
    act(() => ioCb([{ isIntersecting: false }]));
    expect(rafQueue.size).toBe(0);
    act(() => ioCb([{ isIntersecting: true }]));
    expect(rafQueue.size).toBe(1);
  });

  it('unknown move draws REST once and warns once per name, never throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(<Bobit move="nope-typo" />);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(rafCalls).toBe(0);
    rerender(<Bobit move="nope-typo" size={90} />);
    render(<Bobit move="nope-typo" />);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(/nope-typo/);
  });

  it('cancels its frame on unmount', () => {
    const { unmount } = render(<Bobit move="friendly" />);
    unmount();
    expect(rafQueue.size).toBe(0);
  });
});
