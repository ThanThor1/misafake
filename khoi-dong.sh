#!/bin/sh
# Khởi động Sổ Gọn trên macOS / Linux
set -e
cd "$(dirname "$0")"
if ! docker info >/dev/null 2>&1; then echo 'Docker chưa chạy. Hãy mở Docker Desktop, đợi nó sẵn sàng rồi chạy lại.'; exit 1; fi
[ -f .env ] || docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" -w /app node:22-alpine node scripts/tao-env.mjs
docker compose up -d --build
docker compose run --rm init tai-khoan
CONG=$(sed -n 's/^CONG=//p' .env)
echo; echo "Sổ Gọn đang chạy tại: http://localhost:${CONG:-8686}"
(open "http://localhost:${CONG:-8686}" || xdg-open "http://localhost:${CONG:-8686}") >/dev/null 2>&1 || true
