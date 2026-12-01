/**
 * OpenRouter API client for Séance.
 * 
 * Provides a client to call the OpenRouter chat API with a user-provided API key
 * and a free model. The key is stored only in localStorage and never hard-coded.
 */

import { loadApiKey } from "./storage";

/**
 * Type guard for errors thrown by this module. callOpenRouter throws plain
 * SummaryError objects (not Error instances), so the catch block must be
 * able to tell its own typed errors apart from genuine transport failures
 * (fetch rejecting, or the response body failing to parse as JSON).
 */
const SUMMARY_ERROR_KINDS = new Set([
  "no-api-key",
  "network",
  "rate-limit",
  "server",
  "invalid-response",
]);

function isSummaryError(error: unknown): error is SummaryError {
  return (
    typeof error === "object" &&
    error !== null &&
    "kind" in error &&
    typeof (error as { kind: unknown }).kind === "string" &&
    SUMMARY_ERROR_KINDS.has((error as { kind: string }).kind)
  );
}
export type SummaryError = {
  kind: "no-api-key" | "network" | "rate-limit" | "server" | "invalid-response";
  message: string;
};

/**
 * Summary response from OpenRouter.
 */
export type SummaryResponse = {
  summary: string;
  model: string;
};

/**
 * Call the OpenRouter chat API with a user-provided key and a free model.
 * 
 * @param articleTitle - The title of the article to summarize
 * @param articleContent - The content of the article to summarize (text only)
 * @returns SummaryResponse with the AI-generated summary
 * @throws {SummaryError} If the API call fails or returns invalid data
 */
export async function callOpenRouter(
  articleTitle: string,
  articleContent: string,
): Promise<SummaryResponse> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    throw {
      kind: "no-api-key" as const,
      message: "No OpenRouter API key found. Please add one in the settings.",
    };
  }

  // Build a short prompt that fits within token limits
  const prompt = `Summarize the following article title and content in a concise paragraph.
Article title: ${articleTitle}

Article content (first 2000 characters):
${articleContent.slice(0, 2000)}

Provide a brief summary of the main points in 2-3 sentences.`;

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": window.location.href,
        "X-Title": "Séance",
      },
      body: JSON.stringify({
        model: "baidu/ernie-5.5-flash-preview:free",
        messages: [
          {
            role: "system",
            content: "You are a helpful assistant that summarizes web articles concisely.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 500,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        throw {
          kind: "rate-limit" as const,
          message: "Rate limited by OpenRouter. Please try again later.",
        };
      }
      if (response.status >= 500) {
        throw {
          kind: "server" as const,
          message: "OpenRouter server error. Please try again later.",
        };
      }
      throw {
        kind: "server" as const,
        message: `OpenRouter API error: ${response.status} ${response.statusText}`,
      };
    }

    const data = await response.json();

    // Validate the response structure
    if (
      !data ||
      !data.choices ||
      !Array.isArray(data.choices) ||
      data.choices.length === 0 ||
      !data.choices[0].message ||
      typeof data.choices[0].message.content !== "string"
    ) {
      throw {
        kind: "invalid-response" as const,
        message: "Invalid response from OpenRouter API.",
      };
    }

    const model = data.model || "unknown";
    const summary = data.choices[0].message.content.trim();

    return {
      summary,
      model,
    };
  } catch (error) {
    if (isSummaryError(error)) {
      // Our own typed error (rate-limit, server, invalid-response):
      // re-throw unchanged so callers can act on its kind.
      throw error;
    }
    // Anything else reaching here is a transport failure: fetch rejected
    // (a TypeError in browsers, a plain Error in some environments) or the
    // response body could not be parsed as JSON.
    throw {
      kind: "network" as const,
      message: "Network error. Please check your connection.",
    };
  }
}
