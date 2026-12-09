import { SQLiteDatabase } from 'expo-sqlite';
import { CustomCategory, CustomCategoryType } from '@/domain/models';

interface CustomCategoryRow {
  id: string;
  name: string;
  type: string;
  created_at: string;
}

function mapRowToCustomCategory(row: CustomCategoryRow): CustomCategory {
  return {
    id: row.id,
    name: row.name,
    type: row.type as CustomCategoryType,
    createdAt: row.created_at,
  };
}

export class CustomCategoryRepository {
  constructor(private db: SQLiteDatabase) {}

  private async hasTable(): Promise<boolean> {
    const row = await this.db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'custom_categories';"
    );
    return Boolean(row);
  }

  async getAll(): Promise<CustomCategory[]> {
    if (!(await this.hasTable())) return [];
    const rows = await this.db.getAllAsync<CustomCategoryRow>(
      'SELECT id, name, type, created_at FROM custom_categories ORDER BY LOWER(name) ASC, created_at ASC;'
    );
    return rows.map(mapRowToCustomCategory);
  }

  async getById(id: string): Promise<CustomCategory | null> {
    if (!(await this.hasTable())) return null;
    const row = await this.db.getFirstAsync<CustomCategoryRow>(
      'SELECT id, name, type, created_at FROM custom_categories WHERE id = ?;',
      [id]
    );
    return row ? mapRowToCustomCategory(row) : null;
  }

  async findByNameInsensitive(name: string): Promise<CustomCategory | null> {
    if (!(await this.hasTable())) return null;
    const trimmed = name.trim();
    if (!trimmed) return null;
    const row = await this.db.getFirstAsync<CustomCategoryRow>(
      'SELECT id, name, type, created_at FROM custom_categories WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1;',
      [trimmed]
    );
    return row ? mapRowToCustomCategory(row) : null;
  }

  async findOrCreate(params: {
    name: string;
    type?: CustomCategoryType;
  }): Promise<CustomCategory> {
    const trimmed = params.name.trim();
    if (!trimmed) {
      throw new Error('Custom category name is required.');
    }
    const requestedType: CustomCategoryType = params.type ?? 'both';

    const existing = await this.findByNameInsensitive(trimmed);
    if (existing) {
      if (existing.type !== 'both' && existing.type !== requestedType) {
        await this.db.runAsync(
          'UPDATE custom_categories SET type = ? WHERE id = ?;',
          ['both', existing.id]
        );
        return { ...existing, type: 'both' };
      }
      return existing;
    }

    const created: CustomCategory = {
      id: `ccat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: trimmed,
      type: requestedType,
      createdAt: new Date().toISOString(),
    };

    try {
      await this.db.runAsync(
        'INSERT INTO custom_categories (id, name, type, created_at) VALUES (?, ?, ?, ?);',
        [created.id, created.name, created.type, created.createdAt]
      );
      return created;
    } catch (error) {
      const concurrent = await this.findByNameInsensitive(trimmed);
      if (concurrent) return concurrent;
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    if (!(await this.hasTable())) return;
    await this.db.runAsync('DELETE FROM custom_categories WHERE id = ?;', [id]);
  }
}
