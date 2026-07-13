import { router } from '@kit.ArkUI';
import { Recipe, RecipeSourceType } from '../models/Recipe';
import { Tag } from '../models/Tag';
import { ThemeTokens, resolveTheme, resolveIsDark } from '../theme/ThemeTokenMap';
import RecipeRepository from '../repositories/RecipeRepository';
import TagRepository from '../repositories/TagRepository';
import SettingsRepository from '../repositories/SettingsRepository';
import { TagChip } from '../components/TagChip';

// AppStorage key used to pass OCR draft text into this page.
// Callers should set this key before pushUrl, then the page reads and clears it.
const OCR_DRAFT_TEXT_KEY = 'ocrDraftText';

interface OcrReviewRouteParams {
  sourceType: string;
}

// 模块加载时初始化 ocrDraftText key，确保 @StorageLink 可用
if (AppStorage.get<string>(OCR_DRAFT_TEXT_KEY) === undefined) {
  AppStorage.setOrCreate(OCR_DRAFT_TEXT_KEY, '');
}

function extractTitleFromDraft(draft: string): string {
  if (draft.length === 0) {
    return '';
  }
  const firstLineEnd = draft.indexOf('\n');
  const firstLine: string = firstLineEnd === -1 ? draft : draft.substring(0, firstLineEnd);
  const trimmed: string = firstLine.trim();
  // 如果首行较短（≤30字符），作为标题初值；否则留空
  if (trimmed.length > 0 && trimmed.length <= 30) {
    return trimmed;
  }
  return '';
}

@Entry
@Component
struct OcrReviewPage {
  @StorageLink(OCR_DRAFT_TEXT_KEY) private ocrDraftText: string = '';

  @State private themeTokens: ThemeTokens = resolveTheme(false);
  @State private isDark: boolean = false;
  @State private sourceType: RecipeSourceType = 'album';
  @State private title: string = '';
  @State private content: string = '';
  @State private tagText: string = '';
  @State private selectedTags: Tag[] = [];
  @State private availableTags: Tag[] = [];
  @State private hasChanges: boolean = false;
  @State private isSaving: boolean = false;

  private initialTitle: string = '';
  private initialContent: string = '';

  async aboutToAppear(): Promise<void> {
    const params = router.getParams() as OcrReviewRouteParams;
    if (params && params.sourceType) {
      if (params.sourceType === 'camera') {
        this.sourceType = 'camera';
      } else {
        this.sourceType = 'album';
      }
    }

    const draft: string = this.ocrDraftText;
    if (draft.length > 0) {
      this.content = draft;
      this.title = extractTitleFromDraft(draft);
      // 消费后清除 AppStorage key，避免下次进入时重复出现
      AppStorage.setOrCreate(OCR_DRAFT_TEXT_KEY, '');
    }
    this.initialTitle = this.title;
    this.initialContent = this.content;
    this.hasChanges = false;

    await this.loadData();
  }

  async loadData(): Promise<void> {
    const settingsRepo = SettingsRepository.getInstance();
    const settings = await settingsRepo.getSettings();
    const isDarkMode = resolveIsDark(settings.themeMode);
    this.isDark = isDarkMode;
    this.themeTokens = resolveTheme(isDarkMode);

    const tagRepo = TagRepository.getInstance();
    this.availableTags = await tagRepo.listAll();
  }

  markChanged(): void {
    this.hasChanges = true;
  }

  async handleSave(): Promise<void> {
    if (this.isSaving) {
      return;
    }
    const title = this.title.trim();
    if (title.length === 0) {
      AlertDialog.show({
        message: '请填写配方标题',
        confirm: { value: '确定', action: (): void => {} },
      });
      return;
    }
    const content = this.content.trim();
    if (content.length === 0) {
      AlertDialog.show({
        message: '请填写配方正文',
        confirm: { value: '确定', action: (): void => {} },
      });
      return;
    }

    this.isSaving = true;
    try {
      const tagIds: string[] = [];
      for (const tag of this.selectedTags) {
        tagIds.push(tag.id);
      }

      const recipeRepo = RecipeRepository.getInstance();
      await recipeRepo.create(title, content, tagIds, this.sourceType);

      // 递增 dataVersion 通知列表页刷新
      const currentVersion = AppStorage.get<number>('dataVersion') ?? 0;
      AppStorage.setOrCreate('dataVersion', currentVersion + 1);

      router.back();
    } catch (_err) {
      AlertDialog.show({
        message: '保存失败，请重试',
        confirm: { value: '确定', action: (): void => {} },
      });
    } finally {
      this.isSaving = false;
    }
  }

  handleCancel(): void {
    if (this.hasChanges) {
      AlertDialog.show({
        title: '放弃编辑',
        message: '当前内容尚未保存，确定放弃编辑吗？',
        primaryButton: {
          value: '继续编辑',
          action: (): void => {},
        },
        secondaryButton: {
          value: '放弃',
          action: (): void => {
            router.back();
          },
        },
        cancel: (): void => {},
      });
    } else {
      router.back();
    }
  }

  async addTag(): Promise<void> {
    const name = this.tagText.trim();
    if (name.length === 0) {
      return;
    }
    const tagRepo = TagRepository.getInstance();
    const tag = await tagRepo.getOrCreateByName(name);
    const exists = this.selectedTags.some((t: Tag): boolean => t.id === tag.id);
    if (!exists) {
      this.selectedTags = this.selectedTags.concat([tag]);
      this.markChanged();
    }
    this.tagText = '';
  }

  removeTag(tag: Tag): void {
    this.selectedTags = this.selectedTags.filter((t: Tag): boolean => t.id !== tag.id);
    this.markChanged();
  }

  build() {
    Column() {
      // 顶部栏
      Row() {
        Button() {
          Text('取消')
            .fontSize(16)
            .fontColor(this.themeTokens.accentColor)
        }
        .backgroundColor(Color.Transparent)
        .onClick((): void => {
          this.handleCancel();
        })

        Blank()

        Text('校对识别结果')
          .fontSize(18)
          .fontColor(this.themeTokens.textPrimary)
          .fontWeight(FontWeight.Bold)

        Blank()

        Button() {
          Text(this.isSaving ? '保存中...' : '保存')
            .fontSize(16)
            .fontColor(this.themeTokens.accentColor)
            .fontWeight(FontWeight.Bold)
        }
        .backgroundColor(Color.Transparent)
        .enabled(!this.isSaving)
        .onClick((): void => {
          this.handleSave();
        })
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 8 })
      .backgroundColor(this.themeTokens.cardBgColor)

      // 来源提示
      Text(this.sourceType === 'camera' ? '来源：拍照识别' : '来源：相册导入')
        .fontSize(12)
        .fontColor(this.themeTokens.textSecondary)
        .width('100%')
        .padding({ left: 16, top: 4, bottom: 4 })

      Scroll() {
        Column() {
          // 标题输入
          TextInput({ placeholder: '配方标题', text: this.title })
            .width('100%')
            .height(48)
            .backgroundColor(this.themeTokens.inputBgColor)
            .borderRadius(8)
            .fontColor(this.themeTokens.textPrimary)
            .placeholderColor(this.themeTokens.textSecondary)
            .padding({ left: 12 })
            .onChange((value: string): void => {
              this.title = value;
              this.markChanged();
            })
            .margin({ bottom: 12 })

          // 正文输入
          TextArea({ placeholder: '校对并编辑识别内容...', text: this.content })
            .width('100%')
            .height(240)
            .backgroundColor(this.themeTokens.inputBgColor)
            .borderRadius(8)
            .fontColor(this.themeTokens.textPrimary)
            .placeholderColor(this.themeTokens.textSecondary)
            .padding(12)
            .onChange((value: string): void => {
              this.content = value;
              this.markChanged();
            })
            .margin({ bottom: 12 })

          // 标签编辑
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
              .onChange((value: string): void => {
                this.tagText = value;
              })
              .onSubmit((): void => {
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
            .onClick((): void => {
              this.addTag();
            })
          }
          .width('100%')
          .margin({ bottom: 8 })

          // 已选标签
          if (this.selectedTags.length > 0) {
            Flex({
              justifyContent: FlexAlign.Start,
              alignItems: ItemAlign.Center,
              wrap: FlexWrap.Wrap
            }) {
              ForEach(this.selectedTags, (tag: Tag) => {
                TagChip({
                  isDark: $isDark,
                  tagName: tag.name,
                  colorToken: tag.colorToken,
                  closable: true,
                  onClose: (): void => {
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
