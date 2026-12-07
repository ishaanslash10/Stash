import { AccountRepository } from '@/data/repositories/accountRepository';
import { BudgetRepository } from '@/data/repositories/budgetRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { SettingsRepository } from '@/data/repositories/settingsRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { calculateTotalBalance } from '@/domain/calculations';
import {
  clearAllUserData,
  resetDatabaseToDemo,
  runMigrations,
  seedDefaultDataIfEmpty,
} from '../database';

jest.mock('expo-sqlite', () => ({}));

declare const require: (moduleName: string) => any;
const { DatabaseSync } = require('node:sqlite');

function createSqliteDb() {
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => {
      sqlite.exec(sql);
    },
    runAsync: async (sql: string, params: unknown[] = []) => {
      const result = sqlite.prepare(sql).run(...(params as (string | number | null)[]));
      return { changes: Number(result.changes) };
    },
    getAllAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).all(...(params as (string | number | null)[])),
    getFirstAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).get(...(params as (string | number | null)[])) ?? null,
    withTransactionAsync: async (operation: () => Promise<void>) => {
      sqlite.exec('BEGIN');
      try {
        await operation();
        sqlite.exec('COMMIT');
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
  return { sqlite, db };
}

describe('database migrations and production vs dev seeding', () => {
  const globalAny = globalThis as { __DEV__?: boolean };
  const originalDev = globalAny.__DEV__;

  afterEach(() => {
    if (originalDev === undefined) {
      delete globalAny.__DEV__;
    } else {
      globalAny.__DEV__ = originalDev;
    }
  });

  it('seeds clean ₹0 accounts and default categories with zero sample transactions/budgets when __DEV__ is false', async () => {
    globalAny.__DEV__ = false;
    const { sqlite, db } = createSqliteDb();
    try {
      await runMigrations(db as any);

      const accounts = await new AccountRepository(db as any).getAll(true);
      const categories = await new CategoryRepository(db as any).getAll();
      const transactions = await new TransactionRepository(db as any).getAll();
      const budgets = await new BudgetRepository(db as any).getAll();

      expect(accounts.map((a) => a.id)).toEqual(['acc-bank', 'acc-cash']);
      expect(accounts.every((a) => a.openingBalancePaise === 0)).toBe(true);
      expect(categories.map((c) => c.id).sort()).toEqual([
        'cat-bills',
        'cat-ent',
        'cat-food',
        'cat-health',
        'cat-other',
        'cat-salary',
        'cat-shopping',
        'cat-travel',
      ]);
      expect(transactions).toHaveLength(0);
      expect(budgets).toHaveLength(0);
      expect(calculateTotalBalance(accounts, transactions, [])).toBe(0);
      expect(await new SettingsRepository(db as any).get('auto_capture_enabled')).toBe('0');
    } finally {
      sqlite.close();
    }
  });

  it('seeds sample transactions, sample budgets, and sample balances when __DEV__ is true', async () => {
    globalAny.__DEV__ = true;
    const { sqlite, db } = createSqliteDb();
    try {
      await runMigrations(db as any);

      const accounts = await new AccountRepository(db as any).getAll(true);
      const transactions = await new TransactionRepository(db as any).getAll();
      const budgets = await new BudgetRepository(db as any).getAll();

      expect(accounts.map((a) => a.openingBalancePaise)).toEqual([2500000, 500000]);
      expect(budgets.map((b) => b.id).sort()).toEqual(['b-food', 'b-travel']);
      expect(transactions.map((t) => t.id).sort()).toEqual(['tx-food-1', 'tx-travel-1']);
    } finally {
      sqlite.close();
    }
  });

  it('resetDatabaseToDemo always restores sample data and clearAllUserData wipes all user rows cleanly', async () => {
    globalAny.__DEV__ = false;
    const { sqlite, db } = createSqliteDb();
    try {
      await runMigrations(db as any);
      expect(await new TransactionRepository(db as any).getAll()).toHaveLength(0);

      await resetDatabaseToDemo(db as any);
      expect(await new TransactionRepository(db as any).getAll()).toHaveLength(2);
      expect(await new BudgetRepository(db as any).getAll()).toHaveLength(2);

      await clearAllUserData(db as any);
      expect(await new AccountRepository(db as any).getAll(true)).toHaveLength(0);
      expect(await new TransactionRepository(db as any).getAll()).toHaveLength(0);
      expect(await new BudgetRepository(db as any).getAll()).toHaveLength(0);

      // Re-seeding explicitly without sample data preserves production clean start
      await seedDefaultDataIfEmpty(db as any, { includeSampleData: false });
      const freshAccounts = await new AccountRepository(db as any).getAll(true);
      expect(freshAccounts).toHaveLength(2);
      expect(freshAccounts.every((a) => a.openingBalancePaise === 0)).toBe(true);
    } finally {
      sqlite.close();
    }
  });
});
