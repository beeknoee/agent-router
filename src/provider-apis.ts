import { readFileSync } from 'node:fs'
import { API_PATHS, maskApiKey, normalizeBeeRouting, writeApiConfig } from './bee-api'
import { type BeeModelRouting, DEFAULT_BEE_ROUTING, mapRouting } from './routing'

const BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  claude: 'https://api.anthropic.com/v1',
} as const
const CLAUDE_MODELS = ['claude-opus-4-6', 'claude-sonnet-4-6', 'claude-haiku-4-5']

export type Provider = keyof typeof BASE_URLS
export type ProviderApiMode = 'off' | 'fallback' | 'priority'
export type TierModeModelMap = BeeModelRouting

export interface ProviderApiConfig {
  mode: ProviderApiMode
  apiKey: string
  models: string[]
  selectedModel: string
  routing?: TierModeModelMap
  showCard: boolean
}

export interface ProviderApiPublicState extends Omit<ProviderApiConfig, 'apiKey'> {
  provider: Provider
  hasKey: boolean
  maskedKey: string
  routing: TierModeModelMap
  catalogModels: string[]
}

type UpdateResult = { ok: boolean; config: ProviderApiConfig; error?: string }
type TestResult = { ok: boolean; message: string; models?: string[] }

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeConfig(raw: Partial<ProviderApiConfig> = {}): ProviderApiConfig {
  const models = Array.isArray(raw.models) ? [...new Set(raw.models.map(clean).filter(Boolean))] : []
  const selected = clean(raw.selectedModel)
  return {
    mode: raw.mode === 'fallback' || raw.mode === 'priority' ? raw.mode : 'off',
    apiKey: clean(raw.apiKey),
    models,
    selectedModel: models.includes(selected) ? selected : models[0] ?? '',
    routing: normalizeBeeRouting(raw.routing),
    showCard: raw.showCard === true,
  }
}

export function readProviderApiConfig(provider: Provider): ProviderApiConfig {
  try {
    return normalizeConfig(JSON.parse(readFileSync(API_PATHS[provider], 'utf8').replace(/^\uFEFF/, '')))
  } catch {
    return normalizeConfig()
  }
}

export function saveProviderApiConfig(provider: Provider, cfg: ProviderApiConfig): void {
  writeApiConfig(API_PATHS[provider], normalizeConfig(cfg))
}

export function toPublicProviderApiState(
  provider: Provider, cfg: ProviderApiConfig, catalogModels: string[] = [],
): ProviderApiPublicState {
  return {
    provider,
    mode: cfg.mode,
    hasKey: Boolean(cfg.apiKey),
    maskedKey: maskApiKey(cfg.apiKey),
    models: [...cfg.models],
    selectedModel: cfg.selectedModel,
    routing: normalizeBeeRouting(cfg.routing),
    showCard: cfg.showCard === true,
    catalogModels: [...catalogModels],
  }
}

function saveUpdate(provider: Provider, previous: ProviderApiConfig, config: ProviderApiConfig): UpdateResult {
  try {
    saveProviderApiConfig(provider, config)
    return { ok: true, config }
  } catch {
    return { ok: false, config: previous, error: 'Could not save API settings' }
  }
}

export function updateProviderApiSettings(
  provider: Provider, patch: { apiKey?: string; showCard?: boolean },
): UpdateResult {
  const previous = readProviderApiConfig(provider)
  const config = { ...previous }
  if (typeof patch.showCard === 'boolean') config.showCard = patch.showCard
  const key = clean(patch.apiKey)
  if (key && key !== previous.apiKey) {
    config.apiKey = key
    config.showCard = true
    if (config.mode === 'off') config.mode = 'fallback'
  }
  return saveUpdate(provider, previous, config)
}

export function clearProviderApiKey(provider: Provider): ProviderApiConfig {
  const config = { ...readProviderApiConfig(provider), apiKey: '', mode: 'off' as const }
  saveProviderApiConfig(provider, config)
  return config
}

export function setProviderShowCard(provider: Provider, show: boolean): ProviderApiConfig {
  const config = readProviderApiConfig(provider)
  if (config.showCard !== show) {
    config.showCard = Boolean(show)
    saveProviderApiConfig(provider, config)
  }
  return config
}

export function setProviderApiMode(provider: Provider, mode: ProviderApiMode): ProviderApiConfig {
  const config = readProviderApiConfig(provider)
  if (mode === 'priority' || mode === 'fallback' || mode === 'off') {
    config.mode = mode
    saveProviderApiConfig(provider, config)
  }
  return config
}

export function addProviderModel(provider: Provider, model: string): UpdateResult {
  const config = readProviderApiConfig(provider)
  const id = clean(model)
  if (!id || id.length > 120) return { ok: false, config, error: 'Model ID must be 1 to 120 characters' }
  const exists = config.models.includes(id)
  if (!exists && config.models.length >= 20) return { ok: false, config, error: 'You can save up to 20 models' }
  return saveUpdate(provider, config, {
    ...config,
    models: exists ? config.models : [...config.models, id],
    selectedModel: id,
    mode: !config.models.length && config.apiKey && config.mode === 'off' ? 'fallback' : config.mode,
  })
}

export function removeProviderModel(provider: Provider, model: string): ProviderApiConfig {
  const config = readProviderApiConfig(provider)
  const id = clean(model)
  const routing = config.routing ?? DEFAULT_BEE_ROUTING
  if (id && (config.models.includes(id) || Object.values(routing).some(tiers => Object.values(tiers).includes(id)))) {
    config.models = config.models.filter(value => value !== id)
    config.routing = mapRouting((mode, tier) => routing[mode][tier] === id ? '' : routing[mode][tier])
    if (config.selectedModel === id) config.selectedModel = config.models[0] ?? ''
    saveProviderApiConfig(provider, config)
  }
  return config
}

export function selectProviderModel(provider: Provider, model: string): ProviderApiConfig {
  const config = readProviderApiConfig(provider)
  const id = clean(model)
  if (config.models.includes(id) && id !== config.selectedModel) {
    config.selectedModel = id
    saveProviderApiConfig(provider, config)
  }
  return config
}

export function saveProviderModelRouting(
  provider: Provider, routing: { [M in keyof TierModeModelMap]?: Partial<TierModeModelMap[M]> },
): ProviderApiPublicState {
  const config = readProviderApiConfig(provider)
  config.routing = normalizeBeeRouting(routing, config.routing)
  saveProviderApiConfig(provider, config)
  return toPublicProviderApiState(provider, config)
}

export function resetProviderModelRouting(provider: Provider): ProviderApiPublicState {
  return saveProviderModelRouting(provider, DEFAULT_BEE_ROUTING)
}

function isChatModel(id: string): boolean {
  return /^(?:gpt-|chatgpt-|o[134])/i.test(id) &&
    !/embedding|tts|whisper|dall-e|moderation|audio|realtime|transcribe|image|instruct/i.test(id)
}

export async function testProviderApiConnection(provider: Provider, apiKey?: string): Promise<TestResult> {
  const key = clean(apiKey) || readProviderApiConfig(provider).apiKey
  if (!key) return { ok: false, message: 'Missing API key' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    const response = await fetch(`${BASE_URLS[provider]}/models`, {
      method: 'GET',
      headers: provider === 'openai'
        ? { Authorization: `Bearer ${key}` }
        : { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      redirect: 'error',
      signal: controller.signal,
    })
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403
        ? 'Invalid API key (401/403)' : `API request failed (HTTP ${response.status})`
      return { ok: false, message }
    }
    const body = await response.json()
    if (!Array.isArray(body?.data)) return { ok: false, message: 'Invalid model catalog' }
    const ids = new Set<string>()
    for (const item of body.data) {
      const id = clean(item?.id)
      if (id && (provider === 'claude' || isChatModel(id))) ids.add(id)
    }
    const models = [...ids].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    if (provider === 'claude' && !models.length) models.push(...CLAUDE_MODELS)
    return { ok: true, message: 'Connection successful', models }
  } catch {
    return { ok: false, message: controller.signal.aborted ? 'Request timed out after 10 seconds' : 'Could not fetch models' }
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}

export async function fetchProviderCatalogModels(provider: Provider, apiKey?: string): Promise<string[]> {
  return (await testProviderApiConnection(provider, apiKey)).models ?? []
}
