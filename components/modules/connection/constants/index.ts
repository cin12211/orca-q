import type { RendererElement, RendererNode } from 'vue';
import { Icon } from '#components';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import {
  isDuckDbUnsupportedPlatform,
  isElectron,
} from '~/core/helpers/environment';
import { EKafkaSaslMechanism, EManagedSqliteProvider } from '../types';

export interface IDBSupport {
  type: DatabaseClientType;
  // Only set for the Cloudflare D1 / Turso cards, which share `type: SQLITE3`
  // with the local-file SQLite card and need this to disambiguate selection.
  managedProvider?: EManagedSqliteProvider;
  name: string;
  icon: globalThis.VNode<
    RendererNode,
    RendererElement,
    {
      [key: string]: any;
    }
  >;
  isSupport: boolean;
  isBeta?: boolean;
  unsupportedLabel?: string;
  description?: string;
}

export const databaseSupports: IDBSupport[] = [
  {
    type: DatabaseClientType.POSTGRES,
    name: 'PostgreSQL',
    icon: h(Icon, { name: 'logos:postgresql' }),
    isSupport: true,
    description: 'Relational SQL workflows',
  },
  {
    type: DatabaseClientType.MYSQL,
    name: 'MySQL',
    icon: h(Icon, { name: 'logos:mysql' }),
    isSupport: true,
    isBeta: true,
    description: 'Relational SQL workflows',
  },
  {
    type: DatabaseClientType.MARIADB,
    name: 'MariaDB',
    icon: h(Icon, { name: 'logos:mariadb-icon' }),
    isSupport: true,
    isBeta: true,
    description: 'Relational SQL workflows',
  },
  {
    type: DatabaseClientType.ORACLE,
    name: 'Oracle',
    icon: h(Icon, { name: 'simple-icons:oracle', class: 'text-red-500' }),
    isSupport: true,
    isBeta: true,
    description: 'Oracle 19c and newer',
  },
  {
    type: DatabaseClientType.MSSQL,
    name: 'SQL Server',
    icon: h(Icon, { name: 'devicon:microsoftsqlserver' }),
    isSupport: true,
    isBeta: true,
    description: 'SQL Server 2017+ and Azure SQL',
  },
  {
    type: DatabaseClientType.COCKROACHDB,
    name: 'CockroachDB',
    icon: h(Icon, {
      name: 'simple-icons:cockroachlabs',
      class: 'text-[#6933ff]',
    }),
    isSupport: true,
    isBeta: true,
    description: 'Distributed SQL, v23.2+',
  },
  {
    type: DatabaseClientType.SQLITE3,
    name: 'SQLite',
    icon: h(Icon, { name: 'file-icons:sqlite' }),
    isSupport: true,
    isBeta: true,
    description: 'Local file database',
  },
  {
    type: DatabaseClientType.DUCKDB,
    name: 'DuckDB',
    icon: h(Icon, { name: 'simple-icons:duckdb' }),
    isSupport: true,
    isBeta: true,
    description: 'Local analytical database file',
  },
  {
    type: DatabaseClientType.DUCKDB,
    name: 'MotherDuck',
    icon: h(Icon, { name: 'simple-icons:duckdb', class: 'text-[#ff9538]' }),
    isSupport: false,
    unsupportedLabel: 'Coming soon',
    description: 'Cloud DuckDB',
  },
  {
    type: DatabaseClientType.SQLITE3,
    managedProvider: EManagedSqliteProvider.CLOUDFLARE_D1,
    name: 'Cloudflare D1',
    icon: h(Icon, { name: 'devicon:cloudflare' }),
    isSupport: true,
    isBeta: true,
    description: 'Remote SQLite over the Cloudflare API',
  },
  {
    type: DatabaseClientType.SQLITE3,
    managedProvider: EManagedSqliteProvider.TURSO,
    name: 'Turso',
    icon: h(Icon, { name: 'simple-icons:turso', class: 'text-[#4ff8d2]' }),
    isSupport: true,
    isBeta: true,
    description: 'libSQL endpoint with optional branch routing',
  },
  {
    type: DatabaseClientType.REDIS,
    name: 'Redis',
    icon: h(Icon, { name: 'logos:redis' }),
    isSupport: true,
    isBeta: true,
    description: 'Browser, workbench, analysis',
  },
  {
    type: DatabaseClientType.MONGODB,
    name: 'MongoDB',
    icon: h(Icon, { name: 'logos:mongodb-icon' }),
    isSupport: true,
    isBeta: true,
    description: 'Document collections and Quick Query',
  },
  {
    type: DatabaseClientType.RABBITMQ,
    name: 'RabbitMQ',
    icon: h(Icon, { name: 'logos:rabbitmq-icon' }),
    isSupport: true,
    isBeta: true,
    description: 'Queues, exchanges, message peek',
  },
  {
    type: DatabaseClientType.KAFKA,
    name: 'Apache Kafka',
    icon: h(Icon, { name: 'logos:kafka-icon', class: 'dark:invert' }),
    isSupport: true,
    isBeta: true,
    description: 'Topics, messages, consumer lag',
  },
  {
    type: DatabaseClientType.SNOWFLAKE,
    name: 'Snowflake',
    icon: h(Icon, { name: 'simple-icons:snowflake' }),
    isSupport: false,
    unsupportedLabel: 'Coming soon',
  },
];

const DATABASE_SUPPORT_TYPE_ALIASES: Partial<
  Record<DatabaseClientType, DatabaseClientType>
> = {
  [DatabaseClientType.MYSQL2]: DatabaseClientType.MYSQL,
  [DatabaseClientType.BETTER_SQLITE3]: DatabaseClientType.SQLITE3,
};

export const DEFAULT_DB_PORTS: Record<string, string> = {
  [DatabaseClientType.POSTGRES]: '5432',
  [DatabaseClientType.MYSQL]: '3306',
  [DatabaseClientType.MARIADB]: '3306',
  [DatabaseClientType.MYSQL2]: '3306',
  [DatabaseClientType.REDIS]: '6379',
  [DatabaseClientType.MONGODB]: '27017',
  [DatabaseClientType.MSSQL]: '1433',
  [DatabaseClientType.ORACLE]: '1521',
  [DatabaseClientType.COCKROACHDB]: '26257',
  [DatabaseClientType.BETTER_SQLITE3]: '0',
  [DatabaseClientType.SQLITE3]: '0',
  [DatabaseClientType.DUCKDB]: '0',
  [DatabaseClientType.SNOWFLAKE]: '443',
  [DatabaseClientType.RABBITMQ]: '15672',
  [DatabaseClientType.KAFKA]: '9092',
};

export const KAFKA_SASL_MECHANISM_OPTIONS = [
  { value: EKafkaSaslMechanism.NONE, label: 'None (PLAINTEXT)' },
  { value: EKafkaSaslMechanism.PLAIN, label: 'SASL/PLAIN' },
  { value: EKafkaSaslMechanism.SCRAM_SHA_256, label: 'SASL/SCRAM-SHA-256' },
  { value: EKafkaSaslMechanism.SCRAM_SHA_512, label: 'SASL/SCRAM-SHA-512' },
] as const;

export const getDatabaseSupportByType = (type: DatabaseClientType) => {
  const normalizedType = DATABASE_SUPPORT_TYPE_ALIASES[type] ?? type;
  return databaseSupports.find(e => e.type === normalizedType);
};

export const isSqlite3ConnectionsEnabled = (value: unknown) => {
  return value !== false && value !== 'false' && value !== '0';
};

const isDuckDbUnsupportedRuntime = () => {
  const runtime = window.electronAPI?.runtime;

  return (
    !!runtime && isDuckDbUnsupportedPlatform(runtime.platform, runtime.arch)
  );
};

export const getConnectionDisabledLabel = (connection: {
  type: DatabaseClientType | string;
}) => {
  if (connection.type !== DatabaseClientType.DUCKDB) {
    return 'Disabled';
  }

  return isElectron() ? 'Not available on Intel Mac' : 'Desktop only';
};

export const isSqliteConnectionDisabled = (
  connection: { type: DatabaseClientType | string },
  sqlite3ConnectionsEnabled: boolean
) => {
  if (connection.type === DatabaseClientType.DUCKDB) {
    return !isElectron() || isDuckDbUnsupportedRuntime();
  }

  return (
    connection.type === DatabaseClientType.SQLITE3 && !sqlite3ConnectionsEnabled
  );
};

/** Placeholder of the Initialization SQL editor. */
export const INITIALIZATION_SQL_PLACEHOLDER =
  "SET app.tenant_id = 'my-tenant-id';";

/** Help-text example of Initialization SQL, per database type. */
export const INITIALIZATION_SQL_EXAMPLES: Partial<
  Record<DatabaseClientType, { description: string; sql: string }>
> = {
  [DatabaseClientType.POSTGRES]: {
    description: 'set the tenant for Row-Level Security',
    sql: "SET app.tenant_id = 'my-tenant-id';",
  },
  [DatabaseClientType.COCKROACHDB]: {
    description: 'set the session time zone',
    sql: "SET TIME ZONE 'UTC';",
  },
  [DatabaseClientType.MYSQL]: {
    description: 'set a session variable',
    sql: "SET @tenant_id = 'my-tenant-id';",
  },
  [DatabaseClientType.MARIADB]: {
    description: 'set a session variable',
    sql: "SET @tenant_id = 'my-tenant-id';",
  },
  [DatabaseClientType.MSSQL]: {
    description: 'set the tenant in the session context',
    sql: "EXEC sp_set_session_context 'tenant_id', 'my-tenant-id';",
  },
  [DatabaseClientType.ORACLE]: {
    description: 'set the client identifier',
    sql: "BEGIN DBMS_SESSION.SET_IDENTIFIER('my-tenant-id'); END;",
  },
  [DatabaseClientType.SQLITE3]: {
    description: 'turn on foreign keys',
    sql: 'PRAGMA foreign_keys = ON;',
  },
  [DatabaseClientType.DUCKDB]: {
    description: 'limit the threads of each session',
    sql: 'SET threads = 4;',
  },
};
