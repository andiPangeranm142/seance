/**
 * useWayback hook for Séance.
 * 
 * Manages the summon lifecycle: URL validation, snapshot listing,
 * snapshot fetching, article extraction, and fallback detection.
 * 
 * State machine:
 * - idle: initial state, no URL entered
 * - summoning: URL entered, snapshots being fetched
 * - reading: snapshots available, article loaded
 * - fallback: proxy unavailable, Availability API + embedded iframe used
 * - error: an error occurred (invalid URL, no snapshots, proxy down, etc.)
 */

import { useState, useCallback, useMemo, useRef } from "react";
import { WaybackClient, WaybackError, Snapshot } from "../lib/wayback";
import { extractArticle } from "../lib/extract";
import { Article } from "../lib/extract";
import { normalizeUrl } from "../lib/url";
import { nearestTimestamp } from "../lib/time";

/**
 * Max snapshots to try during one summon before giving up. The newest
 * capture is often a redirect stub with no readable content (geocities.com:
 * every capture from 2009 onward is a 197-byte Yahoo redirect), so a summon
 * must walk back to an older capture instead of failing outright.
 */
const MAX_SUMMON_ATTEMPTS = 5;

/**
 * CDX record length below this is almost certainly a redirect stub, not a
 * real page (geocities stubs: 534-858 bytes; real pages: 3,300+). Used only
 * to order walk-back candidates, never to exclude the newest snapshot.
 */
const SUBSTANTIAL_RECORD_BYTES = 1_000;

/**
 * Snapshot for fallback mode (no full article extraction).
 */
export interface FallbackSnapshot {
  timestamp: string;
  originalUrl: string;
  statusCode: number;
}

/**
 * Fallback state for the hook.
 */
export interface FallbackState {
  status: "fallback";
  snapshot: FallbackSnapshot;
}

/**
 * Summon states for the hook.
 */
export type SummonState =
  | { status: "idle" }
  | { status: "summoning"; progress: string }
  | { status: "reading"; article: Article; snapshots: Snapshot[] }
  | FallbackState
  | { status: "error"; error: WaybackError };

/**
 * useWayback hook options.
 */
export interface UseWaybackOptions {
  onResurrected?: (article: Article) => void;
}

/**
 * useWayback hook return value.
 */
export interface UseWaybackReturn {
  state: SummonState;
  snapshots: Snapshot[];
  fallbackSnapshot: FallbackSnapshot | null;
  selectedSnapshot: Snapshot | null;
  error: WaybackError | null;
  fallbackMode: boolean;
  progress: string | undefined;
  summon: (url: string, timestamp?: string) => Promise<void>;
  selectSnapshot: (snapshot: Snapshot) => Promise<void>;
  clearError: () => void;
}

/**
 * Hook that manages the Wayback Machine summon lifecycle.
 * 
 * @param proxyUrls - One proxy URL, a list tried in order, or null for fallback mode
 * @param options - Optional callback when resurrection succeeds
 * @returns Hook state and actions
 */
export function useWayback(
  proxyUrls: string | string[] | null,
  options: UseWaybackOptions = {},
): UseWaybackReturn {
  const [state, setState] = useState<SummonState>({ status: "idle" });
  const [selectedSnapshot, setSelectedSnapshot] = useState<Snapshot | null>(null);
  const [fallbackSnapshot, setFallbackSnapshot] = useState<FallbackSnapshot | null>(null);
  const stateRef = useRef<SummonState>(state);

  // Keep ref in sync with state
  stateRef.current = state;

  // Fallback mode when no proxy URL is set
  const fallbackMode =
    proxyUrls === null || (Array.isArray(proxyUrls) && proxyUrls.length === 0);
  const client = useMemo(() => new WaybackClient(proxyUrls), [proxyUrls]);

  // Clear current error
  const clearError = useCallback(() => {
    setState((prev) => (prev.status === "error" ? { status: "idle" } : prev));
  }, []);

  // Summon a URL - fetch snapshots and load first one
  const summon = useCallback(
    async (url: string, timestamp?: string) => {
      // Validate and normalize the URL first, before entering summoning state.
      // normalizeUrl lowercases scheme/host, drops default ports, strips
      // tracking params, and throws on non-http(s) input (R1.1).
      let normalizedUrl: string;
      try {
        normalizedUrl = normalizeUrl(url.trim());
      } catch {
        setState({ status: "error", error: new WaybackError("invalid-url", "Invalid URL format") });
        return;
      }

      // Start summoning state
      setState({ status: "summoning", progress: "Consulting the archives…" });

      try {
        // Fetch snapshots via CDX API (via proxy)
        const snapshots = await client.listSnapshots(normalizedUrl);

        if (snapshots.length === 0) {
          throw new WaybackError("no-snapshots", "No snapshots found for this URL");
        }

        // Try the newest snapshot first, then walk back to older captures
        // with a substantial CDX record when the newest has no readable
        // content (redirect stubs, closure notices). Proxy/network failures
        // are not content problems: rethrow so the fallback path runs.
        // A requested timestamp (deep link) makes the closest snapshot the
        // first candidate instead of the newest.
        const wanted = timestamp
          ? nearestTimestamp(timestamp, snapshots.map((s) => s.timestamp))
          : null;
        const first = snapshots.find((s) => s.timestamp === wanted) ?? snapshots[0];
        const candidates = [
          first,
          ...snapshots
            .filter((s) => s !== first)
            .filter((s) => (s.length ?? 0) >= SUBSTANTIAL_RECORD_BYTES),
        ];
        let article: Article | null = null;
        let lastContentError: WaybackError | null = null;
        for (const candidate of candidates.slice(0, MAX_SUMMON_ATTEMPTS)) {
          setSelectedSnapshot(candidate);
          setState({
            status: "summoning",
            progress:
              candidate === first
                ? "Reconstructing the page…"
                : "That snapshot was empty. Trying another one…",
          });
          try {
            const html = await client.fetchSnapshot(candidate);
            article = extractArticle(html, candidate);
            break;
          } catch (candidateError) {
            const candidateErr =
              candidateError instanceof WaybackError
                ? candidateError
                : new WaybackError("network", String(candidateError));
            if (candidateErr.kind === "proxy-down" || candidateErr.kind === "network") {
              throw candidateErr;
            }
            lastContentError = candidateErr;
          }
        }
        if (!article) {
          throw (
            lastContentError ??
            new WaybackError("extraction-failed", "Could not extract content from this snapshot")
          );
        }

        // Success - enter reading state
        setState({ status: "reading", article, snapshots });

        // Call callback if provided
        if (options.onResurrected) {
          options.onResurrected(article);
        }
      } catch (error) {
        const err = error instanceof WaybackError ? error : new WaybackError("network", String(error));
        
        // If proxy is down or unavailable, try fallback mode
        if (err.kind === "proxy-down" || err.kind === "network") {
          try {
            // Fetch closest snapshot via Availability API (direct, CORS-enabled)
            const closest = await client.closestSnapshot(normalizedUrl, timestamp);
            
            if (closest) {
              // Fallback mode with closest snapshot
              const fallbackSnap: FallbackSnapshot = {
                timestamp: closest.timestamp,
                originalUrl: closest.originalUrl,
                statusCode: closest.statusCode,
              };
              setFallbackSnapshot(fallbackSnap);
              setState({ status: "fallback", snapshot: fallbackSnap });
              setSelectedSnapshot(null);
              return;
            }
            
            // Closest snapshot is null - no snapshots found via Availability API
            setState({ status: "error", error: new WaybackError("no-snapshots", "No snapshots found for this URL") });
            setSelectedSnapshot(null);
            setFallbackSnapshot(null);
            return;
          } catch (fallbackError) {
            // If Availability API also fails, treat as no-snapshots
            const fallbackErr = fallbackError instanceof WaybackError 
              ? fallbackError 
              : new WaybackError("network", String(fallbackError));
            if (fallbackErr.kind === "network") {
              // Network error from Availability API - treat as no snapshots
              setState({ status: "error", error: new WaybackError("no-snapshots", "No snapshots found for this URL") });
              setSelectedSnapshot(null);
              setFallbackSnapshot(null);
              return;
            }
          }
        }
        
        // Not proxy-down or no fallback snapshot found
        setState({ status: "error", error: err });
        setSelectedSnapshot(null);
        setFallbackSnapshot(null);
      }
    },
    [client, options],
  );

  // Select a different snapshot from the timeline
  const selectSnapshot = useCallback(
    async (snapshot: Snapshot) => {
      // Update selected snapshot
      setSelectedSnapshot(snapshot);

      // Start summoning state for this snapshot
      setState({ status: "summoning", progress: "Fetching snapshot…" });

      try {
        // Fetch and extract the article for this snapshot
        setState({ status: "summoning", progress: "Reconstructing the page…" });
        const html = await client.fetchSnapshot(snapshot);

        const article = extractArticle(html, snapshot);

        // Get current state snapshots from ref to ensure we have latest
        const currentSnapshots =
          stateRef.current.status === "reading" ? stateRef.current.snapshots : [];

        // Success - enter reading state with new article
        setState({ status: "reading", article, snapshots: currentSnapshots });

        // Notify the app, exactly like summon does: App renders the reader
        // from the article it receives here, so without this call a timeline
        // pick leaves the page blank even though the snapshot loaded fine.
        if (options.onResurrected) {
          options.onResurrected(article);
        }
      } catch (error) {
        const err = error instanceof WaybackError ? error : new WaybackError("network", String(error));
        setState({ status: "error", error: err });
        setSelectedSnapshot(null);
      }
    },
    [client, options],
  );

  // Extract state values for convenience
  const progress = state.status === "summoning" ? state.progress : undefined;
  const snapshots = state.status === "reading" ? state.snapshots : [];
  const error = state.status === "error" ? state.error : null;

  return {
    state,
    snapshots,
    fallbackSnapshot,
    selectedSnapshot,
    error,
    fallbackMode,
    progress,
    summon,
    selectSnapshot,
    clearError,
  };
}
