# Empowered Vote — Infrastructure Primer

*Checked against production on 2026-11-05; re-checked 2026-12-17 (UptimeRobot and Upstash
claims were not re-checked). Supersedes the technical half of the February 2026
primer; the rest of that document is now [`philosophy.md`](./philosophy.md).*

This is the half that rots. Every factual claim below was verified against the live Supabase
project, the GitHub org, or a production HTTP response on the date above — or it is marked
`[UNVERIFIED]` or `[OPEN]`. If you are reading this more than a few months later, re-check
before trusting it, and move the date when you do.

The companion document, [`philosophy.md`](./philosophy.md), holds the philosophy, the three
pillars and the product rules. Those do not expire the same way and are not repeated here.

**A note on why this split exists.** The February primer stated, as fact, a database table that
does not exist, a column set that had been renamed, a branch convention that is wrong for the
repo that ships the primer, and a health-check recipe that reports green forever. None of it was
written carelessly; it was written accurately and then the system moved. A document that claims
"read this fully before writing any code" has to carry a date and a verification method, or it
quietly becomes the most confident wrong voice in the room.

---

## Account Architecture

Three tiers. **Presence of a profile row is the tier of record** — no tier flag is the source of
truth, though see the caveat below, which is the single most common thing to get wrong.

```
auth.users                          ← Supabase Auth
    └── public.users                ← our extension of auth identity          [TABLE]
        ├── civic_spaces.connected_profiles ← behind public.connected_profiles [TABLE]
        ├── connect.connected_profiles    ← a second Connect profile table    [TABLE]
        └── empower.empowered_profiles    ← Empower activated                 [TABLE]
```

Note the schema prefixes. No profile table lives in `public`, and the February primer's
diagram omitted the prefixes.

There are **two** tables named `connected_profiles`, and they are not two copies of one thing
(settled 2026-12-17):

- **`connect.connected_profiles` is the member record of truth**: one row per Connected member,
  with verification, XP, gems, districts and `account_standing`. "Presence of a row" means here.
- **`civic_spaces.connected_profiles` is Civic Spaces' own display cache** (name, avatar, theme,
  a copy of standing). It is written when a member is assigned a slice (`upsertConnectedProfile`)
  and its standing is mirrored by `accountStandingMirror.ts`. So it holds only members who have
  joined Civic Spaces: on 2026-12-17, 6 of the 14, every one of them also in `connect`.
  Posting is enforced by RLS calling `connect.caller_may_write()`, never by this copy.

### `public.connected_profiles` is a VIEW, not a table

```
public.connected_profiles         [VIEW]   ← read through this
civic_spaces.connected_profiles   [TABLE]  ← its source (pg_get_viewdef, 2026-12-17)
connect.connected_profiles        [TABLE]  ← NOT the view's source
connect.connected_profiles_public [VIEW]
```

Earlier versions of this primer said the view read `connect.connected_profiles`. It does not.

The view is what most consumers read. Two things about it surprise people:

- **`user_id` is `text`**, not `uuid` — unlike `inform.compass_responses.user_id`, which is
  `uuid`. Joins across that boundary need a cast.
- **It exposes `tier`, `account_standing` and `is_suspended` columns.** The rule "the tier is the
  presence of a row, never a status flag" describes the write model; the read surface does
  present a flag, and clients consume it. Focused Communities' `AccountUser` type carries `tier`
  and `account_standing` — it reads them from the accounts API's `/api/account/me`, whose shape
  mirrors this view rather than the no-flags rule. Do not write code that contradicts the read
  surface because a document told you flags do not exist.

`empower.empowered_profiles` exists and currently holds **0 rows**. `[OPEN]` Is Empower
pre-launch, or has the activation path moved? (Chris was not sure on 2026-12-17.)

### Display names

- `display_name` — pseudonym, shown in Connect contexts. Present on the `public` view.
- Legal names belong to Empower surfaces: `empower.empowered_profiles.legal_name` exists
  (checked 2026-12-17). The table is still empty, so nothing writes it yet.

---

## Compass and Stance Data Model

This grew from two columns into a subsystem. The February primer describes the two columns.

### `inform.compass_responses` — actual columns

```
user_id               uuid
topic_id              uuid
value                 numeric        ← was documented as stance_value
write_in_text         text           ← was documented as stance_text
visibility            text           ← text, not an enum
inverted              boolean
season_id             uuid           ← undocumented
answered_revision_id  uuid           ← undocumented
created_at            timestamptz
updated_at            timestamptz
deleted_at            timestamptz    ← soft delete, undocumented
```

Gone since February: `stance_type`, `stance_text`, `stance_value`, `calibrated_at`.
**`inform.compass_inferred` does not exist** in any schema. `[OPEN]` Abandoned, or planned and
not yet built? (Chris was not sure on 2026-12-17.) The February primer stated it as existing and nightly-batched, which is the kind
of claim that sends someone looking for a job that was never written.

### The stance tables

```
inform.compass_stances
inform.compass_stance_revisions
inform.stance_coder_labels
inform.stance_gold_labels
inform.stance_research_review
inform.topic_rewrite_stance_proposals
```

Stance text is versioned (`compass_stance_revisions`, and `compass_responses.answered_revision_id`
records which revision a person actually answered). There is a labelling and research-review
pipeline around stance quality. Treat stance text as versioned content, never as a literal you
can inline.

### Seasons

```
inform.seasons
inform.season_questions
```

Live and load-bearing — Focused Communities ships `useSeasons.ts` against them, and
`compass_responses.season_id` is populated. Any compass work has to account for which season a
response belongs to.

### Topics

`inform.compass_topics` columns include `is_live`, `is_active`, `version`, `went_live_at`,
`topic_key`, `office_scope` (array), `judicial_role` and `fc_community_slug` — the last being a
direct link from a compass topic to a Focused Communities community.

**61 topics are live** (64 total) as of the date above. The February primer's "all 20 live Top
Priority topics" is three times out of date, and it matters because it is written as an
enforcement threshold for empowerment.

`[OPEN]` What is the current calibration requirement — all live topics, or a named subset?
Not decided as of 2026-12-17.

**Stance display (ruled by Chris, 2026-12-17).** Users never see the numbers. A topic's stances
are a spectrum, shown as their descriptions in spectrum order, and **which end comes first is
randomised**: sometimes the 1 end is on top, sometimes the 5 end. Nobody should learn that the
liberal (or conservative) view always sits on top or at the bottom. The `1.0–5.0, .5 increments`
values are storage, not display. The February primer's "user-facing" was wrong.

---

## Database Architecture

Single Supabase project, shared across products. Schema-based separation, and there are **31
non-`pg_` schemas** (2026-12-17, Supabase-managed ones included), not the five the February
primer listed.

Application schemas, with relation counts on 2026-12-17:

| schema | tables | notes |
| --- | --- | --- |
| `public` | 13 + 13 views | identity extension, cross-product views |
| `inform` | 38 + 7 views | compass, topics, stances, seasons |
| `connect` | 19 + 3 views | profiles, communities, conversations |
| `empower` | 2 | currently empty |
| `essentials` | 100 + 12 views + 1 matview | the largest schema in the project |
| `treasury` | 44 + 2 views | Treasury Tracker |
| `transparent_motivations` | 23 + 1 matview | campaign finance |
| `trivia`, `validation_quests` | 13 each | |
| `meetings` | 17 | |
| `civic_spaces` | 12 | includes the Connect profile table behind `public.connected_profiles` |
| `listening` | 9 | |
| `compass_deprecated` | 8 | retired compass tables, still present |
| `ops` | 5 | job run log, reach and read stats, archive holds (new since 2026-11) |
| `behavior` | 4 | pseudonyms and name holds (new since 2026-11) |
| `judicial`, `staging`, `civic`, `steward`, `id_vault` | 2–6 each | |

Supabase-managed (`auth`, `storage`, `realtime`, `vault`, `extensions`, `net`, `cron`,
`graphql`, `graphql_public`, `supabase_migrations`) are not listed.

**PostGIS lives in `extensions`, not `public`** (Supabase moved it, and `btree_gist`, on
2026-12-16). The `ev_api` role has `extensions` on its search path; the Data API's
`authenticator` role does not, so an unqualified PostGIS call in a function reached through the
Data API fails with "function … does not exist" (42883). Schema-qualify PostGIS calls
(`extensions.st_…`) or pin `search_path` in the function. Do not fix it by exposing
`extensions` to the Data API.

**Always prefix.** `inform.compass_responses`, never bare `compass_responses` — and this applies
to the profile tables too.

**RLS always on.** Inform data readable by all; Connect data requires a connected profile;
Empower data requires an empowered profile. Database policies are the primary defence,
application checks the second layer.

**Migrations only, through the Supabase MCP `apply_migration`** — not `db push`. The project is
shared with EV-Accounts, and a push can carry another product's in-flight changes. Never make
manual production schema changes.

---

## Infrastructure and Services

### Supabase

Primary database, auth and file storage. Supabase Auth — do not build custom auth. The service
role key is server-side only and must never reach a client.

```
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # server-side only
```

### Render

Hosting, in **three shapes** — the February primer described only the first. On 2026-12-17
Render held 6 web services, 14 static sites and 14 cron jobs.

**Web Service** (a Node server). Two are running: `ev-accounts-api` (Express, on the
`standard` plan) serves `https://accounts-api.empowered.vote`, and `empowered-listening` runs
Next.js. All accounts-API routes carry the `/api/` prefix. Use `process.env.PORT`. Four older
web services are suspended on purpose: `focused-communities`, `civic-trivia-backend`,
`empowered-validation-quests` and `civic-spaces-slice-assignment`.

**Cron Job.** Scheduled ev-accounts jobs run as Render cron jobs named `ev-jobs-*` (LegiScan,
FEC, campaign-finance imports, trivia, reach report, job health and others).

**Static Site** (built SPA). Focused Communities runs this way at
`focused-communities-frontend.onrender.com`. Its Express backend is frozen (see that repo's
`FROZEN.md`) and the API now lives inside `ev-accounts`; the old web service is suspended
deliberately. **A static site serves `index.html` for every unmatched path**, which has a
consequence worth internalising — see UptimeRobot below.

Netlify is gone: no EV repo has a `netlify.toml` or `_redirects` (checked 2026-12-17). The
February primer's Netlify proxy no longer exists.

Two AWS pieces are live (checked 2026-12-17):

- **Route 53 hosts the DNS for `empowered.vote`** (nameservers `ns-*.awsdns-*`). Subdomains
  point at Render.
- **A Lambda relays newsletter sign-ups to Givebutter**, so the Givebutter key stays off the page.
  `ev-landing` calls it from `signup-relay.js`, `newsletter-page.js` and `privacy-page.js`. It
  accepts POST from `https://empowered.vote` only. This is why the content security policy
  allows its `lambda-url.us-east-1.on.aws` address. Do not remove that entry.

`[OPEN]` `ev-accounts/docs/infra` is an AWS CDK app from the earlier plan to move the API to AWS
(API Lambda, cron Lambdas, SQS, S3 + CloudFront). It is not the sign-up Lambda. Whether its
stack was ever deployed, and is still costing money, needs a look in the AWS console.

### Upstash

Managed Redis. Always implement an in-memory fallback; Redis being down must not crash the API.

```typescript
let redisClient: Redis | null = null;
try {
  redisClient = new Redis(process.env.REDIS_URL!);
} catch {
  console.warn('Redis unavailable, falling back to in-memory cache');
}
```

### GitHub

**Check the default branch before you branch.** It is not uniform across the org:

- `master` — `focused-communities`, `ev-accounts`, `Empowered-Listening`,
  `Civic-Trivia-Championships`, `empowered-validation-quests`, `transparent-motivations`
- `main` — `essentials`, `CompassV2`, `read-rank`, `fallacy-finders`, `civic-spaces`,
  `treasury-tracker`, `ev-ui`, `ev-landing`, `on-the-record`, `empowered-badges`, `ev-qa`,
  `ev-cto`, `ev-marketer`, `ev-analytics`, `ev-infra`, `ev-context`, `ev-relay`,
  `empowered-vote-static`

`git switch -c <branch> origin/main` fails outright in every `master` repo. Run
`git remote show origin | grep HEAD` or check the repo page.

Repository naming is **not** `empowered-[feature-name]`; only a handful of the org's 29 repos
(24 active, 5 archived, 2026-12-17) follow it. The
live conventions are `ev-*` for shared infrastructure and plain descriptive names for products.
Do not rename anything to match a pattern that does not exist.

`.env.example` always included. Never commit `.env` or secrets.

### UptimeRobot

Pings a health endpoint every 5 minutes. A real backend exposes:

```
GET /api/health → { "status": "ok", "timestamp": 1793861775541 }
```

Verified live on `accounts-api.empowered.vote`.

**Do not point a monitor at `/api/health` on a static site.** Focused Communities returns HTTP
200 with `content-type: text/html` for that path — the SPA fallback, not a health check. The
monitor would be green permanently, including while the site is completely broken. Monitor a
static site by fetching a real asset and asserting on its content type, or monitor the API it
depends on instead.

### empowered.vote

The landing site is the `ev-landing` repo: hand-written static HTML on Render, behind
Cloudflare (checked 2026-12-17). The February primer named Framer; nothing in production uses
Framer any more.

---

## Repo Layout

**There is no standard layout, and pretending otherwise sends people looking for directories that
do not exist.** The February primer's `backend/` + `frontend/` shape matches *none* of the
repos checked. What actually exists:

| repo | shape |
| --- | --- |
| `ev-accounts` | `backend/`, `app/`, `admin/`, `supabase/` — the only repo with `backend/` |
| `focused-communities` | `src/` (frozen backend), `frontend/` (Vite SPA), `supabase/` |
| `civic-spaces` | `src/`, `public/`, `supabase/` — Vite SPA |
| `treasury-tracker` | `src/`, `public/`, `supabase/`, `e2e/` |
| `Empowered-Listening` | `app/`, `components/`, `hooks/`, `lib/`, `store/` — **Next.js** |

Next.js is in production use and the February primer does not mention it at all.

Shared conventions that *are* real: a `supabase/` directory with CLI migrations, a `.planning/`
workspace in most repos, and `.github/workflows/` for CI.

**Read the repo's own `CLAUDE.md` first.** It is the authority for that repo and it is current in
a way this document cannot be.

---

## Development Principles

Unchanged and still correct:

- **Privacy by default.** Collect only what is necessary.
- **Value-driven architecture.** System goals align with user goals.
- **Equity of Opportunity.** No pay-to-win civic influence; gems are never for sale.
- **Memory over moderation.** Make origins and consequences transparent rather than deleting.
- **Anti-partisan by design.** Policy substance before party labels; local before state before
  federal.
- **Graceful degradation.** Redis down does not crash the API.
- **TypeScript everywhere.** Strict typing, no `any` without justification.
- **Migrations only**, via `apply_migration`.

Added, from what this audit turned up:

- **A check that cannot fail is not a check.** The `/api/health` monitor on a static site is the
  worked example: green forever, measuring nothing. Before trusting a green signal, confirm it
  can go red.
- **Date your claims.** Anything stating how production is configured carries the date it was
  verified. An undated claim is indistinguishable from a stale one.

---

## New Feature Checklist

1. **Check the default branch** (`master` or `main` — both are in use) and branch from it.
2. Read the repo's `CLAUDE.md`.
3. Scaffold to match the repo you are in, not to a template.
4. Create `.env.example`.
5. If it is a backend: add `GET /api/health` returning `{ status, timestamp }` immediately.
6. Supabase client: service role server-side, anon key client-side.
7. Redis with in-memory fallback, if used.
8. Identify or create the Supabase schema, and prefix every reference.
9. CI that runs the tests **of the code that ships** — not only the build, and not only a
   sibling package's suite.
10. Post-deployment: UptimeRobot on a real health endpoint, or on a static asset with a content-type
    assertion. Never on an SPA fallback path.

---

## Open questions for Chris

Marked `[OPEN]` above, collected:

1. `empower.empowered_profiles` has 0 rows — pre-launch, or superseded?
2. `inform.compass_inferred` — never referenced in `ev-accounts`; abandoned, or planned and
   unbuilt?
3. Calibration threshold for empowerment, now that 61 topics are live rather than 20.
4. Was the `ev-accounts/docs/infra` CDK stack ever deployed, and does any of it still run?

Settled on 2026-12-17: Framer serves nothing; the Netlify proxy is gone; `connect` is the
profile of record and `civic_spaces` is a cache; stance order is randomised and numbers are never
shown; the live AWS pieces are Route 53 and the sign-up Lambda.

---

*Verified 2026-11-05 and re-checked 2026-12-17 against the live Supabase project, the
EmpoweredVote GitHub org (29 repos), Render and production HTTP responses.*
*Supersedes the technical half of the February 2026 primer. Philosophy and pillars: [`philosophy.md`](./philosophy.md).*
*Maintainer: Chris — Founder, Empowered Vote*
