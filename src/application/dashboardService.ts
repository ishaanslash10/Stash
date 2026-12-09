import { HomeDashboardSummary } from '@/domain/models';
import {
  calculateTotalBalance,
  calculateMonthlySpending,
  calculateMonthlyIncome,
} from '@/domain/calculations';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { SplitRepository } from '@/data/repositories/splitRepository';
import { BudgetService } from './budgetService';

export class DashboardService {
  constructor(
    private accountRepo: AccountRepository,
    private txRepo: TransactionRepository,
    private refundRepo: RefundRepository,
    private categoryRepo: CategoryRepository,
    private budgetService: BudgetService,
    private splitRepo?: SplitRepository
  ) {}

  async getHomeDashboard(targetMonth: string): Promise<HomeDashboardSummary> {
    const accounts = await this.accountRepo.getAll(true);
    const transactions = await this.txRepo.getAll();
    const refunds = await this.refundRepo.getAll();
    const categories = await this.categoryRepo.getAll();
    const splits = this.splitRepo ? await this.splitRepo.getAll() : [];

    const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

    const totalBalancePaise = calculateTotalBalance(accounts, transactions, refunds);
    const monthlySpendingPaise = calculateMonthlySpending(
      transactions,
      refunds,
      targetMonth,
      splits
    );
    const monthlyIncomePaise = calculateMonthlyIncome(transactions, targetMonth);
    const budgets = await this.budgetService.getBudgetProgressForMonth(targetMonth);

    // Compute refund map
    const refundSumMap = new Map<string, number>();
    for (const r of refunds) {
      const cur = refundSumMap.get(r.originalExpenseId) || 0;
      refundSumMap.set(r.originalExpenseId, cur + r.amountPaise);
    }

    // Top 10 recent transactions
    const recentTransactions = transactions.slice(0, 10).map((tx) => ({
      ...tx,
      accountName: accountMap.get(tx.accountId) || 'Account',
      toAccountName: tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined,
      categoryName: tx.customCategoryName || (tx.categoryId ? categoryMap.get(tx.categoryId) : undefined),
      refundedAmountPaise: refundSumMap.get(tx.id) || 0,
    }));

    return {
      totalBalancePaise,
      monthlySpendingPaise,
      monthlyIncomePaise,
      budgets,
      recentTransactions,
    };
  }
}
