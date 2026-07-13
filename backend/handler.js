// handler.js — AGC Cloud Functions 容器入口
//
// AGC Node.js 内置 runtime 在 ZIP 解压根目录查找 handler.js。
// 一行转发到 index.js（后者已将 dist/ 函数导出名对齐为 handler）。
//
// AGC 控制台"函数入口"字段填：
//   handler.handler
module.exports = require('./index.js');
