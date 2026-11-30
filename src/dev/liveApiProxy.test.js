import { describe, expect, test, vi } from "vitest";
import {
  liveApiProxy,
  warnIfAbsoluteApiUrl,
  rewriteSetCookieForLocalhost,
  LIVE_API_ORIGIN,
} from "./liveApiProxy.mjs";

describe("liveApiProxy", () => {
  test("defaults to the live API", () => {
    expect(liveApiProxy()["/api"].target).toBe(LIVE_API_ORIGIN);
  });

  test("override wins", () => {
    expect(liveApiProxy({ target: "http://localhost:3000" })["/api"].target).toBe(
      "http://localhost:3000",
    );
  });

  test("empty override falls back to the live API", () => {
    expect(liveApiProxy({ target: "" })["/api"].target).toBe(LIVE_API_ORIGIN);
  });

  test("strips Origin", () => {
    const removed = [];
    const handlers = {};
    liveApiProxy()["/api"].configure({ on: (e, fn) => (handlers[e] = fn) });
    handlers.proxyReq({ removeHeader: (h) => removed.push(h) });
    expect(removed).toEqual(["origin"]);
  });

  test("stores the live sign-in cookie for localhost (F6-04)", () => {
    const handlers = {};
    liveApiProxy()["/api"].configure({ on: (e, fn) => (handlers[e] = fn) });
    const res = {
      headers: {
        "set-cookie": [
          "ev_wos_session=abc; Max-Age=2592000; Domain=.empowered.vote; Path=/; HttpOnly; Secure; SameSite=Lax",
        ],
      },
    };
    handlers.proxyRes(res);
    expect(res.headers["set-cookie"]).toEqual([
      "ev_wos_session=abc; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax",
    ]);
  });

  test("leaves a response with no cookie alone", () => {
    const handlers = {};
    liveApiProxy()["/api"].configure({ on: (e, fn) => (handlers[e] = fn) });
    const res = { headers: {} };
    handlers.proxyRes(res);
    expect(res.headers).toEqual({});
  });
});

describe("rewriteSetCookieForLocalhost", () => {
  test("keeps HttpOnly and SameSite, so scripts still cannot read the cookie", () => {
    const [out] = rewriteSetCookieForLocalhost("a=1; domain=.empowered.vote; secure; httponly; samesite=lax");
    expect(out).toBe("a=1; httponly; samesite=lax");
  });

  test("does not touch a value that merely contains the words", () => {
    const [out] = rewriteSetCookieForLocalhost("note=Secure-Domain; Path=/");
    expect(out).toBe("note=Secure-Domain; Path=/");
  });
});

describe("warnIfAbsoluteApiUrl", () => {
  test("warns on absolute VITE_API_URL", () => {
    const log = vi.fn();
    expect(warnIfAbsoluteApiUrl({ VITE_API_URL: "https://api.empowered.vote" }, log)).toBe(true);
    expect(log.mock.calls[0][0]).toMatch(/VITE_API_URL.*unset it for local dev/);
  });

  test("warns differently when VITE_API_URL points at a local backend", () => {
    for (const v of ["http://localhost:3000", "http://127.0.0.1:5050", "http://[::1]:3000", "http://0.0.0.0:3000"]) {
      const log = vi.fn();
      expect(warnIfAbsoluteApiUrl({ VITE_API_URL: v }, log)).toBe(true);
      expect(log.mock.calls[0][0]).toMatch(/local backend.*unset it to use live data/);
    }
  });

  test("silent when unset, blank or relative", () => {
    for (const v of [undefined, "", "  ", "/api"]) {
      expect(warnIfAbsoluteApiUrl({ VITE_API_URL: v }, vi.fn())).toBe(false);
    }
  });
});
