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
 * - error: an error occurred (invalid URL, no snapshots, proxy down, etc.)
 */

import { useState, useCallback, useMemo, useRef } from "react";
import { WaybackClient, WaybackError, Snapshot } from "../lib/wayback";
import { extractArticle } from "../lib/extract";
import { Article } from "../lib/extract";

/**
 * Summon states for the hook.
 */
export type SummonState =
  | { status: "idle" }
  | { status: "summoning"; progress: string }
  | { status: "reading"; article: Article; snapshots: Snapshot[] }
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
  selectedSnapshot: Snapshot | null;
  error: WaybackError | null;
  fallbackMode: boolean;
  progress: string | undefined;
  summon: (url: string) => Promise<void>;
  selectSnapshot: (snapshot: Snapshot) => Promise<void>;
  clearError: () => void;
}

/**
 * Hook that manages the Wayback Machine summon lifecycle.
 * 
 * @param proxyUrl - The proxy URL (or null for fallback mode)
 * @param options - Optional callback when resurrection succeeds
 * @returns Hook state and actions
 */
export function useWayback(
  proxyUrl: string | null,
  options: UseWaybackOptions = {},
): UseWaybackReturn {
  const [state, setState] = useState<SummonState>({ status: "idle" });
  const [selectedSnapshot, setSelectedSnapshot] = useState<Snapshot | null>(null);
  const stateRef = useRef<SummonState>(state);

  // Keep ref in sync with state
  stateRef.current = state;

  // Fallback mode when proxy URL is not set
  const fallbackMode = proxyUrl === null;
  const client = useMemo(() => new WaybackClient(proxyUrl), [proxyUrl]);

  // Clear current error
  const clearError = useCallback(() => {
    setState((prev) => (prev.status === "error" ? { status: "idle" } : prev));
  }, []);

  // Summon a URL - fetch snapshots and load first one
  const summon = useCallback(
    async (url: string) => {
      // Validate URL first before entering summoning state
      let normalizedUrl: string;
      try {
        const trimmed = url.trim();
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new WaybackError("invalid-url", "URL must start with http:// or https://");
        }
        if (!parsed.hostname) {
          throw new WaybackError("invalid-url", "URL must include a hostname");
        }
        normalizedUrl = trimmed;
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

        // Select the first (newest) snapshot
        const firstSnapshot = snapshots[0];
        setSelectedSnapshot(firstSnapshot);

        // Fetch and extract the article
        setState({ status: "summoning", progress: "Reconstructing the page…" });
        const html = await client.fetchSnapshot(firstSnapshot);

        const article = extractArticle(html, firstSnapshot);

        // Success - enter reading state
        setState({ status: "reading", article, snapshots });

        // Call callback if provided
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
      } catch (error) {
        const err = error instanceof WaybackError ? error : new WaybackError("network", String(error));
        setState({ status: "error", error: err });
        setSelectedSnapshot(null);
      }
    },
    [client],
  );

  // Extract state values for convenience
  const progress = state.status === "summoning" ? state.progress : undefined;
  const snapshots = state.status === "reading" ? state.snapshots : [];
  const error = state.status === "error" ? state.error : null;

  return {
    state,
    snapshots,
    selectedSnapshot,
    error,
    fallbackMode,
    progress,
    summon,
    selectSnapshot,
    clearError,
  };
}
