import { SplitRepository } from '@/data/repositories/splitRepository';
import { ExpenseSplit, ExpenseSplitInput } from '@/domain/models';
import { validateSplitInput } from '@/domain/splitMatching';

export class SplitService {
  constructor(private splitRepo: SplitRepository) {}

  async getAllSplits(): Promise<ExpenseSplit[]> {
    return this.splitRepo.getAll();
  }

  async getOpenAndPartialSplits(): Promise<ExpenseSplit[]> {
    return this.splitRepo.getOpenAndPartial();
  }

  async getSplitForExpense(expenseTransactionId: string): Promise<ExpenseSplit | null> {
    return this.splitRepo.getByExpenseTransactionId(expenseTransactionId);
  }

  async saveExpenseSplit(params: {
    expenseTransactionId: string;
    totalAmountPaise: number;
    splitInput: ExpenseSplitInput;
  }): Promise<ExpenseSplit> {
    const validation = validateSplitInput({
      personName: params.splitInput.personName,
      totalAmountPaise: params.totalAmountPaise,
      mode: params.splitInput.mode,
      customFriendSharePaise: params.splitInput.friendShareAmountPaise,
    });

    if (!validation.valid) {
      if (validation.errorCode === 'MISSING_PERSON') {
        throw new Error('Person name is required when splitting an expense.');
      }
      if (validation.errorCode === 'INVALID_FRIEND_SHARE') {
        throw new Error(
          "Friend's share must be greater than ₹0 and cannot exceed the expense total."
        );
      }
      throw new Error('Expense amount must be positive to split.');
    }

    return this.splitRepo.upsertForExpense({
      expenseTransactionId: params.expenseTransactionId,
      personName: params.splitInput.personName,
      personContactId: params.splitInput.personContactId,
      totalAmountPaise: params.totalAmountPaise,
      friendShareAmountPaise: validation.friendShareAmountPaise,
      userShareAmountPaise: validation.userShareAmountPaise,
    });
  }

  async removeExpenseSplit(expenseTransactionId: string): Promise<void> {
    await this.splitRepo.deleteByExpenseTransactionId(expenseTransactionId);
  }

  async applyRepaymentForIncome(params: {
    personName: string;
    repaymentAmountPaise: number;
    incomeTransactionId: string;
  }) {
    return this.splitRepo.applyRepaymentToPersonSplits(params);
  }

  async markPersonSplitsSettled(personName: string) {
    return this.splitRepo.markPersonSplitsSettled(personName);
  }

  async revertRepaymentsForIncome(incomeTransactionId: string): Promise<void> {
    await this.splitRepo.revertRepaymentsForIncome(incomeTransactionId);
  }
}
