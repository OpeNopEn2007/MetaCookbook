import { OcrResult, createOcrSuccessResult, createOcrErrorResult } from '../../models/OcrResult';
import { OcrProvider } from '../OcrProvider';
import { OcrRequest, OcrProviderConfig } from '../OcrTypes';
import {
  OcrProxyRequest,
  OcrProxyResponse,
  OcrProxyHealthResponse,
  OcrProxyErrorResponse,
  OcrProxyFeatureFlags,
  OcrProxyRoutingHint,
} from '../OcrProxyContract';
import agconnect from '@hw-agconnect/api-ohos';
import '@hw-agconnect/core-ohos';
import '@hw-agconnect/function-ohos';
import { hilog } from '@kit.PerformanceAnalysisKit';

const DOMAIN = 0xA002;

// AGC Cloud Functions SDK 调用超时（毫秒）
const AGC_FUNCTION_TIMEOUT_MS: number = 30000;

// AGC Cloud Function HTTP 触发器标识（部署期硬编码）
// 部署到不同 AGC 环境时只改这一行，重新 build 即可。
// SDK 内部根据 agconnect-services.json 自动拼完整 URL + 自动鉴权。
const AGC_TRIGGER_NAME: string = 'metacookbook-ocr-proxy-$latest';

// AGC 本地模拟器 URL（Phase 06b 2026-06-08）
// 设为 null → 走真实 AGC 网关
// 设为 'http://10.0.2.2:18090' → SDK 走 FunctionLocalRequest 直连 host 上跑的 mock server
// （模拟器访问 host 用 10.0.2.2:<port>，不是 127.0.0.1）
// 部署到真机时改为 null 即可。
//
// 2026-06-09：尝试真实 AGC 链路失败（SDK 拼的 /agc/apigw/wisefunction/functions/<hash>/
// 路径跟 AGC 控制台提供的 trigger URL 不匹配，AGC 网关返回 200 + 空 body）。
// 决定回退到 mock server 路径，等 Phase 08 + 后续 phase 排查 AGC trigger 路由后再切回 null。
// 演示时启动 backend/scripts/start-mock-server.bat，跑通。
const AGC_EMULATOR_URL: string | null = 'http://10.0.2.2:18090';
// const AGC_EMULATOR_URL: string | null = null;

// ProxyOcrProvider 实现 OcrProvider 接口
// 主路径：AGC Cloud Functions SDK（agconnect.function().wrap().call()）
//
// 架构决策（Phase 06b 2026-06-08）：
//   - AGC trigger 标识 hardcode 在客户端代码（部署期修改 → 重新 build）
//   - AGC SDK 根据 agconnect-services.json 自动拼完整 URL + 自动鉴权
//   - 客户端零用户配置、零运行时配置
//   - 删除 http.HttpRequest 直连路径 / 删除 .env bootstrap / 删除 Preferences 持久化
//
// 错误映射：
//   - AGCFunctionException → AGC 函数错误（HTTP 触发器拒绝、函数报错等）
//   - AGCError → AGC SDK 内部错误
//   - 成功 → mapProxyResponseToOcrResult
export class ProxyOcrProvider implements OcrProvider {
  readonly providerName: string = 'proxy';
  private static instance: ProxyOcrProvider;

  static getInstance(): ProxyOcrProvider {
    if (!ProxyOcrProvider.instance) {
      ProxyOcrProvider.instance = new ProxyOcrProvider();
      // 一次性配置 emulator URL（如果指定）
      if (AGC_EMULATOR_URL !== null) {
        agconnect.function().useEmulator(AGC_EMULATOR_URL);
        hilog.info(DOMAIN, 'ProxyOCR', `useEmulator(${AGC_EMULATOR_URL}) configured`);
      }
    }
    return ProxyOcrProvider.instance;
  }

  // 从配置中提取 triggerName（Phase 06b：忽略配置，永远使用 hardcode）
  // 保留这个方法是为了兼容 OcrProviderConfig 形状；忽略 config 字段。
  private resolveTriggerName(_config: OcrProviderConfig): string {
    return AGC_TRIGGER_NAME;
  }

  // 将 client 端 OcrRequest 映射为代理侧 OcrProxyRequest
  // 剥离 data URL 前缀，发送纯 base64；
  // features 和 routing 使用最小默认值，不干预代理路由决策
  private buildProxyRequest(request: OcrRequest): OcrProxyRequest {
    let imageBase64: string = request.imageBase64Url;
    const commaIndex: number = imageBase64.indexOf(',');
    if (commaIndex >= 0) {
      imageBase64 = imageBase64.substring(commaIndex + 1);
    }

    const features: OcrProxyFeatureFlags = {
      layout: false,
      table: false,
      handwriting: false,
      formula: false,
    };

    const routing: OcrProxyRoutingHint = {
      strategy: 'auto',
      providerHint: '',
    };

    return {
      imageBase64: imageBase64,
      features: features,
      routing: routing,
    };
  }

  // 将代理成功响应映射为客户端 OcrResult
  private mapProxyResponseToOcrResult(response: OcrProxyResponse): OcrResult {
    if (response.status === 'ok' || response.status === 'partial') {
      if (response.text.length > 0) {
        return createOcrSuccessResult(
          response.text,
          response.model,
          response.provider,
        );
      }
      return createOcrErrorResult(
        'PROXY_EMPTY_RESULT',
        '代理服务未返回识别文本',
        'proxy',
      );
    }
    return createOcrErrorResult(
      'PROXY_SERVER_ERROR',
      `代理服务返回异常状态: ${response.status}`,
      'proxy',
    );
  }

  // OCR 识别：通过 AGC Cloud Functions SDK 调 AGC HTTP trigger
  //
  // 调用链：
  //   agconnect.function().wrap(triggerName).call(reqBody).getValue()
  //   → AGC HTTP trigger → Node.js runtime → 百度 OCR accurate_basic
  //
  // AGC SDK 自动从 agconnect-services.json 读取：
  //   - agcgw.url（如 connect-drcn.dbankcloud.cn）
  //   - client.client_id / client_secret / api_key
  //   - 内部 OAuth 鉴权（Bearer Token）
  //   - 拼完整 URL
  //
  // 函数名随源码发布；AGC 项目标识与鉴权信息只来自本地
  // entry/src/main/resources/rawfile/agconnect-services.json。
  async recognizeImage(request: OcrRequest): Promise<OcrResult> {
    const triggerName: string = this.resolveTriggerName(request.config);
    hilog.info(DOMAIN, 'ProxyOCR', `recognizeImage start, trigger=${triggerName}`);

    const proxyRequest: OcrProxyRequest = this.buildProxyRequest(request);

    try {
      hilog.info(DOMAIN, 'ProxyOCR', `agconnect.function().wrap(${triggerName}).call(...)`);
      const functionCallable = agconnect.function().wrap(triggerName);
      functionCallable.timeout = AGC_FUNCTION_TIMEOUT_MS;
      const functionResult = await functionCallable.call(proxyRequest);
      hilog.info(DOMAIN, 'ProxyOCR', `call returned, getting value`);

      // 探针（2026-06-08 Phase 06b）：完整 dump FunctionResult 全部信息
      // 通过 (as any) 访问 ret 字段（types/d.ts 未暴露 getRet()）
      const frAsAny: any = functionResult as any;
      const retObj: any = frAsAny.ret;
      let retCode: number = -1;
      let retMsg: string = 'no-ret';
      try {
        if (retObj && typeof retObj.getCode === 'function') {
          retCode = retObj.getCode();
          retMsg = typeof retObj.getMsg === 'function' ? retObj.getMsg() : String(retObj.msg ?? 'no-msg');
        }
      } catch (retErr) {
        retMsg = `retErr=${String(retErr)}`;
      }
      hilog.info(DOMAIN, 'ProxyOCR', `FunctionResult.ret: code=${retCode} msg=${retMsg}`);

      // 探针：FunctionResult 全部 own enumerable 属性
      try {
        const allKeys: string[] = Object.keys(frAsAny);
        const ownProps: string[] = [];
        for (const k of allKeys) {
          try {
            const v: any = frAsAny[k];
            const t: string = v === null ? 'null' : typeof v;
            let preview: string = '';
            if (typeof v === 'string') { preview = `str[len=${v.length}]="${v.substring(0, 100)}"`; }
            else if (typeof v === 'object') { preview = `obj[keys=${Object.keys(v).join(',')}]`; }
            else { preview = String(v); }
            ownProps.push(`${k}=${t}:${preview}`);
          } catch (innerErr) {
            ownProps.push(`${k}=<access-err>`);
          }
        }
        hilog.info(DOMAIN, 'ProxyOCR', `FunctionResult ownProps: ${ownProps.join('; ')}`);
      } catch (propsErr) {
        hilog.error(DOMAIN, 'ProxyOCR', `dump ownProps err: ${String(propsErr)}`);
      }

      // 探针：responseBody 私有字段直读
      try {
        const responseBody: any = frAsAny.responseBody;
        const rbType: string = responseBody === null ? 'null' : typeof responseBody;
        let rbPreview: string = '';
        if (responseBody === null || responseBody === undefined) {
          rbPreview = 'NULL/UNDEFINED';
        } else if (typeof responseBody === 'string') {
          rbPreview = `str[len=${(responseBody as string).length}]="${(responseBody as string).substring(0, 200)}"`;
        } else {
          rbPreview = `JSON=${JSON.stringify(responseBody).substring(0, 500)}`;
        }
        hilog.info(DOMAIN, 'ProxyOCR', `FunctionResult.responseBody direct: type=${rbType} value=${rbPreview}`);
      } catch (rbErr) {
        hilog.error(DOMAIN, 'ProxyOCR', `dump responseBody err: ${String(rbErr)}`);
      }

      const rawValue: Object | null = functionResult.getValue() as Object | null;
      const rawType: string = rawValue === null ? 'null' : typeof rawValue;
      let rawDump: string = 'undefined';
      if (rawValue !== null && rawValue !== undefined) {
        try {
          if (typeof rawValue === 'string') {
            rawDump = `string[len=${(rawValue as string).length}] first200=${(rawValue as string).substring(0, 200)}`;
          } else {
            rawDump = `${rawType}[keys=${Object.keys(rawValue as object).join(',')}] JSON=${JSON.stringify(rawValue).substring(0, 500)}`;
          }
        } catch (dumpErr) {
          rawDump = `dumpErr=${String(dumpErr)}`;
        }
      }
      hilog.info(DOMAIN, 'ProxyOCR', `FunctionResult.getValue() type=${rawType} dump=${rawDump}`);
      let proxyResponse: OcrProxyResponse | null = null;

      if (rawValue === null || rawValue === undefined) {
        hilog.error(DOMAIN, 'ProxyOCR', `getValue() returned null/undefined (rawType=${rawType})`);
        return createOcrErrorResult(
          'PROXY_NETWORK_FAILED',
          'AGC 云函数返回空（getValue()=null，可能后端未响应或 callback 格式不匹配）',
          'proxy',
        );
      }

      // 形式 1: 直接业务对象 { status: 'ok', text: '...', ... }
      const anyVal = rawValue as Record<string, unknown>;
      if (typeof anyVal['status'] === 'string') {
        proxyResponse = rawValue as OcrProxyResponse;
        hilog.info(DOMAIN, 'ProxyOCR', `format=direct, status=${proxyResponse.status}`);
      }
      // 形式 2: AGC HTTP trigger 包装 { statusCode, body: string, headers }
      else if (typeof anyVal['body'] === 'string') {
        try {
          proxyResponse = JSON.parse(anyVal['body'] as string) as OcrProxyResponse;
          hilog.info(DOMAIN, 'ProxyOCR', `format=wrapped, parsed body.status=${proxyResponse.status}`);
        } catch (parseErr) {
          hilog.error(DOMAIN, 'ProxyOCR', `format=wrapped but body not JSON: ${anyVal['body']}`);
        }
      }
      // 形式 3: body 已经是对象
      else if (typeof anyVal['body'] === 'object' && anyVal['body'] !== null) {
        proxyResponse = anyVal['body'] as OcrProxyResponse;
        hilog.info(DOMAIN, 'ProxyOCR', `format=body-object, status=${proxyResponse.status}`);
      }
      // 形式 4: 整个 rawValue 是字符串
      else if (typeof rawValue === 'string') {
        try {
          proxyResponse = JSON.parse(rawValue) as OcrProxyResponse;
          hilog.info(DOMAIN, 'ProxyOCR', `format=string-json, status=${proxyResponse.status}`);
        } catch (_) {
          hilog.error(DOMAIN, 'ProxyOCR', `rawValue is string but not JSON: ${rawValue}`);
        }
      }

      if (proxyResponse === null) {
        hilog.error(DOMAIN, 'ProxyOCR', `unknown response format, rawValue keys: ${Object.keys(anyVal).join(',')}`);
        return createOcrErrorResult(
          'PROXY_SERVER_ERROR',
          `AGC 云函数返回格式未识别（keys=${Object.keys(anyVal).join(',')}）`,
          'proxy',
        );
      }

      hilog.info(DOMAIN, 'ProxyOCR', `getValue ok, status=${proxyResponse.status} textLen=${proxyResponse.text?.length || 0}`);
      return this.mapProxyResponseToOcrResult(proxyResponse);
    } catch (err) {
      const errMsg: string = err instanceof Error ? err.message : String(err);
      const errStack: string = err instanceof Error ? err.stack : 'no-stack';
      hilog.error(DOMAIN, 'ProxyOCR', `AGC call failed: msg=${errMsg}`);
      hilog.error(DOMAIN, 'ProxyOCR', `AGC call failed stack: ${errStack}`);
      return createOcrErrorResult(
        'PROXY_NETWORK_FAILED',
        `AGC 云函数调用失败: ${errMsg}`,
        'proxy',
      );
    }
  }

  // 测试代理连接：通过 AGC Cloud Functions SDK 调 AGC HTTP trigger
  // 调用 /v1/health 端点（实际由 AGC function wrapper 路由到后端 handler）
  async testConnection(config: OcrProviderConfig): Promise<OcrResult> {
    const triggerName: string = this.resolveTriggerName(config);

    try {
      const functionCallable = agconnect.function().wrap(triggerName);
      functionCallable.timeout = AGC_FUNCTION_TIMEOUT_MS;
      const functionResult = await functionCallable.call({ action: 'health' });
      const health: OcrProxyHealthResponse = functionResult.getValue() as OcrProxyHealthResponse;
      if (health.status === 'ok' || health.status === 'degraded') {
        return createOcrSuccessResult(
          '代理服务连接测试成功',
          health.version,
          'proxy',
        );
      }
      return createOcrErrorResult(
        'PROXY_SERVER_ERROR',
        `代理服务状态异常: ${health.status}`,
        'proxy',
      );
    } catch (err) {
      const errMsg: string = err instanceof Error ? err.message : String(err);
      return createOcrErrorResult(
        'PROXY_NETWORK_FAILED',
        `AGC 云函数连接测试失败: ${errMsg}`,
        'proxy',
      );
    }
  }
}
