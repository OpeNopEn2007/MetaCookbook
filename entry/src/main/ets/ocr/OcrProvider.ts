import { OcrResult } from '../models/OcrResult';
import { OcrRequest, OcrProviderConfig } from './OcrTypes';

// OcrProvider 定义 OCR 提供方的统一接口
// 每个 OCR 提供方或后端代理实现此接口
// 调用方通过 OcrProviderFactory 获取实例，不直接依赖具体实现
export interface OcrProvider {
  // 提供方标识名，用于工厂映射和结果溯源
  readonly providerName: string;

  // 识别图片中的文字
  recognizeImage(request: OcrRequest): Promise<OcrResult>;

  // 测试连接：验证后端代理与 OCR 服务可用性
  testConnection(config: OcrProviderConfig): Promise<OcrResult>;
}
