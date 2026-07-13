import { OcrSettings, DEFAULT_OCR_SETTINGS } from '../models/OcrSettings';
import StorageHelper from '../utils/StorageHelper';

// Preferences 存储 Key
const OCR_TRIGGER_NAME_KEY = 'ocr_trigger_name';

// OcrSettingsRepository 管理 OCR 配置的读写
// Phase 06b：仅 1 字段（triggerName），AGC SDK 内部处理 URL + 鉴权
// 默认函数名来自源码；AGC 项目鉴权由本地 agconnect-services.json 提供。
class OcrSettingsRepository {
  private static instance: OcrSettingsRepository;
  private cache: OcrSettings | null = null;

  private cloneSettings(settings: OcrSettings): OcrSettings {
    return {
      triggerName: settings.triggerName,
    };
  }

  static getInstance(): OcrSettingsRepository {
    if (!OcrSettingsRepository.instance) {
      OcrSettingsRepository.instance = new OcrSettingsRepository();
    }
    return OcrSettingsRepository.instance;
  }

  // 读取 OCR 设置（1 字段：triggerName）
  // 总是从 Preferences 重读，不使用 cache（避免 stale cache 问题）
  async getSettings(): Promise<OcrSettings> {
    const storage: StorageHelper = StorageHelper.getInstance();
    const triggerName: string = await storage.getString(OCR_TRIGGER_NAME_KEY, DEFAULT_OCR_SETTINGS.triggerName);
    this.cache = { triggerName };
    return this.cloneSettings(this.cache);
  }

  // 保存 OCR 设置（1 字段）
  async saveSettings(settings: OcrSettings): Promise<void> {
    const storage: StorageHelper = StorageHelper.getInstance();
    await storage.setString(OCR_TRIGGER_NAME_KEY, settings.triggerName);
    this.cache = this.cloneSettings(settings);
  }

  clearCache(): void {
    this.cache = null;
  }

}

export default OcrSettingsRepository;
