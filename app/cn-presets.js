// ReaDive China-direct & local multimodal vision model presets.
// Shared by Electron Setup UI (browser global) and Node CLI / MCP Server (CommonJS).
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.ReaDivePresets = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const CN_PRESETS = [
    {
      id: "kimi",
      name: "Kimi（月之暗面）",
      shortName: "Kimi",
      badge: "国内直连 · 强视觉",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "kimi-k2.5",
      visionModels: ["kimi-k2.5", "moonshot-v1-8k-vision-preview"],
      envKey: "MOONSHOT_API_KEY",
      altEnvKeys: ["KIMI_API_KEY"],
      keyUrl: "https://platform.moonshot.cn/console/api-keys",
      note: "国内免翻墙直连，需选用带视觉理解能力的模型（如 kimi-k2.5）。",
      requiresKey: true,
    },
    {
      id: "qwen",
      name: "通义千问（阿里云百炼）",
      shortName: "通义千问",
      badge: "国内直连 · 免费额度",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      defaultModel: "qwen3-vl-plus",
      visionModels: ["qwen3-vl-plus", "qwen-vl-max-latest", "qwen-vl-plus"],
      envKey: "DASHSCOPE_API_KEY",
      altEnvKeys: ["QWEN_API_KEY"],
      keyUrl: "https://bailian.console.aliyun.com/",
      note: "阿里云百炼 OpenAI 兼容接口，新用户自带免费视觉额度。",
      requiresKey: true,
    },
    {
      id: "zhipu",
      name: "智谱清言（GLM-4V）",
      shortName: "智谱清言",
      badge: "Flash 视觉档免费",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
      defaultModel: "glm-4.6v-flash",
      visionModels: ["glm-4.6v-flash", "glm-4v-flash", "glm-4v-plus-0111"],
      envKey: "ZHIPU_API_KEY",
      altEnvKeys: ["GLM_API_KEY"],
      keyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
      note: "智谱开放平台密钥格式为 ID.Secret（含英文点号），Flash 视觉档提供免费额度。",
      requiresKey: true,
    },
    {
      id: "siliconflow",
      name: "硅基流动（SiliconFlow）",
      shortName: "硅基流动",
      badge: "聚合多模型 · 送额度",
      baseUrl: "https://api.siliconflow.cn/v1",
      defaultModel: "Qwen/Qwen2.5-VL-72B-Instruct",
      visionModels: [
        "Qwen/Qwen2.5-VL-72B-Instruct",
        "Qwen/Qwen2.5-VL-7B-Instruct",
      ],
      envKey: "SILICONFLOW_API_KEY",
      altEnvKeys: [],
      keyUrl: "https://cloud.siliconflow.cn/account/ak",
      note: "国内高速聚合平台，注册即送体验额度，支持多款开源视觉大模型。",
      requiresKey: true,
    },
    {
      id: "doubao",
      name: "豆包（火山方舟）",
      shortName: "豆包",
      badge: "字节国内高速",
      baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      defaultModel: "doubao-1-5-vision-pro-32k-250115",
      visionModels: ["doubao-1-5-vision-pro-32k-250115"],
      envKey: "ARK_API_KEY",
      altEnvKeys: ["DOUBAO_API_KEY"],
      keyUrl: "https://console.volcengine.com/ark",
      note: "火山方舟 API Key（UUID 格式），支持视觉模型 ID 或推理接入点（ep-xxx）。",
      requiresKey: true,
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      shortName: "DeepSeek",
      badge: "低成本直连",
      baseUrl: "https://api.deepseek.com/v1",
      defaultModel: "deepseek-flash",
      visionModels: ["deepseek-flash"],
      envKey: "DEEPSEEK_API_KEY",
      altEnvKeys: [],
      keyUrl: "https://platform.deepseek.com/api_keys",
      note: "DeepSeek 官方 API Key（sk- 开头），按你自己的 Token 额度计费。",
      requiresKey: true,
    },
    {
      id: "xiaomi",
      name: "小米 MiLM",
      shortName: "小米 MiLM",
      badge: "小米开放平台",
      baseUrl: "https://api.xiaomimimo.com/v1",
      defaultModel: "mimo-v2.6-pro",
      visionModels: ["mimo-v2.6-pro", "mimo-v2.6-flash"],
      envKey: "MIMO_API_KEY",
      altEnvKeys: ["XIAOMI_API_KEY", "MILM_API_KEY"],
      keyUrl: "https://platform.xiaomimimo.com/",
      note: "登录小米开放平台获取 MiLM / MiMo API Key，按你自己的 Token 额度计费。",
      requiresKey: true,
    },
    {
      id: "claude",
      name: "Claude（Claude Code）",
      shortName: "Claude（Claude Code）",
      badge: "视觉推理强",
      baseUrl: "https://openrouter.ai/api/v1",
      defaultModel: "anthropic/claude-haiku-5.5",
      visionModels: [
        "anthropic/claude-haiku-5.5",
        "anthropic/claude-sonnet-4.6",
      ],
      envKey: "CLAUDE_API_KEY",
      altEnvKeys: ["ANTHROPIC_API_KEY"],
      keyUrl: "https://openrouter.ai/settings/keys",
      note: "支持 Claude 专属密钥（sk-ant-... 或 OpenRouter sk-or-...），消耗你自己的额度。",
      requiresKey: true,
    },
    {
      id: "workbuddy",
      name: "WorkBuddy（腾讯混元 API）",
      shortName: "WorkBuddy",
      badge: "腾讯直连",
      baseUrl: "https://api.hunyuan.cloud.tencent.com/v1",
      defaultModel: "hunyuan-vision",
      visionModels: ["hunyuan-vision", "hunyuan-turbo-vision"],
      envKey: "HUNYUAN_API_KEY",
      altEnvKeys: ["WORKBUDDY_API_KEY"],
      keyUrl: "https://console.cloud.tencent.com/hunyuan/api-key",
      note: "使用腾讯混元 / WorkBuddy 对应 OpenAI 兼容 API Key 直连视觉模型。",
      requiresKey: true,
    },
    {
      id: "ollama",
      name: "本地 Ollama（0 元离线）",
      shortName: "本地 Ollama",
      badge: "0 元纯离线",
      baseUrl: "http://127.0.0.1:11434/v1",
      defaultModel: "qwen3-vl:2b-instruct",
      visionModels: ["qwen3-vl:2b-instruct", "qwen3-vl:8b"],
      envKey: null,
      altEnvKeys: [],
      keyUrl: "https://ollama.com/download",
      note: "无需 API Key、无需联网，先执行 ollama pull qwen3-vl:2b-instruct 即可 0 成本运行。",
      requiresKey: false,
    },
  ];

  function listPresets() {
    return CN_PRESETS.map((p) => ({ ...p, visionModels: [...p.visionModels] }));
  }

  function listCloudPresets() {
    return CN_PRESETS.filter((p) => p.requiresKey).map((p) => ({
      ...p,
      visionModels: [...p.visionModels],
    }));
  }

  function getPreset(id) {
    if (!id) return null;
    const normalized = String(id).trim().toLowerCase();
    const alias = {
      moonshot: "kimi",
      bailian: "qwen",
      dashscope: "qwen",
      aliyun: "qwen",
      glm: "zhipu",
      bigmodel: "zhipu",
      ark: "doubao",
      volcengine: "doubao",
      mimo: "xiaomi",
      milm: "xiaomi",
      xiaoai: "xiaomi",
      hunyuan: "workbuddy",
      local: "ollama",
    };
    const target = alias[normalized] || normalized;
    return CN_PRESETS.find((p) => p.id === target) || null;
  }

  function detectKeyVendor(rawKey) {
    const k = String(rawKey || "").trim();
    if (!k) return null;
    if (/^(?:AIza[0-9A-Za-z_-]{20,}|AQ\.[0-9A-Za-z_-]{20,})$/.test(k)) {
      return { id: "gemini", name: "AntiGravity（Gemini）" };
    }
    if (/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) {
      return { id: "claude", name: "Claude（Anthropic）" };
    }
    if (/^sk-or-(?:v1-)?[A-Za-z0-9_-]{20,}$/.test(k)) {
      return { id: "openrouter", name: "OpenRouter / Claude" };
    }
    if (/^sk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}$/.test(k)) {
      return { id: "openai", name: "Codex（OpenAI）" };
    }
    if (/^vck[_-][A-Za-z0-9_-]{16,}$/.test(k)) {
      return { id: "vercel", name: "Vercel AI Gateway" };
    }
    if (/^sk-tr-v1-[A-Za-z0-9_-]{16,}$/.test(k)) {
      return { id: "trustedrouter", name: "TrustedRouter" };
    }
    if (
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)
    ) {
      return { id: "doubao", name: "豆包（火山方舟）" };
    }
    if (/^[A-Za-z0-9]{16,}\.[A-Za-z0-9_-]{10,}$/.test(k) && !k.startsWith("AQ.")) {
      return { id: "zhipu", name: "智谱清言" };
    }
    if (/^sk-[A-Za-z0-9_-]{18,}$/.test(k)) {
      return { id: "sk-generic", name: "sk- 系列（OpenAI / DeepSeek / Kimi / 通义千问等）" };
    }
    return null;
  }

  /**
   * Strict per-provider API key validation: prevents pasting another vendor's key
   * (e.g. DeepSeek/OpenAI sk-... pasted into Gemini, or Gemini AIza... into DeepSeek).
   */
  function validateProviderKey(providerId, rawKey) {
    const key = String(rawKey || "").trim();
    if (!key) return { ok: false, empty: true, message: "请粘贴对应供应商的 API Key。" };
    if (/\s/.test(key) || /[^\x21-\x7e]/.test(key)) {
      return { ok: false, message: "API Key 不能包含空格或中文字符，请重新完整复制。" };
    }

    const norm = String(providerId || "").trim().toLowerCase();
    const target =
      {
        google: "gemini",
        antigravity: "gemini",
        api: "openai",
        codex: "openai",
        chatgpt: "openai",
        "claude-code": "claude",
        moonshot: "kimi",
        bailian: "qwen",
        dashscope: "qwen",
        glm: "zhipu",
        ark: "doubao",
        mimo: "xiaomi",
        milm: "xiaomi",
        hunyuan: "workbuddy",
      }[norm] || norm;

    const detected = detectKeyVendor(key);
    const mismatch = (expectedName, hint) => ({
      ok: false,
      detectedVendor: detected?.name || "",
      message: detected
        ? `密钥不匹配：你粘贴的是「${detected.name}」的密钥，不能用于「${expectedName}」。${hint}`
        : `密钥格式不符合「${expectedName}」要求。${hint}`,
    });

    if (target === "gemini") {
      if (detected?.id === "gemini") return { ok: true, vendor: "AntiGravity（Gemini）" };
      return mismatch("AntiGravity（Gemini）", "请粘贴 Google AI Studio 的 AIza... 或 AQ.... 密钥。");
    }
    if (target === "openai") {
      if (detected?.id === "openai" || detected?.id === "sk-generic") {
        return { ok: true, vendor: "Codex（ChatGPT / OpenAI）" };
      }
      return mismatch("Codex（ChatGPT / OpenAI）", "请粘贴 OpenAI 官方的 sk-... 或 sk-proj-... 密钥。");
    }
    if (target === "claude") {
      if (detected?.id === "claude" || detected?.id === "openrouter") {
        return { ok: true, vendor: "Claude（Claude Code）" };
      }
      return mismatch("Claude（Claude Code）", "请粘贴 Anthropic（sk-ant-...）或 OpenRouter（sk-or-...）的 Claude 密钥。");
    }
    if (target === "kimi" || target === "deepseek" || target === "qwen") {
      const label = { kimi: "Kimi", deepseek: "DeepSeek", qwen: "通义千问" }[target];
      if (detected?.id === "sk-generic") {
        return { ok: true, vendor: label };
      }
      return mismatch(label, `请粘贴 ${label} 官方控制台生成的 sk-... 密钥（不能混用 Gemini / Claude / OpenAI sk-proj- / 智谱 / 豆包密钥）。`);
    }
    if (target === "zhipu") {
      if (detected?.id === "zhipu") return { ok: true, vendor: "智谱清言" };
      return mismatch("智谱清言", "请粘贴智谱开放平台「ID.Secret」格式（中间含英文点号）的密钥。");
    }
    if (target === "doubao") {
      if (
        detected?.id === "doubao" ||
        (!detected && key.length >= 20 && !/^sk-/i.test(key) && !/^AIza/.test(key))
      ) {
        return { ok: true, vendor: "豆包" };
      }
      return mismatch("豆包", "请粘贴火山方舟（豆包）UUID 格式的 API Key，不能混用 sk- 或 AIza 密钥。");
    }
    if (target === "workbuddy") {
      if (
        detected &&
        ["gemini", "claude", "openrouter", "openai", "vercel", "trustedrouter", "zhipu"].includes(detected.id)
      ) {
        return mismatch("WorkBuddy", "请粘贴 WorkBuddy / 腾讯混元专属 API Key，不能混用其他平台密钥。");
      }
      if (key.length < 16) return mismatch("WorkBuddy", "请粘贴完整的 WorkBuddy / 腾讯混元 API Key。");
      return { ok: true, vendor: "WorkBuddy" };
    }
    if (target === "xiaomi") {
      if (
        detected &&
        ["gemini", "claude", "openrouter", "openai", "vercel", "trustedrouter", "zhipu", "doubao"].includes(detected.id)
      ) {
        return mismatch("小米 MiLM", "请粘贴小米开放平台 MiLM 专属 API Key，不能混用其他平台密钥。");
      }
      if (key.length < 16) return mismatch("小米 MiLM", "请粘贴完整的小米 MiLM API Key。");
      return { ok: true, vendor: "小米 MiLM" };
    }
    return key.length >= 8
      ? { ok: true }
      : { ok: false, message: "请输入完整的 API Key。" };
  }

  function readPresetKey(preset, env = process.env) {
    if (!preset || !preset.requiresKey) return "";
    const keys = [preset.envKey, ...(preset.altEnvKeys || [])].filter(Boolean);
    for (const k of keys) {
      if (env[k]) return env[k];
    }
    return "";
  }

  function resolvePresetFromEnv(env = process.env) {
    for (const preset of CN_PRESETS) {
      if (!preset.requiresKey) continue;
      const key = readPresetKey(preset, env);
      if (key) {
        return {
          preset,
          key,
          baseUrl: preset.baseUrl,
          model: env.READIVE_MODEL || env.OPENSKY_MODEL || preset.defaultModel,
        };
      }
    }
    return null;
  }

  return {
    CN_PRESETS,
    listPresets,
    listCloudPresets,
    getPreset,
    detectKeyVendor,
    validateProviderKey,
    readPresetKey,
    resolvePresetFromEnv,
  };
});
