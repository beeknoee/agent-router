import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { DATA_DIR } from './state'

export type CliVersionInfo = { installed: string; latest: string; hasUpdate: boolean; checkedAt: number }
export type PluginUpdateInfo = { current: string; latest: string; hasUpdate: boolean; releaseUrl: string; checkedAt: number }
export type UpdatesSnapshot = { codex?: CliVersionInfo; claude?: CliVersionInfo; plugin?: PluginUpdateInfo }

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

async function installedVersion(tool: Tool) {
  const { stdout, stderr } = await exec(tool, ['--version'], { ...execOptions, timeout: probeTimeout })
  return versionFrom(stdout) ?? versionFrom(stderr)
}

async function fetchJson(url: string, headers?: Record<string, string>) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(probeTimeout) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

async function checkCli(tool: Tool): Promise<CliVersionInfo | undefined> {
  try {
    const [installed, metadata] = await Promise.all([
      installedVersion(tool), fetchJson(`https://registry.npmjs.org/${packages[tool]}/latest`),
    ])
    const latest = versionFrom(metadata.version)
    if (installed && latest) return { installed, latest, hasUpdate: compareSemver(installed, latest) < 0, checkedAt: Date.now() }
  } catch { /* The CLI or registry may be unavailable. */ }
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
  const [codex, claude, plugin] = await Promise.all([checkCli('codex'), checkCli('claude'), checkPlugin(currentPluginVersion)])
  const snapshot = { codex, claude, plugin }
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
      if (cache.currentPluginVersion === currentPluginVersion && age >= 0 && age < ttl &&
          cache.snapshot && typeof cache.snapshot === 'object' && !Array.isArray(cache.snapshot)) return cache.snapshot
    } catch { /* Missing or unreadable cache. */ }
  }
  const request = refreshUpdates(currentPluginVersion).finally(() => pending.delete(currentPluginVersion))
  pending.set(currentPluginVersion, request)
  return request
}

export async function updateCliTool(tool: Tool): Promise<{ ok: boolean; version?: string; message: string }> {
  if (tool !== 'codex' && tool !== 'claude') return { ok: false, message: 'Unknown CLI tool.' }
  try {
    await exec('npm', ['install', '-g', packages[tool] + '@latest'], { ...execOptions, timeout: 120000 })
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
  // Let probes started before the install finish writing before invalidating their results.
  await Promise.all(pending.values())
  try { rmSync(cachePath, { force: true }) } catch {}
  const version = await installedVersion(tool).catch(() => undefined)
  return { ok: true, version, message: version ? `Updated ${tool} to ${version}.` : `Updated ${tool}. Could not verify the installed version.` }
}
