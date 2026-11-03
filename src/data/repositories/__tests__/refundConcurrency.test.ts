import { Refund } from '@/domain/models';
import { calculateMonthlySpending } from '@/domain/calculations';
import { RefundRepository } from '../refundRepository';
import { RefundService } from '@/application/refundService';

declare const require: (moduleName: string) => { DatabaseSync: new (path: string) => any };
const { DatabaseSync } = require('node:sqlite');

function createSqliteFixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, is_archived INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, amount_paise INTEGER NOT NULL,
      date TEXT NOT NULL, description TEXT NOT NULL, note TEXT,
      account_id TEXT NOT NULL, to_account_id TEXT, category_id TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE refunds (
      id TEXT PRIMARY KEY, original_expense_id TEXT NOT NULL,
      amount_paise INTEGER NOT NULL, destination_account_id TEXT NOT NULL,
      date TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL
    );
    INSERT INTO accounts VALUES ('bank', 'Bank', 0);
    INSERT INTO transactions VALUES (
      'expense', 'EXPENSE', 10000, '2026-10-20', 'Purchase', NULL,
      'bank', NULL, 'shopping', '2026-10-20', '2026-10-20'
    );
  `);

  // This adapter executes the repository's real SQL against SQLite. It keeps
  // the test independent of Expo's native module while exercising SQLite
  // statement atomicity and concurrent service requests.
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
  const repository = new RefundRepository(db as any);
  const service = new RefundService(
    repository,
    { getById: jest.fn().mockResolvedValue({
      id: 'expense', type: 'EXPENSE', amountPaise: 10000, date: '2026-10-20',
      description: 'Purchase', accountId: 'bank', categoryId: 'shopping',
    }) } as any,
    { getSelectableById: jest.fn().mockResolvedValue({ id: 'bank', isArchived: false }) } as any
  );

  return { sqlite, repository, service };
}

const refundParams = (amountPaise: number, date = '2026-11-02') => ({
  originalExpenseId: 'expense', amountPaise, destinationAccountId: 'bank', date,
});

describe('refund creation against SQLite', () => {
  let fixture: ReturnType<typeof createSqliteFixture>;

  beforeEach(() => {
    fixture = createSqliteFixture();
  });

  afterEach(() => fixture.sqlite.close());

  test('creates a refund within the remaining amount', async () => {
    await fixture.service.createRefund(refundParams(6000));
    expect(await fixture.repository.getByExpenseId('expense')).toHaveLength(1);
  });

  test('accepts a refund exactly equal to the remaining amount', async () => {
    await fixture.service.createRefund(refundParams(10000));
    expect(await fixture.repository.getByExpenseId('expense')).toHaveLength(1);
  });

  test('rejects a refund that exceeds the remaining amount without changing the database', async () => {
    await expect(fixture.service.createRefund(refundParams(10001))).rejects.toThrow(/maximum refundable amount/);
    expect(await fixture.repository.getByExpenseId('expense')).toHaveLength(0);
  });

  test('serializes concurrent refund attempts so the total cannot exceed the expense', async () => {
    const results = await Promise.allSettled([
      fixture.service.createRefund(refundParams(7000)),
      fixture.service.createRefund(refundParams(7000)),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const refunds = await fixture.repository.getByExpenseId('expense');
    expect(refunds.reduce((sum, refund) => sum + refund.amountPaise, 0)).toBe(7000);
  });

  test('a failed insert leaves no refund row', async () => {
    fixture.sqlite.exec(`CREATE TRIGGER reject_refund BEFORE INSERT ON refunds
      BEGIN SELECT RAISE(ABORT, 'insert blocked'); END;`);

    await expect(fixture.service.createRefund(refundParams(3000))).rejects.toThrow('insert blocked');
    expect(await fixture.repository.getByExpenseId('expense')).toHaveLength(0);
  });

  test('deleting a refund restores the available amount and keeps original-month accounting', async () => {
    const refund = await fixture.service.createRefund(refundParams(4000));
    await fixture.service.deleteRefund(refund.id);
    await fixture.service.createRefund(refundParams(10000));
    const refunds: Refund[] = await fixture.repository.getByExpenseId('expense');

    expect(refunds).toHaveLength(1);
    expect(calculateMonthlySpending([
      { id: 'expense', type: 'EXPENSE', amountPaise: 10000, date: '2026-10-20', description: 'Purchase', accountId: 'bank', createdAt: '', updatedAt: '' },
    ], refunds, '2026-10')).toBe(0);
    expect(calculateMonthlySpending([
      { id: 'expense', type: 'EXPENSE', amountPaise: 10000, date: '2026-10-20', description: 'Purchase', accountId: 'bank', createdAt: '', updatedAt: '' },
    ], refunds, '2026-11')).toBe(0);
  });
});
