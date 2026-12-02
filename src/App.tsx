/**
 * Séance - Main application component.
 * 
 * Manages the full summon lifecycle:
 * - idle: initial state, waiting for URL input
 * - summoning: URL entered, fetching snapshots
 * - reading: article loaded and displayed
 * - fallback: proxy unavailable, embedded iframe with Availability API
 * - error: an error occurred
 */

import { useEffect, useRef, useState } from "react";
import SummonForm from "./components/SummonForm";
import ExampleLinks, { pinnedTimestampForUrl } from "./components/ExampleLinks";
import Timeline from "./components/Timeline";
import ReaderView from "./components/ReaderView";
import Graveyard from "./components/Graveyard";
import StatusBanner from "./components/StatusBanner";
import SummaryPanel from "./components/SummaryPanel";
import { useWayback } from "./hooks/useWayback";
import { useGraveyard } from "./hooks/useGraveyard";
import type { Article } from "./lib/extract";
import type { GraveyardEntry } from "./lib/storage";
import type { Snapshot, WaybackError } from "./lib/wayback";
import { normalizeUrl, domainOnlyUrl } from "./lib/url";
import { archiveUrlFor } from "./lib/share";
import { buildDeepLink, parseDeepLink } from "./lib/deeplink";

// Proxy chain, in order: the Worker first, the Pages Function second.
// A network that cannot reach workers.dev falls through to pages.dev
// before the app gives up and uses the Availability API fallback.
const proxyUrls = [
  import.meta.env.VITE_WAYBACK_PROXY_URL,
  import.meta.env.VITE_WAYBACK_PROXY_URL_2,
].filter((u): u is string => typeof u === "string" && u.length > 0);

/**
 * Main App component - orchestrates the séance lifecycle.
 */
export default function App(): React.ReactNode {
  const { state, snapshots, fallbackSnapshot, selectedSnapshot, error, fallbackMode, progress, summon, selectSnapshot, clearError } = useWayback(
    proxyUrls,
    {
      onResurrected: handleResurrected,
    },
  );
  const { entries, addEntry, removeEntry } = useGraveyard();

  // Track the current article for graveyard storage
  const [currentArticle, setCurrentArticle] = useState<Article | null>(null);

  // Track failed snapshots (failed to load individually)
  const [failedSnapshots, setFailedSnapshots] = useState<Map<string, string>>(new Map());

  // Whether the fallback iframe finished loading its archived page.
  // The Wayback replay can take a while on mobile; without this the
  // frame looks like a dead white box while it loads.
  const [fallbackFrameLoaded, setFallbackFrameLoaded] = useState(false);

  // A new fallback snapshot means a new frame load
  useEffect(() => {
    setFallbackFrameLoaded(false);
  }, [fallbackSnapshot]);

  // Track the last summoned URL so a no-snapshots error can offer a
  // one-click "Try domain only" retry.
  const [lastSummonedUrl, setLastSummonedUrl] = useState<string | null>(null);

  // Auto-summon from ?url= and ?ts= on first load. Invalid params are ignored.
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current) return;
    deepLinkHandled.current = true;
    const link = parseDeepLink(window.location.search);
    if (link) {
      setLastSummonedUrl(link.url);
      // A deep link without ts for a pinned example still opens the pinned
      // capture, exactly like pasting the URL or tapping its chip.
      void summon(link.url, link.timestamp ?? pinnedTimestampForUrl(link.url));
    }
    // Runs once on mount.
  }, []);

  function handleResurrected(article: Article): void {
    setCurrentArticle(article);
    // Keep the address bar shareable for the current resurrection.
    window.history.replaceState(
      null,
      "",
      buildDeepLink(
        `${window.location.origin}${window.location.pathname}`,
        article.snapshot.originalUrl,
        article.snapshot.timestamp,
      ),
    );
    addToGraveyard(article);
  }

  function addToGraveyard(article: Article): void {
    // Store the normalized URL so re-summoning and de-duplication use the
    // same form the user summoned. Keep the raw URL if it cannot be
    // normalized (it came from the archive record, so this is defensive).
    let url = article.snapshot.originalUrl;
    try {
      url = normalizeUrl(url);
    } catch {
      // Keep the raw URL.
    }
    const entry = {
      url,
      timestamp: article.snapshot.timestamp,
      title: article.title,
      resurrectedAt: new Date().toISOString(),
    };
    addEntry(entry);
  }

  function handleSummon(rawUrl: string, timestamp?: string): void {
    // Clear previous state before summoning
    clearError();
    setCurrentArticle(null);
    setFailedSnapshots(new Map());
    setLastSummonedUrl(rawUrl);
    // A pasted example URL opens its pinned capture unless the caller
    // already gave a timestamp (the chip does), so paste and chip agree.
    summon(rawUrl, timestamp ?? pinnedTimestampForUrl(rawUrl));
  }

  function handleSelectSnapshot(snapshot: Snapshot): void {
    // Clear current article to show loading state
    setCurrentArticle(null);
    selectSnapshot(snapshot);
  }

  function handleReSummon(entry: GraveyardEntry): void {
    // Clear state before re-summoning
    clearError();
    setCurrentArticle(null);
    setFailedSnapshots(new Map());
    summon(entry.url, entry.timestamp);
  }

  function handleTryDomainOnly(): void {
    const domainUrl = lastSummonedUrl ? domainOnlyUrl(lastSummonedUrl) : null;
    if (!domainUrl) return;
    handleSummon(domainUrl);
  }

  function handleRemoveGraveyard(url: string): void {
    removeEntry(url);
  }

  function getErrorMessage(err: WaybackError): string {
    switch (err.kind) {
      case "invalid-url":
        return "Invalid URL. Please enter a valid http:// or https:// URL.";
      case "no-snapshots":
        return "No snapshots found for this URL. Try the domain without a path.";
      case "proxy-down":
        return "The archive proxy is unavailable. Try again later.";
      case "snapshot-too-large":
        return "The snapshot is too large to reconstruct.";
      case "extraction-failed":
        return "Could not extract content from this snapshot.";
      case "network":
        return "Network error. Please check your connection.";
      default:
        return "An unexpected error occurred.";
    }
  }

  // Determine the current view based on state
  const isSummoning = state.status === "summoning";
  const isReading = state.status === "reading";
  const isFallback = state.status === "fallback";
  const isError = state.status === "error";

  // Get progress text for StatusBanner (StatusBanner expects string | undefined, not null)
  const progressText = isSummoning ? progress : undefined;

  // Domain-only retry for a no-snapshots error: only when the failed URL
  // actually has a path (or query/fragment) to drop.
  const domainOnly =
    isError && error?.kind === "no-snapshots" && lastSummonedUrl
      ? domainOnlyUrl(lastSummonedUrl)
      : null;

  return (
    <div className="app-shell">
      <header className="hero">
        <p className="hero-eyebrow">Kiroween 2026 · Resurrection</p>
        <h1>Séance</h1>
        <p className="hero-tagline">Paste a dead link. Watch it come back to life.</p>
      </header>

      <main className="app-main">
        {/* Status banner - loading, error, or fallback notices */}
        <StatusBanner
          status={
            isSummoning
              ? "loading"
              : isError
                ? "error"
                : isFallback
                  ? "fallback"
                  : isReading && currentArticle
                    ? "success"
                    : "idle"
          }
          message={
            isError && error
              ? getErrorMessage(error)
              : isReading && currentArticle
                ? `Resurrection complete: ${currentArticle.title}`
                : undefined
          }
          stage={progressText}
        />

        {/* One-click recovery for a no-snapshots error: retry the domain. */}
        {domainOnly && (
          <div className="error-recovery">
            <button type="button" className="error-recovery-button" onClick={handleTryDomainOnly}>
              Try domain only
            </button>
          </div>
        )}

        {/* Fallback mode notice (when proxy is not configured and not summoning/error) */}
        {fallbackMode && !isSummoning && !isError && !isFallback && (
          <div className="status-banner status-banner-fallback" role="status" aria-live="polite">
            <p className="status-banner-message status-banner-message-fallback">
              Using fallback mode, proxy unavailable. Limited functionality.
            </p>
          </div>
        )}

        {/* Main content areas */}
        <section className="summon-section" aria-label="Summon dead link">
          <SummonForm
            busy={isSummoning}
            progressText={progress}
            onSummon={handleSummon}
          />
          <ExampleLinks busy={isSummoning} onSummon={handleSummon} />
        </section>

        {/* Reading view */}
        {isReading && currentArticle && (
          <section className="reading-section" aria-label="Resurrected article">
            <ReaderView
              article={currentArticle}
              summarySlot={
                <SummaryPanel
                  articleTitle={currentArticle.title}
                  articleContent={currentArticle.blocks
                    .map((b) => {
                      if (b.type === "paragraph" || b.type === "heading" || b.type === "quote") {
                        return b.text;
                      }
                      if (b.type === "list") {
                        return b.items.map((item) => `• ${item}`).join("\n");
                      }
                      if (b.type === "code") {
                        return `[Code block: ${b.text.slice(0, 100)}${b.text.length > 100 ? "…" : ""}]`;
                      }
                      return "";
                    })
                    .join("\n\n")}
                />
              }
            />
          </section>
        )}

        {/* Fallback mode: show embedded iframe with closest snapshot */}
        {isFallback && fallbackSnapshot && (
          <section className="fallback-section" aria-label="Fallback archive view">
            <div className="status-banner status-banner-fallback" role="status" aria-live="polite">
              <p className="status-banner-message status-banner-message-fallback">
                <strong>Proxy unavailable.</strong> Showing closest snapshot from the Wayback Machine in an embedded frame.
                Timeline, reader view, and export require the proxy.
              </p>
            </div>

            {/* 
              Fallback iframe - shows the snapshot without scripts, so there is no Wayback toolbar (the toolbar needs scripts to run).
              Sandbox flags:
              - allow-forms: Allows forms (needed for archive interaction)
              - allow-popups: Allows popups (needed for archive links)
              - allow-same-origin: Allows same-origin content (needed for archive)
              - allow-modals: Allows modals (needed for some archive features)
              
              NOTE: We intentionally DO NOT use allow-scripts, allow-top-navigation
              or allow-pointer-lock. Archived pages must not run script inside our
              origin context; the "View on archive.org" button below opens the
              full interactive snapshot in a new tab instead, to prevent the
              iframe from taking over our page or accessing device features.
              This keeps the embedded archive isolated while still functional.
            */}
            {!fallbackFrameLoaded && (
              <p className="fallback-loading" role="status">
                Loading the archived page…
              </p>
            )}
            <div className="fallback-iframe-wrapper">
              <iframe
                className="fallback-iframe"
                src={archiveUrlFor(fallbackSnapshot.timestamp, fallbackSnapshot.originalUrl)}
                title={`Archive snapshot from ${fallbackSnapshot.timestamp}`}
                sandbox="allow-forms allow-popups allow-same-origin allow-modals"
                loading="lazy"
                referrerPolicy="no-referrer"
                allow="encrypted-media; picture-in-picture"
                onLoad={() => setFallbackFrameLoaded(true)}
              />
            </div>
            <p className="fallback-archive-link">
              <a
                className="summon-form-button"
                href={archiveUrlFor(fallbackSnapshot.timestamp, fallbackSnapshot.originalUrl)}
                target="_blank"
                rel="noopener noreferrer"
              >
                View on archive.org
              </a>
            </p>
          </section>
        )}

        {/* Timeline (always show when snapshots exist, even during reading) */}
        {(snapshots.length > 0 || isError) && (
          <section className="timeline-section" aria-label="Snapshot timeline">
            <h2 className="timeline-section-title">Timeline</h2>
            <Timeline
              snapshots={snapshots}
              selectedTimestamp={selectedSnapshot?.timestamp}
              failed={failedSnapshots}
              onSelect={handleSelectSnapshot}
            />
          </section>
        )}

        {/* Error state (no snapshots) */}
        {isError && (
          <section className="error-section" aria-label="Error">
            <div className="error-card" role="alert">
              <h2>Resurrection failed</h2>
              <p>{getErrorMessage(error!)}</p>
              {error?.kind === "proxy-down" && (
                <p>
                  The proxy is unavailable. Set <code>VITE_WAYBACK_PROXY_URL</code> in your environment
                  or deploy the Cloudflare Worker proxy.
                </p>
              )}
              <button
                type="button"
                className="summon-form-button"
                onClick={() => clearError()}
              >
                Try Again
              </button>
            </div>
          </section>
        )}

        {/* Graveyard - only show in non-fallback mode */}
        {!isFallback && (
          <section className="graveyard-section" aria-label="Resurrection graveyard">
            <Graveyard
              entries={entries}
              onResummon={handleReSummon}
              onRemove={handleRemoveGraveyard}
            />
          </section>
        )}
      </main>

      <footer className="app-footer">
        <p>
          Séance resurrects dead web pages from the Wayback Machine. No account,
          no API key, no tracking.
        </p>
      </footer>
    </div>
  );
}
