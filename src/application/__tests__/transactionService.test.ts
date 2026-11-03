import { TransactionService } from '../transactionService';

const account = { id: 'a', name: 'Bank', type: 'BANK', openingBalancePaise: 0, isArchived: false, createdAt: '', updatedAt: '' } as const;
const tx = { id: 't', type: 'EXPENSE', amountPaise: 1000, date: '2026-11-01', description: 'Meal', accountId: 'a', categoryId: 'food', createdAt: '', updatedAt: '' } as const;

describe('TransactionService integrity checks', () => {
  const txRepo = { getById: jest.fn(), getCategoryById: jest.fn(), update: jest.fn(), create: jest.fn(), delete: jest.fn(), getAll: jest.fn() };
  const accountRepo = { getById: jest.fn(), getSelectableById: jest.fn() };
  const refundRepo = { getByExpenseId: jest.fn() };
  const service = new TransactionService(txRepo as any, accountRepo as any, refundRepo as any);

  beforeEach(() => jest.clearAllMocks());

  test('refuses updates that reference a missing account or an income-only category', async () => {
    txRepo.getById.mockResolvedValue(tx);
    accountRepo.getById.mockResolvedValue(null);
    await expect(service.updateTransaction('t', { amountPaise: 1000, description: 'Meal', date: '2026-11-01', accountId: 'missing', categoryId: 'food' })).rejects.toThrow('Account not found');
    expect(txRepo.update).not.toHaveBeenCalled();

    accountRepo.getById.mockResolvedValue(account);
    txRepo.getCategoryById.mockResolvedValue({ id:'food', type:'INCOME' });
    await expect(service.updateTransaction('t', { amountPaise: 1000, description: 'Meal', date: '2026-11-01', accountId: 'a', categoryId: 'food' })).rejects.toThrow('Valid expense category');
  });

  test('refuses transaction dates with invalid formatting', async () => {
    txRepo.getById.mockResolvedValue(tx);
    await expect(service.updateTransaction('t', { amountPaise: 1000, description: 'Meal', date: '11/01/2026', accountId: 'a', categoryId: 'food' })).rejects.toThrow('calendar date');
  });
});
