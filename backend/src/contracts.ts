// contracts.ts — 后端侧 TypeScript 接口
// 与客户端 entry/src/main/ets/ocr/OcrProxyContract.ts 严格对齐
// 后端不引入 ArkTS 类型，使用等效 TypeScript 接口

// OcrProxyFeatureFlags：客户端向代理声明需要的能力
export interface OcrProxyFeatureFlags {
  layout: boolean;
  table: boolean;
  handwriting: boolean;
  formula: boolean;
}

// OcrProxyRoutingHint：客户端向代理声明的路由偏好
export interface OcrProxyRoutingHint {
  strategy: string;     // 'auto' | 'cost_first' | 'accuracy_first'
  providerHint: string; // 当前 MVP 可选：'' | 'baidu'
}

// OcrProxyRequest：客户端发往代理的 OCR 识别请求
// imageBase64 和 imageUrl 二选一，调用方必须提供至少一个
export interface OcrProxyRequest {
  imageBase64?: string;
  imageUrl?: string;
  features: OcrProxyFeatureFlags;
  routing: OcrProxyRoutingHint;
}

// OcrProxyBlock：代理返回的单块识别结果
export interface OcrProxyBlock {
  type: string;  // 'text' | 'table' | 'formula' | 'stamp' | 'unknown'
  text: string;
}

// OcrProxyPage：代理返回的单页结果
export interface OcrProxyPage {
  page: number;
  blocks: OcrProxyBlock[];
}

// OcrProxyResponse：代理返回的 OCR 识别结果
export interface OcrProxyResponse {
  requestId: string;
  provider: string;
  model: string;
  status: string;       // 'ok' | 'partial' | 'error'
  text: string;
  pages: OcrProxyPage[];
  warnings: string[];
}

// OcrProxyHealthResponse：代理健康检查响应
export interface OcrProxyHealthResponse {
  status: string;   // 'ok' | 'degraded' | 'down'
  version: string;
}

// OcrProxyErrorResponse：代理统一错误响应
export interface OcrProxyErrorResponse {
  error: string;
  message: string;
}
