'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve } = require('../src/server');
const mcp = require('../src/mcp');

let server;
let base;

before(async () => {
  server = await serve(0);
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());

test('studio page and core script are served', async () => {
  const page = await (await fetch(base + '/')).text();
  assert.match(page, /UT-6/);
  const coreJs = await (await fetch(base + '/core.js')).text();
  assert.match(coreJs, /window\.UT6/);
});

test('api lists tools and runs one', async () => {
  const { tools } = await (await fetch(base + '/api/tools')).json();
  assert.equal(tools.length, 26);
  const res = await fetch(base + '/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool: 'units', args: { value: 1, from: 'mi', to: 'km' } }),
  });
  const body = await res.json();
  assert.ok(Math.abs(body.result.result - 1.609344) < 1e-9);
});

test('api reports tool errors as 400', async () => {
  const res = await fetch(base + '/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool: 'units', args: { value: 1, from: 'kg', to: 'km' } }),
  });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /cannot convert/);
});

test('mcp initialize, list and call', () => {
  const init = mcp.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(init.result.serverInfo.name, 'ut-6');
  const list = mcp.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.deepEqual(list.result.tools.map((t) => t.name), ['list_tools', 'run_tool']);
  const call = mcp.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'run_tool', arguments: { tool: 'roman', args: { value: 2026 } } } });
  assert.match(call.result.content[0].text, /MMXXVI/);
  const bad = mcp.handle({ jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'run_tool', arguments: { tool: 'nope', args: {} } } });
  assert.equal(bad.result.isError, true);
});
