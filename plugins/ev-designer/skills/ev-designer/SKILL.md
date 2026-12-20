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

## 9. Bobits

Bobits are the small figures that wave, walk and shrug through Empowered Vote screens. ev-ui
owns the one engine for them; do not copy a rig or a draw routine into an app.

- Use them for illustration and delight: a landing step, an empty state, a crowd. A Bobit is
  decoration and never the only carrier of information; the same meaning must be in the text.
- Import from `@empoweredvote/ev-ui/bobit`:

```jsx
import { Bobit } from '@empoweredvote/ev-ui/bobit';

<Bobit move="friendly" size={120} label="A friendly figure waves hello" />
<Bobit move="act:wave" dark size={160} rim={0} />
```

  Props: `move` (default `"friendly"`), `color`, `dark` (default false), `size` (canvas height in
  CSS px, default 120; the width follows the 7:9 aspect ratio, so 120 high is about 93 wide),
  `rim` (default 2), `className`, `label`. Without `label` the canvas is
  `aria-hidden`; give one only when the figure means something.
- **Moves.** A `move` is a loop name or a keyed act. Loops (generated from `LOOPS`): bored,
  friendly, present, shrug, confused, spent, notlistening, witsend, exhausted, sassy, stroll,
  shuffle, strut, scurry, march, sneak, trudge, carry, hefty, climb, rope, peek, jump, sit, read,
  holdannoyed, annoyed, greet, greetseat, standstill, paddleball, toddle, elder, elderangry, fall,
  scold, toddlemarch, presentup, heave, heave2, painhop, walk, carryGrip, cheer, dance, bow, clap,
  highfive, splayed, flail, offer, ponder. Keyed acts (from `ACTS`): `act:wave`, `act:jump`,
  `act:shrug`. Apps keep using the loop names until each swap to an act is approved. An unknown
  name draws the rest pose and warns in development.
- **Colour.** Tokens only. The default is muted blue `#00657C` on light and light blue `#59B0C4`
  on dark (`DEFAULT_COLOR`); set `dark` instead of choosing a colour. Pass `color` only as a
  token: `<Bobit>` takes a token name from `colors` (`color="evMutedBlue"`); the canvas API
  takes the token's value. Never pair a red figure and a blue figure as two sides; that is party coding, and
  the anti-partisan rule in section 8 applies to Bobits too.
- **Rims.** A rim is a thin background-coloured outline that keeps overlapping limbs and
  figures readable. It is 2 px for a single figure and 1 px in a crowd. Crowds use
  `createLayer(canvas)` (one shared offscreen layer, up to about 100 rimmed figures), which
  applies the 1 px default. `rim={0}` turns the rim off.
- **App props.** An app draws its own prop through the `prop(g, e, cut)` draw option: draw
  the prop on `g`, and call `cut(pathFn)` with the same path first so it gets a rim (`e` is the
  rim width in figure units). `propLayer: 'under'` (the default) draws it under the near arm,
  for something held in the hand; `propLayer: 'over'` draws it over the whole figure, where
  the built-in props go, rimmed against the body.
- **Reduced motion.** Under `prefers-reduced-motion: reduce` nothing moves. Each move has one
  still pose, the frame that best shows the action (wave mid-wave, jump at the top). `<Bobit>`
  handles this itself. An app that runs its own loop draws `stillJoints(move)` instead of an
  arbitrary frozen frame. `getMove(name)` and `stillTime(name)` are exported alongside it.
- **How to key a new move.** New moves are keyed acts, not hand-tuned loops. An act is a set of
  `track` keys, each `[time, { channel: value }, ease]`, in `DEFS` in `src/bobit/acts.js`. Start
  from the rest keys (`R0`), name only the channels that change, and finish with `'hold'`.
  Body channels: `aRU`/`aRE` right upper arm and elbow, `aLU`/`aLE` left, `lean`, `head`,
  `hunch`, `x` (slide the whole figure), `bob` (pelvis down, + = lower) and `air` (pelvis and
  feet up together, a jump). Leg channels depend on the act's `legs`:
  - `legs: 'ik'` (planted feet, the usual choice): legs move only through foot targets and the
    pelvis. `fRx`/`fLx` are each foot's x offset from the pelvis line (rest `17` / `-17`), and
    `fRy`/`fLy` its height above the ground (rest `0`); the knees are solved to reach them. So
    `bob` bends the knees with the feet planted, and raising `fRy` lifts the right foot.
    `lRU`/`lRK`/`lLU`/`lLK` are ignored here.
  - `legs: 'fk'`: `lRU`/`lRK` right thigh and knee, `lLU`/`lLK` left, in degrees; the lowest
    foot is kept on the ground. The foot targets are ignored here.

  Eases: `lin`, `io`, `in`, `out`, `snap`, `back`, `step`. `springs` is required (use `{}` for
  none); `stops` is optional hit-stops.

```js
nod: { dur: 2, knees: 'forward', legs: 'ik',
  springs: { head: [4, 0.3] },            // channel: [frequency, damping]
  stops: [{ t: 0.6, hold: 0.06 }],        // optional: freeze 0.06 s at 0.6 s
  keys: [
    [0, R0],
    // dip the knees (bob), lift the right foot 8 units and set it forward
    [0.5, { head: 12, bob: 6, aRU: 20, fRx: 24, fRy: 8 }, 'io'],
    [1.2, { head: -4, bob: 0, fRx: 17, fRy: 0 }, 'out'],   // foot back down at rest
    [2, 'hold'] ] },
```

  Then add its still time to `src/bobit/stills.js` as `'act:nod': <seconds>` (the best frame of
  the action), and have it confirmed against the contact sheet.
