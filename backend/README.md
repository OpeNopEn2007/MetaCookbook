# MetaCookbook OCR 代理后端

## 状态

主路径为百度 OCR `accurate_basic`。本目录同时支持本地 Node.js 验证与 AGC Cloud Functions 部署。

## 架构

```
backend/
├── package.json
├── tsconfig.json
├── README.md                          # 本文件
├── env.example                        # 环境变量示例（不含真实凭证）
└── src/
    ├── index.ts                       # HTTP 服务器入口（AGC Node.js 内置 Runtime 函数式签名）
    ├── contracts.ts                   # 与客户端 OcrProxyContract.ts 对齐的 TypeScript 接口
    ├── errors.ts                      # 结构化错误码、ProxyError 类与工厂方法
    ├── handlers/
    │   ├── health.ts                  # POST /v1/health 健康检查 handler
    │   └── ocr.ts                     # POST /v1/ocr OCR 识别 handler → 百度 OCR accurate_basic
    └── services/
        └── baiduOcrProvider.ts        # 百度智能云 OCR accurate_basic provider
```

## 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/v1/health` | 健康检查。接收 `{ action: 'health' }`，返回 `{ status: 'ok', version: '0.1.0' }` |
| POST | `/v1/ocr` | OCR 识别。接收 `OcrProxyRequest`，转发到百度 OCR accurate_basic，返回 `OcrProxyResponse` |

## OCR 主路径

```
HarmonyOS App 客户端
  → POST {BACKEND_BASE_URL}/v1/ocr
    → 自有后端代理
      → POST https://aip.baidubce.com/rest/2.0/ocr/v1/accurate_basic
        → 拼 words_result[] → 纯文本 → 包装为 OcrProxyResponse
  → 客户端接收 OcrProxyResponse → 进入文字校对页
```

百度 OCR `accurate_basic` 端点用于返回按行组织的纯文本结果。

## Contract 对齐

后端所有接口定义 (`contracts.ts`) 与客户端 `entry/src/main/ets/ocr/OcrProxyContract.ts` 严格对齐。

客户端调用方：`entry/src/main/ets/ocr/providers/ProxyOcrProvider.ts`

## 环境变量配置

| 变量名 | 说明 | 获取方式 |
|--------|------|----------|
| `BAIDU_OCR_API_KEY` | 百度智能云文字识别 API Key（公开标识） | 百度云控制台 → 文字识别 → 应用列表 |
| `BAIDU_OCR_SECRET_KEY` | 百度智能云文字识别 Secret Key（私密凭证） | 同上 |
| `PORT` | 服务监听端口（可选，默认 3000） | 本地运行时可设置 |

### 本地配置

```bash
# 1. 复制环境变量模板
cp backend/env.example backend/.env

# 2. 用真实 AK/SK 编辑 backend/.env（不提交到 Git）
# BAIDU_OCR_API_KEY=你的ApiKey
# BAIDU_OCR_SECRET_KEY=你的SecretKey
```

- `backend/.env` 已通过 `.gitignore` 排除，不会入仓
- `backend/env.example` 为示例文件，不含真实凭证
- 真实 AK/SK **不得**进入客户端代码、Git 记录或任何仓库文件

## access_token 缓存策略

- 百度 OCR 使用 OAuth 2.0 client_credentials 模式鉴权
- 后端启动/首次调用时获取 access_token
- 缓存到模块级内存变量，不落盘
- `expires_in` 为 30 天（2592000 秒）
- **提前 1 天**自动刷新，避免边界过期
- 若调用百度 OCR 时收到 access_token 过期错误（error_code 110/111），自动清缓存并重试

## 错误分层

| 层 | 错误码 | HTTP 状态 | 说明 |
|----|--------|-----------|------|
| 客户端请求 | `MISSING_IMAGE` | 400 | 未提供 imageBase64 或 imageUrl |
| 客户端请求 | `INVALID_IMAGE` | 400 | 图片数据无效 |
| 客户端请求 | `IMAGE_TOO_LARGE` | 413 | 图片尺寸超限 |
| 代理内部 | `INTERNAL_ERROR` | 500 | 后端环境变量缺失等内部错误 |
| 下游 provider | `DOWNSTREAM_UNAVAILABLE` | 502 | 百度 OCR 服务不可达 |
| 下游 provider | `DOWNSTREAM_TIMEOUT` | 504 | 百度 OCR 服务超时 |
| 下游 provider | `DOWNSTREAM_ERROR` | 502 | 百度 OCR 返回业务错误 |

所有错误返回均使用 `OcrProxyErrorResponse` 结构：`{ error: string, message: string }`

**错误信息安全约束**：
- 错误 message 用户可读
- 不泄露真实 AK/SK
- 不泄露 access_token
- 不把下游原始敏感响应直接暴露给前端

## 本地验证

```bash
# 安装依赖
cd backend
npm install

# 编译
npm run build

# 确保 backend/.env 已配置（见上方环境变量配置）

# 启动
npm start
# 输出: [MetaCookbook OCR Proxy] 骨架服务已启动，监听端口 3000

# 健康检查
curl -X POST http://localhost:3000/v1/health \
  -H 'Content-Type: application/json' \
  -d '{"action":"health"}'
# 返回: {"status":"ok","version":"0.1.0"}

# OCR 识别（需有效 AK/SK）
curl -X POST http://localhost:3000/v1/ocr \
  -H 'Content-Type: application/json' \
  -d '{"imageBase64":"<base64编码的图片>","features":{"layout":false,"table":false,"handwriting":false,"formula":false},"routing":{"strategy":"auto","providerHint":""}}'
# 返回: OcrProxyResponse（provider: 'baidu', model: 'accurate_basic'）

# 错误场景：缺少 imageBase64 和 imageUrl
curl -X POST http://localhost:3000/v1/ocr \
  -H 'Content-Type: application/json' \
  -d '{"features":{"layout":false,"table":false,"handwriting":false,"formula":false},"routing":{"strategy":"auto","providerHint":""}}'
# 返回: 400 {"error":"MISSING_IMAGE","message":"必须提供 imageBase64 或 imageUrl（至少一个非空）"}
```

## 当前边界

- 单图 OCR
- 同步返回
- 单 provider（百度 OCR accurate_basic）
- 不引入 API Gateway
- 不做对象存储
- 不做多页文档
- 不做账号体系
- 不做多 provider routing

## 参考文档

- `docs/reference/baidu-ocr-integration-2026-06.md` — 百度 OCR 接入调研
- `docs/reference/ocr-latency-and-ux-research-2026-06.md` — OCR 延迟与 UX 调研
