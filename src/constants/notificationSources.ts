export interface CaptureSourcePreset {
  id: string;
  label: string;
  packageName: string;
  kind: 'upi' | 'sms';
}

export const CAPTURE_SOURCE_PRESETS: readonly CaptureSourcePreset[] = [
  { id: 'gpay', label: 'Google Pay', packageName: 'com.google.android.apps.nbu.paisa.user', kind: 'upi' },
  { id: 'phonepe', label: 'PhonePe', packageName: 'com.phonepe.app', kind: 'upi' },
  { id: 'paytm', label: 'Paytm', packageName: 'net.one97.paytm', kind: 'upi' },
  { id: 'bhim', label: 'BHIM', packageName: 'in.org.npci.upiapp', kind: 'upi' },
  { id: 'amazonpay', label: 'Amazon Pay', packageName: 'in.amazon.mShop.android.shopping', kind: 'upi' },
  { id: 'gmessages', label: 'Google Messages', packageName: 'com.google.android.apps.messaging', kind: 'sms' },
  { id: 'aosp-sms', label: 'Android SMS', packageName: 'com.android.mms', kind: 'sms' },
  { id: 'samsung-sms', label: 'Samsung SMS', packageName: 'com.samsung.android.messaging', kind: 'sms' },
] as const;

export const DEFAULT_ALLOWED_CAPTURE_PACKAGES: readonly string[] = CAPTURE_SOURCE_PRESETS.map(
  (preset) => preset.packageName
);

/** Normalizes, trims, and deduplicates Android package identifiers. */
export function normalizePackageList(packages: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of packages) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}
