---
name: ev-designer
description: Use when building or changing UI screens, components or pages in an Empowered Vote frontend (essentials, read-rank, treasury-tracker, CompassV2, on-the-record, Civic-Trivia-Championships, civic-spaces, focused-communities, Empowered-Listening, fallacy-finders, empowered-badges), or a standalone HTML prototype of one. Keeps designs on live public data instead of invented, hardcoded data.
---

# Designing Empowered Vote screens on live data

Empowered Vote's public data — officials, races, compass stances, budgets, meetings — is
served by one API. You can read all of it locally with no keys. Invented data in a component
becomes rework for whoever merges the PR, so use the real thing.

## 1. Data comes from the API

- Fetch through the repo's existing API helper. The repo's `CLAUDE.md` names it.
- Fallacy Finders and Empowered Badges do not call the API: their content lives in the repo.
  Follow that repo's `CLAUDE.md` for where it comes from.
- **Never type real-looking names, numbers, dates, quotes or IDs into a component.** Not as
  placeholders, not "for now". Interface copy (labels, headings, button text) is fine.
- Pick real records to design against: a busy politician, a sparse one, a long name. Live data
  shows the edge cases a mockup hides.

## 2. Run the dev server with no `VITE_API_URL`

`npm run dev` proxies `/api` to the live API. Leave `VITE_API_URL` unset or empty in local dev;
an absolute value skips the proxy and the browser blocks the call (the dev server prints a
warning when this happens). On the Record runs from `web/` and needs nothing set: in dev it
ignores `NEXT_PUBLIC_EV_ACCOUNTS_URL` for browser calls and uses its own `/api` rewrite.
Empowered Listening (Next.js) also needs nothing set: under `next dev` the browser reaches the
accounts API through its dev-only `/dev-accounts-api` proxy.

**If a request fails, say so and stop.** Report the URL and the status. Do not replace failed
data with invented data — that hides the failure and ships the rework.

A 404 means different things. On a route from the index or one the frontend already calls, it is
a failure: report it. On a route name you guessed, it means nothing yet: check the index and the
frontend's source before deciding the data is missing.

## 3. Check the index before inventing anything

`public-api-routes.md`, next to this file, lists the public routes with a trimmed live sample of
each. Read it first. If nothing fits, search the frontend's source for an existing call before
deciding the data is missing.

## 4. The missing-data rule

When a screen needs data that no API route returns:

1. Put the sample data in one `.ts`/`.js` module under `src/mocks/` (On the Record:
   `web/src/mocks/`) that exports the data, shaped like the response the API would return. Not a
   `.json` file — JSON cannot carry the header. Start the file with a comment naming the route it
   stands in for:
   `// Stands in for: GET /api/<route> — not yet served by the API`
2. Load it through the same helper the real data uses, so replacing it later is a one-line
   change.
3. List it in the PR under **"Data this needs from the API."** That list becomes the backend
   task.

## 5. Signed-in screens

Locally you are signed out: session cookies belong to the live site. Design the signed-out state
from live data. Put any signed-in sample (a user's own answers, profile) in `src/mocks/` under
the same rule.
A failed or 401 `/api/auth/session` call in the console is this signed-out check. It is expected
locally; do not "fix" it. Account and user data is off-limits for design work.

## 6. Standalone prototypes (HTML pages, artifacts)

A prototype page that is not served by the repo's dev server cannot call the API: a published
Claude artifact may fetch only its own origin, and the API's CORS list excludes other sites. So:

1. Fetch real records yourself first: `curl -s https://accounts-api.empowered.vote/api/<route>`
   (routes and samples are in the index).
2. Embed them in one clearly marked data block in the page, with the date you fetched them.
3. Anything no route serves follows the missing-data rule: mark it as a placeholder in the page
   and list it in the PR.

## 7. Build on current code

- Branch from the repo's current default branch: `git fetch origin && git switch -c <branch>
  origin/main`. Civic Trivia, Focused Communities and Empowered Listening use `origin/master`
  instead. An old branch or a stale clone is how outdated screens come back.
- Use `@empoweredvote/ev-ui` components and tokens. Do not copy a component into the app to
  restyle it; propose the change to ev-ui instead.

## 8. Colour

- Take colours from `@empoweredvote/ev-ui/tokens` or its Tailwind preset, never a raw hex value.
  The header of `src/tokens.js` in ev-ui says which brand colours pass WCAG AA as text: yellow
  and light blue never go on white as text, and coral only as large text.
- Anti-partisan: never colour-code people or positions by party, and never use red-versus-blue
  coding. Party labels are a last resort, never the headline (ev-primer, `philosophy.md`).
- Compass stances: never show the 1–5 numbers. Show the stance descriptions in spectrum order
  and randomise which end comes first, so neither the liberal nor the conservative view always
  sits on top (ruled 2026-12-17; ev-primer, `infrastructure.md`).
