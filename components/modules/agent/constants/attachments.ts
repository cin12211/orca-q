import type { AgentAttachmentKind } from '../types';

export type AgentAttachmentTab = AgentAttachmentKind | 'all';

/** Tabs of the chat's Attachments panel, in order. */
export const AGENT_ATTACHMENT_TABS: {
  id: AgentAttachmentTab;
  label: string;
}[] = [
  { id: 'all', label: 'All' },
  { id: 'file', label: 'Files' },
  { id: 'code', label: 'Code' },
  { id: 'data', label: 'Data' },
  { id: 'link', label: 'Links' },
];

/** What each tab says when it has nothing yet. */
export const AGENT_ATTACHMENT_EMPTY: Record<AgentAttachmentTab, string> = {
  all: 'Files, SQL, results and links from this chat show up here.',
  file: 'Exported files show up here.',
  code: 'SQL the agent writes or runs shows up here.',
  data: 'Tables, charts and diagrams show up here.',
  link: 'Links from answers show up here.',
};
