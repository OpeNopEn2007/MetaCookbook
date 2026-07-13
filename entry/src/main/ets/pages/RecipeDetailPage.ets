import { router } from '@kit.ArkUI';
import { Recipe } from '../models/Recipe';
import { Tag } from '../models/Tag';
import { ThemeTokens, resolveTheme, resolveIsDark } from '../theme/ThemeTokenMap';
import RecipeRepository from '../repositories/RecipeRepository';
import TagRepository from '../repositories/TagRepository';
import SettingsRepository from '../repositories/SettingsRepository';
import { TagChip } from '../components/TagChip';

interface DetailRouteParams {
  recipeId: string;
}

@Entry
@Component
struct RecipeDetailPage {
  @State private recipe: Recipe | null = null;
  @State private tags: Tag[] = [];
  @State private themeTokens: ThemeTokens = resolveTheme(false);
  @State private isDark: boolean = false;

  private recipeId: string = '';

  aboutToAppear(): void {
    const params = router.getParams() as DetailRouteParams;
    if (params && params.recipeId) {
      this.recipeId = params.recipeId;
    }
    this.loadData();
  }

  async loadData(): Promise<void> {
    const settingsRepo = SettingsRepository.getInstance();
    const settings = await settingsRepo.getSettings();
    // Fix 4: 使用统一的 resolveIsDark
    const isDarkMode = resolveIsDark(settings.themeMode);
    this.isDark = isDarkMode;
    this.themeTokens = resolveTheme(isDarkMode);

    const repo = RecipeRepository.getInstance();
    await repo.updateLastOpenedAt(this.recipeId);
    const recipe = await repo.getById(this.recipeId);
    if (recipe) {
      this.recipe = recipe;
      const tagRepo = TagRepository.getInstance();
      this.tags = await tagRepo.getByIds(recipe.tagIds);
    }
  }

  handleDelete(): void {
    AlertDialog.show({
      title: '确认删除',
      message: '删除后不可恢复，确定要删除这个配方吗？',
      primaryButton: {
        value: '取消',
        action: () => {}
      },
      secondaryButton: {
        value: '删除',
        action: () => {
          this.doDelete();
        }
      },
      cancel: () => {}
    });
  }

  async doDelete(): Promise<void> {
    if (this.recipeId) {
      const repo = RecipeRepository.getInstance();
      await repo.delete(this.recipeId);
      // Fix 1: 删除后递增 dataVersion 通知列表页刷新
      const currentVersion = AppStorage.get<number>('dataVersion') ?? 0;
      AppStorage.setOrCreate('dataVersion', currentVersion + 1);
      router.back();
    }
  }

  build() {
    Column() {
      // Top bar
      Row() {
        Button() {
          Text('‹ 返回')
            .fontSize(16)
            .fontColor(this.themeTokens.accentColor)
        }
        .backgroundColor(Color.Transparent)
        .onClick(() => {
          router.back();
        })

        Blank()

        Button() {
          Text('编辑')
            .fontSize(16)
            .fontColor(this.themeTokens.accentColor)
        }
        .backgroundColor(Color.Transparent)
        .onClick(() => {
          router.pushUrl({
            url: 'pages/RecipeEditPage',
            params: { recipeId: this.recipeId }
          });
        })

        Button() {
          Text('删除')
            .fontSize(16)
            .fontColor(this.themeTokens.dangerColor)
        }
        .backgroundColor(Color.Transparent)
        .onClick(() => {
          this.handleDelete();
        })
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 8 })
      .backgroundColor(this.themeTokens.cardBgColor)

      if (this.recipe) {
        Scroll() {
          Column() {
            // Title
            Text(this.recipe.title)
              .fontSize(24)
              .fontColor(this.themeTokens.textPrimary)
              .fontWeight(FontWeight.Bold)
              .width('100%')
              .margin({ bottom: 12 })

            // Tags
            if (this.tags.length > 0) {
              Row() {
                ForEach(this.tags, (tag: Tag) => {
                  TagChip({
                    isDark: $isDark,
                    tagName: tag.name,
                    colorToken: tag.colorToken,
                  })
                  .margin({ right: 6 })
                })
              }
              .width('100%')
              .margin({ bottom: 12 })
            }

            // Metadata
            Row() {
              Text(`来源: ${this.getSourceLabel(this.recipe.sourceType)}`)
                .fontSize(12)
                .fontColor(this.themeTokens.textSecondary)
              Blank()
              Text(`创建: ${this.formatDate(this.recipe.createdAt)}`)
                .fontSize(12)
                .fontColor(this.themeTokens.textSecondary)
            }
            .width('100%')
            .margin({ bottom: 4 })

            if (this.recipe.updatedAt !== this.recipe.createdAt) {
              Text(`更新: ${this.formatDate(this.recipe.updatedAt)}`)
                .fontSize(12)
                .fontColor(this.themeTokens.textSecondary)
                .width('100%')
                .margin({ bottom: 16 })
            } else {
              Blank().height(16)
            }

            // Divider
            Divider()
              .height(1)
              .color(this.themeTokens.dividerColor)
              .margin({ bottom: 16 })

            // Content
            Text(this.recipe.content)
              .fontSize(15)
              .fontColor(this.themeTokens.textPrimary)
              .lineHeight(24)
              .width('100%')
          }
          .width('100%')
          .padding(16)
        }
        .layoutWeight(1)
      } else {
        Text('加载中...')
          .fontSize(16)
          .fontColor(this.themeTokens.textSecondary)
          .margin({ top: 100 })
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.themeTokens.bgColor)
  }

  getSourceLabel(source: string): string {
    if (source === 'manual') {
      return '手动输入';
    }
    if (source === 'camera') {
      return '拍照';
    }
    if (source === 'album') {
      return '相册';
    }
    return source;
  }

  formatDate(timestamp: number): string {
    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    const h = date.getHours().toString().padStart(2, '0');
    const min = date.getMinutes().toString().padStart(2, '0');
    return `${y}-${m}-${d} ${h}:${min}`;
  }
}
