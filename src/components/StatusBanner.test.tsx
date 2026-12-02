/**
 * Unit tests for StatusBanner component.
 */

import { describe, expect, test, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import StatusBanner from "./StatusBanner";

// Ensure cleanup after each test to isolate DOM
afterEach(() => {
  cleanup();
});

describe("StatusBanner", () => {
  describe("idle status", () => {
    test("returns null (nothing rendered)", () => {
      const { container } = render(
        <StatusBanner status="idle" message="Some message" stage="Some stage" />,
      );
      
      expect(container.firstChild).toBeNull();
    });
  });

  describe("loading status", () => {
    test("renders stage text", () => {
      render(<StatusBanner status="loading" stage="Consulting the archives…" />);
      
      expect(screen.getByText("Consulting the archives…")).toBeInTheDocument();
    });

    test("renders without message", () => {
      render(<StatusBanner status="loading" stage="Fetching snapshots…" />);
      
      expect(screen.getByText("Fetching snapshots…")).toBeInTheDocument();
    });

    test("applies status-banner-loading class", () => {
      render(<StatusBanner status="loading" stage="Loading…" />);
      
      expect(screen.getByRole("status")).toHaveClass("status-banner-loading");
    });

    test("has aria-live=polite", () => {
      render(<StatusBanner status="loading" stage="Loading…" />);
      
      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    });

    test("has role=status", () => {
      render(<StatusBanner status="loading" stage="Loading…" />);
      
      expect(screen.getByRole("status")).toBeInTheDocument();
    });
  });

  describe("error status", () => {
    test("renders error message", () => {
      render(<StatusBanner status="error" message="Failed to fetch snapshots" />);
      
      expect(screen.getByText("Failed to fetch snapshots")).toBeInTheDocument();
    });

    test("applies status-banner-error class", () => {
      render(<StatusBanner status="error" message="Error occurred" />);
      
      expect(screen.getByRole("status")).toHaveClass("status-banner-error");
    });

    test("has role=alert for message", () => {
      render(<StatusBanner status="error" message="Critical error" />);
      
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    test("has aria-live=polite", () => {
      render(<StatusBanner status="error" message="Error message" />);
      
      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    });
  });

  describe("fallback status", () => {
    test("renders fallback message", () => {
      render(
        <StatusBanner
          status="fallback"
          message="Using fallback mode, proxy unavailable"
        />,
      );
      
      expect(screen.getByText("Using fallback mode, proxy unavailable")).toBeInTheDocument();
    });

    test("applies status-banner-fallback class", () => {
      render(<StatusBanner status="fallback" message="Fallback mode" />);
      
      expect(screen.getByRole("status")).toHaveClass("status-banner-fallback");
    });

    test("has aria-live=polite", () => {
      render(<StatusBanner status="fallback" message="Fallback notice" />);
      
      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    });

    test("applies fallback-specific styling class to message", () => {
      render(<StatusBanner status="fallback" message="Fallback notice" />);
      
      const messageElement = screen.getByText("Fallback notice");
      expect(messageElement).toHaveClass("status-banner-message-fallback");
    });
  });

  describe("empty message handling", () => {
    test("does not render empty message for error", () => {
      const { container } = render(<StatusBanner status="error" message="" />);
      
      // Empty string should not produce text content
      expect(container.textContent).toBe("");
    });

    test("does not render empty message for fallback", () => {
      const { container } = render(<StatusBanner status="fallback" message="" />);
      
      expect(container.textContent).toBe("");
    });

    test("does not render without message prop for error", () => {
      const { container } = render(<StatusBanner status="error" />);
      
      expect(container.textContent).toBe("");
    });

    test("does not render without message prop for fallback", () => {
      const { container } = render(<StatusBanner status="fallback" />);
      
      expect(container.textContent).toBe("");
    });
  });

  describe("aria-live announcements", () => {
    test("status changes trigger aria-live announcement", () => {
      const { rerender } = render(<StatusBanner status="idle" />);
      
      // First render: nothing
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      
      // Second render: loading
      rerender(<StatusBanner status="loading" stage="Loading…" />);
      expect(screen.getByRole("status")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
      
      // Third render: error
      rerender(<StatusBanner status="error" message="Error occurred" />);
      expect(screen.getByRole("status")).toHaveClass("status-banner-error");
    });
  });
});

describe("StatusBanner success", () => {
  test("announces the message in a polite live region", () => {
    render(<StatusBanner status="success" message="Resurrection complete: Hello" />);
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveTextContent("Resurrection complete: Hello");
  });
});
