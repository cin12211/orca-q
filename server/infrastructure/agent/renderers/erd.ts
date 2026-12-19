import type {
  AgentErdNode,
  AgentRenderErdResult,
} from '~/components/modules/agent/types';
import type { TableDetailMetadata, TableDetails } from '~/core/types';

/** Tables drawn at most, so a whole schema stays readable. */
export const ERD_MAX_TABLES = 40;

type SchemaTables = Map<string, TableDetails>;

const findTable = (details: TableDetails, name: string) =>
  details[name] ??
  Object.entries(details).find(
    ([table]) => table.toLowerCase() === name.toLowerCase()
  )?.[1];

const tableName = (details: TableDetails, name: string) =>
  Object.keys(details).find(
    table => table === name || table.toLowerCase() === name.toLowerCase()
  ) ?? name;

function toNode(
  schemaName: string,
  name: string,
  detail: TableDetailMetadata
): AgentErdNode {
  const primary = new Set((detail.primary_keys ?? []).map(key => key.column));
  const foreign = new Set((detail.foreign_keys ?? []).map(key => key.column));
  return {
    id: `${schemaName}.${name}`,
    tableName: name,
    schemaName,
    columns: (detail.columns ?? []).map(column => ({
      name: column.name,
      type: column.short_type_name || column.type,
      isPrimaryKey: primary.has(column.name),
      isForeignKey: foreign.has(column.name),
    })),
  };
}

/**
 * Builds the ERD block for `tables` of `schemaName` (every table when the
 * list is empty), adding the tables their foreign keys point to.
 */
export function buildErdResult(
  schemas: SchemaTables,
  schemaName: string,
  tables: string[] = []
): AgentRenderErdResult {
  const details = schemas.get(schemaName);
  if (!details) {
    throw new Error(`Schema "${schemaName}" has no table metadata.`);
  }

  const requested = tables.length ? tables : Object.keys(details);
  const nodes = new Map<string, AgentErdNode>();
  const edges: AgentRenderErdResult['edges'] = [];
  const missing: string[] = [];

  const addTable = (schema: string, name: string) => {
    const source = schemas.get(schema);
    const detail = source && findTable(source, name);
    if (!detail) return null;
    const node = toNode(schema, tableName(source, name), detail);
    if (!nodes.has(node.id) && nodes.size < ERD_MAX_TABLES) {
      nodes.set(node.id, node);
    }
    return nodes.has(node.id) ? { node, detail } : null;
  };

  for (const name of requested) {
    const added = addTable(schemaName, name);
    if (!added) {
      missing.push(name);
      continue;
    }
    for (const key of added.detail.foreign_keys ?? []) {
      const targetSchema = key.referenced_table_schema || schemaName;
      const target = addTable(targetSchema, key.referenced_table);
      if (!target) continue;
      edges.push({
        id: `${added.node.id}.${key.column}->${target.node.id}.${key.referenced_column}`,
        source: added.node.id,
        target: target.node.id,
        sourceColumn: key.column,
        targetColumn: key.referenced_column,
      });
    }
  }

  if (!nodes.size) {
    throw new Error(
      `No matching tables in "${schemaName}"${missing.length ? `: ${missing.join(', ')}` : ''}.`
    );
  }

  return { nodes: [...nodes.values()], edges };
}
