const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const OPENF1 = "https://api.openf1.org";
const cache = new Map();

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

async function proxyOpenF1(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const upstreamPath = url.pathname.replace(/^\/api\/openf1/, "");
  const upstream = `${OPENF1}${upstreamPath}${url.search}`;
  const cacheKey = upstream;
  const cached = cache.get(cacheKey);
  const ttl = cacheTtl(upstreamPath);

  if (cached && Date.now() - cached.time < ttl) {
    send(res, 200, cached.body, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    });
    return;
  }

  try {
    const headers = {
      "User-Agent": "f1-live-dashboard/1.0"
    };

    if (process.env.OPENF1_TOKEN) {
      headers.Authorization = `Bearer ${process.env.OPENF1_TOKEN}`;
    }

    if (process.env.OPENF1_API_KEY) {
      headers["x-api-key"] = process.env.OPENF1_API_KEY;
    }

    const response = await fetch(upstream, { headers });
    const body = await response.text();

    if (response.ok) {
      cache.set(cacheKey, { time: Date.now(), body });
    }
    send(res, response.status, body, {
      "Content-Type": response.headers.get("content-type") || "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    });
  } catch (error) {
    send(
      res,
      502,
      JSON.stringify({ error: "No se pudo conectar con OpenF1", detail: error.message }),
      { "Content-Type": "application/json; charset=utf-8" }
    );
  }
}

function cacheTtl(upstreamPath) {
  if (upstreamPath.includes("/car_data") || upstreamPath.includes("/location")) {
    return 2600;
  }

  if (upstreamPath.includes("/intervals") || upstreamPath.includes("/position")) {
    return 4200;
  }

  return 12000;
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.resolve(ROOT, `.${requested}`);

  if (!filePath.startsWith(ROOT)) {
    send(res, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      send(res, 404, "Not found");
      return;
    }

    send(res, 200, data, {
      "Content-Type": mime[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
  });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/openf1/")) {
    proxyOpenF1(req, res);
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`F1 Live Dashboard listo en http://localhost:${PORT}`);
});
