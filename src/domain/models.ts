export type AccountType = 'CASH' | 'BANK' | 'SAVINGS' | 'CREDIT' | 'OTHER';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalancePaise: number; // Stored in integer minor units (paise)
  currentBalancePaise?: number; // Derived
  description?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CategoryType = 'EXPENSE' | 'INCOME' | 'BOTH';
export type CustomCategoryType = 'expense' | 'income' | 'both';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  iconName: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomCategory {
  id: string;
  name: string;
  type: CustomCategoryType;
  createdAt: string;
}

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

export interface Transaction {
  id: string;
  type: TransactionType;
  amountPaise: number; // Always positive integer minor units
  date: string; // ISO string format YYYY-MM-DD
  description: string;
  note?: string;
  accountId: string; // Destination for INCOME, Source for EXPENSE, Source for TRANSFER
  toAccountId?: string; // Destination for TRANSFER
  categoryId?: string; // Applicable for EXPENSE and optionally INCOME
  customCategoryId?: string; // Optional user-created custom category ID
  customCategoryName?: string; // Snapshot of custom category name (survives custom category deletion)
  specificLabel?: string; // Optional specific store / person / label for "Other" or custom transactions
  settledSplitId?: string; // Primary split settled when this INCOME settled a friend's split
  splitSettledAmountPaise?: number; // Total minor units on this INCOME applied toward settling splits (excluded from personal income)
  createdAt: string;
  updatedAt: string;
}

export interface Refund {
  id: string;
  originalExpenseId: string;
  amountPaise: number; // Positive integer minor units <= remaining unrefunded amount
  destinationAccountId: string; // Account that receives the refunded money
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  customCategoryId?: string;
  customCategoryName?: string;
  monthlyLimitPaise: number; // Configured monthly limit
  rolloverEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetProgress {
  budgetId?: string;
  categoryId: string;
  customCategoryId?: string;
  customCategoryName?: string;
  categoryName: string;
  categoryIcon: string;
  month: string; // YYYY-MM
  monthlyLimitPaise: number;
  rolloverEnabled: boolean;
  carryForwardPaise: number; // Positive if prior surplus, negative if prior deficit
  effectiveLimitPaise: number; // monthlyLimitPaise + carryForwardPaise
  spentPaise: number; // Net spent = gross expense minus refunds
  remainingPaise: number; // effectiveLimitPaise - spentPaise
  percentage: number; // (spentPaise / effectiveLimitPaise) * 100, can be > 100%
  isOverspent: boolean;
}

export interface HomeDashboardSummary {
  totalBalancePaise: number;
  monthlySpendingPaise: number;
  monthlyIncomePaise: number;
  budgets: BudgetProgress[];
  recentTransactions: (Transaction & {
    accountName?: string;
    toAccountName?: string;
    categoryName?: string;
    refundedAmountPaise?: number;
  })[];
}

export interface TransactionFilter {
  type?: TransactionType;
  accountId?: string;
  categoryId?: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  searchQuery?: string;
}

export type PendingTransactionStatus = 'pending' | 'approved' | 'dismissed';
export type PendingTransactionType = 'EXPENSE' | 'INCOME';

export interface NotificationCapturePayload {
  sourcePackage: string;
  sourceApp?: string;
  title?: string;
  text: string;
  timestampMs?: number;
}

export interface ParsedNotificationResult {
  fingerprint: string;
  sourceApp: string;
  sourcePackage: string;
  rawTitle?: string;
  rawText: string;
  parsedAmountPaise: number;
  parsedType: PendingTransactionType;
  parsedMerchant: string;
  normalizedMerchantKey: string;
  utr?: string;
  detectedDate: string;
  detectedAt: string;
  suggestedCategoryId: string;
}

export interface PendingTransaction {
  id: string;
  fingerprint: string;
  status: PendingTransactionStatus;
  sourceApp: string;
  sourcePackage: string;
  rawTitle?: string;
  rawText: string;
  parsedAmountPaise: number;
  parsedType: PendingTransactionType;
  parsedMerchant: string;
  detectedDate: string;
  detectedAt: string;
  suggestedCategoryId?: string;
  suggestedAccountId?: string;
  approvedTransactionId?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseSplitStatus = 'open' | 'partial' | 'settled';
export type ExpenseSplitMode = 'equal' | 'custom';

export interface ExpenseSplit {
  id: string;
  expenseTransactionId: string;
  personName: string;
  personContactId?: string;
  totalAmountPaise: number;
  friendShareAmountPaise: number;
  userShareAmountPaise: number;
  settledAmountPaise: number;
  status: ExpenseSplitStatus;
  createdAt: string;
  settledAt?: string;
}

export interface ExpenseSplitInput {
  personName: string;
  personContactId?: string;
  mode: ExpenseSplitMode;
  /** Required when mode === 'custom'; ignored when mode === 'equal'. */
  friendShareAmountPaise?: number;
}

export interface PersonOpenSplitItem {
  split: ExpenseSplit;
  remainingPaise: number;
  expenseDescription: string;
  expenseDate: string;
  expenseCategoryName?: string;
}

export interface PersonOpenSplitSummary {
  personKey: string;
  personName: string;
  personContactId?: string;
  totalOwedPaise: number;
  openCount: number;
  latestCreatedAt: string;
  items: PersonOpenSplitItem[];
}

export interface RepaymentMatch {
  summary: PersonOpenSplitSummary;
  matchedCandidate: string;
}
