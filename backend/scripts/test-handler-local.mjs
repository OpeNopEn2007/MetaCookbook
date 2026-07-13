// scripts/test-handler-local.mjs — 本地测试 AGC handler（mock AGC 容器）
//
// 用途：在本地用 mock event 调 dist/index.js 的 handler 函数，
// 验证后端逻辑不依赖 AGC 容器即可跑。
//
// 用法：
//   node scripts/test-handler-local.mjs              # 用 tools/test-fixtures/test-recipe-handwritten-vanilla-muffins-image2.png
//   node scripts/test-handler-local.mjs <path>       # 用指定图片路径
//
// 前提：环境变量 BAIDU_OCR_API_KEY / BAIDU_OCR_SECRET_KEY 已配
//
// Phase 05C 变更（2026-06-08）：test-recipe.jpg 已从 rawfile 删除，
// 默认测试图改为 tools/test-fixtures/ 下的 handwritten 系列。
// 旧路径可通过第二个参数手动指定。

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { handler } from '../dist/index.js';

// 本地测试：自动从仓库根 .env 读 BAIDU_OCR_API_KEY / BAIDU_OCR_SECRET_KEY（不入 git）
const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(__dirname, '../../.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^BAIDU_OCR_(API|SECRET)_KEY=(.+?)\s*$/);
    if (m && !process.env[`BAIDU_OCR_${m[1]}_KEY`]) {
      process.env[`BAIDU_OCR_${m[1]}_KEY`] = m[2];
    }
  }
  console.log('[env] BAIDU_OCR_API_KEY set?', !!process.env.BAIDU_OCR_API_KEY,
              'len:', process.env.BAIDU_OCR_API_KEY?.length,
              'BAIDU_OCR_SECRET_KEY set?', !!process.env.BAIDU_OCR_SECRET_KEY,
              'len:', process.env.BAIDU_OCR_SECRET_KEY?.length);
}

// Phase 05C (2026-06-08)：默认测试图改为 tools/test-fixtures/ 下的 handwritten 系列
const DEFAULT_FIXTURE = resolve(__dirname, '../../tools/test-fixtures/test-recipe-handwritten-vanilla-muffins-image2.png');

let imagePath;
const arg = process.argv[2];
if (!arg) {
  imagePath = DEFAULT_FIXTURE;
} else if (arg === 'small') {
  // 历史 'small' 关键字保留为别名（向 old 300x300 路径回退）
  imagePath = resolve(__dirname, '../../test-300x300.png');
} else {
  // 第二个参数视为自定义图片绝对或相对路径
  imagePath = resolve(arg);
}

if (!existsSync(imagePath)) {
  console.error(`[error] 测试图不存在: ${imagePath}`);
  console.error('可选:');
  console.error(`  - 复制图片到 tools/test-fixtures/ 下的任意 png/jpg`);
  console.error(`  - 或传入绝对路径: node scripts/test-handler-local.mjs <path>`);
  process.exit(1);
}

const b64 = readFileSync(imagePath).toString('base64');

const event = {
  imageBase64: b64,
  features: { layout: false, table: false, handwriting: false, formula: false },
  routing: { strategy: 'auto', providerHint: '' },
};

const mockContext = {
  functionVersion: '$LATEST',
  functionName: 'metacookbook-ocr-proxy',
  functionArn: 'local-mock',
  memoryLimitInMB: 128,
  getRemainingTimeInMillis: () => 60000,
};

const mockLogger = {
  info: (...args) => console.log('[INFO]', ...args),
  warn: (...args) => console.log('[WARN]', ...args),
  error: (...args) => console.log('[ERROR]', ...args),
};

console.log(`Testing handler with image: ${imagePath} (base64 length: ${b64.length})`);

const startTime = Date.now();
await handler(event, mockContext, (err, response) => {
  const duration = Date.now() - startTime;
  if (err) {
    console.log(`[${duration}ms] handler returned error:`, err);
    process.exit(1);
  }
  // Phase 06b (2026-06-08): buildResponse 改为 return body 直接返回业务对象，
  // 不再包装 { statusCode, body: string, headers }。response 本身就是业务对象。
  console.log(`[${duration}ms] handler returned business object`);
  console.log('---');
  const body = response;
  console.log('status:', body.status);
  console.log('provider:', body.provider);
  console.log('model:', body.model);
  console.log('text length:', body.text?.length || 0);
  if (body.text) {
    console.log('text (first 400 chars):');
    console.log(body.text.substring(0, 400));
  }
  if (body.error) {
    console.log('error:', body.error);
    console.log('message:', body.message);
  }
  if (body.warnings?.length) {
    console.log('warnings:', body.warnings);
  }
}, mockLogger);
