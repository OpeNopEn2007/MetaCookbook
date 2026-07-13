// build-zip.js — 构建 AGC 部署 ZIP（平铺 dist/ 内容到根目录）
//
// 用法: node build-zip.js
//
// ZIP 布局:
//   handler.js                          (AGC 入口 shim)
//   index.js, errors.js, contracts.js   (dist/ 根 → 平铺)
//   handlers/health.js, handlers/ocr.js (dist/ 子目录 → 保留子目录)
//   services/baiduOcrProvider.js
//   *.d.ts, *.d.ts.map, *.js.map        (source map + 类型声明)
//   package.json

const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

const BACKEND_ROOT = path.resolve(__dirname);
const DIST_DIR = path.join(BACKEND_ROOT, 'dist');
const ZIP_PATH = path.join(BACKEND_ROOT, 'metacookbook-ocr-proxy.zip');

const sourceFiles = [];

// 1. handler.js → ZIP 根目录
sourceFiles.push({
  source: path.join(BACKEND_ROOT, 'handler.js'),
  entry: 'handler.js',
});

// 2. dist/ 下所有文件 → 剥离 dist/ 前缀
function collectDistFiles(dir, baseDir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDistFiles(fullPath, baseDir);
    } else {
      const relPath = path.relative(baseDir, fullPath);
      sourceFiles.push({ source: fullPath, entry: relPath });
    }
  }
}
collectDistFiles(DIST_DIR, DIST_DIR);

// 3. package.json → ZIP 根目录
sourceFiles.push({
  source: path.join(BACKEND_ROOT, 'package.json'),
  entry: 'package.json',
});

// 打 ZIP
const output = fs.createWriteStream(ZIP_PATH);
const archive = archiver('zip', { zlib: { level: 9 } });

output.on('close', () => {
  const sizeKB = (archive.pointer() / 1024).toFixed(1);
  console.log(`ZIP 构建完成:`);
  console.log(`  路径: ${ZIP_PATH}`);
  console.log(`  大小: ${archive.pointer()} 字节 (${sizeKB} KB)`);
});

archive.on('warning', (err) => {
  if (err.code === 'ENOENT') {
    console.warn('警告:', err.message);
  } else {
    throw err;
  }
});

archive.on('error', (err) => {
  throw err;
});

archive.pipe(output);

for (const f of sourceFiles) {
  archive.file(f.source, { name: f.entry });
  console.log(`  添加: ${f.entry}`);
}

archive.finalize();
