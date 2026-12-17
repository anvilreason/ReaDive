// ReaDive MCP Server (Model Context Protocol, JSON-RPC 2.0 over stdio).
// Gives WorkBuddy, Claude Code, Antigravity, Codex, and Cursor safe visual
// desktop eyes & hands with Chinese lossless input and high-risk action guard.
const os = require("node:os");
const path = require("node:path");
const {
  programs,
  folders,
  normalizeShortcut,
  validate,
} = require("../commands");
const { cost, named } = require("../controls/cost");
const { listPresets, readPresetKey } = require("../cn-presets");
const { createScreen } = require("../headless/capture");
const { createRunner } = require("../headless/runner");

const SERVER_INFO = {
  name: "readive-mcp",
  version: "0.1.0",
};

const SUPPORTED_PROTOCOL = "2024-11-05";

const TOOLS = [
  {
    name: "desktop_screenshot",
    description:
      "Capture the current primary desktop screen as a JPEG image (longest side <= 1440px) along with screen bounds and cursor position. Use the 0-1000 normalized coordinate system for subsequent click/scroll/crop calls.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "desktop_crop",
    description:
      "Capture a lossless PNG crop of a specific region on the primary screen using 0-1000 normalized coordinates.",
    inputSchema: {
      type: "object",
      required: ["x", "y", "w", "h"],
      properties: {
        x: { type: "number", minimum: 0, maximum: 1000 },
        y: { type: "number", minimum: 0, maximum: 1000 },
        w: { type: "number", minimum: 1, maximum: 1000 },
        h: { type: "number", minimum: 1, maximum: 1000 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "desktop_screen_info",
    description:
      "Get primary display dimensions, current pointer coordinates, OS platform, and allowlisted Chinese/English applications.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "desktop_click",
    description:
      "Move the cursor to normalized (x, y) in [0, 1000] and perform click, double_click, or right_click. High-risk buttons (payment, transfer, delete, send, install/authorize in Chinese or English) are blocked unless confirm=true.",
    inputSchema: {
      type: "object",
      required: ["x", "y"],
      properties: {
        x: { type: "number", minimum: 0, maximum: 1000 },
        y: { type: "number", minimum: 0, maximum: 1000 },
        button: {
          type: "string",
          enum: ["click", "double_click", "right_click"],
          default: "click",
        },
        target_label: {
          type: "string",
          description:
            "Visible Chinese/English text of the target button or UI control (used by ReaDive safety guard).",
        },
        effect: {
          type: "string",
          enum: ["none", "pay", "delete", "send", "move", "run", "agree"],
          default: "none",
        },
        confirm: {
          type: "boolean",
          default: false,
          description:
            "Set true ONLY after the human user explicitly confirms a risky action.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "desktop_type",
    description:
      "Type Chinese or English text into the focused input field. Non-ASCII / Chinese text automatically uses lossless clipboard paste+restore on macOS and Windows to prevent IME garbling.",
    inputSchema: {
      type: "object",
      required: ["text"],
      properties: {
        text: { type: "string", minLength: 1, maxLength: 5000 },
        submit_enter: {
          type: "boolean",
          default: false,
          description: "Press Enter immediately after typing.",
        },
        effect: {
          type: "string",
          enum: ["none", "pay", "delete", "send", "move", "run", "agree"],
          default: "none",
        },
        confirm: {
          type: "boolean",
          default: false,
          description: "Required when effect is risky (e.g. send/run).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "desktop_press",
    description:
      "Press a keyboard shortcut or key chord (e.g. 'primary+c', 'primary+v', 'primary+a', 'enter', 'escape', 'primary+tab'). 'primary' maps to Command on macOS and Ctrl on Windows/Linux.",
    inputSchema: {
      type: "object",
      required: ["keys"],
      properties: {
        keys: { type: "string", minLength: 1, maxLength: 80 },
        effect: {
          type: "string",
          enum: ["none", "pay", "delete", "send", "move", "run", "agree"],
          default: "none",
        },
        confirm: { type: "boolean", default: false },
      },
      additionalProperties: false,
    },
  },
  {
    name: "desktop_scroll",
    description:
      "Scroll vertically at optional normalized (x, y) coordinates. Positive dy scrolls down, negative dy scrolls up.",
    inputSchema: {
      type: "object",
      required: ["dy"],
      properties: {
        dy: { type: "integer", minimum: -3000, maximum: 3000 },
        x: { type: "number", minimum: 0, maximum: 1000 },
        y: { type: "number", minimum: 0, maximum: 1000 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "desktop_open_app",
    description:
      "Launch an allowlisted Chinese/English application or folder (e.g. wechat/微信, feishu/飞书, dingtalk/钉钉, wecom/企业微信, jianying/剪映, wps, qq, workbuddy, doubao/豆包, chrome, cursor, vscode, finder, desktop, downloads).",
    inputSchema: {
      type: "object",
      required: ["app"],
      properties: {
        app: { type: "string", minLength: 1, maxLength: 80 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "desktop_list_presets",
    description:
      "List ReaDive built-in China-direct & local multimodal vision model presets (Kimi, Qwen-VL, Zhipu GLM-4V, SiliconFlow, Doubao Vision, DeepSeek, Local Ollama) and check which API keys are configured in environment variables.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "desktop_doctor",
    description:
      "Check OS platform, screen/input readiness hints, configured China-direct vision model keys, and generate ready-to-paste MCP configs for WorkBuddy, Claude Code, Antigravity, and Cursor.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
];

function parseDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(dataUrl || "");
  if (!match) throw Error("Invalid image capture payload.");
  return { mimeType: match[1], data: match[2] };
}

function defaultDriver(platform = process.platform) {
  return platform === "linux"
    ? require("../linux").linux()
    : require("../native");
}

function buildClientConfigs(binPath) {
  const resolved = path.resolve(binPath);
  const home = os.homedir();
  const workbuddyPath = path.join(home, ".workbuddy", "mcp.json");
  const antigravityPath = path.join(
    home,
    ".gemini",
    "config",
    "mcp_config.json",
  );
  const codexPath = path.join(home, ".codex", "config.toml");
  const claudeCodePath = path.join(home, ".claude.json");
  const isElectron = Boolean(process.versions && process.versions.electron);
  const entry = isElectron
    ? {
        command: process.execPath,
        args: [resolved],
        env: { ELECTRON_RUN_AS_NODE: "1" },
      }
    : {
        command: process.execPath,
        args: [resolved],
      };
  const escToml = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const codexToml = [
    "[mcp_servers.readive]",
    `command = "${escToml(entry.command)}"`,
    `args = ["${escToml(resolved)}"]`,
    ...(isElectron
      ? ["", "[mcp_servers.readive.env]", 'ELECTRON_RUN_AS_NODE = "1"']
      : []),
  ].join("\n");
  return {
    workbuddy: {
      configPath: workbuddyPath,
      json: {
        mcpServers: {
          readive: entry,
        },
      },
    },
    antigravity: {
      configPath: antigravityPath,
      json: {
        mcpServers: {
          readive: entry,
        },
      },
    },
    codex: {
      configPath: codexPath,
      toml: codexToml,
      json: {
        mcpServers: {
          readive: entry,
        },
      },
    },
    claudeCode: {
      configPath: claudeCodePath,
      command: isElectron
        ? `claude mcp add -e ELECTRON_RUN_AS_NODE=1 readive -- "${process.execPath}" "${resolved}"`
        : `claude mcp add readive -- "${process.execPath}" "${resolved}"`,
      json: {
        mcpServers: {
          readive: entry,
        },
      },
    },
    generic: {
      json: {
        mcpServers: {
          readive: entry,
        },
      },
    },
    antigravityOrCursor: {
      mcpServers: {
        readive: entry,
      },
    },
  };
}

function createMcpServer({
  platform = process.platform,
  env = process.env,
  screen: injectedScreen,
  runner: injectedRunner,
  driver: injectedDriver,
  binPath = path.resolve(__dirname, "../../bin/readive-mcp.js"),
} = {}) {
  let screen = injectedScreen || null;
  let runner = injectedRunner || null;

  function ensureScreen() {
    if (!screen) screen = createScreen({ platform, env });
    return screen;
  }

  function ensureRunner() {
    if (!runner) {
      const s = ensureScreen();
      const d = injectedDriver || defaultDriver(platform);
      runner = createRunner({
        driver: d,
        screen: s,
        platform,
        clipboardPaste: true,
      });
    }
    return runner;
  }

  function checkRisk(step, { targetLabel = "", confirm = false } = {}) {
    const labelRisk = named(targetLabel);
    const stepRisk = cost(step, {
      item: targetLabel ? { name: targetLabel } : null,
      platform,
    });
    const risk = labelRisk || stepRisk;
    if (risk && !confirm) {
      return {
        blocked: true,
        risk,
        message: `安全护栏已拦截高危操作（风险类型：${risk}${targetLabel ? `，目标控件：“${targetLabel}”` : ""}）。请先向用户确认，用户明确同意后再以 confirm: true 重新调用。`,
      };
    }
    return { blocked: false, risk: risk || "none" };
  }

  async function callTool(name, args = {}) {
    if (name === "desktop_screenshot") {
      const s = ensureScreen();
      const [bounds, cursor, frameUrl] = await Promise.all([
        s.bounds(),
        s.cursor(),
        s.frame(),
      ]);
      const { mimeType, data } = parseDataUrl(frameUrl);
      return {
        content: [
          { type: "image", data, mimeType },
          {
            type: "text",
            text: JSON.stringify(
              {
                platform,
                bounds,
                cursor,
                coordSystem: "0-1000 normalized (x: left->right, y: top->bottom)",
              },
              null,
              2,
            ),
          },
        ],
      };
    }

    if (name === "desktop_crop") {
      const { x, y, w, h } = args;
      if (
        ![x, y, w, h].every((n) => Number.isFinite(n)) ||
        x < 0 ||
        y < 0 ||
        w <= 0 ||
        h <= 0 ||
        x + w > 1000 ||
        y + h > 1000
      ) {
        throw Error("Invalid crop region (must satisfy 0 <= x,y and x+w,y+h <= 1000).");
      }
      const s = ensureScreen();
      const cropUrl = await s.crop({ x, y, w, h });
      const { mimeType, data } = parseDataUrl(cropUrl);
      return {
        content: [
          { type: "image", data, mimeType },
          {
            type: "text",
            text: JSON.stringify({ region: { x, y, w, h } }),
          },
        ],
      };
    }

    if (name === "desktop_screen_info") {
      const s = ensureScreen();
      const [bounds, cursor] = await Promise.all([s.bounds(), s.cursor()]);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                platform,
                bounds,
                cursor,
                supportedApps: Object.keys(programs),
                supportedFolders: folders,
              },
              null,
              2,
            ),
          },
        ],
      };
    }

    if (name === "desktop_click") {
      const action = args.button || "click";
      const effect = args.effect || "none";
      const step = { action, x: args.x, y: args.y, effect };
      validate([step]);
      const guard = checkRisk(step, {
        targetLabel: args.target_label || "",
        confirm: !!args.confirm,
      });
      if (guard.blocked) {
        return {
          isError: true,
          content: [{ type: "text", text: guard.message }],
        };
      }
      await ensureRunner().act([step]);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              action,
              x: step.x,
              y: step.y,
              risk: guard.risk,
            }),
          },
        ],
      };
    }

    if (name === "desktop_type") {
      const effect = args.effect || "none";
      const steps = [{ action: "type", text: args.text, effect }];
      if (args.submit_enter) {
        steps.push({ action: "press", text: "enter", effect });
      }
      validate(steps);
      for (const s of steps) {
        const guard = checkRisk(s, { confirm: !!args.confirm });
        if (guard.blocked) {
          return {
            isError: true,
            content: [{ type: "text", text: guard.message }],
          };
        }
      }
      await ensureRunner().act(steps);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              typedLength: args.text.length,
              submitEnter: !!args.submit_enter,
            }),
          },
        ],
      };
    }

    if (name === "desktop_press") {
      const effect = args.effect || "none";
      const step = {
        action: "press",
        text: normalizeShortcut(args.keys),
        effect,
      };
      validate([step]);
      const guard = checkRisk(step, { confirm: !!args.confirm });
      if (guard.blocked) {
        return {
          isError: true,
          content: [{ type: "text", text: guard.message }],
        };
      }
      await ensureRunner().act([step]);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ ok: true, pressed: step.text }),
          },
        ],
      };
    }

    if (name === "desktop_scroll") {
      const step = { action: "scroll", dy: args.dy, effect: "none" };
      if (args.x != null && args.y != null) {
        step.x = args.x;
        step.y = args.y;
      }
      validate([step]);
      await ensureRunner().act([step]);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              dy: step.dy,
              x: step.x ?? null,
              y: step.y ?? null,
            }),
          },
        ],
      };
    }

    if (name === "desktop_open_app") {
      const step = { action: "open", text: args.app, effect: "none" };
      validate([step]);
      await ensureRunner().act([step]);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ ok: true, opened: step.text }),
          },
        ],
      };
    }

    if (name === "desktop_list_presets") {
      const presets = listPresets().map((p) => ({
        ...p,
        keyConfigured: p.requiresKey ? Boolean(readPresetKey(p, env)) : true,
      }));
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ presets }, null, 2),
          },
        ],
      };
    }

    if (name === "desktop_doctor") {
      const presets = listPresets().map((p) => ({
        id: p.id,
        name: p.name,
        baseUrl: p.baseUrl,
        defaultModel: p.defaultModel,
        envKey: p.envKey,
        configured: p.requiresKey ? Boolean(readPresetKey(p, env)) : true,
      }));
      const report = {
        server: SERVER_INFO,
        platform,
        arch: process.arch,
        nodeVersion: process.version,
        permissionsHint:
          platform === "darwin"
            ? "macOS 需在 系统设置 -> 隐私与安全性 中为宿主终端/客户端开启「屏幕录制」与「辅助功能」权限。"
            : platform === "win32"
              ? "Windows 支持直接控制普通权限窗口；管理员权限窗口需以相同权限运行。"
              : "Linux 需 X11（xdotool + ffmpeg）或 Hyprland（grim）。",
        presets,
        mcpConfigs: buildClientConfigs(binPath),
      };
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(report, null, 2),
          },
        ],
      };
    }

    throw Object.assign(Error("Unknown tool: " + name), { code: -32601 });
  }

  async function handleMessage(msg) {
    if (!msg || typeof msg !== "object") {
      return {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid Request" },
      };
    }
    const { id, method, params } = msg;
    const isNotification = id === undefined;

    try {
      if (method === "initialize") {
        const clientVersion = params?.protocolVersion;
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion:
              typeof clientVersion === "string" && clientVersion
                ? clientVersion
                : SUPPORTED_PROTOCOL,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
          },
        };
      }
      if (method === "notifications/initialized" || method === "initialized") {
        return null;
      }
      if (method === "ping") {
        return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
      }
      if (method === "tools/list") {
        return {
          jsonrpc: "2.0",
          id,
          result: { tools: TOOLS },
        };
      }
      if (method === "tools/call") {
        const result = await callTool(params?.name, params?.arguments || {});
        return {
          jsonrpc: "2.0",
          id,
          result,
        };
      }
      if (isNotification) return null;
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: "Method not found: " + method },
      };
    } catch (err) {
      if (isNotification) return null;
      return {
        jsonrpc: "2.0",
        id,
        error: {
          code: err.code || -32000,
          message: err.message || "Internal error",
        },
      };
    }
  }

  function startStdio({ stdin = process.stdin, stdout = process.stdout } = {}) {
    let buffer = Buffer.alloc(0);
    let mode = null; // "lsp" (Content-Length) or "jsonl" (newline-delimited)

    const send = (payload) => {
      if (!payload) return;
      const body = JSON.stringify(payload);
      if (mode === "lsp") {
        const byteLen = Buffer.byteLength(body, "utf8");
        stdout.write(`Content-Length: ${byteLen}\r\n\r\n${body}`);
      } else {
        stdout.write(body + "\n");
      }
    };

    const dispatch = (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        send({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        });
        return;
      }
      Promise.resolve(handleMessage(msg)).then(send);
    };

    stdin.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, Buffer.from(chunk)]);
      for (;;) {
        if (!buffer.length) break;
        const preview = buffer.slice(0, 32).toString("utf8");
        if (preview.startsWith("Content-Length:")) {
          mode = "lsp";
          const headerEnd = buffer.indexOf("\r\n\r\n");
          if (headerEnd === -1) break;
          const header = buffer.slice(0, headerEnd).toString("utf8");
          const match = /Content-Length:\s*(\d+)/i.exec(header);
          if (!match) {
            buffer = buffer.slice(headerEnd + 4);
            continue;
          }
          const len = Number(match[1]);
          const total = headerEnd + 4 + len;
          if (buffer.length < total) break;
          const body = buffer.slice(headerEnd + 4, total).toString("utf8");
          buffer = buffer.slice(total);
          dispatch(body);
          continue;
        }
        const nl = buffer.indexOf("\n");
        if (nl === -1) break;
        mode = mode || "jsonl";
        const line = buffer.slice(0, nl).toString("utf8").trim();
        buffer = buffer.slice(nl + 1);
        if (line) dispatch(line);
      }
    });
  }

  return {
    TOOLS,
    SERVER_INFO,
    handleMessage,
    callTool,
    startStdio,
    buildClientConfigs: () => buildClientConfigs(binPath),
  };
}

module.exports = { createMcpServer, buildClientConfigs, TOOLS, SERVER_INFO };
