import type { Component } from 'vue';
import type { AgentBlockKind } from '../../utils/toolBlocks';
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

/** The block component for each kind `resolveToolBlock` returns. */
export const TOOL_BLOCK_COMPONENTS: Record<AgentBlockKind, Component> = {
  query: AgentQueryBlock,
  table: AgentTableBlock,
  chart: AgentVisualizeTableBlock,
  explain: AgentExplainBlock,
  anomaly: AgentAnomalyBlock,
  describe: AgentDescribeBlock,
  file: AgentExportFileBlock,
  erd: AgentErdBlock,
};
