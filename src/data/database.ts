import * as SQLite from 'expo-sqlite';

const DB_NAME = 'stash_local.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = (async () => {
    try {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA foreign_keys = ON;');
      await runMigrations(db);
      dbInstance = db;
      return db;
    } catch (error) {
      dbPromise = null;
      throw error;
    }
  })();

  return dbPromise;
}

export async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  // 1. Create migration table if not exists
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const rows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC;'
  );
  const appliedVersions = new Set(rows.map((r) => r.version));

  // Migration 1: Initial Schema
  if (!appliedVersions.has(1)) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS accounts (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          opening_balance_paise INTEGER NOT NULL DEFAULT 0,
          description TEXT,
          is_archived INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          icon_name TEXT NOT NULL,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          date TEXT NOT NULL,
          description TEXT NOT NULL,
          note TEXT,
          account_id TEXT NOT NULL,
          to_account_id TEXT,
          category_id TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (account_id) REFERENCES accounts (id),
          FOREIGN KEY (to_account_id) REFERENCES accounts (id),
          FOREIGN KEY (category_id) REFERENCES categories (id)
        );

        CREATE TABLE IF NOT EXISTS refunds (
          id TEXT PRIMARY KEY,
          original_expense_id TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          destination_account_id TEXT NOT NULL,
          date TEXT NOT NULL,
          note TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY (original_expense_id) REFERENCES transactions (id) ON DELETE CASCADE,
          FOREIGN KEY (destination_account_id) REFERENCES accounts (id)
        );

        CREATE TABLE IF NOT EXISTS budgets (
          id TEXT PRIMARY KEY,
          category_id TEXT NOT NULL UNIQUE,
          monthly_limit_paise INTEGER NOT NULL,
          rollover_enabled INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (category_id) REFERENCES categories (id)
        );

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        INSERT INTO schema_migrations (version, applied_at)
        VALUES (1, datetime('now'));
      `);
    });
  }

  // Check if starter data should be seeded
  await seedDefaultDataIfEmpty(db);
}

export async function seedDefaultDataIfEmpty(db: SQLite.SQLiteDatabase): Promise<void> {
  const catCount = await db.getFirstAsync<{ count: number }>(
    'SELECT count(*) as count FROM categories;'
  );

  if (!catCount || catCount.count === 0) {
    const now = new Date().toISOString();
    const local = new Date();
    const today = `${local.getFullYear()}-${String(local.getMonth()+1).padStart(2,'0')}-${String(local.getDate()).padStart(2,'0')}`;

    await db.withTransactionAsync(async () => {
      // 1. Starter categories
      const starterCategories = [
        { id: 'cat-food', name: 'Food', type: 'EXPENSE', iconName: 'restaurant-outline' },
        { id: 'cat-travel', name: 'Travel', type: 'EXPENSE', iconName: 'car-outline' },
        { id: 'cat-shopping', name: 'Shopping', type: 'EXPENSE', iconName: 'cart-outline' },
        { id: 'cat-bills', name: 'Bills', type: 'EXPENSE', iconName: 'receipt-outline' },
        { id: 'cat-health', name: 'Health', type: 'EXPENSE', iconName: 'medkit-outline' },
        { id: 'cat-ent', name: 'Entertainment', type: 'EXPENSE', iconName: 'film-outline' },
        { id: 'cat-salary', name: 'Salary', type: 'INCOME', iconName: 'cash-outline' },
        { id: 'cat-other', name: 'Other', type: 'BOTH', iconName: 'ellipsis-horizontal-outline' },
      ];

      for (const cat of starterCategories) {
        await db.runAsync(
          `INSERT INTO categories (id, name, type, icon_name, is_default, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?);`,
          [cat.id, cat.name, cat.type, cat.iconName, now, now]
        );
      }

      // 2. Starter accounts
      await db.runAsync(
        `INSERT INTO accounts (id, name, type, opening_balance_paise, description, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?);`,
        ['acc-bank', 'Primary Bank', 'BANK', 2500000, 'Main checking account', now, now]
      );

      await db.runAsync(
        `INSERT INTO accounts (id, name, type, opening_balance_paise, description, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?);`,
        ['acc-cash', 'Cash Wallet', 'CASH', 500000, 'Physical cash in hand', now, now]
      );

      // 3. Starter budgets (Food: ₹5,000, Travel: ₹2,000)
      await db.runAsync(
        `INSERT INTO budgets (id, category_id, monthly_limit_paise, rollover_enabled, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, ?);`,
        ['b-food', 'cat-food', 500000, now, now]
      );

      await db.runAsync(
        `INSERT INTO budgets (id, category_id, monthly_limit_paise, rollover_enabled, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, ?);`,
        ['b-travel', 'cat-travel', 200000, now, now]
      );

      // 4. Starter transactions matching the design's sample state
      // Food expense: ₹3,200
      await db.runAsync(
        `INSERT INTO transactions (id, type, amount_paise, date, description, note, account_id, to_account_id, category_id, created_at, updated_at)
         VALUES (?, 'EXPENSE', ?, ?, ?, ?, ?, NULL, ?, ?, ?);`,
        ['tx-food-1', 320000, today, 'Weekly Groceries & Dinner', 'Sample food expense', 'acc-bank', 'cat-food', now, now]
      );

      // Travel expense: ₹1,200
      await db.runAsync(
        `INSERT INTO transactions (id, type, amount_paise, date, description, note, account_id, to_account_id, category_id, created_at, updated_at)
         VALUES (?, 'EXPENSE', ?, ?, ?, ?, ?, NULL, ?, ?, ?);`,
        ['tx-travel-1', 120000, today, 'Metro & Fuel', 'Sample travel expense', 'acc-bank', 'cat-travel', now, now]
      );

      // Initial settings
      await db.runAsync(
        `INSERT OR REPLACE INTO settings (key, value) VALUES ('currency', 'INR');`
      );
    });
  }
}

/**
 * Reset database to clean starter demo state
 */
export async function resetDatabaseToDemo(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM refunds;
      DELETE FROM transactions;
      DELETE FROM budgets;
      DELETE FROM categories;
      DELETE FROM accounts;
      DELETE FROM settings;
    `);
  });
  await seedDefaultDataIfEmpty(db);
}

/**
 * Destructive clear: deletes all user data but keeps schema intact
 */
export async function clearAllUserData(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM refunds;
      DELETE FROM transactions;
      DELETE FROM budgets;
      DELETE FROM accounts;
      DELETE FROM categories;
    `);
  });
}
