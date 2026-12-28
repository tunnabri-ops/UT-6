# Changelog

## 1.0.0 — 2026-12-28

- First release: 26 offline micro-tools in one zero-dependency core
  (units, passwords, JSON/CSV, text, colour, epoch, encoding, SHA-256,
  JWT decode, cron, regex, loan, percent, UUID, subnet, aspect, roman,
  number words).
- CLI (`list`, `run`, `serve`, `mcp`, `demo`), local web studio that runs
  the same core in the browser, and an MCP stdio server
  (`list_tools`, `run_tool`).
- 21 automated tests, including known SHA-256 vectors and a registry test
  that runs every tool with its own example.
