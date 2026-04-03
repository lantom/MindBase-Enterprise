import type { LlmProvider } from './provider.js'
import type { AppConfig } from '../config.js'
import { AnthropicProvider } from './anthropic.js'
import { AzureOpenAIProvider } from './azure-openai.js'
import { OllamaProvider } from './ollama.js'
import { OpenAICompatibleProvider } from './openai-compatible.js'

export function createLlmProvider(config: AppConfig): LlmProvider {
  switch (config.llmProvider) {
    case 'anthropic':
      return new AnthropicProvider(config.llmApiKey, config.llmModel)
    case 'azure_openai':
      return new AzureOpenAIProvider(
        config.llmEndpoint,
        config.llmApiKey,
        config.llmDeployment ?? config.llmModel,
        config.llmModel
      )
    case 'ollama':
      return new OllamaProvider(config.ollamaUrl, config.llmModel)
    case 'openai_compatible':
      return new OpenAICompatibleProvider(config.llmEndpoint, config.llmApiKey, config.llmModel)
    default:
      throw new Error(`Unknown LLM provider: ${config.llmProvider}`)
  }
}

export function createLlmProviderForAgent(agentConfig: unknown, defaultConfig: AppConfig): LlmProvider {
  const cfg = agentConfig as { llmProvider?: string; llmModel?: string; llmApiKey?: string } | null
  if (!cfg?.llmProvider) return createLlmProvider(defaultConfig)

  const mergedConfig: AppConfig = {
    ...defaultConfig,
    llmProvider: (cfg.llmProvider as AppConfig['llmProvider']) ?? defaultConfig.llmProvider,
    llmModel: cfg.llmModel ?? defaultConfig.llmModel,
    llmApiKey: cfg.llmApiKey ?? defaultConfig.llmApiKey,
  }
  return createLlmProvider(mergedConfig)
}
