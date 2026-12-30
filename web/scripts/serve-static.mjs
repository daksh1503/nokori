// Minimal static file server for the Next.js export (used by Playwright).
// It sends the same security headers as vercel.json, so E2E tests fail if the
// production CSP ever breaks the app.
// Usage: node scripts/serve-static.mjs <dir> <port>
import { createReadStream, readFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, request } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const root = resolve(process.argv[2] ?? "out");
const port = Number(process.argv[3] ?? 4173);

const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const securityHeaders = Object.fromEntries(
  (vercel.headers ?? [])
    .filter((rule) => rule.source === "/(.*)")
    .flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])),
);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".gz": "application/gzip",
};

/** True when file is root itself or inside it (not a sibling like out-old/). */
function insideRoot(file) {
  return file === root || file.startsWith(root + sep);
}

async function resolveFile(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null; // malformed %-encoding
  }
  const safe = normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  const candidates = [join(root, safe), join(root, safe, "index.html"), join(root, `${safe}.html`)];
  for (const file of candidates) {
    if (!insideRoot(file)) continue;
    try {
      if ((await stat(file)).isFile()) return file;
    } catch {
      // try next candidate
    }
  }
  return null;
}

// Optional: forward /api/* to a running Go API (like vercel.json's rewrite), so
// the static app can be tried end to end on one origin.
// Usage: API_PROXY=http://localhost:8080 node scripts/serve-static.mjs out 4173
const apiProxy = process.env.API_PROXY ? new URL(process.env.API_PROXY) : null;

function proxy(req, res) {
  const upstream = request(
    {
      hostname: apiProxy.hostname,
      port: apiProxy.port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: apiProxy.host },
    },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on("error", () => {
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end('{"error":{"code":"bad_gateway","message":"API not reachable"}}');
  });
  req.pipe(upstream);
}

createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost").pathname;
  if (apiProxy && (path.startsWith("/api/") || path === "/healthz")) {
    proxy(req, res);
    return;
  }
  const file = await resolveFile(path);
  if (!file) {
    res.writeHead(404, { ...securityHeaders, "Content-Type": types[".html"] });
    createReadStream(join(root, "404.html")).pipe(res);
    return;
  }
  res.writeHead(200, {
    ...securityHeaders,
    "Content-Type": types[extname(file)] ?? "application/octet-stream",
  });
  createReadStream(file).pipe(res);
}).listen(port, () => {
  console.log(`serving ${root} on http://localhost:${port}`);
});
