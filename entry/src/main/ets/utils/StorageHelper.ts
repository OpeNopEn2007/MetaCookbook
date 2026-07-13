import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';

const STORE_NAME = 'metacookbook_preferences';

class StorageHelper {
  private static instance: StorageHelper;
  private prefs: preferences.Preferences | null = null;

  static getInstance(): StorageHelper {
    if (!StorageHelper.instance) {
      StorageHelper.instance = new StorageHelper();
    }
    return StorageHelper.instance;
  }

  async init(context: common.Context): Promise<void> {
    this.prefs = await preferences.getPreferences(context, STORE_NAME);
  }

  private ensureInitialized(): preferences.Preferences {
    if (!this.prefs) {
      throw new Error('StorageHelper not initialized. Call init(context) first.');
    }
    return this.prefs;
  }

  async getString(key: string, defaultValue: string): Promise<string> {
    const prefs = this.ensureInitialized();
    const val = await prefs.get(key, defaultValue);
    return val as string;
  }

  async setString(key: string, value: string): Promise<void> {
    const prefs = this.ensureInitialized();
    await prefs.put(key, value);
    await prefs.flush();
  }

  async getNumber(key: string, defaultValue: number): Promise<number> {
    const prefs = this.ensureInitialized();
    const val = await prefs.get(key, defaultValue);
    return val as number;
  }

  async setNumber(key: string, value: number): Promise<void> {
    const prefs = this.ensureInitialized();
    await prefs.put(key, value);
    await prefs.flush();
  }

  async getObject<T>(key: string, defaultValue: T): Promise<T> {
    const val = await this.getString(key, '');
    if (!val) {
      return defaultValue;
    }
    try {
      const parsed = JSON.parse(val) as T;
      return parsed;
    } catch {
      return defaultValue;
    }
  }

  async setObject<T>(key: string, value: T): Promise<void> {
    await this.setString(key, JSON.stringify(value));
  }

  async hasKey(key: string): Promise<boolean> {
    const prefs = this.ensureInitialized();
    return await prefs.has(key);
  }

  async removeKey(key: string): Promise<void> {
    const prefs = this.ensureInitialized();
    await prefs.delete(key);
    await prefs.flush();
  }
}

export default StorageHelper;
