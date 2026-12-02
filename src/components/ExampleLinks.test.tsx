import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ExampleLinks, { EXAMPLE_LINKS, pinnedTimestampForUrl } from "./ExampleLinks";
import { isHttpUrl } from "../lib/url";

afterEach(cleanup);

describe("ExampleLinks", () => {
  test("renders vine.co, geocities.com and a dead blog", () => {
    render(<ExampleLinks busy={false} onSummon={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "vine.co" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "geocities.com" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "blog.posterous.com" })).toBeInTheDocument();
  });

  test("all example urls are valid", () => {
    for (const e of EXAMPLE_LINKS) expect(isHttpUrl(e.url)).toBe(true);
  });

  test("clicking summons immediately", () => {
    const onSummon = vi.fn();
    render(<ExampleLinks busy={false} onSummon={onSummon} />);
    fireEvent.click(screen.getByRole("button", { name: "vine.co" }));
    expect(onSummon).toHaveBeenCalledWith("https://vine.co", undefined);
  });

  test("geocities example pins the 2007 GeoCities homepage capture", () => {
    const onSummon = vi.fn();
    render(<ExampleLinks busy={false} onSummon={onSummon} />);
    fireEvent.click(screen.getByRole("button", { name: "geocities.com" }));
    expect(onSummon).toHaveBeenCalledWith("https://geocities.com", "20070104042307");
  });

  test("buttons are disabled while busy", () => {
    render(<ExampleLinks busy onSummon={() => {}} />);
    for (const b of screen.getAllByRole("button")) expect(b).toBeDisabled();
  });
});

describe("pinnedTimestampForUrl", () => {
  test("pasted geocities.com resolves to the pinned 2007 capture", () => {
    expect(pinnedTimestampForUrl("https://geocities.com")).toBe("20070104042307");
  });

  test("ignores scheme, www, case and trailing slash", () => {
    expect(pinnedTimestampForUrl("http://geocities.com/")).toBe("20070104042307");
    expect(pinnedTimestampForUrl("https://www.geocities.com")).toBe("20070104042307");
    expect(pinnedTimestampForUrl("https://GEOCITIES.COM/")).toBe("20070104042307");
  });

  test("returns undefined for examples without a pinned capture", () => {
    expect(pinnedTimestampForUrl("https://vine.co")).toBeUndefined();
    expect(pinnedTimestampForUrl("https://blog.posterous.com")).toBeUndefined();
  });

  test("returns undefined for other URLs, subpaths and bad input", () => {
    expect(pinnedTimestampForUrl("https://geocities.com/some/page")).toBeUndefined();
    expect(pinnedTimestampForUrl("https://example.com/dead-page")).toBeUndefined();
    expect(pinnedTimestampForUrl("not a url")).toBeUndefined();
    expect(pinnedTimestampForUrl("ftp://geocities.com")).toBeUndefined();
  });
});
