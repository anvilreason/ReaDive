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
      shortName: "智谱 GLM-4V",
      badge: "Flash 视觉档免费",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
      defaultModel: "glm-4.6v-flash",
      visionModels: ["glm-4.6v-flash", "glm-4v-flash", "glm-4v-plus-0111"],
      envKey: "ZHIPU_API_KEY",
      altEnvKeys: ["GLM_API_KEY"],
      keyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
      note: "智谱 Flash 系列视觉模型提供免费调用额度，零门槛体验。",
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
      name: "豆包视觉（火山方舟）",
      shortName: "豆包视觉",
      badge: "字节国内高速",
      baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      defaultModel: "doubao-1-5-vision-pro-32k-250115",
      visionModels: ["doubao-1-5-vision-pro-32k-250115"],
      envKey: "ARK_API_KEY",
      altEnvKeys: ["DOUBAO_API_KEY"],
      keyUrl: "https://console.volcengine.com/ark",
      note: "支持火山方舟模型 ID 或推理接入点（ep-xxx）。",
      requiresKey: true,
    },
    {
      id: "deepseek",
      name: "DeepSeek（多模态直连）",
      shortName: "DeepSeek",
      badge: "低成本直连",
      baseUrl: "https://api.deepseek.com/v1",
      defaultModel: "deepseek-flash",
      visionModels: ["deepseek-flash"],
      envKey: "DEEPSEEK_API_KEY",
      altEnvKeys: [],
      keyUrl: "https://platform.deepseek.com/api_keys",
      note: "仅支持具备图像输入能力的多模态模型，纯文本模型无法看屏。",
      requiresKey: true,
    },
    {
      id: "xiaomi",
      name: "小爱 / 小米 MiMo",
      shortName: "小米小爱",
      badge: "小米开放平台",
      baseUrl: "https://api.xiaomimimo.com/v1",
      defaultModel: "mimo-v2.6-pro",
      visionModels: ["mimo-v2.6-pro", "mimo-v2.6-flash"],
      envKey: "MIMO_API_KEY",
      altEnvKeys: ["XIAOMI_API_KEY"],
      keyUrl: "https://platform.xiaomimimo.com/",
      note: "登录小米 MiMo 开放平台获取 API Key，按你自己的 Token 额度计费。",
      requiresKey: true,
    },
    {
      id: "claude",
      name: "Claude（OpenRouter / 兼容中转）",
      shortName: "Claude",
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
      note: "默认通过 OpenRouter 兼容接口直连 Claude 视觉模型，也可替换为任意兼容中转地址。",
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
      xiaoai: "xiaomi",
      local: "ollama",
    };
    const target = alias[normalized] || normalized;
    return CN_PRESETS.find((p) => p.id === target) || null;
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
    readPresetKey,
    resolvePresetFromEnv,
  };
});
