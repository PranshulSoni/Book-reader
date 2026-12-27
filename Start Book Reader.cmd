@echo off
rem Opens Book Reader on this laptop. Keep the small window open while you read.
cd /d "%~dp0"
curl -s -o nul http://localhost:4173 && (start "" http://localhost:4173 & exit /b)
if not exist node_modules call npm ci
call npm start
if errorlevel 1 pause
