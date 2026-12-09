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

  // Migration 2: Pending captured notifications queue
  if (!appliedVersions.has(2)) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS pending_transactions (
          id TEXT PRIMARY KEY,
          fingerprint TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
          source_app TEXT NOT NULL,
          source_package TEXT NOT NULL,
          raw_title TEXT,
          raw_text TEXT NOT NULL,
          parsed_amount_paise INTEGER NOT NULL CHECK (parsed_amount_paise > 0),
          parsed_type TEXT NOT NULL CHECK (parsed_type IN ('EXPENSE', 'INCOME')),
          parsed_merchant TEXT NOT NULL,
          detected_date TEXT NOT NULL,
          detected_at TEXT NOT NULL,
          suggested_category_id TEXT,
          suggested_account_id TEXT,
          approved_transaction_id TEXT,
          reviewed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (suggested_category_id) REFERENCES categories (id) ON DELETE SET NULL,
          FOREIGN KEY (suggested_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
          FOREIGN KEY (approved_transaction_id) REFERENCES transactions (id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_pending_transactions_status_detected
          ON pending_transactions (status, detected_at DESC);

        INSERT INTO schema_migrations (version, applied_at)
        VALUES (2, datetime('now'));
      `);
    });
  }

  // Migration 3: Custom categories & optional transaction/budget custom labels
  if (!appliedVersions.has(3)) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS custom_categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'both' CHECK (type IN ('expense', 'income', 'both')),
          created_at TEXT NOT NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_custom_categories_name_nocase
          ON custom_categories (LOWER(TRIM(name)));

        ALTER TABLE transactions ADD COLUMN custom_category_id TEXT;
        ALTER TABLE transactions ADD COLUMN custom_category_name TEXT;
        ALTER TABLE transactions ADD COLUMN specific_label TEXT;

        CREATE TABLE IF NOT EXISTS budgets_v3 (
          id TEXT PRIMARY KEY,
          category_id TEXT NOT NULL,
          custom_category_id TEXT,
          custom_category_name TEXT,
          budget_key TEXT NOT NULL UNIQUE,
          monthly_limit_paise INTEGER NOT NULL,
          rollover_enabled INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (category_id) REFERENCES categories (id)
        );

        INSERT INTO budgets_v3 (
          id,
          category_id,
          custom_category_id,
          custom_category_name,
          budget_key,
          monthly_limit_paise,
          rollover_enabled,
          created_at,
          updated_at
        )
        SELECT
          id,
          category_id,
          NULL,
          NULL,
          category_id,
          monthly_limit_paise,
          rollover_enabled,
          created_at,
          updated_at
        FROM budgets;

        DROP TABLE budgets;
        ALTER TABLE budgets_v3 RENAME TO budgets;

        INSERT INTO schema_migrations (version, applied_at)
        VALUES (3, datetime('now'));
      `);
    });
  }

  // Migration 4: Split expenses & smart repayment matching
  if (!appliedVersions.has(4)) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS expense_splits (
          id TEXT PRIMARY KEY,
          expense_transaction_id TEXT NOT NULL UNIQUE,
          person_name TEXT NOT NULL,
          person_contact_id TEXT,
          total_amount INTEGER NOT NULL CHECK (total_amount > 0),
          friend_share_amount INTEGER NOT NULL CHECK (friend_share_amount > 0),
          user_share_amount INTEGER NOT NULL CHECK (user_share_amount >= 0),
          settled_amount INTEGER NOT NULL DEFAULT 0 CHECK (settled_amount >= 0),
          status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'settled')),
          created_at TEXT NOT NULL,
          settled_at TEXT,
          FOREIGN KEY (expense_transaction_id) REFERENCES transactions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_expense_splits_status
          ON expense_splits (status, created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_expense_splits_person_nocase
          ON expense_splits (LOWER(TRIM(person_name)));

        CREATE TABLE IF NOT EXISTS split_repayments (
          id TEXT PRIMARY KEY,
          income_transaction_id TEXT NOT NULL,
          expense_split_id TEXT NOT NULL,
          amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
          created_at TEXT NOT NULL,
          FOREIGN KEY (income_transaction_id) REFERENCES transactions (id) ON DELETE CASCADE,
          FOREIGN KEY (expense_split_id) REFERENCES expense_splits (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_split_repayments_income
          ON split_repayments (income_transaction_id);

        CREATE INDEX IF NOT EXISTS idx_split_repayments_split
          ON split_repayments (expense_split_id);

        ALTER TABLE transactions ADD COLUMN settled_split_id TEXT;
        ALTER TABLE transactions ADD COLUMN split_settled_amount_paise INTEGER NOT NULL DEFAULT 0;

        INSERT INTO schema_migrations (version, applied_at)
        VALUES (4, datetime('now'));
      `);
    });
  }

  // Check if starter data should be seeded
  await seedDefaultDataIfEmpty(db);
}

export async function seedDefaultDataIfEmpty(
  db: SQLite.SQLiteDatabase,
  options?: { includeSampleData?: boolean }
): Promise<void> {
  const includeSampleData =
    options?.includeSampleData ?? (typeof __DEV__ !== 'undefined' && __DEV__);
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

      // 2. Starter accounts (₹0 in production; sample opening balances in __DEV__ / demo reset)
      await db.runAsync(
        `INSERT INTO accounts (id, name, type, opening_balance_paise, description, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?);`,
        [
          'acc-bank',
          'Primary Bank',
          'BANK',
          includeSampleData ? 2500000 : 0,
          'Main checking account',
          now,
          now,
        ]
      );

      await db.runAsync(
        `INSERT INTO accounts (id, name, type, opening_balance_paise, description, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?);`,
        [
          'acc-cash',
          'Cash Wallet',
          'CASH',
          includeSampleData ? 500000 : 0,
          'Physical cash in hand',
          now,
          now,
        ]
      );

      if (includeSampleData) {
        // 3. Starter demo budgets (Food: ₹5,000, Travel: ₹2,000)
        await db.runAsync(
          `INSERT INTO budgets (id, category_id, budget_key, monthly_limit_paise, rollover_enabled, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?);`,
          ['b-food', 'cat-food', 'cat-food', 500000, now, now]
        );

        await db.runAsync(
          `INSERT INTO budgets (id, category_id, budget_key, monthly_limit_paise, rollover_enabled, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?);`,
          ['b-travel', 'cat-travel', 'cat-travel', 200000, now, now]
        );

        // 4. Starter demo transactions
        await db.runAsync(
          `INSERT INTO transactions (id, type, amount_paise, date, description, note, account_id, to_account_id, category_id, created_at, updated_at)
           VALUES (?, 'EXPENSE', ?, ?, ?, ?, ?, NULL, ?, ?, ?);`,
          ['tx-food-1', 320000, today, 'Weekly Groceries & Dinner', 'Sample food expense', 'acc-bank', 'cat-food', now, now]
        );

        await db.runAsync(
          `INSERT INTO transactions (id, type, amount_paise, date, description, note, account_id, to_account_id, category_id, created_at, updated_at)
           VALUES (?, 'EXPENSE', ?, ?, ?, ?, ?, NULL, ?, ?, ?);`,
          ['tx-travel-1', 120000, today, 'Metro & Fuel', 'Sample travel expense', 'acc-bank', 'cat-travel', now, now]
        );
      }

      // Initial settings
      await db.runAsync(
        `INSERT OR REPLACE INTO settings (key, value) VALUES ('currency', 'INR');`
      );
      await db.runAsync(
        `INSERT OR IGNORE INTO settings (key, value) VALUES ('auto_capture_enabled', '0');`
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
      DELETE FROM split_repayments;
      DELETE FROM expense_splits;
      DELETE FROM pending_transactions;
      DELETE FROM refunds;
      DELETE FROM transactions;
      DELETE FROM budgets;
      DELETE FROM custom_categories;
      DELETE FROM categories;
      DELETE FROM accounts;
      DELETE FROM settings;
    `);
  });
  await seedDefaultDataIfEmpty(db, { includeSampleData: true });
}

/**
 * Destructive clear: deletes all user data but keeps schema intact
 */
export async function clearAllUserData(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM split_repayments;
      DELETE FROM expense_splits;
      DELETE FROM pending_transactions;
      DELETE FROM refunds;
      DELETE FROM transactions;
      DELETE FROM budgets;
      DELETE FROM custom_categories;
      DELETE FROM accounts;
      DELETE FROM categories;
    `);
  });
}
