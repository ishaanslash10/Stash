import { Platform } from 'react-native';
import {
  EventEmitter,
  EventSubscription,
  requireOptionalNativeModule,
} from 'expo';
import { NotificationIngestResult } from '@/application/pendingTransactionService';
import { ENABLE_AUTO_CAPTURE } from '@/constants/featureFlags';
import { NotificationCapturePayload } from '@/domain/models';

export interface StagedNativeNotification {
  eventId: string;
  sourcePackage: string;
  title?: string | null;
  text: string;
  timestampMs?: number;
}

export type NativeCaptureDecision =
  | 'staged'
  | 'ignored_disabled'
  | 'ignored_package_not_allowed'
  | 'ignored_ongoing_or_group';

export interface NativeCaptureDiagnosticEntry {
  timestampMs: number;
  sourcePackage: string;
  title?: string | null;
  textSnippet: string;
  decision: NativeCaptureDecision;
}

export interface NativeCaptureDiagnostics {
  serviceConnected: boolean;
  recentNotifications: NativeCaptureDiagnosticEntry[];
}

export type JsIngestDiagnosticOutcome = 'queued' | 'duplicate' | 'ignored_unparsed';

export interface JsIngestDiagnosticEntry {
  timestampMs: number;
  sourcePackage: string;
  textSnippet: string;
  outcome: JsIngestDiagnosticOutcome;
}

export interface MergedCaptureDiagnosticRow {
  id: string;
  timestampMs: number;
  sourcePackage: string;
  title?: string | null;
  textSnippet: string;
  nativeDecision: NativeCaptureDecision | null;
  jsOutcome: JsIngestDiagnosticOutcome | null;
}

export interface ShareIntentPayload {
  intentId: string;
  text?: string | null;
  subject?: string | null;
  mimeType?: string | null;
  imageUri?: string | null;
  sourceLabel?: string | null;
}

type StashNotificationEvents = {
  onNotificationCaptured: (payload: StagedNativeNotification) => void;
  onShareIntentReceived: (payload: ShareIntentPayload) => void;
};

type StashNotificationNativeModule = EventEmitter<StashNotificationEvents> & {
  isPermissionGranted(): Promise<boolean>;
  openNotificationListenerSettings(): Promise<boolean>;
  syncCaptureConfig(enabled: boolean, allowedPackages: string[]): Promise<void>;
  setDiagnosticsEnabled?(enabled: boolean): Promise<void>;
  peekStagedNotifications(): Promise<StagedNativeNotification[]>;
  acknowledgeStagedNotifications(eventIds: string[]): Promise<number>;
  getCaptureDiagnostics(): Promise<NativeCaptureDiagnostics>;
  consumePendingShareIntent(): Promise<ShareIntentPayload | null>;
  clearPendingShareIntent(intentId: string): Promise<void>;
};

const MODULE_NAME = 'StashNotificationListener';

function getNativeModule(): StashNotificationNativeModule | null {
  if (!ENABLE_AUTO_CAPTURE || Platform.OS !== 'android') {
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

export async function setNativeDiagnosticsEnabled(enabled: boolean): Promise<void> {
  const nativeModule = getNativeModule();
  if (!nativeModule || typeof nativeModule.setDiagnosticsEnabled !== 'function') return;
  try {
    await nativeModule.setDiagnosticsEnabled(enabled);
  } catch {
    // Ignore errors when native build predates setDiagnosticsEnabled
  }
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

const MAX_DIAGNOSTIC_SNIPPET_LENGTH = 120;

const VALID_NATIVE_DECISIONS = new Set<NativeCaptureDecision>([
  'staged',
  'ignored_disabled',
  'ignored_package_not_allowed',
  'ignored_ongoing_or_group',
]);

/** Normalizes and truncates notification copy identically to Kotlin's diagnostic snippet builder. */
export function formatDiagnosticTextSnippet(text: string, fallbackTitle?: string): string {
  const raw = text.trim() || fallbackTitle?.trim() || '';
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (normalized.length <= MAX_DIAGNOSTIC_SNIPPET_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_DIAGNOSTIC_SNIPPET_LENGTH - 3)}...`;
}

function normalizeNativeDecision(raw: unknown): NativeCaptureDecision {
  if (typeof raw === 'string' && VALID_NATIVE_DECISIONS.has(raw as NativeCaptureDecision)) {
    return raw as NativeCaptureDecision;
  }
  return 'ignored_disabled';
}

export async function getCaptureDiagnostics(): Promise<NativeCaptureDiagnostics> {
  const nativeModule = getNativeModule();
  if (!nativeModule || typeof nativeModule.getCaptureDiagnostics !== 'function') {
    return { serviceConnected: false, recentNotifications: [] };
  }
  try {
    const raw = await nativeModule.getCaptureDiagnostics();
    const recentNotifications: NativeCaptureDiagnosticEntry[] = Array.isArray(raw?.recentNotifications)
      ? raw.recentNotifications.slice(0, 5).map((entry) => ({
          timestampMs:
            typeof entry?.timestampMs === 'number' && Number.isFinite(entry.timestampMs)
              ? entry.timestampMs
              : Date.now(),
          sourcePackage: typeof entry?.sourcePackage === 'string' ? entry.sourcePackage : '',
          title: typeof entry?.title === 'string' && entry.title.trim() ? entry.title : null,
          textSnippet: typeof entry?.textSnippet === 'string' ? entry.textSnippet : '',
          decision: normalizeNativeDecision(entry?.decision),
        }))
      : [];
    return {
      serviceConnected: Boolean(raw?.serviceConnected),
      recentNotifications,
    };
  } catch {
    return { serviceConnected: false, recentNotifications: [] };
  }
}

/**
 * Correlates the last 5 native Kotlin notification decisions with JS parser outcomes
 * so staged alerts rejected by Layer A or unallowlisted packages are surfaced cleanly.
 */
export function mergeCaptureDiagnostics(
  nativeNotifications: readonly NativeCaptureDiagnosticEntry[],
  jsOutcomes: readonly JsIngestDiagnosticEntry[]
): MergedCaptureDiagnosticRow[] {
  const usedJsIndices = new Set<number>();
  const rows: MergedCaptureDiagnosticRow[] = [];

  nativeNotifications.forEach((entry, index) => {
    let matchedJs: JsIngestDiagnosticEntry | null = null;
    if (entry.decision === 'staged') {
      let matchIdx = jsOutcomes.findIndex(
        (js, idx) =>
          !usedJsIndices.has(idx) &&
          js.sourcePackage === entry.sourcePackage &&
          js.timestampMs === entry.timestampMs
      );
      if (matchIdx < 0) {
        matchIdx = jsOutcomes.findIndex(
          (js, idx) =>
            !usedJsIndices.has(idx) &&
            js.sourcePackage === entry.sourcePackage &&
            js.textSnippet === entry.textSnippet
        );
      }
      if (matchIdx >= 0) {
        usedJsIndices.add(matchIdx);
        matchedJs = jsOutcomes[matchIdx];
      }
    }

    rows.push({
      id: `native-${index}-${entry.timestampMs}-${entry.sourcePackage}`,
      timestampMs: entry.timestampMs,
      sourcePackage: entry.sourcePackage,
      title: entry.title ?? null,
      textSnippet: entry.textSnippet,
      nativeDecision: entry.decision,
      jsOutcome: matchedJs?.outcome ?? null,
    });
  });

  jsOutcomes.forEach((js, index) => {
    if (usedJsIndices.has(index)) return;
    rows.push({
      id: `js-${index}-${js.timestampMs}-${js.sourcePackage}`,
      timestampMs: js.timestampMs,
      sourcePackage: js.sourcePackage,
      title: null,
      textSnippet: js.textSnippet,
      nativeDecision: null,
      jsOutcome: js.outcome,
    });
  });

  return rows.sort((a, b) => b.timestampMs - a.timestampMs);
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

export async function consumePendingShareIntent(): Promise<ShareIntentPayload | null> {
  const nativeModule = getNativeModule();
  if (!nativeModule || typeof nativeModule.consumePendingShareIntent !== 'function') {
    return null;
  }
  try {
    const raw = await nativeModule.consumePendingShareIntent();
    if (!raw || typeof raw !== 'object') return null;
    const intentId = typeof raw.intentId === 'string' && raw.intentId ? raw.intentId : '';
    const text = typeof raw.text === 'string' && raw.text.trim() ? raw.text.trim() : null;
    const subject = typeof raw.subject === 'string' && raw.subject.trim() ? raw.subject.trim() : null;
    const mimeType = typeof raw.mimeType === 'string' && raw.mimeType.trim() ? raw.mimeType.trim() : null;
    const imageUri = typeof raw.imageUri === 'string' && raw.imageUri.trim() ? raw.imageUri.trim() : null;
    const sourceLabel =
      typeof raw.sourceLabel === 'string' && raw.sourceLabel.trim() ? raw.sourceLabel.trim() : null;
    if (!text && !subject && !imageUri) {
      return null;
    }
    return {
      intentId: intentId || `share-${Date.now()}`,
      text,
      subject,
      mimeType,
      imageUri,
      sourceLabel,
    };
  } catch {
    return null;
  }
}

export async function clearPendingShareIntent(intentId: string): Promise<void> {
  const nativeModule = getNativeModule();
  if (!nativeModule || !intentId || typeof nativeModule.clearPendingShareIntent !== 'function') {
    return;
  }
  try {
    await nativeModule.clearPendingShareIntent(intentId);
  } catch {
    // Ignore cleanup errors
  }
}

export function subscribeToShareIntents(
  listener: (payload: ShareIntentPayload) => void
): () => void {
  const nativeModule = getNativeModule();
  if (!nativeModule || typeof nativeModule.addListener !== 'function') {
    return () => {};
  }
  const subscription: EventSubscription = nativeModule.addListener(
    'onShareIntentReceived',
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
