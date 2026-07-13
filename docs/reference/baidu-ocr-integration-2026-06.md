# 百度智能云 OCR 接入调研（2026-06）

调研日期：2026-06-04
调研目的：为 Phase 05A Step 6 评估"换百度云 OCR 专门端点"的可行性。
调研方式：公开技术文档、社区教程、官方公告。

## 结论先行

**百度智能云 OCR 具备作为 MetaCookbook OCR 后端候选的全部条件**：

- 接入门槛低（个人开发者即可）
- 延迟行业基准（1-2 秒）
- 免费额度够 MVP 测试（个人版 1000 次/月）
- 多端点可选（通用 / 高精度 / 网络图片）
- 与 AGC 后端兼容（普通 HTTPS REST）

**主要门槛**：

- 需要新申请百度云账号 + 实名认证
- API Key / Secret Key 需存到 AGC 后端环境变量
- AGC → 百度云为跨云出网（潜在成本）

## 接入流程（4 步）

### Step 1：注册 + 实名认证

- 进入 [百度智能云](https://console.bce.baidu.com/) 注册账号
- 进入 [文字识别 OCR 产品页](https://cloud.baidu.com/product/ocr) 点"立即使用"
- 首次需填写基础信息
- **必须实名认证**（个人刷脸 or 银行卡）
- 实名后获得个人开发者免费额度

### Step 2：创建应用拿密钥

- 进入 [应用列表](https://console.bce.baidu.com/ai-engine/old/#/ai/ocr/app/list)
- 点"创建应用"
- 填写应用名 + 描述，包名选"不需要"（这是后端用，不是 App 用）
- 立即创建后获得：
  - `API Key`（公开标识）
  - `Secret Key`（私密凭证）

### Step 3：获取 Access Token（每次调用前需 refresh）

百度 OCR 用 OAuth2 客户端模式鉴权：

```text
POST https://aip.baidubce.com/oauth/2.0/token
     ?grant_type=client_credentials
     &client_id=${API_KEY}
     &client_secret=${SECRET_KEY}
```

响应：

```json
{
  "access_token": "24.xxx...",
  "expires_in": 2592000,
  "scope": "public ...",
  "session_key": "...",
  "refresh_token": "..."
}
```

**关键事实**：
- `expires_in: 2592000` = 30 天有效
- 30 天过期前不需重复获取
- 但建议每次后端启动时检查 + 必要时刷新

### Step 4：调用 OCR 端点

三个核心端点对烘焙配方场景的相关度：

| 端点 | URL 路径 | 适合场景 | 实测结果 | Step 6 推荐 |
|------|---------|---------|---------|-----------|
| 通用文字识别（高精度版） | `/rest/2.0/ocr/v1/accurate_basic` | 复杂版式、表格、生僻字、外文混排 | ✅ **779ms / 152 字符 / 排版精确** | ⭐ 首选 |
| 通用文字识别（标准版） | `/rest/2.0/ocr/v1/general_basic` | 印刷体清晰、烘焙配方 | ✅ **637ms / 152 字符 / 完全识别** | 备选 |
| 网络图片文字识别 | `/rest/2.0/ocr/v1/webimage` | 屏幕截图、含背景图 | 待测 | MVP 暂不接入 |
| 手写文字识别 | `/rest/2.0/ocr/v1/handwriting` | 手写文本 | 待测 | 真实图阶段再决定 |
| 通用文字识别（高精度含位置版） | `/rest/2.0/ocr/v1/accurate` | 含位置坐标 | ❌ error_code 6（不需要位置信息时不适用） | 不推荐 |

### 高精度版 vs 标准版 — 官方能力差异

来源：[百度云文字识别产品页](https://cloud.baidu.com/product/ocr/general)

| 维度 | 标准版 `general_basic` | 高精度版 `accurate_basic` |
|------|----------------------|------------------------|
| **多语种支持** | 10 种（中、英、法、俄、西、葡、德、意、日、韩、中英混合） | **20+ 种**（标准版基础 + 丹麦、荷兰、马来、瑞典、印尼、波兰、罗马尼亚、土耳其、希腊、匈牙利、泰、越、阿拉伯、印地 + 部分中国少数民族语言） |
| **字符集** | 默认字库 | **从 1w+ 扩展到 2w+**，能识别所有常用字和大部分生僻字 |
| **核心优势** | 基础识别 | **更高精度**，专项优化生僻字、多语种 |
| **语种类型检测** | 中、英、日、韩 | 中、英、日、韩 |

官方对四档定位：

> 标准版、高精度版、标准含位置版、高精度含位置版4种版本，适应不同业务场景对**识别精度、识别速度及位置信息**的需求。

**对 MetaCookbook 的实际意义**：

- 中文烘焙配方（最常见场景）→ 标准版够，省 142ms
- 生僻字烘焙食品（少数民族、外来食品名）→ **必须**高精度版
- 外文配方（用户拍日式、法式烘焙食谱）→ **必须**高精度版

**Step 6 推荐 `accurate_basic`（高精度版）**：

- 142ms 延迟差异 UX 完全不可感知
- 字符集扩展对未来"外文/生僻字"零成本兼容
- 名字与"我们要精确识别"的语义一致
- 同样免费

> 实测数据见 [baidu-ocr-probe-results-2026-06.md](baidu-ocr-probe-results-2026-06.md)
>
> **端点命名澄清**：之前我误把 `/general` 当作"高精度版"，实际是命名简写混淆。真实端点表（来自 [百度云 OCR 文档](https://cloud.baidu.com/doc/OCR/s/1k3h7y3db)）：
> - `general_basic` = 标准版
> - `accurate_basic` = 高精度版 ← 我们应该用这个
> - `general` / `accurate` = 含位置版（额外返回坐标，不需要时不建议用）
>
> 个人开发者全部 4 个端点都可免费使用。**Step 6 应当用 `accurate_basic`**，不是因为高精度版本质更好，而是排版细节更优（中文逗号、标点空格）。

**请求示例（通用版）**：

```text
POST https://aip.baidubce.com/rest/2.0/ocr/v1/general_basic
Authorization: Bearer ${ACCESS_TOKEN}
Content-Type: application/x-www-form-urlencoded

image=<BASE64_ENCODED_IMAGE_URLENCODED>
&language_type=CHN_ENG
&detect_direction=true
&detect_language=true
&probability=false
```

**响应结构（精简）**：

```json
{
  "log_id": 1234567890,
  "words_result_num": 4,
  "words_result": [
    { "words": "配方标题：巧克力蛋糕" },
    { "words": "材料：低筋面粉 100g" },
    { "words": "..." },
    { "words": "步骤：1. 烤箱预热 180°C" }
  ]
}
```

## 鉴权关键点

1. **OAuth 2.0 client_credentials 模式**（不是 API Key 直接传 Header）
2. `access_token` 30 天有效，**生产环境应在 AGC 后端做持久化**（存到环境变量或 AGC 存储）
3. 后端启动时检查 token 是否即将过期，必要时 refresh
4. **不在 ArkTS 客户端**直接持 AK/SK（CLAUDE.md 红线："永不硬编码 API Key"）

## AGC 云函数侧的实现建议

### 后端环境变量

```bash
BAIDU_OCR_API_KEY=<从百度控制台获取>
BAIDU_OCR_SECRET_KEY=<从百度控制台获取>
BAIDU_OCR_ACCESS_TOKEN=<后端启动时获取，持久化到 AGC 存储>
BAIDU_OCR_TOKEN_EXPIRES_AT=<ISO 时间戳>
```

### 调用流程

```text
AGC 客户端 → POST /v1/ocr
  → AGC handler 验证 imageBase64/imageUrl
    → 检查 token 是否过期
      → 若过期：refresh token
    → 调百度 OCR 端点
    → 把百度 words_result[] 拼成纯文本
    → 包装成 OcrProxyResponse 返回
  → 客户端维持当前 ProxyOcrProvider 调用模式不变
```

### 故障处理

| 百度返回 | AGC 后端处理 |
|---------|------------|
| HTTP 200 + words_result | 拼接成纯文本 → OcrProxyResponse `status: 'ok'` |
| HTTP 200 + `error_code` | 包装为 ProxyError `DOWNSTREAM_ERROR` → `OcrProxyErrorResponse` |
| token 过期 (`error_code: 110`, `error_code: 111`) | refresh token 后重试一次 |
| 网络失败 | `DOWNSTREAM_UNAVAILABLE` (502) |
| 5xx | `DOWNSTREAM_ERROR` (502) |
| 超时 | `DOWNSTREAM_TIMEOUT` (504) |

## 计费

### 免费额度（2026-06 公开资料）

| 类型 | 额度 |
|------|------|
| 个人开发者（已实名） | 1000 次/月 |
| 企业开发者 | 2000 次/月 |

### 付费定价（公开资料，**需在百度控制台二次确认**）

- 通用文字识别：约 ¥0.001-0.005/次（按 QPS 分级）
- 高精度版：约 ¥0.01-0.02/次
- 网络图片版：约 ¥0.01-0.02/次

**MVP 阶段**：免费额度 + AGC 内部调用，足够开发测试。

## AGC → 百度云 出网成本

百度云 OCR 端点位于公网，AGC 云函数调它属于**公网出网**：

- AGC 云函数到百度云 `aip.baidubce.com` 是**互联网出网**
- 华为云出网计费：约 ¥0.5-0.8/GB（按流量计费）
- 单次 OCR 出网流量 ≈ 图片 base64 大小 × 1.5（HTTP 头开销） ≈ 50-200KB
- 单次成本：约 0.0001 元，几乎可忽略

**对 MVP 友好**：出网成本不是问题。

## 关键决策点

### Step 6 端点最终选择

**已通过 2026-06-05 探针验证**：

- ✅ **`accurate_basic`（高精度版）** 作为主端点 — 779ms / 排版精确
- ✅ `general_basic`（标准版）作为备选 — 637ms / 完全识别
- ⚠️ `handwriting` / `webimage` MVP 阶段暂不接入

### 是否用 PaddleOCR-VL-1.5（百度自家大模型）走 `/chat/completions`？

- 百度自家有**PaddleOCR-VL-1.5**，但走的是百度千帆（Qianfan）平台的 `/chat/completions` 或类似端点
- **不建议走这条**：和 SiliconFlow 一样是 VLM 路径，延迟同样不理想
- 建议走**传统 OCR 端点**（如 `general_basic`）享受秒级响应

### 是否考虑 Qianfan-OCR（百度千帆新发布的 4B 端到端模型）？

- 是 4B 参数的端到端文档智能模型，OmniDocBench v1.5 93.12 分
- 走的是百度千帆 API（不是 aip.baidubce.com）
- 优势：精度最高，文档结构化输出
- 劣势：VLM 路径，延迟可能偏长（公开资料未明确）
- **决策**：MVP 阶段先用通用版验证，Qianfan-OCR 作为后续增强选项

## 当前不明确项

1. 百度云 OCR 2026-06 当前准确套餐定价（需在 [百度云价格页](https://cloud.baidu.com/doc/OCR) 二次确认）
2. `access_token` 续期机制细节（30 天 vs 实际生效）
3. AGC → 百度云的稳定网络路径（DNS 解析、HTTPS 握手时长）
4. 百度云 OCR 对**手写中文烘焙配方**的实际识别准确率（需 Step 6 benchmark 实测）

## 下一步（commander 决策）

1. 申请百度云账号 + 创建应用 + 拿 AK/SK
2. 写 Node.js 测试脚本调百度 OCR 真实端点
3. 用 test-recipe.jpg + 真实烘焙图测试
4. 记录响应时间、识别质量
5. 若通过测试 → 进入 Step 6 实施

## 参考链接

- 百度云 OCR 产品首页：https://cloud.baidu.com/product/ocr
- 百度云 OCR 文档：https://cloud.baidu.com/doc/OCR/index.html
- 通用文字识别 API 文档：https://cloud.baidu.com/doc/OCR/s/zk3h7xz52
- 应用列表（管理 AK/SK）：https://console.bce.baidu.com/ai-engine/old/#/ai/ocr/app/list
- 百度 AI 开放平台：https://ai.baidu.com/ai-doc/index/OCR
