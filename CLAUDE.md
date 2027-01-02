# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Personal landing page for mohibb.com. Static, data-driven, no build step, no
dependencies, no framework.

## Working on PRs

Whenever a PR is opened or updated in this repo, fetch the latest Cloudflare
Pages bot comment on it and surface the **Preview URL** and **Branch Preview
URL** to the user — they always need these to check the deploy. If the work
is on a subproject (e.g. `pitwall/`, `pdf/`), append that
subproject's path (e.g. `/pitwall/`) to both URLs.

## Structure

```
index.html              page shell markup, plus a #groups mount point
style.css, script.js    page shell styles and render logic
projects.json           the project list (edit this to update the page)
pdf/                     PDF Merger tool, served at mohibb.com/pdf/
pitwall/                 Pit Wall · Analyse: completed-session analysis, served at mohibb.com/pitwall/
pitwall/live/            Pit Wall companion: live F1 dashboard, at mohibb.com/pitwall/live/
wardrobe/                Wardrobe: private clothes catalogue, served at mohibb.com/wardrobe/
functions/               Cloudflare Pages Functions — the Race Report and Wardrobe APIs (see below)
favicon.svg, robots.txt, sitemap.xml   shared static assets
_redirects               sends old URLs of removed projects to the landing page
.github/workflows/validate.yml         CI checks (see Validation below)
.stylelintrc.json, .pa11yci.json       config for the CI checks
README.md
```

## Architecture

- `index.html` is markup only, plus a `#groups` mount point. Styles live in
  the sibling `style.css`, render logic in the sibling `script.js`, linked
  via `<link rel="stylesheet">` / `<script src>`. The `application/ld+json`
  block stays inline in the HTML.
- On load, the script fetches `projects.json` and renders project "groups"
  (e.g. "F1", "Tools") into cards via `groupHtml`/`cardHtml`.
- Each project item has a `status` of `soon`, `wip`, or `live`:
  - `live` renders as a clickable link to `url` with a green "Live" tag and
    hover arrow.
  - `wip`/`soon` render as non-clickable, dimmed cards with a tag.
- Cards are numbered automatically per group, in JSON order.
- To launch a project: change its `status` to `live` in `projects.json`,
  commit, push — no HTML changes needed.

## Running locally

Must be served over HTTP, since `fetch('./projects.json')` does not work from
`file://`:

```
npx serve .
```

## PDF Merger (mohibb.com/pdf)

`pdf/` is a self-contained, client-side PDF merge/reorder tool built on
`pdf-lib` (bundled as `pdf/pdf-lib.min.js`, loaded via `<script src>`). It
shares this repo's design tokens (colors, fonts) from `index.html` but has
its own `pdf/style.css`/`pdf/script.js`. All merging happens in-browser;
nothing is uploaded.

It's served at `mohibb.com/pdf/` automatically as part of this same Pages
deployment (output directory `/` includes `pdf/`) — no separate project or
domain needed.

## Pit Wall (mohibb.com/pitwall)

`pitwall/` is a self-contained, client-side F1 session-analysis page:
`index.html` (markup) plus sibling `style.css`/`script.js` (Chart.js is the
only external dependency, loaded from CDN). It's the landing experience for
digging into any *completed* session: theoretical best laps, qualifying
potential, race lap charts (with an optional toggle to mark pit stops), tyre
strategy, and long-run race pace, all built on OpenF1's historical data.
Sections shown depend on the picked session's type (practice / qualifying /
race) via `showView()`; a qualifying session further splits into a
**Qualifying** tab (raw one-lap analysis) and a **Pre-Race** tab (the
forward-looking predictors: race pace indicator, tyre degradation, strategy
projection, estimated pit loss), toggled by `#viewTabs`.

- Served at `mohibb.com/pitwall/` as part of this same Pages deployment
  (output directory `/` includes `pitwall/`) — no separate project needed.
- A "Live" button in the top nav links to `pitwall/live/`, a companion page
  (own `index.html` + `style.css`/`script.js`, shares the same design tokens
  and fonts) for the live F1 control-room dashboard. It shows what's
  happening in the current/most recent F1 session plus current-season
  standings, and an idle countdown to the next race when no session is live.
  When IDLE, it can show the results of the *previous* session behind a
  spoiler gate (hidden by default, with a reveal button; resets automatically
  when the session changes).
  - Data: **OpenF1** (`api.openf1.org`) for live session data — polled every
    3s (`POLL_MS`) only while a session is LIVE, dropping to 15s
    (`POLL_ENDED_MS`) once the session has ended but is still in its grace
    window, never while IDLE. **Jolpica** (`api.jolpi.ca`, Ergast successor)
    for championship standings + schedule: the schedule is fetched once on
    load / manual refresh, while standings are re-polled every 5 min
    (`STANDINGS_POLL_MS`) while a session is live. Jolpica is volunteer-run
    and rate-limited, so it's polled at this slow cadence (not the live 3s
    cadence) and never faster.
  - Season so far: under the standings, a Chart.js line chart of cumulative
    points per round (drivers/constructors × points/gap-to-leader, top 5
    highlighted, teammates dashed). Built from Jolpica race + sprint results
    (paginated, not per-round standings) and cached in localStorage
    (`pitwall.season`) keyed on a standings signature — only re-fetched when
    the standings change. Not spoiler-gated, same as the standings table.
    Also fetches the season calendar (`{season}.json`) to know what's left:
    a sentence above the chart says what the leader needs to clinch (strict
    "lead > points left" — ties go to countback), and a dashed elimination
    line (leader minus max points still available, `MAX_PTS`) shades the
    out-of-reach zone. The x axis is always the full calendar (future rounds
    empty), with a fixed y-axis width and right padding so every view lines
    up identically.
  - Cache-busting: `index.html` links `style.css?v=YYYYMMDD` and
    `script.js?v=YYYYMMDD`. Pages serves JS/CSS with a 4 h browser cache
    (the HTML itself is never cached), so **bump both `v=` values to the
    current date whenever `script.js` or `style.css` changes** — otherwise
    returning visitors get new markup with a stale script.
  - Liveness: `sessions?session_key=latest` decides LIVE (now between
    `date_start`/`date_end` + 10 min grace) vs IDLE. IDLE is the common case
    and is a designed screen (next-race countdown in Europe/Oslo time), not
    an error.
  - Design: dark "control-room" base, F1-red (`#E10600`) reserved for the
    live pulse and fastest-stop highlight only. Shares the landing page's
    typography (Plus Jakarta Sans + Newsreader italic) plus IBM Plex Mono for
    timing numerals. All times shown in Europe/Oslo.
  - Served at `mohibb.com/pitwall/live/` as part of this same Pages
    deployment — no separate project needed. The old `/pitwall/analyse/` URL
    is kept as a redirect stub to `/pitwall/` for old bookmarks/SEO.

### Race Report API (mohibb.com/api/race-report)

`functions/api/race-report.js` is a **Cloudflare Pages Function** that returns
a full-analysis F1 race report as a standalone HTML document: `GET /api/race-report` (defaults to the most
recently completed Race; pass `?session_key=<key>` for a specific past
session, or the explicit `?session_key=latest`). On-demand only — no
scheduled job, no email-sending code anywhere in this repo. Deployed
automatically as part of this same Pages project (Cloudflare auto-detects
`functions/` on push, no `wrangler.toml` needed).

**Full API reference — endpoint contract, status codes, report contents,
caching/resilience behaviour, architecture, and how to run it locally — is
documented in [`functions/README.md`](functions/README.md), not here.**

## Wardrobe (mohibb.com/wardrobe)

A private clothes catalogue, inspired by Wardrowbe (github.com/Anyesh/wardrowbe,
MIT) and rebuilt for Pages. It is being built in stages; **stage 1** (upload, AI
tagging, search, edit, archive, export) is what exists. Planned: 2 outfits and
weather, 3 wear/wash tracking and insights, 4 household sharing, 5 scheduled
suggestions (needs a separate Worker, since Pages has no cron), 6 extras.

- `wardrobe/` is the page: plain ES modules, no build step, installable, with a
  service worker (`sw.js`) for offline browsing. It holds nothing private, so it
  is public, `noindex`, and left out of `sitemap.xml`.
- `functions/api/wardrobe/[[path]].js` is the API, with its code in
  `functions/_lib/wardrobe/`. Cloudflare Access guards `/api/wardrobe` **only**:
  guarding the page too would let the offline copy hide the sign-in screen. The
  API also verifies the Access token itself, because `*.pages.dev` addresses
  bypass Access. Never weaken that check.
- Data is in D1 (`WARDROBE_DB`) and photos in R2 (`WARDROBE_PHOTOS`). Every query
  must be limited to the signed-in user's rows.
- `wardrobe/vocabulary.js` is the one list of allowed types, colours and so on,
  shared by page and API.
- When a page file changes, bump both `?v=` values in `wardrobe/index.html`. When
  files are added or renamed, update `SHELL_FILES` in `sw.js`.
- `functions/_lib/wardrobe/anthropic.min.js` is the bundled official SDK.

Setup, API routes, local running and how to rebuild the SDK bundle are in
[`functions/README.md`](functions/README.md).

## Design tokens

Shared `:root` CSS custom properties, defined per-page (no shared stylesheet)
but kept consistent across `index.html`, `pdf/`, and `pitwall/`:

- Core palette: `--bg` (#EDE8DD), `--card` (#F7F3EA), `--ink` (#211D17),
  `--ink-2`/`--ink-3` (muted text), `--line`/`--line-soft` (borders),
  `--accent`/`--accent-ink` (#B4471F rust, used for highlights/links),
  `--live` (#2E6F4F, "Live" status green).
- `pitwall/` and `pitwall/live/` extend this with `--bg-2`, `--card-2`,
  `--ink-4`, status colors `--green`/`--yellow`/`--red`/`--blue`/`--sc`, and
  `--mono` (IBM Plex Mono).
- Fonts (Google Fonts, loaded per-page): **Plus Jakarta Sans** for body/UI,
  **Newsreader** italic for "eyebrow"/lede copy, **IBM Plex Mono** for
  timing/numeric data in Pit Wall.

When adding a new page, copy the `:root` block from the closest existing page
rather than reinventing values.

## Adding a new page

Each page (`index.html`, `pdf/index.html`, `pitwall/index.html`,
`pitwall/live/index.html`) repeats the same `<head>` boilerplate:
canonical `<link>`, Open Graph + Twitter meta tags, `theme-color`, favicon
link, and an `application/ld+json` block. When adding a new top-level page:

- Copy and adapt this boilerplate (title, description, canonical/OG URLs,
  ld+json) from the closest existing page.
- Add the new URL to `sitemap.xml` (with appropriate `changefreq`/`priority`).
- Add the new URL to `.pa11yci.json` so it's covered by the accessibility
  check in CI.

## Validation (CI)

`.github/workflows/validate.yml` runs on every push/PR via `npx` (no
package.json/lockfile needed — the site itself stays dependency-free):

- **syntax**: every `*.json` file parses, every inline `<script>` in
  `*.html` (non-`src`, JS or `application/ld+json`) is syntactically valid,
  and every `*.js` file (excluding `*.min.js`) is syntactically valid.
- **html**: `html-validate` against all `*.html`.
- **css**: `stylelint` (config in `.stylelintrc.json`, extends
  `stylelint-config-recommended`) against inline `<style>` blocks in
  `*.html` and all `*.css` files.
- **accessibility**: `pa11y-ci` (WCAG2A, config in `.pa11yci.json`) against
  the served site — currently `/`, `/pitwall/`, `/pitwall/live/`, `/pdf/`,
  `/wardrobe/`.

When adding a new top-level page, add its URL to `.pa11yci.json` so it's
covered by the accessibility check.

`functions/**/*.js` (the Race Report API) is covered by the same repo-wide
JS syntax check above — no workflow changes needed. Its dynamically
generated HTML response is **not** covered by html-validate/stylelint/
pa11y-ci (those only scan static `*.html`/`*.css` files), so changes to
`functions/_lib/report.js` need manual verification instead (render it and
eyeball the markup/CSS).

## Deployment

Deployed via Cloudflare Pages:
- Connect repo to Cloudflare Pages with an empty build command and output
  directory `/`.
- Custom domains `mohibb.com` and `www.mohibb.com` point at this Pages
  project.
- Each other project listed in `projects.json` lives in its own repo / Pages
  project on its own subdomain (e.g. `shopping.mohibb.com`).
- Cloudflare Pages auto-detects the `functions/` directory on push and
  deploys the Race Report API alongside the static site — no `wrangler.toml`
  or separate Workers project needed.
