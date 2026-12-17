import { expect, test, type Page } from '@playwright/test';
import {
  Binary,
  Code,
  Decimal128,
  Double,
  Int32,
  Long,
  MaxKey,
  MinKey,
  MongoClient,
  ObjectId,
  Timestamp,
  UUID,
} from 'mongodb';
import { getMongoFixtureConfig } from '../../support/db-fixtures';
import { ConnectionModalPage } from '../pages/ConnectionModalPage';
import { WorkspacesPage } from '../pages/WorkspacesPage';

const fixture = getMongoFixtureConfig();
const COLLECTION = 'e2e_filter_all_types';

// Every field of the documents below, nested paths included, as the field
// picker lists them.
const FIELDS = [
  '_id',
  'f_array',
  'f_array.three',
  'f_binary',
  'f_bool',
  'f_date',
  'f_decimal',
  'f_double',
  'f_int32',
  'f_int64',
  'f_js',
  'f_maxkey',
  'f_minkey',
  'f_null',
  'f_object',
  'f_object.a',
  'f_object.b',
  'f_objectid',
  'f_regex',
  'f_string',
  'f_timestamp',
  'f_uuid',
];

async function seedCollection() {
  const client = new MongoClient(fixture.url);

  try {
    const collection = client.db(fixture.database).collection(COLLECTION);

    await collection.drop().catch(() => {});
    await collection.insertMany([
      {
        _id: 1 as never,
        f_double: new Double(1.5),
        f_string: 'some text',
        f_object: { a: 1, b: [1, 2] },
        f_array: [1, 'two', { three: 3 }],
        f_binary: new Binary(Buffer.from('deadbeef', 'hex')),
        f_uuid: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        f_objectid: new ObjectId('65f0a1b2c3d4e5f601234567'),
        f_bool: true,
        f_date: new Date('2024-03-15T06:45:30.123Z'),
        f_null: null,
        f_regex: /ab+c/i,
        f_js: new Code('function () { return 1; }'),
        f_int32: new Int32(42),
        f_timestamp: new Timestamp({ t: 1710485130, i: 1 }),
        f_int64: Long.fromString('9007199254740993'),
        f_decimal: Decimal128.fromString('1234.5678'),
        f_minkey: new MinKey(),
        f_maxkey: new MaxKey(),
      },
      {
        _id: 2 as never,
        f_double: new Double(-1.7e308),
        f_string: 'Xin chào 🐳\r\nline2',
        f_object: {},
        f_array: [],
        f_binary: new Binary(Buffer.alloc(0)),
        f_bool: false,
        f_date: new Date(0),
        f_null: null,
        f_int32: new Int32(-2147483648),
        f_int64: Long.fromString('-9223372036854775808'),
        f_decimal: Decimal128.fromString('-0.0001'),
      },
      { _id: 3 as never, f_string: null, f_object: null, f_array: null },
    ]);
  } finally {
    await client.close();
  }
}

async function dropCollection() {
  const client = new MongoClient(fixture.url);

  try {
    await client
      .db(fixture.database)
      .collection(COLLECTION)
      .drop()
      .catch(() => {});
  } finally {
    await client.close();
  }
}

async function openCollection(page: Page) {
  const workspacesPage = new WorkspacesPage(page);
  const connectionModal = new ConnectionModalPage(page);
  const workspaceName = `Mongo filter fields ${Date.now()}`;
  const connectionName = 'Mongo filter fields';

  await workspacesPage.goto();
  await workspacesPage.createWorkspace(workspaceName);
  await workspacesPage.openWorkspace(workspaceName);
  await connectionModal.completeStep1('MongoDB');
  await connectionModal.fillConnectionName(connectionName);
  await connectionModal.selectConnectionStringTab();
  await connectionModal.fillConnectionString(fixture.url);
  await connectionModal.clickCreate();
  await connectionModal.expectConnectionRow(connectionName);
  await connectionModal.connectConnection(connectionName);

  const database = page.getByText(fixture.database, { exact: true }).first();
  await expect(database).toBeVisible({ timeout: 30_000 });

  const collection = page.getByText(COLLECTION, { exact: true }).first();
  if (!(await collection.isVisible().catch(() => false))) {
    await database.click();
  }
  await collection.click();
  await expect(page.locator('.ag-row[row-index="2"]').first()).toBeVisible({
    timeout: 30_000,
  });
}

function fieldPicker(page: Page) {
  return page
    .locator('button[role="combobox"]')
    .filter({ hasText: /^(_id|f_\w+|Select field)$/ })
    .first();
}

async function listedFields(page: Page) {
  await fieldPicker(page).click();
  const options = page.getByRole('option');
  await expect(options.first()).toBeVisible();
  const names = (await options.allInnerTexts()).map(name => name.trim());
  await page.keyboard.press('Escape');

  return names;
}

test.describe('MongoDB filter field list', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test.beforeAll(seedCollection);
  test.afterAll(dropCollection);

  test('keeps every field after a filter that matches nothing', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openCollection(page);

    // No cell shows a BSON value as a bare object.
    await expect(
      page.locator('.ag-cell').filter({ hasText: '[object Object]' })
    ).toHaveCount(0);

    await page.getByRole('button', { name: /⌘F/ }).first().click();
    expect(await listedFields(page)).toEqual(FIELDS);

    await fieldPicker(page).click();
    await page.getByRole('option', { name: 'f_string', exact: true }).click();
    await page.getByPlaceholder(/Value/).first().fill('__no_match__');
    await page
      .getByRole('button', { name: 'Apply', exact: true })
      .first()
      .click();
    await expect(page.getByText(/0-0 of 0/).first()).toBeVisible({
      timeout: 30_000,
    });

    // The empty result must not empty the list of fields to filter on.
    expect(await listedFields(page)).toEqual(FIELDS);
  });
});
