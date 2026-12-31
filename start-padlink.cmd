@echo off
rem Starts PadLink in the background; if it already runs, shows the menu on the iPad again.
cd /d "%~dp0"
node src\main.js menu >nul 2>&1
if errorlevel 1 start "" wscript.exe "%~dp0scripts\run-hidden.vbs"
