# Codex Router IDE Extension (for Antigravity IDE)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Antigravity IDE](https://img.shields.io/badge/Antigravity%20IDE-2.9.0%2B-blueviolet)](#requirements)

**English** | [Tiếng Việt](README.vi.md)

A VS Code extension (`.vsix`) for **Antigravity IDE 2.9.0+** **and** a native **MCP App UI plugin** for **Antigravity Desktop (2.0)** that lets the Antigravity agent automatically delegate heavy read, search, analysis, review, and drafting tasks to **Codex CLI** (**read-only** by default) to save your Antigravity quota, paired with a bilingual control panel to toggle switches and monitor both quotas in real time.

Repository: [beeknoee/codex-router-ide-extension](https://github.com/beeknoee/codex-router-ide-extension) · Inspired by and built on core scripts from [beeknoee/codex-router](https://github.com/beeknoee/codex-router) (MIT).

<p align="center">
  <img src="docs/preview-en.png" alt="Codex Router Sidebar Control Panel" width="360" />
</p>

## Key Features

- **`codex_delegate` MCP Tool (stdio):** Automatically registered for the Antigravity agent via the bundled plugin (`contributes.antigravityPlugins`, auto-synced to `~/.gemini/config/plugins/codex-router/` on activation so it works across all workspaces). Accepts `tier` (`easy` | `medium` | `hard`), `prompt`, `task`, and `cwd`. **Exposes no parameter to enable file writes.**
- **Automatic Delegation Rules (`rules/AGENTS.md`):** Guides the agent to offload read/analysis/drafting work (> ~3k tokens), pick the right difficulty tier, batch related questions to amortize the ~20k-token fixed input overhead, verify all Codex citations, and never include secrets in prompts.
- **Sidebar Control Panel (Webview):**
  - **Bilingual UI (`EN` / `VI`):** Automatically follows your IDE language (defaults to English globally) with a one-click `EN` / `VI` toggle in the panel header.
  - **Active Conversation Selector:** Displays real conversation titles and automatically tracks the most recently active chat.
  - **4 Switches:**
    - **Codex On / Off** *(global)*: Hard-disables delegation across all conversations.
    - **Codex Priority** *(per conversation)*: Injects an ephemeral reminder via the `PreInvocation` hook (once per turn at `invocationNum === 0`) when Codex is enabled, encouraging the agent to offload more work including `hard` tasks.
    - **Auto-pause ≤ 20%** *(global)*: Automatically pauses delegation when your 5-hour Codex quota drops to or below the reserve threshold (default `20%`), and resumes once the window resets. Turn off to use the full quota.
    - **Read / Write Mode** *(per conversation, Read-only by default)*: Only the user can enable Write mode (`-s workspace-write`). When enabled, it automatically upgrades models for safer edits (`gpt-6.2-astra` high for `hard`/`medium`, `gpt-6.2-sol` high for `easy`).
  - **Live Quota Bars (collapsible `▴` / `▾` + compact `Short` mode):**
    - Flashes the **Quota** label in yellow (≤ 20%) or red (≤ 10%) when either the 5-hour or Weekly window is running low.
    - **Codex:** Live 5-hour and Weekly limits (via `codex app-server`, with local `~/.codex/sessions` fallback), plan badge, clock timestamp, inline **Login / Logout** button, and a **banked quota reset counter (`0`, `1`, ...)** with confirmation popup to redeem reset credits directly.
    - **Antigravity:** 5-hour and Weekly limits for both Gemini and 3rd-party (`3P`) model groups (read from `agy usage --json`), cleanly handling epoch-1970 reset times as "not started yet".
  - **Real-time Codex Token Ledger:** Shows active Codex commands with a live elapsed-seconds timer and per-model usage stats from `~/.gemini/codex-router/ledger.jsonl` (fresh tokens = `max(0, input − cached) + output`, cached tokens, call count), filterable by current conversation or all.
- **Status Bar Indicator:** Compact live status (e.g. `Codex 5h 83%`, `Codex: Off`, `Codex: Paused`), with login/install hints when needed. Click to open the sidebar panel.

## Requirements

- **Antigravity IDE 2.9.0+** (tested on Windows 11; macOS/Linux not yet directly tested).
- **Node.js 18+** in `PATH`.
- **Codex CLI** installed and signed in:

```powershell
npm i -g @openai/codex
codex login
```

## Installation

### Antigravity IDE (from a `.vsix` package)

Download the latest `codex-router-0.4.2.vsix` from [Releases](https://github.com/beeknoee/codex-router-ide-extension/releases/latest), then install it:

```powershell
antigravity-ide --install-extension codex-router-0.4.2.vsix
```

Or inside Antigravity IDE: open **Extensions** → `...` → **Install from VSIX...** → select `codex-router-0.4.2.vsix`, then reload the IDE window to load the agent plugin and sidebar panel.

### Antigravity Desktop (2.0 — MCP App UI)

Copy the `plugins/codex-router` folder into `~/.gemini/config/plugins/codex-router` (if you already installed the `.vsix` in Antigravity IDE, it is synced there automatically):

```powershell
git clone https://github.com/beeknoee/codex-router-ide-extension.git
Copy-Item -Path .\codex-router-ide-extension\plugins\codex-router -Destination "$env:USERPROFILE\.gemini\config\plugins\codex-router" -Recurse -Force
```

Then open **Codex Router** directly in Antigravity Desktop from the right-hand Side Pane **`+`** menu or from the left sidebar.

### Build from source

```powershell
git clone https://github.com/beeknoee/codex-router-ide-extension.git
cd codex-router-ide-extension
npm install
npm run package
```

## Configuration

Open **Settings** and search for `Codex Router` (`codexRouter.*`):

- `codexRouter.language` (default `auto`): UI language (`auto` | `en` | `vi`; `auto` follows the IDE locale and defaults to English).
- `codexRouter.reservePercent` (default `20`): 5-hour Codex quota percentage reserved for manual use (`0` = never auto-pause).
- `codexRouter.easyModel`, `codexRouter.easyEffort` (default `gpt-6.1-terra`, `low`).
- `codexRouter.mediumModel`, `codexRouter.mediumEffort` (default `gpt-6.2-sol`, `medium`).
- `codexRouter.hardModel`, `codexRouter.hardEffort` (default `gpt-6.2-astra`, `high`).

## Data & Safety

All state flags and logs are stored locally under `~/.gemini/codex-router/`:

- `codex-off.txt` (`enabled` / `disabled` / `auto`)
- `codex-guard.txt` (`on` / `off`)
- `write-mode/<conversation-id>.txt` (`on` / `off`)
- `codex-priority/<conversation-id>.txt` (`on` / `off`)
- `ledger.jsonl`, `config.json`, `active-session.json`, `recent-sessions.json`

Security layers:

1. **Read-only by default:** `codex-delegate.mjs` always runs with `-s read-only` unless the user explicitly enables Write mode for that conversation. The MCP tool has no write-enable parameter.
2. **Workspace-scoped `cwd`:** The `PreToolUse` hook overrides `_session` and `_workspaces` with Antigravity's real values; the MCP server rejects any `cwd` outside `workspacePaths` or targeting `~/.gemini/codex-router`.
3. **Flag-tampering protection:** The `PreToolUse` hook blocks file-write tools and terminal commands targeting `~/.gemini/codex-router/`.
4. **Windows shell safety:** Sanitizes special shell characters (`" % & | < > ^` and backticks) when invoking `codex.cmd`; prompts are always piped via `stdin`.
5. **Privacy:** Prompts sent to Codex go through OpenAI. Delegation rules forbid passing secrets (`.env`, passwords, tokens, API keys) to Codex.

## Known Limitations

- **No Antigravity-vs-Codex token percentage:** Antigravity's `transcript.jsonl` does not record token counts, so the panel tracks Codex tokens and displays each side's quota bars separately.
- **No inline chat-box chips:** Antigravity IDE does not expose an API to inject controls into the chat input box; controls live in the Status Bar and Activity Bar sidebar instead.
- **Terminal-command flag guard is best-effort:** `PreToolUse` strictly blocks file-editing tools via normalized paths, while `run_command` checks the `CommandLine` string.
- **New conversations need 1 turn to appear:** The conversation dropdown reads `active-session.json` / `recent-sessions.json` written by hooks, so a brand-new conversation appears after its first message.
- **Codex quota freshness:** Quota numbers are read from `~/.codex/sessions`, reflecting the most recent Codex run on your machine.
- **Tested platform:** Built and verified on Windows 11 with Antigravity IDE 2.9.0; macOS and Linux have not yet been tested.

## License

[MIT](LICENSE) © 2026 beeknoee.
