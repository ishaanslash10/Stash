import { Category, Transaction } from '@/domain/models';
import { CategoryRepository } from '../categoryRepository';
import { RefundRepository } from '../refundRepository';
import { TransactionRepository } from '../transactionRepository';
import { RefundService } from '@/application/refundService';

declare const require: (moduleName: string) => { DatabaseSync: new (path: string) => any };
const { DatabaseSync } = require('node:sqlite');

function createFixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'BANK',
      opening_balance_paise INTEGER NOT NULL DEFAULT 0, description TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE categories (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
      icon_name TEXT NOT NULL DEFAULT 'tag', is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, amount_paise INTEGER NOT NULL,
      date TEXT NOT NULL, description TEXT NOT NULL, note TEXT,
      account_id TEXT NOT NULL, to_account_id TEXT, category_id TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id),
      FOREIGN KEY (to_account_id) REFERENCES accounts(id),
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );
    CREATE TABLE refunds (
      id TEXT PRIMARY KEY, original_expense_id TEXT NOT NULL,
      amount_paise INTEGER NOT NULL, destination_account_id TEXT NOT NULL,
      date TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL,
      FOREIGN KEY (original_expense_id) REFERENCES transactions(id) ON DELETE CASCADE,
      FOREIGN KEY (destination_account_id) REFERENCES accounts(id)
    );
    CREATE TABLE budgets (category_id TEXT PRIMARY KEY);
    INSERT INTO accounts (id, name) VALUES ('bank', 'Bank');
    INSERT INTO accounts (id, name, type) VALUES ('savings', 'Savings', 'SAVINGS');
    INSERT INTO categories (id, name, type) VALUES ('food', 'Food', 'EXPENSE');
    INSERT INTO categories (id, name, type) VALUES ('salary', 'Salary', 'INCOME');
    INSERT INTO categories (id, name, type) VALUES ('both', 'Other', 'BOTH');
    INSERT INTO transactions (id, type, amount_paise, date, description, account_id, category_id, created_at, updated_at)
      VALUES ('expense', 'EXPENSE', 10000, '2026-10-20', 'Purchase', 'bank', 'food', '', '');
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
      try {
        await operation();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return {
    sqlite,
    db,
    categories: new CategoryRepository(db as any),
    transactions: new TransactionRepository(db as any),
    refunds: new RefundRepository(db as any),
  };
}

const expenseTx: Transaction = {
  id: 'expense', type: 'EXPENSE', amountPaise: 10000, date: '2026-10-20',
  description: 'Purchase', accountId: 'bank', categoryId: 'food', createdAt: '', updatedAt: '',
};

const retypedCategory: Category = {
  id: 'food', name: 'Food', type: 'INCOME', iconName: 'tag', isDefault: false, createdAt: '', updatedAt: 'new',
};

describe('financial write guards against SQLite', () => {
  test('category change is blocked if an incompatible transaction already exists', async () => {
    const f = createFixture();
    try {
      await expect(f.categories.update(retypedCategory)).rejects.toThrow(/existing expense transaction/);
      expect((await f.categories.getById('food'))?.type).toBe('EXPENSE');
      expect((await f.transactions.getById('expense'))?.categoryId).toBe('food');
    } finally { f.sqlite.close(); }
  });

  test('transaction insert is blocked if an incompatible category change already committed', async () => {
    const f = createFixture();
    try {
      await f.transactions.delete('expense');
      await f.categories.update(retypedCategory);
      await expect(f.transactions.create({ ...expenseTx, id: 'new-expense' }))
        .rejects.toThrow(/Expense category not found or invalid/);
      expect(await f.transactions.getById('new-expense')).toBeNull();
    } finally { f.sqlite.close(); }
  });

  test('simultaneous category change and expense insert settle in a compatible order', async () => {
    const f = createFixture();
    try {
      await f.transactions.delete('expense');
      const results = await Promise.allSettled([
        f.categories.update(retypedCategory),
        f.transactions.create({ ...expenseTx, id: 'racing-expense' }),
      ]);
      const storedCategory = await f.categories.getById('food');
      const storedTransaction = await f.transactions.getById('racing-expense');

      expect(results.filter((result) => result.status === 'fulfilled').length).toBe(1);
      expect(storedCategory?.type === 'INCOME' ? storedTransaction : storedCategory?.type).toBe(
        storedCategory?.type === 'INCOME' ? null : 'EXPENSE'
      );
      if (storedTransaction) expect(storedCategory?.type).toBe('EXPENSE');
    } finally { f.sqlite.close(); }
  });

  test('transaction reassignment is blocked if the destination category changed type', async () => {
    const f = createFixture();
    try {
      await f.transactions.delete('expense');
      await f.transactions.create({ ...expenseTx, id: 'other-expense', categoryId: 'both' });
      await f.categories.update(retypedCategory);
      await expect(f.transactions.update({ ...expenseTx, id: 'other-expense', categoryId: 'food' }))
        .rejects.toThrow(/Expense category not found or invalid/);
      expect((await f.transactions.getById('other-expense'))?.categoryId).toBe('both');
    } finally { f.sqlite.close(); }
  });

  test('expense reduction cannot race below an already inserted refund total', async () => {
    const f = createFixture();
    try {
      await f.refunds.create({
        id: 'refund-8k', originalExpenseId: 'expense', amountPaise: 8000,
        destinationAccountId: 'bank', date: '2026-11-01', createdAt: '',
      });
      await expect(f.transactions.update({ ...expenseTx, amountPaise: 7000 }))
        .rejects.toThrow(/below already refunded total/);
      expect((await f.transactions.getById('expense'))?.amountPaise).toBe(10000);
    } finally { f.sqlite.close(); }
  });

  test('simultaneous refund and expense reduction never leave refunds above the expense', async () => {
    const f = createFixture();
    try {
      const service = new RefundService(
        f.refunds,
        f.transactions,
        { getSelectableById: async () => ({ id: 'bank', isArchived: false }) } as any
      );
      const results = await Promise.allSettled([
        service.createRefund({ originalExpenseId: 'expense', amountPaise: 8000, destinationAccountId: 'bank', date: '2026-11-01' }),
        f.transactions.update({ ...expenseTx, amountPaise: 5000 }),
      ]);
      const currentExpense = await f.transactions.getById('expense');
      const refunds = await f.refunds.getByExpenseId('expense');

      expect(results.filter((result) => result.status === 'fulfilled').length).toBe(1);
      expect(refunds.reduce((sum, refund) => sum + refund.amountPaise, 0)).toBeLessThanOrEqual(currentExpense!.amountPaise);
    } finally { f.sqlite.close(); }
  });

  test('refund insert cannot exceed an expense amount that was already reduced', async () => {
    const f = createFixture();
    try {
      await f.transactions.update({ ...expenseTx, amountPaise: 5000 });
      const service = new RefundService(
        f.refunds,
        f.transactions,
        { getSelectableById: async () => ({ id: 'bank', isArchived: false }) } as any
      );
      await expect(service.createRefund({
        originalExpenseId: 'expense', amountPaise: 8000,
        destinationAccountId: 'bank', date: '2026-11-01',
      })).rejects.toThrow(/maximum refundable amount/);
      expect(await f.refunds.getByExpenseId('expense')).toHaveLength(0);
      expect((await f.transactions.getById('expense'))?.amountPaise).toBe(5000);
    } finally { f.sqlite.close(); }
  });

  test('refund insert rechecks destination archival after service validation', async () => {
    const f = createFixture();
    try {
      const activeLookup = { getSelectableById: async () => ({ id: 'bank', isArchived: false }) };
      const racingRefundRepository = Object.create(f.refunds) as RefundRepository;
      racingRefundRepository.getByExpenseId = async (id: string) => {
          const rows = await f.refunds.getByExpenseId(id);
          f.sqlite.prepare('UPDATE accounts SET is_archived = 1 WHERE id = ?').run('bank');
          return rows;
        };
      const service = new RefundService(racingRefundRepository, f.transactions, activeLookup as any);

      await expect(service.createRefund({
        originalExpenseId: 'expense', amountPaise: 2000,
        destinationAccountId: 'bank', date: '2026-11-01',
      })).rejects.toThrow(/not found or archived/);
      expect(await f.refunds.getByExpenseId('expense')).toHaveLength(0);
    } finally { f.sqlite.close(); }
  });

  test('expense deletion succeeds when no refunds are linked', async () => {
    const f = createFixture();
    try {
      await f.transactions.delete('expense');
      expect(await f.transactions.getById('expense')).toBeNull();
    } finally { f.sqlite.close(); }
  });

  test('expense deletion is rejected at the SQL write boundary when refunds exist', async () => {
    const f = createFixture();
    try {
      await f.refunds.create({
        id: 'linked-refund', originalExpenseId: 'expense', amountPaise: 2500,
        destinationAccountId: 'bank', date: '2026-11-01', createdAt: '',
      });
      await expect(f.transactions.delete('expense')).rejects.toThrow(/delete the refunds first/);
      expect(await f.transactions.getById('expense')).not.toBeNull();
      expect(await f.refunds.getByExpenseId('expense')).toHaveLength(1);
    } finally { f.sqlite.close(); }
  });

  test('refund-first ordering preserves the refund and blocks expense deletion', async () => {
    const f = createFixture();
    try {
      await f.refunds.create({
        id: 'refund-first', originalExpenseId: 'expense', amountPaise: 2500,
        destinationAccountId: 'bank', date: '2026-11-01', createdAt: '',
      });
      await expect(f.transactions.delete('expense')).rejects.toThrow(/delete the refunds first/);
      expect(await f.transactions.getById('expense')).not.toBeNull();
      expect(await f.refunds.getByExpenseId('expense')).toHaveLength(1);
    } finally { f.sqlite.close(); }
  });

  test('expense-first ordering rejects a later refund instead of cascading it away', async () => {
    const f = createFixture();
    try {
      await f.transactions.delete('expense');
      await expect(f.refunds.create({
        id: 'refund-after-delete', originalExpenseId: 'expense', amountPaise: 2500,
        destinationAccountId: 'bank', date: '2026-11-01', createdAt: '',
      })).rejects.toThrow(/Original expense .* not found/);
      expect(await f.transactions.getById('expense')).toBeNull();
      expect(await f.refunds.getByExpenseId('expense')).toHaveLength(0);
    } finally { f.sqlite.close(); }
  });

  test('competing refund insert and expense delete never silently cascade-delete a new refund', async () => {
    const f = createFixture();
    try {
      const results = await Promise.allSettled([
        f.refunds.create({
          id: 'racing-refund', originalExpenseId: 'expense', amountPaise: 2500,
          destinationAccountId: 'bank', date: '2026-11-01', createdAt: '',
        }),
        f.transactions.delete('expense'),
      ]);
      const expense = await f.transactions.getById('expense');
      const refunds = await f.refunds.getByExpenseId('expense');
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      if (expense) {
        expect(refunds).toHaveLength(1);
      } else {
        expect(refunds).toHaveLength(0);
      }
    } finally { f.sqlite.close(); }
  });

  test('income and expense inserts reject archived accounts in their SQL writes', async () => {
    const f = createFixture();
    try {
      f.sqlite.prepare('UPDATE accounts SET is_archived = 1 WHERE id = ?').run('bank');
      await expect(f.transactions.create({
        ...expenseTx, id: 'archived-expense',
      })).rejects.toThrow(/archived/);
      await expect(f.transactions.create({
        ...expenseTx, id: 'archived-income', type: 'INCOME', categoryId: 'salary',
      })).rejects.toThrow(/archived/);
      expect(await f.transactions.getById('archived-expense')).toBeNull();
      expect(await f.transactions.getById('archived-income')).toBeNull();
    } finally { f.sqlite.close(); }
  });

  test('transfers reject an archived source or destination in their SQL writes', async () => {
    for (const archivedId of ['bank', 'savings']) {
      const f = createFixture();
      try {
        f.sqlite.prepare('UPDATE accounts SET is_archived = 1 WHERE id = ?').run(archivedId);
        await expect(f.transactions.create({
          id: `transfer-${archivedId}`, type: 'TRANSFER', amountPaise: 1000,
          date: '2026-11-01', description: 'Move', accountId: 'bank', toAccountId: 'savings',
          createdAt: '', updatedAt: '',
        })).rejects.toThrow(/archived/);
        expect(await f.transactions.getById(`transfer-${archivedId}`)).toBeNull();
      } finally { f.sqlite.close(); }
    }
  });

  test('atomic income allocation rejects the complete batch if either account is archived', async () => {
    const f = createFixture();
    try {
      f.sqlite.prepare('UPDATE accounts SET is_archived = 1 WHERE id = ?').run('savings');
      await expect(f.transactions.createAtomically([
        {
          id: 'allocation-income', type: 'INCOME', amountPaise: 5000,
          date: '2026-11-01', description: 'Pay', accountId: 'bank', categoryId: 'salary',
          createdAt: '', updatedAt: '',
        },
        {
          id: 'allocation-transfer', type: 'TRANSFER', amountPaise: 1000,
          date: '2026-11-01', description: 'Allocation', accountId: 'bank', toAccountId: 'savings',
          createdAt: '', updatedAt: '',
        },
      ])).rejects.toThrow(/archived/);
      expect(await f.transactions.getById('allocation-income')).toBeNull();
      expect(await f.transactions.getById('allocation-transfer')).toBeNull();
    } finally { f.sqlite.close(); }
  });

  test('transaction edits reject newly archived accounts but preserve unchanged archived links', async () => {
    const f = createFixture();
    try {
      f.sqlite.prepare('UPDATE accounts SET is_archived = 1 WHERE id = ?').run('savings');
      await expect(f.transactions.update({ ...expenseTx, accountId: 'savings' }))
        .rejects.toThrow(/archived/);
      expect((await f.transactions.getById('expense'))?.accountId).toBe('bank');

      f.sqlite.prepare('UPDATE accounts SET is_archived = 1 WHERE id = ?').run('bank');
      await expect(f.transactions.update({ ...expenseTx, description: 'Edited while archived' }))
        .resolves.toBeUndefined();
      expect((await f.transactions.getById('expense'))?.description).toBe('Edited while archived');
    } finally { f.sqlite.close(); }
  });

  test('transfer edits may retain both linked accounts after they are archived', async () => {
    const f = createFixture();
    try {
      const transfer: Transaction = {
        id: 'existing-transfer', type: 'TRANSFER', amountPaise: 1000,
        date: '2026-10-21', description: 'Move', accountId: 'bank', toAccountId: 'savings',
        createdAt: '', updatedAt: '',
      };
      await f.transactions.create(transfer);
      f.sqlite.exec('UPDATE accounts SET is_archived = 1;');
      await expect(f.transactions.update({ ...transfer, description: 'Edited transfer' }))
        .resolves.toBeUndefined();
      expect((await f.transactions.getById(transfer.id))?.description).toBe('Edited transfer');
    } finally { f.sqlite.close(); }
  });
});
