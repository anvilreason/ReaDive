# ReaDive

**跨平台开源语音与视觉控电脑 AI 助手（国内免翻墙增强版 + 原生 MCP Server）**

> OpenAI 的 Skydive 语音控电脑很惊艳，但目前仅支持 macOS、需要海外网络环境，且需要每月 100 美元起的 ChatGPT Pro 订阅。  
> **ReaDive** 基于优秀的 MIT 开源项目 [Opensky](https://github.com/saadkamal/opensky) 深度中文重构，面向国内普通用户与 AI 工作流玩家打造：支持 **macOS / Windows / Linux**，开箱内置**国内免翻墙视觉大模型一键预设 + 本地 0 元离线 Ollama 方案 + 中文防乱码输入 + 中文高危安全护栏 + 原生 MCP Server（直连 WorkBuddy / Claude Code / Antigravity / Codex / Cursor）**。

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22.13-green.svg)](https://nodejs.org/)
[![Platform: macOS | Windows | Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-black.svg)](#快速开始)

---

## 为什么做 ReaDive？（相比官方 Skydive 与海外开源版的核心增量）

| 能力维度 | OpenAI 官方 Skydive | 海外开源原版 | **ReaDive（本项目）** |
|---|---|---|---|
| **平台支持** | 仅 macOS | macOS / Win / Linux | **macOS / Windows / Linux 全平台** |
| **使用成本** | 100 - 200 美元/月 Pro 订阅 | 需海外 API 或手动配本地 | **双轨自由选：本地 Ollama 真 0 元离线 / 国内视觉 API 按量几分钱或用免费额度** |
| **国内网络体验** | 需海外网络环境 | 默认首选海外 API | **内置 7 大国内直连与本地视觉预设（Kimi / 通义千问 / 智谱 / 硅基流动 / 豆包 / DeepSeek / Ollama），免翻墙一键填入** |
| **中文输入与国产软件** | 通用 | 模拟键入易受中文输入法干扰，仅列英文软件 | **非 ASCII 中文自动走剪贴板无损注入并还原原剪贴板；内置微信/飞书/钉钉/企业微信/剪映/WPS/QQ/豆包/WorkBuddy 零 Token 快捷直达** |
| **中文高危安全护栏** | 通用 | 基础多语关键词 | **强化中文金融与社媒高危拦截（转账/发红包/提现/立即支付/彻底删除/清空聊天记录/解散群/群发/发朋友圈），未确认自动阻断** |
| **AI Agent MCP 联动** | 封闭在 ChatGPT 内部 | 无原生 MCP Server | **原生 `readive-mcp`（纯 Node.js stdio），直接给 WorkBuddy / Claude Code / Antigravity / Cursor 装上“眼睛和手”** |

> **开源合规与透明声明**：ReaDive 严格遵循 MIT 协议，完整保留上游 [saadkamal/opensky](https://github.com/saadkamal/opensky) 的版权与开源许可声明，详细致谢与全部新增模块清单见 [`UPSTREAM_CREDITS.md`](./UPSTREAM_CREDITS.md)。

---

## 支持哪些模型？（国内外视觉大模型全兼容）

> **硬性要求**：控电脑需要 AI「看懂屏幕截图」，因此必须选择**带视觉理解能力（Vision / VLM）**的模型，纯文本模型无法看屏。

### 1. 国内免翻墙直连预设（开箱内置，无需海外网络）

| 预设 ID (`--preset`) | 平台 | 特点 | 推荐视觉模型 | 环境变量 |
|---|---|---|---|---|
| `kimi` | **Kimi（月之暗面）** | 国内直连 · 强视觉 | `kimi-k2.5` / `moonshot-v1-8k-vision-preview` | `MOONSHOT_API_KEY` |
| `qwen` | **通义千问（阿里云百炼）** | 国内直连 · 新用户免费额度 | `qwen3-vl-plus` / `qwen-vl-max-latest` | `DASHSCOPE_API_KEY` |
| `zhipu` | **智谱清言（GLM-4V）** | Flash 视觉档免费 | `glm-4.6v-flash` / `glm-4v-flash` | `ZHIPU_API_KEY` |
| `siliconflow` | **硅基流动（SiliconFlow）** | 聚合开源视觉模型 · 送额度 | `Qwen/Qwen2.5-VL-72B-Instruct` | `SILICONFLOW_API_KEY` |
| `doubao` | **豆包视觉（火山方舟）** | 字节国内高速 | `doubao-1-5-vision-pro-32k-250115` | `ARK_API_KEY` |
| `deepseek` | **DeepSeek（多模态）** | 低成本直连（仅多模态视觉版） | `deepseek-flash` | `DEEPSEEK_API_KEY` |
| `ollama` | **本地 Ollama** | **0 元纯离线 · 隐私不出电脑** | `qwen3-vl:2b-instruct` / `qwen3-vl:8b` | 无需 Key |

### 2. 海外主流模型（完整继承支持）

- **ChatGPT / Codex**：直接登录已有 ChatGPT 账号或填 OpenAI API Key
- **Google Gemini**：支持 Gemini 4 Live 实时音视频流与 Gemini API
- **OpenRouter / Claude / Vercel AI Gateway / 任意 OpenAI 兼容视觉接口**

---

## 快速开始

### 环境要求
- Node.js `>= 22.13.0`
- macOS / Windows / Linux

### 1. 克隆并安装依赖

```bash
git clone https://github.com/anvilreason/ReaDive.git
cd ReaDive
npm install
```

### 2. 三种使用方式

#### 方式 A：启动桌面图形界面（语音 + 悬浮栏 + 一键填入国内模型）

```bash
npm start
```

首次启动向导中选择 **「连接自定义服务器（国内免翻墙）」**，直接点击 **Kimi / 通义千问 / 智谱 / 硅基流动 / 豆包 / 本地 Ollama** 预设按钮，贴入 API Key 点连接即可。

#### 方式 B：命令行一键控电脑（Headless CLI）

```bash
# 例 1：使用 Kimi 国内直连视觉模型
export MOONSHOT_API_KEY="你的Kimi_API_Key"
npm run cli -- --preset kimi "帮我看看当前屏幕有什么报错"

# 例 2：使用智谱 GLM-4V 免费档
export ZHIPU_API_KEY="你的智谱_API_Key"
npm run cli -- --preset zhipu "打开微信"

# 例 3：纯本地 0 元离线（先安装 Ollama 并运行 ollama pull qwen3-vl:2b-instruct）
npm run cli -- --preset ollama "向下滚一点"
```

#### 方式 C：作为 MCP Server 接入 WorkBuddy / Claude Code / Antigravity / Cursor（强推）

> **说明**：像 **WorkBuddy（腾讯）**、**Claude Code**、**Antigravity**、**Cursor** 属于 AI Agent 客户端宿主，不是底层模型 API。通过 ReaDive 原生 **MCP Server**，你可以把 ReaDive 变成它们的“眼睛和手”！

先一键打印当前电脑的精确配置：

```bash
npm run mcp:config
```

1. **接入腾讯 WorkBuddy**：将上方输出的 JSON 写入 `~/.workbuddy/mcp.json`，重启 WorkBuddy 后在左侧「连接器」确认 `readive` 亮绿灯即可。
2. **接入 Claude Code**：直接复制运行上方打印出的 `claude mcp add readive -- ...` 命令。
3. **接入 Antigravity / Cursor**：将 `mcpServers.readive` 粘入对应的 `mcp.json` 即可。

**ReaDive MCP Server 提供的 10 个核心工具**：
- `desktop_screenshot`：截取当前主屏（返回 MCP 标准图片块 + 分辨率与鼠标坐标）
- `desktop_crop`：无损放大截取屏幕局部区域（0 - 1000 归一化坐标）
- `desktop_screen_info`：获取屏幕尺寸、指针坐标与已支持应用列表
- `desktop_click`：移动并点击/双击/右键（**内置中英文高危按钮拦截，未 `confirm: true` 自动拒绝对转账/删除/发送等按钮点击**）
- `desktop_type`：输入文本（中文自动剪贴板无损防乱码粘贴 + 还原剪贴板）
- `desktop_press`：执行跨平台快捷键（如 `primary+c`、`primary+v`、`enter`、`escape`）
- `desktop_scroll`：在指定位置或当前光标处滚动页面
- `desktop_open_app`：一键打开微信、飞书、钉钉、企业微信、剪映、WPS、QQ、WorkBuddy、豆包、Chrome、桌面、下载等
- `desktop_list_presets`：查看内置国内直连视觉模型预设与当前密钥状态
- `desktop_doctor`：一键环境体检与客户端配置生成

---

## 加入交流 · 孙睿彤 AI 创业俱乐部（2026 - 2027）

> 一个人闷头摸索很慢，一群实践者每天交流才走得更远。  
> 部署 **ReaDive** 或配置 **WorkBuddy / Claude Code / Antigravity MCP** 遇到问题，或想高频交流 **AI 与自媒体 / AI 剪辑 / Codex · Claude · Gemini 实战 / 一人公司与 AI OPC**，欢迎扫码添加微信（备注 **「俱乐部」** 咨询入群）：

<p align="center">
  <img src="./assets/ai-club-poster.jpg" alt="孙睿彤 AI 创业俱乐部 2026-2027 扫码加微信" width="460" />
</p>

---

## 环境体检与测试

```bash
# 一键环境与预设体检
npm run doctor

# 运行 ReaDive 专属单元测试
node --test test/readive.test.js

# 运行完整测试集
npm test
```

---

## 安全与权限说明

- **人工随时接管**：物理移动鼠标或按下 `Esc`，立刻中断正在执行的自动化动作；
- **中文高危二次确认**：涉及付款、转账、发红包、删除、清空聊天记录、解散群、群发、发布、授权安装等高危控件时默认拦截，需人工确认后放行；
- **macOS 权限提示**：需在「系统设置 → 隐私与安全性」中为 ReaDive（或运行 MCP 的终端/宿主应用）开启 **屏幕录制**、**辅助功能** 与 **麦克风** 权限。

---

## License & Credits

MIT License © 2026 [Saad Kamal & Opensky contributors](https://github.com/saadkamal/opensky), [Reason (anvilreason) & ReaDive contributors](https://github.com/anvilreason/ReaDive).  
详见 [`LICENSE`](./LICENSE) 与 [`UPSTREAM_CREDITS.md`](./UPSTREAM_CREDITS.md)。
