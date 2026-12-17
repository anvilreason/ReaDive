// Chinese & CJK lossless clipboard typing helper for headless CLI and MCP Server.
// Prevents IME interception and character dropping when typing Chinese into
// WeChat, Feishu, DingTalk, WPS, and browser inputs.
const { execFile } = require("node:child_process");
const { setTimeout: sleep } = require("node:timers/promises");

const NON_ASCII = /[^\x20-\x7E\r\n\t]/;

function hasNonAscii(text) {
  return typeof text === "string" && NON_ASCII.test(text);
}

function runPipe(file, args, input, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      {
        encoding: "utf8",
        timeout: 5000,
        maxBuffer: 16 * 1024 * 1024,
        signal,
      },
      (error, stdout) => {
        if (error) return reject(error);
        resolve(stdout);
      },
    );
    if (input !== undefined && child.stdin) {
      child.stdin.end(input, "utf8");
    }
  });
}

async function readClipboard(platform, exec, signal) {
  if (platform === "darwin") {
    return exec("/usr/bin/pbpaste", [], undefined, signal);
  }
  if (platform === "win32") {
    return exec(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", "Get-Clipboard -Raw"],
      undefined,
      signal,
    );
  }
  return null;
}

async function writeClipboard(platform, text, exec, signal) {
  if (platform === "darwin") {
    await exec("/usr/bin/pbcopy", [], text, signal);
    return true;
  }
  if (platform === "win32") {
    const encoded = Buffer.from(text, "utf8").toString("base64");
    await exec(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${encoded}')) | Set-Clipboard`,
      ],
      undefined,
      signal,
    );
    return true;
  }
  return false;
}

// Paste text through OS clipboard while preserving the user's previous text clipboard.
// Returns true if clipboard paste succeeded, false if caller should fall back to driver.type().
async function pasteTextSafely(
  text,
  {
    platform = process.platform,
    sendPaste,
    exec = runPipe,
    delay = sleep,
    signal,
  } = {},
) {
  if (platform !== "darwin" && platform !== "win32") return false;
  if (typeof sendPaste !== "function") return false;
  let previous = null;
  let hadPrevious = false;
  try {
    previous = await readClipboard(platform, exec, signal);
    hadPrevious = typeof previous === "string";
  } catch {
    hadPrevious = false;
  }
  try {
    const wrote = await writeClipboard(platform, text, exec, signal);
    if (!wrote) return false;
    await delay(25);
    signal?.throwIfAborted();
    await sendPaste();
    await delay(65);
    return true;
  } catch (err) {
    if (signal?.aborted) throw err;
    return false;
  } finally {
    if (hadPrevious) {
      await writeClipboard(platform, previous, exec).catch(() => {});
    }
  }
}

module.exports = { hasNonAscii, pasteTextSafely };
