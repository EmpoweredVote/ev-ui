import React, { useState } from "react";

// ⚠ LOCAL DEVELOPMENT ONLY (security audit F6-04). Import this module only
// behind a dev check, with a dynamic import, so a production build never
// contains it:
//
//   if (import.meta.env.DEV) {
//     const { DevSignIn } = await import("@empoweredvote/ev-ui/dev-sign-in");
//   }
//
// Why it exists: the real sign-in page (accounts.empowered.vote/login) only
// sends a signed-in visitor back to a production address, never to localhost,
// and the sign-in cookie it sets belongs to `.empowered.vote`. This page signs
// in through the dev server's `/api` proxy instead (`liveApiProxy`), which
// stores the same cookie for localhost. After that the app restores its
// session from the cookie exactly as it does in production.
//
// It looks like the real sign-in page on purpose, so a developer is not
// confused, with one strip saying this is a local copy signing in to a real
// account. "Forgot your password?" and "Create one" open the real site.

const ACCOUNTS_SITE = "https://accounts.empowered.vote";

const c = {
  teal: "#00657C",
  red: "#FF5740",
  text: "#111827",
  label: "#374151",
  muted: "#6B7280",
  border: "#D1D5DB",
  cardBorder: "#E5E7EB",
};

const s = {
  page: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "48px 16px",
    background:
      "radial-gradient(1100px 600px at 50% -10%, rgba(0, 101, 124, 0.08), transparent 60%), #f7f9fa",
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    boxSizing: "border-box",
  },
  strip: {
    width: "100%",
    maxWidth: 384,
    marginBottom: 12,
    padding: "8px 12px",
    borderRadius: 12,
    background: "#FFF7ED",
    border: "1px solid #FED7AA",
    color: "#9A3412",
    fontSize: 12,
    lineHeight: 1.4,
    textAlign: "center",
    boxSizing: "border-box",
  },
  card: {
    position: "relative",
    width: "100%",
    maxWidth: 384,
    overflow: "hidden",
    borderRadius: 16,
    border: `1px solid ${c.cardBorder}`,
    background: "#fff",
    padding: 32,
    boxShadow: "0 12px 40px -12px rgba(0,101,124,0.18), 0 2px 8px rgba(16,24,40,0.04)",
    boxSizing: "border-box",
  },
  accent: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 4,
    background: `linear-gradient(to right, ${c.teal}, ${c.red})`,
  },
  logoRow: { display: "flex", justifyContent: "center", marginBottom: 24 },
  logo: { display: "block", height: 40, width: "auto", objectFit: "contain" },
  heading: {
    margin: 0,
    fontSize: 20,
    fontWeight: 700,
    letterSpacing: "-0.01em",
    textAlign: "center",
    color: c.text,
  },
  body: { marginTop: 24, display: "flex", flexDirection: "column", gap: 20 },
  form: { display: "flex", flexDirection: "column", gap: 16, margin: 0 },
  label: { display: "block", fontSize: 14, fontWeight: 500, color: c.label, marginBottom: 6 },
  labelRow: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  link: { fontSize: 12, color: c.teal, textDecoration: "none" },
  input: {
    width: "100%",
    padding: "12px 16px",
    background: "#fff",
    border: `1px solid ${c.border}`,
    borderRadius: 12,
    fontSize: 14,
    color: c.text,
    boxSizing: "border-box",
    outlineColor: c.teal,
  },
  button: {
    width: "100%",
    padding: "12px 16px",
    background: c.teal,
    color: "#fff",
    fontWeight: 600,
    border: "none",
    borderRadius: 12,
    fontSize: 14,
    cursor: "pointer",
  },
  error: {
    padding: 12,
    background: "#FEF2F2",
    border: "1px solid #FECACA",
    borderRadius: 12,
    color: "#B91C1C",
    fontSize: 14,
  },
  note: { margin: 0, fontSize: 12, color: c.muted, marginBottom: 6 },
  footer: { margin: 0, fontSize: 14, textAlign: "center", color: c.muted },
  textButton: {
    background: "none",
    border: "none",
    padding: 0,
    color: c.teal,
    fontSize: 14,
    cursor: "pointer",
  },
};

/**
 * Where to go after signing in: the `?redirect=` address when it is on this
 * same local origin, otherwise the home page. Another origin is refused, so
 * this page can never send a token anywhere.
 */
export function devSignInReturnUrl(search = window.location.search, origin = window.location.origin) {
  const raw = new URLSearchParams(search).get("redirect");
  if (!raw) return "/";
  try {
    const url = new URL(raw, origin);
    return url.origin === origin ? url.href : "/";
  } catch {
    return "/";
  }
}

/**
 * The address of the local sign-in page, for an app's "Sign in" button in dev.
 * The page itself lives at `/dev-sign-in`; the app renders `<DevSignIn />` there.
 */
export function devSignInUrl(returnUrl = window.location.href) {
  return `/dev-sign-in?redirect=${encodeURIComponent(returnUrl)}`;
}

async function post(url, body) {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

/**
 * Full-page local sign-in, styled like the real accounts sign-in page.
 *
 * @param {Object} props
 * @param {(accessToken: string) => void} [props.onSignedIn] called with the new
 *   access token; keep it in memory only. Default: go back to the `?redirect=`
 *   address (same origin only). The cookie is already stored, so the app's
 *   normal cookie session check signs the visitor in after that page load.
 * @param {() => void} [props.onCancel] shows a "Back" link when given.
 * @param {string} [props.apiBase] the proxied accounts API (default "/api").
 */
export function DevSignIn({
  onSignedIn = () => window.location.replace(devSignInReturnUrl()),
  onCancel,
  apiBase = "/api",
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeStep, setCodeStep] = useState(false);
  const [codeResent, setCodeResent] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const signIn = async () => {
    const { res, data } = await post(`${apiBase}/auth/workos/authenticate`, { email, password });
    if (res.status === 401) throw new Error(data.message || "Invalid email or password");
    if (!res.ok) throw new Error(data.message || "Sign-in failed");
    return data;
  };

  const run = (fn) => async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = run(async () => {
    const data = await signIn();
    if (data.access_token) return onSignedIn(data.access_token);
    if (data.status === "email_verification_required") return setCodeStep(true);
    throw new Error("Multi-factor sign-in isn't available yet. Please contact support.");
  });

  const handleCode = run(async () => {
    const { res, data } = await post(`${apiBase}/auth/workos/verify-email`, { code });
    if (!res.ok || !data.access_token) throw new Error(data.message || "Verification failed");
    onSignedIn(data.access_token);
  });

  const resend = async () => {
    setError(null);
    setCodeResent(false);
    try {
      await signIn();
      setCodeResent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend the code");
    }
  };

  return (
    <div style={s.page} data-testid="dev-sign-in">
      <div style={s.strip} role="note">
        Local development: you are signing in to your real Empowered Vote account from this computer.
      </div>
      <div style={s.card}>
        <div style={s.accent} />
        <div style={s.logoRow}>
          <img src={`${ACCOUNTS_SITE}/Empowered_Vote_Logo_2026.png`} alt="Empowered Vote" style={s.logo} />
        </div>
        <h1 style={s.heading}>{codeStep ? "Enter your code" : "Log in"}</h1>
        <div style={s.body}>
          {error && (
            <div style={s.error} role="alert">
              {error}
            </div>
          )}

          {!codeStep && (
            <form onSubmit={handleSubmit} style={s.form}>
              <div>
                <label htmlFor="ev-dev-email" style={s.label}>
                  Email
                </label>
                <input
                  id="ev-dev-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                  style={s.input}
                />
              </div>
              <div>
                <div style={s.labelRow}>
                  <label htmlFor="ev-dev-password" style={{ ...s.label, marginBottom: 0 }}>
                    Password
                  </label>
                  <a
                    href={`${ACCOUNTS_SITE}/forgot-password`}
                    target="_blank"
                    rel="noreferrer"
                    style={s.link}
                  >
                    Forgot your password?
                  </a>
                </div>
                <input
                  id="ev-dev-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  style={s.input}
                />
              </div>
              <button type="submit" disabled={submitting} style={{ ...s.button, opacity: submitting ? 0.6 : 1 }}>
                {submitting ? "Logging in…" : "Log in"}
              </button>
            </form>
          )}

          {codeStep && (
            <form onSubmit={handleCode} style={s.form}>
              <div>
                <label htmlFor="ev-dev-code" style={s.label}>
                  Verification code
                </label>
                <p style={s.note}>Enter the 6-digit verification code to continue.</p>
                <input
                  id="ev-dev-code"
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  minLength={6}
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  style={{ ...s.input, textAlign: "center", letterSpacing: "0.5em" }}
                />
              </div>
              <button type="submit" disabled={submitting} style={{ ...s.button, opacity: submitting ? 0.6 : 1 }}>
                {submitting ? "Verifying…" : "Verify"}
              </button>
              <div style={{ textAlign: "center" }}>
                <button type="button" onClick={resend} style={{ ...s.textButton, fontSize: 12 }}>
                  Resend code
                </button>
                {codeResent && <p style={{ ...s.note, marginTop: 4, color: "#16A34A" }}>A new code is on its way.</p>}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCodeStep(false);
                  setCode("");
                  setError(null);
                  setCodeResent(false);
                }}
                style={{ ...s.textButton, fontSize: 12, width: "100%" }}
              >
                Back to email and password
              </button>
            </form>
          )}

          {!codeStep && (
            <a
              href={`${ACCOUNTS_SITE}/signup`}
              target="_blank"
              rel="noreferrer"
              style={{ ...s.button, display: "block", textAlign: "center", textDecoration: "none", background: "#FED12E", color: "#1c1c1c", boxSizing: "border-box" }}
            >
              Create an Account
            </a>
          )}
          {onCancel && (
            <p style={s.footer}>
              <button type="button" onClick={onCancel} style={s.textButton}>
                Back
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default DevSignIn;
