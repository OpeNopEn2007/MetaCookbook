import { AbilityConstant, Configuration, ConfigurationConstant, UIAbility, Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';
import StorageHelper from '../utils/StorageHelper';
import agconnect from '@hw-agconnect/api-ohos';
import '@hw-agconnect/core-ohos';
import '@hw-agconnect/function-ohos';

const DOMAIN = 0xA001;

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    try {
      this.context.getApplicationContext().setColorMode(ConfigurationConstant.ColorMode.COLOR_MODE_NOT_SET);
    } catch (err) {
      hilog.error(DOMAIN, 'testTag', 'Failed to set colorMode', JSON.stringify(err));
    }
    // AGC SDK 初始化（Phase 06b 2026-06-08）
    // agconnect-services.json 中的 app_id/client_id/api_key 加密保存，
    // SDK init 时自动解密。init 是幂等且同步安全的。
    try {
      agconnect.instance().init(this.context.getApplicationContext());
      hilog.info(DOMAIN, 'testTag', 'AGC SDK initialized');
    } catch (err) {
      hilog.error(DOMAIN, 'testTag', 'Failed to init AGC SDK', JSON.stringify(err));
    }
    // 将系统 colorMode 写入 AppStorage，供 resolveIsDark('system') 读取
    this.updateSystemIsDark(this.context.config);
    hilog.info(DOMAIN, 'testTag', '%{public}s', 'Ability onCreate');
  }

  onDestroy(): void {
    hilog.info(DOMAIN, 'testTag', '%{public}s', 'Ability onDestroy');
  }

  async onWindowStageCreate(windowStage: window.WindowStage): Promise<void> {
    hilog.info(DOMAIN, 'testTag', '%{public}s', 'Ability onWindowStageCreate');

    // Step 1: 初始化持久化存储
    try {
      const storageHelper = StorageHelper.getInstance();
      await storageHelper.init(this.context);
      hilog.info(DOMAIN, 'testTag', 'Storage initialized successfully');
    } catch (err) {
      hilog.error(DOMAIN, 'testTag', 'Failed to initialize storage', JSON.stringify(err));
    }

    // Step 2: 加载主界面。AGC 配置由本地 agconnect-services.json 提供。
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        hilog.error(DOMAIN, 'testTag', 'Failed to load the content', JSON.stringify(err));
        return;
      }
      hilog.info(DOMAIN, 'testTag', 'Succeeded in loading the content.');
    });
  }

  onConfigurationUpdate(config: Configuration): void {
    hilog.info(DOMAIN, 'testTag', 'onConfigurationUpdate', JSON.stringify(config));
    // 系统配置变化时（如系统深色/浅色切换），同步更新 AppStorage
    this.updateSystemIsDark(config);
  }

  /**
   * 从 Configuration 中提取 colorMode，转换为 boolean 后写入 AppStorage。
   * COLOR_MODE_DARK = 0，COLOR_MODE_LIGHT = 1，COLOR_MODE_NOT_SET = -1。
   */
  private updateSystemIsDark(config: Configuration): void {
    if (config.colorMode === undefined) {
      return;
    }
    const isDark = config.colorMode === ConfigurationConstant.ColorMode.COLOR_MODE_DARK;
    AppStorage.setOrCreate('systemIsDark', isDark);
    hilog.info(DOMAIN, 'testTag', 'systemIsDark updated to', isDark.toString());
  }

  onWindowStageDestroy(): void {
    hilog.info(DOMAIN, 'testTag', '%{public}s', 'Ability onWindowStageDestroy');
  }

  onForeground(): void {
    hilog.info(DOMAIN, 'testTag', '%{public}s', 'Ability onForeground');
  }

  onBackground(): void {
    hilog.info(DOMAIN, 'testTag', '%{public}s', 'Ability onBackground');
  }
}
