/**
 * useGraveyard hook for Séance.
 * 
 * Manages the local graveyard (localStorage) of resurrected links.
 * Provides CRUD operations and re-summon support.
 */

import { useState, useCallback } from "react";
import { loadGraveyard, addToGraveyard, removeFromGraveyard, GraveyardEntry } from "../lib/storage";

/**
 * useGraveyard hook return value.
 */
export interface UseGraveyardReturn {
  entries: GraveyardEntry[];
  addEntry: (entry: GraveyardEntry) => void;
  removeEntry: (url: string) => void;
}

/**
 * Hook that manages the local graveyard of resurrected links.
 * 
 * @returns Graveyard entries and CRUD operations
 */
export function useGraveyard(): UseGraveyardReturn {
  const [entries, setEntries] = useState<GraveyardEntry[]>(() => {
    try {
      return loadGraveyard();
    } catch {
      return [];
    }
  });

  // Add a new entry to the graveyard
  const addEntry = useCallback((entry: GraveyardEntry) => {
    try {
      addToGraveyard(entry);
      setEntries(loadGraveyard());
    } catch {
      // Silently fail if localStorage is unavailable
    }
  }, []);

  // Remove an entry from the graveyard by URL
  const removeEntry = useCallback((url: string) => {
    try {
      removeFromGraveyard(url);
      setEntries(loadGraveyard());
    } catch {
      // Silently fail if localStorage is unavailable
    }
  }, []);

  return {
    entries,
    addEntry,
    removeEntry,
  };
}
