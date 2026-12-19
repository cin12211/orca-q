import {
  AiReasoningEffort,
  type AiLocalToolModel,
} from '~/core/types/ai.types';

/** Codex effort names mapped to the levels the chat picker offers. */
const CODEX_EFFORTS: Record<string, AiReasoningEffort> = {
  minimal: AiReasoningEffort.Off,
  none: AiReasoningEffort.Off,
  low: AiReasoningEffort.Low,
  medium: AiReasoningEffort.Medium,
  high: AiReasoningEffort.High,
};

/**
 * Reads `codex debug models`: the catalog the signed-in account and the
 * configured provider can use. Hidden models (`visibility: hide`) are left
 * out, as Codex does in its own picker.
 */
export function parseCodexModelCatalog(stdout: string): AiLocalToolModel[] {
  let catalog: unknown;
  try {
    catalog = JSON.parse(stdout);
  } catch {
    return [];
  }

  const entries =
    catalog && typeof catalog === 'object' && 'models' in catalog
      ? (catalog as { models: unknown }).models
      : catalog;
  if (!Array.isArray(entries)) return [];

  return entries.flatMap(entry => {
    if (!entry || typeof entry !== 'object') return [];
    const model = entry as Record<string, unknown>;
    if (typeof model.slug !== 'string' || !model.slug) return [];
    if (model.visibility !== undefined && model.visibility !== 'list') {
      return [];
    }

    const levels = Array.isArray(model.supported_reasoning_levels)
      ? model.supported_reasoning_levels
      : null;
    const efforts = levels
      ? [
          ...new Set(
            levels
              .map(level =>
                level && typeof level === 'object'
                  ? CODEX_EFFORTS[
                      String((level as { effort?: unknown }).effort)
                    ]
                  : undefined
              )
              .filter((effort): effort is AiReasoningEffort => Boolean(effort))
          ),
        ]
      : undefined;

    return [
      {
        id: model.slug,
        label:
          typeof model.display_name === 'string' && model.display_name
            ? model.display_name
            : model.slug,
        ...(efforts ? { efforts } : {}),
      },
    ];
  });
}

/** Models an ACP agent reported for a session, and how to switch them. */
export interface AcpSessionModels {
  /** The model the session runs on now. */
  current?: string;
  models: AiLocalToolModel[];
  /**
   * `config`: `session/set_config_option` with `configId`.
   * `models`: the older `session/set_model`.
   */
  via: 'config' | 'models';
  configId?: string;
}

type Json = Record<string, unknown>;

const isJson = (value: unknown): value is Json =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Select options may come flat or in groups (`{ group, options }`). */
function flattenSelectOptions(options: unknown): AiLocalToolModel[] {
  if (!Array.isArray(options)) return [];
  return options.flatMap(option => {
    if (!isJson(option)) return [];
    if (Array.isArray(option.options)) {
      return flattenSelectOptions(option.options);
    }
    if (typeof option.value !== 'string' || !option.value) return [];
    return [
      {
        id: option.value,
        label:
          typeof option.name === 'string' && option.name
            ? option.name
            : option.value,
      },
    ];
  });
}

/**
 * Reads the model choices from an ACP `session/new` (or `session/load`)
 * result: the `model` config option, or the older `models` field.
 */
export function readAcpSessionModels(result: unknown): AcpSessionModels | null {
  if (!isJson(result)) return null;

  const config = Array.isArray(result.configOptions)
    ? result.configOptions.find(
        (option): option is Json =>
          isJson(option) &&
          option.type === 'select' &&
          (option.category === 'model' || option.id === 'model')
      )
    : undefined;
  if (config && typeof config.id === 'string') {
    const models = flattenSelectOptions(config.options);
    if (models.length) {
      return {
        current:
          typeof config.currentValue === 'string'
            ? config.currentValue
            : undefined,
        models,
        via: 'config',
        configId: config.id,
      };
    }
  }

  const legacy = isJson(result.models) ? result.models : null;
  if (legacy && Array.isArray(legacy.availableModels)) {
    const models = legacy.availableModels.flatMap(model =>
      isJson(model) && typeof model.modelId === 'string' && model.modelId
        ? [
            {
              id: model.modelId,
              label:
                typeof model.name === 'string' && model.name
                  ? model.name
                  : model.modelId,
            },
          ]
        : []
    );
    if (models.length) {
      return {
        current:
          typeof legacy.currentModelId === 'string'
            ? legacy.currentModelId
            : undefined,
        models,
        via: 'models',
      };
    }
  }

  return null;
}
