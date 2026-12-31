@echo off
rem Builds the two Windows helpers with the C# compiler that ships with Windows (no SDK needed).
setlocal
set CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe
cd /d "%~dp0"
if not exist bin mkdir bin
"%CSC%" -nologo -codepage:65001 -unsafe -optimize+ -platform:x64 -out:bin\PadHelper.exe src\helper\PadHelper.cs || exit /b 1
set WMD=C:\Windows\System32\WinMetadata
"%CSC%" -nologo -codepage:65001 -unsafe -optimize+ -platform:x64 -r:Microsoft.CSharp.dll -r:System.Core.dll -r:System.Runtime.dll -r:%WMD%\Windows.Foundation.winmd -r:%WMD%\Windows.Media.winmd -r:%WMD%\Windows.Storage.winmd -out:bin\PadTool.exe src\helper\PadTool.cs || exit /b 1
echo build ok
