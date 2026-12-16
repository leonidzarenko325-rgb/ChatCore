
@echo off
setlocal
cd /d "%~dp0"

title ChatCore Installer Builder

echo ========================================
echo       ChatCore Installer Builder
echo ========================================
echo.

echo [1/3] Publishing ChatCore...

dotnet publish "ChatCore.App\ChatCore.App.csproj" -c Release -r win-x64 --self-contained true -p:WindowsAppSDKSelfContained=true -p:WindowsPackageType=None -o "publish"

if errorlevel 1 (
    echo ERROR: ChatCore publish failed.
    pause
    exit /b 1
)

if not exist "publish\ChatCore.exe" (
    echo ERROR: ChatCore.exe was not found in publish.
    pause
    exit /b 2
)

echo.
echo [2/3] Locating Inno Setup Compiler...

set "ISCC="

for %%V in (7 6) do (
    if not defined ISCC if exist "%ProgramFiles(x86)%\Inno Setup %%V\ISCC.exe" set "ISCC=%ProgramFiles(x86)%\Inno Setup %%V\ISCC.exe"
    if not defined ISCC if exist "%ProgramFiles%\Inno Setup %%V\ISCC.exe" set "ISCC=%ProgramFiles%\Inno Setup %%V\ISCC.exe"
)

if not defined ISCC for %%I in (ISCC.exe) do set "ISCC=%%~$PATH:I"

if not defined ISCC (
    echo ERROR: Inno Setup Compiler not found.
    pause
    exit /b 3
)

echo.
echo [3/3] Building installer...

if not exist "installer-output" mkdir "installer-output"

"%ISCC%" "installer\ChatCoreInstaller.iss" /DAppVersion=0.1.0

if errorlevel 1 (
    echo ERROR: Installer compilation failed.
    pause
    exit /b 5
)

echo.
echo SUCCESS!
echo Output: installer-output\ChatCoreInstaller.exe
pause
