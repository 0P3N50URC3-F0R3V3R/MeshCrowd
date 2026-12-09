@echo off
setlocal
cd /d "%~dp0"
echo Building updater.exe and update-server.exe ...
if exist obj rmdir /s /q obj
dotnet publish Updater.csproj -c Release -p:UpdaterName=updater -o dist\updater -nologo
if errorlevel 1 exit /b 1
if exist obj rmdir /s /q obj
dotnet publish Updater.csproj -c Release -p:UpdaterName=update-server -o dist\update-server -nologo
if errorlevel 1 exit /b 1
copy /y dist\updater\updater.exe ..\updater.exe >nul
copy /y dist\update-server\update-server.exe ..\update-server.exe >nul
echo Done: %~dp0..\updater.exe and ..\update-server.exe
