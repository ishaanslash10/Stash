import { Account } from '@/domain/models';
import { RefundService } from '../refundService';
import { TransactionService } from '../transactionService';

const account: Account = {
  id: 'a', name: 'Bank', type: 'BANK', openingBalancePaise: 0,
  isArchived: false, createdAt: '', updatedAt: '',
};
const savings: Account = { ...account, id: 's', type: 'SAVINGS' };

describe('financial service calendar date validation', () => {
  const txRepo = {
    create: jest.fn(), createAtomically: jest.fn(), update: jest.fn(),
    getById: jest.fn().mockResolvedValue({
      id: 'expense', type: 'EXPENSE', amountPaise: 1000, accountId: 'a',
      date: '2026-01-01', description: 'Meal', categoryId: 'food',
    }),
    getCategoryById: jest.fn().mockResolvedValue({ id: 'food', type: 'EXPENSE' }),
  };
  const accountRepo = {
    getSelectableById: jest.fn(async (id: string) => id === 's' ? savings : account),
    getById: jest.fn().mockResolvedValue(account),
  };
  const refundRepo = { getByExpenseId: jest.fn().mockResolvedValue([]), create: jest.fn() };
  const transactionService = new TransactionService(txRepo as any, accountRepo as any, refundRepo as any);
  const refundService = new RefundService(refundRepo as any, txRepo as any, accountRepo as any);

  beforeEach(() => jest.clearAllMocks());

  test('rejects impossible dates for income, expense, transfer, allocation, and transaction edits', async () => {
    await expect(transactionService.createIncome({
      amountPaise: 1000, description: 'Salary', date: '2024-02-30', accountId: 'a',
    })).rejects.toThrow(/calendar date/);
    await expect(transactionService.createExpense({
      amountPaise: 1000, description: 'Meal', date: '2026-04-31', accountId: 'a', categoryId: 'food',
    })).rejects.toThrow(/calendar date/);
    await expect(transactionService.createTransfer({
      amountPaise: 1000, description: 'Move', date: '2026-13-01', fromAccountId: 'a', toAccountId: 's',
    })).rejects.toThrow(/calendar date/);
    await expect(transactionService.createIncomeWithAllocation({
      amountPaise: 1000, description: 'Salary', date: ' 2026-01-01', accountId: 'a',
      allocationAmountPaise: 200, toAccountId: 's',
    })).rejects.toThrow(/calendar date/);
    await expect(transactionService.updateTransaction('expense', {
      amountPaise: 1000, description: 'Meal', date: '2026-02-29', accountId: 'a', categoryId: 'food',
    })).rejects.toThrow(/calendar date/);

    expect(txRepo.create).not.toHaveBeenCalled();
    expect(txRepo.createAtomically).not.toHaveBeenCalled();
    expect(txRepo.update).not.toHaveBeenCalled();
  });

  test('rejects impossible and whitespace-padded refund dates before persistence', async () => {
    await expect(refundService.createRefund({
      originalExpenseId: 'expense', amountPaise: 100,
      destinationAccountId: 'a', date: '2026-02-29',
    })).rejects.toThrow(/calendar date/);
    await expect(refundService.createRefund({
      originalExpenseId: 'expense', amountPaise: 100,
      destinationAccountId: 'a', date: '2026-01-01 ',
    })).rejects.toThrow(/calendar date/);
    expect(refundRepo.create).not.toHaveBeenCalled();
  });
});
