import { saveAs } from 'file-saver';
import Papa from 'papaparse';
import { toCopyableBinaryValue } from '~/core/helpers/binary-value';
import { cleanRows, generateSqlInsert } from './formatters';
import { type ExportFormat, type ColumnCopyFormat } from './types';

const TAB_DELIMITER = '\t';
const NEWLINE_DELIMITER = '\n';

/**
 * Copy through a hidden textarea. Used where the Clipboard API is missing:
 * pages served over plain http on a host other than localhost (a self-hosted
 * server on a LAN address, a preview URL) are not a secure context.
 */
const copyWithTextarea = (text: string): boolean => {
  if (typeof document === 'undefined') return false;

  const previousFocus = document.activeElement as HTMLElement | null;
  // Inside an open dialog the focus trap pulls focus back from anything
  // outside it, so the textarea has to live inside the dialog
  const host =
    previousFocus?.closest<HTMLElement>('[role="dialog"]') ?? document.body;
  const textarea = document.createElement('textarea');

  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  host.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }

  textarea.remove();
  previousFocus?.focus?.();

  return copied;
};

/** Copies text to the clipboard. Returns whether the copy worked. */
export const copyToClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      console.warn('Clipboard API copy failed, trying fallback:', err);
    }
  }

  const copied = copyWithTextarea(text);
  if (!copied) console.error('Copy failed');

  return copied;
};

/**
 * Copies multiple rows to the clipboard based on the format.
 */
export const copyRowsData = (
  rows: Record<string, unknown>[],
  tableName: string,
  format: ExportFormat | `${ExportFormat}`,
  schemaName?: string
) => {
  if (!rows.length) return;

  if (
    format === 'csv-with-header' ||
    format === 'csv-no-header' ||
    format === 'tsv'
  ) {
    const cleaned = cleanRows(rows, true);
    const includeHeader = format !== 'csv-no-header';
    const tsv = Papa.unparse(cleaned, {
      header: includeHeader,
      delimiter: TAB_DELIMITER,
    });
    copyToClipboard(tsv);
    return;
  }

  if (format === 'json') {
    const cleaned = cleanRows(rows, false, true);
    copyToClipboard(JSON.stringify(cleaned));
    return;
  }

  if (format === 'sql') {
    const rawCleaned = cleanRows(rows);
    const sql = generateSqlInsert(rawCleaned, tableName, 'Copied', schemaName);
    copyToClipboard(sql);
    return;
  }
};

/**
 * Exports data to a file.
 */
export const exportData = (
  rows: Record<string, unknown>[],
  tableName: string,
  format: ExportFormat | `${ExportFormat}`,
  type: 'selected' | 'all',
  schemaName?: string,
  customFilename?: string
) => {
  if (!rows.length) return;

  const isCsvOrTsvFormat =
    format === 'csv-with-header' ||
    format === 'csv-no-header' ||
    format === 'tsv';
  const clean = cleanRows(rows, isCsvOrTsvFormat, format !== 'sql');
  const count = clean.length;
  const prefix =
    type === 'selected' ? `selected_${count}_rows` : `all_${count}_rows`;
  const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const filename = customFilename || `${tableName}_${prefix}_${timestamp}`;

  let blob: Blob;
  let ext: string;

  if (format === 'csv-with-header' || format === 'csv-no-header') {
    const includeHeader = format === 'csv-with-header';
    const csv = Papa.unparse(clean, { header: includeHeader });
    blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    ext = 'csv';
  } else if (format === 'tsv') {
    const tsv = Papa.unparse(clean, { header: true, delimiter: '\t' });
    blob = new Blob([tsv], { type: 'text/plain;charset=utf-8;' });
    ext = 'txt';
  } else if (format === 'json') {
    const json = JSON.stringify(clean, null, 2);
    blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    ext = 'json';
  } else if (format === 'sql') {
    const rawCleaned = cleanRows(rows);
    const sql = generateSqlInsert(
      rawCleaned,
      tableName,
      'Exported',
      schemaName
    );
    blob = new Blob([sql], { type: 'text/sql' });
    ext = 'sql';
  } else {
    return;
  }

  saveAs(blob, `${filename}.${ext}`);
};

/**
 * Copies data for a single column to the clipboard.
 */
export const copyColumnData = (
  rows: Record<string, unknown>[],
  colId: string,
  format: ColumnCopyFormat
) => {
  if (!colId || !rows.length) return;

  const rawValues = rows.map(r => r[colId]);

  const displayValues = rawValues.map(rawValue => {
    const v = toCopyableBinaryValue(rawValue);
    if (v === null || v === undefined) return '';
    if (typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v);
    return v;
  });

  const result =
    format === 'json'
      ? JSON.stringify(displayValues, null, 2)
      : displayValues.join(NEWLINE_DELIMITER);

  copyToClipboard(result);
};
