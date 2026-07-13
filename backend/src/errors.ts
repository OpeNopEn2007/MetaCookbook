// errors.ts — 后端代理错误码分层与工厂方法
//
// 错误分层：
//   Layer 1 — 客户端请求错误（4xx）
//   Layer 2 — 代理内部错误（5xx）
//   Layer 3 — 下游 OCR provider 错误（5xx, 代理转发失败）
//
// 所有错误返回均使用 OcrProxyErrorResponse 结构，与客户端 contract 对齐

import { OcrProxyErrorResponse } from './contracts';

// 错误码枚举
export enum ProxyErrorCode {
  // 4xx — 客户端错误
  MISSING_IMAGE = 'MISSING_IMAGE',
  INVALID_IMAGE = 'INVALID_IMAGE',
  IMAGE_TOO_LARGE = 'IMAGE_TOO_LARGE',
  AUTH_FAILED = 'AUTH_FAILED',
  // 5xx — 代理内部错误
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  // 5xx — 下游 provider 错误
  DOWNSTREAM_UNAVAILABLE = 'DOWNSTREAM_UNAVAILABLE',
  DOWNSTREAM_TIMEOUT = 'DOWNSTREAM_TIMEOUT',
  DOWNSTREAM_ERROR = 'DOWNSTREAM_ERROR',
}

// 错误码到 HTTP 状态码的映射
const ERROR_HTTP_STATUS: Record<ProxyErrorCode, number> = {
  [ProxyErrorCode.MISSING_IMAGE]: 400,
  [ProxyErrorCode.INVALID_IMAGE]: 400,
  [ProxyErrorCode.IMAGE_TOO_LARGE]: 413,
  [ProxyErrorCode.AUTH_FAILED]: 401,
  [ProxyErrorCode.INTERNAL_ERROR]: 500,
  [ProxyErrorCode.DOWNSTREAM_UNAVAILABLE]: 502,
  [ProxyErrorCode.DOWNSTREAM_TIMEOUT]: 504,
  [ProxyErrorCode.DOWNSTREAM_ERROR]: 502,
};

// 错误码到用户可读消息的默认映射
const ERROR_DEFAULT_MESSAGE: Record<ProxyErrorCode, string> = {
  [ProxyErrorCode.MISSING_IMAGE]: '必须提供 imageBase64 或 imageUrl',
  [ProxyErrorCode.INVALID_IMAGE]: '图片数据无效，无法解码',
  [ProxyErrorCode.IMAGE_TOO_LARGE]: '图片尺寸超过代理服务限制',
  [ProxyErrorCode.AUTH_FAILED]: '代理鉴权失败',
  [ProxyErrorCode.INTERNAL_ERROR]: '代理服务内部错误',
  [ProxyErrorCode.DOWNSTREAM_UNAVAILABLE]: '下游 OCR 服务不可用',
  [ProxyErrorCode.DOWNSTREAM_TIMEOUT]: '下游 OCR 服务超时',
  [ProxyErrorCode.DOWNSTREAM_ERROR]: '下游 OCR 服务返回异常',
};

// ProxyError：结构化错误对象
export class ProxyError extends Error {
  readonly code: ProxyErrorCode;
  readonly httpStatus: number;
  readonly errorMessage: string;

  constructor(code: ProxyErrorCode, message?: string) {
    super(message ?? ERROR_DEFAULT_MESSAGE[code]);
    this.code = code;
    this.httpStatus = ERROR_HTTP_STATUS[code];
    this.errorMessage = message ?? ERROR_DEFAULT_MESSAGE[code];
  }
}

// 将 ProxyError 转换为 OcrProxyErrorResponse JSON 对象
export function proxyErrorToResponseBody(err: ProxyError): OcrProxyErrorResponse {
  return {
    error: err.code,
    message: err.errorMessage,
  };
}

// 将未知错误包装为 ProxyError（兜底）
export function wrapUnknownError(err: unknown): ProxyError {
  if (err instanceof ProxyError) {
    return err;
  }
  const message: string = err instanceof Error ? err.message : String(err);
  return new ProxyError(ProxyErrorCode.INTERNAL_ERROR, message);
}
