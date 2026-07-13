// index.ts — MetaCookbook OCR 代理后端入口（AGC Node.js 内置 Runtime 适配）
//
// 此文件是 AGC Cloud Functions Node.js 20.x 内置 runtime 的入口。
// 不再使用 http.createServer + Express-style router。
// 改为 AGC 期望的模块导出形式：
//   module.exports.myHandler = async (event, context, callback, logger) => { ... }
//
// AGC 控制台"函数入口"字段填：
//   handler.myHandler
//
// 调用链：
//   客户端 → AGC HTTP trigger → 本 handler → 百度 OCR accurate_basic
//
// 双形态兼容：
//   形态 1 — AGC 控制台"测试"页：event 是整个 OCR payload（含 imageBase64/features/routing）
//   形态 2 — 真实 HTTP trigger：event = { body, httpMethod, path, headers }
//
// 路由：
//   POST /v1/ocr     → handleOcr → baiduOcrProvider.recognize()
//   GET  /v1/health  → handleHealth → 200 + { status: 'ok', version: '…' }
//   POST /v1/health  → 同上（兼容客户端 testConnection POST 行为）
//   直投 payload     → 自动识别为 OCR 请求（不依赖 httpMethod + path）

import { OcrProxyResponse, OcrProxyHealthResponse } from './contracts';
import { ProxyError, proxyErrorToResponseBody, wrapUnknownError } from './errors';
import { handleOcr } from './handlers/ocr';
import { handleHealth } from './handlers/health';

/** 简单 logger 接口定义（与 AGC 注入的 logger 对齐） */
interface Logger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
}

// ---- 解析 event（双形态兼容） ----
//
// 形态 1 — AGC 控制台"测试"页：event 就是整个 OCR payload
//   特征：顶层含 imageBase64 / features / routing 字段
//   返回：直接返回 event 作为 payload
//
// 形态 2 — 真实 HTTP trigger：event = { body, httpMethod, path, headers }
//   event.body 可能为：
//     - string（最常见：AGT trigger 投递的 JSON 字符串）
//     - Buffer（Content-Type 为 application/octet-stream 时）
//     - object（已解析的 JSON，罕见但容错）
function parseEventBody(event: unknown): Record<string, unknown> {
  const evt: Record<string, unknown> = (event ?? {}) as Record<string, unknown>;

  // 形态 1: AGC 控制台"测试"页 — 整个 event 就是 payload
  if ('imageBase64' in evt || 'features' in evt || 'routing' in evt) {
    return evt;
  }

  // 形态 2: 真实 HTTP trigger — event.body 才是 payload
  const rawBody: unknown = evt.body;
  if (rawBody === undefined || rawBody === null) {
    return {};
  }
  if (Buffer.isBuffer(rawBody)) {
    const decoded: string = (rawBody as Buffer).toString('utf-8');
    if (decoded.trim().length === 0) {
      return {};
    }
    return JSON.parse(decoded);
  }
  if (typeof rawBody === 'string') {
    if (rawBody.trim().length === 0) {
      return {};
    }
    return JSON.parse(rawBody);
  }

  // 已经是 object，直接返回
  return rawBody as Record<string, unknown>;
}

// ---- 构造 AGC callback 响应 ----
// Phase 06b (2026-06-08) — AGC HarmonyOS SDK (agconnect.function().wrap().call().getValue())
// 期望 callback 第二参数是业务对象本身（不包装 statusCode/body/headers）。
// AGC HTTP trigger 模式下 AGC 会把 callback 第二参数自动 JSON 化作为 HTTP body。
// AGC SDK 模式下 SDK 把 callback 第二参数作为 getValue() 返回值。
// 验证证据：hilog 显示 HTTP 200 + 214KB 响应，但 .getValue() 返回 null → 包装格式不对。
function buildResponse(_statusCode: number, body: object): object {
  return body;
}

// ---- handler — AGC Cloud Functions 入口 ----
//
// AGC 控制台"函数入口"字段填：handler.handler
//
// 参数：
//   event    — AGC HTTP trigger 投递的事件对象（含 body, httpMethod, path, headers）
//   context  — 运行时上下文
//   callback — 回调函数：callback(error, response)
//   logger   — AGC 注入的日志接口（必须使用，不要用 console.log）
//
// callback 签名：
//   callback(null, { statusCode, body, headers })  — 成功
//   callback(error)                                 — 失败
async function handler(
  event: unknown,
  _context: unknown,
  callback: (err: Error | null, result?: unknown) => void,
  logger: Logger
): Promise<void> {
  try {
    // 1. 解析 event.body / 直投 payload
    const evt: Record<string, unknown> = (event ?? {}) as Record<string, unknown>;
    let parsedBody: unknown;
    try {
      parsedBody = parseEventBody(event);
    } catch {
      logger.error('[index] 请求 body 不是合法 JSON');
      callback(
        null,
        buildResponse(400, {
          error: 'BAD_REQUEST',
          message: '请求 body 不是合法 JSON',
        })
      );
      return;
    }

    // 2. 路由：基于 event 形态 + method
    const isDirectPayload: boolean =
      'imageBase64' in (parsedBody as Record<string, unknown>) ||
      'features' in (parsedBody as Record<string, unknown>) ||
      'routing' in (parsedBody as Record<string, unknown>);
    const method: string = ((evt.httpMethod as string) ?? 'POST').toUpperCase();
    const path: string = (evt.path as string) ?? '/';

    // 形态 1: AGC 测试页（直投 payload）→ 一律走 OCR
    if (isDirectPayload) {
      const ocrResult: OcrProxyResponse = await handleOcr(parsedBody, logger);
      callback(null, buildResponse(200, ocrResult));
      return;
    }

    // 形态 2: 真实 HTTP trigger（带 httpMethod + path）
    // ---- GET /v1/health 或 / 或 '' ----
    if (method === 'GET' && (path === '/v1/health' || path === '/' || path === '')) {
      const response: OcrProxyHealthResponse = handleHealth(logger);
      callback(null, buildResponse(200, response));
      return;
    }
    // ---- POST /v1/health 或 / 或 ''（兼容 testConnection POST 行为） ----
    if (method === 'POST' && (path === '/v1/health' || path === '/' || path === '')) {
      const response: OcrProxyHealthResponse = handleHealth(logger);
      callback(null, buildResponse(200, response));
      return;
    }
    // ---- POST /v1/ocr ----
    if (method === 'POST' && path === '/v1/ocr') {
      const ocrResult: OcrProxyResponse = await handleOcr(parsedBody, logger);
      callback(null, buildResponse(200, ocrResult));
      return;
    }

    // ---- 404 ----
    logger.warn(`[index] 路由不存在: ${method} ${path}`);
    callback(
      null,
      buildResponse(404, {
        error: 'NOT_FOUND',
        message: `路由不存在: ${method} ${path}`,
      })
    );
  } catch (err: unknown) {
    // 兜底错误处理
    const proxyErr: ProxyError = wrapUnknownError(err);
    logger.error(`[index] 未捕获错误: ${proxyErr.code} ${proxyErr.errorMessage}`);
    callback(null, buildResponse(proxyErr.httpStatus || 500, proxyErrorToResponseBody(proxyErr)));
  }
}

module.exports.handler = handler;
