/**
 * ExampleLinks: one-click dead links shown under the summon form.
 */

export interface ExampleLink {
  label: string;
  url: string;
  /**
   * Optional pinned snapshot timestamp (14 digits). When set, the summon
   * opens the capture closest to this time instead of the newest capture.
   * Needed when the newest capture is not the site itself: the newest
   * geocities.com capture is the Internet Archive's Petabox page, so the
   * example pins the Jan 2007 Yahoo! GeoCities homepage instead.
   */
  timestamp?: string;
}

/** Dead sites with known Wayback captures. */
export const EXAMPLE_LINKS: readonly ExampleLink[] = [
  { label: "vine.co", url: "https://vine.co" },
  {
    label: "geocities.com",
    url: "https://geocities.com",
    timestamp: "20070104042307",
  },
  { label: "blog.posterous.com", url: "https://blog.posterous.com" },
];

export interface ExampleLinksProps {
  busy: boolean;
  onSummon: (rawUrl: string, timestamp?: string) => void;
}

/**
 * Find the pinned snapshot timestamp for a URL, when the URL is one of the
 * examples. A pasted example URL must open the same capture as its chip:
 * geocities.com pasted by hand used to open the newest capture (the
 * Internet Archive's Petabox page), while the chip opens the pinned Jan
 * 2007 Yahoo! GeoCities homepage. The comparison ignores the scheme, a
 * leading www, letter case and a trailing slash, so http://www.geocities.com/
 * matches too. Returns undefined for URLs that are not a pinned example,
 * for non-http(s) URLs and for unparsable input.
 */
export function pinnedTimestampForUrl(rawUrl: string): string | undefined {
  const match = (candidate: string): { host: string; path: string } | null => {
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      return null;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return {
      host: parsed.hostname.toLowerCase().replace(/^www\./, ""),
      path: parsed.pathname.replace(/\/+$/, ""),
    };
  };
  const pasted = match(rawUrl);
  if (!pasted) return undefined;
  for (const example of EXAMPLE_LINKS) {
    if (!example.timestamp) continue;
    const pinned = match(example.url);
    if (pinned && pinned.host === pasted.host && pinned.path === pasted.path) {
      return example.timestamp;
    }
  }
  return undefined;
}

export default function ExampleLinks({ busy, onSummon }: ExampleLinksProps): React.ReactNode {
  return (
    <div className="example-links" role="group" aria-label="Example dead links">
      <span className="example-links-label">Try an example:</span>
      {EXAMPLE_LINKS.map((example) => (
        <button
          key={example.url}
          type="button"
          className="example-links-button"
          disabled={busy}
          onClick={() => onSummon(example.url, example.timestamp)}
        >
          {example.label}
        </button>
      ))}
    </div>
  );
}
