import { CategoryType, TransactionType } from './models';

export function isCategoryCompatibleWithTransaction(
  categoryType: CategoryType,
  transactionType: TransactionType
): boolean {
  if (transactionType === 'TRANSFER') return true;
  return categoryType === 'BOTH' || categoryType === transactionType;
}
