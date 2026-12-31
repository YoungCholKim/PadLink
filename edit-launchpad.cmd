@echo off
rem Opens the launchpad editor in the PC browser (PadLink must be running).
cd /d "%~dp0"
node src\main.js edit
if errorlevel 1 pause
