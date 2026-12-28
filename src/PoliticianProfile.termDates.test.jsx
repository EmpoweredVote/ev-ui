/**
 * A term date is a calendar date, not a moment. `new Date("2026-12-01")` is UTC midnight, which is
 * still November 30 in the United States, so a term starting on the first of a month was shown
 * under the month before ("Since Nov 2026" for a Maine legislator seated on December 1).
 *
 * The time zone is pinned because CI runs in UTC, where the defect cannot show itself.
 */
import { describe, it, expect, afterEach, beforeAll, afterAll } from "vitest";
import { render, cleanup } from "@testing-library/react";
import React from "react";
import PoliticianProfile from "./PoliticianProfile.jsx";

const savedTZ = process.env.TZ;
beforeAll(() => { process.env.TZ = "America/New_York"; });
afterAll(() => {
  if (savedTZ === undefined) delete process.env.TZ;
  else process.env.TZ = savedTZ;
});
afterEach(cleanup);

const textFor = (term) =>
  render(
    <PoliticianProfile
      politician={{ id: "x", first_name: "Mallory", last_name: "Cook", office_title: "Representative", ...term }}
    />
  ).container.textContent;

describe("PoliticianProfile term dates", () => {
  it("runs in a time zone west of UTC, or the cases below prove nothing", () => {
    expect(new Date("2026-12-01").getDate()).toBe(30);
  });

  it.each([
    ["2026-12-01", "day", "Since Dec 2026"],
    ["2027-01-01", "day", "Since Jan 2027"],
    ["2026-12-01T00:00:00.000Z", "day", "Since Dec 2026"],
    ["2026-11-09", "month", "Since Nov 2026"],
    ["2023-01-01", "year", "Since 2023"],
  ])("start %s (%s) reads %s", (term_start, term_date_precision, expected) => {
    expect(textFor({ term_start, term_date_precision })).toContain(expected);
  });

  it("reads both ends of a dated term from the stored calendar date", () => {
    expect(textFor({ term_start: "2025-01-01", term_end: "2027-01-01" })).toContain("Jan 2025 \u2013 Jan 2027");
  });

  it("still reads a date that is not in ISO form", () => {
    expect(textFor({ term_start: "January 3, 2025" })).toContain("Since Jan 2025");
  });

  it.each(["", null, "not a date", "2026-13-01"])("shows no term line for %j", (term_start) => {
    expect(textFor({ term_start })).not.toMatch(/Since|Invalid/);
  });
});
