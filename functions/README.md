This folder holds the site's only server-side code: the Race Report API and the
[Wardrobe API](#wardrobe-api-mohibbcomapiwardrobe). Everything else is static,
client-side, no-build-step (see the root [README](../README.md)).

# Race Report API

A single Cloudflare Pages Function that returns a full-analysis F1 race
report as a standalone HTML document.

- **On-demand only.** There's no scheduled job anywhere in this repo. Call
  the endpoint whenever you want a report.
- **No email sending.** The endpoint returns HTML; sending it wherever it
  needs to go (Gmail, forwarding, some future automation) is a separate,
  manual step outside this repo.
- **Deployed automatically** as part of the same Cloudflare Pages project —
  Cloudflare auto-detects the `functions/` directory on push. No
  `wrangler.toml` or separate Workers project needed.

## Endpoint

```
GET /api/race-report
GET /api/race-report?session_key=<key>
GET /api/race-report?session_key=latest
```

| Query param   | Required | Description |
|---------------|----------|-------------|
| `session_key` | No       | An [OpenF1](https://api.openf1.org) session key, or the literal string `latest`. **Omitting it entirely defaults to `latest`** — the simplest URL, `/api/race-report`, just works. |
| `format`      | No       | `html` (default) or `json`. Any other value (including omitting the param) is treated as `html`. See [Response](#response) below. |
| `sections`    | No       | Comma-separated list selecting which report elements to include, from: `classification`, `fastest_lap`, `race_history`, `tyre_strategy`, `safety_car`. Case-insensitive, whitespace is trimmed. **Omitting it entirely includes all five** (the full, backward-compatible report). If every token is unrecognized (or the param is present but empty), it also falls back to all five rather than yield an empty report. These are the same five names used as JSON top-level keys — see [JSON response shape](#json-response-shape). |

Only `GET` is supported.

The endpoint only ever reports on **Race** sessions. `session_key=latest`
resolves to the most recently *completed* Race of the current F1 weekend
(same liveness convention as `pitwall/live/`): it looks at every session of
the latest meeting, picks the Race, and requires it to have finished.

## Response

`content-type` is `text/html; charset=utf-8` for `format=html` (the default)
or `application/json; charset=utf-8` for `format=json` — for both success and
error responses. `cache-control` is identical between the two formats for the
same resolved session.

| Status | When |
|--------|------|
| `200`  | Report rendered. May still be a *partial* report if one or more OpenF1 endpoints failed to respond after retries — see [Resilience](#resilience--caching) below; a footer note (html) / `partial_failures` array (json) lists which endpoints degraded. |
| `404`  | `session_key` doesn't resolve to any session (or `latest`'s meeting has no Race session at all yet). |
| `409`  | The resolved session is a Race, but it hasn't finished yet. |
| `422`  | The resolved session exists and has finished, but isn't a Race (e.g. Qualifying, Practice). |
| `502`  | The initial OpenF1 `sessions` lookup itself failed (network/upstream error), so no session could be resolved at all. |

`cache-control` on a `200` response: `public, max-age=86400` for an explicit
`session_key` (a finished session's data is immutable), `public,
max-age=300` for `session_key=latest` (a moving target — a new session can
start at any time).

### JSON response shape

With `format=json`, a `200` response is a single JSON object:

```jsonc
{
  "session": { /* raw OpenF1 session object */ },
  "meeting": { /* raw OpenF1 meeting object, or null if that lookup failed */ },
  "pitwall_url": "https://mohibb.com/pitwall/#y=2024&m=1219&s=9158",  // deep link to this race in Pit Wall
  "partial_failures": ["laps"],      // OpenF1 endpoints that degraded, if any
  "sections_included": ["classification", "fastest_lap"],
  // then, one key per entry in sections_included:
  "classification": [ /* … */ ],
  "fastest_lap": { /* … */ }
  // "race_history" / "tyre_strategy" / "safety_car" only appear if requested
}
```

`sections_included` always lists the *effective* set (post-fallback, in
canonical order), so a caller can tell whether an unrecognized `sections`
value fell back to the full default. Each conditional key is the same plain
data `_lib/analysis.js` computes for the HTML report — `race_history` is the
raw trace data (no rendered chart; that's only built for the HTML response),
`tyre_strategy` is `{complete, strategies, hasStintRows}`, etc.

An error response (any non-`200` status) with `format=json` looks like:

```json
{ "error": { "status": 404, "title": "Not Found Error", "message": "…" } }
```

## Report contents

The rendered page is a single self-contained HTML document — inline
`<style>`, no external stylesheet/CDN, **no `<script>` at all** — so it's
safe to forward, paste elsewhere, or use as an email body. See
[Email compatibility](#email-compatibility) below for what that guarantee
actually took.

1. **Header** — event name, circuit, session date (Europe/Oslo), and a link
   to the same race on [Pit Wall](https://mohibb.com/pitwall/) (deep-linked
   via its `#y=&m=&s=` hash so it opens directly on that session). The JSON
   response exposes the same link as `pitwall_url`.
2. **Classification** — final position, driver, team, laps completed, plus
   each driver's median clean-lap pace and gap to the fastest. Sorted by
   position (not re-sorted by pace). Laps completed (rather than a
   finish-time gap) is what distinguishes finishers from retirees/lapped
   cars, since OpenF1's free historical data doesn't expose a sourced
   classification/results field.
3. **Fastest lap** — driver, team, lap number, time.
4. **Race history** — a rasterized PNG chart (embedded as a `data:` URI, no
   `<img>` external fetch) of each driver's running gap to the race winner,
   lap by lap, **capped to the top 10 classified drivers** for readability.
   Safety Car/VSC periods are shaded; pit in-laps are marked with ringed
   dots. Rendered server-side by `_lib/png.js` at 2x resolution and
   box-downsampled to 1x for cheap anti-aliasing — see
   [Email compatibility](#email-compatibility) for why it's a raster image
   and not `<svg>`. The y-scale compares each driver's *peak* gap rather
   than pooling every lap point: if one car falls far enough behind that it
   would otherwise flatten every other driver's line to the baseline, that
   car's line is clipped at the chart edge instead and a note is appended
   below the chart.
5. **Tyre strategy** — each driver's reconstructed stints (compound + lap
   range) as plain text (`SOFT 1-18 (18) · MEDIUM 19-40 (22) · ...`, the
   compound name colored). Falls back to a plain notice if OpenF1's
   stint feed for that session is incomplete (missing an opening stint or
   has gaps), rather than render misleading bars.
6. **Safety Car / VSC periods** — a table of every period (or "None").
7. **Footer** — data-source credit, plus which OpenF1 endpoints (if any)
   failed and were degraded.

## Email compatibility

The HTML report is designed to be fetched by some outside automation (a
Google Apps Script job, a manual forward, whatever) and dropped straight
into an email body — this repo has no email-sending code itself (see
above), but the HTML needs to survive that trip, Outlook included. Several
things broke it in practice, all now fixed in `_lib/report.js`/`_lib/png.js`:

- **No CSS custom properties.** The stylesheet used to define its palette
  as `:root{ --bg:#EDE8DD; ... }` and reference it everywhere via
  `var(--bg)`. Most email rendering engines (Gmail included) don't support
  CSS custom properties at all and silently drop the declaration, so every
  color/font-family driven by a `var()` fell back to the client default —
  this is what made the emailed report look unstyled compared to the
  browser version. Fixed by baking literal hex values into the generated
  `<style>` block (via a plain JS `const C = {...}` object) instead.
- **No `<svg>`.** The race-history chart used to be an inline `<svg>` line
  chart. Email clients (Gmail and Outlook both) strip `<svg>` elements from
  HTML bodies outright — the chart just vanished, regardless of styling.
  Fixed by rendering the same chart as a small rasterizer + pure-JS PNG
  encoder (`_lib/png.js`, no external dependency — it uses the Workers
  runtime's built-in `CompressionStream('deflate')` for the zlib-compressed
  `IDAT` chunk) and embedding it as `<img src="data:image/png;base64,...">`,
  which every mainstream email client (including Gmail) renders.
- **No flexbox / inline-block chips.** Outlook's Word-based rendering
  engine has no flexbox support, and largely ignores `width`/`height`/
  `padding` on non-table inline elements (the old `.legend`/`.cmp-tag`
  pattern of an empty `<i>` swatch sized via CSS). Both were replaced with
  plain colored text (e.g. the tyre-strategy compound name itself is
  colored, instead of a colored swatch next to plain text) — no reliance on
  inline-block sizing at all.
- **No HTML5 sectioning elements.** `<header>`/`<section>`/`<footer>`
  aren't reliably styled by Outlook's Word engine. Replaced with plain
  `<div class="...">` throughout.
- **Table header/body misalignment.** Outlook's table layout can drift a
  `<thead>` out of alignment with its `<tbody>` when column widths are
  content-driven. Every data table now sets `table-layout:fixed` with an
  explicit `<colgroup>` (percentage widths) plus
  `cellpadding="0" cellspacing="0" border="0"` attributes, so columns are
  pinned regardless of client.
- **Boxed "no data" notices.** The `.state` badge/box (background, border,
  border-radius, inline-flex) was simplified to a plain paragraph with a
  bold label prefix — no box-model properties Outlook might drop.
- Not fixed, and not fixable from this side: the Google Fonts `<link>` in
  `<head>` is ignored by most email clients (external stylesheets/fonts are
  blocked), so an emailed report always falls back to system fonts. This is
  cosmetic only — it doesn't affect layout or the chart.

## Resilience & caching

- **Edge caching.** Every OpenF1 call in `_lib/openf1.js` is cached via
  Cloudflare's Cache API (`caches.default`): an hour for historical
  per-session endpoints (`laps`, `stints`, `pit`, `position`,
  `race_control`, `drivers`, `meetings` — immutable once a session's
  finished), 30 seconds for the `session_key=latest` lookup itself. Without
  this, every request/refresh is a fresh, stateless Function invocation
  firing 6–8 concurrent OpenF1 calls with no browser-side cache to fall back
  on — which OpenF1 intermittently rate-limits (visible as missing
  driver/team data, or a full `502`).
- **Retries.** A failed fetch retries up to twice with jittered exponential
  backoff before giving up.
- **Per-section degradation.** The six data-fetching calls (`drivers`,
  `laps`, `stints`, `pit`, `position`, `race_control`) run in parallel via
  `Promise.allSettled`, not `Promise.all`. Any one of them can fail
  independently — the report still returns `200` with whatever sections it
  could build, and lists the rest in the footer. This mirrors
  `pitwall/script.js`'s own per-panel retry/fallback philosophy.

## Examples

```bash
# the latest completed race, simplest form
curl https://mohibb.com/api/race-report

# same, explicit
curl "https://mohibb.com/api/race-report?session_key=latest"

# a specific past session
curl "https://mohibb.com/api/race-report?session_key=9158"

# JSON instead of HTML
curl "https://mohibb.com/api/race-report?format=json"

# JSON, only two of the five sections
curl "https://mohibb.com/api/race-report?format=json&sections=classification,fastest_lap"
```

## Architecture

```
functions/
  api/
    race-report.js   route: GET /api/race-report -> onRequestGet
  _lib/
    openf1.js         OpenF1 fetch helpers, edge caching, session resolution/validation
    analysis.js        pure computation: classification, fastest lap, tyre strategy,
                        safety-car parsing, race pace, race-history traces
    report.js          HTML rendering (page shell + section templates + race-history chart)
    png.js              dependency-free PNG encoder + software rasterizer, used to render
                        the race-history chart as an email-safe raster <img>
    sections.js         shared `sections` query-param vocabulary + parser (html + json)
    json.js             JSON serialization for format=json (reuses analysis.js's output)
```

`_lib/` is excluded from Cloudflare Pages' automatic routing (any
`_`-prefixed directory is never treated as a route) — it's purely an import
target for `api/race-report.js`.

The analysis logic is **ported**, not imported, from `pitwall/script.js`'s
pure functions (`theoretical`, `bestLap`, `reconstructStints`,
`parseSafety`, etc.). `pitwall/script.js` can't be imported directly into a
Pages Function: it references `window`/`document`/`sessionStorage` at
module scope, none of which exist in the Workers runtime. Ported functions
keep the same algorithms; anything not needed by this report (quali pace,
car-performance ratings, tyre-degradation slope modelling, the strategy
simulator, undercut calc) was deliberately left out.

## Running locally

There's no `package.json`/`wrangler.toml` in this repo — pull the tooling
on demand, same as everything else here:

```bash
npx wrangler@latest pages dev .
```

This serves the static site *and* the Functions (unlike `npx serve .`,
which is static-only and won't execute `functions/`). Then:

```bash
curl -i "http://127.0.0.1:8788/api/race-report?session_key=<a known finished Race session_key>"
```

## Testing changes

Because the response is generated dynamically, it isn't covered by this
repo's `html-validate`/`stylelint`/`pa11y-ci` CI checks (those only scan
static `*.html`/`*.css` files) — only `functions/**/*.js`'s syntax is
checked automatically. Changes to `_lib/report.js` need manual verification:
render a report and eyeball the markup/CSS, e.g. by saving the response body
to a file and opening it in a browser. When touching `_lib/png.js` or the
race-history chart specifically, also confirm the emitted `<img>`'s
`data:image/png;base64,...` payload actually decodes to a valid image (e.g.
extract it, base64-decode it, and open the resulting `.png` file) rather than
just checking that the HTML string contains the tag.

# Wardrobe API (mohibb.com/api/wardrobe)

The API behind `mohibb.com/wardrobe/`. All routes need a signed-in user, and
errors are `{ "error": { "code", "message" } }`.

| Route | What it does |
|---|---|
| `GET login` | Cloudflare Access shows its sign-in here, then the user returns to `/wardrobe/` |
| `GET me`, `PATCH me` | Email and tagging model (`tag_model`) |
| `GET items`, `POST items` | List all; create from a form with `full`, `thumb` (JPEGs) and `upload_key` |
| `PATCH items/:id`, `DELETE items/:id` | Edit fields, `favorite`, `archived`; delete with photos |
| `POST items/:id/tag` | Claude fills in the details from up to 3 photos |
| `POST items/:id/photos` | Add a photo (at most 6 per item) |
| `POST items/:id/photos/:photoId/main`, `DELETE items/:id/photos/:photoId` | Choose the main photo; delete one |
| `GET photos/:photoId/full`, `GET photos/:photoId/thumb` | The JPEG |

## Setup

In the Pages project, under **Settings**, for Production (and Preview if wanted):

| Name | Kind | Value |
|---|---|---|
| `WARDROBE_DB` | D1 binding | database `wardrobe` |
| `WARDROBE_PHOTOS` | R2 binding | bucket `wardrobe-photos` |
| `ANTHROPIC_API_KEY` | Secret | a Claude API key |
| `ACCESS_TEAM_DOMAIN` | Variable | `https://<team>.cloudflareaccess.com` |
| `ACCESS_AUD` | Variable | the Access application's AUD tag |

The Access application covers `mohibb.com`, path `api/wardrobe`, with a policy
that allows named email addresses. Redeploy after changing bindings. Until all
of this exists the API answers 503 or 401, never with data.

Schema changes are numbered files in `_lib/wardrobe/migrations/`, applied by hand
to the D1 database, once each and in order.

## Running locally

```
npx wrangler pages dev . --d1 WARDROBE_DB=wardrobe --r2 WARDROBE_PHOTOS \
  -b WARDROBE_DEV_USER=me@example.com -b ANTHROPIC_API_KEY=<key>
```

`WARDROBE_DEV_USER` skips sign-in and only works on localhost. The local database
starts empty, so apply the migrations to it first.

## Rebuilding the Anthropic SDK bundle

In an empty folder outside this repo (currently version 1.25.0):

```
npm i @anthropic-ai/sdk@<version> esbuild
echo 'export { default } from "@anthropic-ai/sdk";' > entry.js
npx esbuild entry.js --bundle --minify --format=esm --platform=neutral \
  --main-fields=module,main --conditions=workerd,worker,browser \
  --legal-comments=inline --outfile=anthropic.min.js
```
