# build-zip.ps1 — 构建 AGC 部署 ZIP
#
# 步骤:
#   1. 创建 temp 目录（含正确平铺结构）
#   2. ZipFile.CreateFromDirectory 打 ZIP（标准静态方法，可靠）
#   3. 清理 temp 目录
#
# ZIP 布局（无 dist/ 前缀）:
#   handler.js
#   index.js, errors.js, contracts.js, router.js
#   handlers/health.js, handlers/ocr.js
#   services/baiduOcrProvider.js
#   *.d.ts, *.d.ts.map, *.js.map
#   package.json

$BackendRoot = $PSScriptRoot
$dst = "$BackendRoot\metacookbook-ocr-proxy.zip"
$tmp = "$BackendRoot\temp_zip_build"

# 清理旧产物
if (Test-Path $dst) { Remove-Item $dst -Force }
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }

# 1. 创建 temp 目录
New-Item -ItemType Directory -Path $tmp -Force | Out-Null

# 2. 复制 handler.js → 根目录
Copy-Item "$BackendRoot\handler.js" "$tmp\handler.js"

# 3. 复制 dist/ 下所有文件 → 剥离 dist/ 前缀
$distDir = "$BackendRoot\dist"
Get-ChildItem -Path $distDir -Recurse -File | ForEach-Object {
    $relPath = $_.FullName.Substring($distDir.Length + 1)
    $targetDir = Split-Path "$tmp\$relPath" -Parent
    if (-not (Test-Path $targetDir)) {
        New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    }
    Copy-Item $_.FullName "$tmp\$relPath"
}

# 4. 复制 package.json → 根目录
Copy-Item "$BackendRoot\package.json" "$tmp\package.json"

# 5. 用 .NET ZipFile.CreateFromDirectory 打 ZIP（标准静态方法）
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($tmp, $dst)

# 6. 清理
Remove-Item -Recurse -Force $tmp

# 输出结果
$zipFile = Get-Item $dst
$sizeKB = [math]::Round($zipFile.Length / 1KB, 1)
Write-Output "ZIP 构建完成:"
Write-Output "  路径: $dst"
Write-Output "  大小: $($zipFile.Length) 字节 ($sizeKB KB)"
