@echo off
chcp 65001 >nul
setlocal
echo === Building AntigravitySplashLauncher.exe (Native x64 WPF, Silent Edition) ===
set "CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
set "WPF=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF"
if not exist "%CSC%" (
    echo [ERROR] .NET Framework 4.x csc.exe not found at %CSC%
    exit /b 1
)

set "ICON_ARG="
if exist "%~dp0assets\app.ico" set ICON_ARG=/win32icon:"%~dp0assets\app.ico"

"%CSC%" /nologo /target:winexe /optimize+ /platform:x64 ^
    /out:"%~dp0AntigravitySplashLauncher.exe" ^
    /r:"%WPF%\PresentationCore.dll" ^
    /r:"%WPF%\PresentationFramework.dll" ^
    /r:"%WPF%\WindowsBase.dll" ^
    /r:System.Xaml.dll ^
    %ICON_ARG% ^
    "%~dp0src\AntigravitySplashLauncher.cs"

if errorlevel 1 (
    echo [ERROR] Build failed!
    exit /b 1
)
echo [OK] Successfully built AntigravitySplashLauncher.exe
endlocal
