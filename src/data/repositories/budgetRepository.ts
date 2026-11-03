import { SQLiteDatabase } from 'expo-sqlite';
import { Budget } from '@/domain/models';

interface BudgetRow {
  id: string;
  category_id: string;
  monthly_limit_paise: number;
  rollover_enabled: number;
  created_at: string;
  updated_at: string;
}

function mapRowToBudget(row: BudgetRow): Budget {
  return {
    id: row.id,
    categoryId: row.category_id,
    monthlyLimitPaise: row.monthly_limit_paise,
    rolloverEnabled: row.rollover_enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class BudgetRepository {
  constructor(private db: SQLiteDatabase) {}

  async getAll(): Promise<Budget[]> {
    const rows = await this.db.getAllAsync<BudgetRow>(
      'SELECT * FROM budgets ORDER BY created_at ASC;'
    );
    return rows.map(mapRowToBudget);
  }

  async getByCategoryId(categoryId: string): Promise<Budget | null> {
    const row = await this.db.getFirstAsync<BudgetRow>(
      'SELECT * FROM budgets WHERE category_id = ?;',
      [categoryId]
    );
    return row ? mapRowToBudget(row) : null;
  }

  async upsert(budget: Budget): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO budgets (id, category_id, monthly_limit_paise, rollover_enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(category_id) DO UPDATE SET
         monthly_limit_paise = excluded.monthly_limit_paise,
         rollover_enabled = excluded.rollover_enabled,
         updated_at = excluded.updated_at;`,
      [
        budget.id,
        budget.categoryId,
        budget.monthlyLimitPaise,
        budget.rolloverEnabled ? 1 : 0,
        budget.createdAt,
        budget.updatedAt,
      ]
    );
  }

  async delete(categoryId: string): Promise<void> {
    await this.db.runAsync('DELETE FROM budgets WHERE category_id = ?;', [categoryId]);
  }
}
