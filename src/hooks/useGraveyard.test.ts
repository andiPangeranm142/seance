/**
 * Unit tests for useGraveyard hook.
 */

import { describe, expect, test, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useGraveyard } from "./useGraveyard";
import * as storageModule from "../lib/storage";

// Mock storage functions
vi.mock("../lib/storage");

describe("useGraveyard", () => {
  const mockLoadGraveyard = vi.fn();
  const mockAddToGraveyard = vi.fn();
  const mockRemoveFromGraveyard = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(storageModule.loadGraveyard).mockImplementation(mockLoadGraveyard);
    vi.mocked(storageModule.addToGraveyard).mockImplementation(mockAddToGraveyard);
    vi.mocked(storageModule.removeFromGraveyard).mockImplementation(mockRemoveFromGraveyard);
    // Default to empty array
    mockLoadGraveyard.mockReturnValue([]);
  });

  describe("initial state", () => {
    test("loads entries from localStorage", () => {
      const mockEntries = [
        {
          url: "http://example.com/",
          timestamp: "20261122030900",
          title: "Test Page",
          resurrectedAt: "2026-11-22T03:09:00.000Z",
        },
      ];
      mockLoadGraveyard.mockReturnValue(mockEntries);

      const { result } = renderHook(() => useGraveyard());

      expect(result.current.entries).toEqual(mockEntries);
      expect(storageModule.loadGraveyard).toHaveBeenCalled();
    });
  });

  describe("addEntry", () => {
    test("adds a new entry to graveyard", () => {
      const mockEntries: storageModule.GraveyardEntry[] = [];
      mockLoadGraveyard.mockReturnValue(mockEntries);

      const { result } = renderHook(() => useGraveyard());

      const newEntry: storageModule.GraveyardEntry = {
        url: "http://example.com/",
        timestamp: "20261122030900",
        title: "Test Page",
        resurrectedAt: "2026-11-22T03:09:00.000Z",
      };

      act(() => {
        result.current.addEntry(newEntry);
      });

      expect(storageModule.addToGraveyard).toHaveBeenCalledWith(newEntry);
      expect(storageModule.loadGraveyard).toHaveBeenCalledTimes(2); // Initial + after add
    });

    test("calls loadGraveyard after add to update state", async () => {
      const initialEntries: storageModule.GraveyardEntry[] = [];
      const updatedEntries: storageModule.GraveyardEntry[] = [
        {
          url: "http://example.com/",
          timestamp: "20261122030900",
          title: "Test Page",
          resurrectedAt: "2026-11-22T03:09:00.000Z",
        },
      ];
      mockLoadGraveyard.mockReturnValueOnce(initialEntries).mockReturnValueOnce(updatedEntries);

      const { result } = renderHook(() => useGraveyard());

      const newEntry: storageModule.GraveyardEntry = {
        url: "http://example.com/",
        timestamp: "20261122030900",
        title: "Test Page",
        resurrectedAt: "2026-11-22T03:09:00.000Z",
      };

      act(() => {
        result.current.addEntry(newEntry);
      });

      await waitFor(() => {
        expect(result.current.entries).toEqual(updatedEntries);
      });
    });

    test("handles localStorage unavailable gracefully", () => {
      // Mock localStorage throwing on setItem
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("LocalStorage unavailable");
      });

      const { result } = renderHook(() => useGraveyard());

      const newEntry: storageModule.GraveyardEntry = {
        url: "http://example.com/",
        timestamp: "20261122030900",
        title: "Test Page",
        resurrectedAt: "2026-11-22T03:09:00.000Z",
      };

      // Should not throw
      expect(() => {
        act(() => {
          result.current.addEntry(newEntry);
        });
      }).not.toThrow();
    });
  });

  describe("removeEntry", () => {
    test("removes an entry by URL", () => {
      const mockEntries: storageModule.GraveyardEntry[] = [
        {
          url: "http://example.com/",
          timestamp: "20261122030900",
          title: "Test Page",
          resurrectedAt: "2026-11-22T03:09:00.000Z",
        },
      ];
      mockLoadGraveyard.mockReturnValue(mockEntries);

      const { result } = renderHook(() => useGraveyard());

      act(() => {
        result.current.removeEntry("http://example.com/");
      });

      expect(storageModule.removeFromGraveyard).toHaveBeenCalledWith("http://example.com/");
      expect(storageModule.loadGraveyard).toHaveBeenCalledTimes(2); // Initial + after remove
    });

    test("updates state after removal", async () => {
      const initialEntries: storageModule.GraveyardEntry[] = [
        {
          url: "http://example.com/",
          timestamp: "20261122030900",
          title: "Test Page",
          resurrectedAt: "2026-11-22T03:09:00.000Z",
        },
      ];
      const updatedEntries: storageModule.GraveyardEntry[] = [];
      mockLoadGraveyard.mockReturnValueOnce(initialEntries).mockReturnValueOnce(updatedEntries);

      const { result } = renderHook(() => useGraveyard());

      act(() => {
        result.current.removeEntry("http://example.com/");
      });

      await waitFor(() => {
        expect(result.current.entries).toEqual(updatedEntries);
      });
    });

    test("handles localStorage unavailable gracefully", () => {
      // Mock localStorage throwing on setItem
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("LocalStorage unavailable");
      });

      const { result } = renderHook(() => useGraveyard());

      // Should not throw
      expect(() => {
        act(() => {
          result.current.removeEntry("http://example.com/");
        });
      }).not.toThrow();
    });
  });
});
