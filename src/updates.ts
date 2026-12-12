import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { DATA_DIR } from './state'

export type CliVersionInfo = { installed: string; latest: string; hasUpdate: boolean; missing?: boolean; checkedAt: number }
export type PluginUpdateInfo = { current: string; latest: string; hasUpdate: boolean; releaseUrl: string; checkedAt: number }
export type UpdatesSnapshot = { codex?: CliVersionInfo; claude?: CliVersionInfo; plugin?: PluginUpdateInfo; npmAvailable?: boolean }

const packages = { codex: '@openai/codex', claude: '@anthropic-ai/claude-code' } as const
type Tool = keyof typeof packages
const cachePath = join(DATA_DIR, 'updates-cache.json')
const ttl = 6 * 60 * 60 * 1000
const probeTimeout = 5000
const exec = promisify(execFile)
const execOptions = { shell: process.platform === 'win32', windowsHide: true, cwd: homedir() }
const pending = new Map<string, Promise<UpdatesSnapshot>>()

export function compareSemver(a: string, b: string): number {
  const parse = (version: string) => {
    const clean = version.trim().replace(/^v/i, '').split('+', 1)[0]
    const [core, pre = ''] = clean.split('-', 2)
    return { nums: core.split('.').map(Number), pre }
  }
  const left = parse(a)
  const right = parse(b)
  for (let i = 0; i < 3; i++) {
    const difference = (left.nums[i] || 0) - (right.nums[i] || 0)
    if (difference) return Math.sign(difference)
  }
  if (left.pre && !right.pre) return -1
  if (!left.pre && right.pre) return 1
  return left.pre.localeCompare(right.pre)
}

function versionFrom(value: unknown): string | undefined {
  return typeof value === 'string' ? value.match(/\bv?(\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)\b/i)?.[1] : undefined
}

async function probeInstalledVersion(tool: Tool): Promise<{ version?: string; missing: boolean }> {
  try {
    const { stdout, stderr } = await exec(tool, ['--version'], { ...execOptions, timeout: probeTimeout })
    return { version: versionFrom(stdout) ?? versionFrom(stderr), missing: false }
  } catch (error) {
    const e = error as NodeJS.ErrnoException & { stderr?: string; stdout?: string }
    const text = `${e?.stderr || ''}\n${e?.stdout || ''}\n${e?.message || ''}`
    const missing = e?.code === 'ENOENT' || e?.code === '127' || Number(e?.code) === 127 || Number(e?.code) === 9009 ||
      /is not recognized as an internal or external command|command not found|not found/i.test(text)
    return { version: undefined, missing }
  }
}

async function fetchJson(url: string, headers?: Record<string, string>) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(probeTimeout) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

async function checkCli(tool: Tool): Promise<CliVersionInfo | undefined> {
  const [probe, latest] = await Promise.all([
    probeInstalledVersion(tool),
    fetchJson(`https://registry.npmjs.org/${packages[tool]}/latest`)
      .then(metadata => versionFrom(metadata.version)).catch(() => undefined),
  ])
  if (probe.missing) return { installed: '', latest: latest || '', hasUpdate: false, missing: true, checkedAt: Date.now() }
  if (!probe.version) return latest ? { installed: '', latest, hasUpdate: false, checkedAt: Date.now() } : undefined
  return { installed: probe.version, latest: latest || '', hasUpdate: !!latest && compareSemver(probe.version, latest) < 0, checkedAt: Date.now() }
}

async function checkPlugin(current: string): Promise<PluginUpdateInfo | undefined> {
  try {
    const release = await fetchJson('https://api.github.com/repos/beeknoee/agent-router/releases/latest', { 'User-Agent': 'agent-router' })
    const latest = versionFrom(release.tag_name)
    if (latest && typeof release.html_url === 'string') {
      return { current, latest, hasUpdate: compareSemver(current, latest) < 0, releaseUrl: release.html_url, checkedAt: Date.now() }
    }
  } catch { /* GitHub may be unavailable. */ }
}

async function refreshUpdates(currentPluginVersion: string): Promise<UpdatesSnapshot> {
  const [codex, claude, plugin, npmAvailable] = await Promise.all([
    checkCli('codex'), checkCli('claude'), checkPlugin(currentPluginVersion),
    exec('npm', ['--version'], { ...execOptions, timeout: 4000 }).then(() => true, () => false),
  ])
  const snapshot = { codex, claude, plugin, npmAvailable }
  const temp = cachePath + '.' + randomUUID()
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(temp, JSON.stringify({ currentPluginVersion, checkedAt: Date.now(), snapshot }))
    renameSync(temp, cachePath)
  } catch {
    try { rmSync(temp, { force: true }) } catch {}
  }
  return snapshot
}

export async function checkAllUpdates(currentPluginVersion: string, force = false): Promise<UpdatesSnapshot> {
  const existing = pending.get(currentPluginVersion)
  if (existing) return existing
  if (!force) {
    try {
      const cache = JSON.parse(readFileSync(cachePath, 'utf8'))
      const age = Date.now() - cache.checkedAt
      const effectiveTtl = cache.snapshot?.npmAvailable === false ? 60 * 1000 : ttl
      if (cache.currentPluginVersion === currentPluginVersion && age >= 0 && age < effectiveTtl &&
          typeof cache.snapshot?.npmAvailable === 'boolean') return cache.snapshot
    } catch { /* Missing or unreadable cache. */ }
  }
  const request = refreshUpdates(currentPluginVersion).finally(() => pending.delete(currentPluginVersion))
  pending.set(currentPluginVersion, request)
  return request
}

const inFlightInstalls = new Map<Tool, Promise<{ ok: boolean; version?: string; message: string }>>()

export async function updateCliTool(tool: Tool): Promise<{ ok: boolean; version?: string; message: string }> {
  if (tool !== 'codex' && tool !== 'claude') return { ok: false, message: 'Unknown CLI tool.' }
  const existing = inFlightInstalls.get(tool)
  if (existing) return existing
  const job = (async () => {
    try {
      await exec('npm', ['install', '-g', packages[tool] + '@latest'], { ...execOptions, timeout: 120000 })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT' || /'npm' is not recognized/i.test(message)) {
        return { ok: false, message: 'Node.js / npm is not installed. Please install Node.js from https://nodejs.org first.' }
      }
      return { ok: false, message }
    }
    // Let probes started before the install finish writing before invalidating their results.
    await Promise.all(pending.values())
    try { rmSync(cachePath, { force: true }) } catch {}
    const { version } = await probeInstalledVersion(tool)
    return { ok: true, version, message: version ? `Updated ${tool} to ${version}.` : `Updated ${tool}. Could not verify the installed version.` }
  })().finally(() => inFlightInstalls.delete(tool))
  inFlightInstalls.set(tool, job)
  return job
}
