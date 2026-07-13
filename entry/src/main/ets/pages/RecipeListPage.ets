import { Recipe } from '../models/Recipe';
import { Tag } from '../models/Tag';
import { ThemeTokens } from '../theme/ThemeTokenMap';
import { RecipeCard } from '../components/RecipeCard';
import { EmptyState } from '../components/EmptyState';

@Component
export struct RecipeListPage {
  @Link themeTokens: ThemeTokens;
  @Link isDark: boolean;
  @Prop recipes: Recipe[] = [];
  @Prop tags: Tag[] = [];
  // Fix 3: 从父组件接收激活的标签 ID，实现状态一致
  @Prop activeTagId: string = '';
  private onRecipeClick?: (recipe: Recipe) => void;
  private onSearch: (query: string) => void = () => {};
  private onFilterByTag: (tagId: string) => void = () => {};

  @State private searchQuery: string = '';

  build() {
    Column() {
      // Search bar
      Row() {
        Image($r('app.media.ic_search'))
          .width(16)
          .height(16)
          .fillColor(this.themeTokens.textSecondary)
          .margin({ left: 12, right: 8 })
        TextInput({ placeholder: '搜索标题、正文或标签...', text: this.searchQuery })
          .layoutWeight(1)
          .height(40)
          .backgroundColor(Color.Transparent)
          .fontColor(this.themeTokens.textPrimary)
          .placeholderColor(this.themeTokens.textSecondary)
          .onChange((value: string) => {
            this.searchQuery = value;
            this.onSearch(value);
          })
      }
      .width('100%')
      .height(40)
      .backgroundColor(this.themeTokens.inputBgColor)
      .borderRadius(20)
      .padding({ left: 0, right: 16, top: 0, bottom: 0 })
      .margin({ left: 16, right: 16, top: 8, bottom: 8 })

      // Tag filter row — Fix 3: 使用父组件传入的 activeTagId
      if (this.tags.length > 0) {
        Scroll() {
          Row() {
            this.tagFilterChip('全部', '', this.activeTagId === '')
            ForEach(this.tags, (tag: Tag) => {
              this.tagFilterChip(tag.name, tag.id, this.activeTagId === tag.id)
            })
          }
          .padding({ left: 16, right: 16, bottom: 8 })
        }
        .scrollable(ScrollDirection.Horizontal)
        .width('100%')
        .height(40)
      }

      // Recipe list or empty state
      if (this.recipes.length === 0) {
        if (this.getEmptyStateKind() === 'no-match') {
          EmptyState({ themeTokens: $themeTokens, message: '无匹配配方', subMessage: '试试其他关键词或清空筛选' })
        } else {
          EmptyState({ themeTokens: $themeTokens, message: '还没有配方', subMessage: '点击下方 + 号添加第一个配方' })
        }
      } else {
        List() {
          ForEach(this.recipes, (recipe: Recipe) => {
            ListItem() {
              RecipeCard({
                themeTokens: $themeTokens,
                isDark: $isDark,
                recipe: recipe,
                tags: this.getRecipeTags(recipe.tagIds),
              })
              .margin({ left: 16, right: 16, top: 0, bottom: 8 })
              .onClick(() => {
                this.onRecipeClick?.(recipe);
              })
            }
          })
        }
        .width('100%')
        .layoutWeight(1)
      }
    }
    .width('100%')
    .height('100%')
  }

  @Builder
  tagFilterChip(label: string, tagId: string, isSelected: boolean) {
    Text(label)
      .fontSize(13)
      .fontColor(isSelected ? '#FFFFFF' : this.themeTokens.textPrimary)
      .padding({ left: 12, right: 12, top: 4, bottom: 4 })
      .backgroundColor(isSelected ? this.themeTokens.accentColor : this.themeTokens.cardBgColor)
      .borderRadius(14)
      .border({
        width: 1,
        color: isSelected ? this.themeTokens.accentColor : this.themeTokens.dividerColor,
        style: BorderStyle.Solid,
      })
      .margin({ right: 6 })
      .onClick(() => {
        const newTagId = (this.activeTagId === tagId) ? '' : tagId;
        this.onFilterByTag(newTagId);
      })
  }

  private getEmptyStateKind(): 'no-recipes' | 'no-match' {
    if (this.searchQuery.length > 0 || this.activeTagId.length > 0) {
      return 'no-match';
    }
    return 'no-recipes';
  }

  getRecipeTags(tagIds: string[]): Tag[] {
    return this.tags.filter((t) => tagIds.includes(t.id));
  }
}
