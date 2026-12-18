// On-device text recognition with Apple Vision through a small long-lived
// helper. Frames never leave this computer. Returns null when unavailable.
const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");

function helperPath() {
  if (process.platform !== "darwin") return null;
  const name = "readive-ocr";
  const candidates = [
    process.resourcesPath && path.join(process.resourcesPath, "ocr", name),
    path.join(__dirname, "..", "vendor", "ocr", `mac-${process.arch}`, name),
  ].filter(Boolean);
  return candidates.find((file) => existsSync(file)) || null;
}

class Ocr {
  constructor({ timeout = 3000 } = {}) {
    this.timeout = timeout;
    this.child = null;
    this.queue = [];
    this.buffer = "";
  }
  get available() {
    return !!helperPath();
  }
  start() {
    if (this.child) return this.child;
    const file = helperPath();
    if (!file) return null;
    const child = spawn(file, [], { stdio: ["pipe", "pipe", "ignore"] });
    this.child = child;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      this.buffer += chunk;
      let at;
      while ((at = this.buffer.indexOf("\n")) >= 0) {
        const line = this.buffer.slice(0, at);
        this.buffer = this.buffer.slice(at + 1);
        let result = null;
        try {
          result = JSON.parse(line);
        } catch {}
        // The helper says once that its models are loaded.
        if (result?.ready) {
          this.ready = true;
          continue;
        }
        const job = this.queue.shift();
        if (!job) continue;
        clearTimeout(job.timer);
        job.resolve(result && !result.error ? result : null);
      }
    });
    const fail = () => {
      if (this.child !== child) return;
      this.child = null;
      this.buffer = "";
      for (const job of this.queue.splice(0)) {
        clearTimeout(job.timer);
        job.resolve(null);
      }
    };
    child.on("exit", fail);
    child.on("error", fail);
    child.stdin.on("error", fail);
    return child;
  }
  // Start the helper early; it loads its recognition models at launch.
  warm() {
    if (this.available) this.start();
  }
  read(frame) {
    if (typeof frame !== "string") return Promise.resolve(null);
    const comma = frame.indexOf(",");
    if (comma < 0) return Promise.resolve(null);
    return this.readBytes(Buffer.from(frame.slice(comma + 1), "base64"));
  }
  readBytes(bytes) {
    const child = this.start();
    if (!child || !bytes?.length) return Promise.resolve(null);
    return new Promise((resolve) => {
      const job = { resolve };
      job.timer = setTimeout(() => {
        // A stuck read would misalign every later answer. Start over.
        const index = this.queue.indexOf(job);
        if (index >= 0) this.queue.splice(index, 1);
        resolve(null);
        this.close();
      }, this.timeout);
      this.queue.push(job);
      const header = Buffer.alloc(4);
      header.writeUInt32BE(bytes.length);
      try {
        child.stdin.write(header);
        child.stdin.write(bytes);
      } catch {
        clearTimeout(job.timer);
        resolve(null);
      }
    });
  }
  close() {
    const child = this.child;
    this.child = null;
    this.buffer = "";
    for (const job of this.queue.splice(0)) {
      clearTimeout(job.timer);
      job.resolve(null);
    }
    child?.kill();
  }
}

module.exports = { Ocr, helperPath };
