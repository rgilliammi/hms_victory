@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
where py >nul 2>nul
if errorlevel 1 (
  python -B web\serve.py %*
) else (
  py -3 -B web\serve.py %*
)
set "result=%errorlevel%"
popd
if not "%result%"=="0" if /i not "%~1"=="--check" pause
exit /b %result%
