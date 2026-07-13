import { Recipe } from '../models/Recipe';
import { Tag } from '../models/Tag';
import { ThemeTokens } from '../theme/ThemeTokenMap';
import { TagChip } from './TagChip';

@Component
export struct RecipeCard {
  @Link themeTokens: ThemeTokens;
  @Link isDark: boolean;
  private recipe: Recipe = { id: '', title: '', content: '', tagIds: [], sourceType: 'manual', createdAt: 0, updatedAt: 0, lastOpenedAt: 0, isFavorite: false };
  private tags: Tag[] = [];

  build() {
    Column() {
      // Title
      Text(this.recipe.title)
        .fontSize(16)
        .fontColor(this.themeTokens.textPrimary)
        .fontWeight(FontWeight.Medium)
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%')
        .margin({ bottom: 4 })

      // Summary
      Text(this.recipe.content)
        .fontSize(14)
        .fontColor(this.themeTokens.textSecondary)
        .maxLines(2)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%')
        .margin({ bottom: 8 })

      // Tags & time
      Row() {
        if (this.tags.length > 0) {
          Row() {
            ForEach(this.tags.slice(0, 3), (tag: Tag) => {
              TagChip({ isDark: $isDark, tagName: tag.name, colorToken: tag.colorToken })
                .margin({ right: 4 })
            })
            if (this.tags.length > 3) {
              Text(`+${this.tags.length - 3}`)
                .fontSize(12)
                .fontColor(this.themeTokens.textSecondary)
            }
          }
          .layoutWeight(1)
        }
        Text(this.formatTime(this.recipe.lastOpenedAt))
          .fontSize(12)
          .fontColor(this.themeTokens.textSecondary)
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
    }
    .width('100%')
    .padding(12)
    .backgroundColor(this.themeTokens.cardBgColor)
    .borderRadius(10)
  }

  formatTime(timestamp: number): string {
    if (!timestamp) {
      return '';
    }
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMinutes < 1) {
      return '刚刚';
    }
    if (diffMinutes < 60) {
      return `${diffMinutes}分钟前`;
    }
    if (diffHours < 24) {
      return `${diffHours}小时前`;
    }
    if (diffDays < 7) {
      return `${diffDays}天前`;
    }
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${month}-${day}`;
  }
}
