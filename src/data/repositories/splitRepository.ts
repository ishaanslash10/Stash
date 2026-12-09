import * as SQLite from 'expo-sqlite';
import { ExpenseSplit, ExpenseSplitStatus } from '@/domain/models';
import {
  deriveSplitStatus,
  getRemainingSplitAmountPaise,
  normalizeSplitPersonKey,
  normalizeSplitPersonName,
} from '@/domain/splitMatching';

interface ExpenseSplitRow {
  id: string;
  expense_transaction_id: string;
  person_name: string;
  person_contact_id: string | null;
  total_amount: number;
  friend_share_amount: number;
  user_share_amount: number;
  settled_amount: number;
  status: ExpenseSplitStatus;
  created_at: string;
  settled_at: string | null;
}

interface SplitRepaymentRow {
  id: string;
  income_transaction_id: string;
  expense_split_id: string;
  amount_paise: number;
  created_at: string;
}

export class SplitRepository {
  private hasSplitTableCache: boolean | null = null;
  private hasSplitTxColumnsCache: boolean | null = null;

  constructor(private db: SQLite.SQLiteDatabase) {}

  private async hasSplitTable(): Promise<boolean> {
    if (this.hasSplitTableCache === true) return true;
    if (typeof this.db.getAllAsync !== 'function') return false;
    try {
      const rows = await this.db.getAllAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'expense_splits';`
      );
      const exists = rows.length > 0;
      if (exists) {
        this.hasSplitTableCache = true;
      }
      return exists;
    } catch {
      return false;
    }
  }

  private async hasRepaymentTable(): Promise<boolean> {
    if (typeof this.db.getAllAsync !== 'function') return false;
    try {
      const rows = await this.db.getAllAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'split_repayments';`
      );
      return rows.length > 0;
    } catch {
      return false;
    }
  }

  private async hasSplitTxColumns(): Promise<boolean> {
    if (this.hasSplitTxColumnsCache === true) return true;
    if (typeof this.db.getAllAsync !== 'function') return false;
    try {
      const cols = await this.db.getAllAsync<{ name: string }>(`PRAGMA table_info(transactions);`);
      const hasCols = cols.some((c) => c.name === 'split_settled_amount_paise');
      if (hasCols) {
        this.hasSplitTxColumnsCache = true;
      }
      return hasCols;
    } catch {
      return false;
    }
  }

  private mapRow(row: ExpenseSplitRow): ExpenseSplit {
    return {
      id: row.id,
      expenseTransactionId: row.expense_transaction_id,
      personName: row.person_name,
      personContactId: row.person_contact_id ?? undefined,
      totalAmountPaise: row.total_amount,
      friendShareAmountPaise: row.friend_share_amount,
      userShareAmountPaise: row.user_share_amount,
      settledAmountPaise: row.settled_amount,
      status: row.status,
      createdAt: row.created_at,
      settledAt: row.settled_at ?? undefined,
    };
  }

  async getAll(): Promise<ExpenseSplit[]> {
    if (!(await this.hasSplitTable())) return [];
    const rows = await this.db.getAllAsync<ExpenseSplitRow>(
      `SELECT * FROM expense_splits ORDER BY created_at DESC;`
    );
    return rows.map((row) => this.mapRow(row));
  }

  async getOpenAndPartial(): Promise<ExpenseSplit[]> {
    if (!(await this.hasSplitTable())) return [];
    const rows = await this.db.getAllAsync<ExpenseSplitRow>(
      `SELECT * FROM expense_splits WHERE status IN ('open', 'partial') ORDER BY created_at ASC;`
    );
    return rows.map((row) => this.mapRow(row));
  }

  async getByExpenseTransactionId(expenseTransactionId: string): Promise<ExpenseSplit | null> {
    if (!(await this.hasSplitTable())) return null;
    const row = await this.db.getFirstAsync<ExpenseSplitRow>(
      `SELECT * FROM expense_splits WHERE expense_transaction_id = ?;`,
      [expenseTransactionId]
    );
    return row ? this.mapRow(row) : null;
  }

  async upsertForExpense(params: {
    expenseTransactionId: string;
    personName: string;
    personContactId?: string;
    totalAmountPaise: number;
    friendShareAmountPaise: number;
    userShareAmountPaise: number;
  }): Promise<ExpenseSplit> {
    const cleanName = normalizeSplitPersonName(params.personName);
    const now = new Date().toISOString();
    const existing = await this.getByExpenseTransactionId(params.expenseTransactionId);

    if (existing) {
      const nextSettled = Math.min(existing.settledAmountPaise, params.friendShareAmountPaise);
      const nextStatus = deriveSplitStatus(params.friendShareAmountPaise, nextSettled);
      const nextSettledAt = nextStatus === 'settled' ? existing.settledAt ?? now : null;

      await this.db.runAsync(
        `UPDATE expense_splits
         SET person_name = ?,
             person_contact_id = ?,
             total_amount = ?,
             friend_share_amount = ?,
             user_share_amount = ?,
             settled_amount = ?,
             status = ?,
             settled_at = ?
         WHERE id = ?;`,
        [
          cleanName,
          params.personContactId ?? null,
          params.totalAmountPaise,
          params.friendShareAmountPaise,
          params.userShareAmountPaise,
          nextSettled,
          nextStatus,
          nextSettledAt,
          existing.id,
        ]
      );

      return {
        ...existing,
        personName: cleanName,
        personContactId: params.personContactId ?? undefined,
        totalAmountPaise: params.totalAmountPaise,
        friendShareAmountPaise: params.friendShareAmountPaise,
        userShareAmountPaise: params.userShareAmountPaise,
        settledAmountPaise: nextSettled,
        status: nextStatus,
        settledAt: nextSettledAt ?? undefined,
      };
    }

    const split: ExpenseSplit = {
      id: `split-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      expenseTransactionId: params.expenseTransactionId,
      personName: cleanName,
      personContactId: params.personContactId ?? undefined,
      totalAmountPaise: params.totalAmountPaise,
      friendShareAmountPaise: params.friendShareAmountPaise,
      userShareAmountPaise: params.userShareAmountPaise,
      settledAmountPaise: 0,
      status: 'open',
      createdAt: now,
    };

    await this.db.runAsync(
      `INSERT INTO expense_splits (
        id, expense_transaction_id, person_name, person_contact_id,
        total_amount, friend_share_amount, user_share_amount,
        settled_amount, status, created_at, settled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL);`,
      [
        split.id,
        split.expenseTransactionId,
        split.personName,
        split.personContactId ?? null,
        split.totalAmountPaise,
        split.friendShareAmountPaise,
        split.userShareAmountPaise,
        split.settledAmountPaise,
        split.status,
        split.createdAt,
      ]
    );

    return split;
  }

  /**
   * Deletes the split associated with an expense and cleans up any repayment metadata on linked income transactions.
   */
  async deleteByExpenseTransactionId(expenseTransactionId: string): Promise<void> {
    if (!(await this.hasSplitTable())) return;
    const existing = await this.getByExpenseTransactionId(expenseTransactionId);
    if (!existing) return;

    if (await this.hasRepaymentTable()) {
      const repayments = await this.db.getAllAsync<SplitRepaymentRow>(
        `SELECT * FROM split_repayments WHERE expense_split_id = ?;`,
        [existing.id]
      );
      if (repayments.length > 0 && (await this.hasSplitTxColumns())) {
        for (const rep of repayments) {
          await this.db.runAsync(
            `UPDATE transactions
             SET split_settled_amount_paise = MAX(0, COALESCE(split_settled_amount_paise, 0) - ?),
                 settled_split_id = CASE WHEN settled_split_id = ? THEN NULL ELSE settled_split_id END
             WHERE id = ?;`,
            [rep.amount_paise, existing.id, rep.income_transaction_id]
          );
        }
      }
      await this.db.runAsync(`DELETE FROM split_repayments WHERE expense_split_id = ?;`, [
        existing.id,
      ]);
    }

    await this.db.runAsync(`DELETE FROM expense_splits WHERE id = ?;`, [existing.id]);
  }

  /**
   * Applies an income repayment amount FIFO against open/partial splits for `personName` (case-insensitive).
   * Records `split_repayments` links and updates the income transaction's repayment tracking columns.
   */
  async applyRepaymentToPersonSplits(params: {
    personName: string;
    repaymentAmountPaise: number;
    incomeTransactionId?: string;
  }): Promise<{ appliedPaise: number; primarySplitId?: string; updatedSplits: ExpenseSplit[] }> {
    if (!(await this.hasSplitTable()) || params.repaymentAmountPaise <= 0) {
      return { appliedPaise: 0, updatedSplits: [] };
    }

    const targetKey = normalizeSplitPersonKey(params.personName);
    if (!targetKey) {
      return { appliedPaise: 0, updatedSplits: [] };
    }

    const openSplits = (await this.getOpenAndPartial()).filter(
      (s) => normalizeSplitPersonKey(s.personName) === targetKey && getRemainingSplitAmountPaise(s) > 0
    );

    if (openSplits.length === 0) {
      return { appliedPaise: 0, updatedSplits: [] };
    }

    let remainingBudget = params.repaymentAmountPaise;
    let appliedPaise = 0;
    let primarySplitId: string | undefined;
    const updatedSplits: ExpenseSplit[] = [];
    const now = new Date().toISOString();
    const canRecordRepayments = Boolean(params.incomeTransactionId) && (await this.hasRepaymentTable());

    for (const split of openSplits) {
      if (remainingBudget <= 0) break;
      const owed = getRemainingSplitAmountPaise(split);
      if (owed <= 0) continue;

      const delta = Math.min(remainingBudget, owed);
      const nextSettled = split.settledAmountPaise + delta;
      const nextStatus = deriveSplitStatus(split.friendShareAmountPaise, nextSettled);
      const nextSettledAt = nextStatus === 'settled' ? split.settledAt ?? now : null;

      await this.db.runAsync(
        `UPDATE expense_splits
         SET settled_amount = ?,
             status = ?,
             settled_at = ?
         WHERE id = ?;`,
        [nextSettled, nextStatus, nextSettledAt, split.id]
      );

      if (canRecordRepayments && params.incomeTransactionId) {
        const repaymentId = `srep-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await this.db.runAsync(
          `INSERT INTO split_repayments (id, income_transaction_id, expense_split_id, amount_paise, created_at)
           VALUES (?, ?, ?, ?, ?);`,
          [repaymentId, params.incomeTransactionId, split.id, delta, now]
        );
      }

      if (!primarySplitId) {
        primarySplitId = split.id;
      }

      appliedPaise += delta;
      remainingBudget -= delta;
      updatedSplits.push({
        ...split,
        settledAmountPaise: nextSettled,
        status: nextStatus,
        settledAt: nextSettledAt ?? undefined,
      });
    }

    if (params.incomeTransactionId && appliedPaise > 0 && (await this.hasSplitTxColumns())) {
      await this.db.runAsync(
        `UPDATE transactions
         SET settled_split_id = COALESCE(settled_split_id, ?),
             split_settled_amount_paise = COALESCE(split_settled_amount_paise, 0) + ?
         WHERE id = ?;`,
        [primarySplitId ?? null, appliedPaise, params.incomeTransactionId]
      );
    }

    return { appliedPaise, primarySplitId, updatedSplits };
  }

  /**
   * Manually marks all open/partial splits for `personName` (case-insensitive) as settled.
   */
  async markPersonSplitsSettled(
    personName: string
  ): Promise<{ settledCount: number; totalSettledPaise: number }> {
    if (!(await this.hasSplitTable())) {
      return { settledCount: 0, totalSettledPaise: 0 };
    }
    const targetKey = normalizeSplitPersonKey(personName);
    if (!targetKey) {
      return { settledCount: 0, totalSettledPaise: 0 };
    }

    const candidates = (await this.getOpenAndPartial()).filter(
      (s) => normalizeSplitPersonKey(s.personName) === targetKey
    );

    if (candidates.length === 0) {
      return { settledCount: 0, totalSettledPaise: 0 };
    }

    const now = new Date().toISOString();
    let totalSettledPaise = 0;

    for (const split of candidates) {
      const remaining = getRemainingSplitAmountPaise(split);
      totalSettledPaise += remaining;
      await this.db.runAsync(
        `UPDATE expense_splits
         SET settled_amount = friend_share_amount,
             status = 'settled',
             settled_at = COALESCE(settled_at, ?)
         WHERE id = ?;`,
        [now, split.id]
      );
    }

    return {
      settledCount: candidates.length,
      totalSettledPaise,
    };
  }

  /**
   * Reverts split settlements linked to a deleted income transaction so the friend's debt reopens cleanly.
   */
  async revertRepaymentsForIncome(incomeTransactionId: string): Promise<void> {
    if (!(await this.hasSplitTable()) || !(await this.hasRepaymentTable())) return;
    const repayments = await this.db.getAllAsync<SplitRepaymentRow>(
      `SELECT * FROM split_repayments WHERE income_transaction_id = ?;`,
      [incomeTransactionId]
    );
    if (repayments.length === 0) return;

    for (const rep of repayments) {
      const splitRow = await this.db.getFirstAsync<ExpenseSplitRow>(
        `SELECT * FROM expense_splits WHERE id = ?;`,
        [rep.expense_split_id]
      );
      if (splitRow) {
        const nextSettled = Math.max(0, splitRow.settled_amount - rep.amount_paise);
        const nextStatus = deriveSplitStatus(splitRow.friend_share_amount, nextSettled);
        const nextSettledAt = nextStatus === 'settled' ? splitRow.settled_at : null;
        await this.db.runAsync(
          `UPDATE expense_splits
           SET settled_amount = ?,
               status = ?,
               settled_at = ?
           WHERE id = ?;`,
          [nextSettled, nextStatus, nextSettledAt, splitRow.id]
        );
      }
    }

    await this.db.runAsync(
      `DELETE FROM split_repayments WHERE income_transaction_id = ?;`,
      [incomeTransactionId]
    );
  }
}
