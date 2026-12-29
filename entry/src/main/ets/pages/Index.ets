import { router, promptAction } from '@kit.ArkUI';
import { Recipe } from '../models/Recipe';
import { Tag } from '../models/Tag';
import { ThemeMode } from '../models/AppSettings';
import { ThemeTokens, resolveTheme, resolveIsDark } from '../theme/ThemeTokenMap';
import RecipeRepository from '../repositories/RecipeRepository';
import TagRepository from '../repositories/TagRepository';
import SettingsRepository from '../repositories/SettingsRepository';
import { RecipeListPage } from './RecipeListPage';
import { ProfilePage } from './ProfilePage';
import { AddRecipePanel } from '../components/AddRecipePanel';
import { OcrProviderFactory } from '../ocr/OcrProviderFactory';
import { OcrRequest, OcrProviderConfig } from '../ocr/OcrTypes';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { fileIo } from '@kit.CoreFileKit';
import { camera, cameraPicker } from '@kit.CameraKit';
import { util } from '@kit.ArkTS';
import { ImageCompressor } from '../utils/ImageCompressor';

// dataVersion 用于在 create/update/delete 后通知所有页面刷新
const DATA_VERSION_KEY = 'dataVersion';

// 确保 dataVersion 初始化到 AppStorage
if (AppStorage.get<number>(DATA_VERSION_KEY) === undefined) {
  AppStorage.setOrCreate(DATA_VERSION_KEY, 0);
}

// themeVersion 用于 ThemeSettingsPage 切换主题后通知 Index 刷新
const THEME_VERSION_KEY = 'themeVersion';

if (AppStorage.get<number>(THEME_VERSION_KEY) === undefined) {
  AppStorage.setOrCreate(THEME_VERSION_KEY, 0);
}

// ocrDraftText 用于传递 OCR 草稿到 OcrReviewPage
const OCR_DRAFT_TEXT_KEY = 'ocrDraftText';

if (AppStorage.get<string>(OCR_DRAFT_TEXT_KEY) === undefined) {
  AppStorage.setOrCreate(OCR_DRAFT_TEXT_KEY, '');
}

@Entry
@Component
struct Index {
  @StorageLink(DATA_VERSION_KEY) @Watch('onDataVersionChanged') dataVersion: number = 0;
  @StorageLink(THEME_VERSION_KEY) @Watch('onThemeVersionChanged') themeVersion: number = 0;

  @State private themeTokens: ThemeTokens = resolveTheme(false);
  @State private isDark: boolean = false;
  @State private themeMode: ThemeMode = 'system';
  @State private recipes: Recipe[] = [];
  @State private tags: Tag[] = [];

  @State private searchQuery: string = '';
  @State private selectedTagId: string = '';

  @State private showAddPanel: boolean = false;
  @State private currentTabIndex: number = 0; // 0=配方, 1=我的
  @State private isImporting: boolean = false;
  private readonly MAX_IMAGE_SIZE: number = 10 * 1024 * 1024; // 10MB

  async aboutToAppear(): Promise<void> {
    await this.loadTheme();
    await this.refreshRecipeList();
  }

  onDataVersionChanged(): void {
    this.refreshRecipeList();
  }

  onThemeVersionChanged(): void {
    this.loadTheme();
  }

  async loadTheme(): Promise<void> {
    const settingsRepo = SettingsRepository.getInstance();
    const settings = await settingsRepo.getSettings();
    this.themeMode = settings.themeMode;
    this.applyTheme(settings.themeMode);
  }

  applyTheme(mode: ThemeMode): void {
    const isDarkMode = resolveIsDark(mode);
    this.isDark = isDarkMode;
    this.themeTokens = resolveTheme(isDarkMode);
  }

  async refreshRecipeList(): Promise<void> {
    const recipeRepo = RecipeRepository.getInstance();
    const tagRepo = TagRepository.getInstance();

    this.tags = await tagRepo.listAll();

    const query = this.searchQuery.trim();
    const tagIds: string[] = this.selectedTagId ? [this.selectedTagId] : [];

    let results: Recipe[];
    if (!query && tagIds.length === 0) {
      results = await recipeRepo.listAll();
    } else {
      results = await recipeRepo.searchAll(query, tagIds, this.tags);
    }

    this.recipes = await recipeRepo.sortByLastOpened(results);
  }

  private notifyDataChanged(): void {
    AppStorage.setOrCreate(DATA_VERSION_KEY, this.dataVersion + 1);
  }

  handleSearch(query: string): void {
    this.searchQuery = query;
    this.refreshRecipeList();
  }

  handleFilterByTag(tagId: string): void {
    this.selectedTagId = tagId;
    this.refreshRecipeList();
  }

  handleRecipeClick(recipe: Recipe): void {
    router.pushUrl({
      url: 'pages/RecipeDetailPage',
      params: { recipeId: recipe.id },
    });
  }

  handleManualInput(): void {
    this.showAddPanel = false;
    router.pushUrl({
      url: 'pages/RecipeEditPage',
      params: {},
    });
  }

  // 拍照识别：调起系统相机 → OCR 管道
  handleCamera(): void {
    if (this.isImporting) {
      return;
    }
    this.showAddPanel = false;
    this.doCameraCapture();
  }

  // 相册导入：调起系统相册 → OCR 管道
  handleAlbum(): void {
    if (this.isImporting) {
      return;
    }
    this.showAddPanel = false;
    this.doAlbumImport();
  }

  handleCancelPanel(): void {
    this.showAddPanel = false;
  }

  // + 是独立动作按钮，导入中禁止打开面板
  handlePlusAction(): void {
    if (this.isImporting) {
      return;
    }
    this.showAddPanel = true;
  }

  // ---- Phase 03 OCR 导入方法 ----

  // 调起系统相册选择器，返回选中图片 URI，用户取消返回 null
  private async selectAlbumImage(): Promise<string | null> {
    try {
      const photoSelectOptions = new photoAccessHelper.PhotoSelectOptions();
      photoSelectOptions.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE;
      photoSelectOptions.maxSelectNumber = 1;
      const photoViewPicker = new photoAccessHelper.PhotoViewPicker();
      const photoSelectResult: photoAccessHelper.PhotoSelectResult =
        await photoViewPicker.select(photoSelectOptions);
      if (photoSelectResult.photoUris.length === 0) {
        return null;
      }
      return photoSelectResult.photoUris[0];
    } catch {
      // 用户取消选择，静默返回
      return null;
    }
  }

  // 调起系统相机，返回拍照结果 URI，取消或异常返回 null
  private async takePhoto(): Promise<string | null> {
    try {
      const pickerProfile: cameraPicker.PickerProfile = {
        cameraPosition: camera.CameraPosition.CAMERA_POSITION_BACK,
      };
      const pickerResult: cameraPicker.PickerResult = await cameraPicker.pick(
        getContext(this),
        [cameraPicker.PickerMediaType.PHOTO],
        pickerProfile,
      );
      if (pickerResult.resultCode === 0) {
        return pickerResult.resultUri;
      }
      // resultCode !== 0 视为用户取消
      return null;
    } catch {
      AlertDialog.show({
        message: '拍照失败，请重试',
        confirm: { value: '确定', action: (): void => {} },
      });
      return null;
    }
  }

  // 相册导入主流程：选图 → OCR 管道
  // 不再依赖用户预先配置 API Key，OCR 厂商凭证由后端管理
  private async doAlbumImport(): Promise<void> {
    try {
      const uri: string | null = await this.selectAlbumImage();
      if (!uri) {
        return;
      }
      // 用户选图完成后才显示 loading 遮罩
      this.isImporting = true;
      try {
        await this.processImageForOcr(uri, 'album');
      } finally {
        this.isImporting = false;
      }
    } catch {
      AlertDialog.show({
        message: '导入失败，请重试',
        confirm: { value: '确定', action: (): void => {} },
      });
    }
  }

  // 拍照导入主流程：拍照 → OCR 管道
  // 不再依赖用户预先配置 API Key，OCR 厂商凭证由后端管理
  private async doCameraCapture(): Promise<void> {
    try {
      const uri: string | null = await this.takePhoto();
      if (!uri) {
        return;
      }
      // 用户拍照完成后才显示 loading 遮罩
      this.isImporting = true;
      try {
        await this.processImageForOcr(uri, 'camera');
      } finally {
        this.isImporting = false;
      }
    } catch {
      AlertDialog.show({
        message: '拍照失败，请重试',
        confirm: { value: '确定', action: (): void => {} },
      });
    }
  }

  // 共享 OCR 管道：图片 → Base64 → 代理 OCR 服务 → 校对页
  // 当前主路径：客户端 → 自有后端 (/v1/ocr) → 百度 OCR accurate_basic
  private async processImageForOcr(uri: string, sourceType: string): Promise<void> {
    const base64Url: string | null = await this.readImageAsBase64(uri);
    if (base64Url === null) {
      return;
    }

    // 当前主路径：proxy provider → AGC Cloud Functions SDK → 自有后端 → 百度 OCR
    // AGC SDK 自动从 agconnect-services.json 拼 URL + 鉴权
    // trigger 标识 hardcode 在 ProxyOcrProvider 中（部署期修改 → 重新 build）
    const provider = OcrProviderFactory.getProvider('proxy');
    const config: OcrProviderConfig = {};
    const request: OcrRequest = {
      imageBase64Url: base64Url,
      config: config,
    };
    const result = await provider.recognizeImage(request);

    if (result.success) {
      AppStorage.setOrCreate(OCR_DRAFT_TEXT_KEY, result.text);
      router.pushUrl({
        url: 'pages/OcrReviewPage',
        params: { sourceType: sourceType },
      });
    } else {
      let errorMsg: string;
      if (result.errorCode === 'PROXY_NETWORK_FAILED') {
        errorMsg = 'OCR 服务暂时不可用，请稍后重试或手动输入';
      } else if (result.errorCode === 'OCR_AUTH_FAILED') {
        errorMsg = 'OCR 服务鉴权失败，请联系开发者检查服务配置';
      } else if (result.errorCode === 'PROXY_SERVER_ERROR') {
        errorMsg = result.message.length > 0 ? result.message : 'OCR 服务暂时不可用，请稍后重试或手动输入';
      } else if (result.errorCode === 'PROXY_EMPTY_RESULT') {
        errorMsg = '未识别到文字，请换一张更清晰的图片或手动输入';
      } else {
        errorMsg = result.message.length > 0 ? result.message : 'OCR 识别失败，请稍后重试或手动输入';
      }
      AlertDialog.show({
        message: errorMsg,
        confirm: { value: '确定', action: (): void => {} },
      });
    }
  }

  // 读取图片文件并转为 Base64 data URL
  // 优先压缩（1600px + JPEG 85 → 通常 < 200KB），压缩失败回退原始文件读取
  private async readImageAsBase64(uri: string): Promise<string | null> {
    // 优先尝试 ImageCompressor 压缩（fd 路径，兼容相册 Picker 返回的 file://media/... URI）
    let compressFd: fileIo.File | null = null;
    try {
      compressFd = await fileIo.open(uri, fileIo.OpenMode.READ_ONLY);
      const compressedBuf: ArrayBuffer = await ImageCompressor.compressFromFd(compressFd.fd);
      const sizeKB: number = Math.round(compressedBuf.byteLength / 1024);
      if (sizeKB > 200) {
        promptAction.showToast({ message: `压缩后图片仍较大 (${sizeKB}KB)，可能影响传输速度`, duration: 3000 });
      }
      return ImageCompressor.encodeAsDataUrl(compressedBuf);
    } catch {
      // 压缩失败 → 回退原始文件读取
    } finally {
      if (compressFd !== null) {
        await fileIo.close(compressFd);
      }
    }

    // ---- 回退路径：直接读文件字节 + base64 编码 ----
    let file: fileIo.File | null = null;
    try {
      const stat: fileIo.Stat = await fileIo.stat(uri);
      if (stat.size > this.MAX_IMAGE_SIZE) {
        AlertDialog.show({
          message: '图片过大，请选择较小图片或截图后重试',
          confirm: { value: '确定', action: (): void => {} },
        });
        return null;
      }

      file = await fileIo.open(uri, fileIo.OpenMode.READ_ONLY);
      const buf: ArrayBuffer = new ArrayBuffer(stat.size);
      const readLen: number = await fileIo.read(file.fd, buf);

      if (readLen <= 0) {
        AlertDialog.show({
          message: '图片读取失败，请重试',
          confirm: { value: '确定', action: (): void => {} },
        });
        return null;
      }

      const uint8Arr = new Uint8Array(buf, 0, readLen);
      const mimeType: string | null = this.detectMimeType(uint8Arr);
      if (mimeType === null) {
        AlertDialog.show({
          message: '图片格式暂不支持',
          confirm: { value: '确定', action: (): void => {} },
        });
        return null;
      }

      const helper = new util.Base64Helper();
      const b64: string = helper.encodeToStringSync(uint8Arr);
      return `data:${mimeType};base64,${b64}`;
    } catch {
      AlertDialog.show({
        message: '图片读取失败，请重试',
        confirm: { value: '确定', action: (): void => {} },
      });
      return null;
    } finally {
      if (file !== null) {
        await fileIo.close(file);
      }
    }
  }

  // 基于文件头字节检测图片 MIME 类型
  private detectMimeType(header: Uint8Array): string | null {
    if (header.length < 4) {
      return null;
    }
    // JPEG: FF D8 FF
    if (header[0] === 0xFF && header[1] === 0xD8 && header[2] === 0xFF) {
      return 'image/jpeg';
    }
    // PNG: 89 50 4E 47
    if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4E && header[3] === 0x47) {
      return 'image/png';
    }
    // WebP: RIFF .... WEBP
    if (header.length >= 12 &&
      header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46 &&
      header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50) {
      return 'image/webp';
    }
    return null;
  }

  build() {
    Stack() {
      Column() {
        // 主内容区域 — 根据 currentTabIndex 切换，不触发页面滑动
        Column() {
          if (this.currentTabIndex === 0) {
            RecipeListPage({
              themeTokens: $themeTokens,
              isDark: $isDark,
              recipes: this.recipes,
              tags: this.tags,
              activeTagId: this.selectedTagId,
              onRecipeClick: (recipe: Recipe) => { this.handleRecipeClick(recipe); },
              onSearch: (query: string) => { this.handleSearch(query); },
              onFilterByTag: (tagId: string) => { this.handleFilterByTag(tagId); },
            })
          } else {
            ProfilePage({
              themeTokens: $themeTokens,
              isDark: $isDark,
              themeMode: $themeMode,
            })
          }
        }
        .layoutWeight(1)
        .width('100%')

        // 自定义底部导航栏 — + 是独立动作，不是 TabContent
        Row() {
          this.bottomTabItem($r('app.media.ic_recipe_book'), '配方', 0)
          this.plusActionItem()
          this.bottomTabItem($r('app.media.ic_profile_user'), '我的', 1)
        }
        .width('100%')
        .height(56)
        .backgroundColor(this.themeTokens.bgColor)
        .border({
          width: { top: 1 },
          color: this.themeTokens.dividerColor,
          style: BorderStyle.Solid,
        })
      }
      .width('100%')
      .height('100%')

      // Add recipe panel overlay — only render when active
      if (this.showAddPanel) {
        AddRecipePanel({
          themeTokens: $themeTokens,
          isShowing: this.showAddPanel,
          onManualInput: () => { this.handleManualInput(); },
          onCamera: () => { this.handleCamera(); },
          onAlbum: () => { this.handleAlbum(); },
          onCancel: () => { this.handleCancelPanel(); },
        })
      }

      // OCR 识别 loading 遮罩 — isImporting 在用户选图/拍照完成后才置 true
      if (this.isImporting) {
        Column() {
          LoadingProgress().width(32).height(32)
          Text('正在识别...')
            .fontSize(14)
            .fontColor('#FFFFFF')
            .margin({ top: 12 })
        }
        .width('100%')
        .height('100%')
        .backgroundColor('#99000000')
        .justifyContent(FlexAlign.Center)
        .alignItems(HorizontalAlign.Center)
      }
    }
    .width('100%')
    .height('100%')
  }

  @Builder
  bottomTabItem(iconResource: Resource, label: string, index: number) {
    Column() {
      Image(iconResource)
        .width(24)
        .height(24)
        .fillColor(this.currentTabIndex === index ? this.themeTokens.accentColor : this.themeTokens.textSecondary)
      Text(label)
        .fontSize(10)
        .fontColor(this.currentTabIndex === index ? this.themeTokens.accentColor : this.themeTokens.textSecondary)
    }
    .layoutWeight(1)
    .padding({ top: 6, bottom: 6 })
    .onClick(() => {
      this.currentTabIndex = index;
    })
  }

  @Builder
  plusActionItem() {
    Column() {
      // 主按钮圆角矩形背景 + 白色加号
      Row() {
        Image($r('app.media.ic_add'))
          .width(24)
          .height(24)
          .fillColor('#FFFFFF')
      }
      .width(56)
      .height(44)
      .backgroundColor(this.themeTokens.accentColor)
      .borderRadius(14)
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)
    }
    .layoutWeight(1)
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .onClick(() => {
      this.handlePlusAction();
    })
  }
}
