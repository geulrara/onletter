import http from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parseEnv } from "node:util";
import { apiRequest } from "../worker/api.js";

// Standalone account preview for machines without a working Wrangler runtime.
const workerFile = name => new URL("../worker/" + name, import.meta.url);
const state = workerFile(".wrangler/account-preview/");
mkdirSync(state, { recursive: true });
const db = new DatabaseSync(new URL("accounts.sqlite", state));
db.exec(readFileSync(workerFile("schema.sql"), "utf8"));
function prepare(sql, params = []) {
  const stmt = db.prepare(sql);
  return {
    bind: (...values) => prepare(sql, values),
    first: () => stmt.get(...params) ?? null,
    all: () => ({ results: stmt.all(...params) }),
    run: () => stmt.run(...params),
  };
}
const env = {
  signupHtml: readFileSync(workerFile("../mail/sign-up.html"), "utf8"),
  welcomeHtml: readFileSync(workerFile("../mail/join.html"), "utf8"),
  ...parseEnv(readFileSync(workerFile(".dev.vars"), "utf8")),
  DB: { prepare, batch(statements) {
    db.exec("BEGIN");
    try {
      const results = statements.map(statement => statement.run());
      db.exec("COMMIT");
      return results;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } },
};
http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (!["http://127.0.0.1:3000", "http://localhost:3000"].includes(origin)) {
    res.writeHead(403).end();
    return;
  }
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  const url = new URL(req.url, "http://127.0.0.1:8787");
  if (!url.pathname.startsWith("/api/")) return res.writeHead(404).end();
  try {
    const request = new Request(url, { method: req.method, headers: req.headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : req, duplex: "half" });
    const response = await apiRequest(request, env, url.pathname.slice(4));
    const headers = Object.fromEntries(response.headers);
    // This server is HTTP-only and bound to loopback. The UI uses the same host.
    if (headers["set-cookie"]) {
      headers["set-cookie"] = headers["set-cookie"].replace("; Secure; SameSite=None; Partitioned", "; SameSite=Lax");
    }
    res.writeHead(response.status, headers).end(await response.text());
  } catch {
    res.writeHead(500).end();
  }
}).listen(8787, "127.0.0.1");
