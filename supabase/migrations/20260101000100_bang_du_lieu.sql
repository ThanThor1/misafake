-- =====================================================================
-- SỔ GỌN - 1/5: Bảng dữ liệu
-- Quy ước:
--   * Tiền: numeric(18,0) - luôn tròn đồng, không dùng float.
--   * Số dư, công nợ KHÔNG được lưu ở bất kỳ bảng nào, luôn tính từ chứng từ.
--   * schema "app" chứa hàm nội bộ, không lộ ra API. Hàm gọi từ web nằm ở "public".
-- =====================================================================

create schema if not exists app;

-- Ngày hôm nay theo giờ Việt Nam
create or replace function app.today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;

-- ---------------------------------------------------------------------
-- Người được phép dùng dữ liệu (tài khoản đăng nhập đầu tiên tự thành chủ sổ)
-- ---------------------------------------------------------------------
create table public.app_members (
  user_id    uuid primary key,
  email      text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Danh mục tài khoản
-- ---------------------------------------------------------------------
create table public.accounts (
  code        text primary key check (code ~ '^[0-9]{3}[0-9A-Za-z.\-]{0,17}$'),
  name        text not null check (btrim(name) <> ''),
  parent_code text references public.accounts(code),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Danh mục rút gọn theo Thông tư 133, người dùng thêm/sửa được
insert into public.accounts (code, name, parent_code) values
  ('111',   'Tiền mặt', null),
  ('1111',  'Tiền mặt - Tiền Việt Nam', '111'),
  ('1112',  'Tiền mặt - Ngoại tệ', '111'),
  ('112',   'Tiền gửi ngân hàng', null),
  ('1121',  'Tiền gửi ngân hàng - Tiền Việt Nam', '112'),
  ('1122',  'Tiền gửi ngân hàng - Ngoại tệ', '112'),
  ('128',   'Đầu tư nắm giữ đến ngày đáo hạn', null),
  ('131',   'Phải thu của khách hàng', null),
  ('133',   'Thuế GTGT được khấu trừ', null),
  ('1331',  'Thuế GTGT được khấu trừ của hàng hóa, dịch vụ', '133'),
  ('1332',  'Thuế GTGT được khấu trừ của tài sản cố định', '133'),
  ('138',   'Phải thu khác', null),
  ('1386',  'Cầm cố, thế chấp, ký quỹ, ký cược', '138'),
  ('1388',  'Phải thu khác', '138'),
  ('141',   'Tạm ứng', null),
  ('152',   'Nguyên liệu, vật liệu', null),
  ('153',   'Công cụ, dụng cụ', null),
  ('154',   'Chi phí sản xuất, kinh doanh dở dang', null),
  ('155',   'Thành phẩm', null),
  ('156',   'Hàng hóa', null),
  ('157',   'Hàng gửi đi bán', null),
  ('211',   'Tài sản cố định', null),
  ('242',   'Chi phí trả trước', null),
  ('331',   'Phải trả cho người bán', null),
  ('333',   'Thuế và các khoản phải nộp Nhà nước', null),
  ('3331',  'Thuế giá trị gia tăng phải nộp', '333'),
  ('33311', 'Thuế GTGT đầu ra', '3331'),
  ('33312', 'Thuế GTGT hàng nhập khẩu', '3331'),
  ('3334',  'Thuế thu nhập doanh nghiệp', '333'),
  ('3335',  'Thuế thu nhập cá nhân', '333'),
  ('3338',  'Thuế bảo vệ môi trường và các loại thuế khác', '333'),
  ('3339',  'Phí, lệ phí và các khoản phải nộp khác', '333'),
  ('334',   'Phải trả người lao động', null),
  ('335',   'Chi phí phải trả', null),
  ('338',   'Phải trả, phải nộp khác', null),
  ('3382',  'Kinh phí công đoàn', '338'),
  ('3383',  'Bảo hiểm xã hội', '338'),
  ('3384',  'Bảo hiểm y tế', '338'),
  ('3385',  'Bảo hiểm thất nghiệp', '338'),
  ('3386',  'Nhận ký quỹ, ký cược', '338'),
  ('3387',  'Doanh thu chưa thực hiện', '338'),
  ('3388',  'Phải trả, phải nộp khác', '338'),
  ('341',   'Vay và nợ thuê tài chính', null),
  ('3411',  'Các khoản đi vay', '341'),
  ('411',   'Vốn đầu tư của chủ sở hữu', null),
  ('421',   'Lợi nhuận sau thuế chưa phân phối', null),
  ('511',   'Doanh thu bán hàng và cung cấp dịch vụ', null),
  ('5111',  'Doanh thu bán hàng hóa', '511'),
  ('5112',  'Doanh thu bán thành phẩm', '511'),
  ('5113',  'Doanh thu cung cấp dịch vụ', '511'),
  ('5118',  'Doanh thu khác', '511'),
  ('515',   'Doanh thu hoạt động tài chính', null),
  ('632',   'Giá vốn hàng bán', null),
  ('635',   'Chi phí tài chính', null),
  ('642',   'Chi phí quản lý kinh doanh', null),
  ('6421',  'Chi phí bán hàng', '642'),
  ('6422',  'Chi phí quản lý doanh nghiệp', '642'),
  ('711',   'Thu nhập khác', null),
  ('811',   'Chi phí khác', null),
  ('821',   'Chi phí thuế thu nhập doanh nghiệp', null);
-- Phần mềm chỉ ghi sổ bằng đồng Việt Nam nên ẩn sẵn tài khoản ngoại tệ (bật lại được trong Thiết lập)
update public.accounts set is_active = false where code in ('1112', '1122');

-- ---------------------------------------------------------------------
-- Thiết lập (chỉ một dòng)
-- ---------------------------------------------------------------------
create table public.company_settings (
  id                 smallint primary key default 1 check (id = 1),
  company_name       text not null default 'Công ty của tôi',
  tax_code           text not null default '',
  address            text not null default '',
  phone              text not null default '',
  email              text not null default '',
  representative     text not null default '',            -- người đại diện
  accountant         text not null default '',            -- kế toán
  start_date         date not null default (date_trunc('year', app.today()))::date, -- ngày bắt đầu ghi sổ
  lock_date          date,                                -- khóa sổ đến hết ngày này
  cash_vat_threshold numeric(18,0) not null default 5000000 check (cash_vat_threshold >= 0),
  default_due_days   integer not null default 30 check (default_due_days between 0 and 3650),
  due_soon_days      integer not null default 7  check (due_soon_days between 0 and 365),
  acc_cash           text not null default '1111'  references public.accounts(code),
  acc_bank           text not null default '1121'  references public.accounts(code),
  acc_receivable     text not null default '131'   references public.accounts(code),
  acc_payable        text not null default '331'   references public.accounts(code),
  acc_revenue        text not null default '5111'  references public.accounts(code),
  acc_vat_out        text not null default '33311' references public.accounts(code),
  acc_purchase       text not null default '156'   references public.accounts(code),
  acc_vat_in         text not null default '1331'  references public.accounts(code),
  acc_expense        text not null default '6422'  references public.accounts(code),
  acc_other_in       text not null default '711'   references public.accounts(code),
  acc_other_out      text not null default '811'   references public.accounts(code),
  updated_at         timestamptz not null default now(),
  constraint tk_tien_mat  check (acc_cash like '111%'),
  constraint tk_tien_gui  check (acc_bank like '112%'),
  constraint tk_phai_thu  check (acc_receivable like '131%'),
  constraint tk_phai_tra  check (acc_payable like '331%')
);
insert into public.company_settings (id) values (1);

-- ---------------------------------------------------------------------
-- Khách hàng / Nhà cung cấp (một đối tượng có thể là cả hai)
-- ---------------------------------------------------------------------
create table public.partners (
  id             uuid primary key default gen_random_uuid(),
  code           text not null check (btrim(code) <> ''),
  name           text not null check (btrim(name) <> ''),
  is_customer    boolean not null default false,
  is_supplier    boolean not null default false,
  tax_code       text not null default '',
  address        text not null default '',
  phone          text not null default '',
  email          text not null default '',
  contact_person text not null default '',
  note           text not null default '',
  is_active      boolean not null default true,
  created_at     timestamptz not null default clock_timestamp(),
  updated_at     timestamptz not null default now(),
  constraint phai_la_kh_hoac_ncc check (is_customer or is_supplier)
);
create unique index partners_code_uq on public.partners (upper(btrim(code)));

-- ---------------------------------------------------------------------
-- Số dư đầu kỳ: 111/112 (không có đối tượng), 131/331 (theo từng đối tượng)
-- ---------------------------------------------------------------------
create table public.opening_balances (
  id           uuid primary key default gen_random_uuid(),
  account_code text not null references public.accounts(code),
  partner_id   uuid references public.partners(id),
  debit        numeric(18,0) not null default 0 check (debit >= 0),
  credit       numeric(18,0) not null default 0 check (credit >= 0),
  due_date     date,
  updated_at   timestamptz not null default now(),
  constraint chi_mot_ben check ((debit = 0) <> (credit = 0)),
  constraint dung_loai_tk check (
    (account_code ~ '^(111|112)' and partner_id is null) or
    (account_code ~ '^(131|331)' and partner_id is not null)),
  constraint opening_uq unique nulls not distinct (account_code, partner_id)
);

-- ---------------------------------------------------------------------
-- Phiếu thu, phiếu chi, nộp tiền tài khoản, ủy nhiệm chi
-- ---------------------------------------------------------------------
create table public.vouchers (
  id           uuid primary key default gen_random_uuid(),
  doc_type     text not null check (doc_type in ('PT','PC','NTTK','UNC')),
  doc_no       text not null check (btrim(doc_no) <> ''),
  posting_date date not null,   -- ngày hạch toán
  doc_date     date not null,   -- ngày chứng từ
  reason       text not null,
  partner_id   uuid references public.partners(id),
  partner_name text not null default '',
  person_name  text not null default '',  -- người nộp / người nhận
  address      text not null default '',
  description  text not null default '',
  total        numeric(18,0) not null check (total > 0),
  created_at   timestamptz not null default clock_timestamp(),
  updated_at   timestamptz not null default now(),
  constraint ly_do_hop_le check (
    (doc_type in ('PT','NTTK') and reason in ('collect_invoice','customer_advance','other_in')) or
    (doc_type in ('PC','UNC')  and reason in ('pay_invoice','supplier_advance','expense','other_out')) or
    (doc_type in ('PT','UNC')  and reason = 'withdraw') or   -- rút tiền gửi về quỹ
    (doc_type in ('PC','NTTK') and reason = 'deposit'))      -- nộp tiền vào ngân hàng
);
create unique index vouchers_doc_no_uq on public.vouchers (upper(btrim(doc_no)));
create index vouchers_posting_idx on public.vouchers (posting_date);
create index vouchers_partner_idx on public.vouchers (partner_id);

create table public.voucher_lines (
  id             uuid primary key default gen_random_uuid(),
  voucher_id     uuid not null references public.vouchers(id) on delete cascade,
  line_no        integer not null,
  description    text not null default '',
  debit_account  text not null references public.accounts(code),
  credit_account text not null references public.accounts(code),
  amount         numeric(18,0) not null check (amount > 0),
  constraint no_co_khac_nhau check (debit_account <> credit_account),
  unique (voucher_id, line_no)
);

-- ---------------------------------------------------------------------
-- Hóa đơn bán ra / mua vào
-- ---------------------------------------------------------------------
create table public.invoices (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('sale','purchase')),
  doc_no          text not null check (btrim(doc_no) <> ''),
  posting_date    date not null,
  invoice_date    date not null,
  partner_id      uuid references public.partners(id),
  partner_name    text not null default '',
  tax_code        text not null default '',
  address         text not null default '',
  series          text not null default '',   -- ký hiệu
  invoice_no      text not null default '',   -- số hóa đơn
  description     text not null default '',
  due_date        date,
  payment_method  text not null check (payment_method in ('credit','cash','bank')),
  payment_account text not null references public.accounts(code), -- 131/331 hoặc 111/112
  subtotal        numeric(18,0) not null,
  vat_total       numeric(18,0) not null,
  total           numeric(18,0) not null check (total > 0),
  created_at      timestamptz not null default clock_timestamp(),
  updated_at      timestamptz not null default now(),
  constraint tong_dung check (total = subtotal + vat_total),
  constraint ghi_no_can_doi_tuong check (payment_method <> 'credit' or partner_id is not null),
  constraint tk_thanh_toan check (
    (payment_method = 'cash' and payment_account like '111%') or
    (payment_method = 'bank' and payment_account like '112%') or
    (payment_method = 'credit' and kind = 'sale' and payment_account like '131%') or
    (payment_method = 'credit' and kind = 'purchase' and payment_account like '331%'))
);
create unique index invoices_doc_no_uq on public.invoices (upper(btrim(doc_no)));
create index invoices_posting_idx on public.invoices (kind, posting_date);
create index invoices_partner_idx on public.invoices (partner_id);

create table public.invoice_lines (
  id           uuid primary key default gen_random_uuid(),
  invoice_id   uuid not null references public.invoices(id) on delete cascade,
  line_no      integer not null,
  item_name    text not null default '',
  unit         text not null default '',
  quantity     numeric(18,4),
  unit_price   numeric(20,4),
  amount       numeric(18,0) not null,          -- thành tiền (sửa đè được)
  vat_exempt   boolean not null default false,  -- không chịu thuế
  vat_rate     numeric(7,4),                    -- % thuế lưu theo từng hóa đơn
  vat_amount   numeric(18,0) not null default 0,-- tiền thuế (sửa đè được)
  account_code text not null references public.accounts(code),
  vat_account  text not null references public.accounts(code),
  constraint thue_hop_le check (
    (vat_exempt and vat_rate is null and vat_amount = 0) or
    (not vat_exempt and vat_rate is not null and vat_rate between 0 and 100)),
  constraint tk_dong_hop_le check (account_code !~ '^(111|112|131|331)' and vat_account !~ '^(111|112|131|331)'),
  unique (invoice_id, line_no)
);

-- ---------------------------------------------------------------------
-- Bút toán (mỗi dòng một bên Nợ hoặc Có)
-- ---------------------------------------------------------------------
create table public.journal_lines (
  id           uuid primary key default gen_random_uuid(),
  voucher_id   uuid references public.vouchers(id) on delete cascade,
  invoice_id   uuid references public.invoices(id) on delete cascade,
  line_no      integer not null,
  posting_date date not null,
  account_code text not null references public.accounts(code),
  partner_id   uuid references public.partners(id),
  debit        numeric(18,0) not null default 0 check (debit >= 0),
  credit       numeric(18,0) not null default 0 check (credit >= 0),
  description  text not null default '',
  constraint mot_chung_tu check (num_nonnulls(voucher_id, invoice_id) = 1),
  constraint mot_ben check ((debit = 0) <> (credit = 0)),
  constraint cong_no_can_doi_tuong check (account_code !~ '^(131|331)' or partner_id is not null)
);
create index journal_voucher_idx on public.journal_lines (voucher_id);
create index journal_invoice_idx on public.journal_lines (invoice_id);
create index journal_account_idx on public.journal_lines (account_code, posting_date);
create index journal_partner_idx on public.journal_lines (partner_id, account_code);

-- ---------------------------------------------------------------------
-- Đối trừ: khoản tiền (nguồn) trả cho khoản nợ (đích)
--   Nguồn: phiếu thu/chi hoặc số dư ứng trước đầu kỳ
--   Đích : hóa đơn, nợ đầu kỳ, hoặc phiếu làm tăng nợ (vd: hoàn lại tiền ứng)
-- Phần tiền của phiếu chưa được đối trừ chính là tiền ứng trước.
-- ---------------------------------------------------------------------
create table public.allocations (
  id                uuid primary key default gen_random_uuid(),
  side              text not null check (side in ('receivable','payable')),
  partner_id        uuid not null references public.partners(id),
  source_voucher_id uuid references public.vouchers(id) on delete cascade,
  source_opening_id uuid references public.opening_balances(id),
  target_invoice_id uuid references public.invoices(id),
  target_opening_id uuid references public.opening_balances(id),
  target_voucher_id uuid references public.vouchers(id) on delete cascade,
  amount            numeric(18,0) not null check (amount > 0),
  created_at        timestamptz not null default clock_timestamp(),
  constraint mot_nguon check (num_nonnulls(source_voucher_id, source_opening_id) = 1),
  constraint mot_dich  check (num_nonnulls(target_invoice_id, target_opening_id, target_voucher_id) = 1)
);
create index alloc_src_v_idx on public.allocations (source_voucher_id);
create index alloc_src_o_idx on public.allocations (source_opening_id);
create index alloc_tgt_i_idx on public.allocations (target_invoice_id);
create index alloc_tgt_o_idx on public.allocations (target_opening_id);
create index alloc_tgt_v_idx on public.allocations (target_voucher_id);
create index alloc_partner_idx on public.allocations (partner_id, side);

-- ---------------------------------------------------------------------
-- Nhật ký thêm / sửa / xóa
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id         uuid primary key default gen_random_uuid(),
  at         timestamptz not null default clock_timestamp(),
  user_id    uuid,
  user_email text not null default '',
  action     text not null check (action in ('insert','update','delete','restore')),
  entity     text not null,
  entity_id  text not null default '',
  label      text not null default '',
  before     jsonb,
  after      jsonb
);
create index audit_at_idx on public.audit_logs (at desc);
create index audit_entity_idx on public.audit_logs (entity, entity_id);
