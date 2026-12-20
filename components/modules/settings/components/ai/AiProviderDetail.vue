<script setup lang="ts">
import {
  AI_API_TYPE_OPTIONS,
  getAiProviderTemplate,
} from '~/core/constants/ai-provider-templates';
import {
  isEncryptedApiKey,
  maskApiKey,
  resolveContextWindow,
} from '~/core/helpers/ai-provider';
import { isElectron } from '~/core/helpers/environment';
import {
  AiModelTestStatus,
  type AiApiType,
  type AiModelConfig,
  type AiModelMetadata,
  type AiProviderConfig,
} from '~/core/types/ai.types';
import AiHeadersEditor from './AiHeadersEditor.vue';
import AiModelMetadataDialog from './AiModelMetadataDialog.vue';

const props = defineProps<{
  provider: AiProviderConfig;
  isFetching: boolean;
  fetchMessage?: string;
  isTesting: (modelId: string) => boolean;
}>();

const emit = defineEmits<{
  update: [patch: Partial<AiProviderConfig>];
  'set-key': [value: string];
  remove: [];
  'fetch-models': [];
  'add-model': [modelId: string];
  'remove-model': [modelId: string];
  'toggle-model': [modelId: string, enabled: boolean];
  'test-model': [modelId: string];
  'edit-model': [
    modelId: string,
    patch: Partial<AiModelMetadata> & { label?: string },
  ];
}>();

const keyDraft = ref('');
const isEditingKey = ref(false);
const showKey = ref(false);
const newModelId = ref('');
const modelFilter = ref('');
const editingModel = ref<AiModelConfig | null>(null);
const showAdvanced = ref(false);

const template = computed(() =>
  getAiProviderTemplate(props.provider.templateId)
);
const isDesktop = computed(() => isElectron());

const filteredModels = computed(() => {
  const query = modelFilter.value.trim().toLowerCase();
  return query
    ? props.provider.models.filter(model =>
        `${model.id} ${model.label ?? ''}`.toLowerCase().includes(query)
      )
    : props.provider.models;
});

const enabledCount = computed(
  () => props.provider.models.filter(model => model.enabled).length
);

const saveKey = () => {
  emit('set-key', keyDraft.value);
  keyDraft.value = '';
  isEditingKey.value = false;
  showKey.value = false;
};

const addModel = () => {
  if (!newModelId.value.trim()) return;
  emit('add-model', newModelId.value.trim());
  newModelId.value = '';
};

const formatTokens = (value: number) =>
  value >= 1_000_000
    ? `${Math.round(value / 100_000) / 10}M`
    : `${Math.round(value / 1000)}K`;

const statusDot = (model: AiModelConfig) =>
  model.testStatus === AiModelTestStatus.Ok
    ? 'bg-emerald-500'
    : model.testStatus === AiModelTestStatus.Failed
      ? 'bg-destructive'
      : 'bg-muted-foreground/30';
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2">
        <Icon :name="template.icon" class="size-5! shrink-0" />
        <Input
          :model-value="provider.label"
          class="h-8 max-w-56 text-sm"
          @update:model-value="emit('update', { label: String($event) })"
        />
      </div>
      <div class="flex items-center gap-2">
        <Switch
          :model-value="provider.enabled"
          class="cursor-pointer"
          @update:model-value="emit('update', { enabled: $event })"
        />
        <Button
          size="iconSm"
          variant="ghost"
          title="Remove provider"
          @click="emit('remove')"
        >
          <Icon name="hugeicons:delete-02" class="size-4!" />
        </Button>
      </div>
    </div>

    <div class="flex flex-col gap-3">
      <div class="flex items-center justify-between gap-4">
        <div class="flex flex-col gap-0.5">
          <p class="text-sm">API type</p>
          <p class="text-xs text-muted-foreground">
            How OrcaQ talks to this endpoint
          </p>
        </div>
        <Select
          :model-value="provider.apiType"
          @update:model-value="emit('update', { apiType: $event as AiApiType })"
        >
          <SelectTrigger size="sm" class="h-7! w-56 cursor-pointer text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="option in AI_API_TYPE_OPTIONS"
              :key="option.value"
              :value="option.value"
              class="cursor-pointer text-xs"
            >
              {{ option.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="flex flex-col gap-1">
        <p class="text-sm">Base URL</p>
        <Input
          :model-value="provider.baseUrl"
          placeholder="https://api.example.com/v1"
          class="h-8 font-mono text-xs"
          @change="
            emit('update', {
              baseUrl: ($event.target as HTMLInputElement).value.trim(),
            })
          "
        />
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between">
          <p class="text-sm">API key</p>
          <a
            v-if="provider.keyManagementUrl"
            :href="provider.keyManagementUrl"
            target="_blank"
            rel="noopener"
            class="text-xs text-primary hover:underline"
          >
            Get API key →
          </a>
        </div>
        <div
          v-if="!isEditingKey"
          class="flex items-center gap-2 rounded-md border px-3 py-1.5"
        >
          <Icon
            name="hugeicons:key-01"
            class="size-3.5! text-muted-foreground"
          />
          <code class="flex-1 truncate text-xs">
            {{
              provider.apiKey
                ? maskApiKey(provider.apiKey)
                : 'No key (fine for local servers)'
            }}
          </code>
          <Button size="xs" variant="ghost" @click="isEditingKey = true">
            {{ provider.apiKey ? 'Replace' : 'Add key' }}
          </Button>
        </div>
        <div v-else class="flex items-center gap-2">
          <div class="relative flex-1">
            <Input
              v-model="keyDraft"
              :type="showKey ? 'text' : 'password'"
              placeholder="Paste the key"
              class="h-8 pr-8 font-mono text-xs"
              autocomplete="off"
              @keydown.enter.prevent="saveKey"
            />
            <Button
              size="sm"
              variant="ghost"
              class="absolute right-0 top-0 w-8 p-0"
              @click="showKey = !showKey"
            >
              <Icon
                :name="showKey ? 'hugeicons:view-off' : 'hugeicons:eye'"
                class="size-4!"
              />
            </Button>
          </div>
          <Button size="sm" variant="outline" @click="isEditingKey = false"
            >Cancel</Button
          >
          <Button size="sm" @click="saveKey">Save</Button>
        </div>
        <p class="text-xs text-muted-foreground">
          <template v-if="isDesktop">
            Stored encrypted with your system keychain.
          </template>
          <template v-else>
            Stored in this browser profile without encryption. Use the desktop
            app to keep keys in the system keychain.
          </template>
          <span
            v-if="
              provider.apiKey &&
              !isEncryptedApiKey(provider.apiKey) &&
              isDesktop
            "
          >
            Re-save the key to encrypt it.
          </span>
        </p>
      </div>

      <button
        type="button"
        class="flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
        @click="showAdvanced = !showAdvanced"
      >
        <Icon
          name="hugeicons:arrow-right-01"
          class="size-3.5! transition-transform"
          :class="showAdvanced ? 'rotate-90' : ''"
        />
        Custom headers
        <span v-if="Object.keys(provider.headers).length">
          ({{ Object.keys(provider.headers).length }})
        </span>
      </button>
      <AiHeadersEditor
        v-if="showAdvanced"
        :headers="provider.headers"
        @update:headers="emit('update', { headers: $event })"
      />
    </div>

    <hr class="border-border" />

    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-4">
        <div class="flex flex-col gap-0.5">
          <p class="text-sm">Models</p>
          <p class="text-xs text-muted-foreground">
            {{ enabledCount }} of {{ provider.models.length }} shown in the chat
            picker. Test sends one short request.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          :disabled="isFetching || !provider.baseUrl"
          @click="emit('fetch-models')"
        >
          <Icon
            :name="
              isFetching ? 'hugeicons:loading-03' : 'hugeicons:download-04'
            "
            class="size-4!"
            :class="isFetching ? 'animate-spin' : ''"
          />
          Fetch models
        </Button>
      </div>
      <p v-if="fetchMessage" class="text-xs text-muted-foreground">
        {{ fetchMessage }}
      </p>

      <div class="flex items-center gap-2">
        <Input
          v-model="newModelId"
          placeholder="Add a model id, e.g. gpt-6.1-sol"
          class="h-8 flex-1 font-mono text-xs"
          @keydown.enter.prevent="addModel"
        />
        <Button
          size="sm"
          variant="outline"
          :disabled="!newModelId.trim()"
          @click="addModel"
        >
          <Icon name="hugeicons:add-01" class="size-4!" /> Add
        </Button>
      </div>

      <Input
        v-if="provider.models.length > 8"
        v-model="modelFilter"
        placeholder="Filter models"
        class="h-7 text-xs"
      />

      <p v-if="!provider.models.length" class="text-xs text-muted-foreground">
        No models yet. Fetch them from the provider or add an id.
      </p>

      <div
        v-if="filteredModels.length"
        class="flex max-h-80 flex-col overflow-y-auto rounded-md border"
      >
        <div
          v-for="model in filteredModels"
          :key="model.id"
          class="flex items-center gap-2 border-b px-3 py-1.5 last:border-b-0"
        >
          <Switch
            :model-value="model.enabled"
            class="cursor-pointer scale-90"
            @update:model-value="emit('toggle-model', model.id, $event)"
          />
          <span
            class="size-1.5 shrink-0 rounded-full"
            :class="statusDot(model)"
          />
          <div class="flex min-w-0 flex-1 flex-col">
            <span class="truncate font-mono text-xs">{{
              model.label || model.id
            }}</span>
            <span
              class="truncate text-[11px]"
              :class="
                model.testStatus === AiModelTestStatus.Failed
                  ? 'text-destructive'
                  : 'text-muted-foreground'
              "
            >
              <template v-if="model.testMessage">{{
                model.testMessage
              }}</template>
              <template v-else>
                {{ formatTokens(resolveContextWindow(model)) }} context
                <template v-if="model.supportsToolCall === false">
                  · no tools</template
                >
                <template v-if="model.supportsReasoning"> · reasoning</template>
              </template>
            </span>
          </div>
          <Button
            size="xs"
            variant="ghost"
            :disabled="isTesting(model.id)"
            @click="emit('test-model', model.id)"
          >
            <Icon
              v-if="isTesting(model.id)"
              name="hugeicons:loading-03"
              class="size-3.5! animate-spin"
            />
            Test
          </Button>
          <Button
            size="iconSm"
            variant="ghost"
            title="Model settings"
            @click="editingModel = model"
          >
            <Icon name="hugeicons:settings-02" class="size-3.5!" />
          </Button>
          <Button
            size="iconSm"
            variant="ghost"
            title="Remove model"
            @click="emit('remove-model', model.id)"
          >
            <Icon name="hugeicons:delete-02" class="size-3.5!" />
          </Button>
        </div>
      </div>
    </div>

    <AiModelMetadataDialog
      :model="editingModel"
      @close="editingModel = null"
      @save="
        patch => {
          if (editingModel) emit('edit-model', editingModel.id, patch);
          editingModel = null;
        }
      "
    />
  </div>
</template>
