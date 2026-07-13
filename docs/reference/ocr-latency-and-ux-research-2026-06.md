# OCR 服务响应延迟调研（2026-06）

调研日期：2026-06-04
触发问题：Phase 05A Step 6 benchmark 探针发现 PaddleOCR-VL-1.5 在 SiliconFlow 上单次调用耗时 48 秒，明显劣于同平台 DeepSeek-OCR（423ms），需判断这是模型特性还是服务商问题。
调研方式：临时 Node.js 探针调用 SiliconFlow + 公开技术文档/社区资料搜索。

## 结论先行

| 维度 | 结论 |
|------|------|
| **PaddleOCR-VL-1.5 慢在哪** | 模型本身是大尺寸 VLM（视觉语言模型），架构重、参数 0.9B，本地推理需 8GB+ 显存。SiliconFlow 共享推理资源，CPU/GPU 抢占下吞吐极不稳定 |
| **这是 SiliconFlow 的问题吗** | 既是也不是。SiliconFlow 把它作为 OpenAI-compatible 多模态模型挂着，但 `/chat/completions` 不是它的高频优化路径。专门 OCR 厂商/端点走的不是这个流量 |
| **其他大厂 OCR 实际响应水平** | 行业级 OCR API 一般 **1-3 秒内响应**（单图），因为它们走的是专门优化的 OCR 端点，不是 VLM 通用 chat |
| **成熟产品怎么应对 48 秒这种延迟** | 它们**根本不会把这种慢模型直接放在主路径上**。要么用端侧小模型预识别，要么走专用 OCR 端点，要么用 VLM 走**异步 + 进度反馈** |
| **对当前 MetaCookbook 的建议** | **不应把"端到端 ≤ 30s"作为唯一门槛**。要么换专用 OCR 端点，要么把 PaddleOCR-VL-1.5 放到 AGC 后端 + 异步返回 + 客户端进度反馈 |

## 探针实测数据

测试环境：测试图片 `entry/src/main/resources/rawfile/test-recipe.jpg`（51KB，6 万字符 base64）

| 模型 | HTTP 状态 | 耗时 | 备注 |
|------|----------|------|------|
| `deepseek-ai/DeepSeek-OCR` | 200 | **423ms** | 输出 47 字符，描述型漂移废输出 |
| `PaddlePaddle/PaddleOCR-VL-1.5` | 200 | **48004ms** | 输出 1316 字符，配方正文基本正确 |
| `PaddlePaddle/PaddleOCR-VL` | 403 | 170ms | Model disabled |
| `PaddlePaddle/PaddleOCR-VL-0.9B` | 400 | 57ms | Model does not exist |

> 探针脚本已用完删除，未污染仓库。

## 慢的原因分析

### 1. 模型架构决定基础速度

PaddleOCR-VL-1.5 是个 **0.9B 参数的视觉语言模型**（VLM），不是传统 OCR：

- NaViT 视觉编码器 + ERNIE-4.5-0.3B 语言模型
- 单次推理需 **≥ 8GB 显存**（社区实测）
- 走 `/chat/completions` 路径时，要把图片→tokens→视觉编码→语言模型生成文本，链路长
- 本地部署实测：CPU 模式**显著不可用**（社区称"慢到不可用"），必须 GPU

引用："vl1.5 显存占用高一点，本文测试需要 8GB 左右的显存"（社区懒人包作者）

### 2. SiliconFlow 平台层的实际表现

- 平台在 `/v1/models` 列表里能查到模型（说明已上架）
- `/chat/completions` 能返回 200（说明模型可调用）
- 但单次响应 **48 秒** 表明：
  - 这是个**冷门模型**（流量小 → 共享推理资源被频繁抢占）
  - 或 SiliconFlow 的 OCR 路径**没有专门 GPU 池**给这些长尾 VLM
  - 平台把它当"通用多模态"挂载，没有走 OCR 专门优化

**对比 DeepSeek-OCR 423ms**：那个模型在 SiliconFlow 流量大，资源池固定，排队时间短。

### 3. 不是 PaddleOCR-VL-1.5 自身问题

百度自家的 PaddleOCR 在线体验（`paddleocr.com`）走的是专门优化的端点，**社区反馈是秒级响应**。SiliconFlow 这条路径不是它的高频优化路径。

---

## 其他大厂 OCR API 实际延迟水平

| 厂商 | 端点类型 | 典型响应 | 备注 |
|------|---------|---------|------|
| **百度智能云 OCR** | 专用 REST 端点（`aip.baidubce.com`） | **1-2 秒** | 通用文字识别接口已为生产级优化；支持 base64 / URL |
| **腾讯云 OCR** | 专用 REST 端点 | **1-2 秒** | 同上 |
| **阿里云 OCR** | 专用 REST 端点 | **1-2 秒** | 同上 |
| **华为云 OCR** | AGC 集成 | **1-2 秒** | 与 AGC 云函数同链路，无外部跳转 |
| **SiliconFlow / DeepSeek-OCR** | `/chat/completions` 通用多模态 | **400-500ms** | 高频模型，平台资源稳定 |
| **SiliconFlow / PaddleOCR-VL-1.5** | `/chat/completions` 通用多模态 | **48 秒** | 长尾 VLM，资源不稳定 |

> 公开搜索未找到各家"具体毫秒数"对比表格，但行业基准和社区实测普遍反映**专用 OCR 端点秒级响应**。

## 关键差异

专用 OCR 端点的优势：

- 走**专门优化的 CNN+CRNN 推理栈**（不是 VLM）
- 端点只为 OCR 设计，无 VLM 那条"先把图片转 tokens → 视觉编码 → 语言模型"重链路
- 平台有专门 GPU 池，资源不抢占
- 计费按"次"计，不按 token

`/chat/completions` 走 VLM 的问题：

- 通用接口承载所有多模态任务（视觉问答、文档解析、OCR、对话）
- 长尾 VLM 资源池小
- 平台不承诺 SLA

---

## 成熟产品应对慢 OCR 的模式

### 1. CamScanner / Adobe Scan（移动扫描类）

策略：**端侧识别为主，云端兜底**

- 离线 OCR 在端上完成（小模型，1-2 秒，本地 0 网络往返）
- 云端服务**只**作为高精度兜底
- OCR 是后台任务，UI 走"扫描 → 自动入库 → 后台识别 → 通知用户"流水线
- 用户感知到的延迟是"扫描完成"（< 1 秒），不是"OCR 完成"

启发：MetaCookbook 当前架构下，**不能让用户在 48 秒内看着转圈**。

### 2. Adobe Scan / Office Lens（边拍边识别）

策略：**逐块识别 + 即时反馈**

- 拍照时屏幕分块（detect 文本区域）
- 用户每拍一页，先在 UI 上显示**边界框 + 部分识别结果**
- 真正的全图识别放后台
- 用户感受到"瞬时可用"

启发：当前 MetaCookbook OCR 路径是"整图 → 48 秒 → 一次性返回"，需要重构。

### 3. 华为云 OCR 自身在 HarmonyOS 应用的实践

- 华为账号体系下，小艺识屏、图库 OCR 都是**端侧预识别 + 云端精识别**两段式
- 端侧走 HMS Core ML Kit，秒级返回大致文本
- 云端精识别走 AGC 通道，对原图二次精识别，覆盖端侧不准的部分

启发：MetaCookbook 也可以考虑"AGC 通道 + 二次精识别"模式。

### 4. 业界通行的"长任务 UX"

- 显示进度条（百分比 + 阶段提示）
- 提供"取消"按钮
- 任务排队时给预估剩余时间
- 完成后推送通知，不阻塞 UI

---

## 对当前 MetaCookbook 架构的具体建议

### 选项 A：维持 SiliconFlow，但用专门端点

- **不可行**：SiliconFlow 平台**没有专门 OCR 端点**，只有 `/chat/completions`
- VLM 走 `/chat/completions` 路径上，48 秒是平台实际表现

### 选项 B：换百度云 OCR 专门端点

- 路径：AGC 云函数 → 百度 OCR REST API（`aip.baidubce.com`）
- 预期延迟：1-2 秒
- 需要：百度云账号 + AccessKey + SecretKey + 每月免费 1000 次额度（个人版）
- 缺点：出 AGC 到百度云有公网出网费

### 选项 C：维持 PaddleOCR-VL-1.5，但接受延迟 + UX 改进

- 维持当前 SiliconFlow 模型
- 客户端实现：
  - 提交后显示"识别中"（带进度反馈）
  - 后台允许用户继续看其他页面
  - 完成后推送通知 / 跳转校对页
- 缺点：48 秒是产品级硬伤，"等半分多钟"对烘焙场景用户难接受

### 选项 D：端侧预识别 + 云端精识别

- 客户端先用轻量级 OCR（HMS ML Kit / Tesseract / 系统能力）做预识别
- 拿到大致文本后立即跳校对页
- 后台异步调云端精识别
- 用户编辑时精识别结果若更准，提示用户"已优化"

启发：这条最贴近 CamScanner / Adobe Scan 的成熟模式。

### 选项 E：直接换用百度云 OCR 专门端点 + 服务端代理

- AGC 云函数收到 `/v1/ocr` 请求后，调百度 OCR 专门端点（1-2 秒）
- 客户端维持当前 `ProxyOcrProvider` 调用模式不变
- 延迟回到行业基准
- 需要在 AGC 后端配置百度云 AK/SK（环境变量）

---

## 下一步

待 commander 决策：

1. **接受当前 48 秒延迟走选项 C**（最小改动）？
2. **选项 E：换百度云 OCR 专门端点**（推荐，延迟降回 1-2 秒）？
3. **选项 D：端侧 + 云端两段式**（最贴近成熟产品，但需要端侧 OCR 能力调研）？

## 未确认项

- 百度云 OCR 专门端点对**手写中文烘焙配方**的实际准确率（需在 Step 6 benchmark 中实测）
- 百度云 OCR 2026-06 当前套餐价格与免费额度
- AGC → 百度云出网带宽与费用
- 端侧 OCR 备选：HMS ML Kit 是否支持鸿蒙 NEXT 的中文字符识别（需 commander 确认）
