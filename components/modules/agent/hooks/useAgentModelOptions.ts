import { getAiLocalToolMeta } from '~/core/constants/ai-local-tools';
import { getAiProviderTemplate } from '~/core/constants/ai-provider-templates';
import { listSelectableApiModels } from '~/core/helpers/ai-provider';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import { AiAgentKind } from '~/core/types/ai.types';
import type { AgentModelOption } from '../types';

/** API models with a key, then the local CLI agents the user turned on. */
export function useAgentModelOptions() {
  const appConfigStore = useAppConfigStore();

  const options = computed<AgentModelOption[]>(() => {
    const api = listSelectableApiModels(appConfigStore.aiProviders).map(
      ({ provider, model }) => ({
        key: `api:${provider.id}:${model.id}`,
        kind: AiAgentKind.Api,
        providerId: provider.id,
        modelId: model.id,
        label: model.label || model.id,
        groupId: `api:${provider.id}`,
        groupLabel: provider.label,
        icon: getAiProviderTemplate(provider.templateId).icon,
        testStatus: model.testStatus,
      })
    );

    const cli = appConfigStore.aiLocalTools.enabledTools.flatMap(toolId => {
      const meta = getAiLocalToolMeta(toolId);
      if (!meta) return [];
      return meta.models.map(model => ({
        key: `cli:${toolId}:${model.id}`,
        kind: AiAgentKind.Cli,
        providerId: toolId,
        modelId: model.id,
        label:
          model.id === 'default'
            ? meta.label
            : `${meta.label} · ${model.label}`,
        groupId: `cli:${toolId}`,
        groupLabel: `${meta.label} (on this machine)`,
        icon: meta.icon,
      }));
    });

    return [...api, ...cli];
  });

  const hasAnyModel = computed(() => options.value.length > 0);

  return { options, hasAnyModel };
}
