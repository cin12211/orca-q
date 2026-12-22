/** Human titles for tool calls shown in the chat. */
export const AGENT_TOOL_TITLES: Record<string, string> = {
  generate_query: 'Generate query',
  render_table: 'Run query',
  visualize_table: 'Build chart',
  explain_query: 'Explain query',
  detect_anomaly: 'Scan for anomalies',
  describe_table: 'Describe table',
  export_query_result: 'Export result',
  export_content: 'Export file',
  list_schemas: 'List schemas',
  get_table_schema: 'Read table schema',
  render_erd: 'Draw ERD',
  // OrcaQ MCP tools used by local CLI agents
  list_connections: 'List connections',
  list_tables: 'List tables',
  run_query: 'Run query',
  shell: 'Shell command',
  update_memory: 'Update memory',
  // Workspace query files
  list_query_files: 'List query files',
  read_query_file: 'Read query file',
  update_query_file: 'Edit query file',
  run_query_in_file: 'Run query in file',
  create_query_file: 'Create query file',
  create_query_folder: 'Create folder',
  rename_query_item: 'Rename',
  delete_query_item: 'Delete',
};
