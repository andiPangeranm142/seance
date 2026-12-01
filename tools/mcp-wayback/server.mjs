/**
 * Wayback MCP Server
 * 
 * A Model Context Protocol (MCP) server that provides tools for interacting
 * with the Wayback Machine archive.
 * 
 * Tools:
 * - wayback_closest: Get the closest snapshot for a URL using the Availability API
 * - wayback_timeline: Get a timeline of snapshots using the CDX API (monthly collapsed)
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

/**
 * Error kinds for Wayback Machine operations.
 */

/**
 * Custom error class for Wayback Machine operations.
 */
class WaybackError extends Error {
  constructor(kind, message) {
    super(message || `Wayback error: ${kind}`);
    this.kind = kind;
    this.name = "WaybackError";
  }
}

/**
 * Represents a snapshot from the Wayback Machine.
 */
class Snapshot {
  /**
   * @param {string} timestamp - 14-digit UTC "YYYYMMDDHHMMSS"
   * @param {string} originalUrl
   * @param {number} statusCode
   * @param {string} [digest]
   * @param {number} [length]
   */
  constructor(timestamp, originalUrl, statusCode, digest, length) {
    this.timestamp = timestamp;
    this.originalUrl = originalUrl;
    this.statusCode = statusCode;
    this.digest = digest;
    this.length = length;
  }
}

/**
 * Parse CDX JSON response into Snapshot objects.
 * 
 * The CDX API returns JSON as an array where:
 * - First row is the header row (column names)
 * - Subsequent rows are data rows
 */
function parseCdxRows(json) {
  if (!Array.isArray(json)) {
    throw new Error("CDX response must be an array");
  }

  if (json.length === 0) {
    return [];
  }

  // First row is the header
  const header = json[0];
  if (!Array.isArray(header) || header.length === 0) {
    throw new Error("CDX header must be a non-empty array");
  }

  // Column indices
  const timestampIdx = header.indexOf("timestamp");
  const originalIdx = header.indexOf("original");
  const statuscodeIdx = header.indexOf("statuscode");
  const digestIdx = header.indexOf("digest");
  const lengthIdx = header.indexOf("length");

  if (timestampIdx === -1 || originalIdx === -1 || statuscodeIdx === -1) {
    throw new Error("CDX header missing required columns: timestamp, original, statuscode");
  }

  // Parse data rows (skip header)
  const snapshots = [];
  for (let i = 1; i < json.length; i++) {
    const row = json[i];
    if (!Array.isArray(row)) {
      throw new Error(`CDX row ${i} must be an array`);
    }

    const timestamp = row[timestampIdx];
    const original = row[originalIdx];
    const statuscodeStr = row[statuscodeIdx];
    const digest = digestIdx >= 0 ? row[digestIdx] : undefined;
    const lengthStr = lengthIdx >= 0 ? row[lengthIdx] : undefined;

    // Validate required fields
    if (typeof timestamp !== "string" || timestamp.length !== 14 || !/^\d{14}$/.test(timestamp)) {
      throw new Error(`CDX row ${i}: invalid timestamp "${timestamp}"`);
    }
    if (typeof original !== "string" || original.length === 0) {
      throw new Error(`CDX row ${i}: invalid original URL "${original}"`);
    }
    if (typeof statuscodeStr !== "string") {
      throw new Error(`CDX row ${i}: invalid statuscode "${statuscodeStr}"`);
    }

    const statusCode = parseInt(statuscodeStr, 10);
    if (isNaN(statusCode) || statusCode < 100 || statusCode > 599) {
      throw new Error(`CDX row ${i}: statuscode out of range "${statuscodeStr}"`);
    }

    const snapshot = {
      timestamp,
      originalUrl: original,
      statusCode,
    };

    if (digest !== undefined && typeof digest === "string") {
      snapshot.digest = digest;
    }

    if (lengthStr !== undefined && typeof lengthStr === "string") {
      const length = parseInt(lengthStr, 10);
      if (!isNaN(length)) {
        snapshot.length = length;
      }
    }

    snapshots.push(snapshot);
  }

  return snapshots;
}

/**
 * Derive the original URL from an Availability API snapshot URL.
 * The live API returns the full snapshot URL
 * (http://web.archive.org/web/<timestamp>/<original>); older shapes
 * already carry the original URL, which passes through unchanged.
 */
function deriveOriginalUrl(snapshotUrl) {
  const match = snapshotUrl.match(/^https?:\/\/web\.archive\.org\/web\/\d{14}\/(.+)$/);
  if (match?.[1]) {
    return match[1];
  }
  return snapshotUrl;
}

/**
 * Get the closest snapshot for a URL using the Availability API directly.
 * 
 * @param {string} url - The URL to query
 * @returns {Promise<Snapshot|null>} Snapshot if found, null otherwise
 */
async function getClosestSnapshot(url) {
  if (!url || typeof url !== "string") {
    throw new WaybackError("invalid-url", "Invalid URL");
  }

  // Availability API endpoint (CORS-enabled, no proxy needed)
  const encodedUrl = encodeURIComponent(url);
  const availabilityUrl = `https://archive.org/wayback/available?url=${encodedUrl}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20_000);

    const response = await fetch(availabilityUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "Accept": "application/json",
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new WaybackError("network", `Availability API returned status ${response.status}`);
    }

    const data = await response.json();

    // Check if there's a closest snapshot
    if (!data.archived_snapshots || !data.archived_snapshots.closest) {
      return null;
    }

    const closest = data.archived_snapshots.closest;

    // Validate and parse the snapshot data
    if (!closest.timestamp || !closest.url) {
      return null;
    }

    // Parse status code — the live API uses `status`, older captures use `statuscode`
    const rawStatus = closest.status ?? closest.statuscode;
    const statusCode =
      typeof rawStatus === "string" ? parseInt(rawStatus, 10) : rawStatus;

    if (typeof statusCode !== "number" || isNaN(statusCode)) {
      return null;
    }

    // The live API returns the full snapshot URL in `url`
    // (http://web.archive.org/web/<timestamp>/<original>); derive the original URL.
    const originalUrl = deriveOriginalUrl(closest.url, closest.timestamp);

    return new Snapshot(
      closest.timestamp,
      originalUrl,
      statusCode,
      closest.checksum,
      closest.length ? parseInt(closest.length, 10) : undefined,
    );
  } catch (error) {
    if (error instanceof WaybackError) {
      throw error;
    }
    if (error instanceof Error) {
      if (error.name === "AbortError") {
        throw new WaybackError("network", "Availability API request timed out");
      }
    }
    throw new WaybackError("network", `Network error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * List snapshots for a URL using the CDX API.
 * Uses monthly collapse and limits to 200 rows.
 * 
 * @param {string} url - The URL to query
 * @param {string} [proxyUrl] - Optional proxy URL for CDX queries
 * @returns {Promise<Snapshot[]>} Array of Snapshot objects, newest first
 */
async function listSnapshots(url, proxyUrl = null) {
  // Validate URL first
  if (!url || typeof url !== "string") {
    throw new WaybackError("invalid-url", "Invalid URL");
  }

  // Construct CDX API URL
  // CDX format: url, timestamp, original, statuscode, digest, length
  // Collapse on timestamp:6 (monthly) to reduce rows
  // Filter for statuscode:200 (successful captures)
  // Output format: json
  // The worker proxy takes the full upstream URL as ?url= (see worker/proxy.ts).
  const encodedUrl = encodeURIComponent(url);
  const upstreamCdx = `https://web.archive.org/cdx/search/cdx?url=${encodedUrl}&collapse=timestamp:6&filter=statuscode:200&fl=timestamp,original,statuscode,digest,length&limit=200&output=json`;
  const cdxUrl = proxyUrl
    ? `${proxyUrl}/?url=${encodeURIComponent(upstreamCdx)}`
    : upstreamCdx;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20_000);

    const response = await fetch(cdxUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "Accept": "application/json",
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new WaybackError("proxy-down", `CDX API returned status ${response.status}`);
    }

    const data = await response.json();

    // CDX JSON format: array of arrays, first row is header
    if (!Array.isArray(data)) {
      throw new WaybackError("proxy-down", "CDX response is not an array");
    }

    const snapshots = parseCdxRows(data);

    // Sort by timestamp descending (newest first)
    snapshots.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return snapshots;
  } catch (error) {
    if (error instanceof WaybackError) {
      throw error;
    }
    if (error instanceof Error) {
      if (error.name === "AbortError") {
        throw new WaybackError("proxy-down", "CDX request timed out");
      }
    }
    throw new WaybackError("network", `Network error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Create the MCP server with Wayback tools.
 * 
 * @param {string} [proxyUrl] - Optional proxy URL for CDX queries
 * @returns {McpServer} The configured MCP server
 */
function createWaybackServer(proxyUrl = null) {
  const server = new McpServer({
    name: "wayback",
    version: "1.0.0",
  });

  // Register wayback_closest tool
  server.tool(
    "wayback_closest",
    "Get the closest archived snapshot for a URL using the Wayback Machine Availability API. Returns the snapshot closest to the current time.",
    {
      url: z.string().describe("The URL to find the closest snapshot for"),
    },
    async ({ url }) => {
      try {
        const snapshot = await getClosestSnapshot(url);
        
        if (!snapshot) {
          return {
            role: "assistant",
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  success: false,
                  error: "no-snapshots",
                  message: "No snapshots found for this URL",
                  url,
                }, null, 2),
              },
            ],
          };
        }

        return {
          role: "assistant",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                snapshot: {
                  timestamp: snapshot.timestamp,
                  url: snapshot.originalUrl,
                  statusCode: snapshot.statusCode,
                  digest: snapshot.digest,
                  length: snapshot.length,
                },
              }, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          role: "assistant",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: false,
                error: error.kind || "unknown",
                message: error.message,
                url,
              }, null, 2),
            },
          ],
        };
      }
    },
  );

  // Register wayback_timeline tool
  server.tool(
    "wayback_timeline",
    "Get a timeline of archived snapshots for a URL using the Wayback Machine CDX API. Snapshots are grouped by month (timestamp collapsed to 6 digits) and limited to 200 results.",
    {
      url: z.string().describe("The URL to get the timeline for"),
    },
    async ({ url }) => {
      try {
        const snapshots = await listSnapshots(url, proxyUrl);

        if (snapshots.length === 0) {
          return {
            role: "assistant",
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  success: false,
                  error: "no-snapshots",
                  message: "No snapshots found for this URL",
                  url,
                }, null, 2),
              },
            ],
          };
        }

        return {
          role: "assistant",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                url,
                count: snapshots.length,
                snapshots: snapshots.map((s) => ({
                  timestamp: s.timestamp,
                  url: s.originalUrl,
                  statusCode: s.statusCode,
                  digest: s.digest,
                  length: s.length,
                })),
              }, null, 2),
            },
          ],
        };
      } catch (error) {
        return {
          role: "assistant",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: false,
                error: error.kind || "unknown",
                message: error.message,
                url,
              }, null, 2),
            },
          ],
        };
      }
    },
  );

  return server;
}

// Main entry point
async function main() {
  // Check for proxy URL from environment
  const proxyUrl = process.env.WAYBACK_PROXY_URL || null;

  const server = createWaybackServer(proxyUrl);

  // Connect to stdio
  const transport = new StdioServerTransport();
  
  server.onerror = (error) => {
    console.error("MCP Server Error:", error);
  };

  await server.connect(transport);
}

main().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
