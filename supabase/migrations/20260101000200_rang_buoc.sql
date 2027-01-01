-- =====================================================================
-- SỔ GỌN - 2/5: Hàm nội bộ, ràng buộc và trigger bảo vệ dữ liệu
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tiện ích
-- ---------------------------------------------------------------------
create or replace function app.uid() returns uuid
language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;

create or replace function app.user_email() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email', '')
$$;

create or replace function app.is_member() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.app_members where user_id = app.uid())
$$;

create or replace function app.assert_member() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_member() then
    raise exception 'Bạn chưa đăng nhập hoặc tài khoản chưa được cấp quyền.' using errcode = '42501';
  end if;
end $$;

-- 1234567 -> 1.234.567
create or replace function app.fmt(n numeric) returns text
language sql immutable as $$
  select replace(to_char(coalesce(n, 0), 'FM999,999,999,999,999,990'), ',', '.')
$$;

create or replace function app.fmt_date(d date) returns text
language sql immutable as $$ select to_char(d, 'DD/MM/YYYY') $$;

-- Bỏ dấu tiếng Việt để tìm kiếm
create or replace function app.bo_dau(t text) returns text
language sql immutable as $$
  select translate(lower(normalize(coalesce(t, ''), NFC)),
    'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ',
    'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd')
$$;

create or replace function app.restoring() returns boolean
language sql stable as $$ select coalesce(current_setting('app.restoring', true), '') = '1' $$;

create or replace function app.log(
  p_entity text, p_id text, p_label text, p_action text, p_before jsonb, p_after jsonb
) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.audit_logs (user_id, user_email, action, entity, entity_id, label, before, after)
  values (app.uid(), app.user_email(), p_action, p_entity, coalesce(p_id, ''), coalesce(p_label, ''), p_before, p_after)
$$;

-- ---------------------------------------------------------------------
-- Các khoản NỢ (làm tăng công nợ) và các khoản TIỀN (làm giảm công nợ)
-- Chỉ dùng nội bộ, không lộ ra API.
-- ---------------------------------------------------------------------
create or replace view app.debt_items as
  -- Hóa đơn ghi nợ
  select case when i.kind = 'sale' then 'receivable' else 'payable' end as side,
         'invoice'::text as item_type, i.id as item_id, i.partner_id,
         i.posting_date, i.invoice_date as doc_date, i.doc_no, i.series, i.invoice_no,
         i.due_date, i.description, i.total as amount, i.created_at
    from public.invoices i
   where i.payment_method = 'credit'
  union all
  -- Nợ đầu kỳ
  select case when o.account_code like '131%' then 'receivable' else 'payable' end,
         'opening', o.id, o.partner_id,
         s.start_date - 1, s.start_date - 1, 'Đầu kỳ', '', '',
         o.due_date, 'Số dư nợ đầu kỳ', greatest(o.debit, o.credit), '-infinity'::timestamptz
    from public.opening_balances o cross join public.company_settings s
   where (o.account_code like '131%' and o.debit > 0)
      or (o.account_code like '331%' and o.credit > 0)
  union all
  -- Phiếu làm tăng nợ (vd: chi hoàn tiền ứng cho khách, nhà cung cấp hoàn tiền)
  select case when j.account_code like '131%' then 'receivable' else 'payable' end,
         'voucher', v.id, j.partner_id,
         v.posting_date, v.doc_date, v.doc_no, '', '',
         null::date, v.description, sum(j.debit + j.credit), v.created_at
    from public.journal_lines j join public.vouchers v on v.id = j.voucher_id
   where (j.account_code like '131%' and j.debit > 0)
      or (j.account_code like '331%' and j.credit > 0)
   group by 1, v.id, j.partner_id;

create or replace view app.pay_items as
  select case when j.account_code like '131%' then 'receivable' else 'payable' end as side,
         'voucher'::text as item_type, v.id as item_id, j.partner_id,
         v.posting_date, v.doc_date, v.doc_no, v.doc_type, v.reason, v.description,
         sum(j.debit + j.credit) as amount, v.created_at
    from public.journal_lines j join public.vouchers v on v.id = j.voucher_id
   where (j.account_code like '131%' and j.credit > 0)
      or (j.account_code like '331%' and j.debit > 0)
   group by 1, v.id, j.partner_id
  union all
  select case when o.account_code like '131%' then 'receivable' else 'payable' end,
         'opening', o.id, o.partner_id,
         s.start_date - 1, s.start_date - 1, 'Đầu kỳ', '', 'opening', 'Số dư ứng trước đầu kỳ',
         greatest(o.debit, o.credit), '-infinity'::timestamptz
    from public.opening_balances o cross join public.company_settings s
   where (o.account_code like '131%' and o.credit > 0)
      or (o.account_code like '331%' and o.debit > 0);

-- Đối trừ kèm ngày có hiệu lực (ngày muộn hơn giữa phiếu tiền và khoản nợ)
create or replace view app.alloc_items as
  select a.*,
         case when a.source_voucher_id is not null then 'voucher' else 'opening' end as source_type,
         coalesce(a.source_voucher_id, a.source_opening_id) as source_id,
         case when a.target_invoice_id is not null then 'invoice'
              when a.target_opening_id is not null then 'opening' else 'voucher' end as target_type,
         coalesce(a.target_invoice_id, a.target_opening_id, a.target_voucher_id) as target_id,
         greatest(coalesce(sv.posting_date, s.start_date - 1),
                  coalesce(ti.posting_date, tv.posting_date, s.start_date - 1)) as effective_date
    from public.allocations a
    cross join public.company_settings s
    left join public.vouchers sv on sv.id = a.source_voucher_id
    left join public.invoices ti on ti.id = a.target_invoice_id
    left join public.vouchers tv on tv.id = a.target_voucher_id;

-- ---------------------------------------------------------------------
-- Kiểm tra đối trừ: không vượt số còn nợ, không vượt số tiền của phiếu
-- Kiểm tra mọi đối trừ có liên quan tới khoản p_id (nguồn hoặc đích)
-- ---------------------------------------------------------------------
create or replace function app.check_allocations(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  for r in
    with lien_quan as (
      select * from app.alloc_items where source_id = p_id or target_id = p_id
    ), dich as (
      select a.side, a.partner_id, a.target_type, a.target_id, sum(a.amount) as da_tru
        from app.alloc_items a
       where a.target_id in (select target_id from lien_quan)
       group by 1, 2, 3, 4
    )
    select d.*, coalesce(k.amount, 0) as gia_tri,
           coalesce(k.doc_no, (select doc_no from public.invoices where id = d.target_id),
                              (select doc_no from public.vouchers where id = d.target_id), 'đầu kỳ') as doc_no
      from dich d
      left join app.debt_items k
        on k.side = d.side and k.partner_id = d.partner_id and k.item_type = d.target_type and k.item_id = d.target_id
     where d.da_tru > coalesce(k.amount, 0)
  loop
    raise exception 'Chứng từ % đã được thanh toán/đối trừ % đồng, lớn hơn giá trị còn được ghi nợ (% đồng). Hãy xóa phiếu thanh toán hoặc bỏ đối trừ trước khi sửa.',
      r.doc_no, app.fmt(r.da_tru), app.fmt(r.gia_tri);
  end loop;

  for r in
    with lien_quan as (
      select * from app.alloc_items where source_id = p_id or target_id = p_id
    ), nguon as (
      select a.side, a.partner_id, a.source_type, a.source_id, sum(a.amount) as da_tru
        from app.alloc_items a
       where a.source_id in (select source_id from lien_quan)
       group by 1, 2, 3, 4
    )
    select n.*, coalesce(k.amount, 0) as gia_tri,
           coalesce(k.doc_no, (select doc_no from public.vouchers where id = n.source_id), 'đầu kỳ') as doc_no
      from nguon n
      left join app.pay_items k
        on k.side = n.side and k.partner_id = n.partner_id and k.item_type = n.source_type and k.item_id = n.source_id
     where n.da_tru > coalesce(k.amount, 0)
  loop
    raise exception 'Phiếu % đã đối trừ % đồng vào hóa đơn, lớn hơn số tiền của phiếu (% đồng). Hãy bỏ đối trừ ở màn Công nợ trước khi sửa.',
      r.doc_no, app.fmt(r.da_tru), app.fmt(r.gia_tri);
  end loop;
end $$;

create or replace function app.trg_check_allocations() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.check_allocations(coalesce(new.source_voucher_id, new.source_opening_id));
  return null;
end $$;

create constraint trigger allocations_check
  after insert or update on public.allocations
  deferrable initially deferred
  for each row execute function app.trg_check_allocations();

-- ---------------------------------------------------------------------
-- Tổng Nợ = Tổng Có trên từng chứng từ (kiểm tra khi kết thúc transaction)
-- ---------------------------------------------------------------------
create or replace function app.check_balanced(p_voucher uuid, p_invoice uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_no numeric; v_co numeric; v_so text; v_tong numeric;
begin
  if p_voucher is not null then
    select doc_no, total into v_so, v_tong from public.vouchers where id = p_voucher;
  else
    select doc_no into v_so from public.invoices where id = p_invoice;
  end if;
  if v_so is null then return; end if;  -- chứng từ đã bị xóa cùng lúc

  select coalesce(sum(debit), 0), coalesce(sum(credit), 0) into v_no, v_co
    from public.journal_lines
   where voucher_id = p_voucher or invoice_id = p_invoice;

  if v_no <> v_co then
    raise exception 'Chứng từ % lệch: tổng Nợ % khác tổng Có %.', v_so, app.fmt(v_no), app.fmt(v_co);
  end if;
  if v_no = 0 then
    raise exception 'Chứng từ % chưa có bút toán.', v_so;
  end if;
  if v_tong is not null and v_tong <> v_no then
    raise exception 'Chứng từ %: số tiền % khác tổng bút toán %.', v_so, app.fmt(v_tong), app.fmt(v_no);
  end if;
end $$;

create or replace function app.trg_journal_balanced() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op <> 'DELETE' then perform app.check_balanced(new.voucher_id, new.invoice_id); end if;
  if tg_op <> 'INSERT' then perform app.check_balanced(old.voucher_id, old.invoice_id); end if;
  return null;
end $$;

create constraint trigger journal_balanced
  after insert or update or delete on public.journal_lines
  deferrable initially deferred
  for each row execute function app.trg_journal_balanced();

create or replace function app.trg_doc_balanced() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'vouchers' then perform app.check_balanced(new.id, null);
  else perform app.check_balanced(null, new.id); end if;
  return null;
end $$;

create constraint trigger voucher_balanced after insert or update on public.vouchers
  deferrable initially deferred for each row execute function app.trg_doc_balanced();
create constraint trigger invoice_balanced after insert or update on public.invoices
  deferrable initially deferred for each row execute function app.trg_doc_balanced();

-- ---------------------------------------------------------------------
-- Khóa sổ và ngày bắt đầu ghi sổ
-- ---------------------------------------------------------------------
create or replace function app.assert_open(p_date date, p_viec text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lock date;
begin
  select lock_date into v_lock from public.company_settings where id = 1;
  if v_lock is not null and p_date <= v_lock then
    raise exception 'Không thể %: sổ đã khóa đến hết ngày %. Nếu thật sự cần, vào Thiết lập → Khóa sổ để mở khóa trước.',
      p_viec, app.fmt_date(v_lock);
  end if;
end $$;

create or replace function app.trg_doc_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_start date;
begin
  if app.restoring() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    perform app.assert_open(old.posting_date, format('xóa chứng từ %s ngày %s', old.doc_no, app.fmt_date(old.posting_date)));
    return old;
  end if;
  if tg_op = 'UPDATE' then
    perform app.assert_open(old.posting_date, format('sửa chứng từ %s ngày %s', old.doc_no, app.fmt_date(old.posting_date)));
  end if;
  perform app.assert_open(new.posting_date, format('ghi chứng từ vào ngày %s', app.fmt_date(new.posting_date)));
  select start_date into v_start from public.company_settings where id = 1;
  if new.posting_date < v_start then
    raise exception 'Ngày hạch toán % sớm hơn ngày bắt đầu ghi sổ (%). Kiểm tra lại ngày, hoặc đổi ngày bắt đầu trong Thiết lập → Số dư đầu kỳ.',
      app.fmt_date(new.posting_date), app.fmt_date(v_start);
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger vouchers_guard before insert or update or delete on public.vouchers
  for each row execute function app.trg_doc_guard();
create trigger invoices_guard before insert or update or delete on public.invoices
  for each row execute function app.trg_doc_guard();

-- ---------------------------------------------------------------------
-- Danh mục: chặn xóa khi đã phát sinh, ghi nhật ký
-- ---------------------------------------------------------------------
create or replace function app.trg_partner_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if app.restoring() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from public.vouchers where partner_id = old.id)
       or exists (select 1 from public.invoices where partner_id = old.id)
       or exists (select 1 from public.journal_lines where partner_id = old.id) then
      raise exception 'Không thể xóa "%": đối tượng này đã có chứng từ. Bạn có thể chọn "Ngừng theo dõi" để ẩn khỏi danh sách.', old.name;
    end if;
    if exists (select 1 from public.opening_balances where partner_id = old.id) then
      raise exception 'Không thể xóa "%": đối tượng này đang có số dư đầu kỳ.', old.name;
    end if;
    perform app.log('partners', old.id::text, old.code || ' - ' || old.name, 'delete', to_jsonb(old), null);
    return old;
  end if;
  new.code := btrim(new.code);
  new.name := btrim(new.name);
  new.tax_code := btrim(new.tax_code);
  new.updated_at := now();
  if exists (select 1 from public.partners where upper(btrim(code)) = upper(new.code) and id <> new.id) then
    raise exception 'Mã đối tượng "%" đã tồn tại. Hãy chọn mã khác.', new.code;
  end if;
  if tg_op = 'INSERT' then
    perform app.log('partners', new.id::text, new.code || ' - ' || new.name, 'insert', null, to_jsonb(new));
  elsif to_jsonb(new) - 'updated_at' is distinct from to_jsonb(old) - 'updated_at' then
    perform app.log('partners', new.id::text, new.code || ' - ' || new.name, 'update', to_jsonb(old), to_jsonb(new));
  end if;
  return new;
end $$;
create trigger partners_guard before insert or update or delete on public.partners
  for each row execute function app.trg_partner_guard();

create or replace function app.trg_account_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if app.restoring() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from public.journal_lines where account_code = old.code)
       or exists (select 1 from public.voucher_lines where old.code in (debit_account, credit_account))
       or exists (select 1 from public.invoice_lines where old.code in (account_code, vat_account))
       or exists (select 1 from public.opening_balances where account_code = old.code) then
      raise exception 'Không thể xóa tài khoản %: đã có phát sinh hoặc số dư đầu kỳ. Bạn có thể chọn "Ngừng sử dụng".', old.code;
    end if;
    if exists (select 1 from public.accounts where parent_code = old.code) then
      raise exception 'Không thể xóa tài khoản %: đang có tài khoản con.', old.code;
    end if;
    if exists (select 1 from public.company_settings s where old.code in
        (s.acc_cash, s.acc_bank, s.acc_receivable, s.acc_payable, s.acc_revenue, s.acc_vat_out,
         s.acc_purchase, s.acc_vat_in, s.acc_expense, s.acc_other_in, s.acc_other_out)) then
      raise exception 'Không thể xóa tài khoản %: đang là tài khoản mặc định trong Thiết lập.', old.code;
    end if;
    perform app.log('accounts', old.code, old.code || ' - ' || old.name, 'delete', to_jsonb(old), null);
    return old;
  end if;
  new.code := btrim(new.code);
  new.name := btrim(new.name);
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if exists (select 1 from public.accounts where code = new.code) then
      raise exception 'Tài khoản % đã tồn tại.', new.code;
    end if;
    perform app.log('accounts', new.code, new.code || ' - ' || new.name, 'insert', null, to_jsonb(new));
  else
    if new.code <> old.code then
      raise exception 'Không đổi được số hiệu tài khoản. Hãy thêm tài khoản mới.';
    end if;
    if to_jsonb(new) - 'updated_at' is distinct from to_jsonb(old) - 'updated_at' then
      perform app.log('accounts', new.code, new.code || ' - ' || new.name, 'update', to_jsonb(old), to_jsonb(new));
    end if;
  end if;
  return new;
end $$;
create trigger accounts_guard before insert or update or delete on public.accounts
  for each row execute function app.trg_account_guard();

create or replace function app.trg_settings_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_min date;
begin
  if app.restoring() then return new; end if;
  new.updated_at := now();
  if new.start_date <> old.start_date then
    select min(posting_date) into v_min from public.journal_lines;
    if v_min is not null and v_min < new.start_date then
      raise exception 'Không đổi được ngày bắt đầu ghi sổ: đã có chứng từ ngày % (sớm hơn ngày bạn chọn).', app.fmt_date(v_min);
    end if;
    if old.lock_date is not null then
      raise exception 'Sổ đang khóa đến ngày %. Hãy mở khóa sổ trước khi đổi ngày bắt đầu ghi sổ.', app.fmt_date(old.lock_date);
    end if;
  end if;
  if to_jsonb(new) - 'updated_at' is distinct from to_jsonb(old) - 'updated_at' then
    perform app.log('company_settings', '1',
      case when new.lock_date is distinct from old.lock_date then 'Khóa sổ' else 'Thiết lập công ty' end,
      'update', to_jsonb(old), to_jsonb(new));
  end if;
  return new;
end $$;
create trigger settings_guard before update on public.company_settings
  for each row execute function app.trg_settings_guard();
