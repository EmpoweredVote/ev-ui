// Stick motion tools: keyframed motion for the Bobit engine. Ported from ev-marketer's stick.js.
// Everything is a pure function of time, so the same code can drive a browser preview or a Remotion frame.
//   track(keys)      per-channel keys -> pose at time t (monotone cubic splines, or an explicit ease per key)
//   timeMap(stops)   hit-stop: real time -> animation time, with short freezes at impacts
//   spring(...)      precomputed damped spring on one channel (follow-through, e.g. the head)
//   ik(...)          two-bone IK (knee/elbow and end point; feet stay planted)

export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;

// Arrival eases: how a channel moves INTO a key. "auto" = smooth spline through the keys.
export const EASE = {
  lin: (u) => u,
  io: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  in: (u) => u * u * u,
  out: (u) => 1 - Math.pow(1 - u, 3),
  snap: (u) => 1 - Math.pow(1 - u, 5),
  back: (u) => { const c = 2.2; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); },
  step: (u) => (u < 1 ? 0 : 1),
};

/**
 * keys: [[t, {channel: value}, ease?], ...] or [t, "hold"] (pins every channel at its last keyed value).
 * Each channel only has keys where it is named, so channels move independently.
 */
export function track(keys) {
  const sorted = keys.map((k, i) => [k, i]).sort((a, b) => a[0][0] - b[0][0] || a[1] - b[1]).map((k) => k[0]);
  const ch = {}; const cur = {};
  const put = (c, t, v, e) => { (ch[c] ||= []).push({ t, v, e }); cur[c] = v; };
  for (const [t, p, e = "auto"] of sorted) {
    if (p === "hold") { for (const c of Object.keys(cur)) put(c, t, cur[c], "auto"); continue; }
    for (const [c, v] of Object.entries(p)) put(c, t, v, e);
  }
  for (const list of Object.values(ch)) {           // merge duplicate times (last wins)
    for (let i = list.length - 1; i > 0; i--) if (Math.abs(list[i].t - list[i - 1].t) < 1e-9) list.splice(i - 1, 1);
    // Fritsch-Butland tangents: smooth through-motion, no overshoot, holds stay exactly still
    const n = list.length;
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) { list[i].m = 0; continue; }
      const h0 = list[i].t - list[i - 1].t, h1 = list[i + 1].t - list[i].t;
      const d0 = (list[i].v - list[i - 1].v) / h0, d1 = (list[i + 1].v - list[i].v) / h1;
      list[i].m = d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    }
  }
  const sample = (list, t) => {
    if (t <= list[0].t) return list[0].v;
    const n = list.length;
    if (t >= list[n - 1].t) return list[n - 1].v;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (list[mid].t <= t) lo = mid; else hi = mid; }
    const a = list[lo], b = list[hi], h = b.t - a.t, u = (t - a.t) / h;
    if (b.e !== "auto") return lerp(a.v, b.v, EASE[b.e](u));
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a.v + (u3 - 2 * u2 + u) * h * a.m + (-2 * u3 + 3 * u2) * b.v + (u3 - u2) * h * b.m;
  };
  return {
    channels: Object.keys(ch),
    end: Math.max(...Object.values(ch).map((l) => l[l.length - 1].t)),
    get: (c, t) => (ch[c] ? sample(ch[c], t) : undefined),
    at(t) { const o = {}; for (const c in ch) o[c] = sample(ch[c], t); return o; },
  };
}

/** Hit-stop. stops: [{t (animation time), hold (s)}]. The animation freezes for `hold` at each t. */
export function timeMap(stops) {
  const s = [...stops].sort((a, b) => a.t - b.t);
  return {
    toAnim(r) { let acc = 0; for (const x of s) { const rs = x.t + acc; if (r < rs) break; if (r < rs + x.hold) return x.t; acc += x.hold; } return r - acc; },
    toReal(a) { let acc = 0; for (const x of s) if (x.t < a) acc += x.hold; return a + acc; },
    extra: s.reduce((v, x) => v + x.hold, 0),
  };
}

/** Damped spring following track channel `c` (f = Hz, z = damping ratio). Precomputed, so it is deterministic. */
export function spring(tr, c, dur, f = 5, z = 0.4, rate = 240) {
  const n = Math.ceil(dur * rate) + 2, out = new Float32Array(n), w = 2 * Math.PI * f, dt = 1 / rate;
  let x = tr.get(c, 0), v = 0;
  for (let i = 0; i < n; i++) {
    const target = tr.get(c, i * dt);
    v += (w * w * (target - x) - 2 * z * w * v) * dt; x += v * dt; out[i] = x;
  }
  return (t) => { const k = clamp(t * rate, 0, n - 1.001), i = Math.floor(k); return lerp(out[i], out[i + 1], k - i); };
}

/** Two-bone IK. sign picks the bend side. Limbs may stretch up to 12% when the target is out of reach. */
export function ik(S, T, a, b, sign) {
  const dx = T.x - S.x, dy = T.y - S.y, d = Math.hypot(dx, dy) || 1e-6, th = Math.atan2(dy, dx);
  const k = d > a + b ? Math.min(d / (a + b), 1.12) : 1, A = a * k, B = b * k;
  const dd = Math.min(d, (A + B) * 0.9999);
  const al = Math.acos(clamp((A * A + dd * dd - B * B) / (2 * A * dd), -1, 1));
  return { j: { x: S.x + A * Math.cos(th + sign * al), y: S.y + A * Math.sin(th + sign * al) }, e: { x: S.x + dd * Math.cos(th), y: S.y + dd * Math.sin(th) } };
}

/** Soft on-off window helper: smoothstep-style 5th-order ease on [0, 1]. */
export const smooth = (u) => { u = clamp(u, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
