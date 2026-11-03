import { calculateAccountBalance, calculateTotalBalance } from '@/domain/calculations';
import { Account } from '@/domain/models';
import { TransactionService } from '../transactionService';

const sourceAccount: Account = {
  id: 'checking', name: 'Checking', type: 'BANK', openingBalancePaise: 0,
  isArchived: false, createdAt: '2026-01-01', updatedAt: '2026-01-01',
};
const savingsAccount: Account = {
  ...sourceAccount, id: 'savings', name: 'Savings', type: 'SAVINGS',
};
const incomeParams = {
  amountPaise: 10000,
  description: 'Salary',
  date: '2026-11-03',
  accountId: sourceAccount.id,
};
const allocationParams = {
  ...incomeParams,
  allocationAmountPaise: 2000,
  toAccountId: savingsAccount.id,
};

function createService(overrides: {
  accountLookup?: (id: string) => Promise<Account | null>;
  createAtomically?: jest.Mock;
} = {}) {
  const txRepo = {
    create: jest.fn(),
    createAtomically: overrides.createAtomically || jest.fn().mockResolvedValue(undefined),
  };
  const accountRepo = {
    getSelectableById: jest.fn(overrides.accountLookup || (async (id: string) =>
      id === sourceAccount.id ? sourceAccount : id === savingsAccount.id ? savingsAccount : null)),
  };
  const service = new TransactionService(txRepo as any, accountRepo as any, {} as any);
  return { service, txRepo, accountRepo };
}

describe('confirmed income allocation', () => {
  test('saves an unconfirmed income normally without creating an allocation', async () => {
    const { service, txRepo } = createService();

    await service.createIncome(incomeParams);

    expect(txRepo.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'INCOME' }));
    expect(txRepo.createAtomically).not.toHaveBeenCalled();
  });

  test('saves confirmed income and transfer together and calculates both account balances correctly', async () => {
    const { service, txRepo } = createService();

    const result = await service.createIncomeWithAllocation(allocationParams);

    expect(txRepo.createAtomically).toHaveBeenCalledTimes(1);
    expect(txRepo.createAtomically).toHaveBeenCalledWith([
      expect.objectContaining({ type: 'INCOME', amountPaise: 10000, accountId: sourceAccount.id }),
      expect.objectContaining({
        type: 'TRANSFER', amountPaise: 2000,
        accountId: sourceAccount.id, toAccountId: savingsAccount.id,
      }),
    ]);
    const entries = [result.income, result.transfer];
    expect(calculateAccountBalance(sourceAccount, entries, [])).toBe(8000);
    expect(calculateAccountBalance(savingsAccount, entries, [])).toBe(2000);
    expect(calculateTotalBalance([sourceAccount, savingsAccount], entries, [])).toBe(10000);
  });

  test('rejects invalid allocations or accounts before writing either transaction', async () => {
    const { service, txRepo } = createService();

    await expect(service.createIncomeWithAllocation({
      ...allocationParams, allocationAmountPaise: 0,
    })).rejects.toThrow(/greater than zero/);
    await expect(service.createIncomeWithAllocation({
      ...allocationParams, allocationAmountPaise: incomeParams.amountPaise + 1,
    })).rejects.toThrow(/cannot exceed the income/);
    await expect(service.createIncomeWithAllocation({
      ...allocationParams, toAccountId: sourceAccount.id,
    })).rejects.toThrow(/different/);

    const invalidDestination = createService({
      accountLookup: async (id) => id === sourceAccount.id ? sourceAccount : null,
    });
    await expect(invalidDestination.service.createIncomeWithAllocation(allocationParams))
      .rejects.toThrow(/active savings account/);

    expect(txRepo.createAtomically).not.toHaveBeenCalled();
    expect(invalidDestination.txRepo.createAtomically).not.toHaveBeenCalled();
  });

  test('rejects a concurrent duplicate submission while the first allocation is pending', async () => {
    let signalStarted!: () => void;
    let releaseWrite!: () => void;
    const started = new Promise<void>((resolve) => { signalStarted = resolve; });
    const blocked = new Promise<void>((resolve) => { releaseWrite = resolve; });
    const createAtomically = jest.fn(async () => {
      signalStarted();
      await blocked;
    });
    const { service } = createService({ createAtomically });

    const firstSubmission = service.createIncomeWithAllocation(allocationParams);
    await started;
    await expect(service.createIncomeWithAllocation(allocationParams))
      .rejects.toThrow(/already being saved/);
    releaseWrite();
    await firstSubmission;

    expect(createAtomically).toHaveBeenCalledTimes(1);
  });
});
