/**
 * ReaderView component for Séance.
 *
 * Displays a resurrected article from the Wayback Machine with:
 * - Article content blocks (headings, paragraphs, quotes, lists, images, code)
 * - Snapshot date and original URL display
 * - Link to archived copy at archive.org
 * - Export buttons for Markdown and HTML
 * - Share actions: copy link, copy citation, native share when available
 * - Summary action slot (for future AI summary feature)
 */

import { useState } from "react";
import type { Article, ContentBlock } from "../lib/extract";
import { formatDisplay } from "../lib/time";
import { buildDeepLink } from "../lib/deeplink";
import { archiveUrlFor, buildCitation, copyText } from "../lib/share";
import { toMarkdown, toStandaloneHtml, download } from "../lib/export";

/**
 * Props for ReaderView component.
 *
 * @param article - The extracted article to display (null until a snapshot is loaded)
 * @param summarySlot - Optional content to render in the summary action area (for T14)
 */
export interface ReaderViewProps {
  article: Article | null;
  summarySlot?: React.ReactNode;
}

/**
 * Render a single ContentBlock as JSX.
 * Never uses dangerouslySetInnerHTML - all content is rendered through proper React elements.
 */
function renderBlock(block: ContentBlock, key: number): React.ReactNode {
  switch (block.type) {
    case "heading": {
      const HeadingTag = (block.level === 1 ? "h1" : block.level === 2 ? "h2" : "h3") as
        | "h1"
        | "h2"
        | "h3";
      return <HeadingTag key={key}>{block.text}</HeadingTag>;
    }
    case "paragraph":
      return <p key={key}>{block.text}</p>;
    case "quote":
      return <blockquote key={key}>{block.text}</blockquote>;
    case "list": {
      const ListTag = (block.ordered ? "ol" : "ul") as "ol" | "ul";
      return (
        <ListTag key={key}>
          {block.items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ListTag>
      );
    }
    case "image":
      return <img key={key} src={block.src} alt={block.alt} />;
    case "code":
      return (
        <pre key={key}>
          <code>{block.text}</code>
        </pre>
      );
    default:
      return null;
  }
}

/**
 * ReaderView - displays a resurrected article with export functionality.
 *
 * Features:
 * - All ContentBlock types rendered (heading, paragraph, quote, list, image, code)
 * - Snapshot date displayed via formatDisplay
 * - Original URL shown with archive.org link in new tab
 * - Export buttons (Markdown and HTML) that are disabled when article is null
 * - Summary action slot (for future T14 AI summary feature)
 * - Never uses dangerouslySetInnerHTML
 */
export default function ReaderView({ article, summarySlot }: ReaderViewProps): React.ReactNode {
  const [shareStatus, setShareStatus] = useState("");
  // Bumped on every copy so the status element remounts (via key) and
  // screen readers re-announce even a repeated identical message.
  const [shareCount, setShareCount] = useState(0);

  const deepLink = article
    ? buildDeepLink(
        `${window.location.origin}${window.location.pathname}`,
        article.snapshot.originalUrl,
        article.snapshot.timestamp,
      )
    : "";

  const copyAndAnnounce = async (text: string, success: string) => {
    const ok = await copyText(text);
    setShareStatus(ok ? success : "Copy failed. Select and copy manually.");
    setShareCount((count) => count + 1);
  };

  const handleCopyLink = () => copyAndAnnounce(deepLink, "Link copied");

  const handleCopyCitation = () => {
    if (!article) return;
    const { originalUrl, timestamp } = article.snapshot;
    return copyAndAnnounce(buildCitation(article.title, originalUrl, timestamp), "Citation copied");
  };

  const handleShare = async () => {
    if (!article) return;
    try {
      await navigator.share({ title: article.title, url: deepLink });
    } catch {
      // User dismissed the share sheet or sharing failed: nothing to do.
    }
  };

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const handleDownloadMarkdown = () => {
    if (!article) return;
    download(
      `resurrection-${article.snapshot.timestamp}.md`,
      toMarkdown(article),
      "text/markdown; charset=utf-8",
    );
  };

  const handleDownloadHtml = () => {
    if (!article) return;
    download(
      `resurrection-${article.snapshot.timestamp}.html`,
      toStandaloneHtml(article),
      "text/html; charset=utf-8",
    );
  };

  const exportButtons = (
    <div className="readerview-export">
      <button
        type="button"
        className="readerview-export-button readerview-export-button-md"
        onClick={handleDownloadMarkdown}
        disabled={!article}
        aria-label="Download Markdown file"
      >
        Download Markdown
      </button>
      <button
        type="button"
        className="readerview-export-button readerview-export-button-html"
        onClick={handleDownloadHtml}
        disabled={!article}
        aria-label="Download HTML file"
      >
        Download HTML
      </button>
    </div>
  );

  if (!article) {
    return (
      <div className="readerview">
        <div className="readerview-empty" role="status" aria-live="polite">
          <p>No article loaded. Select a snapshot from the timeline to view.</p>
        </div>
        <footer className="readerview-footer">{exportButtons}</footer>
      </div>
    );
  }

  const { title, snapshot } = article;
  const originalUrl = snapshot.originalUrl;
  const timestamp = snapshot.timestamp;
  const displayDate = formatDisplay(timestamp);
  const archiveUrl = archiveUrlFor(timestamp, originalUrl);

  return (
    <article className="readerview">
      <header className="readerview-header">
        <h1 className="readerview-title">{title}</h1>

        <div className="readerview-meta">
          <p className="readerview-snapshot-date">Snapshot: {displayDate}</p>
          <p className="readerview-url">
            Original:{" "}
            <a href={originalUrl} target="_blank" rel="noopener noreferrer">
              {originalUrl}
            </a>
          </p>
          <p className="readerview-archive-link">
            <a href={archiveUrl} target="_blank" rel="noopener noreferrer">
              View original archive
            </a>
          </p>
        </div>
      </header>

      <div className="readerview-share">
        <button
          type="button"
          className="readerview-export-button readerview-share-link"
          onClick={handleCopyLink}
          aria-label="Copy link"
        >
          Copy link
        </button>
        <button
          type="button"
          className="readerview-export-button readerview-share-citation"
          onClick={handleCopyCitation}
          aria-label="Copy citation"
        >
          Copy citation
        </button>
        {canShare && (
          <button
            type="button"
            className="readerview-export-button readerview-share-native"
            onClick={handleShare}
            aria-label="Share"
          >
            Share
          </button>
        )}
        <span key={shareCount} className="readerview-share-status" role="status" aria-live="polite">
          {shareStatus}
        </span>
      </div>

      {summarySlot && <div className="readerview-summary-action">{summarySlot}</div>}

      <div className="readerview-content">
        {article.blocks.map((block, idx) => renderBlock(block, idx))}
      </div>

      <footer className="readerview-footer">{exportButtons}</footer>
    </article>
  );
}
