import { SettingsRepository } from '@/data/repositories/settingsRepository';
import { SQLiteDatabase } from 'expo-sqlite';
import { resetDatabaseToDemo, clearAllUserData } from '@/data/database';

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

  async resetToDemoData(): Promise<void> {
    await resetDatabaseToDemo(this.db);
  }

  async clearAllData(): Promise<void> {
    await clearAllUserData(this.db);
  }
}
