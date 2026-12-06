import { PendingTransaction, Transaction } from '@/domain/models';
import { TransactionRepository } from '../transactionRepository';
import { PendingTransactionRepository } from '../pendingTransactionRepository';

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
    INSERT INTO accounts (id, name, type) VALUES ('acc-bank', 'Primary Bank', 'BANK');
    INSERT INTO categories (id, name, type) VALUES ('cat-food', 'Food', 'EXPENSE');
    INSERT INTO categories (id, name, type) VALUES ('cat-salary', 'Salary', 'INCOME');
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
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };

  const txRepo = new TransactionRepository(db as any);
  const repo = new PendingTransactionRepository(db as any, txRepo);
  return { sqlite, txRepo, repo };
}

function makePending(overrides: Partial<PendingTransaction> = {}): PendingTransaction {
  return {
    id: 'pend-1',
    fingerprint: 'EXPENSE|25000|swiggy|1000',
    status: 'pending',
    sourceApp: 'Google Pay',
    sourcePackage: 'com.google.android.apps.nbu.paisa.user',
    rawText: 'Paid ₹250.00 to Swiggy',
    parsedAmountPaise: 25000,
    parsedType: 'EXPENSE',
    parsedMerchant: 'Swiggy',
    detectedDate: '2026-12-06',
    detectedAt: '2026-12-06T06:00:00.000Z',
    suggestedCategoryId: 'cat-food',
    suggestedAccountId: 'acc-bank',
    createdAt: '2026-12-06T06:00:00.000Z',
    updatedAt: '2026-12-06T06:00:00.000Z',
    ...overrides,
  };
}

describe('PendingTransactionRepository', () => {
  it('enqueues unique notifications and suppresses duplicate fingerprints across pending, approved, and dismissed states', async () => {
    const f = createFixture();
    try {
      const first = await f.repo.enqueueIfNew(makePending());
      expect(first.inserted).toBe(true);

      // Duplicate bank SMS with same canonical fingerprint while still pending
      const dupPending = await f.repo.enqueueIfNew(
        makePending({ id: 'pend-2', sourceApp: 'HDFC Bank', sourcePackage: 'HDFCBK' })
      );
      expect(dupPending.inserted).toBe(false);
      expect(dupPending.item.id).toBe('pend-1');
      expect((await f.repo.getPending()).length).toBe(1);

      // Dismiss row and ensure fingerprint stays retained & suppressed
      await f.repo.dismiss('pend-1');
      expect(await f.repo.getPending()).toHaveLength(0);
      const stored = await f.repo.getById('pend-1');
      expect(stored?.status).toBe('dismissed');

      const redeliveredAfterDismiss = await f.repo.enqueueIfNew(
        makePending({ id: 'pend-3', rawText: 'Re-delivered after reboot' })
      );
      expect(redeliveredAfterDismiss.inserted).toBe(false);
      expect(redeliveredAfterDismiss.item.status).toBe('dismissed');
      expect(await f.repo.getPending()).toHaveLength(0);
    } finally {
      f.sqlite.close();
    }
  });

  it('approves atomically into transactions and keeps approved row for reboot suppression', async () => {
    const f = createFixture();
    try {
      await f.repo.enqueueIfNew(makePending());
      const tx: Transaction = {
        id: 'tx-exp-1',
        type: 'EXPENSE',
        amountPaise: 25000,
        date: '2026-12-06',
        description: 'Swiggy',
        accountId: 'acc-bank',
        categoryId: 'cat-food',
        createdAt: '2026-12-06T06:01:00.000Z',
        updatedAt: '2026-12-06T06:01:00.000Z',
      };

      await f.repo.approveAtomically('pend-1', tx);

      const savedTx = await f.txRepo.getById('tx-exp-1');
      expect(savedTx?.description).toBe('Swiggy');
      const approvedRow = await f.repo.getById('pend-1');
      expect(approvedRow?.status).toBe('approved');
      expect(approvedRow?.approvedTransactionId).toBe('tx-exp-1');
      expect(await f.repo.getPending()).toHaveLength(0);

      // Re-approving rejects and does not insert another transaction
      await expect(f.repo.approveAtomically('pend-1', { ...tx, id: 'tx-exp-2' })).rejects.toThrow(
        'already been approved'
      );

      // Re-delivered notification with same fingerprint stays suppressed
      const replay = await f.repo.enqueueIfNew(makePending({ id: 'pend-replay' }));
      expect(replay.inserted).toBe(false);
    } finally {
      f.sqlite.close();
    }
  });

  it('rolls back pending status cleanly if transaction write fails category/account guard', async () => {
    const f = createFixture();
    try {
      await f.repo.enqueueIfNew(makePending());
      const badTx: Transaction = {
        id: 'tx-bad',
        type: 'EXPENSE',
        amountPaise: 25000,
        date: '2026-12-06',
        description: 'Swiggy',
        accountId: 'acc-bank',
        categoryId: 'cat-salary', // INCOME category invalid for EXPENSE
        createdAt: '2026-12-06T06:01:00.000Z',
        updatedAt: '2026-12-06T06:01:00.000Z',
      };

      await expect(f.repo.approveAtomically('pend-1', badTx)).rejects.toThrow('Expense category');
      expect((await f.repo.getById('pend-1'))?.status).toBe('pending');
      expect(await f.txRepo.getAll()).toHaveLength(0);
    } finally {
      f.sqlite.close();
    }
  });
});
