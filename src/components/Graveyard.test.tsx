/**
 * Unit tests for Graveyard component.
 */

import { describe, expect, test, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import Graveyard from "./Graveyard";

// Ensure cleanup after each test to isolate DOM
afterEach(() => {
  cleanup();
});

describe("Graveyard", () => {
  const mockEntries = [
    {
      url: "http://example.com/dead1",
      timestamp: "20261122030900",
      title: "Dead Page 1",
      resurrectedAt: "2026-11-22T03:09:00.000Z",
    },
    {
      url: "http://example.com/dead2",
      timestamp: "20261015142230",
      title: "Dead Page 2",
      resurrectedAt: "2026-10-15T14:22:30.000Z",
    },
    {
      url: "http://example.com/dead3",
      timestamp: "20260908081500",
      title: "Dead Page 3",
      resurrectedAt: "2026-09-08T08:15:00.000Z",
    },
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("rendering", () => {
    test("displays graveyard entries", () => {
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={() => {}} />);
      
      expect(screen.getByText("Dead Page 1")).toBeInTheDocument();
      expect(screen.getByText("Dead Page 2")).toBeInTheDocument();
      expect(screen.getByText("Dead Page 3")).toBeInTheDocument();
    });

    test("shows formatted dates for entries", () => {
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={() => {}} />);
      
      expect(screen.getByText(/22 Nov 2026, 03:09 UTC/)).toBeInTheDocument();
      expect(screen.getByText(/15 Oct 2026, 14:22 UTC/)).toBeInTheDocument();
      expect(screen.getByText(/8 Sep 2026, 08:15 UTC/)).toBeInTheDocument();
    });

    test("shows URLs for entries", () => {
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={() => {}} />);
      
      // URLs are in the meta text (formatted date, url)
      expect(screen.getByText(/http:\/\/example.com\/dead1/)).toBeInTheDocument();
      expect(screen.getByText(/http:\/\/example.com\/dead2/)).toBeInTheDocument();
      expect(screen.getByText(/http:\/\/example.com\/dead3/)).toBeInTheDocument();
    });

    test("renders Re-summon buttons", () => {
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={() => {}} />);
      
      const buttons = screen.getAllByText("Re-summon");
      expect(buttons).toHaveLength(3);
    });

    test("renders Remove buttons", () => {
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={() => {}} />);
      
      const buttons = screen.getAllByText("Remove");
      expect(buttons).toHaveLength(3);
    });

    test("shows empty state when no entries", () => {
      render(<Graveyard entries={[]} onResummon={() => {}} onRemove={() => {}} />);
      
      expect(screen.getByText("The graveyard is empty.")).toBeInTheDocument();
    });
  });

  describe("sorting", () => {
    test("renders entries newest-first by resurrectedAt", () => {
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={() => {}} />);
      
      // Get the graveyard container
      const entriesContainer = screen.getByRole("region", { name: "Resurrection graveyard" });
      const firstTitle = entriesContainer.querySelector(".graveyard-entry-title");
      expect(firstTitle).toHaveTextContent("Dead Page 1");
    });
  });

  describe("actions", () => {
    test("calls onResummon when Re-summon button clicked", () => {
      const mockOnResummon = vi.fn();
      render(<Graveyard entries={mockEntries} onResummon={mockOnResummon} onRemove={() => {}} />);
      
      const buttons = screen.getAllByText("Re-summon");
      const firstButton = buttons[0];
      
      fireEvent.click(firstButton);
      
      expect(mockOnResummon).toHaveBeenCalledWith(mockEntries[0]);
    });

    test("calls onRemove when Remove button clicked", () => {
      const mockOnRemove = vi.fn();
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={mockOnRemove} />);
      
      const buttons = screen.getAllByText("Remove");
      const firstButton = buttons[0];
      
      fireEvent.click(firstButton);
      
      expect(mockOnRemove).toHaveBeenCalledWith(mockEntries[0].url);
    });
  });

  describe("aria attributes", () => {
    test("only the no-match message is a live region", () => {
      render(<Graveyard entries={mockEntries} onResummon={() => {}} onRemove={() => {}} />);

      // The section itself is not a live region, so typing in the search
      // input does not re-announce the whole list.
      const section = screen.getByRole("region", { name: "Resurrection graveyard" });
      expect(section).not.toHaveAttribute("aria-live");
      expect(screen.queryByRole("status")).toBeNull();

      // Filtering to no match shows a polite live-region message.
      fireEvent.change(screen.getByLabelText("Search graveyard"), { target: { value: "zzz-no-match" } });
      const message = screen.getByText("No graveyard entries match your search.");
      expect(message).toHaveAttribute("role", "status");
      expect(message).toHaveAttribute("aria-live", "polite");
    });
  });
});

describe("Graveyard search", () => {
  const entries = [
    { url: "https://vine.co", timestamp: "20170101000000", title: "Vine", resurrectedAt: "2026-01-03T00:00:00.000Z" },
    { url: "https://geocities.com", timestamp: "20090101000000", title: "Welcome Home", resurrectedAt: "2026-01-02T00:00:00.000Z" },
    { url: "https://blog.posterous.com", timestamp: "20080620082631", title: "Posterous Blog", resurrectedAt: "2026-01-01T00:00:00.000Z" },
  ];

  test("filters by URL", () => {
    render(<Graveyard entries={entries} onResummon={() => {}} onRemove={() => {}} />);
    fireEvent.change(screen.getByLabelText("Search graveyard"), { target: { value: "GEOCITIES" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Welcome Home")).toBeInTheDocument();
  });

  test("filters by title", () => {
    render(<Graveyard entries={entries} onResummon={() => {}} onRemove={() => {}} />);
    fireEvent.change(screen.getByLabelText("Search graveyard"), { target: { value: "posterous blog" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Posterous Blog")).toBeInTheDocument();
  });

  test("shows a no-match message and restores entries when cleared", () => {
    render(<Graveyard entries={entries} onResummon={() => {}} onRemove={() => {}} />);
    const input = screen.getByLabelText("Search graveyard");
    fireEvent.change(input, { target: { value: "zzz" } });
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText("No graveyard entries match your search.")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
});
