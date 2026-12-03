import { defineComponent, h, reactive } from 'vue';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ConnectionInitializationSql from '~/components/modules/connection/components/ConnectionInitializationSql.vue';
import { EInitializationErrorMode } from '~/components/modules/connection/types';
import { Accordion } from '~/components/ui/accordion';
import { DatabaseClientType } from '~/core/constants/database-client-type';

const IconStub = defineComponent({
  name: 'Icon',
  props: { name: { type: String, default: '' } },
  template: '<i :data-icon="name" />',
});

const EditorStub = defineComponent({
  name: 'BaseCodeEditor',
  props: { modelValue: { type: String, default: '' } },
  emits: ['update:modelValue'],
  template:
    '<textarea data-testid="init-sql-editor" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
});

const mountSection = (initSql = '') => {
  const formData = reactive({
    initSql,
    initOnError: EInitializationErrorMode.Stop,
  });
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          Accordion,
          { type: 'single', collapsible: true, defaultValue: 'init-sql' },
          () =>
            h(ConnectionInitializationSql, {
              formData,
              dbType: DatabaseClientType.POSTGRES,
            })
        ),
    }),
    {
      global: { stubs: { Icon: IconStub, BaseCodeEditor: EditorStub } },
      attachTo: document.body,
    }
  );

  return { wrapper, formData };
};

describe('ConnectionInitializationSql', () => {
  it('shows the title and help text', () => {
    const { wrapper } = mountSection();

    expect(wrapper.text()).toContain('Initialization SQL');
    expect(wrapper.text()).toContain(
      'Runs on every new session before OrcaQ loads metadata or runs queries.'
    );
  });

  it('shows statement count', () => {
    const { wrapper } = mountSection('SET a = 1; SET b = 2;');

    expect(wrapper.text()).toContain('2 statement(s)');
  });

  it('writes edited sql back to formData', async () => {
    const { wrapper, formData } = mountSection();

    await wrapper.get('[data-testid="init-sql-editor"]').setValue('SET a = 1');

    expect(formData.initSql).toBe('SET a = 1');
    expect(wrapper.text()).toContain('1 statement(s)');
  });

  it('switches the error mode', async () => {
    const { wrapper, formData } = mountSection();

    expect(wrapper.text()).toContain('Stop and fail the connection');
    await wrapper
      .get('[data-testid="init-sql-on-error-ignore"]')
      .trigger('click');

    expect(formData.initOnError).toBe(EInitializationErrorMode.Ignore);
  });
});
