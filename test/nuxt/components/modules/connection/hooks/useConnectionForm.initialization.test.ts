import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useConnectionForm } from '~/components/modules/connection/hooks/useConnectionForm';
import {
  EConnectionMethod,
  EInitializationErrorMode,
} from '~/components/modules/connection/types';
import { DatabaseClientType } from '~/core/constants/database-client-type';

const mockHealthCheck = vi.fn();

vi.mock('~/components/modules/connection/services/connection.service', () => ({
  connectionService: {
    healthCheck: (...args: any[]) => mockHealthCheck(...args),
  },
}));

vi.mock('@/components/modules/environment-tag', () => ({
  useEnvironmentTagStore: () => ({ tags: [] }),
}));

function createForm(editingConnection: any = null) {
  const onAddNew = vi.fn();
  const onUpdate = vi.fn();
  const form = useConnectionForm({
    open: ref(true),
    editingConnection: ref(editingConnection),
    workspaceId: ref('ws-test'),
    onAddNew: onAddNew as any,
    onUpdate: onUpdate as any,
    onClose: vi.fn() as any,
  });

  return { ...form, onAddNew, onUpdate };
}

const fillPostgresString = (form: ReturnType<typeof createForm>) => {
  form.dbType.value = DatabaseClientType.POSTGRES;
  form.connectionMethod.value = EConnectionMethod.STRING;
  form.connectionString.value = 'postgresql://u:p@localhost:5432/db';
};

describe('useConnectionForm initialization SQL', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHealthCheck.mockResolvedValue({ isConnectedSuccess: true });
  });

  it('defaults to empty sql and stop mode', () => {
    const { formData } = createForm();

    expect(formData.initSql).toBe('');
    expect(formData.initOnError).toBe(EInitializationErrorMode.Stop);
  });

  it('saves undefined when sql has no statements', async () => {
    const form = createForm();
    fillPostgresString(form);
    await nextTick();
    form.formData.initSql = '-- nothing yet';

    await form.handleCreateConnection();

    expect(form.onAddNew.mock.calls[0][0].initialization).toBeUndefined();
  });

  it('saves sql, statements and mode', async () => {
    const form = createForm();
    fillPostgresString(form);
    await nextTick();
    form.formData.initSql =
      "SET app.user_id = '42';\nSET app.tenant_id = 'acme';";
    form.formData.initOnError = EInitializationErrorMode.Ignore;

    await form.handleCreateConnection();

    expect(form.onAddNew.mock.calls[0][0].initialization).toEqual({
      sql: "SET app.user_id = '42';\nSET app.tenant_id = 'acme';",
      statements: ["SET app.user_id = '42'", "SET app.tenant_id = 'acme'"],
      onError: EInitializationErrorMode.Ignore,
    });
  });

  it('sends initialization with Test connection', async () => {
    const form = createForm();
    fillPostgresString(form);
    await nextTick();
    form.formData.initSql = 'SET a = 1';

    await form.handleTestConnection();

    expect(mockHealthCheck.mock.calls[0][0].initialization).toEqual({
      sql: 'SET a = 1',
      statements: ['SET a = 1'],
      onError: EInitializationErrorMode.Stop,
    });
  });

  it('keeps ignore-mode warnings from Test connection', async () => {
    const warnings = [
      { statementIndex: 1, statement: 'SELEC 1', message: 'syntax error' },
    ];
    mockHealthCheck.mockResolvedValue({
      isConnectedSuccess: true,
      initializationWarnings: warnings,
    });
    const form = createForm();
    fillPostgresString(form);
    await nextTick();
    form.formData.initSql = 'SELEC 1';
    form.formData.initOnError = EInitializationErrorMode.Ignore;

    await form.handleTestConnection();

    expect(form.testStatus.value).toBe('success');
    expect(form.testInitializationWarnings.value).toEqual(warnings);
  });

  it('hydrates sql and mode when editing', async () => {
    const form = createForm({
      id: 'c1',
      workspaceId: 'ws-test',
      name: 'pg',
      type: DatabaseClientType.POSTGRES,
      method: EConnectionMethod.STRING,
      connectionString: 'postgresql://u:p@localhost:5432/db',
      initialization: {
        sql: 'SET a = 1',
        statements: ['SET a = 1'],
        onError: EInitializationErrorMode.Ignore,
      },
      createdAt: '2026-12-02',
    });
    await nextTick();

    expect(form.formData.initSql).toBe('SET a = 1');
    expect(form.formData.initOnError).toBe(EInitializationErrorMode.Ignore);
  });

  it('is available for SQL connections only, not D1/Turso or Redis', async () => {
    const form = createForm();
    fillPostgresString(form);
    await nextTick();
    expect(form.canUseInitializationSql.value).toBe(true);

    form.dbType.value = DatabaseClientType.SQLITE3;
    await nextTick();
    form.connectionMethod.value = EConnectionMethod.FILE;
    await nextTick();
    expect(form.canUseInitializationSql.value).toBe(true);

    form.connectionMethod.value = EConnectionMethod.MANAGED;
    await nextTick();
    expect(form.canUseInitializationSql.value).toBe(false);

    form.dbType.value = DatabaseClientType.REDIS;
    await nextTick();
    expect(form.canUseInitializationSql.value).toBe(false);
  });

  it('does not save initialization for D1/Turso', async () => {
    const form = createForm();
    form.dbType.value = DatabaseClientType.SQLITE3;
    await nextTick();
    form.connectionMethod.value = EConnectionMethod.MANAGED;
    await nextTick();
    form.formData.initSql = 'PRAGMA foreign_keys = ON';

    await form.handleCreateConnection();

    expect(form.onAddNew.mock.calls[0]?.[0]?.initialization).toBeUndefined();
  });
});
