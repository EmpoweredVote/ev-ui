import { createHash } from 'node:crypto';

// Canvas call-log recorder shared by the golden generator and the draw tests, so both hash
// the exact same log format. Method calls log as `name(args)` (numbers to 3 dp, everything
// else JSON); property sets log as `prop=JSON`. Gradients are stubbed with addColorStop.
export function rec() {
  const log = [];
  const o = {};
  return new Proxy(o, {
    get(_, p) {
      if (p === 'log') return log;
      if (p in o) return o[p];
      return (...a) => {
        log.push(String(p) + '(' + a.map((x) => (typeof x === 'number' ? x.toFixed(3) : JSON.stringify(x))).join(',') + ')');
        return { addColorStop() {} };
      };
    },
    set(_, p, v) {
      log.push(String(p) + '=' + JSON.stringify(v));
      o[p] = v;
      return true;
    },
  });
}

export function logHash(log) {
  return createHash('sha1').update(log.join('\n')).digest('hex');
}
