'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const port = process.env.PORT || 8080;
const environment = process.env.ENVIRONMENT || 'local';

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/game.js': ['game.js', 'text/javascript; charset=utf-8']
};

http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ status: 'ok', environment }));
  }
  if (url.pathname === '/api/environment') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ environment }));
  }
  const file = files[url.pathname];
  if (!file || !['GET','HEAD'].includes(req.method || 'GET')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }
  const fullPath = path.join(root, file[0]);
  fs.readFile(fullPath, (error, content) => {
    if (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Unable to load page');
    }
    res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    res.end(content);
  });
}).listen(port, '0.0.0.0', () => {
  console.log(`Klondike Solitaire listening on port ${port} (${environment})`);
});
