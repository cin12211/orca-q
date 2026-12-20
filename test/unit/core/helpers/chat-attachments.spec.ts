import { describe, expect, it } from 'vitest';
import {
  formatChatAttachment,
  hasTextFileExtension,
  looksLikeBinaryText,
  splitChatAttachments,
  withoutChatAttachments,
} from '~/core/helpers/chat-attachments';

describe('chat attachments', () => {
  const file = formatChatAttachment({
    name: 'orders.sql',
    content: 'select *\nfrom orders;',
  });

  it('round-trips text and files', () => {
    const text = `Explain this query\n\n${file}`;
    expect(splitChatAttachments(text)).toEqual([
      { kind: 'text', text: 'Explain this query' },
      { kind: 'file', name: 'orders.sql', content: 'select *\nfrom orders;' },
    ]);
  });

  it('keeps several files in order', () => {
    const second = formatChatAttachment({ name: 'b.csv', content: 'a,b' });
    const segments = splitChatAttachments(`${file}\n\n${second}`);
    expect(segments.map(s => s.kind === 'file' && s.name)).toEqual([
      'orders.sql',
      'b.csv',
    ]);
  });

  it('cleans quotes and newlines from the name', () => {
    const block = formatChatAttachment({ name: 'a"b\nc.txt', content: 'x' });
    expect(splitChatAttachments(block)[0]).toMatchObject({ name: 'a_b_c.txt' });
  });

  it('titles a thread from the words, or the file names', () => {
    expect(withoutChatAttachments(`Fix it\n\n${file}`)).toBe('Fix it');
    expect(withoutChatAttachments(file)).toBe('Attached orders.sql');
    expect(withoutChatAttachments('plain')).toBe('plain');
  });

  it('spots binary content', () => {
    expect(looksLikeBinaryText('hello\nworld')).toBe(false);
    expect(looksLikeBinaryText('PK\u0003\u0004\u0000\u0000')).toBe(true);
  });

  it('knows text extensions', () => {
    expect(hasTextFileExtension('dump.SQL')).toBe(true);
    expect(hasTextFileExtension('photo.png')).toBe(false);
  });
});
