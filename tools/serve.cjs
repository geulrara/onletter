const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

http
  .createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    } catch {
      response.writeHead(400).end("Bad request");
      return;
    }
    if (pathname === "/") pathname = "/index.html";
    let filePath = path.resolve(root, "." + pathname.replace(/\\/g, "/"));
    const relativePath = path.relative(root, filePath).split(path.sep);
    if (relativePath.some((part) => part.startsWith(".")) || relativePath[0].toLowerCase() === "worker") {
      response.writeHead(404).end("Not found");
      return;
    }
    if (pathname.endsWith("/")) filePath = path.join(filePath, "index.html");
    else if (!path.extname(filePath) && fs.existsSync(filePath + ".html")) filePath += ".html";
    const contentType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    fs.createReadStream(filePath)
      .on("open", () => response.writeHead(200, { "Content-Type": contentType }))
      .on("error", () => {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Not found");
      })
      .pipe(response);
  })
  .listen(3000, "127.0.0.1", () => console.log("Local preview: http://127.0.0.1:3000/index.html"));
