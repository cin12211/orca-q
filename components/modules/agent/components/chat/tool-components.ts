import type { Component } from 'vue';
import type { DbAgentToolName } from '../../types';
import {
  AgentAnomalyBlock,
  AgentDescribeBlock,
  AgentErdBlock,
  AgentExplainBlock,
  AgentExportFileBlock,
  AgentQueryBlock,
  AgentTableBlock,
  AgentVisualizeTableBlock,
} from '../tool-message';

/** DB result blocks rendered under an API agent's tool call. */
export const TOOL_COMPONENT_MAP: Record<DbAgentToolName, Component> = {
  generate_query: AgentQueryBlock,
  render_table: AgentTableBlock,
  visualize_table: AgentVisualizeTableBlock,
  explain_query: AgentExplainBlock,
  detect_anomaly: AgentAnomalyBlock,
  describe_table: AgentDescribeBlock,
  export_query_result: AgentExportFileBlock,
  export_content: AgentExportFileBlock,
  list_schemas: AgentDescribeBlock,
  get_table_schema: AgentDescribeBlock,
  render_erd: AgentErdBlock,
};
