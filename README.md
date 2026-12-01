# @empoweredvote/ev-ui

Shared React component library for the [Empowered Vote](https://empowered.vote) civic engagement platform. Used across CompassV2, essentials, read-rank, civic-spaces, and other Empowered Vote apps.

[![npm version](https://img.shields.io/npm/v/@empoweredvote/ev-ui.svg)](https://www.npmjs.com/package/@empoweredvote/ev-ui)

## Installation

```bash
npm install @empoweredvote/ev-ui
```

The package is on public npm — no auth or `.npmrc` configuration required.

### Peer dependencies

```bash
npm install react react-dom @react-spring/web
```

Supported versions: React 17+, `@react-spring/web` 9+.

## Usage

```jsx
import { RadarChartCore, PoliticianCard, SiteHeader } from '@empoweredvote/ev-ui';
import { BallotIcon, CompassIcon } from '@empoweredvote/ev-ui';
```

### Design tokens

Design tokens (colors, spacing, typography) are exported separately and can be used directly or via the Tailwind preset:

```js
// tailwind.config.js
import evPreset from '@empoweredvote/ev-ui/tailwind-preset';

export default {
  presets: [evPreset],
  // your config
};
```

Direct token import:
```js
import { colors, spacing } from '@empoweredvote/ev-ui/tokens';
```

## Components

### Charts
- **`RadarChartCore`** — Interactive radar/spider chart with animated transitions, dual dataset overlays (e.g., your compass vs. a politician's), clickable spokes for inversion, and dynamic label wrapping.

### Politician Display
- **`PoliticianCard`** — Politician summary card with photo, title, district
- **`PoliticianProfile`** — Full profile page with contact, bio, legislative record
- **`CommitteeList`** — Committees section with leadership badges, used by `LegislativeRecord` and the council record page; hides itself when there are no rows
- **`CommitteeTable`** — Committee memberships and leadership roles
- **`LegislativeInlineSummary`**, **`LegislativeRecord`** — Bill/vote history
- **`CouncilVoteRecord`** — City council votes, with who sponsored each item
- **`CouncilSponsorships`** — Items a city council member authored or co-sponsored
- **`JudicialScorecard`**, **`JudicialRecordDetail`** — Judicial record display
- **`SocialLinks`** — Social media icon links
- **`IssueTags`** — Topic/issue tag pills
- **`StanceAccordion`** — Collapsible stance list by topic

### Layout
- **`SiteHeader`** — Top nav bar with `defaultNavItems`, `defaultCtaButton` helpers
- **`Header`** — Simpler page header
- **`FilterSidebar`** — Filterable sidebar for results pages
- **`CategorySection`**, **`SubGroupSection`**, **`GovernmentBodySection`** — Grouped content sections

### Forms
- **`AuthForm`** — Login/signup form

### Icons
- **`BallotIcon`**, **`CompassIcon`**, **`BranchIcon`**

### Hooks
- **`useMediaQuery(query)`** — Responsive breakpoint hook

## Sign-in session (security audit F6-04)

Apps keep the visitor's access token **in memory only**, never in `localStorage` or
`sessionStorage`, where any script on the page could copy it. On page load and on a
401 they ask the accounts API for a fresh token with `GET /api/auth/session`, which
reads an httpOnly cookie no script can read.

```js
import { accountsApiBase, createAccessTokenHolder, purgeStoredTokens } from "@empoweredvote/ev-ui/session";

const session = createAccessTokenHolder({ apiBase: accountsApiBase(import.meta.env.DEV) });
purgeStoredTokens(["ev_token"]);            // delete what older builds stored
await session.refresh();                     // 'authenticated' | 'signed_out' | 'unavailable'
```

**No token in the address (audit F6-05).** The sign-in page sends people back to the
plain app address, and the app signs in from the cookie. Never accept a token from
the address (`#access_token=`): a fragment carries no proof of who put it there, so
a link holding someone else's token would sign the visitor into that account.
`takeHashToken()` is kept only for apps that still call it: since 0.22.0 it strips
such a fragment from the address bar and returns `null`.

`unavailable` (a server or network failure) never signs anyone out: the holder keeps
its token. Only a 401 does. Show a loading state until the first check finishes, so
a signed-in visitor never sees the signed-out page flash.

### Local development: no setup

A page on `localhost` never receives the `.empowered.vote` cookie, and the real
sign-in page never sends anyone back to `localhost`. Two dev-only pieces fix that:

- `liveApiProxy()` (`@empoweredvote/ev-ui/dev`, in `vite.config`) forwards `/api`
  to the live API and stores its sign-in cookie for `localhost`.
- `DevSignIn` (`@empoweredvote/ev-ui/dev-sign-in`) is a copy of the real sign-in
  page that signs in through that proxy. Import it **only** behind a dev check, with
  a dynamic import, so a production build never contains it:

```js
if (import.meta.env.DEV) {
  const { DevSignIn } = await import("@empoweredvote/ev-ui/dev-sign-in");
}
```

## Releasing

This package uses an **automated publish-and-fan-out pipeline**:

```bash
npm version patch    # or minor / major
git push origin main --follow-tags
```

That's it. The tag push triggers `.github/workflows/publish.yml` which:

1. Publishes to npm using **OIDC trusted publishing** (no `NPM_TOKEN` — provenance attestations auto-generated)
2. Fires `repository_dispatch` to every consumer repo
3. Each consumer opens a PR bumping the dependency
4. Patch/minor bumps auto-merge after build-check passes
5. Render auto-deploys each consumer on merge

See [`README-AUTOBUMP.md`](./README-AUTOBUMP.md) for full pipeline details, how to add a new consumer, and debugging tips.

## Development

```bash
npm install
npm run build       # tsup produces ESM + CJS bundles to dist/
```

## Design System Viewer

Design tokens are also rendered to a design system preview page deployed to GitHub Pages whenever `design-system/` or `src/tokens.js` changes on `main`. See `.github/workflows/deploy-design-system.yml`.

## License

Internal / Empowered Vote organization. See repository for details.
