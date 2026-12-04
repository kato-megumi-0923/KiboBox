$ErrorActionPreference = 'Stop'
$projectPath = $PSScriptRoot
Push-Location -LiteralPath $projectPath
try {
    # 版本号 + 构建日期写进 web/version.json，供 main.go 注入窗口标题与前端显示。
    $meta = Get-Content -LiteralPath (Join-Path $projectPath 'mygo.json') -Raw | ConvertFrom-Json
    $buildDate = Get-Date -Format 'yyyyMMdd'
    # 精确到秒的 UTC 构建时间，供静默更新比较新旧版本（本地重建的包不会被旧版覆盖）。
    $builtAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    $payload = [ordered]@{
        version = $meta.version
        build   = $buildDate
        builtAt = $builtAt
        display = "$($meta.version) · $buildDate"
    } | ConvertTo-Json
    $versionPath = Join-Path $projectPath 'web/version.json'
    [System.IO.File]::WriteAllText($versionPath, $payload, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Version: $($meta.version) · $buildDate"

    $arch = go env GOARCH
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $outputPath = Join-Path $projectPath 'build/KiboBox.exe'
    $compiledPath = Join-Path $projectPath "build/mygo/windows-$arch/KiboBox.exe"
    Get-Process -Name KiboBox -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -in @($outputPath, $compiledPath) } |
        ForEach-Object {
            Stop-Process -InputObject $_ -Force
            $_.WaitForExit()
        }
    go tool mygo build -platform "windows/$arch" -skip-installer
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Copy-Item -LiteralPath $compiledPath -Destination $outputPath -Force
}
finally {
    Pop-Location
}
