import { SQLiteDatabase } from 'expo-sqlite';
import { Refund } from '@/domain/models';

interface RefundRow {
  id: string;
  original_expense_id: string;
  amount_paise: number;
  destination_account_id: string;
  date: string;
  note: string | null;
  created_at: string;
}

function mapRowToRefund(row: RefundRow): Refund {
  return {
    id: row.id,
    originalExpenseId: row.original_expense_id,
    amountPaise: row.amount_paise,
    destinationAccountId: row.destination_account_id,
    date: row.date,
    note: row.note || undefined,
    createdAt: row.created_at,
  };
}

export class RefundRepository {
  constructor(private db: SQLiteDatabase) {}

  async getAll(): Promise<Refund[]> {
    const rows = await this.db.getAllAsync<RefundRow>(
      'SELECT * FROM refunds ORDER BY date DESC, created_at DESC;'
    );
    return rows.map(mapRowToRefund);
  }

  async getByExpenseId(expenseId: string): Promise<Refund[]> {
    const rows = await this.db.getAllAsync<RefundRow>(
      'SELECT * FROM refunds WHERE original_expense_id = ? ORDER BY date DESC;',
      [expenseId]
    );
    return rows.map(mapRowToRefund);
  }

  async getById(id: string): Promise<Refund | null> {
    const row = await this.db.getFirstAsync<RefundRow>(
      'SELECT * FROM refunds WHERE id = ?;',
      [id]
    );
    return row ? mapRowToRefund(row) : null;
  }

  async create(refund: Refund): Promise<void> {
    // The refundable-balance check is part of the INSERT statement itself, so
    // simultaneous requests cannot both spend the same remaining amount.
    const result = await this.db.runAsync(
      `INSERT INTO refunds (id, original_expense_id, amount_paise, destination_account_id, date, note, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ?
       WHERE EXISTS (
         SELECT 1
         FROM transactions AS expense
         WHERE expense.id = ?
           AND expense.type = 'EXPENSE'
           AND ? <= expense.amount_paise - COALESCE(
             (SELECT SUM(existing.amount_paise)
              FROM refunds AS existing
              WHERE existing.original_expense_id = expense.id),
             0
           )
       )
         AND EXISTS (
           SELECT 1 FROM accounts
           WHERE id = ? AND is_archived = 0
         );`,
      [
        refund.id,
        refund.originalExpenseId,
        refund.amountPaise,
        refund.destinationAccountId,
        refund.date,
        refund.note || null,
        refund.createdAt,
        refund.originalExpenseId,
        refund.amountPaise,
        refund.destinationAccountId,
      ]
    );

    if (result.changes > 0) return;

    const account = await this.db.getFirstAsync<{ is_archived: number }>(
      'SELECT is_archived FROM accounts WHERE id = ?;',
      [refund.destinationAccountId]
    );
    if (!account || account.is_archived !== 0) {
      throw new Error('Destination account for refund not found or archived.');
    }

    const expense = await this.db.getFirstAsync<{ type: string; amount_paise: number }>(
      'SELECT type, amount_paise FROM transactions WHERE id = ?;',
      [refund.originalExpenseId]
    );
    if (!expense) {
      throw new Error(`Original expense ${refund.originalExpenseId} not found.`);
    }
    if (expense.type !== 'EXPENSE') {
      throw new Error('Refunds can only be linked to an EXPENSE transaction.');
    }
    const refunded = await this.db.getFirstAsync<{ total_paise: number | null }>(
      'SELECT SUM(amount_paise) AS total_paise FROM refunds WHERE original_expense_id = ?;',
      [refund.originalExpenseId]
    );
    const remainingPaise = Math.max(0, expense.amount_paise - (refunded?.total_paise ?? 0));
    throw new Error(
      `Refund amount (₹${refund.amountPaise / 100}) exceeds the maximum refundable amount (₹${remainingPaise / 100}).`
    );
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM refunds WHERE id = ?;', [id]);
  }
}
