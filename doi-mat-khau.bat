@echo off
chcp 65001 >nul
cd /d "%~dp0"
docker compose run --rm init doi-mat-khau
pause
