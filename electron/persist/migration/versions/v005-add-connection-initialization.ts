import type { Knex } from 'knex';

/** Stores a connection's Initialization SQL config as JSON. */
export async function up(knex: Knex): Promise<void> {
  const hasColumn = await knex.schema.hasColumn(
    'connections',
    'initialization'
  );

  if (hasColumn) {
    return;
  }

  await knex.schema.alterTable('connections', table => {
    table.text('initialization').nullable();
  });
}
