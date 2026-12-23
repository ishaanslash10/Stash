import {
  DEFAULT_ALLOWED_CAPTURE_PACKAGES,
  normalizePackageList,
} from '@/constants/notificationSources';
import { AccountRepository } from '@/data/repositories/accountRepository';
import { CategoryRepository } from '@/data/repositories/categoryRepository';
import { PendingTransactionRepository } from '@/data/repositories/pendingTransactionRepository';
import { SettingsRepository } from '@/data/repositories/settingsRepository';
import { TransactionRepository } from '@/data/repositories/transactionRepository';
import {
  acknowledgeStagedNotifications,
  clearPendingShareIntent,
  consumePendingShareIntent,
  flushStagedNotifications,
  formatDiagnosticTextSnippet,
  getCaptureDiagnostics,
  isNativeCaptureAvailable,
  isNotificationListenerPermissionGranted,
  mergeCaptureDiagnostics,
  openNotificationListenerSettings,
  peekStagedNotifications,
  setNativeDiagnosticsEnabled,
  StagedNativeNotification,
  subscribeToCapturedNotifications,
  subscribeToShareIntents,
  syncNativeCaptureConfig,
} from '../nativeNotificationBridge';
import { PendingTransactionService } from '../pendingTransactionService';
import { SettingsService } from '../settingsService';

declare const require: (moduleName: string) => any;
const { DatabaseSync } = require('node:sqlite');

const mockState = {
  platformOS: 'android' as 'android' | 'ios' | 'web',
  nativeModule: null as any,
};

jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockState.platformOS;
    },
  },
}));

jest.mock('expo', () => ({
  requireOptionalNativeModule: () => mockState.nativeModule,
}));

jest.mock('@/data/database', () => ({
  resetDatabaseToDemo: jest.fn(),
  clearAllUserData: jest.fn(),
}));

function createSqliteFixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
      opening_balance_paise INTEGER NOT NULL DEFAULT 0, description TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE categories (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
      icon_name TEXT NOT NULL DEFAULT 'receipt', is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, amount_paise INTEGER NOT NULL,
      date TEXT NOT NULL, description TEXT NOT NULL, note TEXT,
      account_id TEXT NOT NULL, to_account_id TEXT, category_id TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE pending_transactions (
      id TEXT PRIMARY KEY,
      fingerprint TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
      source_app TEXT NOT NULL,
      source_package TEXT NOT NULL,
      raw_title TEXT,
      raw_text TEXT NOT NULL,
      parsed_amount_paise INTEGER NOT NULL CHECK (parsed_amount_paise > 0),
      parsed_type TEXT NOT NULL CHECK (parsed_type IN ('EXPENSE', 'INCOME')),
      parsed_merchant TEXT NOT NULL,
      detected_date TEXT NOT NULL,
      detected_at TEXT NOT NULL,
      suggested_category_id TEXT,
      suggested_account_id TEXT,
      approved_transaction_id TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO accounts (id, name, type) VALUES ('acc-bank', 'Primary Bank', 'BANK');
    INSERT INTO categories (id, name, type, is_default) VALUES ('cat-food', 'Food', 'EXPENSE', 1);
    INSERT INTO categories (id, name, type, is_default) VALUES ('cat-other', 'Other', 'BOTH', 1);
  `);

  const db = {
    runAsync: async (sql: string, params: unknown[] = []) => {
      const result = sqlite.prepare(sql).run(...(params as (string | number | null)[]));
      return { changes: Number(result.changes) };
    },
    getAllAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).all(...(params as (string | number | null)[])),
    getFirstAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).get(...(params as (string | number | null)[])) ?? null,
    withTransactionAsync: async (operation: () => Promise<void>) => {
      sqlite.exec('BEGIN');
      try {
        await operation();
        sqlite.exec('COMMIT');
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };

  const settingsService = new SettingsService(new SettingsRepository(db as any), db as any);
  const pendingService = new PendingTransactionService(
    new PendingTransactionRepository(db as any, new TransactionRepository(db as any)),
    new AccountRepository(db as any),
    new CategoryRepository(db as any)
  );
  return { sqlite, settingsService, pendingService };
}

describe('nativeNotificationBridge and two-phase staging flush', () => {
  beforeEach(() => {
    mockState.platformOS = 'android';
    mockState.nativeModule = null;
  });

  it('degrades safely in Expo Go, iOS, and Web when native module is absent', async () => {
    mockState.platformOS = 'ios';
    expect(isNativeCaptureAvailable()).toBe(false);

    mockState.platformOS = 'android';
    mockState.nativeModule = null;
    expect(isNativeCaptureAvailable()).toBe(false);
    expect(await isNotificationListenerPermissionGranted()).toBe(false);
    expect(await openNotificationListenerSettings()).toBe(false);
    await expect(syncNativeCaptureConfig(true, ['com.phonepe.app'])).resolves.toBeUndefined();
    await expect(setNativeDiagnosticsEnabled(true)).resolves.toBeUndefined();
    expect(await peekStagedNotifications()).toEqual([]);
    expect(await acknowledgeStagedNotifications(['evt-1'])).toBe(0);
    expect(await getCaptureDiagnostics()).toEqual({
      serviceConnected: false,
      recentNotifications: [],
    });
    expect(await consumePendingShareIntent()).toBeNull();
    await expect(clearPendingShareIntent('share-1')).resolves.toBeUndefined();

    const unsubscribe = subscribeToCapturedNotifications(() => undefined);
    const unsubShare = subscribeToShareIntents(() => undefined);
    expect(() => unsubscribe()).not.toThrow();
    expect(() => unsubShare()).not.toThrow();
  });

  it('forwards calls and event subscriptions cleanly when Android native module is present', async () => {
    const remove = jest.fn();
    const addListener = jest.fn(() => ({ remove }));
    const moduleStub = {
      isPermissionGranted: jest.fn(async () => true),
      openNotificationListenerSettings: jest.fn(async () => true),
      syncCaptureConfig: jest.fn(async () => undefined),
      setDiagnosticsEnabled: jest.fn(async () => undefined),
      peekStagedNotifications: jest.fn(async () => []),
      acknowledgeStagedNotifications: jest.fn(async (ids: string[]) => ids.length),
      getCaptureDiagnostics: jest.fn(async () => ({
        serviceConnected: true,
        recentNotifications: [
          {
            timestampMs: 1765134000000,
            sourcePackage: 'com.oneplus.mms',
            title: 'HDFCBK',
            textSnippet: '[Redacted]',
            decision: 'ignored_package_not_allowed',
          },
        ],
      })),
      consumePendingShareIntent: jest.fn(async () => ({
        intentId: 'share-123',
        text: 'Paid ₹250.00 to Swiggy',
        subject: 'Google Pay',
        mimeType: 'text/plain',
        imageUri: null,
        sourceLabel: 'com.google.android.apps.nbu.paisa.user',
      })),
      clearPendingShareIntent: jest.fn(async () => undefined),
      addListener,
    };
    mockState.nativeModule = moduleStub;

    expect(isNativeCaptureAvailable()).toBe(true);
    expect(await isNotificationListenerPermissionGranted()).toBe(true);
    expect(await openNotificationListenerSettings()).toBe(true);
    expect(await getCaptureDiagnostics()).toEqual({
      serviceConnected: true,
      recentNotifications: [
        {
          timestampMs: 1765134000000,
          sourcePackage: 'com.oneplus.mms',
          title: 'HDFCBK',
          textSnippet: '[Redacted]',
          decision: 'ignored_package_not_allowed',
        },
      ],
    });
    expect(await consumePendingShareIntent()).toEqual({
      intentId: 'share-123',
      text: 'Paid ₹250.00 to Swiggy',
      subject: 'Google Pay',
      mimeType: 'text/plain',
      imageUri: null,
      sourceLabel: 'com.google.android.apps.nbu.paisa.user',
    });
    await clearPendingShareIntent('share-123');
    expect(moduleStub.clearPendingShareIntent).toHaveBeenCalledWith('share-123');

    const shareCb = jest.fn();
    const unsubShare = subscribeToShareIntents(shareCb);
    expect(addListener).toHaveBeenCalledWith('onShareIntentReceived', shareCb);
    unsubShare();
    expect(remove).toHaveBeenCalledTimes(1);

    await syncNativeCaptureConfig(false, ['com.phonepe.app']);
    expect(moduleStub.syncCaptureConfig).toHaveBeenCalledWith(false, ['com.phonepe.app']);

    await setNativeDiagnosticsEnabled(true);
    expect(moduleStub.setDiagnosticsEnabled).toHaveBeenCalledWith(true);

    const cb = jest.fn();
    const unsub = subscribeToCapturedNotifications(cb);
    expect(addListener).toHaveBeenCalledWith('onNotificationCaptured', cb);
    unsub();
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('flushes staged notifications non-destructively and acknowledges only after SQLite ingestion', async () => {
    const f = createSqliteFixture();
    const ts = Date.UTC(2026, 11, 6, 12, 0, 0);
    let stagingQueue: StagedNativeNotification[] = [
      {
        eventId: 'evt-1',
        sourcePackage: 'com.google.android.apps.nbu.paisa.user',
        title: 'Google Pay',
        text: 'Paid ₹250.00 to Swiggy',
        timestampMs: ts,
      },
      {
        eventId: 'evt-2',
        sourcePackage: 'HDFCBK',
        text: 'Rs.250.00 debited from A/c **1234 on 06-12-26 to VPA swiggy@okaxis',
        timestampMs: ts + 10_000,
      },
      {
        eventId: 'evt-3',
        sourcePackage: 'HDFCBK',
        text: 'Your OTP for transaction of Rs. 250 is 998877',
        timestampMs: ts + 20_000,
      },
      {
        eventId: 'evt-4',
        sourcePackage: 'com.phonepe.app',
        text: '   ',
        timestampMs: ts + 25_000,
      },
    ];

    const ackSpy = jest.fn(async (ids: string[]) => {
      const ackSet = new Set(ids);
      stagingQueue = stagingQueue.filter((item) => !ackSet.has(item.eventId));
      return ids.length;
    });

    try {
      const summary = await flushStagedNotifications({
        peek: async () => [...stagingQueue],
        acknowledge: ackSpy,
        ingest: (payload) => f.pendingService.ingestNotification(payload),
      });

      expect(summary).toEqual({
        processed: 4,
        queued: 1,
        duplicates: 1,
        ignored: 2,
      });
      expect(ackSpy).toHaveBeenCalledWith(['evt-1', 'evt-2', 'evt-3', 'evt-4']);
      expect(stagingQueue).toEqual([]);
      expect(await f.pendingService.getPendingTransactions()).toHaveLength(1);
    } finally {
      f.sqlite.close();
    }
  });

  it('retains unacknowledged staged notifications if ingestion fails mid-flush so zero alerts are lost', async () => {
    let stagingQueue: StagedNativeNotification[] = [
      {
        eventId: 'evt-ok',
        sourcePackage: 'com.phonepe.app',
        text: 'Paid ₹180.00 to Zomato',
        timestampMs: 1000,
      },
      {
        eventId: 'evt-fail',
        sourcePackage: 'com.phonepe.app',
        text: 'Paid ₹320.00 to Uber',
        timestampMs: 2000,
      },
    ];

    const ackSpy = jest.fn(async (ids: string[]) => {
      const ackSet = new Set(ids);
      stagingQueue = stagingQueue.filter((item) => !ackSet.has(item.eventId));
      return ids.length;
    });

    let callCount = 0;
    await expect(
      flushStagedNotifications({
        peek: async () => [...stagingQueue],
        acknowledge: ackSpy,
        ingest: async () => {
          callCount++;
          if (callCount === 2) {
            throw new Error('SQLite busy');
          }
          return { outcome: 'queued' };
        },
      })
    ).rejects.toThrow('SQLite busy');

    // Only evt-ok was acknowledged; evt-fail stays safely staged for next retry
    expect(ackSpy).toHaveBeenCalledWith(['evt-ok']);
    expect(stagingQueue.map((item) => item.eventId)).toEqual(['evt-fail']);
  });

  it('correlates Kotlin diagnostic decisions with JS parser outcomes and normalizes snippets', () => {
    const longText = 'Paid   ₹250.00\nto   Swiggy   for   dinner   with   extra   promo   details   ' + 'x'.repeat(90);
    const snippet = formatDiagnosticTextSnippet(longText);
    expect(snippet.length).toBe(120);
    expect(snippet.endsWith('...')).toBe(true);
    expect(snippet.includes('\n')).toBe(false);

    const merged = mergeCaptureDiagnostics(
      [
        {
          timestampMs: 3000,
          sourcePackage: 'com.google.android.apps.messaging',
          title: 'HDFC Bank',
          textSnippet: 'Your cashback offer is waiting',
          decision: 'staged',
        },
        {
          timestampMs: 2000,
          sourcePackage: 'com.oneplus.mms',
          title: 'ICICIB',
          textSnippet: 'INR 499 debited from A/c XX5678',
          decision: 'ignored_package_not_allowed',
        },
        {
          timestampMs: 1000,
          sourcePackage: 'com.google.android.apps.nbu.paisa.user',
          title: 'Google Pay',
          textSnippet: 'Paid ₹250.00 to Swiggy',
          decision: 'staged',
        },
      ],
      [
        {
          timestampMs: 4000,
          sourcePackage: 'HDFCBK',
          textSnippet: 'Rs.450.00 debited from A/c **1234',
          outcome: 'queued',
        },
        {
          timestampMs: 3000,
          sourcePackage: 'com.google.android.apps.messaging',
          textSnippet: 'Your cashback offer is waiting',
          outcome: 'ignored_unparsed',
        },
        {
          timestampMs: 1000,
          sourcePackage: 'com.google.android.apps.nbu.paisa.user',
          textSnippet: 'Paid ₹250.00 to Swiggy',
          outcome: 'duplicate',
        },
      ]
    );

    expect(merged).toHaveLength(4);
    expect(merged[0]).toMatchObject({
      timestampMs: 4000,
      sourcePackage: 'HDFCBK',
      nativeDecision: null,
      jsOutcome: 'queued',
    });
    expect(merged[1]).toMatchObject({
      timestampMs: 3000,
      sourcePackage: 'com.google.android.apps.messaging',
      nativeDecision: 'staged',
      jsOutcome: 'ignored_unparsed',
    });
    expect(merged[2]).toMatchObject({
      timestampMs: 2000,
      sourcePackage: 'com.oneplus.mms',
      nativeDecision: 'ignored_package_not_allowed',
      jsOutcome: null,
    });
    expect(merged[3]).toMatchObject({
      timestampMs: 1000,
      sourcePackage: 'com.google.android.apps.nbu.paisa.user',
      nativeDecision: 'staged',
      jsOutcome: 'duplicate',
    });
  });
});

describe('SettingsService auto-capture configuration persistence', () => {
  it('defaults to disabled (opt-in) with full UPI + SMS allowlist and persists normalized updates', async () => {
    const f = createSqliteFixture();
    try {
      expect(await f.settingsService.getAutoCaptureEnabled()).toBe(false);
      expect(await f.settingsService.getAllowedCapturePackages()).toEqual([
        ...DEFAULT_ALLOWED_CAPTURE_PACKAGES,
      ]);

      await f.settingsService.setAutoCaptureEnabled(true);
      expect(await f.settingsService.getAutoCaptureEnabled()).toBe(true);

      await f.settingsService.setAutoCaptureEnabled(false);
      expect(await f.settingsService.getAutoCaptureEnabled()).toBe(false);

      await f.settingsService.setAllowedCapturePackages([
        '  com.phonepe.app ',
        'com.dreamplug.androidapp',
        'com.phonepe.app',
        '',
      ]);
      expect(await f.settingsService.getAllowedCapturePackages()).toEqual([
        'com.phonepe.app',
        'com.dreamplug.androidapp',
      ]);
      expect(normalizePackageList([' a ', 'a', 'b '])).toEqual(['a', 'b']);
    } finally {
      f.sqlite.close();
    }
  });
});

describe('withStashNotificationListener config plugin', () => {
  it('idempotently attaches permission and NotificationListenerService to AndroidManifest', () => {
    let withPlugin: (cfg: any) => any;
    jest.isolateModules(() => {
      jest.doMock('expo/config-plugins', () => ({
        withAndroidManifest: (cfg: any, fn: (c: any) => any) => fn(cfg),
      }));
      withPlugin = require('../../../plugins/withStashNotificationListener');
    });

    const mockConfig: any = {
      name: 'Stash',
      slug: 'Stash',
      modResults: {
        manifest: {
          $: {},
          application: [
            {
              $: {},
              activity: [
                {
                  $: { 'android:name': '.MainActivity' },
                  'intent-filter': [
                    {
                      action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    };

    // Run twice to verify zero duplicate entries
    const once = withPlugin!(mockConfig);
    const twice = withPlugin!(once);

    const permissions = twice.modResults.manifest['uses-permission'];
    const services = twice.modResults.manifest.application[0].service;
    const activityFilters = twice.modResults.manifest.application[0].activity[0]['intent-filter'];

    expect(permissions).toHaveLength(1);
    expect(permissions[0].$['android:name']).toBe(
      'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
    );
    expect(services).toHaveLength(1);
    expect(services[0].$['android:name']).toBe(
      'expo.modules.stashnotification.StashNotificationListenerService'
    );
    expect(services[0]['intent-filter'][0].action[0].$['android:name']).toBe(
      'android.service.notification.NotificationListenerService'
    );

    expect(activityFilters).toHaveLength(2);
    const sendFilter = activityFilters.find(
      (f: any) => f.action?.[0]?.$?.['android:name'] === 'android.intent.action.SEND'
    );
    expect(sendFilter).toBeDefined();
    expect(sendFilter.category[0].$['android:name']).toBe('android.intent.category.DEFAULT');
    expect(sendFilter.data.map((d: any) => d.$['android:mimeType'])).toEqual([
      'text/plain',
      'image/*',
    ]);
  });

  it('strips BIND_NOTIFICATION_LISTENER_SERVICE and listener service when STASH_DISABLE_NOTIFICATION_LISTENER=1 while preserving Share-Sheet', () => {
    const prevFlag = process.env.STASH_DISABLE_NOTIFICATION_LISTENER;
    process.env.STASH_DISABLE_NOTIFICATION_LISTENER = '1';

    try {
      let withPlugin: (cfg: any) => any;
      jest.isolateModules(() => {
        jest.doMock('expo/config-plugins', () => ({
          withAndroidManifest: (cfg: any, fn: (c: any) => any) => fn(cfg),
        }));
        withPlugin = require('../../../plugins/withStashNotificationListener');
      });

      const mockConfig: any = {
        name: 'Stash',
        slug: 'Stash',
        modResults: {
          manifest: {
            $: {},
            application: [
              {
                $: {},
                activity: [
                  {
                    $: { 'android:name': '.MainActivity' },
                    'intent-filter': [],
                  },
                ],
              },
            ],
          },
        },
      };

      const result = withPlugin!(mockConfig);
      expect(result.modResults.manifest.$['xmlns:tools']).toBe('http://schemas.android.com/tools');

      const permissions = result.modResults.manifest['uses-permission'];
      expect(permissions).toHaveLength(1);
      expect(permissions[0].$).toEqual({
        'android:name': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        'tools:node': 'remove',
      });

      const services = result.modResults.manifest.application[0].service;
      expect(services).toHaveLength(1);
      expect(services[0].$).toEqual({
        'android:name': 'expo.modules.stashnotification.StashNotificationListenerService',
        'tools:node': 'remove',
      });

      const activityFilters = result.modResults.manifest.application[0].activity[0]['intent-filter'];
      expect(activityFilters).toHaveLength(1);
      expect(activityFilters[0].action[0].$['android:name']).toBe('android.intent.action.SEND');
    } finally {
      if (prevFlag === undefined) {
        delete process.env.STASH_DISABLE_NOTIFICATION_LISTENER;
      } else {
        process.env.STASH_DISABLE_NOTIFICATION_LISTENER = prevFlag;
      }
    }
  });
});

describe('SHOW_DEV_TOOLS build-time feature flag', () => {
  it('enables dev tools strictly when EXPO_PUBLIC_SHOW_DEV_TOOLS === "true"', () => {
    const prev = process.env.EXPO_PUBLIC_SHOW_DEV_TOOLS;
    try {
      delete process.env.EXPO_PUBLIC_SHOW_DEV_TOOLS;
      jest.isolateModules(() => {
        const { SHOW_DEV_TOOLS } = require('@/constants/featureFlags');
        expect(SHOW_DEV_TOOLS).toBe(false);
      });

      process.env.EXPO_PUBLIC_SHOW_DEV_TOOLS = 'false';
      jest.isolateModules(() => {
        const { SHOW_DEV_TOOLS } = require('@/constants/featureFlags');
        expect(SHOW_DEV_TOOLS).toBe(false);
      });

      process.env.EXPO_PUBLIC_SHOW_DEV_TOOLS = 'true';
      jest.isolateModules(() => {
        const { SHOW_DEV_TOOLS } = require('@/constants/featureFlags');
        expect(SHOW_DEV_TOOLS).toBe(true);
      });
    } finally {
      if (prev === undefined) {
        delete process.env.EXPO_PUBLIC_SHOW_DEV_TOOLS;
      } else {
        process.env.EXPO_PUBLIC_SHOW_DEV_TOOLS = prev;
      }
    }
  });
});

describe('ENABLE_AUTO_CAPTURE Lite vs. Full build-time flag', () => {
  it('defaults to true and disables auto-capture strictly when EXPO_PUBLIC_ENABLE_AUTO_CAPTURE === "false"', () => {
    const prevAutoCapture = process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
    const prevFullUrl = process.env.EXPO_PUBLIC_FULL_VERSION_URL;
    try {
      delete process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
      delete process.env.EXPO_PUBLIC_FULL_VERSION_URL;
      jest.isolateModules(() => {
        const {
          ENABLE_AUTO_CAPTURE,
          FULL_VERSION_URL,
          DEFAULT_FULL_VERSION_URL,
        } = require('@/constants/featureFlags');
        expect(ENABLE_AUTO_CAPTURE).toBe(true);
        expect(FULL_VERSION_URL).toBe(DEFAULT_FULL_VERSION_URL);
      });

      process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = 'true';
      process.env.EXPO_PUBLIC_FULL_VERSION_URL = 'https://stash.example.com/custom-full';
      jest.isolateModules(() => {
        const { ENABLE_AUTO_CAPTURE, FULL_VERSION_URL } = require('@/constants/featureFlags');
        expect(ENABLE_AUTO_CAPTURE).toBe(true);
        expect(FULL_VERSION_URL).toBe('https://stash.example.com/custom-full');
      });

      process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = 'false';
      jest.isolateModules(() => {
        const { ENABLE_AUTO_CAPTURE } = require('@/constants/featureFlags');
        expect(ENABLE_AUTO_CAPTURE).toBe(false);
      });
    } finally {
      if (prevAutoCapture === undefined) {
        delete process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
      } else {
        process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = prevAutoCapture;
      }
      if (prevFullUrl === undefined) {
        delete process.env.EXPO_PUBLIC_FULL_VERSION_URL;
      } else {
        process.env.EXPO_PUBLIC_FULL_VERSION_URL = prevFullUrl;
      }
    }
  });

  it('excludes notification listener service and permission from manifest when EXPO_PUBLIC_ENABLE_AUTO_CAPTURE === "false"', () => {
    const prevAutoCapture = process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
    const prevLegacy = process.env.STASH_DISABLE_NOTIFICATION_LISTENER;
    delete process.env.STASH_DISABLE_NOTIFICATION_LISTENER;

    const buildManifestConfig = () => ({
      name: 'Stash',
      slug: 'Stash',
      modResults: {
        manifest: {
          $: {},
          application: [
            {
              $: {},
              activity: [
                {
                  $: { 'android:name': '.MainActivity' },
                  'intent-filter': [],
                },
              ],
            },
          ],
        },
      },
    });

    try {
      process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = 'false';
      let litePlugin: (cfg: any) => any;
      jest.isolateModules(() => {
        jest.doMock('expo/config-plugins', () => ({
          withAndroidManifest: (cfg: any, fn: (c: any) => any) => fn(cfg),
        }));
        litePlugin = require('../../../plugins/withStashNotificationListener');
      });

      const liteResult = litePlugin!(buildManifestConfig());
      expect(liteResult.modResults.manifest['uses-permission'][0].$).toEqual({
        'android:name': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        'tools:node': 'remove',
      });
      expect(liteResult.modResults.manifest.application[0].service[0].$).toEqual({
        'android:name': 'expo.modules.stashnotification.StashNotificationListenerService',
        'tools:node': 'remove',
      });

      process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = 'true';
      let fullPlugin: (cfg: any) => any;
      jest.isolateModules(() => {
        jest.doMock('expo/config-plugins', () => ({
          withAndroidManifest: (cfg: any, fn: (c: any) => any) => fn(cfg),
        }));
        fullPlugin = require('../../../plugins/withStashNotificationListener');
      });

      const fullResult = fullPlugin!(buildManifestConfig());
      expect(fullResult.modResults.manifest['uses-permission'][0].$).toEqual({
        'android:name': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
      });
      expect(fullResult.modResults.manifest.application[0].service[0].$['tools:node']).toBeUndefined();
      expect(fullResult.modResults.manifest.application[0].service[0].$['android:name']).toBe(
        'expo.modules.stashnotification.StashNotificationListenerService'
      );
    } finally {
      if (prevAutoCapture === undefined) {
        delete process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
      } else {
        process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = prevAutoCapture;
      }
      if (prevLegacy === undefined) {
        delete process.env.STASH_DISABLE_NOTIFICATION_LISTENER;
      } else {
        process.env.STASH_DISABLE_NOTIFICATION_LISTENER = prevLegacy;
      }
    }
  });

  it('switches Android package ID only for Lite builds in app.config.js', () => {
    const prevAutoCapture = process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
    const baseConfig = {
      name: 'Stash',
      slug: 'Stash',
      android: {
        package: 'com.ishaanslash10.stash',
      },
    };
    const appConfig = require('../../../app.config.js');

    try {
      delete process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
      expect(appConfig({ config: baseConfig })).toEqual(baseConfig);

      process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = 'true';
      expect(appConfig({ config: baseConfig })).toEqual(baseConfig);

      process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = 'false';
      const liteConfig = appConfig({ config: baseConfig });
      expect(liteConfig.name).toBe('Stash Lite');
      expect(liteConfig.android.package).toBe('com.ishaanslash10.stash.lite');
    } finally {
      if (prevAutoCapture === undefined) {
        delete process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
      } else {
        process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = prevAutoCapture;
      }
    }
  });

  it('never invokes the native notification listener module when ENABLE_AUTO_CAPTURE is false', async () => {
    const prevAutoCapture = process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
    const prevPlatform = mockState.platformOS;
    const prevModule = mockState.nativeModule;

    const nativeSpy = {
      isPermissionGranted: jest.fn(async () => true),
      openNotificationListenerSettings: jest.fn(async () => true),
      syncCaptureConfig: jest.fn(async () => undefined),
      setDiagnosticsEnabled: jest.fn(async () => undefined),
      peekStagedNotifications: jest.fn(async () => [{ eventId: '1', sourcePackage: 'HDFCBK', text: 'Rs 100 debited' }]),
      acknowledgeStagedNotifications: jest.fn(async () => 1),
      getCaptureDiagnostics: jest.fn(async () => ({ serviceConnected: true, recentNotifications: [] })),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
      consumePendingShareIntent: jest.fn(async () => ({ intentId: 's1', text: 'Rs 100 debited' })),
      clearPendingShareIntent: jest.fn(async () => undefined),
    };

    try {
      process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = 'false';
      mockState.platformOS = 'android';
      mockState.nativeModule = nativeSpy;

      let liteBridge: typeof import('../nativeNotificationBridge');
      jest.isolateModules(() => {
        liteBridge = require('../nativeNotificationBridge');
      });

      expect(liteBridge!.isNativeCaptureAvailable()).toBe(false);
      await expect(liteBridge!.isNotificationListenerPermissionGranted()).resolves.toBe(false);
      await expect(liteBridge!.openNotificationListenerSettings()).resolves.toBe(false);
      await expect(liteBridge!.syncNativeCaptureConfig(true, ['HDFCBK'])).resolves.toBeUndefined();
      await expect(liteBridge!.setNativeDiagnosticsEnabled(true)).resolves.toBeUndefined();
      await expect(liteBridge!.peekStagedNotifications()).resolves.toEqual([]);
      await expect(liteBridge!.acknowledgeStagedNotifications(['1'])).resolves.toBe(0);
      await expect(liteBridge!.getCaptureDiagnostics()).resolves.toEqual({
        serviceConnected: false,
        recentNotifications: [],
      });
      await expect(liteBridge!.consumePendingShareIntent()).resolves.toBeNull();
      await expect(liteBridge!.clearPendingShareIntent('s1')).resolves.toBeUndefined();
      const unsubNotif = liteBridge!.subscribeToCapturedNotifications(() => {});
      const unsubShare = liteBridge!.subscribeToShareIntents(() => {});
      unsubNotif();
      unsubShare();

      expect(nativeSpy.isPermissionGranted).not.toHaveBeenCalled();
      expect(nativeSpy.openNotificationListenerSettings).not.toHaveBeenCalled();
      expect(nativeSpy.syncCaptureConfig).not.toHaveBeenCalled();
      expect(nativeSpy.setDiagnosticsEnabled).not.toHaveBeenCalled();
      expect(nativeSpy.peekStagedNotifications).not.toHaveBeenCalled();
      expect(nativeSpy.acknowledgeStagedNotifications).not.toHaveBeenCalled();
      expect(nativeSpy.getCaptureDiagnostics).not.toHaveBeenCalled();
      expect(nativeSpy.addListener).not.toHaveBeenCalled();
      expect(nativeSpy.consumePendingShareIntent).not.toHaveBeenCalled();
      expect(nativeSpy.clearPendingShareIntent).not.toHaveBeenCalled();
    } finally {
      mockState.platformOS = prevPlatform;
      mockState.nativeModule = prevModule;
      if (prevAutoCapture === undefined) {
        delete process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE;
      } else {
        process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE = prevAutoCapture;
      }
    }
  });
});
