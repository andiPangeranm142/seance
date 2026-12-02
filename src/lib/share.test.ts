import { afterEach, describe, expect, test, vi } from "vitest";
import * as fc from "fast-check";
import { archiveUrlFor, buildCitation, copyText } from "./share";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("buildCitation", () => {
  test("matches the required format", () => {
    expect(buildCitation("Hello", "https://vine.co/", "20170101123000")).toBe(
      "Hello. https://vine.co/. Archived 1 Jan 2017, 12:30 UTC. Wayback Machine: https://web.archive.org/web/20170101123000/https://vine.co/",
    );
  });

  test("property: contains title, url, and archive url", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1 }), fc.webUrl(), (title, url) => {
        const c = buildCitation(title, url, "20200229235959");
        expect(c.startsWith(`${title}. ${url}. Archived `)).toBe(true);
        expect(c.endsWith(`Wayback Machine: ${archiveUrlFor("20200229235959", url)}`)).toBe(true);
      }),
    );
  });
});

describe("copyText", () => {
  test("uses the Clipboard API when available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyText("abc")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("abc");
  });

  test("falls back to a textarea when the Clipboard API is missing", async () => {
    vi.stubGlobal("navigator", {});
    const exec = vi.fn().mockReturnValue(true);
    (document as unknown as { execCommand: unknown }).execCommand = exec;
    expect(await copyText("abc")).toBe(true);
    expect(exec).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
  });

  test("falls back when the Clipboard API rejects", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("no")) } });
    (document as unknown as { execCommand: unknown }).execCommand = vi.fn().mockReturnValue(false);
    expect(await copyText("abc")).toBe(false);
  });
});
