import { SQLiteDatabase } from 'expo-sqlite';
import { Budget } from '@/domain/models';

interface BudgetRow {
  id: string;
  category_id: string;
  custom_category_id?: string | null;
  custom_category_name?: string | null;
  budget_key?: string;
  monthly_limit_paise: number;
  rollover_enabled: number;
  created_at: string;
  updated_at: string;
}

export function buildBudgetKey(
  categoryId: string,
  customCategoryId?: string,
  customCategoryName?: string
): string {
  if (customCategoryId) {
    return `custom:${customCategoryId}`;
  }
  const trimmedName = customCategoryName?.trim();
  if (trimmedName) {
    return `custom-name:${trimmedName.toLowerCase()}`;
  }
  return categoryId;
}

function mapRowToBudget(row: BudgetRow): Budget {
  return {
    id: row.id,
    categoryId: row.category_id,
    customCategoryId: row.custom_category_id || undefined,
    customCategoryName: row.custom_category_name || undefined,
    monthlyLimitPaise: row.monthly_limit_paise,
    rolloverEnabled: row.rollover_enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class BudgetRepository {
  private extendedColsPromise: Promise<boolean> | null = null;

  constructor(private db: SQLiteDatabase) {}

  private hasExtendedColumns(): Promise<boolean> {
    if (!this.extendedColsPromise) {
      if (typeof this.db.getAllAsync !== 'function') {
        this.extendedColsPromise = Promise.resolve(false);
      } else {
        this.extendedColsPromise = this.db
          .getAllAsync<{ name: string }>('PRAGMA table_info(budgets);')
          .then((cols) => cols.some((c) => c.name === 'budget_key'))
          .catch(() => false);
      }
    }
    return this.extendedColsPromise;
  }

  async getAll(): Promise<Budget[]> {
    const rows = await this.db.getAllAsync<BudgetRow>(
      'SELECT * FROM budgets ORDER BY created_at ASC;'
    );
    return rows.map(mapRowToBudget);
  }

  async getById(id: string): Promise<Budget | null> {
    const row = await this.db.getFirstAsync<BudgetRow>(
      'SELECT * FROM budgets WHERE id = ?;',
      [id]
    );
    return row ? mapRowToBudget(row) : null;
  }

  async getByCategoryId(
    categoryId: string,
    customCategoryId?: string,
    customCategoryName?: string
  ): Promise<Budget | null> {
    const hasExtended = await this.hasExtendedColumns();
    if (!hasExtended) {
      const row = await this.db.getFirstAsync<BudgetRow>(
        'SELECT * FROM budgets WHERE category_id = ?;',
        [categoryId]
      );
      return row ? mapRowToBudget(row) : null;
    }

    const key = buildBudgetKey(categoryId, customCategoryId, customCategoryName);
    const byKey = await this.db.getFirstAsync<BudgetRow>(
      'SELECT * FROM budgets WHERE budget_key = ?;',
      [key]
    );
    if (byKey) return mapRowToBudget(byKey);

    if (customCategoryName?.trim()) {
      const byName = await this.db.getFirstAsync<BudgetRow>(
        'SELECT * FROM budgets WHERE LOWER(TRIM(custom_category_name)) = LOWER(TRIM(?)) LIMIT 1;',
        [customCategoryName.trim()]
      );
      if (byName) return mapRowToBudget(byName);
    }
    return null;
  }

  async upsert(budget: Budget): Promise<void> {
    const hasExtended = await this.hasExtendedColumns();
    if (!hasExtended) {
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
      return;
    }

    const key = buildBudgetKey(
      budget.categoryId,
      budget.customCategoryId,
      budget.customCategoryName
    );
    await this.db.runAsync(
      `INSERT INTO budgets (
         id, category_id, custom_category_id, custom_category_name, budget_key,
         monthly_limit_paise, rollover_enabled, created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(budget_key) DO UPDATE SET
         category_id = excluded.category_id,
         custom_category_id = COALESCE(excluded.custom_category_id, budgets.custom_category_id),
         custom_category_name = COALESCE(excluded.custom_category_name, budgets.custom_category_name),
         monthly_limit_paise = excluded.monthly_limit_paise,
         rollover_enabled = excluded.rollover_enabled,
         updated_at = excluded.updated_at;`,
      [
        budget.id,
        budget.categoryId,
        budget.customCategoryId || null,
        budget.customCategoryName || null,
        key,
        budget.monthlyLimitPaise,
        budget.rolloverEnabled ? 1 : 0,
        budget.createdAt,
        budget.updatedAt,
      ]
    );
  }

  async delete(
    categoryId: string,
    customCategoryId?: string,
    customCategoryName?: string
  ): Promise<void> {
    const hasExtended = await this.hasExtendedColumns();
    if (!hasExtended) {
      await this.db.runAsync('DELETE FROM budgets WHERE category_id = ?;', [categoryId]);
      return;
    }
    const key = buildBudgetKey(categoryId, customCategoryId, customCategoryName);
    await this.db.runAsync('DELETE FROM budgets WHERE budget_key = ?;', [key]);
  }

  async deleteById(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM budgets WHERE id = ?;', [id]);
  }
}
