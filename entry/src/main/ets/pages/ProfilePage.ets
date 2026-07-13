import { router } from '@kit.ArkUI';
import { ThemeTokens } from '../theme/ThemeTokenMap';
import { ThemeMode } from '../models/AppSettings';
import OcrSettingsRepository from '../repositories/OcrSettingsRepository';

// ocrSettingsVersion 用于 OcrSettingsPage 变化后通知 ProfilePage 刷新状态
const OCR_SETTINGS_VERSION_KEY: string = 'ocrSettingsVersion';

// 模块加载时初始化 AppStorage key，确保 @StorageLink 绑定前已存在
if (AppStorage.get<number>(OCR_SETTINGS_VERSION_KEY) === undefined) {
  AppStorage.setOrCreate(OCR_SETTINGS_VERSION_KEY, 0);
}

@Component
export struct ProfilePage {
  @Link themeTokens: ThemeTokens;
  @Link isDark: boolean;
  @Link themeMode: ThemeMode;

  @State private ocrStatus: string = '加载中...';

  // 监听 OCR 设置版本变化，从 OcrSettingsPage 返回后自动刷新状态
  // ocrSettingsVersion 已在模块顶层初始化
  @StorageLink(OCR_SETTINGS_VERSION_KEY) @Watch('onOcrSettingsVersionChanged') ocrSettingsVersion: number = 0;

  async aboutToAppear(): Promise<void> {
    await this.loadOcrStatus();
  }

  // ocrSettingsVersion 变化时（用户从 OcrSettingsPage 返回后），刷新 OCR 状态
  onOcrSettingsVersionChanged(): void {
    this.loadOcrStatus();
  }

  async loadOcrStatus(): Promise<void> {
    const repo = OcrSettingsRepository.getInstance();
    const settings = await repo.getSettings();
    if (settings.triggerName.length > 0) {
      this.ocrStatus = '已就绪';
    } else {
      this.ocrStatus = '待配置';
    }
  }

  build() {
    Column() {
      // Header
      Column() {
        Image($r('app.media.ic_profile_user'))
          .width(48)
          .height(48)
          .fillColor(this.themeTokens.textPrimary)
          .margin({ bottom: 8 })
        Text('MetaCookbook')
          .fontSize(20)
          .fontColor(this.themeTokens.textPrimary)
          .fontWeight(FontWeight.Bold)
        Text('v1.0.0')
          .fontSize(14)
          .fontColor(this.themeTokens.textSecondary)
          .margin({ top: 4 })
      }
      .width('100%')
      .padding(24)

      // Settings list
      Column() {
        this.sectionHeader('设置')

        // Theme setting
        Row() {
          Image($r('app.media.ic_theme_mode'))
            .width(20)
            .height(20)
            .fillColor(this.themeTokens.textPrimary)
            .margin({ right: 12 })
          Text('主题模式')
            .fontSize(16)
            .fontColor(this.themeTokens.textPrimary)
          Blank()
          Text(this.themeLabel(this.themeMode))
            .fontSize(14)
            .fontColor(this.themeTokens.textSecondary)
            .margin({ right: 8 })
          Text('›')
            .fontSize(18)
            .fontColor(this.themeTokens.textSecondary)
        }
        .width('100%')
        .padding(16)
        .backgroundColor(this.themeTokens.cardBgColor)
        .borderRadius(10)
        .onClick(() => {
          router.pushUrl({ url: 'pages/ThemeSettingsPage' });
        })
        .margin({ bottom: 8 })

        // OCR settings entry
        Row() {
          Image($r('app.media.ic_settings'))
            .width(20)
            .height(20)
            .fillColor(this.themeTokens.textPrimary)
            .margin({ right: 12 })
          Text('OCR 设置')
            .fontSize(16)
            .fontColor(this.themeTokens.textPrimary)
          Blank()
          Text(this.ocrStatus)
            .fontSize(14)
            .fontColor(this.themeTokens.textSecondary)
            .margin({ right: 8 })
          Text('›')
            .fontSize(18)
            .fontColor(this.themeTokens.textSecondary)
        }
        .width('100%')
        .padding(16)
        .backgroundColor(this.themeTokens.cardBgColor)
        .borderRadius(10)
        .onClick(() => {
          router.pushUrl({ url: 'pages/OcrSettingsPage' });
        })
        .margin({ bottom: 24 })

        this.sectionHeader('关于')

        Row() {
          Image($r('app.media.ic_info'))
            .width(20)
            .height(20)
            .fillColor(this.themeTokens.textPrimary)
            .margin({ right: 12 })
          Text('关于应用')
            .fontSize(16)
            .fontColor(this.themeTokens.textPrimary)
          Blank()
          Text('MetaCookbook')
            .fontSize(14)
            .fontColor(this.themeTokens.textSecondary)
        }
        .width('100%')
        .padding(16)
        .backgroundColor(this.themeTokens.cardBgColor)
        .borderRadius(10)
      }
      .width('100%')
      .padding(16)
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.themeTokens.bgColor)
  }

  @Builder
  sectionHeader(title: string) {
    Text(title)
      .fontSize(14)
      .fontColor(this.themeTokens.textSecondary)
      .width('100%')
      .margin({ bottom: 8 })
  }

  themeLabel(mode: ThemeMode): string {
    if (mode === 'system') {
      return '跟随系统';
    }
    if (mode === 'light') {
      return '浅色';
    }
    if (mode === 'dark') {
      return '深色';
    }
    return '跟随系统';
  }

}
