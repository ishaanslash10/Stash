import { Account, Transaction } from '@/domain/models';
import { calculateTotalBalance } from '@/domain/calculations';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { FinancialDataLoader, FinancialDataSnapshot, mutateAndRefresh } from '../financialDataLoader';

declare const require: (moduleName: string) => { DatabaseSync: new (path: string) => any };
const { DatabaseSync } = require('node:sqlite');

function createFixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, is_archived INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, icon_name TEXT NOT NULL, is_default INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, amount_paise INTEGER NOT NULL,
      date TEXT NOT NULL, description TEXT NOT NULL, note TEXT,
      account_id TEXT NOT NULL, to_account_id TEXT, category_id TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE refunds (id TEXT PRIMARY KEY, original_expense_id TEXT NOT NULL, amount_paise INTEGER NOT NULL, destination_account_id TEXT NOT NULL, date TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
    INSERT INTO accounts (id, name) VALUES ('bank', 'Bank');
  `);
  const db = {
    runAsync: async (sql: string, params: unknown[] = []) => {
      const result = sqlite.prepare(sql).run(...(params as (string | number | null)[]));
      return { changes: Number(result.changes) };
    },
    getAllAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).all(...(params as (string | number | null)[])),
    getFirstAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).get(...(params as (string | number | null)[])) ?? null,
  };
  const transactions = new TransactionRepository(db as any);
  const account: Account = { id: 'bank', name: 'Bank', type: 'BANK', openingBalancePaise: 5000, isArchived: false, createdAt: '', updatedAt: '' };
  const load = async (): Promise<FinancialDataSnapshot> => {
    const loadedTransactions = await transactions.getAll();
    return {
      dashboard: {
        totalBalancePaise: calculateTotalBalance([account], loadedTransactions, []),
        monthlySpendingPaise: 0, monthlyIncomePaise: 0, budgets: [], recentTransactions: loadedTransactions,
      },
      accounts: [account], categories: [], transactions: loadedTransactions, refunds: [],
    };
  };
  return { sqlite, transactions, load, account };
}

const newIncome: Transaction = {
  id: 'income-1', type: 'INCOME', amountPaise: 2500, date: '2026-11-03',
  description: 'Pay', accountId: 'bank', createdAt: '', updatedAt: '',
};

describe('FinancialContext mutation and refresh integration', () => {
  test('successful mutation followed by refresh publishes the new database snapshot', async () => {
    const f = createFixture();
    const loader = new FinancialDataLoader();
    try {
      await loader.reload(f.load);
      await mutateAndRefresh(() => f.transactions.create(newIncome), () => loader.reload(f.load));

      expect(loader.getState().dashboard?.totalBalancePaise).toBe(7500);
      expect(loader.getState().transactions.map((tx) => tx.id)).toEqual(['income-1']);
      expect(loader.getState().refreshError).toBeNull();
    } finally { f.sqlite.close(); }
  });

  test('failed refresh rejects the mutation flow, preserves the prior snapshot, and exposes visible error state', async () => {
    const f = createFixture();
    const loader = new FinancialDataLoader();
    try {
      await loader.reload(f.load);
      await expect(mutateAndRefresh(
        () => f.transactions.create(newIncome),
        async () => loader.reload(async () => { throw new Error('Database reload failed'); })
      )).rejects.toThrow('Database reload failed');

      expect((await f.transactions.getAll()).map((tx) => tx.id)).toEqual(['income-1']);
      expect(loader.getState().dashboard?.totalBalancePaise).toBe(5000);
      expect(loader.getState().refreshError).toBe('Database reload failed');
      expect(loader.getState().isLoading).toBe(false);
    } finally { f.sqlite.close(); }
  });

  test('retry reloads committed data, clears the banner state, and resolves after recovery', async () => {
    const f = createFixture();
    const loader = new FinancialDataLoader();
    try {
      await loader.reload(f.load);
      await expect(mutateAndRefresh(
        () => f.transactions.create(newIncome),
        async () => loader.reload(async () => { throw new Error('Temporary failure'); })
      )).rejects.toThrow('Temporary failure');

      await loader.reload(f.load);
      expect(loader.getState().dashboard?.totalBalancePaise).toBe(7500);
      expect(loader.getState().refreshError).toBeNull();
      expect(loader.getState().isInitialized).toBe(true);
    } finally { f.sqlite.close(); }
  });
});
