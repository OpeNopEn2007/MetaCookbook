import { ThemeTokens } from '../theme/ThemeTokenMap';

@Component
export struct EmptyState {
  @Link themeTokens: ThemeTokens;
  private message: string = '暂无数据';
  private subMessage: string = '';

  build() {
    Column() {
      Image($r('app.media.ic_empty_recipe'))
        .width(48)
        .height(48)
        .fillColor(this.themeTokens.textSecondary)
        .margin({ bottom: 16 })
      Text(this.message)
        .fontSize(16)
        .fontColor(this.themeTokens.textPrimary)
        .fontWeight(FontWeight.Medium)
      if (this.subMessage) {
        Text(this.subMessage)
          .fontSize(14)
          .fontColor(this.themeTokens.textSecondary)
          .margin({ top: 8 })
      }
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
  }
}
