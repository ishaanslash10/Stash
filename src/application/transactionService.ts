import { ExpenseSplitInput, Transaction, TransactionFilter } from '@/domain/models';
import { validateAmount } from '@/domain/money';
import { validateSplitInput } from '@/domain/splitMatching';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';
import { SplitRepository } from '@/data/repositories/splitRepository';
import { isValidCalendarDate } from '@/domain/dates';
import { isCategoryCompatibleWithTransaction } from '@/domain/categoryCompatibility';

type IncomeParams = {
  amountPaise: number;
  description: string;
  date: string;
  accountId: string;
  categoryId?: string;
  customCategoryId?: string;
  customCategoryName?: string;
  specificLabel?: string;
  note?: string;
  settleSplitPersonName?: string;
};

export class TransactionService {
  private allocationInFlight = false;

  constructor(
    private txRepo: TransactionRepository,
    private accountRepo: AccountRepository,
    private refundRepo: RefundRepository,
    private splitRepo?: SplitRepository
  ) {}

  async getTransactions(filter?: TransactionFilter): Promise<Transaction[]> {
    return this.txRepo.getAll(filter);
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    return this.txRepo.getById(id);
  }

  async createIncome(params: IncomeParams): Promise<Transaction> {
    const tx = await this.buildIncome(params);
    await this.txRepo.create(tx);
    if (params.settleSplitPersonName?.trim() && this.splitRepo) {
      const settlement = await this.splitRepo.applyRepaymentToPersonSplits({
        personName: params.settleSplitPersonName,
        repaymentAmountPaise: tx.amountPaise,
        incomeTransactionId: tx.id,
      });
      if (settlement.appliedPaise > 0) {
        tx.settledSplitId = settlement.primarySplitId;
        tx.splitSettledAmountPaise = settlement.appliedPaise;
      }
    }
    return tx;
  }

  async createIncomeWithAllocation(params: IncomeParams & {
    allocationAmountPaise: number;
    toAccountId: string;
  }): Promise<{ income: Transaction; transfer: Transaction }> {
    if (this.allocationInFlight) {
      throw new Error('Income allocation is already being saved.');
    }
    this.allocationInFlight = true;

    try {
      validateAmount(params.allocationAmountPaise);
      const income = await this.buildIncome(params);
      if (params.allocationAmountPaise > income.amountPaise) {
        throw new Error('Allocation cannot exceed the income amount.');
      }
      if (params.accountId === params.toAccountId) {
        throw new Error('Source and destination accounts must be different for an allocation.');
      }

      const destination = await this.accountRepo.getSelectableById(params.toAccountId);
      if (!destination || destination.type !== 'SAVINGS') {
        throw new Error('Select an active savings account for the allocation.');
      }

      const now = new Date().toISOString();
      const transfer: Transaction = {
        id: `tx-trf-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        type: 'TRANSFER',
        amountPaise: params.allocationAmountPaise,
        description: 'Income allocation',
        date: params.date,
        accountId: params.accountId,
        toAccountId: params.toAccountId,
        note: 'User-confirmed allocation',
        createdAt: now,
        updatedAt: now,
      };

      await this.txRepo.createAtomically([income, transfer]);
      if (params.settleSplitPersonName?.trim() && this.splitRepo) {
        const settlement = await this.splitRepo.applyRepaymentToPersonSplits({
          personName: params.settleSplitPersonName,
          repaymentAmountPaise: income.amountPaise,
          incomeTransactionId: income.id,
        });
        if (settlement.appliedPaise > 0) {
          income.settledSplitId = settlement.primarySplitId;
          income.splitSettledAmountPaise = settlement.appliedPaise;
        }
      }
      return { income, transfer };
    } finally {
      this.allocationInFlight = false;
    }
  }

  private async buildIncome(params: IncomeParams): Promise<Transaction> {
    validateAmount(params.amountPaise);
    if (!params.description || params.description.trim() === '') {
      throw new Error('Description is required.');
    }
    if (!isValidCalendarDate(params.date)) {
      throw new Error('Date must be a valid calendar date in YYYY-MM-DD format.');
    }
    const account = await this.accountRepo.getSelectableById(params.accountId);
    if (!account) {
      throw new Error('Destination account not found or archived.');
    }
    const customCategoryName = params.customCategoryName?.trim() || undefined;
    const specificLabel = params.specificLabel?.trim() || undefined;
    const resolvedCategoryId =
      params.categoryId ||
      (params.customCategoryId || customCategoryName ? 'cat-other' : undefined);

    if (resolvedCategoryId) {
      const category = await this.txRepo.getCategoryById(resolvedCategoryId);
      if (!category || !isCategoryCompatibleWithTransaction(category.type, 'INCOME')) {
        throw new Error('Income category not found or invalid.');
      }
    }

    const now = new Date().toISOString();
    const tx: Transaction = {
      id: `tx-inc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      type: 'INCOME',
      amountPaise: params.amountPaise,
      description: params.description.trim(),
      date: params.date,
      accountId: params.accountId,
      categoryId: resolvedCategoryId,
      customCategoryId: params.customCategoryId || undefined,
      customCategoryName,
      specificLabel,
      note: params.note?.trim(),
      createdAt: now,
      updatedAt: now,
    };

    return tx;
  }

  async createExpense(params: {
    amountPaise: number;
    description: string;
    date: string; // YYYY-MM-DD
    accountId: string;
    categoryId: string;
    customCategoryId?: string;
    customCategoryName?: string;
    specificLabel?: string;
    note?: string;
    split?: ExpenseSplitInput;
  }): Promise<Transaction> {
    validateAmount(params.amountPaise);
    const validatedSplit = params.split
      ? validateSplitInput({
          personName: params.split.personName,
          totalAmountPaise: params.amountPaise,
          mode: params.split.mode,
          customFriendSharePaise: params.split.friendShareAmountPaise,
        })
      : null;
    if (validatedSplit && !validatedSplit.valid) {
      if (validatedSplit.errorCode === 'MISSING_PERSON') {
        throw new Error('Person name is required when splitting an expense.');
      }
      throw new Error(
        "Friend's share must be greater than ₹0 and cannot exceed the expense total."
      );
    }
    if (!params.description || params.description.trim() === '') {
      throw new Error('Description is required.');
    }
    if (!isValidCalendarDate(params.date)) {
      throw new Error('Date must be a valid calendar date in YYYY-MM-DD format.');
    }
    const customCategoryName = params.customCategoryName?.trim() || undefined;
    const specificLabel = params.specificLabel?.trim() || undefined;
    const resolvedCategoryId =
      params.categoryId ||
      (params.customCategoryId || customCategoryName ? 'cat-other' : '');
    if (!resolvedCategoryId) {
      throw new Error('Category is required for expenses.');
    }
    const account = await this.accountRepo.getSelectableById(params.accountId);
    if (!account) {
      throw new Error('Source account not found or archived.');
    }
    const category = await this.txRepo.getCategoryById(resolvedCategoryId);
    if (!category || !isCategoryCompatibleWithTransaction(category.type, 'EXPENSE')) {
      throw new Error('Expense category not found or invalid.');
    }

    const now = new Date().toISOString();
    const tx: Transaction = {
      id: `tx-exp-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      type: 'EXPENSE',
      amountPaise: params.amountPaise,
      description: params.description.trim(),
      date: params.date,
      accountId: params.accountId,
      categoryId: resolvedCategoryId,
      customCategoryId: params.customCategoryId || undefined,
      customCategoryName,
      specificLabel,
      note: params.note?.trim(),
      createdAt: now,
      updatedAt: now,
    };

    await this.txRepo.create(tx);
    if (params.split && validatedSplit?.valid && this.splitRepo) {
      await this.splitRepo.upsertForExpense({
        expenseTransactionId: tx.id,
        personName: params.split.personName,
        personContactId: params.split.personContactId,
        totalAmountPaise: tx.amountPaise,
        friendShareAmountPaise: validatedSplit.friendShareAmountPaise,
        userShareAmountPaise: validatedSplit.userShareAmountPaise,
      });
    }
    return tx;
  }

  async createTransfer(params: {
    amountPaise: number;
    description: string;
    date: string; // YYYY-MM-DD
    fromAccountId: string;
    toAccountId: string;
    note?: string;
  }): Promise<Transaction> {
    validateAmount(params.amountPaise);
    if (!params.description?.trim() || !isValidCalendarDate(params.date)) throw new Error('A valid description and calendar date are required.');
    if (!params.description || params.description.trim() === '') {
      throw new Error('Description is required.');
    }
    if (params.fromAccountId === params.toAccountId) {
      throw new Error('Source and destination accounts must be different for a transfer.');
    }

    const fromAccount = await this.accountRepo.getSelectableById(params.fromAccountId);
    const toAccount = await this.accountRepo.getSelectableById(params.toAccountId);
    if (!fromAccount || !toAccount) {
      throw new Error('Source or destination account not found or archived.');
    }

    const now = new Date().toISOString();
    const tx: Transaction = {
      id: `tx-trf-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      type: 'TRANSFER',
      amountPaise: params.amountPaise,
      description: params.description.trim(),
      date: params.date,
      accountId: params.fromAccountId,
      toAccountId: params.toAccountId,
      note: params.note?.trim(),
      createdAt: now,
      updatedAt: now,
    };

    await this.txRepo.create(tx);
    return tx;
  }

  async updateTransaction(
    id: string,
    params: {
      amountPaise: number;
      description: string;
      date: string;
      accountId: string;
      toAccountId?: string;
      categoryId?: string;
      customCategoryId?: string;
      customCategoryName?: string;
      specificLabel?: string;
      note?: string;
      split?: ExpenseSplitInput | null;
    }
  ): Promise<void> {
    const existing = await this.txRepo.getById(id);
    if (!existing) {
      throw new Error(`Transaction ${id} not found.`);
    }

    validateAmount(params.amountPaise);
    const validatedSplit =
      existing.type === 'EXPENSE' && params.split
        ? validateSplitInput({
            personName: params.split.personName,
            totalAmountPaise: params.amountPaise,
            mode: params.split.mode,
            customFriendSharePaise: params.split.friendShareAmountPaise,
          })
        : null;
    if (validatedSplit && !validatedSplit.valid) {
      if (validatedSplit.errorCode === 'MISSING_PERSON') {
        throw new Error('Person name is required when splitting an expense.');
      }
      throw new Error(
        "Friend's share must be greater than ₹0 and cannot exceed the expense total."
      );
    }
    if (!params.description?.trim() || !isValidCalendarDate(params.date)) throw new Error('A valid description and calendar date are required.');
    if (existing.type === 'TRANSFER' && params.accountId === params.toAccountId) {
      throw new Error('Source and destination accounts must be different for a transfer.');
    }
    const getUpdateAccount = (accountId: string, unchangedAccountId: string) =>
      accountId === unchangedAccountId
        ? this.accountRepo.getById(accountId)
        : this.accountRepo.getSelectableById(accountId);
    const account = await getUpdateAccount(params.accountId, existing.accountId);
    if (!account) throw new Error('Account not found or archived.');
    if (existing.type === 'TRANSFER') {
      if (!params.toAccountId || !(await getUpdateAccount(params.toAccountId, existing.toAccountId || ''))) throw new Error('Destination account not found or archived.');
    } else if (existing.type === 'EXPENSE') {
      const category = params.categoryId ? await this.txRepo.getCategoryById(params.categoryId) : null;
      if (!category || !isCategoryCompatibleWithTransaction(category.type, 'EXPENSE')) {
        throw new Error('Valid expense category is required.');
      }
    } else if (params.categoryId) {
      const category = await this.txRepo.getCategoryById(params.categoryId);
      if (!category || !isCategoryCompatibleWithTransaction(category.type, 'INCOME')) {
        throw new Error('Income category not found or invalid.');
      }
    }

    // If it's an expense that has refunds, check that new amount is not less than total refunded amount
    if (existing.type === 'EXPENSE') {
      const refunds = await this.refundRepo.getByExpenseId(id);
      const totalRefunded = refunds.reduce((sum, r) => sum + r.amountPaise, 0);
      if (params.amountPaise < totalRefunded) {
        throw new Error(
          `Cannot reduce expense amount below already refunded total (₹${totalRefunded / 100}).`
        );
      }
    }

    const customCategoryName =
      existing.type !== 'TRANSFER' ? params.customCategoryName?.trim() || undefined : undefined;
    const specificLabel =
      existing.type !== 'TRANSFER' ? params.specificLabel?.trim() || undefined : undefined;
    const customCategoryId =
      existing.type !== 'TRANSFER' ? params.customCategoryId || undefined : undefined;

    const now = new Date().toISOString();
    await this.txRepo.update({
      ...existing,
      amountPaise: params.amountPaise,
      description: params.description.trim(),
      date: params.date,
      accountId: params.accountId,
      toAccountId: params.toAccountId || undefined,
      categoryId: params.categoryId || undefined,
      customCategoryId,
      customCategoryName,
      specificLabel,
      note: params.note?.trim(),
      updatedAt: now,
    });

    if (existing.type === 'EXPENSE' && this.splitRepo) {
      if (params.split === null) {
        await this.splitRepo.deleteByExpenseTransactionId(id);
      } else if (params.split && validatedSplit?.valid) {
        await this.splitRepo.upsertForExpense({
          expenseTransactionId: id,
          personName: params.split.personName,
          personContactId: params.split.personContactId,
          totalAmountPaise: params.amountPaise,
          friendShareAmountPaise: validatedSplit.friendShareAmountPaise,
          userShareAmountPaise: validatedSplit.userShareAmountPaise,
        });
      }
    }
  }

  async deleteTransaction(id: string): Promise<void> {
    const existing = await this.txRepo.getById(id);
    if (!existing) {
      throw new Error(`Transaction ${id} not found.`);
    }

    // If it has refunds, check
    if (existing.type === 'EXPENSE') {
      const refunds = await this.refundRepo.getByExpenseId(id);
      if (refunds.length > 0) {
        throw new Error(
          'Cannot delete this expense because it has linked refunds. Please delete the refunds first.'
        );
      }
      if (this.splitRepo) {
        await this.splitRepo.deleteByExpenseTransactionId(id);
      }
    } else if (existing.type === 'INCOME' && this.splitRepo) {
      await this.splitRepo.revertRepaymentsForIncome(id);
    }

    await this.txRepo.delete(id);
  }
}
