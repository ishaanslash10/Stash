import { Account } from './models';

/** Accounts that can be chosen for new financial operations. */
export function getSelectableAccounts(accounts: Account[]): Account[] {
  return accounts.filter((account) => !account.isArchived);
}
