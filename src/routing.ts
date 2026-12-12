import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { CONFIG_PATH, DATA_DIR } from './state'

export type Tier = 'easy' | 'medium' | 'hard'
export type RouteMode = 'read' | 'write'
export type CodexTierTarget = { model: string; effort: string }
export type CodexModelRouting = Record<RouteMode, Record<Tier, CodexTierTarget>>
export type CodexModelOption = { slug: string; efforts: string[] }
export type BeeModelRouting = Record<RouteMode, Record<Tier, string>>

export const DEFAULT_CODEX_ROUTING: CodexModelRouting = {
  read: {
    easy: { model: 'gpt-6.1-terra', effort: 'low' },
    medium: { model: 'gpt-6.2-sol', effort: 'medium' },
    hard: { model: 'gpt-6.2-astra', effort: 'high' },
  },
  write: {
    easy: { model: 'gpt-6.2-sol', effort: 'high' },
    medium: { model: 'gpt-6.2-astra', effort: 'high' },
    hard: { model: 'gpt-6.2-astra', effort: 'high' },
  },
}

export function mapRouting<T>(select: (mode: RouteMode, tier: Tier) => T): Record<RouteMode, Record<Tier, T>> {
  const tiers = (mode: RouteMode) => ({
    easy: select(mode, 'easy'), medium: select(mode, 'medium'), hard: select(mode, 'hard'),
  })
  return { read: tiers('read'), write: tiers('write') }
}

export const DEFAULT_BEE_ROUTING: BeeModelRouting = mapRouting(() => '')

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function safeValue(value: unknown): string {
  return typeof value === 'string' && !/["%&|<>^`\r\n\0]/.test(value) ? value.trim() : ''
}

export function readRouterConfig(): Record<string, unknown> {
  try {
    return record(JSON.parse(readFileSync(CONFIG_PATH, 'utf8')))
  } catch {
    return {}
  }
}

function resolveRouting(cfg: Record<string, unknown>): CodexModelRouting {
  const routing = record(cfg.routing)
  return mapRouting((mode, tier) => {
    const target = record(record(routing[mode])[tier])
    const defaults = DEFAULT_CODEX_ROUTING[mode][tier]
    return {
      model: safeValue(target.model) || safeValue(cfg[`${tier}_model`]) || defaults.model,
      effort: safeValue(target.effort) || safeValue(cfg[`${tier}_effort`]) || defaults.effort,
    }
  })
}

export function readCodexModelRouting(): CodexModelRouting {
  return resolveRouting(readRouterConfig())
}

function persistRouting(cfg: Record<string, unknown>, routing: CodexModelRouting): CodexModelRouting {
  mkdirSync(DATA_DIR, { recursive: true })
  const temp = `${CONFIG_PATH}.${randomUUID()}.tmp`
  writeFileSync(temp, JSON.stringify({ ...cfg, routing }, null, 2) + '\n', 'utf8')
  renameSync(temp, CONFIG_PATH)
  return routing
}

export function saveCodexModelRouting(routing: Partial<CodexModelRouting>): CodexModelRouting {
  const cfg = readRouterConfig()
  const current = resolveRouting(cfg)
  const next = mapRouting((mode, tier) => {
    const target = { ...current[mode][tier], ...routing?.[mode]?.[tier] }
    const defaults = DEFAULT_CODEX_ROUTING[mode][tier]
    return { model: safeValue(target.model) || defaults.model, effort: safeValue(target.effort) || defaults.effort }
  })
  return persistRouting(cfg, next)
}

export function resetCodexModelRouting(): CodexModelRouting {
  const cfg = readRouterConfig()
  for (const tier of Object.keys(DEFAULT_CODEX_ROUTING.read)) {
    delete cfg[`${tier}_model`]
    delete cfg[`${tier}_effort`]
  }
  return persistRouting(cfg, structuredClone(DEFAULT_CODEX_ROUTING))
}

// Cache only disk catalogs so routing edits are visible immediately.
export function cacheModelCatalog<T>(load: (dir?: string) => T) {
  const cache = new Map<string, { expiresAt: number; models: T }>()
  return (dir = '') => {
    const cached = cache.get(dir)
    if (cached && Date.now() < cached.expiresAt) return cached.models
    const models = load(dir)
    cache.set(dir, { expiresAt: Date.now() + 30_000, models })
    return models
  }
}

const defaultEfforts = ['low', 'medium', 'high']
const codexCatalog = cacheModelCatalog(codexHome => {
  const catalog = new Map<string, string[]>()
  const homes = new Set([codexHome, join(homedir(), '.codex')])
  for (const home of homes) {
    if (!home) continue
    try {
      const { models } = record(JSON.parse(readFileSync(join(home, 'models_cache.json'), 'utf8')))
      if (!Array.isArray(models)) continue
      for (const item of models) {
        const model = record(item)
        const slug = safeValue(model.slug)
        if (!slug || model.visibility === 'hide') continue
        const levels = model.supported_reasoning_levels
        const efforts = Array.isArray(levels) ? levels.map(level => safeValue(record(level).effort)).filter(Boolean) : []
        catalog.set(slug, efforts.length ? [...new Set(efforts)] : [...defaultEfforts])
      }
      if (catalog.size) break
    } catch {
      // A new profile may not have a model cache yet.
    }
  }
  if (!catalog.size) {
    for (const slug of ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna']) {
      catalog.set(slug, [...defaultEfforts])
    }
  }
  return catalog
})

export function readCodexModelCatalog(codexHome?: string, routing = readCodexModelRouting()): CodexModelOption[] {
  const catalog = new Map(codexCatalog(codexHome))
  for (const tiers of Object.values(routing)) {
    for (const { model } of Object.values(tiers)) {
      if (!catalog.has(model)) catalog.set(model, [...defaultEfforts])
    }
  }
  return Array.from(catalog, ([slug, efforts]) => ({ slug, efforts }))
}
