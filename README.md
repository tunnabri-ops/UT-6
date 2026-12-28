# UT-6

**Everyday software, rebuilt small.** 26 micro-tools people normally open a
random website for — unit conversion, password generation, JSON/CSV
conversion, cron explaining, subnet maths, JWT decoding and more — in one
folder, fully offline, with zero dependencies.

One engine (`src/core.js`) powers all three faces, so they can never
disagree:

- a **CLI** for your terminal,
- a **web studio** that runs the tools in the page itself (nothing you type
  leaves your machine),
- an **MCP server** so an AI agent can use the same tools.

## Quick start

Requires Node.js 18 or newer. No install step, no dependencies.

```bash
git clone https://github.com/tunnabri-ops/UT-6.git
cd UT-6

node bin/ut-6.js list
node bin/ut-6.js run units '{"value":100,"from":"km","to":"mi"}'
node bin/ut-6.js run cron '{"expression":"5 9 * * 1-5"}'
node bin/ut-6.js demo
node bin/ut-6.js serve        # web studio at http://127.0.0.1:4176
npm test                      # 21 tests
```

## The tools

| Category | Tools |
| --- | --- |
| convert | `units` (length, mass, volume, area, speed, time, data, temperature), `roman`, `number-words` |
| security | `password` (crypto-random generator), `password-strength`, `sha256`, `jwt` (decode only) |
| data | `json` (format/minify/validate), `json-path`, `csv-json`, `json-csv`, `md-table` |
| text | `text-stats`, `case` (camel/snake/kebab/slug/…), `diff` (LCS line diff) |
| design | `color` (hex/rgb/hsl + WCAG contrast), `aspect` |
| time | `epoch` (seconds/millis/date, UTC + Asia/Dhaka, relative) |
| encoding | `encode`, `decode` (base64, hex, URL) |
| dev | `cron` (explain + next runs), `regex`, `uuid` |
| money | `loan` (EMI), `percent` (of/change/tip/discount) |
| network | `subnet` (CIDR network/broadcast/hosts) |

Every tool takes JSON arguments and returns JSON. `node bin/ut-6.js list`
shows them all; each tool's example arguments are in the registry in
`src/core.js` and pre-filled in the web studio.

## Web studio

```bash
node bin/ut-6.js serve          # or: npm start
```

Open http://127.0.0.1:4176 — filter the tool list, edit the JSON arguments,
press Run. The page loads the same `core.js` the CLI uses and computes
locally in your browser; the server binds `127.0.0.1` only. A small JSON API
(`GET /api/tools`, `POST /api/run`) is there for scripts.

## MCP server (for AI agents)

```bash
node bin/ut-6.js mcp
```

Stdio JSON-RPC with two tools: `list_tools` and `run_tool`. Compute-only —
it never writes files or touches the network. Example client config:

```json
{
  "mcpServers": {
    "ut-6": { "command": "node", "args": ["/path/to/UT-6/bin/ut-6.js", "mcp"] }
  }
}
```

## Honest limits

- `jwt` **decodes only** — it does not verify signatures, and says so in
  every result. Never trust a decoded token you have not verified elsewhere.
- `password-strength` is an entropy estimate with pattern warnings, not a
  breach-database check; the crack time assumes an offline attacker at
  10 billion guesses per second.
- `cron` next-runs are computed in the local timezone of the machine
  running UT-6 and shown in UTC. Five-field expressions only (no `@daily`
  aliases, no seconds field).
- `diff` is a line diff, not a word diff, and very large inputs are
  quadratic in line count.
- `epoch` shows UTC and Asia/Dhaka; other zones are not offered.
- No currency conversion (rates need a network), no QR codes, no image
  editing — small and correct beats big and vague.

## Layout

```
bin/ut-6.js        CLI (list / run / serve / mcp / demo)
src/core.js        all 26 tools + registry (Node and browser)
src/server.js      local studio server + JSON API
src/mcp.js         MCP stdio server
public/index.html  web studio
test/              node:test suites (21 tests)
examples/          sample argument sets
SKILL.md           agent skill file
```

## Licence

MIT — see [LICENSE](LICENSE).

Inspired by [HeyPuter/everything](https://github.com/HeyPuter/everything),
the idea of rebuilding everyday software small and open. UT-6 is an
independent, original implementation — no code, name, or assets were copied.
