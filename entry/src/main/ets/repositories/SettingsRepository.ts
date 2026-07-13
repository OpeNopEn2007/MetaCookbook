import { AppSettings, DEFAULT_SETTINGS, ThemeMode } from '../models/AppSettings';
import StorageHelper from '../utils/StorageHelper';

const STORAGE_KEY = 'app_settings';

class SettingsRepository {
  private static instance: SettingsRepository;
  private cache: AppSettings | null = null;

  private cloneSettings(settings: AppSettings): AppSettings {
    return {
      themeMode: settings.themeMode,
      ocrProvider: settings.ocrProvider,
    };
  }

  static getInstance(): SettingsRepository {
    if (!SettingsRepository.instance) {
      SettingsRepository.instance = new SettingsRepository();
    }
    return SettingsRepository.instance;
  }

  async getSettings(): Promise<AppSettings> {
    if (this.cache !== null) {
      return this.cloneSettings(this.cache);
    }
    const storage = StorageHelper.getInstance();
    const stored = await storage.getObject<AppSettings | null>(STORAGE_KEY, null);
    if (stored !== null) {
      this.cache = this.cloneSettings(stored);
      return this.cloneSettings(this.cache);
    }
    this.cache = this.cloneSettings(DEFAULT_SETTINGS);
    return this.cloneSettings(this.cache);
  }

  async updateTheme(mode: ThemeMode): Promise<void> {
    const settings = await this.getSettings();
    settings.themeMode = mode;
    this.cache = settings;
    const storage = StorageHelper.getInstance();
    await storage.setObject(STORAGE_KEY, settings);
  }

  async getTheme(): Promise<ThemeMode> {
    const settings = await this.getSettings();
    return settings.themeMode;
  }

  clearCache(): void {
    this.cache = null;
  }
}

export default SettingsRepository;
