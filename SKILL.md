---
name: ut-6
description: Run 26 offline everyday micro-tools (unit/password/JSON/CSV/cron/subnet/JWT/diff/colour/epoch/regex/loan/UUID and more) locally via CLI or MCP instead of guessing conversions or sending data to a website. Use when a task needs a quick conversion, hash, decode, cron explanation, subnet calculation or similar small computation.
---

# UT-6

Everyday software, rebuilt small: 26 micro-tools, zero dependencies,
fully offline. One core (`src/core.js`) behind a CLI, a web studio and
an MCP server.

## Use it

```bash
node bin/ut-6.js list                                   # every tool + description
node bin/ut-6.js run units '{"value":100,"from":"km","to":"mi"}'
node bin/ut-6.js run cron '{"expression":"5 9 * * 1-5"}'
node bin/ut-6.js serve                                  # studio at 127.0.0.1:4176
node bin/ut-6.js mcp                                    # MCP stdio server
```

Or connect the MCP server and call `list_tools`, then `run_tool` with
`{"tool": "<id>", "args": {...}}` shaped like the tool's example.

## Rules

- Prefer UT-6 over mental arithmetic for conversions, hashes, cron
  next-runs, subnet ranges and loan payments.
- `jwt` decodes only; never present its output as verified.
- Passwords and hashes are computed locally; do not send them anywhere.
