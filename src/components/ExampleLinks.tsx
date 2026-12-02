/**
 * ExampleLinks: one-click dead links shown under the summon form.
 */

export interface ExampleLink {
  label: string;
  url: string;
}

/** Dead sites with known Wayback captures. */
export const EXAMPLE_LINKS: readonly ExampleLink[] = [
  { label: "vine.co", url: "https://vine.co" },
  { label: "geocities.com", url: "https://geocities.com" },
  { label: "blog.posterous.com", url: "https://blog.posterous.com" },
];

export interface ExampleLinksProps {
  busy: boolean;
  onSummon: (rawUrl: string) => void;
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
          onClick={() => onSummon(example.url)}
        >
          {example.label}
        </button>
      ))}
    </div>
  );
}
