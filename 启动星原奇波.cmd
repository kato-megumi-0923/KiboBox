@echo off
cd /d "%~dp0"
chcp 65001 >nul
if not exist "build\星原奇波.exe" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build.ps1"
    if errorlevel 1 (
        pause
        exit /b 1
    )
)
start "" "%~dp0build\星原奇波.exe"
