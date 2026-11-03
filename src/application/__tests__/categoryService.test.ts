import { CategoryService } from '../categoryService';

const expenseCategory = { id: 'food', name: 'Food', type: 'EXPENSE', iconName: 'food', isDefault: false, createdAt: '', updatedAt: '' };
const incomeCategory = { id: 'salary', name: 'Salary', type: 'INCOME', iconName: 'cash', isDefault: false, createdAt: '', updatedAt: '' };
const bothCategory = { id: 'mixed', name: 'Mixed', type: 'BOTH', iconName: 'tag', isDefault: false, createdAt: '', updatedAt: '' };
const expense = { id: 'expense-1', type: 'EXPENSE', amountPaise: 1000, date: '2026-11-01', description: 'Meal', accountId: 'bank', categoryId: 'food', createdAt: '', updatedAt: '' };
const income = { id: 'income-1', type: 'INCOME', amountPaise: 2000, date: '2026-11-01', description: 'Pay', accountId: 'bank', categoryId: 'food', createdAt: '', updatedAt: '' };

describe('CategoryService transaction compatibility', () => {
  const categoryRepo = {
    getAll: jest.fn(), getById: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(),
  };
  const transactionRepo = { getAll: jest.fn() };
  const service = new CategoryService(categoryRepo as any, transactionRepo as any);

  beforeEach(() => jest.clearAllMocks());

  test('rejects changing category type when it would invalidate linked transactions', async () => {
    categoryRepo.getById.mockResolvedValue(expenseCategory);
    transactionRepo.getAll.mockResolvedValue([expense]);

    await expect(service.updateCategory('food', { name: 'Food', type: 'INCOME' }))
      .rejects.toThrow('existing expense transaction(s) use this category');
    expect(categoryRepo.update).not.toHaveBeenCalled();
    expect(expense.categoryId).toBe('food');
  });

  test('allows changing to BOTH and preserves valid linked transactions', async () => {
    categoryRepo.getById.mockResolvedValue(expenseCategory);
    transactionRepo.getAll.mockResolvedValue([expense]);

    await service.updateCategory('food', { name: 'Food', type: 'BOTH' });
    expect(categoryRepo.update).toHaveBeenCalledWith(expect.objectContaining({ type: 'BOTH' }));
    expect(expense.categoryId).toBe('food');
  });

  test('rejects changing an income category to expense when income transactions use it', async () => {
    categoryRepo.getById.mockResolvedValue(incomeCategory);
    transactionRepo.getAll.mockResolvedValue([{ ...income, categoryId: 'salary' }]);

    await expect(service.updateCategory('salary', { name: 'Salary', type: 'EXPENSE' }))
      .rejects.toThrow('existing income transaction(s) use this category');
    expect(categoryRepo.update).not.toHaveBeenCalled();
  });

  test('rejects reassignment to an incompatible destination before deletion', async () => {
    categoryRepo.getById.mockResolvedValueOnce(expenseCategory).mockResolvedValueOnce(incomeCategory);
    transactionRepo.getAll.mockResolvedValue([expense]);

    await expect(service.deleteCategory('food', 'salary')).rejects.toThrow('Cannot reassign expense transaction');
    expect(categoryRepo.delete).not.toHaveBeenCalled();
    expect(expense.categoryId).toBe('food');
  });

  test('deletes and reassigns with a compatible destination', async () => {
    categoryRepo.getById.mockResolvedValueOnce(expenseCategory).mockResolvedValueOnce(bothCategory);
    transactionRepo.getAll.mockResolvedValue([expense, income]);

    await service.deleteCategory('food', 'mixed');
    expect(categoryRepo.delete).toHaveBeenCalledWith('food', 'mixed');
  });

  test('rejects deletion with linked transactions when no reassignment is supplied', async () => {
    categoryRepo.getById.mockResolvedValue(expenseCategory);
    transactionRepo.getAll.mockResolvedValue([expense]);

    await expect(service.deleteCategory('food')).rejects.toThrow('choose a compatible reassignment category');
    expect(categoryRepo.delete).not.toHaveBeenCalled();
  });

  test('allows transfer records to follow existing category rules during reassignment', async () => {
    const transfer = { ...expense, type: 'TRANSFER' };
    categoryRepo.getById.mockResolvedValueOnce(expenseCategory).mockResolvedValueOnce(incomeCategory);
    transactionRepo.getAll.mockResolvedValue([transfer]);

    await service.deleteCategory('food', 'salary');
    expect(categoryRepo.delete).toHaveBeenCalledWith('food', 'salary');
  });
});
