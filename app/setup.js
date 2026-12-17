// First-run setup. Every screen says one thing and offers one main button.
// Every “no” and every failure has a way back.
const $ = (id) => document.getElementById(id);
const view = $("view");
const scene = new Sky($("sky"));
$("close").append(draw("close"));

let prefs,
  step = "welcome",
  // Opened from Settings to connect another AI, then closed again.
  single = false,
  // What stopped the current screen, if something did.
  trouble = "",
  selectedPresetId = null,
  selectedMcpClient = "workbuddy",
  selectedKeyHint = null,
  asked = false,
  token = 0,
  task = 0,
  taskDone = false,
  download,
  wave;
const mac = () => prefs.platform === "darwin";
const here = () =>
  tr(
    mac()
      ? "this Mac"
      : prefs.platform === "win32"
        ? "this PC"
        : "this computer",
  );
const heights = {
  welcome: 0,
  mic: 0.16,
  voice: 0.16,
  ai: 0.34,
  agentList: 0.38,
  apiList: 0.38,
  chatgpt: 0.4,
  local: 0.4,
  key: 0.4,
  server: 0.4,
  mcp: 0.4,
  access: 0.54,
  shortcut: 0.7,
  practice: 0.78,
  home: 0.85,
  hotkey: 0.85,
  askmode: 0.85,
  voiceset: 0.85,
  prefs: 0.85,
  instruct: 0.85,
  ready: 1,
};
const path = () => [
  "welcome",
  "mic",
  "ai",
  ...(prefs.platform === "win32" ? [] : ["access"]),
  "shortcut",
  "practice",
  "ready",
];
const railStops = () => [
  { step: "welcome", label: "欢迎页" },
  { step: "mic", label: "语音与麦克风" },
  { step: "ai", label: "模型与 Agent" },
  ...(prefs?.platform === "win32" ? [] : [{ step: "access", label: "系统权限" }]),
  { step: "shortcut", label: "全局快捷键" },
  { step: "home", label: "ReaDive 控制台" },
  { step: "ready", label: "就绪起飞" },
];
const place = {
  voice: "mic",
  agentList: "ai",
  apiList: "ai",
  chatgpt: "agentList",
  local: "apiList",
  key: "apiList",
  server: "apiList",
  mcp: "agentList",
  hotkey: "home",
  askmode: "home",
  voiceset: "home",
  prefs: "home",
  instruct: "prefs",
};
const at = (name) => path().indexOf(place[place[name] || name] || place[name] || name);
const railIndex = (name) => {
  const stops = railStops();
  const root = place[place[name] || name] || place[name] || name;
  const mapped = root === "practice" ? "shortcut" : root;
  const idx = stops.findIndex((s) => s.step === mapped);
  return idx >= 0 ? idx : 0;
};

let railDragging = false;
let railTipNode = null;
function rail() {
  const el = $("rail");
  const stops = railStops();
  const last = Math.max(1, stops.length - 1);
  const railH = Math.max(220, el.clientHeight || 368);
  const now = railIndex(step) / last;
  const ticks = [];
  for (let i = 0; i <= last * 4; i++) {
    const part = i / (last * 4);
    const classes = [i % 4 ? "" : "tall", part <= now ? "done" : ""];
    ticks.push(
      h("i", {
        class: classes.join(" ").trim() || null,
        style: `top:${(1 - part) * railH}px`,
      }),
    );
  }
  const before = $("needle")?.style.top || `${railH}px`;
  const needle = h("i", { id: "needle", style: "top:" + before });
  railTipNode = h("span", { id: "railTip" });
  el.replaceChildren(...ticks, needle, railTipNode);
  needle.getBoundingClientRect();
  needle.style.top = (1 - now) * railH - 1.5 + "px";
}
function initMagicRail() {
  const el = $("rail");
  let previewStep = "";
  const calc = (clientY) => {
    const rect = el.getBoundingClientRect();
    const relY = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const ratio = rect.height ? 1 - relY / rect.height : 0;
    const stops = railStops();
    const idx = Math.max(
      0,
      Math.min(stops.length - 1, Math.round(ratio * (stops.length - 1))),
    );
    return { relY, ratio, target: stops[idx] };
  };
  const showTip = (relY, label) => {
    if (!railTipNode) return;
    railTipNode.textContent = label;
    railTipNode.style.top = relY + "px";
    railTipNode.classList.add("show");
  };
  el.addEventListener("pointermove", (e) => {
    if (!prefs) return;
    const { relY, ratio, target } = calc(e.clientY);
    showTip(relY, target.label);
    if (!railDragging) return;
    const needle = $("needle");
    if (needle) needle.style.top = relY - 1.5 + "px";
    scene.scrub(ratio);
    if (target.step !== previewStep && target.step !== step) {
      previewStep = target.step;
      go(target.step, "", { fromRail: true });
      const nextNeedle = $("needle");
      if (nextNeedle) nextNeedle.style.top = relY - 1.5 + "px";
      showTip(relY, target.label);
    }
  });
  el.addEventListener("pointerdown", (e) => {
    if (!prefs) return;
    e.preventDefault();
    railDragging = true;
    previewStep = step;
    el.classList.add("dragging");
    el.setPointerCapture?.(e.pointerId);
    const { relY, ratio, target } = calc(e.clientY);
    const needle = $("needle");
    if (needle) needle.style.top = relY - 1.5 + "px";
    scene.scrub(ratio);
    showTip(relY, target.label);
    if (target.step !== step) {
      previewStep = target.step;
      go(target.step, "", { fromRail: true });
      const nextNeedle = $("needle");
      if (nextNeedle) nextNeedle.style.top = relY - 1.5 + "px";
      showTip(relY, target.label);
    }
  });
  const endDrag = (e) => {
    if (!railDragging) return;
    railDragging = false;
    el.classList.remove("dragging");
    try {
      el.releasePointerCapture?.(e.pointerId);
    } catch {}
    const { target } = calc(e.clientY);
    if (target.step !== step) {
      go(target.step);
    } else {
      scene.climb(heights[step] ?? 0.5);
      rail();
    }
  };
  el.addEventListener("pointerup", endDrag);
  el.addEventListener("pointercancel", endDrag);
  el.addEventListener("pointerleave", () => {
    if (!railDragging && railTipNode) railTipNode.classList.remove("show");
  });
  window.addEventListener("resize", () => {
    if (prefs) rail();
  });
}
initMagicRail();
const announce = (text) => ($("live").textContent = text);
function copy(title, text, top) {
  const order = tr("Step {now} of {total}", {
    now: at(step) + 1,
    total: path().length,
  });
  announce(title + ". " + text + (single ? "" : " " + order));
  return h(
    ".copy" + (top ? ".top" : ""),
    null,
    h("h1.in.d1", { tabindex: "-1" }, title),
    h("p.sub.in.d2", { id: "sub" }, text),
  );
}
const link = (text, onclick) => h("button.link", { onclick }, text);
const primary = (text, onclick, props) =>
  btn("pri", text, onclick, { id: "next", ...props });
const foot = (...right) =>
  h(
    ".foot.in.d3",
    null,
    !["welcome", "home"].includes(step) &&
      round("back", tr("Back"), "back", goBack),
    h("span.gap"),
    ...right,
  );
// Nodes for one screen. A canvas left on the last one must stop drawing.
function show(...nodes) {
  wave?.stop();
  wave = null;
  view.replaceChildren(...nodes.filter(Boolean));
  fitLayout();
  requestAnimationFrame(fitLayout);
}
// Content panels always start below the (possibly wrapped) heading and end
// above the footer, so nothing overlaps or gets pushed out of the window.
const PANELS = ".card, .ai-grid-wrap, .home-grid, .choice-two, .pref-panel";
function fitLayout() {
  const win = $("win");
  const H = win.clientHeight || window.innerHeight;
  const heading = view.querySelector(":scope > .copy.top");
  const foot = view.querySelector(":scope > .foot");
  const footTop = foot ? foot.offsetTop - 16 : H - 86;
  for (const el of view.children) {
    if (!el.matches(PANELS)) continue;
    if (heading)
      el.style.top =
        Math.round(heading.offsetTop + heading.offsetHeight + 20) + "px";
    el.style.bottom = "auto";
    const room = Math.max(96, footTop - el.offsetTop);
    if (el.matches(".fill")) {
      el.style.height = room + "px";
      el.style.maxHeight = "";
    } else {
      el.style.height = "";
      el.style.maxHeight = room + "px";
    }
  }
}
window.addEventListener("resize", () => fitLayout());
const line = (state, title, detail, right) => {
  const copyBox = words(title, detail);
  const node = h(
    ".ln",
    null,
    h("span.st" + (state ? "." + state : "")),
    copyBox,
    h("span.r", null, right),
  );
  node.state = (next, text) => {
    node.firstChild.className = "st" + (next ? " " + next : "");
    if (text !== undefined) node.lastChild.textContent = text;
  };
  node.setText = (nextTitle, nextDetail) => {
    copyBox.replaceChildren(
      nextTitle,
      nextDetail ? h("small", null, nextDetail) : "",
    );
  };
  return node;
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let start;
const navHistory = [];
function go(next, problem = "", opts = {}) {
  if (!opts.back && !opts.fromRail && step && step !== next) {
    navHistory.push(step);
    if (navHistory.length > 20) navHistory.shift();
  }
  token++;
  trouble = problem;
  step = next;
  if (next !== "voice") asked = false;
  if (!opts.fromRail) scene.climb(heights[next] ?? 0.5);
  $("win").classList.toggle("bright", next === "ready");
  rail();
  sky.send("step", next);
  screens[next]();
  // Keyboard and screen reader start at the heading, then the main button.
  (view.querySelector("input") || view.querySelector("h1"))?.focus();
}
function after() {
  // Always step sequentially one notch upward from bottom to top — never teleport!
  const stops = railStops().map((s) => s.step);
  const currentRoot =
    step === "voice"
      ? "mic"
      : ["agentList", "apiList", "chatgpt", "local", "key", "server", "mcp"].includes(step)
        ? "ai"
        : step === "practice"
          ? "shortcut"
          : step;
  const idx = stops.indexOf(currentRoot);
  if (idx >= 0 && idx < stops.length - 1) {
    // During first-run onboarding (not yet onboarded), walk path() cleanly to ready
    if (!prefs?.onboarded) {
      const list = path();
      const next = list[at(step) + 1];
      if (next) return go(next);
    }
    return go(stops[idx + 1]);
  }
  return go("home");
}
function goBack() {
  if (place[step])
    return go(trouble && step !== "voice" ? step : place[step], "", {
      back: true,
    });
  if (navHistory.length) {
    const prev = navHistory.pop();
    if (prev && prev !== step && screens[prev]) return go(prev, "", { back: true });
  }
  if (prefs?.onboarded) return go("home", "", { back: true });
  const prevIdx = Math.max(0, at(step) - 1);
  go(path()[prevIdx] || "welcome", "", { back: true });
}
// The keys as they are printed, and as people say them.
const signs = { "⌃": "control", "⌥": "option", "⌘": "command", "⇧": "shift" };
const spelled = (keys) =>
  keys
    .map((key) => (signs[key] || key).replace(/^./, (c) => c.toUpperCase()))
    .join(" + ");
const say = (text) => "“" + text + "”";
const spokenLanguage = () => {
  const wanted = prefs.language === "auto" ? prefs.locale : prefs.language;
  const base = (id) => id.split("-")[0];
  return (
    prefs.languages.find((l) => l.id === wanted) ||
    prefs.languages.find((l) => base(l.id) === base(wanted))
  );
};
const scrollPhrase = () =>
  spokenLanguage()?.id === "en"
    ? "Scroll down"
    : spokenLanguage()?.examples?.[0] || "Scroll down";
const spoken = () => prefs.voice;

const screens = {
  home() {
    const activeAgent =
      prefs.activeAgent && typeof ReaDivePresets !== "undefined"
        ? ReaDivePresets.getAgentSpec(prefs.activeAgent)
        : null;
    const activeAgentModelName = activeAgent
      ? (
          activeAgent.models.find((m) => m.id === prefs.activeAgentModel) ||
          activeAgent.models[0]
        )?.name || ""
      : "";
    const providerLabel = activeAgent
      ? activeAgent.name + (activeAgentModelName ? " · " + activeAgentModelName : "")
      : prefs.configured
        ? tr(serviceName(prefs.provider)) +
          (prefs.model ? " · " + modelName(prefs.model) : "")
        : "未连接 AI";
    const { mic, input, screen } = prefs.permissions || {};
    const allGranted =
      (prefs.voice === false || mic === "ready") &&
      (prefs.platform === "win32" || (input === "ready" && screen === "ready"));
    const shortcutText = prefs.shortcutKeys?.length
      ? prefs.shortcutKeys.join(" + ")
      : "⌥ Space";
    const shortcutReady = !prefs.shortcutFixed;
    const voiceReady = prefs.voice !== false;
    const tile = (kicker, badgeText, badgeKind, title, detail, onclick) =>
      h(
        "button.home-tile",
        { type: "button", onclick },
        h(
          ".top-row",
          null,
          h("span.kicker", null, kicker),
          h("span.home-pill" + (badgeKind ? "." + badgeKind : ""), null, badgeText),
        ),
        h("b", null, title),
        h("small", null, detail),
      );
    const askNames = {
      matters: "仅重要操作前询问",
      all: "每一步都询问",
      never: "从不询问",
    };
    const reviewMode = prefs.reviewMode || "matters";
    show(
      copy(
        "ReaDive 控制台",
        `所有设置都在这里完成。需要时按 ${shortcutText} 开始语音操作，用完悬浮条会自动收起。`,
        true,
      ),
      h(
        ".home-grid.in.d2",
        null,
        tile(
          "当前模型",
          activeAgent || prefs.configured ? "已连接" : "待配置",
          activeAgent || prefs.configured ? "ok" : "warn",
          providerLabel,
          "切换 Agent 产品或模型 API Keys",
          () => go("ai"),
        ),
        tile(
          "全局快捷键",
          shortcutReady ? "已生效" : "系统托管",
          shortcutReady ? "ok" : "warn",
          shortcutText,
          "按一下开始录音，再按一下停止",
          () => go("hotkey"),
        ),
        tile(
          "语音转文字",
          voiceReady ? "已开启" : "已关闭",
          voiceReady ? "ok" : "warn",
          prefs.hears === "ai" ? "AI 实时语音通道" : "离线 Whisper 引擎",
          "开关语音与识别语言",
          () => go("voiceset"),
        ),
        tile(
          "操作前询问",
          reviewMode === "never" ? "已关闭" : "已开启",
          reviewMode === "never" ? "warn" : "ok",
          askNames[reviewMode] || askNames.matters,
          "移动、发送、购买、删除前确认",
          () => go("askmode"),
        ),
        tile(
          "系统权限",
          allGranted ? "全部就绪" : "需要授权",
          allGranted ? "ok" : "warn",
          allGranted ? "屏幕 · 辅助功能 · 麦克风" : "查看并开启系统权限",
          "仅在你下达指令时看屏和点按",
          () => go("access"),
        ),
        tile(
          "更多偏好",
          "可选",
          "",
          "鼠标接管 · 开机启动 · 更新",
          "自定义指令与其他偏好设置",
          () => go("prefs"),
        ),
      ),
      foot(primary("完成", () => sky.send("close"))),
    );
  },
  hotkey() {
    if (prefs.shortcutFixed) {
      show(
        copy(
          "全局快捷键",
          "你的桌面系统不允许应用设置快捷键，请在系统键盘设置里添加一个打开 ReaDive 的快捷键。",
          true,
        ),
        foot(),
      );
      return;
    }
    const mac = prefs.platform === "darwin";
    const current = prefs.shortcutKeys?.length ? prefs.shortcutKeys : [];
    const box = caps(current.length ? current : ["未设置"]);
    const status = tip(
      mac
        ? "推荐单按 Mac 键盘右侧的「右 ⌥ Option」或「右 ⌘ Command」，平时闲置且不与左手快捷键冲突；也支持 F1-F12 或任意双键组合。"
        : "推荐 Ctrl / Alt 搭配字母或空格，也支持单按 F1-F12。",
    );
    const confirm = primary("确定", null, { disabled: true });
    const record = btn("sec", "重新录入", null);
    let pending = null;
    let recordingKeys = false;
    const held = new Set();
    const peak = new Set();
    let hadKey = false;
    const MODS = {
      MetaLeft: "LeftCommand",
      MetaRight: "RightCommand",
      ControlLeft: "LeftControl",
      ControlRight: "RightControl",
      AltLeft: "LeftOption",
      AltRight: "RightOption",
      ShiftLeft: "LeftShift",
      ShiftRight: "RightShift",
    };
    const ORDER = Object.values(MODS);
    const SIDED = {
      LeftCommand: ["左 ⌘ Command", "左 ⌘"],
      RightCommand: ["右 ⌘ Command", "右 ⌘"],
      LeftControl: ["左 ⌃ Control", "左 ⌃"],
      RightControl: ["右 ⌃ Control", "右 ⌃"],
      LeftOption: ["左 ⌥ Option", "左 ⌥"],
      RightOption: ["右 ⌥ Option", "右 ⌥"],
      LeftShift: ["左 ⇧ Shift", "左 ⇧"],
      RightShift: ["右 ⇧ Shift", "右 ⇧"],
    };
    const labelsOf = (value) => {
      const parts = value.split("+");
      if (parts.every((p) => SIDED[p]))
        return parts.length === 1
          ? [SIDED[parts[0]][0]]
          : parts.map((p) => SIDED[p][1]);
      const names = mac
        ? { Command: "⌘", Control: "⌃", Alt: "⌥", Shift: "⇧" }
        : { Control: "Ctrl" };
      return parts.map((k) => names[k] || k);
    };
    const keyOf = ({ code }) => {
      if (code === "Space") return "Space";
      if (/^Key[A-Z]$/.test(code)) return code.slice(3);
      if (/^Digit\d$/.test(code)) return code.slice(5);
      if (/^F(?:[1-9]|1\d|2[0-4])$/.test(code)) return code;
      return { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Enter: "Enter", Tab: "Tab" }[code];
    };
    const setPending = (value) => {
      pending = value;
      const shown = labelsOf(value);
      box.replaceChildren(...shown.map((k) => h("b", null, k)));
      status.className = "tip ok";
      status.textContent = `已录入「${shown.join(" + ")}」，点「确定」生效${value.includes("Right") ? "（仅响应右侧按键）" : ""}。`;
      confirm.disabled = false;
    };
    const warn = (text) => {
      status.className = "tip warn";
      status.textContent = text;
    };
    const onDown = (event) => {
      if (!recordingKeys) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.code === "Escape") return stopRecord(true);
      if (event.repeat) return;
      const mod = MODS[event.code];
      if (mod) {
        if (!held.size) {
          peak.clear();
          hadKey = false;
        }
        held.add(mod);
        peak.add(mod);
        if (mac) setPending(ORDER.filter((m) => peak.has(m)).join("+"));
        return;
      }
      hadKey = true;
      const key = keyOf(event);
      if (!key) return;
      const mods = [
        event.metaKey && (mac ? "Command" : "Super"),
        event.ctrlKey && "Control",
        event.altKey && "Alt",
        event.shiftKey && "Shift",
      ].filter(Boolean);
      if (!mods.length && /^F\d+$/.test(key)) return setPending(key);
      if (!mods.length)
        return warn("单个普通按键会和打字冲突，请单按右侧修饰键、F1-F12，或用双键组合。");
      if (mods.every((k) => k === "Shift"))
        return warn("Shift 搭配字母会影响打字，请换 Control / Option / Command 组合。");
      if (mods.includes("Super"))
        return warn("系统保留了该修饰键，请换一个组合。");
      setPending([...mods, key].join("+"));
    };
    const onUp = (event) => {
      if (!recordingKeys) return;
      const mod = MODS[event.code];
      if (!mod) return;
      held.delete(mod);
      if (!held.size && !hadKey && peak.size && mac)
        setPending(ORDER.filter((m) => peak.has(m)).join("+"));
    };
    const stopRecord = (cancelled) => {
      if (!recordingKeys) return;
      recordingKeys = false;
      window.removeEventListener("keydown", onDown, true);
      window.removeEventListener("keyup", onUp, true);
      box.classList.remove("rec");
      if (cancelled) {
        sky.invoke("shortcut", "cancel").catch(() => {});
        go("hotkey", "", { back: true });
      }
    };
    const startRecord = async () => {
      await sky.invoke("shortcut", "record").catch(() => {});
      recordingKeys = true;
      pending = null;
      confirm.disabled = true;
      box.classList.add("rec");
      box.replaceChildren("请按下新的快捷键…");
      window.addEventListener("keydown", onDown, true);
      window.addEventListener("keyup", onUp, true);
    };
    record.onclick = startRecord;
    box.onclick = startRecord;
    box.style.cursor = "pointer";
    confirm.onclick = async () => {
      if (!pending) return;
      confirm.disabled = true;
      const result = await sky
        .invoke("shortcut", "change", pending)
        .catch(() => ({ error: "unsuitable" }));
      if (!result?.error) {
        stopRecord(false);
        prefs = await sky.invoke("settings").catch(() => prefs);
        go("hotkey", "", { back: true });
        return;
      }
      await sky.invoke("shortcut", "record").catch(() => {});
      pending = null;
      warn(
        result.error === "unsuitable"
          ? "这个组合不可用，请单按右侧修饰键、F1-F12 或换个组合。"
          : "已有其他应用占用了这个快捷键，请换一个。",
      );
    };
    const quick = h(
      ".chips",
      null,
      ...(mac
        ? [["右 ⌥ Option（推荐）", "RightOption"], ["右 ⌘ Command", "RightCommand"], ["⌥ Space", "Alt+Space"]]
        : [["Ctrl + Space", "Control+Space"], ["Alt + Space", "Alt+Space"], ["F8", "F8"]]
      ).map(([text, value]) =>
        h(
          "button",
          {
            type: "button",
            onclick: async () => {
              if (!recordingKeys) await startRecord();
              setPending(value);
            },
          },
          text,
        ),
      ),
    );
    const mine = token;
    const cleanup = new MutationObserver(() => {
      if (mine !== token) {
        if (recordingKeys) {
          recordingKeys = false;
          window.removeEventListener("keydown", onDown, true);
          window.removeEventListener("keyup", onUp, true);
          sky.invoke("shortcut", "cancel").catch(() => {});
        }
        cleanup.disconnect();
      }
    });
    cleanup.observe(view, { childList: true });
    show(
      copy(
        "全局快捷键",
        current.length === 1
          ? `按下 ${current[0]} 开始录音，再按一次停止。`
          : current.length
            ? `同时按下 ${current.join(" + ")} 开始录音，再按一次停止。`
            : "设置一个快捷键，随时开始语音操作。",
        true,
      ),
      h(".card.pref-card.in.d2", null, box, quick, status),
      foot(record, confirm),
    );
  },
  askmode() {
    const note = tip("", "");
    const paint = (mode) => {
      note.className = "tip" + (mode === "never" ? " warn" : "");
      note.textContent =
        mode === "never"
          ? "误点可能会发送、购买或删除内容。你仍可随时按 Esc、快捷键或移动鼠标停止。"
          : "你随时可以按 Esc、快捷键或移动鼠标停止。";
    };
    paint(prefs.reviewMode);
    show(
      copy("操作前询问", "选择 ReaDive 在执行操作前，什么时候需要你确认。", true),
      h(
        ".card.pref-card.in.d2",
        null,
        choices(
          "操作前询问",
          [
            { value: "matters", title: "仅重要操作", detail: "移动、发送、购买、删除或录屏前询问", badge: "推荐" },
            { value: "all", title: "每一次点按和输入", detail: "更慢，每一步都需要你批准" },
            { value: "never", title: "从不询问", detail: "ReaDive 直接执行，不再确认" },
          ],
          prefs.reviewMode,
          async (mode) => {
            prefs = await sky.invoke("set", "reviewMode", mode);
            paint(mode);
          },
        ),
        note,
      ),
      foot(primary("完成", () => go("home", "", { back: true }))),
    );
  },
  voiceset() {
    const langs = prefs.languages || [];
    const select = h(
      "select.find.lang-select",
      { "aria-label": "识别语言" },
      h("option", { value: "auto" }, "自动识别"),
      ...langs.map((l) =>
        h("option", { value: l.id }, l.native || l.label || l.id),
      ),
    );
    select.value = prefs.language || "auto";
    select.onchange = async () => {
      prefs = await sky.invoke("set", "language", select.value).catch(() => prefs);
    };
    show(
      copy(
        "语音转文字",
        prefs.hears === "ai"
          ? "当前模型会直接听你说话。"
          : "语音在这台电脑上离线转成文字，声音不会被保存或上传。",
        true,
      ),
      h(
        ".card.pref-card.in.d2",
        null,
        toggles(
          "语音",
          prefs.voice ? "用说话代替打字" : "已关闭，仍可打字",
          prefs.voice,
          async (on) => {
            prefs = await sky.invoke("set", "voice", on);
          },
        ),
        row("识别语言", "说话时使用的语言", select),
      ),
      foot(
        link("麦克风权限与试音", () => go("mic")),
        primary("完成", () => go("home", "", { back: true })),
      ),
    );
  },
  prefs() {
    const updateRow = opens("检查更新", "当前版本", null, {
      value: "ReaDive " + (prefs.version || ""),
    });
    updateRow.onclick = async () => {
      const value = updateRow.querySelector(".r");
      value.firstChild.textContent = "正在检查…";
      try {
        await sky.invoke("checkUpdates");
        value.firstChild.textContent = "已检查";
      } catch {
        value.firstChild.textContent = "稍后再试";
      }
    };
    const pointer = h(
      ".pref-stack",
      null,
      words("移动鼠标时暂停", "鼠标滑动超过阈值即接管"),
      segments(
        "移动鼠标时暂停",
        [
          ["sensitive", "灵敏"],
          ["standard", "标准"],
          ["controller", "宽松"],
        ],
        prefs.pointerMode,
        async (mode) => {
          prefs = await sky.invoke("set", "pointerMode", mode);
        },
      ),
    );
    show(
      copy("更多偏好", "鼠标接管、开机启动、自动更新与自定义指令。", true),
      h(
        ".pref-panel.in.d2",
        null,
        h(
          ".pref-col",
          null,
          pointer,
          toggles("慢速鼠标", "放慢操作，方便看清", prefs.slow, async (on) => {
            prefs = await sky.invoke("set", "slow", on);
          }),
          prefs.controlNames &&
            toggles(
              "共享按钮名称",
              "帮助模型找到按钮",
              prefs.shareControls,
              async (on) => {
                prefs = await sky.invoke("set", "shareControls", on);
              },
            ),
        ),
        h(
          ".pref-col",
          null,
          prefs.startAtLoginAvailable &&
            toggles("开机时启动", "登录后在后台待命", prefs.startAtLogin, async (on) => {
              prefs = await sky.invoke("startAtLogin", on);
            }),
          prefs.packaged &&
            toggles("自动检查更新", "每天检查一次", prefs.automaticUpdates, async (on) => {
              prefs = await sky.invoke("set", "automaticUpdates", on);
            }),
          prefs.packaged && updateRow,
          opens("自定义指令", prefs.preferences ? "已设置" : "未设置", () => go("instruct")),
          opens("重新运行引导", "", () => go("welcome")),
        ),
      ),
      foot(primary("完成", () => go("home", "", { back: true }))),
    );
  },
  instruct() {
    const area = h("textarea.area", {
      "aria-label": "自定义指令",
      placeholder: "例如：回复尽量简短；表格优先用中文。",
      maxlength: 3000,
      dir: "auto",
    });
    area.value = prefs.preferences || "";
    const save = primary("保存", async () => {
      save.disabled = true;
      try {
        prefs = await sky.invoke("set", "preferences", area.value);
        go("prefs", "", { back: true });
      } finally {
        save.disabled = false;
      }
    });
    show(
      copy("自定义指令", "告诉 ReaDive 你希望它怎么配合你。会随请求发送给模型，不要填写密码。", true),
      h(".card.fill.pref-card.instruct-card.in.d2", null, area),
      foot(save),
    );
  },
  welcome() {
    const text = h("span");
    const mark = h("i.st");
    const canvas = h("canvas");
    const stop = h("i.rnd.stop", { "aria-hidden": "true" }, draw("stop"));
    const bar = h(
      ".sample.surface",
      { "aria-hidden": "true" },
      h("img", { src: "../assets/icon.svg", alt: "" }),
      text,
      canvas,
      mark,
      stop,
    );
    show(
      h(".stage.in", null, bar),
      copy(
        tr("Your computer, by voice"),
        tr(
          "Say what you want, or type it. ReaDive sees your screen and does the clicking.",
        ),
      ),
      foot(primary(tr("Set up ReaDive"), after)),
    );
    demo(text, canvas, mark, stop);
  },
  mic() {
    if (prefs.platform === "linux" && !prefs.packagedVoice) {
      show(
        h(".stage.in", null, h(".micbig.no", null, draw("mic"))),
        copy(
          tr("Voice needs one more step"),
          tr(
            "The built-in voice isn’t in the Linux app yet. You can add it with a short guide, or type for now.",
          ),
        ),
        foot(
          link(tr("Open the guide"), () => sky.invoke("getKey", "voiceGuide")),
          primary(tr("Type for now"), withoutVoice),
        ),
      );
      return;
    }
    const off =
      trouble === "mic" ||
      (mac() && ["settings", "restricted"].includes(prefs.permissions.mic));
    const act = off ? micSettings : askMicrophone;
    const button = h(
      "button.micbig" + (off ? ".no" : ""),
      { "aria-label": tr("Turn on microphone"), onclick: act },
      draw("mic"),
    );
    show(
      h(".stage.in", null, button),
      off
        ? copy(
            tr("The microphone is off"),
            tr(
              mac()
                ? "Wrong button? Easy to fix. macOS only asks once, so the switch is now in System Settings. ReaDive takes you straight to it."
                : "Windows keeps the switch in Settings. ReaDive takes you straight to it.",
            ),
          )
        : copy(
            tr("Let ReaDive hear you"),
            tr(
              mac()
                ? "Press the button, then choose Allow when your Mac asks. Your speech turns into text right on this Mac."
                : "Press the button and start talking. Your speech turns into text right on this computer.",
            ),
          ),
      foot(
        link(tr(off ? "Type instead" : "Continue without voice"), withoutVoice),
        primary(
          tr(off ? "Open Microphone Settings" : "Turn on microphone"),
          act,
        ),
      ),
    );
    if (off) watchMicrophone();
  },
  voice() {
    const roll = h(
      "div",
      null,
      ...examples.map(([title, text, picture]) => {
        const drawing = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "svg",
        );
        drawing.setAttribute("viewBox", "0 0 118 72");
        drawing.setAttribute("aria-hidden", "true");
        drawing.innerHTML = picture;
        return h(
          ".say",
          null,
          drawing,
          h("div", null, h("b", null, tr(title)), h("p", null, tr(text))),
        );
      }),
    );
    roll.id = "roll";
    show(
      h(
        ".stage.paper.in",
        null,
        h("h2", null, "使用示例（连好 AI 后可以这样说）"),
        h(".roll", null, roll),
      ),
      copy(
        `现在测试麦克风：请说“${scrollPhrase()}”`,
        "正在离线收音识别中，说完稍等半秒会自动通过测试；也可以直接点右下角跳过。",
      ),
      foot(link(tr("Skip"), after)),
    );
    const mine = token;
    sky.invoke("setup", "listen").catch((error) => voiceTrouble(error, mine));
    setTimeout(() => {
      if (mine === token && !$("next"))
        $("sub").textContent = tr(
          "Nothing yet. Check that the right microphone is selected, or skip this.",
        );
    }, 8000);
  },
  ai() {
    show(
      copy(
        "选择连接方式",
        "请选择通过 MCP 接入你的 Agent 产品，或直接配置模型供应商的 API keys。",
        true,
      ),
      h(
        ".choice-two.in.d2",
        null,
        h(
          "button.choice-card",
          { type: "button", onclick: () => go("agentList") },
          h("span.choice-badge.agent", null, "MCP 接入"),
          h("strong", null, "连接 agent 的产品"),
          h(
            "p",
            null,
            "将 ReaDive 接入 Codex、Claude Code、AntiGravity、WorkBuddy、Kimi、DeepSeek 等客户端，直接消耗你自己的 Agent 额度。",
          ),
          h("span.choice-cta", null, "选择 Agent 产品 →"),
        ),
        h(
          "button.choice-card",
          { type: "button", onclick: () => go("apiList") },
          h("span.choice-badge.api", null, "密钥直连"),
          h("strong", null, "连接模型供应商的 API keys"),
          h(
            "p",
            null,
            "选择模型供应商并填写对应的官方 API Key（带专属格式校验防混用），直接按你自己的 Token 额度调用。",
          ),
          h("span.choice-cta", null, "选择模型供应商 →"),
        ),
      ),
      foot(
        prefs.configured || prefs.activeAgent
          ? primary("返回控制台", () => go("home"))
          : link(tr("Decide later"), after),
      ),
    );
  },
  agentList() {
    const openMcp = (client) => {
      selectedMcpClient = client;
      go("mcp");
    };
    const agentItems = [
      { title: "Codex（ChatGPT）", badge: "写入/复制", abbr: "CX", color: "linear-gradient(135deg,#2563eb,#4f46e5)", desc: "一键写入或复制", action: () => openMcp("codex") },
      { title: "Claude（Claude Code）", badge: "写入/复制", abbr: "CC", color: "linear-gradient(135deg,#d97757,#b45309)", desc: "一键写入或复制", action: () => openMcp("claude-code") },
      { title: "AntiGravity（Gemini）", badge: "写入/复制", abbr: "AG", color: "linear-gradient(135deg,#7c3aed,#2563eb)", desc: "一键写入或复制", action: () => openMcp("antigravity") },
      { title: "WorkBuddy", badge: "写入/复制", abbr: "WB", color: "linear-gradient(135deg,#0ea5e9,#0d9488)", desc: "一键写入或复制", action: () => openMcp("workbuddy") },
      { title: "Kimi", badge: "复制 MCP", abbr: "KM", color: "linear-gradient(135deg,#0f172a,#334155)", desc: "复制 MCP 配置", action: () => openMcp("kimi") },
      { title: "DeepSeek", badge: "复制 MCP", abbr: "DS", color: "linear-gradient(135deg,#1d4ed8,#3b82f6)", desc: "复制 MCP 配置", action: () => openMcp("deepseek") },
      { title: "通义千问", badge: "复制 MCP", abbr: "QW", color: "linear-gradient(135deg,#4f46e5,#7c3aed)", desc: "复制 MCP 配置", action: () => openMcp("qwen") },
      { title: "智谱清言", badge: "复制 MCP", abbr: "ZP", color: "linear-gradient(135deg,#1e40af,#0284c7)", desc: "复制 MCP 配置", action: () => openMcp("zhipu") },
      { title: "豆包", badge: "复制 MCP", abbr: "DB", color: "linear-gradient(135deg,#0891b2,#2563eb)", desc: "复制 MCP 配置", action: () => openMcp("doubao") },
      { title: "小米 MiLM", badge: "复制 MCP", abbr: "MI", color: "linear-gradient(135deg,#ea580c,#f97316)", desc: "复制 MCP 配置", action: () => openMcp("xiaomi") },
    ];
    const tile = (item) =>
      h(
        "button.ai-tile",
        { type: "button", onclick: item.action },
        h(
          ".ai-tile-head",
          null,
          h("span.ai-dot", { style: "background:" + item.color }, item.abbr),
          h("em.ai-tag.mcp", null, item.badge),
        ),
        h("strong", { title: item.title }, item.title),
        h("small", null, item.desc),
      );
    show(
      copy(
        "连接 agent 的产品",
        "选择一个 Agent 产品进入 MCP 配置页（支持一键复制，原生客户端支持一键真实写入）。",
        true,
      ),
      h(".ai-grid-wrap.in.d2", null, h(".ai-grid", null, ...agentItems.map(tile))),
      foot(),
    );
  },
  apiList() {
    const openPreset = (id) => {
      selectedPresetId = id;
      go("server");
    };
    const openKey = (serviceNameHint) => {
      selectedKeyHint = serviceNameHint || null;
      go("key");
    };
    const providerItems = [
      { title: "Codex（ChatGPT）", badge: "API", abbr: "CX", color: "linear-gradient(135deg,#2563eb,#4f46e5)", desc: "sk- 开头的密钥", action: () => openKey("OpenAI") },
      { title: "Claude（Claude Code）", badge: "API", abbr: "CL", color: "linear-gradient(135deg,#d97757,#9a3412)", desc: "Claude 专属密钥", action: () => openPreset("claude") },
      { title: "AntiGravity（Gemini）", badge: "API", abbr: "GM", color: "linear-gradient(135deg,#0284c7,#2563eb)", desc: "AIza 开头的密钥", action: () => openKey("Google") },
      { title: "WorkBuddy", badge: "API", abbr: "WB", color: "linear-gradient(135deg,#0ea5e9,#0d9488)", desc: "腾讯混元密钥", action: () => openPreset("workbuddy") },
      { title: "Kimi", badge: "API", abbr: "KM", color: "linear-gradient(135deg,#0f172a,#334155)", desc: "月之暗面密钥", action: () => openPreset("kimi") },
      { title: "DeepSeek", badge: "API", abbr: "DS", color: "linear-gradient(135deg,#1d4ed8,#3b82f6)", desc: "DeepSeek 官方密钥", action: () => openPreset("deepseek") },
      { title: "通义千问", badge: "API", abbr: "QW", color: "linear-gradient(135deg,#4f46e5,#7c3aed)", desc: "阿里云百炼密钥", action: () => openPreset("qwen") },
      { title: "智谱清言", badge: "API", abbr: "ZP", color: "linear-gradient(135deg,#1e40af,#0284c7)", desc: "智谱开放平台密钥", action: () => openPreset("zhipu") },
      { title: "豆包", badge: "API", abbr: "DB", color: "linear-gradient(135deg,#0891b2,#2563eb)", desc: "火山方舟密钥", action: () => openPreset("doubao") },
      { title: "小米 MiLM", badge: "API", abbr: "MI", color: "linear-gradient(135deg,#ea580c,#f97316)", desc: "小米开放平台密钥", action: () => openPreset("xiaomi") },
    ];
    const tile = (item) =>
      h(
        "button.ai-tile",
        { type: "button", onclick: item.action },
        h(
          ".ai-tile-head",
          null,
          h("span.ai-dot", { style: "background:" + item.color }, item.abbr),
          h("em.ai-tag.cn", null, item.badge),
        ),
        h("strong", { title: item.title }, item.title),
        h("small", null, item.desc),
      );
    show(
      copy(
        "连接模型供应商的 API keys",
        "选择模型供应商后填写对应专属 API Key（自动识别校验，防止混用其他厂商密钥）。",
        true,
      ),
      h(".ai-grid-wrap.in.d2", null, h(".ai-grid", null, ...providerItems.map(tile))),
      foot(),
    );
  },
  async mcp() {
    const mine = token;
    const meta = {
      codex: {
        label: "Codex（ChatGPT）",
        action: "install-codex",
        title: "接入 Codex（ChatGPT）MCP",
        sub: "支持一键真实写入 ~/.codex/config.toml 或一键复制 TOML，也可点左下角直接登录 ChatGPT 账号。",
      },
      "claude-code": {
        label: "Claude（Claude Code）",
        action: "install-claude-code",
        title: "接入 Claude（Claude Code）MCP",
        sub: "支持一键真实写入 ~/.claude.json 或一键复制 JSON / 终端命令，消耗你的 Claude 套餐额度。",
      },
      antigravity: {
        label: "AntiGravity（Gemini）",
        action: "install-antigravity",
        title: "接入 AntiGravity（Gemini）MCP",
        sub: "支持一键真实写入 ~/.gemini/config/mcp_config.json 或一键复制 JSON，消耗你的 AntiGravity 额度。",
      },
      workbuddy: {
        label: "WorkBuddy",
        action: "install-workbuddy",
        title: "接入 WorkBuddy MCP",
        sub: "支持一键真实写入 ~/.workbuddy/mcp.json 或一键复制 JSON，消耗你的 WorkBuddy 额度。",
      },
      kimi: {
        label: "Kimi",
        action: null,
        title: "接入 Kimi（MCP 配置）",
        sub: "一键复制下方标准 MCP JSON，粘贴到你的 Kimi / Agent 客户端 MCP 设置中即可连通，消耗你的 Kimi 额度。",
      },
      deepseek: {
        label: "DeepSeek",
        action: null,
        title: "接入 DeepSeek（MCP 配置）",
        sub: "一键复制下方标准 MCP JSON，粘贴到你的 DeepSeek / Agent 客户端 MCP 设置中即可连通。",
      },
      qwen: {
        label: "通义千问",
        action: null,
        title: "接入通义千问（MCP 配置）",
        sub: "一键复制下方标准 MCP JSON，粘贴到你的通义千问 / Agent 客户端 MCP 设置中即可连通。",
      },
      zhipu: {
        label: "智谱清言",
        action: null,
        title: "接入智谱清言（MCP 配置）",
        sub: "一键复制下方标准 MCP JSON，粘贴到你的智谱清言 / Agent 客户端 MCP 设置中即可连通。",
      },
      doubao: {
        label: "豆包",
        action: null,
        title: "接入豆包（MCP 配置）",
        sub: "一键复制下方标准 MCP JSON，粘贴到你的豆包 / Agent 客户端 MCP 设置中即可连通。",
      },
      xiaomi: {
        label: "小米 MiLM",
        action: null,
        title: "接入小米 MiLM（MCP 配置）",
        sub: "一键复制下方标准 MCP JSON，粘贴到你的小米 MiLM / Agent 客户端 MCP 设置中即可连通。",
      },
    };
    const currentKey = Object.hasOwn(meta, selectedMcpClient)
      ? selectedMcpClient
      : "antigravity";
    const infoMeta = meta[currentKey];
    const statusLine = line("go", "正在读取本机 MCP 配置…", "");
    const codeBox = h("pre.mcp-code", null, "Loading…");
    const copyBtn = btn("sec", "一键复制 MCP 配置", null);
    const mainBtn = primary(infoMeta.action ? "一键写入" : "完成", null);
    show(
      copy(infoMeta.title, infoMeta.sub, true),
      h(".card.fill.mcp-card.in.d2", null, statusLine, codeBox),
      foot(
        currentKey === "codex"
          ? link("登录 ChatGPT 账号", () => go("chatgpt"))
          : null,
        copyBtn,
        mainBtn,
      ),
    );
    try {
      const info = await sky.invoke("mcpSetup", "info");
      if (mine !== token) return;
      const targetPath =
        currentKey === "workbuddy"
          ? info.workbuddyPath
          : currentKey === "claude-code"
            ? info.claudeCodePath
            : currentKey === "codex"
              ? info.codexPath
              : currentKey === "antigravity"
                ? info.antigravityPath
                : "任意支持标准 MCP 的客户端配置";
      const installed =
        currentKey === "workbuddy"
          ? info.workbuddyInstalled
          : currentKey === "claude-code"
            ? info.claudeCodeInstalled
            : currentKey === "codex"
              ? info.codexInstalled
              : currentKey === "antigravity"
                ? info.antigravityInstalled
                : false;
      const copyPayload =
        currentKey === "codex"
          ? info.configs.codex.toml
          : JSON.stringify(
              currentKey === "workbuddy"
                ? info.configs.workbuddy.json
                : currentKey === "claude-code"
                  ? info.configs.claudeCode.json
                  : currentKey === "antigravity"
                    ? info.configs.antigravity.json
                    : info.configs.generic.json,
              null,
              2,
            );
      codeBox.textContent =
        currentKey === "codex"
          ? `# 粘贴到 ${targetPath}：\n${copyPayload}`
          : currentKey === "claude-code"
            ? `// 粘贴到 ${targetPath}：\n${copyPayload}\n\n// 或在终端执行：\n${info.configs.claudeCode.command}`
            : `// 粘贴到 ${targetPath}：\n${copyPayload}`;
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(copyPayload);
          await sky.invoke("mcpSetup", "activate", currentKey).catch(() => {});
          prefs = await sky.invoke("settings").catch(() => prefs);
          copyBtn.textContent = "已复制并切换！";
          setTimeout(() => {
            if (mine === token) copyBtn.textContent = "一键复制 MCP 配置";
          }, 1800);
        } catch {}
      };
      if (!infoMeta.action) {
        statusLine.state("ok", "一键复制即可接入");
        statusLine.setText(
          `${infoMeta.label} 标准 MCP 配置已生成`,
          `该客户端无统一本机配置文件路径，请点击「一键复制 MCP 配置」粘贴到 ${infoMeta.label} 客户端的 MCP 设置中。`,
        );
        mainBtn.textContent = "完成";
        mainBtn.onclick = after;
      } else if (installed) {
        statusLine.state("ok", "已自动接入");
        statusLine.setText(
          `${infoMeta.label} MCP 已就绪`,
          `已写入 ${targetPath}（保留原有配置），重启 ${infoMeta.label} 后即可直接使用。`,
        );
        mainBtn.textContent = "更新写入";
        mainBtn.onclick = async () => {
          mainBtn.disabled = true;
          try {
            await sky.invoke("mcpSetup", infoMeta.action);
          } catch {}
          if (mine === token) after();
        };
      } else {
        statusLine.state("", "待接入");
        statusLine.setText(
          `支持一键写入或手动复制给 ${infoMeta.label}`,
          `配置文件：${targetPath}（仅新增 readive，不覆盖原有配置）。`,
        );
        mainBtn.textContent = "一键写入";
        mainBtn.onclick = async () => {
          mainBtn.disabled = true;
          mainBtn.textContent = "写入中…";
          try {
            await sky.invoke("mcpSetup", infoMeta.action);
            if (mine === token) go("mcp");
          } catch (err) {
            if (mine !== token) return;
            statusLine.state("no", "写入失败");
            statusLine.setText("自动写入失败，可点左侧一键复制手动粘贴", reason(err));
            mainBtn.disabled = false;
            mainBtn.textContent = "重试写入";
          }
        };
      }
    } catch (err) {
      if (mine !== token) return;
      statusLine.state("no", "读取失败");
      statusLine.setText("无法读取配置", reason(err));
      mainBtn.textContent = "继续";
      mainBtn.onclick = after;
    }
  },
  async chatgpt() {
    if (trouble) {
      show(
        copy(
          tr("ChatGPT isn’t connected yet"),
          tr("Nothing has changed. You can try again or choose another way."),
          true,
        ),
        h(".card.in.d2", null, line("no", tr("Sign in"), tr(trouble))),
        foot(
          link(tr("Choose another way"), () => go("ai")),
          primary(tr("Try again"), () => go("chatgpt")),
        ),
      );
      return;
    }
    const add = line(
      "go",
      tr("Add the ChatGPT connector"),
      tr("A small helper from OpenAI"),
    );
    const sign = line("", tr("Sign in"), tr("Opens in your browser"));
    const pick = line(
      "",
      tr("Pick the best model on your plan"),
      tr("Needs to see the screen and answer quickly"),
    );
    const bar = h("i");
    const progress = h(".prog", { hidden: true }, bar);
    const next = primary(tr("Continue"), after, { disabled: true });
    show(
      copy(
        tr("Connecting ChatGPT"),
        tr("ReaDive handles each of these for you."),
        true,
      ),
      h(".card.in.d2", null, add, progress, sign, pick),
      foot(next),
    );
    const mine = token;
    const current = () => mine === token;
    onConnector = ({ done, total }) => {
      if (!current()) return;
      progress.hidden = false;
      bar.style.width = (100 * done) / total + "%";
      add.lastChild.textContent = tr("{done} of {total} MB", {
        done: Math.round(done / 1e6),
        total: Math.round(total / 1e6),
      });
    };
    try {
      await sky.invoke("connector");
      if (!current()) return;
      progress.hidden = true;
      add.state("ok", tr("Added"));
      sign.state("go", tr("Waiting for you"));
      const models = await sky.invoke("account", true);
      if (!current()) return;
      sign.state("ok", tr("Signed in"));
      pick.state("go");
      const best =
        chatModels
          .map((m) => models.find((x) => x.id === m.id))
          .find(Boolean) || models[0];
      if (!best)
        throw Error("Your plan has no model that can see the screen yet.");
      prefs = await sky.invoke("connect", {
        connection: "chatgpt",
        model: best.id,
      });
      if (!current()) return;
      pick.state("ok", modelName(best.id));
      view.querySelector("h1").textContent = tr("ChatGPT is connected");
      $("sub").textContent = tr(
        "ReaDive picked {model}. You can change it in Settings.",
        { model: modelName(best.id) },
      );
      next.disabled = false;
      next.focus();
    } catch (error) {
      if (current()) go("chatgpt", reason(error));
    }
  },
  async local() {
    const memory = line("", tr("Enough memory"), " ");
    const storage = line("", tr("Enough storage"), " ");
    const model = line(
      "",
      "Qwen3-VL 2B",
      tr(
        "Good at questions and simple steps. ChatGPT does better at longer tasks.",
      ),
      "1.9 GB",
    );
    const bar = h("i");
    const next = primary(tr("Download"), null, { disabled: true });
    show(
      copy(
        tr("Private on {computer}", { computer: here() }),
        tr("Your screen and voice stay here. Works offline once downloaded."),
        true,
      ),
      h(".card.in.d2", null, memory, storage, model, h(".prog", null, bar)),
      foot(next),
    );
    const mine = token;
    const gb = (bytes) => (bytes / 1e9).toFixed(1);
    const update = (state) => {
      if (mine !== token) return;
      const { memory: ram, storage: free, needs } = state;
      memory.querySelector("small").textContent = tr("Needs {size} GB", {
        size: needs.memory,
      });
      memory.state(ram >= needs.memory ? "ok" : "no", Math.round(ram) + " GB");
      const room = state.have ? true : free >= needs.storage;
      storage.querySelector("small").textContent = room
        ? tr("Needs {size} GB free", { size: needs.storage })
        : tr("Free {size} GB, then check again", {
            size: Math.ceil((needs.storage - free) * 10) / 10,
          });
      storage.state(
        room ? "ok" : "no",
        tr("{size} GB free", { size: Math.floor(free) }),
      );
      bar.style.width = (100 * state.done) / (state.total || 1) + "%";
      next.disabled = false;
      const amount = tr("{done} of {total} GB", {
        done: gb(state.done),
        total: gb(state.total),
      });
      if (state.state === "ready") {
        model.state("ok", tr("Ready"));
        bar.style.width = "100%";
        next.textContent = tr("Continue");
        next.onclick = async () => {
          next.disabled = true;
          await use();
          after();
        };
      } else if (state.state === "getting") {
        model.state("go", amount);
        next.textContent = tr("Continue while it downloads");
        next.onclick = async () => {
          await use();
          after();
        };
      } else if (state.state === "checking") {
        model.state("go", tr("Checking"));
        next.textContent = tr("Continue while it downloads");
      } else {
        const stopped = ["stopped", "failed", "changed"].includes(state.state);
        model.state(
          stopped ? "no" : "",
          stopped ? amount : gb(state.total) + " GB",
        );
        if (stopped)
          $("sub").textContent = tr(
            "The download stopped. What’s here is kept. Check your internet connection, then carry on.",
          );
        next.textContent = tr(
          !room ? "Check again" : stopped ? "Resume" : "Download",
        );
        if (!state.supported) {
          $("sub").textContent = tr(
            "This needs the ReaDive app for macOS or Windows. Connect Ollama or another server instead.",
          );
          next.textContent = tr("Choose another way");
          next.onclick = () => go("ai");
        } else if (ram < needs.memory) {
          $("sub").textContent = tr(
            "This model needs more memory than {computer} has. ChatGPT or an API key works well here.",
            { computer: here() },
          );
          next.textContent = tr("Choose another way");
          next.onclick = () => go("ai");
        } else
          next.onclick = () =>
            sky.invoke("onDevice", room ? "download" : "check").then(update);
      }
    };
    const use = async () => {
      prefs = await sky.invoke("connect", {
        connection: "here",
        model: "qwen3-vl-2b",
      });
    };
    download = update;
    update(await sky.invoke("onDevice", "check"));
  },
  key() {
    let service,
      choice,
      mine = token;
    const field = h("input.field", {
      type: "text",
      "aria-label": tr("API key"),
      placeholder: tr("Paste a key"),
      autocomplete: "off",
      spellcheck: "false",
    });
    const tag = h("span.tag");
    const note = h("div");
    const below = h("div");
    const next = primary(
      tr("Continue"),
      async () => {
        next.disabled = true;
        next.textContent = tr("Checking…");
        try {
          prefs = await sky.invoke("connect", {
            connection: choice.connection,
            model: choice.id,
            key: field.value.trim(),
          });
          field.value = "";
          if (mine === token) after();
        } catch (error) {
          if (mine !== token) return;
          tag.replaceChildren(h("i.st.no"), tr("Not accepted"));
          note.replaceChildren(
            h("p.tip.warn", { role: "alert" }, tr(reason(error))),
          );
          next.textContent = tr("Try again");
          next.disabled = false;
        }
      },
      { disabled: true },
    );
    function pick(found) {
      service = found;
      tag.replaceChildren(h("i.st.ok"), service.name);
      privacy();
      choice = service.models[0];
      below.replaceChildren(
        choices(
          tr("Model"),
          service.models.map((m, i) => ({
            value: m.connection + " " + m.id,
            title: m.name,
            detail: tr(m.detail),
            badge: !i && service.models.length > 1 && tr("Suggested"),
          })),
          choice.connection + " " + choice.id,
          (value) => {
            choice = service.models.find(
              (m) => m.connection + " " + m.id === value,
            );
          },
        ),
      );
      next.disabled = false;
    }
    function privacy() {
      note.replaceChildren(
        safe(
          service?.name === "Google"
            ? tr(
                "Encrypted on {computer}. Only ever sent to Google. On its free plan, Google may use what you send to improve its products.",
                { computer: here() },
              )
            : service
              ? tr(
                  "Encrypted on {computer}. Only ever sent to {service}, never to ReaDive.",
                  { computer: here(), service: service.name },
                )
              : tr(
                  "Encrypted on {computer}. Only ever sent to the service it belongs to.",
                  { computer: here() },
                ),
        ),
      );
    }
    const lockedVendor = selectedKeyHint;
    const isGeminiHint = lockedVendor === "Google";
    const isOpenAIHint = lockedVendor === "OpenAI";
    function read() {
      const value = field.value.trim();
      // Keys stay hidden once something is there.
      field.type = value ? "password" : "text";
      service = choice = null;
      tag.replaceChildren();
      next.disabled = true;
      next.textContent = tr("Continue");
      privacy();

      if (lockedVendor) {
        if (!value) {
          below.replaceChildren(
            h(
              ".from",
              null,
              isGeminiHint
                ? "仅接受 Google Gemini 专属密钥（AIza... 或 AQ....），其他厂商密钥会被自动拦截。"
                : "仅接受 OpenAI 专属密钥（sk-... 或 sk-proj-...），不能混用 Gemini / Claude / 智谱 / 豆包等密钥。",
            ),
          );
          return;
        }
        const verdict =
          typeof ReaDivePresets !== "undefined"
            ? ReaDivePresets.validateProviderKey(lockedVendor, value)
            : { ok: true };
        if (!verdict.ok) {
          tag.replaceChildren(h("i.st.no"), "密钥不匹配");
          below.replaceChildren(
            h("p.tip.warn", { role: "alert" }, verdict.message),
          );
          return;
        }
        return pick(services.find((s) => s.name === lockedVendor));
      }

      const known = recognize(value);
      if (known.service)
        return pick(services.find((s) => s.name === known.service));
      if (known.ask)
        return below.replaceChildren(
          h(
            ".from",
            null,
            tr("A few services use keys like this. Which one is yours from?"),
            h(
              ".chips",
              null,
              ...known.ask.map((name) =>
                h(
                  "button",
                  {
                    onclick: () => pick(services.find((s) => s.name === name)),
                  },
                  name,
                ),
              ),
            ),
          ),
        );
      below.replaceChildren(
        h(
          ".from",
          null,
          known.unknown
            ? tr("ReaDive doesn’t recognize this key. It works with keys from")
            : tr("Works with keys from these. Choose one to get a key."),
          h(
            ".chips",
            null,
            ...services.map((s) =>
              h(
                "button",
                { onclick: () => sky.invoke("getKey", s.keyPage) },
                s.name,
              ),
            ),
          ),
        ),
      );
    }
    field.oninput = read;
    field.onkeydown = (event) => {
      if (event.key === "Enter" && !next.disabled) next.click();
    };
    show(
      copy(
        isGeminiHint
          ? "连接 AntiGravity（Gemini）API Key"
          : isOpenAIHint
            ? "连接 Codex（ChatGPT / OpenAI）API Key"
            : tr("Paste your API key"),
        isGeminiHint
          ? "粘贴 Google AI Studio 的 Gemini API Key（AIza...），禁止混用其他供应商密钥，调用消耗你自己的额度。"
          : isOpenAIHint
            ? "粘贴 OpenAI 官方 API Key（sk-...），禁止混用其他供应商密钥，调用消耗你自己的额度。"
            : tr(
                "ReaDive works out who it’s from and suggests a model. You’ll find more in Settings.",
              ),
        true,
      ),
      h(".card.in.d2", null, h(".keyw", null, field, tag), note, below),
      foot(
        isGeminiHint
          ? btn("sec", "登录 Google AI Studio 获取 Key →", () =>
              sky.invoke("getKey", "gemini"),
            )
          : isOpenAIHint
            ? btn("sec", "登录 OpenAI 获取 Key →", () =>
                sky.invoke("getKey", "api"),
              )
            : null,
        next,
      ),
    );
    selectedKeyHint = null;
    read();
  },
  server() {
    const mine = token;
    const address = h("input.field", {
      "aria-label": tr("Server address"),
      placeholder: "http://192.168.1.20:11434/v1",
      autocomplete: "off",
      spellcheck: "false",
    });
    const key = h("input.field.short", {
      type: "password",
      "aria-label": tr("Key, only if your server needs one"),
      placeholder: tr("Key, only if your server needs one"),
      autocomplete: "off",
    });
    const tag = h("span.tag");
    const note = h("div");
    const below = h("div");
    const next = primary(tr("Connect"), connect, { disabled: true });
    let chosen;
    function read() {
      chosen = null;
      const value = address.value.trim();
      const keyValue = key.value.trim();
      const local = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i;
      const open = /^http:/i.test(value) && !local.test(value);
      tag.replaceChildren();
      below.replaceChildren();
      key.hidden = false;
      next.textContent = tr("Connect");
      next.onclick = connect;
      note.replaceChildren(
        safe(
          open
            ? tr(
                "This address isn’t encrypted. Fine at home, but others on a shared network could see what’s sent.",
              )
            : tr(
                "Your screen and requests go only to this address. Voice stays on {computer}.",
                { computer: here() },
              ),
          open,
        ),
      );
      const validUrl = /^https?:\/\/[^/\s]+/i.test(value);
      if (
        selectedPresetId &&
        typeof ReaDivePresets !== "undefined"
      ) {
        if (!keyValue) {
          next.disabled = true;
          return;
        }
        const verdict = ReaDivePresets.validateProviderKey(
          selectedPresetId,
          keyValue,
        );
        if (!verdict.ok) {
          tag.replaceChildren(h("i.st.no"), "密钥不匹配");
          below.replaceChildren(
            h("p.tip.warn", { role: "alert" }, verdict.message),
          );
          next.disabled = true;
          return;
        }
        tag.replaceChildren(h("i.st.ok"), "格式校验通过");
      }
      next.disabled = !validUrl;
    }
    async function connect() {
      next.disabled = true;
      tag.replaceChildren(h("i.st.go"), tr("Testing"));
      below.replaceChildren();
      const tested = address.value.trim();
      try {
        const { models, root } = await sky.invoke(
          "inspectServer",
          tested,
          key.value,
          selectedPresetId || undefined,
        );
        if (mine !== token || tested !== address.value.trim()) return;
        const usable = models.filter((m) => m.sees !== false);
        if (!usable.length)
          throw Error(
            "None of its models can see pictures. Load one that can.",
          );
        tag.replaceChildren(h("i.st.ok"), tr("Connected"));
        key.hidden = true;
        chosen = usable[0].id;
        below.replaceChildren(
          choices(
            tr("Model"),
            models.slice(0, 40).map((m, i) => ({
              value: m.id,
              title: m.id,
              detail: tr(
                m.sees
                  ? "Can see your screen. Passed a quick test."
                  : m.sees === false
                    ? "Can’t see pictures, so it can’t help on screen."
                    : "Not tested yet.",
              ),
              badge: !i && m.sees && tr("Suggested"),
              disabled: m.sees === false,
            })),
            chosen,
            (id) => {
              chosen = id;
            },
          ),
        );
        next.textContent = tr("Continue");
        next.onclick = async () => {
          next.disabled = true;
          try {
            prefs = await sky.invoke("connect", {
              connection: "custom",
              model: chosen,
              key: key.value,
              address: root,
              presetId: selectedPresetId || undefined,
            });
            key.value = "";
            if (mine === token) after();
          } catch (error) {
            problem(error);
          }
        };
      } catch (error) {
        if (mine === token && tested === address.value.trim()) problem(error);
        return;
      }
      next.disabled = false;
    }
    function problem(error) {
      const text = reason(error);
      const silent = text === tr("No answer from this address.");
      tag.replaceChildren(
        h("i.st.no"),
        tr(silent ? "No answer" : "Not connected"),
      );
      below.replaceChildren(
        h(
          ".from",
          { role: "alert" },
          silent
            ? tr(
                "Nothing answered there. Check that the server is on, allows connections from other computers, and is on the same network.",
              )
            : tr(text),
        ),
      );
      next.disabled = false;
      next.textContent = tr("Try again");
      next.onclick = connect;
    }
    address.oninput = read;
    key.oninput = read;
    for (const field of [address, key])
      field.onkeydown = (event) => {
        if (event.key === "Enter" && !next.disabled) next.click();
      };
    const presetNote = h("div.from");
    const presetList =
      typeof ReaDivePresets !== "undefined"
        ? ReaDivePresets.listCloudPresets()
        : [];
    const applyPreset = (p, focusField = true) => {
      if (!p) return;
      selectedPresetId = p.id;
      address.value = p.baseUrl;
      read();
      presetNote.replaceChildren(
        `${p.name} · 推荐视觉模型：${p.defaultModel} · ${p.note} `,
        p.keyUrl &&
          link("去官网登录获取 API Key →", () => sky.invoke("getKey", p.id)),
      );
      if (focusField) key.focus();
    };
    const presetBar =
      presetList.length > 0 && !selectedPresetId
        ? h(
            ".from",
            null,
            "切换外部模型供应商（选后登录官网拿你的 API Key 粘贴连接）：",
            h(
              ".chips",
              null,
              ...presetList.map((p) =>
                h(
                  "button",
                  {
                    type: "button",
                    title: p.note,
                    onclick: () => applyPreset(p, true),
                  },
                  p.shortName,
                ),
              ),
            ),
          )
        : null;
    const activePreset =
      selectedPresetId && typeof ReaDivePresets !== "undefined"
        ? ReaDivePresets.getPreset(selectedPresetId)
        : null;
    const portalBtn =
      activePreset?.keyUrl &&
      btn("sec", `获取 ${activePreset.shortName} Key`, () =>
        sky.invoke("getKey", activePreset.id),
      );
    show(
      copy(
        activePreset ? `连接 ${activePreset.name}` : "连接外部模型供应商",
        activePreset
          ? `登录 ${activePreset.shortName} 官网获取你的 API Key 并粘贴下方，调用将消耗你自己的 Token。`
          : "选择模型供应商后登录对应官网获取 API Key，调用消耗你自己的 Token。",
        true,
      ),
      h(
        ".card.in.d2",
        null,
        presetBar,
        presetNote,
        h(".keyw", null, address, tag),
        key,
        note,
        below,
      ),
      foot(portalBtn, next),
    );
    if (activePreset) {
      applyPreset(activePreset, false);
      setTimeout(() => key.focus(), 50);
    } else if (prefs.customBaseUrl) {
      address.value = prefs.customBaseUrl;
      read();
    } else {
      read();
    }
  },
  access() {
    const { input, screen } = prefs.permissions;
    const fine = (state) =>
      state === "ready" || (!mac() && state === "test" && asked);
    const all = fine(input) && fine(screen);
    const row = (kind, title, text, state, off) => {
      if (fine(state)) return line("ok", title, text, tr("On"));
      const skipped = trouble === "later" || state === "help";
      return h(
        "button.ln",
        { onclick: () => openAccess(kind) },
        h("span.st" + (skipped ? ".no" : "")),
        words(title, skipped ? off : text),
        h("span.r", null, h("span.btn.sec.sm", null, tr("Turn on"))),
      );
    };
    const heading = all
      ? [
          "You’re in control",
          "Say or press Stop at any time to end what ReaDive is doing.",
        ]
      : trouble === "later"
        ? [
            "Some access is still off",
            "You can turn it on now, or carry on and do it later.",
          ]
        : [
            "Let ReaDive help on screen",
            mac()
              ? "macOS asks you to allow two things. Drag ReaDive into each list and you’re done."
              : "Your desktop asks once. Pick a screen, turn on remote interaction, then press Share.",
          ];
    show(
      copy(tr(heading[0]), tr(heading[1]), true),
      h(
        ".card.large.in.d2",
        null,
        row(
          "ctl",
          tr("Click and type"),
          tr("Only when you ask for something"),
          input,
          tr("Off. ReaDive can explain and point, but can’t click."),
        ),
        row(
          "scr",
          tr("See your screen"),
          tr("To find the right button, and to check its work"),
          screen,
          tr("Off. ReaDive can’t find things on your screen."),
        ),
      ),
      all
        ? foot(primary(tr("Continue"), after))
        : trouble === "later"
          ? foot(btn("sec", tr("Continue for now"), after))
          : foot(
              link(tr("Not now"), () => go("access", "later")),
              primary(
                tr(mac() ? "Open System Settings" : "Choose a screen"),
                () => openAccess(fine(input) ? "scr" : "ctl"),
              ),
            ),
    );
  },
  shortcut() {
    const keys = prefs.shortcutKeys;
    if (!keys.length) {
      show(
        copy(
          tr("Open it from the tray"),
          tr(
            "Other apps already use the usual shortcuts. You can choose your own keys in Settings.",
          ),
        ),
        foot(primary(tr("Continue"), after)),
      );
      return;
    }
    const caps = keys.map((key) => {
      // Split sided modifier labels like "右 ⌥ Option" into crisp top glyph + bottom label
      const sidedMatch = key.match(/^([左右]\s*[⌘⌥⌃⇧])\s+(.+)$/);
      const [sign, name] = sidedMatch
        ? [sidedMatch[1], sidedMatch[2]]
        : signs[key]
          ? [key, signs[key]]
          : ["", key];
      return h(
        "button.kc" + (key === "Space" ? ".wide" : ""),
        { onclick: pressed },
        h("span", null, sign || " "),
        sidedMatch ? name : mac() ? name.toLowerCase() : name,
      );
    });
    const promptLine =
      keys.length === 1
        ? (prefs?.language || "zh-Hans").startsWith("zh")
          ? `按下 ${spelled(keys)}。`
          : `Press ${spelled(keys)}.`
        : tr("Press {keys} together.", { keys: spelled(keys) });
    show(
      h(".keys.in", null, ...caps),
      copy("一键开始语音操作", promptLine),
      foot(link(tr("Skip"), after)),
    );
  },
  practice() {
    show(
      copy(tr("Try it for real"), tr("Follow the panel on your desktop.")),
      foot(primary(tr("Continue"), () => go("ready"))),
    );
    task = 0;
    coach(false);
  },
  ready() {
    const { input, screen, mic } = prefs.permissions;
    const seen =
      prefs.platform !== "darwin" || (input === "ready" && screen === "ready");
    const hears =
      prefs.voice && !["settings", "restricted", "allow"].includes(mic);
    const on = (text) => h("span", null, h("i.st.ok"), text);
    const off = (text, next) =>
      h(
        "button",
        { onclick: () => go(next) },
        h("i.st.no"),
        text,
        " ",
        h("u", null, tr("Turn on")),
      );
    const live = prefs.hears === "ai" && prefs.configured;
    const activeAgent =
      prefs.activeAgent && typeof ReaDivePresets !== "undefined"
        ? ReaDivePresets.getAgentSpec(prefs.activeAgent)
        : null;
    const service = activeAgent ? activeAgent.name : tr(serviceName(prefs.provider));
    const toggle = h(
      "button.tog",
      { role: "switch", "aria-checked": String(prefs.startAtLogin) },
      h("span.sw"),
      tr("Open at login"),
    );
    toggle.onclick = async () => {
      const next = toggle.getAttribute("aria-checked") !== "true";
      toggle.setAttribute("aria-checked", String(next));
      try {
        prefs = await sky.invoke("startAtLogin", next);
      } catch {
        toggle.setAttribute("aria-checked", String(!next));
      }
    };
    const keys = prefs.shortcutKeys;
    show(
      h("img.logo", { src: "../assets/icon.svg", alt: "" }),
      h(
        ".sum.in.d3",
        null,
        hears
          ? on(
              live
                ? tr("Voice through {service}", { service })
                : tr("Voice on {computer}", { computer: here() }),
            )
          : off(tr("Voice is off."), "mic"),
        prefs.configured ? on(service) : off(tr("No AI yet."), "ai"),
        prefs.platform !== "win32" &&
          (seen
            ? on(tr("Screen access"))
            : off(tr("Screen access is off."), "access")),
        keys.length > 0 && on(keys.join(mac() ? " " : " + ")),
      ),
      copy(
        tr("ReaDive is ready"),
        keys.length
          ? tr(
              mac()
                ? "Press {keys} whenever you need it. It’s also in your menu bar and Dock."
                : "Press {keys} whenever you need it. It’s also in your tray and taskbar.",
              { keys: spelled(keys) },
            )
          : tr("Open it from the tray whenever you need it."),
      ),
      foot(
        prefs.startAtLoginAvailable && toggle,
        primary(tr("Start using ReaDive"), () => sky.invoke("setup", "finish")),
      ),
    );
  },
};

/* The three requests on the first screen. They stop when it is left. */
async function demo(text, canvas, mark, stop) {
  const mine = token;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  wave = new Wave(canvas);
  const ridge = wave;
  const set = (state) => {
    canvas.hidden = state !== "talk";
    mark.hidden = state === "talk";
    stop.hidden = state !== "work";
    mark.className = "st " + (state === "done" ? "ok" : "go");
    if (state === "talk") ridge.start();
    else ridge.stop();
  };
  const list = [
    ["Put my screenshots in a folder", "Moved 9 screenshots"],
    ["Where did I go over budget?", "Groceries and eating out"],
    ["Turn on dark mode", "Dark mode is on"],
  ];
  for (let i = 0; ; i++) {
    const [ask, answer] = list[i % list.length].map((s) => tr(s));
    set("talk");
    const parts = ask.includes(" ") ? ask.split(" ") : [...ask];
    const glue = ask.includes(" ") ? " " : "";
    for (let n = 1; n <= parts.length; n++) {
      if (mine !== token) return;
      text.textContent = still ? ask : parts.slice(0, n).join(glue);
      ridge.set(0.35 + 0.5 * Math.abs(Math.sin(n * 2.1)));
      if (!still) await pause(glue ? 190 : 80);
    }
    for (const [state, words, ms] of [
      ["talk", ask, 400],
      ["work", ask, 1400],
      ["done", answer, 1800],
    ]) {
      if (mine !== token) return;
      ridge.set(0.1);
      set(state);
      text.textContent = words;
      await pause(ms);
    }
  }
}

/* Voice */
async function withoutVoice() {
  prefs = await sky.invoke("set", "voice", false);
  go("ai");
}
async function askMicrophone() {
  if (!prefs.voice) prefs = await sky.invoke("set", "voice", true);
  prefs.permissions = await sky.invoke("permissions", "askMic");
  if (mac() && prefs.permissions.mic !== "ready") return go("mic", "mic");
  go("voice");
}
async function micSettings() {
  if (!prefs.voice) prefs = await sky.invoke("set", "voice", true);
  await sky.invoke("permissions", "mic");
  if (!mac()) go("voice");
}
// macOS doesn't tell apps about the switch, so look for it.
async function watchMicrophone() {
  const mine = token;
  while (mine === token) {
    await pause(800);
    prefs = await sky.invoke("settings");
    if (mine === token && mac() && prefs.permissions.mic === "ready")
      return go("voice");
  }
}
function voiceTrouble(error, mine) {
  if (mine !== token) return;
  if (/microphone/i.test(reason(error))) return go("mic", "mic");
  $("sub").textContent = tr(
    "Voice couldn’t start. You can skip this and type, then try again later.",
  );
}
function heard({ text, scroll, failed, reason }) {
  if (step !== "voice") return;
  if (failed) return voiceTrouble(Error(reason || ""), token);
  if (!text) return;
  if (!scroll) {
    if (!$("next"))
      $("sub").textContent = tr("Heard {words}. Now try {phrase}.", {
        words: say(text),
        phrase: say(scrollPhrase()),
      });
    return;
  }
  const roll = $("roll");
  const room = roll.parentElement.clientHeight;
  const far = Math.max(0, roll.scrollHeight - room);
  roll.style.transform = `translateY(${-Math.min(far, 294)}px)`;
  view.querySelector("h1").textContent = tr("It heard you");
  $("sub").textContent = tr(
    "That happened on {computer}. The sound was never saved or sent.",
    { computer: here() },
  );
  announce(tr("It heard you"));
  if (!$("next"))
    view.querySelector(".foot").lastChild.replaceWith(
      primary(tr("Continue"), () => {
        sky.invoke("setup", "quiet");
        after();
      }),
    );
}

/* Access */
async function openAccess(kind) {
  asked = true;
  try {
    prefs.permissions = await sky.invoke(
      "permissions",
      kind === "ctl" ? "input" : "screen",
    );
    if (mac()) await sky.invoke("setup", "helper", kind);
    else go("access");
  } catch {
    go("access", "later");
  }
}

/* Shortcut */
async function pressed() {
  if (step !== "shortcut" || $("next")) return;
  const keys = [...view.querySelectorAll(".kc")];
  for (const key of keys) key.classList.add("down");
  await pause(220);
  for (const key of keys) key.classList.remove("down");
  if (step !== "shortcut" || $("next")) return;
  view.querySelector("h1").textContent = "快捷键已生效";
  $("sub").textContent =
    "以后按它开始语音操作，再按一次停止。想换按键可以在控制台的「全局快捷键」里修改。";
  announce("快捷键已生效");
  const next = primary(tr("Continue"), after);
  view.querySelector(".foot").lastChild.replaceWith(next);
}

/* Practice */
const tasks = [
  {
    ask: "Turn on dark mode",
    text: "This one happens on your real computer, and it’s easy to undo.",
    done: ["Done", "Ask to switch it back whenever you like."],
  },
  {
    ask: "How do I make text bigger?",
    text: "Ask how, and it shows you where to click.",
    done: ["There it is", "Click it yourself, or ask ReaDive to do it."],
  },
  {
    ask: "Put my screenshots in a folder",
    text: "Before it moves, sends or buys anything, it checks with you.",
    done: [
      "That’s all it takes",
      "ReaDive always asks before a step like that.",
    ],
  },
];
function coach(done) {
  taskDone = done;
  const current = tasks[task];
  const phrase = say(tr(current.ask));
  sky.send("guide", {
    title: done
      ? tr(current.done[0])
      : tr(spoken() ? "Say {phrase}" : "Type {phrase}", { phrase }),
    text: tr(done ? current.done[1] : current.text),
    at: task,
    done,
    next: tr("Continue"),
    skip: tr("Skip"),
    back: tr("Back"),
  });
}
function coachButton(action) {
  if (step !== "practice") return;
  if (action === "back") {
    if (taskDone) return coach(false);
    if (!task) return go("shortcut");
    task--;
    return coach(false);
  }
  if (++task >= tasks.length) return go("ready");
  coach(false);
}

function navigateTarget(raw) {
  if (typeof raw !== "string") return go("welcome");
  if (raw.startsWith("preset:")) {
    selectedPresetId = raw.slice("preset:".length);
    return go("server");
  }
  if (raw.startsWith("mcp:")) {
    selectedMcpClient = raw.slice("mcp:".length);
    return go("mcp");
  }
  if (raw.startsWith("key:")) {
    selectedKeyHint = raw.slice("key:".length);
    return go("key");
  }
  return go(screens[raw] ? raw : "welcome");
}

let onConnector = () => {};
sky.on((name, data) => {
  if (name === "prefs") {
    const prevKey = [
      prefs?.provider,
      prefs?.model,
      prefs?.activeAgent,
      prefs?.activeAgentModel,
      prefs?.shortcut,
      prefs?.voice,
      JSON.stringify(prefs?.permissions),
    ].join("|");
    prefs = data;
    const nextKey = [
      prefs?.provider,
      prefs?.model,
      prefs?.activeAgent,
      prefs?.activeAgentModel,
      prefs?.shortcut,
      prefs?.voice,
      JSON.stringify(prefs?.permissions),
    ].join("|");
    if (prevKey !== nextKey && (step === "home" || step === "ready")) {
      screens[step]();
    }
  }
  else if (name === "go") {
    single = !!prefs?.onboarded && !["welcome", "mic"].includes(data);
    start = data === "ai" ? "ai" : data;
    navigateTarget(data);
  } else if (name === "heard") heard(data);
  else if (name === "pressed") pressed();
  else if (name === "connector") onConnector(data);
  else if (name === "onDevice" && step === "local") download?.(data);
  else if (name === "coach") coachButton(data);
  else if (name === "ended" && step === "practice") {
    if (["done", "reply"].includes(data) && !taskDone) coach(true);
  } else if (name === "granted" && step === "access") {
    sky.invoke("settings").then((next) => {
      prefs = next;
      const { input, screen } = prefs.permissions;
      go("access");
      // The second list follows by itself.
      if (data === "ctl" && input === "ready" && screen !== "ready")
        openAccess("scr");
    });
  }
});
$("close").onclick = () => sky.send("close");
document.onkeydown = (event) => {
  if (event.isComposing) return;
  if (event.key === "Enter" && event.target === view.querySelector("h1"))
    $("next")?.click();
};
// System Settings may have changed something while this window was away.
window.addEventListener("focus", async () => {
  if (!prefs) return;
  const before = JSON.stringify(prefs.permissions);
  const beforeShortcut = prefs.shortcut;
  const beforeProvider = [
    prefs.provider,
    prefs.model,
    prefs.activeAgent,
    prefs.activeAgentModel,
  ].join(":");
  prefs = await sky.invoke("settings");
  const afterProvider = [
    prefs.provider,
    prefs.model,
    prefs.activeAgent,
    prefs.activeAgentModel,
  ].join(":");
  if (step === "access" && JSON.stringify(prefs.permissions) !== before)
    go("access", trouble);
  else if (
    step === "home" &&
    (JSON.stringify(prefs.permissions) !== before ||
      prefs.shortcut !== beforeShortcut ||
      afterProvider !== beforeProvider)
  )
    go("home");
});
Promise.all([sky.invoke("settings"), sky.invoke("setup", "begin")]).then(
  ([saved, wanted]) => {
    prefs = saved;
    setPlatform(prefs.platform);
    setUiLanguage(prefs.locale);
    single =
      prefs.onboarded &&
      !!wanted.step &&
      !["welcome", "mic"].includes(wanted.step);
    start = wanted.step;
    navigateTarget(wanted.step || "welcome");
  },
);
