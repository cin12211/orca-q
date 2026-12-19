import { agentAiService } from '~/components/modules/agent/services';
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  AiLocalToolChatSupport,
  type AiLocalToolId,
} from '~/core/types/ai.types';

/** Scan for local AI tools (only on request) and turn them on for chat. */
export function useAiLocalTools() {
  const appConfigStore = useAppConfigStore();
  const agentStore = useAgentStore();

  const isScanning = ref(false);
  const scanError = ref<string | null>(null);

  const scan = computed(() => agentStore.localToolsScan.value);
  const enabledTools = computed(() => appConfigStore.aiLocalTools.enabledTools);

  const runScan = async () => {
    appConfigStore.aiLocalTools.scanConsent = true;
    isScanning.value = true;
    scanError.value = null;
    try {
      const result = await agentAiService.scanLocalTools();
      agentStore.localToolsScan.value = result;

      // First scan: turn on every signed-in tool OrcaQ can drive.
      if (!appConfigStore.aiLocalTools.enabledTools.length) {
        appConfigStore.aiLocalTools.enabledTools = result.tools
          .filter(
            tool =>
              tool.found &&
              tool.chatSupport === AiLocalToolChatSupport.Supported &&
              tool.auth !== 'signed-out'
          )
          .map(tool => tool.id);
        appConfigStore.syncAiSelection();
      }
    } catch (error) {
      scanError.value =
        error instanceof Error ? error.message : 'The scan failed.';
    } finally {
      isScanning.value = false;
    }
  };

  const setToolEnabled = (toolId: AiLocalToolId, enabled: boolean) => {
    const current = appConfigStore.aiLocalTools.enabledTools;
    appConfigStore.aiLocalTools.enabledTools = enabled
      ? [...new Set([...current, toolId])]
      : current.filter(id => id !== toolId);
    appConfigStore.syncAiSelection();
  };

  return { scan, enabledTools, isScanning, scanError, runScan, setToolEnabled };
}
