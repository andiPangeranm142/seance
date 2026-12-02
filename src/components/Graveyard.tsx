/**
 * Graveyard component for Séance.
 * 
 * Displays local history of resurrected links (localStorage),
 * with re-summon and remove functionality.
 */

import { useState } from "react";
import { GraveyardEntry } from "../lib/storage";
import { formatDisplay } from "../lib/time";

/**
 * Props for Graveyard component.
 * 
 * @param entries - Array of graveyard entries (newest first by resurrectedAt)
 * @param onResummon - Callback called with entry when Re-summon button clicked
 * @param onRemove - Callback called with URL when Remove button clicked
 */
export interface GraveyardProps {
  entries: GraveyardEntry[];
  onResummon: (entry: GraveyardEntry) => void;
  onRemove: (url: string) => void;
}

/**
 * Graveyard component - displays local history of resurrections.
 * 
 * Features:
 * - Newest-first rendering (sorted by resurrectedAt)
 * - Re-summon button (calls onResummon with entry)
 * - Remove button (calls onRemove with entry url)
 * - Search input filtering entries by URL or title
 * - Only the no-match message is a live region, so typing in the search
 *   input does not re-announce the list
 * - Empty state when no entries
 */
export default function Graveyard({
  entries,
  onResummon,
  onRemove,
}: GraveyardProps): React.ReactNode {
  const [filter, setFilter] = useState("");

  // Sort by resurrectedAt newest-first (create copy, do not mutate prop)
  const sorted = [...entries].sort((a, b) => {
    return new Date(b.resurrectedAt).getTime() - new Date(a.resurrectedAt).getTime();
  });

  // Filter by URL or title (case-insensitive substring)
  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? sorted.filter(
        (e) => e.url.toLowerCase().includes(needle) || e.title.toLowerCase().includes(needle),
      )
    : sorted;

  // Empty state
  if (sorted.length === 0) {
    return (
      <div className="graveyard" role="status" aria-live="polite">
        <p className="graveyard-empty">The graveyard is empty.</p>
      </div>
    );
  }

  return (
    <section className="graveyard" aria-label="Resurrection graveyard">
      <h2 className="graveyard-title">Graveyard</h2>
      <label htmlFor="graveyard-search" className="graveyard-search-label">
        Search graveyard
      </label>
      <input
        id="graveyard-search"
        type="search"
        className="graveyard-search"
        placeholder="Filter by URL or title"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {visible.length === 0 && (
        <p className="graveyard-empty" role="status" aria-live="polite">
          No graveyard entries match your search.
        </p>
      )}
      <ul className="graveyard-list" role="list">
        {visible.map((entry) => {
          const displayDate = formatDisplay(entry.timestamp);

          return (
            <li key={`${entry.url}-${entry.resurrectedAt}`} className="graveyard-entry">
              <div className="graveyard-entry-content">
                <span className="graveyard-entry-title">{entry.title}</span>
                <span className="graveyard-entry-meta">
                  {displayDate}, {entry.url}
                </span>
              </div>
              <div className="graveyard-entry-actions">
                <button
                  type="button"
                  className="graveyard-entry-resummon"
                  onClick={() => onResummon(entry)}
                >
                  Re-summon
                </button>
                <button
                  type="button"
                  className="graveyard-entry-remove"
                  onClick={() => onRemove(entry.url)}
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
