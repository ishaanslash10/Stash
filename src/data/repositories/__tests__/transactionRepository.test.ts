import { Transaction } from '@/domain/models';
import { TransactionRepository } from '../transactionRepository';

const entries: Transaction[] = [
  {
    id: 'income', type: 'INCOME', amountPaise: 10000, date: '2026-11-03',
    description: 'Salary', accountId: 'checking', createdAt: 'now', updatedAt: 'now',
  },
  {
    id: 'transfer', type: 'TRANSFER', amountPaise: 2000, date: '2026-11-03',
    description: 'Income allocation', accountId: 'checking', toAccountId: 'savings',
    createdAt: 'now', updatedAt: 'now',
  },
];

describe('TransactionRepository.createAtomically', () => {
  test('rejects the batch if the single atomic insert statement fails', async () => {
    const db = {
      runAsync: jest.fn(async (_sql: string, _params: unknown[]) => { throw new Error('Transfer insert failed'); }),
    };
    const repository = new TransactionRepository(db as any);

    await expect(repository.createAtomically(entries)).rejects.toThrow('Transfer insert failed');

    expect(db.runAsync).toHaveBeenCalledTimes(1);
    expect(db.runAsync.mock.calls[0][0]).toContain('WITH incoming');
    expect(db.runAsync.mock.calls[0][1]).toHaveLength(entries.length * 11);
  });
});
