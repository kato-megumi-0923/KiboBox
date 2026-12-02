$ErrorActionPreference = 'Stop'
$projectPath = $PSScriptRoot
Push-Location -LiteralPath $projectPath
try {
    $arch = go env GOARCH
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $outputPath = Join-Path $projectPath 'build/星原奇波.exe'
    $mapOutputPath = Join-Path $projectPath 'build/KiboMap.exe'
    $compiledPath = Join-Path $projectPath "build/mygo/windows-$arch/KiboSelector.exe"
    Get-Process -Name 星原奇波,KiboSelector,KiboMap -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -in @($outputPath, $mapOutputPath, $compiledPath) } |
        ForEach-Object {
            Stop-Process -InputObject $_ -Force
            $_.WaitForExit()
        }
    go tool mygo build -platform "windows/$arch" -skip-installer
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Copy-Item -LiteralPath $compiledPath -Destination $outputPath -Force
    Copy-Item -LiteralPath $compiledPath -Destination $mapOutputPath -Force
}
finally {
    Pop-Location
}
