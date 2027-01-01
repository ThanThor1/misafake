#!/bin/sh
# Đặt lại mật khẩu khi quên
cd "$(dirname "$0")" && docker compose run --rm init doi-mat-khau
