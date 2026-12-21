import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

const SCHEMA_VERSION = 2;
let databasePromise: Promise<SQLiteDatabase> | undefined;

async function migrate(database: SQLiteDatabase): Promise<void> {
  await database.withExclusiveTransactionAsync(async (transaction) => {
    const row = await transaction.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (!row || row.user_version < 0 || row.user_version > SCHEMA_VERSION) {
      throw new Error(`Unsupported database version: ${row?.user_version}`);
    }

    if (row.user_version === 0) {
      await transaction.execAsync(`
        CREATE TABLE receipts (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL,
          currency_code TEXT NOT NULL,
          total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
          data_json TEXT NOT NULL
        );
        CREATE INDEX receipts_created_at_idx ON receipts (created_at DESC, id DESC);
        PRAGMA user_version = 1;
      `);
    }

    if (row.user_version < 2) {
      await transaction.execAsync(`
        ALTER TABLE receipts ADD COLUMN updated_at TEXT;
        PRAGMA user_version = 2;
      `);
    }
  });
}

async function initializeDatabase(): Promise<SQLiteDatabase> {
  const database = await openDatabaseAsync('splitit.db');
  try {
    await migrate(database);
    return database;
  } catch (error) {
    await database.closeAsync();
    throw error;
  }
}

export function getDatabase(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = initializeDatabase().catch((cause) => {
      databasePromise = undefined;
      throw new Error('DATABASE_INIT_FAILED', { cause });
    });
  }
  return databasePromise;
}
