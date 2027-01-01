@echo off
chcp 65001 >nul
title So Gon
cd /d "%~dp0"
docker info >nul 2>&1
if errorlevel 1 (
  echo Docker chua chay. Hay mo Docker Desktop, doi den khi hien "Engine running" roi bam lai file nay.
  pause
  exit /b 1
)
if not exist .env docker run --rm -v "%cd%:/app" -w /app node:22-alpine node scripts/tao-env.mjs
if errorlevel 1 goto loi
echo Dang khoi dong So Gon, lan dau co the mat vai phut...
docker compose up -d --build
if errorlevel 1 goto loi
docker compose run --rm init tai-khoan
if errorlevel 1 goto loi
set CONG=8686
for /f "tokens=2 delims==" %%a in ('findstr /b "CONG=" .env') do set CONG=%%a
echo.
echo So Gon dang chay tai http://localhost:%CONG%
start "" http://localhost:%CONG%
timeout /t 5 >nul
exit /b 0
:loi
echo.
echo Khoi dong khong thanh cong. Hay chup man hinh nay gui cho nguoi cai dat.
pause
exit /b 1
