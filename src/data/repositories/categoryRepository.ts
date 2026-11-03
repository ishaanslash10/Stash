import { SQLiteDatabase } from 'expo-sqlite';
import { Category, CategoryType } from '@/domain/models';

interface CategoryRow {
  id: string;
  name: string;
  type: string;
  icon_name: string;
  is_default: number;
  created_at: string;
  updated_at: string;
}

function mapRowToCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    type: row.type as CategoryType,
    iconName: row.icon_name,
    isDefault: row.is_default === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CategoryRepository {
  constructor(private db: SQLiteDatabase) {}

  async getAll(): Promise<Category[]> {
    const rows = await this.db.getAllAsync<CategoryRow>(
      'SELECT * FROM categories ORDER BY is_default DESC, name ASC;'
    );
    return rows.map(mapRowToCategory);
  }

  async getById(id: string): Promise<Category | null> {
    const row = await this.db.getFirstAsync<CategoryRow>(
      'SELECT * FROM categories WHERE id = ?;',
      [id]
    );
    return row ? mapRowToCategory(row) : null;
  }

  async create(category: Category): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO categories (id, name, type, icon_name, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [
        category.id,
        category.name,
        category.type,
        category.iconName,
        category.isDefault ? 1 : 0,
        category.createdAt,
        category.updatedAt,
      ]
    );
  }

  async update(category: Category): Promise<void> {
    const result = await this.db.runAsync(
      `UPDATE categories
       SET name = ?, type = ?, icon_name = ?, updated_at = ?
       WHERE id = ?
         AND (
           type = ?
           OR NOT EXISTS (
             SELECT 1 FROM transactions
             WHERE category_id = categories.id
               AND ((type = 'INCOME' AND ? = 'EXPENSE')
                 OR (type = 'EXPENSE' AND ? = 'INCOME'))
           )
         );`,
      [category.name, category.type, category.iconName, category.updatedAt, category.id,
        category.type, category.type, category.type]
    );
    if (result.changes > 0) return;

    const existing = await this.getById(category.id);
    if (!existing) throw new Error(`Category ${category.id} not found.`);
    const row = await this.db.getFirstAsync<{ type: string }>(
      `SELECT DISTINCT type FROM transactions
       WHERE category_id = ?
         AND ((type = 'INCOME' AND ? = 'EXPENSE')
           OR (type = 'EXPENSE' AND ? = 'INCOME')) LIMIT 1;`,
      [category.id, category.type, category.type]
    );
    if (row) {
      throw new Error(
        `Cannot change category type to ${category.type}; existing ${row.type.toLowerCase()} transaction(s) use this category.`
      );
    }
    throw new Error(`Category ${category.id} could not be updated.`);
  }

  async delete(id: string, reassignToCategoryId?: string): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      if (reassignToCategoryId) {
        // Safely reassign transactions
        await this.db.runAsync(
          `UPDATE transactions SET category_id = ? WHERE category_id = ?;`,
          [reassignToCategoryId, id]
        );
      } else {
        // Check if transactions exist
        const row = await this.db.getFirstAsync<{ count: number }>(
          `SELECT count(*) as count FROM transactions WHERE category_id = ?;`,
          [id]
        );
        if ((row?.count || 0) > 0) {
          throw new Error(
            'Cannot delete category because transactions are assigned to it. Please choose a reassignment category.'
          );
        }
      }

      // Remove any budget for this category
      await this.db.runAsync(`DELETE FROM budgets WHERE category_id = ?;`, [id]);
      // Remove the category
      await this.db.runAsync(`DELETE FROM categories WHERE id = ?;`, [id]);
    });
  }
}
