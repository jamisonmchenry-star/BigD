"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const port = Number(process.env.PORT) || 8080;
const environment = process.env.ENVIRONMENT || "local";
const routes = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/game.js": ["game.js", "text/javascript; charset=utf-8"]
};
const server = http.createServer((req, res) => {
  const method = req.method;
  if (method !== "GET" && method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }); res.end(); return;
  }
  let url;
  try { url = new URL(req.url, "http://localhost"); }
  catch { res.writeHead(400); res.end("Bad request"); return; }
  if (url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
    res.end(method === "HEAD" ? undefined : "ok"); return;
  }
  if (url.pathname === "/api/config") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(method === "HEAD" ? undefined : JSON.stringify({ environment })); return;
  }
  const route = routes[url.pathname];
  if (!route) { res.writeHead(404); res.end("Not found"); return; }
  fs.readFile(path.join(__dirname, route[0]), (error, data) => {
    if (error) { res.writeHead(500); res.end("Cannot load file"); return; }
    res.writeHead(200, { "Content-Type": route[1], "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
    res.end(method === "HEAD" ? undefined : data);
  });
});
server.listen(port, "0.0.0.0", () => console.log(`Pixel Trail listening on ${port} (${environment})`));
