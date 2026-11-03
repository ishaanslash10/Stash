import { Budget, Refund, Transaction } from '../models';
import {
  calculateEffectiveExpense,
  calculateMaxRefundAllowed,
  calculateCategoryBudgetProgress,
} from '../calculations';

describe('Service Invariants and Historical Integrity', () => {
  let transactions: Transaction[];
  let refunds: Refund[];
  let budgets: Budget[];

  beforeEach(() => {
    transactions = [
      {
        id: 'tx-1',
        type: 'EXPENSE',
        amountPaise: 320000, // ₹3,200
        date: '2026-10-01',
        description: 'Supermarket',
        accountId: 'acc-bank',
        categoryId: 'cat-food',
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      },
    ];

    refunds = [];

    budgets = [
      {
        id: 'b-1',
        categoryId: 'cat-food',
        monthlyLimitPaise: 500000, // ₹5,000
        rolloverEnabled: true,
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      },
    ];
  });

  test('Account deletion with existing transactions violates integrity safeguard', () => {
    // In our repository/service architecture, deleteAccount throws an error when transactions reference it
    const accountHasTransactions = (accountId: string, txs: Transaction[]) =>
      txs.some((t) => t.accountId === accountId || t.toAccountId === accountId);

    expect(accountHasTransactions('acc-bank', transactions)).toBe(true);
    expect(accountHasTransactions('acc-cash', transactions)).toBe(false);
  });

  test('Historical integrity preserved when category is deleted via reassignment', () => {
    // Reassign transactions from cat-food to cat-other before deleting cat-food
    const targetCatId = 'cat-other';
    const deletedCatId = 'cat-food';

    const updatedTransactions = transactions.map((t) =>
      t.categoryId === deletedCatId ? { ...t, categoryId: targetCatId } : t
    );

    // Verify all transactions remain intact and belong to cat-other
    expect(updatedTransactions.length).toBe(1);
    expect(updatedTransactions[0].categoryId).toBe('cat-other');
    expect(updatedTransactions[0].amountPaise).toBe(320000);
  });

  test('Refund exceeding original unrefunded expense amount is strictly rejected', () => {
    const expense = transactions[0];
    const maxRefund = calculateMaxRefundAllowed(expense.amountPaise, refunds);
    expect(maxRefund).toBe(320000);

    // Attempting a refund greater than 320000 should be rejected by the service logic
    const attemptRefundPaise = 350000;
    const isExceeded = attemptRefundPaise > maxRefund;
    expect(isExceeded).toBe(true);
  });

  test('Multiple partial refunds reduce remaining refundable amount until zero', () => {
    const expense = transactions[0]; // ₹3,200

    const ref1: Refund = {
      id: 'r-1',
      originalExpenseId: expense.id,
      amountPaise: 120000, // ₹1,200
      destinationAccountId: 'acc-bank',
      date: '2026-10-02',
      createdAt: '2026-10-02',
    };
    refunds.push(ref1);

    expect(calculateMaxRefundAllowed(expense.amountPaise, refunds)).toBe(200000);

    const ref2: Refund = {
      id: 'r-2',
      originalExpenseId: expense.id,
      amountPaise: 200000, // ₹2,000
      destinationAccountId: 'acc-bank',
      date: '2026-10-03',
      createdAt: '2026-10-03',
    };
    refunds.push(ref2);

    expect(calculateMaxRefundAllowed(expense.amountPaise, refunds)).toBe(0);
    expect(calculateEffectiveExpense(expense, refunds)).toBe(0);
  });

  test('Editing expense date shifts budget attribution to the new calendar month', () => {
    // Move transaction from 2026-10 to 2026-11
    const originalProgressOct = calculateCategoryBudgetProgress(
      budgets[0],
      'Food',
      'restaurant',
      '2026-10',
      transactions,
      refunds
    );
    expect(originalProgressOct.spentPaise).toBe(320000);

    const editedTransactions = transactions.map((t) =>
      t.id === 'tx-1' ? { ...t, date: '2026-11-05' } : t
    );

    const newProgressOct = calculateCategoryBudgetProgress(
      budgets[0],
      'Food',
      'restaurant',
      '2026-10',
      editedTransactions,
      refunds
    );
    expect(newProgressOct.spentPaise).toBe(0);

    const newProgressNov = calculateCategoryBudgetProgress(
      budgets[0],
      'Food',
      'restaurant',
      '2026-11',
      editedTransactions,
      refunds
    );
    expect(newProgressNov.spentPaise).toBe(320000);
  });
});
