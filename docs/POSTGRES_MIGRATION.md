# PostgreSQL Migration Guide

TRUTHTRACE AI currently initializes with embedded **SQLite** (`DB_DRIVER=sqlite`) so it runs locally with zero paid cloud resources or external billing setup.

All backend routes and services talk exclusively to the `DatabaseAdapter` interface in `src/server/db/adapter.ts`. No route handler imports `better-sqlite3` directly.

## Steps to Upgrade to PostgreSQL

1. Install `pg` and `@types/pg`.
2. Apply `src/server/db/migrations/001_initial_postgres.sql` to your PostgreSQL instance.
3. Implement `PostgresDatabaseAdapter` in `src/server/db/postgres.ts` adhering to `DatabaseAdapter` from `src/server/db/adapter.ts`.
4. Update `createDatabaseAdapter()` in `src/server/db/index.ts` to instantiate `PostgresDatabaseAdapter` when `DB_DRIVER=postgres`.
5. Configure `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` in your runtime environment (never commit credentials).
6. Migrate existing records via `GET /api/account/export` or a parameterized ETL script reading from SQLite and inserting into PostgreSQL.
