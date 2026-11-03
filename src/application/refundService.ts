import { Refund } from '@/domain/models';
import { validateAmount } from '@/domain/money';
import { calculateMaxRefundAllowed } from '@/domain/calculations';
import { RefundRepository } from '@/data/repositories/refundRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { isValidCalendarDate } from '@/domain/dates';

export class RefundService {
  constructor(
    private refundRepo: RefundRepository,
    private txRepo: TransactionRepository,
    private accountRepo: AccountRepository
  ) {}

  async getRefundsForExpense(expenseId: string): Promise<Refund[]> {
    return this.refundRepo.getByExpenseId(expenseId);
  }

  async getAllRefunds(): Promise<Refund[]> {
    return this.refundRepo.getAll();
  }

  async createRefund(params: {
    originalExpenseId: string;
    amountPaise: number;
    destinationAccountId: string;
    date: string; // YYYY-MM-DD
    note?: string;
  }): Promise<Refund> {
    validateAmount(params.amountPaise);
    if (!isValidCalendarDate(params.date)) throw new Error('A valid refund calendar date in YYYY-MM-DD format is required.');

    const expense = await this.txRepo.getById(params.originalExpenseId);
    if (!expense) {
      throw new Error(`Original expense ${params.originalExpenseId} not found.`);
    }
    if (expense.type !== 'EXPENSE') {
      throw new Error('Refunds can only be linked to an EXPENSE transaction.');
    }

    const destinationAccount = await this.accountRepo.getSelectableById(params.destinationAccountId);
    if (!destinationAccount) {
      throw new Error('Destination account for refund not found or archived.');
    }

    const existingRefunds = await this.refundRepo.getByExpenseId(params.originalExpenseId);
    const maxRefundAllowed = calculateMaxRefundAllowed(expense.amountPaise, existingRefunds);

    if (params.amountPaise > maxRefundAllowed) {
      throw new Error(
        `Refund amount (₹${params.amountPaise / 100}) exceeds the maximum refundable amount (₹${
          maxRefundAllowed / 100
        }).`
      );
    }

    const now = new Date().toISOString();
    const refund: Refund = {
      id: `ref-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      originalExpenseId: params.originalExpenseId,
      amountPaise: params.amountPaise,
      destinationAccountId: params.destinationAccountId,
      date: params.date,
      note: params.note?.trim(),
      createdAt: now,
    };

    // Keep the early service validation for a clear response, and let the
    // repository repeat the limit check atomically at the database write.
    await this.refundRepo.create(refund);
    return refund;
  }

  async deleteRefund(id: string): Promise<void> {
    const existing = await this.refundRepo.getById(id);
    if (!existing) {
      throw new Error(`Refund ${id} not found.`);
    }
    await this.refundRepo.delete(id);
  }
}
