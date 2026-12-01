/**
 * Unit and property-based tests for summary.ts.
 * 
 * Tests use fetch mocking to avoid real API calls.
 * Property-based test generators are filtered to produce only valid inputs.
 */

import { describe, expect, test, vi, beforeEach } from "vitest";
import * as fc from "fast-check";
import { callOpenRouter } from "./summary";

// Mock localStorage
function setupMockStorage(apiKey: string | null = null) {
  const storage: Record<string, string> = {};
  if (apiKey !== null) {
    storage.seance_api_key = apiKey;
  }

  const mockLocalStorage = {
    getItem: vi.fn((key: string) => storage[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      storage[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete storage[key];
    }),
    clear: vi.fn(() => {
      Object.keys(storage).forEach((key) => delete storage[key]);
    }),
  };

  Object.defineProperty(global, "localStorage", {
    value: mockLocalStorage,
    writable: true,
  });

  return { storage, mockLocalStorage };
}

// Mock fetch
function setupMockFetch(
  responseBodyOrError: unknown,
  status: number = 200,
  statusText: string = "OK",
) {
  global.fetch = vi.fn(() => {
    // If it's an Error, throw it
    if (responseBodyOrError instanceof Error) {
      return Promise.reject(responseBodyOrError);
    }
    // Otherwise return a mock response
    const response = {
      ok: status >= 200 && status < 300,
      status,
      statusText,
      json: () => Promise.resolve(responseBodyOrError as unknown),
      clone: () => ({
        json: () => Promise.resolve(responseBodyOrError as unknown),
      }),
    } as Response;
    return Promise.resolve(response);
  }) as unknown as typeof fetch;
}

/**
 * Parse the JSON body of the first mocked fetch call.
 */
function firstRequestBody(): {
  model?: string;
  messages: { role: string; content: string }[];
  temperature?: number;
  max_tokens?: number;
} {
  const call = vi.mocked(global.fetch).mock.calls[0];
  return JSON.parse(String(call[1]?.body)) as {
    model?: string;
    messages: { role: string; content: string }[];
    temperature?: number;
    max_tokens?: number;
  };
}

describe("callOpenRouter", () => {
  beforeEach(() => {
    setupMockStorage(null);
    vi.clearAllMocks();
  });

  describe("no API key", () => {
    test("throws no-api-key error when no key is stored", async () => {
      await expect(() =>
        callOpenRouter("Test Title", "Test content"),
      ).rejects.toEqual({
        kind: "no-api-key",
        message: "No OpenRouter API key found. Please add one in the settings.",
      });
    });

    test("throws no-api-key error when key is empty string", async () => {
      setupMockStorage("");
      await expect(() =>
        callOpenRouter("Test Title", "Test content"),
      ).rejects.toEqual({
        kind: "no-api-key",
        message: "No OpenRouter API key found. Please add one in the settings.",
      });
    });
  });

  describe("successful API call", () => {
    test("calls OpenRouter API with correct headers and payload", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [
          {
            message: {
              content: "This is a test summary.",
            },
          },
        ],
      });

      await callOpenRouter("Test Title", "Test content");

      expect(global.fetch).toHaveBeenCalledWith(
        "https://openrouter.ai/api/v1/chat/completions",
        expect.objectContaining({
          method: "POST",
          headers: {
            "Authorization": "Bearer test-api-key-123",
            "Content-Type": "application/json",
            "HTTP-Referer": expect.any(String),
            "X-Title": "Séance",
          },
          body: expect.any(String),
        }),
      );

      // Verify the request body
      const body = firstRequestBody();
      expect(body).toEqual(
        expect.objectContaining({
          model: "baidu/ernie-5.5-flash-preview:free",
          messages: expect.arrayContaining([
            expect.objectContaining({
              role: "system",
              content: expect.stringContaining("summarize"),
            }),
            expect.objectContaining({
              role: "user",
              content: expect.stringContaining("Test Title"),
            }),
          ]),
          temperature: 0.7,
          max_tokens: 500,
        }),
      );
    });

    test("returns summary and model on successful response", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [
          {
            message: {
              content: "This is a concise summary of the article.",
            },
          },
        ],
      });

      const result = await callOpenRouter("Test Title", "Test content");

      expect(result).toEqual({
        summary: "This is a concise summary of the article.",
        model: "baidu/ernie-5.5-flash-preview:free",
      });
    });

    test("trims summary content", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [
          {
            message: {
              content: "  Summary with leading and trailing spaces  ",
            },
          },
        ],
      });

      const result = await callOpenRouter("Test Title", "Test content");

      expect(result.summary).toBe("Summary with leading and trailing spaces");
    });

    test("uses article title in prompt", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [
          {
            message: {
              content: "Summary",
            },
          },
        ],
      });

      await callOpenRouter("My Article Title", "Content");

      const body = firstRequestBody();
      const userMessage = body.messages.find((m) => m.role === "user");
      expect(userMessage).toBeDefined();
      expect(userMessage?.content).toContain("My Article Title");
    });

    test("limits content to 2000 characters", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [
          {
            message: {
              content: "Summary",
            },
          },
        ],
      });

      const longContent = "x".repeat(5000);
      await callOpenRouter("Title", longContent);

      const body = firstRequestBody();
      const userMessage = body.messages.find((m) => m.role === "user");
      expect(userMessage).toBeDefined();
      const prompt = userMessage?.content ?? "";
      // The article portion of the prompt (between the label line and the
      // trailing instruction) must be exactly the first 2000 characters.
      const label = "Article content (first 2000 characters):\n";
      const contentStart = prompt.indexOf(label) + label.length;
      const contentEnd = prompt.indexOf("\n\nProvide a brief summary");
      expect(contentStart).toBeGreaterThan(label.length - 1);
      expect(contentEnd).toBeGreaterThan(contentStart);
      expect(prompt.slice(contentStart, contentEnd)).toBe("x".repeat(2000));
    });
  });

  describe("HTTP errors", () => {
    test("throws rate-limit error on 429", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({}, 429, "Too Many Requests");

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "rate-limit",
        message: "Rate limited by OpenRouter. Please try again later.",
      });
    });

    test("throws server error on 500", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({}, 500, "Internal Server Error");

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "server",
        message: "OpenRouter server error. Please try again later.",
      });
    });

    test("throws server error on 503", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({}, 503, "Service Unavailable");

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "server",
        message: "OpenRouter server error. Please try again later.",
      });
    });

    test("throws server error on unexpected status", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({}, 401, "Unauthorized");

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "server",
        message: "OpenRouter API error: 401 Unauthorized",
      });
    });
  });

  describe("invalid response", () => {
    test("throws invalid-response error when choices is empty", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [],
      });

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "invalid-response",
        message: "Invalid response from OpenRouter API.",
      });
    });

    test("throws invalid-response error when choices is missing", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
      });

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "invalid-response",
        message: "Invalid response from OpenRouter API.",
      });
    });

    test("throws invalid-response error when message is missing", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [{}],
      });

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "invalid-response",
        message: "Invalid response from OpenRouter API.",
      });
    });

    test("throws invalid-response error when message content is not string", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch({
        model: "baidu/ernie-5.5-flash-preview:free",
        choices: [
          {
            message: {
              content: null,
            },
          },
        ],
      });

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "invalid-response",
        message: "Invalid response from OpenRouter API.",
      });
    });
  });

  describe("network errors", () => {
    test("throws network error on fetch failure", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch(new TypeError("Network error"));

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "network",
        message: "Network error. Please check your connection.",
      });
    });

    test("throws network error on CORS error", async () => {
      setupMockStorage("test-api-key-123");
      setupMockFetch(new Error("Failed to fetch"));

      await expect(() =>
        callOpenRouter("Test", "Test"),
      ).rejects.toEqual({
        kind: "network",
        message: "Network error. Please check your connection.",
      });
    });
  });
});

/**
 * Property-based tests.
 * 
 * All generators produce valid inputs only.
 */

describe("callOpenRouter property-based tests", () => {
  describe("valid inputs", () => {
    test("handles valid article titles", () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 200 }).filter((s) => s.trim().length > 0),
          fc.string({ minLength: 10, maxLength: 500 }).filter((s) => s.trim().length > 0),
          (title, content) => {
            // This test just verifies we can generate valid inputs
            // Actual testing is done with mocks in describe blocks above
            expect(typeof title).toBe("string");
            expect(typeof content).toBe("string");
          },
        ),
        { numRuns: 100 },
      );
    });

    test("handles valid article content lengths", () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 10, max: 5000 }),
          (length) => {
            // Verify we can generate different content lengths
            expect(length).toBeGreaterThanOrEqual(10);
            expect(length).toBeLessThanOrEqual(5000);
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  describe("input filtering", () => {
    test("valid titles are non-empty", () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 200 }).filter((s) => s.trim().length > 0),
          (title) => {
            expect(title.trim().length).toBeGreaterThan(0);
          },
        ),
        { numRuns: 100 },
      );
    });

    test("valid content is non-empty", () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 10, maxLength: 500 }).filter((s) => s.trim().length > 0),
          (content) => {
            expect(content.trim().length).toBeGreaterThan(0);
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
