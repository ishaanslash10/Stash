import { getDatabase } from '@/data/database';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';
import { BudgetRepository } from '@/data/repositories/budgetRepository';
import { SettingsRepository } from '@/data/repositories/settingsRepository';
import { PendingTransactionRepository } from '@/data/repositories/pendingTransactionRepository';
import { CustomCategoryRepository } from '@/data/repositories/customCategoryRepository';
import { AccountService } from './accountService';
import { TransactionService } from './transactionService';
import { RefundService } from './refundService';
import { CategoryService } from './categoryService';
import { CustomCategoryService } from './customCategoryService';
import { BudgetService } from './budgetService';
import { DashboardService } from './dashboardService';
import { SettingsService } from './settingsService';
import { PendingTransactionService } from './pendingTransactionService';

export interface AppContainer {
  accountService: AccountService;
  transactionService: TransactionService;
  refundService: RefundService;
  categoryService: CategoryService;
  customCategoryService: CustomCategoryService;
  budgetService: BudgetService;
  dashboardService: DashboardService;
  settingsService: SettingsService;
  pendingTransactionService: PendingTransactionService;
}

let containerInstance: AppContainer | null = null;
let containerPromise: Promise<AppContainer> | null = null;

export async function getAppContainer(): Promise<AppContainer> {
  if (containerInstance) {
    return containerInstance;
  }
  if (containerPromise) {
    return containerPromise;
  }

  containerPromise = (async () => {
    try {
      const db = await getDatabase();

      const accountRepo = new AccountRepository(db);
      const categoryRepo = new CategoryRepository(db);
      const txRepo = new TransactionRepository(db);
      const refundRepo = new RefundRepository(db);
      const budgetRepo = new BudgetRepository(db);
      const settingsRepo = new SettingsRepository(db);
      const pendingRepo = new PendingTransactionRepository(db, txRepo);
      const customCategoryRepo = new CustomCategoryRepository(db);

      const accountService = new AccountService(accountRepo, txRepo, refundRepo);
      const transactionService = new TransactionService(txRepo, accountRepo, refundRepo);
      const refundService = new RefundService(refundRepo, txRepo, accountRepo);
      const categoryService = new CategoryService(categoryRepo, txRepo);
      const customCategoryService = new CustomCategoryService(customCategoryRepo);
      const budgetService = new BudgetService(budgetRepo, categoryRepo, txRepo, refundRepo);
      const dashboardService = new DashboardService(
        accountRepo,
        txRepo,
        refundRepo,
        categoryRepo,
        budgetService
      );
      const settingsService = new SettingsService(settingsRepo, db);
      const pendingTransactionService = new PendingTransactionService(
        pendingRepo,
        accountRepo,
        categoryRepo
      );

      containerInstance = {
        accountService,
        transactionService,
        refundService,
        categoryService,
        customCategoryService,
        budgetService,
        dashboardService,
        settingsService,
        pendingTransactionService,
      };

      return containerInstance;
    } catch (error) {
      containerPromise = null;
      throw error;
    }
  })();

  return containerPromise;
}
