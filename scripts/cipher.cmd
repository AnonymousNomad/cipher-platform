@echo off
setlocal EnableExtensions
chcp 65001 >nul
rem THE CIPHER TERMINAL launcher. Resolves node from NODE_EXE or PATH and runs
rem src\tui\main.mjs next to this script's repository root.
if defined NODE_EXE (set "NODE_BIN=%NODE_EXE%") else (set "NODE_BIN=node")
"%NODE_BIN%" "%~dp0..\src\tui\main.mjs" %*
exit /b %ERRORLEVEL%
