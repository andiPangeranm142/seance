/**
 * Unit tests for ReaderView component.
 */

import { describe, expect, test, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import ReaderView from "./ReaderView";
import type { Article } from "../lib/extract";
import { formatDisplay } from "../lib/time";
import { toMarkdown, toStandaloneHtml, download } from "../lib/export";

vi.mock("../lib/export", () => ({
  toMarkdown: vi.fn(() => "# Sample Article"),
  toStandaloneHtml: vi.fn(() => "<html>sample</html>"),
  download: vi.fn(),
}));

// Ensure cleanup after each test to isolate DOM
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const sampleArticle: Article = {
  title: "Sample Article",
  byline: "Test Author",
  publishedAt: null,
  snapshot: {
    timestamp: "20261117043019",
    originalUrl: "http://example.com/dead-page",
    statusCode: 200,
  },
  blocks: [
    { type: "heading", level: 2, text: "Section Heading" },
    { type: "paragraph", text: "First paragraph of the article." },
    { type: "quote", text: "A quoted line." },
    { type: "list", ordered: false, items: ["Apple", "Banana"] },
    { type: "list", ordered: true, items: ["First step", "Second step"] },
    {
      type: "image",
      src: "https://web.archive.org/web/20261117043019im_/http://example.com/pic.png",
      alt: "Example picture",
    },
    { type: "code", text: "const x = 1;" },
  ],
};

describe("ReaderView", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("renders the article title", () => {
    render(<ReaderView article={sampleArticle} />);
    expect(screen.getByRole("heading", { name: "Sample Article" })).toBeInTheDocument();
  });

  test("renders the snapshot date via formatDisplay", () => {
    render(<ReaderView article={sampleArticle} />);
    expect(
      screen.getByText(`Snapshot: ${formatDisplay("20261117043019")}`),
    ).toBeInTheDocument();
  });

  test("shows the original URL and the archive.org link", () => {
    render(<ReaderView article={sampleArticle} />);
    const originalLink = screen.getByRole("link", { name: "http://example.com/dead-page" });
    expect(originalLink).toHaveAttribute("href", "http://example.com/dead-page");
    expect(originalLink).toHaveAttribute("target", "_blank");
    const archiveLink = screen.getByRole("link", { name: "View original archive" });
    expect(archiveLink).toHaveAttribute(
      "href",
      "https://web.archive.org/web/20261117043019/http://example.com/dead-page",
    );
    expect(archiveLink).toHaveAttribute("target", "_blank");
  });

  test("renders every block type", () => {
    render(<ReaderView article={sampleArticle} />);
    expect(screen.getByRole("heading", { name: "Section Heading" })).toBeInTheDocument();
    expect(screen.getByText("First paragraph of the article.")).toBeInTheDocument();
    expect(screen.getByText("A quoted line.")).toBeInTheDocument();
    expect(screen.getByText("Apple")).toBeInTheDocument();
    expect(screen.getByText("Banana")).toBeInTheDocument();
    expect(screen.getByText("First step")).toBeInTheDocument();
    expect(screen.getByText("Second step")).toBeInTheDocument();
    expect(screen.getByAltText("Example picture")).toBeInTheDocument();
    expect(screen.getByText("const x = 1;")).toBeInTheDocument();
  });

  test("renders ordered and unordered lists with the right elements", () => {
    const { container } = render(<ReaderView article={sampleArticle} />);
    expect(container.querySelector("ul")).not.toBeNull();
    expect(container.querySelector("ol")).not.toBeNull();
  });

  test("renders block text as text, never as HTML", () => {
    const hostile: Article = {
      ...sampleArticle,
      blocks: [{ type: "paragraph", text: "<script>alert(1)</script>hello" }],
    };
    const { container } = render(<ReaderView article={hostile} />);
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText("<script>alert(1)</script>hello")).toBeInTheDocument();
  });

  test("export buttons are disabled without an article and do nothing", () => {
    render(<ReaderView article={null} />);
    expect(screen.getByText(/No article loaded/)).toBeInTheDocument();
    const mdButton = screen.getByRole("button", { name: /Download Markdown/ });
    const htmlButton = screen.getByRole("button", { name: /Download HTML/ });
    expect(mdButton).toBeDisabled();
    expect(htmlButton).toBeDisabled();
    fireEvent.click(mdButton);
    fireEvent.click(htmlButton);
    expect(toMarkdown).not.toHaveBeenCalled();
    expect(toStandaloneHtml).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
  });

  test("Download Markdown calls toMarkdown + download with an .md filename", () => {
    render(<ReaderView article={sampleArticle} />);
    fireEvent.click(screen.getByRole("button", { name: /Download Markdown/ }));
    expect(toMarkdown).toHaveBeenCalledWith(sampleArticle);
    expect(download).toHaveBeenCalledWith(
      "resurrection-20261117043019.md",
      "# Sample Article",
      "text/markdown; charset=utf-8",
    );
  });

  test("Download HTML calls toStandaloneHtml + download with an .html filename", () => {
    render(<ReaderView article={sampleArticle} />);
    fireEvent.click(screen.getByRole("button", { name: /Download HTML/ }));
    expect(toStandaloneHtml).toHaveBeenCalledWith(sampleArticle);
    expect(download).toHaveBeenCalledWith(
      "resurrection-20261117043019.html",
      "<html>sample</html>",
      "text/html; charset=utf-8",
    );
  });

  test("renders the summary slot when provided", () => {
    render(<ReaderView article={sampleArticle} summarySlot={<button>Summarize</button>} />);
    expect(screen.getByRole("button", { name: "Summarize" })).toBeInTheDocument();
  });

  test("renders no summary area when no slot is provided", () => {
    const { container } = render(<ReaderView article={sampleArticle} />);
    expect(container.querySelector(".readerview-summary-action")).toBeNull();
  });
});

describe("ReaderView sharing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("export buttons have aria-labels", () => {
    render(<ReaderView article={sampleArticle} />);
    expect(screen.getByRole("button", { name: "Download Markdown file" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download HTML file" })).toBeInTheDocument();
  });

  test("Copy link copies the deep link", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<ReaderView article={sampleArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await screen.findByText("Link copied");
    const copied = writeText.mock.calls[0][0] as string;
    const params = new URL(copied).searchParams;
    expect(params.get("url")).toBe("http://example.com/dead-page");
    expect(params.get("ts")).toBe("20261117043019");
  });

  test("repeated copy re-announces the status (status element remounts)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<ReaderView article={sampleArticle} />);
    const button = screen.getByRole("button", { name: "Copy link" });
    fireEvent.click(button);
    await screen.findByText("Link copied");
    const first = screen.getByText("Link copied");
    fireEvent.click(button);
    await screen.findByText("Link copied");
    const second = screen.getByText("Link copied");
    expect(second).not.toBe(first);
  });

  test("Copy citation copies the formatted citation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<ReaderView article={sampleArticle} />);
    fireEvent.click(screen.getByRole("button", { name: /copy citation/i }));
    await screen.findByText("Citation copied");
    expect(writeText).toHaveBeenCalledWith(
      `Sample Article. http://example.com/dead-page. Archived ${formatDisplay("20261117043019")}. Wayback Machine: https://web.archive.org/web/20261117043019/http://example.com/dead-page`,
    );
  });

  test("Share button only appears when navigator.share exists and uses it", async () => {
    vi.stubGlobal("navigator", {});
    const { unmount } = render(<ReaderView article={sampleArticle} />);
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    unmount();

    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share });
    render(<ReaderView article={sampleArticle} />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: "Sample Article" }));
  });
});
