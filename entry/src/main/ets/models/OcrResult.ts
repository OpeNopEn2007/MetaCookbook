// OCR 识别结果，统一返回结构
// 成功和失败都使用此结构，通过 success 字段区分

export interface OcrResult {
  success: boolean;
  text: string;
  provider: string;
  model: string;
  errorCode: string;
  message: string;
}

// 工厂方法：创建成功结果
// provider 默认 'proxy'，当前主路径为客户端 → 自有后端 → 百度 OCR
export function createOcrSuccessResult(text: string, model: string, provider?: string): OcrResult {
  return {
    success: true,
    text: text,
    provider: provider ?? 'proxy',
    model: model,
    errorCode: '',
    message: '',
  };
}

// 工厂方法：创建失败结果
// provider 默认 'proxy'，当前主路径为客户端 → 自有后端 → 百度 OCR
export function createOcrErrorResult(errorCode: string, message: string, provider?: string): OcrResult {
  return {
    success: false,
    text: '',
    provider: provider ?? 'proxy',
    model: '',
    errorCode: errorCode,
    message: message,
  };
}
