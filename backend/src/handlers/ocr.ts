// handlers/ocr.ts — POST /v1/ocr handler
// 职责：接收客户端 OcrProxyRequest，转发到百度 OCR accurate_basic，返回 OcrProxyResponse
//
// handler 分层结构：
//   1. 请求验证 — 检查 imageBase64 / imageUrl 是否提供（二选一）
//   2. 下游转发 — 调用 baiduOcrProvider.recognize()
//   3. 响应构造 — 返回统一的 OcrProxyResponse
//
// 此 handler 为纯函数形式，不依赖 Node.js HTTP req/res 对象。
// 由 index.ts（AGC 入口）解析 event.body 后调用。

import { OcrProxyRequest, OcrProxyResponse } from '../contracts';
import { ProxyError, ProxyErrorCode } from '../errors';
import { recognize as baiduRecognize } from '../services/baiduOcrProvider';

/** 验证 OcrProxyRequest：必须提供 imageBase64 或 imageUrl（至少一个非空） */
function validateOcrRequest(body: unknown): OcrProxyRequest {
  if (typeof body !== 'object' || body === null) {
    throw new ProxyError(ProxyErrorCode.MISSING_IMAGE, '请求 body 不能为空');
  }

  const req: OcrProxyRequest = body as OcrProxyRequest;
  const hasBase64: boolean =
    typeof req.imageBase64 === 'string' && req.imageBase64.trim().length > 0;
  const hasUrl: boolean =
    typeof req.imageUrl === 'string' && req.imageUrl.trim().length > 0;

  if (!hasBase64 && !hasUrl) {
    throw new ProxyError(
      ProxyErrorCode.MISSING_IMAGE,
      '必须提供 imageBase64 或 imageUrl（至少一个非空）',
    );
  }

  // 确保 features 和 routing 存在（客户端应总是发送）
  if (!req.features) {
    req.features = { layout: false, table: false, handwriting: false, formula: false };
  }
  if (!req.routing) {
    req.routing = { strategy: 'auto', providerHint: '' };
  }

  return req;
}

/**
 * handleOcr：处理 OCR 请求的纯函数
 *
 * @param body   已解析的请求 body（来自 event.body）
 * @param logger AGC 注入的日志接口
 * @returns OcrProxyResponse
 */
export async function handleOcr(
  body: unknown,
  logger: { info: (msg: string) => void; error: (msg: string) => void },
): Promise<OcrProxyResponse> {
  // Step 1: 请求验证
  const ocrRequest: OcrProxyRequest = validateOcrRequest(body);

  logger.info(
    `[ocr] strategy=${ocrRequest.routing.strategy} ` +
    `hasBase64=${typeof ocrRequest.imageBase64 === 'string' && ocrRequest.imageBase64.length > 0} ` +
    `hasUrl=${typeof ocrRequest.imageUrl === 'string' && ocrRequest.imageUrl.length > 0}`,
  );

  // Step 2: 下游 OCR provider 转发 — 百度 OCR accurate_basic
  const response: OcrProxyResponse = await baiduRecognize(ocrRequest);

  // Step 3: 返回结果
  return response;
}
