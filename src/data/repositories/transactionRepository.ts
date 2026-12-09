import { SQLiteDatabase } from 'expo-sqlite';
import { Category, Transaction, TransactionFilter, TransactionType } from '@/domain/models';
import { isCategoryCompatibleWithTransaction } from '@/domain/categoryCompatibility';

interface TransactionRow {
  id: string;
  type: string;
  amount_paise: number;
  date: string;
  description: string;
  note: string | null;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  custom_category_id?: string | null;
  custom_category_name?: string | null;
  specific_label?: string | null;
  settled_split_id?: string | null;
  split_settled_amount_paise?: number | null;
  created_at: string;
  updated_at: string;
}

function mapRowToTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    type: row.type as TransactionType,
    amountPaise: row.amount_paise,
    date: row.date,
    description: row.description,
    note: row.note || undefined,
    accountId: row.account_id,
    toAccountId: row.to_account_id || undefined,
    categoryId: row.category_id || undefined,
    customCategoryId: row.custom_category_id || undefined,
    customCategoryName: row.custom_category_name || undefined,
    specificLabel: row.specific_label || undefined,
    settledSplitId: row.settled_split_id || undefined,
    splitSettledAmountPaise:
      row.split_settled_amount_paise && row.split_settled_amount_paise > 0
        ? row.split_settled_amount_paise
        : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class TransactionRepository {
  private metaColumnsPromise: Promise<boolean> | null = null;
  private splitColumnsPromise: Promise<boolean> | null = null;

  constructor(private db: SQLiteDatabase) {}

  private hasMetaColumns(): Promise<boolean> {
    if (!this.metaColumnsPromise) {
      if (typeof this.db.getAllAsync !== 'function') {
        this.metaColumnsPromise = Promise.resolve(false);
      } else {
        this.metaColumnsPromise = this.db
          .getAllAsync<{ name: string }>('PRAGMA table_info(transactions);')
          .then((cols) => cols.some((c) => c.name === 'custom_category_name'))
          .catch(() => false);
      }
    }
    return this.metaColumnsPromise;
  }

  private hasSplitColumns(): Promise<boolean> {
    if (!this.splitColumnsPromise) {
      if (typeof this.db.getAllAsync !== 'function') {
        this.splitColumnsPromise = Promise.resolve(false);
      } else {
        this.splitColumnsPromise = this.db
          .getAllAsync<{ name: string }>('PRAGMA table_info(transactions);')
          .then((cols) => cols.some((c) => c.name === 'split_settled_amount_paise'))
          .catch(() => false);
      }
    }
    return this.splitColumnsPromise;
  }

  private getInsertColumns(hasMeta: boolean, hasSplit: boolean): { cols: string; placeholders: string } {
    const colList = [
      'id',
      'type',
      'amount_paise',
      'date',
      'description',
      'note',
      'account_id',
      'to_account_id',
      'category_id',
    ];
    if (hasMeta) {
      colList.push('custom_category_id', 'custom_category_name', 'specific_label');
    }
    if (hasSplit) {
      colList.push('settled_split_id', 'split_settled_amount_paise');
    }
    colList.push('created_at', 'updated_at');
    return {
      cols: colList.join(', '),
      placeholders: colList.map(() => '?').join(', '),
    };
  }

  private buildInsertParams(tx: Transaction, hasMeta: boolean, hasSplit: boolean): (string | number | null)[] {
    const params: (string | number | null)[] = [
      tx.id,
      tx.type,
      tx.amountPaise,
      tx.date,
      tx.description,
      tx.note || null,
      tx.accountId,
      tx.toAccountId || null,
      tx.categoryId || null,
    ];
    if (hasMeta) {
      params.push(
        tx.customCategoryId || null,
        tx.customCategoryName || null,
        tx.specificLabel || null
      );
    }
    if (hasSplit) {
      params.push(tx.settledSplitId || null, tx.splitSettledAmountPaise ?? 0);
    }
    params.push(tx.createdAt, tx.updatedAt);
    return params;
  }

  async getAll(filter?: TransactionFilter): Promise<Transaction[]> {
    const hasMeta = await this.hasMetaColumns();
    let sql = 'SELECT * FROM transactions WHERE 1=1';
    const params: (string | number)[] = [];

    if (filter?.type) {
      sql += ' AND type = ?';
      params.push(filter.type);
    }
    if (filter?.accountId) {
      sql += ' AND (account_id = ? OR to_account_id = ?)';
      params.push(filter.accountId, filter.accountId);
    }
    if (filter?.categoryId) {
      sql += ' AND category_id = ?';
      params.push(filter.categoryId);
    }
    if (filter?.startDate) {
      sql += ' AND date >= ?';
      params.push(filter.startDate);
    }
    if (filter?.endDate) {
      sql += ' AND date <= ?';
      params.push(filter.endDate);
    }
    if (filter?.searchQuery && filter.searchQuery.trim().length > 0) {
      const queryPattern = `%${filter.searchQuery.trim()}%`;
      if (hasMeta) {
        sql += ' AND (description LIKE ? OR note LIKE ? OR custom_category_name LIKE ? OR specific_label LIKE ?)';
        params.push(queryPattern, queryPattern, queryPattern, queryPattern);
      } else {
        sql += ' AND (description LIKE ? OR note LIKE ?)';
        params.push(queryPattern, queryPattern);
      }
    }

    sql += ' ORDER BY date DESC, created_at DESC;';

    const rows = await this.db.getAllAsync<TransactionRow>(sql, params);
    return rows.map(mapRowToTransaction);
  }

  async getById(id: string): Promise<Transaction | null> {
    const row = await this.db.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ?;',
      [id]
    );
    return row ? mapRowToTransaction(row) : null;
  }

  async getCategoryById(id: string): Promise<Category | null> {
    const row = await this.db.getFirstAsync<{id:string;name:string;type:string;icon_name:string;is_default:number;created_at:string;updated_at:string}>('SELECT * FROM categories WHERE id = ?;', [id]);
    return row ? { id: row.id, name: row.name, type: row.type as Category['type'], iconName: row.icon_name, isDefault: row.is_default === 1, createdAt: row.created_at, updatedAt: row.updated_at } : null;
  }

  async create(tx: Transaction): Promise<void> {
    const [hasMeta, hasSplit] = await Promise.all([
      this.hasMetaColumns(),
      this.hasSplitColumns(),
    ]);
    const { cols: insertCols, placeholders: selectVals } = this.getInsertColumns(hasMeta, hasSplit);
    const baseParams = this.buildInsertParams(tx, hasMeta, hasSplit);

    const result = await this.db.runAsync(
      `INSERT INTO transactions (${insertCols})
       SELECT ${selectVals}
       WHERE (
         ? = 'TRANSFER'
          OR (? = 'INCOME' AND (? IS NULL OR EXISTS (
            SELECT 1 FROM categories
            WHERE id = ? AND (type = 'INCOME' OR type = 'BOTH')
          )))
          OR (? = 'EXPENSE' AND ? IS NOT NULL AND EXISTS (
            SELECT 1 FROM categories
            WHERE id = ? AND (type = 'EXPENSE' OR type = 'BOTH')
            ))
       )
          AND EXISTS (SELECT 1 FROM accounts WHERE id = ? AND is_archived = 0)
         AND (
           ? != 'TRANSFER'
           OR (
             ? <> ?
             AND EXISTS (SELECT 1 FROM accounts WHERE id = ? AND is_archived = 0)
           )
         );`,
      [
        ...baseParams,
        tx.type,
        tx.type,
        tx.categoryId || null,
        tx.categoryId || null,
        tx.type,
        tx.categoryId || null,
        tx.categoryId || null,
        tx.accountId,
        tx.type,
        tx.accountId,
        tx.toAccountId || null,
        tx.toAccountId || null,
      ]
    );
    if (result.changes > 0) return;
    await this.ensureCompatibleCategory(tx);
    await this.ensureCreateAccounts(tx);
    throw new Error('Transaction write was rejected.');
  }

  async createAtomically(transactions: Transaction[]): Promise<void> {
    if (transactions.length === 0) return;
    const [hasMeta, hasSplit] = await Promise.all([
      this.hasMetaColumns(),
      this.hasSplitColumns(),
    ]);
    const { cols, placeholders } = this.getInsertColumns(hasMeta, hasSplit);
    const rowPlaceholders = transactions.map(() => `(${placeholders})`).join(', ');
    const values = transactions.flatMap((tx) => this.buildInsertParams(tx, hasMeta, hasSplit));
    const result = await this.db.runAsync(
      `WITH incoming (${cols})
       AS (VALUES ${rowPlaceholders})
       INSERT INTO transactions (${cols})
       SELECT ${cols}
       FROM incoming
       WHERE NOT EXISTS (
         SELECT 1 FROM incoming AS candidate
          WHERE NOT (
            (
            candidate.type = 'TRANSFER'
           OR (candidate.type = 'INCOME' AND (candidate.category_id IS NULL OR EXISTS (
             SELECT 1 FROM categories
             WHERE id = candidate.category_id AND (type = 'INCOME' OR type = 'BOTH')
           )))
           OR (candidate.type = 'EXPENSE' AND candidate.category_id IS NOT NULL AND EXISTS (
             SELECT 1 FROM categories
             WHERE id = candidate.category_id AND (type = 'EXPENSE' OR type = 'BOTH')
             ))
            )
            AND EXISTS (SELECT 1 FROM accounts WHERE id = candidate.account_id AND is_archived = 0)
            AND (
              candidate.type != 'TRANSFER'
              OR (
                candidate.account_id <> candidate.to_account_id
                AND EXISTS (SELECT 1 FROM accounts WHERE id = candidate.to_account_id AND is_archived = 0)
              )
            )
         )
       );`,
      values
    );
    if (result.changes === transactions.length) return;
    for (const transaction of transactions) {
      await this.ensureCompatibleCategory(transaction);
      await this.ensureCreateAccounts(transaction);
    }
    throw new Error('Transaction batch was not persisted.');
  }

  async update(tx: Transaction): Promise<void> {
    const [hasMeta, hasSplit] = await Promise.all([
      this.hasMetaColumns(),
      this.hasSplitColumns(),
    ]);
    const assignments = [
      'type = ?',
      'amount_paise = ?',
      'date = ?',
      'description = ?',
      'note = ?',
      'account_id = ?',
      'to_account_id = ?',
      'category_id = ?',
    ];
    const setParams: (string | number | null)[] = [
      tx.type,
      tx.amountPaise,
      tx.date,
      tx.description,
      tx.note || null,
      tx.accountId,
      tx.toAccountId || null,
      tx.categoryId || null,
    ];
    if (hasMeta) {
      assignments.push('custom_category_id = ?', 'custom_category_name = ?', 'specific_label = ?');
      setParams.push(
        tx.customCategoryId || null,
        tx.customCategoryName || null,
        tx.specificLabel || null
      );
    }
    if (hasSplit) {
      assignments.push('settled_split_id = ?', 'split_settled_amount_paise = ?');
      setParams.push(tx.settledSplitId || null, tx.splitSettledAmountPaise ?? 0);
    }
    assignments.push('updated_at = ?');
    setParams.push(tx.updatedAt);
    const setClause = `SET ${assignments.join(', ')}`;

    const result = await this.db.runAsync(
      `UPDATE transactions
       ${setClause}
       WHERE id = ?
         AND (
           ? = 'TRANSFER'
           OR (? = 'INCOME' AND (? IS NULL OR EXISTS (
             SELECT 1 FROM categories
             WHERE id = ? AND (type = 'INCOME' OR type = 'BOTH')
           )))
           OR (? = 'EXPENSE' AND ? IS NOT NULL AND EXISTS (
             SELECT 1 FROM categories
             WHERE id = ? AND (type = 'EXPENSE' OR type = 'BOTH')
           ))
         )
         AND (? != 'EXPENSE' OR ? >= COALESCE(
           (SELECT SUM(amount_paise) FROM refunds WHERE original_expense_id = transactions.id), 0
          ))
          AND (
            EXISTS (SELECT 1 FROM accounts WHERE id = ? AND is_archived = 0)
            OR ? = transactions.account_id
          )
          AND (
            ? != 'TRANSFER'
            OR (
              ? <> ?
              AND (
                EXISTS (SELECT 1 FROM accounts WHERE id = ? AND is_archived = 0)
                OR ? = transactions.to_account_id
              )
            )
          );`,
      [
        ...setParams,
        tx.id,
        tx.type,
        tx.type,
        tx.categoryId || null,
        tx.categoryId || null,
        tx.type,
        tx.categoryId || null,
        tx.categoryId || null,
        tx.type,
        tx.amountPaise,
        tx.accountId,
        tx.accountId,
        tx.type,
        tx.accountId,
        tx.toAccountId || null,
        tx.toAccountId || null,
        tx.toAccountId || null,
      ]
    );
    if (result.changes > 0) return;

    const existing = await this.getById(tx.id);
    if (!existing) throw new Error(`Transaction ${tx.id} not found.`);
    if (tx.type === 'EXPENSE') {
      const refunds = await this.db.getFirstAsync<{ total_paise: number | null }>(
        'SELECT SUM(amount_paise) AS total_paise FROM refunds WHERE original_expense_id = ?;',
        [tx.id]
      );
      if (tx.amountPaise < (refunds?.total_paise ?? 0)) {
        throw new Error(
          `Cannot reduce expense amount below already refunded total (₹${(refunds?.total_paise ?? 0) / 100}).`
        );
      }
    }
    await this.ensureCompatibleCategory(tx);
    await this.ensureUpdateAccounts(tx, existing);
    throw new Error('Transaction write was rejected.');
  }

  private async ensureCompatibleCategory(tx: Transaction): Promise<void> {
    if (tx.type === 'TRANSFER') return;
    if (tx.type === 'EXPENSE' && !tx.categoryId) {
      throw new Error('Valid expense category is required.');
    }
    const category = tx.categoryId ? await this.getCategoryById(tx.categoryId) : null;
    if (tx.type === 'INCOME') {
      if (!tx.categoryId) return;
      if (!category || !isCategoryCompatibleWithTransaction(category.type, tx.type)) {
        throw new Error('Income category not found or invalid.');
      }
      return;
    }
    if (!category || !isCategoryCompatibleWithTransaction(category.type, tx.type)) {
      throw new Error('Expense category not found or invalid.');
    }
  }

  async delete(id: string): Promise<void> {
    const result = await this.db.runAsync(
      `DELETE FROM transactions
       WHERE id = ?
         AND (
           type != 'EXPENSE'
           OR NOT EXISTS (
             SELECT 1 FROM refunds WHERE original_expense_id = transactions.id
           )
         );`,
      [id]
    );
    if (result.changes > 0) return;
    const existing = await this.getById(id);
    if (!existing) throw new Error(`Transaction ${id} not found.`);
    if (existing.type === 'EXPENSE') {
      const refunds = await this.db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM refunds WHERE original_expense_id = ?;',
        [id]
      );
      if ((refunds?.count ?? 0) > 0) {
        throw new Error(
          'Cannot delete this expense because it has linked refunds. Please delete the refunds first.'
        );
      }
    }
    throw new Error('Transaction deletion was rejected.');
  }

  private async ensureCreateAccounts(tx: Transaction): Promise<void> {
    const source = await this.db.getFirstAsync<{ is_archived: number }>(
      'SELECT is_archived FROM accounts WHERE id = ?;', [tx.accountId]
    );
    if (!source || source.is_archived !== 0) {
      throw new Error('Account not found or archived.');
    }
    if (tx.type === 'TRANSFER') {
      if (!tx.toAccountId || tx.accountId === tx.toAccountId) {
        throw new Error('Source and destination accounts must be different for a transfer.');
      }
      const destination = await this.db.getFirstAsync<{ is_archived: number }>(
        'SELECT is_archived FROM accounts WHERE id = ?;', [tx.toAccountId]
      );
      if (!destination || destination.is_archived !== 0) {
        throw new Error('Source or destination account not found or archived.');
      }
    }
  }

  private async ensureUpdateAccounts(tx: Transaction, existing: Transaction): Promise<void> {
    if (tx.type === 'TRANSFER' && (!tx.toAccountId || tx.accountId === tx.toAccountId)) {
      throw new Error('Source and destination accounts must be different for a transfer.');
    }
    const canUse = async (accountId: string, unchangedId: string | undefined) => {
      const account = await this.db.getFirstAsync<{ is_archived: number }>(
        'SELECT is_archived FROM accounts WHERE id = ?;', [accountId]
      );
      return !!account && (account.is_archived === 0 || accountId === unchangedId);
    };
    if (!(await canUse(tx.accountId, existing.accountId))) {
      throw new Error('Account not found or archived.');
    }
    if (tx.type === 'TRANSFER' && !(await canUse(tx.toAccountId!, existing.toAccountId))) {
      throw new Error('Destination account not found or archived.');
    }
  }
}
