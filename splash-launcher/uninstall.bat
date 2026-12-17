@echo off
chcp 65001 >nul
setlocal
set "SILENT=0"
if /i "%~1"=="--silent" set "SILENT=1"
if /i "%~1"=="/silent" set "SILENT=1"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$desk = [Environment]::GetFolderPath('Desktop');" ^
    "$lnk = Join-Path $desk 'Antigravity 炫酷启动.lnk';" ^
    "if (Test-Path $lnk) { Remove-Item $lnk -Force; Write-Host '[完成] 已移除桌面快捷方式:' $lnk -ForegroundColor Green } else { Write-Host '[提示] 桌面未找到快捷方式，无需移除。' -ForegroundColor Yellow }"
if "%SILENT%"=="0" pause
endlocal
