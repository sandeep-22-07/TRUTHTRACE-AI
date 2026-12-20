import { config } from '../config.ts';
import type { DatabaseAdapter } from './adapter.ts';
import { SqliteDatabaseAdapter } from './sqlite.ts';

let singletonAdapter: DatabaseAdapter | null = null;

/**
 * Creates a database adapter according to DB_DRIVER.
 * Passing an explicit sqlitePath enables isolated test databases.
 */
export function createDatabaseAdapter(sqlitePath?: string): DatabaseAdapter {
  if (config.dbDriver === 'postgres' && !sqlitePath) {
    throw new Error(
      'DB_DRIVER=postgres is configured, but PostgresDatabaseAdapter is not yet wired. ' +
        'See docs/POSTGRES_MIGRATION.md and src/server/db/migrations/001_initial_postgres.sql.',
    );
  }
  const adapter = new SqliteDatabaseAdapter(sqlitePath);
  adapter.init();
  return adapter;
}

export function getDb(): DatabaseAdapter {
  if (!singletonAdapter) {
    singletonAdapter = createDatabaseAdapter();
  }
  return singletonAdapter;
}

export function setDbForTesting(adapter: DatabaseAdapter | null): void {
  singletonAdapter = adapter;
}
