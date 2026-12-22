
@echo off
setlocal EnableExtensions
title ChatCore 0.2.0 Builder

pushd "%~dp0"
if errorlevel 1 (
    echo ERROR: Cannot open project directory.
    pause
    exit /b 1
)

echo ========================================
echo       ChatCore 0.2.0 WPF Builder
echo ========================================
echo.

where dotnet >nul 2>&1
if errorlevel 1 (
    echo ERROR: .NET SDK not found.
    pause
    popd
    exit /b 1
)

set "PROJECT_FILE="
set "ISS_FILE="
set "ISCC="

echo Searching for ChatCore.App.csproj...

REM Check common application project locations first.
for %%P in (
    "%~dp0ChatCore.App\ChatCore.App.csproj"
    "%~dp0src\ChatCore.App\ChatCore.App.csproj"
    "%~dp0ChatCore-Windows-0.2.0\ChatCore.App\ChatCore.App.csproj"
    "%~dp0ChatCore-Windows-0.2.0\src\ChatCore.App\ChatCore.App.csproj"
) do (
    if not defined PROJECT_FILE if exist "%%~P" set "PROJECT_FILE=%%~P"
)

REM Search recursively, excluding installer/build output folders.
if not defined PROJECT_FILE (
    for /f "delims=" %%F in ('where /r "%~dp0" ChatCore.App.csproj 2^>nul') do (
        echo %%F | findstr /i /c:"\installer\" /c:"\publish\" /c:"\bin\" /c:"\obj\" >nul
        if errorlevel 1 if not defined PROJECT_FILE set "PROJECT_FILE=%%F"
    )
)

if not defined PROJECT_FILE (
    echo.
    echo ERROR: ChatCore.App.csproj was not found.
    echo Check that the application project is included in this folder.
    pause
    popd
    exit /b 1
)

echo Found project:
echo "%PROJECT_FILE%"
echo.

echo [1/2] Publishing ChatCore for Windows x64...

dotnet publish "%PROJECT_FILE%" ^
    -c Release ^
    -r win-x64 ^
    --self-contained true ^
    -p:PublishSingleFile=false ^
    -o "%~dp0publish"

if errorlevel 1 (
    echo.
    echo ERROR: ChatCore build failed.
    pause
    popd
    exit /b 1
)

echo.
echo Searching for ChatCoreInstaller.iss...

for %%P in (
    "%~dp0installer\ChatCoreInstaller.iss"
    "%~dp0ChatCoreInstaller.iss"
    "%~dp0ChatCore-Windows-0.2.0\installer\ChatCoreInstaller.iss"
) do (
    if not defined ISS_FILE if exist "%%~P" set "ISS_FILE=%%~P"
)

if not defined ISS_FILE (
    for /f "delims=" %%F in ('where /r "%~dp0" ChatCoreInstaller.iss 2^>nul') do (
        if not defined ISS_FILE set "ISS_FILE=%%F"
    )
)

if not defined ISS_FILE (
    echo ERROR: ChatCoreInstaller.iss was not found.
    pause
    popd
    exit /b 2
)

echo Found installer script:
echo "%ISS_FILE%"
echo.

echo [2/2] Looking for Inno Setup Compiler...

set "ISCC="

REM Search in PATH first.
for /f "delims=" %%I in ('where ISCC.exe 2^>nul') do (
    if not defined ISCC set "ISCC=%%I"
)

REM Inno Setup 7 locations.
if not defined ISCC if exist "%ProgramFiles(x86)%\Inno Setup 7\ISCC.exe" (
    set "ISCC=%ProgramFiles(x86)%\Inno Setup 7\ISCC.exe"
)

if not defined ISCC if exist "%ProgramFiles%\Inno Setup 7\ISCC.exe" (
    set "ISCC=%ProgramFiles%\Inno Setup 7\ISCC.exe"
)

REM Inno Setup 6 fallback.
if not defined ISCC if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" (
    set "ISCC=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
)

if not defined ISCC if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" (
    set "ISCC=%ProgramFiles%\Inno Setup 6\ISCC.exe"
)

if not defined ISCC (
    echo ERROR: Inno Setup Compiler not found.
    pause
    popd
    exit /b 2
)

echo Using Inno Setup Compiler:
echo "%ISCC%"
echo.

"%ISCC%" "%ISS_FILE%" /DAppVersion=0.2.0

if errorlevel 1 (
    echo.
    echo ERROR: Installer compilation failed.
    pause
    popd
    exit /b 3
)

echo.
echo ========================================
echo SUCCESS!
echo ChatCore build completed.
echo ========================================

pause
popd
exit /b 0