# Sổ Gọn – phần mềm kế toán nội bộ

Phần mềm chạy ngay trên máy tính của bạn, không cần Internet sau khi cài xong. Gồm: thu chi tiền mặt và tiền gửi, hóa đơn mua vào, hóa đơn bán ra, công nợ, khách hàng và nhà cung cấp, thiết lập.

Phần mềm **không** làm: kho, lương, tài sản cố định, tờ khai thuế, báo cáo tài chính, phát hành hóa đơn điện tử.

## Dùng trên Windows: chỉ cần một file

Gửi cho người dùng hai file trong thư mục `phat-hanh`:

- `SoGon-CaiDat-1.2.2.exe`: bấm đúp là cài và mở, không cần Docker, không cần mạng. Giao diện hiện bằng Chrome, Edge, Cốc Cốc hoặc Brave có sẵn trong máy.
- `HUONG-DAN.txt`: hướng dẫn sử dụng đầy đủ: cài đặt, nhập chứng từ, công nợ, khóa sổ, sao lưu, chuyển máy, quên mật khẩu, phím tắt. Sửa ở `may-tinh/HUONG-DAN.txt`, lúc đóng gói tự chép sang `phat-hanh`.

| Dữ liệu | Nằm ở đâu |
|---|---|
| Sổ kế toán | `%APPDATA%\SoGon\so` |
| Tài khoản đăng nhập | `%APPDATA%\SoGon\tai-khoan.json` (mật khẩu đã băm) |
| Bản sao lưu tự động, giữ 60 ngày | `Documents\Sổ Gọn\Sao lưu tự động` |
| Bộ nhớ đệm của cửa sổ, xóa được | `%APPDATA%\SoGon\trinh-duyet` |
| Nhật ký lỗi | `%APPDATA%\SoGon\loi.txt` |

**Tạo lại file cài sau khi sửa mã:** tăng `version` trong `package.json`, rồi chạy `./dong-goi.sh` (Linux, cần Docker) hoặc `npm install && npm run dong-goi` (Windows, cần Node 22 và NSIS). Người dùng chạy file cài mới đè lên bản cũ, dữ liệu giữ nguyên.

Mã riêng của bản Windows nằm trong `may-tinh/`: `main.mjs` (chương trình chính, chỉ nghe ở 127.0.0.1), `trinh-duyet.mjs` (tìm và mở trình duyệt), `cai-dat.nsi` (trình cài), `so.mjs` (database nhúng, sao lưu, khôi phục), `may-chu.mjs` (đăng nhập, đọc ghi dữ liệu). Quy tắc kế toán vẫn nằm trong `supabase/migrations`, dùng chung với bản Docker bên dưới. Phiên bản `@electric-sql/pglite` được khóa cứng vì định dạng sổ trên đĩa đi theo nó: trước khi nâng, thử mở một sổ cũ.

---

# Cách khác: chạy bằng Docker, dùng trên trình duyệt

Phần này chỉ dành cho ai muốn chạy như một máy chủ. Người dùng Windows bình thường không cần đọc.

- [1. Cài đặt lần đầu](#1-cài-đặt-lần-đầu)
- [2. Dùng hằng ngày](#2-dùng-hằng-ngày)
- [3. Bốn việc nên làm trước khi nhập chứng từ](#3-bốn-việc-nên-làm-trước-khi-nhập-chứng-từ)
- [4. Sao lưu và phục hồi](#4-sao-lưu-và-phục-hồi)
- [5. Chuyển sang máy khác](#5-chuyển-sang-máy-khác)
- [6. Khi gặp trục trặc](#6-khi-gặp-trục-trặc)
- [7. Dành cho người cài đặt](#7-dành-cho-người-cài-đặt)

## 1. Cài đặt lần đầu

Cần có mạng trong lần đầu để tải phần mềm (khoảng 1 GB).

1. Cài **Docker Desktop** từ <https://www.docker.com/products/docker-desktop/>, mở lên và đợi đến khi góc dưới bên trái hiện **Engine running**.
   Trong Docker Desktop, vào **Settings → General**, tích **Start Docker Desktop when you sign in** để phần mềm tự chạy khi mở máy.
2. Chép thư mục này vào một chỗ cố định, ví dụ `D:\SoGon`. Đừng để trong thư mục tạm hoặc Downloads.
3. Khởi động:
   - **Windows:** bấm đúp vào `khoi-dong.bat`
   - **macOS / Linux:** mở Terminal tại thư mục này và chạy `./khoi-dong.sh`
4. Lần đầu mất vài phút. Khi được hỏi, nhập **email** và **mật khẩu** (ít nhất 8 ký tự). Đây là tài khoản duy nhất của phần mềm, hãy ghi lại cẩn thận. Email chỉ dùng làm tên đăng nhập, không có thư nào được gửi đi.
5. Trình duyệt tự mở <http://localhost:8686>. Đăng nhập là dùng được. Nên lưu trang này vào dấu trang.

## 2. Dùng hằng ngày

Khi Docker Desktop đang chạy thì chỉ cần mở <http://localhost:8686>. Nếu không vào được, chạy lại `khoi-dong`.

| Phím | Tác dụng |
|---|---|
| `Enter` | Sang ô kế tiếp. Ở ô cuối cùng của bảng thì thêm dòng mới |
| `Shift` + `Enter` | Quay lại ô trước |
| `Ctrl` + `S` | Cất, vẫn ở lại chứng từ |
| `Ctrl` + `Shift` + `S` | Cất và Thêm |
| `Ctrl` + `Q` | Cất và Đóng |
| `Ctrl` + `Insert` / `Ctrl` + `Delete` | Thêm dòng / xóa dòng đang đứng |
| `F9` / `F3` | Thêm nhanh / chọn khách hàng, nhà cung cấp |
| `Ctrl` + `1` | Thêm mới (ở Tiền mặt, Tiền gửi là thu tiền; `Ctrl` + `2` là chi tiền) |
| `Ctrl` + `E`, `Ctrl` + `D`, `Ctrl` + `Shift` + `C` | Sửa, xóa, nhân bản |
| `Alt` + `B` / `Alt` + `N` | Chứng từ ngay trước / ngay sau trong danh sách |
| `Esc` | Đóng (hỏi lại nếu chưa cất) |
| `Ctrl` + `?` | Xem đủ danh sách phím tắt |

- Ô ngày gõ tắt được: `5/3` là ngày 05/03 năm nay, `050326` là 05/03/2026.
- Ô chọn khách hàng, tài khoản gõ không dấu vẫn tìm được.
- Tiền thừa khi thu/trả theo hóa đơn tự ghi thành **ứng trước**, dùng để trừ vào hóa đơn sau.
- Rút tiền gửi về quỹ, nộp tiền vào ngân hàng: chỉ lập **một** phiếu, phiếu tự hiện ở cả hai sổ.

Tắt phần mềm: chạy `tat`. Dữ liệu vẫn còn nguyên.

## 3. Bốn việc nên làm trước khi nhập chứng từ

Vào **Thiết lập**:

1. **Thông tin công ty**: tên, mã số thuế, địa chỉ (in trên biên bản đối chiếu công nợ).
2. **Số dư đầu kỳ**: chọn ngày bắt đầu ghi sổ, nhập tiền trong quỹ, tiền trong ngân hàng, công nợ của từng khách hàng và nhà cung cấp tính đến hết ngày hôm trước.
3. **Mặc định chứng từ**: kiểm tra tài khoản hạch toán, ngưỡng cảnh báo trả tiền mặt (mặc định 5.000.000 đồng).
4. Nếu công ty có nhiều tài khoản ngân hàng: vào **Danh mục tài khoản**, thêm tài khoản con của 112, ví dụ `1121A - Vietcombank`, `1121B - BIDV`. Sổ tiền gửi xem được riêng từng tài khoản.

Các mức cảnh báo và tài khoản mặc định chỉ để tham khảo. Quy định thuế có thể thay đổi, hãy đối chiếu văn bản hiện hành.

## 4. Sao lưu và phục hồi

**Tự động.** Khi phần mềm đang chạy, mỗi ngày có một file `tu-dong-YYYYMMDD.json` trong thư mục `sao-luu`, giữ 60 bản gần nhất.

> File tự động nằm cùng ổ cứng với dữ liệu, nên **hỏng ổ cứng là mất cả hai**. Mỗi tuần hãy chép một bản ra USB hoặc Google Drive. Có thể đổi luôn chỗ lưu sang thư mục Google Drive/OneDrive bằng cách thêm vào file `.env` dòng `THU_MUC_SAO_LUU=D:/OneDrive/SoGon` rồi chạy lại `khoi-dong`.

**Bằng tay.** Thiết lập → Sao lưu, phục hồi → **Tải file sao lưu**. Nên làm trước khi khóa sổ và cuối mỗi tháng.

**Phục hồi.** Thiết lập → Sao lưu, phục hồi → chọn file (`.json` tự động hoặc tải tay đều được). Phục hồi **thay toàn bộ** dữ liệu đang có bằng dữ liệu trong file. Nếu file bị hỏng, dữ liệu đang có được giữ nguyên.

File sao lưu chứa toàn bộ số liệu công ty và không đặt mật khẩu, hãy cất giữ cẩn thận.

> **Không** chạy `docker compose down -v` và không xóa volume `so-gon_db-data` trong Docker Desktop: đó là nơi chứa toàn bộ dữ liệu.

## 5. Chuyển sang máy khác

1. Máy cũ: tải file sao lưu.
2. Máy mới: cài đặt như mục 1, đăng nhập, vào Phục hồi và chọn file đó.

Không cần chép file `.env` hay thư mục dữ liệu của Docker.

## 6. Khi gặp trục trặc

| Hiện tượng | Cách xử lý |
|---|---|
| Không mở được trang | Mở Docker Desktop, đợi **Engine running**, chạy lại `khoi-dong` |
| Quên mật khẩu | Chạy `doi-mat-khau` |
| Báo cổng 8686 đang bận | Mở file `.env`, đổi `CONG=8686` thành số khác, ví dụ `8690`, rồi chạy lại `khoi-dong` |
| "Sổ đã khóa đến hết ngày…" | Thiết lập → Khóa sổ để mở khóa. Nên khóa lại sau khi sửa |
| "Không thể xóa hóa đơn…" | Hóa đơn đã có phiếu thu/chi. Xóa phiếu đó hoặc bỏ đối trừ trước |
| Nghi ngờ số liệu | Thiết lập → Sao lưu, phục hồi → **Kiểm tra số liệu** |

**Xem trên điện thoại cùng Wi-Fi:** trong `.env` đổi `DIA_CHI=127.0.0.1` thành `DIA_CHI=0.0.0.0`, chạy lại `khoi-dong`, rồi mở `http://<địa-chỉ-IP-máy-tính>:8686` trên điện thoại. Kết nối này không mã hóa, chỉ bật ở mạng nhà hoặc văn phòng tin cậy.

---

## 7. Dành cho người cài đặt

### Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `src/` | Giao diện React + Vite + TypeScript + Tailwind |
| `supabase/migrations/` | Toàn bộ database: bảng, ràng buộc, hàm nghiệp vụ, RLS |
| `docker/`, `docker-compose.yml` | Bộ chạy trên máy: Postgres, Supabase Auth (GoTrue), PostgREST, nginx |
| `tests/` | Test tự động |

Nguyên tắc: mọi thao tác ghi chứng từ đi qua hàm Postgres (`save_voucher`, `save_invoice`…) trong một transaction. Số dư và công nợ luôn cộng từ bút toán. Trình duyệt không có quyền ghi trực tiếp vào bảng chứng từ.

### Chạy thử khi lập trình (Node 22 trở lên)

```bash
npm install
./khoi-dong.sh       # cần database đang chạy, lệnh này cũng tạo .env
npm run dev          # http://localhost:5173
```

### Kiểm thử

```bash
npm test             # test nghiệp vụ trên Postgres nhúng, không cần Docker
npm run typecheck
```

`tests/db/kich-ban-chinh.test.ts` là kịch bản nghiệm thu với các con số bắt buộc.

### Cập nhật phiên bản

Tải file sao lưu, chép đè mã nguồn mới (giữ `.env` và `sao-luu`), chạy lại `khoi-dong`. Thay đổi database được áp dụng tự động. Không sửa file migration đã phát hành, hãy thêm file mới.

### Đưa lên mạng bằng Supabase Cloud (không bắt buộc)

1. Tạo project ở <https://supabase.com>.
2. **Authentication → Sign In / Providers**: tắt **Allow new users to sign up**. Làm bước này **trước** khi tạo tài khoản, vì tài khoản đăng nhập đầu tiên sẽ trở thành chủ sổ.
3. Đưa cấu trúc database lên:
   ```bash
   npx supabase login
   npx supabase link --project-ref <mã-project>
   npx supabase db push
   ```
4. **Authentication → Users → Add user**: tạo tài khoản, tích **Auto Confirm User**.
5. Chép `.env.example` thành `.env.production.local`, điền URL và khóa **anon/publishable**. Không bao giờ dùng khóa `service_role`/`secret` ở đây.
6. `npm run build` rồi đưa thư mục `dist` lên Vercel, Netlify hoặc Cloudflare Pages. File `public/_redirects` và `vercel.json` đã cấu hình sẵn để tải lại trang không bị lỗi 404.
7. Đăng nhập ngay một lần để nhận quyền chủ sổ.

Bản Cloud không có sao lưu tự động vào thư mục `sao-luu`, hãy dùng nút **Tải file sao lưu**.

### Bí mật

`.env` được tạo ngẫu nhiên trên từng máy, đã nằm trong `.gitignore`. Khóa `SERVICE_ROLE_KEY` chỉ dùng trong container `init` để tạo tài khoản, không có trong giao diện web.
