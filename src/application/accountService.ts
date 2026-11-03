import { Account, AccountType } from '@/domain/models';
import { calculateAccountBalance } from '@/domain/calculations';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import { RefundRepository } from '@/data/repositories/refundRepository';

export class AccountService {
  constructor(
    private accountRepo: AccountRepository,
    private txRepo: TransactionRepository,
    private refundRepo: RefundRepository
  ) {}

  async getAccountsWithBalances(includeArchived: boolean = false): Promise<Account[]> {
    const accounts = await this.accountRepo.getAll(includeArchived);
    const transactions = await this.txRepo.getAll();
    const refunds = await this.refundRepo.getAll();

    return accounts.map((acc) => ({
      ...acc,
      currentBalancePaise: calculateAccountBalance(acc, transactions, refunds),
    }));
  }

  async getAccountById(id: string): Promise<Account | null> {
    const acc = await this.accountRepo.getById(id);
    if (!acc) return null;

    const transactions = await this.txRepo.getAll();
    const refunds = await this.refundRepo.getAll();
    return {
      ...acc,
      currentBalancePaise: calculateAccountBalance(acc, transactions, refunds),
    };
  }

  async createAccount(params: {
    name: string;
    type: AccountType;
    openingBalancePaise: number;
    description?: string;
  }): Promise<Account> {
    if (!params.name || params.name.trim() === '') {
      throw new Error('Account name is required.');
    }
    if (!Number.isInteger(params.openingBalancePaise)) {
      throw new Error('Opening balance must be an integer minor unit (paise).');
    }

    const now = new Date().toISOString();
    const account: Account = {
      id: `acc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name: params.name.trim(),
      type: params.type,
      openingBalancePaise: params.openingBalancePaise,
      description: params.description?.trim(),
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };

    await this.accountRepo.create(account);
    return account;
  }

  async updateAccount(
    id: string,
    params: {
      name: string;
      type: AccountType;
      openingBalancePaise: number;
      description?: string;
      isArchived?: boolean;
    }
  ): Promise<void> {
    const existing = await this.accountRepo.getById(id);
    if (!existing) {
      throw new Error(`Account with id ${id} not found.`);
    }
    if (!params.name || params.name.trim() === '') {
      throw new Error('Account name is required.');
    }
    if (!Number.isInteger(params.openingBalancePaise)) throw new Error('Opening balance must be an integer minor unit (paise).');

    const now = new Date().toISOString();
    await this.accountRepo.update({
      ...existing,
      name: params.name.trim(),
      type: params.type,
      openingBalancePaise: params.openingBalancePaise,
      description: params.description?.trim(),
      isArchived: params.isArchived ?? existing.isArchived,
      updatedAt: now,
    });
  }

  async deleteAccount(id: string): Promise<void> {
    await this.accountRepo.delete(id);
  }
}
