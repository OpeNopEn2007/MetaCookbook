// OCR 设置模型，用于持久化 OCR 相关配置。
//
// 2026-06-08 Phase 06b 决策：
//   - 客户端使用 AGC Cloud Functions SDK 调函数
//   - 仅存 1 字段：triggerName（AGC HTTP 触发器标识，如 "metacookbook-ocr-proxy-$latest"）
//   - URL 拼装、鉴权由 AGC SDK 根据 agconnect-services.json 自动处理
//   - 客户端不再持有 baseUrl / productId / clientId / clientSecret

export interface OcrSettings {
  triggerName: string;     // AGC HTTP 触发器标识（函数名-版本号）
}

// 云函数名不是凭证，可随源码发布；AGC 项目配置由开发者本地提供。
export const DEFAULT_OCR_SETTINGS: OcrSettings = {
  triggerName: 'metacookbook-ocr-proxy-$latest',
};
