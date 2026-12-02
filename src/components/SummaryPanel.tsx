/**
 * SummaryPanel component for Séance.
 *
 * Displays an AI-generated summary from OpenRouter.
 * Shows:
 * - A "Summarize" button when no summary exists
 * - The summary content once loaded
 * - An inline error on failure (keeps page readable)
 * - A "Clear" button to remove the summary
 */

import { useState } from "react";
import { callOpenRouter, type SummaryError } from "../lib/summary";
import { loadApiKey, saveApiKey, clearApiKey } from "../lib/storage";

/**
 * Props for SummaryPanel component.
 *
 * @param articleTitle - The title of the article to summarize
 * @param articleContent - The text content of the article to summarize
 */
export interface SummaryPanelProps {
  articleTitle: string;
  articleContent: string;
}

/**
 * SummaryPanel - AI summary display component.
 *
 * Features:
 * - Summarize button (only when no summary exists and API key available)
 * - Loading state during summarization
 * - Summary display on success
 * - Inline error on failure (keeps page readable)
 * - Clear button to remove summary
 * - Settings control to save/clear API key
 */
export default function SummaryPanel({
  articleTitle,
  articleContent,
}: SummaryPanelProps): React.ReactNode {
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SummaryError | null>(null);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [localKey, setLocalKey] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  // Key presence lives in state so saving/clearing the key updates the
  // display immediately instead of going stale until the next render.
  const [hasApiKey, setHasApiKey] = useState(() => !!loadApiKey());

  const handleSummarize = async (): Promise<void> => {
    if (loading) return;
    if (!hasApiKey) {
      setError({
        kind: "no-api-key",
        message: "No OpenRouter API key found. Please add one using the settings control.",
      });
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await callOpenRouter(articleTitle, articleContent);
      setSummary(result.summary);
    } catch (err) {
      const summaryError = err as SummaryError;
      setError(summaryError);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = (): void => {
    setSummary(null);
    setError(null);
  };

  const handleSaveKey = (): void => {
    try {
      saveApiKey(localKey);
      setSaveError(null);
      setSaveSuccess(true);
      setHasApiKey(true);
      setShowKeyInput(false);
      setLocalKey("");
      // Refresh the key check
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setSaveError((err as Error).message);
    }
  };

  const handleClearKey = (): void => {
    clearApiKey();
    setHasApiKey(false);
    setLocalKey("");
  };

  // If there's an error and no summary, show error state
  if (error && !summary) {
    return (
      <div className="summary-panel summary-panel-error">
        <div className="summary-panel-content">
          <h3 className="summary-panel-title">AI Summary</h3>
          <p className="summary-panel-error-message" role="alert">
            {error.message}
          </p>
          {error.kind === "no-api-key" && (
            <div className="summary-panel-api-key-prompt">
              {showKeyInput ? (
                <div className="summary-api-key-input">
                  <label htmlFor="summary-api-key" className="visually-hidden">
                    OpenRouter API key
                  </label>
                  <input
                    id="summary-api-key"
                    type="password"
                    value={localKey}
                    onChange={(e) => {
                      setLocalKey(e.target.value);
                      if (saveError) setSaveError(null);
                    }}
                    placeholder="sk-or-..."
                    className="summary-api-key-input-field"
                  />
                  <div className="summary-api-key-actions">
                    <button
                      type="button"
                      onClick={handleSaveKey}
                      className="summary-api-key-save"
                      disabled={!localKey.trim()}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowKeyInput(false);
                        setLocalKey("");
                        setSaveError(null);
                      }}
                      className="summary-api-key-cancel"
                    >
                      Cancel
                    </button>
                  </div>
                  {saveError && (
                    <p className="summary-api-key-error" role="alert">
                      {saveError}
                    </p>
                  )}
                  {saveSuccess && (
                    <p className="summary-api-key-success" role="status" aria-live="polite">
                      API key saved
                    </p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowKeyInput(true)}
                  className="summary-api-key-button"
                >
                  Set OpenRouter API Key
                </button>
              )}
            </div>
          )}
        </div>
        <div className="summary-panel-actions">
          <button
            type="button"
            onClick={handleSummarize}
            disabled={loading}
            className="summary-panel-summarize-button"
          >
            {loading ? "Summarizing…" : "Try Again"}
          </button>
        </div>
      </div>
    );
  }

  // If there's a summary, show it
  if (summary) {
    return (
      <div className="summary-panel summary-panel-loaded">
        <div className="summary-panel-content">
          <h3 className="summary-panel-title">AI Summary</h3>
          <p className="summary-panel-summary">{summary}</p>
        </div>
        <div className="summary-panel-actions">
          <button
            type="button"
            onClick={handleClear}
            className="summary-panel-clear-button"
          >
            Clear Summary
          </button>
          <div className="summary-panel-settings">
            {hasApiKey ? (
              <div className="summary-api-key-display">
                <span className="summary-api-key-status">API key saved</span>
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="summary-api-key-clear"
                >
                  Clear
                </button>
              </div>
            ) : showKeyInput ? (
              <div className="summary-api-key-input">
                <label htmlFor="summary-api-key" className="visually-hidden">
                  OpenRouter API key
                </label>
                <input
                  id="summary-api-key"
                  type="password"
                  value={localKey}
                  onChange={(e) => {
                    setLocalKey(e.target.value);
                    if (saveError) setSaveError(null);
                  }}
                  placeholder="sk-or-..."
                  className="summary-api-key-input-field"
                />
                <div className="summary-api-key-actions">
                  <button
                    type="button"
                    onClick={handleSaveKey}
                    className="summary-api-key-save"
                    disabled={!localKey.trim()}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowKeyInput(false);
                      setLocalKey("");
                      setSaveError(null);
                    }}
                    className="summary-api-key-cancel"
                  >
                    Cancel
                  </button>
                </div>
                {saveError && (
                  <p className="summary-api-key-error" role="alert">
                    {saveError}
                  </p>
                )}
                {saveSuccess && (
                  <p className="summary-api-key-success" role="status" aria-live="polite">
                    API key saved
                  </p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowKeyInput(true)}
                className="summary-api-key-button"
              >
                Set OpenRouter API Key
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // No summary, no error - show summarize button (only if API key available)
  if (hasApiKey) {
    return (
      <div className="summary-panel summary-panel-empty">
        <div className="summary-panel-content">
          <h3 className="summary-panel-title">AI Summary</h3>
          <p className="summary-panel-description">
            Get a concise summary of this article using AI. Summarizing sends the article text to
            OpenRouter using your key.
          </p>
        </div>
        <div className="summary-panel-actions">
          <button
            type="button"
            onClick={handleSummarize}
            disabled={loading}
            className="summary-panel-summarize-button"
          >
            {loading ? "Summarizing…" : "Summarize"}
          </button>
          <div className="summary-panel-settings">
            <div className="summary-api-key-display">
              <span className="summary-api-key-status">API key saved</span>
              <button
                type="button"
                onClick={handleClearKey}
                className="summary-api-key-clear"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // No summary, no API key - show empty state with key input
  return (
    <div className="summary-panel summary-panel-empty">
      <div className="summary-panel-content">
        <h3 className="summary-panel-title">AI Summary</h3>
        <p className="summary-panel-description">
          Get a concise summary of this article using AI. First, add your OpenRouter API key.
        </p>
      </div>
      <div className="summary-panel-actions">
        {showKeyInput ? (
          <div className="summary-api-key-input">
            <label htmlFor="summary-api-key" className="visually-hidden">
              OpenRouter API key
            </label>
            <input
              id="summary-api-key"
              type="password"
              value={localKey}
              onChange={(e) => {
                setLocalKey(e.target.value);
                if (saveError) setSaveError(null);
              }}
              placeholder="sk-or-..."
              className="summary-api-key-input-field"
            />
            <div className="summary-api-key-actions">
              <button
                type="button"
                onClick={handleSaveKey}
                className="summary-api-key-save"
                disabled={!localKey.trim()}
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKeyInput(false);
                  setLocalKey("");
                  setSaveError(null);
                }}
                className="summary-api-key-cancel"
              >
                Cancel
              </button>
            </div>
            {saveError && (
              <p className="summary-api-key-error" role="alert">
                {saveError}
              </p>
            )}
            {saveSuccess && (
              <p className="summary-api-key-success" role="status" aria-live="polite">
                API key saved
              </p>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowKeyInput(true)}
            className="summary-api-key-button"
          >
            Set OpenRouter API Key
          </button>
        )}
      </div>
    </div>
  );
}
