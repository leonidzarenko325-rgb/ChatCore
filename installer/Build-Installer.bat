@echo off
setlocal EnableExtensions
set "APP_VERSION=0.3.1"
title ChatCore %APP_VERSION% Builder

pushd "%~dp0" || (
    echo ERROR: Cannot open project directory.
    pause
    exit /b 1
)

echo ========================================
echo       ChatCore %APP_VERSION% WPF Builder
echo ========================================
echo.

echo [CHECK] Checking .NET SDK...
where dotnet >nul 2>&1
if errorlevel 1 (
    echo ERROR: .NET SDK was not found. Install the .NET 10 SDK.
    pause
    popd
    exit /b 1
)

if not exist "ChatCore.App\ChatCore.App.csproj" (
    echo ERROR: ChatCore.App.csproj was not found.
    pause
    popd
    exit /b 1
)

if not exist "installer\ChatCoreInstaller.iss" (
    echo ERROR: installer\ChatCoreInstaller.iss was not found.
    pause
    popd
    exit /b 1
)

echo.
echo [1/2] Publishing ChatCore %APP_VERSION% for Windows x64...
dotnet publish "ChatCore.App\ChatCore.App.csproj" -c Release -r win-x64 --self-contained true -p:PublishSingleFile=false -p:Version=%APP_VERSION% -p:AssemblyVersion=%APP_VERSION%.0 -p:FileVersion=%APP_VERSION%.0 -o "publish"
if errorlevel 1 (
    echo.
    echo ERROR: ChatCore build failed.
    pause
    popd
    exit /b 1
)

rem AssemblyName in ChatCore.App.csproj is ChatCore, so the output is ChatCore.exe.
if not exist "publish\ChatCore.exe" (
    echo ERROR: publish\ChatCore.exe was not created.
    echo Check AssemblyName in ChatCore.App.csproj.
    pause
    popd
    exit /b 1
)

echo.
echo [2/2] Looking for Inno Setup Compiler...
set "ISCC="

rem Prefer Inno Setup 7 in standard machine-wide locations.
if exist "%ProgramFiles%\Inno Setup 7\ISCC.exe" set "ISCC=%ProgramFiles%\Inno Setup 7\ISCC.exe"
if not defined ISCC if exist "%ProgramFiles(x86)%\Inno Setup 7\ISCC.exe" set "ISCC=%ProgramFiles(x86)%\Inno Setup 7\ISCC.exe"
if not defined ISCC if exist "%LOCALAPPDATA%\Programs\Inno Setup 7\ISCC.exe" set "ISCC=%LOCALAPPDATA%\Programs\Inno Setup 7\ISCC.exe"

rem Then check PATH (for custom Inno Setup installations).
if not defined ISCC (
    for /f "delims=" %%I in ('where ISCC.exe 2^>nul') do (
        if not defined ISCC set "ISCC=%%I"
    )
)

rem Keep Inno Setup 6 as a backward-compatible fallback.
if not defined ISCC if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles%\Inno Setup 6\ISCC.exe"
if not defined ISCC if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if not defined ISCC if exist "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" set "ISCC=%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe"

if not defined ISCC (
    echo.
    echo ERROR: Inno Setup Compiler was not found.
    echo Supported versions: Inno Setup 7 and 6.
    echo Install Inno Setup or add ISCC.exe to PATH.
    pause
    popd
    exit /b 2
)

echo Found compiler:
echo "%ISCC%"
echo.

echo Compiling ChatCore installer version %APP_VERSION%...
"%ISCC%" "installer\ChatCoreInstaller.iss" /DAppVersion=%APP_VERSION%
if errorlevel 1 (
    echo.
    echo ERROR: Inno Setup could not create the installer.
    pause
    popd
    exit /b 3
)

if not exist "installer-output\ChatCoreInstaller-%APP_VERSION%.exe" (
    echo.
    echo ERROR: Compiler returned success, but the expected installer was not found.
    echo Expected: installer-output\ChatCoreInstaller-%APP_VERSION%.exe
    pause
    popd
    exit /b 4
)

echo.
echo ========================================
echo SUCCESS: ChatCore %APP_VERSION% installer created.
echo Output: installer-output\ChatCoreInstaller-%APP_VERSION%.exe
echo ========================================
echo.
pause
popd
exit /b 0
