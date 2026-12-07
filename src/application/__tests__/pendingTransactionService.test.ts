import { AccountRepository } from '@/data/repositories/accountRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { PendingTransactionRepository } from '@/data/repositories/pendingTransactionRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { calculateAccountBalance } from '@/domain/calculations';
import { PendingTransactionService } from '../pendingTransactionService';

declare const require: (moduleName: string) => { DatabaseSync: new (path: string) => any };
const { DatabaseSync } = require('node:sqlite');

function createFixture(options?: { omitBankAccount?: boolean }) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
      opening_balance_paise INTEGER NOT NULL DEFAULT 0, description TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE categories (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
      icon_name TEXT NOT NULL DEFAULT 'receipt', is_default INTEGER NOT NULL DEFAULT 0,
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
    CREATE TABLE pending_transactions (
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
    INSERT INTO accounts (id, name, type, opening_balance_paise) VALUES ('acc-cash', 'Cash Wallet', 'CASH', 50000);
    INSERT INTO categories (id, name, type, is_default) VALUES ('cat-food', 'Food', 'EXPENSE', 1);
    INSERT INTO categories (id, name, type, is_default) VALUES ('cat-salary', 'Salary', 'INCOME', 1);
    INSERT INTO categories (id, name, type, is_default) VALUES ('cat-other', 'Other', 'BOTH', 1);
  `);

  if (!options?.omitBankAccount) {
    sqlite.exec(`
      INSERT INTO accounts (id, name, type, opening_balance_paise)
      VALUES ('acc-bank', 'Primary Bank', 'BANK', 200000);
    `);
  }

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
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };

  const accountRepo = new AccountRepository(db as any);
  const categoryRepo = new CategoryRepository(db as any);
  const txRepo = new TransactionRepository(db as any);
  const pendingRepo = new PendingTransactionRepository(db as any, txRepo);
  const service = new PendingTransactionService(pendingRepo, accountRepo, categoryRepo);
  return { sqlite, accountRepo, txRepo, service };
}

describe('PendingTransactionService', () => {
  it('queues valid notification, defaults account to active BANK, and deduplicates cross-app SMS alert', async () => {
    const f = createFixture();
    const ts = Date.UTC(2026, 11, 6, 8, 1, 0);
    try {
      const first = await f.service.ingestNotification({
        sourcePackage: 'com.google.android.apps.nbu.paisa.user',
        text: 'Paid ₹250.00 to Swiggy',
        timestampMs: ts,
      });

      expect(first.outcome).toBe('queued');
      expect(first.item?.suggestedAccountId).toBe('acc-bank');
      expect(first.item?.suggestedCategoryId).toBe('cat-food');

      // Bank SMS alert for same payment within 5-minute window
      const dup = await f.service.ingestNotification({
        sourcePackage: 'HDFCBK',
        text: 'Rs.250.00 debited from A/c **1234 on 06-12-26 to VPA swiggy@okaxis',
        timestampMs: ts + 15_000,
      });
      expect(dup.outcome).toBe('duplicate');
      expect(await f.service.getPendingTransactions()).toHaveLength(1);

      // OTP ignored cleanly
      const ignored = await f.service.ingestNotification({
        sourcePackage: 'HDFCBK',
        text: 'Your OTP for transaction of Rs. 250 is 987654',
        timestampMs: ts + 20_000,
      });
      expect(ignored.outcome).toBe('ignored');
    } finally {
      f.sqlite.close();
    }
  });

  it('falls back to first active account when no BANK account exists', async () => {
    const f = createFixture({ omitBankAccount: true });
    try {
      const res = await f.service.ingestNotification({
        sourcePackage: 'com.phonepe.app',
        text: 'Paid ₹120 to Zomato',
        timestampMs: Date.UTC(2026, 11, 6, 9, 0, 0),
      });
      expect(res.outcome).toBe('queued');
      expect(res.item?.suggestedAccountId).toBe('acc-cash');
    } finally {
      f.sqlite.close();
    }
  });

  it('approving creates transaction and updates derived account balance', async () => {
    const f = createFixture();
    try {
      const queued = await f.service.ingestNotification({
        sourcePackage: 'com.google.android.apps.nbu.paisa.user',
        text: 'Paid ₹250.00 to Swiggy',
        timestampMs: Date.UTC(2026, 11, 6, 9, 0, 0),
      });

      const created = await f.service.approvePendingTransaction({
        pendingId: queued.item!.id,
        accountId: queued.item!.suggestedAccountId!,
        categoryId: queued.item!.suggestedCategoryId,
      });

      expect(created.type).toBe('EXPENSE');
      expect(created.amountPaise).toBe(25000);
      expect(await f.service.getPendingTransactions()).toHaveLength(0);

      const bankAccount = await f.accountRepo.getById('acc-bank');
      const txs = await f.txRepo.getAll();
      expect(calculateAccountBalance(bankAccount!, txs, [])).toBe(175000);
    } finally {
      f.sqlite.close();
    }
  });

  it('dismisses pending items without touching transactions and suppresses repeats', async () => {
    const f = createFixture();
    const ts = Date.UTC(2026, 11, 6, 9, 0, 0);
    try {
      const queued = await f.service.ingestNotification({
        sourcePackage: 'ICICIB',
        text: 'INR 15,000.00 credited to A/c XX5678',
        timestampMs: ts,
      });

      await f.service.dismissPendingTransaction(queued.item!.id);
      expect(await f.service.getPendingTransactions()).toHaveLength(0);
      expect(await f.txRepo.getAll()).toHaveLength(0);

      const replay = await f.service.ingestNotification({
        sourcePackage: 'ICICIB',
        text: 'INR 15,000.00 credited to A/c XX5678',
        timestampMs: ts + 30_000,
      });
      expect(replay.outcome).toBe('duplicate');
      expect(await f.service.getPendingTransactions()).toHaveLength(0);
    } finally {
      f.sqlite.close();
    }
  });

  it('ingests shared payment text via ingestSharedText with clear feedback for queued, duplicate, and unparsed text', async () => {
    const f = createFixture();
    try {
      const queued = await f.service.ingestSharedText(
        'Paid ₹350.00 to Swiggy Ref No 1122334455',
        'com.google.android.apps.nbu.paisa.user'
      );
      expect(queued.outcome).toBe('queued');
      expect(queued.item?.sourceApp).toBe('Google Pay');
      expect(queued.item?.parsedMerchant).toBe('Swiggy');
      expect(queued.item?.parsedAmountPaise).toBe(35000);
      expect(queued.feedback).toContain('Swiggy');
      expect(queued.feedback).toContain('350.00');

      const dup = await f.service.ingestSharedText(
        'Paid ₹350.00 to Swiggy Ref No 1122334455',
        'Share Sheet'
      );
      expect(dup.outcome).toBe('duplicate');
      expect(dup.feedback).toContain('Already captured');

      const otpIgnored = await f.service.ingestSharedText(
        'Your OTP for transaction of Rs. 500 is 123456'
      );
      expect(otpIgnored.outcome).toBe('ignored');
      expect(otpIgnored.feedback).toContain('Could not match a valid transaction');

      const emptyIgnored = await f.service.ingestSharedText('   ');
      expect(emptyIgnored.outcome).toBe('ignored');
      expect(emptyIgnored.feedback).toContain('No payment text found');
    } finally {
      f.sqlite.close();
    }
  });
});
