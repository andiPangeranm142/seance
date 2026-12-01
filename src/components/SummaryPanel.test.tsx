/**
 * Unit tests for SummaryPanel component.
 *
 * The OpenRouter client and the storage helpers are mocked so no real API
 * call and no real localStorage access happen in tests.
 */

import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import SummaryPanel from "./SummaryPanel";
import { callOpenRouter } from "../lib/summary";
import { loadApiKey, saveApiKey, clearApiKey } from "../lib/storage";

vi.mock("../lib/summary", () => ({
  callOpenRouter: vi.fn(),
}));

vi.mock("../lib/storage", () => ({
  loadApiKey: vi.fn(),
  saveApiKey: vi.fn(),
  clearApiKey: vi.fn(),
}));

const mockedCallOpenRouter = vi.mocked(callOpenRouter);
const mockedLoadApiKey = vi.mocked(loadApiKey);
const mockedSaveApiKey = vi.mocked(saveApiKey);
const mockedClearApiKey = vi.mocked(clearApiKey);

afterEach(() => {
  cleanup();
});

describe("SummaryPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("without a key, shows the key prompt and never calls the API", () => {
    mockedLoadApiKey.mockReturnValue(null);

    render(
      <SummaryPanel articleTitle="Title" articleContent="Some content" />,
    );

    expect(
      screen.getByRole("button", { name: "Set OpenRouter API Key" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Summarize" }),
    ).not.toBeInTheDocument();
    expect(mockedCallOpenRouter).not.toHaveBeenCalled();
  });

  test("with a key, summarizes and shows the result", async () => {
    mockedLoadApiKey.mockReturnValue("test-key");
    mockedCallOpenRouter.mockResolvedValue({
      summary: "A short summary.",
      model: "baidu/ernie-5.5-flash-preview:free",
    });

    render(
      <SummaryPanel articleTitle="Title" articleContent="Some content" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Summarize" }));

    await waitFor(() => {
      expect(screen.getByText("A short summary.")).toBeInTheDocument();
    });
    expect(mockedCallOpenRouter).toHaveBeenCalledWith("Title", "Some content");
    expect(
      screen.getByRole("button", { name: "Clear Summary" }),
    ).toBeInTheDocument();
  });

  test("shows an inline error on failure and keeps the page readable", async () => {
    mockedLoadApiKey.mockReturnValue("test-key");
    mockedCallOpenRouter.mockRejectedValue({
      kind: "network",
      message: "Network error. Please check your connection.",
    });

    render(
      <SummaryPanel articleTitle="Title" articleContent="Some content" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Summarize" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Network error. Please check your connection.",
      );
    });
    // The panel heading is still there: the page stays readable.
    expect(screen.getByText("AI Summary")).toBeInTheDocument();
  });

  test("clearing the key updates the display immediately", () => {
    mockedLoadApiKey.mockReturnValue("test-key");

    render(
      <SummaryPanel articleTitle="Title" articleContent="Some content" />,
    );

    expect(screen.getByText("API key saved")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(mockedClearApiKey).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Set OpenRouter API Key" }),
    ).toBeInTheDocument();
  });

  test("saving a key from the prompt enables the Summarize button", () => {
    mockedLoadApiKey.mockReturnValue(null);
    mockedSaveApiKey.mockImplementation(() => undefined);

    render(
      <SummaryPanel articleTitle="Title" articleContent="Some content" />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Set OpenRouter API Key" }),
    );
    fireEvent.change(screen.getByLabelText("OpenRouter API key"), {
      target: { value: "sk-or-test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(mockedSaveApiKey).toHaveBeenCalledWith("sk-or-test");
    expect(
      screen.getByRole("button", { name: "Summarize" }),
    ).toBeInTheDocument();
  });
});
