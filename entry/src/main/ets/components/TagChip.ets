import { resolveTagStyle } from '../theme/TagColorToken';

@Component
export struct TagChip {
  @Link isDark: boolean;
  private tagName: string = '';
  private colorToken: string = 'tag.gray';
  private closable: boolean = false;
  private onClose?: () => void;

  build() {
    Row() {
      Text(this.tagName)
        .fontSize(12)
        .fontColor(resolveTagStyle(this.colorToken, this.isDark).textColor)
        .lineHeight(18)
      if (this.closable) {
        Text(' ✕')
          .fontSize(10)
          .fontColor(resolveTagStyle(this.colorToken, this.isDark).textColor)
          .onClick(() => {
            this.onClose?.();
          })
      }
    }
    .padding({ left: 8, right: 8, top: 2, bottom: 2 })
    .borderRadius(12)
    .backgroundColor(resolveTagStyle(this.colorToken, this.isDark).bgColor)
    .border({
      width: 1,
      color: resolveTagStyle(this.colorToken, this.isDark).borderColor,
      style: BorderStyle.Solid,
    })
    .constraintSize({ maxWidth: 120 })
  }
}
