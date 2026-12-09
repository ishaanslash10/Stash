import { Account, Budget, BudgetProgress, ExpenseSplit, Refund, Transaction } from './models';

/**
 * Calculates current balance of an account from its opening balance and transactions.
 * Rules:
 * - Income increases destination account balance (+).
 * - Expense decreases source account balance (-).
 * - Transfer decreases source account balance (-) and increases destination account balance (+).
 * - Refund increases destination account balance (+).
 * - Overdraft/negative balance is allowed.
 */
export function calculateAccountBalance(
  account: Account,
  transactions: Transaction[],
  refunds: Refund[]
): number {
  let balance = account.openingBalancePaise;

  for (const tx of transactions) {
    if (tx.type === 'INCOME' && tx.accountId === account.id) {
      balance += tx.amountPaise;
    } else if (tx.type === 'EXPENSE' && tx.accountId === account.id) {
      balance -= tx.amountPaise;
    } else if (tx.type === 'TRANSFER') {
      if (tx.accountId === account.id) {
        // Outgoing transfer
        balance -= tx.amountPaise;
      }
      if (tx.toAccountId === account.id) {
        // Incoming transfer
        balance += tx.amountPaise;
      }
    }
  }

  // Refunds received into this account
  for (const ref of refunds) {
    if (ref.destinationAccountId === account.id) {
      balance += ref.amountPaise;
    }
  }

  return balance;
}

/**
 * Total balance across all accounts, including archived accounts.
 */
export function calculateTotalBalance(
  accounts: Account[],
  transactions: Transaction[],
  refunds: Refund[]
): number {
  return accounts.reduce((total, acc) => {
    return total + calculateAccountBalance(acc, transactions, refunds);
  }, 0);
}

type SplitLookup = ExpenseSplit[] | Map<string, ExpenseSplit>;

function toSplitMap(splits?: SplitLookup): Map<string, ExpenseSplit> | undefined {
  if (!splits) return undefined;
  if (splits instanceof Map) return splits;
  const map = new Map<string, ExpenseSplit>();
  for (const split of splits) {
    map.set(split.expenseTransactionId, split);
  }
  return map;
}

/**
 * Calculate the effective expense amount after accounting for any linked refunds
 * and any friend split (where only the user's personal share counts toward budgets/spending).
 */
export function calculateEffectiveExpense(
  expense: Transaction,
  refunds: Refund[],
  splits?: SplitLookup
): number {
  if (expense.type !== 'EXPENSE') {
    return 0;
  }
  const linkedRefunds = refunds.filter((r) => r.originalExpenseId === expense.id);
  const totalRefunded = linkedRefunds.reduce((sum, r) => sum + r.amountPaise, 0);
  const netAfterRefund = Math.max(0, expense.amountPaise - totalRefunded);

  const split = toSplitMap(splits)?.get(expense.id);
  if (!split) {
    return netAfterRefund;
  }
  return Math.min(Math.max(0, split.userShareAmountPaise), netAfterRefund);
}

/**
 * Calculate the maximum refund that can still be issued against an expense.
 */
export function calculateMaxRefundAllowed(
  expenseAmountPaise: number,
  existingRefunds: Refund[]
): number {
  const totalRefunded = existingRefunds.reduce((sum, r) => sum + r.amountPaise, 0);
  return Math.max(0, expenseAmountPaise - totalRefunded);
}

/**
 * Calculate monthly spending for a specific month (YYYY-MM).
 * Only EXPENSES count towards spending.
 * Refunds reduce the spending in the month of their original expense or the refund date.
 * Per spec: "A refund reduces the effective expense for budget and spending calculations."
 * We attribute the refund reduction to the month of the original expense so historical budgets reflect true net cost.
 */
export function calculateMonthlySpending(
  transactions: Transaction[],
  refunds: Refund[],
  month: string, // YYYY-MM
  splits?: SplitLookup
): number {
  const splitMap = toSplitMap(splits);
  const monthExpenses = transactions.filter(
    (tx) => tx.type === 'EXPENSE' && tx.date.startsWith(month)
  );

  let totalSpending = 0;
  for (const exp of monthExpenses) {
    totalSpending += calculateEffectiveExpense(exp, refunds, splitMap);
  }
  return totalSpending;
}

/**
 * Calculate total income for a specific month (YYYY-MM).
 * Transfers, refunds, and settled split repayments NEVER count as personal income.
 */
export function calculateMonthlyIncome(
  transactions: Transaction[],
  month: string // YYYY-MM
): number {
  return transactions
    .filter((tx) => tx.type === 'INCOME' && tx.date.startsWith(month))
    .reduce((sum, tx) => {
      const settledRepayment = Math.min(
        tx.amountPaise,
        Math.max(0, tx.splitSettledAmountPaise ?? 0)
      );
      return sum + (tx.amountPaise - settledRepayment);
    }, 0);
}

/**
 * Helper to advance or step months in YYYY-MM format.
 */
export function getNextMonth(monthStr: string): string {
  const [year, month] = monthStr.split('-').map(Number);
  if (month === 12) {
    return `${year + 1}-01`;
  }
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

export function compareMonths(m1: string, m2: string): number {
  return m1.localeCompare(m2);
}

/**
 * Deterministic Category Budget Rollover Algorithm:
 *
 * For a given category budget and target month:
 * 1. If rollover is disabled:
 *    - carryForward = 0
 *    - effectiveLimit = monthlyLimit
 *    - spent = net expenses in target month
 *    - remaining = effectiveLimit - spent
 * 2. If rollover is enabled:
 *    - Determine the start month (the earliest transaction month for this category, or budget creation month, or up to 12 months prior).
 *    - Simulate month-by-month up to target month:
 *      - in month m:
 *        effectiveLimit(m) = monthlyLimit + carryForward(m)
 *        spent(m) = net expenses in month m
 *        unused(m) = effectiveLimit(m) - spent(m)
 *        carryForward(m + 1) = unused(m) (can be positive if under budget, or negative if over budget)
 *    - In target month:
 *      carryForward = accumulated carryForward
 *      effectiveLimit = monthlyLimit + carryForward
 *      spent = net expenses in target month
 *      remaining = effectiveLimit - spent
 */
export function calculateCategoryBudgetProgress(
  budget: Budget,
  categoryName: string,
  categoryIcon: string,
  targetMonth: string, // YYYY-MM
  allTransactions: Transaction[],
  allRefunds: Refund[],
  splits?: SplitLookup
): BudgetProgress {
  const splitMap = toSplitMap(splits);
  const categoryExpenses = allTransactions.filter((tx) => {
    if (tx.type !== 'EXPENSE') return false;
    if (budget.customCategoryId || budget.customCategoryName) {
      if (budget.customCategoryId && tx.customCategoryId === budget.customCategoryId) {
        return true;
      }
      if (
        budget.customCategoryName &&
        tx.customCategoryName &&
        tx.customCategoryName.trim().toLowerCase() === budget.customCategoryName.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    }
    return tx.categoryId === budget.categoryId && !tx.customCategoryId && !tx.customCategoryName;
  });

  let carryForwardPaise = 0;

  if (budget.rolloverEnabled) {
    // Find the earliest month with transactions for this category, or at most 6 months before targetMonth
    const budgetStartMonth = budget.createdAt ? budget.createdAt.slice(0, 7) : targetMonth;
    let earliestMonth = targetMonth;

    for (const exp of categoryExpenses) {
      const expMonth = exp.date.slice(0, 7);
      if (compareMonths(expMonth, earliestMonth) < 0) {
        earliestMonth = expMonth;
      }
    }
    if (compareMonths(budgetStartMonth, earliestMonth) < 0) {
      earliestMonth = budgetStartMonth;
    }

    // Iterate month by month from earliestMonth up to month immediately before targetMonth
    let currMonth = earliestMonth;
    let simCarryForward = 0;

    while (compareMonths(currMonth, targetMonth) < 0) {
      const monthExpenses = categoryExpenses.filter((tx) => tx.date.startsWith(currMonth));
      let monthSpent = 0;
      for (const exp of monthExpenses) {
        monthSpent += calculateEffectiveExpense(exp, allRefunds, splitMap);
      }

      const availableInMonth = budget.monthlyLimitPaise + simCarryForward;
      const unusedInMonth = availableInMonth - monthSpent;
      simCarryForward = unusedInMonth; // carries to next month

      currMonth = getNextMonth(currMonth);
    }

    carryForwardPaise = simCarryForward;
  }

  // Calculate for targetMonth
  const targetExpenses = categoryExpenses.filter((tx) => tx.date.startsWith(targetMonth));
  let spentPaise = 0;
  for (const exp of targetExpenses) {
    spentPaise += calculateEffectiveExpense(exp, allRefunds, splitMap);
  }

  const effectiveLimitPaise = Math.max(0, budget.monthlyLimitPaise + carryForwardPaise);
  const remainingPaise = effectiveLimitPaise - spentPaise;
  const isOverspent = remainingPaise < 0;

  let percentage = 0;
  if (effectiveLimitPaise > 0) {
    percentage = Math.round((spentPaise / effectiveLimitPaise) * 100);
  } else if (spentPaise > 0) {
    percentage = 100;
  }

  return {
    budgetId: budget.id,
    categoryId: budget.categoryId,
    customCategoryId: budget.customCategoryId,
    customCategoryName: budget.customCategoryName,
    categoryName,
    categoryIcon,
    month: targetMonth,
    monthlyLimitPaise: budget.monthlyLimitPaise,
    rolloverEnabled: budget.rolloverEnabled,
    carryForwardPaise,
    effectiveLimitPaise,
    spentPaise,
    remainingPaise,
    percentage,
    isOverspent,
  };
}
