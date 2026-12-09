import {
  NotificationCapturePayload,
  PendingTransaction,
  PendingTransactionType,
  Transaction,
} from '@/domain/models';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { isCategoryCompatibleWithTransaction } from '@/domain/categoryCompatibility';
import { isValidCalendarDate } from '@/domain/dates';
import { formatCurrencyFromBase, validateAmount } from '@/domain/money';
import { parseIndianTransactionNotification } from '@/domain/notificationParser';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { PendingTransactionRepository } from '@/data/repositories/pendingTransactionRepository';
import { SplitRepository } from '@/data/repositories/splitRepository';

export type NotificationIngestOutcome = 'queued' | 'duplicate' | 'ignored';

export interface NotificationIngestResult {
  outcome: NotificationIngestOutcome;
  item?: PendingTransaction;
}

export interface SharedTextIngestResult extends NotificationIngestResult {
  feedback: string;
}

export class PendingTransactionService {
  constructor(
    private pendingRepo: PendingTransactionRepository,
    private accountRepo: AccountRepository,
    private categoryRepo: CategoryRepository,
    private splitRepo?: SplitRepository
  ) {}

  async getPendingTransactions(): Promise<PendingTransaction[]> {
    return this.pendingRepo.getPending();
  }

  /**
   * Parses an on-device payment/bank notification, resolves safe account/category defaults,
   * and inserts into `pending_transactions` if its canonical fingerprint is unseen.
   */
  async ingestNotification(payload: NotificationCapturePayload): Promise<NotificationIngestResult> {
    const parsed = parseIndianTransactionNotification(payload);
    if (!parsed) {
      return { outcome: 'ignored' };
    }

    const [allAccounts, categories] = await Promise.all([
      this.accountRepo.getAll(true),
      this.categoryRepo.getAll(),
    ]);

    const selectableAccounts = getSelectableAccounts(allAccounts);
    const defaultAccount =
      selectableAccounts.find((a) => a.type === 'BANK') ?? selectableAccounts[0];

    const compatibleCategories = categories.filter((c) =>
      isCategoryCompatibleWithTransaction(c.type, parsed.parsedType)
    );
    const matchedSuggestedCategory =
      compatibleCategories.find((c) => c.id === parsed.suggestedCategoryId) ??
      compatibleCategories.find((c) => c.id === 'cat-other') ??
      compatibleCategories[0];

    const now = new Date().toISOString();
    const pendingItem: PendingTransaction = {
      id: `pend-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fingerprint: parsed.fingerprint,
      status: 'pending',
      sourceApp: parsed.sourceApp,
      sourcePackage: parsed.sourcePackage,
      rawTitle: parsed.rawTitle,
      rawText: parsed.rawText,
      parsedAmountPaise: parsed.parsedAmountPaise,
      parsedType: parsed.parsedType,
      parsedMerchant: parsed.parsedMerchant,
      detectedDate: parsed.detectedDate,
      detectedAt: parsed.detectedAt,
      suggestedCategoryId: matchedSuggestedCategory?.id,
      suggestedAccountId: defaultAccount?.id,
      createdAt: now,
      updatedAt: now,
    };

    const { inserted, item } = await this.pendingRepo.enqueueIfNew(pendingItem);
    return {
      outcome: inserted ? 'queued' : 'duplicate',
      item,
    };
  }

  /**
   * Feeds shared payment text or receipt copy from the Share Sheet into Layer A's parser
   * and enqueues valid matches into `pending_transactions`, returning user-facing feedback.
   */
  async ingestSharedText(
    sharedText: string,
    sourceLabel?: string
  ): Promise<SharedTextIngestResult> {
    const trimmedText = typeof sharedText === 'string' ? sharedText.trim() : '';
    if (!trimmedText) {
      return {
        outcome: 'ignored',
        feedback: 'No payment text found in the shared content.',
      };
    }

    const cleanedLabel = sourceLabel?.trim() || undefined;
    const isPackageId = Boolean(
      cleanedLabel && /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(cleanedLabel)
    );

    const res = await this.ingestNotification({
      sourcePackage: cleanedLabel || 'Share Sheet',
      sourceApp: cleanedLabel && !isPackageId ? cleanedLabel : undefined,
      text: trimmedText,
    });

    if (res.outcome === 'queued' && res.item) {
      return {
        ...res,
        feedback: `Captured ${res.item.parsedMerchant} (${formatCurrencyFromBase(res.item.parsedAmountPaise, 'INR')}) for review.`,
      };
    }
    if (res.outcome === 'duplicate' && res.item) {
      return {
        ...res,
        feedback: `Already captured (${res.item.parsedMerchant} · ${formatCurrencyFromBase(res.item.parsedAmountPaise, 'INR')}).`,
      };
    }

    return {
      outcome: 'ignored',
      feedback:
        'Could not match a valid transaction in the shared text (missing amount or debit/credit wording, or filtered as OTP/promo/failed).',
    };
  }

  /**
   * Approves a pending item, persists a validated Transaction into `transactions`,
   * and marks the pending record `'approved'` atomically.
   */
  async approvePendingTransaction(params: {
    pendingId: string;
    accountId: string;
    categoryId?: string;
    customCategoryId?: string;
    customCategoryName?: string;
    specificLabel?: string;
    description?: string;
    amountPaise?: number;
    date?: string;
    note?: string;
    settleSplitPersonName?: string;
  }): Promise<Transaction> {
    const existing = await this.pendingRepo.getById(params.pendingId);
    if (!existing) {
      throw new Error(`Pending transaction ${params.pendingId} not found.`);
    }
    if (existing.status !== 'pending') {
      throw new Error(`Pending transaction ${params.pendingId} has already been ${existing.status}.`);
    }

    const amountPaise = params.amountPaise ?? existing.parsedAmountPaise;
    validateAmount(amountPaise);

    const description = (params.description ?? existing.parsedMerchant).trim();
    if (!description) {
      throw new Error('Description is required.');
    }

    const date = params.date ?? existing.detectedDate;
    if (!isValidCalendarDate(date)) {
      throw new Error('Date must be a valid calendar date in YYYY-MM-DD format.');
    }

    const account = await this.accountRepo.getSelectableById(params.accountId);
    if (!account) {
      throw new Error('Selected account not found or archived.');
    }

    const customCategoryName = params.customCategoryName?.trim() || undefined;
    const specificLabel = params.specificLabel?.trim() || undefined;
    const txType: PendingTransactionType = existing.parsedType;
    let resolvedCategoryId =
      params.categoryId ||
      (params.customCategoryId || customCategoryName ? 'cat-other' : undefined);

    if (txType === 'EXPENSE') {
      if (!resolvedCategoryId) {
        throw new Error('Category is required for expenses.');
      }
      const category = await this.categoryRepo.getById(resolvedCategoryId);
      if (!category || !isCategoryCompatibleWithTransaction(category.type, 'EXPENSE')) {
        throw new Error('Expense category not found or invalid.');
      }
    } else if (resolvedCategoryId) {
      const category = await this.categoryRepo.getById(resolvedCategoryId);
      if (!category || !isCategoryCompatibleWithTransaction(category.type, 'INCOME')) {
        throw new Error('Income category not found or invalid.');
      }
    } else {
      resolvedCategoryId = undefined;
    }

    const now = new Date().toISOString();
    const transaction: Transaction = {
      id: `tx-${txType === 'INCOME' ? 'inc' : 'exp'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: txType,
      amountPaise,
      date,
      description,
      note: params.note?.trim() || `Auto-captured from ${existing.sourceApp}`,
      accountId: account.id,
      categoryId: resolvedCategoryId,
      customCategoryId: params.customCategoryId || undefined,
      customCategoryName,
      specificLabel,
      createdAt: now,
      updatedAt: now,
    };

    await this.pendingRepo.approveAtomically(existing.id, transaction);
    if (
      txType === 'INCOME' &&
      params.settleSplitPersonName?.trim() &&
      this.splitRepo
    ) {
      const settlement = await this.splitRepo.applyRepaymentToPersonSplits({
        personName: params.settleSplitPersonName,
        repaymentAmountPaise: transaction.amountPaise,
        incomeTransactionId: transaction.id,
      });
      if (settlement.appliedPaise > 0) {
        transaction.settledSplitId = settlement.primarySplitId;
        transaction.splitSettledAmountPaise = settlement.appliedPaise;
      }
    }
    return transaction;
  }

  async dismissPendingTransaction(pendingId: string): Promise<void> {
    await this.pendingRepo.dismiss(pendingId);
  }
}
