import 'dotenv/config'

export interface AppConfig {
  // Database
  databaseUrl: string

  // LLM (default provider)
  llmProvider: 'azure_openai' | 'anthropic' | 'ollama' | 'openai_compatible'
  llmEndpoint: string
  llmApiKey: string
  llmModel: string
  llmDeployment?: string

  // Embeddings
  embeddingProvider: 'openai' | 'ollama' | 'local'
  embeddingModel: string
  embeddingDimensions: number
  openaiApiKey: string
  ollamaUrl: string

  // Messaging
  messagingPlatform: 'telegram' | 'teams' | 'webhook'
  telegramGatewayToken: string
  telegramWebhookUrl: string

  // Teams + Entra ID
  teamsAppId: string
  teamsAppPassword: string
  entraTenantId: string
  entraClientId: string
  entraClientSecret: string

  // Auth
  entraAuthEnabled: boolean

  // Microsoft Graph
  msGraphTenantId: string
  msGraphClientId: string
  msGraphClientSecret: string

  // HTTP API
  apiPort: number
  apiKey: string

  // Observer
  observerIntervalMinutes: number
  observerAutoRetry: boolean
  observerAutoFallback: boolean

  // SLA
  slaWarningThresholdPercent: number

  // Parallel execution
  maxParallelTasks: number

  // System
  logLevel: string
  nodeEnv: string
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Required environment variable ${name} is not set`)
  return value
}

function optionalEnv(name: string, defaultValue: string = ''): string {
  return process.env[name] ?? defaultValue
}

function optionalBool(name: string, defaultValue: boolean = false): boolean {
  const value = process.env[name]
  if (value === undefined) return defaultValue
  return value.toLowerCase() === 'true'
}

function optionalInt(name: string, defaultValue: number): number {
  const value = process.env[name]
  if (!value) return defaultValue
  const parsed = parseInt(value, 10)
  if (isNaN(parsed)) return defaultValue
  return parsed
}

export function loadConfig(): AppConfig {
  const databaseUrl = optionalEnv('DATABASE_URL', 'postgresql://mindbase:mindbase@localhost:5432/mindbase')

  // In production require API key
  const llmApiKey = optionalEnv('LLM_API_KEY')

  return {
    databaseUrl,

    llmProvider: (optionalEnv('LLM_PROVIDER', 'anthropic') as AppConfig['llmProvider']),
    llmEndpoint: optionalEnv('LLM_ENDPOINT'),
    llmApiKey,
    llmModel: optionalEnv('LLM_MODEL', 'claude-opus-4-6'),
    llmDeployment: optionalEnv('LLM_DEPLOYMENT') || undefined,

    embeddingProvider: (optionalEnv('EMBEDDING_PROVIDER', 'openai') as AppConfig['embeddingProvider']),
    embeddingModel: optionalEnv('EMBEDDING_MODEL', 'text-embedding-3-small'),
    embeddingDimensions: optionalInt('EMBEDDING_DIMENSIONS', 1536),
    openaiApiKey: optionalEnv('OPENAI_API_KEY'),
    ollamaUrl: optionalEnv('OLLAMA_URL', 'http://localhost:11434'),

    messagingPlatform: (optionalEnv('MESSAGING_PLATFORM', 'telegram') as AppConfig['messagingPlatform']),
    telegramGatewayToken: optionalEnv('TELEGRAM_GATEWAY_TOKEN'),
    telegramWebhookUrl: optionalEnv('TELEGRAM_WEBHOOK_URL'),

    teamsAppId: optionalEnv('TEAMS_APP_ID'),
    teamsAppPassword: optionalEnv('TEAMS_APP_PASSWORD'),
    entraTenantId: optionalEnv('ENTRA_TENANT_ID'),
    entraClientId: optionalEnv('ENTRA_CLIENT_ID'),
    entraClientSecret: optionalEnv('ENTRA_CLIENT_SECRET'),
    entraAuthEnabled: process.env['ENTRA_AUTH_ENABLED'] === 'true',

    msGraphTenantId: optionalEnv('MS_GRAPH_TENANT_ID'),
    msGraphClientId: optionalEnv('MS_GRAPH_CLIENT_ID'),
    msGraphClientSecret: optionalEnv('MS_GRAPH_CLIENT_SECRET'),

    apiPort: optionalInt('API_PORT', 3000),
    apiKey: optionalEnv('API_KEY', 'dev-key-change-in-production'),

    observerIntervalMinutes: optionalInt('OBSERVER_INTERVAL_MINUTES', 5),
    observerAutoRetry: optionalBool('OBSERVER_AUTO_RETRY', true),
    observerAutoFallback: optionalBool('OBSERVER_AUTO_FALLBACK', true),

    slaWarningThresholdPercent: optionalInt('SLA_WARNING_THRESHOLD_PERCENT', 80),
    maxParallelTasks: optionalInt('MAX_PARALLEL_TASKS', 3),

    logLevel: optionalEnv('LOG_LEVEL', 'info'),
    nodeEnv: optionalEnv('NODE_ENV', 'development'),
  }
}
