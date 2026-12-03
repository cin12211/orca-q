<script setup lang="ts">
import { computed } from 'vue';
import { Icon } from '#components';
import { sql } from '@codemirror/lang-sql';
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import BaseCodeEditor from '~/components/base/code-editor/BaseCodeEditor.vue';
import { resolveHighlightDialect } from '~/components/base/code-editor/states';
import { splitSqlStatements } from '~/components/base/code-editor/utils';
import type { DatabaseClientType } from '~/core/constants/database-client-type';
import { EInitializationErrorMode } from '../types';

const props = defineProps<{
  dbType?: DatabaseClientType | null;
  formData: {
    initSql: string;
    initOnError: EInitializationErrorMode;
  };
}>();

const editorExtensions = computed(() => [
  sql({ dialect: resolveHighlightDialect(props.dbType ?? undefined) }),
]);

const statementCount = computed(
  () =>
    splitSqlStatements(props.formData.initSql, props.dbType ?? undefined).length
);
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
      <p class="text-xs text-muted-foreground">
        Runs on every new session before OrcaQ loads metadata or runs queries.
      </p>

      <div
        class="h-32 overflow-hidden rounded-md border"
        data-testid="init-sql-editor-wrapper"
      >
        <BaseCodeEditor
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

      <p
        class="text-xs text-muted-foreground"
        data-testid="init-sql-statement-count"
      >
        {{ statementCount }} statement(s)
      </p>
    </AccordionContent>
  </AccordionItem>
</template>
