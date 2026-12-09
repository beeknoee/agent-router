import { execFile } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { DATA_DIR } from './state';

export type AddonId = 'context7' | 'codegraph' | 'superpowers' | 'frontend-design';
export type AddonKind = 'mcp' | 'plugin' | 'skill';

export interface AddonState {
  id: AddonId;
  name: string;
  kind: AddonKind;
  repoUrl: string;
  installed: boolean;
  enabled: boolean;
  error?: string;
}

type ActionResult = { ok: boolean; message: string };
type CommandResult = { ok: boolean; stdout: string; stderr: string };
type SuperpowersStatus = { installed: boolean; enabled: boolean; pluginName: string };
type McpConfig = Record<string, unknown> & { mcpServers: Record<string, unknown> };

const CATALOG = {
  context7: {
    name: 'Context7',
    kind: 'mcp',
    repoUrl: 'https://github.com/upstash/context7',
    config: { command: 'npx', args: ['-y', '@upstash/context7-mcp'] },
  },
  codegraph: {
    name: 'CodeGraph',
    kind: 'mcp',
    repoUrl: 'https://github.com/colbymchenry/codegraph',
    config: { command: 'npx', args: ['-y', '@colbymchenry/codegraph', 'serve', '--mcp'] },
  },
  superpowers: {
    name: 'Superpowers',
    kind: 'plugin',
    repoUrl: 'https://github.com/obra/superpowers',
  },
  'frontend-design': {
    name: 'Frontend Design',
    kind: 'skill',
    repoUrl: 'https://github.com/anthropics/skills/tree/main/skills/frontend-design',
    rawUrl: 'https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md',
  },
} as const;

const AGY_DIR = join(homedir(), '.gemini', 'antigravity');
const MCP_CONFIG_PATH = join(AGY_DIR, 'mcp_config.json');
const ACTIVE_SKILL_DIR = join(AGY_DIR, 'skills', 'frontend-design');
const DISABLED_SKILL_DIR = join(DATA_DIR, 'disabled-skills', 'frontend-design');
const MAX_SKILL_BYTES = 256 * 1024;
const lastErrors = new Map<AddonId, string>();

function resolveAgyCandidates(): string[] {
  const candidates: string[] = [];
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
    candidates.push(join(localAppData, 'agy', 'bin', 'agy.exe'));
    candidates.push(join(homedir(), '.gemini', 'bin', 'agy.exe'));
  } else {
    candidates.push(join(homedir(), '.gemini', 'bin', 'agy'));
    candidates.push('/usr/local/bin/agy');
  }
  const existing = candidates.filter((p) => existsSync(p));
  return [...existing, 'agy'];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readMcpConfig(): McpConfig {
  let text: string;
  try {
    text = readFileSync(MCP_CONFIG_PATH, 'utf8');
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') return { mcpServers: {} };
    throw error;
  }

  if (!text.trim()) return { mcpServers: {} };

  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error('Expected an object in mcp_config.json.');
  const servers = parsed.mcpServers;
  if (servers === undefined) return { ...parsed, mcpServers: {} };
  if (!isRecord(servers)) throw new Error('Expected mcpServers to be an object.');
  return { ...parsed, mcpServers: servers };
}

function writeAtomically(path: string, contents: string): void {
  const parent = dirname(path);
  mkdirSync(parent, { recursive: true });
  const tempDir = mkdtempSync(join(parent, '.addon-'));
  try {
    const tempFile = join(tempDir, 'contents');
    writeFileSync(tempFile, contents, { encoding: 'utf8', mode: 0o600 });
    renameSync(tempFile, path);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function writeMcpConfig(obj: McpConfig): void {
  writeAtomically(MCP_CONFIG_PATH, `${JSON.stringify(obj, null, 2)}\n`);
}

async function runAgyPlugin(args: string[], timeoutMs = 45000): Promise<CommandResult> {
  function run(file: string): Promise<CommandResult & { missing: boolean }> {
    return new Promise((resolve) => {
      execFile(
        file,
        args,
        { encoding: 'utf8', timeout: timeoutMs, windowsHide: true, shell: false },
        (error, stdout, stderr) => {
          resolve({
            ok: error === null,
            stdout,
            stderr: stderr.trim() || error?.message || '',
            missing: error?.code === 'ENOENT',
          });
        },
      );
    });
  }

  let lastResult: CommandResult = { ok: false, stdout: '', stderr: 'Antigravity CLI (agy) not found.' };
  for (const candidate of resolveAgyCandidates()) {
    const result = await run(candidate);
    lastResult = { ok: result.ok, stdout: result.stdout, stderr: result.stderr };
    if (!result.missing) return lastResult;
  }
  return lastResult;
}

async function readSuperpowersStatus(): Promise<SuperpowersStatus> {
  const result = await runAgyPlugin(['plugin', 'list', '--json'], 8000);
  if (!result.ok) throw new Error(result.stderr || 'Could not list Antigravity plugins.');

  const items: unknown = JSON.parse(result.stdout);
  if (!Array.isArray(items)) throw new Error('Expected a JSON array from agy plugin list.');
  for (const item of items as unknown[]) {
    if (isRecord(item) && typeof item.name === 'string' &&
        item.name.toLowerCase().includes('superpowers')) {
      return {
        installed: true,
        enabled: typeof item.enabled === 'boolean' ? item.enabled : item.disabled !== true,
        pluginName: item.name,
      };
    }
  }
  return { installed: false, enabled: false, pluginName: 'superpowers' };
}

function hasSkill(directory: string): boolean {
  return existsSync(join(directory, 'SKILL.md'));
}

export async function readAllAddonsStatus(): Promise<AddonState[]> {
  const states = (Object.keys(CATALOG) as AddonId[]).map((id): AddonState => {
    const { name, kind, repoUrl } = CATALOG[id];
    return { id, name, kind, repoUrl, installed: false, enabled: false };
  });

  const mcpStates = states.filter((state) => state.kind === 'mcp');
  try {
    const cfg = readMcpConfig();
    for (const state of mcpStates) {
      state.installed = state.enabled = Boolean(cfg.mcpServers[state.id]);
    }
  } catch (error) {
    for (const state of mcpStates) state.error = errorMessage(error);
  }

  for (const state of states) {
    if (state.id === 'superpowers') {
      try {
        const status = await readSuperpowersStatus();
        state.installed = status.installed;
        state.enabled = status.enabled;
      } catch (error) {
        state.error = errorMessage(error);
      }
    } else if (state.id === 'frontend-design') {
      state.enabled = hasSkill(ACTIVE_SKILL_DIR);
      state.installed = state.enabled || hasSkill(DISABLED_SKILL_DIR);
    }
    if (!state.error && lastErrors.has(state.id)) {
      state.error = lastErrors.get(state.id);
    }
  }
  return states;
}

async function downloadSkill(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(CATALOG['frontend-design'].rawUrl, {
      signal: controller.signal,
    });
    if (response.status !== 200) throw new Error(`Skill download returned HTTP ${response.status}.`);
    if (!response.body) throw new Error('Skill download was empty.');

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > MAX_SKILL_BYTES) throw new Error('Skill download exceeded 256 KB.');
        chunks.push(part.value);
      }
    } finally {
      reader.releaseLock();
    }

    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    if (!text.trim()) throw new Error('Skill download was empty.');
    return text;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

function moveSkill(source: string, destination: string): void {
  const parent = dirname(destination);
  mkdirSync(parent, { recursive: true });
  if (existsSync(destination)) {
    rmSync(destination, { recursive: true, force: true });
  }
  try {
    renameSync(source, destination);
    return;
  } catch (error) {
    const code = isRecord(error) ? error.code : undefined;
    if (code !== 'EXDEV' && code !== 'EPERM' && code !== 'EEXIST') throw error;
  }

  const tempDir = mkdtempSync(join(parent, '.addon-'));
  try {
    const copy = join(tempDir, 'frontend-design');
    cpSync(source, copy, { recursive: true, verbatimSymlinks: true });
    if (existsSync(destination)) {
      rmSync(destination, { recursive: true, force: true });
    }
    renameSync(copy, destination);
    rmSync(source, { recursive: true, force: true });
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

type Action = 'enable' | 'disable' | 'uninstall';

async function applyAction(id: AddonId, action: Action): Promise<ActionResult> {
  const enable = action === 'enable';
  switch (id) {
    case 'context7':
    case 'codegraph': {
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
    case 'superpowers': {
      const { installed, pluginName } = await readSuperpowersStatus();
      let result: CommandResult | undefined;
      if (installed) {
        result = await runAgyPlugin(['plugin', action, pluginName]);
      } else if (enable) {
        result = await runAgyPlugin(['plugin', 'install', CATALOG.superpowers.repoUrl], 90000);
      }
      if (result && !result.ok) {
        throw new Error(result.stderr || result.stdout || `Superpowers ${action} failed.`);
      }
      break;
    }
    case 'frontend-design': {
      if (action === 'uninstall') {
        for (const dir of [ACTIVE_SKILL_DIR, DISABLED_SKILL_DIR]) {
          rmSync(dir, { recursive: true, force: true });
        }
      } else if (enable && !hasSkill(ACTIVE_SKILL_DIR)) {
        if (hasSkill(DISABLED_SKILL_DIR)) {
          moveSkill(DISABLED_SKILL_DIR, ACTIVE_SKILL_DIR);
        } else {
          const text = await downloadSkill();
          writeAtomically(join(ACTIVE_SKILL_DIR, 'SKILL.md'), text);
        }
      } else if (!enable && hasSkill(ACTIVE_SKILL_DIR)) {
        moveSkill(ACTIVE_SKILL_DIR, DISABLED_SKILL_DIR);
      }
      break;
    }
  }

  const outcome = { enable: 'enabled', disable: 'disabled', uninstall: 'uninstalled' }[action];
  return { ok: true, message: `${CATALOG[id].name} ${outcome}.` };
}

// Keep overlapping requests for the same add-on in invocation order.
const pending = new Map<AddonId, Promise<ActionResult>>();

async function changeAddon(id: AddonId, action: Action): Promise<ActionResult> {
  if (!Object.hasOwn(CATALOG, id)) {
    return { ok: false, message: `Unknown add-on: ${String(id)}` };
  }
  const operation = Promise.resolve(pending.get(id))
    .then(async () => {
      const res = await applyAction(id, action);
      lastErrors.delete(id);
      return res;
    })
    .catch((error: unknown) => {
      const msg = errorMessage(error);
      lastErrors.set(id, msg);
      return { ok: false, message: msg };
    });
  pending.set(id, operation);
  try {
    return await operation;
  } finally {
    if (pending.get(id) === operation) pending.delete(id);
  }
}

export async function toggleAddon(id: AddonId, enable: boolean): Promise<ActionResult> {
  return changeAddon(id, enable ? 'enable' : 'disable');
}

export async function uninstallAddon(id: AddonId): Promise<ActionResult> {
  return changeAddon(id, 'uninstall');
}
