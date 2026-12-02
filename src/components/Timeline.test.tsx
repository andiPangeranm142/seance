/**
 * Unit tests for Timeline component.
 */

import { describe, expect, test, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import Timeline from "./Timeline";

// Ensure cleanup after each test to isolate DOM
afterEach(() => {
  cleanup();
});

describe("Timeline", () => {
  const mockSnapshots = [
    {
      timestamp: "20261122030900",
      originalUrl: "http://example.com/dead-page",
      statusCode: 200,
    },
    {
      timestamp: "20261015142230",
      originalUrl: "http://example.com/dead-page",
      statusCode: 200,
    },
    {
      timestamp: "20260908081500",
      originalUrl: "http://example.com/dead-page",
      statusCode: 301,
    },
    {
      timestamp: "20251201000000",
      originalUrl: "http://example.com/dead-page",
      statusCode: 200,
    },
    {
      timestamp: "20251115120000",
      originalUrl: "http://example.com/dead-page",
      statusCode: 404,
    },
  ];

  const mockFailed = new Map([
    ["20251115120000", "Failed to fetch snapshot"],
  ]);

  beforeEach(() => {
    // Mock date for consistent date formatting
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("rendering", () => {
    test("displays snapshot groups by year and month", () => {
      render(<Timeline snapshots={mockSnapshots} onSelect={() => {}} />);
      
      expect(screen.getByText("November 2026")).toBeInTheDocument();
      expect(screen.getByText("October 2026")).toBeInTheDocument();
      expect(screen.getByText("September 2026")).toBeInTheDocument();
      expect(screen.getByText("December 2025")).toBeInTheDocument();
      expect(screen.getByText("November 2025")).toBeInTheDocument();
    });

    test("shows snapshot count per group", () => {
      render(<Timeline snapshots={mockSnapshots} onSelect={() => {}} />);
      
      // Each group has 1 snapshot, so we expect 5 groups with the count
      const countElements = screen.getAllByText("(1 snapshot)");
      expect(countElements).toHaveLength(5);
    });

    test("formats snapshot date correctly", () => {
      render(<Timeline snapshots={mockSnapshots} onSelect={() => {}} />);
      
      expect(screen.getByText(/22 Nov 2026, 03:09 UTC/)).toBeInTheDocument();
      expect(screen.getByText(/15 Oct 2026, 14:22 UTC/)).toBeInTheDocument();
    });

    test("shows status code for each snapshot", () => {
      render(<Timeline snapshots={mockSnapshots} onSelect={() => {}} />);
      
      // Status codes appear: 200 (x3), 301 (x1), 404 (x1)
      expect(screen.getAllByText("200")).toHaveLength(3);
      expect(screen.getByText("301")).toBeInTheDocument();
      expect(screen.getByText("404")).toBeInTheDocument();
    });

    test("marks selected snapshot with aria-current", () => {
      render(
        <Timeline
          snapshots={mockSnapshots}
          selectedTimestamp="20261122030900"
          onSelect={() => {}}
        />
      );
      
      const buttons = screen.getAllByRole("button");
      const selectedButton = buttons.find((btn) =>
        btn.getAttribute("aria-current") === "true",
      );
      expect(selectedButton).toBeInTheDocument();
    });

    test("applies selected class to current entry", () => {
      render(
        <Timeline
          snapshots={mockSnapshots}
          selectedTimestamp="20261122030900"
          onSelect={() => {}}
        />
      );
      
      const buttons = screen.getAllByRole("button");
      const selectedButton = buttons.find((btn) =>
        btn.classList.contains("timeline-entry-selected"),
      );
      expect(selectedButton).toBeInTheDocument();
    });

    test("displays inline error for failed snapshots", () => {
      render(
        <Timeline
          snapshots={mockSnapshots}
          failed={mockFailed}
          onSelect={() => {}}
        />
      );
      
      expect(screen.getByRole("alert")).toHaveTextContent("Failed to fetch snapshot");
    });

    test("shows empty state when no snapshots", () => {
      render(<Timeline snapshots={[]} onSelect={() => {}} />);
      
      expect(screen.getByText("No snapshots available for this URL.")).toBeInTheDocument();
    });
  });

  describe("selection", () => {
    test("calls onSelect when snapshot is clicked", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      const firstButton = buttons[0];
      
      fireEvent.click(firstButton);
      
      expect(mockOnSelect).toHaveBeenCalledWith(mockSnapshots[0]);
    });

    test("calls onSelect with correct snapshot", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      const thirdButton = buttons[2];
      
      fireEvent.click(thirdButton);
      
      expect(mockOnSelect).toHaveBeenCalledWith(mockSnapshots[2]);
    });
  });

  describe("keyboard navigation", () => {
    test("navigates down with ArrowDown key", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      const firstButton = buttons[0];
      const secondButton = buttons[1];
      
      firstButton.focus();
      fireEvent.keyDown(firstButton, { key: "ArrowDown" });
      
      expect(document.activeElement).toBe(secondButton);
    });

    test("navigates up with ArrowUp key", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      
      // Navigate up from the last button in DOM
      const lastButton = buttons[buttons.length - 1];
      const secondLastButton = buttons[buttons.length - 2];
      
      lastButton.focus();
      fireEvent.keyDown(lastButton, { key: "ArrowUp" });
      
      expect(document.activeElement).toBe(secondLastButton);
    });

    test("navigates to first with Home key", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      const firstButton = buttons[0];
      const lastButton = buttons[buttons.length - 1];
      
      lastButton.focus();
      fireEvent.keyDown(lastButton, { key: "Home" });
      
      expect(document.activeElement).toBe(firstButton);
    });

    test("navigates to last with End key", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      const firstButton = buttons[0];
      const lastButton = buttons[buttons.length - 1];
      
      firstButton.focus();
      fireEvent.keyDown(firstButton, { key: "End" });
      
      expect(document.activeElement).toBe(lastButton);
    });

    test("ArrowUp wraps at top (focuses first button)", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      const firstButton = buttons[0];
      
      firstButton.focus();
      fireEvent.keyDown(firstButton, { key: "ArrowUp" });
      
      // Should stay on the first button when at top
      expect(document.activeElement).toBe(firstButton);
    });

    test("ArrowDown wraps at bottom (focuses last button)", () => {
      const mockOnSelect = vi.fn();
      render(<Timeline snapshots={mockSnapshots} onSelect={mockOnSelect} />);
      
      const buttons = screen.getAllByRole("button");
      const lastButton = buttons[buttons.length - 1];
      
      lastButton.focus();
      fireEvent.keyDown(lastButton, { key: "ArrowDown" });
      
      // Should stay on the last button when at bottom
      expect(document.activeElement).toBe(lastButton);
    });
  });

  describe("group ordering", () => {
    test("shows groups in reverse chronological order (newest first)", () => {
      render(<Timeline snapshots={mockSnapshots} onSelect={() => {}} />);
      
      const groups = screen.getAllByRole("heading", { level: 3 });
      const groupTexts = groups.map((g) => g.textContent);
      
      // Check year/month parts (ignoring the count suffix)
      expect(groupTexts[0]).toBe("November 2026(1 snapshot)");
      expect(groupTexts[1]).toBe("October 2026(1 snapshot)");
      expect(groupTexts[2]).toBe("September 2026(1 snapshot)");
      expect(groupTexts[3]).toBe("December 2025(1 snapshot)");
      expect(groupTexts[4]).toBe("November 2025(1 snapshot)");
    });
  });

  describe("aria attributes", () => {
    test("provides aria-label on nav element", () => {
      render(<Timeline snapshots={mockSnapshots} onSelect={() => {}} />);
      
      expect(screen.getByRole("navigation", { name: "Snapshot timeline" })).toBeInTheDocument();
    });

    test("marks selected entry with aria-current", () => {
      render(
        <Timeline
          snapshots={mockSnapshots}
          selectedTimestamp="20261122030900"
          onSelect={() => {}}
        />
      );
      
      expect(screen.getByRole("button", { name: /22 Nov 2026/ })).toHaveAttribute("aria-current", "true");
    });

    test("failed entries have role alert", () => {
      render(
        <Timeline
          snapshots={mockSnapshots}
          failed={mockFailed}
          onSelect={() => {}}
        />
      );
      
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
  });

  describe("failed snapshots", () => {
    test("shows failed snapshot with error message", () => {
      render(
        <Timeline
          snapshots={mockSnapshots}
          failed={mockFailed}
          onSelect={() => {}}
        />
      );
      
      // The timestamp isn't shown directly, only the formatted date
      expect(screen.getByText("Failed to fetch snapshot")).toBeInTheDocument();
    });

    test("failed snapshots remain clickable", () => {
      const mockOnSelect = vi.fn();
      render(
        <Timeline
          snapshots={mockSnapshots}
          failed={mockFailed}
          onSelect={mockOnSelect}
        />
      );
      
      const buttons = screen.getAllByRole("button");
      const lastButton = buttons[buttons.length - 1];
      
      fireEvent.click(lastButton);
      
      expect(mockOnSelect).toHaveBeenCalledWith(mockSnapshots[4]);
    });
  });
});

describe("Timeline cross-month selection", () => {
  const snaps = [
    { timestamp: "20261122030900", originalUrl: "http://example.com/", statusCode: 200 },
    { timestamp: "20261015142230", originalUrl: "http://example.com/", statusCode: 200 },
    { timestamp: "20260908081500", originalUrl: "http://example.com/", statusCode: 200 },
  ];

  test("selecting snapshots in different months reports each one and moves aria-current", () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <Timeline snapshots={snaps} selectedTimestamp="20261122030900" onSelect={onSelect} />,
    );
    const buttons = () => screen.getAllByRole("button");
    expect(buttons()[0]).toHaveAttribute("aria-current", "true");

    // Pick an entry from October (a different month than the selected November one)
    fireEvent.click(buttons()[1]);
    expect(onSelect).toHaveBeenLastCalledWith(snaps[1]);
    rerender(<Timeline snapshots={snaps} selectedTimestamp={snaps[1].timestamp} onSelect={onSelect} />);
    expect(buttons()[0]).not.toHaveAttribute("aria-current");
    expect(buttons()[1]).toHaveAttribute("aria-current", "true");

    // Then September
    fireEvent.click(buttons()[2]);
    expect(onSelect).toHaveBeenLastCalledWith(snaps[2]);
    rerender(<Timeline snapshots={snaps} selectedTimestamp={snaps[2].timestamp} onSelect={onSelect} />);
    expect(buttons()[1]).not.toHaveAttribute("aria-current");
    expect(buttons()[2]).toHaveAttribute("aria-current", "true");
    expect(onSelect).toHaveBeenCalledTimes(2);
  });
});
