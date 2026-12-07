import { agentAiService } from '~/components/modules/agent/services';
import {
  createModelConfig,
  createProviderFromTemplate,
  mergeFetchedModels,
  setModelMetadata,
  uniqueProviderLabel,
} from '~/core/helpers/ai-provider';
import { protectApiKey, revealApiKey } from '~/core/helpers/ai-secret';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  AiModelTestStatus,
  type AiModelConfig,
  type AiModelMetadata,
  type AiModelMetadataField,
  type AiProviderConfig,
  type AiProviderRequestConfig,
  type AiProviderTemplateId,
} from '~/core/types/ai.types';

/** Provider CRUD, model fetch and per-model tests for Settings > AI. */
export function useAiProviderSettings() {
  const appConfigStore = useAppConfigStore();

  const providers = computed(() => appConfigStore.aiProviders);
  const fetchingProviderId = ref<string | null>(null);
  const fetchMessage = ref<Record<string, string>>({});
  const testingModels = ref<Set<string>>(new Set());

  const updateProvider = (
    providerId: string,
    patch: Partial<AiProviderConfig>
  ) => {
    appConfigStore.aiProviders = appConfigStore.aiProviders.map(provider =>
      provider.id === providerId ? { ...provider, ...patch } : provider
    );
    appConfigStore.syncAiSelection();
  };

  const findProvider = (providerId: string) =>
    appConfigStore.aiProviders.find(provider => provider.id === providerId);

  const addProvider = (templateId: AiProviderTemplateId): AiProviderConfig => {
    const draft = createProviderFromTemplate(templateId);
    const provider = {
      ...draft,
      label: uniqueProviderLabel(draft.label, appConfigStore.aiProviders),
    };
    appConfigStore.aiProviders = [...appConfigStore.aiProviders, provider];
    return provider;
  };

  const removeProvider = (providerId: string) => {
    appConfigStore.aiProviders = appConfigStore.aiProviders.filter(
      provider => provider.id !== providerId
    );
    appConfigStore.syncAiSelection();
  };

  const moveProvider = (providerId: string, offset: -1 | 1) => {
    const list = [...appConfigStore.aiProviders];
    const index = list.findIndex(provider => provider.id === providerId);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    appConfigStore.aiProviders = list;
  };

  /** Stores the key encrypted on desktop (safeStorage), as typed on NPX. */
  const setApiKey = async (providerId: string, value: string) => {
    updateProvider(providerId, { apiKey: await protectApiKey(value) });
  };

  const toRequestConfig = async (
    provider: AiProviderConfig
  ): Promise<AiProviderRequestConfig> => ({
    apiType: provider.apiType,
    baseUrl: provider.baseUrl,
    headers: provider.headers,
    apiKey: await revealApiKey(provider.apiKey),
    templateId: provider.templateId,
  });

  const fetchModels = async (providerId: string) => {
    const provider = findProvider(providerId);
    if (!provider) return;

    fetchingProviderId.value = providerId;
    fetchMessage.value = { ...fetchMessage.value, [providerId]: '' };
    try {
      const result = await agentAiService.listProviderModels(
        await toRequestConfig(provider)
      );
      if (!result.ok) {
        fetchMessage.value = {
          ...fetchMessage.value,
          [providerId]: result.message ?? 'Could not list models.',
        };
        return;
      }
      const before = provider.models.length;
      const models = mergeFetchedModels(provider.models, result.models);
      updateProvider(providerId, { models });
      fetchMessage.value = {
        ...fetchMessage.value,
        [providerId]:
          before === 0
            ? `${result.models.length} models found and added.`
            : `${result.models.length} models found, ${models.length - before} new (new ones start turned off).`,
      };
    } catch (error) {
      fetchMessage.value = {
        ...fetchMessage.value,
        [providerId]: error instanceof Error ? error.message : String(error),
      };
    } finally {
      fetchingProviderId.value = null;
    }
  };

  const updateModel = (
    providerId: string,
    modelId: string,
    update: (model: AiModelConfig) => AiModelConfig
  ) => {
    const provider = findProvider(providerId);
    if (!provider) return;
    updateProvider(providerId, {
      models: provider.models.map(model =>
        model.id === modelId ? update(model) : model
      ),
    });
  };

  const addModel = (providerId: string, modelId: string) => {
    const provider = findProvider(providerId);
    const id = modelId.trim();
    if (!provider || !id || provider.models.some(model => model.id === id)) {
      return false;
    }
    updateProvider(providerId, {
      models: [...provider.models, createModelConfig(id)],
    });
    return true;
  };

  const removeModel = (providerId: string, modelId: string) => {
    const provider = findProvider(providerId);
    if (!provider) return;
    updateProvider(providerId, {
      models: provider.models.filter(model => model.id !== modelId),
    });
  };

  const toggleModel = (providerId: string, modelId: string, enabled: boolean) =>
    updateModel(providerId, modelId, model => ({ ...model, enabled }));

  const editModelMetadata = (
    providerId: string,
    modelId: string,
    patch: Partial<AiModelMetadata> & { label?: string }
  ) =>
    updateModel(providerId, modelId, model => {
      let next: AiModelConfig = { ...model, label: patch.label ?? model.label };
      for (const [field, value] of Object.entries(patch)) {
        if (field === 'label') continue;
        next = setModelMetadata(
          next,
          field as AiModelMetadataField,
          value as never
        );
      }
      return next;
    });

  const testModel = async (providerId: string, modelId: string) => {
    const provider = findProvider(providerId);
    if (!provider) return;

    const key = `${providerId}:${modelId}`;
    testingModels.value = new Set([...testingModels.value, key]);
    try {
      const result = await agentAiService.testProviderModel(
        await toRequestConfig(provider),
        modelId
      );
      updateModel(providerId, modelId, model => ({
        ...model,
        testStatus: result.ok ? AiModelTestStatus.Ok : AiModelTestStatus.Failed,
        testMessage: result.ok
          ? `OK in ${result.latencyMs} ms`
          : result.message,
      }));
    } catch (error) {
      updateModel(providerId, modelId, model => ({
        ...model,
        testStatus: AiModelTestStatus.Failed,
        testMessage: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      const next = new Set(testingModels.value);
      next.delete(key);
      testingModels.value = next;
    }
  };

  const isTesting = (providerId: string, modelId: string) =>
    testingModels.value.has(`${providerId}:${modelId}`);

  return {
    providers,
    fetchingProviderId,
    fetchMessage,
    addProvider,
    removeProvider,
    moveProvider,
    updateProvider,
    setApiKey,
    fetchModels,
    addModel,
    removeModel,
    toggleModel,
    editModelMetadata,
    testModel,
    isTesting,
  };
}
