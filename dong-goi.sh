#!/bin/sh
# Tạo file cài Windows trên máy Linux (cần Node 22 và Docker). Kết quả: phat-hanh/SoGon-CaiDat-<phiên bản>.exe
set -e
cd "$(dirname "$0")"
npm run dong-goi
cp may-tinh/HUONG-DAN.txt phat-hanh/HUONG-DAN.txt
