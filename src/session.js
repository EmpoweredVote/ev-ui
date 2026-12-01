// Sign-in session helpers shared by every Empowered Vote app (security audit
// F6-04). Framework-free: no React, no DOM beyond fetch and Web Storage.
//
// ⚠ THE ACCESS TOKEN IS NEVER WRITTEN TO BROWSER STORAGE.
// localStorage and sessionStorage can be read by any script on the page, so a
// token kept there can be copied by one bad script. The accounts API already
// keeps the visitor's session in an httpOnly cookie (`ev_session`, or
// `ev_wos_session` for a WorkOS sign-in) that no script can read, and
// `GET /api/auth/session` trades that cookie for a fresh access token. So an
// app holds the access token in memory only, and asks the cookie again on page
// load and on a 401.
//
// Local development: a page on localhost never receives the `.empowered.vote`
// cookie. The dev server's `/api` proxy (`liveApiProxy` in
// `@empoweredvote/ev-ui/dev`) stores it for localhost instead, and the
// dev-only sign-in page (`@empoweredvote/ev-ui/dev-sign-in`) creates it.

/** The production accounts API. Apps call it directly in production builds. */
export const ACCOUNTS_API_ORIGIN = "https://accounts-api.empowered.vote";

/**
 * Where the accounts API's `/api` routes live: same-origin `/api` (the dev
 * proxy) in local development, the live API in a production build.
 * @param {boolean} isDev pass `import.meta.env.DEV` (Vite) or
 *   `process.env.NODE_ENV === 'development'` (Next.js)
 */
export function accountsApiBase(isDev) {
  return isDev ? "/api" : `${ACCOUNTS_API_ORIGIN}/api`;
}

/**
 * Trade the accounts API's httpOnly cookie for a fresh access token.
 *
 * - `authenticated`: a new access token. Any refresh token in the reply is
 *   ignored on purpose: the cookie already holds it.
 * - `signed_out`: 401, or a 200 with no token. No session, or a revoked one.
 * - `unavailable`: the server or the network failed (5xx, timeout, offline).
 *   The session may well be fine, so a caller must NOT sign the visitor out
 *   on this; keep what it holds and try again later.
 *
 * A failure is retried once after `retryDelayMs`.
 *
 * @param {{ apiBase: string, fetchImpl?: typeof fetch, timeoutMs?: number, retryDelayMs?: number }} options
 * @returns {Promise<{status: 'authenticated', accessToken: string} | {status: 'signed_out'} | {status: 'unavailable'}>}
 */
export async function sessionFromCookie({
  apiBase,
  fetchImpl = (...args) => fetch(...args),
  timeoutMs = 3000,
  retryDelayMs = 1000,
}) {
  const url = `${apiBase}/auth/session`;

  const attempt = async () => {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(url, {
        credentials: "include",
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (res.status === 401) return { status: "signed_out" };
      if (!res.ok) return null;
      const body = await res.json().catch(() => ({}));
      return body && body.access_token
        ? { status: "authenticated", accessToken: body.access_token }
        : { status: "signed_out" };
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const first = await attempt();
  if (first) return first;
  await new Promise((r) => setTimeout(r, retryDelayMs));
  return (await attempt()) || { status: "unavailable" };
}

/**
 * Delete tokens an older build stored, from both storage areas. Call once on
 * start-up. Storage can be unavailable (private mode, blocked site data);
 * there is nothing to delete then.
 * @param {string[]} keys
 */
export function purgeStoredTokens(keys) {
  for (const area of ["localStorage", "sessionStorage"]) {
    let store;
    try {
      store = globalThis[area];
    } catch {
      continue;
    }
    if (!store) continue;
    for (const key of keys) {
      try {
        store.removeItem(key);
      } catch {
        // blocked storage: nothing to remove
      }
    }
  }
}

/**
 * An in-memory access-token holder with a single-flight refresh.
 *
 * - `get()` the current token, or null.
 * - `set(token)` to hold a token the app got some other way (tests, a local tool).
 * - `refresh()` asks the cookie. `authenticated` replaces the token;
 *   `signed_out` clears it; `unavailable` KEEPS it (a server error never signs
 *   anyone out). Concurrent calls share one request, so two parts of a page
 *   that hit a 401 at once do not race the server's cookie rotation.
 * - `subscribe(fn)` is called with the token whenever it changes.
 *
 * @param {{ apiBase: string, fetchImpl?: typeof fetch, retryDelayMs?: number }} options
 */
export function createAccessTokenHolder(options) {
  let token = null;
  let inflight = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(token));
  const setToken = (next) => {
    if (next === token) return;
    token = next;
    emit();
  };

  return {
    get: () => token,
    set: (next) => setToken(next || null),
    clear: () => setToken(null),
    refresh() {
      inflight ??= sessionFromCookie(options)
        .then((result) => {
          if (result.status === "authenticated") setToken(result.accessToken);
          else if (result.status === "signed_out") setToken(null);
          return result;
        })
        .finally(() => {
          inflight = null;
        });
      return inflight;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/**
 * Remove a `#access_token=` hand-off from the address bar and IGNORE it.
 * Always returns null (security audit F6-05).
 *
 * The sign-in page used to hand the token over in the address. It stopped on
 * 2026-11-30; apps sign in from the httpOnly cookie (`refresh()`). A fragment
 * carries no proof of who put it there, so accepting one let a link signed
 * with the SENDER's token sign the visitor into the sender's account (login
 * CSRF). The fragment is still stripped, so a planted or stale link does not
 * stay in the address bar, the history, or analytics.
 *
 * Kept, returning null, so an app that still calls it falls through to
 * `refresh()`. New code should not call it.
 * @returns {null}
 */
export function takeHashToken() {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash || "";
  if (hash.includes("access_token=")) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  return null;
}

/**
 * End the session: the accounts API clears its httpOnly cookie and revokes
 * the token. Never throws; the caller clears its own state either way.
 * @param {{ apiBase: string, accessToken?: string | null, fetchImpl?: typeof fetch }} options
 */
export async function signOutSession({ apiBase, accessToken, fetchImpl = (...args) => fetch(...args) }) {
  try {
    await fetchImpl(`${apiBase}/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
  } catch {
    // offline: the cookie stays until it expires, the page forgets the token
  }
}
