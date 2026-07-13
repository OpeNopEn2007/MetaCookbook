// OcrProxyContract：客户端 ↔ Serverless 代理的 API 契约定义
//
// 状态：活跃类型文件，用于客户端 ↔ 自有后端代理的 OCR API 契约。
//       当前 MVP 主路径：OcrProviderConfig (proxyUrl) + OcrRequest → ProxyOcrProvider → 后端 /v1/ocr。
//
// 设计依据：
//   - docs/reference/archive/ocr-backend-proxy-options-chatgpt-2026-06-02.md
//   - 代理职责：接收客户端 base64/URL → 转发到下游 OCR 厂商 → 归一化结果 → 返回统一格式
//   - 代理不暴露厂商密钥给客户端，不暴露厂商端点给客户端

// OcrProxyFeatureFlags：客户端向代理声明需要的能力
// 代理根据 features 路由到不同下游厂商（如表格 → 百度表格 V2，手写 → 腾讯高精度）
export interface OcrProxyFeatureFlags {
  layout: boolean;
  table: boolean;
  handwriting: boolean;
  formula: boolean;
}

// OcrProxyRoutingHint：客户端向代理声明的路由偏好
// strategy 为 'auto' 时由代理自动选择最优厂商
export interface OcrProxyRoutingHint {
  strategy: string;   // 'auto' | 'cost_first' | 'accuracy_first'
  providerHint: string; // 当前 MVP 可选：'' | 'baidu'
}

// OcrProxyRequest：客户端发往代理的 OCR 识别请求
// 与当前 OcrRequest 的区别：
//   - 不含厂商 apiKey/baseUrl（代理服务端持有）
//   - 可选 features 和 routing，让代理做智能路由
//   - imageBase64 和 imageUrl 二选一，由调用方根据图片大小决定：
//     * 小图（建议 ≤ 3MB）：填 imageBase64，走客户端直传
//     * 大图：先上传到对象存储拿到签名 URL，再填 imageUrl
//   - 约束：两个字段均为可选，但调用方必须二选一
//     代理服务端收到空 body 时会返回 400 missing_image
export interface OcrProxyRequest {
  imageBase64?: string;
  imageUrl?: string;
  features: OcrProxyFeatureFlags;
  routing: OcrProxyRoutingHint;
}

// OcrProxyBlock：代理返回的单块识别结果
// 代理将不同厂商的原始返回统一映射为此结构
export interface OcrProxyBlock {
  type: string;     // 'text' | 'table' | 'formula' | 'stamp' | 'unknown'
  text: string;
}

// OcrProxyPage：代理返回的单页结果
export interface OcrProxyPage {
  page: number;
  blocks: OcrProxyBlock[];
}

// OcrProxyResponse：代理返回的 OCR 识别结果
// 目标是与当前客户端 OcrResult 保持可映射关系：
//   OcrProxyResponse.text → OcrResult.text
//   OcrProxyResponse.status → 映射为 OcrResult.success
//   OcrProxyResponse.provider → OcrResult.provider
export interface OcrProxyResponse {
  requestId: string;
  provider: string;
  model: string;
  status: string;           // 'ok' | 'partial' | 'error'
  text: string;
  pages: OcrProxyPage[];
  warnings: string[];
}

// OcrProxyHealthResponse：代理健康检查响应
// GET /v1/health 返回，用于客户端验证代理可用性
export interface OcrProxyHealthResponse {
  status: string;  // 'ok' | 'degraded' | 'down'
  version: string;
}

// OcrProxyProviderListResponse：代理支持的 OCR 厂商列表
// GET /v1/providers 返回，用于客户端展示和管理
export interface OcrProxyProviderListResponse {
  providers: string[];
}

// OcrProxyErrorResponse：代理统一错误响应
// 代理在以下情况返回此结构：
//   - 400: 缺少图片数据
//   - 401: 鉴权失败
//   - 413: 图片过大
//   - 429: 下游厂商限流
//   - 502: 下游厂商不可用
//   - 504: 下游厂商超时
export interface OcrProxyErrorResponse {
  error: string;
  message: string;
}
