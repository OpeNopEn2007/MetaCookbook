// build-zip.mjs — 构建 AGC 部署 ZIP（平铺 dist/ 内容到根目录）
//
// 用法: node build-zip.mjs
//
// ZIP 布局（无 dist/ 前缀）:
//   handler.js                          (AGC 入口 shim)
//   index.js, errors.js, contracts.js   (dist/ 根 → 平铺至 ZIP 根目录)
//   handlers/health.js, handlers/ocr.js (子目录不变)
//   services/baiduOcrProvider.js
//   *.d.ts, *.d.ts.map, *.js.map        (源码映射 + 类型声明)
//   package.json

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';

const __filename = fileURLToPath(import.meta.url);
const BACKEND_ROOT = path.dirname(__filename);
const DIST_DIR = path.join(BACKEND_ROOT, 'dist');
const ZIP_PATH = path.join(BACKEND_ROOT, 'metacookbook-ocr-proxy.zip');

const zip = new AdmZip();

// 1. handler.js → ZIP 根目录
zip.addLocalFile(path.join(BACKEND_ROOT, 'handler.js'), '');

// 2. dist/ 下所有文件 → 剥离 dist/ 前缀
function addDirRecursive(dir, zipRoot) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      addDirRecursive(fullPath, path.join(zipRoot, entry.name));
    } else {
      zip.addLocalFile(fullPath, zipRoot);
    }
  }
}
addDirRecursive(DIST_DIR, '');

// 3. package.json → ZIP 根目录
zip.addLocalFile(path.join(BACKEND_ROOT, 'package.json'), '');

// 4. 设置 Unix 权限位 (rw-r--r--) — AGC Linux 容器需要
// adm-zip 默认 externalFileAttributes = 0，versionMadeBy OS = Windows (10)
// .NET ZipArchiveEntry.UnixMode 读取 versionMadeBy 高字节，仅当 OS=Unix (3) 时才生效
// AGC Linux 容器解压时根据 externalFileAttributes 设文件权限
for (const e of zip.getEntries()) {
  e.attr = 0o644 << 16;          // externalFileAttributes 上 16 位 = Unix 权限
  e.header.made = (3 << 8) | 20; // versionMadeBy: OS=Unix(3), version=2.0
}

// 输出 ZIP
zip.writeZip(ZIP_PATH);

const stat = fs.statSync(ZIP_PATH);
const sizeKB = (stat.size / 1024).toFixed(1);
console.log(`ZIP 构建完成:`);
console.log(`  路径: ${ZIP_PATH}`);
console.log(`  大小: ${stat.size} 字节 (${sizeKB} KB)`);

// 列出所有条目
console.log(`\n条目清单:`);
const entries = zip.getEntries();
for (const e of entries) {
  console.log(`  ${e.entryName}`);
}
console.log(`共 ${entries.length} 条`);
