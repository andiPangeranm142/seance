/**
 * Timeline component for Séance.
 * 
 * Displays Wayback Machine snapshots grouped by year and month,
 * with selection support, keyboard navigation, and error display.
 */

import { useMemo } from "react";
import { Snapshot } from "../lib/wayback";
import { formatDisplay } from "../lib/time";

/**
 * Props for Timeline component.
 * 
 * @param snapshots - Array of snapshots from Wayback Machine
 * @param selectedTimestamp - Timestamp of currently selected snapshot
 * @param failed - Map of snapshot timestamp to error message
 * @param onSelect - Callback called when a snapshot is selected
 */
export interface TimelineProps {
  snapshots: Snapshot[];
  selectedTimestamp?: string;
  failed?: ReadonlyMap<string, string>;
  onSelect: (snapshot: Snapshot) => void;
}

/**
 * Group snapshots by year and month.
 * 
 * @param snapshots - Array of snapshots
 * @returns Array of { year, month, monthIndex, snapshots } sorted reverse-chronologically
 */
function groupByYearMonth(snapshots: Snapshot[]): Array<{
  year: number;
  month: string;
  monthIndex: number;
  snapshots: Snapshot[];
}> {
  const groupsMap = new Map<string, { year: number; monthIndex: number; snapshots: Snapshot[] }>();

  for (const snapshot of snapshots) {
    const year = parseInt(snapshot.timestamp.slice(0, 4), 10);
    const monthIndex = parseInt(snapshot.timestamp.slice(4, 6), 10) - 1;
    const key = `${year}-${monthIndex}`;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, { year, monthIndex, snapshots: [] });
    }
    groupsMap.get(key)!.snapshots.push(snapshot);
  }

  // Convert to array and sort reverse-chronologically (newest first)
  const sorted = Array.from(groupsMap.values()).sort((a, b) => {
    if (a.year !== b.year) {
      return b.year - a.year;
    }
    return b.monthIndex - a.monthIndex;
  });

  // Map month index to name
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  return sorted.map((group) => ({
    year: group.year,
    month: monthNames[group.monthIndex],
    monthIndex: group.monthIndex,
    snapshots: group.snapshots,
  }));
}

/**
 * Timeline component - displays Wayback snapshots grouped by year/month.
 * 
 * Features:
 * - Year/month grouping with counts
 * - Selected entry marking (aria-current)
 * - Failed entry display with inline error notes
 * - Keyboard navigation (arrow keys)
 * - Empty state when no snapshots
 */
export default function Timeline({
  snapshots,
  selectedTimestamp,
  failed,
  onSelect,
}: TimelineProps): React.ReactNode {
  const grouped = useMemo(() => groupByYearMonth(snapshots), [snapshots]);

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, groupIndex: number, snapshotIndex: number) => {
    // Compute global index
    let globalIndex = snapshotIndex;
    for (let i = 0; i < groupIndex; i++) {
      globalIndex += grouped[i].snapshots.length;
    }
    
    // Find the button element
    const buttons = document.querySelectorAll<HTMLButtonElement>(".timeline-entry");
    if (buttons.length === 0) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        buttons[Math.min(globalIndex + 1, buttons.length - 1)]?.focus();
        break;
      case "ArrowUp":
        e.preventDefault();
        buttons[Math.max(globalIndex - 1, 0)]?.focus();
        break;
      case "Home":
        e.preventDefault();
        buttons[0]?.focus();
        break;
      case "End":
        e.preventDefault();
        buttons[buttons.length - 1]?.focus();
        break;
    }
  };

  // Empty state
  if (grouped.length === 0) {
    return (
      <div className="timeline-empty" role="status" aria-live="polite">
        No snapshots available for this URL.
      </div>
    );
  }

  return (
    <nav className="timeline" aria-label="Snapshot timeline">
      {grouped.map((group, groupIndex) => (
        <section key={`${group.year}-${group.monthIndex}`} className="timeline-group">
          <h3 className="timeline-group-header">
            {group.month} {group.year}
            <span className="timeline-group-count">({group.snapshots.length} snapshot{group.snapshots.length !== 1 ? "s" : ""})</span>
          </h3>
          <ul className="timeline-list" role="list">
            {group.snapshots.map((snapshot, snapshotIndex) => {
              const isError = failed?.has(snapshot.timestamp);
              const isSelected = snapshot.timestamp === selectedTimestamp;
              const errorText = failed?.get(snapshot.timestamp);

              return (
                <li key={snapshot.timestamp} className="timeline-item">
                  <button
                    type="button"
                    className={`timeline-entry ${isSelected ? "timeline-entry-selected" : ""}`}
                    onClick={() => onSelect(snapshot)}
                    onKeyDown={(e) => handleKeyDown(e, groupIndex, snapshotIndex)}
                    aria-current={isSelected ? "true" : undefined}
                  >
                    <span className="timeline-entry-date">
                      {formatDisplay(snapshot.timestamp)}
                    </span>
                    <span className="timeline-entry-status">{snapshot.statusCode}</span>
                    {isError && (
                      <span className="timeline-entry-error" role="alert">
                        {errorText}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}
