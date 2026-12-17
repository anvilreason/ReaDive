#!/usr/bin/env node
const { main } = require("../app/headless/cli");
main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    process.stderr.write((error?.message || String(error)) + "\n");
    process.exitCode = 1;
  },
);
