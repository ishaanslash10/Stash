import { Category, CategoryType } from '@/domain/models';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { isCategoryCompatibleWithTransaction } from '@/domain/categoryCompatibility';

export class CategoryService {
  constructor(
    private categoryRepo: CategoryRepository,
    private transactionRepo: TransactionRepository
  ) {}

  async getCategories(): Promise<Category[]> {
    return this.categoryRepo.getAll();
  }

  async getCategoryById(id: string): Promise<Category | null> {
    return this.categoryRepo.getById(id);
  }

  async createCategory(params: {
    name: string;
    type: CategoryType;
    iconName?: string;
  }): Promise<Category> {
    if (!params.name || params.name.trim() === '') {
      throw new Error('Category name is required.');
    }

    const now = new Date().toISOString();
    const category: Category = {
      id: `cat-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name: params.name.trim(),
      type: params.type,
      iconName: params.iconName || 'pricetag-outline',
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    };

    await this.categoryRepo.create(category);
    return category;
  }

  async updateCategory(
    id: string,
    params: {
      name: string;
      type: CategoryType;
      iconName?: string;
    }
  ): Promise<void> {
    const existing = await this.categoryRepo.getById(id);
    if (!existing) {
      throw new Error(`Category ${id} not found.`);
    }
    if (!params.name || params.name.trim() === '') {
      throw new Error('Category name is required.');
    }

    if (params.type !== existing.type) {
      const assignedTransactions = await this.transactionRepo.getAll({ categoryId: id });
      const incompatible = assignedTransactions.filter(
        (transaction) => !isCategoryCompatibleWithTransaction(params.type, transaction.type)
      );
      if (incompatible.length > 0) {
        const types = [...new Set(incompatible.map((transaction) => transaction.type.toLowerCase()))];
        throw new Error(
          `Cannot change category type to ${params.type}; existing ${types.join(' and ')} transaction(s) use this category.`
        );
      }
    }

    const now = new Date().toISOString();
    await this.categoryRepo.update({
      ...existing,
      name: params.name.trim(),
      type: params.type,
      iconName: params.iconName || existing.iconName,
      updatedAt: now,
    });
  }

  async deleteCategory(id: string, reassignToCategoryId?: string): Promise<void> {
    const existing = await this.categoryRepo.getById(id);
    if (!existing) {
      throw new Error(`Category ${id} not found.`);
    }

    const assignedTransactions = await this.transactionRepo.getAll({ categoryId: id });
    if (reassignToCategoryId) {
      if (reassignToCategoryId === id) {
        throw new Error('Choose a different category for reassignment.');
      }
      const destination = await this.categoryRepo.getById(reassignToCategoryId);
      if (!destination) {
        throw new Error(`Reassignment category ${reassignToCategoryId} not found.`);
      }
      const incompatible = assignedTransactions.filter(
        (transaction) => !isCategoryCompatibleWithTransaction(destination.type, transaction.type)
      );
      if (incompatible.length > 0) {
        const types = [...new Set(incompatible.map((transaction) => transaction.type.toLowerCase()))];
        throw new Error(
          `Cannot reassign ${types.join(' and ')} transaction(s) to category "${destination.name}" because its type is ${destination.type}.`
        );
      }
    } else if (assignedTransactions.length > 0) {
      throw new Error(
        'Cannot delete category because transactions are assigned to it. Please choose a compatible reassignment category.'
      );
    }
    await this.categoryRepo.delete(id, reassignToCategoryId);
  }
}
