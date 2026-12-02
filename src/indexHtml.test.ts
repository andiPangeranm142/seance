/**
 * Tests for the social meta tags in index.html (Open Graph + Twitter Card).
 * Crawlers read these from the raw HTML, so they must exist in the file
 * itself, not be injected by JavaScript.
 */

import { describe, expect, test } from "vitest";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf-8");

describe("index.html social meta", () => {
  test("has Open Graph tags", () => {
    expect(html).toContain('property="og:type"');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:description"');
    expect(html).toContain('property="og:url"');
    expect(html).toContain('property="og:site_name"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('property="og:image:alt"');
  });

  test("has Twitter Card tags", () => {
    expect(html).toContain('name="twitter:card"');
    expect(html).toContain('name="twitter:title"');
    expect(html).toContain('name="twitter:description"');
    expect(html).toContain('name="twitter:image"');
    expect(html).toContain('name="twitter:image:alt"');
  });

  test("og:image points at the live Pages URL", () => {
    expect(html).toContain("https://andipangeranm142.github.io/seance/og-image.png");
  });
});
