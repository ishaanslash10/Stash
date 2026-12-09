import { Budget, BudgetProgress } from '@/domain/models';
import { validateAmount } from '@/domain/money';
import { calculateCategoryBudgetProgress } from '@/domain/calculations';
import { BudgetRepository, buildBudgetKey } from '@/data/repositories/budgetRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';
import { SplitRepository } from '@/data/repositories/splitRepository';

export interface BudgetCustomMeta {
  customCategoryId?: string;
  customCategoryName?: string;
  budgetId?: string;
}

export class BudgetService {
  constructor(
    private budgetRepo: BudgetRepository,
    private categoryRepo: CategoryRepository,
    private txRepo: TransactionRepository,
    private refundRepo: RefundRepository,
    private splitRepo?: SplitRepository
  ) {}

  async getAllBudgets(): Promise<Budget[]> {
    return this.budgetRepo.getAll();
  }

  async setBudget(
    categoryId: string,
    monthlyLimitPaise: number,
    rolloverEnabled: boolean,
    customMeta?: BudgetCustomMeta
  ): Promise<Budget> {
    validateAmount(monthlyLimitPaise);
    const customCategoryName = customMeta?.customCategoryName?.trim() || undefined;
    const customCategoryId = customMeta?.customCategoryId || undefined;
    const resolvedCategoryId =
      categoryId || (customCategoryId || customCategoryName ? 'cat-other' : '');

    const category = await this.categoryRepo.getById(resolvedCategoryId);
    if (!category) {
      throw new Error(`Category ${resolvedCategoryId} not found.`);
    }
    if (category.type === 'INCOME') throw new Error('Budgets can only be assigned to expense categories.');

    const now = new Date().toISOString();
    const existingByTarget = await this.budgetRepo.getByCategoryId(
      resolvedCategoryId,
      customCategoryId,
      customCategoryName
    );
    const existingById = customMeta?.budgetId
      ? await this.budgetRepo.getById(customMeta.budgetId)
      : null;

    if (
      existingById &&
      buildBudgetKey(
        existingById.categoryId,
        existingById.customCategoryId,
        existingById.customCategoryName
      ) !== buildBudgetKey(resolvedCategoryId, customCategoryId, customCategoryName)
    ) {
      await this.budgetRepo.deleteById(existingById.id);
    }

    const existing = existingByTarget ?? existingById;
    const budget: Budget = {
      id: existing ? existing.id : `b-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      categoryId: resolvedCategoryId,
      customCategoryId: customCategoryId ?? existingByTarget?.customCategoryId,
      customCategoryName: customCategoryName ?? existingByTarget?.customCategoryName,
      monthlyLimitPaise,
      rolloverEnabled,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    await this.budgetRepo.upsert(budget);
    return budget;
  }

  async toggleRollover(
    categoryId: string,
    enabled: boolean,
    customMeta?: Pick<BudgetCustomMeta, 'customCategoryId' | 'customCategoryName'>
  ): Promise<void> {
    const existing = await this.budgetRepo.getByCategoryId(
      categoryId,
      customMeta?.customCategoryId,
      customMeta?.customCategoryName
    );
    if (!existing) {
      throw new Error(`Budget for category ${customMeta?.customCategoryName || categoryId} not found.`);
    }
    const now = new Date().toISOString();
    await this.budgetRepo.upsert({
      ...existing,
      rolloverEnabled: enabled,
      updatedAt: now,
    });
  }

  async removeBudget(
    categoryId: string,
    customMeta?: Pick<BudgetCustomMeta, 'customCategoryId' | 'customCategoryName'>
  ): Promise<void> {
    await this.budgetRepo.delete(
      categoryId,
      customMeta?.customCategoryId,
      customMeta?.customCategoryName
    );
  }

  async getBudgetProgressForMonth(targetMonth: string): Promise<BudgetProgress[]> {
    const budgets = await this.budgetRepo.getAll();
    const categories = await this.categoryRepo.getAll();
    const transactions = await this.txRepo.getAll();
    const refunds = await this.refundRepo.getAll();
    const splits = this.splitRepo ? await this.splitRepo.getAll() : [];

    const categoryMap = new Map(categories.map((c) => [c.id, c]));

    return budgets.map((budget) => {
      const cat = categoryMap.get(budget.categoryId);
      const name = budget.customCategoryName || (cat ? cat.name : 'Unknown');
      const icon = budget.customCategoryName
        ? 'pricetag-outline'
        : cat
          ? cat.iconName
          : 'pricetag-outline';

      return calculateCategoryBudgetProgress(
        budget,
        name,
        icon,
        targetMonth,
        transactions,
        refunds,
        splits
      );
    });
  }
}
