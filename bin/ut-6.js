#!/usr/bin/env node
'use strict';
const core = require('../src/core');

const HELP = `UT-6 — everyday software, rebuilt small. 26 offline micro-tools, zero dependencies.

Usage:
  ut-6 list                     list every tool
  ut-6 run <tool> '<json>'      run a tool with JSON arguments
  ut-6 <tool> '<json>'          shorthand for run
  ut-6 serve [port]             local web studio (default http://127.0.0.1:4176)
  ut-6 mcp                      MCP stdio server for AI agents
  ut-6 demo                     run a few tools so you can see it work

Examples:
  ut-6 run units '{"value":100,"from":"km","to":"mi"}'
  ut-6 run cron '{"expression":"5 9 * * 1-5"}'
  ut-6 run password '{"length":24}'
`;

function print(value) {
  console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
}

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    console.log(HELP);
    return;
  }
  if (command === 'list') {
    for (const t of core.listTools()) console.log(`${t.id.padEnd(18)} ${t.category.padEnd(10)} ${t.description}`);
    return;
  }
  if (command === 'serve') {
    const { serve } = require('../src/server');
    const port = Number(rest[0]) || 4176;
    await serve(port);
    console.log(`UT-6 studio: http://127.0.0.1:${port}  (Ctrl+C to stop)`);
    return;
  }
  if (command === 'mcp') {
    require('../src/mcp').startMcp();
    return;
  }
  if (command === 'demo') {
    for (const [tool, args] of [
      ['units', { value: 100, from: 'km', to: 'mi' }],
      ['cron', { expression: '5 9 * * 1-5', count: 3 }],
      ['subnet', { cidr: '192.168.1.10/24' }],
      ['sha256', { text: 'abc' }],
      ['loan', { principal: 500000, annualRatePercent: 12, months: 36 }],
    ]) {
      console.log('\n$ ut-6 run ' + tool + " '" + JSON.stringify(args) + "'");
      print(core.runTool(tool, args));
    }
    return;
  }
  const toolId = command === 'run' ? rest[0] : command;
  const jsonText = command === 'run' ? rest[1] : rest[0];
  if (!toolId) throw new Error('which tool? try: ut-6 list');
  let args = {};
  if (jsonText) {
    try { args = JSON.parse(jsonText); }
    catch { throw new Error('arguments must be JSON, e.g. \'{"value":100,"from":"km","to":"mi"}\''); }
  }
  print(core.runTool(toolId, args));
}

main(process.argv.slice(2)).catch((e) => {
  console.error('Error: ' + e.message);
  process.exit(1);
});
