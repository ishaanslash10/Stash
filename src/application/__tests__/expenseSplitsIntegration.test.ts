import { BudgetService } from '@/application/budgetService';
import { DashboardService } from '@/application/dashboardService';
import { PendingTransactionService } from '@/application/pendingTransactionService';
import { SplitService } from '@/application/splitService';
import { TransactionService } from '@/application/transactionService';
import { clearAllUserData, resetDatabaseToDemo, runMigrations } from '@/data/database';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { BudgetRepository } from '@/data/repositories/budgetRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { PendingTransactionRepository } from '@/data/repositories/pendingTransactionRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';
import { SplitRepository } from '@/data/repositories/splitRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { calculateAccountBalance } from '@/domain/calculations';
import {
  computeSplitShares,
  groupOpenSplitsByPerson,
  matchOpenSplitForPerson,
} from '@/domain/splitMatching';

jest.mock('expo-sqlite', () => ({}));

declare const require: (moduleName: string) => any;
const { DatabaseSync } = require('node:sqlite');

function createSqliteHarness() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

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

  const accountRepo = new AccountRepository(db as any);
  const categoryRepo = new CategoryRepository(db as any);
  const txRepo = new TransactionRepository(db as any);
  const refundRepo = new RefundRepository(db as any);
  const budgetRepo = new BudgetRepository(db as any);
  const splitRepo = new SplitRepository(db as any);
  const pendingRepo = new PendingTransactionRepository(db as any, txRepo);

  const budgetService = new BudgetService(
    budgetRepo,
    categoryRepo,
    txRepo,
    refundRepo,
    splitRepo
  );
  const dashboardService = new DashboardService(
    accountRepo,
    txRepo,
    refundRepo,
    categoryRepo,
    budgetService,
    splitRepo
  );
  const transactionService = new TransactionService(
    txRepo,
    accountRepo,
    refundRepo,
    splitRepo
  );
  const splitService = new SplitService(splitRepo);
  const pendingTransactionService = new PendingTransactionService(
    pendingRepo,
    accountRepo,
    categoryRepo,
    splitRepo
  );

  return {
    sqlite,
    db,
    accountRepo,
    categoryRepo,
    txRepo,
    refundRepo,
    budgetRepo,
    splitRepo,
    budgetService,
    dashboardService,
    transactionService,
    splitService,
    pendingTransactionService,
  };
}

describe('Expense splits and smart repayment matching integration', () => {
  const globalAny = globalThis as { __DEV__?: boolean };
  const originalDev = globalAny.__DEV__;

  beforeEach(() => {
    globalAny.__DEV__ = false;
  });

  afterEach(() => {
    if (originalDev === undefined) {
      delete globalAny.__DEV__;
    } else {
      globalAny.__DEV__ = originalDev;
    }
  });

  it('computes equal and custom shares accurately in integer paise', () => {
    expect(computeSplitShares({ totalAmountPaise: 50000, mode: 'equal' })).toEqual({
      friendShareAmountPaise: 25000,
      userShareAmountPaise: 25000,
    });

    const odd = computeSplitShares({ totalAmountPaise: 501, mode: 'equal' });
    expect(odd.friendShareAmountPaise).toBe(250);
    expect(odd.userShareAmountPaise).toBe(251);
    expect(odd.friendShareAmountPaise + odd.userShareAmountPaise).toBe(501);

    expect(
      computeSplitShares({
        totalAmountPaise: 100000,
        mode: 'custom',
        customFriendSharePaise: 70000,
      })
    ).toEqual({
      friendShareAmountPaise: 70000,
      userShareAmountPaise: 30000,
    });
  });

  it('rejects invalid split inputs before creating an expense', async () => {
    const { db, transactionService, txRepo } = createSqliteHarness();
    await runMigrations(db as any);

    await expect(
      transactionService.createExpense({
        amountPaise: 50000,
        description: 'Dinner',
        date: '2026-06-01',
        accountId: 'acc-bank',
        categoryId: 'cat-food',
        split: {
          personName: '   ',
          mode: 'equal',
        },
      })
    ).rejects.toThrow(/Person name/i);

    await expect(
      transactionService.createExpense({
        amountPaise: 50000,
        description: 'Dinner',
        date: '2026-06-01',
        accountId: 'acc-bank',
        categoryId: 'cat-food',
        split: {
          personName: 'Bhanu',
          mode: 'custom',
          friendShareAmountPaise: 60000,
        },
      })
    ).rejects.toThrow(/Friend's share/i);

    expect(await txRepo.getAll()).toHaveLength(0);
  });

  it('counts only user_share_amount in budgets and monthly spending while bank reflects full outflow', async () => {
    const {
      db,
      accountRepo,
      budgetService,
      dashboardService,
      transactionService,
      splitService,
    } = createSqliteHarness();
    await runMigrations(db as any);

    await budgetService.setBudget('cat-food', 50000, false);

    const bank = await accountRepo.getById('acc-bank');
    expect(bank).not.toBeNull();
    const initialBankPaise = bank!.openingBalancePaise;

    const expense = await transactionService.createExpense({
      amountPaise: 50000,
      description: 'Swiggy Dinner',
      date: '2026-06-05',
      accountId: 'acc-bank',
      categoryId: 'cat-food',
      split: {
        personName: 'Bhanu',
        mode: 'equal',
      },
    });

    const split = await splitService.getSplitForExpense(expense.id);
    expect(split).not.toBeNull();
    expect(split!.userShareAmountPaise).toBe(25000);
    expect(split!.friendShareAmountPaise).toBe(25000);
    expect(split!.status).toBe('open');

    const accountsWithBal = await accountRepo.getAll(true);
    const updatedTxs = await transactionService.getTransactions();
    const updatedBank = accountsWithBal.find((a) => a.id === 'acc-bank')!;
    expect(calculateAccountBalance(updatedBank, updatedTxs, [])).toBe(
      initialBankPaise - 50000
    );

    const dashboard = await dashboardService.getHomeDashboard('2026-06');
    expect(dashboard.monthlySpendingPaise).toBe(25000);

    const foodBudget = dashboard.budgets.find((b) => b.categoryId === 'cat-food')!;
    expect(foodBudget.spentPaise).toBe(25000);
    expect(foodBudget.remainingPaise).toBe(25000);
    expect(foodBudget.percentage).toBe(50);
    expect(foodBudget.isOverspent).toBe(false);
  });

  it('supports case-insensitive repayment matching, partial & full FIFO settlement, income exclusion, and deletion reversal', async () => {
    const { db, accountRepo, dashboardService, transactionService, splitService } =
      createSqliteHarness();
    await runMigrations(db as any);

    await transactionService.createExpense({
      amountPaise: 30000,
      description: 'Cab Airport',
      date: '2026-06-02',
      accountId: 'acc-bank',
      categoryId: 'cat-travel',
      split: {
        personName: 'Bhanu',
        mode: 'equal',
      },
    });

    await transactionService.createExpense({
      amountPaise: 25000,
      description: 'Coffee Snacks',
      date: '2026-06-04',
      accountId: 'acc-bank',
      categoryId: 'cat-food',
      split: {
        personName: '  bhanu ',
        mode: 'custom',
        friendShareAmountPaise: 10000,
      },
    });

    const allSplits = await splitService.getAllSplits();
    const allTxs = await transactionService.getTransactions();
    const summaries = groupOpenSplitsByPerson(allSplits, allTxs);
    expect(summaries).toHaveLength(1);
    expect(summaries[0].totalOwedPaise).toBe(25000);
    expect(summaries[0].openCount).toBe(2);

    expect(matchOpenSplitForPerson(['bhanu'], summaries)?.summary.personName).toBe('Bhanu');
    expect(matchOpenSplitForPerson(['UPI from BHANU'], summaries)?.summary.personKey).toBe(
      'bhanu'
    );
    expect(matchOpenSplitForPerson(['bhanu.sharma@okaxis'], summaries)?.summary.personKey).toBe(
      'bhanu'
    );
    expect(matchOpenSplitForPerson(['Salary', 'Swiggy'], summaries)).toBeNull();

    // Repay ₹200 -> settles first ₹150 split fully and ₹50 of second split
    const repayment1 = await transactionService.createIncome({
      amountPaise: 20000,
      description: 'Received from Bhanu',
      date: '2026-06-06',
      accountId: 'acc-bank',
      settleSplitPersonName: 'BHANU',
    });

    const dashAfterPartial = await dashboardService.getHomeDashboard('2026-06');
    expect(dashAfterPartial.monthlyIncomePaise).toBe(0);

    const openAfterPartial = groupOpenSplitsByPerson(
      await splitService.getAllSplits(),
      await transactionService.getTransactions()
    );
    expect(openAfterPartial).toHaveLength(1);
    expect(openAfterPartial[0].totalOwedPaise).toBe(5000);
    expect(openAfterPartial[0].items[0].split.status).toBe('partial');

    // Repay ₹150 (₹50 clears remaining split + ₹100 counts as personal income)
    await transactionService.createIncome({
      amountPaise: 15000,
      description: 'Bhanu extra payback',
      date: '2026-06-07',
      accountId: 'acc-bank',
      settleSplitPersonName: 'bhanu',
    });

    const dashAfterFull = await dashboardService.getHomeDashboard('2026-06');
    expect(dashAfterFull.monthlyIncomePaise).toBe(10000);
    expect(
      groupOpenSplitsByPerson(
        await splitService.getAllSplits(),
        await transactionService.getTransactions()
      )
    ).toHaveLength(0);

    const accounts = await accountRepo.getAll(true);
    const bank = accounts.find((a) => a.id === 'acc-bank')!;
    expect(calculateAccountBalance(bank, await transactionService.getTransactions(), [])).toBe(
      bank.openingBalancePaise - 30000 - 25000 + 20000 + 15000
    );

    // Deleting first repayment income reopens the ₹150 split and ₹50 of the partial split stays settled
    await transactionService.deleteTransaction(repayment1.id);
    const reopened = groupOpenSplitsByPerson(
      await splitService.getAllSplits(),
      await transactionService.getTransactions()
    );
    expect(reopened).toHaveLength(1);
    expect(reopened[0].totalOwedPaise).toBe(20000);
  });

  it('settles split when approving a pending income notification and supports manual Mark Settled & edit toggle-off', async () => {
    const {
      db,
      dashboardService,
      transactionService,
      pendingTransactionService,
      splitService,
    } = createSqliteHarness();
    await runMigrations(db as any);

    const exp1 = await transactionService.createExpense({
      amountPaise: 40000,
      description: 'Movie Tickets',
      date: '2026-06-10',
      accountId: 'acc-bank',
      categoryId: 'cat-ent',
      split: {
        personName: 'Rohan',
        mode: 'equal',
      },
    });

    const ingested = await pendingTransactionService.ingestNotification({
      sourcePackage: 'HDFCBK',
      title: 'HDFC Bank',
      text: 'Rs.200.00 credited to A/c **1234 from VPA rohan@okicici on 11-06-26',
      timestampMs: Date.UTC(2026, 5, 11, 12, 0, 0),
    });
    expect(ingested.outcome).toBe('queued');
    expect(ingested.item?.parsedType).toBe('INCOME');

    await pendingTransactionService.approvePendingTransaction({
      pendingId: ingested.item!.id,
      accountId: 'acc-bank',
      description: 'Rohan',
      date: '2026-06-11',
      settleSplitPersonName: 'rohan',
    });

    const dash = await dashboardService.getHomeDashboard('2026-06');
    expect(dash.monthlyIncomePaise).toBe(0);
    expect((await splitService.getSplitForExpense(exp1.id))?.status).toBe('settled');

    // Manual Mark Settled flow for another friend
    const exp2 = await transactionService.createExpense({
      amountPaise: 60000,
      description: 'Groceries',
      date: '2026-06-12',
      accountId: 'acc-bank',
      categoryId: 'cat-food',
      split: {
        personName: 'Aditi',
        mode: 'equal',
      },
    });
    const res = await splitService.markPersonSplitsSettled('aditi');
    expect(res.settledCount).toBe(1);
    expect(res.totalSettledPaise).toBe(30000);
    expect((await splitService.getSplitForExpense(exp2.id))?.status).toBe('settled');

    // Editing an expense removes split cleanly when split === null
    await transactionService.updateTransaction(exp2.id, {
      amountPaise: 60000,
      description: 'Groceries',
      date: '2026-06-12',
      accountId: 'acc-bank',
      categoryId: 'cat-food',
      split: null,
    });
    expect(await splitService.getSplitForExpense(exp2.id)).toBeNull();

    // Verify clear & demo reset leave tables clean
    await clearAllUserData(db as any);
    expect(await splitService.getAllSplits()).toEqual([]);
    await resetDatabaseToDemo(db as any);
    expect(await splitService.getAllSplits()).toEqual([]);
  });

  it('migrates cleanly from v3 database schema to v4 while preserving existing transactions', async () => {
    const { sqlite, db, txRepo, splitRepo } = createSqliteHarness();

    // Build authentic v3 schema state prior to Migration 4
    sqlite.exec(`
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        opening_balance_paise INTEGER NOT NULL DEFAULT 0,
        description TEXT,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        icon_name TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE custom_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'both',
        created_at TEXT NOT NULL
      );
      CREATE TABLE transactions (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        amount_paise INTEGER NOT NULL,
        date TEXT NOT NULL,
        description TEXT NOT NULL,
        note TEXT,
        account_id TEXT NOT NULL,
        to_account_id TEXT,
        category_id TEXT,
        custom_category_id TEXT,
        custom_category_name TEXT,
        specific_label TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE refunds (
        id TEXT PRIMARY KEY,
        original_expense_id TEXT NOT NULL,
        amount_paise INTEGER NOT NULL,
        destination_account_id TEXT NOT NULL,
        date TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE budgets (
        id TEXT PRIMARY KEY,
        category_id TEXT NOT NULL,
        custom_category_id TEXT,
        custom_category_name TEXT,
        unique_key TEXT NOT NULL UNIQUE,
        monthly_limit_paise INTEGER NOT NULL,
        rollover_enabled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE pending_transactions (
        id TEXT PRIMARY KEY,
        fingerprint TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL,
        source_app TEXT NOT NULL,
        source_package TEXT NOT NULL,
        raw_title TEXT,
        raw_text TEXT NOT NULL,
        parsed_amount_paise INTEGER NOT NULL,
        parsed_type TEXT NOT NULL,
        parsed_merchant TEXT NOT NULL,
        detected_date TEXT NOT NULL,
        detected_at TEXT NOT NULL,
        suggested_category_id TEXT,
        suggested_account_id TEXT,
        approved_transaction_id TEXT,
        reviewed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      INSERT INTO schema_migrations (version, applied_at) VALUES (1, datetime('now'));
      INSERT INTO schema_migrations (version, applied_at) VALUES (2, datetime('now'));
      INSERT INTO schema_migrations (version, applied_at) VALUES (3, datetime('now'));

      INSERT INTO accounts (id, name, type, opening_balance_paise, is_archived, created_at, updated_at)
      VALUES ('acc-bank', 'Bank', 'BANK', 100000, 0, '2026-06-01T00:00:00Z', '2026-06-01T00:00:00Z');
      INSERT INTO categories (id, name, type, icon_name, is_default, created_at, updated_at)
      VALUES ('cat-food', 'Food', 'EXPENSE', 'restaurant-outline', 1, '2026-06-01T00:00:00Z', '2026-06-01T00:00:00Z');
      INSERT INTO transactions (
        id, type, amount_paise, date, description, account_id, category_id, created_at, updated_at
      ) VALUES (
        'tx-legacy-1', 'EXPENSE', 25000, '2026-06-01', 'Legacy Lunch', 'acc-bank', 'cat-food',
        '2026-06-01T10:00:00Z', '2026-06-01T10:00:00Z'
      );
    `);

    await runMigrations(db as any);

    const applied = sqlite
      .prepare('SELECT version FROM schema_migrations ORDER BY version ASC;')
      .all()
      .map((r: { version: number }) => r.version);
    expect(applied).toEqual([1, 2, 3, 4]);

    const txCols = sqlite
      .prepare('PRAGMA table_info(transactions);')
      .all()
      .map((c: { name: string }) => c.name);
    expect(txCols).toEqual(
      expect.arrayContaining(['settled_split_id', 'split_settled_amount_paise'])
    );

    const splitTable = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'expense_splits';")
      .get();
    expect(splitTable?.name).toBe('expense_splits');

    const loadedTxs = await txRepo.getAll();
    expect(loadedTxs).toHaveLength(1);
    expect(loadedTxs[0].id).toBe('tx-legacy-1');
    expect(loadedTxs[0].splitSettledAmountPaise).toBeUndefined();
    expect(await splitRepo.getAll()).toEqual([]);
  });
});
