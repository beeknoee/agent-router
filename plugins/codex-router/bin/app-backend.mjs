// src/mcp-app-backend.mjs
import { spawn as spawn3 } from "node:child_process";
import { dirname as dirname3 } from "node:path";
import { fileURLToPath } from "node:url";

// package.json
var package_default = {
  name: "codex-router",
  displayName: "Agent Router",
  description: "%ext.description%",
  version: "0.10.7",
  publisher: "beeknoee",
  author: "beeknoee",
  license: "MIT",
  repository: {
    type: "git",
    url: "https://github.com/beeknoee/agent-router"
  },
  bugs: {
    url: "https://github.com/beeknoee/agent-router/issues"
  },
  homepage: "https://github.com/beeknoee/agent-router#readme",
  engines: {
    vscode: "^1.85.0"
  },
  categories: [
    "Other"
  ],
  activationEvents: [
    "onStartupFinished"
  ],
  main: "./out/extension.js",
  scripts: {
    "build:ui": "node scripts/build-ui.mjs",
    typecheck: "tsc --noEmit",
    bundle: "esbuild src/extension.ts --bundle --platform=node --format=cjs --external:vscode --outfile=out/extension.js --sourcemap",
    "build:mcp-app": "node scripts/build-mcp-app.mjs",
    build: "npm run build:ui && npm run typecheck && npm run build:mcp-app && npm run bundle",
    "vscode:prepublish": "npm run build",
    package: "npm run build && npx @vscode/vsce package --no-dependencies"
  },
  devDependencies: {
    "@modelcontextprotocol/ext-apps": "^2.0.4",
    "@types/node": "^22.0.0",
    "@types/vscode": "^1.85.0",
    esbuild: "^0.25.0",
    preact: "^11.3.0",
    typescript: "^5.8.0"
  },
  contributes: {
    antigravityPlugins: [
      {
        name: "codex-router",
        path: "./plugins/codex-router",
        description: "%plugin.description%"
      }
    ],
    viewsContainers: {
      activitybar: [
        {
          id: "codex-router-sidebar",
          title: "Agent Router",
          icon: "media/icon.svg"
        }
      ]
    },
    views: {
      "codex-router-sidebar": [
        {
          type: "webview",
          id: "codex-router.panel",
          name: "%view.panel%"
        }
      ]
    },
    commands: [
      {
        command: "codex-router.openPanel",
        title: "%cmd.openPanel%"
      },
      {
        command: "codex-router.refresh",
        title: "%cmd.refresh%"
      }
    ],
    configuration: {
      title: "Agent Router",
      properties: {
        "codexRouter.language": {
          type: "string",
          enum: [
            "auto",
            "en",
            "vi",
            "zh",
            "es",
            "fr"
          ],
          default: "auto",
          description: "%cfg.language%"
        },
        "codexRouter.reservePercent": {
          type: "number",
          default: 30,
          minimum: 0,
          maximum: 100,
          description: "%cfg.reservePercent%"
        },
        "codexRouter.easyModel": {
          type: "string",
          default: "",
          description: "%cfg.easyModel%"
        },
        "codexRouter.easyEffort": {
          type: "string",
          default: "",
          description: "%cfg.easyEffort%"
        },
        "codexRouter.mediumModel": {
          type: "string",
          default: "",
          description: "%cfg.mediumModel%"
        },
        "codexRouter.mediumEffort": {
          type: "string",
          default: "",
          description: "%cfg.mediumEffort%"
        },
        "codexRouter.hardModel": {
          type: "string",
          default: "",
          description: "%cfg.hardModel%"
        },
        "codexRouter.hardEffort": {
          type: "string",
          default: "",
          description: "%cfg.hardEffort%"
        }
      }
    }
  }
};

// src/updates.ts
import { execFile as execFile2 } from "node:child_process";
import { randomUUID as randomUUID2 } from "node:crypto";
import { mkdirSync as mkdirSync2, readFileSync as readFileSync2, renameSync as renameSync2, rmSync as rmSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { homedir as homedir2 } from "node:os";
import { join as join2 } from "node:path";
import { promisify } from "node:util";

// src/state.ts
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative } from "node:path";

// src/i18n-locales.ts
var EXTRA_HOST_STRINGS = {
  zh: {
    statusTooltipInit: "\u6253\u5F00 Agent Router \u63A7\u5236\u9762\u677F",
    statusRunning: (n) => `$(sync~spin) \u667A\u80FD\u4F53\u8FD0\u884C\u4E2D (${n})`,
    statusDisabled: "Agent Router\uFF1A\u5DF2\u5173\u95ED",
    statusPausedPct: (pct) => `Codex\uFF1A\u5DF2\u6682\u505C (${pct}%)`,
    statusPaused: "Codex\uFF1A\u5DF2\u6682\u505C",
    statusMissing: "\uFF08\u672A\u5B89\u88C5 Codex\uFF09",
    statusLogin: "\uFF08\u672A\u767B\u5F55 Codex\uFF09",
    tooltipTitle: "Agent Router \u2014 \u70B9\u51FB\u6253\u5F00\u63A7\u5236\u9762\u677F",
    tooltipStateOff: "\u72B6\u6001\uFF1A\u5DF2\u5173\u95ED\uFF08\u6240\u6709\u5BF9\u8BDD\uFF09",
    tooltipStateAuto: (reserve) => `\u72B6\u6001\uFF1A\u5DF2\u81EA\u52A8\u6682\u505C\uFF085 \u5C0F\u65F6\u5269\u4F59\u989D\u5EA6 \u2264 ${reserve}%\uFF09`,
    tooltipStateOn: "\u72B6\u6001\uFF1A\u5DF2\u542F\u7528",
    tooltipCodex5h: (pct) => `Codex 5 \u5C0F\u65F6\u989D\u5EA6\uFF1A\u5269\u4F59 ${pct}%`,
    tooltipCodexWeek: (pct) => `Codex \u6BCF\u5468\u989D\u5EA6\uFF1A\u5269\u4F59 ${pct}%`,
    tooltipMode: (write) => `\u5F53\u524D\u5BF9\u8BDD\u6A21\u5F0F\uFF1A${write ? "\u53EF\u5199" : "\u53EA\u8BFB"}`,
    tooltipPriorityOn: "\u4F18\u5148\u6A21\u5F0F\uFF1A\u5DF2\u5F00\u542F",
    noticeRefreshing: "\u6B63\u5728\u5237\u65B0\u989D\u5EA6\u548C\u7EDF\u8BA1\u6570\u636E\u2026",
    noticeRefreshed: "\u5DF2\u66F4\u65B0\u81F3\u6700\u65B0\u6570\u636E\u3002",
    noticeInvalidSession: "\u5C1A\u672A\u68C0\u6D4B\u5230\u6709\u6548\u7684\u5BF9\u8BDD ID\u3002",
    noticeOpeningLogin: "\u6B63\u5728\u6253\u5F00\u6D4F\u89C8\u5668\u4EE5\u767B\u5F55 Codex\u2026",
    confirmLogoutTitle: "\u786E\u5B9A\u9000\u51FA\u5F53\u524D Codex CLI \u8D26\u53F7\u5417\uFF1F",
    confirmLogoutBtn: "\u9000\u51FA\u767B\u5F55",
    noticeLoggingOut: "\u6B63\u5728\u9000\u51FA Codex CLI\u2026",
    noticeCopiedLoginUrl: "\u5DF2\u5C06 Codex \u767B\u5F55\u94FE\u63A5\u590D\u5236\u5230\u526A\u8D34\u677F\u3002",
    stateOffDone: "\u5DF2\u5728\u6240\u6709\u5BF9\u8BDD\u4E2D\u505C\u7528 CLI \u4EFB\u52A1\u59D4\u6D3E\u3002",
    stateOffFail: "\u65E0\u6CD5\u4FDD\u5B58\u505C\u7528\u4EFB\u52A1\u59D4\u6D3E\u7684\u8BBE\u7F6E\u3002",
    stateOffBlocked: (reserve) => `5 \u5C0F\u65F6\u5269\u4F59\u989D\u5EA6 \u2264 ${reserve}%\u3002\u5982\u9700\u7EE7\u7EED\u59D4\u6D3E\u4EFB\u52A1\uFF0C\u8BF7\u5173\u95ED\u201C\u81EA\u52A8\u6682\u505C \u2264 ${reserve}%\u201D\u3002`,
    stateOnDone: "\u5DF2\u91CD\u65B0\u542F\u7528 CLI \u4EFB\u52A1\u59D4\u6D3E\u3002",
    stateOnFail: "\u65E0\u6CD5\u4FDD\u5B58\u542F\u7528\u4EFB\u52A1\u59D4\u6D3E\u7684\u8BBE\u7F6E\u3002",
    guardFail: "\u65E0\u6CD5\u4FDD\u5B58\u81EA\u52A8\u6682\u505C\u8BBE\u7F6E\u3002",
    guardOn: (reserve) => `\u5DF2\u542F\u7528\u81EA\u52A8\u6682\u505C\uFF1A5 \u5C0F\u65F6\u5269\u4F59\u989D\u5EA6 \u2264 ${reserve}% \u65F6\u6682\u505C\u3002`,
    guardOff: "\u5DF2\u5173\u95ED\u81EA\u52A8\u6682\u505C\u3002\u989D\u5EA6\u4E0D\u8DB3\u65F6\u4ECD\u4F1A\u7EE7\u7EED\u59D4\u6D3E\u4EFB\u52A1\u3002",
    writeFail: "\u65E0\u6CD5\u4FDD\u5B58\u8BFB\u5199\u6A21\u5F0F\u8BBE\u7F6E\u3002",
    writeOn: "\u5DF2\u542F\u7528\u53EF\u5199\u6A21\u5F0F\uFF1A\u53D7\u59D4\u6D3E\u7684\u667A\u80FD\u4F53\u53EF\u5728\u5F53\u524D\u5BF9\u8BDD\u4E2D\u7F16\u8F91\u9879\u76EE\u6587\u4EF6\u3002",
    writeOff: "\u5DF2\u5207\u56DE\u53EA\u8BFB\u6A21\u5F0F\u3002",
    priorityFail: "\u65E0\u6CD5\u4FDD\u5B58\u4F18\u5148\u6A21\u5F0F\u8BBE\u7F6E\u3002",
    priorityOn: "\u5DF2\u5F00\u542F\u4F18\u5148\u6A21\u5F0F\uFF1A\u667A\u80FD\u4F53\u4F1A\u59D4\u6D3E\u66F4\u591A\u4EFB\u52A1\uFF0C\u5305\u62EC\u9AD8\u96BE\u5EA6\u4EFB\u52A1\u3002",
    priorityOff: "\u5DF2\u5173\u95ED\u4F18\u5148\u6A21\u5F0F\u3002",
    priorityDefaultFail: "\u65E0\u6CD5\u4FDD\u5B58\u4F18\u5148\u6A21\u5F0F\u7684\u9ED8\u8BA4\u8BBE\u7F6E\u3002",
    priorityDefaultOn: "\u6240\u6709\u65B0\u5BF9\u8BDD\u90FD\u5C06\u9ED8\u8BA4\u5F00\u542F\u4F18\u5148\u6A21\u5F0F\u3002",
    priorityDefaultOff: "\u65B0\u5BF9\u8BDD\u5C06\u9ED8\u8BA4\u5173\u95ED\u4F18\u5148\u6A21\u5F0F\u3002",
    writeDefaultFail: "\u65E0\u6CD5\u4FDD\u5B58\u53EF\u5199\u6A21\u5F0F\u7684\u9ED8\u8BA4\u8BBE\u7F6E\u3002",
    writeDefaultOn: "\u6240\u6709\u65B0\u5BF9\u8BDD\u90FD\u5C06\u9ED8\u8BA4\u4F7F\u7528\u53EF\u5199\u6A21\u5F0F\u3002",
    writeDefaultOff: "\u65B0\u5BF9\u8BDD\u5C06\u9ED8\u8BA4\u4F7F\u7528\u53EA\u8BFB\u6A21\u5F0F\u3002",
    loginSpawnErr: (err) => `\u65E0\u6CD5\u542F\u52A8 codex login\uFF08${err}\uFF09\u3002`,
    loginRunErr: (err) => `\u65E0\u6CD5\u8FD0\u884C codex login\uFF1A${err}`,
    loginCancelled: "\u5DF2\u53D6\u6D88\u767B\u5F55 Codex\u3002",
    loginSuccess: "\u5DF2\u6210\u529F\u767B\u5F55 Codex\u3002",
    loginFailMsg: (tail) => `Codex \u767B\u5F55\u5931\u8D25\uFF1A${tail}`,
    loginFailCode: (code) => `Codex \u767B\u5F55\u5931\u8D25\uFF08\u9000\u51FA\u7801 ${code}\uFF09\u3002`,
    logoutRunErr: (err) => `\u65E0\u6CD5\u8FD0\u884C codex logout\uFF1A${err}`,
    logoutSuccess: "\u5DF2\u9000\u51FA Codex CLI\u3002",
    logoutFailCode: (code) => `\u9000\u51FA\u767B\u5F55\u5931\u8D25\uFF08\u9000\u51FA\u7801 ${code}\uFF09\u3002`,
    resetRunning: "\u6B63\u5728\u91CD\u7F6E Codex \u989D\u5EA6\u2026",
    resetSuccess: "Codex \u989D\u5EA6\u5DF2\u91CD\u7F6E\uFF01",
    resetNothing: "\u5F53\u524D\u6CA1\u6709\u53EF\u91CD\u7F6E\u7684\u989D\u5EA6\u5468\u671F\u3002",
    resetNoCredit: "\u6CA1\u6709\u53EF\u7528\u7684\u989D\u5EA6\u91CD\u7F6E\u6B21\u6570\u3002",
    resetAlready: "\u8FD9\u6B21\u91CD\u7F6E\u673A\u4F1A\u5DF2\u4F7F\u7528\u3002",
    resetFail: (err) => err ? `\u65E0\u6CD5\u91CD\u7F6E Codex \u989D\u5EA6\uFF08${err}\uFF09\u3002` : "\u65E0\u6CD5\u91CD\u7F6E Codex \u989D\u5EA6\u3002",
    agyReadErr: (detail) => detail ? `\u65E0\u6CD5\u8BFB\u53D6 Antigravity \u989D\u5EA6\uFF08${detail}\uFF09` : "\u65E0\u6CD5\u8BFB\u53D6 Antigravity \u989D\u5EA6\u3002"
  },
  es: {
    statusTooltipInit: "Abrir el panel de control de Agent Router",
    statusRunning: (n) => `$(sync~spin) Agente en ejecuci\xF3n (${n})`,
    statusDisabled: "Agent Router: desactivado",
    statusPausedPct: (pct) => `Codex: en pausa (${pct}%)`,
    statusPaused: "Codex: en pausa",
    statusMissing: " (Codex no est\xE1 instalado)",
    statusLogin: " (sin sesi\xF3n iniciada en Codex)",
    tooltipTitle: "Agent Router \u2014 Haz clic para abrir el panel de control",
    tooltipStateOff: "Estado: desactivado (todas las conversaciones)",
    tooltipStateAuto: (reserve) => `Estado: pausa autom\xE1tica (cuota restante de 5 h \u2264 ${reserve}%)`,
    tooltipStateOn: "Estado: activo",
    tooltipCodex5h: (pct) => `Cuota de Codex de 5 h: queda el ${pct}%`,
    tooltipCodexWeek: (pct) => `Cuota semanal de Codex: queda el ${pct}%`,
    tooltipMode: (write) => `Modo del chat actual: ${write ? "Escritura" : "Solo lectura"}`,
    tooltipPriorityOn: "Prioridad: activada",
    noticeRefreshing: "Actualizando las cuotas y las estad\xEDsticas\u2026",
    noticeRefreshed: "Datos actualizados.",
    noticeInvalidSession: "A\xFAn no se ha detectado un ID de conversaci\xF3n v\xE1lido.",
    noticeOpeningLogin: "Abriendo el navegador para iniciar sesi\xF3n en Codex\u2026",
    confirmLogoutTitle: "\xBFCerrar la sesi\xF3n de la cuenta actual de Codex CLI?",
    confirmLogoutBtn: "Cerrar sesi\xF3n",
    noticeLoggingOut: "Cerrando la sesi\xF3n de Codex CLI\u2026",
    noticeCopiedLoginUrl: "Se ha copiado el enlace de acceso a Codex al portapapeles.",
    stateOffDone: "Se ha desactivado la delegaci\xF3n de tareas a las CLI en todas las conversaciones.",
    stateOffFail: "No se ha podido guardar el ajuste para desactivar la delegaci\xF3n.",
    stateOffBlocked: (reserve) => `La cuota restante de 5 h es \u2264 ${reserve}%. Desactiva \xABPausa autom\xE1tica \u2264 ${reserve}%\xBB para seguir delegando tareas.`,
    stateOnDone: "Se ha reactivado la delegaci\xF3n de tareas a las CLI.",
    stateOnFail: "No se ha podido guardar el ajuste para activar la delegaci\xF3n.",
    guardFail: "No se ha podido guardar el ajuste de pausa autom\xE1tica.",
    guardOn: (reserve) => `Se ha activado la pausa autom\xE1tica cuando la cuota restante de 5 h sea \u2264 ${reserve}%.`,
    guardOff: "Pausa autom\xE1tica desactivada. La delegaci\xF3n seguir\xE1 activa aunque quede poca cuota.",
    writeFail: "No se ha podido guardar el modo de lectura o escritura.",
    writeOn: "Modo de escritura activado. Los agentes delegados pueden editar archivos del proyecto en esta conversaci\xF3n.",
    writeOff: "Se ha vuelto al modo de solo lectura.",
    priorityFail: "No se ha podido guardar el ajuste de prioridad.",
    priorityOn: "Prioridad activada. El agente delegar\xE1 m\xE1s tareas, incluidas las dif\xEDciles.",
    priorityOff: "Prioridad desactivada.",
    priorityDefaultFail: "No se ha podido guardar la prioridad predeterminada.",
    priorityDefaultOn: "Todos los chats nuevos comenzar\xE1n con la prioridad activada.",
    priorityDefaultOff: "Los chats nuevos comenzar\xE1n con la prioridad desactivada.",
    writeDefaultFail: "No se ha podido guardar el ajuste predeterminado del modo de escritura.",
    writeDefaultOn: "Todos los chats nuevos comenzar\xE1n en modo de escritura.",
    writeDefaultOff: "Los chats nuevos comenzar\xE1n en modo de solo lectura.",
    loginSpawnErr: (err) => `No se ha podido iniciar codex login (${err}).`,
    loginRunErr: (err) => `No se ha podido ejecutar codex login: ${err}`,
    loginCancelled: "Se ha cancelado el inicio de sesi\xF3n en Codex.",
    loginSuccess: "Se ha iniciado sesi\xF3n en Codex.",
    loginFailMsg: (tail) => `No se ha podido iniciar sesi\xF3n en Codex: ${tail}`,
    loginFailCode: (code) => `No se ha podido iniciar sesi\xF3n en Codex (c\xF3digo de salida ${code}).`,
    logoutRunErr: (err) => `No se ha podido ejecutar codex logout: ${err}`,
    logoutSuccess: "Se ha cerrado la sesi\xF3n de Codex CLI.",
    logoutFailCode: (code) => `No se ha podido cerrar la sesi\xF3n (c\xF3digo de salida ${code}).`,
    resetRunning: "Restableciendo la cuota de Codex\u2026",
    resetSuccess: "\xA1Se ha restablecido la cuota de Codex!",
    resetNothing: "En este momento no se puede restablecer la cuota de ning\xFAn periodo.",
    resetNoCredit: "No quedan cr\xE9ditos para restablecer la cuota.",
    resetAlready: "Este cr\xE9dito de restablecimiento ya se ha canjeado.",
    resetFail: (err) => err ? `No se ha podido restablecer la cuota de Codex (${err}).` : "No se ha podido restablecer la cuota de Codex.",
    agyReadErr: (detail) => detail ? `No se ha podido leer la cuota de Antigravity (${detail})` : "No se ha podido leer la cuota de Antigravity."
  },
  fr: {
    statusTooltipInit: "Ouvrir le panneau de contr\xF4le de Agent Router",
    statusRunning: (n) => `$(sync~spin) Agent en cours (${n})`,
    statusDisabled: "Agent Router : d\xE9sactiv\xE9",
    statusPausedPct: (pct) => `Codex : en pause (${pct} %)`,
    statusPaused: "Codex : en pause",
    statusMissing: " (Codex non install\xE9)",
    statusLogin: " (non connect\xE9 \xE0 Codex)",
    tooltipTitle: "Agent Router \u2014 Cliquez pour ouvrir le panneau de contr\xF4le",
    tooltipStateOff: "\xC9tat : d\xE9sactiv\xE9 (toutes les conversations)",
    tooltipStateAuto: (reserve) => `\xC9tat : pause automatique (quota restant sur 5 h \u2264 ${reserve} %)`,
    tooltipStateOn: "\xC9tat : actif",
    tooltipCodex5h: (pct) => `Quota Codex sur 5 h : il reste ${pct} %`,
    tooltipCodexWeek: (pct) => `Quota hebdomadaire de Codex : il reste ${pct} %`,
    tooltipMode: (write) => `Mode de la conversation en cours : ${write ? "\xC9criture" : "Lecture seule"}`,
    tooltipPriorityOn: "Priorit\xE9 : activ\xE9e",
    noticeRefreshing: "Actualisation des quotas et des statistiques\u2026",
    noticeRefreshed: "Les donn\xE9es sont \xE0 jour.",
    noticeInvalidSession: "Aucun identifiant de conversation valide d\xE9tect\xE9 pour le moment.",
    noticeOpeningLogin: "Ouverture du navigateur pour vous connecter \xE0 Codex\u2026",
    confirmLogoutTitle: "Se d\xE9connecter du compte Codex CLI actuel ?",
    confirmLogoutBtn: "Se d\xE9connecter",
    noticeLoggingOut: "D\xE9connexion de Codex CLI en cours\u2026",
    noticeCopiedLoginUrl: "Lien de connexion \xE0 Codex copi\xE9 dans le presse-papiers.",
    stateOffDone: "La d\xE9l\xE9gation de t\xE2ches aux CLI est d\xE9sactiv\xE9e dans toutes les conversations.",
    stateOffFail: "Impossible d\u2019enregistrer la d\xE9sactivation de la d\xE9l\xE9gation.",
    stateOffBlocked: (reserve) => `Le quota restant sur 5 h est \u2264 ${reserve} %. D\xE9sactivez \xAB Pause automatique \u2264 ${reserve} % \xBB pour continuer \xE0 d\xE9l\xE9guer des t\xE2ches.`,
    stateOnDone: "La d\xE9l\xE9gation de t\xE2ches aux CLI est r\xE9activ\xE9e.",
    stateOnFail: "Impossible d\u2019enregistrer l\u2019activation de la d\xE9l\xE9gation.",
    guardFail: "Impossible d\u2019enregistrer le r\xE9glage de pause automatique.",
    guardOn: (reserve) => `La pause automatique est activ\xE9e d\xE8s que le quota restant sur 5 h est \u2264 ${reserve} %.`,
    guardOff: "Pause automatique d\xE9sactiv\xE9e. La d\xE9l\xE9gation restera active m\xEAme si le quota est faible.",
    writeFail: "Impossible d\u2019enregistrer le mode de lecture ou d\u2019\xE9criture.",
    writeOn: "Mode \xE9criture activ\xE9. Les agents d\xE9l\xE9gu\xE9s peuvent modifier les fichiers du projet dans cette conversation.",
    writeOff: "Retour en lecture seule.",
    priorityFail: "Impossible d\u2019enregistrer le r\xE9glage de priorit\xE9.",
    priorityOn: "Priorit\xE9 activ\xE9e. L\u2019agent d\xE9l\xE9guera davantage de t\xE2ches, y compris des t\xE2ches difficiles.",
    priorityOff: "Priorit\xE9 d\xE9sactiv\xE9e.",
    priorityDefaultFail: "Impossible d\u2019enregistrer la priorit\xE9 par d\xE9faut.",
    priorityDefaultOn: "La priorit\xE9 sera activ\xE9e par d\xE9faut dans toutes les nouvelles conversations.",
    priorityDefaultOff: "La priorit\xE9 sera d\xE9sactiv\xE9e par d\xE9faut dans les nouvelles conversations.",
    writeDefaultFail: "Impossible d\u2019enregistrer le r\xE9glage par d\xE9faut du mode \xE9criture.",
    writeDefaultOn: "Toutes les nouvelles conversations commenceront en mode \xE9criture.",
    writeDefaultOff: "Les nouvelles conversations commenceront en lecture seule.",
    loginSpawnErr: (err) => `Impossible de lancer codex login (${err}).`,
    loginRunErr: (err) => `Impossible d\u2019ex\xE9cuter codex login : ${err}`,
    loginCancelled: "Connexion \xE0 Codex annul\xE9e.",
    loginSuccess: "Connexion \xE0 Codex r\xE9ussie.",
    loginFailMsg: (tail) => `\xC9chec de la connexion \xE0 Codex : ${tail}`,
    loginFailCode: (code) => `\xC9chec de la connexion \xE0 Codex (code de sortie ${code}).`,
    logoutRunErr: (err) => `Impossible d\u2019ex\xE9cuter codex logout : ${err}`,
    logoutSuccess: "D\xE9connexion de Codex CLI r\xE9ussie.",
    logoutFailCode: (code) => `\xC9chec de la d\xE9connexion (code de sortie ${code}).`,
    resetRunning: "R\xE9initialisation du quota de Codex\u2026",
    resetSuccess: "Le quota de Codex a \xE9t\xE9 r\xE9initialis\xE9 !",
    resetNothing: "Aucune p\xE9riode de quota ne peut \xEAtre r\xE9initialis\xE9e pour le moment.",
    resetNoCredit: "Aucun cr\xE9dit de r\xE9initialisation de quota disponible.",
    resetAlready: "Ce cr\xE9dit de r\xE9initialisation a d\xE9j\xE0 \xE9t\xE9 utilis\xE9.",
    resetFail: (err) => err ? `Impossible de r\xE9initialiser le quota de Codex (${err}).` : "Impossible de r\xE9initialiser le quota de Codex.",
    agyReadErr: (detail) => detail ? `Impossible de lire le quota d\u2019Antigravity (${detail})` : "Impossible de lire le quota d\u2019Antigravity."
  }
};
var EXTRA_WEBVIEW_STRINGS = {
  zh: {
    loading: "\u6B63\u5728\u52A0\u8F7D Agent Router\u2026",
    expandTip: "\u5C55\u5F00\u8BE6\u60C5",
    compactTip: "\u7D27\u51D1\u89C6\u56FE\uFF08\u901F\u89C8\uFF09",
    langSwitchTip: "\u5207\u6362\u8BED\u8A00",
    refresh: "\u5237\u65B0",
    updatedAtTip: "\u66F4\u65B0\u65F6\u95F4\uFF1A",
    accountLabel: "\u8D26\u53F7\uFF1A",
    planLabel: "\u5957\u9910\uFF1A",
    subscriptionExpiresLabel: "\u8BA2\u9605\u5230\u671F\uFF1A",
    accountApiKey: "\u5DF2\u4F7F\u7528 API \u5BC6\u94A5\u767B\u5F55",
    accountSignedIn: "\u5DF2\u767B\u5F55",
    accountNotSignedIn: "\u672A\u767B\u5F55",
    accountMissing: "\u672A\u5B89\u88C5 Codex CLI",
    dayUnit: "\u5929",
    hourUnit: "\u5C0F\u65F6",
    minUnit: "\u5206",
    notStarted: "\u5C1A\u672A\u5F00\u59CB",
    alreadyReset: "\u5DF2\u91CD\u7F6E",
    resetsIn: "\u8DDD\u91CD\u7F6E\u8FD8\u6709",
    win5h: "5 \u5C0F\u65F6",
    win5hShort: "5\u5C0F\u65F6",
    winWeek: "\u4E00\u5468",
    winWeekShort: "\u5468",
    winHoursSuffix: "\u5C0F\u65F6",
    winMinsSuffix: "\u5206",
    group3p: "\u7B2C\u4E09\u65B9\uFF083P\uFF09",
    groupOther: "\u5176\u4ED6",
    leftPrefix: "\u5269\u4F59 ",
    leftSuffix: "%",
    badgeMissing: "\u672A\u5B89\u88C5 Codex",
    badgeLogin: "\u672A\u767B\u5F55",
    badgeOff: "\u5DF2\u5173\u95ED",
    badgeAuto: "\u5DF2\u81EA\u52A8\u6682\u505C",
    badgeOn: "\u5DF2\u5F00\u542F",
    sectionSession: "\u6D3B\u8DC3\u5BF9\u8BDD",
    sessionAutoHint: "\u81EA\u52A8\u8DDF\u8E2A\u6700\u8FD1\u6D3B\u8DC3\u7684\u5BF9\u8BDD\u3002",
    sessionEmpty: "\u6682\u65E0\u5BF9\u8BDD\u8BB0\u5F55\u3002\u7ED9\u667A\u80FD\u4F53\u53D1\u4E00\u6761\u6D88\u606F\u5373\u53EF\u8BC6\u522B\u5F53\u524D\u5BF9\u8BDD\u3002",
    alertMissingHtml: "\u5728 PATH \u4E2D\u627E\u4E0D\u5230 <code>codex</code> \u547D\u4EE4\u3002\u8BF7\u8FD0\u884C <code>npm i -g @openai/codex</code> \u5B89\u88C5\uFF0C\u7136\u540E\u91CD\u542F IDE\u3002",
    alertLoginHtml: "\u5C1A\u672A\u767B\u5F55 Codex\u3002\u8BF7\u70B9\u51FB\u4E0B\u65B9\u7684<strong>\u767B\u5F55</strong>\uFF0C\u6216\u5728\u7EC8\u7AEF\u8FD0\u884C <code>codex login</code>\u3002",
    alertAutoPrefix: "Codex \u5DF2\u81EA\u52A8\u6682\u505C\uFF0C\u56E0\u4E3A 5 \u5C0F\u65F6\u5269\u4F59\u989D\u5EA6 \u2264 ",
    alertAutoMid: "%\u3002\u5173\u95ED\u201C\u4FDD\u7559 ",
    alertAutoSuffix: "%\u201D\u5373\u53EF\u7EE7\u7EED\u4F7F\u7528\u3002",
    alertOff: "\u6240\u6709\u5BF9\u8BDD\u5747\u5DF2\u505C\u7528 CLI \u4EFB\u52A1\u59D4\u6D3E\u3002Antigravity \u5C06\u5904\u7406\u6240\u6709\u4EFB\u52A1\u3002",
    alertWriteHtml: "\u6B64\u5BF9\u8BDD\u5DF2\u542F\u7528\u5199\u5165\u6A21\u5F0F\u3002\u53D7\u59D4\u6D3E\u7684\u667A\u80FD\u4F53\u53EF\u4EE5\u7F16\u8F91\u9879\u76EE\u6587\u4EF6\uFF0C\u4E3B\u667A\u80FD\u4F53\u968F\u540E\u4F1A\u68C0\u67E5 <code>git diff</code>\u3002",
    codexQuotaLowPrefix: "Codex \u989D\u5EA6\u4E0D\u8DB3\uFF08\u5269\u4F59\u989D\u5EA6\u6700\u4F4E\u7684\u65F6\u6BB5\u4EC5\u4F59 ",
    codexQuotaLowSuffix: "%\uFF09",
    codexQuotaTip: "Codex \u989D\u5EA6",
    agyQuotaLowPrefix: "Antigravity \u989D\u5EA6\u4E0D\u8DB3\uFF08\u5269\u4F59\u989D\u5EA6\u6700\u4F4E\u7684\u65F6\u6BB5\u4EC5\u4F59 ",
    agyQuotaLowSuffix: "%\uFF09",
    agyQuotaTip: "Antigravity \u989D\u5EA6",
    authSigningIn: "\u6B63\u5728\u767B\u5F55\u2026",
    authSigningOut: "\u6B63\u5728\u9000\u51FA\u2026",
    logoutTip: "\u9000\u51FA Codex CLI \u8D26\u53F7",
    loginTip: "\u901A\u8FC7\u6D4F\u89C8\u5668\u767B\u5F55 Codex CLI",
    healthAuthExpired: "\u4F1A\u8BDD\u5DF2\u8FC7\u671F \u2014 \u8BF7\u91CD\u65B0\u767B\u5F55",
    healthPlanExpired: "\u8BA2\u9605\u5DF2\u8FC7\u671F",
    healthQuotaExhausted: "\u5DF2\u8FBE\u5230\u914D\u989D\u6216\u901F\u7387\u9650\u5236",
    healthCliError: "CLI \u9519\u8BEF",
    reloginBtn: "\u91CD\u65B0\u767B\u5F55",
    resetCountZeroTip: "\u53EF\u7528\u989D\u5EA6\u91CD\u7F6E\u6B21\u6570\uFF1A0\uFF08\u6682\u65E0\u53EF\u7528\u6B21\u6570\uFF09",
    resetCountAvailPrefix: "\u53EF\u7528\u989D\u5EA6\u91CD\u7F6E\u6B21\u6570\uFF1A",
    resetCountAvailSuffix: "\n\u70B9\u51FB\u4F7F\u7528 1 \u6B21\u91CD\u7F6E\u673A\u4F1A\uFF0C\u91CD\u7F6E Codex \u989D\u5EA6\u3002",
    resetConfirmTitle: "\u91CD\u7F6E Codex \u989D\u5EA6\uFF1F",
    resetConfirmBodyPrefix: "\u4F7F\u7528 1 \u6B21\u91CD\u7F6E\u673A\u4F1A\u6765\u91CD\u7F6E Codex \u989D\u5EA6\uFF1F\uFF08\u5F53\u524D\u5269\u4F59 ",
    resetConfirmBodySuffix: " \u6B21\uFF09",
    resetConfirmBtn: "\u786E\u8BA4\u91CD\u7F6E",
    resetBusy: "\u6B63\u5728\u91CD\u7F6E\u2026",
    authWaiting: "\u7B49\u5F85\u5728\u6D4F\u89C8\u5668\u4E2D\u5B8C\u6210 Codex \u767B\u5F55\u2026",
    copyLink: "\u590D\u5236\u94FE\u63A5",
    openBrowser: "\u6253\u5F00\u6D4F\u89C8\u5668",
    fetchingLink: "\u6B63\u5728\u83B7\u53D6\u767B\u5F55\u94FE\u63A5\u2026",
    cancel: "\u53D6\u6D88",
    codexNoData: "\u6682\u65E0\u989D\u5EA6\u6570\u636E\u3002\u5728\u6B64\u8BBE\u5907\u4E0A\u8FD0\u884C\u4E00\u6B21 Codex \u5373\u53EF\u83B7\u53D6\u3002",
    agyNoData: "\u65E0\u6CD5\u8BFB\u53D6 Antigravity \u989D\u5EA6\u3002",
    runningPrefix: "\u6B63\u5728\u8FD0\u884C\uFF1A",
    noCallsPrefix: "\u6682\u65E0\u8C03\u7528\u8BB0\u5F55",
    noCallsSession: "\uFF08\u5F53\u524D\u5BF9\u8BDD\uFF09\u3002",
    noCallsAll: "\u3002",
    colModel: "\u6A21\u578B",
    colFresh: "\u672A\u7F13\u5B58",
    colCache: "\u7F13\u5B58",
    colCalls: "\u8C03\u7528\u6B21\u6570",
    rowTotal: "\u5408\u8BA1",
    freshFormula: "\u672A\u7F13\u5B58 = max(0, \u8F93\u5165 \u2212 \u5DF2\u7F13\u5B58\u8F93\u5165) + \u8F93\u51FA\u3002",
    sectionSwitches: "\u63A7\u5236",
    swOffName: "\u5F00\u542F / \u5173\u95ED",
    swOffSub: "\u9002\u7528\u4E8E\u6240\u6709\u5BF9\u8BDD",
    swOffTip: "\u542F\u7528\u6216\u505C\u7528 CLI \u4EFB\u52A1\u59D4\u6D3E\uFF08Codex \u548C Claude\uFF09",
    swPriorityName: "\u4F18\u5148",
    swPrioritySub: "\u6309\u5BF9\u8BDD\u8BBE\u7F6E \xB7 \u5305\u62EC\u9AD8\u96BE\u5EA6\u4EFB\u52A1",
    swScopeCustom: "\u81EA\u5B9A\u4E49",
    swScopeDefault: "\u9ED8\u8BA4",
    swPriorityTip: "\u6DFB\u52A0\u4F18\u5148\u4F7F\u7528 Agent Router \u7684\u63D0\u9192",
    swPriorityDefaultLabel: "\u9ED8\u8BA4",
    swPriorityDefaultTip: "\u59CB\u7EC8\u4E3A\u65B0\u5BF9\u8BDD\u542F\u7528\u4F18\u5148\u6A21\u5F0F\uFF08\u4ECE\u7B2C\u4E00\u6761\u6D88\u606F\u5F00\u59CB\uFF09",
    swGuardPrefix: "\u4FDD\u7559 ",
    swGuardSub: "\u5168\u5C40 \xB7 \u9884\u7559 5 \u5C0F\u65F6\u989D\u5EA6",
    swGuardTip: "5 \u5C0F\u65F6\u5269\u4F59\u989D\u5EA6\u4E0D\u8DB3\u65F6\u81EA\u52A8\u6682\u505C",
    swModeWrite: "\u5199\u5165",
    swModeRead: "\u53EA\u8BFB",
    swModeSub: "\u6309\u5BF9\u8BDD\u8BBE\u7F6E \xB7 \u9ED8\u8BA4\u53EA\u8BFB",
    swModeTip: "\u5141\u8BB8\u53D7\u59D4\u6D3E\u7684\u667A\u80FD\u4F53\u7F16\u8F91\u9879\u76EE\u6587\u4EF6",
    swWriteDefaultLabel: "\u9ED8\u8BA4",
    swWriteDefaultTip: "\u65B0\u5BF9\u8BDD\u4ECE\u7B2C\u4E00\u6761\u6D88\u606F\u8D77\u5C31\u542F\u7528\u5199\u5165\u6A21\u5F0F",
    sectionTokens: "Token \u7EDF\u8BA1",
    tabSession: "\u5BF9\u8BDD",
    tabAll: "\u5168\u90E8"
  },
  es: {
    loading: "Cargando Agent Router\u2026",
    expandTip: "Mostrar detalles",
    compactTip: "Vista compacta (resumen)",
    langSwitchTip: "Cambiar idioma",
    refresh: "Actualizar",
    updatedAtTip: "\xDAltima actualizaci\xF3n: ",
    accountLabel: "Cuenta: ",
    planLabel: "Plan: ",
    subscriptionExpiresLabel: "Vence el plan: ",
    accountApiKey: "Sesi\xF3n iniciada con clave de API",
    accountSignedIn: "Sesi\xF3n iniciada",
    accountNotSignedIn: "Sin sesi\xF3n",
    accountMissing: "Codex CLI sin instalar",
    dayUnit: "d",
    hourUnit: "h",
    minUnit: "min",
    notStarted: "a\xFAn no ha empezado",
    alreadyReset: "restablecida",
    resetsIn: "se restablece en",
    win5h: "5 horas",
    win5hShort: "5 h",
    winWeek: "Semana",
    winWeekShort: "Sem.",
    winHoursSuffix: " h",
    winMinsSuffix: " min",
    group3p: "De terceros (3P)",
    groupOther: "Otros",
    leftPrefix: "Queda un ",
    leftSuffix: " %",
    badgeMissing: "Falta Codex",
    badgeLogin: "Sin sesi\xF3n",
    badgeOff: "Desactivado",
    badgeAuto: "Pausa autom\xE1tica",
    badgeOn: "Activado",
    sectionSession: "Conversaci\xF3n activa",
    sessionAutoHint: "Sigue autom\xE1ticamente la conversaci\xF3n con actividad m\xE1s reciente.",
    sessionEmpty: "A\xFAn no hay conversaciones registradas. Env\xEDa un mensaje al agente para que detecte esta conversaci\xF3n.",
    alertMissingHtml: "No se encontr\xF3 el comando <code>codex</code> en PATH. Ejecuta <code>npm i -g @openai/codex</code> para instalarlo y reinicia el IDE.",
    alertLoginHtml: "No has iniciado sesi\xF3n en Codex. Haz clic en <strong>Iniciar sesi\xF3n</strong> m\xE1s abajo o ejecuta <code>codex login</code> en la terminal.",
    alertAutoPrefix: "Codex se ha pausado porque la cuota restante de 5 h es \u2264 ",
    alertAutoMid: " %. Desactiva \xABReservar ",
    alertAutoSuffix: " %\xBB para seguir us\xE1ndolo.",
    alertOff: "La delegaci\xF3n a las CLI est\xE1 desactivada en todas las conversaciones. Antigravity se encargar\xE1 de todas las tareas.",
    alertWriteHtml: "El modo de escritura est\xE1 activo en esta conversaci\xF3n. Los agentes delegados pueden editar archivos del proyecto y el agente principal revisar\xE1 despu\xE9s los cambios con <code>git diff</code>.",
    codexQuotaLowPrefix: "Queda poca cuota de Codex (m\xEDnimo entre periodos: ",
    codexQuotaLowSuffix: " %)",
    codexQuotaTip: "Cuota de Codex",
    agyQuotaLowPrefix: "Queda poca cuota de Antigravity (m\xEDnimo entre periodos: ",
    agyQuotaLowSuffix: " %)",
    agyQuotaTip: "Cuota de Antigravity",
    authSigningIn: "Iniciando sesi\xF3n\u2026",
    authSigningOut: "Cerrando sesi\xF3n\u2026",
    logoutTip: "Cerrar sesi\xF3n en Codex CLI",
    loginTip: "Iniciar sesi\xF3n en Codex CLI desde el navegador",
    healthAuthExpired: "Sesi\xF3n caducada \u2014 vuelve a iniciar sesi\xF3n",
    healthPlanExpired: "Suscripci\xF3n caducada",
    healthQuotaExhausted: "Se ha alcanzado la cuota o el l\xEDmite de solicitudes",
    healthCliError: "Error de CLI",
    reloginBtn: "Volver a iniciar sesi\xF3n",
    resetCountZeroTip: "Cr\xE9ditos para restablecer la cuota: 0 (ninguno disponible)",
    resetCountAvailPrefix: "Cr\xE9ditos para restablecer la cuota: ",
    resetCountAvailSuffix: "\nHaz clic para usar 1 cr\xE9dito y restablecer la cuota de Codex.",
    resetConfirmTitle: "\xBFRestablecer la cuota de Codex?",
    resetConfirmBodyPrefix: "\xBFUsar 1 cr\xE9dito para restablecer la cuota de Codex? (Cr\xE9ditos disponibles: ",
    resetConfirmBodySuffix: ")",
    resetConfirmBtn: "Confirmar restablecimiento",
    resetBusy: "Restableciendo\u2026",
    authWaiting: "Esperando a que inicies sesi\xF3n en Codex desde el navegador\u2026",
    copyLink: "Copiar enlace",
    openBrowser: "Abrir navegador",
    fetchingLink: "Obteniendo enlace de acceso\u2026",
    cancel: "Cancelar",
    codexNoData: "A\xFAn no hay datos de cuota. Ejecuta Codex una vez en este equipo para obtenerlos.",
    agyNoData: "No se pudo leer la cuota de Antigravity.",
    runningPrefix: "En ejecuci\xF3n: ",
    noCallsPrefix: "A\xFAn no hay llamadas",
    noCallsSession: " en esta conversaci\xF3n.",
    noCallsAll: ".",
    colModel: "Modelo",
    colFresh: "Sin cach\xE9",
    colCache: "Cach\xE9",
    colCalls: "Llamadas",
    rowTotal: "Total",
    freshFormula: "Sin cach\xE9 = max(0, entrada \u2212 entrada en cach\xE9) + salida.",
    sectionSwitches: "Controles",
    swOffName: "Activar / desactivar",
    swOffSub: "Se aplica a todas las conversaciones",
    swOffTip: "Activar o desactivar la delegaci\xF3n a las CLI de Codex y Claude",
    swPriorityName: "Prioridad",
    swPrioritySub: "Por chat \xB7 incluye tareas dif\xEDciles",
    swScopeCustom: "Personalizado",
    swScopeDefault: "Predeterminado",
    swPriorityTip: "A\xF1adir un recordatorio para dar prioridad a Agent Router",
    swPriorityDefaultLabel: "Por defecto",
    swPriorityDefaultTip: "Activar siempre la prioridad en las conversaciones nuevas desde el primer mensaje",
    swGuardPrefix: "Reservar ",
    swGuardSub: "Global \xB7 reserva cuota de 5 h",
    swGuardTip: "Pausar autom\xE1ticamente cuando quede poca cuota de 5 h",
    swModeWrite: "Escritura",
    swModeRead: "Solo lectura",
    swModeSub: "Por conversaci\xF3n \xB7 solo lectura por defecto",
    swModeTip: "Permitir que los agentes delegados editen archivos del proyecto",
    swWriteDefaultLabel: "Por defecto",
    swWriteDefaultTip: "Activar siempre el modo de escritura en las conversaciones nuevas desde el primer mensaje",
    sectionTokens: "Tokens",
    tabSession: "Chat",
    tabAll: "Todo"
  },
  fr: {
    loading: "Chargement de Agent Router\u2026",
    expandTip: "Afficher les d\xE9tails",
    compactTip: "Vue compacte (aper\xE7u)",
    langSwitchTip: "Changer de langue",
    refresh: "Actualiser",
    updatedAtTip: "Derni\xE8re mise \xE0 jour\xA0: ",
    accountLabel: "Compte\xA0: ",
    planLabel: "Forfait\xA0: ",
    subscriptionExpiresLabel: "Fin du forfait : ",
    accountApiKey: "Connexion par cl\xE9 API",
    accountSignedIn: "Connect\xE9",
    accountNotSignedIn: "Non connect\xE9",
    accountMissing: "Codex CLI non install\xE9",
    dayUnit: "j",
    hourUnit: "h",
    minUnit: "min",
    notStarted: "pas encore commenc\xE9",
    alreadyReset: "r\xE9initialis\xE9",
    resetsIn: "r\xE9initialisation dans",
    win5h: "5 heures",
    win5hShort: "5 h",
    winWeek: "Semaine",
    winWeekShort: "Sem.",
    winHoursSuffix: " h",
    winMinsSuffix: " min",
    group3p: "Tiers (3P)",
    groupOther: "Autres",
    leftPrefix: "Il reste ",
    leftSuffix: "\xA0%",
    badgeMissing: "Codex absent",
    badgeLogin: "Non connect\xE9",
    badgeOff: "D\xE9sactiv\xE9",
    badgeAuto: "Pause auto",
    badgeOn: "Activ\xE9",
    sectionSession: "Conversation active",
    sessionAutoHint: "Suit automatiquement la conversation dont l\u2019activit\xE9 est la plus r\xE9cente.",
    sessionEmpty: "Aucune conversation enregistr\xE9e. Envoyez un message \xE0 l\u2019agent pour qu\u2019il d\xE9tecte cette conversation.",
    alertMissingHtml: "Commande <code>codex</code> introuvable dans le PATH. Installez-la avec <code>npm i -g @openai/codex</code>, puis red\xE9marrez l\u2019IDE.",
    alertLoginHtml: "Vous n\u2019\xEAtes pas connect\xE9 \xE0 Codex. Cliquez sur <strong>Connexion</strong> ci-dessous ou lancez <code>codex login</code> dans un terminal.",
    alertAutoPrefix: "Codex s\u2019est mis en pause car le quota restant sur 5 h est \u2264 ",
    alertAutoMid: "\xA0%. D\xE9sactivez \xAB\xA0R\xE9server ",
    alertAutoSuffix: "\xA0%\xA0\xBB pour continuer \xE0 l\u2019utiliser.",
    alertOff: "La d\xE9l\xE9gation aux CLI est d\xE9sactiv\xE9e pour toutes les conversations. Antigravity traitera toutes les t\xE2ches.",
    alertWriteHtml: "Le mode \xE9criture est actif pour cette conversation. Les agents d\xE9l\xE9gu\xE9s peuvent modifier les fichiers du projet. L\u2019agent principal v\xE9rifiera ensuite les modifications avec <code>git diff</code>.",
    codexQuotaLowPrefix: "Quota Codex faible (minimum sur les p\xE9riodes\xA0: ",
    codexQuotaLowSuffix: "\xA0%)",
    codexQuotaTip: "Quota Codex",
    agyQuotaLowPrefix: "Quota Antigravity faible (minimum sur les p\xE9riodes\xA0: ",
    agyQuotaLowSuffix: "\xA0%)",
    agyQuotaTip: "Quota Antigravity",
    authSigningIn: "Connexion\u2026",
    authSigningOut: "D\xE9connexion\u2026",
    logoutTip: "Se d\xE9connecter du compte Codex CLI",
    loginTip: "Se connecter \xE0 Codex CLI depuis le navigateur",
    healthAuthExpired: "Session expir\xE9e \u2014 reconnectez-vous",
    healthPlanExpired: "Abonnement expir\xE9",
    healthQuotaExhausted: "Quota ou limite de d\xE9bit atteint",
    healthCliError: "Erreur de la CLI",
    reloginBtn: "Se reconnecter",
    resetCountZeroTip: "Cr\xE9dits de r\xE9initialisation du quota\xA0: 0 (aucun disponible)",
    resetCountAvailPrefix: "Cr\xE9dits de r\xE9initialisation du quota\xA0: ",
    resetCountAvailSuffix: "\nCliquez pour utiliser 1 cr\xE9dit et r\xE9initialiser le quota Codex.",
    resetConfirmTitle: "R\xE9initialiser le quota Codex\xA0?",
    resetConfirmBodyPrefix: "Utiliser 1 cr\xE9dit pour r\xE9initialiser votre quota Codex\xA0? (Cr\xE9dits disponibles\xA0: ",
    resetConfirmBodySuffix: ")",
    resetConfirmBtn: "Confirmer la r\xE9initialisation",
    resetBusy: "R\xE9initialisation\u2026",
    authWaiting: "En attente de connexion \xE0 Codex dans le navigateur\u2026",
    copyLink: "Copier le lien",
    openBrowser: "Ouvrir le navigateur",
    fetchingLink: "R\xE9cup\xE9ration du lien de connexion\u2026",
    cancel: "Annuler",
    codexNoData: "Aucune donn\xE9e de quota pour le moment. Lancez Codex une fois sur cette machine pour en obtenir.",
    agyNoData: "Impossible de lire le quota Antigravity.",
    runningPrefix: "En cours\xA0: ",
    noCallsPrefix: "Aucun appel pour le moment",
    noCallsSession: " dans cette conversation.",
    noCallsAll: ".",
    colModel: "Mod\xE8le",
    colFresh: "Hors cache",
    colCache: "Cache",
    colCalls: "Appels",
    rowTotal: "Total",
    freshFormula: "Hors cache = max(0, entr\xE9e \u2212 entr\xE9e en cache) + sortie.",
    sectionSwitches: "Contr\xF4les",
    swOffName: "Activer / d\xE9sactiver",
    swOffSub: "Pour toutes les conversations",
    swOffTip: "Activer ou d\xE9sactiver la d\xE9l\xE9gation aux CLI de Codex et de Claude",
    swPriorityName: "Priorit\xE9",
    swPrioritySub: "Par conversation \xB7 t\xE2ches difficiles incluses",
    swScopeCustom: "Personnalis\xE9",
    swScopeDefault: "Par d\xE9faut",
    swPriorityTip: "Ajouter un rappel pour donner la priorit\xE9 \xE0 Agent Router",
    swPriorityDefaultLabel: "Par d\xE9faut",
    swPriorityDefaultTip: "Toujours activer la priorit\xE9 d\xE8s le premier message de chaque nouvelle conversation",
    swGuardPrefix: "R\xE9server ",
    swGuardSub: "Global \xB7 r\xE9serve du quota sur 5 h",
    swGuardTip: "Mettre en pause automatiquement quand le quota restant sur 5 h est faible",
    swModeWrite: "\xC9criture",
    swModeRead: "Lecture seule",
    swModeSub: "Par conversation \xB7 lecture seule par d\xE9faut",
    swModeTip: "Autoriser les agents d\xE9l\xE9gu\xE9s \xE0 modifier les fichiers du projet",
    swWriteDefaultLabel: "Par d\xE9faut",
    swWriteDefaultTip: "Toujours activer le mode \xE9criture d\xE8s le premier message d\u2019une nouvelle conversation",
    sectionTokens: "Tokens",
    tabSession: "Discussion",
    tabAll: "Tout"
  }
};
var UI_NEW_STRINGS = {
  en: {
    tabAccount: "Account",
    colAcct: "Acct",
    colIn: "In",
    colOut: "Out",
    colReas: "Reas.",
    runningTitle: "Running",
    runningTaskLabel: "Task: ",
    runningSessionLabel: "Session: ",
    settingsTitle: "Settings",
    settingsTip: "Settings",
    languageLabel: "Language",
    swOffInfo: "Controls Codex CLI and Claude CLI across all conversations. APIs in Primary mode stay available when switched off.",
    beeModeFallbackTip: "Automatically switch to this API when CLI accounts (Codex / Claude) hit the reserve limit or are locked.",
    beeModePrimaryTip: "Use the selected API model directly instead of Codex / Claude CLI.",
    tipCalls: "Total calls",
    beeSectionHint: "Beeknoee endpoint is pre-configured \u2014 paste your API Key to use as fallback or route other models.",
    beeModeLabel: "Routing Mode",
    beeModeOff: "Off",
    beeModeFallback: "Fallback",
    beeModePrimary: "Bee First",
    beeTest: "Test",
    beeRetest: "Re-test",
    beeSave: "Save",
    beeClose: "Close",
    beeNoKey: "API key not configured",
    beeAddKey: "Add API Key",
    beeAddModelTitle: "Add Beeknoee API Model",
    beeAddModelBtn: "Add",
    beeAddModelPlaceholder: "Search or enter Model ID...",
    beeKeyErr: "Key err",
    beeBalTotal: "Total balance",
    beeBalMain: "Main wallet",
    beeBalBonus: "Bonus balance"
  },
  vi: {
    tabAccount: "T\xE0i kho\u1EA3n",
    colAcct: "TK",
    colIn: "V\xE0o",
    colOut: "Ra",
    colReas: "Suy",
    runningTitle: "\u0110ang ch\u1EA1y",
    runningTaskLabel: "L\u1EC7nh: ",
    runningSessionLabel: "Phi\xEAn: ",
    settingsTitle: "C\xE0i \u0111\u1EB7t",
    settingsTip: "C\xE0i \u0111\u1EB7t",
    languageLabel: "Ng\xF4n ng\u1EEF",
    swOffInfo: "\xC1p d\u1EE5ng cho Codex CLI v\xE0 Claude CLI trong m\u1ECDi h\u1ED9i tho\u1EA1i. C\xE1c API \u1EDF ch\u1EBF \u0111\u1ED9 \u01AFu ti\xEAn v\u1EABn ho\u1EA1t \u0111\u1ED9ng khi t\u1EAFt.",
    beeModeFallbackTip: "T\u1EF1 \u0111\u1ED9ng chuy\u1EC3n sang API khi c\xE1c t\xE0i kho\u1EA3n CLI (Codex / Claude) ch\u1EA1m ng\u01B0\u1EE1ng b\u1EA3o v\u1EC7 ho\u1EB7c b\u1ECB kho\xE1.",
    beeModePrimaryTip: "G\u1ECDi th\u1EB3ng model API \u0111ang ch\u1ECDn thay v\xEC Codex / Claude CLI.",
    tipCalls: "T\u1ED5ng s\u1ED1 l\u01B0\u1EE3t g\u1ECDi",
    beeSectionHint: "Endpoint Beeknoee \u0111\xE3 \u0111\u01B0\u1EE3c c\xE0i s\u1EB5n \u2014 d\xE1n API Key \u0111\u1EC3 d\xF9ng khi h\u1EBFt quota CLI ho\u1EB7c \u0111i\u1EC1u ph\u1ED1i model kh\xE1c.",
    beeModeLabel: "Ch\u1EBF \u0111\u1ED9 \u0111i\u1EC1u ph\u1ED1i",
    beeModeOff: "T\u1EAFt",
    beeModeFallback: "D\u1EF1 ph\xF2ng",
    beeModePrimary: "\u01AFu ti\xEAn",
    beeTest: "Ki\u1EC3m tra",
    beeRetest: "Ki\u1EC3m tra l\u1EA1i",
    beeSave: "L\u01B0u",
    beeClose: "\u0110\xF3ng",
    beeNoKey: "Ch\u01B0a c\u1EA5u h\xECnh API Key",
    beeAddKey: "Th\xEAm API Key",
    beeAddModelTitle: "Th\xEAm Model Beeknoee API",
    beeAddModelBtn: "Th\xEAm",
    beeAddModelPlaceholder: "T\xECm ho\u1EB7c nh\u1EADp Model ID...",
    beeKeyErr: "L\u1ED7i key",
    beeBalTotal: "T\u1ED5ng s\u1ED1 d\u01B0",
    beeBalMain: "V\xED ch\xEDnh",
    beeBalBonus: "Khuy\u1EBFn m\xE3i"
  },
  zh: {
    tabAccount: "\u8D26\u53F7",
    colAcct: "\u8D26\u53F7",
    colIn: "\u8F93\u5165",
    colOut: "\u8F93\u51FA",
    colReas: "\u63A8\u7406",
    runningTitle: "\u6B63\u5728\u8FD0\u884C",
    runningTaskLabel: "\u4EFB\u52A1\uFF1A",
    runningSessionLabel: "\u4F1A\u8BDD\uFF1A",
    settingsTitle: "\u8BBE\u7F6E",
    settingsTip: "\u8BBE\u7F6E",
    languageLabel: "\u8BED\u8A00",
    swOffInfo: "\u63A7\u5236\u6240\u6709\u5BF9\u8BDD\u4E2D\u7684 Codex CLI \u548C Claude CLI\u3002\u5173\u95ED\u540E\uFF0C\u5904\u4E8E\u4F18\u5148\u6A21\u5F0F\u7684 API \u4ECD\u7136\u53EF\u7528\u3002",
    beeModeFallbackTip: "\u5F53 CLI \u8D26\u53F7\uFF08Codex \u6216 Claude\uFF09\u7684\u5269\u4F59\u989D\u5EA6\u964D\u81F3\u9884\u7559\u9608\u503C\u6216\u8D26\u53F7\u88AB\u9501\u5B9A\u65F6\uFF0C\u81EA\u52A8\u5207\u6362\u5230\u6B64 API\u3002",
    beeModePrimaryTip: "\u76F4\u63A5\u4F7F\u7528\u6240\u9009\u7684 API \u6A21\u578B\uFF0C\u4EE3\u66FF Codex CLI \u6216 Claude CLI\u3002",
    tipCalls: "\u603B\u8C03\u7528\u6B21\u6570",
    beeSectionHint: "\u5DF2\u9884\u8BBE Beeknoee \u63A5\u53E3\u5730\u5740\u3002\u7C98\u8D34 API \u5BC6\u94A5\uFF0C\u5373\u53EF\u5728 CLI \u989D\u5EA6\u7528\u5C3D\u65F6\u5207\u6362\u5230 Beeknoee\uFF0C\u6216\u901A\u8FC7\u5B83\u8C03\u7528\u5176\u4ED6\u6A21\u578B\u3002",
    beeModeLabel: "\u8DEF\u7531\u6A21\u5F0F",
    beeModeOff: "\u5173\u95ED",
    beeModeFallback: "\u5907\u7528",
    beeModePrimary: "\u4F18\u5148\u4F7F\u7528 Bee",
    beeTest: "\u6D4B\u8BD5",
    beeRetest: "\u91CD\u65B0\u6D4B\u8BD5",
    beeSave: "\u4FDD\u5B58",
    beeClose: "\u5173\u95ED",
    beeNoKey: "\u672A\u914D\u7F6E API \u5BC6\u94A5",
    beeAddKey: "\u6DFB\u52A0 API \u5BC6\u94A5",
    beeAddModelTitle: "\u6DFB\u52A0 Beeknoee API \u6A21\u578B",
    beeAddModelBtn: "\u6DFB\u52A0",
    beeAddModelPlaceholder: "\u641C\u7D22\u6216\u8F93\u5165\u6A21\u578B ID\u2026",
    beeKeyErr: "\u5BC6\u94A5\u9519\u8BEF",
    beeBalTotal: "\u603B\u4F59\u989D",
    beeBalMain: "\u4E3B\u94B1\u5305",
    beeBalBonus: "\u8D60\u9001\u4F59\u989D"
  },
  es: {
    tabAccount: "Cuenta",
    colAcct: "Cta.",
    colIn: "Ent.",
    colOut: "Sal.",
    colReas: "Razon.",
    runningTitle: "En ejecuci\xF3n",
    runningTaskLabel: "Tarea: ",
    runningSessionLabel: "Sesi\xF3n: ",
    settingsTitle: "Ajustes",
    settingsTip: "Configuraci\xF3n",
    languageLabel: "Idioma",
    swOffInfo: "Controla Codex CLI y Claude CLI en todas las conversaciones. Al desactivarlos, las API en modo prioritario siguen disponibles.",
    beeModeFallbackTip: "Cambiar autom\xE1ticamente a esta API cuando las cuentas de CLI (Codex o Claude) alcancen el umbral de reserva o est\xE9n bloqueadas.",
    beeModePrimaryTip: "Usar directamente el modelo de API seleccionado en lugar de Codex CLI o Claude CLI.",
    tipCalls: "Total de llamadas",
    beeSectionHint: "La URL de la API de Beeknoee ya est\xE1 configurada. Pega tu clave de API para usar Beeknoee como respaldo o enviar solicitudes a otros modelos.",
    beeModeLabel: "Modo de enrutamiento",
    beeModeOff: "Desactivado",
    beeModeFallback: "De respaldo",
    beeModePrimary: "Bee primero",
    beeTest: "Probar",
    beeRetest: "Volver a probar",
    beeSave: "Guardar",
    beeClose: "Cerrar",
    beeNoKey: "Clave de API sin configurar",
    beeAddKey: "A\xF1adir clave de API",
    beeAddModelTitle: "A\xF1adir modelo de la API de Beeknoee",
    beeAddModelBtn: "A\xF1adir",
    beeAddModelPlaceholder: "Busca o introduce el ID del modelo\u2026",
    beeKeyErr: "Error de clave",
    beeBalTotal: "Saldo total",
    beeBalMain: "Monedero principal",
    beeBalBonus: "Saldo promocional"
  },
  fr: {
    tabAccount: "Compte",
    colAcct: "Cpte",
    colIn: "Entr\xE9e",
    colOut: "Sortie",
    colReas: "Rais.",
    runningTitle: "En cours",
    runningTaskLabel: "T\xE2che\xA0: ",
    runningSessionLabel: "Session\xA0: ",
    settingsTitle: "Param\xE8tres",
    settingsTip: "Param\xE8tres",
    languageLabel: "Langue",
    swOffInfo: "Contr\xF4le Codex CLI et Claude CLI dans toutes les conversations. Les API en mode prioritaire restent disponibles apr\xE8s la d\xE9sactivation des CLI.",
    beeModeFallbackTip: "Basculer automatiquement vers cette API lorsque les comptes CLI (Codex ou Claude) atteignent le seuil de r\xE9serve ou sont verrouill\xE9s.",
    beeModePrimaryTip: "Utiliser directement le mod\xE8le d\u2019API s\xE9lectionn\xE9 \xE0 la place de Codex CLI ou de Claude CLI.",
    tipCalls: "Nombre total d\u2019appels",
    beeSectionHint: "L\u2019adresse de l\u2019API Beeknoee est pr\xE9configur\xE9e. Collez votre cl\xE9 API pour utiliser Beeknoee en secours ou acheminer des requ\xEAtes vers d\u2019autres mod\xE8les.",
    beeModeLabel: "Mode de routage",
    beeModeOff: "D\xE9sactiv\xE9",
    beeModeFallback: "En secours",
    beeModePrimary: "Priorit\xE9 \xE0 Bee",
    beeTest: "Tester",
    beeRetest: "Tester \xE0 nouveau",
    beeSave: "Enregistrer",
    beeClose: "Fermer",
    beeNoKey: "Cl\xE9 API non configur\xE9e",
    beeAddKey: "Ajouter une cl\xE9 API",
    beeAddModelTitle: "Ajouter un mod\xE8le de l\u2019API Beeknoee",
    beeAddModelBtn: "Ajouter",
    beeAddModelPlaceholder: "Rechercher ou saisir l\u2019ID du mod\xE8le\u2026",
    beeKeyErr: "Erreur de cl\xE9",
    beeBalTotal: "Solde total",
    beeBalMain: "Portefeuille principal",
    beeBalBonus: "Solde bonus"
  }
};
var UPGRADE4_STRINGS = {
  en: {
    reserveLabel: "Keep 5h quota reserve",
    reserveTip: "Auto-pause CLI accounts (or switch to a fallback API) when 5h quota drops to or below this %.",
    beeSpent7d: "Last 7 days",
    beeSpentTotal: "Total spent",
    beeCallsUnit: "calls",
    beeTopUp: "Top up",
    beeOpenDashTip: "Click to open Beeknoee Dashboard",
    beeLowBalTip: "Balance is low \u2014 click to top up on Beeknoee",
    stopTaskTip: "Stop this running task"
  },
  vi: {
    reserveLabel: "Gi\u1EEF l\u1EA1i h\u1EA1n m\u1EE9c 5h",
    reserveTip: "T\u1EF1 t\u1EA1m d\u1EEBng t\xE0i kho\u1EA3n CLI (ho\u1EB7c chuy\u1EC3n sang API d\u1EF1 ph\xF2ng) khi h\u1EA1n m\u1EE9c 5h t\u1EE5t xu\u1ED1ng \u2264 m\u1EE9c % n\xE0y.",
    beeSpent7d: "7 ng\xE0y g\u1EA7n \u0111\xE2y",
    beeSpentTotal: "T\u1ED5ng \u0111\xE3 d\xF9ng",
    beeCallsUnit: "l\u01B0\u1EE3t",
    beeTopUp: "N\u1EA1p th\xEAm",
    beeOpenDashTip: "B\u1EA5m \u0111\u1EC3 m\u1EDF Beeknoee Dashboard",
    beeLowBalTip: "S\u1ED1 d\u01B0 th\u1EA5p \u2014 b\u1EA5m \u0111\u1EC3 n\u1EA1p th\xEAm tr\xEAn Beeknoee",
    stopTaskTip: "D\u1EEBng l\u1EC7nh \u0111ang ch\u1EA1y n\xE0y"
  },
  zh: {
    reserveLabel: "\u9884\u7559 5 \u5C0F\u65F6\u989D\u5EA6",
    reserveTip: "\u5F53 5 \u5C0F\u65F6\u5269\u4F59\u989D\u5EA6\u964D\u81F3\u8BE5\u767E\u5206\u6BD4\u6216\u66F4\u4F4E\u65F6\uFF0C\u81EA\u52A8\u6682\u505C\u4F7F\u7528 CLI \u8D26\u53F7\uFF08\u6216\u5207\u6362\u5230\u5907\u7528 API\uFF09\u3002",
    beeSpent7d: "\u8FD1 7 \u5929\u6D88\u8D39",
    beeSpentTotal: "\u7D2F\u8BA1\u6D88\u8D39",
    beeCallsUnit: "\u6B21",
    beeTopUp: "\u5145\u503C",
    beeOpenDashTip: "\u70B9\u51FB\u6253\u5F00 Beeknoee \u63A7\u5236\u53F0",
    beeLowBalTip: "\u4F59\u989D\u504F\u4F4E\uFF0C\u70B9\u51FB\u524D\u5F80 Beeknoee \u5145\u503C",
    stopTaskTip: "\u505C\u6B62\u6B64\u8FD0\u884C\u4E2D\u7684\u4EFB\u52A1"
  },
  es: {
    reserveLabel: "Reservar parte de la cuota de 5 h",
    reserveTip: "Las cuentas de CLI se pausan autom\xE1ticamente (o se cambia a una API de respaldo) cuando la cuota restante de 5 h baja a este porcentaje o menos.",
    beeSpent7d: "\xDAltimos 7 d\xEDas",
    beeSpentTotal: "Gasto total",
    beeCallsUnit: "llamadas",
    beeTopUp: "Recargar",
    beeOpenDashTip: "Haz clic para abrir el panel de Beeknoee",
    beeLowBalTip: "Saldo bajo. Haz clic para recargar en Beeknoee",
    stopTaskTip: "Detener esta tarea en curso"
  },
  fr: {
    reserveLabel: "R\xE9server une partie du quota de 5 h",
    reserveTip: "Si le quota restant sur 5 h tombe \xE0 ce pourcentage ou en dessous, les comptes CLI sont automatiquement mis en pause (ou une API de secours prend le relais).",
    beeSpent7d: "7 derniers jours",
    beeSpentTotal: "D\xE9penses totales",
    beeCallsUnit: "appels",
    beeTopUp: "Recharger",
    beeOpenDashTip: "Cliquez pour ouvrir le tableau de bord Beeknoee",
    beeLowBalTip: "Solde faible. Cliquez pour recharger sur Beeknoee",
    stopTaskTip: "Arr\xEAter cette t\xE2che en cours"
  }
};
var UPGRADE5_STRINGS = {
  en: {
    hideBeeCardTip: "Hide Beeknoee API card (re-enable in Settings)",
    showBeeCardLabel: "Show Beeknoee API card",
    githubTip: "Open Agent Router on GitHub"
  },
  vi: {
    hideBeeCardTip: "\u1EA8n th\u1EBB Beeknoee API (b\u1EADt l\u1EA1i trong C\xE0i \u0111\u1EB7t)",
    showBeeCardLabel: "Hi\u1EC7n th\u1EBB Beeknoee API",
    githubTip: "M\u1EDF Agent Router tr\xEAn GitHub"
  },
  zh: {
    hideBeeCardTip: "\u9690\u85CF Beeknoee API \u5361\u7247\uFF08\u53EF\u5728\u8BBE\u7F6E\u4E2D\u91CD\u65B0\u663E\u793A\uFF09",
    showBeeCardLabel: "\u663E\u793A Beeknoee API \u5361\u7247",
    githubTip: "\u5728 GitHub \u4E0A\u6253\u5F00 Agent Router"
  },
  es: {
    hideBeeCardTip: "Ocultar la tarjeta de Beeknoee API (puedes volver a mostrarla en Configuraci\xF3n)",
    showBeeCardLabel: "Mostrar la tarjeta de Beeknoee API",
    githubTip: "Abrir Agent Router en GitHub"
  },
  fr: {
    hideBeeCardTip: "Masquer la carte Beeknoee API (vous pouvez la r\xE9afficher dans les param\xE8tres)",
    showBeeCardLabel: "Afficher la carte Beeknoee API",
    githubTip: "Ouvrir Agent Router sur GitHub"
  }
};
var UPGRADE6_STRINGS = {
  en: {
    addonsTip: "Manage skills and add-ons",
    addonsTitle: "Skills & Add-ons",
    addonsInfoTip: "Install, enable, or disable curated MCP servers, plugins, and skills in Antigravity with one click.\n\u2022 MCP gives the AI tools it can call during a chat.\n\u2022 Plugin adds structured workflows for the AI to follow.\n\u2022 Skill adds domain-specific guidelines and prompts.\n\u2022 Enable only what you need to keep the AI\u2019s context small and responses fast.\n\u2022 Changes take effect in a new chat or after you refresh MCP servers.",
    addonsHint: "Enable only what you need \u2014 applies in a new chat or after refreshing MCP.",
    addonOpenRepoTip: "Open repository on GitHub",
    addonUninstallTip: "Uninstall this item",
    addonContext7Desc: "Context7 fetches current official library and framework docs on demand via MCP. The AI can check API details as it writes code and avoid outdated calls.",
    addonCodegraphDesc: "CodeGraph uses Tree-sitter syntax trees (ASTs) to build a local call graph. The AI can trace symbols, find their callers, and assess a change\u2019s impact across a large repository without reading every file.",
    addonSuperpowersDesc: "Superpowers loads a structured engineering workflow (Plan \u2192 TDD \u2192 Debug \u2192 Code Review) so the AI plans its edits, tests them, and reviews the result.",
    addonFrontendDesc: "Anthropic Frontend Design loads Anthropic\u2019s official UI/UX skill into Antigravity to help the AI create distinctive layouts, choose typography, and refine visual details without extra dependencies."
  },
  vi: {
    addonsTip: "Qu\u1EA3n l\xFD Skills v\xE0 ti\u1EC7n \xEDch m\u1EDF r\u1ED9ng",
    addonsTitle: "Skills & Ti\u1EC7n \xEDch",
    addonsInfoTip: "C\xE0i \u0111\u1EB7t, b\u1EADt ho\u1EB7c t\u1EAFt c\xE1c m\xE1y ch\u1EE7 MCP, plugin v\xE0 skill \u0111\xE3 \u0111\u01B0\u1EE3c tuy\u1EC3n ch\u1ECDn ngay trong Antigravity ch\u1EC9 v\u1EDBi m\u1ED9t l\u1EA7n nh\u1EA5p.\n\u2022 MCP cung c\u1EA5p c\xF4ng c\u1EE5 m\xE0 AI c\xF3 th\u1EC3 g\u1ECDi ngay khi tr\xF2 chuy\u1EC7n.\n\u2022 Plugin b\u1ED5 sung quy tr\xECnh l\xE0m vi\u1EC7c theo t\u1EEBng b\u01B0\u1EDBc.\n\u2022 Skill b\u1ED5 sung h\u01B0\u1EDBng d\u1EABn v\xE0 prompt theo chuy\xEAn m\xF4n.\n\u2022 Ch\u1EC9 b\u1EADt nh\u1EEFng m\u1EE5c c\u1EA7n d\xF9ng \u0111\u1EC3 ng\u1EEF c\u1EA3nh c\u1EE7a AI g\u1ECDn nh\u1EB9 v\xE0 AI ph\u1EA3n h\u1ED3i nhanh.\n\u2022 Thay \u0111\u1ED5i c\xF3 hi\u1EC7u l\u1EF1c trong cu\u1ED9c tr\xF2 chuy\u1EC7n m\u1EDBi ho\u1EB7c sau khi b\u1EA1n l\xE0m m\u1EDBi c\xE1c m\xE1y ch\u1EE7 MCP.",
    addonsHint: "Ch\u1EC9 b\u1EADt m\u1EE5c c\u1EA7n d\xF9ng \u2014 \xE1p d\u1EE5ng khi m\u1EDF chat m\u1EDBi ho\u1EB7c l\xE0m m\u1EDBi MCP.",
    addonOpenRepoTip: "M\u1EDF kho m\xE3 ngu\u1ED3n tr\xEAn GitHub",
    addonUninstallTip: "G\u1EE1 c\xE0i \u0111\u1EB7t m\u1EE5c n\xE0y",
    addonContext7Desc: "Context7 d\xF9ng MCP \u0111\u1EC3 l\u1EA5y t\xE0i li\u1EC7u ch\xEDnh th\u1EE9c m\u1EDBi nh\u1EA5t c\u1EE7a th\u01B0 vi\u1EC7n v\xE0 framework khi c\u1EA7n. AI c\xF3 th\u1EC3 tra c\xE1ch d\xF9ng API ngay l\xFAc vi\u1EBFt m\xE3 \u0111\u1EC3 tr\xE1nh d\xF9ng c\xFA ph\xE1p c\u0169.",
    addonCodegraphDesc: "CodeGraph d\xF9ng c\xE2y c\xFA ph\xE1p (AST) do Tree-sitter t\u1EA1o \u0111\u1EC3 x\xE2y d\u1EF1ng \u0111\u1ED3 th\u1ECB l\u1EDDi g\u1ECDi ngay tr\xEAn m\xE1y. AI c\xF3 th\u1EC3 l\u1EA7n theo c\xE1c k\xFD hi\u1EC7u trong m\xE3, t\xECm h\xE0m g\u1ECDi ch\xFAng v\xE0 \u0111\xE1nh gi\xE1 ph\u1EA1m vi \u1EA3nh h\u01B0\u1EDFng c\u1EE7a thay \u0111\u1ED5i trong kho m\xE3 l\u1EDBn m\xE0 kh\xF4ng c\u1EA7n \u0111\u1ECDc t\u1EEBng t\u1EC7p.",
    addonSuperpowersDesc: "Superpowers n\u1EA1p quy tr\xECnh ph\xE1t tri\u1EC3n theo t\u1EEBng b\u01B0\u1EDBc (L\u1EADp k\u1EBF ho\u1EA1ch \u2192 TDD \u2192 G\u1EE1 l\u1ED7i \u2192 R\xE0 so\xE1t m\xE3), gi\xFAp AI l\xEAn k\u1EBF ho\u1EA1ch tr\u01B0\u1EDBc khi s\u1EEDa v\xE0 ki\u1EC3m tra l\u1EA1i m\xE3 sau \u0111\xF3.",
    addonFrontendDesc: "Anthropic Frontend Design n\u1EA1p skill UI/UX ch\xEDnh th\u1EE9c c\u1EE7a Anthropic v\xE0o Antigravity, gi\xFAp AI t\u1EA1o b\u1ED1 c\u1EE5c c\xF3 n\xE9t ri\xEAng, ch\u1ECDn ki\u1EC3u ch\u1EEF ph\xF9 h\u1EE3p v\xE0 trau chu\u1ED1t giao di\u1EC7n m\xE0 kh\xF4ng c\u1EA7n th\xEAm th\u01B0 vi\u1EC7n."
  },
  zh: {
    addonsTip: "\u7BA1\u7406\u6280\u80FD\u548C\u6269\u5C55",
    addonsTitle: "\u6280\u80FD\u4E0E\u6269\u5C55",
    addonsInfoTip: "\u5728 Antigravity \u4E2D\u4E00\u952E\u5B89\u88C5\u3001\u542F\u7528\u6216\u505C\u7528\u7CBE\u9009\u7684 MCP \u670D\u52A1\u5668\u3001\u63D2\u4EF6\u548C\u6280\u80FD\u3002\n\u2022 MCP \u4E3A AI \u63D0\u4F9B\u53EF\u5728\u5BF9\u8BDD\u4E2D\u5B9E\u65F6\u8C03\u7528\u7684\u5DE5\u5177\u3002\n\u2022 Plugin \u4E3A AI \u63D0\u4F9B\u5206\u6B65\u9AA4\u7684\u5DE5\u4F5C\u6D41\u7A0B\u3002\n\u2022 Skill \u63D0\u4F9B\u7279\u5B9A\u9886\u57DF\u7684\u89C4\u5219\u548C\u63D0\u793A\u8BCD\u3002\n\u2022 \u53EA\u542F\u7528\u9700\u8981\u7684\u9879\u76EE\uFF0C\u4FDD\u6301 AI \u4E0A\u4E0B\u6587\u7CBE\u7B80\uFF0C\u8BA9\u54CD\u5E94\u66F4\u5FEB\u3002\n\u2022 \u66F4\u6539\u4F1A\u5728\u65B0\u5BF9\u8BDD\u4E2D\u6216\u5237\u65B0 MCP \u670D\u52A1\u5668\u540E\u751F\u6548\u3002",
    addonsHint: "\u6309\u9700\u542F\u7528 \u2014 \u5728\u65B0\u5BF9\u8BDD\u6216\u5237\u65B0 MCP \u540E\u751F\u6548\u3002",
    addonOpenRepoTip: "\u5728 GitHub \u4E0A\u6253\u5F00\u4ED3\u5E93",
    addonUninstallTip: "\u5378\u8F7D\u6B64\u9879\u76EE",
    addonContext7Desc: "Context7 \u901A\u8FC7 MCP \u6309\u9700\u83B7\u53D6\u5E93\u548C\u6846\u67B6\u7684\u6700\u65B0\u5B98\u65B9\u6587\u6863\uFF0C\u8BA9 AI \u5728\u7F16\u5199\u4EE3\u7801\u65F6\u6838\u5B9E API \u7528\u6CD5\uFF0C\u907F\u514D\u6CBF\u7528\u8FC7\u65F6\u7684\u8C03\u7528\u65B9\u5F0F\u3002",
    addonCodegraphDesc: "CodeGraph \u4F7F\u7528 Tree-sitter \u89E3\u6790\u51FA\u7684\u62BD\u8C61\u8BED\u6CD5\u6811\uFF08AST\uFF09\u5728\u672C\u5730\u6784\u5EFA\u8C03\u7528\u56FE\u3002AI \u65E0\u9700\u9010\u4E2A\u8BFB\u53D6\u6587\u4EF6\uFF0C\u5C31\u80FD\u5728\u5927\u578B\u4EE3\u7801\u5E93\u4E2D\u8FFD\u8E2A\u7B26\u53F7\u3001\u67E5\u627E\u8C03\u7528\u65B9\u5E76\u8BC4\u4F30\u6539\u52A8\u7684\u5F71\u54CD\u8303\u56F4\u3002",
    addonSuperpowersDesc: "Superpowers \u52A0\u8F7D\u5206\u6B65\u9AA4\u7684\u5DE5\u7A0B\u6D41\u7A0B\uFF08\u89C4\u5212 \u2192 \u6D4B\u8BD5\u9A71\u52A8\u5F00\u53D1 \u2192 \u8C03\u8BD5 \u2192 \u4EE3\u7801\u5BA1\u67E5\uFF09\uFF0C\u8BA9 AI \u5148\u89C4\u5212\u518D\u52A8\u624B\uFF0C\u5E76\u5BF9\u6539\u52A8\u8FDB\u884C\u6D4B\u8BD5\u548C\u5BA1\u67E5\u3002",
    addonFrontendDesc: "Anthropic Frontend Design \u5C06 Anthropic \u5B98\u65B9\u7684 UI/UX \u8BBE\u8BA1\u6280\u80FD\u52A0\u8F7D\u5230 Antigravity\uFF0C\u5E2E\u52A9 AI \u8BBE\u8BA1\u6709\u8FA8\u8BC6\u5EA6\u7684\u5E03\u5C40\u3001\u4F18\u5316\u5B57\u4F53\u6392\u7248\u5E76\u6253\u78E8\u754C\u9762\u7EC6\u8282\uFF0C\u65E0\u9700\u5F15\u5165\u989D\u5916\u4F9D\u8D56\u3002"
  },
  es: {
    addonsTip: "Gestionar habilidades y complementos",
    addonsTitle: "Habilidades y complementos",
    addonsInfoTip: "Instala, activa o desactiva con un clic servidores MCP, plugins y habilidades seleccionados para Antigravity.\n\u2022 MCP ofrece herramientas que la IA puede usar durante el chat.\n\u2022 Plugin a\xF1ade flujos de trabajo con pasos definidos.\n\u2022 Skill a\xF1ade reglas y prompts espec\xEDficos de cada \xE1mbito.\n\u2022 Activa solo lo que necesites para mantener el contexto ligero y agilizar las respuestas.\n\u2022 Los cambios se aplican en un chat nuevo o al actualizar los servidores MCP.",
    addonsHint: "Activa solo lo necesario \u2014 se aplica en un chat nuevo o al actualizar MCP.",
    addonOpenRepoTip: "Abrir el repositorio en GitHub",
    addonUninstallTip: "Desinstalar este elemento",
    addonContext7Desc: "Context7 obtiene bajo demanda la documentaci\xF3n oficial m\xE1s reciente de bibliotecas y frameworks a trav\xE9s de MCP. As\xED, la IA puede comprobar c\xF3mo se usa una API y evitar llamadas obsoletas.",
    addonCodegraphDesc: "CodeGraph usa los \xE1rboles de sintaxis abstracta (AST) de Tree-sitter para crear un grafo de llamadas local. As\xED, la IA puede rastrear s\xEDmbolos, localizar el c\xF3digo que los invoca y evaluar el impacto de un cambio en un repositorio grande sin leer cada archivo.",
    addonSuperpowersDesc: "Superpowers incorpora un flujo de ingenier\xEDa por etapas (Planificaci\xF3n \u2192 TDD \u2192 Depuraci\xF3n \u2192 Revisi\xF3n de c\xF3digo) para que la IA planifique los cambios, los pruebe y revise el resultado.",
    addonFrontendDesc: "Anthropic Frontend Design carga en Antigravity la habilidad oficial de dise\xF1o UI/UX de Anthropic para que la IA cree composiciones con personalidad, elija la tipograf\xEDa y cuide los detalles visuales sin a\xF1adir dependencias."
  },
  fr: {
    addonsTip: "G\xE9rer les comp\xE9tences et les extensions",
    addonsTitle: "Comp\xE9tences et extensions",
    addonsInfoTip: "Installez, activez ou d\xE9sactivez en un clic une s\xE9lection de serveurs MCP, de plugins et de comp\xE9tences dans Antigravity.\n\u2022 MCP fournit des outils que l\u2019IA peut appeler pendant la conversation.\n\u2022 Plugin ajoute des m\xE9thodes de travail organis\xE9es en \xE9tapes.\n\u2022 Skill ajoute des r\xE8gles et des consignes propres \xE0 un domaine.\n\u2022 Activez uniquement les \xE9l\xE9ments utiles pour limiter la taille du contexte et garder des r\xE9ponses rapides.\n\u2022 Les changements prennent effet dans une nouvelle conversation ou apr\xE8s actualisation des serveurs MCP.",
    addonsHint: "Activez l\u2019essentiel \u2014 effet dans un nouveau chat ou apr\xE8s actualisation MCP.",
    addonOpenRepoTip: "Ouvrir le d\xE9p\xF4t sur GitHub",
    addonUninstallTip: "D\xE9sinstaller cet \xE9l\xE9ment",
    addonContext7Desc: "Context7 r\xE9cup\xE8re \xE0 la demande, via MCP, la documentation officielle \xE0 jour des biblioth\xE8ques et des frameworks. L\u2019IA peut ainsi v\xE9rifier l\u2019usage d\u2019une API et \xE9viter les appels obsol\xE8tes.",
    addonCodegraphDesc: "CodeGraph construit un graphe d\u2019appels local \xE0 partir des arbres syntaxiques abstraits (AST) de Tree-sitter. L\u2019IA peut ainsi suivre les symboles, identifier le code qui les appelle et \xE9valuer l\u2019impact d\u2019une modification dans un grand d\xE9p\xF4t sans lire chaque fichier.",
    addonSuperpowersDesc: "Superpowers charge une m\xE9thode de d\xE9veloppement par \xE9tapes (Planification \u2192 TDD \u2192 D\xE9bogage \u2192 Revue de code) pour que l\u2019IA pr\xE9pare ses modifications, les teste et en v\xE9rifie le r\xE9sultat.",
    addonFrontendDesc: "Anthropic Frontend Design charge dans Antigravity la comp\xE9tence officielle de conception UI/UX d\u2019Anthropic. L\u2019IA peut ainsi cr\xE9er des mises en page originales, soigner la typographie et affiner les d\xE9tails visuels sans ajouter de d\xE9pendances."
  }
};
var UPGRADE7_STRINGS = {
  en: {
    tabGeneral: "General",
    tabCodexModels: "Codex models",
    tabBeeApi: "Beeknoee API",
    routingSectionTitle: "Codex CLI model routing",
    routingReadTab: "Read-only",
    routingWriteTab: "Write",
    tierEasyLabel: "Easy",
    tierMediumLabel: "Medium",
    tierHardLabel: "Hard",
    routingModelCol: "Model",
    routingEffortCol: "Reasoning effort",
    routingResetBtn: "Reset to defaults",
    routingSavedMsg: "Model routing saved.",
    beeRoutingTitle: "Beeknoee API model routing",
    beeRoutingUseActive: "Use active model on card",
    beeRoutingNoModelsHint: "Add a Beeknoee API model to choose it for a tier.",
    codexRoutingHint: "Choose a Codex model and reasoning effort for each tier in each mode.",
    beeRoutingHint: "Choose a model for each tier and mode, or use the active model on the Beeknoee API card."
  },
  vi: {
    tabGeneral: "Chung",
    tabCodexModels: "M\xF4 h\xECnh Codex",
    tabBeeApi: "Beeknoee API",
    routingSectionTitle: "\u0110\u1ECBnh tuy\u1EBFn m\xF4 h\xECnh Codex CLI",
    routingReadTab: "Ch\u1EC9 \u0111\u1ECDc",
    routingWriteTab: "Ghi",
    tierEasyLabel: "D\u1EC5",
    tierMediumLabel: "Trung b\xECnh",
    tierHardLabel: "Kh\xF3",
    routingModelCol: "M\xF4 h\xECnh",
    routingEffortCol: "M\u1EE9c suy lu\u1EADn",
    routingResetBtn: "Kh\xF4i ph\u1EE5c m\u1EB7c \u0111\u1ECBnh",
    routingSavedMsg: "\u0110\xE3 l\u01B0u c\u1EA5u h\xECnh \u0111\u1ECBnh tuy\u1EBFn m\xF4 h\xECnh.",
    beeRoutingTitle: "\u0110\u1ECBnh tuy\u1EBFn m\xF4 h\xECnh Beeknoee API",
    beeRoutingUseActive: "D\xF9ng m\xF4 h\xECnh \u0111ang ch\u1ECDn tr\xEAn th\u1EBB",
    beeRoutingNoModelsHint: "Th\xEAm m\xF4 h\xECnh Beeknoee API \u0111\u1EC3 c\xF3 th\u1EC3 ch\u1ECDn m\xF4 h\xECnh \u0111\xF3 cho t\u1EEBng m\u1EE9c \u0111\u1ED9 kh\xF3.",
    codexRoutingHint: "Ch\u1ECDn m\xF4 h\xECnh Codex v\xE0 m\u1EE9c suy lu\u1EADn cho t\u1EEBng m\u1EE9c \u0111\u1ED9 kh\xF3 trong m\u1ED7i ch\u1EBF \u0111\u1ED9.",
    beeRoutingHint: "Ch\u1ECDn m\xF4 h\xECnh cho t\u1EEBng m\u1EE9c \u0111\u1ED9 kh\xF3 v\xE0 ch\u1EBF \u0111\u1ED9, ho\u1EB7c d\xF9ng m\xF4 h\xECnh \u0111ang ch\u1ECDn tr\xEAn th\u1EBB Beeknoee API."
  },
  zh: {
    tabGeneral: "\u5E38\u89C4",
    tabCodexModels: "Codex \u6A21\u578B",
    tabBeeApi: "Beeknoee API",
    routingSectionTitle: "Codex CLI \u6A21\u578B\u8DEF\u7531",
    routingReadTab: "\u53EA\u8BFB",
    routingWriteTab: "\u5199\u5165",
    tierEasyLabel: "\u7B80\u5355",
    tierMediumLabel: "\u4E2D\u7B49",
    tierHardLabel: "\u56F0\u96BE",
    routingModelCol: "\u6A21\u578B",
    routingEffortCol: "\u63A8\u7406\u5F3A\u5EA6",
    routingResetBtn: "\u6062\u590D\u9ED8\u8BA4\u8BBE\u7F6E",
    routingSavedMsg: "\u5DF2\u4FDD\u5B58\u6A21\u578B\u8DEF\u7531\u8BBE\u7F6E\u3002",
    beeRoutingTitle: "Beeknoee API \u6A21\u578B\u8DEF\u7531",
    beeRoutingUseActive: "\u4F7F\u7528\u5361\u7247\u4E2D\u5F53\u524D\u9009\u5B9A\u7684\u6A21\u578B",
    beeRoutingNoModelsHint: "\u6DFB\u52A0 Beeknoee API \u6A21\u578B\u540E\uFF0C\u5373\u53EF\u4E3A\u5404\u4E2A\u96BE\u5EA6\u9009\u62E9\u6A21\u578B\u3002",
    codexRoutingHint: "\u4E3A\u6BCF\u79CD\u6A21\u5F0F\u4E0B\u7684\u5404\u4E2A\u96BE\u5EA6\u9009\u62E9 Codex \u6A21\u578B\u548C\u63A8\u7406\u5F3A\u5EA6\u3002",
    beeRoutingHint: "\u4E3A\u6BCF\u79CD\u6A21\u5F0F\u548C\u96BE\u5EA6\u9009\u62E9\u6A21\u578B\uFF0C\u6216\u4F7F\u7528 Beeknoee API \u5361\u7247\u4E2D\u5F53\u524D\u9009\u5B9A\u7684\u6A21\u578B\u3002"
  },
  es: {
    tabGeneral: "General",
    tabCodexModels: "Modelos de Codex",
    tabBeeApi: "API de Beeknoee",
    routingSectionTitle: "Asignaci\xF3n de modelos de Codex CLI",
    routingReadTab: "Solo lectura",
    routingWriteTab: "Escritura",
    tierEasyLabel: "F\xE1cil",
    tierMediumLabel: "Intermedio",
    tierHardLabel: "Dif\xEDcil",
    routingModelCol: "Modelo",
    routingEffortCol: "Esfuerzo de razonamiento",
    routingResetBtn: "Restablecer valores predeterminados",
    routingSavedMsg: "Se ha guardado la asignaci\xF3n de modelos.",
    beeRoutingTitle: "Asignaci\xF3n de modelos de la API de Beeknoee",
    beeRoutingUseActive: "Usar el modelo activo de la tarjeta",
    beeRoutingNoModelsHint: "A\xF1ade un modelo de la API de Beeknoee para poder asignarlo a un nivel.",
    codexRoutingHint: "Elige un modelo de Codex y su esfuerzo de razonamiento para cada nivel y modo.",
    beeRoutingHint: "Elige un modelo para cada nivel y modo, o usa el modelo activo de la tarjeta de la API de Beeknoee."
  },
  fr: {
    tabGeneral: "G\xE9n\xE9ral",
    tabCodexModels: "Mod\xE8les Codex",
    tabBeeApi: "API Beeknoee",
    routingSectionTitle: "Affectation des mod\xE8les Codex CLI",
    routingReadTab: "Lecture seule",
    routingWriteTab: "\xC9criture",
    tierEasyLabel: "Facile",
    tierMediumLabel: "Interm\xE9diaire",
    tierHardLabel: "Difficile",
    routingModelCol: "Mod\xE8le",
    routingEffortCol: "Effort de raisonnement",
    routingResetBtn: "R\xE9tablir les valeurs par d\xE9faut",
    routingSavedMsg: "L\u2019affectation des mod\xE8les a \xE9t\xE9 enregistr\xE9e.",
    beeRoutingTitle: "Affectation des mod\xE8les de l\u2019API Beeknoee",
    beeRoutingUseActive: "Utiliser le mod\xE8le actif de la carte",
    beeRoutingNoModelsHint: "Ajoutez un mod\xE8le de l\u2019API Beeknoee pour pouvoir l\u2019affecter \xE0 un niveau.",
    codexRoutingHint: "Choisissez un mod\xE8le Codex et son effort de raisonnement pour chaque niveau et chaque mode.",
    beeRoutingHint: "Choisissez un mod\xE8le pour chaque niveau et chaque mode, ou utilisez le mod\xE8le actif de la carte de l\u2019API Beeknoee."
  }
};
var UPGRADE8_STRINGS = {
  en: {
    swSmartName: "Smart",
    swSmartTip: "Toggle Smart Session-Sticky multi-account routing",
    swSmartInfo: "Smart multi-account & provider routing.\n\u2022 Priority order: Drag cards & accounts top-to-bottom to set priority (only unlocked, healthy accounts above reserve are picked).\n\u2022 ON: Keeps each conversation pinned for prompt cache, while spreading parallel chats to the next idle account in drag order.\n\u2022 OFF: Strictly uses the top eligible account until failover."
  },
  vi: {
    swSmartName: "Th\xF4ng minh",
    swSmartTip: "B\u1EADt / t\u1EAFt \u0111i\u1EC1u ph\u1ED1i th\xF4ng minh theo phi\xEAn & th\u1EE9 t\u1EF1 k\xE9o th\u1EA3",
    swSmartInfo: "\u0110i\u1EC1u ph\u1ED1i nhi\u1EC1u t\xE0i kho\u1EA3n & nh\xE0 cung c\u1EA5p th\xF4ng minh.\n\u2022 Th\u1EE9 t\u1EF1 \u01B0u ti\xEAn: K\xE9o th\u1EA3 th\u1EBB (Claude / Codex / API) v\xE0 t\xE0i kho\u1EA3n (#1 \u2192 #2 \u2192 #3) t\u1EEB tr\xEAn xu\u1ED1ng \u0111\u1EC3 \u0111\u1EB7t \u01B0u ti\xEAn (ch\u1EC9 ch\u1ECDn t\xE0i kho\u1EA3n m\u1EDF kho\xE1, kho\u1EBB v\xE0 tr\xEAn ng\u01B0\u1EE1ng b\u1EA3o v\u1EC7).\n\u2022 B\u1EACT: Gi\u1EEF t\xE0i kho\u1EA3n \u0111\xE3 ghim trong t\u1EEBng h\u1ED9i tho\u1EA1i \u0111\u1EC3 \u0103n t\u1ED1i \u0111a prompt cache, \u0111\u1ED3ng th\u1EDDi t\u1EF1 chia phi\xEAn song song sang t\xE0i kho\u1EA3n r\u1EA3nh k\u1EBF ti\u1EBFp theo th\u1EE9 t\u1EF1 k\xE9o.\n\u2022 T\u1EAET: Lu\xF4n d\xF9ng t\xE0i kho\u1EA3n \u0111\u1EE9ng \u0111\u1EA7u \u0111\u1EE7 \u0111i\u1EC1u ki\u1EC7n cho \u0111\u1EBFn khi t\u1EF1 d\u1EF1 ph\xF2ng."
  },
  zh: {
    swSmartName: "\u667A\u80FD\u5206\u914D",
    swSmartTip: "\u5F00\u542F / \u5173\u95ED\u6309\u4F1A\u8BDD\u667A\u80FD\u591A\u8D26\u53F7\u5206\u914D",
    swSmartInfo: "\u6309\u4F1A\u8BDD\u667A\u80FD\u591A\u8D26\u53F7\u8DEF\u7531\u3002\n\u2022 \u5F00\u542F\uFF1A\u540C\u4E00\u4F1A\u8BDD\u56FA\u5B9A\u4F7F\u7528\u5DF2\u7ED1\u5B9A\u8D26\u53F7\u4EE5\u6700\u5927\u5316\u63D0\u793A\u8BCD\u7F13\u5B58\uFF0C\u65B0\u4F1A\u8BDD\u6216\u5E76\u53D1\u4EFB\u52A1\u81EA\u52A8\u5206\u914D\u5230\u5269\u4F59\u914D\u989D\u6700\u591A\u7684\u8D26\u53F7\uFF08\u4FDD\u62A4\u5468\u914D\u989D\u3001\u4F18\u5148\u5229\u7528\u5373\u5C06\u91CD\u7F6E\u7684 5h \u7A97\u53E3\uFF0C\u5E76\u81EA\u52A8\u51B7\u5374 429 \u9650\u6D41\u8D26\u53F7\uFF09\u3002\n\u2022 \u5173\u95ED\uFF1A\u56FA\u5B9A\u6A21\u5F0F \u2014 \u6240\u6709\u4F1A\u8BDD\u96C6\u4E2D\u5728\u5F53\u524D\u9009\u4E2D\u7684\u5355\u4E2A\u8D26\u53F7\uFF0C\u76F4\u5230\u89E6\u53D1\u6545\u969C\u8F6C\u79FB\u3002"
  },
  es: {
    swSmartName: "Inteligente",
    swSmartTip: "Activar / desactivar el enrutamiento inteligente multicuenta por sesi\xF3n",
    swSmartInfo: "Enrutamiento multicuenta inteligente por sesi\xF3n.\n\u2022 ACTIVADO: Mantiene cada conversaci\xF3n fija en su cuenta para aprovechar al m\xE1ximo la cach\xE9 de prompts, mientras env\xEDa chats nuevos o en paralelo a la cuenta con m\xE1s cuota disponible (protege el l\xEDmite semanal y enfr\xEDa cuentas con 429).\n\u2022 DESACTIVADO: Modo fijo \u2014 todas las conversaciones usan una sola cuenta seleccionada hasta el cambio autom\xE1tico."
  },
  fr: {
    swSmartName: "Intelligent",
    swSmartTip: "Activer / d\xE9sactiver le routage multi-comptes intelligent par session",
    swSmartInfo: "Routage multi-comptes intelligent par session.\n\u2022 ACTIV\xC9 : Garde chaque conversation \xE9pingl\xE9e \xE0 son compte pour maximiser le cache de prompts, tout en dirigeant les nouveaux chats ou t\xE2ches parall\xE8les vers le compte ayant le plus de quota restant (prot\xE8ge la limite hebdomadaire et met en pause les 429).\n\u2022 D\xC9SACTIV\xC9 : Mode fixe \u2014 toutes les conversations utilisent un seul compte s\xE9lectionn\xE9 jusqu\u2019au basculement automatique."
  }
};
var DOCTOR_CHECK_NAMES = {
  doctorCheckNode: "Node / npm",
  doctorCheckCodex: "Codex CLI",
  doctorCheckClaude: "Claude CLI"
};
var UPGRADE9_STRINGS = {
  en: {
    ...DOCTOR_CHECK_NAMES,
    doctorTitle: "System Doctor",
    doctorHint: "Quickly check Node/npm, Codex & Claude CLI, APIs, stale locks, and config files.",
    doctorRunBtn: "Run Check",
    doctorFixBtn: "Auto-fix",
    doctorCheckApis: "APIs",
    doctorCheckLocks: "Locks & Tasks",
    doctorCheckConfig: "Config",
    doctorOk: "OK",
    doctorWarn: "Warning",
    doctorErr: "Error",
    scopeHistory: "History",
    noHistoryYet: "No calls yet.",
    updateAvailableTip: "A plugin update is available",
    cliVersionLabel: "CLI version",
    cliNotInstalled: "Not installed",
    cliInstallBtn: "Install",
    cliInstallNowBtn: "Install now",
    cliNeedNodeBtn: "Install Node.js",
    cliUpToDate: "Up to date",
    cliUpdateBtn: "Update",
    cliUpdatingBtn: "Updating\u2026",
    cliCheckUpdateTip: "Check for CLI updates",
    tabClaudeCli: "Claude CLI",
    tabClaudeModels: "Claude models",
    minimalModeTip: "Enable compact mode",
    minimalModeOnTip: "Compact mode ON (click to restore full view)",
    showClaudeCardLabel: "Show Claude CLI card",
    hideClaudeCardTip: "Hide Claude CLI card (re-enable in Settings)",
    claudeRoutingTitle: "Claude CLI Model Routing",
    claudeRoutingHint: "Choose a Claude model (opus / sonnet / haiku) for each tier and mode.",
    claudeNotInstalled: "Claude CLI not installed",
    claudeNotSignedIn: "Claude CLI not signed in \u2014 run `claude auth login` in terminal.",
    claudeReadyHint: "Signed in",
    claudeQuotaNoData: "Claude quota data is unavailable.",
    installGuideBtn: "Install guide",
    installGuideTitle: "CLI Installation Guide",
    installGuideSubtitle: "Follow these steps to install and sign in on your machine, then click Refresh.",
    installStepNode: "1. Install Node.js 18+ (required for npm):",
    installStepPkg: "2. Run this command in terminal:",
    installStepLogin: "3. Sign in to your account:",
    installOpenDocs: "Open official docs",
    installCopyBtn: "Copy",
    installCopiedBtn: "Copied \u2713"
  },
  vi: {
    ...DOCTOR_CHECK_NAMES,
    doctorTitle: "Ch\u1EA9n \u0111o\xE1n h\u1EC7 th\u1ED1ng",
    doctorHint: "Ki\u1EC3m tra nhanh Node/npm, Codex & Claude CLI, API, lock k\u1EB9t v\xE0 file c\u1EA5u h\xECnh.",
    doctorRunBtn: "Ch\u1EA9n \u0111o\xE1n",
    doctorFixBtn: "T\u1EF1 s\u1EEDa",
    doctorCheckApis: "API",
    doctorCheckLocks: "Lock & Ti\u1EBFn tr\xECnh",
    doctorCheckConfig: "C\u1EA5u h\xECnh",
    doctorOk: "B\xECnh th\u01B0\u1EDDng",
    doctorWarn: "C\u1EA3nh b\xE1o",
    doctorErr: "L\u1ED7i",
    scopeHistory: "L\u1ECBch s\u1EED",
    noHistoryYet: "Ch\u01B0a c\xF3 l\u01B0\u1EE3t g\u1ECDi n\xE0o.",
    updateAvailableTip: "\u0110\xE3 c\xF3 b\u1EA3n c\u1EADp nh\u1EADt cho plugin",
    cliVersionLabel: "Phi\xEAn b\u1EA3n CLI",
    cliNotInstalled: "Ch\u01B0a c\xE0i \u0111\u1EB7t",
    cliInstallBtn: "C\xE0i \u0111\u1EB7t",
    cliInstallNowBtn: "C\xE0i \u0111\u1EB7t ngay",
    cliNeedNodeBtn: "C\u1EA7n Node.js",
    cliUpToDate: "\u0110\xE3 c\u1EADp nh\u1EADt",
    cliUpdateBtn: "C\u1EADp nh\u1EADt",
    cliUpdatingBtn: "\u0110ang c\u1EADp nh\u1EADt\u2026",
    cliCheckUpdateTip: "Ki\u1EC3m tra b\u1EA3n c\u1EADp nh\u1EADt CLI",
    tabClaudeCli: "Claude CLI",
    tabClaudeModels: "M\xF4 h\xECnh Claude",
    minimalModeTip: "B\u1EADt ch\u1EBF \u0111\u1ED9 tinh g\u1ECDn",
    minimalModeOnTip: "\u0110ang b\u1EADt ch\u1EBF \u0111\u1ED9 tinh g\u1ECDn (b\u1EA5m \u0111\u1EC3 xem \u0111\u1EA7y \u0111\u1EE7)",
    showClaudeCardLabel: "Hi\u1EC7n card Claude CLI",
    hideClaudeCardTip: "\u1EA8n card Claude CLI (b\u1EADt l\u1EA1i trong C\xE0i \u0111\u1EB7t)",
    claudeRoutingTitle: "Ph\xE2n ph\u1ED1i Model Claude CLI",
    claudeRoutingHint: "Ch\u1ECDn model Claude (opus / sonnet / haiku) cho t\u1EEBng m\u1EE9c \u0111\u1ED9 v\xE0 ch\u1EBF \u0111\u1ED9.",
    claudeNotInstalled: "Ch\u01B0a c\xE0i Claude CLI",
    claudeNotSignedIn: "Ch\u01B0a \u0111\u0103ng nh\u1EADp Claude CLI \u2014 ch\u1EA1y `claude auth login` trong terminal.",
    claudeReadyHint: "\u0110\xE3 \u0111\u0103ng nh\u1EADp",
    claudeQuotaNoData: "Ch\u01B0a c\xF3 d\u1EEF li\u1EC7u h\u1EA1n m\u1EE9c Claude.",
    installGuideBtn: "H\u01B0\u1EDBng d\u1EABn c\xE0i \u0111\u1EB7t",
    installGuideTitle: "H\u01B0\u1EDBng d\u1EABn c\xE0i \u0111\u1EB7t CLI",
    installGuideSubtitle: "L\xE0m theo c\xE1c b\u01B0\u1EDBc sau \u0111\u1EC3 c\xE0i \u0111\u1EB7t v\xE0 \u0111\u0103ng nh\u1EADp tr\xEAn m\xE1y, sau \u0111\xF3 b\u1EA5m L\xE0m m\u1EDBi.",
    installStepNode: "1. C\xE0i \u0111\u1EB7t Node.js 18+ (c\u1EA7n c\xF3 npm):",
    installStepPkg: "2. Ch\u1EA1y l\u1EC7nh sau trong terminal:",
    installStepLogin: "3. \u0110\u0103ng nh\u1EADp t\xE0i kho\u1EA3n:",
    installOpenDocs: "M\u1EDF h\u01B0\u1EDBng d\u1EABn ch\xEDnh ch\u1EE7",
    installCopyBtn: "Sao ch\xE9p",
    installCopiedBtn: "\u0110\xE3 sao ch\xE9p \u2713"
  },
  zh: {
    ...DOCTOR_CHECK_NAMES,
    doctorTitle: "\u7CFB\u7EDF\u8BCA\u65AD",
    doctorHint: "\u5FEB\u901F\u68C0\u67E5 Node/npm\u3001Codex \u548C Claude CLI\u3001API\u3001\u6B8B\u7559\u9501\u53CA\u914D\u7F6E\u6587\u4EF6\u3002",
    doctorRunBtn: "\u8FD0\u884C\u8BCA\u65AD",
    doctorFixBtn: "\u4E00\u952E\u4FEE\u590D",
    doctorCheckApis: "API",
    doctorCheckLocks: "\u9501\u4E0E\u4EFB\u52A1",
    doctorCheckConfig: "\u914D\u7F6E",
    doctorOk: "\u6B63\u5E38",
    doctorWarn: "\u8B66\u544A",
    doctorErr: "\u9519\u8BEF",
    scopeHistory: "\u5386\u53F2",
    noHistoryYet: "\u6682\u65E0\u8C03\u7528\u8BB0\u5F55\u3002",
    updateAvailableTip: "\u63D2\u4EF6\u6709\u53EF\u7528\u66F4\u65B0",
    cliVersionLabel: "CLI \u7248\u672C",
    cliNotInstalled: "\u672A\u5B89\u88C5",
    cliInstallBtn: "\u5B89\u88C5",
    cliInstallNowBtn: "\u7ACB\u5373\u5B89\u88C5",
    cliNeedNodeBtn: "\u9700\u8981 Node.js",
    cliUpToDate: "\u5DF2\u662F\u6700\u65B0\u7248\u672C",
    cliUpdateBtn: "\u66F4\u65B0",
    cliUpdatingBtn: "\u6B63\u5728\u66F4\u65B0\u2026",
    cliCheckUpdateTip: "\u68C0\u67E5 CLI \u66F4\u65B0",
    tabClaudeCli: "Claude CLI",
    tabClaudeModels: "Claude \u6A21\u578B",
    minimalModeTip: "\u5F00\u542F\u7CBE\u7B80\u6A21\u5F0F",
    minimalModeOnTip: "\u5DF2\u5F00\u542F\u7CBE\u7B80\u6A21\u5F0F\uFF08\u70B9\u51FB\u6062\u590D\u5B8C\u6574\u89C6\u56FE\uFF09",
    showClaudeCardLabel: "\u663E\u793A Claude CLI \u5361\u7247",
    hideClaudeCardTip: "\u9690\u85CF Claude CLI \u5361\u7247\uFF08\u53EF\u5728\u8BBE\u7F6E\u4E2D\u91CD\u65B0\u542F\u7528\uFF09",
    claudeRoutingTitle: "Claude CLI \u6A21\u578B\u8DEF\u7531",
    claudeRoutingHint: "\u4E3A\u6BCF\u4E2A\u96BE\u5EA6\u7EA7\u522B\u548C\u6A21\u5F0F\u9009\u62E9\u4E00\u4E2A Claude \u6A21\u578B\uFF08opus / sonnet / haiku\uFF09\u3002",
    claudeNotInstalled: "\u5C1A\u672A\u5B89\u88C5 Claude CLI",
    claudeNotSignedIn: "\u5C1A\u672A\u767B\u5F55 Claude CLI\uFF0C\u8BF7\u5728\u7EC8\u7AEF\u4E2D\u8FD0\u884C `claude auth login`\u3002",
    claudeReadyHint: "\u5DF2\u767B\u5F55",
    claudeQuotaNoData: "\u6682\u65E0 Claude \u914D\u989D\u6570\u636E\u3002",
    installGuideBtn: "\u5B89\u88C5\u6307\u5357",
    installGuideTitle: "CLI \u5B89\u88C5\u6307\u5357",
    installGuideSubtitle: "\u6309\u7167\u4EE5\u4E0B\u6B65\u9AA4\u5728\u672C\u673A\u5B89\u88C5\u5E76\u767B\u5F55\uFF0C\u7136\u540E\u70B9\u51FB\u201C\u5237\u65B0\u201D\u3002",
    installStepNode: "1. \u5B89\u88C5 Node.js 18 \u6216\u66F4\u9AD8\u7248\u672C\uFF08\u4F7F\u7528 npm \u6240\u9700\uFF09\uFF1A",
    installStepPkg: "2. \u5728\u7EC8\u7AEF\u4E2D\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\uFF1A",
    installStepLogin: "3. \u767B\u5F55\u4F60\u7684\u8D26\u53F7\uFF1A",
    installOpenDocs: "\u6253\u5F00\u5B98\u65B9\u6587\u6863",
    installCopyBtn: "\u590D\u5236",
    installCopiedBtn: "\u5DF2\u590D\u5236 \u2713"
  },
  es: {
    ...DOCTOR_CHECK_NAMES,
    doctorTitle: "Diagn\xF3stico",
    doctorHint: "Comprueba r\xE1pidamente Node/npm, las CLI de Codex y Claude, las API, los bloqueos obsoletos y los archivos de configuraci\xF3n.",
    doctorRunBtn: "Comprobar",
    doctorFixBtn: "Reparar",
    doctorCheckApis: "API",
    doctorCheckLocks: "Bloqueos y tareas",
    doctorCheckConfig: "Configuraci\xF3n",
    doctorOk: "Correcto",
    doctorWarn: "Advertencia",
    doctorErr: "Error",
    scopeHistory: "Historial",
    noHistoryYet: "A\xFAn no hay llamadas.",
    updateAvailableTip: "Hay una actualizaci\xF3n del complemento disponible",
    cliVersionLabel: "Versi\xF3n de la CLI",
    cliNotInstalled: "No instalado",
    cliInstallBtn: "Instalar",
    cliInstallNowBtn: "Instalar ahora",
    cliNeedNodeBtn: "Requiere Node.js",
    cliUpToDate: "Al d\xEDa",
    cliUpdateBtn: "Actualizar",
    cliUpdatingBtn: "Actualizando\u2026",
    cliCheckUpdateTip: "Buscar actualizaciones de la CLI",
    tabClaudeCli: "Claude CLI",
    tabClaudeModels: "Modelos de Claude",
    minimalModeTip: "Activar modo compacto",
    minimalModeOnTip: "Modo compacto activado (clic para vista completa)",
    showClaudeCardLabel: "Mostrar la tarjeta de Claude CLI",
    hideClaudeCardTip: "Ocultar la tarjeta de Claude CLI (puedes volver a mostrarla en Configuraci\xF3n)",
    claudeRoutingTitle: "Asignaci\xF3n de modelos de Claude CLI",
    claudeRoutingHint: "Elige un modelo de Claude (opus / sonnet / haiku) para cada nivel y modo.",
    claudeNotInstalled: "Claude CLI no est\xE1 instalado",
    claudeNotSignedIn: "Para iniciar sesi\xF3n en Claude CLI, ejecuta `claude auth login` en la terminal.",
    claudeReadyHint: "Sesi\xF3n iniciada",
    claudeQuotaNoData: "Los datos de cuota de Claude no est\xE1n disponibles.",
    installGuideBtn: "Gu\xEDa de instalaci\xF3n",
    installGuideTitle: "Gu\xEDa de instalaci\xF3n de la CLI",
    installGuideSubtitle: "Sigue estos pasos para instalar la CLI e iniciar sesi\xF3n en tu equipo. Despu\xE9s, haz clic en Actualizar.",
    installStepNode: "1. Instala Node.js 18 o posterior (necesario para usar npm):",
    installStepPkg: "2. Ejecuta este comando en la terminal:",
    installStepLogin: "3. Inicia sesi\xF3n en tu cuenta:",
    installOpenDocs: "Abrir la documentaci\xF3n oficial",
    installCopyBtn: "Copiar",
    installCopiedBtn: "Copiado \u2713"
  },
  fr: {
    ...DOCTOR_CHECK_NAMES,
    doctorTitle: "Diagnostic",
    doctorHint: "V\xE9rifiez rapidement Node/npm, les CLI de Codex et Claude, les API, les verrous obsol\xE8tes et les fichiers de configuration.",
    doctorRunBtn: "V\xE9rifier",
    doctorFixBtn: "R\xE9parer",
    doctorCheckApis: "API",
    doctorCheckLocks: "Verrous et t\xE2ches",
    doctorCheckConfig: "Configuration",
    doctorOk: "OK",
    doctorWarn: "Avertissement",
    doctorErr: "Erreur",
    scopeHistory: "Historique",
    noHistoryYet: "Aucun appel pour le moment.",
    updateAvailableTip: "Une mise \xE0 jour de l\u2019extension est disponible",
    cliVersionLabel: "Version de la CLI",
    cliNotInstalled: "Non install\xE9",
    cliInstallBtn: "Installer",
    cliInstallNowBtn: "Installer",
    cliNeedNodeBtn: "Node.js requis",
    cliUpToDate: "\xC0 jour",
    cliUpdateBtn: "Mettre \xE0 jour",
    cliUpdatingBtn: "Mise \xE0 jour en cours\u2026",
    cliCheckUpdateTip: "Rechercher des mises \xE0 jour de la CLI",
    tabClaudeCli: "Claude CLI",
    tabClaudeModels: "Mod\xE8les Claude",
    minimalModeTip: "Activer le mode compact",
    minimalModeOnTip: "Mode compact activ\xE9 (cliquer pour la vue compl\xE8te)",
    showClaudeCardLabel: "Afficher la carte Claude CLI",
    hideClaudeCardTip: "Masquer la carte Claude CLI (vous pouvez la r\xE9activer dans les param\xE8tres)",
    claudeRoutingTitle: "Affectation des mod\xE8les de Claude CLI",
    claudeRoutingHint: "Choisissez un mod\xE8le Claude (opus / sonnet / haiku) pour chaque niveau et chaque mode.",
    claudeNotInstalled: "Claude CLI n\u2019est pas install\xE9",
    claudeNotSignedIn: "Pour vous connecter \xE0 Claude CLI, ex\xE9cutez `claude auth login` dans le terminal.",
    claudeReadyHint: "Connect\xE9",
    claudeQuotaNoData: "Les donn\xE9es de quota de Claude sont indisponibles.",
    installGuideBtn: "Guide d\u2019installation",
    installGuideTitle: "Guide d\u2019installation de la CLI",
    installGuideSubtitle: "Suivez ces \xE9tapes pour installer la CLI et vous connecter sur votre ordinateur, puis cliquez sur Actualiser.",
    installStepNode: "1. Installez Node.js 18 ou une version ult\xE9rieure (n\xE9cessaire pour utiliser npm) :",
    installStepPkg: "2. Ex\xE9cutez cette commande dans le terminal :",
    installStepLogin: "3. Connectez-vous \xE0 votre compte :",
    installOpenDocs: "Ouvrir la documentation officielle",
    installCopyBtn: "Copier",
    installCopiedBtn: "Copi\xE9 \u2713"
  }
};
var PROVIDER_API_NAMES = {
  openaiApiTitle: "OPENAI API",
  claudeApiTitle: "CLAUDE API",
  tabOpenaiApi: "OpenAI API",
  tabClaudeApi: "Claude API"
};
var PROVIDER_API_STRINGS = {
  en: {
    ...PROVIDER_API_NAMES,
    showOpenaiCardLabel: "Show OpenAI API card",
    showClaudeCardLabel: "Show Claude API card",
    apiConnectedLabel: "Connected"
  },
  vi: {
    ...PROVIDER_API_NAMES,
    showOpenaiCardLabel: "Hi\u1EC7n th\u1EBB OpenAI API",
    showClaudeCardLabel: "Hi\u1EC7n th\u1EBB Claude API",
    apiConnectedLabel: "\u0110\xE3 k\u1EBFt n\u1ED1i"
  },
  zh: {
    ...PROVIDER_API_NAMES,
    showOpenaiCardLabel: "\u663E\u793A OpenAI API \u5361\u7247",
    showClaudeCardLabel: "\u663E\u793A Claude API \u5361\u7247",
    apiConnectedLabel: "\u5DF2\u8FDE\u63A5"
  },
  es: {
    ...PROVIDER_API_NAMES,
    showOpenaiCardLabel: "Mostrar la tarjeta de OpenAI API",
    showClaudeCardLabel: "Mostrar la tarjeta de Claude API",
    apiConnectedLabel: "Conectado"
  },
  fr: {
    ...PROVIDER_API_NAMES,
    showOpenaiCardLabel: "Afficher la carte OpenAI API",
    showClaudeCardLabel: "Afficher la carte Claude API",
    apiConnectedLabel: "Connect\xE9"
  }
};

// src/i18n.ts
var SUPPORTED_LANGS = ["en", "vi", "zh", "es", "fr"];
function isSupportedLang(v) {
  return typeof v === "string" && SUPPORTED_LANGS.includes(v);
}
var HOST_STRINGS = {
  en: {
    statusTooltipInit: "Open Agent Router control panel",
    statusRunning: (n) => `$(sync~spin) Agent running (${n})`,
    statusDisabled: "Agent Router: Off",
    statusPausedPct: (pct) => `Codex: Paused (${pct}%)`,
    statusPaused: "Codex: Paused",
    statusMissing: " (Codex not installed)",
    statusLogin: " (Codex not signed in)",
    tooltipTitle: "Agent Router \u2014 Click to open control panel",
    tooltipStateOff: "Status: Off (all conversations)",
    tooltipStateAuto: (reserve) => `Status: Auto-paused (5h quota \u2264 ${reserve}%)`,
    tooltipStateOn: "Status: Active",
    tooltipCodex5h: (pct) => `Codex 5h quota: ${pct}% left`,
    tooltipCodexWeek: (pct) => `Codex weekly quota: ${pct}% left`,
    tooltipMode: (write) => `Current chat mode: ${write ? "Write" : "Read-only"}`,
    tooltipPriorityOn: "Priority: ON",
    noticeRefreshing: "Refreshing quotas and stats...",
    noticeRefreshed: "Updated with latest data.",
    noticeInvalidSession: "No valid conversation ID detected yet.",
    noticeOpeningLogin: "Opening browser to sign in to Codex...",
    confirmLogoutTitle: "Sign out of the current Codex CLI account?",
    confirmLogoutBtn: "Sign out",
    noticeLoggingOut: "Signing out of Codex CLI...",
    noticeCopiedLoginUrl: "Copied Codex login link to clipboard.",
    stateOffDone: "Disabled CLI delegation (all conversations).",
    stateOffFail: "Failed to save the off switch.",
    stateOffBlocked: (reserve) => `5h quota is \u2264 ${reserve}%. Turn off "Auto-pause \u2264 ${reserve}%" to keep delegating.`,
    stateOnDone: "Re-enabled CLI delegation.",
    stateOnFail: "Failed to save the on switch.",
    guardFail: "Failed to save the auto-pause switch.",
    guardOn: (reserve) => `Enabled auto-pause when 5h quota \u2264 ${reserve}%.`,
    guardOff: "Disabled auto-pause: delegation will not pause on low quota.",
    writeFail: "Failed to save the Read/Write switch.",
    writeOn: "Write mode ON: delegated agents may edit project files in this conversation.",
    writeOff: "Switched back to Read-only mode.",
    priorityFail: "Failed to save the Priority switch.",
    priorityOn: "Priority ON: agent will delegate more tasks (including hard ones).",
    priorityOff: "Priority OFF.",
    priorityDefaultFail: "Failed to save the default Priority setting.",
    priorityDefaultOn: "Default Priority ON: all new chats will start with Priority enabled.",
    priorityDefaultOff: "Default Priority OFF: new chats will start with Priority disabled.",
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
    statusTooltipInit: "M\u1EDF b\u1EA3ng \u0111i\u1EC1u khi\u1EC3n Agent Router",
    statusRunning: (n) => `$(sync~spin) Agent \u0111ang ch\u1EA1y (${n})`,
    statusDisabled: "Agent Router: \u0110\xE3 t\u1EAFt",
    statusPausedPct: (pct) => `Codex: T\u1EA1m d\u1EEBng (${pct}%)`,
    statusPaused: "Codex: T\u1EA1m d\u1EEBng",
    statusMissing: " (ch\u01B0a c\xE0i Codex)",
    statusLogin: " (ch\u01B0a \u0111\u0103ng nh\u1EADp Codex)",
    tooltipTitle: "Agent Router \u2014 B\u1EA5m \u0111\u1EC3 m\u1EDF b\u1EA3ng \u0111i\u1EC1u khi\u1EC3n",
    tooltipStateOff: "Tr\u1EA1ng th\xE1i: \u0110ang t\u1EAFt (m\u1ECDi h\u1ED9i tho\u1EA1i)",
    tooltipStateAuto: (reserve) => `Tr\u1EA1ng th\xE1i: T\u1EF1 t\u1EA1m d\u1EEBng (h\u1EA1n m\u1EE9c 5h \u2264 ${reserve}%)`,
    tooltipStateOn: "Tr\u1EA1ng th\xE1i: \u0110ang b\u1EADt",
    tooltipCodex5h: (pct) => `H\u1EA1n m\u1EE9c 5 gi\u1EDD Codex: c\xF2n ${pct}%`,
    tooltipCodexWeek: (pct) => `H\u1EA1n m\u1EE9c tu\u1EA7n Codex: c\xF2n ${pct}%`,
    tooltipMode: (write) => `Ch\u1EBF \u0111\u1ED9 h\u1ED9i tho\u1EA1i hi\u1EC7n t\u1EA1i: ${write ? "S\u1EEDa" : "Ch\u1EC9 \u0111\u1ECDc"}`,
    tooltipPriorityOn: "\u01AFu ti\xEAn: \u0110ang b\u1EADt",
    noticeRefreshing: "\u0110ang l\xE0m m\u1EDBi h\u1EA1n m\u1EE9c v\xE0 th\u1ED1ng k\xEA...",
    noticeRefreshed: "\u0110\xE3 c\u1EADp nh\u1EADt s\u1ED1 li\u1EC7u m\u1EDBi nh\u1EA5t.",
    noticeInvalidSession: "Ch\u01B0a x\xE1c \u0111\u1ECBnh \u0111\u01B0\u1EE3c m\xE3 h\u1ED9i tho\u1EA1i h\u1EE3p l\u1EC7.",
    noticeOpeningLogin: "\u0110ang m\u1EDF tr\xECnh duy\u1EC7t \u0111\u1EC3 \u0111\u0103ng nh\u1EADp Codex...",
    confirmLogoutTitle: "\u0110\u0103ng xu\u1EA5t t\xE0i kho\u1EA3n Codex CLI hi\u1EC7n t\u1EA1i?",
    confirmLogoutBtn: "\u0110\u0103ng xu\u1EA5t",
    noticeLoggingOut: "\u0110ang \u0111\u0103ng xu\u1EA5t Codex CLI...",
    noticeCopiedLoginUrl: "\u0110\xE3 sao ch\xE9p link \u0111\u0103ng nh\u1EADp Codex v\xE0o clipboard.",
    stateOffDone: "\u0110\xE3 t\u1EAFt giao vi\u1EC7c cho CLI (m\u1ECDi h\u1ED9i tho\u1EA1i).",
    stateOffFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc t\u1EAFt giao vi\u1EC7c.",
    stateOffBlocked: (reserve) => `H\u1EA1n m\u1EE9c 5 gi\u1EDD c\xF2n \u2264 ${reserve}%. T\u1EAFt c\xF4ng t\u1EAFc "T\u1EF1 t\u1EAFt \u2264 ${reserve}%" n\u1EBFu v\u1EABn mu\u1ED1n giao vi\u1EC7c.`,
    stateOnDone: "\u0110\xE3 b\u1EADt l\u1EA1i giao vi\u1EC7c cho CLI.",
    stateOnFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc b\u1EADt giao vi\u1EC7c.",
    guardFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc t\u1EF1 t\u1EAFt.",
    guardOn: (reserve) => `\u0110\xE3 b\u1EADt t\u1EF1 t\u1EAFt khi h\u1EA1n m\u1EE9c 5 gi\u1EDD c\xF2n \u2264 ${reserve}%.`,
    guardOff: "\u0110\xE3 t\u1EAFt ch\u1EBF \u0111\u1ED9 t\u1EF1 t\u1EAFt: kh\xF4ng t\u1EF1 d\u1EEBng giao vi\u1EC7c khi h\u1EA1n m\u1EE9c th\u1EA5p.",
    writeFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc \u0110\u1ECDc/S\u1EEDa.",
    writeOn: "\u0110\xE3 b\u1EADt ch\u1EBF \u0111\u1ED9 S\u1EEDa: Agent \u0111\u01B0\u1EE3c giao vi\u1EC7c c\xF3 th\u1EC3 s\u1EEDa file trong d\u1EF1 \xE1n \u1EDF h\u1ED9i tho\u1EA1i n\xE0y.",
    writeOff: "\u0110\xE3 chuy\u1EC3n v\u1EC1 ch\u1EBF \u0111\u1ED9 Ch\u1EC9 \u0111\u1ECDc.",
    priorityFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xF4ng t\u1EAFc \u01AFu ti\xEAn.",
    priorityOn: "\u0110\xE3 b\u1EADt \u01AFu ti\xEAn: agent s\u1EBD giao nhi\u1EC1u vi\u1EC7c h\u01A1n (k\u1EC3 c\u1EA3 vi\u1EC7c kh\xF3).",
    priorityOff: "\u0110\xE3 t\u1EAFt \u01AFu ti\xEAn.",
    priorityDefaultFail: "Kh\xF4ng ghi \u0111\u01B0\u1EE3c c\xE0i \u0111\u1EB7t m\u1EB7c \u0111\u1ECBnh \u01AFu ti\xEAn.",
    priorityDefaultOn: "\u0110\xE3 b\u1EADt M\u1EB7c \u0111\u1ECBnh \u01AFu ti\xEAn: m\u1ECDi phi\xEAn chat m\u1EDBi s\u1EBD t\u1EF1 b\u1EADt s\u1EB5n ngay t\u1EEB c\xE2u \u0111\u1EA7u ti\xEAn.",
    priorityDefaultOff: "\u0110\xE3 t\u1EAFt M\u1EB7c \u0111\u1ECBnh \u01AFu ti\xEAn: phi\xEAn chat m\u1EDBi s\u1EBD kh\xF4ng t\u1EF1 b\u1EADt s\u1EB5n.",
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
  },
  ...EXTRA_HOST_STRINGS
};
var WEBVIEW_STRINGS = {
  en: {
    loading: "Loading Agent Router...",
    expandTip: "Expand details",
    compactTip: "Compact view (quick look)",
    langSwitchTip: "Switch language",
    refresh: "Refresh",
    updatedAtTip: "Updated at ",
    accountLabel: "Account: ",
    planLabel: "Plan: ",
    subscriptionExpiresLabel: "Plan expires: ",
    accountApiKey: "Signed in via API Key",
    accountSignedIn: "Signed in",
    accountNotSignedIn: "Not signed in",
    accountMissing: "Codex CLI not installed",
    dayUnit: "d",
    hourUnit: "h",
    minUnit: "m",
    notStarted: "not started yet",
    alreadyReset: "reset",
    resetsIn: "resets in",
    win5h: "5 hours",
    win5hShort: "5h",
    winWeek: "Week",
    winWeekShort: "Week",
    winHoursSuffix: "h",
    winMinsSuffix: "m",
    group3p: "3rd-party (3P)",
    groupOther: "Other",
    leftPrefix: "",
    leftSuffix: "% left",
    badgeMissing: "Codex missing",
    badgeLogin: "Not signed in",
    badgeOff: "Off",
    badgeAuto: "Auto-paused",
    badgeOn: "On",
    sectionSession: "Active Conversation",
    sessionAutoHint: "Automatically follows the most recently active chat.",
    sessionEmpty: "No conversations recorded yet. Send a message to the agent to detect it.",
    alertMissingHtml: "Command <code>codex</code> not found in PATH. Install via <code>npm i -g @openai/codex</code> and restart the IDE.",
    alertLoginHtml: "Codex is not signed in. Click <strong>Login</strong> below or run <code>codex login</code> in terminal.",
    alertAutoPrefix: "Codex is auto-paused because 5h quota is \u2264 ",
    alertAutoMid: '%. Turn off "Auto-pause \u2264 ',
    alertAutoSuffix: '%" to keep using it.',
    alertOff: "CLI delegation is disabled for all conversations. Antigravity will handle all tasks.",
    alertWriteHtml: "Write mode is ON for this conversation: delegated agents may edit project files (the agent will review <code>git diff</code> afterwards).",
    codexQuotaLowPrefix: "Codex quota running low (lowest window at ",
    codexQuotaLowSuffix: "%)",
    codexQuotaTip: "Codex Quota",
    agyQuotaLowPrefix: "Antigravity quota running low (lowest window at ",
    agyQuotaLowSuffix: "%)",
    agyQuotaTip: "Antigravity Quota",
    authSigningIn: "Signing in...",
    authSigningOut: "Signing out...",
    logoutTip: "Sign out of Codex CLI account",
    healthAuthExpired: "Session expired \u2014 sign in again",
    healthPlanExpired: "Subscription expired",
    healthQuotaExhausted: "Quota / rate limit reached",
    healthCliError: "CLI error",
    reloginBtn: "Sign in again",
    loginTip: "Sign in to Codex CLI via browser",
    resetCountZeroTip: "Banked quota resets: 0 (no resets available)",
    resetCountAvailPrefix: "Banked quota resets: ",
    resetCountAvailSuffix: "\nClick to use 1 reset credit to clear Codex quota.",
    resetConfirmTitle: "Reset Codex Quota?",
    resetConfirmBodyPrefix: "Use 1 banked reset credit to reset your Codex quota? (",
    resetConfirmBodySuffix: " remaining in bank)",
    resetConfirmBtn: "Confirm Reset",
    resetBusy: "Resetting...",
    authWaiting: "Waiting for Codex sign-in in browser...",
    copyLink: "Copy link",
    openBrowser: "Open browser",
    fetchingLink: "Fetching login link...",
    cancel: "Cancel",
    codexNoData: "No quota data yet (run Codex once on this machine to populate).",
    agyNoData: "Could not read Antigravity quota.",
    runningPrefix: "Running: ",
    noCallsPrefix: "No calls yet",
    noCallsSession: " in this conversation.",
    noCallsAll: ".",
    colModel: "Model",
    colFresh: "Fresh",
    colCache: "Cache",
    colCalls: "Calls",
    rowTotal: "Total",
    freshFormula: "Fresh = max(0, input \u2212 cached) + output.",
    sectionSwitches: "Controls",
    swOffName: "On / Off",
    swOffSub: "Applies to all conversations",
    swOffTip: "Toggle CLI delegation (Codex & Claude)",
    swPriorityName: "Priority",
    swPrioritySub: "Per chat \xB7 includes hard tasks",
    swScopeCustom: "Custom",
    swScopeDefault: "Default",
    swPriorityTip: "Inject Agent Router priority reminder",
    swPriorityDefaultLabel: "Default",
    swPriorityDefaultTip: "Always enable Priority for new conversations (from the very first message)",
    swGuardPrefix: "Keep ",
    swGuardSub: "Global \xB7 reserve 5h quota",
    swGuardTip: "Auto-pause when 5h quota is low",
    swModeWrite: "Write",
    swModeRead: "Read-only",
    swModeSub: "Per conversation \xB7 read-only by default",
    swModeTip: "Allow delegated agents to edit project files",
    swWriteDefaultLabel: "Default",
    swWriteDefaultTip: "Always enable Write mode for new conversations (from the very first message)",
    sectionTokens: "Tokens",
    tabSession: "Chat",
    tabAll: "All",
    ...UI_NEW_STRINGS.en,
    ...UPGRADE4_STRINGS.en,
    ...UPGRADE5_STRINGS.en,
    ...UPGRADE6_STRINGS.en,
    ...UPGRADE7_STRINGS.en,
    ...UPGRADE8_STRINGS.en,
    ...UPGRADE9_STRINGS.en,
    ...PROVIDER_API_STRINGS.en
  },
  vi: {
    loading: "\u0110ang t\u1EA3i d\u1EEF li\u1EC7u Agent Router...",
    expandTip: "M\u1EDF r\u1ED9ng chi ti\u1EBFt",
    compactTip: "Thu g\u1ECDn (xem nhanh)",
    langSwitchTip: "\u0110\u1ED5i ng\xF4n ng\u1EEF",
    refresh: "L\xE0m m\u1EDBi",
    updatedAtTip: "C\u1EADp nh\u1EADt l\xFAc ",
    accountLabel: "T\xE0i kho\u1EA3n: ",
    planLabel: "G\xF3i: ",
    subscriptionExpiresLabel: "H\u1EBFt h\u1EA1n g\xF3i: ",
    accountApiKey: "\u0110\u0103ng nh\u1EADp b\u1EB1ng API Key",
    accountSignedIn: "\u0110\xE3 \u0111\u0103ng nh\u1EADp",
    accountNotSignedIn: "Ch\u01B0a \u0111\u0103ng nh\u1EADp",
    accountMissing: "Ch\u01B0a c\xE0i Codex CLI",
    dayUnit: " ng\xE0y",
    hourUnit: "g",
    minUnit: "p",
    notStarted: "ch\u01B0a b\u1EAFt \u0111\u1EA7u t\xEDnh",
    alreadyReset: "\u0111\xE3 \u0111\u1EB7t l\u1EA1i",
    resetsIn: "\u0111\u1EB7t l\u1EA1i sau",
    win5h: "5 gi\u1EDD",
    win5hShort: "5h",
    winWeek: "Tu\u1EA7n",
    winWeekShort: "Tu\u1EA7n",
    winHoursSuffix: " gi\u1EDD",
    winMinsSuffix: " ph\xFAt",
    group3p: "Model b\xEAn th\u1EE9 3 (3P)",
    groupOther: "Kh\xE1c",
    leftPrefix: "c\xF2n ",
    leftSuffix: "%",
    badgeMissing: "ch\u01B0a c\xE0i Codex",
    badgeLogin: "ch\u01B0a \u0111\u0103ng nh\u1EADp",
    badgeOff: "T\u1EAFt",
    badgeAuto: "T\u1EF1 t\u1EA1m d\u1EEBng",
    badgeOn: "B\u1EADt",
    sectionSession: "H\u1ED9i tho\u1EA1i \u0111ang ch\u1ECDn",
    sessionAutoHint: "T\u1EF1 \u0111\u1ED9ng ch\u1ECDn cu\u1ED9c tr\xF2 chuy\u1EC7n v\u1EEBa ho\u1EA1t \u0111\u1ED9ng g\u1EA7n nh\u1EA5t.",
    sessionEmpty: "Ch\u01B0a ghi nh\u1EADn h\u1ED9i tho\u1EA1i n\xE0o. H\xE3y g\u1EEDi 1 tin nh\u1EAFn cho agent \u0111\u1EC3 t\u1EF1 nh\u1EADn di\u1EC7n.",
    alertMissingHtml: "Kh\xF4ng t\xECm th\u1EA5y l\u1EC7nh <code>codex</code> trong PATH. C\xE0i b\u1EB1ng <code>npm i -g @openai/codex</code> r\u1ED3i kh\u1EDFi \u0111\u1ED9ng l\u1EA1i IDE.",
    alertLoginHtml: "Codex ch\u01B0a \u0111\u0103ng nh\u1EADp. B\u1EA5m n\xFAt <strong>Login</strong> b\xEAn d\u01B0\u1EDBi ho\u1EB7c ch\u1EA1y <code>codex login</code> trong terminal.",
    alertAutoPrefix: "Codex \u0111ang t\u1EF1 t\u1EA1m d\u1EEBng v\xEC h\u1EA1n m\u1EE9c 5 gi\u1EDD c\xF2n \u2264 ",
    alertAutoMid: '%. T\u1EAFt c\xF4ng t\u1EAFc "T\u1EF1 t\u1EAFt \u2264 ',
    alertAutoSuffix: '%" n\u1EBFu b\u1EA1n v\u1EABn mu\u1ED1n d\xF9ng ti\u1EBFp.',
    alertOff: "\u0110\xE3 t\u1EAFt giao vi\u1EC7c cho CLI \u1EDF m\u1ECDi h\u1ED9i tho\u1EA1i. Antigravity s\u1EBD t\u1EF1 l\xE0m to\xE0n b\u1ED9 c\xF4ng vi\u1EC7c.",
    alertWriteHtml: "Ch\u1EBF \u0111\u1ED9 S\u1EEDa \u0111ang B\u1EACT cho h\u1ED9i tho\u1EA1i n\xE0y: Agent \u0111\u01B0\u1EE3c giao vi\u1EC7c c\xF3 th\u1EC3 s\u1EEDa file trong th\u01B0 m\u1EE5c d\u1EF1 \xE1n (agent s\u1EBD ki\u1EC3m tra <code>git diff</code> sau khi giao).",
    codexQuotaLowPrefix: "Quota Codex s\u1EAFp h\u1EBFt (m\u1ED1c th\u1EA5p nh\u1EA5t c\xF2n ",
    codexQuotaLowSuffix: "%)",
    codexQuotaTip: "Quota Codex",
    agyQuotaLowPrefix: "Quota Antigravity s\u1EAFp h\u1EBFt (m\u1ED1c th\u1EA5p nh\u1EA5t c\xF2n ",
    agyQuotaLowSuffix: "%)",
    agyQuotaTip: "Quota Antigravity",
    authSigningIn: "\u0110ang \u0111\u0103ng nh\u1EADp...",
    authSigningOut: "\u0110ang tho\xE1t...",
    logoutTip: "\u0110\u0103ng xu\u1EA5t t\xE0i kho\u1EA3n Codex CLI",
    healthAuthExpired: "H\u1EBFt phi\xEAn \u0111\u0103ng nh\u1EADp \u2014 c\u1EA7n \u0111\u0103ng nh\u1EADp l\u1EA1i",
    healthPlanExpired: "G\xF3i \u0111\u0103ng k\xFD \u0111\xE3 h\u1EBFt h\u1EA1n",
    healthQuotaExhausted: "H\u1EBFt h\u1EA1n m\u1EE9c / b\u1ECB gi\u1EDBi h\u1EA1n (429)",
    healthCliError: "L\u1ED7i CLI",
    reloginBtn: "\u0110\u0103ng nh\u1EADp l\u1EA1i",
    loginTip: "\u0110\u0103ng nh\u1EADp Codex CLI qua tr\xECnh duy\u1EC7t",
    resetCountZeroTip: "L\u01B0\u1EE3t reset quota trong kho: 0 (ch\u01B0a c\xF3 l\u01B0\u1EE3t n\xE0o)",
    resetCountAvailPrefix: "L\u01B0\u1EE3t reset quota trong kho: ",
    resetCountAvailSuffix: "\nB\u1EA5m \u0111\u1EC3 d\xF9ng 1 l\u01B0\u1EE3t reset l\xE0m m\u1EDBi quota Codex.",
    resetConfirmTitle: "Reset quota Codex?",
    resetConfirmBodyPrefix: "S\u1EED d\u1EE5ng 1 l\u01B0\u1EE3t reset trong kho \u0111\u1EC3 l\xE0m m\u1EDBi quota Codex? (C\xF2n ",
    resetConfirmBodySuffix: " l\u01B0\u1EE3t)",
    resetConfirmBtn: "X\xE1c nh\u1EADn reset",
    resetBusy: "\u0110ang reset...",
    authWaiting: "\u0110ang ch\u1EDD \u0111\u0103ng nh\u1EADp Codex tr\xEAn tr\xECnh duy\u1EC7t...",
    copyLink: "Copy link",
    openBrowser: "M\u1EDF tr\xECnh duy\u1EC7t",
    fetchingLink: "\u0110ang l\u1EA5y link \u0111\u0103ng nh\u1EADp...",
    cancel: "Hu\u1EF7",
    codexNoData: "Ch\u01B0a c\xF3 s\u1ED1 li\u1EC7u (ch\u1EA1y Codex m\u1ED9t l\u1EA7n tr\xEAn m\xE1y n\xE0y l\xE0 c\xF3).",
    agyNoData: "Ch\u01B0a \u0111\u1ECDc \u0111\u01B0\u1EE3c h\u1EA1n m\u1EE9c Antigravity.",
    runningPrefix: "\u0110ang g\u1ECDi: ",
    noCallsPrefix: "Ch\u01B0a c\xF3 l\u1EA7n g\u1ECDi n\xE0o",
    noCallsSession: " trong h\u1ED9i tho\u1EA1i n\xE0y.",
    noCallsAll: ".",
    colModel: "Model",
    colFresh: "Token m\u1EDBi",
    colCache: "Cache",
    colCalls: "L\u1EA7n",
    rowTotal: "T\u1ED5ng",
    freshFormula: "Token m\u1EDBi = max(0, input \u2212 cached) + output.",
    sectionSwitches: "\u0110i\u1EC1u khi\u1EC3n",
    swOffName: "B\u1EADt / t\u1EAFt",
    swOffSub: "\xC1p d\u1EE5ng m\u1ECDi h\u1ED9i tho\u1EA1i",
    swOffTip: "B\u1EADt/t\u1EAFt \u0111i\u1EC1u ph\u1ED1i CLI (Codex & Claude)",
    swPriorityName: "\u01AFu ti\xEAn",
    swPrioritySub: "Theo h\u1ED9i tho\u1EA1i \xB7 giao c\u1EA3 vi\u1EC7c kh\xF3",
    swScopeCustom: "Ri\xEAng h\u1ED9i tho\u1EA1i",
    swScopeDefault: "Theo m\u1EB7c \u0111\u1ECBnh",
    swPriorityTip: "Ch\xE8n ghi ch\xFA \u01B0u ti\xEAn d\xF9ng Agent Router",
    swPriorityDefaultLabel: "M\u1EB7c \u0111\u1ECBnh",
    swPriorityDefaultTip: "Lu\xF4n b\u1EADt \u01AFu ti\xEAn cho m\u1ECDi phi\xEAn chat m\u1EDBi (ngay t\u1EEB c\xE2u \u0111\u1EA7u ti\xEAn)",
    swGuardPrefix: "Gi\u1EEF ",
    swGuardSub: "M\u1ECDi h\u1ED9i tho\u1EA1i \xB7 gi\u1EEF ph\u1EA7n h\u1EA1n m\u1EE9c 5h",
    swGuardTip: "T\u1EF1 t\u1EA1m d\u1EEBng khi h\u1EA1n m\u1EE9c 5h th\u1EA5p",
    swModeWrite: "Cho s\u1EEDa",
    swModeRead: "Ch\u1EC9 \u0111\u1ECDc",
    swModeSub: "Theo h\u1ED9i tho\u1EA1i \xB7 m\u1EB7c \u0111\u1ECBnh ch\u1EC9 \u0111\u1ECDc",
    swModeTip: "Cho ph\xE9p Agent s\u1EEDa file trong d\u1EF1 \xE1n",
    swWriteDefaultLabel: "M\u1EB7c \u0111\u1ECBnh",
    swWriteDefaultTip: "Lu\xF4n b\u1EADt Ch\u1EBF \u0111\u1ED9 S\u1EEDa cho m\u1ECDi phi\xEAn chat m\u1EDBi (ngay t\u1EEB c\xE2u \u0111\u1EA7u ti\xEAn)",
    sectionTokens: "Token",
    tabSession: "H\u1ED9i tho\u1EA1i",
    tabAll: "T\u1EA5t c\u1EA3",
    ...UI_NEW_STRINGS.vi,
    ...UPGRADE4_STRINGS.vi,
    ...UPGRADE5_STRINGS.vi,
    ...UPGRADE6_STRINGS.vi,
    ...UPGRADE7_STRINGS.vi,
    ...UPGRADE8_STRINGS.vi,
    ...UPGRADE9_STRINGS.vi,
    ...PROVIDER_API_STRINGS.vi
  },
  zh: {
    ...EXTRA_WEBVIEW_STRINGS.zh,
    ...UI_NEW_STRINGS.zh,
    ...UPGRADE4_STRINGS.zh,
    ...UPGRADE5_STRINGS.zh,
    ...UPGRADE6_STRINGS.zh,
    ...UPGRADE7_STRINGS.zh,
    ...UPGRADE8_STRINGS.zh,
    ...UPGRADE9_STRINGS.zh,
    ...PROVIDER_API_STRINGS.zh
  },
  es: {
    ...EXTRA_WEBVIEW_STRINGS.es,
    ...UI_NEW_STRINGS.es,
    ...UPGRADE4_STRINGS.es,
    ...UPGRADE5_STRINGS.es,
    ...UPGRADE6_STRINGS.es,
    ...UPGRADE7_STRINGS.es,
    ...UPGRADE8_STRINGS.es,
    ...UPGRADE9_STRINGS.es,
    ...PROVIDER_API_STRINGS.es
  },
  fr: {
    ...EXTRA_WEBVIEW_STRINGS.fr,
    ...UI_NEW_STRINGS.fr,
    ...UPGRADE4_STRINGS.fr,
    ...UPGRADE5_STRINGS.fr,
    ...UPGRADE6_STRINGS.fr,
    ...UPGRADE7_STRINGS.fr,
    ...UPGRADE8_STRINGS.fr,
    ...UPGRADE9_STRINGS.fr,
    ...PROVIDER_API_STRINGS.fr
  }
};

// src/state.ts
var DATA_DIR = join(homedir(), ".gemini", "codex-router");
var LEDGER_PATH = join(DATA_DIR, "ledger.jsonl");
var OFF_PATH = join(DATA_DIR, "codex-off.txt");
var GUARD_PATH = join(DATA_DIR, "codex-guard.txt");
var PRIORITY_DEFAULT_PATH = join(DATA_DIR, "codex-priority-default.txt");
var WRITE_DEFAULT_PATH = join(DATA_DIR, "write-mode-default.txt");
var CONFIG_PATH = join(DATA_DIR, "config.json");
var UI_PREFS_PATH = join(DATA_DIR, "ui-prefs.json");
var ACCOUNTS_PATH = join(DATA_DIR, "accounts.json");
var SESSION_ACCOUNTS_PATH = join(DATA_DIR, "session-accounts.json");
var PROFILES_DIR = join(DATA_DIR, "profiles");
var ACTIVE_SESSION_PATH = join(DATA_DIR, "active-session.json");
var RECENT_SESSIONS_PATH = join(DATA_DIR, "recent-sessions.json");
var RUNNING_PATH = join(DATA_DIR, "running.json");
var DEFAULT_ACCOUNT = { id: "default", label: "TK 1", codexHome: "" };
var MAX_ACCOUNTS = 10;
var SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1e3;
var SAFE_ID = /^[\w-]+$/;
function ensureWrite(filePath, content) {
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, "utf8");
    return true;
  } catch {
    return false;
  }
}
function writeJsonAtomic(filePath, value) {
  const temp = `${filePath}.${randomUUID()}.tmp`;
  let renamed = false;
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    const content = JSON.stringify(value, null, 2) + "\n";
    writeFileSync(temp, content, "utf8");
    try {
      renameSync(temp, filePath);
      renamed = true;
    } catch {
      if (process.platform !== "win32") return false;
      writeFileSync(filePath, content, "utf8");
    }
    return true;
  } catch {
    return false;
  } finally {
    if (!renamed) {
      try {
        rmSync(temp, { force: true });
      } catch {
      }
    }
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
  const v = readTrimmed(join(DATA_DIR, "write-mode", `${sessionId}.txt`));
  return v === null ? null : v === "on";
}
function readWriteMode(sessionId) {
  const ov = readWriteOverride(sessionId);
  return ov !== null ? ov : readWriteDefault();
}
function writeWriteMode(sessionId, on) {
  if (!isValidSessionId(sessionId)) return false;
  return ensureWrite(join(DATA_DIR, "write-mode", `${sessionId}.txt`), on ? "on" : "off");
}
function readPriorityOverride(sessionId) {
  if (!isValidSessionId(sessionId)) return null;
  const v = readTrimmed(join(DATA_DIR, "codex-priority", `${sessionId}.txt`));
  return v === null ? null : v === "on";
}
function readPriorityMode(sessionId) {
  const ov = readPriorityOverride(sessionId);
  return ov !== null ? ov : readPriorityDefault();
}
function writePriorityMode(sessionId, on) {
  if (!isValidSessionId(sessionId)) return false;
  return ensureWrite(join(DATA_DIR, "codex-priority", `${sessionId}.txt`), on ? "on" : "off");
}
function fallbackActiveId(accounts) {
  return (accounts.find((a) => !a.locked) ?? accounts[0])?.id ?? "";
}
function readCodexAccountsStore() {
  let parsed = null;
  try {
    parsed = JSON.parse(readFileSync(ACCOUNTS_PATH, "utf8"));
  } catch {
  }
  if (!parsed || !Array.isArray(parsed.accounts)) {
    return { activeId: DEFAULT_ACCOUNT.id, accounts: [{ ...DEFAULT_ACCOUNT, label: "#1" }] };
  }
  const accounts = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of parsed.accounts) {
    if (!item || typeof item !== "object") continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    if (!id || !SAFE_ID.test(id) || seen.has(id)) continue;
    seen.add(id);
    const lastEmail = typeof item.lastEmail === "string" && item.lastEmail.trim() ? item.lastEmail.trim() : void 0;
    const customHome = typeof item.codexHome === "string" ? item.codexHome.trim() : "";
    const codexHome = id === DEFAULT_ACCOUNT.id ? "" : customHome || join(PROFILES_DIR, id);
    accounts.push({
      id,
      label: `#${accounts.length + 1}`,
      codexHome,
      ...item.locked === true ? { locked: true } : {},
      ...lastEmail ? { lastEmail } : {}
    });
  }
  const activeId = typeof parsed.activeId === "string" && seen.has(parsed.activeId) ? parsed.activeId : fallbackActiveId(accounts);
  const orderUpdatedAt = Number.isFinite(parsed.orderUpdatedAt) ? parsed.orderUpdatedAt : void 0;
  return { activeId, accounts, ...orderUpdatedAt ? { orderUpdatedAt } : {} };
}
function saveCodexAccountsStore(store) {
  const temp = `${ACCOUNTS_PATH}.${randomUUID()}.tmp`;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(temp, JSON.stringify(store, null, 2) + "\n", "utf8");
    renameSync(temp, ACCOUNTS_PATH);
    return true;
  } catch {
    try {
      rmSync(temp, { force: true });
    } catch {
    }
    return false;
  }
}
function rememberCodexAccountEmail(id, email) {
  const clean2 = typeof email === "string" ? email.trim() : "";
  if (!clean2) return;
  const store = readCodexAccountsStore();
  const target = store.accounts.find((a) => a.id === id);
  if (!target || target.lastEmail === clean2) return;
  target.lastEmail = clean2;
  saveCodexAccountsStore(store);
}
function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function accountsInOrder(accounts, order) {
  const remaining = new Map(accounts.map((account) => [account.id, account]));
  const ordered = [];
  for (const id of order) {
    const account = remaining.get(id);
    if (account) {
      ordered.push(account);
      remaining.delete(id);
    }
  }
  return [...ordered, ...remaining.values()];
}
function reorderCodexAccounts(order) {
  const store = readCodexAccountsStore();
  store.accounts = accountsInOrder(store.accounts, order);
  store.accounts.forEach((account, i) => {
    account.label = `#${i + 1}`;
  });
  store.orderUpdatedAt = Date.now();
  return { ok: saveCodexAccountsStore(store), store };
}
function addCodexAccount() {
  const store = readCodexAccountsStore();
  if (store.accounts.length >= MAX_ACCOUNTS) {
    return { ok: false, store };
  }
  const id = `acc-${randomUUID().slice(0, 8)}`;
  const codexHome = join(PROFILES_DIR, id);
  try {
    mkdirSync(codexHome, { recursive: true });
  } catch {
    return { ok: false, store };
  }
  const account = { id, label: `#${store.accounts.length + 1}`, codexHome };
  store.accounts.push(account);
  if (!store.activeId) store.activeId = id;
  const ok = saveCodexAccountsStore(store);
  return { ok, account: ok ? account : void 0, store };
}
function isIsolatedProfile(codexHome) {
  if (!codexHome) return false;
  const path = relative(PROFILES_DIR, codexHome);
  return path !== "" && !path.startsWith("..") && !isAbsolute(path);
}
function removeCodexAccount(id) {
  const store = readCodexAccountsStore();
  const target = store.accounts.find((a) => a.id === id);
  if (!target) return { ok: false, store };
  store.accounts = store.accounts.filter((a) => a.id !== id).map((a, idx) => ({ ...a, label: `#${idx + 1}` }));
  if (store.activeId === id) {
    store.activeId = fallbackActiveId(store.accounts);
  }
  const ok = saveCodexAccountsStore(store);
  if (ok && isIsolatedProfile(target.codexHome)) {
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
  if (limitsList.length === 0) {
    if (st !== "auto") return st;
    writeOffState("enabled");
    return "enabled";
  }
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
function saveRouterConfig(cfg) {
  return writeJsonAtomic(CONFIG_PATH, cfg);
}
var INTERNAL_SYSTEM_PREFIX = /^The following is a <SYSTEM_MESSAGE>\b/i;
function inspectConversation(id) {
  if (!isValidSessionId(id)) return { title: "", isInternal: false };
  const geminiRoot = join(homedir(), ".gemini");
  const roots = [join(geminiRoot, "antigravity-ide"), join(geminiRoot, "antigravity")];
  for (const r of roots) {
    try {
      const pbtxt = readFileSync(join(r, "annotations", `${id}.pbtxt`), "utf8");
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
      const p = join(r, "brain", id, ".system_generated", "logs", "transcript.jsonl");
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
function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && typeof err === "object" && "code" in err && err.code === "EPERM");
  }
}
function readRunningTasks() {
  try {
    const arr = JSON.parse(readFileSync(RUNNING_PATH, "utf8"));
    if (!Array.isArray(arr)) return [];
    const now = Date.now();
    return arr.filter(
      (item) => {
        if (!item || typeof item.id !== "string" || typeof item.startedAt !== "number") return false;
        if (typeof item.pid === "number" && Number.isInteger(item.pid) && item.pid > 0) return isPidAlive(item.pid);
        return now - item.startedAt < STALE_RUNNING_MS;
      }
    );
  } catch {
    return [];
  }
}
function cancelRunningTaskById(runId) {
  if (!runId) return { ok: false, killed: false };
  const list = readRunningTasks();
  const target = list.find((t) => t.id === runId);
  if (!target) return { ok: false, killed: false };
  let killed = false;
  if (typeof target.pid === "number" && Number.isInteger(target.pid) && target.pid > 0) {
    try {
      if (process.platform === "win32") {
        execFile("taskkill", ["/PID", String(target.pid), "/T", "/F"], { windowsHide: true }, () => {
        });
      } else {
        process.kill(target.pid, "SIGTERM");
      }
      killed = true;
    } catch {
    }
  }
  const next = list.filter((t) => t.id !== runId);
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(RUNNING_PATH, JSON.stringify(next), "utf8");
  } catch {
  }
  return { ok: true, killed };
}
function readJsonObject(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch {
  }
  return {};
}
function isTokenScope(value) {
  return value === "session" || value === "account" || value === "all" || value === "history";
}
function readUiPrefs() {
  const raw = readJsonObject(UI_PREFS_PATH);
  const prefs = {};
  if (typeof raw.lang === "string") prefs.lang = raw.lang;
  if (isStringArray(raw.cardOrder)) prefs.cardOrder = raw.cardOrder;
  if (isTokenScope(raw.tokenScope)) prefs.tokenScope = raw.tokenScope;
  for (const key of ["minimalMode", "codexCompact", "agyCompact", "claudeCompact"]) {
    if (typeof raw[key] === "boolean") prefs[key] = raw[key];
  }
  const map = raw.codexCompactMap;
  if (map && typeof map === "object" && !Array.isArray(map)) {
    prefs.codexCompactMap = Object.fromEntries(Object.entries(map).filter(([, v]) => typeof v === "boolean"));
  }
  return prefs;
}
function writeUiPrefs(patch) {
  return writeJsonAtomic(UI_PREFS_PATH, { ...readJsonObject(UI_PREFS_PATH), ...patch });
}
function clampReservePercent(pct) {
  return typeof pct === "number" && Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.round(pct))) : 30;
}
function readReservePercentConfig() {
  return clampReservePercent(readJsonObject(CONFIG_PATH).reserve_percent);
}
function setReservePercentConfig(pct) {
  const clamped = clampReservePercent(pct);
  saveRouterConfig({ ...readJsonObject(CONFIG_PATH), reserve_percent: clamped });
  return clamped;
}
function readAccountStrategy() {
  return readJsonObject(CONFIG_PATH).account_strategy === "sticky" ? "sticky" : "smart";
}
function toggleAccountStrategy(lang) {
  const cfg = readJsonObject(CONFIG_PATH);
  const current = cfg.account_strategy === "sticky" ? "sticky" : "smart";
  const strategy = current === "smart" ? "sticky" : "smart";
  const ok = saveRouterConfig({ ...cfg, account_strategy: strategy });
  const notices = {
    en: ["Smart account routing enabled.", "Using the active account first.", "Could not save the account strategy."],
    vi: ["\u0110\xE3 b\u1EADt \u0111\u1ECBnh tuy\u1EBFn t\xE0i kho\u1EA3n th\xF4ng minh.", "\u0110\xE3 \u01B0u ti\xEAn t\xE0i kho\u1EA3n \u0111ang ho\u1EA1t \u0111\u1ED9ng.", "Kh\xF4ng th\u1EC3 l\u01B0u chi\u1EBFn l\u01B0\u1EE3c ch\u1ECDn t\xE0i kho\u1EA3n."],
    zh: ["\u5DF2\u542F\u7528\u667A\u80FD\u8D26\u6237\u8DEF\u7531\u3002", "\u5DF2\u4F18\u5148\u4F7F\u7528\u5F53\u524D\u8D26\u6237\u3002", "\u65E0\u6CD5\u4FDD\u5B58\u8D26\u6237\u8DEF\u7531\u7B56\u7565\u3002"],
    es: ["Selecci\xF3n inteligente de cuentas activada.", "Se dar\xE1 prioridad a la cuenta activa.", "No se pudo guardar la estrategia de selecci\xF3n de cuentas."],
    fr: ["Le routage intelligent des comptes est activ\xE9.", "Le compte actif sera utilis\xE9 en priorit\xE9.", "Impossible d\u2019enregistrer la strat\xE9gie de s\xE9lection des comptes."]
  }[lang];
  if (!ok) return { strategy: current, message: notices[2] };
  return { strategy, message: notices[strategy === "smart" ? 0 : 1] };
}
function readSessionAccounts() {
  try {
    const stored = JSON.parse(readFileSync(SESSION_ACCOUNTS_PATH, "utf8"));
    return { sessions: stored.sessions || {}, cooldowns: stored.cooldowns || {}, inFlight: stored.inFlight };
  } catch {
  }
  return { sessions: {}, cooldowns: {} };
}
function readSessionAccountId(sessionId) {
  const pin = readSessionAccounts().sessions[sessionId];
  return typeof pin?.accountId === "string" && pin.updatedAt > Date.now() - SESSION_MAX_AGE ? pin.accountId : "";
}
function pinSessionAccount(sessionId, accountId) {
  if (!sessionId || !accountId) return;
  const lock = SESSION_ACCOUNTS_PATH + ".lock";
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const deadline = Date.now() + 2e3;
    for (; ; ) {
      try {
        writeFileSync(lock, "", { flag: "wx" });
        break;
      } catch (err) {
        if (err.code !== "EEXIST" || Date.now() >= deadline) return;
        if (Date.now() - (statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > 6e4) {
          rmSync(lock, { force: true });
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
    }
    try {
      const store = readSessionAccounts();
      const now = Date.now();
      const recent = Object.entries(store.sessions).filter(([id, pin]) => id !== sessionId && pin?.updatedAt > now - SESSION_MAX_AGE).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
      store.sessions = { [sessionId]: { accountId, updatedAt: now }, ...Object.fromEntries(recent.slice(0, 49)) };
      writeFileSync(lock, JSON.stringify(store) + "\n", "utf8");
      renameSync(lock, SESSION_ACCOUNTS_PATH);
    } catch (err) {
      rmSync(lock, { force: true });
      throw err;
    }
  } catch {
  }
}

// src/updates.ts
var packages = { codex: "@openai/codex", claude: "@anthropic-ai/claude-code" };
var cachePath = join2(DATA_DIR, "updates-cache.json");
var ttl = 6 * 60 * 60 * 1e3;
var probeTimeout = 5e3;
var exec = promisify(execFile2);
var execOptions = { shell: process.platform === "win32", windowsHide: true, cwd: homedir2() };
var pending = /* @__PURE__ */ new Map();
function compareSemver(a, b) {
  const parse = (version) => {
    const clean2 = version.trim().replace(/^v/i, "").split("+", 1)[0];
    const [core, pre = ""] = clean2.split("-", 2);
    return { nums: core.split(".").map(Number), pre };
  };
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < 3; i++) {
    const difference = (left.nums[i] || 0) - (right.nums[i] || 0);
    if (difference) return Math.sign(difference);
  }
  if (left.pre && !right.pre) return -1;
  if (!left.pre && right.pre) return 1;
  return left.pre.localeCompare(right.pre);
}
function versionFrom(value) {
  return typeof value === "string" ? value.match(/\bv?(\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)\b/i)?.[1] : void 0;
}
async function probeInstalledVersion(tool) {
  try {
    const { stdout, stderr } = await exec(tool, ["--version"], { ...execOptions, timeout: probeTimeout });
    return { version: versionFrom(stdout) ?? versionFrom(stderr), missing: false };
  } catch (error) {
    const e = error;
    const text = `${e?.stderr || ""}
${e?.stdout || ""}
${e?.message || ""}`;
    const missing = e?.code === "ENOENT" || e?.code === "127" || Number(e?.code) === 127 || Number(e?.code) === 9009 || /is not recognized as an internal or external command|command not found|not found/i.test(text);
    return { version: void 0, missing };
  }
}
async function fetchJson(url, headers) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(probeTimeout) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
async function checkCli(tool) {
  const [probe2, latest] = await Promise.all([
    probeInstalledVersion(tool),
    fetchJson(`https://registry.npmjs.org/${packages[tool]}/latest`).then((metadata) => versionFrom(metadata.version)).catch(() => void 0)
  ]);
  if (probe2.missing) return { installed: "", latest: latest || "", hasUpdate: false, missing: true, checkedAt: Date.now() };
  if (!probe2.version) return latest ? { installed: "", latest, hasUpdate: false, checkedAt: Date.now() } : void 0;
  return { installed: probe2.version, latest: latest || "", hasUpdate: !!latest && compareSemver(probe2.version, latest) < 0, checkedAt: Date.now() };
}
async function checkPlugin(current) {
  try {
    const release = await fetchJson("https://api.github.com/repos/beeknoee/agent-router/releases/latest", { "User-Agent": "agent-router" });
    const latest = versionFrom(release.tag_name);
    if (latest && typeof release.html_url === "string") {
      return { current, latest, hasUpdate: compareSemver(current, latest) < 0, releaseUrl: release.html_url, checkedAt: Date.now() };
    }
  } catch {
  }
}
async function refreshUpdates(currentPluginVersion) {
  const [codex, claude, plugin, npmAvailable] = await Promise.all([
    checkCli("codex"),
    checkCli("claude"),
    checkPlugin(currentPluginVersion),
    exec("npm", ["--version"], { ...execOptions, timeout: 4e3 }).then(() => true, () => false)
  ]);
  const snapshot = { codex, claude, plugin, npmAvailable };
  const temp = cachePath + "." + randomUUID2();
  try {
    mkdirSync2(DATA_DIR, { recursive: true });
    writeFileSync2(temp, JSON.stringify({ currentPluginVersion, checkedAt: Date.now(), snapshot }));
    renameSync2(temp, cachePath);
  } catch {
    try {
      rmSync2(temp, { force: true });
    } catch {
    }
  }
  return snapshot;
}
async function checkAllUpdates(currentPluginVersion, force = false) {
  const existing = pending.get(currentPluginVersion);
  if (existing) return existing;
  if (!force) {
    try {
      const cache = JSON.parse(readFileSync2(cachePath, "utf8"));
      const age = Date.now() - cache.checkedAt;
      const effectiveTtl = cache.snapshot?.npmAvailable === false ? 60 * 1e3 : ttl;
      if (cache.currentPluginVersion === currentPluginVersion && age >= 0 && age < effectiveTtl && typeof cache.snapshot?.npmAvailable === "boolean") return cache.snapshot;
    } catch {
    }
  }
  const request = refreshUpdates(currentPluginVersion).finally(() => pending.delete(currentPluginVersion));
  pending.set(currentPluginVersion, request);
  return request;
}
var inFlightInstalls = /* @__PURE__ */ new Map();
async function updateCliTool(tool) {
  if (tool !== "codex" && tool !== "claude") return { ok: false, message: "Unknown CLI tool." };
  const existing = inFlightInstalls.get(tool);
  if (existing) return existing;
  const job = (async () => {
    try {
      await exec("npm", ["install", "-g", packages[tool] + "@latest"], { ...execOptions, timeout: 12e4 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error?.code === "ENOENT" || /'npm' is not recognized/i.test(message)) {
        return { ok: false, message: "Node.js / npm is not installed. Please install Node.js from https://nodejs.org first." };
      }
      return { ok: false, message };
    }
    await Promise.all(pending.values());
    try {
      rmSync2(cachePath, { force: true });
    } catch {
    }
    const { version } = await probeInstalledVersion(tool);
    return { ok: true, version, message: version ? `Updated ${tool} to ${version}.` : `Updated ${tool}. Could not verify the installed version.` };
  })().finally(() => inFlightInstalls.delete(tool));
  inFlightInstalls.set(tool, job);
  return job;
}

// src/doctor.ts
import { execFile as execFile5 } from "node:child_process";
import { lstatSync, readdirSync as readdirSync2, readFileSync as readFileSync8, renameSync as renameSync7, unlinkSync as unlinkSync4, writeFileSync as writeFileSync7 } from "node:fs";
import { homedir as homedir6 } from "node:os";
import { join as join7 } from "node:path";
import { promisify as promisify2 } from "node:util";

// src/bee-api.ts
import { randomUUID as randomUUID4 } from "node:crypto";
import {
  closeSync as closeSync2,
  mkdirSync as mkdirSync4,
  openSync as openSync2,
  readFileSync as readFileSync4,
  renameSync as renameSync4,
  unlinkSync,
  writeFileSync as writeFileSync4
} from "node:fs";
import { join as join4 } from "node:path";

// src/routing.ts
import { randomUUID as randomUUID3 } from "node:crypto";
import { mkdirSync as mkdirSync3, readFileSync as readFileSync3, renameSync as renameSync3, writeFileSync as writeFileSync3 } from "node:fs";
import { homedir as homedir3 } from "node:os";
import { join as join3 } from "node:path";
var DEFAULT_CODEX_ROUTING = {
  read: {
    easy: { model: "gpt-6.1-terra", effort: "low" },
    medium: { model: "gpt-6.2-sol", effort: "medium" },
    hard: { model: "gpt-6.2-astra", effort: "high" }
  },
  write: {
    easy: { model: "gpt-6.2-sol", effort: "high" },
    medium: { model: "gpt-6.2-astra", effort: "high" },
    hard: { model: "gpt-6.2-astra", effort: "high" }
  }
};
function mapRouting(select) {
  const tiers = (mode) => ({
    easy: select(mode, "easy"),
    medium: select(mode, "medium"),
    hard: select(mode, "hard")
  });
  return { read: tiers("read"), write: tiers("write") };
}
var DEFAULT_BEE_ROUTING = mapRouting(() => "");
function record(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function safeValue(value) {
  return typeof value === "string" && !/["%&|<>^`\r\n\0]/.test(value) ? value.trim() : "";
}
function readRouterConfig() {
  try {
    return record(JSON.parse(readFileSync3(CONFIG_PATH, "utf8")));
  } catch {
    return {};
  }
}
function resolveRouting(cfg) {
  const routing = record(cfg.routing);
  return mapRouting((mode, tier) => {
    const target = record(record(routing[mode])[tier]);
    const defaults = DEFAULT_CODEX_ROUTING[mode][tier];
    return {
      model: safeValue(target.model) || safeValue(cfg[`${tier}_model`]) || defaults.model,
      effort: safeValue(target.effort) || safeValue(cfg[`${tier}_effort`]) || defaults.effort
    };
  });
}
function readCodexModelRouting() {
  return resolveRouting(readRouterConfig());
}
function persistRouting(cfg, routing) {
  mkdirSync3(DATA_DIR, { recursive: true });
  const temp = `${CONFIG_PATH}.${randomUUID3()}.tmp`;
  writeFileSync3(temp, JSON.stringify({ ...cfg, routing }, null, 2) + "\n", "utf8");
  renameSync3(temp, CONFIG_PATH);
  return routing;
}
function saveCodexModelRouting(routing) {
  const cfg = readRouterConfig();
  const current = resolveRouting(cfg);
  const next = mapRouting((mode, tier) => {
    const target = { ...current[mode][tier], ...routing?.[mode]?.[tier] };
    const defaults = DEFAULT_CODEX_ROUTING[mode][tier];
    return { model: safeValue(target.model) || defaults.model, effort: safeValue(target.effort) || defaults.effort };
  });
  return persistRouting(cfg, next);
}
function resetCodexModelRouting() {
  const cfg = readRouterConfig();
  for (const tier of Object.keys(DEFAULT_CODEX_ROUTING.read)) {
    delete cfg[`${tier}_model`];
    delete cfg[`${tier}_effort`];
  }
  return persistRouting(cfg, structuredClone(DEFAULT_CODEX_ROUTING));
}
function cacheModelCatalog(load) {
  const cache = /* @__PURE__ */ new Map();
  return (dir = "") => {
    const cached = cache.get(dir);
    if (cached && Date.now() < cached.expiresAt) return cached.models;
    const models = load(dir);
    cache.set(dir, { expiresAt: Date.now() + 3e4, models });
    return models;
  };
}
var defaultEfforts = ["low", "medium", "high"];
var codexCatalog = cacheModelCatalog((codexHome) => {
  const catalog = /* @__PURE__ */ new Map();
  const homes = /* @__PURE__ */ new Set([codexHome, join3(homedir3(), ".codex")]);
  for (const home of homes) {
    if (!home) continue;
    try {
      const { models } = record(JSON.parse(readFileSync3(join3(home, "models_cache.json"), "utf8")));
      if (!Array.isArray(models)) continue;
      for (const item of models) {
        const model = record(item);
        const slug = safeValue(model.slug);
        if (!slug || model.visibility === "hide") continue;
        const levels = model.supported_reasoning_levels;
        const efforts = Array.isArray(levels) ? levels.map((level) => safeValue(record(level).effort)).filter(Boolean) : [];
        catalog.set(slug, efforts.length ? [...new Set(efforts)] : [...defaultEfforts]);
      }
      if (catalog.size) break;
    } catch {
    }
  }
  if (!catalog.size) {
    for (const slug of ["gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-terra", "gpt-6-luna"]) {
      catalog.set(slug, [...defaultEfforts]);
    }
  }
  return catalog;
});
function readCodexModelCatalog(codexHome, routing = readCodexModelRouting()) {
  const catalog = new Map(codexCatalog(codexHome));
  for (const tiers of Object.values(routing)) {
    for (const { model } of Object.values(tiers)) {
      if (!catalog.has(model)) catalog.set(model, [...defaultEfforts]);
    }
  }
  return Array.from(catalog, ([slug, efforts]) => ({ slug, efforts }));
}

// src/bee-api.ts
var DEFAULT_BEE_BASE_URL = "https://platform.beeknoee.com/api/v1";
var BEE_API_PATH = join4(DATA_DIR, "bee-api.json");
var API_PATHS = {
  bee: BEE_API_PATH,
  openai: join4(DATA_DIR, "openai-api.json"),
  claude: join4(DATA_DIR, "claude-api.json")
};
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isMode(value) {
  return value === "off" || value === "fallback" || value === "primary" || value === "priority";
}
function normalizeBaseUrl(url) {
  const value = url?.trim().replace(/\/+$/, "") ?? "";
  if (!/^https?:\/\//i.test(value)) return DEFAULT_BEE_BASE_URL;
  try {
    new URL(value);
    return value;
  } catch {
    return DEFAULT_BEE_BASE_URL;
  }
}
function maskApiKey(key) {
  if (!key) return "";
  if (key.length <= 6) return "****************";
  return `${key.slice(0, 6)}********************`;
}
function normalizeBeeRouting(value, fallback = DEFAULT_BEE_ROUTING) {
  const routing = isRecord(value) ? value : {};
  return mapRouting((mode, tier) => {
    const tiers = routing[mode];
    const model = isRecord(tiers) ? tiers[tier] : void 0;
    if (model === void 0) return fallback[mode][tier];
    return typeof model === "string" ? model.trim() : "";
  });
}
function normalizeConfig(value) {
  const raw = isRecord(value) ? value : {};
  const ids = /* @__PURE__ */ new Set();
  if (Array.isArray(raw.models)) {
    for (const item of raw.models) {
      if (typeof item === "string" && item.trim()) ids.add(item.trim());
    }
  }
  const models = [...ids];
  const active = typeof raw.activeModel === "string" ? raw.activeModel.trim() : "";
  return {
    mode: isMode(raw.mode) ? raw.mode : "off",
    baseUrl: normalizeBaseUrl(typeof raw.baseUrl === "string" ? raw.baseUrl : void 0),
    apiKey: typeof raw.apiKey === "string" ? raw.apiKey.trim() : "",
    models,
    activeModel: ids.has(active) ? active : models[0] ?? "",
    routing: normalizeBeeRouting(raw.routing),
    showCard: raw.showCard !== false
  };
}
function readBeeApiConfig() {
  try {
    return normalizeConfig(JSON.parse(readFileSync4(BEE_API_PATH, "utf8")));
  } catch {
    return normalizeConfig(void 0);
  }
}
function writeBeeApiConfig(cfg) {
  writeApiConfig(BEE_API_PATH, normalizeConfig(cfg));
}
function writeApiConfig(path, config) {
  mkdirSync4(DATA_DIR, { recursive: true });
  const lock = join4(DATA_DIR, "api-settings.lock");
  const deadline = Date.now() + 2e3;
  for (; ; ) {
    try {
      writeFileSync4(lock, String(process.pid), { flag: "wx", mode: 384 });
      break;
    } catch (error) {
      if (error.code !== "EEXIST" || Date.now() >= deadline) throw error;
      try {
        const owner = Number(readFileSync4(lock, "utf8"));
        if (Number.isSafeInteger(owner) && owner > 0) {
          try {
            process.kill(owner, 0);
          } catch (err) {
            if (err.code === "ESRCH" && readFileSync4(lock, "utf8") === String(owner)) unlinkSync(lock);
          }
        }
      } catch {
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  try {
    writeApiConfigLocked(path, config);
  } finally {
    unlinkSync(lock);
  }
}
function writeApiConfigLocked(path, config) {
  if (config.mode === "priority" || config.mode === "primary") {
    for (const other of Object.values(API_PATHS)) {
      if (other === path) continue;
      let stored;
      try {
        stored = JSON.parse(readFileSync4(other, "utf8").replace(/^\uFEFF/, ""));
      } catch (error) {
        if (error.code === "ENOENT" || error instanceof SyntaxError) continue;
        throw error;
      }
      if (isRecord(stored) && (stored.mode === "priority" || stored.mode === "primary")) {
        writeApiConfigLocked(other, { ...stored, mode: "fallback" });
      }
    }
  }
  const contents = `${JSON.stringify(config, null, 2)}
`;
  const tempPath = `${path}.${randomUUID4()}.tmp`;
  const fd = openSync2(tempPath, "wx", process.platform === "win32" ? void 0 : 384);
  try {
    try {
      writeFileSync4(fd, contents, "utf8");
    } finally {
      closeSync2(fd);
    }
    renameSync4(tempPath, path);
  } catch (error) {
    try {
      unlinkSync(tempPath);
    } catch {
    }
    throw error;
  }
}
function toPublicBeeState(cfg, account, catalogModels) {
  return {
    mode: cfg.mode === "priority" ? "primary" : cfg.mode,
    baseUrl: cfg.baseUrl,
    hasApiKey: Boolean(cfg.apiKey),
    maskedKey: maskApiKey(cfg.apiKey),
    models: [...cfg.models],
    activeModel: cfg.activeModel,
    routing: normalizeBeeRouting(cfg.routing),
    showCard: cfg.showCard !== false,
    ...account && { account },
    ...catalogModels && { catalogModels: [...catalogModels] }
  };
}
function saveUpdate(previous, config) {
  try {
    writeBeeApiConfig(config);
    return { ok: true, config };
  } catch {
    return { ok: false, config: previous, error: "Could not save Bee API settings" };
  }
}
function updateBeeApiSettings(patch) {
  const previous = readBeeApiConfig();
  const config = { ...previous };
  if (patch.baseUrl !== void 0) config.baseUrl = normalizeBaseUrl(patch.baseUrl);
  if (isMode(patch.mode)) config.mode = patch.mode;
  const key = patch.apiKey?.trim();
  if (key && key !== previous.apiKey) {
    config.apiKey = key;
    config.showCard = true;
    if (config.mode === "off" && patch.mode !== "off") config.mode = "fallback";
  }
  return saveUpdate(previous, config);
}
function setBeeShowCard(show) {
  const config = readBeeApiConfig();
  const next = Boolean(show);
  if (config.showCard !== next) {
    config.showCard = next;
    writeBeeApiConfig(config);
  }
  return config;
}
function clearBeeApiKey() {
  const config = readBeeApiConfig();
  config.apiKey = "";
  config.mode = "off";
  writeBeeApiConfig(config);
  return config;
}
function setBeeApiMode(mode) {
  const config = readBeeApiConfig();
  if (isMode(mode) && (mode !== config.mode || mode === "priority" || mode === "primary")) {
    config.mode = mode;
    writeBeeApiConfig(config);
  }
  return config;
}
function addBeeModel(modelId) {
  const config = readBeeApiConfig();
  const id = modelId.trim();
  if (!id || id.length > 120) {
    return { ok: false, config, error: "Model ID must be 1 to 120 characters" };
  }
  const exists = config.models.includes(id);
  if (!exists && config.models.length >= 20) {
    return { ok: false, config, error: "You can save up to 20 models" };
  }
  const wasEmpty = config.models.length === 0;
  return saveUpdate(config, {
    ...config,
    models: exists ? config.models : [...config.models, id],
    activeModel: id,
    mode: wasEmpty && config.apiKey && config.mode === "off" ? "fallback" : config.mode
  });
}
function removeBeeModel(modelId) {
  const config = readBeeApiConfig();
  const id = modelId.trim();
  const routing = config.routing ?? DEFAULT_BEE_ROUTING;
  const isRouted = Object.values(routing).some((tiers) => Object.values(tiers).includes(id));
  if (id && (config.models.includes(id) || isRouted)) {
    config.models = config.models.filter((model) => model !== id);
    config.routing = mapRouting((mode, tier) => routing[mode][tier] === id ? "" : routing[mode][tier]);
    if (config.activeModel === id) config.activeModel = config.models[0] ?? "";
    writeBeeApiConfig(config);
  }
  return config;
}
function selectBeeModel(modelId) {
  const config = readBeeApiConfig();
  const id = modelId.trim();
  if (config.models.includes(id) && config.activeModel !== id) {
    config.activeModel = id;
    writeBeeApiConfig(config);
  }
  return config;
}
function saveBeeModelRouting(routing) {
  const config = readBeeApiConfig();
  config.routing = normalizeBeeRouting(routing, config.routing);
  writeBeeApiConfig(config);
  return toPublicBeeState(config);
}
function resetBeeModelRouting() {
  return saveBeeModelRouting(DEFAULT_BEE_ROUTING);
}
async function beeGet(cfg, path, readJson) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8e3);
  try {
    const response = await fetch(`${normalizeBaseUrl(cfg.baseUrl)}${path}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: "application/json" },
      redirect: "manual",
      signal: controller.signal
    });
    if (readJson && response.status === 200) {
      const body = await response.json();
      return { status: response.status, body };
    }
    return { status: response.status };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
function finiteAmount(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : void 0;
  if (typeof value !== "string" || !value.trim()) return void 0;
  const amount = Number(value.trim());
  return Number.isFinite(amount) ? amount : void 0;
}
async function fetchBeeAccountInfo(cfg) {
  if (!cfg.apiKey) return void 0;
  try {
    const [response, statsRes] = await Promise.all([
      beeGet(cfg, "/management/me", true),
      beeGet(cfg, "/management/usage/stats", true).catch(() => ({ status: 0, body: void 0 }))
    ]);
    if (response.status === 200) {
      const body = response.body;
      if (!isRecord(body)) {
        return { at: Date.now(), error: "Invalid account response" };
      }
      const account = { at: Date.now() };
      for (const field of ["email", "name", "plan", "planExpiresAt"]) {
        const value = body[field];
        if (typeof value === "string") account[field] = value;
      }
      if (body.planExpiresAt === null) account.planExpiresAt = null;
      if (isRecord(body.balance)) {
        for (const field of ["totalVND", "realVND", "bonusVND"]) {
          const amount = finiteAmount(body.balance[field]);
          if (amount !== void 0) account[field] = amount;
        }
      }
      if (statsRes.status === 200 && isRecord(statsRes.body)) {
        const s7 = finiteAmount(statsRes.body.last7DaysCostVND);
        const sTot = finiteAmount(statsRes.body.totalCostVND);
        const sReq = finiteAmount(statsRes.body.totalRequests);
        if (s7 !== void 0) account.last7DaysCostVND = s7;
        if (sTot !== void 0) account.totalCostVND = sTot;
        if (sReq !== void 0) account.totalRequests = sReq;
      }
      return account;
    }
    let status = response.status;
    if (status === 404) {
      status = (await beeGet(cfg, "/models", false)).status;
      if (status === 200) return { at: Date.now() };
    }
    const error = status === 401 || status === 403 ? "Invalid API key (401/403)" : `Bee API request failed (HTTP ${status})`;
    return { at: Date.now(), error };
  } catch {
    return { at: Date.now(), error: "Could not retrieve Bee account information" };
  }
}
async function fetchBeeCatalogModels(cfg) {
  if (!cfg.apiKey) return [];
  try {
    const { body } = await beeGet(cfg, "/models", true);
    if (!isRecord(body) || !Array.isArray(body.data)) return [];
    const ids = /* @__PURE__ */ new Set();
    for (const model of body.data) {
      if (isRecord(model) && typeof model.id === "string") {
        const id = model.id.trim();
        if (id) ids.add(id);
      }
    }
    return [...ids].sort().slice(0, 200);
  } catch {
    return [];
  }
}
async function testBeeApiConnection(input) {
  const existing = readBeeApiConfig();
  const baseUrl = normalizeBaseUrl(input.baseUrl ?? existing.baseUrl);
  const apiKey = (input.apiKey?.trim() || existing.apiKey).trim();
  if (!apiKey) {
    return {
      result: { at: Date.now(), ok: false, baseUrl, error: "Missing API key" },
      catalog: []
    };
  }
  const probeCfg = { ...existing, baseUrl, apiKey };
  const [account, catalog] = await Promise.all([
    fetchBeeAccountInfo(probeCfg),
    fetchBeeCatalogModels(probeCfg)
  ]);
  if (!account || account.error) {
    return {
      result: {
        at: Date.now(),
        ok: false,
        baseUrl,
        account,
        error: account?.error || "Could not verify API key"
      },
      catalog: []
    };
  }
  return {
    result: {
      at: Date.now(),
      ok: true,
      baseUrl,
      account,
      catalogCount: catalog.length
    },
    catalog
  };
}

// src/claude-cli.ts
import { execFile as execFile4, spawn as spawn2 } from "node:child_process";
import { randomUUID as randomUUID5 } from "node:crypto";
import { mkdirSync as mkdirSync6, readdirSync, readFileSync as readFileSync6, renameSync as renameSync6, statSync as statSync3, unlinkSync as unlinkSync3, writeFileSync as writeFileSync6 } from "node:fs";
import { homedir as homedir5 } from "node:os";
import { join as join6 } from "node:path";

// src/metrics.ts
import { execFile as execFile3, spawn } from "node:child_process";
import { closeSync as closeSync3, mkdirSync as mkdirSync5, openSync as openSync3, readFileSync as readFileSync5, readSync as readSync2, renameSync as renameSync5, statSync as statSync2, unlinkSync as unlinkSync2, writeFileSync as writeFileSync5 } from "node:fs";
import { homedir as homedir4 } from "node:os";
import { join as join5 } from "node:path";
import { StringDecoder } from "node:string_decoder";

// src/subscription-date.ts
function parseSubscriptionDate(value) {
  if (typeof value !== "string" || !value.trim()) return;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return;
  const day = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
  if (day && new Date(day).getUTCDate() !== Number(day.slice(8))) return;
  return date;
}

// src/metrics.ts
var HEALTH_PATH = join5(DATA_DIR, "account-health.json");
function isHealthError(value) {
  const issue = value;
  return !!issue && ["auth", "expired", "quota", "error"].includes(issue.kind ?? "") && typeof issue.message === "string" && Number.isFinite(issue.at);
}
function readHealthFile() {
  try {
    const map = JSON.parse(readFileSync5(HEALTH_PATH, "utf8"));
    if (!map || typeof map !== "object" || Array.isArray(map)) throw new Error("Invalid account health map");
    return map;
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}
function readAccountHealthMap() {
  try {
    const entries = Object.entries(readHealthFile());
    return Object.fromEntries(entries.filter((entry) => isHealthError(entry[1])));
  } catch {
    return {};
  }
}
function recentAccountHealth(issue) {
  if (!issue) return;
  const age = Date.now() - issue.at;
  return age >= 0 && age < 24 * 60 * 60 * 1e3 ? issue : void 0;
}
function updateAccountHealthEntry(key, issue) {
  const lock = HEALTH_PATH + ".lock";
  try {
    if (!issue && !Object.hasOwn(readHealthFile(), key)) return;
    mkdirSync5(DATA_DIR, { recursive: true });
    writeFileSync5(lock, "", { flag: "wx", mode: 384 });
    try {
      const map = readHealthFile();
      if (issue) map[key] = issue;
      else delete map[key];
      writeFileSync5(lock, JSON.stringify(map) + "\n", "utf8");
      renameSync5(lock, HEALTH_PATH);
    } catch {
      unlinkSync2(lock);
    }
  } catch {
  }
}
function clearAccountHealthEntry(key) {
  updateAccountHealthEntry(key);
}
function probeAccountHealth(key, issue, live) {
  if (issue) updateAccountHealthEntry(key, issue);
  else if (live) clearAccountHealthEntry(key);
  else return recentAccountHealth(readAccountHealthMap()[key]);
  return issue;
}
function clearCodexHealth(codexHome) {
  const profile = readCodexAccountsStore().accounts.find((a) => a.codexHome === (codexHome || ""));
  if (profile) clearAccountHealthEntry(`codex:${profile.id}`);
}
var NO_CODEX_LIMITS = { at: 0, plan: "" };
var LEDGER_CHUNK_SIZE = 64 * 1024;
function parseRecentCall(line) {
  try {
    const call = JSON.parse(line.toString("utf8"));
    if (typeof call?.ts !== "string" || typeof call.model !== "string") return;
    const number = (value) => typeof value === "number" && Number.isFinite(value) ? value : 0;
    const string = (value, fallback = "") => typeof value === "string" ? value : fallback;
    const cached = number(call.cached);
    return {
      ts: call.ts,
      session: string(call.session),
      tier: string(call.tier),
      model: call.model,
      task: string(call.task),
      account: string(call.account, "default"),
      fresh: Math.max(0, number(call.input) - cached) + number(call.output),
      cached,
      ms: number(call.ms),
      ok: call.ok !== false,
      mode: string(call.mode)
    };
  } catch {
    return void 0;
  }
}
var recentCache;
function readRecentCalls(limit = 10, stat) {
  const calls = [];
  limit = Math.floor(limit);
  if (!(limit > 0)) return calls;
  let fd;
  try {
    const { size, mtimeMs } = stat ?? statSync2(LEDGER_PATH);
    if (recentCache?.path === LEDGER_PATH && recentCache.size === size && recentCache.mtimeMs === mtimeMs && recentCache.limit === limit) return recentCache.calls;
    fd = openSync3(LEDGER_PATH, "r");
    let position = size;
    let carry = Buffer.alloc(0);
    while (position > 0 && calls.length < limit) {
      const chunk = Buffer.allocUnsafe(Math.min(position, LEDGER_CHUNK_SIZE));
      position -= chunk.length;
      const count = readSync2(fd, chunk, 0, chunk.length, position);
      if (count !== chunk.length) return calls;
      const data = carry.length ? Buffer.concat([chunk, carry]) : chunk;
      let end = data.length;
      while (end > 0 && calls.length < limit) {
        const newline = data.lastIndexOf(10, end - 1);
        if (newline < 0 && position > 0) break;
        if (newline + 1 < end) {
          const call = parseRecentCall(data.subarray(newline + 1, end));
          if (call) calls.push(call);
        }
        end = Math.max(0, newline);
      }
      carry = data.subarray(0, end);
    }
    recentCache = { path: LEDGER_PATH, size, mtimeMs, limit, calls };
  } catch {
  } finally {
    if (fd !== void 0) closeSync3(fd);
  }
  return calls;
}
function envWithCodexHome(codexHome) {
  if (!codexHome) return process.env;
  return { ...process.env, CODEX_HOME: codexHome };
}
function runExecFile(cmd, args, timeoutMs = 15e3, codexHome) {
  return new Promise((resolve) => {
    execFile3(cmd, args, { encoding: "utf8", timeout: timeoutMs, windowsHide: true, maxBuffer: 2 * 1024 * 1024, env: envWithCodexHome(codexHome) }, (err, stdout, stderr) => {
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
  const script = join5(pluginBinDir, "codex-status.mjs");
  const r = await runExecFile(process.execPath, [script], 2e4, codexHome);
  const word = r.stdout.trim();
  if (word === "ok" || word === "login" || word === "missing") return word;
  return "unknown";
}
function readCodexAccount(codexHome) {
  try {
    const authPath = join5(codexHome || join5(homedir4(), ".codex"), "auth.json");
    const raw = readFileSync5(authPath, "utf8");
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
        const until = claimObj?.chatgpt_subscription_active_until;
        const subscriptionUntil = typeof until === "string" && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(until) && parseSubscriptionDate(until) ? until : void 0;
        return { email, name, plan, authMode, accountId: acctId, subscriptionUntil };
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
          const clean2 = raw.replace(/[.,;:!?]+$/, "");
          if (!foundUrl || !clean2.includes("localhost") && !clean2.includes("127.0.0.1") && (foundUrl.includes("localhost") || foundUrl.includes("127.0.0.1"))) {
            foundUrl = clean2;
            onUrl(clean2);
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
        clearCodexHealth(codexHome);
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
            execFile3("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true }, () => {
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
        clearCodexHealth(codexHome);
        resolve({ ok: true, message: t.logoutSuccess });
      } else {
        const tail = text.trim().split("\n").slice(-2).join(" ").trim();
        resolve({ ok: false, message: tail || t.logoutFailCode(code ?? 1) });
      }
    });
  });
}
async function checkCodexLimits(pluginBinDir, codexHome) {
  const script = join5(pluginBinDir, "codex-limits.mjs");
  const r = await runExecFile(process.execPath, [script], 15e3, codexHome);
  try {
    const o = JSON.parse(r.stdout.trim() || "{}");
    if (o?.at || isHealthError(o?.authError) || o?.live === true) {
      const rc = o.resetCredits && typeof o.resetCredits === "object" && typeof o.resetCredits.availableCount === "number" ? (() => {
        const list = Array.isArray(o.resetCredits.expiresAtList) ? o.resetCredits.expiresAtList.filter((v) => typeof v === "number" && Number.isFinite(v) && v > 0) : [];
        return {
          availableCount: Math.max(0, Math.floor(o.resetCredits.availableCount)),
          ...typeof o.resetCredits.nextExpiresAt === "number" && o.resetCredits.nextExpiresAt > 0 ? { nextExpiresAt: o.resetCredits.nextExpiresAt } : {},
          ...list.length ? { expiresAtList: list } : {}
        };
      })() : void 0;
      return {
        at: Number(o.at) || 0,
        plan: String(o.plan || ""),
        p: o.p,
        s: o.s,
        ...isHealthError(o.authError) ? { authError: o.authError } : {},
        ...typeof o.live === "boolean" ? { live: o.live } : {},
        ...rc ? { resetCredits: rc } : {}
      };
    }
  } catch {
  }
  return NO_CODEX_LIMITS;
}
async function runCodexResetQuota(pluginBinDir, lang = "en", codexHome) {
  const t = HOST_STRINGS[lang];
  const script = join5(pluginBinDir, "codex-reset.mjs");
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
      const rawAccount = readCodexAccount(home);
      if (rawAccount.email) rememberCodexAccountEmail(prof.id, rawAccount.email);
      const fallbackEmail = rawAccount.email || prof.lastEmail;
      const account = fallbackEmail ? { ...rawAccount, email: fallbackEmail } : rawAccount;
      const [status, limits] = await Promise.all([
        includeStatus ? checkCodexStatus(pluginBinDir, home) : Promise.resolve(rawAccount.email || rawAccount.authMode ? "ok" : "login"),
        checkCodexLimits(pluginBinDir, home)
      ]);
      let healthError = probeAccountHealth(`codex:${prof.id}`, limits.authError, limits.live);
      if (!healthError && !limits.live && account.subscriptionUntil && Date.parse(account.subscriptionUntil) <= Date.now()) {
        healthError = { kind: "expired", message: "Subscription expired", at: Date.now() };
      }
      return {
        id: prof.id,
        label: prof.label,
        codexHome: prof.codexHome,
        isDefault: prof.id === "default",
        isActive: prof.id === store.activeId && !prof.locked,
        locked: Boolean(prof.locked),
        status: status === "ok" && healthError?.kind === "auth" ? "login" : status,
        healthError,
        account: status === "ok" ? account : fallbackEmail ? { email: fallbackEmail, ...account.subscriptionUntil ? { subscriptionUntil: account.subscriptionUntil } : {} } : {},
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
  const fallbackExe = join5(homedir4(), ".gemini", "bin", process.platform === "win32" ? "agy.exe" : "agy");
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
    const stat = statSync2(LEDGER_PATH);
    const previous = ledgerCache.stat;
    if (previous && (stat.size < previous.size || stat.dev !== previous.dev || stat.ino !== previous.ino || stat.size === previous.size && stat.mtimeMs !== previous.mtimeMs)) {
      ledgerCache = createLedgerCache(stat);
    }
    ledgerCache.stat = stat;
    if (stat.size === ledgerCache.offset) return true;
    fd = openSync3(LEDGER_PATH, "r");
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
  } catch {
    ledgerCache = createLedgerCache();
    recentCache = void 0;
    return false;
  } finally {
    if (fd !== void 0) {
      try {
        closeSync3(fd);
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
function summarizeModels(sessionFilter) {
  const cachedModels = sessionFilter ? ledgerCache.bySession.get(sessionFilter) : ledgerCache.byModel;
  const byModel = /* @__PURE__ */ new Map();
  for (const row of cachedModels?.values() ?? []) addTokenRow(byModel, row);
  const pending3 = parseLedgerLine(ledgerCache.carry);
  if (pending3 && (!sessionFilter || pending3.session === sessionFilter)) {
    addTokenRow(byModel, pending3.row);
  }
  const rows = [...byModel.values()].sort((a, b) => b.input + b.output - (a.input + a.output));
  return summarizeRows(rows);
}
function summarizeAccounts() {
  const store = readCodexAccountsStore();
  const labelMap = /* @__PURE__ */ new Map();
  labelMap.set("bee-api", "Bee API");
  labelMap.set("openai-api", "OpenAI API");
  labelMap.set("claude-api", "Claude API");
  store.accounts.forEach((a, idx) => {
    const info = readCodexAccount(a.codexHome || void 0);
    const shortEmail = info.email ? info.email.split("@")[0] : "";
    labelMap.set(a.id, shortEmail ? `#${idx + 1} \xB7 ${shortEmail}` : `#${idx + 1}`);
  });
  const byAcc = /* @__PURE__ */ new Map();
  for (const row of ledgerCache.byAccount.values()) {
    addTokenRow(byAcc, { ...row, model: labelMap.get(row.model) || row.model });
  }
  const pending3 = parseLedgerLine(ledgerCache.carry);
  if (pending3) {
    addTokenRow(byAcc, { ...pending3.row, model: labelMap.get(pending3.account) || pending3.account });
  }
  const rows = [...byAcc.values()].sort((a, b) => b.input + b.output - (a.input + a.output));
  return summarizeRows(rows);
}
function readLedgerAllScopes(sessionId, _accountId) {
  if (!updateLedgerCache()) {
    return { session: summarizeRows([]), account: summarizeRows([]), all: summarizeRows([]) };
  }
  const all = summarizeModels();
  return { session: sessionId ? summarizeModels(sessionId) : all, account: summarizeAccounts(), all };
}
function readPanelLedger(sessionId, accountId, scope) {
  const tokensByScope = readLedgerAllScopes(sessionId, accountId);
  const tokens = tokensByScope[scope === "history" ? "all" : scope];
  const recentCalls = ledgerCache.stat ? readRecentCalls(10, ledgerCache.stat) : [];
  return { tokensByScope, tokens, ledger: tokens, recentCalls };
}

// src/claude-cli.ts
var CLAUDE_MODEL_OPTIONS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"];
var CLAUDE_EFFORT_OPTIONS = ["low", "medium", "high", "xhigh", "max"];
var DEFAULT_CLAUDE_ROUTING = {
  read: {
    easy: { model: "claude-haiku-5-5", effort: "low" },
    medium: { model: "claude-sonnet-5-5", effort: "medium" },
    hard: { model: "claude-opus-5-5", effort: "high" }
  },
  write: {
    easy: { model: "claude-sonnet-5-5", effort: "high" },
    medium: { model: "claude-sonnet-5-5", effort: "high" },
    hard: { model: "claude-opus-5-5", effort: "high" }
  }
};
var CLAUDE_CLI_PATH = join6(DATA_DIR, "claude-cli.json");
var CLAUDE_ACCOUNTS_PATH = join6(DATA_DIR, "claude-accounts.json");
var LIMITS_CACHE_PATH = join6(DATA_DIR, "claude-limits-cache.json");
var MODELS_CACHE_PATH = join6(DATA_DIR, "claude-models-cache.json");
var REMOTE_MODELS_TTL_MS = 6 * 60 * 60 * 1e3;
var SESSION_PATH = join6(DATA_DIR, "claude-session-accounts.json");
var PROVIDERS_PATH = join6(DATA_DIR, "session-providers.json");
var SESSION_MAX_AGE2 = 7 * 24 * 60 * 60 * 1e3;
var MAX_ACCOUNTS2 = 10;
var BARE_ALIAS_MAP = {
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
  fable: "claude-fable-5-2"
};
function resolveRouting2(routing, fallback = DEFAULT_CLAUDE_ROUTING) {
  return mapRouting((mode, tier) => {
    const target = routing?.[mode]?.[tier];
    const rawModel = typeof target === "string" ? target : target?.model;
    const trimmed = typeof rawModel === "string" ? rawModel.trim() : "";
    const migrated = BARE_ALIAS_MAP[trimmed.toLowerCase()] || trimmed;
    const effort = typeof target === "object" ? target?.effort : void 0;
    return {
      model: migrated || fallback[mode][tier].model,
      effort: CLAUDE_EFFORT_OPTIONS.find((level) => level === effort) ?? fallback[mode][tier].effort
    };
  });
}
function normalizeMode(mode) {
  return mode === "off" ? "off" : "on";
}
function readClaudeCliConfig() {
  let cfg = {};
  try {
    cfg = JSON.parse(readFileSync6(CLAUDE_CLI_PATH, "utf8")) ?? {};
  } catch {
  }
  return {
    mode: normalizeMode(cfg.mode),
    showCard: cfg.showCard !== false,
    routing: resolveRouting2(cfg.routing)
  };
}
function writeJson(path, value) {
  mkdirSync6(DATA_DIR, { recursive: true });
  const temp = `${path}.${randomUUID5()}.tmp`;
  writeFileSync6(temp, JSON.stringify(value, null, 2) + "\n", "utf8");
  renameSync6(temp, path);
}
function saveConfig(cfg) {
  writeJson(CLAUDE_CLI_PATH, cfg);
  return cfg;
}
function setClaudeCliMode(mode) {
  return saveConfig({ ...readClaudeCliConfig(), mode: normalizeMode(mode) });
}
function setClaudeShowCard(show) {
  return saveConfig({ ...readClaudeCliConfig(), showCard: show });
}
function saveClaudeModelRouting(routing) {
  const cfg = readClaudeCliConfig();
  return saveConfig({ ...cfg, routing: resolveRouting2(routing, cfg.routing) });
}
function resetClaudeModelRouting() {
  return saveClaudeModelRouting(DEFAULT_CLAUDE_ROUTING);
}
function readRemoteModelsCache() {
  try {
    const parsed = JSON.parse(readFileSync6(MODELS_CACHE_PATH, "utf8"));
    const models = Array.isArray(parsed?.models) ? parsed.models.filter((id) => typeof id === "string" && id.startsWith("claude-") && !id.includes("/")) : [];
    const fetchedAt = typeof parsed?.fetchedAt === "number" && Number.isFinite(parsed.fetchedAt) ? parsed.fetchedAt : 0;
    return { fetchedAt, models };
  } catch {
    return { fetchedAt: 0, models: [] };
  }
}
async function fetchClaudeRemoteModels(configDir, force = false) {
  const cached = readRemoteModelsCache();
  const now = Date.now();
  if (!force && cached.models.length > 0 && now - cached.fetchedAt < REMOTE_MODELS_TTL_MS) {
    return cached.models;
  }
  try {
    const credentials = JSON.parse(readFileSync6(join6(configDir || join6(homedir5(), ".claude"), ".credentials.json"), "utf8"));
    const oauth = credentials?.claudeAiOauth;
    const token = oauth?.accessToken;
    if (typeof token !== "string" || !token) return cached.models;
    if (typeof oauth?.expiresAt === "number" && Number.isFinite(oauth.expiresAt) && oauth.expiresAt <= now) {
      return cached.models;
    }
    const res = await fetch("https://api.anthropic.com/v1/models?limit=50", {
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
        "anthropic-version": "2023-06-01",
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(5e3),
      redirect: "error"
    });
    if (!res.ok) return cached.models;
    const body = await res.json();
    const models = (Array.isArray(body?.data) ? body.data : []).map((m) => typeof m?.id === "string" ? m.id.trim() : "").filter((id) => id.startsWith("claude-") && !id.includes("/"));
    if (models.length > 0) {
      try {
        writeJson(MODELS_CACHE_PATH, { fetchedAt: now, models });
      } catch {
      }
      return models;
    }
  } catch {
  }
  return cached.models;
}
var claudeCatalog = cacheModelCatalog((configDir) => {
  const models = /* @__PURE__ */ new Set();
  const dirs = [...new Set([configDir, join6(homedir5(), ".claude")].filter((d) => Boolean(d)))];
  for (const baseDir of dirs) {
    try {
      const catDir = join6(baseDir, "cache", "model-catalog");
      const files = readdirSync(catDir).filter((f) => f.endsWith(".json"));
      const parsed = [];
      for (const file of files) {
        try {
          const data = JSON.parse(readFileSync6(join6(catDir, file), "utf8"));
          const list = data?.catalog?.config?.models;
          if (!Array.isArray(list)) continue;
          const ids = list.map((m) => typeof m?.id === "string" ? m.id.trim() : "").filter((id) => id.startsWith("claude-") && !id.includes("/"));
          if (ids.length > 0) {
            parsed.push({
              isCc: file.endsWith("-cc.json") || data?.catalog?.surface === "cc",
              fetchedAt: typeof data?.fetchedAt === "number" ? data.fetchedAt : 0,
              ids
            });
          }
        } catch {
        }
      }
      parsed.sort((a, b) => b.fetchedAt - a.fetchedAt || Number(b.isCc) - Number(a.isCc));
      if (parsed.length > 0) {
        for (const id of parsed[0].ids) models.add(id);
        break;
      }
    } catch {
    }
  }
  if (models.size === 0) {
    for (const model of CLAUDE_MODEL_OPTIONS) models.add(model);
    try {
      const stats = JSON.parse(readFileSync6(join6(configDir || join6(homedir5(), ".claude"), "stats-cache.json"), "utf8"));
      for (const model of Object.keys(stats?.modelUsage || {})) {
        if (model.startsWith("claude-") && !model.includes("/")) models.add(model);
      }
    } catch {
    }
  }
  return models;
});
function readClaudeModelCatalog(configDir, routing = readClaudeCliConfig().routing) {
  const models = new Set(readRemoteModelsCache().models);
  for (const id of claudeCatalog(configDir)) models.add(id);
  for (const tiers of Object.values(routing)) {
    for (const { model } of Object.values(tiers)) {
      if (model && !BARE_ALIAS_MAP[model.toLowerCase()]) models.add(model);
    }
  }
  return [...models];
}
function withLock(path, action) {
  mkdirSync6(DATA_DIR, { recursive: true });
  const lock = path + ".lock";
  const deadline = Date.now() + 2e3;
  for (; ; ) {
    try {
      writeFileSync6(lock, "", { flag: "wx" });
      break;
    } catch (error) {
      if (error.code !== "EEXIST" || Date.now() >= deadline) throw error;
      const stat = statSync3(lock, { throwIfNoEntry: false });
      if (stat && Date.now() - stat.mtimeMs > 6e4) {
        try {
          unlinkSync3(lock);
        } catch {
        }
      } else {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
    }
  }
  try {
    return action();
  } finally {
    unlinkSync3(lock);
  }
}
function readStoredObject(path, initial) {
  try {
    return JSON.parse(readFileSync6(path, "utf8")) ?? initial;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return initial;
  }
}
function setActiveCliProvider(provider) {
  withLock(CONFIG_PATH, () => {
    writeJson(CONFIG_PATH, { ...readStoredObject(CONFIG_PATH, {}), active_cli_provider: provider });
  });
}
function pinSessionProvider(sessionId, provider) {
  if (!sessionId || sessionId === "unknown") return;
  withLock(PROVIDERS_PATH, () => {
    const { sessions } = readStoredObject(PROVIDERS_PATH, { sessions: {} });
    const now = Date.now();
    const recent = Object.entries(sessions || {}).filter(([id, pin]) => id !== sessionId && pin?.updatedAt > now - SESSION_MAX_AGE2).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 49);
    writeJson(PROVIDERS_PATH, { sessions: { [sessionId]: { provider, updatedAt: now }, ...Object.fromEntries(recent) } });
  });
}
function readClaudeAccountsStore() {
  const parsed = readStoredObject(CLAUDE_ACCOUNTS_PATH, {});
  if (!Array.isArray(parsed.accounts)) {
    return { activeId: "default", accounts: [{ id: "default", label: "Claude #1", configDir: "" }] };
  }
  const accounts = [];
  for (const item of parsed.accounts) {
    const id = item?.id;
    if (typeof id !== "string" || !/^[\w-]+$/.test(id) || accounts.length >= MAX_ACCOUNTS2 || accounts.some((a) => a.id === id)) continue;
    const lastEmail = typeof item.lastEmail === "string" && item.lastEmail.trim() ? item.lastEmail.trim() : void 0;
    const customDir = typeof item.configDir === "string" ? item.configDir.trim() : "";
    accounts.push({
      id,
      label: `Claude #${accounts.length + 1}`,
      configDir: id === "default" ? "" : customDir || join6(DATA_DIR, "claude-profiles", id),
      locked: item.locked === true,
      ...lastEmail ? { lastEmail } : {}
    });
  }
  const activeId = accounts.find((a) => a.id === parsed.activeId)?.id ?? fallbackActiveId(accounts);
  const orderUpdatedAt = Number.isFinite(parsed.orderUpdatedAt) ? parsed.orderUpdatedAt : void 0;
  return { activeId, accounts, ...orderUpdatedAt ? { orderUpdatedAt } : {} };
}
function editAccounts(edit) {
  return withLock(CLAUDE_ACCOUNTS_PATH, () => {
    const store = readClaudeAccountsStore();
    const result = edit(store);
    if (result.ok) writeJson(CLAUDE_ACCOUNTS_PATH, store);
    return { ...result, store };
  });
}
function addClaudeAccount() {
  return editAccounts((store) => {
    if (store.accounts.length >= MAX_ACCOUNTS2) return { ok: false };
    const id = randomUUID5();
    const configDir = join6(DATA_DIR, "claude-profiles", id);
    mkdirSync6(configDir, { recursive: true });
    const account = { id, label: `Claude #${store.accounts.length + 1}`, configDir };
    store.accounts.push(account);
    if (!store.activeId) store.activeId = id;
    return { ok: true, account };
  });
}
function numberClaudeAccounts(accounts) {
  accounts.forEach((account, i) => {
    account.label = `Claude #${i + 1}`;
  });
}
function reorderClaudeAccounts(order) {
  return editAccounts((store) => {
    store.accounts = accountsInOrder(store.accounts, order);
    numberClaudeAccounts(store.accounts);
    store.orderUpdatedAt = Date.now();
    return { ok: true };
  });
}
function removeClaudeAccount(id) {
  let configDir = "";
  const result = editAccounts((store) => {
    const index = store.accounts.findIndex((a) => a.id === id);
    if (index < 0) return { ok: false };
    configDir = store.accounts[index].configDir;
    store.accounts.splice(index, 1);
    numberClaudeAccounts(store.accounts);
    if (store.activeId === id) store.activeId = fallbackActiveId(store.accounts);
    return { ok: true };
  });
  if (result.ok) clearClaudeAccountCaches(id, configDir);
  return result;
}
function setActiveClaudeAccount(id) {
  return editAccounts((store) => {
    const account = store.accounts.find((a) => a.id === id);
    if (!account || account.locked) return { ok: false, reason: account ? "locked" : "missing" };
    store.activeId = id;
    return { ok: true };
  });
}
function toggleClaudeAccountLock(id) {
  return editAccounts((store) => {
    const account = store.accounts.find((a) => a.id === id);
    if (!account) return { ok: false, locked: false, label: id };
    account.locked = !account.locked;
    if (store.accounts.find((a) => a.id === store.activeId)?.locked) {
      store.activeId = store.accounts.find((a) => !a.locked)?.id ?? store.activeId;
    }
    return { ok: true, locked: account.locked, label: account.label };
  });
}
function readSessions() {
  try {
    return JSON.parse(readFileSync6(SESSION_PATH, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { sessions: {}, cooldowns: {}, inFlight: [] };
  }
}
function readClaudeSessionAccountId(sessionId) {
  try {
    const pin = readSessions().sessions?.[sessionId];
    if (typeof pin?.accountId === "string" && pin.updatedAt > Date.now() - SESSION_MAX_AGE2) return pin.accountId;
  } catch {
  }
  return "";
}
function pinClaudeSessionAccount(sessionId, accountId) {
  if (!sessionId || sessionId === "unknown" || !accountId) return;
  withLock(SESSION_PATH, () => {
    const store = readSessions();
    const now = Date.now();
    const recent = Object.entries(store.sessions || {}).filter(([id, pin]) => id !== sessionId && pin?.updatedAt > now - SESSION_MAX_AGE2).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 49);
    store.sessions = { ...Object.fromEntries(recent), [sessionId]: { accountId, updatedAt: now } };
    writeJson(SESSION_PATH, store);
  });
}
function clearClaudeAccountCaches(accountId, configDir) {
  const cache = readLimitsCache();
  const cacheKey = configDir || "default";
  if (Object.hasOwn(cache, cacheKey)) {
    delete cache[cacheKey];
    writeLimitsCache(cache);
  }
  clearAccountHealthEntry(`claude:${accountId}`);
  try {
    if (!Object.hasOwn(readSessions().cooldowns ?? {}, accountId)) return;
    withLock(SESSION_PATH, () => {
      const store = readSessions();
      if (!store.cooldowns) return;
      delete store.cooldowns[accountId];
      writeJson(SESSION_PATH, store);
    });
  } catch {
  }
}
function profileEnv(configDir) {
  return configDir ? { ...process.env, CLAUDE_CONFIG_DIR: configDir } : process.env;
}
function usageWindow(window, mins) {
  if (typeof window?.utilization !== "number" || !Number.isFinite(window.utilization) || typeof window.resets_at !== "string") return;
  const resetsAt = Date.parse(window.resets_at);
  if (Number.isFinite(resetsAt)) return { used: window.utilization, resetsAt, mins };
}
function normalizeLimits(limits, now) {
  if (!limits) return void 0;
  const p = limits.p ? limits.p.resetsAt > 0 && limits.p.resetsAt <= now ? { ...limits.p, used: 0 } : limits.p : void 0;
  const s = limits.s ? limits.s.resetsAt > 0 && limits.s.resetsAt <= now ? { ...limits.s, used: 0 } : limits.s : void 0;
  return { ...limits, p, s };
}
function readLimitsCache() {
  try {
    const parsed = JSON.parse(readFileSync6(LIMITS_CACHE_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function writeLimitsCache(cache) {
  try {
    writeJson(LIMITS_CACHE_PATH, cache);
  } catch {
  }
}
function saveLimitsEntry(key, entry) {
  writeLimitsCache({ ...readLimitsCache(), [key]: entry });
}
async function fetchClaudeLimits(configDir, accountId = "default", force = false) {
  const cacheKey = configDir || "default";
  const cached = readLimitsCache()[cacheKey];
  const now = Date.now();
  const cachedLimits = normalizeLimits(cached?.limits, now);
  if (cached && now < cached.nextFetchAfter && (!force || cached.rateLimited)) {
    return { limits: cachedLimits, healthError: cached.healthError };
  }
  try {
    const credentials = JSON.parse(readFileSync6(join6(configDir || join6(homedir5(), ".claude"), ".credentials.json"), "utf8"));
    const oauth = credentials?.claudeAiOauth;
    const token = oauth?.accessToken;
    if (typeof token !== "string" || !token) return { limits: cachedLimits };
    if (typeof oauth?.expiresAt === "number" && Number.isFinite(oauth.expiresAt) && oauth.expiresAt <= now) {
      const hasValidRefresh = typeof oauth?.refreshToken === "string" && oauth.refreshToken.length > 0 && !(typeof oauth?.refreshTokenExpiresAt === "number" && Number.isFinite(oauth.refreshTokenExpiresAt) && oauth.refreshTokenExpiresAt <= now);
      if (hasValidRefresh) {
        return { limits: cachedLimits };
      }
      const healthError = {
        kind: "auth",
        message: "Claude session expired. Sign in again.",
        at: now
      };
      return { limits: cachedLimits, healthError };
    }
    const res = await fetch("https://api.anthropic.com/api/oauth/usage", {
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
        "User-Agent": "claude-code/2.1"
      },
      signal: AbortSignal.timeout(4e3),
      redirect: "error"
    });
    if (res.status === 429) {
      const retrySec = Number(res.headers.get("retry-after"));
      const waitMs = Number.isFinite(retrySec) && retrySec > 0 ? Math.max(retrySec * 1e3, 30 * 60 * 1e3) : 30 * 60 * 1e3;
      saveLimitsEntry(cacheKey, { limits: cachedLimits, rateLimited: true, nextFetchAfter: now + waitMs });
      return { limits: cachedLimits };
    }
    if (res.status === 401 || res.status === 403) {
      const healthError = {
        kind: "auth",
        message: `Claude OAuth rejected (${res.status}). Sign in again.`,
        at: now
      };
      saveLimitsEntry(cacheKey, { limits: cachedLimits, healthError, nextFetchAfter: now + 5 * 60 * 1e3 });
      return { limits: cachedLimits, healthError };
    }
    if (!res.ok) {
      saveLimitsEntry(cacheKey, { limits: cachedLimits, nextFetchAfter: now + 5 * 60 * 1e3 });
      return { limits: cachedLimits };
    }
    const usage = await res.json();
    const p = usageWindow(usage?.five_hour, 300);
    const s = usageWindow(usage?.seven_day, 10080);
    const limits = normalizeLimits(p || s ? { at: now, p, s } : cachedLimits, now);
    clearAccountHealthEntry(`claude:${accountId}`);
    saveLimitsEntry(cacheKey, { limits, nextFetchAfter: now + 15 * 60 * 1e3 });
    return { limits };
  } catch {
    return { limits: cachedLimits };
  }
}
function readClaudeSubscription(configDir) {
  const dirs = configDir ? [configDir] : [join6(homedir5(), ".claude"), homedir5()];
  for (const dir of dirs) {
    try {
      const { oauthAccount } = JSON.parse(readFileSync6(join6(dir, ".claude.json"), "utf8"));
      const trial = parseSubscriptionDate(oauthAccount?.claudeCodeTrialEndsAt);
      if (trial && trial.getTime() > Date.now()) return { subscriptionUntil: trial.toISOString(), subscriptionEstimated: false };
      const renewal = parseSubscriptionDate(oauthAccount?.subscriptionCreatedAt);
      if (!renewal) continue;
      const day = renewal.getUTCDate();
      const now = Date.now();
      while (renewal.getTime() <= now) {
        renewal.setUTCMonth(renewal.getUTCMonth() + 2, 0);
        renewal.setUTCDate(Math.min(day, renewal.getUTCDate()));
      }
      return { subscriptionUntil: renewal.toISOString(), subscriptionEstimated: true };
    } catch {
    }
  }
  return {};
}
function probeClaudeCliStatus(configDir, accountId = "default", force = false) {
  return new Promise((resolve) => {
    execFile4("claude", ["auth", "status"], {
      shell: process.platform === "win32",
      timeout: 6e3,
      windowsHide: true,
      env: profileEnv(configDir)
    }, async (err, stdout, stderr) => {
      if (err?.code === "ENOENT" || err?.code === 127 || err?.code === 9009) return resolve({ status: "missing" });
      try {
        const parsed = JSON.parse(stdout);
        if (parsed?.loggedIn === true) {
          const { email, planTier, subscriptionType, authMethod } = parsed;
          const [{ limits, healthError }] = await Promise.all([
            fetchClaudeLimits(configDir, accountId, force),
            fetchClaudeRemoteModels(configDir, force)
          ]);
          const account = { email, plan: planTier || subscriptionType, authMethod, ...readClaudeSubscription(configDir) };
          return resolve({ status: "ok", account, limits, healthError });
        }
        if (parsed?.loggedIn === false) return resolve({ status: "login" });
      } catch {
      }
      const missing = err && /'claude' is not recognized|not found/i.test(`${stderr}
${stdout}`);
      resolve({ status: missing ? "missing" : "unknown" });
    });
  });
}
async function probeAllClaudeAccounts(force = false) {
  const { activeId, accounts } = readClaudeAccountsStore();
  const probes = await Promise.all(accounts.map(async (account) => {
    const probed = await probeClaudeCliStatus(account.configDir, account.id, force);
    const email = probed.account?.email?.trim();
    if (email && email !== account.lastEmail) {
      try {
        editAccounts((store) => {
          const target = store.accounts.find((a) => a.id === account.id);
          if (!target || target.lastEmail === email) return { ok: false };
          target.lastEmail = email;
          return { ok: true };
        });
      } catch {
      }
    }
    return { account, probed };
  }));
  const healthMap = readAccountHealthMap();
  const slots = probes.map(({ account, probed }) => {
    const rememberedAccount = probed.account?.email ? probed.account : account.lastEmail ? { ...probed.account || {}, email: account.lastEmail } : probed.account;
    const healthError = probed.healthError ?? recentAccountHealth(healthMap[`claude:${account.id}`]);
    return {
      ...account,
      locked: !!account.locked,
      isDefault: account.id === "default",
      isActive: account.id === activeId,
      ...probed,
      account: rememberedAccount,
      healthError
    };
  });
  return { activeId, slots };
}
function toPublicClaudeState(cfg, probe2, accounts) {
  const active = accounts?.slots.find((slot) => slot.id === accounts.activeId);
  const current = active ?? probe2;
  return {
    ...cfg,
    status: current?.status ?? "unknown",
    account: current?.account,
    limits: current?.limits,
    healthError: current?.healthError,
    ...accounts && { accounts: accounts.slots, activeAccountId: accounts.activeId },
    catalogModels: readClaudeModelCatalog(active?.configDir, cfg.routing)
  };
}
function runClaudeLogout(configDir, accountId = "default") {
  return new Promise((resolve) => {
    execFile4("claude", ["auth", "logout"], {
      shell: process.platform === "win32",
      timeout: 1e4,
      windowsHide: true,
      env: profileEnv(configDir)
    }, (err) => {
      if (err) return resolve({ ok: false, message: "Claude logout failed." });
      clearClaudeAccountCaches(accountId, configDir);
      resolve({ ok: true, message: "Signed out of Claude." });
    });
  });
}

// src/provider-apis.ts
import { readFileSync as readFileSync7 } from "node:fs";
var BASE_URLS = {
  openai: "https://api.openai.com/v1",
  claude: "https://api.anthropic.com/v1"
};
var CLAUDE_MODELS = ["claude-opus-4-6", "claude-sonnet-4-6", "claude-haiku-4-5"];
function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}
function normalizeConfig2(raw = {}) {
  const models = Array.isArray(raw.models) ? [...new Set(raw.models.map(clean).filter(Boolean))] : [];
  const selected = clean(raw.selectedModel);
  return {
    mode: raw.mode === "fallback" || raw.mode === "priority" ? raw.mode : "off",
    apiKey: clean(raw.apiKey),
    models,
    selectedModel: models.includes(selected) ? selected : models[0] ?? "",
    routing: normalizeBeeRouting(raw.routing),
    showCard: raw.showCard === true
  };
}
function readProviderApiConfig(provider) {
  try {
    return normalizeConfig2(JSON.parse(readFileSync7(API_PATHS[provider], "utf8").replace(/^\uFEFF/, "")));
  } catch {
    return normalizeConfig2();
  }
}
function saveProviderApiConfig(provider, cfg) {
  writeApiConfig(API_PATHS[provider], normalizeConfig2(cfg));
}
function toPublicProviderApiState(provider, cfg, catalogModels = []) {
  return {
    provider,
    mode: cfg.mode,
    hasKey: Boolean(cfg.apiKey),
    maskedKey: maskApiKey(cfg.apiKey),
    models: [...cfg.models],
    selectedModel: cfg.selectedModel,
    routing: normalizeBeeRouting(cfg.routing),
    showCard: cfg.showCard === true,
    catalogModels: [...catalogModels]
  };
}
function saveUpdate2(provider, previous, config) {
  try {
    saveProviderApiConfig(provider, config);
    return { ok: true, config };
  } catch {
    return { ok: false, config: previous, error: "Could not save API settings" };
  }
}
function updateProviderApiSettings(provider, patch) {
  const previous = readProviderApiConfig(provider);
  const config = { ...previous };
  if (typeof patch.showCard === "boolean") config.showCard = patch.showCard;
  const key = clean(patch.apiKey);
  if (key && key !== previous.apiKey) {
    config.apiKey = key;
    config.showCard = true;
    if (config.mode === "off") config.mode = "fallback";
  }
  return saveUpdate2(provider, previous, config);
}
function clearProviderApiKey(provider) {
  const config = { ...readProviderApiConfig(provider), apiKey: "", mode: "off" };
  saveProviderApiConfig(provider, config);
  return config;
}
function setProviderShowCard(provider, show) {
  const config = readProviderApiConfig(provider);
  if (config.showCard !== show) {
    config.showCard = Boolean(show);
    saveProviderApiConfig(provider, config);
  }
  return config;
}
function setProviderApiMode(provider, mode) {
  const config = readProviderApiConfig(provider);
  if (mode === "priority" || mode === "fallback" || mode === "off") {
    config.mode = mode;
    saveProviderApiConfig(provider, config);
  }
  return config;
}
function addProviderModel(provider, model) {
  const config = readProviderApiConfig(provider);
  const id = clean(model);
  if (!id || id.length > 120) return { ok: false, config, error: "Model ID must be 1 to 120 characters" };
  const exists = config.models.includes(id);
  if (!exists && config.models.length >= 20) return { ok: false, config, error: "You can save up to 20 models" };
  return saveUpdate2(provider, config, {
    ...config,
    models: exists ? config.models : [...config.models, id],
    selectedModel: id,
    mode: !config.models.length && config.apiKey && config.mode === "off" ? "fallback" : config.mode
  });
}
function removeProviderModel(provider, model) {
  const config = readProviderApiConfig(provider);
  const id = clean(model);
  const routing = config.routing ?? DEFAULT_BEE_ROUTING;
  if (id && (config.models.includes(id) || Object.values(routing).some((tiers) => Object.values(tiers).includes(id)))) {
    config.models = config.models.filter((value) => value !== id);
    config.routing = mapRouting((mode, tier) => routing[mode][tier] === id ? "" : routing[mode][tier]);
    if (config.selectedModel === id) config.selectedModel = config.models[0] ?? "";
    saveProviderApiConfig(provider, config);
  }
  return config;
}
function selectProviderModel(provider, model) {
  const config = readProviderApiConfig(provider);
  const id = clean(model);
  if (config.models.includes(id) && id !== config.selectedModel) {
    config.selectedModel = id;
    saveProviderApiConfig(provider, config);
  }
  return config;
}
function saveProviderModelRouting(provider, routing) {
  const config = readProviderApiConfig(provider);
  config.routing = normalizeBeeRouting(routing, config.routing);
  saveProviderApiConfig(provider, config);
  return toPublicProviderApiState(provider, config);
}
function resetProviderModelRouting(provider) {
  return saveProviderModelRouting(provider, DEFAULT_BEE_ROUTING);
}
function isChatModel(id) {
  return /^(?:gpt-|chatgpt-|o[134])/i.test(id) && !/embedding|tts|whisper|dall-e|moderation|audio|realtime|transcribe|image|instruct/i.test(id);
}
async function testProviderApiConnection(provider, apiKey) {
  const key = clean(apiKey) || readProviderApiConfig(provider).apiKey;
  if (!key) return { ok: false, message: "Missing API key" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1e4);
  try {
    const response = await fetch(`${BASE_URLS[provider]}/models`, {
      method: "GET",
      headers: provider === "openai" ? { Authorization: `Bearer ${key}` } : { "x-api-key": key, "anthropic-version": "2023-06-01" },
      redirect: "error",
      signal: controller.signal
    });
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403 ? "Invalid API key (401/403)" : `API request failed (HTTP ${response.status})`;
      return { ok: false, message };
    }
    const body = await response.json();
    if (!Array.isArray(body?.data)) return { ok: false, message: "Invalid model catalog" };
    const ids = /* @__PURE__ */ new Set();
    for (const item of body.data) {
      const id = clean(item?.id);
      if (id && (provider === "claude" || isChatModel(id))) ids.add(id);
    }
    const models = [...ids].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    if (provider === "claude" && !models.length) models.push(...CLAUDE_MODELS);
    return { ok: true, message: "Connection successful", models };
  } catch {
    return { ok: false, message: controller.signal.aborted ? "Request timed out after 10 seconds" : "Could not fetch models" };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
async function fetchProviderCatalogModels(provider, apiKey) {
  return (await testProviderApiConnection(provider, apiKey)).models ?? [];
}

// src/doctor.ts
var STALE_LOCK_MS = 5 * 60 * 1e3;
var THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1e3;
var CONFIG_FILES = [
  "config.json",
  "ui-prefs.json",
  "accounts.json",
  "bee-api.json",
  "openai-api.json",
  "claude-api.json"
];
var exec2 = promisify2(execFile5);
var cliOptions = { cwd: homedir6(), shell: process.platform === "win32", timeout: 3e3, windowsHide: true };
async function execVersion(tool) {
  try {
    const { stdout } = await exec2(tool, ["--version"], cliOptions);
    return stdout.match(/\bv?(\d+\.\d+\.\d+)\b/i)?.[1] ?? "OK";
  } catch {
    return void 0;
  }
}
async function readClaudeAccountInfo(configDir) {
  try {
    const env = configDir ? { ...process.env, CLAUDE_CONFIG_DIR: configDir } : process.env;
    const { stdout } = await exec2("claude", ["auth", "status"], { ...cliOptions, env });
    if (JSON.parse(stdout)?.loggedIn !== true) return;
  } catch {
    return;
  }
  const dirs = configDir ? [configDir] : [join7(homedir6(), ".claude"), homedir6()];
  for (const dir of dirs) {
    try {
      const account = JSON.parse(readFileSync8(join7(dir, ".claude.json"), "utf8"))?.oauthAccount;
      const trial = parseSubscriptionDate(account?.claudeCodeTrialEndsAt);
      if (trial && trial.getTime() > Date.now()) return { subscriptionUntil: trial.toISOString() };
      const renewal = parseSubscriptionDate(account?.subscriptionCreatedAt);
      if (!renewal) continue;
      const day = renewal.getUTCDate();
      while (renewal.getTime() <= Date.now()) {
        renewal.setUTCMonth(renewal.getUTCMonth() + 2, 0);
        renewal.setUTCDate(Math.min(day, renewal.getUTCDate()));
      }
      return { subscriptionUntil: renewal.toISOString(), subscriptionEstimated: true };
    } catch {
    }
  }
  return {};
}
function accountCheck(id, version, profiles, health, lang, liveIds = []) {
  const vi = lang === "vi";
  const t = WEBVIEW_STRINGS[lang];
  const labels = { auth: t.healthAuthExpired, expired: t.healthPlanExpired, quota: t.healthQuotaExhausted, error: t.healthCliError };
  const now = Date.now();
  const issues = [];
  let failed = false;
  let signedIn = 0;
  let soon = 0;
  for (const profile of profiles) {
    if (profile.info) signedIn++;
    const until = parseSubscriptionDate(profile.info?.subscriptionUntil);
    const issue = recentAccountHealth(health[`${id}:${profile.id}`]);
    const past = until && until.getTime() <= now;
    const expired = past && !liveIds.includes(profile.id);
    const kind = issue?.kind ?? (expired ? "expired" : void 0);
    if (kind) {
      issues.push(`${profile.label} \u2014 ${labels[kind]}`);
      if (kind === "auth" || kind === "expired") failed = true;
    }
    if (until && !past && until.getTime() <= now + THREE_DAYS_MS) soon++;
  }
  const parts = [version ? `CLI ${version}` : vi ? "Kh\xF4ng t\xECm th\u1EA5y CLI" : "CLI unavailable"];
  parts.push(vi ? `${signedIn} t\xE0i kho\u1EA3n \u0111\xE3 \u0111\u0103ng nh\u1EADp` : `${signedIn} signed in`, ...issues);
  if (soon) parts.push(vi ? `${soon} h\u1EBFt h\u1EA1n trong 3 ng\xE0y` : `${soon} expiring within 3 days`);
  const status = failed ? "err" : issues.length || soon || !version || !signedIn ? "warn" : "ok";
  return { id, status, detail: parts.join(" \xB7 ") };
}
async function checkClaude(lang, health) {
  try {
    const { accounts } = readClaudeAccountsStore();
    const [version, info] = await Promise.all([
      execVersion("claude"),
      Promise.all(accounts.map((a) => readClaudeAccountInfo(a.configDir)))
    ]);
    return accountCheck("claude", version, accounts.map((a, i) => ({ ...a, info: info[i] })), health, lang);
  } catch {
    return { id: "claude", status: "err", detail: lang === "vi" ? "Kh\xF4ng \u0111\u1ECDc \u0111\u01B0\u1EE3c t\xE0i kho\u1EA3n Claude" : "Cannot read Claude accounts" };
  }
}
function checkApis(vi) {
  const apis = { Bee: readBeeApiConfig(), OpenAI: readProviderApiConfig("openai"), Claude: readProviderApiConfig("claude") };
  const count = Object.values(apis).filter((api) => api.apiKey).length;
  const parts = [vi ? `${count}/3 API \u0111\xE3 c\xF3 kh\xF3a` : `${count}/3 APIs with keys`];
  let missing = false;
  for (const [name, api] of Object.entries(apis)) {
    if (api.mode === "off") continue;
    const mode = api.mode === "fallback" ? vi ? "d\u1EF1 ph\xF2ng" : "fallback" : vi ? "\u01B0u ti\xEAn" : "priority";
    const noModels = !!api.apiKey && !api.models.length;
    missing ||= noModels;
    parts.push(`${name} ${mode}` + (noModels ? vi ? " (ch\u01B0a c\xF3 m\xF4 h\xECnh)" : " (no models)" : ""));
  }
  return { id: "apis", status: missing ? "warn" : "ok", detail: parts.join(" \xB7 ") };
}
function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function checkConfig(vi) {
  const invalid = CONFIG_FILES.filter((name) => {
    try {
      return !isObject(JSON.parse(readFileSync8(join7(DATA_DIR, name), "utf8")));
    } catch (err) {
      return err.code !== "ENOENT";
    }
  });
  return invalid.length ? { id: "config", status: "err", detail: (vi ? "JSON kh\xF4ng h\u1EE3p l\u1EC7 \u2014 " : "Invalid JSON \u2014 ") + invalid.join(", ") } : { id: "config", status: "ok", detail: vi ? "C\u1EA5u h\xECnh h\u1EE3p l\u1EC7" : "Configuration valid" };
}
function deadPid(entry) {
  const pid = isObject(entry) ? entry.pid : void 0;
  if (typeof pid !== "number" || !Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (err) {
    return err.code === "ESRCH";
  }
}
function inspectState(fix) {
  const counts = { locks: 0, running: 0, inFlight: 0, cooldowns: 0, skipped: 0 };
  const cutoff = Date.now() - STALE_LOCK_MS;
  let names;
  try {
    names = readdirSync2(DATA_DIR);
  } catch (err) {
    if (err.code !== "ENOENT") counts.skipped++;
    return counts;
  }
  for (const name of names) {
    if (!name.endsWith(".lock")) continue;
    const path = join7(DATA_DIR, name);
    try {
      const stat = lstatSync(path, { throwIfNoEntry: false });
      if (!stat?.isFile() || stat.mtimeMs >= cutoff) continue;
      if (!fix) counts.locks++;
    } catch {
      counts.skipped++;
    }
  }
  for (const path of [RUNNING_PATH, SESSION_ACCOUNTS_PATH, join7(DATA_DIR, "claude-session-accounts.json")]) {
    const lock = path + ".lock";
    let acquired = false;
    try {
      if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;
      if (fix) {
        writeFileSync7(lock, "", { flag: "wx", mode: 384 });
        acquired = true;
      }
      const data = JSON.parse(readFileSync8(path, "utf8"));
      const running = path === RUNNING_PATH;
      const tasks = Array.isArray(data) ? data : data?.tasks;
      if (running ? !Array.isArray(tasks) : !isObject(data)) {
        counts.skipped++;
        continue;
      }
      const entries = running ? tasks : Array.isArray(data.inFlight) ? data.inFlight : [];
      const kept = entries.filter((entry) => !deadPid(entry));
      const dead = entries.length - kept.length;
      let cooldowns = 0;
      if (!running) {
        if (dead) data.inFlight = kept;
        for (const key of ["cooldowns", "cooldown"]) {
          const value = data[key];
          if (!isObject(value) && !Array.isArray(value)) continue;
          cooldowns += Object.keys(value).length;
          data[key] = Array.isArray(value) ? [] : {};
        }
      }
      if (fix && (dead || cooldowns)) {
        if (running && !Array.isArray(data)) data.tasks = kept;
        writeFileSync7(lock, JSON.stringify(Array.isArray(data) ? kept : data) + "\n", "utf8");
        renameSync7(lock, path);
        acquired = false;
      }
      counts[running ? "running" : "inFlight"] += dead;
      counts.cooldowns += cooldowns;
    } catch {
      counts.skipped++;
    } finally {
      if (acquired) {
        try {
          unlinkSync4(lock);
        } catch {
          counts.skipped++;
        }
      }
    }
  }
  return counts;
}
function stateSummary(counts, vi) {
  const { locks, running, inFlight, cooldowns, skipped } = counts;
  const parts = [];
  if (locks) parts.push(vi ? `${locks} kh\xF3a c\u0169 (gi\u1EEF l\u1EA1i)` : `old locks preserved ${locks}`);
  if (running) parts.push(vi ? `${running} PID \u0111\xE3 d\u1EEBng (running)` : `dead running PIDs ${running}`);
  if (inFlight) parts.push(vi ? `${inFlight} PID \u0111\xE3 d\u1EEBng (inFlight)` : `dead inFlight PIDs ${inFlight}`);
  if (cooldowns) parts.push(vi ? `${cooldowns} m\u1EE5c ch\u1EDD` : `cooldowns ${cooldowns}`);
  const fixable = running + inFlight + cooldowns > 0;
  if (skipped) parts.push(vi ? `b\u1ECF qua ${skipped}` : `skipped ${skipped}`);
  return { fixable, detail: parts.join(", ") };
}
async function runDoctorChecks(lang = "en", liveCodexIds2 = []) {
  const vi = lang === "vi";
  const health = readAccountHealthMap();
  const [npm, codex, claude] = await Promise.all([execVersion("npm"), execVersion("codex"), checkClaude(lang, health)]);
  const accounts = readCodexAccountsStore().accounts.map((a) => {
    const info = readCodexAccount(a.codexHome);
    const signedIn = info.email || info.plan || info.accountId || info.authMode || info.subscriptionUntil;
    return { ...a, info: signedIn ? info : void 0 };
  });
  const state = stateSummary(inspectState(false), vi);
  const checks = [
    {
      id: "node",
      status: npm ? "ok" : "warn",
      detail: `Node ${process.version} \xB7 ${npm ? `npm ${npm}` : vi ? "Kh\xF4ng t\xECm th\u1EA5y npm" : "npm unavailable"}`
    },
    accountCheck("codex", codex, accounts, health, lang, liveCodexIds2),
    claude,
    checkApis(vi),
    {
      id: "locks",
      status: state.detail ? "warn" : "ok",
      fixable: state.fixable,
      detail: state.detail || (vi ? "Kh\xF4ng c\u1EA7n d\u1ECDn d\u1EB9p" : "No cleanup needed")
    },
    checkConfig(vi)
  ];
  return { checkedAt: Date.now(), checks, fixableCount: checks.filter((item) => item.fixable).length };
}
async function runDoctorAutoFix(lang = "en", liveCodexIds2 = []) {
  const vi = lang === "vi";
  const { fixable, detail } = stateSummary(inspectState(true), vi);
  const report = await runDoctorChecks(lang, liveCodexIds2);
  report.fixedSummary = fixable ? (vi ? "\u0110\xE3 d\u1ECDn \u2014 " : "Cleaned \u2014 ") + detail : detail || (vi ? "Kh\xF4ng c\u1EA7n d\u1ECDn d\u1EB9p" : "No cleanup needed");
  return report;
}

// src/addons.ts
import { execFile as execFile6 } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync as mkdirSync7,
  mkdtempSync,
  readFileSync as readFileSync9,
  renameSync as renameSync8,
  rmSync as rmSync3,
  writeFileSync as writeFileSync8
} from "node:fs";
import { homedir as homedir7 } from "node:os";
import { dirname as dirname2, join as join8 } from "node:path";
var CATALOG = {
  context7: {
    name: "Context7",
    kind: "mcp",
    repoUrl: "https://github.com/upstash/context7",
    config: { command: "npx", args: ["-y", "@upstash/context7-mcp"] }
  },
  codegraph: {
    name: "CodeGraph",
    kind: "mcp",
    repoUrl: "https://github.com/colbymchenry/codegraph",
    config: { command: "npx", args: ["-y", "@colbymchenry/codegraph", "serve", "--mcp"] }
  },
  superpowers: {
    name: "Superpowers",
    kind: "plugin",
    repoUrl: "https://github.com/obra/superpowers"
  },
  "frontend-design": {
    name: "Frontend Design",
    kind: "skill",
    repoUrl: "https://github.com/anthropics/skills/tree/main/skills/frontend-design",
    rawUrl: "https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md"
  }
};
var AGY_DIR = join8(homedir7(), ".gemini", "antigravity");
var MCP_CONFIG_PATH = join8(AGY_DIR, "mcp_config.json");
var ACTIVE_SKILL_DIR = join8(AGY_DIR, "skills", "frontend-design");
var DISABLED_SKILL_DIR = join8(DATA_DIR, "disabled-skills", "frontend-design");
var MAX_SKILL_BYTES = 256 * 1024;
var lastErrors = /* @__PURE__ */ new Map();
function resolveAgyCandidates() {
  const candidates = [];
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || join8(homedir7(), "AppData", "Local");
    candidates.push(join8(localAppData, "agy", "bin", "agy.exe"));
    candidates.push(join8(homedir7(), ".gemini", "bin", "agy.exe"));
  } else {
    candidates.push(join8(homedir7(), ".gemini", "bin", "agy"));
    candidates.push("/usr/local/bin/agy");
  }
  const existing = candidates.filter((p) => existsSync(p));
  return [...existing, "agy"];
}
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function readMcpConfig() {
  let text;
  try {
    text = readFileSync9(MCP_CONFIG_PATH, "utf8");
  } catch (error) {
    if (isRecord2(error) && error.code === "ENOENT") return { mcpServers: {} };
    throw error;
  }
  if (!text.trim()) return { mcpServers: {} };
  const parsed = JSON.parse(text);
  if (!isRecord2(parsed)) throw new Error("Expected an object in mcp_config.json.");
  const servers = parsed.mcpServers;
  if (servers === void 0) return { ...parsed, mcpServers: {} };
  if (!isRecord2(servers)) throw new Error("Expected mcpServers to be an object.");
  return { ...parsed, mcpServers: servers };
}
function writeAtomically(path, contents) {
  const parent = dirname2(path);
  mkdirSync7(parent, { recursive: true });
  const tempDir = mkdtempSync(join8(parent, ".addon-"));
  try {
    const tempFile = join8(tempDir, "contents");
    writeFileSync8(tempFile, contents, { encoding: "utf8", mode: 384 });
    renameSync8(tempFile, path);
  } finally {
    rmSync3(tempDir, { recursive: true, force: true });
  }
}
function writeMcpConfig(obj) {
  writeAtomically(MCP_CONFIG_PATH, `${JSON.stringify(obj, null, 2)}
`);
}
async function runAgyPlugin(args, timeoutMs = 45e3) {
  function run(file) {
    return new Promise((resolve) => {
      execFile6(
        file,
        args,
        { encoding: "utf8", timeout: timeoutMs, windowsHide: true, shell: false },
        (error, stdout, stderr) => {
          resolve({
            ok: error === null,
            stdout,
            stderr: stderr.trim() || error?.message || "",
            missing: error?.code === "ENOENT"
          });
        }
      );
    });
  }
  let lastResult = { ok: false, stdout: "", stderr: "Antigravity CLI (agy) not found." };
  for (const candidate of resolveAgyCandidates()) {
    const result = await run(candidate);
    lastResult = { ok: result.ok, stdout: result.stdout, stderr: result.stderr };
    if (!result.missing) return lastResult;
  }
  return lastResult;
}
async function readSuperpowersStatus() {
  const result = await runAgyPlugin(["plugin", "list", "--json"], 8e3);
  if (!result.ok) throw new Error(result.stderr || "Could not list Antigravity plugins.");
  const items = JSON.parse(result.stdout);
  if (!Array.isArray(items)) throw new Error("Expected a JSON array from agy plugin list.");
  for (const item of items) {
    if (isRecord2(item) && typeof item.name === "string" && item.name.toLowerCase().includes("superpowers")) {
      return {
        installed: true,
        enabled: typeof item.enabled === "boolean" ? item.enabled : item.disabled !== true,
        pluginName: item.name
      };
    }
  }
  return { installed: false, enabled: false, pluginName: "superpowers" };
}
function hasSkill(directory) {
  return existsSync(join8(directory, "SKILL.md"));
}
async function readAllAddonsStatus() {
  const states = Object.keys(CATALOG).map((id) => {
    const { name, kind, repoUrl } = CATALOG[id];
    return { id, name, kind, repoUrl, installed: false, enabled: false };
  });
  const mcpStates = states.filter((state) => state.kind === "mcp");
  try {
    const cfg = readMcpConfig();
    for (const state of mcpStates) {
      state.installed = state.enabled = Boolean(cfg.mcpServers[state.id]);
    }
  } catch (error) {
    for (const state of mcpStates) state.error = errorMessage(error);
  }
  for (const state of states) {
    if (state.id === "superpowers") {
      try {
        const status = await readSuperpowersStatus();
        state.installed = status.installed;
        state.enabled = status.enabled;
      } catch (error) {
        state.error = errorMessage(error);
      }
    } else if (state.id === "frontend-design") {
      state.enabled = hasSkill(ACTIVE_SKILL_DIR);
      state.installed = state.enabled || hasSkill(DISABLED_SKILL_DIR);
    }
    if (!state.error && lastErrors.has(state.id)) {
      state.error = lastErrors.get(state.id);
    }
  }
  return states;
}
async function downloadSkill() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1e4);
  try {
    const response = await fetch(CATALOG["frontend-design"].rawUrl, {
      signal: controller.signal
    });
    if (response.status !== 200) throw new Error(`Skill download returned HTTP ${response.status}.`);
    if (!response.body) throw new Error("Skill download was empty.");
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > MAX_SKILL_BYTES) throw new Error("Skill download exceeded 256 KB.");
        chunks.push(part.value);
      }
    } finally {
      reader.releaseLock();
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
    if (!text.trim()) throw new Error("Skill download was empty.");
    return text;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
function moveSkill(source, destination) {
  const parent = dirname2(destination);
  mkdirSync7(parent, { recursive: true });
  if (existsSync(destination)) {
    rmSync3(destination, { recursive: true, force: true });
  }
  try {
    renameSync8(source, destination);
    return;
  } catch (error) {
    const code = isRecord2(error) ? error.code : void 0;
    if (code !== "EXDEV" && code !== "EPERM" && code !== "EEXIST") throw error;
  }
  const tempDir = mkdtempSync(join8(parent, ".addon-"));
  try {
    const copy = join8(tempDir, "frontend-design");
    cpSync(source, copy, { recursive: true, verbatimSymlinks: true });
    if (existsSync(destination)) {
      rmSync3(destination, { recursive: true, force: true });
    }
    renameSync8(copy, destination);
    rmSync3(source, { recursive: true, force: true });
  } finally {
    rmSync3(tempDir, { recursive: true, force: true });
  }
}
async function applyAction(id, action) {
  const enable = action === "enable";
  switch (id) {
    case "context7":
    case "codegraph": {
      const cfg = readMcpConfig();
      if (enable) {
        cfg.mcpServers[id] = CATALOG[id].config;
        writeMcpConfig(cfg);
      } else if (Object.hasOwn(cfg.mcpServers, id)) {
        delete cfg.mcpServers[id];
        writeMcpConfig(cfg);
      }
      break;
    }
    case "superpowers": {
      const { installed, pluginName } = await readSuperpowersStatus();
      let result;
      if (installed) {
        result = await runAgyPlugin(["plugin", action, pluginName]);
      } else if (enable) {
        result = await runAgyPlugin(["plugin", "install", CATALOG.superpowers.repoUrl], 9e4);
      }
      if (result && !result.ok) {
        throw new Error(result.stderr || result.stdout || `Superpowers ${action} failed.`);
      }
      break;
    }
    case "frontend-design": {
      if (action === "uninstall") {
        for (const dir of [ACTIVE_SKILL_DIR, DISABLED_SKILL_DIR]) {
          rmSync3(dir, { recursive: true, force: true });
        }
      } else if (enable && !hasSkill(ACTIVE_SKILL_DIR)) {
        if (hasSkill(DISABLED_SKILL_DIR)) {
          moveSkill(DISABLED_SKILL_DIR, ACTIVE_SKILL_DIR);
        } else {
          const text = await downloadSkill();
          writeAtomically(join8(ACTIVE_SKILL_DIR, "SKILL.md"), text);
        }
      } else if (!enable && hasSkill(ACTIVE_SKILL_DIR)) {
        moveSkill(ACTIVE_SKILL_DIR, DISABLED_SKILL_DIR);
      }
      break;
    }
  }
  const outcome = { enable: "enabled", disable: "disabled", uninstall: "uninstalled" }[action];
  return { ok: true, message: `${CATALOG[id].name} ${outcome}.` };
}
var pending2 = /* @__PURE__ */ new Map();
async function changeAddon(id, action) {
  if (!Object.hasOwn(CATALOG, id)) {
    return { ok: false, message: `Unknown add-on: ${String(id)}` };
  }
  const operation = Promise.resolve(pending2.get(id)).then(async () => {
    const res = await applyAction(id, action);
    lastErrors.delete(id);
    return res;
  }).catch((error) => {
    const msg = errorMessage(error);
    lastErrors.set(id, msg);
    return { ok: false, message: msg };
  });
  pending2.set(id, operation);
  try {
    return await operation;
  } finally {
    if (pending2.get(id) === operation) pending2.delete(id);
  }
}
async function toggleAddon(id, enable) {
  return changeAddon(id, enable ? "enable" : "disable");
}
async function uninstallAddon(id) {
  return changeAddon(id, "uninstall");
}

// src/ui/types.ts
function toProviderTestResult(provider, result) {
  return {
    at: Date.now(),
    ok: result.ok,
    baseUrl: provider === "openai" ? "https://api.openai.com/v1" : "https://api.anthropic.com/v1",
    catalogCount: result.models?.length,
    error: result.ok ? void 0 : result.message
  };
}

// src/logger.ts
import { appendFileSync, mkdirSync as mkdirSync8, renameSync as renameSync9, statSync as statSync4, unlinkSync as unlinkSync5 } from "node:fs";
import { homedir as homedir8 } from "node:os";
import { join as join9 } from "node:path";
var LOG_DIR = join9(homedir8(), ".gemini", "codex-router", "logs");
var ACTIVITY_LOG_PATH = join9(LOG_DIR, "activity.jsonl");
var BACKUP_LOG_PATH = join9(LOG_DIR, "activity.1.jsonl");
var MAX_BYTES = 512 * 1024;
function shortId(id) {
  if (!id) return "";
  return id.slice(0, 8);
}
function logActivity(src, event, fields = {}) {
  try {
    mkdirSync8(LOG_DIR, { recursive: true });
    try {
      const st = statSync4(ACTIVITY_LOG_PATH);
      if (st.size >= MAX_BYTES) {
        try {
          unlinkSync5(BACKUP_LOG_PATH);
        } catch {
        }
        try {
          renameSync9(ACTIVITY_LOG_PATH, BACKUP_LOG_PATH);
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

// src/mcp-app-backend.mjs
var bin = dirname3(fileURLToPath(import.meta.url));
var CURRENT_VERSION = package_default.version;
var updates;
var doctorReport;
var selectedSessionId = "";
var newestKey = "";
var tokenScope = readUiPrefs().tokenScope ?? "session";
var authBusy = "idle";
var authAccountId = "";
var resetBusy = false;
var resetAccountId = "";
var login;
var loginUrl = "";
var notice = "";
var noticeUntil = 0;
function preferences() {
  const prefs = readUiPrefs();
  return {
    lang: isSupportedLang(prefs.lang) ? prefs.lang : "en",
    minimalMode: prefs.minimalMode === true,
    cardOrder: prefs.cardOrder,
    codexCompact: prefs.codexCompact === true,
    claudeCompact: prefs.claudeCompact === true,
    codexCompactMap: prefs.codexCompactMap ?? {},
    agyCompact: prefs.agyCompact === true
  };
}
function savePreference(key, value) {
  writeUiPrefs({ [key]: value });
}
function reservePercent() {
  return readReservePercentConfig();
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
var lastMetrics;
var probeLang;
var expiresAt = 0;
var probing = false;
var probeGeneration = 0;
var cachedBeeCatalog = [];
var lastBeeTestResult = void 0;
var cachedProviderCatalog = { openai: [], claude: [] };
var lastProviderTestResult = {};
var providerRequest = { openai: 0, claude: 0 };
function invalidateMetrics() {
  lastMetrics = void 0;
  expiresAt = 0;
  probe = void 0;
}
function startMetricsProbe(lang, refresh = false) {
  const gen = ++probeGeneration;
  probing = true;
  probeLang = lang;
  expiresAt = Date.now() + 15e3;
  const beeCfg = readBeeApiConfig();
  probe = Promise.all([
    probeAllCodexAccounts(bin, true),
    checkAntigravityLimits(lang),
    fetchBeeAccountInfo(beeCfg),
    readAllAddonsStatus(),
    probeAllClaudeAccounts(refresh)
  ]).then((result) => {
    if (gen === probeGeneration && probe) lastMetrics = result;
    return result;
  }).finally(() => {
    if (gen === probeGeneration) probing = false;
  });
  return probe;
}
function metrics(lang, refresh) {
  const stale = Date.now() >= expiresAt || probeLang !== lang;
  if (refresh) {
    return startMetricsProbe(lang, refresh);
  }
  if (lastMetrics) {
    if (stale && !probing) {
      void startMetricsProbe(lang).catch(() => {
      });
    }
    return Promise.resolve(lastMetrics);
  }
  if (!probe || stale && !probing) {
    return startMetricsProbe(lang);
  }
  return probe;
}
async function liveCodexIds(lang) {
  const [accountsProbe] = await metrics(lang, false);
  return (accountsProbe?.slots || []).filter((slot) => slot.limits?.live).map((slot) => slot.id);
}
function findAccountHome(accountId) {
  const store = readCodexAccountsStore();
  const found = store.accounts.find((a) => a.id === (accountId || store.activeId));
  return found && { id: found.id, label: found.label, codexHome: found.codexHome || void 0 };
}
function activeClaudeAccountId(store, strategy, sessionId) {
  const pin = strategy === "smart" && sessionId ? readClaudeSessionAccountId(sessionId) : "";
  return store.accounts.find((account) => account.id === pin && !account.locked)?.id ?? store.activeId;
}
async function buildPanelSnapshot({ refresh = false, sessionId = "" } = {}) {
  void checkAllUpdates(CURRENT_VERSION, false).then((result) => {
    updates = result;
  });
  const [accountsProbe, agyLimits, beeAccount, addons, claudeProbe] = await metrics(preferences().lang, refresh);
  const prefs = preferences();
  const savedScope = readUiPrefs().tokenScope;
  if (savedScope) tokenScope = savedScope;
  const { sessions, activeId } = sessionsAndSelection(sessionId);
  const reserve = reservePercent();
  const beeCfg = readBeeApiConfig();
  const liveStore = readCodexAccountsStore();
  const accountStrategy = readAccountStrategy();
  const claudeStore = readClaudeAccountsStore();
  const claudeId = activeClaudeAccountId(claudeStore, accountStrategy, activeId);
  const slots = claudeStore.accounts.map((account) => {
    const probe2 = claudeProbe.slots.find((slot) => slot.id === account.id);
    return {
      ...account,
      status: probe2?.status ?? "unknown",
      account: probe2?.account,
      limits: probe2?.limits,
      healthError: probe2?.healthError,
      isDefault: account.id === "default",
      isActive: account.id === claudeId && !account.locked,
      locked: !!account.locked
    };
  });
  const activeProbe = slots.find((slot) => slot.id === claudeId);
  const lockMap = new Map(liveStore.accounts.map((a) => [a.id, Boolean(a.locked)]));
  const sessionPinnedId = accountStrategy === "smart" && activeId ? readSessionAccountId(activeId) : "";
  const effectiveActiveAccountId = sessionPinnedId && lockMap.has(sessionPinnedId) && !lockMap.get(sessionPinnedId) ? sessionPinnedId : liveStore.activeId;
  const codexAccounts = liveStore.accounts.map((account) => {
    const slot = accountsProbe?.slots.find((s) => s.id === account.id) ?? {
      id: account.id,
      codexHome: account.codexHome,
      isDefault: account.id === "default",
      status: "unknown",
      account: account.lastEmail ? { email: account.lastEmail } : {},
      limits: { at: 0, plan: "" }
    };
    const locked = Boolean(account.locked);
    return { ...slot, label: account.label, locked, isActive: account.id === effectiveActiveAccountId && !locked };
  });
  const activeSlot = codexAccounts.find((s) => s.isActive) || codexAccounts.find((s) => !s.locked) || codexAccounts[0];
  const signedInLimits = codexAccounts.filter((s) => s.status === "ok" && !s.locked).map((s) => s.limits);
  const codexStatus = codexAccounts.some((s) => s.status === "ok") ? "ok" : activeSlot?.status || "unknown";
  const codexLimits = activeSlot?.limits || { at: 0, plan: "" };
  const codexAccount = activeSlot?.account || {};
  const panelLedger = readPanelLedger(activeId, effectiveActiveAccountId, tokenScope);
  return {
    ...prefs,
    sessions,
    selectedSessionId: activeId,
    tokenScope,
    updates,
    doctorReport,
    ...panelLedger,
    codexStatus,
    codexLimits,
    agyLimits,
    codexAccount,
    claudeCli: toPublicClaudeState(readClaudeCliConfig(), activeProbe, { activeId: claudeId, slots }),
    codexAccounts,
    activeAccountId: effectiveActiveAccountId,
    beeApi: toPublicBeeState(beeCfg, beeAccount, cachedBeeCatalog),
    beeTestResult: lastBeeTestResult,
    openaiApi: toPublicProviderApiState("openai", readProviderApiConfig("openai"), cachedProviderCatalog.openai),
    openaiTestResult: lastProviderTestResult.openai,
    claudeApi: toPublicProviderApiState("claude", readProviderApiConfig("claude"), cachedProviderCatalog.claude),
    claudeTestResult: lastProviderTestResult.claude,
    codexRouting: readCodexModelRouting(),
    codexModels: readCodexModelCatalog(activeSlot?.codexHome || void 0),
    addons: Array.isArray(addons) ? addons : [],
    reservePercent: reserve,
    offState: applyGuardMulti(signedInLimits.length || !liveStore.accounts.length ? signedInLimits : [codexLimits], reserve),
    accountStrategy,
    guardOn: readGuardOn(),
    priorityOn: readPriorityMode(activeId),
    priorityDefault: readPriorityDefault(),
    priorityInherited: readPriorityOverride(activeId) === null,
    writeOn: readWriteMode(activeId),
    writeDefault: readWriteDefault(),
    writeInherited: readWriteOverride(activeId) === null,
    running: readRunningTasks(),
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
  invalidateMetrics();
  showNotice(result.message);
}
function startClaudeLogin(configDir, accountId) {
  return new Promise((resolve) => {
    const child = spawn3("claude", ["auth", "login"], {
      shell: process.platform === "win32",
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: configDir ? { ...process.env, CLAUDE_CONFIG_DIR: configDir } : process.env
    });
    child.once("error", () => resolve({ ok: false, message: "Could not start Claude login." }));
    child.once("exit", () => {
      clearClaudeAccountCaches(accountId, configDir);
      invalidateMetrics();
    });
    child.once("spawn", () => {
      child.unref();
      resolve({ ok: true, message: "Opening Claude login..." });
    });
  });
}
process.once("exit", () => login?.cancel());
async function handleProviderApiAction(args, lang) {
  const { provider } = args;
  if (provider !== "openai" && provider !== "claude") return;
  switch (args.action) {
    case "providerApiSetMode":
      setProviderApiMode(provider, args.mode);
      break;
    case "providerApiUpdateSettings": {
      const result = updateProviderApiSettings(provider, { apiKey: args.apiKey, showCard: args.showCard });
      if (!result.ok) {
        if (result.error) showNotice(result.error);
      } else if (typeof args.apiKey === "string" && args.apiKey.trim()) {
        providerRequest[provider]++;
        cachedProviderCatalog[provider] = [];
        lastProviderTestResult[provider] = void 0;
      }
      break;
    }
    case "providerApiClearKey":
      clearProviderApiKey(provider);
      providerRequest[provider]++;
      cachedProviderCatalog[provider] = [];
      lastProviderTestResult[provider] = void 0;
      break;
    case "providerApiTest": {
      const request = ++providerRequest[provider];
      const result = await testProviderApiConnection(provider, args.apiKey);
      if (request !== providerRequest[provider]) return;
      lastProviderTestResult[provider] = toProviderTestResult(provider, result);
      if (result.ok && result.models) cachedProviderCatalog[provider] = result.models;
      break;
    }
    case "providerApiFetchCatalog": {
      const request = ++providerRequest[provider];
      const models = await fetchProviderCatalogModels(provider, args.apiKey);
      if (request === providerRequest[provider]) cachedProviderCatalog[provider] = models;
      break;
    }
    case "providerApiAddModel": {
      const result = addProviderModel(provider, args.modelId);
      if (!result.ok && result.error) showNotice(result.error);
      break;
    }
    case "providerApiRemoveModel":
      removeProviderModel(provider, args.modelId);
      break;
    case "providerApiSelectModel":
      selectProviderModel(provider, args.modelId);
      break;
    case "providerApiSaveRouting":
      if (args.routing && typeof args.routing === "object" && !Array.isArray(args.routing)) {
        saveProviderModelRouting(provider, args.routing);
        showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg);
      }
      break;
    case "providerApiResetRouting":
      resetProviderModelRouting(provider);
      showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg);
      break;
    case "providerApiSetShowCard":
      if (typeof args.show === "boolean") setProviderShowCard(provider, args.show);
      break;
  }
}
async function handleAppAction(args) {
  const { action } = args;
  const reqSessionId = typeof args.sessionId === "string" ? args.sessionId : "";
  const { lang } = preferences();
  const t = HOST_STRINGS[lang];
  if (action !== "getState") {
    logActivity("app", "ui_action", { action, session: shortId(reqSessionId) });
  }
  if (typeof action === "string" && action.startsWith("providerApi")) {
    try {
      await handleProviderApiAction(args, lang);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err));
    }
    return buildPanelSnapshot({ sessionId: reqSessionId });
  }
  switch (action) {
    case "getState":
      break;
    case "runDoctor":
      doctorReport = await runDoctorChecks(lang, await liveCodexIds(lang));
      break;
    case "fixDoctor":
      doctorReport = await runDoctorAutoFix(lang, await liveCodexIds(lang));
      if (doctorReport?.fixedSummary) showNotice(doctorReport.fixedSummary);
      break;
    case "checkUpdates":
      updates = await checkAllUpdates(CURRENT_VERSION, true);
      break;
    case "updateCliTool": {
      if (args.tool !== "codex" && args.tool !== "claude") throw new Error("Unknown CLI tool");
      const result = await updateCliTool(args.tool);
      if (result.ok) {
        invalidateMetrics();
        updates = await checkAllUpdates(CURRENT_VERSION, true);
      }
      showNotice(result.message);
      break;
    }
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
    case "toggleAccountStrategy":
      showNotice(toggleAccountStrategy(lang).message);
      break;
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
      if (!isTokenScope(args.scope)) throw new Error("Invalid token scope");
      tokenScope = args.scope;
      savePreference("tokenScope", args.scope);
      break;
    case "setLanguage":
      if (!isSupportedLang(args.lang)) throw new Error("Invalid language");
      savePreference("lang", args.lang);
      notice = "";
      break;
    case "setReservePercent": {
      const nextPct = setReservePercentConfig(Number(args.reservePercent));
      showNotice(lang === "vi" ? `\u0110\xE3 \u0111\u1EB7t ng\u01B0\u1EE1ng gi\u1EEF l\u1EA1i h\u1EA1n m\u1EE9c 5h: ${nextPct}%.` : `Updated 5h quota reserve to ${nextPct}%.`);
      break;
    }
    case "cancelRunningTask": {
      const runId = typeof args.runId === "string" ? args.runId : "";
      if (runId) {
        const res = cancelRunningTaskById(runId);
        if (res.ok) {
          showNotice(lang === "vi" ? "\u0110\xE3 d\u1EEBng l\u1EC7nh \u0111ang ch\u1EA1y." : "Stopped running task.");
        }
      }
      break;
    }
    case "reorderCodexAccounts":
    case "reorderClaudeAccounts":
    case "setCardOrder":
      if (!isStringArray(args.order)) throw new Error("Expected an array of string IDs");
      if (action === "setCardOrder") {
        writeUiPrefs({ cardOrder: args.order, orderUpdatedAt: Date.now() });
      } else {
        const reorder = action === "reorderCodexAccounts" ? reorderCodexAccounts : reorderClaudeAccounts;
        if (!reorder(args.order).ok) throw new Error("Could not save account order");
      }
      break;
    case "setMinimalMode":
      savePreference("minimalMode", Boolean(args.enabled));
      break;
    case "setCompact":
      if (!["codex", "agy", "claude"].includes(args.card) || typeof args.compact !== "boolean") throw new Error("Invalid card preference");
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
        invalidateMetrics();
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
      if (targetId) {
        const removed = removeCodexAccount(targetId);
        if (removed.ok) {
          clearAccountHealthEntry(`codex:${targetId}`);
          invalidateMetrics();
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
          setActiveCliProvider("codex");
          const sid = reqSessionId || selectedSessionId;
          if (readAccountStrategy() === "smart" && sid) {
            pinSessionAccount(sid, targetId);
            pinSessionProvider(sid, "codex");
          }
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
        if (!acc) break;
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
        if (!acc) break;
        authBusy = "logout";
        authAccountId = acc.id;
        showNotice(t.noticeLoggingOut);
        await runCodexLogout(lang, acc.codexHome).then(finishAuth);
      }
      break;
    case "codexResetQuota":
      if (!resetBusy) {
        const acc = findAccountHome(typeof args.accountId === "string" ? args.accountId : "");
        if (!acc) break;
        resetBusy = true;
        resetAccountId = acc.id;
        try {
          const res = await runCodexResetQuota(bin, lang, acc.codexHome);
          logActivity("app", "reset_quota", { ok: res.ok, outcome: res.outcome || "", account: acc.id });
          invalidateMetrics();
          showNotice(res.message);
          return await buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
        } finally {
          resetBusy = false;
          resetAccountId = "";
        }
      }
      break;
    case "testBeeApiSettings": {
      const { result, catalog } = await testBeeApiConnection({
        baseUrl: typeof args.baseUrl === "string" ? args.baseUrl : void 0,
        apiKey: typeof args.apiKey === "string" ? args.apiKey : void 0
      });
      lastBeeTestResult = result;
      if (catalog.length > 0) cachedBeeCatalog = catalog;
      break;
    }
    case "saveBeeApiSettings": {
      const res = updateBeeApiSettings({
        baseUrl: typeof args.baseUrl === "string" ? args.baseUrl : void 0,
        apiKey: typeof args.apiKey === "string" ? args.apiKey : void 0,
        mode: typeof args.mode === "string" ? args.mode : void 0
      });
      lastBeeTestResult = void 0;
      expiresAt = 0;
      if (!res.ok) {
        showNotice(res.error || (lang === "vi" ? "Kh\xF4ng l\u01B0u \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh Bee Platform." : "Failed to save Bee Platform settings."));
        break;
      }
      if (res.config.apiKey) {
        const [acct, catalog] = await Promise.all([
          fetchBeeAccountInfo(res.config),
          fetchBeeCatalogModels(res.config)
        ]);
        if (catalog.length > 0) cachedBeeCatalog = catalog;
        if (acct?.error) {
          showNotice(lang === "vi" ? `\u0110\xE3 l\u01B0u, nh\u01B0ng ki\u1EC3m tra key l\u1ED7i: ${acct.error}` : `Saved, but key verification failed: ${acct.error}`);
        } else if (typeof acct?.totalVND === "number") {
          showNotice(lang === "vi" ? `\u0110\xE3 k\u1EBFt n\u1ED1i Bee Platform \xB7 S\u1ED1 d\u01B0: ${Math.round(acct.totalVND).toLocaleString("vi-VN")}\u20AB` : `Connected to Bee Platform \xB7 Balance: ${Math.round(acct.totalVND).toLocaleString("vi-VN")}\u20AB`);
        } else {
          showNotice(lang === "vi" ? "\u0110\xE3 l\u01B0u c\u1EA5u h\xECnh Bee Platform API." : "Saved Bee Platform API settings.");
        }
      } else {
        showNotice(lang === "vi" ? "\u0110\xE3 l\u01B0u c\u1EA5u h\xECnh Bee Platform." : "Saved Bee Platform settings.");
      }
      return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
    }
    case "clearBeeApiKey":
      clearBeeApiKey();
      cachedBeeCatalog = [];
      lastBeeTestResult = void 0;
      expiresAt = 0;
      showNotice(lang === "vi" ? "\u0110\xE3 xo\xE1 API Key Bee Platform." : "Cleared Bee Platform API key.");
      return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
    case "setBeeApiMode": {
      const m = args.mode;
      if (m === "off" || m === "fallback" || m === "primary") {
        setBeeApiMode(m);
        const labels = lang === "vi" ? { off: "T\u1EAFt", fallback: "D\u1EF1 ph\xF2ng khi h\u1EBFt quota CLI", primary: "\u01AFu ti\xEAn Bee Platform" } : { off: "Off", fallback: "Fallback when CLI quota is low", primary: "Bee Platform Primary" };
        showNotice(lang === "vi" ? `Bee Platform: ${labels[m]}.` : `Bee Platform: ${labels[m]}.`);
      }
      break;
    }
    case "setBeeShowCard":
      setBeeShowCard(Boolean(args.show));
      break;
    case "addClaudeAccount": {
      const hidden = !readClaudeCliConfig().showCard;
      if (hidden) setClaudeShowCard(true);
      if (hidden && readClaudeAccountsStore().accounts.length > 0) {
        invalidateMetrics();
        showNotice(lang === "vi" ? "\u0110\xE3 hi\u1EC7n l\u1EA1i th\u1EBB Claude CLI." : "Shown Claude CLI cards.");
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
      }
      const added = addClaudeAccount();
      if (added.ok && added.account) {
        invalidateMetrics();
        const acc = added.account;
        const loginRes = await startClaudeLogin(acc.configDir, acc.id);
        showNotice(loginRes.ok ? lang === "vi" ? `\u0110\xE3 th\xEAm ${acc.label} \u2014 \u0111ang m\u1EDF \u0111\u0103ng nh\u1EADp Claude...` : `Added ${acc.label} \u2014 opening Claude login...` : loginRes.message);
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
      } else showNotice(lang === "vi" ? "\u0110\xE3 \u0111\u1EA1t gi\u1EDBi h\u1EA1n t\u1ED1i \u0111a 10 t\xE0i kho\u1EA3n Claude." : "Maximum number of Claude accounts reached.");
      break;
    }
    case "removeClaudeAccount":
      if (removeClaudeAccount(args.accountId).ok) invalidateMetrics();
      break;
    case "selectClaudeAccount": {
      const result = setActiveClaudeAccount(args.accountId);
      if (result.ok) {
        setActiveCliProvider("claude");
        const sid = reqSessionId || selectedSessionId;
        if (readAccountStrategy() === "smart" && sid) {
          pinClaudeSessionAccount(sid, args.accountId);
          pinSessionProvider(sid, "claude");
        }
      }
      break;
    }
    case "toggleClaudeAccountLock":
      toggleClaudeAccountLock(args.accountId);
      break;
    case "claudeLogin":
    case "claudeLogout": {
      const store = readClaudeAccountsStore();
      const id = args.accountId ?? activeClaudeAccountId(store, readAccountStrategy(), sessionsAndSelection(reqSessionId).activeId);
      const account = store.accounts.find((a) => a.id === id);
      if (!account) {
        showNotice("Claude account not found.");
        break;
      }
      const result = await (action === "claudeLogin" ? startClaudeLogin(account.configDir, account.id) : runClaudeLogout(account.configDir, account.id));
      if (result.ok) invalidateMetrics();
      const snapshot = await buildPanelSnapshot({ sessionId: reqSessionId });
      showNotice(result.message);
      return { ...snapshot, notice: result.message };
    }
    case "setClaudeCliMode":
      if (args.mode === "off" || args.mode === "on" || args.mode === "fallback" || args.mode === "primary") setClaudeCliMode(args.mode);
      break;
    case "setClaudeShowCard":
      if (typeof args.show === "boolean") setClaudeShowCard(args.show);
      break;
    case "saveClaudeRouting":
      if (args.routing && typeof args.routing === "object" && !Array.isArray(args.routing)) {
        saveClaudeModelRouting(args.routing);
        showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg);
      }
      break;
    case "resetClaudeRouting":
      resetClaudeModelRouting();
      showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg);
      break;
    case "saveCodexRouting":
      if (args.routing && typeof args.routing === "object") {
        saveCodexModelRouting(args.routing);
        showNotice(lang === "vi" ? "\u0110\xE3 l\u01B0u c\u1EA5u h\xECnh \u0111i\u1EC1u ph\u1ED1i model Codex." : "Saved Codex model routing.");
      }
      break;
    case "resetCodexRouting":
      resetCodexModelRouting();
      showNotice(lang === "vi" ? "\u0110\xE3 \u0111\u1EB7t l\u1EA1i model Codex v\u1EC1 m\u1EB7c \u0111\u1ECBnh." : "Reset Codex model routing to defaults.");
      break;
    case "saveBeeRouting":
      if (args.routing && typeof args.routing === "object") {
        saveBeeModelRouting(args.routing);
        showNotice(lang === "vi" ? "\u0110\xE3 l\u01B0u c\u1EA5u h\xECnh \u0111i\u1EC1u ph\u1ED1i model Beeknoee API." : "Saved Beeknoee API model routing.");
      }
      break;
    case "resetBeeRouting":
      resetBeeModelRouting();
      showNotice(lang === "vi" ? "\u0110\xE3 \u0111\u1EB7t l\u1EA1i \u0111i\u1EC1u ph\u1ED1i model Beeknoee API v\u1EC1 m\u1EB7c \u0111\u1ECBnh." : "Reset Beeknoee API model routing to defaults.");
      break;
    case "toggleAddon": {
      const addonId = typeof args.addonId === "string" ? args.addonId : "";
      if (["context7", "codegraph", "superpowers", "frontend-design"].includes(addonId)) {
        const res = await toggleAddon(addonId, Boolean(args.enable));
        expiresAt = 0;
        showNotice(res.message);
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
      }
      break;
    }
    case "uninstallAddon": {
      const addonId = typeof args.addonId === "string" ? args.addonId : "";
      if (["context7", "codegraph", "superpowers", "frontend-design"].includes(addonId)) {
        const res = await uninstallAddon(addonId);
        expiresAt = 0;
        showNotice(res.message);
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId });
      }
      break;
    }
    case "addBeeModel": {
      const modelId = typeof args.modelId === "string" ? args.modelId : "";
      const res = addBeeModel(modelId);
      if (!res.ok) {
        showNotice(res.error || (lang === "vi" ? "Model ID kh\xF4ng h\u1EE3p l\u1EC7." : "Invalid Model ID."));
      } else {
        showNotice(lang === "vi" ? `\u0110\xE3 l\u01B0u v\xE0 ch\u1ECDn model ${res.config.activeModel}.` : `Saved and selected model ${res.config.activeModel}.`);
      }
      break;
    }
    case "removeBeeModel": {
      const modelId = typeof args.modelId === "string" ? args.modelId : "";
      if (modelId) {
        removeBeeModel(modelId);
        showNotice(lang === "vi" ? `\u0110\xE3 xo\xE1 model ${modelId}.` : `Removed model ${modelId}.`);
      }
      break;
    }
    case "selectBeeModel": {
      const modelId = typeof args.modelId === "string" ? args.modelId : "";
      if (modelId) {
        const next = selectBeeModel(modelId);
        showNotice(lang === "vi" ? `\u0110ang ch\u1ECDn model Bee API: ${next.activeModel}.` : `Selected Bee API model: ${next.activeModel}.`);
      }
      break;
    }
    case "fetchBeeCatalog": {
      const cfg = readBeeApiConfig();
      const list = await fetchBeeCatalogModels(cfg);
      cachedBeeCatalog = list;
      showNotice(list.length > 0 ? lang === "vi" ? `\u0110\xE3 t\u1EA3i ${list.length} model g\u1EE3i \xFD t\u1EEB Bee Platform.` : `Loaded ${list.length} suggested models from Bee Platform.` : lang === "vi" ? "Kh\xF4ng t\u1EA3i \u0111\u01B0\u1EE3c danh s\xE1ch model g\u1EE3i \xFD." : "Could not load suggested models.");
      break;
    }
    default:
      throw new Error("Unknown Agent Router app action");
  }
  return buildPanelSnapshot({ sessionId: reqSessionId });
}
export {
  buildPanelSnapshot,
  handleAppAction
};
