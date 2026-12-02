/**
 * Unit tests for useWayback hook.
 *
 * Follows the repo's own mocking pattern (see src/lib/wayback.test.ts):
 * stub global fetch and route CDX JSON vs snapshot HTML by URL.
 * No module mocking, the real WaybackClient and extractArticle run.
 */

import { describe, expect, test, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useWayback } from "./useWayback";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cdxExampleData = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../lib/__fixtures__/cdx-example.json"), "utf-8"),
);
const snapshotExampleHtml = fs.readFileSync(
  path.join(__dirname, "../lib/__fixtures__/snapshot-example.html"),
  "utf-8",
);
const availabilityExampleData = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../lib/__fixtures__/availability-real-shape.json"), "utf-8"),
);

const PROXY_URL = "https://proxy.test";
const CDX_HEADER = ["timestamp", "original", "statuscode", "digest", "length"];

// Stub global fetch
vi.stubGlobal("fetch", vi.fn());

function mockResponse(bodyText: string, ok = true, status = 200) {
  return {
    ok,
    status,
    statusText: ok ? "OK" : "Error",
    json: async () => JSON.parse(bodyText),
    text: async () => bodyText,
    clone: function () {
      return this;
    },
    body: {
      getReader: () => {
        const encoder = new TextEncoder();
        const data = encoder.encode(bodyText);
        let offset = 0;
        return {
          read: () => {
            if (offset >= data.length) {
              return Promise.resolve({ done: true, value: undefined });
            }
            const chunk = data.slice(offset, offset + 1024);
            offset += chunk.length;
            return Promise.resolve({ done: false, value: chunk });
          },
        };
      },
    },
    bodyUsed: false,
    arrayBuffer: async () => new TextEncoder().encode(bodyText).buffer,
    blob: async () => new Blob([bodyText]),
    formData: async () => new FormData(),
    redirected: false,
    type: "basic",
    url: "",
    headers: new Headers(),
  } as Response;
}

function mockFetchRoute(cdxBody: unknown, snapshotBody: string) {
  vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    // The client calls the worker proxy with the full upstream URL as ?url=
    // (see worker/proxy.ts), so match on the decoded URL.
    const decoded = decodeURIComponent(url);
    if (decoded.includes("/cdx/search/cdx")) {
      return mockResponse(JSON.stringify(cdxBody));
    }
    return mockResponse(snapshotBody);
  });
}

function mockAvailabilityRoute(availabilityBody: unknown) {
  vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    // Availability API is called directly at archive.org/wayback/available
    const decoded = decodeURIComponent(url);
    if (decoded.includes("/wayback/available")) {
      return mockResponse(JSON.stringify(availabilityBody));
    }
    // For other URLs (should not happen in pure availability fallback tests)
    return mockResponse(cdxExampleData);
  });
}

describe("useWayback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchRoute(cdxExampleData, snapshotExampleHtml);
  });

  test("starts idle with empty snapshots", () => {
    const { result } = renderHook(() => useWayback(PROXY_URL));
    expect(result.current.state.status).toBe("idle");
    expect(result.current.snapshots).toEqual([]);
    expect(result.current.fallbackSnapshot).toBeNull();
    expect(result.current.selectedSnapshot).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.fallbackMode).toBe(false);
    expect(result.current.progress).toBeUndefined();
  });

  test("fallback mode is on when proxy URL is null", () => {
    const { result } = renderHook(() => useWayback(null));
    expect(result.current.fallbackMode).toBe(true);
  });

  test("summon with an invalid URL sets error state", async () => {
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("not a url");
    });
    expect(result.current.state.status).toBe("error");
    expect(result.current.error?.kind).toBe("invalid-url");
  });

  test("summon loads snapshots and the newest article", async () => {
    const onResurrected = vi.fn();
    const { result } = renderHook(() => useWayback(PROXY_URL, { onResurrected }));
    await act(async () => {
      await result.current.summon("http://example.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
    expect(result.current.snapshots.length).toBeGreaterThan(1);
    // Newest first
    expect(result.current.snapshots[0].timestamp >= result.current.snapshots[1].timestamp).toBe(true);
    expect(result.current.selectedSnapshot?.timestamp).toBe(result.current.snapshots[0].timestamp);
    if (result.current.state.status === "reading") {
      expect(typeof result.current.state.article.title).toBe("string");
      expect(result.current.state.article.title.length).toBeGreaterThan(0);
      expect(result.current.state.article.blocks.length).toBeGreaterThan(0);
    }
    expect(onResurrected).toHaveBeenCalledTimes(1);
  });

  test("summon with a timestamp starts from the closest snapshot", async () => {
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("http://example.com/", "20170601000000");
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
    expect(result.current.selectedSnapshot?.timestamp).toBe("20170512143022");
  });

  test("selectSnapshot notifies onResurrected and shows the new article", async () => {
    // Regression: picking a timeline entry left the page blank because
    // selectSnapshot never called onResurrected, so App (which renders the
    // reader from the article it receives there) kept showing nothing.
    const onResurrected = vi.fn();
    const { result } = renderHook(() => useWayback(PROXY_URL, { onResurrected }));
    await act(async () => {
      await result.current.summon("http://example.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
    expect(onResurrected).toHaveBeenCalledTimes(1);
    const older = result.current.snapshots[1];
    await act(async () => {
      await result.current.selectSnapshot(older);
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
    expect(result.current.selectedSnapshot?.timestamp).toBe(older.timestamp);
    expect(onResurrected).toHaveBeenCalledTimes(2);
    if (result.current.state.status === "reading") {
      expect(result.current.state.article.snapshot.timestamp).toBe(older.timestamp);
    }
  });

  test("summon walks back to an older snapshot when the newest is a redirect stub", async () => {
    // geocities.com: every capture from 2009 onward is a 197-byte Yahoo
    // redirect stub (CDX length 534), while the 2007 capture is a real
    // homepage (CDX length 4498). A summon must skip the stub and read the
    // older capture instead of failing outright.
    const stubHtml = `<html> <head> <meta http-equiv="refresh" content="0; url=https://smallbusiness.yahoo.com/webhosting?source=geocities" /> </head </html>`;
    const cdxStubFirst = [
      CDX_HEADER,
      ["20190601015524", "http://www.geocities.com:80/", "200", "STUBDIGEST", "534"],
      ["20070104042307", "http://www.geocities.com:80/", "200", "REALDIGEST", "4498"],
    ];
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const decoded = decodeURIComponent(String(input));
      if (decoded.includes("/cdx/search/cdx")) {
        return mockResponse(JSON.stringify(cdxStubFirst));
      }
      if (decoded.includes("/web/20190601015524")) {
        return mockResponse(stubHtml);
      }
      return mockResponse(snapshotExampleHtml);
    });
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("http://geocities.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
    // The readable capture is the 2007 one, not the 2019 stub
    expect(result.current.selectedSnapshot?.timestamp).toBe("20070104042307");
    if (result.current.state.status === "reading") {
      expect(result.current.state.article.snapshot.timestamp).toBe("20070104042307");
      expect(result.current.state.article.blocks.length).toBeGreaterThan(0);
    }
  });

  test("summon trims surrounding whitespace", async () => {
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("  http://example.com/  ");
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
  });

  test("normalizes the summoned URL before querying (R1.1)", async () => {
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("HTTP://EXAMPLE.COM/Page/?utm_source=twitter");
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
    // The client calls the worker with the full upstream URL as ?url=, and
    // the upstream URL itself carries the queried URL as ?url=, so the
    // fetched URL is double-encoded: decode twice to read it.
    const firstCall = String(vi.mocked(fetch).mock.calls[0][0]);
    const decoded = decodeURIComponent(decodeURIComponent(firstCall));
    expect(decoded).toContain("url=http://example.com/Page/");
    expect(decoded).not.toContain("utm_source");
    expect(decoded).not.toContain("EXAMPLE.COM");
  });

  test("summon with no snapshots sets no-snapshots error", async () => {
    mockFetchRoute([CDX_HEADER], snapshotExampleHtml);
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("http://example.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("error"));
    expect(result.current.error?.kind).toBe("no-snapshots");
  });

  // Updated: proxy-down now falls back to Availability API instead of erroring
  test("summon with a proxy error falls back to Availability API", async () => {
    // Route proxy calls to return 502, but Availability API returns a snapshot
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      const decoded = decodeURIComponent(url);
      // Proxy CDX returns 502
      if (decoded.includes("/cdx/search/cdx")) {
        return mockResponse("Bad gateway", false, 502);
      }
      // Availability API returns a snapshot
      if (decoded.includes("/wayback/available")) {
        return mockResponse(JSON.stringify(availabilityExampleData));
      }
      return mockResponse(snapshotExampleHtml);
    });

    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("http://example.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("fallback"));
    expect(result.current.fallbackSnapshot).not.toBeNull();
    if (result.current.state.status === "fallback") {
      expect(result.current.state.snapshot.timestamp).toBe("20261201010303");
      expect(result.current.state.snapshot.statusCode).toBe(200);
    }
  });

  // Updated: null proxy now uses Availability API instead of erroring
  test("summon without a proxy falls back to Availability API", async () => {
    // Route Availability API to return a snapshot
    mockAvailabilityRoute(availabilityExampleData);

    const { result } = renderHook(() => useWayback(null));
    await act(async () => {
      await result.current.summon("http://example.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("fallback"));
    expect(result.current.fallbackSnapshot).not.toBeNull();
    if (result.current.state.status === "fallback") {
      expect(result.current.state.snapshot.timestamp).toBe("20261201010303");
      expect(result.current.state.snapshot.statusCode).toBe(200);
    }
  });

  test("summon with Availability API reporting no snapshot sets no-snapshots error", async () => {
    // Route Availability API to return no snapshot
    const noSnapshotData = {
      archived_snapshots: {},
      url: "https://example.com/",
    };
    mockAvailabilityRoute(noSnapshotData);

    const { result } = renderHook(() => useWayback(null));
    await act(async () => {
      await result.current.summon("http://example.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("error"));
    expect(result.current.error?.kind).toBe("no-snapshots");
  });

  test("selectSnapshot loads the chosen snapshot", async () => {
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("http://example.com/");
    });
    await waitFor(() => expect(result.current.state.status).toBe("reading"));
    const second = result.current.snapshots[1];
    await act(async () => {
      await result.current.selectSnapshot(second);
    });
    await waitFor(() =>
      expect(result.current.selectedSnapshot?.timestamp).toBe(second.timestamp),
    );
    expect(result.current.state.status).toBe("reading");
  });

  test("clearError returns to idle after an error", async () => {
    const { result } = renderHook(() => useWayback(PROXY_URL));
    await act(async () => {
      await result.current.summon("not a url");
    });
    expect(result.current.state.status).toBe("error");
    act(() => {
      result.current.clearError();
    });
    expect(result.current.state.status).toBe("idle");
    expect(result.current.error).toBeNull();
  });
});
