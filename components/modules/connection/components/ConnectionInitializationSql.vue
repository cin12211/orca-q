<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, ref } from 'vue';
import { Icon } from '#components';
import { EditorView, placeholder, tooltips } from '@codemirror/view';
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import BaseCodeEditor from '~/components/base/code-editor/BaseCodeEditor.vue';
import { sqlEditorExtensions } from '~/components/base/code-editor/extensions';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import {
  INITIALIZATION_SQL_EXAMPLES,
  INITIALIZATION_SQL_PLACEHOLDER,
} from '../constants';
import { EInitializationErrorMode } from '../types';

const props = defineProps<{
  dbType?: DatabaseClientType | null;
  formData: {
    initSql: string;
    initOnError: EInitializationErrorMode;
  };
}>();

const instance = getCurrentInstance();

// The editor box clips CodeMirror's suggestion popup, and the dialog's
// centering `translate` breaks fixed tooltips. Mount tooltips in the dialog
// itself (so they stay clickable) once it is known, then create the editor.
const tooltipParent = ref<HTMLElement>();
const isEditorReady = ref(false);

const editorExtensions = computed(() => [
  ...sqlEditorExtensions({ dbType: props.dbType }),
  placeholder(INITIALIZATION_SQL_PLACEHOLDER),
  // A short form field: no line numbers or fold markers.
  EditorView.theme({ '.cm-gutters': { display: 'none' } }),
  ...(tooltipParent.value ? [tooltips({ parent: tooltipParent.value })] : []),
]);

const example = computed(() =>
  props.dbType ? INITIALIZATION_SQL_EXAMPLES[props.dbType] : undefined
);

const isOracle = computed(() => props.dbType === DatabaseClientType.ORACLE);

onMounted(() => {
  const root = instance?.proxy?.$el as Element | undefined;
  tooltipParent.value =
    root?.closest?.<HTMLElement>('[role="dialog"]') ?? undefined;
  isEditorReady.value = true;
});
</script>

<template>
  <AccordionItem value="init-sql">
    <AccordionTrigger class="hover:no-underline">
      <div class="flex items-center gap-2">
        <Icon name="hugeicons:source-code" class="size-4 text-primary" />
        <span>Initialization SQL</span>
      </div>
    </AccordionTrigger>
    <AccordionContent class="space-y-3 pt-2 px-1">
      <div class="space-y-1 text-xs text-muted-foreground">
        <p>
          Runs as one block on every new session, before OrcaQ loads metadata or
          runs queries.
        </p>
        <p v-if="example" data-testid="init-sql-example">
          For example, {{ example.description }}:
          <code
            class="mt-1 block w-fit max-w-full rounded bg-muted px-1.5 py-0.5 font-mono whitespace-pre-wrap"
            >{{ example.sql }}</code
          >
        </p>
        <p v-if="isOracle">
          Oracle runs one statement per call: wrap several statements in a
          <code>BEGIN … END;</code> block (use
          <code>EXECUTE IMMEDIATE</code> for <code>ALTER SESSION</code>).
        </p>
      </div>

      <div
        class="h-48 overflow-hidden rounded-md border"
        data-testid="init-sql-editor-wrapper"
      >
        <BaseCodeEditor
          v-if="isEditorReady"
          v-model="formData.initSql"
          :extensions="editorExtensions"
        />
      </div>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span class="text-muted-foreground">On error:</span>
        <RadioGroup v-model="formData.initOnError" class="flex flex-wrap gap-4">
          <div class="flex items-center gap-2">
            <RadioGroupItem
              id="init-sql-on-error-stop"
              data-testid="init-sql-on-error-stop"
              :value="EInitializationErrorMode.Stop"
            />
            <Label for="init-sql-on-error-stop" class="font-normal">
              Stop and fail the connection
            </Label>
          </div>
          <div class="flex items-center gap-2">
            <RadioGroupItem
              id="init-sql-on-error-ignore"
              data-testid="init-sql-on-error-ignore"
              :value="EInitializationErrorMode.Ignore"
            />
            <Label for="init-sql-on-error-ignore" class="font-normal">
              Ignore and continue
            </Label>
          </div>
        </RadioGroup>
      </div>
    </AccordionContent>
  </AccordionItem>
</template>
