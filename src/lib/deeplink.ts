/**
 * Deep-link helpers for Séance.
 *
 * A deep link carries the summoned URL in `?url=` and, optionally, the
 * snapshot timestamp in `?ts=`. URL and timestamp validation is delegated to
 * url.ts and time.ts.
 */

import { normalizeUrl } from "./url";
import { parseTimestamp } from "./time";

export interface DeepLink {
  url: string;
  timestamp?: string;
}

/**
 * Parse a query string (e.g. window.location.search) into a deep link.
 *
 * @returns The normalized URL and, if valid, the timestamp; or null when
 *   there is no usable `url` param. An invalid `ts` is dropped but the URL
 *   is kept.
 */
export function parseDeepLink(search: string): DeepLink | null {
  const params = new URLSearchParams(search);
  const rawUrl = params.get("url");
  if (!rawUrl) {
    return null;
  }

  let url: string;
  try {
    url = normalizeUrl(rawUrl.trim());
  } catch {
    return null;
  }

  const rawTs = params.get("ts");
  if (rawTs) {
    try {
      parseTimestamp(rawTs);
      return { url, timestamp: rawTs };
    } catch {
      // Ignore an invalid timestamp.
    }
  }
  return { url };
}

/**
 * Build a shareable deep link.
 *
 * @param base - The page URL without query or hash (origin + pathname)
 * @param url - The resurrected URL (normalized when possible)
 * @param timestamp - Optional snapshot timestamp (dropped if invalid)
 * @returns The deep link, or `base` unchanged if `url` is not a valid http(s) URL
 */
export function buildDeepLink(base: string, url: string, timestamp?: string): string {
  let normalized: string;
  try {
    normalized = normalizeUrl(url);
  } catch {
    return base;
  }
  const params = new URLSearchParams({ url: normalized });
  if (timestamp) {
    try {
      parseTimestamp(timestamp);
      params.set("ts", timestamp);
    } catch {
      // Drop an invalid timestamp.
    }
  }
  return `${base}?${params.toString()}`;
}
