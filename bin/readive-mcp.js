#!/usr/bin/env node
const { createMcpServer } = require("../app/mcp/server");

const args = process.argv.slice(2);
const server = createMcpServer({ binPath: __filename });

if (args.includes("-h") || args.includes("--help")) {
  process.stdout.write(`ReaDive MCP Server (v${server.SERVER_INFO.version})

Usage:
  readive-mcp                Start MCP stdio server (for WorkBuddy / Claude Code / Antigravity / Cursor)
  readive-mcp --print-config Print ready-to-paste MCP configs for WorkBuddy, Claude Code, Antigravity & Cursor
  readive-mcp --doctor       Check platform, Chinese vision model presets & MCP setup
  readive-mcp --help         Show this help
`);
  process.exit(0);
}

if (args.includes("--print-config")) {
  const configs = server.buildClientConfigs();
  process.stdout.write(
    `=== WorkBuddy (${configs.workbuddy.configPath}) ===\n` +
      JSON.stringify(configs.workbuddy.json, null, 2) +
      "\n\n=== Claude Code (CLI) ===\n" +
      configs.claudeCode.command +
      "\n\n=== Antigravity / Cursor (mcp.json) ===\n" +
      JSON.stringify(configs.antigravityOrCursor, null, 2) +
      "\n",
  );
  process.exit(0);
}

if (args.includes("--doctor")) {
  server
    .callTool("desktop_doctor")
    .then((res) => {
      process.stdout.write(res.content[0].text + "\n");
    })
    .catch((err) => {
      process.stderr.write((err?.message || String(err)) + "\n");
      process.exit(1);
    });
} else {
  server.startStdio();
}
