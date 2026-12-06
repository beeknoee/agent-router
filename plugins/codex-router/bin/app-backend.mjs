// src/mcp-app-backend.mjs
import { randomUUID } from "node:crypto";
import { mkdirSync as mkdirSync3, readFileSync as readFileSync3, renameSync as renameSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname as dirname2, join as join4 } from "node:path";
import { fileURLToPath } from "node:url";

// src/i18n.ts
var HOST_STRINGS = {
  en: {
    statusTooltipInit: "Open Codex Router control panel",
    statusRunning: (n) => `$(sync~spin) Codex running (${n})`,
    statusDisabled: "Codex: Off",
    statusPausedPct: (pct) => `Codex: Paused (${pct}%)`,
    statusPaused: "Codex: Paused",
    statusMissing: " (Codex not installed)",
    statusLogin: " (not signed in)",
    tooltipTitle: "Codex Router \u2014 Click to open control panel",
    tooltipStateOff: "Status: Off (all conversations)",
    tooltipStateAuto: (reserve) => `Status: Auto-paused (5h quota \u2264 ${reserve}%)`,
    tooltipStateOn: "Status: Active",
    tooltipCodex5h: (pct) => `Codex 5h quota: ${pct}% left`,
    tooltipCodexWeek: (pct) => `Codex weekly quota: ${pct}% left`,
    tooltipMode: (write) => `Current chat mode: ${write ? "Write" : "Read-only"}`,
    tooltipPriorityOn: "Codex Priority: ON",
    noticeRefreshing: "Refreshing quotas and stats...",
    noticeRefreshed: "Updated with latest data.",
    noticeInvalidSession: "No valid conversation ID detected yet.",
    noticeOpeningLogin: "Opening browser to sign in to Codex...",
    confirmLogoutTitle: "Sign out of the current Codex CLI account?",
    confirmLogoutBtn: "Sign out",
    noticeLoggingOut: "Signing out of Codex CLI...",
    noticeCopiedLoginUrl: "Copied Codex login link to clipboard.",
    stateOffDone: "Disabled Codex delegation (all conversations).",
    stateOffFail: "Failed to save Codex off switch.",
    stateOffBlocked: (reserve) => `5h quota is \u2264 ${reserve}%. Turn off "Auto-pause \u2264 ${reserve}%" to keep using Codex.`,
    stateOnDone: "Re-enabled Codex delegation.",
    stateOnFail: "Failed to save Codex on switch.",
    guardFail: "Failed to save Codex auto-pause switch.",
    guardOn: (reserve) => `Enabled auto-pause when 5h quota \u2264 ${reserve}%.`,
    guardOff: "Disabled auto-pause: Codex will not pause on low quota.",
    writeFail: "Failed to save Codex Read/Write switch.",
    writeOn: "Write mode ON: Codex may edit project files in this conversation.",
    writeOff: "Switched Codex back to Read-only mode.",
    priorityFail: "Failed to save Codex Priority switch.",
    priorityOn: "Codex Priority ON: agent will delegate more tasks (including hard ones).",
    priorityOff: "Codex Priority OFF.",
    priorityDefaultFail: "Failed to save default Codex Priority setting.",
    priorityDefaultOn: "Default Codex Priority ON: all new chats will start with Priority enabled.",
    priorityDefaultOff: "Default Codex Priority OFF: new chats will start with Priority disabled.",
    writeDefaultFail: "Failed to save default Write mode setting.",
    writeDefaultOn: "Default Write mode ON: all new chats will start in Write mode.",
    writeDefaultOff: "Default Write mode OFF: new chats will start in Read-only mode.",
    loginSpawnErr: (err) => `Failed to launch codex login (${err}).`,
    loginRunErr: (err) => `Failed to run codex login: ${err}`,
    loginCancelled: "Cancelled Codex sign-in.",
    loginSuccess: "Signed in to Codex successfully.",
    loginFailMsg: (tail) => `Codex sign-in failed: ${tail}`,
    loginFailCode: (code) => `Codex sign-in failed (exit code ${code}).`,
    logoutRunErr: (err) => `Failed to run codex logout: ${err}`,
    logoutSuccess: "Signed out of Codex CLI.",
    logoutFailCode: (code) => `Sign-out failed (exit code ${code}).`,
    resetRunning: "Resetting Codex quota...",
    resetSuccess: "Codex quota reset successfully!",
    resetNothing: "No quota window is eligible for a reset right now.",
    resetNoCredit: "No banked quota resets available.",
    resetAlready: "This reset credit was already redeemed.",
    resetFail: (err) => err ? `Failed to reset Codex quota (${err}).` : "Failed to reset Codex quota.",
    agyReadErr: (detail) => detail ? `Could not read Antigravity quota (${detail})` : "Could not read Antigravity quota."
  },
  vi: {
    statusTooltipInit: "M\u1EDF b\u1EA3ng \u0111i\u1EC1u khi\u1EC3n Codex Router",
    statusRunning: (n) => `$(sync~spin) Codex \u0111ang ch\u1EA1y (${n})`,
    statusDisabled: "Codex: \u0110\xE3 t\u1EAFt",
    statusPausedPct: (pct) => `Codex: T\u1EA1m d\u1EEBng (${pct}%)`,
    statusPaused: "Codex: T\u1EA1m d\u1EEBng",
    statusMissing: " (ch\u01B0a c\xE0i Codex)",
    statusLogin: " (ch\u01B0a \u0111\u0103ng nh\u1EADp)",
    tooltipTitle: "Codex Router \u2014 B\u1EA5m \u0111\u1EC3 m\u1EDF b\u1EA3ng \u0111i\u1EC1u khi\u1EC3n",
    tooltipStateOff: "Tr\u1EA1ng th\xE1i: \u0110ang t\u1EAFt (m\u1ECDi h\u1ED9i tho\u1EA1i)",
    tooltipStateAuto: (reserve) => `Tr\u1EA1ng th\xE1i: T\u1EF1 t\u1EA1m d\u1EEBng (h\u1EA1n m\u1EE9c 5h \u2264 ${reserve}%)`,
    tooltipStateOn: "Tr\u1EA1ng th\xE1i: \u0110ang b\u1EADt",
    tooltipCodex5h: (pct) => `H\u1EA1n m\u1EE9c 5 gi\u1EDD Codex: c\xF2n ${pct}%`,
    tooltipCodexWeek: (pct) => `H\u1EA1n m\u1EE9c tu\u1EA7n Codex: c\xF2n ${pct}%`,
    tooltipMode: (write) => `Ch\u1EBF \u0111\u1ED9 h\u1ED9i tho\u1EA1i hi\u1EC7n t\u1EA1i: ${write ? "S\u1EEDa" : "Ch\u1EC9 \u0111\u1ECDc"}`,
    tooltipPriorityOn: "\u01AFu ti\xEAn Codex: \u0110ang b\u1EADt",
    noticeRefreshing: "\u0110ang l\xE0m m\u1EDBi h\u1EA1n m\u1EE9c v\xE0 th\u1ED1ng k\xEA...",
    noticeRefreshed: "\u0110\xE3 c\u1EADp nh\u1EADt s\u1ED1 li\u1EC7u m\u1EDBi nh\u1EA5t.",
    noticeInvalidSession: "Ch\u01B0a x\xE1c \u0111\u1ECBnh \u0111\u01B0\u1EE3c m\xE3 h\u1ED9i tho\u1EA1i h\u1EE3p l\u1EC7.",
    noticeOpeningLogin: "\u0110ang m\u1EDF tr\xECnh duy\u1EC7t \u0111\u1EC3 \u0111\u0103ng nh\u1EADp Codex...",
    confirmLogoutTitle: "\u0110\u0103ng xu\u1EA5t t\xE0i kho\u1EA3n Codex CLI hi\u1EC7n t\u1EA1i?",
    confirmLogoutBtn: "\u0110\u0103ng xu\u1EA5t",
    noticeLoggingOut: "\u0110ang \u0111\u0103ng xu\u1EA5t Codex CLI...",
    noticeCopiedLoginUrl: "\u0110\xE3 sao ch\xE9p link \u0111\u0103ng nh\u1EADp Codex v\xE0o clipboard.",
    stateOffDone: "\u0110\xE3 t\u1EAFt giao vi\u1EC7c cho Codex (m\u1ECDi h\u1ED9i tho\u1EA1i).",
    stateOffFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc t\u1EAFt Codex.",
    stateOffBlocked: (reserve) => `H\u1EA1n m\u1EE9c 5 gi\u1EDD c\xF2n \u2264 ${reserve}%. T\u1EAFt c\xF4ng t\u1EAFc "T\u1EF1 t\u1EAFt \u2264 ${reserve}%" n\u1EBFu v\u1EABn mu\u1ED1n d\xF9ng Codex.`,
    stateOnDone: "\u0110\xE3 b\u1EADt l\u1EA1i giao vi\u1EC7c cho Codex.",
    stateOnFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc b\u1EADt Codex.",
    guardFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc t\u1EF1 t\u1EAFt Codex.",
    guardOn: (reserve) => `\u0110\xE3 b\u1EADt t\u1EF1 t\u1EAFt Codex khi h\u1EA1n m\u1EE9c 5 gi\u1EDD c\xF2n \u2264 ${reserve}%.`,
    guardOff: "\u0110\xE3 t\u1EAFt ch\u1EBF \u0111\u1ED9 t\u1EF1 t\u1EAFt: Codex kh\xF4ng t\u1EF1 d\u1EEBng khi h\u1EA1n m\u1EE9c th\u1EA5p.",
    writeFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc \u0110\u1ECDc/S\u1EEDa c\u1EE7a Codex.",
    writeOn: "\u0110\xE3 b\u1EADt ch\u1EBF \u0111\u1ED9 S\u1EEDa: Codex \u0111\u01B0\u1EE3c s\u1EEDa file trong d\u1EF1 \xE1n \u1EDF h\u1ED9i tho\u1EA1i n\xE0y.",
    writeOff: "\u0110\xE3 chuy\u1EC3n v\u1EC1 ch\u1EBF \u0111\u1ED9 Ch\u1EC9 \u0111\u1ECDc cho Codex.",
    priorityFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc \u01AFu ti\xEAn Codex.",
    priorityOn: "\u0110\xE3 b\u1EADt \u01AFu ti\xEAn Codex: agent s\u1EBD giao nhi\u1EC1u vi\u1EC7c h\u01A1n (k\u1EC3 c\u1EA3 vi\u1EC7c kh\xF3).",
    priorityOff: "\u0110\xE3 t\u1EAFt \u01AFu ti\xEAn Codex.",
    priorityDefaultFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xE0i \u0111\u1EB7t m\u1EB7c \u0111\u1ECBnh \u01AFu ti\xEAn Codex.",
    priorityDefaultOn: "\u0110\xE3 b\u1EADt M\u1EB7c \u0111\u1ECBnh \u01AFu ti\xEAn Codex: m\u1ECDi phi\xEAn chat m\u1EDBi s\u1EBD t\u1EF1 b\u1EADt s\u1EB5n ngay t\u1EEB c\xE2u \u0111\u1EA7u ti\xEAn.",
    priorityDefaultOff: "\u0110\xE3 t\u1EAFt M\u1EB7c \u0111\u1ECBnh \u01AFu ti\xEAn Codex: phi\xEAn chat m\u1EDBi s\u1EBD kh\xF4ng t\u1EF1 b\u1EADt s\u1EB5n.",
    writeDefaultFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xE0i \u0111\u1EB7t m\u1EB7c \u0111\u1ECBnh Ch\u1EBF \u0111\u1ED9 S\u1EEDa.",
    writeDefaultOn: "\u0110\xE3 b\u1EADt M\u1EB7c \u0111\u1ECBnh Ch\u1EBF \u0111\u1ED9 S\u1EEDa: m\u1ECDi phi\xEAn chat m\u1EDBi s\u1EBD t\u1EF1 b\u1EADt S\u1EEDa ngay t\u1EEB c\xE2u \u0111\u1EA7u ti\xEAn.",
    writeDefaultOff: "\u0110\xE3 t\u1EAFt M\u1EB7c \u0111\u1ECBnh Ch\u1EBF \u0111\u1ED9 S\u1EEDa: phi\xEAn chat m\u1EDBi s\u1EBD b\u1EAFt \u0111\u1EA7u \u1EDF ch\u1EBF \u0111\u1ED9 Ch\u1EC9 \u0111\u1ECDc.",
    loginSpawnErr: (err) => `Kh\xF4ng ch\u1EA1y \u0111\u01B0\u1EE3c l\u1EC7nh codex login (${err}).`,
    loginRunErr: (err) => `Kh\xF4ng ch\u1EA1y \u0111\u01B0\u1EE3c codex login: ${err}`,
    loginCancelled: "\u0110\xE3 hu\u1EF7 qu\xE1 tr\xECnh \u0111\u0103ng nh\u1EADp Codex.",
    loginSuccess: "\u0110\xE3 \u0111\u0103ng nh\u1EADp Codex th\xE0nh c\xF4ng.",
    loginFailMsg: (tail) => `\u0110\u0103ng nh\u1EADp Codex th\u1EA5t b\u1EA1i: ${tail}`,
    loginFailCode: (code) => `\u0110\u0103ng nh\u1EADp Codex th\u1EA5t b\u1EA1i (m\xE3 ${code}).`,
    logoutRunErr: (err) => `Kh\xF4ng ch\u1EA1y \u0111\u01B0\u1EE3c codex logout: ${err}`,
    logoutSuccess: "\u0110\xE3 \u0111\u0103ng xu\u1EA5t t\xE0i kho\u1EA3n Codex CLI.",
    logoutFailCode: (code) => `\u0110\u0103ng xu\u1EA5t th\u1EA5t b\u1EA1i (m\xE3 ${code}).`,
    resetRunning: "\u0110ang reset quota Codex...",
    resetSuccess: "\u0110\xE3 reset quota Codex th\xE0nh c\xF4ng!",
    resetNothing: "Hi\u1EC7n ch\u01B0a c\xF3 m\u1ED1c quota n\xE0o \u0111\u1EE7 \u0111i\u1EC1u ki\u1EC7n \u0111\u1EC3 reset.",
    resetNoCredit: "Kh\xF4ng c\xF2n l\u01B0\u1EE3t reset quota n\xE0o trong kho.",
    resetAlready: "L\u01B0\u1EE3t reset n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c s\u1EED d\u1EE5ng tr\u01B0\u1EDBc \u0111\xF3.",
    resetFail: (err) => err ? `Kh\xF4ng reset \u0111\u01B0\u1EE3c quota Codex (${err}).` : "Kh\xF4ng reset \u0111\u01B0\u1EE3c quota Codex.",
    agyReadErr: (detail) => detail ? `Kh\xF4ng \u0111\u1ECDc \u0111\u01B0\u1EE3c h\u1EA1n m\u1EE9c Antigravity (${detail})` : "Kh\xF4ng \u0111\u1ECDc \u0111\u01B0\u1EE3c h\u1EA1n m\u1EE9c Antigravity."
  }
};

// src/logger.ts
import { appendFileSync, mkdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
var LOG_DIR = join(homedir(), ".gemini", "codex-router", "logs");
var ACTIVITY_LOG_PATH = join(LOG_DIR, "activity.jsonl");
var BACKUP_LOG_PATH = join(LOG_DIR, "activity.1.jsonl");
var MAX_BYTES = 512 * 1024;
function shortId(id) {
  if (!id) return "";
  return id.slice(0, 8);
}
function logActivity(src, event, fields = {}) {
  try {
    mkdirSync(LOG_DIR, { recursive: true });
    try {
      const st = statSync(ACTIVITY_LOG_PATH);
      if (st.size >= MAX_BYTES) {
        try {
          unlinkSync(BACKUP_LOG_PATH);
        } catch {
        }
        try {
          renameSync(ACTIVITY_LOG_PATH, BACKUP_LOG_PATH);
        } catch {
        }
      }
    } catch {
    }
    const entry = {
      ts: (/* @__PURE__ */ new Date()).toISOString(),
      src,
      event,
      ...fields
    };
    appendFileSync(ACTIVITY_LOG_PATH, JSON.stringify(entry) + "\n", "utf8");
  } catch {
  }
}

// src/metrics.ts
import { execFile, spawn } from "node:child_process";
import { closeSync as closeSync2, fstatSync, openSync as openSync2, readFileSync as readFileSync2, readSync as readSync2 } from "node:fs";
import { homedir as homedir3 } from "node:os";
import { join as join3 } from "node:path";
import { StringDecoder } from "node:string_decoder";

// src/state.ts
import { closeSync, mkdirSync as mkdirSync2, openSync, readFileSync, readSync, rmSync, writeFileSync } from "node:fs";
import { homedir as homedir2 } from "node:os";
import { dirname, join as join2 } from "node:path";
var DATA_DIR = join2(homedir2(), ".gemini", "codex-router");
var LEDGER_PATH = join2(DATA_DIR, "ledger.jsonl");
var OFF_PATH = join2(DATA_DIR, "codex-off.txt");
var GUARD_PATH = join2(DATA_DIR, "codex-guard.txt");
var PRIORITY_DEFAULT_PATH = join2(DATA_DIR, "codex-priority-default.txt");
var WRITE_DEFAULT_PATH = join2(DATA_DIR, "write-mode-default.txt");
var CONFIG_PATH = join2(DATA_DIR, "config.json");
var ACCOUNTS_PATH = join2(DATA_DIR, "accounts.json");
var PROFILES_DIR = join2(DATA_DIR, "profiles");
var ACTIVE_SESSION_PATH = join2(DATA_DIR, "active-session.json");
var RECENT_SESSIONS_PATH = join2(DATA_DIR, "recent-sessions.json");
var RUNNING_PATH = join2(DATA_DIR, "running.json");
var DEFAULT_ACCOUNT = { id: "default", label: "TK 1", codexHome: "" };
var MAX_ACCOUNTS = 10;
var SAFE_ID = /^[\w-]+$/;
function ensureWrite(filePath, content) {
  try {
    mkdirSync2(dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, "utf8");
    return true;
  } catch {
    return false;
  }
}
function readTrimmed(filePath) {
  try {
    return readFileSync(filePath, "utf8").trim();
  } catch {
    return null;
  }
}
function isValidSessionId(id) {
  return typeof id === "string" && SAFE_ID.test(id);
}
function leftPct(w, now = Date.now()) {
  if (w.resetsAt && w.resetsAt <= now) return 100;
  return Math.max(0, Math.min(100, Math.round(100 - w.used)));
}
function pausedLeft(l, reserve, now = Date.now()) {
  if (reserve <= 0 || !l.p) return null;
  if (l.p.resetsAt && l.p.resetsAt <= now) return null;
  const left = leftPct(l.p, now);
  return left <= reserve ? left : null;
}
function readOffState() {
  const v = readTrimmed(OFF_PATH);
  return v === "disabled" || v === "auto" ? v : "enabled";
}
function writeOffState(v) {
  return ensureWrite(OFF_PATH, v);
}
function readGuardOn() {
  return readTrimmed(GUARD_PATH) !== "off";
}
function writeGuardOn(on) {
  return ensureWrite(GUARD_PATH, on ? "on" : "off");
}
function readWriteDefault() {
  return readTrimmed(WRITE_DEFAULT_PATH) === "on";
}
function writeWriteDefault(on) {
  return ensureWrite(WRITE_DEFAULT_PATH, on ? "on" : "off");
}
function readPriorityDefault() {
  return readTrimmed(PRIORITY_DEFAULT_PATH) === "on";
}
function writePriorityDefault(on) {
  return ensureWrite(PRIORITY_DEFAULT_PATH, on ? "on" : "off");
}
function readWriteOverride(sessionId) {
  if (!isValidSessionId(sessionId)) return null;
  const v = readTrimmed(join2(DATA_DIR, "write-mode", `${sessionId}.txt`));
  return v === null ? null : v === "on";
}
function readWriteMode(sessionId) {
  const ov = readWriteOverride(sessionId);
  return ov !== null ? ov : readWriteDefault();
}
function writeWriteMode(sessionId, on) {
  if (!isValidSessionId(sessionId)) return false;
  return ensureWrite(join2(DATA_DIR, "write-mode", `${sessionId}.txt`), on ? "on" : "off");
}
function readPriorityOverride(sessionId) {
  if (!isValidSessionId(sessionId)) return null;
  const v = readTrimmed(join2(DATA_DIR, "codex-priority", `${sessionId}.txt`));
  return v === null ? null : v === "on";
}
function readPriorityMode(sessionId) {
  const ov = readPriorityOverride(sessionId);
  return ov !== null ? ov : readPriorityDefault();
}
function writePriorityMode(sessionId, on) {
  if (!isValidSessionId(sessionId)) return false;
  return ensureWrite(join2(DATA_DIR, "codex-priority", `${sessionId}.txt`), on ? "on" : "off");
}
function readCodexAccountsStore() {
  const accounts = [{ ...DEFAULT_ACCOUNT }];
  const seen = /* @__PURE__ */ new Set(["default"]);
  let activeId = "default";
  try {
    const parsed = JSON.parse(readFileSync(ACCOUNTS_PATH, "utf8"));
    if (Array.isArray(parsed.accounts)) {
      for (const item of parsed.accounts) {
        if (!item || typeof item !== "object") continue;
        const id = typeof item.id === "string" ? item.id.trim() : "";
        if (!id || !SAFE_ID.test(id)) continue;
        if (id === "default") {
          if (typeof item.label === "string" && item.label.trim()) {
            accounts[0].label = item.label.trim();
          }
          if (item.locked === true) {
            accounts[0].locked = true;
          }
          continue;
        }
        if (seen.has(id)) continue;
        seen.add(id);
        const codexHome = typeof item.codexHome === "string" && item.codexHome.trim() ? item.codexHome.trim() : join2(PROFILES_DIR, id);
        const label = typeof item.label === "string" && item.label.trim() ? item.label.trim() : id;
        accounts.push({ id, label, codexHome, ...item.locked === true ? { locked: true } : {} });
      }
    }
    if (typeof parsed.activeId === "string" && seen.has(parsed.activeId)) {
      activeId = parsed.activeId;
    }
    const renumber = (list) => list.map((a, idx) => ({ ...a, label: `#${idx + 1}` }));
    return { activeId, accounts: renumber(accounts) };
  } catch {
  }
  return { activeId, accounts: [{ ...DEFAULT_ACCOUNT, label: "#1" }] };
}
function saveCodexAccountsStore(store) {
  return ensureWrite(ACCOUNTS_PATH, JSON.stringify(store, null, 2) + "\n");
}
function addCodexAccount() {
  const store = readCodexAccountsStore();
  if (store.accounts.length >= MAX_ACCOUNTS) {
    return { ok: false, store };
  }
  const used = new Set(store.accounts.map((a) => a.id));
  let n = 2;
  while (used.has(`acc-${n}`)) n += 1;
  const id = `acc-${n}`;
  const codexHome = join2(PROFILES_DIR, id);
  try {
    mkdirSync2(codexHome, { recursive: true });
  } catch {
    return { ok: false, store };
  }
  const account = { id, label: `#${store.accounts.length + 1}`, codexHome };
  store.accounts.push(account);
  const ok = saveCodexAccountsStore(store);
  return { ok, account: ok ? account : void 0, store };
}
function removeCodexAccount(id) {
  const store = readCodexAccountsStore();
  if (!id || id === "default") return { ok: false, store };
  const target = store.accounts.find((a) => a.id === id);
  if (!target) return { ok: false, store };
  store.accounts = store.accounts.filter((a) => a.id !== id).map((a, idx) => ({ ...a, label: `#${idx + 1}` }));
  if (store.activeId === id) {
    store.activeId = store.accounts[0]?.id || "default";
  }
  const ok = saveCodexAccountsStore(store);
  if (ok && target.codexHome) {
    try {
      rmSync(target.codexHome, { recursive: true, force: true });
    } catch {
    }
  }
  return { ok, store };
}
function setActiveCodexAccount(id) {
  const store = readCodexAccountsStore();
  const target = store.accounts.find((a) => a.id === id);
  if (!target) return { ok: false, reason: "missing", store };
  if (target.locked) return { ok: false, reason: "locked", store };
  store.activeId = id;
  const ok = saveCodexAccountsStore(store);
  return { ok, store };
}
function toggleCodexAccountLock(id) {
  const store = readCodexAccountsStore();
  const target = store.accounts.find((a) => a.id === id);
  if (!target) return { ok: false, locked: false, label: id, store };
  const nextLocked = !target.locked;
  target.locked = nextLocked || void 0;
  if (nextLocked && store.activeId === id) {
    const fallback = store.accounts.find((a) => !a.locked);
    if (fallback) store.activeId = fallback.id;
  } else if (!nextLocked) {
    const curActive = store.accounts.find((a) => a.id === store.activeId);
    if (!curActive || curActive.locked) store.activeId = id;
  }
  const ok = saveCodexAccountsStore(store);
  return { ok, locked: nextLocked, label: target.label, store };
}
function applyGuardMulti(limitsList, reserve) {
  const st = readOffState();
  const guardOn = readGuardOn();
  const withData = limitsList.filter((l) => l && l.at > 0 && l.p);
  if (withData.length === 0) {
    if (st === "auto" && !guardOn) {
      writeOffState("enabled");
      return "enabled";
    }
    return st;
  }
  const allPaused = withData.every((l) => pausedLeft(l, reserve) !== null);
  if (guardOn && allPaused && st === "enabled") {
    writeOffState("auto");
    return "auto";
  }
  if (st === "auto" && (!guardOn || !allPaused)) {
    writeOffState("enabled");
    return "enabled";
  }
  return st;
}
function applyGuard(limits, reserve) {
  return applyGuardMulti([limits], reserve);
}
function toggleOff(limits, reserve, lang = "en") {
  const t = HOST_STRINGS[lang];
  const st = readOffState();
  if (st === "enabled") {
    const ok2 = writeOffState("disabled");
    return {
      ok: ok2,
      state: ok2 ? "disabled" : st,
      message: ok2 ? t.stateOffDone : t.stateOffFail
    };
  }
  if (readGuardOn() && pausedLeft(limits, reserve) !== null) {
    return {
      ok: false,
      state: st,
      message: t.stateOffBlocked(reserve)
    };
  }
  const ok = writeOffState("enabled");
  return {
    ok,
    state: ok ? "enabled" : st,
    message: ok ? t.stateOnDone : t.stateOnFail
  };
}
function toggleGuard(limits, reserve, lang = "en") {
  const t = HOST_STRINGS[lang];
  const next = !readGuardOn();
  const ok = writeGuardOn(next);
  if (!ok) {
    return {
      ok: false,
      guardOn: !next,
      offState: readOffState(),
      message: t.guardFail
    };
  }
  const st = applyGuard(limits, reserve);
  return {
    ok: true,
    guardOn: next,
    offState: st,
    message: next ? t.guardOn(reserve) : t.guardOff
  };
}
function toggleWrite(sessionId, lang = "en") {
  const t = HOST_STRINGS[lang];
  if (!isValidSessionId(sessionId)) {
    return { ok: false, writeOn: false, message: t.noticeInvalidSession };
  }
  const next = !readWriteMode(sessionId);
  const ok = writeWriteMode(sessionId, next);
  if (!ok) {
    return { ok: false, writeOn: !next, message: t.writeFail };
  }
  return {
    ok: true,
    writeOn: next,
    message: next ? t.writeOn : t.writeOff
  };
}
function togglePriority(sessionId, lang = "en") {
  const t = HOST_STRINGS[lang];
  if (!isValidSessionId(sessionId)) {
    return { ok: false, priorityOn: false, message: t.noticeInvalidSession };
  }
  const next = !readPriorityMode(sessionId);
  const ok = writePriorityMode(sessionId, next);
  if (!ok) {
    return { ok: false, priorityOn: !next, message: t.priorityFail };
  }
  return {
    ok: true,
    priorityOn: next,
    message: next ? t.priorityOn : t.priorityOff
  };
}
function togglePriorityDefault(lang = "en") {
  const t = HOST_STRINGS[lang];
  const next = !readPriorityDefault();
  const ok = writePriorityDefault(next);
  if (!ok) {
    return { ok: false, defaultOn: !next, message: t.priorityDefaultFail };
  }
  return {
    ok: true,
    defaultOn: next,
    message: next ? t.priorityDefaultOn : t.priorityDefaultOff
  };
}
function toggleWriteDefault(lang = "en") {
  const t = HOST_STRINGS[lang];
  const next = !readWriteDefault();
  const ok = writeWriteDefault(next);
  if (!ok) {
    return { ok: false, defaultOn: !next, message: t.writeDefaultFail };
  }
  return {
    ok: true,
    defaultOn: next,
    message: next ? t.writeDefaultOn : t.writeDefaultOff
  };
}
var INTERNAL_SYSTEM_PREFIX = /^The following is a <SYSTEM_MESSAGE>\b/i;
function inspectConversation(id) {
  if (!isValidSessionId(id)) return { title: "", isInternal: false };
  const geminiRoot = join2(homedir2(), ".gemini");
  const roots = [join2(geminiRoot, "antigravity-ide"), join2(geminiRoot, "antigravity")];
  for (const r of roots) {
    try {
      const pbtxt = readFileSync(join2(r, "annotations", `${id}.pbtxt`), "utf8");
      const m = pbtxt.match(/title:\s*"((?:\\.|[^"\\])*)"/);
      if (m && m[1]) {
        const unescaped = m[1].replace(/\\(["\\])/g, "$1").trim();
        if (INTERNAL_SYSTEM_PREFIX.test(unescaped)) {
          return { title: "", isInternal: true };
        }
        if (unescaped) return { title: unescaped, isInternal: false };
      }
    } catch {
    }
  }
  for (const r of roots) {
    let fd;
    try {
      const p = join2(r, "brain", id, ".system_generated", "logs", "transcript.jsonl");
      fd = openSync(p, "r");
      const buf = Buffer.alloc(4096);
      const bytes = readSync(fd, buf, 0, buf.length, 0);
      if (bytes <= 0) continue;
      const firstLine = buf.subarray(0, bytes).toString("utf8").split("\n")[0] || "";
      if (!firstLine.startsWith("{")) continue;
      if (firstLine.includes('"type":"SYSTEM_MESSAGE"') || firstLine.includes('"source":"SYSTEM"') || firstLine.includes("The following is a <SYSTEM_MESSAGE>")) {
        return { title: "", isInternal: true };
      }
      const parsed = JSON.parse(firstLine);
      if (parsed?.source === "SYSTEM" || parsed?.type === "SYSTEM_MESSAGE") {
        return { title: "", isInternal: true };
      }
      const content = typeof parsed?.content === "string" ? parsed.content : "";
      const reqMatch = content.match(/<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/);
      if (!reqMatch && INTERNAL_SYSTEM_PREFIX.test(content.trim())) {
        return { title: "", isInternal: true };
      }
      const body = (reqMatch ? reqMatch[1] : content).trim();
      const firstNonEmpty = body.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, "").trim()).find((l) => l.length > 0);
      if (firstNonEmpty) {
        if (INTERNAL_SYSTEM_PREFIX.test(firstNonEmpty)) {
          return { title: "", isInternal: true };
        }
        return {
          title: firstNonEmpty.length > 50 ? firstNonEmpty.slice(0, 49) + "\u2026" : firstNonEmpty,
          isInternal: false
        };
      }
    } catch {
    } finally {
      if (fd !== void 0) {
        try {
          closeSync(fd);
        } catch {
        }
      }
    }
  }
  return { title: "", isInternal: false };
}
function readRecentSessions() {
  const result = [];
  const seen = /* @__PURE__ */ new Set();
  const pushIfValid = (item) => {
    if (!item || typeof item !== "object") return;
    const obj = item;
    const id = typeof obj.conversationId === "string" ? obj.conversationId : "";
    if (!isValidSessionId(id) || seen.has(id)) return;
    seen.add(id);
    const info = inspectConversation(id);
    if (info.isInternal) return;
    result.push({
      conversationId: id,
      title: info.title || void 0,
      workspacePaths: Array.isArray(obj.workspacePaths) ? obj.workspacePaths.filter((p) => typeof p === "string") : [],
      updatedAt: typeof obj.updatedAt === "number" ? obj.updatedAt : 0
    });
  };
  try {
    pushIfValid(JSON.parse(readFileSync(ACTIVE_SESSION_PATH, "utf8")));
  } catch {
  }
  const rest = [];
  try {
    const arr = JSON.parse(readFileSync(RECENT_SESSIONS_PATH, "utf8"));
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const before = result.length;
        pushIfValid(item);
        if (result.length > before) {
          rest.push(result.pop());
        }
      }
    }
  } catch {
  }
  rest.sort((a, b) => b.updatedAt - a.updatedAt);
  return [...result, ...rest];
}
var STALE_RUNNING_MS = 15 * 60 * 1e3;
function readRunningTasks() {
  try {
    const arr = JSON.parse(readFileSync(RUNNING_PATH, "utf8"));
    if (!Array.isArray(arr)) return [];
    const now = Date.now();
    return arr.filter(
      (item) => Boolean(item) && typeof item.id === "string" && typeof item.startedAt === "number" && now - item.startedAt < STALE_RUNNING_MS
    );
  } catch {
    return [];
  }
}

// src/metrics.ts
var NO_CODEX_LIMITS = { at: 0, plan: "" };
var LEDGER_CHUNK_SIZE = 64 * 1024;
function envWithCodexHome(codexHome) {
  if (!codexHome) return process.env;
  return { ...process.env, CODEX_HOME: codexHome };
}
function runExecFile(cmd, args, timeoutMs = 15e3, codexHome) {
  return new Promise((resolve) => {
    execFile(cmd, args, { encoding: "utf8", timeout: timeoutMs, windowsHide: true, maxBuffer: 2 * 1024 * 1024, env: envWithCodexHome(codexHome) }, (err, stdout, stderr) => {
      if (err) {
        const code = typeof err.code === "number" ? Number(err.code) : 1;
        resolve({ code, stdout: stdout || "", stderr: stderr || err.message });
        return;
      }
      resolve({ code: 0, stdout: stdout || "", stderr: stderr || "" });
    });
  });
}
async function checkCodexStatus(pluginBinDir, codexHome) {
  const script = join3(pluginBinDir, "codex-status.mjs");
  const r = await runExecFile(process.execPath, [script], 2e4, codexHome);
  const word = r.stdout.trim();
  if (word === "ok" || word === "login" || word === "missing") return word;
  return "unknown";
}
function readCodexAccount(codexHome) {
  try {
    const authPath = join3(codexHome || join3(homedir3(), ".codex"), "auth.json");
    const raw = readFileSync2(authPath, "utf8");
    const parsed = JSON.parse(raw);
    const authMode = typeof parsed.auth_mode === "string" ? parsed.auth_mode : void 0;
    const tokens = parsed.tokens && typeof parsed.tokens === "object" ? parsed.tokens : void 0;
    const idToken = typeof tokens?.id_token === "string" ? tokens.id_token : typeof parsed.id_token === "string" ? parsed.id_token : "";
    const accountId = typeof tokens?.account_id === "string" ? tokens.account_id : void 0;
    if (idToken) {
      const parts = idToken.split(".");
      if (parts.length >= 2) {
        const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - b64.length % 4);
        const payload = JSON.parse(Buffer.from(b64 + pad, "base64").toString("utf8"));
        const email = typeof payload.email === "string" ? payload.email.trim() : void 0;
        const name = typeof payload.name === "string" ? payload.name.trim() : void 0;
        const authClaim = payload["https://api.openai.com/auth"];
        const claimObj = authClaim && typeof authClaim === "object" ? authClaim : void 0;
        const plan = typeof claimObj?.chatgpt_plan_type === "string" ? String(claimObj.chatgpt_plan_type).trim() : void 0;
        const acctId = accountId || (typeof claimObj?.chatgpt_account_id === "string" ? String(claimObj.chatgpt_account_id).trim() : void 0);
        return { email, name, plan, authMode, accountId: acctId };
      }
    }
    if (authMode === "apikey" || Boolean(parsed.OPENAI_API_KEY)) {
      return { authMode: "apikey" };
    }
    return { authMode, accountId };
  } catch {
    return {};
  }
}
var URL_RE = /https?:\/\/[^\s"'<>()]+/g;
function startCodexLogin(onUrl, lang = "en", codexHome) {
  const t = HOST_STRINGS[lang];
  const isWin = process.platform === "win32";
  let child;
  let cancelled = false;
  let foundUrl = "";
  let output = "";
  const done = new Promise((resolve) => {
    try {
      child = spawn("codex", ["login"], {
        shell: isWin,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        env: envWithCodexHome(codexHome)
      });
    } catch (e) {
      resolve({
        ok: false,
        cancelled: false,
        message: t.loginSpawnErr(e instanceof Error ? e.message : String(e))
      });
      return;
    }
    const inspectChunk = (chunk) => {
      output += chunk;
      const matches = chunk.match(URL_RE);
      if (matches) {
        for (const raw of matches) {
          const clean = raw.replace(/[.,;:!?]+$/, "");
          if (!foundUrl || !clean.includes("localhost") && !clean.includes("127.0.0.1") && (foundUrl.includes("localhost") || foundUrl.includes("127.0.0.1"))) {
            foundUrl = clean;
            onUrl(clean);
          }
        }
      }
    };
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", inspectChunk);
    child.stderr?.on("data", inspectChunk);
    child.on("error", (err) => {
      resolve({
        ok: false,
        cancelled,
        message: t.loginRunErr(err.message)
      });
    });
    child.on("close", (code) => {
      if (cancelled) {
        resolve({ ok: false, cancelled: true, message: t.loginCancelled });
        return;
      }
      if (code === 0) {
        resolve({ ok: true, cancelled: false, message: t.loginSuccess });
        return;
      }
      const tail = output.trim().split("\n").slice(-2).join(" ").trim();
      resolve({
        ok: false,
        cancelled: false,
        message: tail ? t.loginFailMsg(tail) : t.loginFailCode(code ?? 1)
      });
    });
  });
  return {
    cancel: () => {
      cancelled = true;
      if (child && !child.killed) {
        try {
          if (isWin && child.pid) {
            execFile("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true }, () => {
            });
          } else {
            child.kill();
          }
        } catch {
        }
      }
    },
    done
  };
}
async function runCodexLogout(lang = "en", codexHome) {
  const t = HOST_STRINGS[lang];
  const isWin = process.platform === "win32";
  return new Promise((resolve) => {
    const child = spawn("codex", ["logout"], {
      shell: isWin,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      env: envWithCodexHome(codexHome)
    });
    let text = "";
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (d) => text += d);
    child.stderr?.on("data", (d) => text += d);
    child.on("error", (err) => {
      resolve({ ok: false, message: t.logoutRunErr(err.message) });
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ ok: true, message: t.logoutSuccess });
      } else {
        const tail = text.trim().split("\n").slice(-2).join(" ").trim();
        resolve({ ok: false, message: tail || t.logoutFailCode(code ?? 1) });
      }
    });
  });
}
async function checkCodexLimits(pluginBinDir, codexHome) {
  const script = join3(pluginBinDir, "codex-limits.mjs");
  const r = await runExecFile(process.execPath, [script], 15e3, codexHome);
  try {
    const o = JSON.parse(r.stdout.trim() || "{}");
    if (o && o.at) {
      const rc = o.resetCredits && typeof o.resetCredits === "object" && typeof o.resetCredits.availableCount === "number" ? {
        availableCount: Math.max(0, Math.floor(o.resetCredits.availableCount)),
        ...typeof o.resetCredits.nextExpiresAt === "number" && o.resetCredits.nextExpiresAt > 0 ? { nextExpiresAt: o.resetCredits.nextExpiresAt } : {}
      } : void 0;
      return {
        at: Number(o.at) || 0,
        plan: String(o.plan || ""),
        p: o.p,
        s: o.s,
        ...rc ? { resetCredits: rc } : {}
      };
    }
  } catch {
  }
  return NO_CODEX_LIMITS;
}
async function runCodexResetQuota(pluginBinDir, lang = "en", codexHome) {
  const t = HOST_STRINGS[lang];
  const script = join3(pluginBinDir, "codex-reset.mjs");
  const r = await runExecFile(process.execPath, [script], 2e4, codexHome);
  try {
    const o = JSON.parse(r.stdout.trim() || "{}");
    if (o && o.outcome === "reset") return { ok: true, outcome: "reset", message: t.resetSuccess };
    if (o && o.outcome === "nothingToReset") return { ok: false, outcome: "nothingToReset", message: t.resetNothing };
    if (o && o.outcome === "noCredit") return { ok: false, outcome: "noCredit", message: t.resetNoCredit };
    if (o && o.outcome === "alreadyRedeemed") return { ok: false, outcome: "alreadyRedeemed", message: t.resetAlready };
    const err = typeof o?.error === "string" && o.error ? o.error : (r.stderr || r.stdout || "").trim();
    return { ok: false, message: t.resetFail(err) };
  } catch {
    const err = (r.stderr || r.stdout || `exit ${r.code}`).trim();
    return { ok: false, message: t.resetFail(err) };
  }
}
async function probeAllCodexAccounts(pluginBinDir, includeStatus = true) {
  const store = readCodexAccountsStore();
  const slots = await Promise.all(
    store.accounts.map(async (prof) => {
      const home = prof.codexHome || void 0;
      const account = readCodexAccount(home);
      const [status, limits] = await Promise.all([
        includeStatus ? checkCodexStatus(pluginBinDir, home) : Promise.resolve(account.email || account.authMode ? "ok" : "login"),
        checkCodexLimits(pluginBinDir, home)
      ]);
      return {
        id: prof.id,
        label: prof.label,
        codexHome: prof.codexHome,
        isDefault: prof.id === "default",
        isActive: prof.id === store.activeId && !prof.locked,
        locked: Boolean(prof.locked),
        status,
        account: status === "ok" ? account : {},
        limits: status === "ok" ? limits : NO_CODEX_LIMITS
      };
    })
  );
  return { activeId: store.activeId, slots };
}
var BUCKET_META = {
  "gemini-5h": { group: "Gemini", label: "5 gi\u1EDD", order: 1 },
  "gemini-weekly": { group: "Gemini", label: "Tu\u1EA7n", order: 2 },
  "3p-5h": { group: "Model b\xEAn th\u1EE9 3 (3P)", label: "5 gi\u1EDD", order: 3 },
  "3p-weekly": { group: "Model b\xEAn th\u1EE9 3 (3P)", label: "Tu\u1EA7n", order: 4 }
};
function parseAgyUsageJson(raw) {
  const text = raw.trim();
  const jsonStart = text.indexOf("{");
  if (jsonStart < 0) return [];
  const parsed = JSON.parse(text.slice(jsonStart));
  const groups = parsed?.command?.data?.groups ?? parsed?.data?.groups ?? parsed?.groups ?? [];
  const buckets = [];
  if (!Array.isArray(groups)) return [];
  for (const g of groups) {
    const groupName = String(g?.name || g?.id || "Kh\xE1c");
    const list = Array.isArray(g?.buckets) ? g.buckets : [];
    for (const b of list) {
      const id = String(b?.id || "");
      if (!id) continue;
      const frac = typeof b?.remaining_fraction === "number" ? b.remaining_fraction : NaN;
      if (!Number.isFinite(frac)) continue;
      const remainingPct = Math.max(0, Math.min(100, Math.round(frac * 100)));
      let resetsAt = 0;
      if (typeof b?.reset_time === "string" && b.reset_time) {
        const ms = Date.parse(b.reset_time);
        if (Number.isFinite(ms) && new Date(ms).getUTCFullYear() >= 2e3) {
          resetsAt = ms;
        }
      }
      const meta = BUCKET_META[id];
      buckets.push({
        id,
        group: meta ? meta.group : groupName,
        label: meta ? meta.label : id,
        remainingPct,
        resetsAt,
        order: meta ? meta.order : 99
      });
    }
  }
  buckets.sort((a, b) => a.order - b.order);
  return buckets.map(({ order: _order, ...rest }) => rest);
}
async function checkAntigravityLimits(lang = "en") {
  const t = HOST_STRINGS[lang];
  const candidates = [];
  const fallbackExe = join3(homedir3(), ".gemini", "bin", process.platform === "win32" ? "agy.exe" : "agy");
  candidates.push("agy");
  candidates.push(fallbackExe);
  let lastErr = "";
  for (const bin2 of candidates) {
    const r = await runExecFile(bin2, ["usage", "--json"], 15e3);
    if (r.code === 0 && r.stdout.trim()) {
      try {
        const buckets = parseAgyUsageJson(r.stdout);
        if (buckets.length > 0) {
          return { at: Date.now(), buckets };
        }
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    } else {
      lastErr = (r.stderr || r.stdout || `exit ${r.code}`).trim();
    }
  }
  return {
    at: 0,
    buckets: [],
    error: t.agyReadErr(lastErr ? lastErr.split("\n")[0] : "")
  };
}
function createLedgerCache(stat) {
  return {
    stat,
    offset: 0,
    carry: "",
    decoder: new StringDecoder("utf8"),
    bySession: /* @__PURE__ */ new Map(),
    byModel: /* @__PURE__ */ new Map(),
    byAccount: /* @__PURE__ */ new Map()
  };
}
var ledgerCache = createLedgerCache();
function parseLedgerLine(line) {
  if (!line.startsWith("{")) return;
  try {
    const o = JSON.parse(line);
    const input = typeof o.input === "number" ? o.input : 0;
    const cached = typeof o.cached === "number" ? o.cached : 0;
    const output = typeof o.output === "number" ? o.output : 0;
    const reasoning = typeof o.reasoning === "number" ? o.reasoning : 0;
    if (o.ok === false && !input && !output) return;
    return {
      session: typeof o.session === "string" ? o.session : "",
      account: typeof o.account === "string" && o.account.trim() ? o.account.trim() : "default",
      row: {
        model: String(o.model || "unknown"),
        calls: 1,
        input,
        fresh: Math.max(0, input - cached) + output,
        cached,
        output,
        reasoning
      }
    };
  } catch {
  }
}
function addTokenRow(byModel, entry) {
  const model = entry.model;
  const row = byModel.get(model) ?? { model, calls: 0, input: 0, fresh: 0, cached: 0, output: 0, reasoning: 0 };
  row.calls += entry.calls;
  row.input += entry.input;
  row.fresh += entry.fresh;
  row.cached += entry.cached;
  row.output += entry.output;
  row.reasoning += entry.reasoning;
  byModel.set(model, row);
}
function updateLedgerCache() {
  let fd;
  try {
    fd = openSync2(LEDGER_PATH, "r");
    const stat = fstatSync(fd);
    const previous = ledgerCache.stat;
    if (previous && (stat.size < previous.size || stat.dev !== previous.dev || stat.ino !== previous.ino || stat.size === previous.size && stat.mtimeMs !== previous.mtimeMs)) {
      ledgerCache = createLedgerCache(stat);
    }
    ledgerCache.stat = stat;
    if (stat.size === ledgerCache.offset) return true;
    const buffer = Buffer.allocUnsafe(Math.min(LEDGER_CHUNK_SIZE, stat.size - ledgerCache.offset));
    while (ledgerCache.offset < stat.size) {
      const count = readSync2(fd, buffer, 0, Math.min(buffer.length, stat.size - ledgerCache.offset), ledgerCache.offset);
      if (count === 0) break;
      ledgerCache.offset += count;
      const lines = (ledgerCache.carry + ledgerCache.decoder.write(buffer.subarray(0, count))).split("\n");
      ledgerCache.carry = lines.pop() ?? "";
      for (const line of lines) {
        const entry = parseLedgerLine(line);
        if (!entry) continue;
        let sessionModels = ledgerCache.bySession.get(entry.session);
        if (!sessionModels) {
          sessionModels = /* @__PURE__ */ new Map();
          ledgerCache.bySession.set(entry.session, sessionModels);
        }
        addTokenRow(sessionModels, entry.row);
        addTokenRow(ledgerCache.byModel, entry.row);
        addTokenRow(ledgerCache.byAccount, { ...entry.row, model: entry.account });
      }
    }
    return true;
  } catch (err) {
    if (err.code === "ENOENT") ledgerCache = createLedgerCache();
    return false;
  } finally {
    if (fd !== void 0) {
      try {
        closeSync2(fd);
      } catch {
      }
    }
  }
}
function summarizeRows(rows) {
  let totalInput = 0;
  let totalFresh = 0;
  let totalCached = 0;
  let totalOutput = 0;
  let totalReasoning = 0;
  let totalCalls = 0;
  for (const r of rows) {
    totalInput += r.input;
    totalFresh += r.fresh;
    totalCached += r.cached;
    totalOutput += r.output;
    totalReasoning += r.reasoning;
    totalCalls += r.calls;
  }
  return { rows, totalInput, totalFresh, totalCached, totalOutput, totalReasoning, totalCalls };
}
function readCodexLedger(sessionFilter) {
  if (!updateLedgerCache()) return summarizeRows([]);
  const cachedModels = sessionFilter ? ledgerCache.bySession.get(sessionFilter) : ledgerCache.byModel;
  const byModel = /* @__PURE__ */ new Map();
  for (const row of cachedModels?.values() ?? []) addTokenRow(byModel, row);
  const pending = parseLedgerLine(ledgerCache.carry);
  if (pending && (!sessionFilter || pending.session === sessionFilter)) {
    addTokenRow(byModel, pending.row);
  }
  const rows = [...byModel.values()].sort((a, b) => b.input + b.output - (a.input + a.output));
  return summarizeRows(rows);
}
function readCodexLedgerByAccount() {
  if (!updateLedgerCache()) return summarizeRows([]);
  const store = readCodexAccountsStore();
  const labelMap = /* @__PURE__ */ new Map();
  store.accounts.forEach((a, idx) => {
    const info = readCodexAccount(a.codexHome || void 0);
    const shortEmail = info.email ? info.email.split("@")[0] : "";
    labelMap.set(a.id, shortEmail ? `#${idx + 1} \xB7 ${shortEmail}` : `#${idx + 1}`);
  });
  const byAcc = /* @__PURE__ */ new Map();
  for (const row of ledgerCache.byAccount.values()) {
    addTokenRow(byAcc, { ...row, model: labelMap.get(row.model) || row.model });
  }
  const pending = parseLedgerLine(ledgerCache.carry);
  if (pending) {
    addTokenRow(byAcc, { ...pending.row, model: labelMap.get(pending.account) || pending.account });
  }
  const rows = [...byAcc.values()].sort((a, b) => b.input + b.output - (a.input + a.output));
  return summarizeRows(rows);
}

// src/mcp-app-backend.mjs
var bin = dirname2(fileURLToPath(import.meta.url));
var prefsPath = join4(DATA_DIR, "ui-prefs.json");
var selectedSessionId = "";
var newestKey = "";
var tokenScope = "session";
var authBusy = "idle";
var authAccountId = "";
var resetBusy = false;
var resetAccountId = "";
var login;
var loginUrl = "";
var notice = "";
var noticeUntil = 0;
function readObject(path) {
  try {
    return JSON.parse(readFileSync3(path, "utf8")) || {};
  } catch {
    return {};
  }
}
function preferences() {
  const prefs = readObject(prefsPath);
  const codexCompactMap = prefs.codexCompactMap && typeof prefs.codexCompactMap === "object" && !Array.isArray(prefs.codexCompactMap) ? prefs.codexCompactMap : {};
  return {
    lang: prefs.lang === "vi" ? "vi" : "en",
    codexCompact: prefs.codexCompact === true,
    codexCompactMap,
    agyCompact: prefs.agyCompact === true
  };
}
function savePreference(key, value) {
  mkdirSync3(DATA_DIR, { recursive: true });
  const temp = prefsPath + "." + randomUUID();
  writeFileSync2(temp, JSON.stringify({ ...preferences(), [key]: value }) + "\n", "utf8");
  renameSync2(temp, prefsPath);
}
function reservePercent() {
  const value = readObject(CONFIG_PATH).reserve_percent;
  return Number.isFinite(value) && value >= 0 ? Math.min(100, Math.round(value)) : 20;
}
function sessionsAndSelection(requestedSessionId = "") {
  const sessions = readRecentSessions();
  if (requestedSessionId && sessions.some((s) => s.conversationId === requestedSessionId)) {
    return { sessions, activeId: requestedSessionId };
  }
  const newest = sessions[0];
  const key = newest ? newest.conversationId + ":" + newest.updatedAt : "";
  if (key !== newestKey || !sessions.some((s) => s.conversationId === selectedSessionId)) {
    newestKey = key;
    selectedSessionId = newest?.conversationId || "";
  }
  return { sessions, activeId: selectedSessionId };
}
function showNotice(message) {
  notice = message;
  noticeUntil = Date.now() + 6e3;
}
var probe;
var probeLang;
var expiresAt = 0;
var probing = false;
function metrics(lang, refresh) {
  if (!probe || !probing && (refresh || Date.now() >= expiresAt || probeLang !== lang)) {
    probing = true;
    probeLang = lang;
    expiresAt = Date.now() + 15e3;
    probe = Promise.all([probeAllCodexAccounts(bin, true), checkAntigravityLimits(lang)]).finally(() => {
      probing = false;
    });
  }
  return probe;
}
function findAccountHome(accountId) {
  const store = readCodexAccountsStore();
  const found = store.accounts.find((a) => a.id === accountId) || store.accounts.find((a) => a.id === store.activeId) || store.accounts[0];
  return { id: found?.id || "default", label: found?.label || "TK 1", codexHome: found?.codexHome || void 0 };
}
async function buildPanelSnapshot({ refresh = false, sessionId = "" } = {}) {
  const [accountsProbe, agyLimits] = await metrics(preferences().lang, refresh);
  const prefs = preferences();
  const { sessions, activeId } = sessionsAndSelection(sessionId);
  const reserve = reservePercent();
  const liveStore = readCodexAccountsStore();
  const lockMap = new Map(liveStore.accounts.map((a) => [a.id, Boolean(a.locked)]));
  const codexAccounts = (accountsProbe?.slots || []).map((s) => {
    const locked = lockMap.get(s.id) ?? Boolean(s.locked);
    return { ...s, locked, isActive: s.id === liveStore.activeId && !locked };
  });
  const activeSlot = codexAccounts.find((s) => s.isActive) || codexAccounts.find((s) => !s.locked) || codexAccounts[0];
  const signedInLimits = codexAccounts.filter((s) => s.status === "ok" && !s.locked).map((s) => s.limits);
  const codexStatus = codexAccounts.some((s) => s.status === "ok") ? "ok" : activeSlot?.status || "unknown";
  const codexLimits = activeSlot?.limits || { at: 0, plan: "" };
  const codexAccount = activeSlot?.account || {};
  return {
    ...prefs,
    sessions,
    selectedSessionId: activeId,
    tokenScope,
    codexStatus,
    codexLimits,
    agyLimits,
    codexAccount,
    codexAccounts,
    activeAccountId: liveStore.activeId,
    reservePercent: reserve,
    offState: applyGuardMulti(signedInLimits.length ? signedInLimits : [codexLimits], reserve),
    guardOn: readGuardOn(),
    priorityOn: readPriorityMode(activeId),
    priorityDefault: readPriorityDefault(),
    priorityInherited: readPriorityOverride(activeId) === null,
    writeOn: readWriteMode(activeId),
    writeDefault: readWriteDefault(),
    writeInherited: readWriteOverride(activeId) === null,
    running: readRunningTasks(),
    ledger: tokenScope === "account" ? readCodexLedgerByAccount() : readCodexLedger(tokenScope === "session" ? activeId : void 0),
    authBusy,
    authAccountId,
    resetBusy,
    resetAccountId,
    loginUrl,
    notice: Date.now() < noticeUntil ? notice : void 0,
    updatedAt: Date.now()
  };
}
function finishAuth(result) {
  authBusy = "idle";
  authAccountId = "";
  login = void 0;
  loginUrl = "";
  expiresAt = 0;
  showNotice(result.message);
}
process.once("exit", () => login?.cancel());
async function handleAppAction(args) {
  const { action } = args;
  const reqSessionId = typeof args.sessionId === "string" ? args.sessionId : "";
  const { lang } = preferences();
  const t = HOST_STRINGS[lang];
  if (action !== "getState") {
    logActivity("app", "ui_action", { action, session: shortId(reqSessionId) });
  }
  switch (action) {
    case "getState":
      break;
    case "refresh": {
      const snapshot = await buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
      return { ...snapshot, notice: t.noticeRefreshed };
    }
    case "toggleOff":
    case "toggleGuard": {
      const [accountsProbe] = await metrics(lang, false);
      const activeSlot = (accountsProbe?.slots || []).find((s) => s.isActive) || accountsProbe?.slots?.[0];
      const limits = activeSlot?.limits || { at: 0, plan: "" };
      const toggle = action === "toggleOff" ? toggleOff : toggleGuard;
      showNotice(toggle(limits, reservePercent(), lang).message);
      break;
    }
    case "togglePriorityDefault":
      showNotice(togglePriorityDefault(lang).message);
      break;
    case "toggleWriteDefault":
      showNotice(toggleWriteDefault(lang).message);
      break;
    case "selectSession":
    case "toggleWrite":
    case "togglePriority": {
      const { sessions, activeId } = sessionsAndSelection(reqSessionId);
      const id = reqSessionId || (action === "selectSession" ? "" : activeId);
      if (!sessions.some((s) => s.conversationId === id)) showNotice(t.noticeInvalidSession);
      else if (action === "selectSession") {
        selectedSessionId = id;
        return buildPanelSnapshot({ sessionId: id });
      } else {
        const res = (action === "toggleWrite" ? toggleWrite : togglePriority)(id, lang);
        showNotice(res.message);
        return buildPanelSnapshot({ sessionId: id });
      }
      break;
    }
    case "setScope":
      if (!["all", "session", "account"].includes(args.scope)) throw new Error("Invalid token scope");
      tokenScope = args.scope;
      break;
    case "setLanguage":
      if (!["en", "vi"].includes(args.lang)) throw new Error("Invalid language");
      savePreference("lang", args.lang);
      notice = "";
      break;
    case "setCompact":
      if (!["codex", "agy"].includes(args.card) || typeof args.compact !== "boolean") throw new Error("Invalid card preference");
      if (args.card === "codex" && typeof args.accountId === "string" && args.accountId) {
        const curMap = { ...preferences().codexCompactMap, [args.accountId]: args.compact };
        savePreference("codexCompactMap", curMap);
      } else {
        savePreference(args.card + "Compact", args.compact);
      }
      break;
    case "addCodexAccount":
      if (authBusy === "idle") {
        const added = addCodexAccount();
        if (!added.ok || !added.account) {
          showNotice(lang === "vi" ? "\u0110\xE3 \u0111\u1EA1t s\u1ED1 t\xE0i kho\u1EA3n t\u1ED1i \u0111a." : "Maximum number of accounts reached.");
          break;
        }
        expiresAt = 0;
        authBusy = "login";
        authAccountId = added.account.id;
        showNotice(t.noticeOpeningLogin);
        login = startCodexLogin((url) => {
          loginUrl = url;
        }, lang, added.account.codexHome);
        void login.done.then(finishAuth);
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
      }
      break;
    case "removeCodexAccount": {
      const targetId = typeof args.accountId === "string" ? args.accountId : "";
      if (targetId && targetId !== "default") {
        const removed = removeCodexAccount(targetId);
        if (removed.ok) {
          expiresAt = 0;
          showNotice(lang === "vi" ? "\u0110\xE3 xo\xE1 h\u1ED3 s\u01A1 t\xE0i kho\u1EA3n Codex." : "Removed Codex account profile.");
          return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
        }
      }
      break;
    }
    case "selectCodexAccount": {
      const targetId = typeof args.accountId === "string" ? args.accountId : "";
      if (targetId) {
        const res = setActiveCodexAccount(targetId);
        if (res.ok) {
          const picked = res.store.accounts.find((a) => a.id === targetId);
          showNotice(lang === "vi" ? `\u0110ang d\xF9ng ${picked?.label || targetId} cho request Codex ti\u1EBFp theo.` : `Switched active Codex account to ${picked?.label || targetId}.`);
        } else if (res.reason === "locked") {
          showNotice(lang === "vi" ? "T\xE0i kho\u1EA3n n\xE0y \u0111ang b\u1ECB kho\xE1 \u2014 h\xE3y m\u1EDF kho\xE1 tr\u01B0\u1EDBc khi d\xF9ng." : "This account is locked \u2014 unlock it first.");
        }
      }
      break;
    }
    case "toggleCodexAccountLock": {
      const targetId = typeof args.accountId === "string" ? args.accountId : "";
      if (targetId) {
        const res = toggleCodexAccountLock(targetId);
        if (res.ok) {
          showNotice(res.locked ? lang === "vi" ? `\u0110\xE3 kho\xE1 ${res.label} \u2014 plugin s\u1EBD kh\xF4ng d\xF9ng t\xE0i kho\u1EA3n n\xE0y.` : `Locked ${res.label} \u2014 plugin will skip this account.` : lang === "vi" ? `\u0110\xE3 m\u1EDF kho\xE1 ${res.label}.` : `Unlocked ${res.label}.`);
        }
      }
      break;
    }
    case "codexLogin":
      if (authBusy === "idle") {
        const acc = findAccountHome(typeof args.accountId === "string" ? args.accountId : "");
        authBusy = "login";
        authAccountId = acc.id;
        showNotice(t.noticeOpeningLogin);
        login = startCodexLogin((url) => {
          loginUrl = url;
        }, lang, acc.codexHome);
        void login.done.then(finishAuth);
      }
      break;
    case "cancelLogin":
      login?.cancel();
      break;
    case "codexLogout":
      if (authBusy === "idle") {
        const acc = findAccountHome(typeof args.accountId === "string" ? args.accountId : "");
        authBusy = "logout";
        authAccountId = acc.id;
        showNotice(t.noticeLoggingOut);
        await runCodexLogout(lang, acc.codexHome).then(finishAuth);
      }
      break;
    case "codexResetQuota":
      if (!resetBusy) {
        const acc = findAccountHome(typeof args.accountId === "string" ? args.accountId : "");
        resetBusy = true;
        resetAccountId = acc.id;
        try {
          const res = await runCodexResetQuota(bin, lang, acc.codexHome);
          logActivity("app", "reset_quota", { ok: res.ok, outcome: res.outcome || "", account: acc.id });
          expiresAt = 0;
          showNotice(res.message);
          return await buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
        } finally {
          resetBusy = false;
          resetAccountId = "";
        }
      }
      break;
    default:
      throw new Error("Unknown Codex Router app action");
  }
  return buildPanelSnapshot({ sessionId: reqSessionId });
}
export {
  buildPanelSnapshot,
  handleAppAction
};
