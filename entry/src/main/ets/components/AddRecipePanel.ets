import { ThemeTokens } from '../theme/ThemeTokenMap';

@Component
export struct AddRecipePanel {
  @Link themeTokens: ThemeTokens;
  private isShowing: boolean = false;
  private onManualInput?: () => void;
  private onCamera?: () => void;
  private onAlbum?: () => void;
  private onCancel?: () => void;

  build() {
    Stack() {
      if (this.isShowing) {
        // Overlay background
        Column()
          .width('100%')
          .height('100%')
          .backgroundColor('#66000000')
          .onClick(() => {
            this.onCancel?.();
          })

        // Action panel
        Column() {
          Text('新增配方')
            .fontSize(18)
            .fontColor(this.themeTokens.textPrimary)
            .fontWeight(FontWeight.Bold)
            .margin({ top: 16, bottom: 16 })

          Row() {
            this.actionItem($r('app.media.ic_manual_input'), '手动输入', () => {
              this.onManualInput?.();
            })
            this.actionItem($r('app.media.ic_camera'), '拍照识别', () => {
              this.onCamera?.();
            })
            this.actionItem($r('app.media.ic_album_image'), '从相册导入', () => {
              this.onAlbum?.();
            })
          }
          .width('100%')
          .padding({ bottom: 24 })
          .justifyContent(FlexAlign.SpaceEvenly)

          // 拍照和相册提示
          Text('识别结果会先进入校对页，确认后再保存为配方')
            .fontSize(12)
            .fontColor(this.themeTokens.textSecondary)
            .textAlign(TextAlign.Center)
            .width('100%')
            .margin({ bottom: 16 })

          Button() {
            Text('取消')
              .fontSize(16)
              .fontColor(this.themeTokens.dangerColor)
          }
          .width('100%')
          .height(44)
          .backgroundColor(this.themeTokens.cardBgColor)
          .borderRadius(0)
          .onClick(() => {
            this.onCancel?.();
          })
        }
        .width('100%')
        .backgroundColor(this.themeTokens.cardBgColor)
        .borderRadius({ topLeft: 16, topRight: 16 })
        .position({ bottom: 0 })
      }
    }
    .width(this.isShowing ? '100%' : 0)
    .height(this.isShowing ? '100%' : 0)
    .hitTestBehavior(this.isShowing ? HitTestMode.Default : HitTestMode.None)
  }

  @Builder
  actionItem(iconResource: Resource, label: string, onClick: () => void) {
    Column() {
      Image(iconResource)
        .width(32)
        .height(32)
        .fillColor(this.themeTokens.textPrimary)
        .margin({ bottom: 8 })
      Text(label)
        .fontSize(13)
        .fontColor(this.themeTokens.textPrimary)
    }
    .width(96)
    .height(96)
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .backgroundColor(this.themeTokens.inputBgColor)
    .borderRadius(14)
    .border({
      width: { top: 1, bottom: 1, left: 1, right: 1 },
      color: this.themeTokens.dividerColor,
      style: BorderStyle.Solid,
    })
    .onClick(() => {
      onClick();
    })
  }
}
