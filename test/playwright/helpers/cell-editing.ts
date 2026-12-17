import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { openQuickQueryTable } from './sql-workspace';

/**
 * Quick Query cell editing across every data type of one engine.
 *
 * Each suite seeds a table with three rows (ordered by `id`):
 *   - row 0: a typical value in every column,
 *   - row 1: an edge value (empty, zero, min/max) that must stay untouched,
 *   - row 2: NULL in every column (columns with a default excepted).
 *
 * The tests drive the real grid like a user (Enter to edit, Escape or a click
 * elsewhere to leave, Cmd+S to save) and read the values back from the
 * database through the app's raw-execute API.
 */

export type CellEditorKind =
  | 'text'
  | 'binary'
  | 'json'
  | 'large'
  | 'checkbox'
  | 'none';

/**
 * One column of the table. List every column after `id`, in table order: the
 * tests move between columns with the arrow keys.
 */
export interface CellEditingCase {
  column: string;
  /** Editor the filled rows open. */
  editor: CellEditorKind;
  /** Editor the edge-value row (1) opens, when it differs from `editor`. */
  edgeEditor?: CellEditorKind;
  /** Editor the NULL row opens, when it differs from `editor`. */
  nullEditor?: CellEditorKind;
  /** Exact text the row 0 cell shows. */
  display?: string;
  /** Exact text Cmd+C copies from the row 0 cell. */
  copy?: string;
  /**
   * Value typed into row 0 and the NULL row. `TOGGLE` flips a checkbox (or
   * types `true` where the cell opens a text input).
   */
  input?: string;
  /** Value read back from the database for row 0. */
  expected?: string;
  /** Value read back for the NULL row, when it differs from `expected`. */
  expectedNull?: string;
  /** Rows to edit: the filled row (0) and the NULL row (2) by default. */
  editRows?: (0 | 2)[];
}

export interface CellEditingSuite {
  title: string;
  table: string;
  /** Body fragment that tells the API which connection to use. */
  connection: () => Record<string, unknown>;
  /** Statements that (re)create and seed the table, run one by one. */
  setupSql: () => string[];
  teardownSql: () => string[];
  /** SQL expression that reads a column back as text (NULL stays NULL). */
  readBack: (column: string) => string;
  /** Opens a workspace connected to the database. */
  open: (page: Page) => Promise<void>;
  cases: CellEditingCase[];
  /** Skips the suite when the server cannot reach the database. */
  skip?: (request: APIRequestContext) => Promise<void>;
  /** Called once before setupSql, e.g. to create a database file. */
  prepare?: () => void | Promise<void>;
  dispose?: () => void | Promise<void>;
}

export const TOGGLE = 'TOGGLE';

/**
 * Runs one statement through the app's raw-execute API. Keep `?` out of the
 * SQL: the server reads it as a parameter placeholder.
 */
export async function runSql(
  request: APIRequestContext,
  connection: Record<string, unknown>,
  query: string
) {
  const response = await request.post('/api/query/raw-execute', {
    data: { ...connection, query, params: [] },
  });
  const body = await response.json().catch(() => ({}));

  if (!response.ok()) {
    // The server puts the SQL in `message`; the driver's error is in `data`.
    throw new Error(
      `Query failed (${response.status()}): ${JSON.stringify(body.data ?? body).slice(0, 500)}\n${query}`
    );
  }

  // Some drivers return each row as an array, in the order of `fields`.
  const fields = ((body.fields ?? []) as { name: string }[]).map(f => f.name);

  return ((body.rows ?? []) as unknown[]).map(row =>
    Array.isArray(row)
      ? Object.fromEntries(fields.map((name, index) => [name, row[index]]))
      : (row as Record<string, unknown>)
  );
}

/** Values of each case's column for the three rows, as text. */
async function readColumns(
  request: APIRequestContext,
  suite: CellEditingSuite,
  columns: string[]
) {
  const rows = await runSql(
    request,
    suite.connection(),
    `SELECT ${columns
      .map((column, index) => `${suite.readBack(column)} AS v${index}`)
      .join(', ')} FROM ${suite.table} ORDER BY id`
  );

  // Guards against reading nothing and then comparing nothing with nothing.
  if (rows.length !== 3) {
    throw new Error(`Expected 3 rows in ${suite.table}, read ${rows.length}`);
  }

  return Object.fromEntries(
    columns.map((column, index) => [
      column,
      rows.map(row => {
        const value = row[`v${index}`];
        return value === null || value === undefined ? null : String(value);
      }),
    ])
  ) as Record<string, (string | null)[]>;
}

function grid(page: Page) {
  return page.getByTestId('data-grid').first();
}

function cellAt(page: Page, row: number, column: string) {
  return grid(page)
    .locator(`.ag-row[row-index="${row}"] .ag-cell[col-id="${column}"]`)
    .first();
}

async function focusedCell(page: Page) {
  return page.evaluate(() => {
    const cell = document.querySelector('.ag-cell-focus');
    const row = cell?.closest('.ag-row')?.getAttribute('row-index');

    return cell
      ? { column: cell.getAttribute('col-id'), row: row ? Number(row) : 0 }
      : null;
  });
}

/**
 * Focuses a cell, moving with the arrow keys when the column is scrolled out
 * of view (the grid only renders the visible columns).
 */
async function focusCell(
  page: Page,
  columns: string[],
  row: number,
  column: string
): Promise<Locator> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const cell = cellAt(page, row, column);

    if ((await cell.count()) && (await cell.isVisible())) {
      const focused = await focusedCell(page);

      if (focused?.column !== column || focused.row !== row) {
        await cell.click({ position: { x: 5, y: 5 } });
      }

      const after = await focusedCell(page);
      if (after?.column === column && after.row === row) return cell;
    }

    let focused = await focusedCell(page);

    if (!focused) {
      await grid(page)
        .locator(`.ag-row[row-index="${row}"] .ag-cell`)
        .first()
        .click({ position: { x: 5, y: 5 } });
      focused = await focusedCell(page);
    }

    if (!focused?.column) continue;

    const dx = columns.indexOf(column) - columns.indexOf(focused.column);
    const dy = row - focused.row;

    for (let i = 0; i < Math.abs(dx); i++) {
      await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    }
    for (let i = 0; i < Math.abs(dy); i++) {
      await page.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp');
    }
  }

  throw new Error(`Could not focus cell ${column} on row ${row}`);
}

async function isShown(locator: Locator) {
  return locator.isVisible().catch(() => false);
}

function editorLocators(page: Page) {
  return {
    binary: page.locator('.ag-popup-editor [data-test="text-editor-input"]'),
    json: page
      .locator('.ag-popup-editor .cm-editor, .ag-popup-editor .jse-main')
      .first(),
    large: page.locator('.ag-large-text textarea').first(),
    checkbox: page
      .locator(
        '.ag-cell-inline-editing input[type="checkbox"], .ag-cell-inline-editing .ag-checkbox-input'
      )
      .first(),
    text: page.locator('.ag-cell-inline-editing input').first(),
  };
}

/** Which editor is open right now, without waiting for one. */
async function currentEditorKind(page: Page): Promise<CellEditorKind> {
  const editors = editorLocators(page);

  if (await isShown(editors.binary)) return 'binary';
  if (await isShown(editors.json)) return 'json';
  if (await isShown(editors.large)) return 'large';
  if (await isShown(editors.checkbox)) return 'checkbox';
  if (await isShown(editors.text)) return 'text';
  return 'none';
}

/** Which editor the grid opened for the focused cell. */
async function openEditorKind(page: Page): Promise<CellEditorKind> {
  // Popups render a beat after Enter.
  await expect
    .poll(() => currentEditorKind(page), { timeout: 3_000 })
    .not.toBe('none')
    .catch(() => {});

  return currentEditorKind(page);
}

async function typeValue(page: Page, kind: CellEditorKind, input: string) {
  switch (kind) {
    case 'binary': {
      const popup = page.locator('.ag-popup-editor');
      await popup.locator('[data-test="text-editor-encoding-hex"]').click();
      await popup.locator('[data-test="text-editor-input"]').fill(input);
      await popup.locator('[data-test="text-editor-confirm"]').click();
      break;
    }
    case 'json': {
      const popup = page.locator('.ag-popup-editor');
      const content = popup.locator('.cm-content').first();
      const typed = async () =>
        (await content.innerText()).replace(/\s/g, '') ===
        input.replace(/\s/g, '');

      // Type until the editor shows exactly the input.
      await expect
        .poll(
          async () => {
            await content.click();
            await page.keyboard.press('ControlOrMeta+A');
            await page.keyboard.press('Delete');
            await page.keyboard.type(input, { delay: 10 });
            // The JSON editor passes typed text on after two 300 ms debounces
            // (vanilla-jsoneditor, then json-editor-vue); Oke before that
            // keeps the old value.
            await page.waitForTimeout(1_000);
            return typed();
          },
          { timeout: 15_000 }
        )
        .toBe(true);
      await popup.getByRole('button', { name: 'Oke' }).click();
      break;
    }
    case 'large':
      await page.locator('.ag-large-text textarea').first().fill(input);
      await page.keyboard.press('Tab');
      break;
    case 'checkbox':
      await page
        .locator('.ag-cell-inline-editing .ag-checkbox-input-wrapper')
        .first()
        .click();
      await page.keyboard.press('Enter');
      break;
    case 'text':
      await page.locator('.ag-cell-inline-editing input').first().fill(input);
      await page.keyboard.press('Enter');
      break;
    case 'none':
      throw new Error('No editor opened');
  }

  await expect(page.locator('.ag-popup-editor')).toHaveCount(0);
}

// The grid binds its shortcuts to Meta on every platform.
async function saveGrid(page: Page) {
  await page.keyboard.press('Meta+S');
}

function toast(page: Page, text: string | RegExp) {
  return page.locator('[data-sonner-toast]').filter({ hasText: text });
}

async function openTable(page: Page, suite: CellEditingSuite) {
  await suite.open(page);
  await openQuickQueryTable(page, suite.table);
  await expect(cellAt(page, 2, 'id')).toBeVisible({ timeout: 30_000 });
}

export function defineCellEditingTests(suite: CellEditingSuite) {
  const columns = suite.cases.map(c => c.column);
  const editCases = suite.cases.filter(c => c.input !== undefined);

  test.describe(`${suite.title} cell editing by data type`, () => {
    test.describe.configure({ mode: 'serial', retries: 0 });
    test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

    test.beforeAll(async ({ request }) => {
      await suite.skip?.(request);
      await suite.prepare?.();
    });

    test.beforeEach(async ({ request }) => {
      for (const sql of suite.setupSql()) {
        await runSql(request, suite.connection(), sql);
      }
    });

    test.afterAll(async ({ request }) => {
      for (const sql of suite.teardownSql()) {
        await runSql(request, suite.connection(), sql).catch(() => {});
      }
      await suite.dispose?.();
    });

    test('shows each value, copies binary as hex and opens the right editor', async ({
      page,
      request,
    }) => {
      test.setTimeout(15 * 60_000);
      await openTable(page, suite);
      const order = ['id', ...columns];
      const before = await readColumns(request, suite, columns);

      for (const item of suite.cases) {
        await test.step(item.column, async () => {
          const cell = await focusCell(page, order, 0, item.column);
          const text = (await cell.innerText()).trim();

          // Soft checks: one run reports every column that is off.
          expect
            .soft(text, `${item.column} display`)
            .not.toContain('[object Object]');
          if (item.display !== undefined) {
            expect.soft(text, `${item.column} display`).toBe(item.display);
          }

          if (item.copy !== undefined) {
            const readClipboard = () =>
              page.evaluate(() => navigator.clipboard.readText());

            await page.evaluate(() => navigator.clipboard.writeText(''));
            await cell.click({ position: { x: 5, y: 5 } });
            await expect
              .poll(
                async () => {
                  await page.keyboard.press('Meta+C');
                  return readClipboard();
                },
                { timeout: 5_000 }
              )
              .not.toBe('')
              .catch(() => {});
            expect
              .soft(await readClipboard(), `${item.column} copy`)
              .toBe(item.copy);
          }

          for (const row of [0, 1, 2]) {
            await focusCell(page, order, row, item.column);
            await page.keyboard.press('Enter');
            const kind = await openEditorKind(page);
            const want =
              row === 2
                ? (item.nullEditor ?? item.editor)
                : row === 1
                  ? (item.edgeEditor ?? item.editor)
                  : item.editor;

            expect.soft(kind, `${item.column} row ${row} editor`).toBe(want);

            // Leave the editor by clicking another row, the way a user would.
            // A popup editor can cover that row; Escape closes it then.
            await cellAt(page, row === 2 ? 0 : 2, item.column)
              .click({ position: { x: 5, y: 5 }, timeout: 2_000 })
              .catch(() => {});
            if ((await currentEditorKind(page)) !== 'none') {
              await page.keyboard.press('Escape');
            }
          }
        });
      }

      // Opening and leaving every editor is not an edit.
      await saveGrid(page);
      await expect(toast(page, 'No changes to save.')).toBeVisible();
      expect(await readColumns(request, suite, columns)).toEqual(before);
    });

    test('saves edits on a filled row and a NULL row', async ({
      page,
      request,
    }) => {
      test.skip(!editCases.length, 'No editable cases');
      test.setTimeout(15 * 60_000);
      await openTable(page, suite);
      const order = ['id', ...columns];
      const before = await readColumns(request, suite, columns);

      for (const item of editCases) {
        await test.step(item.column, async () => {
          for (const row of item.editRows ?? [0, 2]) {
            await focusCell(page, order, row, item.column);
            await page.keyboard.press('Enter');
            const kind = await openEditorKind(page);
            const input =
              item.input === TOGGLE && kind !== 'checkbox'
                ? 'true'
                : item.input!;

            await typeValue(page, kind, input);
          }
        });
      }

      await page.keyboard.press('Escape');
      await saveGrid(page);
      await expect(
        page.getByRole('dialog').filter({ hasText: 'Query error' })
      ).toHaveCount(0);

      await expect
        .poll(
          async () => {
            const after = await readColumns(
              request,
              suite,
              editCases.map(c => c.column)
            );

            return Object.fromEntries(
              editCases.map(c => [c.column, after[c.column]])
            );
          },
          { timeout: 30_000 }
        )
        .toEqual(
          Object.fromEntries(
            editCases.map(c => {
              const rows = c.editRows ?? [0, 2];
              const filled = c.expected ?? c.input!;
              return [
                c.column,
                [
                  rows.includes(0) ? filled : before[c.column][0],
                  before[c.column][1],
                  rows.includes(2)
                    ? (c.expectedNull ?? filled)
                    : before[c.column][2],
                ],
              ];
            })
          )
        );
    });
  });
}
