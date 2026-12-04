import { defineComponent, h, nextTick, reactive } from 'vue';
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

const mountSection = (
  initSql = '',
  dbType: DatabaseClientType = DatabaseClientType.POSTGRES
) => {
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
              dbType,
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
    expect(wrapper.text()).toContain('Runs as one block on every new session');
    expect(wrapper.text()).not.toContain('BEGIN … END;');
  });

  it('shows an example for the connection database', () => {
    expect(mountSection().wrapper.text()).toContain(
      "For example, set the tenant for Row-Level Security: SET app.tenant_id = 'my-tenant-id';"
    );
    expect(mountSection('', DatabaseClientType.MYSQL).wrapper.text()).toContain(
      "SET @tenant_id = 'my-tenant-id';"
    );
  });

  it('tells Oracle users to wrap several statements in a block', () => {
    const { wrapper } = mountSection('', DatabaseClientType.ORACLE);

    expect(wrapper.text()).toContain('BEGIN … END;');
  });

  it('writes edited sql back to formData', async () => {
    const { wrapper, formData } = mountSection();
    // The editor is created once the component knows its dialog.
    await nextTick();

    await wrapper.get('[data-testid="init-sql-editor"]').setValue('SET a = 1');

    expect(formData.initSql).toBe('SET a = 1');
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
