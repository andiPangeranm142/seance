# Wayback MCP Server

A Model Context Protocol (MCP) server that provides tools for interacting with the Wayback Machine archive.

## Installation

```bash
npm install
```

## Usage

### Standalone

```bash
npm start
```

The server runs via stdio and communicates with MCP clients (like Kiro CLI).

### With Kiro CLI

This server is configured in `.kiro/settings/mcp.json` and runs automatically when needed.

## Tools

### `wayback_closest`

Get the closest archived snapshot for a URL using the Wayback Machine Availability API.

**Parameters:**
- `url` (string): The URL to find the closest snapshot for

**Returns:** JSON with success status, snapshot data (if found), or error info.

### `wayback_timeline`

Get a timeline of archived snapshots for a URL using the Wayback Machine CDX API.

**Parameters:**
- `url` (string): The URL to get the timeline for

**Returns:** JSON with success status, snapshot count and list, or error info.

## Configuration

### Environment Variables

- `WAYBACK_PROXY_URL`: Optional proxy URL for CDX queries.

## Implementation Notes

- Uses Availability API for closest snapshot - CORS-enabled, no proxy needed.
- Uses CDX API for timeline with monthly collapse, 200 row limit.
- 20-second timeout on all network requests.
- Typed errors with `kind` field for different failure modes.

## License

MIT
