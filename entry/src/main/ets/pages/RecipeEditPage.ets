import { router } from '@kit.ArkUI';
import { Recipe } from '../models/Recipe';
import { Tag } from '../models/Tag';
import { ThemeTokens, resolveTheme, resolveIsDark } from '../theme/ThemeTokenMap';
import RecipeRepository from '../repositories/RecipeRepository';
import TagRepository from '../repositories/TagRepository';
import SettingsRepository from '../repositories/SettingsRepository';
import { TagChip } from '../components/TagChip';

interface EditRouteParams {
  recipeId?: string;
}

@Entry
@Component
struct RecipeEditPage {
  @State private themeTokens: ThemeTokens = resolveTheme(false);
  @State private isDark: boolean = false;
  @State private title: string = '';
  @State private content: string = '';
  @State private tagText: string = '';
  @State private selectedTags: Tag[] = [];
  @State private availableTags: Tag[] = [];
  @State private hasChanges: boolean = false;
  @State private pageTitle: string = '新增配方';

  private recipeId: string | null = null;
  private isEditing: boolean = false;

  aboutToAppear(): void {
    const params = router.getParams() as EditRouteParams;
    if (params && params.recipeId && params.recipeId !== '') {
      this.recipeId = params.recipeId;
      this.isEditing = true;
      this.pageTitle = '编辑配方';
    }
    this.loadData();
  }

  onBackPress(): boolean | void {
    if (this.hasChanges) {
      this.onCancel();
      return true;
    }
    return false;
  }

  async loadData(): Promise<void> {
    const settingsRepo = SettingsRepository.getInstance();
    const settings = await settingsRepo.getSettings();
    // Fix 4: 使用统一的 resolveIsDark
    const isDarkMode = resolveIsDark(settings.themeMode);
    this.isDark = isDarkMode;
    this.themeTokens = resolveTheme(isDarkMode);

    const tagRepo = TagRepository.getInstance();
    this.availableTags = await tagRepo.listAll();

    if (this.isEditing && this.recipeId) {
      const recipeRepo = RecipeRepository.getInstance();
      const recipe = await recipeRepo.getById(this.recipeId);
      if (recipe) {
        this.title = recipe.title;
        this.content = recipe.content;
        this.selectedTags = await tagRepo.getByIds(recipe.tagIds);
      }
    }
  }

  async onSave(): Promise<void> {
    if (!this.title.trim()) {
      AlertDialog.show({ message: '标题不能为空', confirm: { value: '确定', action: () => {} } });
      return;
    }
    if (!this.content.trim()) {
      AlertDialog.show({ message: '正文不能为空', confirm: { value: '确定', action: () => {} } });
      return;
    }

    const tagIds: string[] = [];
    for (const tag of this.selectedTags) {
      tagIds.push(tag.id);
    }

    const recipeRepo = RecipeRepository.getInstance();
    if (this.isEditing && this.recipeId) {
      const existing = await recipeRepo.getById(this.recipeId);
      if (existing) {
        existing.title = this.title.trim();
        existing.content = this.content;
        existing.tagIds = tagIds;
        existing.updatedAt = Date.now();
        await recipeRepo.update(existing);
      }
    } else {
      await recipeRepo.create(this.title.trim(), this.content, tagIds);
    }

    // Fix 1: 保存后递增 dataVersion 通知列表页和详情页刷新
    const currentVersion = AppStorage.get<number>('dataVersion') ?? 0;
    AppStorage.setOrCreate('dataVersion', currentVersion + 1);

    router.back();
  }

  onCancel(): void {
    if (this.hasChanges) {
      AlertDialog.show({
        message: '当前内容尚未保存，确定退出编辑吗？',
        primaryButton: { value: '保存', action: () => { this.onSave(); } },
        secondaryButton: { value: '不保存', action: () => { router.back(); } },
        cancel: () => {},
      });
    } else {
      router.back();
    }
  }

  async addTag(): Promise<void> {
    const name = this.tagText.trim();
    if (!name) {
      return;
    }
    const tagRepo = TagRepository.getInstance();
    const tag = await tagRepo.getOrCreateByName(name);
    if (!this.selectedTags.find((t) => t.id === tag.id)) {
      // ArkTS: 使用 concat 而非 push 来保证 @State 数组响应
      this.selectedTags = this.selectedTags.concat([tag]);
      this.hasChanges = true;
    }
    this.tagText = '';
  }

  removeTag(tag: Tag): void {
    this.selectedTags = this.selectedTags.filter((t) => t.id !== tag.id);
    this.hasChanges = true;
  }

  onTitleChange(value: string): void {
    this.title = value;
    this.hasChanges = true;
  }

  onContentChange(value: string): void {
    this.content = value;
    this.hasChanges = true;
  }

  build() {
    Column() {
      // Top bar
      Row() {
        Button() {
          Text('取消')
            .fontSize(16)
            .fontColor(this.themeTokens.accentColor)
        }
        .backgroundColor(Color.Transparent)
        .onClick(() => {
          this.onCancel();
        })

        Blank()

        Text(this.pageTitle)
          .fontSize(18)
          .fontColor(this.themeTokens.textPrimary)
          .fontWeight(FontWeight.Bold)

        Blank()

        Button() {
          Text('保存')
            .fontSize(16)
            .fontColor(this.themeTokens.accentColor)
            .fontWeight(FontWeight.Bold)
        }
        .backgroundColor(Color.Transparent)
        .onClick(() => {
          this.onSave();
        })
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 8 })
      .backgroundColor(this.themeTokens.cardBgColor)

      Scroll() {
        Column() {
          // Title input
          TextInput({ placeholder: '配方标题', text: this.title })
            .width('100%')
            .height(48)
            .backgroundColor(this.themeTokens.inputBgColor)
            .borderRadius(8)
            .fontColor(this.themeTokens.textPrimary)
            .placeholderColor(this.themeTokens.textSecondary)
            .padding({ left: 12 })
            .onChange((value: string) => {
              this.onTitleChange(value);
            })
            .margin({ bottom: 12 })

          // Content input
          TextArea({ placeholder: '配方内容...', text: this.content })
            .width('100%')
            .height(240)
            .backgroundColor(this.themeTokens.inputBgColor)
            .borderRadius(8)
            .fontColor(this.themeTokens.textPrimary)
            .placeholderColor(this.themeTokens.textSecondary)
            .padding(12)
            .onChange((value: string) => {
              this.onContentChange(value);
            })
            .margin({ bottom: 12 })

          // Tag input
          Text('标签')
            .fontSize(14)
            .fontColor(this.themeTokens.textSecondary)
            .width('100%')
            .margin({ bottom: 8 })

          Row() {
            TextInput({ placeholder: '输入标签名添加', text: this.tagText })
              .layoutWeight(1)
              .height(36)
              .backgroundColor(this.themeTokens.inputBgColor)
              .borderRadius(18)
              .fontColor(this.themeTokens.textPrimary)
              .placeholderColor(this.themeTokens.textSecondary)
              .padding({ left: 12 })
              .onChange((value: string) => {
                this.tagText = value;
              })
              .onSubmit(() => {
                this.addTag();
              })

            Button() {
              Text('添加')
                .fontSize(14)
                .fontColor('#FFFFFF')
            }
            .height(36)
            .backgroundColor(this.themeTokens.accentColor)
            .borderRadius(18)
            .margin({ left: 8 })
            .onClick(() => {
              this.addTag();
            })
          }
          .width('100%')
          .margin({ bottom: 8 })

          // Selected tags
          if (this.selectedTags.length > 0) {
            Flex({ justifyContent: FlexAlign.Start, alignItems: ItemAlign.Center, wrap: FlexWrap.Wrap }) {
              ForEach(this.selectedTags, (tag: Tag) => {
                TagChip({
                  isDark: $isDark,
                  tagName: tag.name,
                  colorToken: tag.colorToken,
                  closable: true,
                  onClose: () => {
                    this.removeTag(tag);
                  }
                })
                .margin({ right: 6, bottom: 6 })
              })
            }
            .width('100%')
          }
        }
        .width('100%')
        .padding(16)
      }
      .layoutWeight(1)
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.themeTokens.bgColor)
  }
}
