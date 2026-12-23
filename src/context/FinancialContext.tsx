import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import {
  Account,
  Category,
  CustomCategory,
  CustomCategoryType,
  ExpenseSplit,
  ExpenseSplitInput,
  HomeDashboardSummary,
  NotificationCapturePayload,
  PendingTransaction,
  PersonOpenSplitSummary,
  Refund,
  Transaction,
} from '@/domain/models';
import { extractRecentSplitPeople, groupOpenSplitsByPerson } from '@/domain/splitMatching';
import { BudgetCustomMeta } from '@/application/budgetService';
import {
  NotificationIngestResult,
  SharedTextIngestResult,
} from '@/application/pendingTransactionService';
import {
  flushStagedNotifications,
  formatDiagnosticTextSnippet,
  getCaptureDiagnostics,
  isNativeCaptureAvailable,
  isNotificationListenerPermissionGranted,
  JsIngestDiagnosticEntry,
  NativeCaptureDiagnostics,
  openNotificationListenerSettings,
  setNativeDiagnosticsEnabled,
  subscribeToCapturedNotifications,
  syncNativeCaptureConfig,
} from '@/application/nativeNotificationBridge';
import { ENABLE_AUTO_CAPTURE, SHOW_DEV_TOOLS } from '@/constants/featureFlags';
import {
  DEFAULT_ALLOWED_CAPTURE_PACKAGES,
  normalizePackageList,
} from '@/constants/notificationSources';
import { getAppContainer, AppContainer } from '@/application/container';
import { triggerEaseInOutLayout } from '@/utils/animations';
import {
  getLanguageConfig,
  LanguageCode,
  translate,
  TranslationKey,
  TranslationParams,
} from '@/constants/i18n';
import {
  basePaiseToInputAmount,
  CurrencyCode,
  formatCurrencyFromBase,
  getCurrencyConfig,
  parseCurrencyInputToBasePaise,
} from '@/domain/money';
import { FinancialDataLoader, mutateAndRefresh } from './financialDataLoader';

interface FinancialContextType {
  isInitialized: boolean;
  isLoading: boolean;
  error: string | null;
  refreshError: string | null;
  currentMonth: string; // YYYY-MM
  setCurrentMonth: (month: string) => void;
  dashboard: HomeDashboardSummary | null;
  accounts: Account[];
  categories: Category[];
  customCategories: CustomCategory[];
  expenseSplits: ExpenseSplit[];
  openSplitSummaries: PersonOpenSplitSummary[];
  splitPeopleHistory: { personName: string; personContactId?: string }[];
  transactions: Transaction[];
  refunds: Refund[];
  currency: CurrencyCode;
  currencySymbol: string;
  formatMoney: (basePaise: number, showFraction?: boolean) => string;
  toBasePaise: (input: string) => number;
  toInputAmount: (basePaise: number) => string;
  setCurrency: (code: CurrencyCode) => Promise<void>;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => Promise<void>;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  refresh: () => Promise<void>;
  retry: () => Promise<void>;

  // Service access
  container: AppContainer | null;

  // Convenience mutations
  createIncome: (params: {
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
  }) => Promise<void>;

  createIncomeWithAllocation: (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId?: string;
    customCategoryId?: string;
    customCategoryName?: string;
    specificLabel?: string;
    note?: string;
    allocationAmountPaise: number;
    toAccountId: string;
    settleSplitPersonName?: string;
  }) => Promise<void>;

  createExpense: (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId: string;
    customCategoryId?: string;
    customCategoryName?: string;
    specificLabel?: string;
    note?: string;
    split?: ExpenseSplitInput;
  }) => Promise<void>;

  createTransfer: (params: {
    amountPaise: number;
    description: string;
    date: string;
    fromAccountId: string;
    toAccountId: string;
    note?: string;
  }) => Promise<void>;

  updateTransaction: (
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
  ) => Promise<void>;

  deleteTransaction: (id: string) => Promise<void>;
  markPersonSplitsSettled: (personName: string) => Promise<void>;

  createRefund: (params: {
    originalExpenseId: string;
    amountPaise: number;
    destinationAccountId: string;
    date: string;
    note?: string;
  }) => Promise<void>;

  deleteRefund: (id: string) => Promise<void>;

  createAccount: (params: {
    name: string;
    type: Account['type'];
    openingBalancePaise: number;
    description?: string;
  }) => Promise<void>;

  updateAccount: (
    id: string,
    params: {
      name: string;
      type: Account['type'];
      openingBalancePaise: number;
      description?: string;
      isArchived?: boolean;
    }
  ) => Promise<void>;

  deleteAccount: (id: string) => Promise<void>;

  createCategory: (params: {
    name: string;
    type: Category['type'];
    iconName?: string;
  }) => Promise<void>;

  updateCategory: (
    id: string,
    params: {
      name: string;
      type: Category['type'];
      iconName?: string;
    }
  ) => Promise<void>;

  deleteCategory: (id: string, reassignToCategoryId?: string) => Promise<void>;

  deleteCustomCategory: (id: string) => Promise<void>;

  setBudget: (
    categoryId: string,
    monthlyLimitPaise: number,
    rolloverEnabled: boolean,
    customMeta?: BudgetCustomMeta
  ) => Promise<void>;

  toggleBudgetRollover: (
    categoryId: string,
    enabled: boolean,
    customMeta?: Pick<BudgetCustomMeta, 'customCategoryId' | 'customCategoryName'>
  ) => Promise<void>;

  removeBudget: (
    categoryId: string,
    customMeta?: Pick<BudgetCustomMeta, 'customCategoryId' | 'customCategoryName'>
  ) => Promise<void>;

  resetToDemo: () => Promise<void>;

  clearAllData: () => Promise<void>;

  // Pending notification capture & quick categorize
  pendingTransactions: PendingTransaction[];
  isQuickCategorizeOpen: boolean;
  activePendingId: string | null;
  openQuickCategorize: (pendingId?: string) => void;
  closeQuickCategorize: () => void;
  ingestNotification: (payload: NotificationCapturePayload) => Promise<NotificationIngestResult>;
  ingestSharedText: (sharedText: string, sourceLabel?: string) => Promise<SharedTextIngestResult>;
  approvePendingTransaction: (params: {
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
  }) => Promise<void>;
  dismissPendingTransaction: (pendingId: string) => Promise<void>;

  // Native Android notification auto-capture
  nativeCaptureSupported: boolean;
  notificationPermissionGranted: boolean;
  autoCaptureEnabled: boolean;
  allowedCapturePackages: string[];
  captureDiagnostics: NativeCaptureDiagnostics;
  recentJsIngestOutcomes: JsIngestDiagnosticEntry[];
  refreshNotificationPermission: () => Promise<boolean>;
  refreshCaptureDiagnostics: () => Promise<NativeCaptureDiagnostics>;
  openNotificationSettings: () => Promise<boolean>;
  setAutoCaptureEnabled: (enabled: boolean) => Promise<void>;
  setAllowedCapturePackages: (packages: string[]) => Promise<void>;
}

const FinancialContext = createContext<FinancialContextType | null>(null);

function sanitizeDiagnosticsForBuild(
  diagnostics: NativeCaptureDiagnostics
): NativeCaptureDiagnostics {
  if (SHOW_DEV_TOOLS) {
    return diagnostics;
  }
  return {
    serviceConnected: diagnostics.serviceConnected,
    recentNotifications: [],
  };
}

export const FinancialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [container, setContainer] = useState<AppContainer | null>(null);
  const containerRef = useRef<AppContainer | null>(null);
  const [dataLoader] = useState(() => new FinancialDataLoader());
  const [loadState, setLoadState] = useState(() => dataLoader.getState());
  const [currency, setCurrencyState] = useState<CurrencyCode>('INR');
  const [language, setLanguageState] = useState<LanguageCode>('English');
  const [pendingTransactions, setPendingTransactions] = useState<PendingTransaction[]>([]);
  const [isQuickCategorizeOpen, setIsQuickCategorizeOpen] = useState(false);
  const [activePendingId, setActivePendingId] = useState<string | null>(null);
  const [nativeCaptureSupported] = useState(() => ENABLE_AUTO_CAPTURE && isNativeCaptureAvailable());
  const [notificationPermissionGranted, setNotificationPermissionGranted] = useState(false);
  const [autoCaptureEnabled, setAutoCaptureEnabledState] = useState(false);
  const [allowedCapturePackages, setAllowedCapturePackagesState] = useState<string[]>(() => [
    ...DEFAULT_ALLOWED_CAPTURE_PACKAGES,
  ]);
  const [captureDiagnostics, setCaptureDiagnostics] = useState<NativeCaptureDiagnostics>({
    serviceConnected: false,
    recentNotifications: [],
  });
  const [recentJsIngestOutcomes, setRecentJsIngestOutcomes] = useState<JsIngestDiagnosticEntry[]>([]);
  const flushInFlightRef = useRef<Promise<void> | null>(null);
  const hasInitialFlushRef = useRef(false);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  useEffect(() => dataLoader.subscribe(setLoadState), [dataLoader]);

  const refresh = useCallback(async () => {
    await dataLoader.reload(async () => {
      let appContainer = containerRef.current;
      if (!appContainer) {
        appContainer = await getAppContainer();
        containerRef.current = appContainer;
        setContainer(appContainer);
      }

      const [
        dashData,
        accs,
        cats,
        customCats,
        splits,
        txs,
        refs,
        savedCurrency,
        savedLanguage,
        pending,
        savedAutoCaptureEnabled,
        savedAllowedPackages,
        permGranted,
        diagnostics,
      ] = await Promise.all([
        appContainer.dashboardService.getHomeDashboard(currentMonth),
        appContainer.accountService.getAccountsWithBalances(true),
        appContainer.categoryService.getCategories(),
        appContainer.customCategoryService.getCustomCategories(),
        appContainer.splitService.getAllSplits(),
        appContainer.transactionService.getTransactions(),
        appContainer.refundService.getAllRefunds(),
        appContainer.settingsService.getCurrency(),
        appContainer.settingsService.getLanguage(),
        appContainer.pendingTransactionService.getPendingTransactions(),
        appContainer.settingsService.getAutoCaptureEnabled(),
        appContainer.settingsService.getAllowedCapturePackages(),
        ENABLE_AUTO_CAPTURE
          ? isNotificationListenerPermissionGranted()
          : Promise.resolve(false),
        ENABLE_AUTO_CAPTURE
          ? getCaptureDiagnostics()
          : Promise.resolve({ serviceConnected: false, recentNotifications: [] }),
      ]);

      if (dataLoader.getState().isInitialized) {
        triggerEaseInOutLayout();
      }

      setCurrencyState(getCurrencyConfig(savedCurrency).code);
      setLanguageState(getLanguageConfig(savedLanguage).code);
      setAutoCaptureEnabledState(savedAutoCaptureEnabled);
      setAllowedCapturePackagesState(savedAllowedPackages);
      setNotificationPermissionGranted(permGranted);
      setCaptureDiagnostics(sanitizeDiagnosticsForBuild(diagnostics));
      if (ENABLE_AUTO_CAPTURE) {
        void setNativeDiagnosticsEnabled(SHOW_DEV_TOOLS).catch(() => undefined);
        void syncNativeCaptureConfig(savedAutoCaptureEnabled, savedAllowedPackages).catch(() => undefined);
      }
      setPendingTransactions(pending);
      setActivePendingId((prev) =>
        prev && pending.some((item) => item.id === prev) ? prev : (pending[0]?.id ?? null)
      );
      if (pending.length === 0) {
        setIsQuickCategorizeOpen(false);
      }

      return {
        dashboard: dashData,
        accounts: accs,
        categories: cats,
        customCategories: customCats,
        expenseSplits: splits,
        transactions: txs,
        refunds: refs,
      };
    });
  }, [currentMonth, dataLoader]);

  useEffect(() => {
    // The loader records failures in context state; this effect has no caller
    // to receive the rejected promise. Mutations and explicit retries still
    // receive the rejection from refresh().
    void refresh().catch(() => undefined);
  }, [refresh]);

  const runMutation = useCallback(async (mutation: (appContainer: AppContainer) => Promise<unknown>) => {
    if (!container) return;
    await mutateAndRefresh(() => mutation(container), refresh);
  }, [container, refresh]);

  const resolveCustomCategoryMeta = async (
    appContainer: AppContainer,
    params: {
      categoryId?: string;
      customCategoryId?: string;
      customCategoryName?: string;
    },
    type: CustomCategoryType = 'both'
  ): Promise<{ categoryId?: string; customCategoryId?: string; customCategoryName?: string }> => {
    const trimmedName = params.customCategoryName?.trim();
    if (!trimmedName || params.customCategoryId) {
      return {
        categoryId: params.categoryId,
        customCategoryId: params.customCategoryId,
        customCategoryName: trimmedName || undefined,
      };
    }
    const persisted = await appContainer.customCategoryService.findOrCreate({
      name: trimmedName,
      type,
    });
    return {
      categoryId: params.categoryId || 'cat-other',
      customCategoryId: persisted.id,
      customCategoryName: persisted.name,
    };
  };

  // Convenience mutations
  const createIncome = async (params: {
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
  }) => {
    await runMutation(async (appContainer) => {
      const resolved = await resolveCustomCategoryMeta(appContainer, params);
      await appContainer.transactionService.createIncome({
        ...params,
        categoryId: resolved.categoryId,
        customCategoryId: resolved.customCategoryId,
        customCategoryName: resolved.customCategoryName,
      });
    });
  };

  const createIncomeWithAllocation = async (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId?: string;
    customCategoryId?: string;
    customCategoryName?: string;
    specificLabel?: string;
    note?: string;
    allocationAmountPaise: number;
    toAccountId: string;
    settleSplitPersonName?: string;
  }) => {
    await runMutation(async (appContainer) => {
      const resolved = await resolveCustomCategoryMeta(appContainer, params);
      await appContainer.transactionService.createIncomeWithAllocation({
        ...params,
        categoryId: resolved.categoryId,
        customCategoryId: resolved.customCategoryId,
        customCategoryName: resolved.customCategoryName,
      });
    });
  };

  const createExpense = async (params: {
    amountPaise: number;
    description: string;
    date: string;
    accountId: string;
    categoryId: string;
    customCategoryId?: string;
    customCategoryName?: string;
    specificLabel?: string;
    note?: string;
    split?: ExpenseSplitInput;
  }) => {
    await runMutation(async (appContainer) => {
      const resolved = await resolveCustomCategoryMeta(appContainer, params);
      await appContainer.transactionService.createExpense({
        ...params,
        categoryId: resolved.categoryId || params.categoryId,
        customCategoryId: resolved.customCategoryId,
        customCategoryName: resolved.customCategoryName,
      });
    });
  };

  const createTransfer = async (params: {
    amountPaise: number;
    description: string;
    date: string;
    fromAccountId: string;
    toAccountId: string;
    note?: string;
  }) => {
    await runMutation((appContainer) => appContainer.transactionService.createTransfer(params));
  };

  const updateTransaction = async (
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
  ) => {
    await runMutation(async (appContainer) => {
      const resolved = await resolveCustomCategoryMeta(appContainer, params);
      await appContainer.transactionService.updateTransaction(id, {
        ...params,
        categoryId: resolved.categoryId,
        customCategoryId: resolved.customCategoryId,
        customCategoryName: resolved.customCategoryName,
      });
    });
  };

  const deleteTransaction = async (id: string) => {
    await runMutation((appContainer) => appContainer.transactionService.deleteTransaction(id));
  };

  const markPersonSplitsSettled = async (personName: string) => {
    await runMutation((appContainer) =>
      appContainer.splitService.markPersonSplitsSettled(personName)
    );
  };

  const createRefund = async (params: {
    originalExpenseId: string;
    amountPaise: number;
    destinationAccountId: string;
    date: string;
    note?: string;
  }) => {
    await runMutation((appContainer) => appContainer.refundService.createRefund(params));
  };

  const deleteRefund = async (id: string) => {
    await runMutation((appContainer) => appContainer.refundService.deleteRefund(id));
  };

  const createAccount = async (params: {
    name: string;
    type: Account['type'];
    openingBalancePaise: number;
    description?: string;
  }) => {
    await runMutation((appContainer) => appContainer.accountService.createAccount(params));
  };

  const updateAccount = async (
    id: string,
    params: {
      name: string;
      type: Account['type'];
      openingBalancePaise: number;
      description?: string;
      isArchived?: boolean;
    }
  ) => {
    await runMutation((appContainer) => appContainer.accountService.updateAccount(id, params));
  };

  const deleteAccount = async (id: string) => {
    await runMutation((appContainer) => appContainer.accountService.deleteAccount(id));
  };

  const createCategory = async (params: {
    name: string;
    type: Category['type'];
    iconName?: string;
  }) => {
    await runMutation((appContainer) => appContainer.categoryService.createCategory(params));
  };

  const updateCategory = async (
    id: string,
    params: {
      name: string;
      type: Category['type'];
      iconName?: string;
    }
  ) => {
    await runMutation((appContainer) => appContainer.categoryService.updateCategory(id, params));
  };

  const deleteCategory = async (id: string, reassignToCategoryId?: string) => {
    await runMutation((appContainer) => appContainer.categoryService.deleteCategory(id, reassignToCategoryId));
  };

  const deleteCustomCategory = async (id: string) => {
    await runMutation((appContainer) => appContainer.customCategoryService.deleteCustomCategory(id));
  };

  const setBudget = async (
    categoryId: string,
    monthlyLimitPaise: number,
    rolloverEnabled: boolean,
    customMeta?: BudgetCustomMeta
  ) => {
    await runMutation(async (appContainer) => {
      let resolvedMeta = customMeta;
      const trimmedName = customMeta?.customCategoryName?.trim();
      if (trimmedName && !customMeta?.customCategoryId) {
        const persisted = await appContainer.customCategoryService.findOrCreate({
          name: trimmedName,
          type: 'both',
        });
        resolvedMeta = {
          ...customMeta,
          customCategoryId: persisted.id,
          customCategoryName: persisted.name,
        };
      }
      await appContainer.budgetService.setBudget(
        categoryId,
        monthlyLimitPaise,
        rolloverEnabled,
        resolvedMeta
      );
    });
  };

  const toggleBudgetRollover = async (
    categoryId: string,
    enabled: boolean,
    customMeta?: Pick<BudgetCustomMeta, 'customCategoryId' | 'customCategoryName'>
  ) => {
    await runMutation((appContainer) =>
      appContainer.budgetService.toggleRollover(categoryId, enabled, customMeta)
    );
  };

  const removeBudget = async (
    categoryId: string,
    customMeta?: Pick<BudgetCustomMeta, 'customCategoryId' | 'customCategoryName'>
  ) => {
    await runMutation((appContainer) =>
      appContainer.budgetService.removeBudget(categoryId, customMeta)
    );
  };

  const resetToDemo = async () => {
    if (!SHOW_DEV_TOOLS) return;
    await runMutation((appContainer) => appContainer.settingsService.resetToDemoData());
  };

  const clearAllData = async () => {
    await runMutation((appContainer) => appContainer.settingsService.clearAllData());
  };

  const openQuickCategorize = useCallback(
    (pendingId?: string) => {
      if (pendingId) {
        setActivePendingId(pendingId);
        setIsQuickCategorizeOpen(true);
        return;
      }
      setIsQuickCategorizeOpen(true);
    },
    []
  );

  const closeQuickCategorize = useCallback(() => {
    setIsQuickCategorizeOpen(false);
  }, []);

  const recordJsIngestOutcome = useCallback(
    (payload: NotificationCapturePayload, res: NotificationIngestResult) => {
      if (!SHOW_DEV_TOOLS) return;
      const outcome: JsIngestDiagnosticEntry['outcome'] =
        res.outcome === 'ignored' ? 'ignored_unparsed' : res.outcome;
      const entry: JsIngestDiagnosticEntry = {
        timestampMs:
          typeof payload.timestampMs === 'number' && Number.isFinite(payload.timestampMs)
            ? payload.timestampMs
            : Date.now(),
        sourcePackage: payload.sourcePackage.trim() || 'unknown',
        textSnippet: formatDiagnosticTextSnippet(payload.text, payload.title),
        outcome,
      };
      setRecentJsIngestOutcomes((prev) => [entry, ...prev].slice(0, 5));
    },
    []
  );

  const ingestNotification = useCallback(
    async (payload: NotificationCapturePayload): Promise<NotificationIngestResult> => {
      const activeContainer = containerRef.current ?? (await getAppContainer());
      const res = await activeContainer.pendingTransactionService.ingestNotification(payload);
      recordJsIngestOutcome(payload, res);
      if (res.outcome === 'queued') {
        await refresh();
        if (res.item) {
          setActivePendingId(res.item.id);
        }
      }
      return res;
    },
    [recordJsIngestOutcome, refresh]
  );

  const ingestSharedText = useCallback(
    async (sharedText: string, sourceLabel?: string): Promise<SharedTextIngestResult> => {
      const activeContainer = containerRef.current ?? (await getAppContainer());
      const res = await activeContainer.pendingTransactionService.ingestSharedText(
        sharedText,
        sourceLabel
      );
      recordJsIngestOutcome(
        {
          sourcePackage: sourceLabel?.trim() || 'Share Sheet',
          text: sharedText,
        },
        res
      );
      if (res.outcome === 'queued') {
        await refresh();
        if (res.item) {
          setActivePendingId(res.item.id);
          setIsQuickCategorizeOpen(true);
        }
      }
      return res;
    },
    [recordJsIngestOutcome, refresh]
  );

  const approvePendingTransaction = async (params: {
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
  }) => {
    await runMutation(async (appContainer) => {
      const resolved = await resolveCustomCategoryMeta(appContainer, params);
      await appContainer.pendingTransactionService.approvePendingTransaction({
        ...params,
        categoryId: resolved.categoryId,
        customCategoryId: resolved.customCategoryId,
        customCategoryName: resolved.customCategoryName,
      });
    });
  };

  const dismissPendingTransaction = async (pendingId: string) => {
    await runMutation((appContainer) =>
      appContainer.pendingTransactionService.dismissPendingTransaction(pendingId)
    );
  };

  const refreshNotificationPermission = useCallback(async () => {
    if (!ENABLE_AUTO_CAPTURE) {
      setNotificationPermissionGranted(false);
      return false;
    }
    const granted = await isNotificationListenerPermissionGranted();
    setNotificationPermissionGranted(granted);
    return granted;
  }, []);

  const refreshCaptureDiagnostics = useCallback(async () => {
    if (!ENABLE_AUTO_CAPTURE) {
      const empty: NativeCaptureDiagnostics = { serviceConnected: false, recentNotifications: [] };
      setCaptureDiagnostics(empty);
      return empty;
    }
    const diagnostics = sanitizeDiagnosticsForBuild(await getCaptureDiagnostics());
    setCaptureDiagnostics(diagnostics);
    return diagnostics;
  }, []);

  const openNotificationSettings = useCallback(async () => {
    if (!ENABLE_AUTO_CAPTURE) return false;
    return openNotificationListenerSettings();
  }, []);

  const setAutoCaptureEnabled = useCallback(async (enabled: boolean) => {
    const activeContainer = containerRef.current ?? (await getAppContainer());
    await activeContainer.settingsService.setAutoCaptureEnabled(enabled);
    const allowed = await activeContainer.settingsService.getAllowedCapturePackages();
    setAutoCaptureEnabledState(enabled);
    if (!ENABLE_AUTO_CAPTURE) return;
    await syncNativeCaptureConfig(enabled, allowed).catch(() => undefined);
    await refreshCaptureDiagnostics().catch(() => undefined);
  }, [refreshCaptureDiagnostics]);

  const setAllowedCapturePackages = useCallback(async (packages: string[]) => {
    const normalized = normalizePackageList(packages);
    const activeContainer = containerRef.current ?? (await getAppContainer());
    await activeContainer.settingsService.setAllowedCapturePackages(normalized);
    const enabled = await activeContainer.settingsService.getAutoCaptureEnabled();
    setAllowedCapturePackagesState(normalized);
    if (!ENABLE_AUTO_CAPTURE) return;
    await syncNativeCaptureConfig(enabled, normalized).catch(() => undefined);
    await refreshCaptureDiagnostics().catch(() => undefined);
  }, [refreshCaptureDiagnostics]);

  const flushNativeStagedNotifications = useCallback(async () => {
    if (!nativeCaptureSupported) return;
    if (flushInFlightRef.current) return flushInFlightRef.current;

    const op = (async () => {
      const activeContainer = containerRef.current ?? (await getAppContainer());
      const enabled = await activeContainer.settingsService.getAutoCaptureEnabled();
      if (!enabled) return;

      const summary = await flushStagedNotifications({
        ingest: async (payload) => {
          const res = await activeContainer.pendingTransactionService.ingestNotification(payload);
          recordJsIngestOutcome(payload, res);
          return res;
        },
      });

      await refreshCaptureDiagnostics().catch(() => undefined);
      if (summary.queued > 0) {
        await refresh();
      }
    })().finally(() => {
      if (flushInFlightRef.current === op) {
        flushInFlightRef.current = null;
      }
    });

    flushInFlightRef.current = op;
    return op;
  }, [nativeCaptureSupported, recordJsIngestOutcome, refresh, refreshCaptureDiagnostics]);

  useEffect(() => {
    if (!nativeCaptureSupported || !loadState.isInitialized || hasInitialFlushRef.current) {
      return;
    }
    hasInitialFlushRef.current = true;
    void flushNativeStagedNotifications().catch(() => undefined);
  }, [flushNativeStagedNotifications, loadState.isInitialized, nativeCaptureSupported]);

  useEffect(() => {
    if (!nativeCaptureSupported) return;

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      void refreshNotificationPermission().catch(() => undefined);
      void refreshCaptureDiagnostics().catch(() => undefined);
      void flushNativeStagedNotifications().catch(() => undefined);
    });

    const unsubscribeNative = subscribeToCapturedNotifications(() => {
      void flushNativeStagedNotifications().catch(() => undefined);
    });

    return () => {
      appStateSub.remove();
      unsubscribeNative();
    };
  }, [
    flushNativeStagedNotifications,
    nativeCaptureSupported,
    refreshCaptureDiagnostics,
    refreshNotificationPermission,
  ]);

  const setCurrency = useCallback(async (code: CurrencyCode) => {
    const normalized = getCurrencyConfig(code).code;
    const activeContainer = containerRef.current ?? container;
    if (activeContainer) {
      await activeContainer.settingsService.setCurrency(normalized);
    }
    setCurrencyState(normalized);
  }, [container]);

  const setLanguage = useCallback(async (lang: LanguageCode) => {
    const normalized = getLanguageConfig(lang).code;
    const activeContainer = containerRef.current ?? container;
    if (activeContainer) {
      await activeContainer.settingsService.setLanguage(normalized);
    }
    setLanguageState(normalized);
  }, [container]);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(language, key, params),
    [language],
  );

  const currencySymbol = getCurrencyConfig(currency).symbol;
  const formatMoney = useCallback(
    (basePaise: number, showFraction: boolean = true) =>
      formatCurrencyFromBase(basePaise, currency, showFraction),
    [currency]
  );
  const toBasePaise = useCallback(
    (input: string) => parseCurrencyInputToBasePaise(input, currency),
    [currency]
  );
  const toInputAmount = useCallback(
    (basePaise: number) => basePaiseToInputAmount(basePaise, currency),
    [currency]
  );

  const expenseSplits = useMemo(
    () => loadState.expenseSplits ?? [],
    [loadState.expenseSplits]
  );

  const openSplitSummaries = useMemo(() => {
    const categoryNameMap = new Map(loadState.categories.map((c) => [c.id, c.name]));
    return groupOpenSplitsByPerson(expenseSplits, loadState.transactions, categoryNameMap);
  }, [expenseSplits, loadState.transactions, loadState.categories]);

  const splitPeopleHistory = useMemo(
    () => extractRecentSplitPeople(expenseSplits),
    [expenseSplits]
  );

  return (
    <FinancialContext.Provider
      value={{
        isInitialized: loadState.isInitialized,
        isLoading: loadState.isLoading,
        error: loadState.error,
        refreshError: loadState.refreshError,
        currentMonth,
        setCurrentMonth,
        dashboard: loadState.dashboard,
        accounts: loadState.accounts,
        categories: loadState.categories,
        customCategories: loadState.customCategories ?? [],
        expenseSplits,
        openSplitSummaries,
        splitPeopleHistory,
        transactions: loadState.transactions,
        refunds: loadState.refunds,
        currency,
        currencySymbol,
        formatMoney,
        toBasePaise,
        toInputAmount,
        setCurrency,
        language,
        setLanguage,
        t,
        refresh,
        retry: refresh,
        container,
        createIncome,
        createIncomeWithAllocation,
        createExpense,
        createTransfer,
        updateTransaction,
        deleteTransaction,
        markPersonSplitsSettled,
        createRefund,
        deleteRefund,
        createAccount,
        updateAccount,
        deleteAccount,
        createCategory,
        updateCategory,
        deleteCategory,
        deleteCustomCategory,
        setBudget,
        toggleBudgetRollover,
        removeBudget,
        resetToDemo,
        clearAllData,
        pendingTransactions,
        isQuickCategorizeOpen,
        activePendingId,
        openQuickCategorize,
        closeQuickCategorize,
        ingestNotification,
        ingestSharedText,
        approvePendingTransaction,
        dismissPendingTransaction,
        nativeCaptureSupported,
        notificationPermissionGranted,
        autoCaptureEnabled,
        allowedCapturePackages,
        captureDiagnostics,
        recentJsIngestOutcomes,
        refreshNotificationPermission,
        refreshCaptureDiagnostics,
        openNotificationSettings,
        setAutoCaptureEnabled,
        setAllowedCapturePackages,
      }}
    >
      {children}
    </FinancialContext.Provider>
  );
};

export function useFinancial(): FinancialContextType {
  const ctx = useContext(FinancialContext);
  if (!ctx) {
    throw new Error('useFinancial must be used within a FinancialProvider');
  }
  return ctx;
}
