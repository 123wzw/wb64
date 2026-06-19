@echo off
setlocal

set SCRIPT_DIR=%~dp0
set BUILD_DIR=%SCRIPT_DIR%build
set WEB_DIR=%SCRIPT_DIR%web\dist

if not exist "%BUILD_DIR%" mkdir "%BUILD_DIR%"
if not exist "%WEB_DIR%" mkdir "%WEB_DIR%"

cd /d "%BUILD_DIR%"

if "%EMSDK%"=="" (
    echo Error: Emscripten SDK not found. Please install and activate Emscripten first.
    echo Visit https://emscripten.org/docs/getting_started/downloads.html for instructions.
    exit /b 1
)

call emcmake cmake .. -DCMAKE_BUILD_TYPE=Release
if %errorlevel% neq 0 exit /b %errorlevel%

call emmake make
if %errorlevel% neq 0 exit /b %errorlevel%

copy /Y physics_engine.js "%WEB_DIR%\" >nul
copy /Y physics_engine.wasm "%WEB_DIR%\" >nul

echo Build complete! Output files are in %WEB_DIR%
endlocal
