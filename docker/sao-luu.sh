#!/bin/sh
# Mỗi 30 phút kiểm tra một lần: hôm nay chưa có bản sao lưu và sổ có thay đổi thì tạo.
# Máy tắt ban đêm cũng không sao, lần mở máy kế tiếp sẽ sao lưu ngay.
export TZ=ICT-7
cd /sao-luu
while :; do
  sleep "${NGHI_TRUOC:-20}"; NGHI_TRUOC=1800
  file="tu-dong-$(date +%Y%m%d).json"
  # Ghi đè bản trong ngày để cuối ngày luôn có số liệu mới nhất
  if psql -qAt -v ON_ERROR_STOP=1 -c 'select app.export_backup()' > .tam 2> .loi && [ -s .tam ]; then
    chown "$(stat -c %u:%g .)" .tam; mv .tam "$file"; rm -f .loi
    ls -1 tu-dong-*.json | sort -r | tail -n +$((GIU_LAI + 1)) | while read -r cu; do rm -f "$cu"; done
  else
    echo "$(date '+%F %T') Sao lưu lỗi: $(cat .loi)"; rm -f .tam .loi
  fi
done
