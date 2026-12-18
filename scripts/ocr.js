// Build the on-device OCR helper (Apple Vision) used for instant clicks.
// macOS only. Output: vendor/ocr/mac-<arch>/readive-ocr
const { execFileSync } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const path = require("node:path");

if (process.platform !== "darwin") {
  console.log("Skipping OCR helper: macOS only.");
  process.exit(0);
}
const root = path.join(__dirname, "..");
const arch = process.env.READIVE_ARCH || process.arch;
const outDir = path.join(root, "vendor", "ocr", `mac-${arch}`);
mkdirSync(outDir, { recursive: true });
const target = arch === "x64" ? "x86_64-apple-macos12" : "arm64-apple-macos12";
execFileSync(
  "xcrun",
  [
    "swiftc",
    "-O",
    "-target",
    target,
    path.join(root, "native", "ocr", "main.swift"),
    "-o",
    path.join(outDir, "readive-ocr"),
  ],
  { stdio: "inherit" },
);
console.log("Built", path.join(outDir, "readive-ocr"));
