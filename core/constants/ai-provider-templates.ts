import { AiApiType, AiProviderTemplateId } from '../types/ai.types';

export interface AiProviderTemplate {
  id: AiProviderTemplateId;
  name: string;
  description: string;
  /** Iconify name shown in the provider list. */
  icon: string;
  apiType: AiApiType;
  baseUrl: string;
  keyManagementUrl?: string;
  /** Model ids offered before the user fetches the provider's list. */
  defaultModelIds: string[];
  /** The provider answers `GET {baseUrl}/models`. */
  supportsModelList: boolean;
}

/**
 * Templates prefill a new provider. Everything stays editable afterwards and
 * a template never overrides what the user saved.
 */
export const AI_PROVIDER_TEMPLATES: AiProviderTemplate[] = [
  {
    id: AiProviderTemplateId.OpenAI,
    name: 'OpenAI',
    description: 'GPT models through the OpenAI Responses API.',
    icon: 'hugeicons:chat-gpt',
    apiType: AiApiType.OpenAIResponses,
    baseUrl: 'https://api.openai.com/v1',
    keyManagementUrl: 'https://platform.openai.com/api-keys',
    defaultModelIds: ['gpt-5', 'gpt-5-mini', 'gpt-4.1'],
    supportsModelList: true,
  },
  {
    id: AiProviderTemplateId.Anthropic,
    name: 'Claude',
    description: 'Claude models through the Anthropic Messages API.',
    icon: 'hugeicons:claude',
    apiType: AiApiType.AnthropicMessages,
    baseUrl: 'https://api.anthropic.com/v1',
    keyManagementUrl: 'https://console.anthropic.com/settings/keys',
    defaultModelIds: [
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'claude-haiku-5-5',
    ],
    supportsModelList: true,
  },
  {
    id: AiProviderTemplateId.XAI,
    name: 'xAI',
    description: 'Grok models (OpenAI-compatible API).',
    icon: 'hugeicons:grok',
    apiType: AiApiType.OpenAIChatCompletions,
    baseUrl: 'https://api.x.ai/v1',
    keyManagementUrl: 'https://console.x.ai',
    defaultModelIds: ['grok-4'],
    supportsModelList: true,
  },
  {
    id: AiProviderTemplateId.OpenRouter,
    name: 'OpenRouter',
    description: 'Hundreds of models behind one OpenAI-compatible key.',
    icon: 'hugeicons:router',
    apiType: AiApiType.OpenAIChatCompletions,
    baseUrl: 'https://openrouter.ai/api/v1',
    keyManagementUrl: 'https://openrouter.ai/settings/keys',
    defaultModelIds: [],
    supportsModelList: true,
  },
  {
    id: AiProviderTemplateId.DeepSeek,
    name: 'DeepSeek',
    description: 'DeepSeek chat and reasoner models.',
    icon: 'hugeicons:deepseek',
    apiType: AiApiType.OpenAIChatCompletions,
    baseUrl: 'https://api.deepseek.com/v1',
    keyManagementUrl: 'https://platform.deepseek.com/api_keys',
    defaultModelIds: ['deepseek-chat', 'deepseek-reasoner'],
    supportsModelList: true,
  },
  {
    id: AiProviderTemplateId.Kimi,
    name: 'Kimi',
    description: 'Moonshot Kimi models (OpenAI-compatible API).',
    icon: 'hugeicons:moon-02',
    apiType: AiApiType.OpenAIChatCompletions,
    baseUrl: 'https://api.moonshot.ai/v1',
    keyManagementUrl: 'https://platform.moonshot.ai/console/api-keys',
    defaultModelIds: ['kimi-k2-turbo-preview', 'kimi-latest'],
    supportsModelList: true,
  },
  {
    id: AiProviderTemplateId.Custom,
    name: 'Custom',
    description:
      'Any OpenAI- or Anthropic-compatible endpoint: Ollama, LM Studio, vLLM, Z.ai, a proxy…',
    icon: 'hugeicons:settings-02',
    apiType: AiApiType.OpenAIChatCompletions,
    baseUrl: '',
    defaultModelIds: [],
    supportsModelList: true,
  },
];

export const AI_API_TYPE_OPTIONS: Array<{
  value: AiApiType;
  label: string;
  description: string;
}> = [
  {
    value: AiApiType.OpenAIChatCompletions,
    label: 'OpenAI Chat Completions',
    description: '/chat/completions — most compatible servers',
  },
  {
    value: AiApiType.OpenAIResponses,
    label: 'OpenAI Responses',
    description: '/responses — OpenAI and Azure OpenAI',
  },
  {
    value: AiApiType.AnthropicMessages,
    label: 'Anthropic Messages',
    description: '/messages — Anthropic and compatible gateways',
  },
];

export const getAiProviderTemplate = (
  id: AiProviderTemplateId
): AiProviderTemplate =>
  AI_PROVIDER_TEMPLATES.find(template => template.id === id) ??
  AI_PROVIDER_TEMPLATES[AI_PROVIDER_TEMPLATES.length - 1];

/** Prefix of a desktop `safeStorage` ciphertext stored in `apiKey`. */
export const AI_ENCRYPTED_KEY_PREFIX = 'orcaq-safe:v1:';
