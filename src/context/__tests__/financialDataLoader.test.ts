import { FinancialDataLoader, FinancialDataSnapshot } from '../financialDataLoader';

const snapshot = (balance: number): FinancialDataSnapshot => ({
  dashboard: { totalBalancePaise: balance, monthlySpendingPaise: 0, monthlyIncomePaise: 0, budgets: [], recentTransactions: [] },
  accounts: [],
  categories: [],
  transactions: [],
  refunds: [],
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('FinancialDataLoader', () => {
  test('loads initial data and exposes loading transitions', async () => {
    const loader = new FinancialDataLoader();
    const pending = deferred<FinancialDataSnapshot>();
    const states: boolean[] = [];
    loader.subscribe((state) => states.push(state.isLoading));

    const loading = loader.reload(() => pending.promise);
    expect(loader.getState().isLoading).toBe(true);
    pending.resolve(snapshot(12000));
    await loading;

    expect(loader.getState()).toMatchObject({ isInitialized: true, isLoading: false, error: null, refreshError: null });
    expect(loader.getState().dashboard?.totalBalancePaise).toBe(12000);
    expect(states).toContain(false);
  });

  test('exposes a meaningful error when the initial load fails', async () => {
    const loader = new FinancialDataLoader();

    await expect(loader.reload(async () => { throw new Error('Database unavailable'); }))
      .rejects.toThrow('Database unavailable');

    expect(loader.getState()).toMatchObject({
      isInitialized: false,
      isLoading: false,
      error: 'Database unavailable',
    });
  });

  test('refreshes successfully and clears prior errors', async () => {
    const loader = new FinancialDataLoader();
    await loader.reload(async () => snapshot(1000));
    await expect(loader.reload(async () => snapshot(2000))).resolves.toBeUndefined();

    expect(loader.getState().dashboard?.totalBalancePaise).toBe(2000);
    expect(loader.getState().refreshError).toBeNull();
  });

  test('preserves last successful data and exposes refresh failure', async () => {
    const loader = new FinancialDataLoader();
    await loader.reload(async () => snapshot(1000));

    await expect(loader.reload(async () => { throw new Error('Refresh failed'); }))
      .rejects.toThrow('Refresh failed');

    expect(loader.getState()).toMatchObject({
      isInitialized: true,
      isLoading: false,
      refreshError: 'Refresh failed',
    });
    expect(loader.getState().dashboard?.totalBalancePaise).toBe(1000);
  });

  test('allows retry after failure and resets the error after recovery', async () => {
    const loader = new FinancialDataLoader();
    await expect(loader.reload(async () => { throw new Error('Temporary failure'); })).rejects.toThrow();

    await loader.reload(async () => snapshot(3000));
    expect(loader.getState()).toMatchObject({ isInitialized: true, isLoading: false, error: null, refreshError: null });
    expect(loader.getState().dashboard?.totalBalancePaise).toBe(3000);
  });

  test('rejects a mutation call when its required refresh fails and preserves prior data', async () => {
    const loader = new FinancialDataLoader();
    await loader.reload(async () => snapshot(5000));
    const mutation = jest.fn().mockResolvedValue(undefined);

    await mutation();
    await expect(loader.reload(async () => { throw new Error('Reload after save failed'); }))
      .rejects.toThrow('Reload after save failed');

    expect(mutation).toHaveBeenCalledTimes(1);
    expect(loader.getState().dashboard?.totalBalancePaise).toBe(5000);
    expect(loader.getState().refreshError).toBe('Reload after save failed');
  });

  test('serializes overlapping reloads and only publishes the latest snapshot', async () => {
    const loader = new FinancialDataLoader();
    const first = deferred<FinancialDataSnapshot>();
    const second = deferred<FinancialDataSnapshot>();
    let active = 0;
    let maxActive = 0;
    const run = (promise: Promise<FinancialDataSnapshot>) => async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      try { return await promise; } finally { active -= 1; }
    };

    const firstReload = loader.reload(run(first.promise));
    const secondReload = loader.reload(run(second.promise));
    expect(loader.getState().isLoading).toBe(true);
    first.resolve(snapshot(1000));
    await Promise.resolve();
    await Promise.resolve();
    expect(loader.getState().dashboard).toBeNull();
    second.resolve(snapshot(2000));
    await Promise.all([firstReload, secondReload]);

    expect(maxActive).toBe(1);
    expect(loader.getState().dashboard?.totalBalancePaise).toBe(2000);
    expect(loader.getState().isLoading).toBe(false);
  });
});
