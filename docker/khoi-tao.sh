#!/bin/sh
# Lệnh:  (trống)        cập nhật cấu trúc database
#        tai-khoan      tạo tài khoản đăng nhập nếu chưa có
#        doi-mat-khau   đặt lại mật khẩu khi quên
set -e
q() { psql -v ON_ERROR_STOP=1 -qAt "$@"; }

cap_nhat() {
  q -c "create schema if not exists supabase_migrations;
        create table if not exists supabase_migrations.schema_migrations (version text primary key, name text, statements text[]);"
  for f in /migrations/*.sql; do
    ten=$(basename "$f" .sql); ma=${ten%%_*}
    if [ -z "$(q -c "select 1 from supabase_migrations.schema_migrations where version = '$ma'")" ]; then
      echo "Cập nhật database: $ten"
      psql -v ON_ERROR_STOP=1 -q -1 -f "$f" -c "insert into supabase_migrations.schema_migrations (version, name) values ('$ma', '${ten#*_}')"
    fi
  done
  q -c "notify pgrst, 'reload schema'"
  echo "Database đã sẵn sàng."
}

nhap_mat_khau() {
  if [ -n "$MAT_KHAU" ]; then return; fi
  while :; do
    printf 'Mật khẩu (ít nhất 8 ký tự, khi gõ sẽ không hiện chữ): '; stty -echo 2>/dev/null || true; read -r MAT_KHAU; stty echo 2>/dev/null || true; echo
    if [ ${#MAT_KHAU} -lt 8 ]; then echo 'Mật khẩu quá ngắn, hãy nhập lại.'; continue; fi
    printf 'Nhập lại mật khẩu: '; stty -echo 2>/dev/null || true; read -r LAI; stty echo 2>/dev/null || true; echo
    [ "$MAT_KHAU" = "$LAI" ] && return
    echo 'Hai lần nhập không giống nhau, hãy nhập lại.'
  done
}

case "$1" in
  '') cap_nhat ;;
  tai-khoan)
    if [ "$(q -c 'select count(*) from auth.users')" != 0 ]; then exit 0; fi
    echo; echo '=== TẠO TÀI KHOẢN ĐĂNG NHẬP (chỉ làm một lần) ==='
    while [ -z "$EMAIL" ]; do printf 'Email đăng nhập: '; read -r EMAIL; case "$EMAIL" in *?@?*.?*) ;; *) echo 'Email chưa đúng.'; EMAIL='' ;; esac; done
    nhap_mat_khau
    # Dùng psql để ghép JSON cho đúng ký tự đặc biệt
    than=$(q -v e="$EMAIL" -v p="$MAT_KHAU" <<'SQL'
select json_build_object('email', :'e', 'password', :'p', 'email_confirm', true);
SQL
)
    if wget -q -O /dev/null --header 'Content-Type: application/json' --header "Authorization: Bearer $SERVICE_ROLE_KEY" --post-data "$than" http://auth:9999/admin/users; then
      echo "Đã tạo tài khoản $EMAIL."
    else
      echo 'LỖI: không tạo được tài khoản. Kiểm tra email và mật khẩu rồi chạy lại.'; exit 1
    fi ;;
  doi-mat-khau)
    EMAIL=$(q -c "select u.email from auth.users u left join public.app_members m on m.user_id = u.id order by m.created_at nulls last, u.created_at limit 1")
    if [ -z "$EMAIL" ]; then echo 'Chưa có tài khoản nào. Hãy chạy khoi-dong trước.'; exit 1; fi
    echo "Đặt lại mật khẩu cho: $EMAIL"; nhap_mat_khau
    q -v e="$EMAIL" -v p="$MAT_KHAU" <<'SQL'
update auth.users set encrypted_password = extensions.crypt(:'p', extensions.gen_salt('bf', 10)), updated_at = now() where email = :'e';
delete from auth.sessions where user_id = (select id from auth.users where email = :'e');
SQL
    echo 'Đã đổi mật khẩu. Hãy đăng nhập lại.' ;;
  *) echo "Không hiểu lệnh: $1"; exit 1 ;;
esac
