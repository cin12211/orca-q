import { getAiLocalToolMeta } from '~/core/constants/ai-local-tools';
import { getAiProviderTemplate } from '~/core/constants/ai-provider-templates';
import { listSelectableApiModels } from '~/core/helpers/ai-provider';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  AiAgentKind,
  type AiReasoningEffort,
  type AiSelection,
} from '~/core/types/ai.types';
import type { AgentModelOption } from '../types';
import { shortModelName } from '../utils/chatDisplay';
import { resolveAgentEffort } from '../utils/resolveAgentEffort';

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
        rowLabel: model.label || model.id,
        shortLabel: model.label || model.id,
        groupId: `api:${provider.id}`,
        groupLabel: provider.label,
        icon: getAiProviderTemplate(provider.templateId).icon,
        testStatus: model.testStatus,
      })
    );

    const cli = appConfigStore.aiLocalTools.enabledTools.flatMap(toolId => {
      const meta = getAiLocalToolMeta(toolId);
      if (!meta) return [];
      const { discoveredModels, resolvedModels } = appConfigStore.aiLocalTools;
      const models = discoveredModels[toolId] ?? meta.models;
      return models.map(model => {
        const resolved =
          resolvedModels[`${toolId}:${model.id}`] ?? model.resolvesTo;
        return {
          key: `cli:${toolId}:${model.id}`,
          kind: AiAgentKind.Cli,
          providerId: toolId,
          modelId: model.id,
          label:
            model.id === 'default'
              ? meta.label
              : `${meta.label} · ${model.label}`,
          rowLabel: model.id === 'default' ? 'Default' : model.label,
          groupId: `cli:${toolId}`,
          groupLabel: `${meta.label} (on this machine)`,
          icon: meta.icon,
          // Only worth showing when it names more than the picked id.
          detail: resolved && resolved !== model.id ? resolved : undefined,
          shortLabel: resolved
            ? shortModelName(resolved)
            : model.id === 'default'
              ? meta.label
              : model.label,
          efforts: model.efforts,
        };
      });
    });

    return [...api, ...cli];
  });

  const hasAnyModel = computed(() => options.value.length > 0);

  /** The picker row for a selection (`''` model means the CLI default). */
  const findOption = (selection: AiSelection | null | undefined) =>
    selection
      ? options.value.find(
          option =>
            option.kind === selection.kind &&
            option.providerId === selection.providerId &&
            option.modelId ===
              (selection.kind === AiAgentKind.Cli
                ? selection.modelId || 'default'
                : selection.modelId)
        )
      : undefined;

  /** The user's effort, or Auto when the selected model does not take it. */
  const resolveEffort = (
    effort: AiReasoningEffort,
    selection: AiSelection | null | undefined
  ) => resolveAgentEffort(effort, findOption(selection)?.efforts);

  return { options, hasAnyModel, findOption, resolveEffort };
}
