import { describe, expect, test } from "vitest";
import * as fc from "fast-check";
import { buildDeepLink, parseDeepLink } from "./deeplink";
import { normalizeUrl } from "./url";

const BASE = "https://example.github.io/seance/";

const urlArb = fc
  .tuple(
    fc.constantFrom("http", "https"),
    fc.domain(),
    fc.array(fc.stringMatching(/^[a-z0-9]{1,8}$/), { maxLength: 3 }),
  )
  .map(([scheme, host, segs]) => `${scheme}://${host}${segs.map((s) => "/" + s).join("")}`);

const tsArb = fc
  .date({ min: new Date("1996-01-01"), max: new Date("2030-01-01"), noInvalidDate: true })
  .map((d) => d.toISOString().replace(/\D/g, "").slice(0, 14));

describe("deeplink", () => {
  test("parses url and ts", () => {
    expect(parseDeepLink("?url=https%3A%2F%2Fvine.co&ts=20170101000000")).toEqual({
      url: "https://vine.co",
      timestamp: "20170101000000",
    });
  });

  test("returns null without url", () => {
    expect(parseDeepLink("")).toBeNull();
    expect(parseDeepLink("?ts=20170101000000")).toBeNull();
  });

  test("returns null for invalid urls", () => {
    for (const bad of ["javascript:alert(1)", "not a url", "ftp://x.com", "http:example.com"]) {
      expect(parseDeepLink(`?url=${encodeURIComponent(bad)}`)).toBeNull();
    }
  });

  test("drops invalid ts but keeps url", () => {
    expect(parseDeepLink("?url=https%3A%2F%2Fvine.co&ts=20171345000000")).toEqual({ url: "https://vine.co" });
    expect(parseDeepLink("?url=https%3A%2F%2Fvine.co&ts=abc")).toEqual({ url: "https://vine.co" });
  });

  test("build returns base for invalid url", () => {
    expect(buildDeepLink(BASE, "nonsense")).toBe(BASE);
  });

  test("build drops invalid ts", () => {
    expect(buildDeepLink(BASE, "https://vine.co", "bad")).toBe(`${BASE}?url=${encodeURIComponent("https://vine.co")}`);
  });

  test("property: build then parse round-trips to the normalized url and ts", () => {
    fc.assert(
      fc.property(urlArb, tsArb, (url, ts) => {
        const link = buildDeepLink(BASE, url, ts);
        const parsed = parseDeepLink(new URL(link).search);
        expect(parsed).toEqual({ url: normalizeUrl(url), timestamp: ts });
      }),
    );
  });

  test("property: parse never throws on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const r = parseDeepLink(s);
        expect(r === null || typeof r.url === "string").toBe(true);
      }),
    );
  });
});
