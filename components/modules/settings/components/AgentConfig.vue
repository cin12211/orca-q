<script setup lang="ts">
import { DEFAULT_CHAT_UI_CONFIG } from '~/components/modules/settings/constants';
import { ThinkingStyle } from '~/components/modules/settings/types';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  CHAT_CODE_FONT_SIZES,
  CHAT_FONT_SIZES,
  THINKING_STYLE_OPTIONS,
} from '../constants';

const appConfigStore = useAppConfigStore();
</script>

<template>
  <div class="h-full flex flex-col overflow-y-auto gap-4">
    <div>
      <div class="flex items-center justify-between mb-2">
        <h4
          class="text-sm font-medium leading-7 text-primary flex items-center gap-1"
        >
          <Icon name="hugeicons:chatting-01" class="size-5!" /> Chat UI
        </h4>
        <Button
          size="xxs"
          variant="link"
          @click="appConfigStore.resetChatUiConfigs"
          class="cursor-pointer"
        >
          <Icon name="hugeicons:reload" class="size-3.5! mr-1" />
          Reset to Defaults
        </Button>
      </div>

      <div class="flex flex-col space-y-4">
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Font size</p>
            <p class="text-xs text-muted-foreground">
              Adjust the base size used for the chat UI
            </p>
          </div>
          <Select
            size="xxs"
            :modelValue="appConfigStore.chatUiConfigs.fontSize"
            @update:modelValue="
              appConfigStore.chatUiConfigs.fontSize = $event as number
            "
          >
            <SelectTrigger class="cursor-pointer">
              <SelectValue placeholder="Select font size" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  class="cursor-pointer"
                  v-for="value in CHAT_FONT_SIZES"
                  :value="value"
                >
                  {{ value }} px
                  {{
                    value === DEFAULT_CHAT_UI_CONFIG.fontSize ? '(default)' : ''
                  }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Code font size</p>
            <p class="text-xs text-muted-foreground">
              Adjust the base size used for code across chats and diffs
            </p>
          </div>
          <Select
            size="xxs"
            :modelValue="appConfigStore.chatUiConfigs.codeFontSize"
            @update:modelValue="
              appConfigStore.chatUiConfigs.codeFontSize = $event as number
            "
          >
            <SelectTrigger class="cursor-pointer">
              <SelectValue placeholder="Select code size" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  class="cursor-pointer"
                  v-for="value in CHAT_CODE_FONT_SIZES"
                  :value="value"
                >
                  {{ value }} px
                  {{
                    value === DEFAULT_CHAT_UI_CONFIG.codeFontSize
                      ? '(default)'
                      : ''
                  }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Thinking style</p>
            <p class="text-xs text-muted-foreground">
              Choose the animation style used in the chat thinking indicator
            </p>
          </div>
          <Select
            size="xxs"
            :modelValue="appConfigStore.chatUiConfigs.thinkingStyle"
            @update:modelValue="
              appConfigStore.chatUiConfigs.thinkingStyle =
                $event as ThinkingStyle
            "
          >
            <SelectTrigger class="cursor-pointer">
              <SelectValue placeholder="Select style" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  class="cursor-pointer"
                  v-for="option in THINKING_STYLE_OPTIONS"
                  :value="option.value"
                >
                  {{ option.label }}
                  {{
                    option.value === DEFAULT_CHAT_UI_CONFIG.thinkingStyle
                      ? '(default)'
                      : ''
                  }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  </div>
</template>
