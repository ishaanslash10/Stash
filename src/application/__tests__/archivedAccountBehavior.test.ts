import { Account } from '@/domain/models';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { calculateAccountBalance, calculateTotalBalance } from '@/domain/calculations';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { AccountService } from '../accountService';
import { DashboardService } from '../dashboardService';
import { RefundService } from '../refundService';
import { TransactionService } from '../transactionService';

const activeAccount: Account = {
  id: 'active', name: 'Active', type: 'BANK', openingBalancePaise: 10000,
  isArchived: false, createdAt: '2026-01-01', updatedAt: '2026-01-01',
};
const archivedAccount: Account = {
  ...activeAccount, id: 'archived', name: 'Archived', isArchived: true,
};

describe('Archived account behavior', () => {
  test('includes archived balances in the aggregate and keeps their transaction history reflected', async () => {
    const transactions = [{
      id: 'old-expense', type: 'EXPENSE' as const, amountPaise: 5000,
      date: '2026-10-01', description: 'Old expense', accountId: archivedAccount.id,
      createdAt: '2026-10-01', updatedAt: '2026-10-01',
    }];
    const refunds = [{
      id: 'old-refund', originalExpenseId: 'old-expense', amountPaise: 1000,
      destinationAccountId: archivedAccount.id, date: '2026-10-02', createdAt: '2026-10-02',
    }];

    expect(calculateAccountBalance(archivedAccount, transactions, refunds)).toBe(6000);
    expect(calculateTotalBalance([archivedAccount], transactions, refunds)).toBe(6000);
    expect(transactions).toHaveLength(1);

    const accountService = new AccountService(
      { getAll: jest.fn().mockResolvedValue([archivedAccount]) } as any,
      { getAll: jest.fn().mockResolvedValue(transactions) } as any,
      { getAll: jest.fn().mockResolvedValue(refunds) } as any
    );
    await expect(accountService.getAccountsWithBalances(true)).resolves.toMatchObject([
      { id: archivedAccount.id, isArchived: true, currentBalancePaise: 6000 },
    ]);
  });

  test('dashboard loads archived accounts when calculating the aggregate total', async () => {
    const accountRepo = { getAll: jest.fn().mockResolvedValue([archivedAccount]) };
    const txRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const refundRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const categoryRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const budgetService = { getBudgetProgressForMonth: jest.fn().mockResolvedValue([]) };
    const dashboard = new DashboardService(
      accountRepo as any, txRepo as any, refundRepo as any,
      categoryRepo as any, budgetService as any
    );

    const result = await dashboard.getHomeDashboard('2026-11');

    expect(accountRepo.getAll).toHaveBeenCalledWith(true);
    expect(result.totalBalancePaise).toBe(10000);
  });

  test('selectors omit archived accounts and make an unarchived account selectable again', async () => {
    expect(getSelectableAccounts([activeAccount, archivedAccount]).map((account) => account.id))
      .toEqual(['active']);
    let storedAccount = { ...archivedAccount };
    const accountRepo = {
      getById: jest.fn().mockImplementation(async () => storedAccount),
      update: jest.fn().mockImplementation(async (account: Account) => { storedAccount = account; }),
    };
    const accountService = new AccountService(accountRepo as any, {} as any, {} as any);

    await accountService.updateAccount(archivedAccount.id, {
      name: archivedAccount.name, type: archivedAccount.type,
      openingBalancePaise: archivedAccount.openingBalancePaise, isArchived: false,
    });

    expect(storedAccount.isArchived).toBe(false);
    expect(getSelectableAccounts([activeAccount, storedAccount])).toHaveLength(2);
  });

  test('repository selection lookup excludes archived accounts while historical lookup retains them', async () => {
    const db = {
      getFirstAsync: jest.fn()
        .mockResolvedValueOnce({ ...archivedAccount, type: 'BANK', opening_balance_paise: 10000,
          description: null, is_archived: 1, created_at: '2026-01-01', updated_at: '2026-01-01' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...activeAccount, type: 'BANK', opening_balance_paise: 10000,
          description: null, is_archived: 0, created_at: '2026-01-01', updated_at: '2026-01-01' }),
    };
    const repository = new AccountRepository(db as any);

    expect(await repository.getById(archivedAccount.id)).toMatchObject({ id: archivedAccount.id, isArchived: true });
    expect(await repository.getSelectableById(archivedAccount.id)).toBeNull();
    expect(await repository.getSelectableById(activeAccount.id)).toMatchObject({ id: activeAccount.id, isArchived: false });
    expect(db.getFirstAsync).toHaveBeenLastCalledWith(
      'SELECT * FROM accounts WHERE id = ? AND is_archived = 0;', [activeAccount.id]
    );
  });

  test('new income, expense, transfer, and refund operations reject archived accounts', async () => {
    const txRepo = {
      create: jest.fn(), getById: jest.fn().mockResolvedValue({
        id: 'expense', type: 'EXPENSE', amountPaise: 10000,
      }),
    };
    const accountRepo = {
      getSelectableById: jest.fn((id: string) =>
        Promise.resolve(id === activeAccount.id ? activeAccount : null)
      ),
    };
    const refundRepo = { getByExpenseId: jest.fn().mockResolvedValue([]), create: jest.fn() };
    const transactionService = new TransactionService(txRepo as any, accountRepo as any, refundRepo as any);

    await expect(transactionService.createIncome({
      amountPaise: 100, description: 'Income', date: '2026-11-01', accountId: archivedAccount.id,
    })).rejects.toThrow(/archived/);
    await expect(transactionService.createExpense({
      amountPaise: 100, description: 'Expense', date: '2026-11-01',
      accountId: archivedAccount.id, categoryId: 'food',
    })).rejects.toThrow(/archived/);
    await expect(transactionService.createTransfer({
      amountPaise: 100, description: 'Transfer', date: '2026-11-01',
      fromAccountId: activeAccount.id, toAccountId: archivedAccount.id,
    })).rejects.toThrow(/archived/);
    await expect(transactionService.createTransfer({
      amountPaise: 100, description: 'Transfer', date: '2026-11-01',
      fromAccountId: archivedAccount.id, toAccountId: activeAccount.id,
    })).rejects.toThrow(/archived/);
    expect(txRepo.create).not.toHaveBeenCalled();

    const refundService = new RefundService(refundRepo as any, txRepo as any, accountRepo as any);
    await expect(refundService.createRefund({
      originalExpenseId: 'expense', amountPaise: 100,
      destinationAccountId: archivedAccount.id, date: '2026-11-01',
    })).rejects.toThrow(/archived/);
    expect(refundRepo.create).not.toHaveBeenCalled();
  });

  test('archiving only updates account metadata and leaves financial records untouched', async () => {
    const accountRepo = {
      getById: jest.fn().mockResolvedValue({ ...activeAccount }),
      update: jest.fn(), delete: jest.fn(),
    };
    const txRepo = { delete: jest.fn() };
    const refundRepo = { delete: jest.fn() };
    const accountService = new AccountService(accountRepo as any, txRepo as any, refundRepo as any);

    await accountService.updateAccount(activeAccount.id, {
      name: activeAccount.name, type: activeAccount.type,
      openingBalancePaise: activeAccount.openingBalancePaise, isArchived: true,
    });

    expect(accountRepo.update).toHaveBeenCalledWith(expect.objectContaining({ isArchived: true }));
    expect(accountRepo.delete).not.toHaveBeenCalled();
    expect(txRepo.delete).not.toHaveBeenCalled();
    expect(refundRepo.delete).not.toHaveBeenCalled();
  });

  test('edits may retain an archived account already referenced by the transaction', async () => {
    const existing = {
      id: 'old-expense', type: 'EXPENSE' as const, amountPaise: 5000,
      date: '2026-10-01', description: 'Old expense', accountId: archivedAccount.id,
      categoryId: 'food', createdAt: '2026-10-01', updatedAt: '2026-10-01',
    };
    const txRepo = {
      getById: jest.fn().mockResolvedValue(existing),
      getCategoryById: jest.fn().mockResolvedValue({ id: 'food', type: 'EXPENSE' }),
      update: jest.fn(),
    };
    const accountRepo = { getById: jest.fn().mockResolvedValue(archivedAccount), getSelectableById: jest.fn() };
    const refundRepo = { getByExpenseId: jest.fn().mockResolvedValue([]) };
    const service = new TransactionService(txRepo as any, accountRepo as any, refundRepo as any);

    await service.updateTransaction(existing.id, {
      amountPaise: existing.amountPaise, description: 'Corrected description',
      date: existing.date, accountId: archivedAccount.id, categoryId: 'food',
    });

    expect(accountRepo.getSelectableById).not.toHaveBeenCalled();
    expect(txRepo.update).toHaveBeenCalledWith(expect.objectContaining({ accountId: archivedAccount.id }));
  });
});
