# MetaCookbook

MetaCookbook 是《鸿蒙应用开发基础与实践》的课程项目，用于管理个人烘焙配方，并通过 OCR 将照片中的配方文字导入为可校对草稿。

| 项目 | 信息 |
| --- | --- |
| 课程编号 | 2026春-3278 |
| 作者 | 程至研 |
| 学号 | 2512039 |

## 功能

- 本地新增、编辑、删除和搜索配方
- 标签管理与单标签筛选
- 相册/相机导入图片并压缩
- OCR 识别结果校对后保存
- 浅色、深色与跟随系统主题
- 本地 Preferences 持久化，不包含账号和云同步

## 架构

```text
HarmonyOS App (ArkTS / ArkUI)
  ├─ 本地配方与设置：Preferences
  └─ OCR：AGC Cloud Functions SDK
       └─ Node.js 20.x 代理
            └─ 百度智能云 OCR accurate_basic
```

客户端不保存百度 OCR 密钥。`BAIDU_OCR_API_KEY` 与 `BAIDU_OCR_SECRET_KEY` 仅配置在后端运行环境中。

## 环境准备

1. 使用 DevEco Studio 打开仓库，安装项目要求的 HarmonyOS SDK。
2. 在 AGC 创建与 `com.huawei.metacookbook` 对应的应用并启用 Cloud Functions。
3. 从 AGC 控制台下载自己的 `agconnect-services.json`，放入：

   ```text
   entry/src/main/resources/rawfile/agconnect-services.json
   ```

   仓库中的 `agconnect-services.json.example` 只展示字段形状，不能直接用于构建。真实文件已被 Git 忽略。
4. 部署 `backend/` 中的 Node.js 函数，并在云函数环境中配置：

   ```text
   BAIDU_OCR_API_KEY
   BAIDU_OCR_SECRET_KEY
   ```

5. 使用 DevEco Studio 同步依赖、签名、构建并运行 `entry` 模块。

后端本地开发可复制 `backend/env.example` 为 `backend/.env`，填入自己的百度 OCR 凭证；该本地文件不会被 Git 跟踪。

## 本地 Mock OCR 演示

当前课程快照默认让 AGC SDK 连接宿主机的本地模拟端点 `http://10.0.2.2:18090`。完成上面的 AGC 配置后：

```powershell
cd backend
npm install
npm run build
cd ..
node backend/scripts/agc-mock-server.mjs
```

然后在模拟器中启动应用，点击底部 `+`，选择拍照或相册图片。模拟服务会复用同一后端处理器并调用百度 OCR，因此仍需在本地 `backend/.env` 中提供自己的百度凭证。完整步骤见 [MVP 演示启动指南](docs/development/mvp-演示启动指南.md)。

## 已知限制

- 本快照保留了课程演示时使用的 AGC SDK 本地模拟器路径。
- 当时真实 AGC HTTP trigger 与 SDK 自动拼接路径不一致，真实网关可能返回空响应。修复个人 AGC 路由后，将 `ProxyOcrProvider.ts` 中的 `AGC_EMULATOR_URL` 改为 `null` 再重新构建。
- OCR 当前只处理单张图片并同步返回；没有多页文档、云同步或账号系统。
- 每位使用者必须提供自己的 AGC 配置和百度 OCR 后端环境变量；仓库不包含可复用的云项目凭证。

## 文档

- [产品需求文档](docs/product/PRD.md)
- [百度 OCR 接入说明](docs/reference/baidu-ocr-integration-2026-06.md)
- [OCR 延迟与交互研究](docs/reference/ocr-latency-and-ux-research-2026-06.md)

本仓库是无历史、已脱敏的课程作品快照。
