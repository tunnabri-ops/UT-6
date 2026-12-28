'use strict';
/* Local studio server. Binds 127.0.0.1 only; tools run in the browser
 * from the same core.js, the API below exists for scripts and tests. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const core = require('./core');

const ROOT = path.join(__dirname, '..');

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store' });
  res.end(body);
}

function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && url.pathname === '/') {
      return send(res, 200, fs.readFileSync(path.join(ROOT, 'public', 'index.html')), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && url.pathname === '/core.js') {
      return send(res, 200, fs.readFileSync(path.join(ROOT, 'src', 'core.js')), 'text/javascript; charset=utf-8');
    }
    if (req.method === 'GET' && url.pathname === '/api/tools') {
      return send(res, 200, JSON.stringify({ tools: core.listTools() }));
    }
    if (req.method === 'POST' && url.pathname === '/api/run') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          const { tool, args } = JSON.parse(body || '{}');
          send(res, 200, JSON.stringify({ tool, result: core.runTool(tool, args) }));
        } catch (e) {
          send(res, 400, JSON.stringify({ error: e.message }));
        }
      });
      return;
    }
    send(res, 404, JSON.stringify({ error: 'not found' }));
  });
}

function serve(port) {
  const server = createServer();
  return new Promise((resolve) => {
    server.listen(port || 4176, '127.0.0.1', () => resolve(server));
  });
}

module.exports = { createServer, serve };
