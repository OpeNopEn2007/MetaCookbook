import { router } from '@kit.ArkUI';
import { ThemeTokens, resolveTheme, resolveIsDark } from '../theme/ThemeTokenMap';
import { ThemeMode } from '../models/AppSettings';
import SettingsRepository from '../repositories/SettingsRepository';
import OcrSettingsRepository from '../repositories/OcrSettingsRepository';

@Entry
@Component
struct OcrSettingsPage {
  @State private themeMode: ThemeMode = 'system';
  @State private isDark: boolean = false;
  @State private themeTokens: ThemeTokens = resolveTheme(false);
  @State private ocrConfigured: boolean = false;

  async aboutToAppear(): Promise<void> {
    await this.loadTheme();
    await this.loadOcrStatus();
  }

  private async loadTheme(): Promise<void> {
    const settingsRepo: SettingsRepository = SettingsRepository.getInstance();
    const settings = await settingsRepo.getSettings();
    this.themeMode = settings.themeMode;
    this.isDark = resolveIsDark(this.themeMode);
    this.themeTokens = resolveTheme(this.isDark);
  }

  private async loadOcrStatus(): Promise<void> {
    const ocrRepo: OcrSettingsRepository = OcrSettingsRepository.getInstance();
    const settings = await ocrRepo.getSettings();
    this.ocrConfigured = settings.triggerName.trim().length > 0;
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Text('← 返回')
          .fontSize(16)
          .fontColor(this.themeTokens.accentColor)
          .onClick(() => {
            router.back();
          })
        Blank()
        Text('OCR 服务')
          .fontSize(18)
          .fontColor(this.themeTokens.textPrimary)
          .fontWeight(FontWeight.Bold)
        Blank()
        Text('← 返回')
          .fontSize(16)
          .fontColor('transparent')
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 12, bottom: 12 })

      Scroll() {
        Column() {
          // OCR 服务状态卡片
          Column() {
            Text('OCR 服务状态')
              .fontSize(16)
              .fontColor(this.themeTokens.textPrimary)
              .fontWeight(FontWeight.Bold)
              .width('100%')
              .margin({ bottom: 12 })

            Row() {
              Circle()
                .width(12)
                .height(12)
                .fill(this.ocrConfigured ? '#52C41A' : '#FF4D4F')
                .margin({ right: 10 })
              Text(this.ocrConfigured ? 'OCR 服务已就绪' : 'OCR 服务待配置')
                .fontSize(15)
                .fontColor(this.ocrConfigured ? '#52C41A' : '#FF4D4F')
            }
            .width('100%')
            .margin({ bottom: 8 })

            Text(
              this.ocrConfigured
                ? 'OCR 服务已就绪，可直接使用拍照或相册导入功能识别配方文字。'
                : '请先放置本项目对应的 AGC 配置文件并重新构建应用。'
            )
              .fontSize(13)
              .fontColor(this.ocrConfigured ? this.themeTokens.textSecondary : '#FF4D4F')
              .width('100%')
              .lineHeight(20)
          }
          .width('100%')
          .padding(16)
          .backgroundColor(this.themeTokens.cardBgColor)
          .borderRadius(10)
          .margin({ top: 16, bottom: 16 })

          // 如何使用 OCR 导入
          Column() {
            Text('如何使用 OCR 导入')
              .fontSize(16)
              .fontColor(this.themeTokens.textPrimary)
              .fontWeight(FontWeight.Bold)
              .width('100%')
              .margin({ bottom: 12 })

            this.infoStep('1', '在配方列表页点击底部 + 按钮')
            this.infoStep('2', '选择「拍照识别」或「从相册导入」')
            this.infoStep('3', '拍摄或选择含有配方文字的图片')
            this.infoStep('4', '等待识别完成后，在校对页修改并保存')
          }
          .width('100%')
          .padding(16)
          .backgroundColor(this.themeTokens.cardBgColor)
          .borderRadius(10)
          .margin({ bottom: 16 })

          // 技术说明卡片
          Column() {
            Text('技术说明')
              .fontSize(16)
              .fontColor(this.themeTokens.textPrimary)
              .fontWeight(FontWeight.Bold)
              .width('100%')
              .margin({ bottom: 12 })

            Text(
              'OCR 识别由 AppGallery Connect 云函数代理实现。' +
              '客户端通过 AGC Cloud Functions SDK 调云函数 HTTP 触发器，' +
              '云函数使用 Node.js 20.x 运行时将请求转发到百度智能云 OCR ' +
              '通用文字识别（高精度版）accurate_basic 端点。' +
              'AGC 项目配置由开发者在构建前放入本地资源目录，' +
              'OCR 厂商凭证由 AGC 云函数环境变量管理，不进入客户端。'
            )
              .fontSize(13)
              .fontColor(this.themeTokens.textSecondary)
              .width('100%')
              .lineHeight(20)
          }
          .width('100%')
          .padding(16)
          .backgroundColor(this.themeTokens.cardBgColor)
          .borderRadius(10)
          .margin({ bottom: 16 })
        }
        .width('100%')
        .padding(16)
      }
      .layoutWeight(1)
      .scrollBar(BarState.Auto)
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.themeTokens.bgColor)
  }

  @Builder
  infoStep(number: string, text: string) {
    Row() {
      Text(number)
        .fontSize(12)
        .fontColor('#FFFFFF')
        .width(20)
        .height(20)
        .backgroundColor(this.themeTokens.accentColor)
        .borderRadius(10)
        .textAlign(TextAlign.Center)
      Text(text)
        .fontSize(14)
        .fontColor(this.themeTokens.textPrimary)
        .margin({ left: 10 })
    }
    .width('100%')
    .margin({ bottom: 10 })
  }
}
