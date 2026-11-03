import { TransactionService } from '../transactionService';

const account = { id: 'bank', name: 'Bank', type: 'BANK', openingBalancePaise: 0, isArchived: false, createdAt: '', updatedAt: '' };

describe('TransactionService category compatibility', () => {
  const txRepo = {
    getCategoryById: jest.fn(), create: jest.fn(), createAtomically: jest.fn(),
  };
  const accountRepo = { getSelectableById: jest.fn() };
  const refundRepo = {};
  const service = new TransactionService(txRepo as any, accountRepo as any, refundRepo as any);

  beforeEach(() => {
    jest.clearAllMocks();
    accountRepo.getSelectableById.mockResolvedValue(account);
  });

  test('accepts matching income and expense category types', async () => {
    txRepo.getCategoryById.mockResolvedValueOnce({ id: 'salary', type: 'INCOME' });
    txRepo.getCategoryById.mockResolvedValueOnce({ id: 'food', type: 'EXPENSE' });

    await service.createIncome({ amountPaise: 1000, description: 'Pay', date: '2026-11-01', accountId: 'bank', categoryId: 'salary' });
    await service.createExpense({ amountPaise: 1000, description: 'Meal', date: '2026-11-01', accountId: 'bank', categoryId: 'food' });
    expect(txRepo.create).toHaveBeenCalledTimes(2);
  });

  test('accepts BOTH categories for income and expense', async () => {
    txRepo.getCategoryById.mockResolvedValue({ id: 'mixed', type: 'BOTH' });

    await service.createIncome({ amountPaise: 1000, description: 'Pay', date: '2026-11-01', accountId: 'bank', categoryId: 'mixed' });
    await service.createExpense({ amountPaise: 1000, description: 'Meal', date: '2026-11-01', accountId: 'bank', categoryId: 'mixed' });
    expect(txRepo.create).toHaveBeenCalledTimes(2);
  });

  test.each([
    { transaction: 'income', category: { id: 'food', type: 'EXPENSE' } },
    { transaction: 'expense', category: { id: 'salary', type: 'INCOME' } },
  ])('rejects an incompatible $transaction category before writing', async ({ transaction, category }) => {
    txRepo.getCategoryById.mockResolvedValue(category);
    const operation = transaction === 'income'
      ? service.createIncome({ amountPaise: 1000, description: 'Entry', date: '2026-11-01', accountId: 'bank', categoryId: category.id })
      : service.createExpense({ amountPaise: 1000, description: 'Entry', date: '2026-11-01', accountId: 'bank', categoryId: category.id });

    await expect(operation).rejects.toThrow('category');
    expect(txRepo.create).not.toHaveBeenCalled();
  });
});
