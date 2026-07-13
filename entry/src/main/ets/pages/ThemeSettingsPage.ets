import { router } from '@kit.ArkUI';
import { ThemeTokens, resolveTheme, resolveIsDark } from '../theme/ThemeTokenMap';
import { ThemeMode } from '../models/AppSettings';
import SettingsRepository from '../repositories/SettingsRepository';

const THEME_VERSION_KEY = 'themeVersion';

// 模块加载时初始化 AppStorage key
if (AppStorage.get<number>(THEME_VERSION_KEY) === undefined) {
  AppStorage.setOrCreate(THEME_VERSION_KEY, 0);
}

interface ThemeOption {
  mode: ThemeMode;
  label: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  { mode: 'system', label: '跟随系统' },
  { mode: 'light', label: '浅色' },
  { mode: 'dark', label: '深色' },
];

@Entry
@Component
struct ThemeSettingsPage {
  @State private themeMode: ThemeMode = 'system';
  @State private isDark: boolean = false;
  @State private themeTokens: ThemeTokens = resolveTheme(false);

  async aboutToAppear(): Promise<void> {
    await this.loadTheme();
  }

  async loadTheme(): Promise<void> {
    const settingsRepo = SettingsRepository.getInstance();
    const settings = await settingsRepo.getSettings();
    this.themeMode = settings.themeMode;
    this.isDark = resolveIsDark(this.themeMode);
    this.themeTokens = resolveTheme(this.isDark);
  }

  async handleSelectMode(mode: ThemeMode): Promise<void> {
    if (mode === this.themeMode) {
      return;
    }
    // 立即持久化并应用主题到本页面
    this.themeMode = mode;
    this.isDark = resolveIsDark(mode);
    this.themeTokens = resolveTheme(this.isDark);
    const settingsRepo = SettingsRepository.getInstance();
    await settingsRepo.updateTheme(mode);
    // 通知父页面（Index/Profile）刷新主题
    const currentVersion: number = AppStorage.get<number>(THEME_VERSION_KEY) ?? 0;
    AppStorage.setOrCreate(THEME_VERSION_KEY, currentVersion + 1);
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Image($r('app.media.ic_arrow_left'))
          .width(24)
          .height(24)
          .fillColor(this.themeTokens.textPrimary)
          .onClick(() => {
            router.back();
          })
        Blank()
        Text('主题模式')
          .fontSize(18)
          .fontColor(this.themeTokens.textPrimary)
          .fontWeight(FontWeight.Bold)
        Blank()
        // 占位保持标题居中
        Row()
          .width(24)
          .height(24)
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 12, bottom: 12 })

      // 选项列表
      Column() {
        ForEach(THEME_OPTIONS, (option: ThemeOption) => {
          this.themeOptionRow(option)
        }, (option: ThemeOption): string => option.mode)
      }
      .width('100%')
      .padding(16)
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.themeTokens.bgColor)
  }

  @Builder
  themeOptionRow(option: ThemeOption) {
    Row() {
      Text(option.label)
        .fontSize(16)
        .fontColor(this.themeMode === option.mode ? this.themeTokens.accentColor : this.themeTokens.textPrimary)
      Blank()
      if (this.themeMode === option.mode) {
        Image($r('app.media.ic_check'))
          .width(22)
          .height(22)
          .fillColor(this.themeTokens.accentColor)
      }
    }
    .width('100%')
    .height(52)
    .padding({ left: 16, right: 16 })
    .backgroundColor(this.themeTokens.cardBgColor)
    .borderRadius(10)
    .margin({ bottom: 8 })
    .onClick(() => {
      this.handleSelectMode(option.mode);
    })
  }
}
