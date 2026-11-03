import { Budget, BudgetProgress } from '@/domain/models';
import { validateAmount } from '@/domain/money';
import { calculateCategoryBudgetProgress } from '@/domain/calculations';
import { BudgetRepository } from '@/data/repositories/budgetRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';

export class BudgetService {
  constructor(
    private budgetRepo: BudgetRepository,
    private categoryRepo: CategoryRepository,
    private txRepo: TransactionRepository,
    private refundRepo: RefundRepository
  ) {}

  async getAllBudgets(): Promise<Budget[]> {
    return this.budgetRepo.getAll();
  }

  async setBudget(
    categoryId: string,
    monthlyLimitPaise: number,
    rolloverEnabled: boolean
  ): Promise<Budget> {
    validateAmount(monthlyLimitPaise);
    const category = await this.categoryRepo.getById(categoryId);
    if (!category) {
      throw new Error(`Category ${categoryId} not found.`);
    }
    if (category.type === 'INCOME') throw new Error('Budgets can only be assigned to expense categories.');

    const now = new Date().toISOString();
    const existing = await this.budgetRepo.getByCategoryId(categoryId);
    const budget: Budget = {
      id: existing ? existing.id : `b-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      categoryId,
      monthlyLimitPaise,
      rolloverEnabled,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    await this.budgetRepo.upsert(budget);
    return budget;
  }

  async toggleRollover(categoryId: string, enabled: boolean): Promise<void> {
    const existing = await this.budgetRepo.getByCategoryId(categoryId);
    if (!existing) {
      throw new Error(`Budget for category ${categoryId} not found.`);
    }
    const now = new Date().toISOString();
    await this.budgetRepo.upsert({
      ...existing,
      rolloverEnabled: enabled,
      updatedAt: now,
    });
  }

  async removeBudget(categoryId: string): Promise<void> {
    await this.budgetRepo.delete(categoryId);
  }

  async getBudgetProgressForMonth(targetMonth: string): Promise<BudgetProgress[]> {
    const budgets = await this.budgetRepo.getAll();
    const categories = await this.categoryRepo.getAll();
    const transactions = await this.txRepo.getAll();
    const refunds = await this.refundRepo.getAll();

    const categoryMap = new Map(categories.map((c) => [c.id, c]));

    return budgets.map((budget) => {
      const cat = categoryMap.get(budget.categoryId);
      const name = cat ? cat.name : 'Unknown';
      const icon = cat ? cat.iconName : 'pricetag-outline';

      return calculateCategoryBudgetProgress(
        budget,
        name,
        icon,
        targetMonth,
        transactions,
        refunds
      );
    });
  }
}
