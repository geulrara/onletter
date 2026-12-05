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
    let pathname = decodeURIComponent((request.url || "/").split("?")[0]);
    if (pathname === "/") pathname = "/index.html";
    const filePath = path.join(root, pathname);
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
