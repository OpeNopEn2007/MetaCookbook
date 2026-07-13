// OcrMode：OCR 调用模式
// 'direct' — 历史模式：客户端持有第三方厂商 API Key，直连厂商 API（已废弃）
// 'proxy'  — 当前主路径：客户端通过 AGC Cloud Functions SDK 调云函数
export type OcrMode = 'direct' | 'proxy';

// OcrProviderConfig：OCR 提供方运行时配置
//
// Phase 06b 决策（2026-06-08）：AGC Cloud Functions SDK 调函数
// 客户端不持有任何 OCR 配置：AGC trigger 标识 hardcode 在 ProxyOcrProvider 中
// SDK 根据 agconnect-services.json 自动拼 URL + 鉴权
export interface OcrProviderConfig {
  // 保留为空 interface，签名兼容（ProxyOcrProvider.resolveTriggerName 忽略 config）
}

// OcrRequest：OCR 识别请求
// 封装输入图片和提供方配置，由调用方构造后传入 OcrProvider.recognizeImage
export interface OcrRequest {
  imageBase64Url: string;
  config: OcrProviderConfig;
}
