import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream";

const port = Number(process.env.PORT || 4176);
const root = fileURLToPath(new URL("./dist/", import.meta.url));
const comparison = fileURLToPath(new URL("./verify-output/parity/", import.meta.url));
const mime = {
  ".csv": "text/csv; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webm": "video/webm",
  ".txt": "text/plain; charset=utf-8",
};

function reply(response, status) {
  response.writeHead(status);
  response.end();
}

async function serve(request, response) {
  if (!["GET", "HEAD"].includes(request.method)) return reply(response, 405);
  const { pathname } = new URL(request.url, "http://127.0.0.1");
  if (pathname === "/compare") {
    response.writeHead(302, { Location: "/compare/" });
    response.end();
    return;
  }
  const review =
    /^\/compare\/(?:index\.html|controls\.csv|summary\.json|PAGES\.md|REVIEW\.md|(?:before|source|after|mobile|local-mobile)\/[\w-]+\.webp)?$/.test(
      pathname,
    );
  const workspace = pathname === "/" || /^\/workspaces(?:\/[\w-]+)?\/?$/.test(pathname);
  if (!workspace && !review && !/^\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)+$/.test(pathname))
    return reply(response, 404);
  const file = review
    ? pathname.slice("/compare/".length) || "index.html"
    : workspace
      ? "index.html"
      : pathname.slice(1);
  const type = mime[extname(file)];
  if (!type) return reply(response, 404);
  const path = join(review ? comparison : root, file);
  const { size } = await stat(path);
  let start = 0;
  let end = size - 1;
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || "");
  if (range) {
    start = Number(range[1]);
    end = Math.min(end, Number(range[2] || end));
    if (start > end) return reply(response, 416);
    response.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
  }
  response.writeHead(range ? 206 : 200, {
    "Content-Type": type,
    "Content-Length": end - start + 1,
    "Accept-Ranges": "bytes",
    "Cache-Control": file.startsWith("assets/")
      ? "public, max-age=31536000, immutable"
      : "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  if (request.method === "HEAD") return response.end();
  pipeline(createReadStream(path, { start, end }), response, () => {});
}

await stat(join(root, "index.html"));
const server = createServer((request, response) => {
  serve(request, response).catch(() => reply(response, 404));
});
server.listen(port, "127.0.0.1", () => {
  console.log("Workspaces  http://127.0.0.1:" + server.address().port + "/workspaces");
});
