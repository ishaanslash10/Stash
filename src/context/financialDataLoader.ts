import {
  Account,
  Category,
  CustomCategory,
  ExpenseSplit,
  HomeDashboardSummary,
  Refund,
  Transaction,
} from '@/domain/models';

export interface FinancialDataSnapshot {
  dashboard: HomeDashboardSummary | null;
  accounts: Account[];
  categories: Category[];
  customCategories?: CustomCategory[];
  expenseSplits?: ExpenseSplit[];
  transactions: Transaction[];
  refunds: Refund[];
}

export interface FinancialDataLoadState extends FinancialDataSnapshot {
  isInitialized: boolean;
  isLoading: boolean;
  error: string | null;
  refreshError: string | null;
}

export async function mutateAndRefresh(
  mutation: () => Promise<unknown>,
  refresh: () => Promise<void>
): Promise<void> {
  await mutation();
  await refresh();
}

const emptySnapshot: FinancialDataSnapshot = {
  dashboard: null,
  accounts: [],
  categories: [],
  customCategories: [],
  expenseSplits: [],
  transactions: [],
  refunds: [],
};

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  return 'Financial data could not be loaded. Please try again.';
}

export class FinancialDataLoader {
  private state: FinancialDataLoadState = {
    ...emptySnapshot,
    isInitialized: false,
    isLoading: true,
    error: null,
    refreshError: null,
  };
  private listeners = new Set<(state: FinancialDataLoadState) => void>();
  private pendingLoad: (() => Promise<FinancialDataSnapshot>) | null = null;
  private inFlight: Promise<void> | null = null;

  getState(): FinancialDataLoadState {
    return this.state;
  }

  subscribe(listener: (state: FinancialDataLoadState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  reload(load: () => Promise<FinancialDataSnapshot>): Promise<void> {
    this.pendingLoad = load;
    this.update({ isLoading: true });
    if (this.inFlight) return this.inFlight;

    const operation = this.drain();
    const trackedOperation = operation.finally(() => {
      if (this.inFlight === trackedOperation) this.inFlight = null;
    });
    this.inFlight = trackedOperation;
    return trackedOperation;
  }

  private async drain(): Promise<void> {
    let lastError: unknown;
    try {
      while (this.pendingLoad) {
        const load = this.pendingLoad;
        this.pendingLoad = null;
        try {
          const snapshot = await load();
          if (this.pendingLoad) continue;
          this.state = {
            ...snapshot,
            isInitialized: true,
            isLoading: true,
            error: null,
            refreshError: null,
          };
          this.notify();
          lastError = undefined;
        } catch (error) {
          lastError = error;
          if (this.pendingLoad) continue;
          const message = errorMessage(error);
          this.update(this.state.isInitialized ? { refreshError: message } : { error: message });
          throw error;
        }
      }
    } finally {
      this.update({ isLoading: false });
    }

    if (lastError !== undefined) throw lastError;
  }

  private update(changes: Partial<FinancialDataLoadState>): void {
    this.state = { ...this.state, ...changes };
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener(this.state);
  }
}
