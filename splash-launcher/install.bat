@echo off
chcp 65001 >nul
setlocal
set "SILENT=0"
if /i "%~1"=="--silent" set "SILENT=1"
if /i "%~1"=="/silent" set "SILENT=1"
echo ============================================================
echo   Antigravity 星空破界启动动画（无音乐静音版）— 快捷方式安装
echo ============================================================
echo.
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "EXE=%ROOT%\AntigravitySplashLauncher.exe"

if not exist "%EXE%" (
    echo [提示] 未检测到 AntigravitySplashLauncher.exe，正在自动编译...
    call "%ROOT%\build.bat"
    if errorlevel 1 exit /b 1
)

set "PROXY="
if "%SILENT%"=="0" (
    echo [可选] 如果你需要仅对 Antigravity 生效的本地代理（如 http://127.0.0.1:7897），
    echo 请直接输入代理地址并回车；如不需要代理，请直接按回车跳过：
    set /p "PROXY=代理地址 (留空回车跳过): "
)

set "SL_ROOT=%ROOT%"
set "SL_PROXY=%PROXY%"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$root = $env:SL_ROOT;" ^
    "$cfgPath = Join-Path $root 'config.json';" ^
    "$proxy = ([string]$env:SL_PROXY).Trim();" ^
    "if ($proxy -ne '' -and (Test-Path $cfgPath)) { $cfg = Get-Content $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json; $cfg.proxyUrl = $proxy; $utf8NoBom = New-Object System.Text.UTF8Encoding $false; [System.IO.File]::WriteAllText($cfgPath, (($cfg | ConvertTo-Json -Depth 4) + [Environment]::NewLine), $utf8NoBom) };" ^
    "$cands = @(\"$env:LOCALAPPDATA\Programs\Antigravity\Antigravity.exe\",\"$env:ProgramFiles\Antigravity\Antigravity.exe\");" ^
    "$found = $cands | Where-Object { Test-Path $_ } | Select-Object -First 1;" ^
    "if ($found) { Write-Host '[OK] 已自动识别 Antigravity:' $found -ForegroundColor Green } else { Write-Host '[提示] 未在默认路径找到 Antigravity.exe，请安装后手动编辑 config.json 中的 targetExe。' -ForegroundColor Yellow };" ^
    "$desk = [Environment]::GetFolderPath('Desktop');" ^
    "$lnkPath = Join-Path $desk 'Antigravity 炫酷启动.lnk';" ^
    "$ws = New-Object -ComObject WScript.Shell;" ^
    "$sc = $ws.CreateShortcut($lnkPath);" ^
    "$sc.TargetPath = Join-Path $root 'AntigravitySplashLauncher.exe';" ^
    "$sc.WorkingDirectory = $root;" ^
    "$ico = Join-Path $root 'assets\app.ico';" ^
    "if (Test-Path $ico) { $sc.IconLocation = \"$ico,0\" } elseif ($found) { $sc.IconLocation = \"$found,0\" };" ^
    "$sc.Description = 'Antigravity Cosmic Rift Splash Launcher (Silent)';" ^
    "$sc.Save();" ^
    "Write-Host ''; Write-Host \"[完成] 已在桌面创建快捷方式: $lnkPath\" -ForegroundColor Cyan;" ^
    "Write-Host '[提示] 播放途中随时可按 ESC / 双击跳过，或运行 uninstall.bat 一键移除。' -ForegroundColor Gray;"

if "%SILENT%"=="0" (
    echo.
    pause
)
endlocal
