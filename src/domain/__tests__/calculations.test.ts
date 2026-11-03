import {
  calculateAccountBalance,
  calculateTotalBalance,
  calculateEffectiveExpense,
  calculateMaxRefundAllowed,
  calculateMonthlySpending,
  calculateMonthlyIncome,
  calculateCategoryBudgetProgress,
  getNextMonth,
} from '../calculations';
import { Account, Budget, Refund, Transaction } from '../models';
import { toPaise, formatCurrency, parseCurrencyInput } from '../money';

describe('Financial Rules and Calculations', () => {
  const accountA: Account = {
    id: 'acc-1',
    name: 'Primary Bank',
    type: 'BANK',
    openingBalancePaise: 2500000, // ₹25,000.00
    isArchived: false,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  const accountB: Account = {
    id: 'acc-2',
    name: 'Cash Wallet',
    type: 'CASH',
    openingBalancePaise: 500000, // ₹5,000.00
    isArchived: false,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  describe('Money & Precision', () => {
    test('converts rupees to paise accurately', () => {
      expect(toPaise(25000)).toBe(2500000);
      expect(toPaise('25000.50')).toBe(2500050);
      expect(toPaise('0.99')).toBe(99);
    });

    test('formats currency properly in Indian numbering format', () => {
      expect(formatCurrency(2500000)).toBe('₹25,000.00');
      expect(formatCurrency(845000)).toBe('₹8,450.00');
      expect(formatCurrency(-120050)).toBe('-₹1,200.50');
    });

    test('parses currency input safely', () => {
      expect(parseCurrencyInput('1500')).toBe(150000);
      expect(parseCurrencyInput('₹1,500.50')).toBe(150050);
      expect(parseCurrencyInput('')).toBe(0);
    });
  });

  describe('Account Balances and Transactions', () => {
    test('transfer changes each wallet by equal opposite amounts and leaves total unchanged', () => {
      const transfer: Transaction = { id:'move', type:'TRANSFER', amountPaise:12500, date:'2026-10-01', description:'Move', accountId:accountA.id, toAccountId:accountB.id, createdAt:'2026-10-01', updatedAt:'2026-10-01' };
      const before = calculateTotalBalance([accountA,accountB],[],[]);
      expect(calculateAccountBalance(accountA,[transfer],[])).toBe(accountA.openingBalancePaise-12500);
      expect(calculateAccountBalance(accountB,[transfer],[])).toBe(accountB.openingBalancePaise+12500);
      expect(calculateTotalBalance([accountA,accountB],[transfer],[])).toBe(before);
    });
    test('calculates balance with opening balance, income, and expense', () => {
      const transactions: Transaction[] = [
        {
          id: 'tx-1',
          type: 'INCOME',
          amountPaise: 1000000, // +₹10,000
          date: '2026-10-01',
          description: 'Salary',
          accountId: 'acc-1',
          createdAt: '2026-10-01',
          updatedAt: '2026-10-01',
        },
        {
          id: 'tx-2',
          type: 'EXPENSE',
          amountPaise: 300000, // -₹3,000
          date: '2026-10-05',
          description: 'Groceries',
          accountId: 'acc-1',
          createdAt: '2026-10-05',
          updatedAt: '2026-10-05',
        },
      ];

      const balance = calculateAccountBalance(accountA, transactions, []);
      // 25,000 + 10,000 - 3,000 = 32,000
      expect(balance).toBe(3200000);
    });

    test('transfers move money between accounts without altering total aggregate balance', () => {
      const transfer: Transaction = {
        id: 'tx-transfer',
        type: 'TRANSFER',
        amountPaise: 400000, // ₹4,000 from Bank to Cash
        date: '2026-10-10',
        description: 'ATM withdrawal',
        accountId: 'acc-1', // Source
        toAccountId: 'acc-2', // Destination
        createdAt: '2026-10-10',
        updatedAt: '2026-10-10',
      };

      const transactions = [transfer];
      const balA = calculateAccountBalance(accountA, transactions, []);
      const balB = calculateAccountBalance(accountB, transactions, []);

      // Bank: 25,000 - 4,000 = 21,000
      expect(balA).toBe(2100000);
      // Cash: 5,000 + 4,000 = 9,000
      expect(balB).toBe(900000);

      // Total balance remains 30,000
      const total = calculateTotalBalance([accountA, accountB], transactions, []);
      expect(total).toBe(3000000);

      // Transfers do not count towards monthly spending or monthly income
      expect(calculateMonthlySpending(transactions, [], '2026-10')).toBe(0);
      expect(calculateMonthlyIncome(transactions, '2026-10')).toBe(0);
    });

    test('reversing/deleting transaction correctly recalculates balance', () => {
      const tx1: Transaction = {
        id: 'tx-1',
        type: 'EXPENSE',
        amountPaise: 500000,
        date: '2026-10-02',
        description: 'Test',
        accountId: 'acc-1',
        createdAt: '2026-10-02',
        updatedAt: '2026-10-02',
      };

      let balance = calculateAccountBalance(accountA, [tx1], []);
      expect(balance).toBe(2000000); // 25,000 - 5,000

      // Simulate deletion by excluding tx1
      balance = calculateAccountBalance(accountA, [], []);
      expect(balance).toBe(2500000);
    });
  });

  describe('Refund Rules', () => {
    const expense: Transaction = {
      id: 'exp-1',
      type: 'EXPENSE',
      amountPaise: 500000, // ₹5,000
      date: '2026-10-03',
      description: 'Shoes',
      accountId: 'acc-1',
      categoryId: 'cat-shopping',
      createdAt: '2026-10-03',
      updatedAt: '2026-10-03',
    };

    test('partial and multiple refunds correctly reduce effective expense', () => {
      const refund1: Refund = {
        id: 'ref-1',
        originalExpenseId: 'exp-1',
        amountPaise: 200000, // ₹2,000
        destinationAccountId: 'acc-1',
        date: '2026-10-06',
        createdAt: '2026-10-06',
      };

      const refund2: Refund = {
        id: 'ref-2',
        originalExpenseId: 'exp-1',
        amountPaise: 100000, // ₹1,000
        destinationAccountId: 'acc-1',
        date: '2026-10-08',
        createdAt: '2026-10-08',
      };

      // Effective expense = 5,000 - 3,000 = 2,000
      const effectiveExpense = calculateEffectiveExpense(expense, [refund1, refund2]);
      expect(effectiveExpense).toBe(200000);

      // Remaining refundable = 5,000 - 3,000 = 2,000
      const maxAllowed = calculateMaxRefundAllowed(expense.amountPaise, [refund1, refund2]);
      expect(maxAllowed).toBe(200000);

      // Refund increases destination account balance
      const accountBal = calculateAccountBalance(accountA, [expense], [refund1, refund2]);
      // 25,000 - 5,000 + 2,000 + 1,000 = 23,000
      expect(accountBal).toBe(2300000);

      // Refund is NOT counted as monthly income
      expect(calculateMonthlyIncome([expense], '2026-10')).toBe(0);

      // Monthly spending reflects net expense (₹2,000)
      const spending = calculateMonthlySpending([expense], [refund1, refund2], '2026-10');
      expect(spending).toBe(200000);
    });
  });

  describe('Budgets and Rollover Algorithm', () => {
    const foodBudget: Budget = {
      id: 'b-1',
      categoryId: 'cat-food',
      monthlyLimitPaise: 500000, // ₹5,000/month
      rolloverEnabled: true,
      createdAt: '2026-08-01',
      updatedAt: '2026-08-01',
    };

    test('calculates budget progress, percentage and remaining without rollover', () => {
      const budgetNoRollover: Budget = {
        ...foodBudget,
        rolloverEnabled: false,
      };

      const expenses: Transaction[] = [
        {
          id: 'exp-f1',
          type: 'EXPENSE',
          amountPaise: 320000, // ₹3,200
          date: '2026-10-05',
          description: 'Dinner',
          accountId: 'acc-1',
          categoryId: 'cat-food',
          createdAt: '2026-10-05',
          updatedAt: '2026-10-05',
        },
      ];

      const progress = calculateCategoryBudgetProgress(
        budgetNoRollover,
        'Food',
        'restaurant',
        '2026-10',
        expenses,
        []
      );

      expect(progress.monthlyLimitPaise).toBe(500000);
      expect(progress.spentPaise).toBe(320000);
      expect(progress.remainingPaise).toBe(180000); // 5,000 - 3,200 = 1,800
      expect(progress.percentage).toBe(64);
      expect(progress.isOverspent).toBe(false);
      expect(progress.carryForwardPaise).toBe(0);
    });

    test('overspending is allowed and clearly flagged', () => {
      const budget: Budget = { ...foodBudget, rolloverEnabled: false };
      const expenses: Transaction[] = [
        {
          id: 'exp-over',
          type: 'EXPENSE',
          amountPaise: 600000, // ₹6,000 spent against ₹5,000 limit
          date: '2026-10-12',
          description: 'Feast',
          accountId: 'acc-1',
          categoryId: 'cat-food',
          createdAt: '2026-10-12',
          updatedAt: '2026-10-12',
        },
      ];

      const progress = calculateCategoryBudgetProgress(
        budget,
        'Food',
        'restaurant',
        '2026-10',
        expenses,
        []
      );

      expect(progress.spentPaise).toBe(600000);
      expect(progress.remainingPaise).toBe(-100000); // -₹1,000
      expect(progress.isOverspent).toBe(true);
      expect(progress.percentage).toBe(120);
    });

    test('rollover accumulates unspent amounts into subsequent months', () => {
      // Month 1 (2026-08): limit ₹5,000, spent ₹3,000 -> leftover ₹2,000
      // Month 2 (2026-09): limit ₹5,000, spent ₹4,000 -> available ₹7,000, spent ₹4,000 -> leftover ₹3,000
      // Month 3 (2026-10): limit ₹5,000 + carryForward ₹3,000 = effectiveLimit ₹8,000
      const expenses: Transaction[] = [
        {
          id: 'e-aug',
          type: 'EXPENSE',
          amountPaise: 300000,
          date: '2026-08-15',
          description: 'Aug Food',
          accountId: 'acc-1',
          categoryId: 'cat-food',
          createdAt: '2026-08-15',
          updatedAt: '2026-08-15',
        },
        {
          id: 'e-sep',
          type: 'EXPENSE',
          amountPaise: 400000,
          date: '2026-09-10',
          description: 'Sep Food',
          accountId: 'acc-1',
          categoryId: 'cat-food',
          createdAt: '2026-09-10',
          updatedAt: '2026-09-10',
        },
        {
          id: 'e-oct',
          type: 'EXPENSE',
          amountPaise: 200000,
          date: '2026-10-04',
          description: 'Oct Food',
          accountId: 'acc-1',
          categoryId: 'cat-food',
          createdAt: '2026-10-04',
          updatedAt: '2026-10-04',
        },
      ];

      const progress = calculateCategoryBudgetProgress(
        foodBudget,
        'Food',
        'restaurant',
        '2026-10',
        expenses,
        []
      );

      expect(progress.carryForwardPaise).toBe(300000); // ₹3,000 carried forward
      expect(progress.effectiveLimitPaise).toBe(800000); // 5,000 + 3,000 = 8,000
      expect(progress.spentPaise).toBe(200000);
      expect(progress.remainingPaise).toBe(600000); // 8,000 - 2,000 = 6,000
      expect(progress.percentage).toBe(25);
    });

    test('rollover carries forward across missing/gap months', () => {
      // Month 1 (2026-08): limit ₹5,000, spent ₹1,000 -> leftover ₹4,000
      // Month 2 (2026-09): GAP MONTH (no spending) -> available ₹5,000 + ₹4,000 = ₹9,000, spent ₹0 -> leftover ₹9,000
      // Month 3 (2026-10): limit ₹5,000 + carryForward ₹9,000 = effectiveLimit ₹14,000
      const expenses: Transaction[] = [
        {
          id: 'e-aug',
          type: 'EXPENSE',
          amountPaise: 100000,
          date: '2026-08-05',
          description: 'Aug Food',
          accountId: 'acc-1',
          categoryId: 'cat-food',
          createdAt: '2026-08-05',
          updatedAt: '2026-08-05',
        },
      ];

      const progress = calculateCategoryBudgetProgress(
        foodBudget,
        'Food',
        'restaurant',
        '2026-10',
        expenses,
        []
      );

      expect(progress.carryForwardPaise).toBe(900000);
      expect(progress.effectiveLimitPaise).toBe(1400000);
    });
  });

  describe('Calendar & Period Utilities', () => {
    test('getNextMonth advances months correctly across year boundaries', () => {
      expect(getNextMonth('2026-01')).toBe('2026-02');
      expect(getNextMonth('2026-11')).toBe('2026-12');
      expect(getNextMonth('2026-12')).toBe('2027-01');
    });
  });
});
