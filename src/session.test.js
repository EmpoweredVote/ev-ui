import { afterEach, describe, expect, test, vi } from "vitest";
import {
  accountsApiBase,
  createAccessTokenHolder,
  purgeStoredTokens,
  sessionFromCookie,
  takeHashToken,
} from "./session.js";

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const fake = (...replies) => {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init) => {
    calls.push({ url, init });
    const next = replies.length > 1 ? replies.shift() : replies[0];
    if (next instanceof Error) throw next;
    return next();
  });
  return { fetchImpl, calls };
};

const opts = (fetchImpl) => ({ apiBase: "/api", fetchImpl, retryDelayMs: 0 });

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("sessionFromCookie", () => {
  test("asks the cookie, with credentials, and returns the access token", async () => {
    const { fetchImpl, calls } = fake(() => json(200, { access_token: "AT", refresh_token: "RT" }));
    await expect(sessionFromCookie(opts(fetchImpl))).resolves.toEqual({
      status: "authenticated",
      accessToken: "AT",
    });
    expect(calls[0].url).toBe("/api/auth/session");
    expect(calls[0].init.credentials).toBe("include");
  });

  test("401 means signed out, with no retry", async () => {
    const { fetchImpl } = fake(() => new Response(null, { status: 401 }));
    await expect(sessionFromCookie(opts(fetchImpl))).resolves.toEqual({ status: "signed_out" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("a 5xx twice is 'unavailable', never 'signed_out'", async () => {
    const { fetchImpl } = fake(() => json(503, {}));
    await expect(sessionFromCookie(opts(fetchImpl))).resolves.toEqual({ status: "unavailable" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test("a network error is 'unavailable'", async () => {
    const { fetchImpl } = fake(new TypeError("Failed to fetch"));
    await expect(sessionFromCookie(opts(fetchImpl))).resolves.toEqual({ status: "unavailable" });
  });

  test("a failure then a success is authenticated", async () => {
    const { fetchImpl } = fake(() => json(500, {}), () => json(200, { access_token: "AT" }));
    await expect(sessionFromCookie(opts(fetchImpl))).resolves.toEqual({
      status: "authenticated",
      accessToken: "AT",
    });
  });
});

describe("createAccessTokenHolder", () => {
  test("a server error keeps the token: it never signs anyone out", async () => {
    const { fetchImpl } = fake(() => json(503, {}));
    const holder = createAccessTokenHolder(opts(fetchImpl));
    holder.set("OLD");
    await expect(holder.refresh()).resolves.toEqual({ status: "unavailable" });
    expect(holder.get()).toBe("OLD");
  });

  test("a 401 clears the token", async () => {
    const { fetchImpl } = fake(() => new Response(null, { status: 401 }));
    const holder = createAccessTokenHolder(opts(fetchImpl));
    holder.set("OLD");
    await holder.refresh();
    expect(holder.get()).toBeNull();
  });

  test("concurrent refreshes share one request", async () => {
    const { fetchImpl } = fake(() => json(200, { access_token: "NEW" }));
    const holder = createAccessTokenHolder(opts(fetchImpl));
    const seen = [];
    holder.subscribe((t) => seen.push(t));
    await Promise.all([holder.refresh(), holder.refresh(), holder.refresh()]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(holder.get()).toBe("NEW");
    expect(seen).toEqual(["NEW"]);
  });

  test("never writes the token to browser storage", async () => {
    const { fetchImpl } = fake(() => json(200, { access_token: "SECRET-AT" }));
    const holder = createAccessTokenHolder(opts(fetchImpl));
    holder.set("SECRET-HANDOFF");
    await holder.refresh();
    const all = [localStorage, sessionStorage].flatMap((s) =>
      Array.from({ length: s.length }, (_, i) => s.getItem(s.key(i))),
    );
    expect(all.join("|")).not.toMatch(/SECRET/);
  });
});

describe("purgeStoredTokens", () => {
  test("removes the keys from both storage areas", () => {
    localStorage.setItem("ev_token", "x");
    sessionStorage.setItem("ev_token", "y");
    localStorage.setItem("keep", "z");
    purgeStoredTokens(["ev_token"]);
    expect(localStorage.getItem("ev_token")).toBeNull();
    expect(sessionStorage.getItem("ev_token")).toBeNull();
    expect(localStorage.getItem("keep")).toBe("z");
  });
});

describe("takeHashToken", () => {
  // Audit F6-05: a fragment carries no proof of who put it there, so a link
  // holding someone else's token would sign the visitor into that account.
  // The hand-off is refused; the address is still cleaned.
  test("refuses the hand-off: returns null, clears the address bar, stores nothing", () => {
    window.history.replaceState(null, "", "/page?x=1#access_token=HAND&token_type=bearer");
    expect(takeHashToken()).toBeNull();
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?x=1");
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  test("null when there is no hand-off", () => {
    window.history.replaceState(null, "", "/page");
    expect(takeHashToken()).toBeNull();
  });
});

test("accountsApiBase: proxy in dev, live API in a build", () => {
  expect(accountsApiBase(true)).toBe("/api");
  expect(accountsApiBase(false)).toBe("https://accounts-api.empowered.vote/api");
});
