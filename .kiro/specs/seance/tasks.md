# Tasks: Séance

Implementation plan for the Séance feature spec. Execute with Kiro CLI v3,
one task at a time (or one wave at a time, tasks inside a wave are
independent and may run concurrently). Mark each task `[x]` only when its
acceptance criteria pass: `npm test`, `npm run typecheck`, and
`npm run lint` must stay green after every task.

Requirement references (R) point to `requirements.md`; NFR to its
non-functional section.

## Wave 1: Foundations (no dependencies)

- [x] **T1. Verify scaffold and install dependencies**
  - Run `npm install`, then `npm run build`, `npm test`, `npm run
    typecheck`, `npm run lint`. Fix any version or config issue the scaffold
    has (peer conflicts, missing types) without changing the stack.
  - Files: `package.json`, configs (only if a fix is needed).
  - Acceptance: all four commands pass on a clean checkout. (NFR5)

- [x] **T2. URL normalization (`src/lib/url.ts`) + property tests**
  - Implement `normalizeUrl`, `isHttpUrl`, and tracking-parameter stripping
    per design.md. Tracking parameters: any `utm_*`, `fbclid`, `gclid`,
    `msclkid`.
  - Files: `src/lib/url.ts`, `src/lib/url.test.ts`.
  - Acceptance: unit tests cover scheme/host casing, default ports,
    duplicate slashes, tracking params; PBT covers idempotence, round-trip
    validity, and param preservation (200 runs). (R1.1, R1.2)

- [x] **T3. Timestamp utilities (`src/lib/time.ts`) + property tests**
  - Implement `parseTimestamp` (strict 14-digit validation, rejects
    impossible dates), `formatTimestamp`, `formatDisplay`.
  - Files: `src/lib/time.ts`, `src/lib/time.test.ts`.
  - Acceptance: PBT covers parse/format round-trip, rejection of invalid
    strings, and chronological ordering (200 runs). (R2.1, R3.5)

- [x] **T4. Local storage (`src/lib/storage.ts`) + unit tests**
  - Implement Graveyard CRUD and API-key get/set, all guarded for
    unavailable localStorage. Cap the Graveyard at 50 entries (drop oldest).
  - Files: `src/lib/storage.ts`, `src/lib/storage.test.ts`.
  - Acceptance: add/list/remove round-trip works; all functions return safe
    defaults when localStorage throws. (R5.1–R5.4, R7.1)

## Wave 2: Data layer (depends on Wave 1)

- [x] **T5. Wayback client (`src/lib/wayback.ts`) + tests**
  - Implement `WaybackClient` (`listSnapshots` via CDX through the proxy
    with monthly collapse over 200 rows, `closestSnapshot` via the
    Availability API direct, `fetchSnapshot` via the proxy with a 5 MB
    guard), the pure `parseCdxRows` parser, and the typed `WaybackError`.
    20 s timeout on every fetch.
  - Files: `src/lib/wayback.ts`, `src/lib/wayback.test.ts`,
    `src/lib/__fixtures__/` (CDX JSON, availability JSON).
  - Acceptance: mocked-fetch unit tests cover all three methods and every
    error kind; PBT covers CDX parsing (header-row skip, column tolerance,
    200 runs). (R1.3–R1.6, R2.3, R6.1)

- [x] **T6. Article extraction (`src/lib/extract.ts`) + tests**
  - Implement `extractArticle`: DOMParser → Readability → rewrite image/link
    URLs to archived copies → sanitized `ContentBlock[]`. Drop scripts,
    styles, forms, iframes. Fall back to raw text when Readability finds
    nothing.
  - Files: `src/lib/extract.ts`, `src/lib/extract.test.ts`,
    `src/lib/__fixtures__/` (snapshot HTML sample).
  - Acceptance: extraction of the fixture yields the expected title and
    blocks; no `<script>` survives; relative image URLs are rewritten to
    `web.archive.org/web/<ts>im_/…`. (R3.1–R3.4)

- [x] **T7. Export builders (`src/lib/export.ts`) + tests**
  - Implement `toMarkdown`, `toStandaloneHtml`, and `download`. Markdown
    includes title, original URL, snapshot timestamp, and content. HTML is
    standalone (inline CSS, no scripts).
  - Files: `src/lib/export.ts`, `src/lib/export.test.ts`.
  - Acceptance: exported Markdown contains title + URL + timestamp +
    content; exported HTML renders without network (except images).
    (R4.1–R4.2)

## Wave 3: UI components (depends on Wave 2)

- [x] **T8. SummonForm component + tests**
  - URL input with label, submit button, inline validation errors, disabled
    state while summoning, staged progress text via props.
  - Files: `src/components/SummonForm.tsx`,
    `src/components/SummonForm.test.tsx`.
  - Acceptance: invalid input shows an error and calls no handler; valid
    submit calls `onSummon` with the raw input; button disables while
    `busy`. (R1.1, R1.2, R8.2, R8.3)

- [x] **T9. Timeline component**
  - Year/month-grouped snapshot list with counts, current-selection marking,
    per-entry error display, keyboard-navigable.
  - Files: `src/components/Timeline.tsx`.
  - Acceptance: groups render in reverse chronological order; selecting an
    entry calls `onSelect` with that snapshot; failed entries stay visible
    with an error note. (R2.1, R2.2, R2.4)

- [x] **T10. ReaderView component + tests**
  - Renders `Article` blocks (headings, paragraphs, quotes, lists, images,
    code), snapshot date + original URL + archive.org link, export buttons,
    and the summary action slot.
  - Files: `src/components/ReaderView.tsx`,
    `src/components/ReaderView.test.tsx`.
  - Acceptance: all block types render; no `dangerouslySetInnerHTML` is
    used anywhere; export buttons are disabled without an article.
    (R3.1–R3.5, R4.3)

- [x] **T11. Graveyard + StatusBanner components**
  - Graveyard: newest-first list, one-click re-summon, remove button,
    empty state. StatusBanner: loading stages, errors, fallback notice
    (aria-live polite).
  - Files: `src/components/Graveyard.tsx`,
    `src/components/StatusBanner.tsx`.
  - Acceptance: Graveyard renders entries newest-first and re-summons on
    click; StatusBanner announces state changes to assistive tech.
    (R5.2, R5.3, R6.2, R8.3)

- [x] **T12. Wayback MCP server (tools/mcp-wayback/) + enable it**
  - Build a small stdio MCP server with `@modelcontextprotocol/sdk`
    exposing two tools: `wayback_closest` (Availability API lookup for a
    URL) and `wayback_timeline` (CDX query via the public CDX endpoint,
    monthly-collapsed). No API key needed. Add a README in
    `tools/mcp-wayback/` and flip the `wayback` entry in
    `.kiro/settings/mcp.json` from `"disabled": true` to enabled.
  - Files: `tools/mcp-wayback/server.mjs`,
    `tools/mcp-wayback/package.json`, `tools/mcp-wayback/README.md`,
    `.kiro/settings/mcp.json`.
  - Acceptance: `node tools/mcp-wayback/server.mjs` starts and answers an
    MCP `tools/list` request; both tools return real Wayback data for
    `example.com`; `kiro-cli mcp list` shows the server as configured.

## Wave 4: Wiring and polish (depends on Wave 3)

- [x] **T13. App wiring: hooks + state machine**
  - Implement `useWayback` (summon lifecycle, snapshot list, current
    article, fallback detection) and `useGraveyard`, then wire `App.tsx`:
    idle → summoning (staged progress) → reading / error / empty states.
    Record successful resurrections in the Graveyard.
  - Files: `src/hooks/useWayback.ts`, `src/hooks/useGraveyard.ts`,
    `src/App.tsx`.
  - Acceptance: full summon → read flow works in `npm run dev` against the
    local worker (`npm run worker:dev` + `.env.local`); fallback mode
    triggers when the proxy URL is unset. (R1.3–R1.6, R5.1, R6.1–R6.3)

- [x] **T14. Optional AI summary (user key only)**
  - Add a "Summarize" action in `ReaderView`, visible only when an
    OpenRouter key is stored in localStorage. Call the OpenRouter chat API
    with a free model and a short prompt; render the summary inline; inline
    error on failure. Add a small settings control to save/clear the key.
  - Files: `src/lib/summary.ts`, `src/components/SummaryPanel.tsx`,
    `src/components/ReaderView.tsx` (slot wiring).
  - Acceptance: without a key, no summary UI appears and no AI request is
    made; with a key, a summary renders for a loaded article; failures show
    an inline error and keep the page readable. (R7.1–R7.3)

- [x] **T15. Deploy the proxy and verify end-to-end (manual)**
  - Deploy the Worker (`npm run worker:deploy`), set `VITE_WAYBACK_PROXY_URL`
    in `.env.local`, then verify the production build (`npm run build` +
    `npm run preview`) end-to-end with three known-dead URLs: `vine.co`,
    `geocities.com`, and one dead blog URL of your choice. Check summon →
    timeline → read → export for each.
  - Files: none (verification only; record the results in a short note in
    `README.md` if anything differs from the design).
  - Acceptance: all three URLs resurrect; timeline selection works; both
    exports download. (R1–R4)

- [x] **T16. Accessibility + responsive polish**
  - Audit at 360 px width (no horizontal scroll), keyboard-only navigation
    (visible focus everywhere), `prefers-reduced-motion` (disable decorative
    animation), and screen-reader announcements for summon results/errors.
  - Files: `src/index.css`, components (as needed).
  - Acceptance: criteria R8.1–R8.4 verified by hand in the browser.
    (R8.1–R8.4)

- [x] **T17. Final verification**
  - Run `npm run build`, `npm test`, `npm run typecheck`,
    `npm run lint` on a clean checkout. Confirm the production JS bundle is
    under 500 KB gzipped and that no `console.error` appears during a
    normal summon.
  - Files: none (verification only).
  - Acceptance: all four commands pass; bundle size recorded in the task
    result. (NFR4, NFR5)

- [x] **T18. Repo hygiene for submission**
  - Re-read `README.md` against the built app and fix any drift; confirm
    `LICENSE` (MIT) is present, `.gitignore` does not ignore `.kiro`, and
    `.kiro/` contains specs, steering, hooks, MCP settings, and the
    reviewer agent. Remove the scaffold placeholder copy from `App.tsx` if
    any remains.
  - Files: `README.md`, `src/App.tsx` (only if placeholder copy remains).
  - Acceptance: `git status` shows a clean, committable tree; a stranger
    can clone, `npm install`, `npm run dev`, and summon a dead link.

## Wave 5: Additions (sharing, discovery, hardening)

- [x] **T19. Deep links (`src/lib/deeplink.ts`) + property tests**
  - `parseDeepLink` reads `?url=` and `?ts=`; `buildDeepLink` builds them.
    Invalid params are ignored. App auto-summons on load and updates the
    address bar with `history.replaceState` after each resurrection.
  - Files: `src/lib/deeplink.ts`, `src/lib/deeplink.test.ts`, `src/App.tsx`,
    `src/hooks/useWayback.ts`, `src/lib/time.ts` (`nearestTimestamp`).

- [x] **T20. Share and citation**
  - ReaderView: Copy link, Copy citation, and `navigator.share` when
    available; aria-labels on export buttons.
  - Files: `src/lib/share.ts`, `src/lib/share.test.ts`,
    `src/components/ReaderView.tsx`.

- [x] **T21. One-click examples**
  - vine.co, geocities.com, and blog.posterous.com (verified Wayback
    captures from 2008) under the summon form.
  - Files: `src/components/ExampleLinks.tsx` and its test.

- [x] **T22. Social meta**
  - Open Graph and Twitter Card tags in `index.html`, with a generated
    1200x630 `public/og-image.png`.

- [x] **T23. Keyboard shortcut and graveyard search**
  - `/` focuses the URL input outside text fields; Graveyard filters by URL
    or title.
  - Files: `src/components/SummonForm.tsx`, `src/components/Graveyard.tsx`.

- [x] **T24. Accessibility and hardening**
  - StatusBanner `success` status announces a resurrection. Fallback iframe
    drops `allow-scripts`; a "View on archive.org" button opens the snapshot
    in a new tab.
  - Files: `src/components/StatusBanner.tsx`, `src/App.tsx`.

- [x] **T25. Timeline cross-month selection test**
  - Files: `src/components/Timeline.test.tsx`.

- [x] **T26. Pin geocities.com example to the Jan 2007 capture**
  - The newest geocities.com capture is the Internet Archive's Petabox page, not a GeoCities page. The example now pins timestamp 20070104042307 (verified Yahoo! GeoCities homepage, title "Yahoo! GeoCities: Get a free web site with easy-to-use site building tools"). ExampleLink gains an optional timestamp, passed through handleSummon to summon.
  - Files: `src/components/ExampleLinks.tsx`, `src/components/ExampleLinks.test.tsx`, `src/App.tsx`.

- [x] **T27. Wave 6: post-review fixes (2 Dec, after the Kiro Web final review)**
  - Fix the three Medium findings (README/tasks.md drift, Graveyard live
    region scope, re-summon timestamp) plus the low-cost Low findings:
    neutral retry message, Availability fallback honours the requested
    timestamp, og:url / og:site_name / image alt tags, visible `/` shortcut
    hint with aria-keyshortcuts, share-button accessible names matching
    their visible text, share-status re-announcement on repeated copies,
    OpenRouter disclosure in the summary panel, and the broken fallback
    iframe comment. Add tests for the live-region scope, the timestamped
    Availability call, the `/` hint, and the OG tags.
  - Files: `src/App.tsx`, `src/components/Graveyard.tsx`,
    `src/components/ReaderView.tsx`, `src/components/SummonForm.tsx`,
    `src/components/SummaryPanel.tsx`, `src/hooks/useWayback.ts`,
    `src/lib/wayback.ts`, `src/index.css`, `index.html`, `README.md`,
    `tasks.md` (+ tests).
  - Acceptance: full suite green; live E2E confirms the re-summoned
    geocities Graveyard entry shows the Jan 2007 homepage, not Petabox.

- [x] **T28. Wave 7: "Try domain only" recovery + summon form styling (2 Dec, from real user feedback on X)**
  - A user tried the placeholder URL (https://example.com/dead-page) and
    got "No snapshots found", while the error already suggested trying the
    domain. Add a one-click "Try domain only" button on no-snapshots
    errors that drops the path and re-summons the domain (new
    `domainOnlyUrl` helper in `src/lib/url.ts`, tracked last-summoned URL
    in `App.tsx`). Also style the previously unstyled summon form
    (label, input, gold Summon button, spinner, error text) with the
    design tokens, so the button no longer renders as the browser/iOS
    default.
  - Files: `src/App.tsx`, `src/lib/url.ts`, `src/index.css`, `README.md`,
    `tasks.md` (+ tests).
  - Acceptance: full suite green; live E2E: summon the placeholder URL,
    see the error with the button, click it, and the example.com homepage
    resurrects; 390px screenshot shows the gold Summon button.

- [x] **T29. Wave 8: second proxy (Pages Function) + fallback loading state (2 Dec, from Andi testing on his phone)**
  - Andi pasted https://vine.co/ on his iPhone and got "Proxy unavailable"
    with a blank white frame. The Worker was up (CDX 200 from this machine),
    but his phone could not reach workers.dev while archive.org still
    worked, so the app fell back. The frame did load minutes later (Vine
    archived-state notice), it was just slow with no loading state.
  - Fix: same proxy logic deployed as a Cloudflare Pages Function
    (`pages-fallback/functions/proxy.ts`, `seance-proxy-fallback.pages.dev/proxy`);
    WaybackClient tries the Worker first, then the Pages Function, and only
    then falls back to the Availability API (new `VITE_WAYBACK_PROXY_URL_2`).
    The fallback frame now shows "Loading the archived page…" until its
    onLoad fires, so it never looks like a dead white box.
  - Files: `pages-fallback/functions/proxy.ts`, `src/lib/wayback.ts`,
    `src/hooks/useWayback.ts`, `src/App.tsx`, `src/index.css`, `README.md`,
    `tasks.md` (+ tests).
  - Acceptance: full suite green; both proxy URLs return CDX 200 via curl;
    live E2E: the reader view still works; Andi tests vine.co from his phone
    (the only check that proves pages.dev gets through his network).

- [ ] **T30. Wave 9: pasted example URLs open the pinned capture (2 Dec, from Andi testing the paste flow)**
  - Andi pasted https://geocities.com and got "Welcome to the US Petabox"
    (the newest capture, 21 Aug 2013), while the geocities.com chip opens
    the pinned Jan 2007 Yahoo! GeoCities homepage. Paste and chip must agree:
    new `pinnedTimestampForUrl` helper in `src/components/ExampleLinks.tsx`
    (matches ignoring scheme, www, case and trailing slash) is applied in
    `App.tsx` `handleSummon` and in the deep-link effect whenever no
    timestamp was given explicitly.
  - Files: `src/components/ExampleLinks.tsx`, `src/App.tsx`, `README.md`,
    `tasks.md` (+ tests).
  - Acceptance: full suite green; live E2E: paste geocities.com and the
    2007 GeoCities homepage resurrects; paste blog.posterous.com unchanged.
