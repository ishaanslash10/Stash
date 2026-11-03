import { Account } from '@/domain/models';
import { calculateAccountBalance, calculateTotalBalance } from '@/domain/calculations';
import { TransactionRepository } from '../transactionRepository';
import { TransactionService } from '@/application/transactionService';

declare const require: (moduleName: string) => { DatabaseSync: new (path: string) => any };
const { DatabaseSync } = require('node:sqlite');

function createFixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, is_archived INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, icon_name TEXT NOT NULL, is_default INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, amount_paise INTEGER NOT NULL,
      date TEXT NOT NULL, description TEXT NOT NULL, note TEXT,
      account_id TEXT NOT NULL, to_account_id TEXT, category_id TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id),
      FOREIGN KEY (to_account_id) REFERENCES accounts(id),
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );
    CREATE TABLE refunds (id TEXT PRIMARY KEY, original_expense_id TEXT NOT NULL, amount_paise INTEGER NOT NULL, destination_account_id TEXT NOT NULL, date TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
    INSERT INTO accounts (id, name) VALUES ('checking', 'Checking');
    INSERT INTO accounts (id, name) VALUES ('savings', 'Savings');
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
    withTransactionAsync: async (operation: () => Promise<void>) => {
      sqlite.exec('BEGIN');
      try { await operation(); sqlite.exec('COMMIT'); }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  const repository = new TransactionRepository(db as any);
  const checking: Account = { id: 'checking', name: 'Checking', type: 'BANK', openingBalancePaise: 0, isArchived: false, createdAt: '', updatedAt: '' };
  const savings: Account = { id: 'savings', name: 'Savings', type: 'SAVINGS', openingBalancePaise: 0, isArchived: false, createdAt: '', updatedAt: '' };
  const accountRepo = { getSelectableById: async (id: string) => id === checking.id ? checking : id === savings.id ? savings : null };
  const refundRepo = { getByExpenseId: async () => [] };
  return { sqlite, repository, service: new TransactionService(repository, accountRepo as any, refundRepo as any), checking, savings };
}

const income = {
  amountPaise: 10000, description: 'Salary', date: '2026-11-03', accountId: 'checking',
};

describe('income allocation against SQLite', () => {
  test('persists confirmed income and transfer together with correct balances', async () => {
    const f = createFixture();
    try {
      await f.service.createIncomeWithAllocation({ ...income, allocationAmountPaise: 2500, toAccountId: 'savings' });
      const transactions = await f.repository.getAll();

      expect(transactions.map((tx) => tx.type).sort()).toEqual(['INCOME', 'TRANSFER']);
      expect(calculateAccountBalance(f.checking, transactions, [])).toBe(7500);
      expect(calculateAccountBalance(f.savings, transactions, [])).toBe(2500);
      expect(calculateTotalBalance([f.checking, f.savings], transactions, [])).toBe(10000);
    } finally { f.sqlite.close(); }
  });

  test('rolls back income when the transfer insert fails', async () => {
    const f = createFixture();
    try {
      f.sqlite.exec(`CREATE TRIGGER fail_transfer BEFORE INSERT ON transactions
        WHEN NEW.type = 'TRANSFER' BEGIN SELECT RAISE(ABORT, 'transfer insert failed'); END;`);

      await expect(f.service.createIncomeWithAllocation({ ...income, allocationAmountPaise: 2500, toAccountId: 'savings' }))
        .rejects.toThrow('transfer insert failed');
      expect(await f.repository.getAll()).toHaveLength(0);
    } finally { f.sqlite.close(); }
  });

  test('normal income without allocation remains a single income transaction', async () => {
    const f = createFixture();
    try {
      await f.service.createIncome(income);
      const transactions = await f.repository.getAll();

      expect(transactions).toHaveLength(1);
      expect(transactions[0].type).toBe('INCOME');
      expect(calculateAccountBalance(f.checking, transactions, [])).toBe(10000);
      expect(calculateAccountBalance(f.savings, transactions, [])).toBe(0);
    } finally { f.sqlite.close(); }
  });
});
