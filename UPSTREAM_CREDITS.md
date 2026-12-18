# Upstream Credits & License Attribution

**ReaDive** is an independent Chinese-enhanced & MCP-enabled open-source distribution forked from and built upon **[Opensky](https://github.com/saadkamal/opensky)** by **Saad Kamal and Opensky contributors**, licensed under the **MIT License**.

We deeply respect and appreciate the upstream Opensky team's foundational engineering on cross-platform desktop capture, native input synthesis, accessibility guards, and Electron packaging.

## Upstream Attribution

- **Project**: Opensky (`https://github.com/saadkamal/opensky`)
- **Author**: Saad Kamal and Opensky contributors
- **License**: MIT License (full copyright notice preserved in [`LICENSE`](./LICENSE))

## Original Additions & Refactoring in ReaDive

On top of the Opensky MIT core, **ReaDive** (`https://github.com/anvilreason/ReaDive`) introduces the following major additions designed for Chinese desktop users and modern AI Agent workflows:

1. **China-Direct Multimodal Vision Model Presets (`app/cn-presets.js`)**: One-click domestic OpenAI-compatible presets with zero proxy/VPN requirements — **Kimi (Moonshot)**, **Qwen-VL (Aliyun Bailian)**, **Zhipu GLM-4V (including Flash free tier)**, **SiliconFlow**, **Doubao Vision (Volcengine Ark)**, **DeepSeek Multimodal**, and **Local Ollama (0-cost offline)**, integrated into both the Desktop Setup UI and Headless CLI (`--preset`).
2. **Native MCP Server (`app/mcp/server.js`, `bin/readive-mcp.js`)**: Pure Node.js stdio JSON-RPC 2.0 Model Context Protocol server exposing 10 guarded desktop tools (`desktop_screenshot`, `desktop_crop`, `desktop_screen_info`, `desktop_click`, `desktop_type`, `desktop_press`, `desktop_scroll`, `desktop_open_app`, `desktop_list_presets`, `desktop_doctor`), enabling **WorkBuddy**, **Claude Code**, **Antigravity**, **Codex**, and **Cursor** to see and control your desktop directly.
3. **Chinese Lossless Clipboard Input (`app/cn-type.js`)**: Smart clipboard save-paste-restore fallback for non-ASCII / CJK text in headless CLI and MCP execution, preventing Chinese IME interception and character dropping in WeChat, Feishu, WPS, and browsers.
4. **Expanded Chinese High-Risk Action Safety Guard (`app/controls/cost.js`)**: Reinforced domestic financial, destructive, and messaging action detection (`转账`, `提现`, `发红包`, `确认付款`, `彻底删除`, `清空聊天记录`, `注销账号`, `解散群`, `群发`, `发朋友圈`, WeCom / QQ / WorkBuddy / Xiaohongshu / Douyin / Weibo).
5. **Chinese Domestic App Launcher & Quick Voice Commands (`app/commands.js`, `app/headless/open.js`)**: Built-in zero-token local launch and shortcuts for WeChat (`微信`), Feishu (`飞书`), DingTalk (`钉钉`), WeCom (`企业微信`), WPS, Jianying (`剪映`), QQ, Doubao (`豆包`), WorkBuddy, Cursor, and VS Code.

## Brand icons

Platform icons in `assets/brands/` come from [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT). All trademarks belong to their respective owners.
