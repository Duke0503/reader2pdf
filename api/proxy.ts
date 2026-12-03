import type { IncomingMessage, ServerResponse } from "node:http";

const ALLOWED_HOSTS = new Set(["thuvien.hmu.edu.vn"]);
const ALLOWED_EXT_RE = /\.(jpg|jpeg|png|webp)$/i;

export function validateProxyTarget(rawTarget: string | null): { url: string } | { error: string; status: number } {
  if (!rawTarget) {
    return { error: "Missing 'target' query parameter", status: 400 };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawTarget);
  } catch {
    return { error: "Invalid target URL", status: 400 };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { error: "Unsupported protocol", status: 400 };
  }

  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    return { error: `Host not allowed: ${parsed.hostname}`, status: 403 };
  }

  if (
    parsed.pathname.includes("..") ||
    !parsed.pathname.toLowerCase().startsWith("/pages/cms/") ||
    !ALLOWED_EXT_RE.test(parsed.pathname)
  ) {
    return { error: "Path not allowed", status: 403 };
  }

  parsed.protocol = "https:";
  return { url: parsed.toString() };
}

function sendJson(res: ServerResponse, status: number, payload: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.end(JSON.stringify(payload));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Max-Age", "86400");
    res.end();
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const reqUrl = new URL(req.url || "/", "http://localhost");
  const target = reqUrl.searchParams.get("target");
  const check = validateProxyTarget(target);

  if ("error" in check) {
    sendJson(res, check.status, { error: check.error });
    return;
  }

  try {
    const upstream = await fetch(check.url, {
      method: req.method,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; BookReaderProxy/1.0)",
        Referer: "https://thuvien.hmu.edu.vn/pages/cms/FullBookReader.aspx",
      },
    });

    if (!upstream.ok) {
      sendJson(res, upstream.status, { error: `Upstream returned HTTP ${upstream.status}` });
      return;
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      sendJson(res, 502, { error: "Upstream response is not an image" });
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", contentType);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800"
    );

    if (req.method === "HEAD") {
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) {
        res.setHeader("Content-Length", contentLength);
      }
      res.end();
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Length", String(buf.byteLength));
    res.end(buf);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch upstream image";
    sendJson(res, 502, { error: message });
  }
}
