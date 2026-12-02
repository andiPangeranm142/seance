/**
 * Séance Wayback proxy, second route: Cloudflare Pages Function.
 *
 * Same logic as worker/proxy.ts, served from *.pages.dev instead of
 * *.workers.dev. Some mobile networks fail to reach workers.dev while
 * archive.org still works, so the app tries the Worker first and this
 * function second before falling back to the Availability API.
 *
 * Keep in sync with worker/proxy.ts (allowlist, CORS, 5 MB cap, timeout).
 * Endpoint: GET /proxy?url=<encoded upstream URL>
 */

const ALLOWED_HOSTS = new Set(["web.archive.org", "archive.org"]);
const MAX_BYTES = 5 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 60_000;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

async function handleProxy(request: Request): Promise<Response> {
  const target = new URL(request.url).searchParams.get("url");
  if (!target) {
    return jsonError("Missing ?url= parameter.", 400);
  }

  let upstream: URL;
  try {
    upstream = new URL(target);
  } catch {
    return jsonError("Invalid ?url= parameter.", 400);
  }
  if (upstream.protocol !== "https:" || !ALLOWED_HOSTS.has(upstream.hostname)) {
    return jsonError("Only https://web.archive.org and https://archive.org are allowed.", 403);
  }

  let response: Response;
  try {
    response = await fetch(upstream.toString(), {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: { "User-Agent": "Seance-Kiroween/0.1 (+https://github.com/andiPangeranm142)" },
    });
  } catch {
    return jsonError("Upstream request failed or timed out.", 502);
  }

  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BYTES) {
    return jsonError("Upstream response exceeds the 5 MB cap.", 413);
  }

  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  headers.delete("content-encoding");
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  headers.set("X-Seance-Proxy", "1");
  headers.set("Cache-Control", "public, max-age=3600");

  const body = response.body;
  if (!body) {
    return new Response(null, { status: response.status, headers });
  }
  let seen = 0;
  const capped = body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        seen += chunk.byteLength;
        if (seen > MAX_BYTES) {
          controller.error(new Error("Response exceeds the 5 MB cap."));
          return;
        }
        controller.enqueue(chunk);
      },
    }),
  );

  return new Response(capped, { status: response.status, headers });
}

export function onRequestGet(context: { request: Request }): Promise<Response> {
  return handleProxy(context.request);
}

export function onRequestOptions(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
