# MetaCookbook MVP 演示启动指南

本指南用于在 HarmonyOS 模拟器中演示“选图 → OCR → 校对 → 保存配方”的完整流程。

## 准备

1. 在 AGC 创建自己的 HarmonyOS 应用，包名保持为 `com.huawei.metacookbook`。
2. 将控制台下载的真实配置保存为：

   ```text
   entry/src/main/resources/rawfile/agconnect-services.json
   ```

3. 复制 `backend/env.example` 为 `backend/.env`，填入自己的 `BAIDU_OCR_API_KEY` 和 `BAIDU_OCR_SECRET_KEY`。不要提交该文件。
4. 在 DevEco Studio 中完成 SDK、依赖和本地签名配置。

## 启动本地模拟端点

在仓库根目录运行：

```powershell
cd backend
npm install
npm run build
cd ..
node backend/scripts/agc-mock-server.mjs
```

看到以下信息表示端点已启动：

```text
[mock] AGC mock server listening on http://127.0.0.1:18090
```

模拟器通过 `10.0.2.2:18090` 访问宿主机。脚本只在日志中显示凭证是否存在及长度，不输出凭证内容。

## 演示流程

1. 在 DevEco Studio 中构建并运行 `entry`。
2. 点击底部中央的 `+`。
3. 选择“拍照识别”或“从相册导入”。
4. 选择包含配方文字的图片，等待 OCR 完成。
5. 在校对页修改标题、正文和标签。
6. 点击“保存”，确认配方出现在列表中。
7. 可继续演示搜索、标签筛选、编辑删除和深浅色主题。

## 常见问题

| 现象 | 检查项 |
| --- | --- |
| OCR 服务不可用 | 本地模拟端点是否运行，18090 端口是否被占用 |
| 百度 OCR 返回鉴权错误 | `backend/.env` 是否使用了本人有效的 AK/SK |
| AGC 初始化失败 | 是否放置了本人项目的真实 `agconnect-services.json`，包名是否一致 |
| 模拟器无法连接宿主机 | `ProxyOcrProvider.ts` 的模拟地址是否为 `http://10.0.2.2:18090` |

## 切换真实 AGC

本课程快照记录的 AGC 环境曾存在 HTTP trigger 地址与 SDK 自动拼接路径不一致的问题。完成个人 AGC 项目的函数部署和路由验证后，将：

```ts
const AGC_EMULATOR_URL: string | null = 'http://10.0.2.2:18090';
```

改为：

```ts
const AGC_EMULATOR_URL: string | null = null;
```

重新构建应用即可走真实 AGC 网关。演示结束后按 `Ctrl+C` 停止本地服务。
