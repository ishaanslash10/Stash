import { SettingsRepository } from '@/data/repositories/settingsRepository';
import { SQLiteDatabase } from 'expo-sqlite';
import { resetDatabaseToDemo, clearAllUserData } from '@/data/database';
import {
  DEFAULT_ALLOWED_CAPTURE_PACKAGES,
  normalizePackageList,
} from '@/constants/notificationSources';

const KEY_AUTO_CAPTURE_ENABLED = 'auto_capture_enabled';
const KEY_ALLOWED_CAPTURE_PACKAGES = 'auto_capture_allowed_packages';

export class SettingsService {
  constructor(
    private settingsRepo: SettingsRepository,
    private db: SQLiteDatabase
  ) {}

  async getCurrency(): Promise<string> {
    const val = await this.settingsRepo.get('currency');
    return val || 'INR';
  }

  async setCurrency(currency: string): Promise<void> {
    await this.settingsRepo.set('currency', currency);
  }

  async getLanguage(): Promise<string> { return (await this.settingsRepo.get('language')) || 'English'; }
  async setLanguage(language: string): Promise<void> { await this.settingsRepo.set('language', language); }

  async getAutoCaptureEnabled(): Promise<boolean> {
    const val = await this.settingsRepo.get(KEY_AUTO_CAPTURE_ENABLED);
    return val === null ? true : val === '1';
  }

  async setAutoCaptureEnabled(enabled: boolean): Promise<void> {
    await this.settingsRepo.set(KEY_AUTO_CAPTURE_ENABLED, enabled ? '1' : '0');
  }

  async getAllowedCapturePackages(): Promise<string[]> {
    const raw = await this.settingsRepo.get(KEY_ALLOWED_CAPTURE_PACKAGES);
    if (raw === null) {
      return [...DEFAULT_ALLOWED_CAPTURE_PACKAGES];
    }
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return normalizePackageList(parsed.filter((item): item is string => typeof item === 'string'));
      }
    } catch {
      // Fallback to defaults if stored value is malformed
    }
    return [...DEFAULT_ALLOWED_CAPTURE_PACKAGES];
  }

  async setAllowedCapturePackages(packages: string[]): Promise<void> {
    await this.settingsRepo.set(
      KEY_ALLOWED_CAPTURE_PACKAGES,
      JSON.stringify(normalizePackageList(packages))
    );
  }

  async resetToDemoData(): Promise<void> {
    await resetDatabaseToDemo(this.db);
  }

  async clearAllData(): Promise<void> {
    await clearAllUserData(this.db);
  }
}
