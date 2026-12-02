# Séance: Raise Dead Links

> Paste a dead link. Watch it come back to life.

Séance resurrects dead web pages (link rot). Give it a URL that returns 404,
or whose domain is long gone, and it finds the page's archived snapshots in the
[Wayback Machine](https://web.archive.org/), reconstructs a clean, readable
version of the page, and lets you read it, browse its snapshot timeline, and
export it as Markdown or HTML.

Built for **Kiroween 2026** (category: **Resurrection**), a Halloween-themed
hackathon by [Kiro](https://kiro.dev) on Devpost. The project is built
spec-first with Kiro: see [`.kiro/`](#built-with-kiro).

## How it works

```mermaid
flowchart LR
    U[Paste dead URL] --> N[Normalize URL]
    N --> P{Proxy available?}
    P -->|Yes| C[CDX API: full snapshot timeline]
    P -->|No| A[Availability API: closest snapshot]
    C --> S[Fetch raw snapshot HTML]
    A --> F[Embedded frame]
    S --> R[Readability extraction]
    R --> V[Reader view + timeline + export]
```

1. **Summon**: paste any URL. Séance normalizes it (scheme, trailing slash,
   `www`, tracking parameters) and asks the Wayback Machine for snapshots.
   If no snapshots exist for the exact URL, the error banner offers a
   one-click "Try domain only" retry that drops the path and searches the
   domain instead.
2. **Timeline**: pick any snapshot from the page's history, grouped by year
   and month.
3. **Read**: the archived HTML is reconstructed into a clean reader view
   (title, content, images rewritten to their archived copies).
4. **Export**: download the resurrected page as Markdown or standalone HTML.
5. **Graveyard**: every resurrection is kept in a local history so you can
   revisit past séances. No account, no server-side storage.
6. **Share**: every resurrection has a shareable deep link (`?url=` and
   `?ts=`) that re-summons the same snapshot when opened. The reader view
   offers Copy link, Copy citation, and native Share.
7. **Examples and shortcuts**: three one-click dead sites under the form
   (vine.co, geocities.com pinned to its Jan 2007 homepage, and
   blog.posterous.com). Pasting an example URL opens the same pinned
   capture as its chip, so a pasted geocities.com shows the 2007 GeoCities
   homepage instead of the newest capture. Press `/` to focus the URL input,
   and filter the Graveyard by URL or title.

No API key is needed for the core flow. An optional AI summary is available:
with a user-provided OpenRouter key (stored only in the browser), the reader
view offers a Summarize action that renders an inline summary. It is never
required.

## Architecture

Séance is a client-side single-page app (Vite + React + TypeScript) that
deploys as a static site on GitHub Pages, plus one tiny Cloudflare Worker
that acts as a CORS proxy for the Wayback Machine.

**Why a proxy?** Verified 22 Nov 2026 from this machine:

| Wayback endpoint | Browser-callable? | Evidence |
| --- | --- | --- |
| CDX search API (`web.archive.org/cdx/...`) | ❌ No `Access-Control-Allow-Origin`; `OPTIONS` → 405 | curl header check |
| Raw snapshot fetch (`web.archive.org/web/<ts>id_/...`) | ❌ No `Access-Control-Allow-Origin` | curl header check |
| Timemap (`web.archive.org/web/timemap/...`) | ❌ No `Access-Control-Allow-Origin` | curl header check |
| Availability API (`archive.org/wayback/available`) | ✅ `Access-Control-Allow-Origin: *` | curl header check |

So the browser can ask "is there a snapshot?" directly, but it cannot list
snapshots or read snapshot HTML without a proxy. The Worker (`worker/proxy.ts`,
~60 lines) forwards only `GET` requests to `web.archive.org` and `archive.org`,
adds `Access-Control-Allow-Origin: *`, and caps responses at 5 MB. It needs no
key and no account on the reader's side.

**Two proxies, tried in order.** On 2 Dec 2026 the Worker answered fine from
a desktop network but was unreachable from a phone on a mobile network
(while archive.org itself still worked there), so the app fell back to the
embedded frame. The same proxy logic now also runs as a Cloudflare Pages
Function (`pages-fallback/functions/proxy.ts`) at
`https://seance-proxy-fallback.pages.dev/proxy`. The app tries the Worker
first, then the Pages Function, and only then falls back. Set the second URL
with `VITE_WAYBACK_PROXY_URL_2`. Keep both proxy files in sync.

**Fallback:** without a proxy (or when the proxy is unreachable), Séance
falls back to the Availability API directly from the browser and shows the
closest snapshot in an embedded frame (no scripts, so no Wayback toolbar;
use the "View on archive.org" button for the full interactive snapshot),
with a banner explaining that the reader view and timeline need the proxy. The browser cannot fetch CDX data
or snapshot HTML directly, so the full experience (timeline, reader view,
export) needs the proxy. The Availability API (which is CORS-open) is also
used by the bundled MCP server's `wayback_closest` tool.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check + production build |
| `npm run preview` | Serve the production build |
| `npm test` | Vitest test suite (unit + property-based) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

### Proxy

```bash
npm run worker:dev      # local worker on http://localhost:8787
npm run worker:deploy   # deploy to Cloudflare (free tier, no card)
```

Set the deployed proxy URL for the app with `VITE_WAYBACK_PROXY_URL`
(see `.env.example`, copy it to `.env.local`). Without it, the app runs in
fallback mode.

## Built with Kiro

This project is developed spec-first with Kiro CLI v3. Everything Kiro needs
lives in [`.kiro/`](.kiro/):

| Piece | What it is |
| --- | --- |
| `.kiro/specs/seance/` | Feature spec: `requirements.md` (EARS), `design.md`, `tasks.md` |
| `.kiro/steering/` | Persistent context: `product.md`, `tech.md`, `structure.md`, `testing-standards.md` |
| `.kiro/hooks/` | Automation: typecheck + lint on save, test suite after each spec task |
| `.kiro/settings/mcp.json` | MCP servers: `fetch` (web fetch) and `wayback` (custom Wayback tools) |
| `.kiro/agents/reviewer.json` | Read-only reviewer agent (haiku model, test/typecheck shell only) |

Property-based tests (Vitest + fast-check) cover URL normalization, snapshot
timestamp parsing/formatting, and CDX row parsing. Note: Kiro's built-in
Correctness (PBT) feature is IDE-only, so PBT here is implemented with the
fast-check library instead.

## Deployment

Live demo: https://andipangeranm142.github.io/seance/

The production build (`dist/`) is published to the `gh-pages` branch and
served by GitHub Pages. The Worker (`seance-proxy`) is deployed separately
with `npm run worker:deploy` at
https://seance-proxy.andipangeranm142.workers.dev, and its URL goes into
`VITE_WAYBACK_PROXY_URL` at build time.

## License

MIT, see [LICENSE](LICENSE).
