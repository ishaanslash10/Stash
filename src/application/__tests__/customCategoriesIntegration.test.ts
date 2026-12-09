import { BudgetService } from '@/application/budgetService';
import { CustomCategoryService } from '@/application/customCategoryService';
import { DashboardService } from '@/application/dashboardService';
import { TransactionService } from '@/application/transactionService';
import { runMigrations } from '@/data/database';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { BudgetRepository } from '@/data/repositories/budgetRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { CustomCategoryRepository } from '@/data/repositories/customCategoryRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import {
  buildSelectableCategoryOptions,
  resolveCategorySelectionForSave,
} from '@/domain/categoryOptions';

jest.mock('expo-sqlite', () => ({}));

declare const require: (moduleName: string) => any;
const { DatabaseSync } = require('node:sqlite');

function createSqliteFixture() {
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

  const accountRepo = new AccountRepository(db as any);
  const categoryRepo = new CategoryRepository(db as any);
  const customCategoryRepo = new CustomCategoryRepository(db as any);
  const txRepo = new TransactionRepository(db as any);
  const refundRepo = new RefundRepository(db as any);
  const budgetRepo = new BudgetRepository(db as any);

  const customCategoryService = new CustomCategoryService(customCategoryRepo);
  const transactionService = new TransactionService(txRepo, accountRepo, refundRepo);
  const budgetService = new BudgetService(budgetRepo, categoryRepo, txRepo, refundRepo);
  const dashboardService = new DashboardService(
    accountRepo,
    txRepo,
    refundRepo,
    categoryRepo,
    budgetService
  );

  return {
    sqlite,
    db,
    categoryRepo,
    customCategoryRepo,
    txRepo,
    budgetRepo,
    customCategoryService,
    transactionService,
    budgetService,
    dashboardService,
  };
}

describe('Custom categories and "Other" specific labels integration', () => {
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

  it('persists custom categories in SQLite and deduplicates case-insensitively with trimming', async () => {
    const f = createSqliteFixture();
    try {
      await runMigrations(f.db as any);

      const first = await f.customCategoryService.findOrCreate({
        name: '  Hostel Mess  ',
        type: 'expense',
      });
      const second = await f.customCategoryService.findOrCreate({
        name: 'hostel mess',
        type: 'expense',
      });
      const third = await f.customCategoryService.findOrCreate({
        name: 'HOSTEL MESS',
        type: 'income',
      });

      expect(first.name).toBe('Hostel Mess');
      expect(second.id).toBe(first.id);
      expect(third.id).toBe(first.id);
      expect(third.type).toBe('both');
      expect(await f.customCategoryService.getCustomCategories()).toHaveLength(1);
    } finally {
      f.sqlite.close();
    }
  });

  it('falls back cleanly to standard "Other" when custom category input is blank while keeping optional specific label', async () => {
    const f = createSqliteFixture();
    try {
      await runMigrations(f.db as any);
      const categories = await f.categoryRepo.getAll();
      const options = buildSelectableCategoryOptions({
        categories,
        customCategories: [],
        mode: 'expense',
      });

      const resolvedPlain = resolveCategorySelectionForSave({
        selectedOptionKey: 'cat-other',
        options,
        customCategoryInput: '   ',
        specificLabelInput: '',
        mode: 'expense',
      });
      expect(resolvedPlain).toEqual({
        categoryId: 'cat-other',
        specificLabel: undefined,
      });

      const resolvedWithSpecific = resolveCategorySelectionForSave({
        selectedOptionKey: 'cat-other',
        options,
        customCategoryInput: '  Other ',
        specificLabelInput: '  Bhanu  ',
        mode: 'expense',
      });
      expect(resolvedWithSpecific).toEqual({
        categoryId: 'cat-other',
        specificLabel: 'Bhanu',
      });

      const tx = await f.transactionService.createExpense({
        amountPaise: 25000,
        description: 'Snacks',
        date: '2026-12-09',
        accountId: 'acc-bank',
        categoryId: resolvedWithSpecific.categoryId,
        specificLabel: resolvedWithSpecific.specificLabel,
      });

      expect(tx.categoryId).toBe('cat-other');
      expect(tx.customCategoryName).toBeUndefined();
      expect(tx.specificLabel).toBe('Bhanu');
      expect(await f.customCategoryService.getCustomCategories()).toHaveLength(0);
    } finally {
      f.sqlite.close();
    }
  });

  it('supports separate custom category budgets, cross-mode selectable chips, search, and safe deletion preserving history', async () => {
    const f = createSqliteFixture();
    try {
      await runMigrations(f.db as any);

      const messCat = await f.customCategoryService.findOrCreate({
        name: 'Hostel Mess',
        type: 'both',
      });
      const festCat = await f.customCategoryService.findOrCreate({
        name: 'College Fest',
        type: 'both',
      });

      const categories = await f.categoryRepo.getAll();
      const customCategories = await f.customCategoryService.getCustomCategories();

      // Saved custom categories appear in Expense, Income, and Budget option sets
      expect(
        buildSelectableCategoryOptions({ categories, customCategories, mode: 'expense' }).map((o) => o.label)
      ).toEqual(expect.arrayContaining(['Hostel Mess', 'College Fest', 'Other']));
      expect(
        buildSelectableCategoryOptions({ categories, customCategories, mode: 'income' }).map((o) => o.label)
      ).toEqual(expect.arrayContaining(['Hostel Mess', 'College Fest', 'Other']));
      expect(
        buildSelectableCategoryOptions({ categories, customCategories, mode: 'budget' }).map((o) => o.label)
      ).toEqual(expect.arrayContaining(['Hostel Mess', 'College Fest', 'Other']));

      // Create separate budgets on standard "Other", "Hostel Mess", and "College Fest"
      await f.budgetService.setBudget('cat-other', 100000, false);
      await f.budgetService.setBudget('cat-other', 300000, true, {
        customCategoryId: messCat.id,
        customCategoryName: messCat.name,
      });
      await f.budgetService.setBudget('cat-other', 150000, false, {
        customCategoryId: festCat.id,
        customCategoryName: festCat.name,
      });

      // Record expenses under standard "Other" and "Hostel Mess" with a specific store/person
      const messTx = await f.transactionService.createExpense({
        amountPaise: 120000,
        description: 'Monthly Tiffin',
        date: '2026-12-09',
        accountId: 'acc-bank',
        categoryId: 'cat-other',
        customCategoryId: messCat.id,
        customCategoryName: messCat.name,
        specificLabel: 'Sharma Store',
      });

      await f.transactionService.createExpense({
        amountPaise: 40000,
        description: 'Misc Stationery',
        date: '2026-12-09',
        accountId: 'acc-cash',
        categoryId: 'cat-other',
        specificLabel: 'Bhanu',
      });

      // Income using saved custom category
      await f.transactionService.createIncome({
        amountPaise: 50000,
        description: 'Fest Refund',
        date: '2026-12-09',
        accountId: 'acc-bank',
        categoryId: 'cat-other',
        customCategoryId: festCat.id,
        customCategoryName: festCat.name,
        specificLabel: 'Organizing Committee',
      });

      // Budget progress isolates spending accurately per custom category
      const dashBeforeDelete = await f.dashboardService.getHomeDashboard('2026-12');
      const messProgress = dashBeforeDelete.budgets.find((b) => b.categoryName === 'Hostel Mess');
      const otherProgress = dashBeforeDelete.budgets.find((b) => b.categoryName === 'Other');
      const festProgress = dashBeforeDelete.budgets.find((b) => b.categoryName === 'College Fest');

      expect(messProgress?.spentPaise).toBe(120000);
      expect(messProgress?.effectiveLimitPaise).toBe(300000);
      expect(otherProgress?.spentPaise).toBe(40000);
      expect(festProgress?.spentPaise).toBe(0);

      // Home recent transactions include custom category name and specific store/person label
      const recentMess = dashBeforeDelete.recentTransactions.find((t) => t.id === messTx.id);
      expect(recentMess?.categoryName).toBe('Hostel Mess');
      expect(recentMess?.specificLabel).toBe('Sharma Store');

      // Search finds transactions by custom category name or specific store/person
      expect(await f.txRepo.getAll({ searchQuery: 'Sharma Store' })).toHaveLength(1);
      expect(await f.txRepo.getAll({ searchQuery: 'Hostel Mess' })).toHaveLength(1);

      // Deleting custom category removes chip without breaking historical transactions or budgets
      await f.customCategoryService.deleteCustomCategory(messCat.id);
      expect(
        (await f.customCategoryService.getCustomCategories()).map((c) => c.name)
      ).toEqual(['College Fest']);

      const dashAfterDelete = await f.dashboardService.getHomeDashboard('2026-12');
      const messBudgetAfter = dashAfterDelete.budgets.find((b) => b.categoryName === 'Hostel Mess');
      const messTxAfter = dashAfterDelete.recentTransactions.find((t) => t.id === messTx.id);

      expect(messBudgetAfter?.spentPaise).toBe(120000);
      expect(messTxAfter?.categoryName).toBe('Hostel Mess');
      expect(messTxAfter?.specificLabel).toBe('Sharma Store');

      // Switching transaction away from Other/custom clears custom metadata cleanly
      await f.transactionService.updateTransaction(messTx.id, {
        amountPaise: 120000,
        description: 'Monthly Tiffin',
        date: '2026-12-09',
        accountId: 'acc-bank',
        categoryId: 'cat-food',
      });
      const updatedTx = await f.txRepo.getById(messTx.id);
      expect(updatedTx?.categoryId).toBe('cat-food');
      expect(updatedTx?.customCategoryId).toBeUndefined();
      expect(updatedTx?.customCategoryName).toBeUndefined();
      expect(updatedTx?.specificLabel).toBeUndefined();
    } finally {
      f.sqlite.close();
    }
  });

  it('migrates an existing v2 database to v3 without losing pre-existing budgets or transactions', async () => {
    const f = createSqliteFixture();
    try {
      // Simulate pre-existing v2 schema with a Food budget and expense
      await f.db.execAsync(`
        CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
        CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, opening_balance_paise INTEGER NOT NULL DEFAULT 0, description TEXT, is_archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, icon_name TEXT NOT NULL, is_default INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE transactions (id TEXT PRIMARY KEY, type TEXT NOT NULL, amount_paise INTEGER NOT NULL, date TEXT NOT NULL, description TEXT NOT NULL, note TEXT, account_id TEXT NOT NULL, to_account_id TEXT, category_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE refunds (id TEXT PRIMARY KEY, original_expense_id TEXT NOT NULL, amount_paise INTEGER NOT NULL, destination_account_id TEXT NOT NULL, date TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
        CREATE TABLE budgets (id TEXT PRIMARY KEY, category_id TEXT NOT NULL UNIQUE, monthly_limit_paise INTEGER NOT NULL, rollover_enabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE pending_transactions (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, status TEXT NOT NULL, source_app TEXT NOT NULL, source_package TEXT NOT NULL, raw_title TEXT, raw_text TEXT NOT NULL, parsed_amount_paise INTEGER NOT NULL, parsed_type TEXT NOT NULL, parsed_merchant TEXT NOT NULL, detected_date TEXT NOT NULL, detected_at TEXT NOT NULL, suggested_category_id TEXT, suggested_account_id TEXT, approved_transaction_id TEXT, reviewed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

        INSERT INTO schema_migrations (version, applied_at) VALUES (1, '2026-01-01'), (2, '2026-01-01');
        INSERT INTO accounts VALUES ('acc-bank', 'Primary Bank', 'BANK', 100000, NULL, 0, '2026-01-01', '2026-01-01');
        INSERT INTO categories VALUES ('cat-food', 'Food', 'EXPENSE', 'restaurant-outline', 1, '2026-01-01', '2026-01-01');
        INSERT INTO categories VALUES ('cat-other', 'Other', 'BOTH', 'ellipsis-horizontal-outline', 1, '2026-01-01', '2026-01-01');
        INSERT INTO budgets VALUES ('b-food', 'cat-food', 500000, 1, '2026-01-01', '2026-01-01');
        INSERT INTO transactions VALUES ('tx-1', 'EXPENSE', 25000, '2026-12-01', 'Lunch', NULL, 'acc-bank', NULL, 'cat-food', '2026-12-01', '2026-12-01');
      `);

      await runMigrations(f.db as any);

      const progress = await f.budgetService.getBudgetProgressForMonth('2026-12');
      expect(progress).toHaveLength(1);
      expect(progress[0].categoryName).toBe('Food');
      expect(progress[0].spentPaise).toBe(25000);

      // And custom categories can be added right alongside the migrated v2 budget
      const mess = await f.customCategoryService.findOrCreate({ name: 'Hostel Mess' });
      await f.budgetService.setBudget('cat-other', 200000, false, {
        customCategoryId: mess.id,
        customCategoryName: mess.name,
      });
      expect(await f.budgetRepo.getAll()).toHaveLength(2);
    } finally {
      f.sqlite.close();
    }
  });
});
