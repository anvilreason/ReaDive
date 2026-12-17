const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");

const {
  listPresets,
  listCloudPresets,
  getPreset,
  resolvePresetFromEnv,
} = require("../app/cn-presets");
const { local, withoutCommandPrefix, validate } = require("../app/commands");
const { cost, named } = require("../app/controls/cost");
const { hasNonAscii, pasteTextSafely } = require("../app/cn-type");
const { selectProvider, parse } = require("../app/headless/cli");
const { createMcpServer } = require("../app/mcp/server");
const { classifySpeech, isSideTalkReply } = require("../app/intent-filter");

test("ReaDive speech intent filter distinguishes chatter, stop, resume, and desktop commands", () => {
  assert.equal(classifySpeech("嗯嗯").kind, "chatter");
  assert.equal(classifySpeech("好的我知道了").kind, "chatter");
  assert.equal(classifySpeech("放门口吧谢谢").kind, "chatter");
  assert.equal(classifySpeech("你先忙等会儿聊").kind, "chatter");
  assert.equal(classifySpeech("算了").kind, "chatter");
  assert.equal(classifySpeech("停一下").kind, "chatter");
  assert.equal(classifySpeech("外卖到了我马上来").kind, "chatter");
  assert.equal(classifySpeech("停止任务").kind, "stop");
  assert.equal(classifySpeech("暂停任务").kind, "stop");
  assert.equal(classifySpeech("继续刚才的任务").kind, "resume");
  assert.ok(classifySpeech("继续吧").prompt.includes("继续"));
  assert.equal(classifySpeech("帮我打开微信").kind, "command");
  assert.equal(classifySpeech("向下滚动").kind, "command");
  assert.equal(isSideTalkReply("[SIDE_TALK]"), true);
  assert.equal(isSideTalkReply("已打开微信"), false);
});

test("deliberate pointer movement ignores small trackpad jitter and triggers on real slide", () => {
  const {
    takeoverThreshold,
    movedDeliberately,
    watchDeliberatePointerMove,
  } = require("../app/input-guard");

  assert.equal(takeoverThreshold(undefined), 22);
  assert.equal(takeoverThreshold("standard"), 22);
  assert.equal(takeoverThreshold("sensitive"), 14);
  assert.equal(takeoverThreshold("controller"), 40);

  const watch = watchDeliberatePointerMove();
  assert.equal(watch({ x: 500, y: 500 }), false);
  // Small desk vibration / micro-jitter (up to 22px) must NOT trigger takeover
  assert.equal(watch({ x: 506, y: 504 }), false);
  assert.equal(watch({ x: 522, y: 500 }), false);
  // Deliberate ~0.3cm mouse slide beyond 22px immediately triggers takeover
  assert.equal(watch({ x: 523, y: 500 }), true);

  assert.equal(movedDeliberately({ x: 100, y: 100 }, { x: 112, y: 108 }), false);
  assert.equal(movedDeliberately({ x: 100, y: 100 }, { x: 125, y: 100 }), true);
});

test("always-on 4-edge magnetic snap pins strictly to top/bottom/left/right edges with zero corner brackets and stable hover expansion", () => {
  const { snapToEdge, BarBounds, EDGE_INSET } = require("../app/bar-bounds");
  const area = { x: 0, y: 25, width: 1440, height: 875 };

  // Center-left snaps to left edge
  const left = snapToEdge(area, { x: 260, y: 400, width: 240, height: 42 });
  assert.equal(left.dock, "edge-left");
  assert.equal(left.x, EDGE_INSET);

  // Center-right snaps to right edge
  const right = snapToEdge(area, { x: 1100, y: 450, width: 240, height: 42 });
  assert.equal(right.dock, "edge-right");
  assert.equal(right.x, 1440 - 240 - EDGE_INSET);

  // Near top edge snaps to top edge
  const top = snapToEdge(area, { x: 400, y: 120, width: 240, height: 42 });
  assert.equal(top.dock, "edge-top");
  assert.equal(top.y, area.y + EDGE_INSET);

  // Near bottom edge snaps to bottom edge
  const bottom = snapToEdge(area, { x: 500, y: 780, width: 240, height: 42 });
  assert.equal(bottom.dock, "edge-bottom");
  assert.equal(bottom.y, area.y + area.height - 42 - EDGE_INSET);

  // Dragging into any corner MUST snap to an edge (never corner-*)
  for (const rect of [
    { x: 1190, y: 30, width: 240, height: 42 },
    { x: 5, y: 30, width: 240, height: 42 },
    { x: 1190, y: 840, width: 240, height: 42 },
    { x: 5, y: 840, width: 240, height: 42 },
  ]) {
    const res = snapToEdge(area, rect);
    assert.ok(
      ["edge-top", "edge-bottom", "edge-left", "edge-right"].includes(res.dock),
      `expected pure edge dock, got ${res.dock}`,
    );
  }

  // Anti-flicker invariant: expanding a right-edge vertical pill (18x42) to 300x42
  // keeps its right edge glued to rightX - EDGE_INSET and is a 100% geometric subset!
  const bounds = new BarBounds();
  const mockScreen = { getDisplayMatching: () => ({ bounds: area, workArea: area }) };
  const snappedRight = bounds.snap(mockScreen, { x: 1180, y: 400, width: 240, height: 42 });
  assert.equal(snappedRight.dock, "edge-right");
  const dockedPill = bounds.fit(mockScreen, snappedRight, { width: 18, height: 42 });
  assert.equal(dockedPill.x + dockedPill.width, area.x + area.width - EDGE_INSET);
  const expanded = bounds.fit(mockScreen, dockedPill, { width: 300, height: 42 });
  assert.equal(expanded.x + expanded.width, area.x + area.width - EDGE_INSET);
  assert.equal(expanded.y, dockedPill.y);
  assert.equal(expanded.height, dockedPill.height);
});

test("Codex Subscription keeps activeTurn stable against background noise during Thinking", async () => {
  const { Subscription } = require("../app/codex");
  const statuses = [];
  let doneCount = 0;
  let missedCount = 0;
  class FakeServer {
    async account() { return true; }
    async request(method) {
      if (method === "model/list") {
        return { data: [{ model: "gpt-6.1-terra", inputModalities: ["text", "image"] }] };
      }
      if (method === "thread/start") return { thread: { id: "th_1" } };
      if (method === "turn/start") return { turn: { id: "turn_1" } };
      return {};
    }
    send() {}
    close() {}
  }
  const sub = new Subscription(
    null,
    {
      localVoice: true,
      model: "gpt-6.1-terra",
      status: (s) => statuses.push(s),
      frame: async () => "data:image/jpeg;base64,AAAA",
      arm: () => {},
      cancel: () => {},
      done: () => doneCount++,
      missed: () => missedCount++,
      error: () => {},
      act: async () => "ok",
    },
    FakeServer,
  );
  try {
    await sub.ready;
    await sub.ask("帮我看一下屏幕");
    assert.equal(sub.activeTurn, true);
    const before = statuses.length;
    // Simulate ambient room noise while Codex is Thinking: must NOT flash Listening…
    sub.speech.start();
    assert.equal(statuses.length, before);
    assert.equal(doneCount, 0);
    assert.equal(missedCount, 0);
  } finally {
    sub.close();
  }
});

test("speech front-end detects normal/soft voice and normalizes quiet PCM16 clips", () => {
  const { isLoud, normalizePcm16 } = require("../app/speech");
  const { setOption } = require("../app/options");

  // Soft conversational speech (amplitude ~260) should now be heard clearly
  const soft = Buffer.alloc(960);
  for (let i = 0; i < soft.length; i += 2) {
    soft.writeInt16LE(Math.round(Math.sin(i / 6) * 280), i);
  }
  assert.equal(isLoud(soft), true);

  // Quiet background silence (amplitude ~30) stays rejected
  const quiet = Buffer.alloc(960);
  for (let i = 0; i < quiet.length; i += 2) {
    quiet.writeInt16LE(Math.round(Math.sin(i / 6) * 30), i);
  }
  assert.equal(isLoud(quiet), false);

  // normalizePcm16 boosts soft speech cleanly without boosting pure silence
  const boosted = normalizePcm16(soft);
  let peakBoosted = 0;
  for (let i = 0; i < boosted.length; i += 2) {
    peakBoosted = Math.max(peakBoosted, Math.abs(boosted.readInt16LE(i)));
  }
  assert.ok(peakBoosted >= 1000);
  assert.equal(normalizePcm16(quiet), quiet);

  // edgeDock preference option is accepted
  assert.equal(setOption({}, "edgeDock", true).edgeDock, true);

  // Fast end-of-speech VAD submits within 14 quiet blocks (280ms) even with mild room noise
  const { Speech } = require("../app/speech");
  let submitted = 0;
  const speech = new Speech(
    () => {},
    () => submitted++,
    null,
    16000,
  );
  speech.useLocalTranscription(async () => "打开微信");
  const makeTone = (amp) => {
    const buf = Buffer.alloc(640);
    for (let i = 0; i < buf.length; i += 2) {
      buf.writeInt16LE(Math.round(Math.sin(i / 4) * amp), i);
    }
    return buf;
  };
  // 15 blocks (300ms) of speech at amplitude 1800, followed by 15 blocks (300ms) of mild room hum at 240
  for (let i = 0; i < 15; i++) speech.push(makeTone(1800));
  for (let i = 0; i < 15; i++) speech.push(makeTone(240));
  assert.equal(submitted, 1);
});

test("strict provider API key validation blocks cross-vendor key mixing", () => {
  const { validateProviderKey } = require("../app/cn-presets");
  const geminiKey = "AIza" + "X".repeat(35);
  const deepseekKey = "sk-" + "x".repeat(28);
  const openaiProjKey = "sk-proj-" + "x".repeat(28);
  const claudeKey = "sk-ant-" + "x".repeat(28);
  const zhipuKey = "a".repeat(32) + "." + "B".repeat(16);
  const doubaoKey = "123e4567-e89b-12d3-a456-426614174000";

  // Gemini only accepts Gemini keys; rejects DeepSeek, OpenAI, Claude, Zhipu, Doubao
  assert.equal(validateProviderKey("Google", geminiKey).ok, true);
  assert.equal(validateProviderKey("Google", deepseekKey).ok, false);
  assert.match(validateProviderKey("Google", deepseekKey).message, /密钥不匹配/);
  assert.equal(validateProviderKey("Google", openaiProjKey).ok, false);
  assert.equal(validateProviderKey("Google", claudeKey).ok, false);
  assert.equal(validateProviderKey("Google", zhipuKey).ok, false);
  assert.equal(validateProviderKey("Google", doubaoKey).ok, false);

  // DeepSeek / Kimi / Qwen accept standard sk- keys, reject Gemini / Claude / OpenAI sk-proj- / Zhipu / Doubao
  for (const id of ["deepseek", "kimi", "qwen"]) {
    assert.equal(validateProviderKey(id, deepseekKey).ok, true);
    assert.equal(validateProviderKey(id, geminiKey).ok, false);
    assert.equal(validateProviderKey(id, claudeKey).ok, false);
    assert.equal(validateProviderKey(id, openaiProjKey).ok, false);
    assert.equal(validateProviderKey(id, zhipuKey).ok, false);
    assert.equal(validateProviderKey(id, doubaoKey).ok, false);
  }

  // Claude only accepts sk-ant- or sk-or- keys
  assert.equal(validateProviderKey("claude", claudeKey).ok, true);
  assert.equal(validateProviderKey("claude", geminiKey).ok, false);
  assert.equal(validateProviderKey("claude", deepseekKey).ok, false);

  // Zhipu only accepts ID.Secret format
  assert.equal(validateProviderKey("zhipu", zhipuKey).ok, true);
  assert.equal(validateProviderKey("zhipu", deepseekKey).ok, false);
  assert.equal(validateProviderKey("zhipu", geminiKey).ok, false);

  // Doubao accepts UUID format, rejects sk- / AIza / Zhipu
  assert.equal(validateProviderKey("doubao", doubaoKey).ok, true);
  assert.equal(validateProviderKey("doubao", deepseekKey).ok, false);
  assert.equal(validateProviderKey("doubao", geminiKey).ok, false);
  assert.equal(validateProviderKey("doubao", zhipuKey).ok, false);
});

test("ReaDive China-direct vision presets resolve aliases and env keys", () => {
  const presets = listPresets();
  assert.ok(presets.length >= 7);
  assert.equal(getPreset("kimi").baseUrl, "https://api.moonshot.cn/v1");
  assert.equal(getPreset("moonshot").id, "kimi");
  assert.equal(getPreset("bailian").id, "qwen");
  assert.equal(getPreset("glm").id, "zhipu");
  assert.equal(getPreset("mimo").id, "xiaomi");
  assert.equal(getPreset("xiaoai").baseUrl, "https://api.xiaomimimo.com/v1");
  assert.equal(getPreset("local").id, "ollama");
  assert.equal(
    listCloudPresets().some((p) => p.id === "ollama"),
    false,
  );

  const resolved = resolvePresetFromEnv({ MOONSHOT_API_KEY: "sk-kimi-test" });
  assert.equal(resolved.preset.id, "kimi");
  assert.equal(resolved.key, "sk-kimi-test");
  assert.equal(resolved.model, "kimi-k2.5");
});

test("ReaDive Chinese local commands and domestic app allowlist", () => {
  assert.equal(withoutCommandPrefix("Hey ReaDive, open Chrome"), "open Chrome");
  assert.equal(withoutCommandPrefix("你好，瑞潜，打开微信"), "打开微信");

  assert.deepEqual(local("打开微信", "zh-Hans"), {
    action: "open",
    text: "wechat",
  });
  assert.deepEqual(local("帮我打开飞书软件", "zh-Hans"), {
    action: "open",
    text: "feishu",
  });
  assert.deepEqual(local("打开剪映", "zh-Hans"), {
    action: "open",
    text: "jianying",
  });
  assert.deepEqual(local("打开下载目录", "zh-Hans"), {
    action: "open",
    text: "downloads",
  });
  assert.deepEqual(local("输入 你好世界", "zh-Hans"), {
    action: "type",
    text: "你好世界",
  });
  assert.deepEqual(local("标注 发送按钮", "zh-Hans"), {
    action: "label",
    text: "发送按钮",
    x: 500,
    y: 400,
  });
  assert.deepEqual(local("向下滚一点", "zh-Hans"), {
    action: "scroll",
    dy: 600,
  });
  assert.deepEqual(local("复制", "zh-Hans"), {
    action: "press",
    text: "primary+c",
  });

  const validated = validate([{ action: "open", text: "微信", effect: "none" }]);
  assert.equal(validated[0].text, "wechat");
});

test("ReaDive Chinese high-risk action safety guard catches domestic actions", () => {
  assert.equal(named("确认转账"), "pay");
  assert.equal(named("发红包"), "pay");
  assert.equal(named("立即支付"), "pay");
  assert.equal(named("彻底删除"), "delete");
  assert.equal(named("清空聊天记录"), "delete");
  assert.equal(named("解散群"), "delete");
  assert.equal(named("发朋友圈"), "send");
  assert.equal(named("群发消息"), "send");
  assert.equal(named("同意并继续"), "agree");

  assert.equal(
    cost(
      { action: "press", text: "enter", effect: "none" },
      { app: { id: "com.tencent.WeWorkMac" }, platform: "darwin" },
    ),
    null,
  );
  assert.equal(
    cost(
      { action: "press", text: "enter", effect: "none" },
      { app: { id: "com.tencent.wecom" }, platform: "darwin" },
    ),
    "send",
  );
  assert.equal(
    cost(
      { action: "press", text: "enter", effect: "none" },
      { app: { id: "com.tencent.workbuddy" }, platform: "darwin" },
    ),
    "send",
  );
});

test("ReaDive Chinese clipboard lossless paste saves, pastes, and restores", async () => {
  assert.equal(hasNonAscii("hello 123"), false);
  assert.equal(hasNonAscii("你好 ReaDive"), true);

  let clipboard = "原始内容";
  const events = [];
  const ok = await pasteTextSafely("测试中文输入", {
    platform: "darwin",
    delay: async () => {},
    exec: async (file, _args, input) => {
      if (file.endsWith("pbpaste")) {
        events.push("read");
        return clipboard;
      }
      if (file.endsWith("pbcopy")) {
        events.push("write:" + input);
        clipboard = input;
        return "";
      }
      throw Error("unexpected exec " + file);
    },
    sendPaste: async () => {
      events.push("paste:" + clipboard);
    },
  });

  assert.equal(ok, true);
  assert.deepEqual(events, [
    "read",
    "write:测试中文输入",
    "paste:测试中文输入",
    "write:原始内容",
  ]);
  assert.equal(clipboard, "原始内容");
});

test("ReaDive CLI supports --preset for domestic vision models and Ollama", () => {
  const parsed = parse(["--preset", "kimi", "帮我打开微信"]);
  assert.equal(parsed.preset, "kimi");
  assert.equal(parsed.request, "帮我打开微信");

  const kimi = selectProvider(
    { preset: "kimi" },
    { MOONSHOT_API_KEY: "sk-kimi-123" },
  );
  assert.equal(kimi.id, "custom");
  assert.equal(kimi.preset, "kimi");
  assert.equal(kimi.model, "kimi-k2.5");
  assert.equal(kimi.options.baseUrl, "https://api.moonshot.cn/v1");

  const ollama = selectProvider({ preset: "ollama" }, {});
  assert.equal(ollama.preset, "ollama");
  assert.equal(ollama.model, "qwen3-vl:2b-instruct");
  assert.equal(ollama.options.baseUrl, "http://127.0.0.1:11434/v1");
});

test("ReaDive MCP Server handles protocol, screenshot, safety guard, and stdio", async () => {
  const actions = [];
  const fakeScreen = {
    bounds: async () => ({ x: 0, y: 0, width: 1440, height: 900 }),
    cursor: async () => ({ x: 100, y: 200 }),
    frame: async () => "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    crop: async () => "data:image/png;base64,iVBORw0KGgo=",
  };
  const fakeRunner = {
    act: async (steps) => {
      actions.push(...steps);
      return "";
    },
  };

  const server = createMcpServer({
    platform: "darwin",
    env: { MOONSHOT_API_KEY: "sk-test" },
    screen: fakeScreen,
    runner: fakeRunner,
  });

  // 1. initialize
  const init = await server.handleMessage({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05" },
  });
  assert.equal(init.result.serverInfo.name, "readive-mcp");
  assert.equal(init.result.protocolVersion, "2024-11-05");

  // 2. tools/list
  const listed = await server.handleMessage({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
  });
  assert.equal(listed.result.tools.length, 10);

  // 3. desktop_screenshot returns MCP image + metadata
  const shot = await server.callTool("desktop_screenshot");
  assert.equal(shot.content[0].type, "image");
  assert.equal(shot.content[0].mimeType, "image/jpeg");

  // 4. desktop_click blocks Chinese high-risk button without confirm
  const blocked = await server.callTool("desktop_click", {
    x: 500,
    y: 600,
    target_label: "确认转账",
  });
  assert.equal(blocked.isError, true);
  assert.match(blocked.content[0].text, /安全护栏已拦截/);
  assert.equal(actions.length, 0);

  // 5. desktop_click executes when confirm: true
  const allowed = await server.callTool("desktop_click", {
    x: 500,
    y: 600,
    target_label: "确认转账",
    confirm: true,
  });
  assert.equal(allowed.isError, undefined);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].action, "click");

  // 6. desktop_open_app opens Chinese alias
  await server.callTool("desktop_open_app", { app: "微信" });
  assert.equal(actions[1].action, "open");
  assert.equal(actions[1].text, "wechat");

  // 7. desktop_doctor includes WorkBuddy & AntiGravity MCP config
  const doc = await server.callTool("desktop_doctor");
  const parsedDoc = JSON.parse(doc.content[0].text);
  assert.match(parsedDoc.mcpConfigs.workbuddy.configPath, /\.workbuddy/);
  assert.match(
    parsedDoc.mcpConfigs.antigravity.configPath,
    /\.gemini.*mcp_config\.json$/,
  );
  assert.match(parsedDoc.mcpConfigs.codex.toml, /\[mcp_servers\.readive\]/);
  assert.ok(parsedDoc.mcpConfigs.generic.json.mcpServers.readive);
  assert.equal(
    parsedDoc.presets.find((p) => p.id === "kimi").configured,
    true,
  );

  // 8. stdio newline JSON-RPC round-trip
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const chunks = [];
  stdout.on("data", (c) => chunks.push(c.toString("utf8")));
  server.startStdio({ stdin, stdout });
  stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 9, method: "ping" }) + "\n");
  await new Promise((r) => setTimeout(r, 30));
  const reply = JSON.parse(chunks.join("").trim());
  assert.deepEqual(reply, { jsonrpc: "2.0", id: 9, result: {} });
});

test("hotkey supports solo F-keys and macOS left/right sided modifiers", async () => {
  const {
    Hotkey,
    parse,
    labels,
    createMacModifierWatcher,
    MAC_SIDED_MODIFIERS,
  } = require("../app/hotkey");

  // 1. Parse & labels distinguish left vs right modifiers on macOS
  assert.deepEqual(parse("RightOption", "darwin"), {
    keys: [],
    key: null,
    nativeMods: ["RightOption"],
  });
  assert.deepEqual(labels("RightOption", "darwin"), ["右 ⌥ Option"]);
  assert.deepEqual(labels("LeftOption", "darwin"), ["左 ⌥ Option"]);
  assert.deepEqual(labels("RightCommand", "darwin"), ["右 ⌘ Command"]);
  assert.deepEqual(labels("RightCommand+RightOption", "darwin"), [
    "右 ⌘",
    "右 ⌥",
  ]);
  // Standalone function keys work cross-platform
  assert.deepEqual(parse("F8", "darwin"), { keys: [], key: "F8" });
  assert.deepEqual(parse("F8", "win32"), { keys: [], key: "F8" });
  assert.deepEqual(labels("F8", "darwin"), ["F8"]);
  // macOS sided modifiers are rejected on Windows, and ambiguous solo "Control" stays rejected
  assert.equal(parse("RightOption", "win32"), null);
  assert.equal(parse("Control", "darwin"), null);
  assert.equal(parse("Space", "darwin"), null);

  // 2. Native macOS watcher: solo RightOption triggers, LeftOption does NOT
  let flags = 0;
  let t = 1000;
  let sinceOther = 10;
  let triggers = 0;
  const api = {
    modifierFlags: () => flags,
    secondsSinceOtherInput: () => sinceOther,
  };
  const watcher = createMacModifierWatcher(["RightOption"], () => triggers++, {
    api,
    now: () => t,
    autoStart: false,
  });

  // Tap RightOption (mask 0x0040) cleanly for 120ms -> fires once
  flags = MAC_SIDED_MODIFIERS.RightOption.mask;
  watcher.poll();
  t += 120;
  flags = 0;
  watcher.poll();
  assert.equal(triggers, 1);

  // Tap LeftOption (mask 0x0020) -> must NOT trigger RightOption watcher
  t += 200;
  flags = MAC_SIDED_MODIFIERS.LeftOption.mask;
  watcher.poll();
  t += 100;
  flags = 0;
  watcher.poll();
  assert.equal(triggers, 1);

  // Hold RightOption + press another key (sinceOther drops below elapsed) -> must NOT trigger
  t += 200;
  flags = MAC_SIDED_MODIFIERS.RightOption.mask;
  watcher.poll();
  t += 80;
  sinceOther = 0.01;
  watcher.poll();
  t += 40;
  flags = 0;
  watcher.poll();
  assert.equal(triggers, 1);

  // Hold RightOption longer than 750ms -> must NOT trigger
  sinceOther = 10;
  t += 200;
  flags = MAC_SIDED_MODIFIERS.RightOption.mask;
  watcher.poll();
  t += 900;
  flags = 0;
  watcher.poll();
  assert.equal(triggers, 1);

  // 3. Dual-sided chord RightCommand+RightOption
  let chordTriggers = 0;
  const chordWatcher = createMacModifierWatcher(
    ["RightCommand", "RightOption"],
    () => chordTriggers++,
    { api, now: () => t, autoStart: false },
  );
  // Pressing only RightOption does not trigger
  t += 200;
  flags = MAC_SIDED_MODIFIERS.RightOption.mask;
  chordWatcher.poll();
  t += 80;
  flags = 0;
  chordWatcher.poll();
  assert.equal(chordTriggers, 0);
  // Pressing both RightCommand + RightOption and releasing triggers once
  t += 200;
  flags = MAC_SIDED_MODIFIERS.RightCommand.mask;
  chordWatcher.poll();
  t += 40;
  flags =
    MAC_SIDED_MODIFIERS.RightCommand.mask |
    MAC_SIDED_MODIFIERS.RightOption.mask;
  chordWatcher.poll();
  t += 60;
  flags = MAC_SIDED_MODIFIERS.RightCommand.mask;
  chordWatcher.poll();
  t += 30;
  flags = 0;
  chordWatcher.poll();
  assert.equal(chordTriggers, 1);

  // 4. Hotkey switches cleanly between globalShortcut and macOS native watcher
  const held = new Map();
  let stoppedWatchers = 0;
  const gs = {
    register: (k, fn) => !held.has(k) && !!held.set(k, fn),
    unregister: (k) => held.delete(k),
    isRegistered: (k) => held.has(k),
  };
  const hotkey = new Hotkey(gs, () => {}, {
    platform: "darwin",
    run: async () => ({ stdout: JSON.stringify({ AppleSymbolicHotKeys: {} }) }),
    createWatcher: (mods, cb) => ({
      mods,
      cb,
      stop: () => stoppedWatchers++,
    }),
  });
  assert.equal(await hotkey.start(), "Control+Space");
  assert.ok(held.has("Control+Space"));
  assert.deepEqual(await hotkey.change("RightOption"), {
    value: "RightOption",
  });
  assert.equal(held.size, 0);
  assert.ok(hotkey.nativeWatcher);
  hotkey.pause();
  assert.equal(stoppedWatchers, 1);
  assert.equal(hotkey.nativeWatcher, null);
  hotkey.resume();
  assert.ok(hotkey.nativeWatcher);
  assert.deepEqual(await hotkey.change("F8"), { value: "F8" });
  assert.equal(stoppedWatchers, 2);
  assert.ok(held.has("F8"));
  hotkey.stop();
});
