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
