// scripts/agc-mock-server.mjs — 本地 mock AGC 容器接收 SDK 请求
//
// 用途：让 HarmonyOS 客户端 SDK 走 useEmulator('http://127.0.0.1:18090')
// 时，本进程模拟 AGC 容器调用 handler.js，验证 SDK 整条链路。
//
// 启动：node scripts/agc-mock-server.mjs
// 端口：18090（AGC SDK FunctionLocalRequest 默认端口）
//
// 它做的事：
//   1. 监听 POST /agc/apigw/wisefunction/functions/* 路径
//   2. 把请求体当 OCR payload（与真实 HTTP trigger body 一致）
//   3. 调 backend dist/index.js 的 handler
//   4. 把 handler 的 callback 业务对象直接 JSON 化作为 HTTP body 返回

import { createServer } from 'node:http';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const DIST_HANDLER = resolve(REPO_ROOT, 'backend/dist/index.js');

if (!existsSync(DIST_HANDLER)) {
  console.error(`[mock] dist/index.js 不存在: ${DIST_HANDLER}`);
  console.error('[mock] 先跑: cd backend && npx tsc');
  process.exit(1);
}

// 读仓库根 .env 拿百度 OCR 凭证
const envPath = resolve(REPO_ROOT, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^BAIDU_OCR_(API|SECRET)_KEY=(.+?)\s*$/);
    if (m && !process.env[`BAIDU_OCR_${m[1]}_KEY`]) {
      process.env[`BAIDU_OCR_${m[1]}_KEY`] = m[2];
    }
  }
  console.log(`[mock] BAIDU_OCR_API_KEY set? ${!!process.env.BAIDU_OCR_API_KEY}, len=${process.env.BAIDU_OCR_API_KEY?.length}`);
  console.log(`[mock] BAIDU_OCR_SECRET_KEY set? ${!!process.env.BAIDU_OCR_SECRET_KEY}, len=${process.env.BAIDU_OCR_SECRET_KEY?.length}`);
}

const { handler } = await import(pathToFileURL(DIST_HANDLER).href);

const mockLogger = {
  info: (...args) => console.log('[mock INFO]', ...args),
  warn: (...args) => console.log('[mock WARN]', ...args),
  error: (...args) => console.log('[mock ERROR]', ...args),
};

const server = createServer((req, res) => {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', async () => {
    const started = Date.now();
    let parsedBody = null;
    if (body.length > 0) {
      try {
        parsedBody = JSON.parse(body);
      } catch (e) {
        // body 不是 JSON 字符串，AGC 容器会把 raw body 直接当 string
        parsedBody = body;
      }
    }

    // 真实 HTTP trigger event 形态：{ body, httpMethod, path, headers }
    const event = {
      body: body,
      httpMethod: req.method,
      path: req.url,
      headers: req.headers,
    };

    // parseEventBody 双形态兼容：直投 payload 时整个 event 顶层有 imageBase64
    const evt = parsedBody && (parsedBody.imageBase64 || parsedBody.features || parsedBody.routing)
      ? parsedBody
      : event;

    console.log(`[mock] ${req.method} ${req.url} bodyLen=${body.length} eventType=${evt === parsedBody ? 'direct-payload' : 'http-trigger'}`);

    try {
      await handler(evt, {}, (err, result) => {
        const duration = Date.now() - started;
        if (err) {
          console.log(`[mock ${duration}ms] handler err: ${err.message}`);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'handler-error', message: err.message }));
          return;
        }
        // result 已经是业务对象（buildResponse = return body）
        const responseJson = JSON.stringify(result);
        console.log(`[mock ${duration}ms] handler ok, result.status=${result.status} bodyLen=${responseJson.length}`);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(responseJson);
      }, mockLogger);
    } catch (e) {
      console.log(`[mock ${Date.now() - started}ms] handler threw: ${e.message}`);
      res.statusCode = 500;
      res.end(JSON.stringify({ error: 'handler-threw', message: e.message }));
    }
  });
});

const PORT = 18090;
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock] AGC mock server listening on http://127.0.0.1:${PORT}`);
  console.log(`[mock] SDK 端调用形如: agconnect.function().useEmulator('http://127.0.0.1:${PORT}').wrap(triggerName).call(payload)`);
});
