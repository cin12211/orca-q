import { mountSuspended } from '@nuxt/test-utils/runtime';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AgentCliApprovalCard,
  AgentEmptyState,
  AgentToolPart,
} from '~/components/modules/agent/components/chat';
import { useAgentModelOptions } from '~/components/modules/agent/hooks/useAgentModelOptions';
import { createProviderFromTemplate } from '~/core/helpers/ai-provider';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  AiAgentKind,
  AiLocalToolId,
  AiProviderTemplateId,
} from '~/core/types/ai.types';

describe('useAgentModelOptions', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('lists API models with a key, then enabled CLI agents', () => {
    const store = useAppConfigStore();
    store.aiProviders = [
      createProviderFromTemplate(AiProviderTemplateId.DeepSeek, {
        id: 'ds',
        apiKey: 'k',
      }),
      createProviderFromTemplate(AiProviderTemplateId.OpenAI, { id: 'nokey' }),
    ];
    store.aiLocalTools.enabledTools = [AiLocalToolId.Codex];

    const { options } = useAgentModelOptions();

    expect(options.value.map(option => option.key)).toEqual([
      'api:ds:deepseek-chat',
      'api:ds:deepseek-reasoner',
      'cli:codex:default',
    ]);
    expect(options.value[2]).toMatchObject({
      kind: AiAgentKind.Cli,
      label: 'Codex (ChatGPT)',
      groupLabel: 'Codex (ChatGPT) (on this machine)',
    });
  });
});

describe('AgentEmptyState', () => {
  it('offers scan and add provider when nothing is configured', async () => {
    const wrapper = await mountSuspended(AgentEmptyState, {
      props: { kind: 'no-provider' },
    });

    expect(wrapper.text()).toContain('Connect an AI to start chatting');
    const buttons = wrapper.findAll('button');
    await buttons[0].trigger('click');
    await buttons[1].trigger('click');
    expect(wrapper.emitted('scan')).toHaveLength(1);
    expect(wrapper.emitted('add-provider')).toHaveLength(1);
  });

  it('explains the web runtime', async () => {
    const wrapper = await mountSuspended(AgentEmptyState, {
      props: { kind: 'web-runtime' },
    });
    expect(wrapper.text()).toContain('AI is available in the desktop app');
  });
});

describe('AgentCliApprovalCard', () => {
  it('asks once and emits the answer', async () => {
    const wrapper = await mountSuspended(AgentCliApprovalCard, {
      props: {
        approvalId: 'a1',
        data: {
          state: 'pending',
          sql: 'DELETE FROM users',
          connectionName: 'Local PG',
        },
      },
    });

    expect(wrapper.text()).toContain('Run DELETE on Local PG?');
    const run = wrapper.findAll('button').find(b => b.text() === 'Run DELETE');
    await run!.trigger('click');
    await run!.trigger('click');
    expect(wrapper.emitted('answer')).toEqual([['a1', true]]);
  });

  it('shows the declined state without buttons', async () => {
    const wrapper = await mountSuspended(AgentCliApprovalCard, {
      props: {
        approvalId: 'a2',
        data: { state: 'declined', sql: 'DROP TABLE x', connectionName: 'db' },
      },
    });
    expect(wrapper.text()).toContain('nothing was changed');
    expect(wrapper.findAll('button').some(b => b.text() === 'Decline')).toBe(
      false
    );
  });
});

describe('AgentToolPart', () => {
  it('renders a CLI tool call with a readable title', async () => {
    const wrapper = await mountSuspended(AgentToolPart, {
      props: {
        part: {
          type: 'dynamic-tool',
          toolName: 'list_tables',
          toolCallId: 't1',
          state: 'output-available',
          input: { connectionId: 'c1' },
          output: ['users'],
        },
      },
    });
    expect(wrapper.text()).toContain('List tables');
  });

  it('asks before running mutation SQL and emits the decision', async () => {
    const wrapper = await mountSuspended(AgentToolPart, {
      props: {
        part: {
          type: 'tool-render_table',
          toolCallId: 't2',
          state: 'approval-requested',
          input: { sql: 'UPDATE users SET a = 1', limit: 100 },
          approval: { id: 'run-1::t2' },
        } as never,
      },
    });

    expect(wrapper.text()).toContain('Run UPDATE?');
    expect(wrapper.text()).toContain('This changes data');
    const decline = wrapper.findAll('button').find(b => b.text() === 'Decline');
    await decline!.trigger('click');
    expect(wrapper.emitted('approval')).toEqual([['run-1::t2', false]]);
  });
});
