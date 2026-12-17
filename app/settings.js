// Settings, one page at a time inside the bar. Changes apply at once. If one
// can't be saved, the control goes back and the page says why.
let page = "";
const here = () =>
  tr(
    prefs.platform === "darwin"
      ? "this Mac"
      : prefs.platform === "win32"
        ? "this PC"
        : "this computer",
  );
const set = async (name, value) =>
  applyPrefs(await sky.invoke("set", name, value));
// Run something from a page and show its problem there, not over it.
const attempt = (fn) => async (value) => {
  $("settings").querySelector(".problem")?.remove();
  try {
    await fn(value);
  } catch (error) {
    const text = tr(reason(error));
    $("settings").append(h("p.problem", { role: "alert" }, text));
    throw error;
  }
};
const quietly = (fn) => (value) => attempt(fn)(value).catch(() => {});
const languageName = (id) => {
  const entry = prefs.languages.find((l) => l.id === id);
  return entry?.native || entry?.label || tr("Automatic");
};
const askNames = {
  matters: "Moving, sending, buying, deleting",
  all: "Every click and keystroke",
  clicks: "Clicks and typing",
  never: "Never asks",
};
function accessRows() {
  const { input, screen, mic } = prefs.permissions;
  const fix = (action) => () =>
    prefs.platform === "darwin" && action !== "mic"
      ? sky.invoke("openSetup", "access").catch(fail)
      : sky.invoke("permissions", action).then(watchAccess, fail);
  const rows = [];
  const add = (title, detail, state, action) => {
    const off = ["allow", "settings", "help", "restricted"].includes(state);
    rows.push({
      off,
      node: off
        ? h(
            "button.ln",
            { onclick: fix(action), disabled: state === "restricted" },
            h("span.st.no"),
            words(
              title,
              state === "restricted"
                ? tr("Turned off by whoever manages this computer")
                : detail,
            ),
            h(
              "span.r",
              null,
              h(
                "span.btn.sec.sm",
                null,
                tr(state === "help" ? "Help" : "Turn on"),
              ),
            ),
          )
        : row(title, detail, tr("On"), "ok"),
    });
  };
  if (prefs.voice) add(tr("Microphone"), tr("To hear you"), mic, "mic");
  if (prefs.platform === "win32") return rows;
  const action = prefs.platform === "linux" ? "help" : "input";
  add(
    tr("Click and type"),
    tr("Only when you ask for something"),
    input,
    action,
  );
  add(
    tr("See your screen"),
    tr("To find the right button"),
    screen,
    prefs.platform === "linux" ? "help" : "screen",
  );
  return rows;
}
// Access changes in System Settings. Notice when people come back.
async function watchAccess() {
  applyPrefs(await sky.invoke("settings"));
}
window.addEventListener("focus", () => {
  if (page === "access" || page === "main") watchAccess().catch(() => {});
});

function activeAgentSpec() {
  return prefs?.activeAgent && typeof ReaDivePresets !== "undefined"
    ? ReaDivePresets.getAgentSpec(prefs.activeAgent)
    : null;
}
function aiLine() {
  const agent = activeAgentSpec();
  if (agent) {
    const model =
      agent.models.find((m) => m.id === prefs.activeAgentModel) ||
      agent.models[0];
    return agent.name + (model ? ", " + model.name : "");
  }
  if (!prefs.configured) return tr("Not set up yet");
  const name = modelName(prefs.model);
  return tr(serviceName(prefs.provider)) + (name ? ", " + name : "");
}
function aiStatus() {
  const id = prefs.provider;
  if (id === "chatgpt") return tr("Signed in");
  if (["here", "ollama", "studio", "minicpm"].includes(id))
    return tr("On {computer}", { computer: here() });
  const saved = prefs.credentials[id];
  if (id === "custom") return prefs.customBaseUrl;
  return saved?.env
    ? tr("Key from {variable}", { variable: saved.env })
    : tr("Key saved on {computer}", { computer: here() });
}
const connect = (connection, model) =>
  sky.invoke("connect", { connection, model }).then(applyPrefs);

// Identify the destination even when a model or permission changes the rows.
const section = (name, title, detail, props) =>
  opens(title, detail, () => go(name), { ...props, "data-page": name });

const pages = {
  main() {
    const off = accessRows().some((r) => r.off);
    return [
      section("ai", "模型切换", aiLine()),
      section(
        "voice",
        "语音转文字",
        !prefs.voice
          ? "已关闭"
          : prefs.hears === "ai"
            ? tr("Heard by {service}", {
                service: tr(serviceName(prefs.provider)),
              })
            : "已开启 · 离线语音转文字",
      ),
      section("ask", "操作前询问", tr(askNames[prefs.reviewMode])),
      section(
        "access",
        "权限开关",
        off ? "有权限未开启" : "全部已打开",
        { warn: off },
      ),
      section(
        "shortcut",
        "快捷键",
        prefs.shortcutKeys.join(" ") || "点击自定义",
        { warn: !prefs.shortcutKeys.length && !prefs.shortcutFixed },
      ),
      toggles(
        "边缘吸附（悬浮呼出）",
        "空闲时缩成外置小图标，鼠标移上去立刻展开，任务中常驻",
        !!prefs.edgeDock,
        attempt((on) => set("edgeDock", on)),
      ),
    ];
  },
  ai() {
    const agent = activeAgentSpec();
    if (agent) {
      const currentModel =
        agent.models.find((m) => m.id === prefs.activeAgentModel)?.id ||
        agent.models[0]?.id ||
        "";
      return [
        section("switch", agent.name, "MCP 已连通", { value: tr("Switch") }),
        agent.models.length > 0 && h(".lab", null, tr("Model")),
        agent.models.length > 0 &&
          choices(
            tr("Model"),
            agent.models.map((m, i) => ({
              value: m.id,
              title: m.name,
              detail: m.detail,
              badge: !i && tr("Suggested"),
            })),
            currentModel,
            attempt((id) => set("activeAgentModel", id)),
          ),
      ];
    }
    const service = serviceFor(prefs.provider);
    const chat = prefs.provider === "chatgpt";
    const list = chat
      ? chatModels.map((m) => ({ ...m, connection: "chatgpt" }))
      : (service?.models || []).filter((m) => !m.live || m.id === prefs.model);
    const current = prefs.provider + " " + prefs.model;
    const key = (m) => m.connection + " " + m.id;
    if (prefs.model && !list.some((m) => key(m) === current))
      list.push({
        connection: prefs.provider,
        id: prefs.model,
        name: modelName(prefs.model),
        detail: tr("The one you chose"),
      });
    const pair = livePair(prefs.provider);
    const live = isLive(prefs.provider);
    const name = tr(serviceName(prefs.provider));
    return [
      section(
        "switch",
        name,
        prefs.configured ? aiStatus() : tr("Not set up yet"),
        { value: tr("Switch") },
      ),
      list.length > 0 && h(".lab", null, tr("Model")),
      list.length > 0 &&
        choices(
          tr("Model"),
          list.map((m, i) => ({
            value: key(m),
            title: m.name,
            detail: tr(m.detail),
            badge: !i && list.length > 1 && !live && tr("Suggested"),
          })),
          current,
          attempt((value) => {
            const at = value.indexOf(" ");
            return connect(value.slice(0, at), value.slice(at + 1));
          }),
        ),
      (chat ||
        browsable.includes(prefs.provider) ||
        ["custom", "ollama"].includes(prefs.provider)) &&
        section("models", tr("More models"), ""),
      chat &&
        row(
          tr("Speed"),
          tr("Fast uses more of your plan"),
          segments(
            tr("Speed"),
            [
              ["", tr("Normal")],
              ["priority", tr("Fast")],
            ],
            prefs.speed === "ultrafast" ? "priority" : prefs.speed,
            attempt((value) => set("speed", value)),
          ),
        ),
      pair &&
        toggles(
          tr("Live conversation"),
          live
            ? tr("Your voice and screen go to {service} while you talk", {
                service: name,
              })
            : tr("Follows along as you talk. Costs more."),
          live,
          attempt((on) => {
            const next = on ? pair.live : pair.quiet;
            return connect(next.connection, next.id);
          }),
        ),
    ];
  },
  models() {
    const list = h("div", null, tip(tr("Looking…")));
    const find = h("input.find", {
      placeholder: tr("Search models"),
      "aria-label": tr("Search models"),
    });
    sky.invoke("models").then(
      (models) => {
        find.oninput = () => {
          const query = find.value.trim().toLowerCase();
          const shown = models
            .filter((m) => m.id.toLowerCase().includes(query))
            .slice(0, 60);
          list.replaceChildren(
            shown.length
              ? choices(
                  tr("Model"),
                  shown.map((m) => ({
                    value: m.id,
                    title: modelName(m.id),
                    detail: modelName(m.id) === m.id ? "" : m.id,
                  })),
                  prefs.model,
                  attempt(async (id) => {
                    await connect(prefs.provider, id);
                    go("ai");
                  }),
                )
              : tip(tr("Nothing found. Only models that can see are listed.")),
          );
        };
        find.oninput();
      },
      (error) => list.replaceChildren(tip(tr(reason(error)), "warn")),
    );
    return [find, list];
  },
  switch() {
    return [
      opens(
        "连接 agent 的产品",
        "选择 Agent 客户端并复制或一键写入 MCP",
        () => go("switchAgents"),
      ),
      opens(
        "连接模型供应商的 API keys",
        "选择模型供应商并填写专属 API Key",
        () => go("switchApis"),
      ),
      tip("新连接验证通过前，当前 AI 会保持可用。"),
    ];
  },
  switchAgents() {
    const setup = (step) => () => {
      closeSettings();
      sky.invoke("openSetup", step).catch(fail);
    };
    return [
      opens("Codex（ChatGPT）", "复制 / 一键写入 Codex MCP", setup("mcp:codex")),
      opens("Claude（Claude Code）", "复制 / 一键写入 Claude Code MCP", setup("mcp:claude-code")),
      opens("AntiGravity（Gemini）", "复制 / 一键写入 AntiGravity MCP", setup("mcp:antigravity")),
      opens("WorkBuddy", "复制 / 一键写入 WorkBuddy MCP", setup("mcp:workbuddy")),
      opens("Kimi", "一键复制标准 MCP 配置", setup("mcp:kimi")),
      opens("DeepSeek", "一键复制标准 MCP 配置", setup("mcp:deepseek")),
      opens("通义千问", "一键复制标准 MCP 配置", setup("mcp:qwen")),
      opens("智谱清言", "一键复制标准 MCP 配置", setup("mcp:zhipu")),
      opens("豆包", "一键复制标准 MCP 配置", setup("mcp:doubao")),
      opens("小米 MiLM", "一键复制标准 MCP 配置", setup("mcp:xiaomi")),
    ];
  },
  switchApis() {
    const setup = (step) => () => {
      closeSettings();
      sky.invoke("openSetup", step).catch(fail);
    };
    return [
      opens("Codex（ChatGPT）", "填写 OpenAI API Key（sk-...）", setup("key:OpenAI")),
      opens("Claude（Claude Code）", "填写 Claude 专属 API Key", setup("preset:claude")),
      opens("AntiGravity（Gemini）", "填写 Google Gemini Key（AIza...）", setup("key:Google")),
      opens("WorkBuddy", "填写 WorkBuddy / 混元 API Key", setup("preset:workbuddy")),
      opens("Kimi", "填写月之暗面 API Key", setup("preset:kimi")),
      opens("DeepSeek", "填写 DeepSeek 官方 API Key", setup("preset:deepseek")),
      opens("通义千问", "填写阿里云百炼 API Key", setup("preset:qwen")),
      opens("智谱清言", "填写智谱 API Key（ID.Secret）", setup("preset:zhipu")),
      opens("豆包", "填写火山方舟 API Key（UUID）", setup("preset:doubao")),
      opens("小米 MiLM", "填写小米开放平台 API Key", setup("preset:xiaomi")),
    ];
  },
  voice() {
    return [
      toggles(
        tr("Voice"),
        tr(prefs.voice ? "Say it instead of typing" : "You can still type"),
        prefs.voice,
        attempt((on) => set("voice", on)),
      ),
      section("language", tr("Language"), languageName(prefs.language)),
      prefs.voice &&
        toggles(
          tr("Start listening when ReaDive opens"),
          prefs.hears === "ai" &&
            tr(
              "Your voice and screen go to {service} until you stop. This can cost money.",
              { service: tr(serviceName(prefs.provider)) },
            ),
          prefs.autoListen,
          attempt((on) => set("autoListen", on)),
        ),
      tip(
        prefs.hears === "ai"
          ? tr("{service} hears you directly while you talk.", {
              service: tr(serviceName(prefs.provider)),
            })
          : tr(
              "Speech is turned into text on {computer}. The sound is never saved or sent.",
              { computer: here() },
            ),
      ),
    ];
  },
  language() {
    const find = h("input.find", {
      placeholder: tr("Search {count} languages", {
        count: prefs.languages.length,
      }),
      "aria-label": tr("Search languages"),
    });
    const list = h("div");
    const all = [
      {
        value: "auto",
        title: tr("Automatic"),
        detail: tr("Switches as you do"),
        badge: tr("Suggested"),
      },
      ...prefs.languages.map((l) => ({
        value: l.id,
        title: l.native || l.label,
        detail:
          l.whisper === false && prefs.hears === "here"
            ? tr("Typing only")
            : l.native && l.native !== l.label
              ? l.label
              : "",
      })),
    ];
    find.oninput = () => {
      const query = find.value.trim().toLowerCase();
      const shown = all.filter(
        (l) =>
          // Some have no name on this computer. A search by code finds them.
          (query || l.title !== l.value) &&
          (l.value + " " + l.title + " " + l.detail)
            .toLowerCase()
            .includes(query),
      );
      list.replaceChildren(
        shown.length
          ? choices(
              tr("Language"),
              shown,
              prefs.language,
              attempt((id) => set("language", id)),
            )
          : tip(tr("No language with that name.")),
      );
    };
    find.oninput();
    return [find, list];
  },
  ask() {
    const never = prefs.reviewMode === "never";
    return [
      choices(
        tr("Ask before"),
        [
          {
            value: "matters",
            title: tr("Only when it matters"),
            detail: tr("Moving, sending, buying, deleting or recording."),
            badge: tr("Suggested"),
          },
          {
            value: "all",
            title: tr("Every click and keystroke"),
            detail: tr("Slower. You approve each step."),
          },
          {
            value: "never",
            title: tr("Never"),
            detail: tr("ReaDive acts without checking with you."),
          },
        ],
        prefs.reviewMode,
        attempt((mode) => set("reviewMode", mode)),
      ),
      tip(
        tr(
          never
            ? "A wrong click could send, buy or delete something. Stop still works at any time."
            : "You can always say or press Stop.",
        ),
        never && "warn",
      ),
    ];
  },
  access() {
    const note = tip(tr("The test stays on {computer}.", { computer: here() }));
    const test = btn("sec", tr("Test everything"), async () => {
      test.disabled = true;
      test.textContent = tr("Testing…");
      try {
        prefs.permissions = await sky.invoke("testAccess");
        note.textContent = tr("Tested just now. Everything works.");
        note.className = "tip ok";
      } catch (error) {
        note.textContent = tr(reason(error));
        note.className = "tip warn";
      } finally {
        test.disabled = false;
        test.textContent = tr("Test everything");
      }
    });
    return [...accessRows().map((r) => r.node), note, two(test)];
  },
  shortcut() {
    if (prefs.shortcutFixed)
      return [
        tip(
          tr(
            "Your desktop doesn’t let apps set this. Add a shortcut in its keyboard settings that opens ReaDive.",
          ),
        ),
      ];
    const box = caps(prefs.shortcutKeys);
    box.style.cursor = "pointer";
    box.title = "点击重新录入快捷键";
    box.onclick = () => recordShortcut();
    return [
      box,
      tip(
        prefs.platform === "darwin"
          ? "在任意应用中呼出或隐藏 ReaDive。推荐设为右侧「右 ⌥ Option」或「右 ⌘ Command」单键，平时闲置且不与左手快捷键冲突。"
          : tr("Opens and hides ReaDive from any app."),
      ),
      two(btn("sec", tr("Change"), () => recordShortcut())),
    ];
  },
  more() {
    return [
      section(
        "commands",
        tr("What you can say"),
        tr("Quick commands that skip your AI"),
      ),
      section(
        "instructions",
        tr("Instructions"),
        tr("How ReaDive should work with you"),
      ),
      row(
        tr("Pause when I move the mouse"),
        "",
        segments(
          tr("Pause when I move the mouse"),
          [
            ["sensitive", tr("Easily")],
            ["standard", tr("Normal")],
            ["controller", tr("Less")],
          ],
          prefs.pointerMode,
          attempt((mode) => set("pointerMode", mode)),
        ),
      ),
      toggles(
        tr("Slower mouse"),
        tr("So you can follow along"),
        prefs.slow,
        attempt((on) => set("slow", on)),
      ),
      prefs.controlNames &&
        prefs.provider !== "minicpm" &&
        toggles(
          tr("Share button names"),
          tr("Helps your AI find things. Names can include private text."),
          prefs.shareControls,
          attempt((on) => set("shareControls", on)),
        ),
      section("updates", tr("Updates"), ""),
      opens(tr("Set up again"), "", () =>
        sky.invoke("openSetup", "welcome").catch(fail),
      ),
    ];
  },
  commands() {
    const own = prefs.languages.find((l) => l.id === prefs.language)?.examples;
    return [
      h(
        ".cmds",
        null,
        ...[
          ...(own && prefs.language !== "en"
            ? own.map((text) => ["“" + text + "”", ""])
            : []),
          ["“Scroll down”", "Any page"],
          ["“Open Calculator”", "Any app"],
          ["“Press Command A”", "Any keys"],
          ["“Type Hello”", "Where you’re typing"],
          ["“Show numbers”", "Then “Click 6”"],
          ["“Point to the Search button”", ""],
          ["“Take a screenshot”", "To the clipboard"],
          ["“Record 10”", "Seconds of video"],
        ].map(([say, what]) =>
          h("div", null, h("bdi", null, say), h("span", null, tr(what))),
        ),
      ),
      tip(tr("These happen right away, without your AI.")),
    ];
  },
  instructions() {
    const area = h("textarea.area", {
      "aria-label": tr("Instructions"),
      placeholder: tr("For example: use metric units, and keep emails short."),
      maxlength: 3000,
      dir: "auto",
    });
    area.value = prefs.preferences;
    return [
      area,
      tip(
        tr("Sent to {service} with your requests. Don’t put passwords here.", {
          service: tr(serviceName(prefs.provider)),
        }),
      ),
      two(
        btn(
          "pri",
          tr("Save"),
          quietly(async () => {
            await set("preferences", area.value);
            go("more");
          }),
        ),
      ),
    ];
  },
  updates() {
    return [
      row("ReaDive " + prefs.version, prefs.updateProgress, ""),
      prefs.packaged &&
        toggles(
          tr("Check every day"),
          "",
          prefs.automaticUpdates,
          attempt((on) => set("automaticUpdates", on)),
        ),
      two(
        btn(
          "sec",
          tr("Check now"),
          quietly(() => sky.invoke("checkUpdates")),
        ),
      ),
    ];
  },
};
const titles = {
  ai: ["Your AI", "main"],
  models: ["More models", "ai"],
  switch: ["Switch AI", "ai"],
  switchAgents: ["连接 agent 的产品", "switch"],
  switchApis: ["连接模型供应商的 API keys", "switch"],
  voice: ["Voice", "main"],
  language: ["Language", "voice"],
  ask: ["Ask before", "main"],
  access: ["Access", "main"],
  shortcut: ["Shortcut", "main"],
  more: ["More", "main"],
  commands: ["What you can say", "more"],
  instructions: ["Instructions", "more"],
  updates: ["Updates", "more"],
};

const MOD_CODE_MAP = {
  MetaLeft: "LeftCommand",
  MetaRight: "RightCommand",
  ControlLeft: "LeftControl",
  ControlRight: "RightControl",
  AltLeft: "LeftOption",
  AltRight: "RightOption",
  ShiftLeft: "LeftShift",
  ShiftRight: "RightShift",
};
const SIDED_ORDER = [
  "LeftCommand",
  "RightCommand",
  "LeftControl",
  "RightControl",
  "LeftOption",
  "RightOption",
  "LeftShift",
  "RightShift",
];
const SIDED_LABELS = {
  LeftCommand: { solo: "左 ⌘ Command", short: "左 ⌘" },
  RightCommand: { solo: "右 ⌘ Command", short: "右 ⌘" },
  LeftControl: { solo: "左 ⌃ Control", short: "左 ⌃" },
  RightControl: { solo: "右 ⌃ Control", short: "右 ⌃" },
  LeftOption: { solo: "左 ⌥ Option", short: "左 ⌥" },
  RightOption: { solo: "右 ⌥ Option", short: "右 ⌥" },
  LeftShift: { solo: "左 ⇧ Shift", short: "左 ⇧" },
  RightShift: { solo: "右 ⇧ Shift", short: "右 ⇧" },
};
function formatShortcutLabels(value) {
  if (!value) return [];
  const parts = value.split("+");
  if (parts.every((p) => SIDED_LABELS[p])) {
    if (parts.length === 1) return [SIDED_LABELS[parts[0]].solo];
    return parts.map((p) => SIDED_LABELS[p].short);
  }
  const mac = prefs.platform === "darwin";
  const names = mac
    ? { Command: "⌘", Control: "⌃", Alt: "⌥", Shift: "⇧" }
    : { Control: "Ctrl" };
  return parts.map((k) => names[k] || k);
}

let recording = false;
let recState = null;
function stopRecording() {
  if (!recording) return;
  recording = false;
  recState = null;
  window.removeEventListener("keydown", onShortcutKey, true);
  window.removeEventListener("keyup", onShortcutKeyUp, true);
}
// Electron's names for the keys. The physical key counts, so the shortcut
// stays the same on every keyboard layout.
function keyOf({ code }) {
  if (code === "Space") return "Space";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^F(?:[1-9]|1\d|2[0-4])$/.test(code)) return code;
  return {
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Enter: "Enter",
    Tab: "Tab",
  }[code];
}
function setPendingShortcut(value, customNote) {
  if (!recState) return;
  recState.pending = value;
  const shown = formatShortcutLabels(value);
  recState.box.replaceChildren(...shown.map((k) => h("b", null, k)));
  recState.statusTip.className = "tip ok";
  recState.statusTip.textContent =
    customNote ||
    `已录入「${shown.join(" + ")}」，点击下方「确定」生效（也可继续按键重录）。`;
  recState.confirmBtn.disabled = false;
  refresh();
}
function showRecorderWarn(message) {
  if (!recState) return;
  recState.statusTip.className = "tip warn";
  recState.statusTip.textContent = message;
  refresh();
}
function onShortcutKey(event) {
  if (!recState) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.code === "Escape") return cancelRecording();
  if (event.repeat) return;

  const mac = prefs.platform === "darwin";
  const sidedMod = MOD_CODE_MAP[event.code];
  if (sidedMod) {
    if (recState.heldMods.size === 0) {
      recState.peakMods.clear();
      recState.hadKey = false;
    }
    recState.heldMods.add(sidedMod);
    recState.peakMods.add(sidedMod);
    if (mac) {
      const ordered = SIDED_ORDER.filter((m) => recState.peakMods.has(m));
      const value = ordered.join("+");
      const hasRight = ordered.some((m) => m.startsWith("Right"));
      const note = hasRight
        ? `已录入「${formatShortcutLabels(value).join(" + ")}」（仅响应右侧按键，与左侧完全区分），点「确定」生效。`
        : `已录入「${formatShortcutLabels(value).join(" + ")}」（仅响应左侧按键），点「确定」生效。`;
      setPendingShortcut(value, note);
    } else {
      const heldNames = [
        event.ctrlKey && "Ctrl",
        event.altKey && "Alt",
        event.shiftKey && "Shift",
      ].filter(Boolean);
      if (heldNames.length) {
        recState.box.replaceChildren(...heldNames.map((k) => h("b", null, k)));
      }
    }
    return;
  }

  recState.hadKey = true;
  const key = keyOf(event);
  if (!key) return;
  const held = [
    event.metaKey && (mac ? "Command" : "Super"),
    event.ctrlKey && "Control",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
  ].filter(Boolean);

  if (!held.length && /^F(?:[1-9]|1\d|2[0-4])$/.test(key)) {
    return setPendingShortcut(key);
  }
  if (!held.length) {
    return showRecorderWarn(
      mac
        ? "单个普通按键会与日常打字冲突。建议单按右侧「右 ⌥ Option」或「右 ⌘ Command」、F1-F12，或任意双键组合。"
        : "单个普通按键会与日常打字冲突。建议单按 F1-F12，或使用 Ctrl / Alt 搭配另一个键。",
    );
  }
  if (held.every((k) => k === "Shift") && !key.startsWith("F")) {
    return showRecorderWarn(
      "Shift 搭配普通字母会影响打字，请搭配 Control / Option / Command，或改用单按右侧修饰键。",
    );
  }
  if (
    held.includes(mac ? "Super" : "Command") ||
    (prefs.platform === "win32" && held.includes("Super"))
  ) {
    return showRecorderWarn("系统保留了该修饰键，请换一个组合或单按 F1-F12。");
  }
  setPendingShortcut([...held, key].join("+"));
}
function onShortcutKeyUp(event) {
  if (!recState) return;
  const sidedMod = MOD_CODE_MAP[event.code];
  if (!sidedMod) return;
  recState.heldMods.delete(sidedMod);
  if (
    recState.heldMods.size === 0 &&
    !recState.hadKey &&
    recState.peakMods.size > 0 &&
    prefs.platform === "darwin"
  ) {
    const ordered = SIDED_ORDER.filter((m) => recState.peakMods.has(m));
    const value = ordered.join("+");
    const hasRight = ordered.some((m) => m.startsWith("Right"));
    const note = hasRight
      ? `已录入「${formatShortcutLabels(value).join(" + ")}」（仅响应右侧按键，与左侧完全区分），点「确定」生效。`
      : `已录入「${formatShortcutLabels(value).join(" + ")}」（仅响应左侧按键），点「确定」生效。`;
    setPendingShortcut(value, note);
  }
}
async function confirmRecording() {
  if (!recState?.pending) return;
  const value = recState.pending;
  recState.confirmBtn.disabled = true;
  const result = await sky
    .invoke("shortcut", "change", value)
    .catch(() => ({ error: "unsuitable" }));
  if (!result?.error) {
    stopRecording();
    return go("shortcut");
  }
  // Keep old shortcut paused while user picks another key.
  await sky.invoke("shortcut", "record").catch(() => {});
  const owner =
    result.owner === "input"
      ? tr("switching keyboards")
      : result.owner === "system" || !result.owner
        ? ""
        : result.owner;
  recState.pending = null;
  showRecorderWarn(
    result.error === "unsuitable"
      ? "该按键组合不可用，请单按右侧修饰键、F1-F12 或其他组合键重试。"
      : owner
        ? tr("{app} already uses this one. Pick another.", { app: owner })
        : tr("Another app already uses this one. Pick another."),
  );
}
function cancelRecording() {
  stopRecording();
  sky.invoke("shortcut", "cancel");
  go("shortcut");
}
async function recordShortcut() {
  await sky.invoke("shortcut", "record");
  recording = true;
  const mac = prefs.platform === "darwin";
  const box = caps([], "rec");
  box.append("按下你想用的按键（支持单键或组合键）");
  const statusTip = tip(
    mac
      ? "推荐用法：Mac 键盘右侧的「右 Option ⌥」或「右 Command ⌘」平时很少用到，单按即可一键呼出且不影响左手快捷键；也支持单按 F1-F12 或任意双键组合。"
      : "推荐用法：可使用 Ctrl / Alt 搭配字母或空格，也支持单按 F1-F12 功能键。按完点「确定」即可生效。",
  );
  const confirmBtn = btn("pri", "确定", () => confirmRecording());
  confirmBtn.disabled = true;

  const quickPresets = mac
    ? [
        ["右 ⌥ Option（推荐）", "RightOption"],
        ["右 ⌘ Command", "RightCommand"],
        ["⌥ Space", "Alt+Space"],
      ]
    : [
        ["Ctrl + Space", "Control+Space"],
        ["Alt + Space", "Alt+Space"],
        ["F8", "F8"],
      ];
  const quickRow = h(
    ".chips",
    null,
    ...quickPresets.map(([label, value]) =>
      h(
        "button",
        {
          type: "button",
          onclick: () => {
            const hasRight = value.startsWith("Right");
            setPendingShortcut(
              value,
              hasRight
                ? `已选择「${formatShortcutLabels(value).join(" + ")}」（仅响应右侧按键，与左侧完全区分），点「确定」生效。`
                : `已选择「${formatShortcutLabels(value).join(" + ")}」，点「确定」生效。`,
            );
          },
        },
        label,
      ),
    ),
  );

  recState = {
    pending: null,
    heldMods: new Set(),
    peakMods: new Set(),
    hadKey: false,
    box,
    statusTip,
    confirmBtn,
  };
  draw1(
    "Shortcut",
    "shortcut",
    box,
    quickRow,
    statusTip,
    two(btn("sec", tr("Cancel"), cancelRecording), confirmBtn),
  );
  refresh();
  window.addEventListener("keydown", onShortcutKey, true);
  window.addEventListener("keyup", onShortcutKeyUp, true);
}

// Draw a page under its title. The main page keeps the bar on top instead.
function draw1(title, back, ...nodes) {
  const main = !title;
  panel.classList.toggle("paged", !main);
  $("settings").replaceChildren(
    ...(main
      ? []
      : [
          h(
            ".head",
            null,
            round("", tr("Back"), "back", () => go(back)),
            h(
              "span",
              { role: "heading", "aria-level": "1", tabindex: "-1" },
              tr(title),
            ),
          ),
        ]),
    ...nodes.flat().filter(Boolean),
  );
}
const positions = new Map();
function go(next) {
  if (recording) sky.invoke("shortcut", "cancel");
  stopRecording();
  const settings = $("settings");
  const from = page;
  const [title, back] = titles[next] || [];
  if (back === from) positions.set(from, settings.scrollTop);
  page = next;
  draw1(title, back, pages[next]());
  const opener = settings.querySelector(`[data-page="${from}"]`);
  settings.scrollTop = opener ? (positions.get(next) ?? 0) : 0;
  refresh();
  if (opener) return opener.focus();
  // Start at the search field or the title, so Tab reaches the controls next.
  if (next !== "main")
    settings.querySelector("input.find, [role=heading]").focus();
}
function openSettings(next = "main") {
  if (prefs?.wayland) return;
  closeSheet();
  positions.clear();
  page = "";
  $("settings").hidden = false;
  go(Object.hasOwn(pages, next) ? next : "main");
}
function closeSettings() {
  if (recording) sky.invoke("shortcut", "cancel");
  stopRecording();
  $("settings").hidden = true;
  $("settings").replaceChildren();
  panel.classList.remove("paged");
  page = "";
  refresh();
  input.focus();
}
function settingsBack() {
  const back = titles[page]?.[1];
  if (back) go(back);
  else closeSettings();
}
// Draw the open page again when something changed, but keep the place, what
// is being typed and the focused control.
function applyPrefs(next) {
  prefs = next;
  input.lang = prefs.language === "auto" ? "" : prefs.language;
  refresh();
  if (
    !page ||
    recording ||
    ["instructions", "models", "language"].includes(page)
  )
    return;
  const top = $("settings").scrollTop;
  const list = () => [...$("settings").querySelectorAll("button, input")];
  const at = list().indexOf(document.activeElement);
  const [title, back] = titles[page] || [];
  draw1(title, back, pages[page]());
  $("settings").scrollTop = top;
  list()[at]?.focus({ preventScroll: true });
}

$("gear").onclick = () =>
  $("settings").hidden ? openSettings() : closeSettings();
sky
  .invoke("settings")
  .then(async (saved) => {
    setPlatform(saved.platform);
    setUiLanguage(saved.locale);
    applyPrefs(saved);
    // A login launch stays quiet: no microphone, screen or ChatGPT process
    // until the bar is opened and the person asks.
    if (!saved.wayland && !saved.startedAtLogin && saved.onboarded) {
      if (saved.autoListen && saved.voice) await beginVoice(true);
      else if (saved.provider === "chatgpt") sky.send("warm");
    }
    settled = true;
    offer();
  })
  .catch(fail);
