// services/baiduOcrProvider.ts — 百度智能云 OCR accurate_basic provider
//
// 职责：
//   1. 从环境变量读取 BAIDU_OCR_API_KEY / BAIDU_OCR_SECRET_KEY
//   2. 通过 OAuth client_credentials 获取 access_token（缓存到模块级变量）
//   3. 记录 expires_in，提前 1 天自动 refresh
//   4. 调用 POST https://aip.baidubce.com/rest/2.0/ocr/v1/accurate_basic
//   5. 把 words_result[] 拼接成单字符串（\n 分隔）
//   6. 返回 OcrProxyResponse，与客户端 contract 严格对齐
//
// 安全约束：
//   - 不允许硬编码真实 AK/SK
//   - 不将 access_token 暴露到错误信息或日志
//   - 不把下游原始敏感响应直接暴露给前端

import * as https from 'node:https';
import { URL } from 'node:url';
import { OcrProxyResponse, OcrProxyRequest } from '../contracts';
import { ProxyError, ProxyErrorCode } from '../errors';

// ---- Token 缓存 ----

interface TokenCache {
  accessToken: string;
  expiresAt: number; // epoch ms，过期时间点
}

let tokenCache: TokenCache | null = null;

// 提前 1 天（86400000 ms）视为即将过期
const TOKEN_REFRESH_BEFORE_MS: number = 86400000;

// ---- 环境变量 ----

function readEnvApiKey(): string {
  const key: string | undefined = process.env['BAIDU_OCR_API_KEY'];
  if (!key || key.trim().length === 0) {
    throw new ProxyError(
      ProxyErrorCode.INTERNAL_ERROR,
      '百度 OCR API Key 未配置，请联系开发者检查后端环境变量 BAIDU_OCR_API_KEY',
    );
  }
  return key.trim();
}

function readEnvSecretKey(): string {
  const secret: string | undefined = process.env['BAIDU_OCR_SECRET_KEY'];
  if (!secret || secret.trim().length === 0) {
    throw new ProxyError(
      ProxyErrorCode.INTERNAL_ERROR,
      '百度 OCR Secret Key 未配置，请联系开发者检查后端环境变量 BAIDU_OCR_SECRET_KEY',
    );
  }
  return secret.trim();
}

// ---- HTTPS 请求辅助 ----

// 发起 HTTPS POST 请求（application/x-www-form-urlencoded）
function httpsPost(
  hostname: string,
  path: string,
  body: string,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<{ statusCode: number; body: string }> {
  return new Promise<{ statusCode: number; body: string }>(
    (resolve: (value: { statusCode: number; body: string }) => void,
     reject: (reason: Error) => void) => {
      const url = new URL(`https://${hostname}${path}`);
      const options: https.RequestOptions = {
        hostname: url.hostname,
        port: 443,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': String(Buffer.byteLength(body, 'utf-8')),
          ...headers,
        },
        timeout: timeoutMs,
      };

      const req = https.request(options, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });
        res.on('end', () => {
          const responseBody: string = Buffer.concat(chunks).toString('utf-8');
          resolve({ statusCode: res.statusCode ?? 500, body: responseBody });
        });
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error('HTTPS request timeout'));
      });

      req.on('error', (err: Error) => {
        reject(err);
      });

      req.write(body);
      req.end();
    },
  );
}

// ---- OAuth Token 获取 ----

interface BaiduTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

// 获取百度 access_token（client_credentials 模式）
async function fetchAccessToken(): Promise<TokenCache> {
  const apiKey: string = readEnvApiKey();
  const secretKey: string = readEnvSecretKey();

  const body: string =
    `grant_type=client_credentials` +
    `&client_id=${encodeURIComponent(apiKey)}` +
    `&client_secret=${encodeURIComponent(secretKey)}`;

  let result: { statusCode: number; body: string };
  try {
    result = await httpsPost(
      'aip.baidubce.com',
      '/oauth/2.0/token',
      body,
      {},
      15000,
    );
  } catch (err: unknown) {
    const message: string = err instanceof Error ? err.message : String(err);
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_UNAVAILABLE,
      `获取百度 OCR access_token 失败：${message}`,
    );
  }

  if (result.statusCode !== 200) {
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_ERROR,
      `百度 OAuth 服务返回异常状态 ${result.statusCode}`,
    );
  }

  let tokenData: BaiduTokenResponse;
  try {
    tokenData = JSON.parse(result.body) as BaiduTokenResponse;
  } catch {
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_ERROR,
      '百度 OAuth 服务返回格式异常',
    );
  }

  if (tokenData.error) {
    // 不把原始 error_description 暴露给前端（可能含 Key 信息）
    throw new ProxyError(
      ProxyErrorCode.INTERNAL_ERROR,
      '百度 OCR 鉴权配置无效，请联系开发者检查 AK/SK',
    );
  }

  if (!tokenData.access_token || !tokenData.expires_in) {
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_ERROR,
      '百度 OAuth 服务未返回有效 access_token',
    );
  }

  const expiresInMs: number = tokenData.expires_in * 1000;
  const now: number = Date.now();
  const expiresAt: number = now + expiresInMs;

  console.log(
    `[baidu-ocr] access_token 已获取，` +
    `有效期 ${tokenData.expires_in}s，` +
    `过期时间 ${new Date(expiresAt).toISOString()}`,
  );

  return {
    accessToken: tokenData.access_token,
    expiresAt: expiresAt,
  };
}

// 获取当前有效的 access_token（自动检查是否过期或即将过期）
async function getAccessToken(): Promise<string> {
  const now: number = Date.now();

  if (
    tokenCache !== null &&
    now < tokenCache.expiresAt - TOKEN_REFRESH_BEFORE_MS
  ) {
    return tokenCache.accessToken;
  }

  if (tokenCache !== null && now < tokenCache.expiresAt) {
    console.log('[baidu-ocr] access_token 即将过期，提前刷新');
  } else if (tokenCache !== null) {
    console.log('[baidu-ocr] access_token 已过期，重新获取');
  }

  tokenCache = await fetchAccessToken();
  return tokenCache.accessToken;
}

// ---- OCR 识别 ----

interface BaiduWordsResultItem {
  words: string;
}

interface BaiduOcrResponse {
  log_id?: number;
  words_result_num?: number;
  words_result?: BaiduWordsResultItem[];
  error_code?: number;
  error_msg?: string;
}

// recognize：调用百度 OCR accurate_basic 端点，返回 OcrProxyResponse
export async function recognize(request: OcrProxyRequest): Promise<OcrProxyResponse> {
  const requestId: string =
    `req_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

  // 获取图片数据（优先 imageBase64，其次 imageUrl）
  // 百度 OCR accurate_basic 支持两种输入方式：
  //   - image 字段：图片 base64 编码
  //   - url 字段：图片公开可访问 URL
  let imageParamName: string;
  let imageParamValue: string;
  if (request.imageBase64 && request.imageBase64.trim().length > 0) {
    imageParamName = 'image';
    imageParamValue = request.imageBase64.trim();
  } else if (request.imageUrl && request.imageUrl.trim().length > 0) {
    imageParamName = 'url';
    imageParamValue = request.imageUrl.trim();
  } else {
    throw new ProxyError(
      ProxyErrorCode.MISSING_IMAGE,
      '必须提供 imageBase64 或 imageUrl（至少一个非空）',
    );
  }

  // 获取 access_token
  let accessToken: string;
  try {
    accessToken = await getAccessToken();
  } catch (err: unknown) {
    if (err instanceof ProxyError) {
      throw err;
    }
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_UNAVAILABLE,
      '百度 OCR 鉴权服务不可用，请稍后重试',
    );
  }

  // 构造请求体（application/x-www-form-urlencoded）
  // 根据图片输入方式选择对应字段：image（base64）或 url（图片 URL）
  const requestBody: string =
    `${imageParamName}=${encodeURIComponent(imageParamValue)}` +
    `&language_type=CHN_ENG` +
    `&detect_direction=true` +
    `&detect_language=true` +
    `&probability=false`;

  console.log(
    `[baidu-ocr] requestId=${requestId} ` +
    `inputMode=${imageParamName === 'image' ? 'base64' : 'url'} ` +
    `${imageParamName === 'image' ? `imageLen=${imageParamValue.length}` : `urlLen=${imageParamValue.length}`} ` +
    `endpoint=accurate_basic`,
  );

  // 发起 HTTPS 请求
  let result: { statusCode: number; body: string };
  try {
    result = await httpsPost(
      'aip.baidubce.com',
      `/rest/2.0/ocr/v1/accurate_basic?access_token=${encodeURIComponent(accessToken)}`,
      requestBody,
      {},
      45000,
    );
  } catch (err: unknown) {
    const message: string = err instanceof Error ? err.message : String(err);
    if (message.includes('timeout') || message.includes('ETIMEDOUT')) {
      throw new ProxyError(
        ProxyErrorCode.DOWNSTREAM_TIMEOUT,
        '百度 OCR 服务响应超时，请稍后重试',
      );
    }
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_UNAVAILABLE,
      '百度 OCR 服务不可达，请稍后重试',
    );
  }

  // 检查 HTTP 状态码
  if (result.statusCode !== 200) {
    console.error(
      `[baidu-ocr] requestId=${requestId} ` +
      `HTTP ${result.statusCode}`,
    );
    if (result.statusCode === 401 || result.statusCode === 403) {
      throw new ProxyError(
        ProxyErrorCode.DOWNSTREAM_ERROR,
        '百度 OCR 鉴权失败，请联系开发者检查服务配置',
      );
    }
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_ERROR,
      `百度 OCR 服务返回异常状态 ${result.statusCode}`,
    );
  }

  // 解析响应
  let ocrData: BaiduOcrResponse;
  try {
    ocrData = JSON.parse(result.body) as BaiduOcrResponse;
  } catch {
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_ERROR,
      '百度 OCR 服务返回格式异常',
    );
  }

  // 检查百度业务错误码
  if (ocrData.error_code && ocrData.error_code !== 0) {
    console.error(
      `[baidu-ocr] requestId=${requestId} ` +
      `error_code=${ocrData.error_code} ` +
      `error_msg=${ocrData.error_msg ?? '(none)'}`,
    );

    // 常见错误码映射为用户可读消息（不泄露原始 error_msg）
    if (ocrData.error_code === 110 || ocrData.error_code === 111) {
      // access_token 过期或无效 → 清缓存后重试
      tokenCache = null;
      throw new ProxyError(
        ProxyErrorCode.DOWNSTREAM_ERROR,
        '百度 OCR 鉴权已过期，请稍后重试',
      );
    }
    if (ocrData.error_code === 17 || ocrData.error_code === 19) {
      throw new ProxyError(
        ProxyErrorCode.DOWNSTREAM_ERROR,
        '百度 OCR 服务调用超限，请稍后重试',
      );
    }
    throw new ProxyError(
      ProxyErrorCode.DOWNSTREAM_ERROR,
      '百度 OCR 识别失败，请稍后重试',
    );
  }

  // 拼接 words_result[] 为纯文本
  const wordsResult: BaiduWordsResultItem[] = ocrData.words_result ?? [];
  const text: string = wordsResult
    .map((item: BaiduWordsResultItem) => item.words)
    .join('\n');

  console.log(
    `[baidu-ocr] requestId=${requestId} ` +
    `success words_num=${wordsResult.length} ` +
    `textLen=${text.length}`,
  );

  return {
    requestId: requestId,
    provider: 'baidu',
    model: 'accurate_basic',
    status: 'ok',
    text: text,
    pages: [],
    warnings: [],
  };
}
