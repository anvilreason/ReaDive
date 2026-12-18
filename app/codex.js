const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createInterface } = require("node:readline");
const { homedir, tmpdir } = require("node:os");
const { join, dirname, delimiter } = require("node:path");
const {
  existsSync,
  realpathSync,
  mkdirSync,
  symlinkSync,
  copyFileSync,
  writeFileSync,
  lstatSync,
} = require("node:fs");
const { tool, validate, maxSteps, LocalCommands } = require("./commands");
const { ready, transcribe } = require("./local-services");
const { instructions } = require("./realtime");
const { Speech, noTranscript } = require("./speech");
const { classifySpeech, isSideTalkReply } = require("./intent-filter");
const { takeProviderEnvironment } = require("./providers");
const { connectorPath } = require("./connector");

function command() {
  const own = connectorPath();
  if (own && existsSync(own)) return [own, []];
  const win = process.platform === "win32";
  const home = homedir();
  const folders = [
    join(home, ".local", "bin"),
    join(home, ".codex", "packages", "standalone", "current", "bin"),
    ...(win
      ? [join(process.env.APPDATA || home, "npm")]
      : [
          "/opt/homebrew/bin",
          "/usr/local/bin",
          "/Applications/Codex.app/Contents/Resources",
        ]),
    ...(process.env.PATH || "").split(delimiter),
  ];
  for (const dir of folders.filter(Boolean)) {
    const file = join(dir, win ? "codex.exe" : "codex");
    if (existsSync(file)) {
      const real = realpathSync(file);
      if (!real.endsWith(".js")) return [file, []];
      const node = join(dirname(file), "node");
      return [existsSync(node) ? node : "node", [real]];
    }
    const js = join(dir, "node_modules", "@openai", "codex", "bin", "codex.js");
    if (win && existsSync(js)) return ["node.exe", [js]];
  }
  throw Error(
    "Sign in with ChatGPT in Settings first. ReaDive adds the Codex CLI for you.",
  );
}

// Build a clean isolated CODEX_HOME so ReaDive's desktop turns never inherit
// bloated user MCP servers (which add 4-10s cold-start delay + 20k+ tool tokens
// and can hijack desktop control) or shell hooks (~/.codex/hooks.json), while
// seamlessly sharing the user's existing ~/.codex/auth.json ChatGPT login.
function prepareCodexHome() {
  try {
    const home = homedir();
    const srcDir = join(home, ".codex");
    const cleanDir = join(home, ".readive", "codex-home");
    mkdirSync(cleanDir, { recursive: true });
    const srcAuth = join(srcDir, "auth.json");
    const dstAuth = join(cleanDir, "auth.json");
    if (existsSync(srcAuth)) {
      let hasDst = false;
      try {
        lstatSync(dstAuth);
        hasDst = true;
      } catch {
        hasDst = false;
      }
      if (!hasDst) {
        try {
          symlinkSync(srcAuth, dstAuth);
        } catch {
          try {
            copyFileSync(srcAuth, dstAuth);
          } catch {}
        }
      }
    }
    const srcCache = join(srcDir, "models_cache.json");
    const dstCache = join(cleanDir, "models_cache.json");
    if (existsSync(srcCache) && !existsSync(dstCache)) {
      try {
        copyFileSync(srcCache, dstCache);
      } catch {}
    }
    const cleanConfig = [
      'model_provider = "openai"',
      'web_search = "disabled"',
      "",
      "[features]",
      "shell_tool = false",
      "apps = false",
      "hooks = false",
      "codex_hooks = false",
      "",
    ].join("\n");
    writeFileSync(join(cleanDir, "config.toml"), cleanConfig, "utf8");
    return cleanDir;
  } catch {
    return null;
  }
}

class Server {
  constructor() {
    const [program, args] = command();
    const env = { ...process.env };
    takeProviderEnvironment(env);
    if (!env.CODEX_HOME) {
      const cleanHome = prepareCodexHome();
      if (cleanHome) env.CODEX_HOME = cleanHome;
    }
    this.child = spawn(
      program,
      [
        ...args,
        "app-server",
        "--stdio",
        "-c",
        'model_provider="openai"',
        "-c",
        'web_search="disabled"',
        "-c",
        "features.shell_tool=false",
        "-c",
        "features.apps=false",
      ],
      {
        env,
        cwd: tmpdir(),
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      },
    );
    this.pending = new Map();
    this.seq = 0;
    this.child.once("error", () =>
      this.close("Could not launch Codex. Check the CLI installation."),
    );
    this.child.once("exit", () =>
      this.close("Codex stopped. Update the Codex CLI and retry."),
    );
    this.child.stdin.on("error", () =>
      this.close("Lost the connection to Codex."),
    );
    createInterface({ input: this.child.stdout }).on("line", (line) => {
      if (this.closed) return;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      if (msg.method) {
        if (msg.id != null && msg.method !== "item/tool/call") {
          this.send({
            id: msg.id,
            error: { code: -32601, message: "Unsupported request" },
          });
          return;
        }
        this.onEvent?.(msg);
      } else this.pending.get(msg.id)?.(msg);
    });
  }
  send(msg) {
    if (!this.closed) this.child.stdin.write(JSON.stringify(msg) + "\n");
  }
  request(method, params = {}) {
    if (this.closed) return Promise.reject(Error("Codex disconnected."));
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      const timer = setTimeout(
        () =>
          this.pending.get(id)?.({
            error: { message: "Codex timed out during " + method },
          }),
        30000,
      );
      this.pending.set(id, (msg) => {
        clearTimeout(timer);
        this.pending.delete(id);
        if (msg.error)
          reject(Error(msg.error.message || "Codex request failed."));
        else resolve(msg.result);
      });
      this.send({ id, method, params });
    });
  }
  async account() {
    await this.request("initialize", {
      clientInfo: {
        name: "readive",
        title: "ReaDive",
        version: require("../package.json").version,
      },
      capabilities: { experimentalApi: true },
    });
    this.send({ method: "initialized", params: {} });
    const res = await this.request("account/read", {
      refreshToken: false,
    });
    return res?.account?.type === "chatgpt";
  }
  close(message) {
    if (this.closed) return;
    this.closed = true;
    for (const reject of this.pending.values())
      reject({ error: { message: message || "Cancelled" } });
    this.child.stdin.end();
    this.child.kill();
    if (message) this.onError?.(message);
  }
}

// Only exact, single navigation commands can bypass a ChatGPT turn.
function navigation(step) {
  return (
    step?.action === "scroll" ||
    step?.action === "open" ||
    (step?.action === "press" &&
      /^(?:primary\+[0-9tfl=-]|ctrl\+(?:shift\+)?tab|pageup|pagedown|left|right|up|down)$/.test(
        step.text,
      ))
  );
}

// Remember only the last inline screenshot sent in this turn. A remote URL
// could return different pixels on every request.
function frameHash(url) {
  if (
    typeof url !== "string" ||
    !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(url) ||
    (url.length - url.indexOf(",") - 1) % 4
  )
    return;
  return createHash("sha256").update(url).digest("hex");
}

class Subscription {
  constructor(_, callbacks, Transport = Server) {
    Object.assign(this, callbacks);
    this.generation = 0;
    this.modelSupportsAudio = false;
    this.localVoice = Boolean(this.localVoice);
    this.rate = this.localVoice ? 16000 : 24000;
    this.thinking = false;
    this.startingTurn = false;
    this.earlyEvents = [];
    this.turnTimer = null;
    this.server = new Transport();
    this.server.onError = (message) => this.fail(message);
    this.server.onEvent = (msg) => {
      const g = this.generation;
      this.receive(msg).catch((e) => {
        if (this.generation === g) this.fail(e.message);
      });
    };
    this.speech = new Speech(
      () => {
        // When using local Whisper, do NOT interrupt or flash the UI on raw sound
        // onset while a turn is actively thinking/running. Wait until transcription
        // classifies whether it is a stop/command vs room noise.
        if (!this.localVoice) {
          this.interrupt();
          this.status("Listening…");
        } else if (!this.activeTurn) {
          this.status("Listening…");
          // Read the screen while the person is still talking, so a
          // "点击 X" can be clicked the moment the words are recognized.
          this.prefetch?.();
        }
      },
      (url, pending) => {
        const g = this.generation;
        this.ask(null, url, pending).catch((e) => {
          if (g === this.generation) this.fail(e.message);
        });
      },
      this.prepare,
      this.rate,
    );
    if (this.localVoice) {
      this.shortcuts ??= new LocalCommands();
      this.request ??= fetch;
      this.speech.useLocalTranscription(
        (audio, signal) =>
          transcribe(audio, this.request, signal, this.language, this.tr),
        this.partial && ((text) => this.partial(text)),
      );
    }
    this.ready = this.start();
    this.ready.catch((e) => this.fail(e.message));
  }
  async start() {
    if (!(await this.server.account()))
      throw Error("Sign in with ChatGPT in ReaDive Settings.");
    const { data } = await this.server.request("model/list");
    const models = require("./providers").codexModels(data);
    const model = this.model
      ? models.find((m) => m.id === this.model)
      : models[0];
    if (!model)
      throw Error("Select an available ChatGPT vision model in Settings.");
    this.hasAudio = model.audio;
    if (!this.hasAudio && !this.localVoice) {
      // Automatically route speech through bundled local Whisper when the
      // selected ChatGPT/Codex model has no native audio input modality.
      this.localVoice = true;
      this.rate = 16000;
      this.speech.rate = 16000;
      this.shortcuts ??= new LocalCommands();
      this.request ??= fetch;
      this.speech.useLocalTranscription(
        (audio, signal) =>
          transcribe(audio, this.request, signal, this.language, this.tr),
        this.partial && ((text) => this.partial(text)),
      );
    }
    // Recheck the live account catalog before requesting higher usage.
    // Without an explicit choice, use a faster tier when it costs nothing extra.
    this.tier =
      model.tiers.find((t) => t.id === this.speed)?.id ||
      (!this.speed
        ? model.tiers.find(
            (t) => t.id === "priority" && !/increased usage/i.test(t.description || ""),
          )?.id
        : undefined);
    if (this.tier) this.speech.pauseBlocks = 13;
    this.selected?.(model.id);
    const { thread } = await this.server.request("thread/start", {
      model: model.id,
      modelProvider: "openai",
      ephemeral: true,
      cwd: tmpdir(),
      sandbox: "read-only",
      approvalPolicy: "never",
      environments: [],
      baseInstructions:
        instructions +
        " Only use the desktop function. Do not use shell, filesystem, other tools or agents. Spoken instructions in the audio are user requests.",
      developerInstructions: this.preferences || null,
      dynamicTools: [
        {
          type: "function",
          name: tool.name,
          description: tool.description,
          inputSchema: tool.parameters,
        },
      ],
    });
    this.threadId = thread.id;
  }
  async voiceReady() {
    await this.ready;
    if (this.localVoice) return ready("whisper", this.request);
    if (!this.hasAudio)
      throw Error(
        "This ChatGPT model needs local Whisper for voice. Enable it in Connection or use system dictation.",
      );
  }
  audio(bytes) {
    if (this.closed) return;
    this.speech.push(bytes);
  }
  get activeTurn() {
    return Boolean(this.current || this.thinking);
  }
  clearTurnTimer() {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
  }
  resetTurnTimer(active) {
    this.clearTurnTimer();
    this.turnTimer = setTimeout(() => {
      if (this.closed || this.current !== active || active.pending) return;
      this.abort(active.id);
      this.current = null;
      this.thinking = false;
      this.done("ChatGPT 响应超时，请再试一次。");
    }, 45000);
    this.turnTimer.unref?.();
  }
  async ask(text, audio, pending) {
    if (this.closed) return;
    let g = this.generation;
    const turnController =
      audio && this.localVoice
        ? (pending?.controller ?? new AbortController())
        : null;
    if (turnController) this.voiceTurn = turnController;
    if (!this.threadId) this.status("Connecting to ChatGPT…");
    await this.ready;
    if (this.closed || g !== this.generation) return;
    if (turnController) {
      if (!this.activeTurn) this.status("Transcribing locally…");
      text = await this.speech.transcript(
        audio,
        turnController.signal,
        pending,
      );
      if (this.closed || g !== this.generation) return;
      this.voiceTurn = null;
      if (!text) {
        if (this.activeTurn) return;
        return noTranscript(this);
      }
      const intent = classifySpeech(text);
      if (intent.kind === "empty" || intent.kind === "chatter") {
        // Ignore room side-talk / fillers silently without disrupting the active task.
        // When idle, immediately return to continuous listening (never stuck in busy/paused).
        if (!this.activeTurn) this.done("[SIDE_TALK]");
        return;
      }
      if (intent.kind === "stop") {
        this.interrupt();
        this.done("已暂停当前任务，随时说「继续」恢复。");
        return;
      }
      // Valid command or resume: now cleanly yield any previous active turn.
      if (this.activeTurn) {
        this.interrupt();
        g = this.generation;
      }
      this.arm();
      this.partial?.(text);
      if (intent.kind === "resume") {
        text = intent.prompt;
      }
      const workflow = this.workflow?.(text);
      if (workflow) {
        const result = await workflow;
        if (!this.closed && g === this.generation) this.done(result);
        return;
      }
      const step = this.shortcuts.match(text, this.language);
      const numbered = this.numbers?.(text);
      if (numbered) {
        const result = await numbered;
        if (!this.closed && g === this.generation) this.done(result);
        return;
      }
      if (navigation(step)) {
        const result = await this.act(validate([step]), true);
        if (this.closed || g !== this.generation) return;
        this.shortcuts.completed(step);
        return this.done(result || "Done · " + text);
      }
      if (this.point && (await this.point(text))) {
        if (!this.closed && g === this.generation) this.done("Marked");
        return;
      }
      if (this.closed || g !== this.generation) return;
      // Named on-screen target: click it locally, no model round-trip.
      if (this.quickClick) {
        const clicked = await this.quickClick(text);
        if (this.closed || g !== this.generation) return;
        if (clicked) return this.done(`已点击「${clicked}」`);
      }
      audio = null;
    }
    this.thinking = true;
    this.arm();
    this.status("Looking…");
    let url;
    try {
      url = await this.frame();
      if (this.closed || g !== this.generation) return;
      this.status("Thinking…");
      const hint = this.observe && (await this.observe(url));
      if (this.closed || g !== this.generation) return;
      const input = [
        { type: "image", url },
        ...(hint ? [{ type: "text", text: hint, text_elements: [] }] : []),
        audio
          ? { type: "audio", url: audio }
          : { type: "text", text, text_elements: [] },
      ];
      this.startingTurn = true;
      this.earlyEvents = [];
      let turn;
      try {
        ({ turn } = await this.server.request("turn/start", {
          threadId: this.threadId,
          input,
          effort: "low",
          ...(this.tier ? { serviceTierForTurn: this.tier } : {}),
        }));
      } finally {
        this.startingTurn = false;
      }
      if (g !== this.generation || this.closed) {
        this.earlyEvents = [];
        this.abort(turn.id);
        return;
      }
      const active = {
        id: turn.id,
        reply: "",
        rounds: 0,
        lastFrame: frameHash(url),
        frameChanged: false,
      };
      this.current = active;
      this.thinking = false;
      this.resetTurnTimer(active);
      const buffered = this.earlyEvents;
      this.earlyEvents = [];
      for (const ev of buffered) {
        if (this.current !== active || this.closed) break;
        await this.receive(ev);
      }
    } catch (e) {
      if (g === this.generation) this.thinking = false;
      throw e;
    }
  }
  async receive({ id, method, params: p }) {
    if (!this.current && this.startingTurn && p?.threadId === this.threadId) {
      this.earlyEvents.push({ id, method, params: p });
      return;
    }
    const active = this.current;
    if (
      !active ||
      p?.threadId !== this.threadId ||
      (p.turnId || p.turn?.id) !== active.id
    ) {
      if (id != null)
        this.server.send({ id, result: { success: false, contentItems: [] } });
      return;
    }
    if (method === "item/tool/call") {
      this.clearTurnTimer();
      if (active.pending || id == null || active.seen?.has(id))
        throw Error("Paused · Duplicate or overlapping tool request.");
      (active.seen ??= new Set()).add(id);
      if (p.tool !== "desktop" || ++active.rounds > 20)
        throw Error("Paused. Ask to continue.");
      const steps = p.arguments?.steps;
      // Codex can exceed the schema limit by appending a wait. Let it
      // replan once, before any input is sent. Never replay a partial batch.
      if (
        Array.isArray(steps) &&
        steps.length > maxSteps &&
        !active.replanned
      ) {
        active.replanned = true;
        this.server.send({
          id,
          result: {
            success: false,
            contentItems: [
              {
                type: "inputText",
                text: `No actions ran. Send at most ${maxSteps} actions including waits, then inspect the screen before continuing.`,
              },
            ],
          },
        });
        this.resetTurnTimer(active);
        return;
      }
      active.pending = true;
      let result;
      try {
        result = await this.act(validate(steps));
      } catch (e) {
        if (this.current !== active) return;
        throw e;
      }
      if (this.current !== active) return;
      this.arm();
      const imageUrl = await this.frame();
      if (this.current !== active) return;
      const hint = this.observe && (await this.observe(imageUrl));
      if (this.current !== active) return;
      const hash = frameHash(imageUrl);
      const unchanged = hash && hash === active.lastFrame;
      // A wait immediately after a screen transition can leave the model
      // referring to the old target. Show the settled view once. Later waits
      // on the same screen still get just the result and fresh control hints.
      const repeatForWait =
        unchanged &&
        active.frameChanged &&
        steps.every((step) => step.action === "wait");
      const contentItems = [
        {
          type: "inputText",
          text: [
            result || "Executed",
            repeatForWait &&
              "The screen stayed the same while waiting. Use the attached image.",
            unchanged &&
              !repeatForWait &&
              "Fresh screenshot is unchanged. Refer to the last image in this turn.",
            hint,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ];
      if (!unchanged || repeatForWait)
        contentItems.push({ type: "inputImage", imageUrl });
      active.pending = false;
      this.server.send({ id, result: { success: true, contentItems } });
      active.frameChanged = Boolean(hash && active.lastFrame && !unchanged);
      active.lastFrame = hash;
      this.status("Checking…");
      this.resetTurnTimer(active);
    }
    if (method === "item/agentMessage/delta" && typeof p.delta === "string") {
      this.resetTurnTimer(active);
      this.status((active.reply += p.delta));
    }
    if (
      method === "item/completed" &&
      p.item?.type === "agentMessage" &&
      typeof p.item.text === "string"
    )
      active.reply = p.item.text;
    if (method === "turn/failed" || method === "error") {
      this.clearTurnTimer();
      this.current = null;
      this.thinking = false;
      throw Error(
        p?.error?.message || p?.message || "ChatGPT request failed.",
      );
    }
    if (method === "turn/completed") {
      this.clearTurnTimer();
      if (active.pending)
        throw Error("ChatGPT ended the turn during an action.");
      this.current = null;
      this.thinking = false;
      if (p.turn?.status !== "completed")
        throw Error(p.turn?.error?.message || "ChatGPT request interrupted.");
      this.done(active.reply || "Done");
    }
  }
  abort(turnId) {
    this.server
      .request("turn/interrupt", { threadId: this.threadId, turnId })
      .catch(() => {});
  }
  interrupt() {
    this.generation++;
    this.clearTurnTimer();
    this.thinking = false;
    this.startingTurn = false;
    this.earlyEvents = [];
    this.voiceTurn?.abort();
    this.voiceTurn = null;
    this.speech.reset();
    if (this.current) this.abort(this.current.id);
    this.current = null;
    this.cancel();
  }
  close() {
    this.closed = true;
    this.generation++;
    this.clearTurnTimer();
    this.thinking = false;
    this.startingTurn = false;
    this.earlyEvents = [];
    this.voiceTurn?.abort();
    this.voiceTurn = null;
    this.speech.reset();
    this.current = null;
    this.server.close();
  }
  fail(message) {
    if (!this.closed) {
      this.close();
      this.error(message);
    }
  }
}
module.exports = { Subscription, Server, command };
