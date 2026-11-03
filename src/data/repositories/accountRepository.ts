import { SQLiteDatabase } from 'expo-sqlite';
import { Account, AccountType } from '@/domain/models';

interface AccountRow {
  id: string;
  name: string;
  type: string;
  opening_balance_paise: number;
  description: string | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

function mapRowToAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    type: row.type as AccountType,
    openingBalancePaise: row.opening_balance_paise,
    description: row.description || undefined,
    isArchived: row.is_archived === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class AccountRepository {
  constructor(private db: SQLiteDatabase) {}

  async getAll(includeArchived: boolean = false): Promise<Account[]> {
    const query = includeArchived
      ? 'SELECT * FROM accounts ORDER BY created_at ASC;'
      : 'SELECT * FROM accounts WHERE is_archived = 0 ORDER BY created_at ASC;';
    const rows = await this.db.getAllAsync<AccountRow>(query);
    return rows.map(mapRowToAccount);
  }

  async getById(id: string): Promise<Account | null> {
    const row = await this.db.getFirstAsync<AccountRow>(
      'SELECT * FROM accounts WHERE id = ?;',
      [id]
    );
    return row ? mapRowToAccount(row) : null;
  }

  async getSelectableById(id: string): Promise<Account | null> {
    const row = await this.db.getFirstAsync<AccountRow>(
      'SELECT * FROM accounts WHERE id = ? AND is_archived = 0;',
      [id]
    );
    return row ? mapRowToAccount(row) : null;
  }

  async create(account: Account): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO accounts (id, name, type, opening_balance_paise, description, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        account.id,
        account.name,
        account.type,
        account.openingBalancePaise,
        account.description || null,
        account.isArchived ? 1 : 0,
        account.createdAt,
        account.updatedAt,
      ]
    );
  }

  async update(account: Account): Promise<void> {
    await this.db.runAsync(
      `UPDATE accounts
       SET name = ?, type = ?, opening_balance_paise = ?, description = ?, is_archived = ?, updated_at = ?
       WHERE id = ?;`,
      [
        account.name,
        account.type,
        account.openingBalancePaise,
        account.description || null,
        account.isArchived ? 1 : 0,
        account.updatedAt,
        account.id,
      ]
    );
  }

  async hasTransactions(id: string): Promise<boolean> {
    const row = await this.db.getFirstAsync<{ count: number }>(
      `SELECT count(*) as count FROM transactions WHERE account_id = ? OR to_account_id = ?;`,
      [id, id]
    );
    return (row?.count || 0) > 0;
  }

  async delete(id: string): Promise<void> {
    const hasTxs = await this.hasTransactions(id);
    if (hasTxs) {
      throw new Error(
        'Cannot delete account because transactions depend on it. Please archive the account instead.'
      );
    }
    const refund = await this.db.getFirstAsync<{count:number}>('SELECT count(*) as count FROM refunds WHERE destination_account_id = ?;', [id]);
    if ((refund?.count || 0) > 0) throw new Error('Cannot delete account because refunds depend on it. Please archive the account instead.');
    await this.db.runAsync('DELETE FROM accounts WHERE id = ?;', [id]);
  }
}
