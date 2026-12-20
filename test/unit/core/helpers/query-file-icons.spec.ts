import { describe, expect, it } from 'vitest';
import {
  QUERY_FILE_ICON,
  QUERY_FOLDER_ICON,
  QUERY_FOLDER_OPEN_ICON,
  resolveQueryFileIcon,
} from '~/core/helpers/query-file-icons';

describe('resolveQueryFileIcon', () => {
  it('shows saved lucide icons with Hugeicons', () => {
    expect(resolveQueryFileIcon('lucide:file')).toBe(QUERY_FILE_ICON);
    expect(resolveQueryFileIcon('lucide:folder')).toBe(QUERY_FOLDER_ICON);
    expect(resolveQueryFileIcon('lucide:folder-open')).toBe(
      QUERY_FOLDER_OPEN_ICON
    );
  });

  it('keeps other icons as they are', () => {
    expect(resolveQueryFileIcon('hugeicons:grid-table')).toBe(
      'hugeicons:grid-table'
    );
    expect(resolveQueryFileIcon(undefined)).toBeUndefined();
  });
});
