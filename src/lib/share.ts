/**
 * Citation and clipboard helpers for Séance.
 */

import { formatDisplay } from "./time";

/**
 * Wayback Machine URL for a snapshot.
 */
export function archiveUrlFor(timestamp: string, originalUrl: string): string {
  return `https://web.archive.org/web/${timestamp}/${originalUrl}`;
}

/**
 * Build a one-line citation:
 * "Title. Original URL. Archived <date>. Wayback Machine: <archive URL>"
 */
export function buildCitation(title: string, originalUrl: string, timestamp: string): string {
  return `${title}. ${originalUrl}. Archived ${formatDisplay(timestamp)}. Wayback Machine: ${archiveUrlFor(timestamp, originalUrl)}`;
}

/**
 * Copy text to the clipboard. Uses the Clipboard API when available and a
 * hidden textarea with execCommand otherwise.
 *
 * @returns true if the text was copied
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the textarea fallback.
    }
  }
  if (typeof document === "undefined") {
    return false;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = typeof document.execCommand === "function" && document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}
