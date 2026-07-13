import { OcrProvider } from './OcrProvider';
import { ProxyOcrProvider } from './providers/ProxyOcrProvider';

// OcrProviderFactory 按 providerName 返回对应 OcrProvider 实现
// 当前 MVP 主路径：'proxy' → ProxyOcrProvider → 自有后端 → 百度 OCR accurate_basic
export class OcrProviderFactory {
  // 根据提供方名称获取对应的 OcrProvider 实例
  // providerName 可选值：
  //   'proxy' — 当前默认主路径，通过自有后端代理调用百度 OCR
  static getProvider(providerName: string): OcrProvider {
    if (providerName === 'proxy') {
      return ProxyOcrProvider.getInstance();
    }
    // 未知 providerName 回退到 proxy 主路径
    return ProxyOcrProvider.getInstance();
  }
}
