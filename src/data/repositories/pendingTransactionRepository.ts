import { SQLiteDatabase } from 'expo-sqlite';
import {
  PendingTransaction,
  PendingTransactionStatus,
  PendingTransactionType,
  Transaction,
} from '@/domain/models';
import { TransactionRepository } from './transactionRepository';

interface PendingTransactionRow {
  id: string;
  fingerprint: string;
  status: string;
  source_app: string;
  source_package: string;
  raw_title: string | null;
  raw_text: string;
  parsed_amount_paise: number;
  parsed_type: string;
  parsed_merchant: string;
  detected_date: string;
  detected_at: string;
  suggested_category_id: string | null;
  suggested_account_id: string | null;
  approved_transaction_id: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapRowToPendingTransaction(row: PendingTransactionRow): PendingTransaction {
  return {
    id: row.id,
    fingerprint: row.fingerprint,
    status: row.status as PendingTransactionStatus,
    sourceApp: row.source_app,
    sourcePackage: row.source_package,
    rawTitle: row.raw_title || undefined,
    rawText: row.raw_text,
    parsedAmountPaise: row.parsed_amount_paise,
    parsedType: row.parsed_type as PendingTransactionType,
    parsedMerchant: row.parsed_merchant,
    detectedDate: row.detected_date,
    detectedAt: row.detected_at,
    suggestedCategoryId: row.suggested_category_id || undefined,
    suggestedAccountId: row.suggested_account_id || undefined,
    approvedTransactionId: row.approved_transaction_id || undefined,
    reviewedAt: row.reviewed_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PendingTransactionRepository {
  constructor(
    private db: SQLiteDatabase,
    private txRepo: TransactionRepository
  ) {}

  async getPending(): Promise<PendingTransaction[]> {
    const rows = await this.db.getAllAsync<PendingTransactionRow>(
      `SELECT * FROM pending_transactions
       WHERE status = 'pending'
       ORDER BY detected_at DESC, created_at DESC;`
    );
    return rows.map(mapRowToPendingTransaction);
  }

  async getById(id: string): Promise<PendingTransaction | null> {
    const row = await this.db.getFirstAsync<PendingTransactionRow>(
      'SELECT * FROM pending_transactions WHERE id = ?;',
      [id]
    );
    return row ? mapRowToPendingTransaction(row) : null;
  }

  async getByFingerprint(fingerprint: string): Promise<PendingTransaction | null> {
    const row = await this.db.getFirstAsync<PendingTransactionRow>(
      'SELECT * FROM pending_transactions WHERE fingerprint = ?;',
      [fingerprint]
    );
    return row ? mapRowToPendingTransaction(row) : null;
  }

  /** Inserts a pending notification row unless its canonical fingerprint already exists (even if approved or dismissed). */
  async enqueueIfNew(item: PendingTransaction): Promise<{ inserted: boolean; item: PendingTransaction }> {
    const result = await this.db.runAsync(
      `INSERT OR IGNORE INTO pending_transactions (
         id, fingerprint, status, source_app, source_package, raw_title, raw_text,
         parsed_amount_paise, parsed_type, parsed_merchant, detected_date, detected_at,
         suggested_category_id, suggested_account_id, approved_transaction_id, reviewed_at,
         created_at, updated_at
       ) VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?);`,
      [
        item.id,
        item.fingerprint,
        item.sourceApp,
        item.sourcePackage,
        item.rawTitle || null,
        item.rawText,
        item.parsedAmountPaise,
        item.parsedType,
        item.parsedMerchant,
        item.detectedDate,
        item.detectedAt,
        item.suggestedCategoryId || null,
        item.suggestedAccountId || null,
        item.createdAt,
        item.updatedAt,
      ]
    );

    if (result.changes > 0) {
      return { inserted: true, item };
    }

    const existing = await this.getByFingerprint(item.fingerprint);
    return { inserted: false, item: existing ?? item };
  }

  /**
   * Atomically marks a pending row `'approved'` (retaining its fingerprint for reboot dedup)
   * and persists the final Transaction into `transactions`.
   */
  async approveAtomically(pendingId: string, transaction: Transaction): Promise<void> {
    const now = new Date().toISOString();
    await this.db.withTransactionAsync(async () => {
      const claim = await this.db.runAsync(
        `UPDATE pending_transactions
         SET status = 'approved', reviewed_at = ?, updated_at = ?
         WHERE id = ? AND status = 'pending';`,
        [now, now, pendingId]
      );

      if (claim.changes === 0) {
        const existing = await this.getById(pendingId);
        if (!existing) {
          throw new Error(`Pending transaction ${pendingId} not found.`);
        }
        throw new Error(`Pending transaction ${pendingId} has already been ${existing.status}.`);
      }

      await this.txRepo.create(transaction);

      await this.db.runAsync(
        `UPDATE pending_transactions
         SET approved_transaction_id = ?
         WHERE id = ?;`,
        [transaction.id, pendingId]
      );
    });
  }

  /** Marks a pending row `'dismissed'` while keeping the row so duplicate OS notifications stay suppressed. */
  async dismiss(pendingId: string): Promise<void> {
    const now = new Date().toISOString();
    const result = await this.db.runAsync(
      `UPDATE pending_transactions
       SET status = 'dismissed', reviewed_at = ?, updated_at = ?
       WHERE id = ? AND status = 'pending';`,
      [now, now, pendingId]
    );

    if (result.changes > 0) return;

    const existing = await this.getById(pendingId);
    if (!existing) {
      throw new Error(`Pending transaction ${pendingId} not found.`);
    }
    throw new Error(`Pending transaction ${pendingId} has already been ${existing.status}.`);
  }
}
