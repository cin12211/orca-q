import type {
  EConnectionMethod,
  ISSHConfig,
  ISSLConfig,
} from '~/core/types/entities/connection.entity';

export interface RedisDatabaseOption {
  index: number;
  label: string;
  keyCount: number;
  expires: number;
  avgTtl: number | null;
}

export interface RedisKeyListItem {
  key: string;
  type: string;
  ttl: number;
  memoryUsage: number | null;
  memoryUsageHuman: string | null;
}

export type RedisPreviewKind = 'text' | 'json' | 'table' | 'readonly';

export type RedisTableKind = 'hash' | 'list' | 'set' | 'zset';

export interface RedisKeyTableColumn {
  key: string;
  label: string;
  editable?: boolean;
  type?: 'text' | 'number';
}

export interface RedisKeyTableRow {
  id: string;
  [key: string]: string | number | boolean | null;
}

export interface RedisKeyInfo extends RedisKeyListItem {
  databaseIndex: number;
  editingSupported: boolean;
  memoryUsage: number | null;
  memoryUsageHuman: string | null;
  length: number | null;
  encoding: string | null;
  ttlLabel: string;
}

export interface RedisKeyDetail extends RedisKeyListItem {
  databaseIndex: number;
  value: unknown;
  previewKind: RedisPreviewKind;
  tableKind?: RedisTableKind;
  editingSupported: boolean;
  memoryUsage: number | null;
  memoryUsageHuman: string | null;
  length: number | null;
  encoding: string | null;
  ttlLabel: string;
  stringFormat?: 'plain' | 'json';
  tableColumns?: RedisKeyTableColumn[];
  tableRows?: RedisKeyTableRow[];
}

export interface RedisBrowserResponse {
  cursor: string;
  truncated: boolean;
  keys: RedisKeyListItem[];
  databases: RedisDatabaseOption[];
  selectedKeyDetail: RedisKeyDetail | null;
}

export type RedisKeyListingMode = 'tree' | 'flat';

export interface RedisKeyFolderItem {
  /** Folder path without the trailing delimiter, e.g. `orders:2024`. */
  path: string;
  /** Last segment of the path (may be empty for keys like `a::b`). */
  name: string;
  /** Keys seen below this folder in the returned page. */
  keyCount: number;
}

export interface RedisKeyPageRequest {
  cursor?: string;
  /** Tree mode: folder prefix to list, with trailing delimiter ('' = root). */
  prefix?: string;
  /** Search box text, matched on the server with SCAN MATCH. */
  search?: string;
  mode?: RedisKeyListingMode;
  pageSize?: number;
}

/** A key as the sidebar list shows it: no per-key size, to keep pages light. */
export type RedisKeyPageItem = Pick<RedisKeyListItem, 'key' | 'type' | 'ttl'>;

export interface RedisKeyPageResponse {
  cursor: string;
  /** True once SCAN has walked the whole keyspace for this listing. */
  done: boolean;
  /** Tree mode: direct keys of the folder. Flat/search: matching keys. */
  keys: RedisKeyPageItem[];
  /** Child folders found in this page (tree mode without search only). */
  folders: RedisKeyFolderItem[];
  /** Keys SCAN walked for this page, for progress against `totalKeys`. */
  scanned: number;
  /** DBSIZE of the selected database, or null when it can't be read. */
  totalKeys: number | null;
}

export interface RedisValueUpdatePayload {
  previewKind?: RedisPreviewKind;
  stringFormat?: 'plain' | 'json';
  tableKind?: RedisTableKind;
  value: unknown;
  ttlSeconds?: number | null;
}

export interface RedisConnectionRequestBody {
  method: EConnectionMethod;
  stringConnection?: string;
  host?: string;
  port?: string;
  username?: string;
  password?: string;
  database?: string;
  databaseIndex?: number;
  ssl?: ISSLConfig;
  ssh?: ISSHConfig;
}

export interface RedisValueUpdateRequestBody
  extends RedisConnectionRequestBody {
  key: string;
  previewKind?: RedisValueUpdatePayload['previewKind'];
  stringFormat?: RedisValueUpdatePayload['stringFormat'];
  tableKind?: RedisValueUpdatePayload['tableKind'];
  ttlSeconds?: RedisValueUpdatePayload['ttlSeconds'];
  value: unknown;
}

export interface RedisDeleteResponse {
  deletedCount: number;
}

export type RedisPubSubSubscriptionMode = 'channel' | 'pattern';

export interface RedisPubSubSubscriptionTarget {
  target: string;
  mode: RedisPubSubSubscriptionMode;
}

export interface RedisPubSubSubscriptionStatus {
  sessionId: string | null;
  target: string | null;
  mode: RedisPubSubSubscriptionMode | null;
  targets: RedisPubSubSubscriptionTarget[];
}

export interface RedisPubSubChannelMetric {
  channel: string;
  subscribers: number;
}

export interface RedisPubSubOverview {
  channels: RedisPubSubChannelMetric[];
  patterns: string[];
  patternCount: number;
  subscription: RedisPubSubSubscriptionStatus;
}

export interface RedisPubSubMessage {
  id: string;
  channel: string;
  payload: string;
  pattern: string | null;
  receivedAt: string;
}

export interface RedisPubSubMessagesResponse {
  messages: RedisPubSubMessage[];
  subscription: RedisPubSubSubscriptionStatus;
}
