// handlers/health.ts — /v1/health handler（纯函数）
// 职责：返回最小健康检查结构，供客户端 ProxyOcrProvider.testConnection() 调用
//
// 与客户端对齐：
//   - 客户端发送 POST /v1/health，body: { action: 'health' }
//   - 返回 OcrProxyHealthResponse: { status, version }
//   - 客户端期望 status === 'ok' 或 'degraded' 时为成功

import { OcrProxyHealthResponse } from '../contracts';

/** 后端代理版本号（与 package.json 保持同步） */
const BACKEND_VERSION: string = '0.1.0';

/**
 * handleHealth：处理健康检查的纯函数
 *
 * 当前返回 status: 'ok'，表示代理服务正常。
 * 如果未来接入下游 provider 健康检查，可在此处查询下游状态后决定返回 'degraded' 或 'down'。
 *
 * @param logger AGC 注入的日志接口
 * @returns OcrProxyHealthResponse
 */
export function handleHealth(
  logger: { info: (msg: string) => void },
): OcrProxyHealthResponse {
  logger.info('[health] 健康检查请求');

  return {
    status: 'ok',
    version: BACKEND_VERSION,
  };
}
