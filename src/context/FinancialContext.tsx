import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  Account,
  Category,
  HomeDashboardSummary,
  Refund,
  Transaction,
} from '@/domain/models';
import { getAppContainer, AppContainer } from '@/application/container';
import { FinancialDataLoader, mutateAndRefresh } from './financialDataLoader';

interface FinancialContextType {
  isInitialized: boolean;
  isLoading: boolean;
  error: string | null;
  refreshError: string | null;
  currentMonth: string; // YYYY-MM
  setCurrentMonth: (month: string) => void;
  dashboard: HomeDashboardSummary | null;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  refunds: Refund[];
  refresh: () => Promise<void>;
  retry: () => Promise<void>;

  // Service access
  container: AppContainer | null;

  // Convenience mutations
  createIncome: (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId?: string;
    note?: string;
  }) => Promise<void>;

  createIncomeWithAllocation: (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId?: string;
    note?: string;
    allocationAmountPaise: number;
    toAccountId: string;
  }) => Promise<void>;

  createExpense: (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId: string;
    note?: string;
  }) => Promise<void>;

  createTransfer: (params: {
    amountPaise: number;
    description: string;
    date: string;
    fromAccountId: string;
    toAccountId: string;
    note?: string;
  }) => Promise<void>;

  updateTransaction: (
    id: string,
    params: {
      amountPaise: number;
      description: string;
      date: string;
      accountId: string;
      toAccountId?: string;
      categoryId?: string;
      note?: string;
    }
  ) => Promise<void>;

  deleteTransaction: (id: string) => Promise<void>;

  createRefund: (params: {
    originalExpenseId: string;
    amountPaise: number;
    destinationAccountId: string;
    date: string;
    note?: string;
  }) => Promise<void>;

  deleteRefund: (id: string) => Promise<void>;

  createAccount: (params: {
    name: string;
    type: Account['type'];
    openingBalancePaise: number;
    description?: string;
  }) => Promise<void>;

  updateAccount: (
    id: string,
    params: {
      name: string;
      type: Account['type'];
      openingBalancePaise: number;
      description?: string;
      isArchived?: boolean;
    }
  ) => Promise<void>;

  deleteAccount: (id: string) => Promise<void>;

  createCategory: (params: {
    name: string;
    type: Category['type'];
    iconName?: string;
  }) => Promise<void>;

  updateCategory: (
    id: string,
    params: {
      name: string;
      type: Category['type'];
      iconName?: string;
    }
  ) => Promise<void>;

  deleteCategory: (id: string, reassignToCategoryId?: string) => Promise<void>;

  setBudget: (
    categoryId: string,
    monthlyLimitPaise: number,
    rolloverEnabled: boolean
  ) => Promise<void>;

  toggleBudgetRollover: (categoryId: string, enabled: boolean) => Promise<void>;

  removeBudget: (categoryId: string) => Promise<void>;

  resetToDemo: () => Promise<void>;

  clearAllData: () => Promise<void>;
}

const FinancialContext = createContext<FinancialContextType | null>(null);

export const FinancialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [container, setContainer] = useState<AppContainer | null>(null);
  const containerRef = useRef<AppContainer | null>(null);
  const [dataLoader] = useState(() => new FinancialDataLoader());
  const [loadState, setLoadState] = useState(() => dataLoader.getState());
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  useEffect(() => dataLoader.subscribe(setLoadState), [dataLoader]);

  const refresh = useCallback(async () => {
    await dataLoader.reload(async () => {
      let appContainer = containerRef.current;
      if (!appContainer) {
        appContainer = await getAppContainer();
        containerRef.current = appContainer;
        setContainer(appContainer);
      }

      const [dashData, accs, cats, txs, refs] = await Promise.all([
        appContainer.dashboardService.getHomeDashboard(currentMonth),
        appContainer.accountService.getAccountsWithBalances(true),
        appContainer.categoryService.getCategories(),
        appContainer.transactionService.getTransactions(),
        appContainer.refundService.getAllRefunds(),
      ]);

      return {
        dashboard: dashData,
        accounts: accs,
        categories: cats,
        transactions: txs,
        refunds: refs,
      };
    });
  }, [currentMonth, dataLoader]);

  useEffect(() => {
    // The loader records failures in context state; this effect has no caller
    // to receive the rejected promise. Mutations and explicit retries still
    // receive the rejection from refresh().
    void refresh().catch(() => undefined);
  }, [refresh]);

  const runMutation = useCallback(async (mutation: (appContainer: AppContainer) => Promise<unknown>) => {
    if (!container) return;
    await mutateAndRefresh(() => mutation(container), refresh);
  }, [container, refresh]);

  // Convenience mutations
  const createIncome = async (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId?: string;
    note?: string;
  }) => {
    await runMutation((appContainer) => appContainer.transactionService.createIncome(params));
  };

  const createIncomeWithAllocation = async (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId?: string;
    note?: string;
    allocationAmountPaise: number;
    toAccountId: string;
  }) => {
    await runMutation((appContainer) => appContainer.transactionService.createIncomeWithAllocation(params));
  };

  const createExpense = async (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId: string;
    note?: string;
  }) => {
    await runMutation((appContainer) => appContainer.transactionService.createExpense(params));
  };

  const createTransfer = async (params: {
    amountPaise: number;
    description: string;
    date: string;
    fromAccountId: string;
    toAccountId: string;
    note?: string;
  }) => {
    await runMutation((appContainer) => appContainer.transactionService.createTransfer(params));
  };

  const updateTransaction = async (
    id: string,
    params: {
      amountPaise: number;
      description: string;
      date: string;
      accountId: string;
      toAccountId?: string;
      categoryId?: string;
      note?: string;
    }
  ) => {
    await runMutation((appContainer) => appContainer.transactionService.updateTransaction(id, params));
  };

  const deleteTransaction = async (id: string) => {
    await runMutation((appContainer) => appContainer.transactionService.deleteTransaction(id));
  };

  const createRefund = async (params: {
    originalExpenseId: string;
    amountPaise: number;
    destinationAccountId: string;
    date: string;
    note?: string;
  }) => {
    await runMutation((appContainer) => appContainer.refundService.createRefund(params));
  };

  const deleteRefund = async (id: string) => {
    await runMutation((appContainer) => appContainer.refundService.deleteRefund(id));
  };

  const createAccount = async (params: {
    name: string;
    type: Account['type'];
    openingBalancePaise: number;
    description?: string;
  }) => {
    await runMutation((appContainer) => appContainer.accountService.createAccount(params));
  };

  const updateAccount = async (
    id: string,
    params: {
      name: string;
      type: Account['type'];
      openingBalancePaise: number;
      description?: string;
      isArchived?: boolean;
    }
  ) => {
    await runMutation((appContainer) => appContainer.accountService.updateAccount(id, params));
  };

  const deleteAccount = async (id: string) => {
    await runMutation((appContainer) => appContainer.accountService.deleteAccount(id));
  };

  const createCategory = async (params: {
    name: string;
    type: Category['type'];
    iconName?: string;
  }) => {
    await runMutation((appContainer) => appContainer.categoryService.createCategory(params));
  };

  const updateCategory = async (
    id: string,
    params: {
      name: string;
      type: Category['type'];
      iconName?: string;
    }
  ) => {
    await runMutation((appContainer) => appContainer.categoryService.updateCategory(id, params));
  };

  const deleteCategory = async (id: string, reassignToCategoryId?: string) => {
    await runMutation((appContainer) => appContainer.categoryService.deleteCategory(id, reassignToCategoryId));
  };

  const setBudget = async (
    categoryId: string,
    monthlyLimitPaise: number,
    rolloverEnabled: boolean
  ) => {
    await runMutation((appContainer) => appContainer.budgetService.setBudget(categoryId, monthlyLimitPaise, rolloverEnabled));
  };

  const toggleBudgetRollover = async (categoryId: string, enabled: boolean) => {
    await runMutation((appContainer) => appContainer.budgetService.toggleRollover(categoryId, enabled));
  };

  const removeBudget = async (categoryId: string) => {
    await runMutation((appContainer) => appContainer.budgetService.removeBudget(categoryId));
  };

  const resetToDemo = async () => {
    await runMutation((appContainer) => appContainer.settingsService.resetToDemoData());
  };

  const clearAllData = async () => {
    await runMutation((appContainer) => appContainer.settingsService.clearAllData());
  };

  return (
    <FinancialContext.Provider
      value={{
        isInitialized: loadState.isInitialized,
        isLoading: loadState.isLoading,
        error: loadState.error,
        refreshError: loadState.refreshError,
        currentMonth,
        setCurrentMonth,
        dashboard: loadState.dashboard,
        accounts: loadState.accounts,
        categories: loadState.categories,
        transactions: loadState.transactions,
        refunds: loadState.refunds,
        refresh,
        retry: refresh,
        container,
        createIncome,
        createIncomeWithAllocation,
        createExpense,
        createTransfer,
        updateTransaction,
        deleteTransaction,
        createRefund,
        deleteRefund,
        createAccount,
        updateAccount,
        deleteAccount,
        createCategory,
        updateCategory,
        deleteCategory,
        setBudget,
        toggleBudgetRollover,
        removeBudget,
        resetToDemo,
        clearAllData,
      }}
    >
      {children}
    </FinancialContext.Provider>
  );
};

export function useFinancial(): FinancialContextType {
  const ctx = useContext(FinancialContext);
  if (!ctx) {
    throw new Error('useFinancial must be used within a FinancialProvider');
  }
  return ctx;
}
