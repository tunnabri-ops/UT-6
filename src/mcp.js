'use strict';
/* Minimal MCP stdio server (JSON-RPC 2.0, newline-delimited).
 * Exposes two tools: list_tools and run_tool. Read/compute only —
 * nothing here writes files or touches the network. */
const readline = require('node:readline');
const core = require('./core');

const TOOLS = [
  {
    name: 'list_tools',
    description: 'List every UT-6 micro-tool with its id, category, description and example arguments.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'run_tool',
    description: 'Run one UT-6 micro-tool by id (units, password, json, csv-json, diff, color, epoch, sha256, jwt, cron, regex, loan, subnet, uuid and more) with a JSON arguments object.',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'Tool id from list_tools' },
        args: { type: 'object', description: 'Arguments for the tool, shaped like its example' },
      },
      required: ['tool'],
    },
  },
];

function handle(message) {
  const { id, method, params } = message;
  const reply = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, text) => ({ jsonrpc: '2.0', id, error: { code, message: text } });
  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: (params && params.protocolVersion) || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'ut-6', version: '1.0.0' },
      });
    case 'notifications/initialized':
      return null;
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      const name = params && params.name;
      const args = (params && params.arguments) || {};
      try {
        let result;
        if (name === 'list_tools') result = core.listTools();
        else if (name === 'run_tool') result = core.runTool(args.tool, args.args || {});
        else return fail(-32602, 'unknown tool: ' + name);
        return reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
      } catch (e) {
        return reply({ content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true });
      }
    }
    default:
      return id === undefined ? null : fail(-32601, 'method not found: ' + method);
  }
}

function startMcp(input, output) {
  const rl = readline.createInterface({ input: input || process.stdin });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let message;
    try { message = JSON.parse(line); } catch { return; }
    const response = handle(message);
    if (response) (output || process.stdout).write(JSON.stringify(response) + '\n');
  });
  return rl;
}

module.exports = { handle, startMcp, TOOLS };
