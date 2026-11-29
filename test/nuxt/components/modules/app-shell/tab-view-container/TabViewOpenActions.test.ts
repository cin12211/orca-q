import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TabViewOpenActions from '~/components/modules/app-shell/tab-view-container/components/TabViewOpenActions.vue';

const { isMacOSMock } = vi.hoisted(() => ({
  isMacOSMock: vi.fn(() => true),
}));

vi.mock('~/core/helpers', async importOriginal => ({
  ...(await importOriginal<typeof import('~/core/helpers')>()),
  isMacOS: isMacOSMock,
}));

const mountComponent = () =>
  mount(TabViewOpenActions, {
    global: {
      stubs: {
        Button: {
          template: '<button><slot /></button>',
        },
        Icon: true,
        Tooltip: {
          template: '<div><slot /></div>',
        },
        TooltipTrigger: {
          template: '<div><slot /></div>',
        },
        TooltipContent: {
          template: '<div><slot /></div>',
        },
        DropdownMenu: {
          template: '<div><slot /></div>',
        },
        DropdownMenuTrigger: {
          template: '<div><slot /></div>',
        },
        DropdownMenuContent: {
          template: '<div><slot /></div>',
        },
        DropdownMenuItem: {
          template: '<div><slot /></div>',
        },
        DropdownMenuLabel: {
          template: '<div><slot /></div>',
        },
        DropdownMenuSeparator: {
          template: '<div />',
        },
      },
    },
  });

describe('TabViewOpenActions', () => {
  it('renders the default SQL file copy', () => {
    const wrapper = mountComponent();

    expect(wrapper.text()).toContain('New SQL file');
    expect(wrapper.text()).toContain('Schema browser');
  });

  afterEach(() => {
    isMacOSMock.mockReturnValue(true);
  });

  it('shows Cmd+N as the new SQL file shortcut on macOS', () => {
    isMacOSMock.mockReturnValue(true);

    const wrapper = mountComponent();

    expect(wrapper.text()).toContain('New SQL file (⌘N)');
    expect(wrapper.text()).not.toContain('⌘Q');
  });

  it('shows Ctrl+N on Windows and Linux', () => {
    isMacOSMock.mockReturnValue(false);

    const wrapper = mountComponent();

    expect(wrapper.text()).toContain('New SQL file (Ctrl+N)');
  });
});
