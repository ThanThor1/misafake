#!/bin/sh
# Tắt Sổ Gọn. Dữ liệu vẫn còn nguyên.
cd "$(dirname "$0")" && docker compose stop && echo 'Đã tắt. Dữ liệu vẫn còn nguyên.'
