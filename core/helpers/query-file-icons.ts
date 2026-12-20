/** Icons of raw-query files and folders, in the explorer tree and tabs. */
export const QUERY_FILE_ICON = 'hugeicons:file-01';
export const QUERY_FOLDER_ICON = 'hugeicons:folder-01';
export const QUERY_FOLDER_OPEN_ICON = 'hugeicons:folder-open';

/**
 * Saved files, folders and tabs store their icon name. Older ones carry the
 * lucide names; they are shown with the Hugeicons ones.
 */
const LEGACY_ICONS: Record<string, string> = {
  'lucide:file': QUERY_FILE_ICON,
  'lucide:folder': QUERY_FOLDER_ICON,
  'lucide:folder-open': QUERY_FOLDER_OPEN_ICON,
};

export function resolveQueryFileIcon(icon: string): string;
export function resolveQueryFileIcon(
  icon: string | undefined
): string | undefined;
export function resolveQueryFileIcon(icon: string | undefined) {
  return icon ? (LEGACY_ICONS[icon] ?? icon) : icon;
}
