<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { QuizQuestion } from '../../types';
// Exception to the module rule: the answer format is a pure helper shared
// with the chat layout, which reads it back to mark the card answered.
import { formatQuizAnswers, parseQuizAnswers } from '../../utils/quizAnswers';
import AgentBlockFrame from '../tool-message/AgentBlockFrame.vue';

const props = defineProps<{
  toolCallId: string;
  context: string;
  questions: QuizQuestion[];
  /** The reply already sent from this card, e.g. after a reload. */
  answers?: string;
}>();

const emit = defineEmits<{
  submit: [text: string];
}>();

type QuizAnswer = string | string[];

const uid = useId();

const answers = ref<Record<string, QuizAnswer>>({});
const currentIndex = ref(0);
const sentText = ref<string | null>(null);

const currentQuestion = computed(() => props.questions[currentIndex.value]);
const isLast = computed(
  () => currentIndex.value === props.questions.length - 1
);

/** Sent here or found in the next message: the card is done either way. */
const replyText = computed(() => props.answers ?? sentText.value);
const answeredLines = computed(() =>
  replyText.value ? parseQuizAnswers(replyText.value) : []
);

const isAnswered = (question: QuizQuestion) => {
  const answer = answers.value[question.id];
  return Array.isArray(answer) ? answer.length > 0 : !!answer?.trim();
};

const canSubmit = computed(() =>
  props.questions.every(question => !question.required || isAnswered(question))
);
const canGoOn = computed(() =>
  currentQuestion.value
    ? !currentQuestion.value.required || isAnswered(currentQuestion.value)
    : false
);

/** Text typed for a question with choices replaces the choice. */
const otherText = computed({
  get: () => {
    const question = currentQuestion.value;
    if (!question) return '';
    const answer = answers.value[question.id];
    if (typeof answer !== 'string') return '';
    return question.suggestions?.includes(answer) ? '' : answer;
  },
  set: value => {
    const question = currentQuestion.value;
    if (!question) return;
    answers.value = {
      ...answers.value,
      [question.id]: question.type === 'multiple' && !value ? [] : value,
    };
  },
});

const singleValue = computed({
  get: () => {
    const question = currentQuestion.value;
    const answer = question ? answers.value[question.id] : undefined;
    return typeof answer === 'string' ? answer : '';
  },
  set: value => {
    const question = currentQuestion.value;
    if (question) answers.value = { ...answers.value, [question.id]: value };
  },
});

const isChecked = (choice: string) => {
  const question = currentQuestion.value;
  const answer = question ? answers.value[question.id] : undefined;
  return Array.isArray(answer) && answer.includes(choice);
};

const toggleChoice = (choice: string, checked: boolean | 'indeterminate') => {
  const question = currentQuestion.value;
  if (!question) return;
  const current = answers.value[question.id];
  const list = Array.isArray(current) ? current : [];
  answers.value = {
    ...answers.value,
    [question.id]:
      checked === true
        ? [...list.filter(item => item !== choice), choice]
        : list.filter(item => item !== choice),
  };
};

/** Ids unique per card and question, so labels never point elsewhere. */
const optionId = (index: number) =>
  `${uid}-${currentQuestion.value?.id ?? 'q'}-${index}`;

const submit = () => {
  if (!canSubmit.value || replyText.value) return;
  const text = formatQuizAnswers(props.questions, answers.value);
  sentText.value = text;
  emit('submit', text);
};

const next = () => {
  if (isLast.value) submit();
  else currentIndex.value += 1;
};

const back = () => {
  if (currentIndex.value > 0) currentIndex.value -= 1;
};
</script>

<template>
  <!-- Answered: one line; the answers show in the reply below. -->
  <div
    v-if="replyText"
    class="flex h-9 items-center gap-2 rounded-xl border bg-muted/30 px-3 text-sm"
  >
    <Icon
      name="hugeicons:checkmark-circle-02"
      class="size-3.5! shrink-0 text-muted-foreground"
    />
    <span class="min-w-0 truncate">{{ context || 'Questions' }}</span>
    <span class="ml-auto shrink-0 text-xs text-muted-foreground">
      {{
        answeredLines.length
          ? `Answered ${answeredLines.length} of ${questions.length}`
          : 'Skipped'
      }}
    </span>
  </div>

  <AgentBlockFrame
    v-else-if="questions.length > 0 && currentQuestion"
    icon="hugeicons:help-circle"
    :title="context || 'A few questions'"
    :meta="
      questions.length > 1
        ? `${currentIndex + 1} / ${questions.length}`
        : undefined
    "
  >
    <div :key="currentQuestion.id" class="flex flex-col gap-3">
      <p class="text-sm">
        {{ currentQuestion.question }}
        <span
          v-if="currentQuestion.required"
          class="text-destructive"
          aria-label="required"
          >*</span
        >
      </p>

      <div
        v-if="
          currentQuestion.type === 'multiple' &&
          currentQuestion.suggestions?.length
        "
        class="flex flex-col gap-2.5"
      >
        <div
          v-for="(choice, index) in currentQuestion.suggestions"
          :key="choice"
          class="flex items-center gap-2"
        >
          <Checkbox
            :id="optionId(index)"
            :model-value="isChecked(choice)"
            @update:model-value="value => toggleChoice(choice, value)"
          />
          <Label :for="optionId(index)" class="cursor-pointer font-normal">
            {{ choice }}
          </Label>
        </div>
      </div>

      <RadioGroup
        v-else-if="currentQuestion.suggestions?.length"
        v-model="singleValue"
        class="flex flex-col gap-2.5"
      >
        <div
          v-for="(choice, index) in currentQuestion.suggestions"
          :key="choice"
          class="flex items-center gap-2"
        >
          <RadioGroupItem :id="optionId(index)" :value="choice" />
          <Label :for="optionId(index)" class="cursor-pointer font-normal">
            {{ choice }}
          </Label>
        </div>
      </RadioGroup>

      <Input
        v-if="
          currentQuestion.type !== 'multiple' ||
          !currentQuestion.suggestions?.length
        "
        v-model="otherText"
        class="h-8 text-sm"
        :placeholder="
          currentQuestion.suggestions?.length
            ? 'Or type your own answer'
            : 'Type your answer'
        "
        @keydown.enter.prevent="canGoOn && next()"
      />

      <div class="flex items-center gap-1.5 pt-1">
        <Button v-if="currentIndex > 0" size="sm" variant="ghost" @click="back">
          <Icon name="hugeicons:arrow-left-01" class="size-3.5!" />
          Back
        </Button>
        <Button
          v-if="!currentQuestion.required"
          size="sm"
          variant="ghost"
          class="ml-auto text-muted-foreground"
          @click="next"
        >
          Skip
        </Button>
        <Button
          size="sm"
          :class="currentQuestion.required ? 'ml-auto' : ''"
          :disabled="isLast ? !canSubmit : !canGoOn"
          @click="next"
        >
          {{ isLast ? 'Send answers' : 'Next' }}
          <Icon
            :name="isLast ? 'hugeicons:sent' : 'hugeicons:arrow-right-01'"
            class="size-3.5!"
          />
        </Button>
      </div>
    </div>
  </AgentBlockFrame>
</template>
