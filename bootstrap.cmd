@echo off
rem Cipher portable first-run bootstrap. Runs scripts\portable\bootstrap.mjs with the bundled
rem Node runtime when present, otherwise node.exe on PATH. Every refusal names itself.
setlocal
for %%I in ("%~dp0.") do set "ROOT=%%~fI"
set "NODE_EXE="
if exist "%ROOT%\runtime\node\node.exe" set "NODE_EXE=%ROOT%\runtime\node\node.exe"
if not defined NODE_EXE for %%N in (node.exe) do if not "%%~$PATH:N"=="" set "NODE_EXE=%%~$PATH:N"
if not defined NODE_EXE (
  echo [PORTABLE_NODE_NOT_FOUND] No bundled Node runtime and no node.exe on PATH.
  echo Install Node.js 22.5 or newer from https://nodejs.org/ and run bootstrap.cmd again.
  exit /b 1
)
"%NODE_EXE%" "%ROOT%\scripts\portable\bootstrap.mjs" %*
if errorlevel 1 exit /b 1
exit /b 0
