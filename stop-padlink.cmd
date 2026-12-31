@echo off
rem Stops PadLink and turns the extra monitor off.
cd /d "%~dp0"
node src\main.js quit
%WINDIR%\System32\timeout.exe /t 3 >nul
