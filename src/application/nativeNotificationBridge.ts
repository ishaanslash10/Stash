import { Platform } from 'react-native';
import {
  EventEmitter,
  EventSubscription,
  requireOptionalNativeModule,
} from 'expo';
import { NotificationIngestResult } from '@/application/pendingTransactionService';
import { NotificationCapturePayload } from '@/domain/models';

export interface StagedNativeNotification {
  eventId: string;
  sourcePackage: string;
  title?: string | null;
  text: string;
  timestampMs?: number;
}

type StashNotificationEvents = {
  onNotificationCaptured: (payload: StagedNativeNotification) => void;
};

type StashNotificationNativeModule = EventEmitter<StashNotificationEvents> & {
  isPermissionGranted(): Promise<boolean>;
  openNotificationListenerSettings(): Promise<boolean>;
  syncCaptureConfig(enabled: boolean, allowedPackages: string[]): Promise<void>;
  peekStagedNotifications(): Promise<StagedNativeNotification[]>;
  acknowledgeStagedNotifications(eventIds: string[]): Promise<number>;
};

const MODULE_NAME = 'StashNotificationListener';

function getNativeModule(): StashNotificationNativeModule | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  return requireOptionalNativeModule<StashNotificationNativeModule>(MODULE_NAME);
}

/** True only inside a native Android build that includes the StashNotificationListener module (false in Expo Go, iOS, Web). */
export function isNativeCaptureAvailable(): boolean {
  return getNativeModule() !== null;
}

export async function isNotificationListenerPermissionGranted(): Promise<boolean> {
  const nativeModule = getNativeModule();
  if (!nativeModule) return false;
  try {
    return await nativeModule.isPermissionGranted();
  } catch {
    return false;
  }
}

export async function openNotificationListenerSettings(): Promise<boolean> {
  const nativeModule = getNativeModule();
  if (!nativeModule) return false;
  try {
    return await nativeModule.openNotificationListenerSettings();
  } catch {
    return false;
  }
}

export async function syncNativeCaptureConfig(
  enabled: boolean,
  allowedPackages: string[]
): Promise<void> {
  const nativeModule = getNativeModule();
  if (!nativeModule) return;
  await nativeModule.syncCaptureConfig(enabled, allowedPackages);
}

export async function peekStagedNotifications(): Promise<StagedNativeNotification[]> {
  const nativeModule = getNativeModule();
  if (!nativeModule) return [];
  const items = await nativeModule.peekStagedNotifications();
  return Array.isArray(items) ? items : [];
}

export async function acknowledgeStagedNotifications(eventIds: string[]): Promise<number> {
  const nativeModule = getNativeModule();
  if (!nativeModule || eventIds.length === 0) return 0;
  return nativeModule.acknowledgeStagedNotifications(eventIds);
}

/**
 * Subscribes to live foreground notifications emitted by StashNotificationModule.
 * Returns an unsubscribe cleanup function; no-ops cleanly in Expo Go / Web / iOS.
 */
export function subscribeToCapturedNotifications(
  listener: (payload: StagedNativeNotification) => void
): () => void {
  const nativeModule = getNativeModule();
  if (!nativeModule || typeof nativeModule.addListener !== 'function') {
    return () => {};
  }
  const subscription: EventSubscription = nativeModule.addListener(
    'onNotificationCaptured',
    listener
  );
  return () => {
    subscription.remove();
  };
}

export interface FlushStagedSummary {
  processed: number;
  queued: number;
  duplicates: number;
  ignored: number;
}

/**
 * Two-phase non-destructive flush:
 * Peeks staged SharedPreferences alerts, persists them into SQLite first,
 * and acknowledges only the successfully ingested `eventId`s.
 */
export async function flushStagedNotifications(options: {
  peek?: () => Promise<StagedNativeNotification[]>;
  acknowledge?: (eventIds: string[]) => Promise<number | void>;
  ingest: (payload: NotificationCapturePayload) => Promise<NotificationIngestResult>;
}): Promise<FlushStagedSummary> {
  const peekFn = options.peek ?? peekStagedNotifications;
  const ackFn = options.acknowledge ?? acknowledgeStagedNotifications;

  const staged = await peekFn();
  if (staged.length === 0) {
    return { processed: 0, queued: 0, duplicates: 0, ignored: 0 };
  }

  const ackIds: string[] = [];
  let queued = 0;
  let duplicates = 0;
  let ignored = 0;

  try {
    for (const entry of staged) {
      const trimmedText = typeof entry.text === 'string' ? entry.text.trim() : '';
      if (!trimmedText) {
        if (entry.eventId) ackIds.push(entry.eventId);
        ignored++;
        continue;
      }

      const result = await options.ingest({
        sourcePackage: entry.sourcePackage || 'unknown',
        title: entry.title ?? undefined,
        text: trimmedText,
        timestampMs: entry.timestampMs,
      });

      if (result.outcome === 'queued') queued++;
      else if (result.outcome === 'duplicate') duplicates++;
      else ignored++;

      if (entry.eventId) {
        ackIds.push(entry.eventId);
      }
    }
  } finally {
    if (ackIds.length > 0) {
      await ackFn(ackIds);
    }
  }

  return {
    processed: ackIds.length,
    queued,
    duplicates,
    ignored,
  };
}
