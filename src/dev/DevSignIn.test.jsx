import React from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DevSignIn, devSignInReturnUrl, devSignInUrl } from "./DevSignIn.jsx";

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let calls;
let replies;

beforeEach(() => {
  calls = [];
  replies = {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return replies[url.replace(/^\/api/, "")]();
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const fill = () => {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw-12345678" } });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
};

describe("DevSignIn", () => {
  test("signs in through the proxy with credentials and hands back the token, storing nothing", async () => {
    replies["/auth/workos/authenticate"] = () => json(200, { access_token: "AT" });
    const onSignedIn = vi.fn();
    render(<DevSignIn onSignedIn={onSignedIn} />);
    expect(screen.getByRole("note").textContent).toMatch(/Local development/);
    fill();
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith("AT"));
    expect(calls[0].url).toBe("/api/auth/workos/authenticate");
    expect(calls[0].init.credentials).toBe("include");
    expect(calls[0].body).toEqual({ email: "a@example.test", password: "pw-12345678" });
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  test("asks for the emailed code when the account needs it", async () => {
    replies["/auth/workos/authenticate"] = () => json(200, { status: "email_verification_required" });
    replies["/auth/workos/verify-email"] = () => json(200, { access_token: "AT2" });
    const onSignedIn = vi.fn();
    render(<DevSignIn onSignedIn={onSignedIn} />);
    fill();
    await screen.findByText("Enter your code");
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith("AT2"));
    expect(calls[1].body).toEqual({ code: "123456" });
    expect(calls[1].init.credentials).toBe("include");
  });

  test("shows the server's message on a wrong password", async () => {
    replies["/auth/workos/authenticate"] = () => json(401, { message: "Invalid email or password" });
    const onSignedIn = vi.fn();
    render(<DevSignIn onSignedIn={onSignedIn} />);
    fill();
    expect((await screen.findByRole("alert")).textContent).toBe("Invalid email or password");
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});

describe("devSignInReturnUrl", () => {
  const origin = "http://localhost:5173";
  test("returns to a same-origin address", () => {
    expect(devSignInReturnUrl("?redirect=" + encodeURIComponent(origin + "/play?x=1"), origin)).toBe(
      origin + "/play?x=1",
    );
  });
  test("refuses another origin", () => {
    expect(devSignInReturnUrl("?redirect=" + encodeURIComponent("https://evil.example/"), origin)).toBe("/");
  });
  test("home when absent or malformed", () => {
    expect(devSignInReturnUrl("", origin)).toBe("/");
    expect(devSignInReturnUrl("?redirect=http%3A%2F%2F%5B", origin)).toBe("/");
  });
  test("devSignInUrl points at the local page", () => {
    expect(devSignInUrl("http://localhost:5173/x")).toBe("/dev-sign-in?redirect=http%3A%2F%2Flocalhost%3A5173%2Fx");
  });
});
